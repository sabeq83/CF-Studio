import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { pgQuery } from './db-pg.js';
import { tenantContext } from './tenant-context.js';
import {
  claimStartFrameAsset,
  activateCompletedStartFrame,
  recoverStaleStartFrameAssets
} from './pillar-start-frame-service.js';
import { startFrameProviderAdapter } from './start-frame-provider-adapter.js';
import { saveRevisionedStartFrame } from './start-frame-storage.js';
import { heartbeatImageLane, releaseImageLane, recoverExpiredImageLanes } from './glabs-image-lane-service.js';
import { updatePillarCampaignItem } from './db.js';
import { structuredLog } from './structured-logger.js';

const state = globalThis.__startFrameWorker || { interval: null, running: false, lastError: null, lastTick: null };
globalThis.__startFrameWorker = state;

const parseJson = (value, fallback = {}) => {
  try { return typeof value === 'string' ? JSON.parse(value) : value || fallback; } catch { return fallback; }
};

async function releaseForPolling(asset, seconds = 4) {
  if (asset.lane_lease_id) {
    await heartbeatImageLane(asset.lane_lease_id, { extendSeconds: 60 }).catch(() => {});
  }
  await pgQuery(
    `UPDATE pillar_campaign_item_assets
     SET status = 'provider_processing',
         lease_owner = NULL,
         lease_expires_at = NULL,
         next_attempt_at = CURRENT_TIMESTAMP + ($1 * INTERVAL '1 second'),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [seconds, asset.id]
  );
}

async function releaseAssetForLaneRetry(asset, leaseId, seconds = 2, nextAllowedAt = null) {
  const retryAtIso = nextAllowedAt ? new Date(nextAllowedAt).toISOString() : null;
  await pgQuery(
    `UPDATE pillar_campaign_item_assets
     SET status = 'waiting_lane',
         lane_lease_id = $1,
         lease_owner = NULL,
         lease_expires_at = NULL,
         next_attempt_at = COALESCE($2::timestamptz, CURRENT_TIMESTAMP + ($3 * INTERVAL '1 second')),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4`,
    [leaseId, retryAtIso, seconds, asset.id]
  );
}

// Error sementara (deadlock/serialisasi DB, antrean jalur, jaringan) diberi batas percobaan lebih longgar.
const TRANSIENT_ERROR_CODES = new Set(['40P01', '40001', 'LANE_WAIT_TIMEOUT', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED']);
const MAX_ATTEMPTS = 5;
const MAX_ATTEMPTS_TRANSIENT = 8;

export function isTransientStartFrameError(error) {
  return TRANSIENT_ERROR_CODES.has(error?.code)
    || /deadlock|already been released|timeout|socket hang up/i.test(error?.message || '');
}

export function isNonRetryableStartFrameError(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  return code === 'START_FRAME_POLICY_REFUSED'
    || /PUBLIC_ERROR_UNSAFE_GENERATION|PUBLIC\s+ERROR\s+UNSAFE\s+GENERATION|content\s+violates\s+policy|content\s+refused/i.test(msg);
}

export function isTerminalStartFrameAttempt(attemptCount, error) {
  if (isNonRetryableStartFrameError(error)) {
    return true;
  }
  return Number(attemptCount || 0) >= (isTransientStartFrameError(error) ? MAX_ATTEMPTS_TRANSIENT : MAX_ATTEMPTS);
}

async function retryAsset(asset, error) {
  const nonRetryablePolicy = isNonRetryableStartFrameError(error);
  const terminal = isTerminalStartFrameAttempt(asset.attempt_count, error);
  const delay = Math.min(300, 10 * (2 ** Math.max(0, Number(asset.attempt_count || 1) - 1)));
  const errorCode = nonRetryablePolicy
    ? 'START_FRAME_POLICY_REFUSED'
    : (error.code || 'START_FRAME_PROVIDER_FAILED');

  if (asset.lane_lease_id) {
    await releaseImageLane(asset.lane_lease_id, `retry:${error.message?.slice(0, 100)}`).catch(() => {});
  }

  await pgQuery(
    `UPDATE pillar_campaign_item_assets
     SET status = $1,
         last_error_code = $2,
         last_error_message = $3,
         lease_owner = NULL,
         lease_expires_at = NULL,
         next_attempt_at = CASE WHEN $1 = 'retry_wait' THEN CURRENT_TIMESTAMP + ($4 * INTERVAL '1 second') ELSE NULL END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $5`,
    [terminal ? 'failed' : 'retry_wait', errorCode, error.message, delay, asset.id]
  );

  if (terminal) {
    const remainingRes = await pgQuery(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('queued', 'waiting_lane', 'retry_wait', 'processing', 'provider_processing'))::int AS active_count,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count
       FROM pillar_campaign_item_assets
       WHERE tenant_id = $1 AND campaign_item_id = $2 AND asset_type = 'start_frame' AND revision = $3`,
      [asset.tenant_id, String(asset.campaign_item_id), Number(asset.revision || 1)]
    ).catch(() => null);
    const activeCount = Number(remainingRes?.rows?.[0]?.active_count || 0);
    const completedCount = Number(remainingRes?.rows?.[0]?.completed_count || 0);
    await updatePillarCampaignItem(asset.campaign_item_id, {
      regenerate_start_frames_status: 'failed',
      regenerate_start_frames_progress: error.message,
      ...(activeCount === 0 ? { start_frame_status: completedCount > 0 ? 'partial' : 'failed' } : {})
    });
  }
}

