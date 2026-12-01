/**
 * lib/glabs-poll-guard.js
 *
 * Guard bersama untuk polling & download klip G-Labs pada Pillar & RE Campaign:
 * - Timeout fetch agar koneksi ke host/IP worker lama yang mati gagal cepat.
 * - Deteksi URL kadaluarsa (>24 jam & gagal konek) serta batas maksimal retry
 *   network error agar item zombie tidak berputar selamanya di scheduler.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const GLABS_CLIP_DOWNLOAD_TIMEOUT_MS = 15_000;
export const GLABS_STALE_TASK_AGE_MS = 24 * 60 * 60 * 1000;
export const GLABS_MAX_POLL_NETWORK_RETRIES = 6;
export const GLABS_BLACK_FRAME_YAVG_THRESHOLD = 19.0;

const NETWORK_ERR_CODES = new Set([
  'EHOSTUNREACH',
  'ECONNREFUSED',
  'ENETUNREACH',
  'ETIMEDOUT',
  'ENOTFOUND',
  'ECONNRESET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
  'ABORT_ERR',
]);

export function isTransientGlabsNetworkError(err) {
  if (!err) return false;
  const code = String(err.code || err.cause?.code || '').trim();
  const name = String(err.name || '').trim();
  const msg = String(err.message || '');
  if (NETWORK_ERR_CODES.has(code)) return true;
  if (name === 'TimeoutError' || name === 'AbortError') return true;
  return /fetch failed|EHOSTUNREACH|ECONNREFUSED|ENETUNREACH|ETIMEDOUT|timeout|aborted/i.test(msg);
}

/**
 * Mengevaluasi error polling/download satu task G-Labs.
 * Mengembalikan `fatal: true` bila HTTP 404/410, atau error jaringan pada task
 * berusia > 24 jam (misal URL mengarah ke IP G-Labs lama yang sudah mati).
 */
export function evaluateGlabsPollFailure({ err, taskId = '', taskCreatedAt = null, nowMs = Date.now() } = {}) {
  if (err?.isBlackVideo || /black\/blank video detected/i.test(String(err?.message || ''))) {
    return {
      fatal: false,
      isBlackVideo: true,
      isNetworkError: false,
      markGlabsFailed: true,
      reason: `Task ${taskId || '-'} returned blank/black video (${err?.message || 'black_video'})`,
    };
  }

  const status = Number(err?.status || 0);
  if (status === 404 || status === 410) {
    return {
      fatal: true,
      isNetworkError: false,
      markGlabsFailed: true,
      reason: `Task ${taskId || '-'} clip file expired/not found on GLabs (HTTP ${status})`,
    };
  }

  const isNetworkError = isTransientGlabsNetworkError(err);
  if (isNetworkError && taskCreatedAt) {
    const createdMs = new Date(taskCreatedAt).getTime();
    if (Number.isFinite(createdMs) && nowMs - createdMs >= GLABS_STALE_TASK_AGE_MS) {
      return {
        fatal: true,
        isNetworkError: true,
        markGlabsFailed: true,
        reason: `Task ${taskId || '-'} unreachable/expired (>24h old host): ${err?.message || 'fetch failed'}`,
      };
    }
  }

  return {
    fatal: false,
    isNetworkError,
    markGlabsFailed: false,
    reason: err?.message || 'Polling error',
  };
}

/**
 * Menghitung apakah kegagalan jaringan berulang pada polling sudah melewati batas.
 */
export function evaluatePollRetryBudget({
  networkErrorsInTick = 0,
  currentRetryCount = 0,
  maxRetries = GLABS_MAX_POLL_NETWORK_RETRIES,
} = {}) {
  if (networkErrorsInTick <= 0) {
    return { exceedLimit: false, nextRetryCount: 0, shouldPersistRetry: false };
  }
  const nextRetryCount = Number(currentRetryCount || 0) + 1;
  return {
    exceedLimit: nextRetryCount >= maxRetries,
    nextRetryCount,
    shouldPersistRetry: true,
  };
}

/**
 * Mencegah item yang workflow_status-nya sudah 'completed' (mis. zombie lama)
 * tetap dipolling ulang di visual_status = 'processing'.
 */
export function shouldSkipZombiePillarPoll(item = {}) {
  return String(item?.workflow_status || '').trim().toLowerCase() === 'completed'
    && String(item?.visual_status || '').trim().toLowerCase() === 'processing';
}

/**
 * Sample YAVG luminance via ffmpeg signalstats across downloaded clip timestamps.
 * Rejects completely black/blank G-Labs outputs (e.g. limited-range black YAVG ~= 16.0).
 */
export async function inspectDownloadedVideoFrameHealth(filePath, {
  threshold = GLABS_BLACK_FRAME_YAVG_THRESHOLD,
  probeFn = null,
} = {}) {
  if (!filePath) return { ok: false, reason: 'missing_path', avgYavg: 0 };

  let output = '';
  try {
    if (typeof probeFn === 'function') {
      output = await probeFn(filePath);
    } else {
      const res = await execFileAsync('ffmpeg', [
        '-v', 'info',
        '-i', filePath,
        '-vf', 'fps=1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-',
        '-frames:v', '4',
        '-f', 'null',
        '-',
      ], { timeout: 10_000, maxBuffer: 1024 * 1024 });
      output = `${res.stdout || ''}\n${res.stderr || ''}`;
    }
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return { ok: true, skipped: true, reason: 'ffmpeg_unavailable' };
    }
    output = `${err?.stdout || ''}\n${err?.stderr || ''}`;
  }

  const matches = [...String(output).matchAll(/lavfi\.signalstats\.YAVG=([0-9]+(?:\.[0-9]+)?)/g)]
    .map(m => Number(m[1]))
    .filter(Number.isFinite);

  if (matches.length === 0) {
    return { ok: true, skipped: true, reason: 'no_yavg_samples' };
  }

  const avgYavg = matches.reduce((sum, v) => sum + v, 0) / matches.length;
  const maxYavg = Math.max(...matches);
  if (avgYavg < threshold && maxYavg < threshold) {
    return {
      ok: false,
      reason: 'black_video',
      avgYavg: Number(avgYavg.toFixed(2)),
      maxYavg: Number(maxYavg.toFixed(2)),
      samples: matches,
    };
  }

  return {
    ok: true,
    avgYavg: Number(avgYavg.toFixed(2)),
    maxYavg: Number(maxYavg.toFixed(2)),
    samples: matches,
  };
}