async function processAsset(asset) {
  try {
    const requestData = parseJson(asset.request_json);

    if (!asset.provider_task_id) {
      if (asset.campaign_id) {
        const campRes = await pgQuery(
          'SELECT status FROM pillar_campaigns WHERE id = $1',
          [asset.campaign_id]
        ).catch(() => null);
        const campStatus = campRes?.rows?.[0]?.status;
        if (campStatus === 'cancelled') {
          await pgQuery(
            "UPDATE pillar_campaign_item_assets SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [asset.id]
          ).catch(() => {});
          return;
        }
        if (campStatus === 'paused') {
          return;
        }
      }

      const submitted = await startFrameProviderAdapter.submit({
        assetId: asset.id,
        context: requestData.context,
        auditId: requestData.audit?.id
      });

      if (submitted.status === 'waiting_lane') {
        const retrySeconds = submitted.retryAfterMs ? Math.max(1, Math.ceil(submitted.retryAfterMs / 1000)) : 2;
        return await releaseAssetForLaneRetry(asset, submitted.leaseId, retrySeconds, submitted.nextAllowedAt || null);
      }

      await pgQuery(
        `UPDATE pillar_campaign_item_assets
         SET provider_task_id = $1,
             lane_lease_id = $2,
             lane_key = $3,
             lane_mode = $4,
             request_json = CASE
               WHEN $6::text IS NOT NULL THEN jsonb_set(COALESCE(request_json::jsonb, '{}'::jsonb), '{auditId}', to_jsonb($6::text))
               ELSE request_json::jsonb
             END,
             status = 'provider_processing',
             provider_submitted_at = CURRENT_TIMESTAMP,
             lease_owner = NULL,
             lease_expires_at = NULL,
             next_attempt_at = CURRENT_TIMESTAMP + INTERVAL '4 seconds',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $5`,
        [submitted.taskId, submitted.leaseId, submitted.laneKey, submitted.laneMode, asset.id, submitted.auditId || null]
      );
      return;
    }

    // Task already submitted to G-Labs; poll status
    const result = await startFrameProviderAdapter.poll(asset.provider_task_id, {
      leaseId: asset.lane_lease_id,
      auditId: requestData.auditId || requestData.audit?.id || null,
      clipIndex: asset.clip_index,
      itemId: asset.campaign_item_id,
      context: requestData.context || null
    });

    if (result.status === 'pending') {
      return await releaseForPolling(asset);
    }

    if (result.status === 'failed') {
      throw new Error(result.error || 'Provider task failed');
    }

    // Task completed! Download output file and store revisioned image
    const response = await fetch(result.downloadUrl);
    if (!response.ok) {
      throw new Error(`Download start frame gagal: HTTP ${response.status}`);
    }

    const imgBuffer = Buffer.from(await response.arrayBuffer());
    const saved = await saveRevisionedStartFrame({
      itemId: asset.campaign_item_id,
      clipIndex: asset.clip_index,
      revision: asset.revision,
      providerTaskId: asset.provider_task_id,
      buffer: imgBuffer
    });

    // Transaction-safe activation of completed asset
    await activateCompletedStartFrame(asset.id, {
      localPath: saved.relativePath,
      checksum: saved.checksum,
      revision: asset.revision,
      clipIndex: asset.clip_index,
      itemId: asset.campaign_item_id
    });

    // Release provider lane lease
    if (asset.lane_lease_id) {
      await releaseImageLane(asset.lane_lease_id, 'completed').catch(() => {});
    }

    // Visual QC Gate (Layer 2 Gemini Vision — per-tenant start_frame_visual_qc: off | report_only | enforce)
    try {
      const {
        resolveStartFrameQcMode,
        evaluateAndRecordStartFrameQc,
        appendPositiveQcCorrectionHint
      } = await import('./start-frame-visual-qc.js');
      const qcMode = resolveStartFrameQcMode();
      if (qcMode !== 'off') {
        const qcAttempt = Number(requestData?.context?.qc_attempt || 1);
        const qcOutcome = await evaluateAndRecordStartFrameQc({
          itemId: asset.campaign_item_id,
          clipIndex: asset.clip_index,
          imagePath: saved.relativePath,
          attempt: qcAttempt,
          isRetry: qcAttempt > 1,
          mode: qcMode
        });

        if (qcOutcome.action === 'retry') {
          const { queueSingleStartFrameRevision } = await import('./pillar-start-frame-service.js');
          const basePrompt = String(requestData?.context?.prompt || '');
          const refinedPrompt = appendPositiveQcCorrectionHint(basePrompt, qcOutcome.verdict?.correction_hint);
          await queueSingleStartFrameRevision(asset.campaign_item_id, {
            clip_index: asset.clip_index,
            context: {
              ...(requestData?.context || {}),
              prompt: refinedPrompt,
              qc_attempt: qcOutcome.nextAttempt
            },
            audit: {
              ...(requestData?.audit || {}),
              origin: 'visual_qc_retry',
              qc_reasons: qcOutcome.verdict?.reasons || []
            }
          });
          structuredLog('info', 'start_frame_qc_retry_queued', {
            tenant_id: asset.tenant_id,
            item_id: asset.campaign_item_id,
            clip_index: asset.clip_index,
            next_attempt: qcOutcome.nextAttempt,
            reasons: qcOutcome.verdict?.reasons || []
          });
          return;
        }
      }
    } catch (qcErr) {
      console.warn(`[StartFrameWorker QC] Non-fatal QC error for item #${asset.campaign_item_id} clip ${asset.clip_index}:`, qcErr.message);
    }

    await updatePillarCampaignItem(asset.campaign_item_id, {
      regenerate_start_frames_status: null,
      regenerate_start_frames_progress: null
    }).catch(() => {});

  } catch (error) {
    await retryAsset(asset, error);
    structuredLog('error', 'start_frame_asset_failed', {
      tenant_id: asset.tenant_id,
      item_id: asset.campaign_item_id,
      asset_id: asset.id,
      error: { code: error.code, message: error.message }
    });
  }
}

// Hotfix 18 Nov 2026 (B6): satu putaran yang menggantung (mis. fetch G-Labs tanpa batas waktu) tidak boleh
// menghentikan pekerja selamanya. 18 Nov 15:42–16:26 antrean regenerasi diam sampai proses di-restart.
const TICK_STUCK_MS = Math.max(60_000, Number(process.env.START_FRAME_TICK_STUCK_MS || 10 * 60_000));
const ASSET_TIMEOUT_MS = Math.max(60_000, Number(process.env.START_FRAME_ASSET_TIMEOUT_MS || 8 * 60_000));

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Timeout ${Math.round(ms / 1000)}s: ${label}`);
      err.code = 'START_FRAME_TIMEOUT';
      reject(err);
    }, ms);
    if (typeof timer?.unref === 'function') timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function runStartFrameWorkerTick() {
  if (state.running) {
    const since = state.tickStartedAt ? Date.now() - Date.parse(state.tickStartedAt) : 0;
    if (since < TICK_STUCK_MS) return;
    structuredLog('error', 'start_frame_worker_stuck', {
      since: state.tickStartedAt, asset_id: state.currentAssetId || null, stuck_ms: since
    });
    state.stuckRecoveries = Number(state.stuckRecoveries || 0) + 1;
    // Lepas kunci putaran; aset yang lease-nya habis dipulihkan recoverStaleStartFrameAssets di putaran ini.
  }
  state.running = true;
  state.lastTick = new Date().toISOString();
  state.tickStartedAt = state.lastTick;
  try {
    const tenants = (await pgQuery(
      `SELECT DISTINCT tenant_id FROM pillar_campaign_item_assets
       WHERE asset_type = 'start_frame'
         AND status IN ('queued', 'waiting_lane', 'retry_wait', 'provider_processing', 'processing')`
    )).rows;

    for (const { tenant_id: tenantId } of tenants) {
      await tenantContext.run(tenantId, async () => {
        await recoverExpiredImageLanes(tenantId);
        await recoverStaleStartFrameAssets();
        for (let index = 0; index < 12; index++) {
          const asset = await claimStartFrameAsset(`${os.hostname()}:${process.pid}`);
          if (!asset) break;
          state.currentAssetId = asset.id;
          state.lastClaimAt = new Date().toISOString();
          try {
            await withTimeout(processAsset(asset), ASSET_TIMEOUT_MS, `processAsset ${asset.id}`);
          } catch (timeoutErr) {
            structuredLog('error', 'start_frame_asset_timeout', {
              tenant_id: asset.tenant_id, item_id: asset.campaign_item_id, asset_id: asset.id,
              error: { code: timeoutErr.code, message: timeoutErr.message }
            });
          } finally {
            state.currentAssetId = null;
          }
        }
      });
    }
  } catch (error) {
    state.lastError = error.message;
    structuredLog('error', 'start_frame_worker_tick_failed', {
      error: { code: error.code, message: error.message }
    });
  } finally {
    state.running = false;
  }
}

export function startStartFrameWorker() {
  if (state.interval) return state.interval;
  const interval = Math.max(3000, Number(process.env.START_FRAME_WORKER_INTERVAL_MS || 5000));
  runStartFrameWorkerTick();
  state.interval = setInterval(runStartFrameWorkerTick, interval);
  return state.interval;
}

export function stopStartFrameWorker() {
  if (state.interval) {
    clearInterval(state.interval);
    state.interval = null;
  }
  state.running = false;
}

export function getStartFrameWorkerRuntime() {
  const { interval, ...rest } = state;
  return { ...rest, interval_active: Boolean(interval), running: Boolean(interval) };
}
