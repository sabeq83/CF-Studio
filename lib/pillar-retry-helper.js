import fs from 'node:fs';
import path from 'node:path';
import { validatePillarGenerationCompletenessFromItem } from './opc-generation-validator.js';

export const PILLAR_TRIGGER_STEPS = new Set([
  'generate',
  'start_frames',
  'tts',
  'tts_remux',
  'visuals',
  'ffmpeg',
  'social'
]);

export function parseVisualClipPaths(raw) {
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function isPillarItemBlockedByCompliance(item = {}) {
  return (
    item.review_state === 'vo_claim_blocked' ||
    item.review_state === 'vo_quality_blocked' ||
    item.tts_status === 'paused_compliance'
  );
}

export function isPillarItemAwaitingReview(item = {}, campaign = {}) {
  const mode = campaign?.execution_mode || item.execution_mode || '';
  if (
    item.workflow_status === 'creative_review' ||
    item.workflow_status === 'ready_for_review' ||
    item.workflow_status === 'waiting_approval' ||
    item.workflow_status === 'review_held' ||
    item.workflow_status === 'review_rejected' ||
    item.start_frame_status === 'needs_review'
  ) {
    return true;
  }
  if (
    item.review_state === 'pending_review' &&
    item.generation_status !== 'failed' &&
    (mode === 'creative_review' || mode === 'manual_review' || item.generation_status === 'completed')
  ) {
    return true;
  }
  return false;
}

export function isPillarItemInProgress(item = {}) {
  return (
    item.generation_status === 'processing' ||
    item.generation_status === 'pending_sourcing' ||
    item.start_frame_status === 'processing' ||
    ['queued', 'running'].includes(item.regenerate_start_frames_status) ||
    item.tts_status === 'processing' ||
    item.visual_status === 'processing' ||
    item.ffmpeg_status === 'processing' ||
    item.upload_status === 'uploading' ||
    item.social_post_status === 'processing' ||
    item.workflow_status === 'start_frames_processing'
  );
}

export function hasPillarItemFailure(item = {}) {
  return (
    item.generation_status === 'failed' ||
    item.start_frame_status === 'failed' ||
    item.start_frame_status === 'partial' ||
    item.tts_status === 'failed' ||
    item.visual_status === 'failed' ||
    item.ffmpeg_status === 'failed' ||
    item.upload_status === 'failed' ||
    item.social_post_status === 'failed' ||
    item.workflow_status === 'failed'
  );
}

/**
 * Menentukan langkah smart_resume paling aman untuk item Pillar / Custom Storyboard / OPC
 * tanpa membuang aset yang sudah berhasil (script LLM, start frame, maupun klip G-Labs).
 */
export function resolvePillarItemSmartResumeStep(item = {}, campaign = {}, { force = false } = {}) {
  if (!item || typeof item !== 'object') {
    return {
      ok: false,
      statusCode: 400,
      code: 'PILLAR_ITEM_INVALID',
      error: 'Item tidak valid.'
    };
  }

  if (isPillarItemBlockedByCompliance(item)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'PILLAR_COMPLIANCE_BLOCKED',
      error: `Item diblokir oleh filter VO/compliance (${item.review_state || item.tts_status}); wajib revisi naskah VO terlebih dahulu.`
    };
  }

  if (isPillarItemAwaitingReview(item, campaign)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'PILLAR_AWAITING_APPROVAL',
      error: 'Item sedang menunggu review atau persetujuan kreatif (cf_approve_storyboard); bukan kegagalan teknis.'
    };
  }

  const hasDownstreamFailure =
    item.start_frame_status === 'failed' ||
    item.start_frame_status === 'partial' ||
    item.tts_status === 'failed' ||
    item.visual_status === 'failed' ||
    (Boolean(force) && (
      item.start_frame_status === 'processing' ||
      ['queued', 'running'].includes(item.regenerate_start_frames_status) ||
      item.tts_status === 'processing' ||
      item.visual_status === 'processing'
    ));

  if (hasDownstreamFailure) {
    const promptErrorPattern = /(?:I2V|T2V|T2I) prompt for clip .* not found|\[INCOMPLETE_GENERATION\]/i;
    if (promptErrorPattern.test(String(item.review_reason || ''))) {
      return {
        ok: true,
        step: 'generate',
        reason: `Output generate tidak lengkap (${item.review_reason}); mengulang dari tahap generate.`
      };
    }

    const completeness = validatePillarGenerationCompletenessFromItem(item, campaign);
    if (!completeness.ok) {
      return {
        ok: true,
        step: 'generate',
        reason: `Output generate tidak lengkap (${completeness.summary}); mengulang dari tahap generate.`
      };
    }
  }

  const hasScript = Boolean(item.result_json || item.new_video_plan_json);
  const startFrameNeedsRetry =
    item.start_frame_status === 'failed' ||
    item.start_frame_status === 'partial' ||
    (Boolean(force) && (item.start_frame_status === 'processing' || ['queued', 'running'].includes(item.regenerate_start_frames_status)));

  if (startFrameNeedsRetry && hasScript) {
    return {
      ok: true,
      step: 'start_frames',
      reason: 'Start frame gagal/macet sementara naskah LLM sudah tersedia.'
    };
  }

  const hasDownstreamSignal = [
    item.tts_status,
    item.visual_status,
    item.ffmpeg_status,
    item.upload_status,
    item.social_post_status
  ].some(v => v !== undefined && v !== null);

  const generationExplicitlyIncomplete =
    item.generation_status === 'failed' ||
    item.generation_status === 'pending' ||
    item.generation_status === 'pending_sourcing' ||
    item.generation_status === 'processing';

  if (generationExplicitlyIncomplete || (!item.generation_status && !hasDownstreamSignal)) {
    return {
      ok: true,
      step: 'generate',
      reason: 'Tahap generate storyboard/naskah belum selesai.'
    };
  }

  const visualPaths = parseVisualClipPaths(item.visual_clip_paths);
  const hasExplicitVisualPaths = Object.prototype.hasOwnProperty.call(item, 'visual_clip_paths');
  const hasValidVisuals = item.visual_status === 'completed' && (hasExplicitVisualPaths ? visualPaths.length > 0 : true);

  const ttsNeedsRetry =
    item.tts_status === 'failed' ||
    (Boolean(force) && item.tts_status === 'processing') ||
    (item.tts_status !== undefined && item.tts_status !== null && item.tts_status !== 'completed' && item.tts_status !== 'skipped');

  if (hasValidVisuals && ttsNeedsRetry) {
    return {
      ok: true,
      step: 'tts_remux',
      reason: 'Klip visual G-Labs sudah lengkap; mengulang TTS dan re-mux tanpa merender ulang video.'
    };
  }

  if (ttsNeedsRetry && !hasValidVisuals) {
    return {
      ok: true,
      step: 'tts',
      reason: 'Tahap TTS gagal/macet dan klip visual lengkap belum tersedia.'
    };
  }

  const visualsNeedRetry =
    item.visual_status === 'failed' ||
    (Boolean(force) && item.visual_status === 'processing') ||
    (item.visual_status === 'completed' && !hasValidVisuals) ||
    (item.visual_status !== undefined && item.visual_status !== null && item.visual_status !== 'completed' && item.visual_status !== 'skipped');

  if (visualsNeedRetry) {
    return {
      ok: true,
      step: 'visuals',
      reason: 'Tahap render visual G-Labs gagal/macet.'
    };
  }

  const ffmpegNeedsRetry =
    item.ffmpeg_status === 'failed' ||
    item.upload_status === 'failed' ||
    (Boolean(force) && (item.ffmpeg_status === 'processing' || item.upload_status === 'uploading')) ||
    (item.ffmpeg_status !== undefined && item.ffmpeg_status !== null && item.ffmpeg_status !== 'completed' && item.ffmpeg_status !== 'skipped');

  if ((item.visual_status === 'completed' || item.visual_status === 'skipped') && ffmpegNeedsRetry) {
    return {
      ok: true,
      step: 'ffmpeg',
      reason: 'Tahap FFmpeg/upload gagal/macet; klip visual dan audio dipertahankan.'
    };
  }

  const needsSocial = Boolean(
    campaign?.enable_social_post ||
    campaign?.post_facebook_draft ||
    campaign?.post_youtube_draft ||
    campaign?.post_tiktok_draft
  );
  const socialNeedsRetry =
    item.social_post_status === 'failed' ||
    (Boolean(force) && item.social_post_status === 'processing') ||
    (Boolean(force) && needsSocial && item.social_post_status === 'pending');

  if ((item.ffmpeg_status === 'completed' || item.ffmpeg_status === 'skipped' || !item.ffmpeg_status) && socialNeedsRetry) {
    return {
      ok: true,
      step: 'social',
      reason: 'Tahap social post gagal/macet.'
    };
  }

  return {
    ok: false,
    statusCode: 409,
    code: 'PILLAR_NOTHING_TO_RETRY',
    error: 'Tidak ada tahap gagal atau macet yang dapat dilanjutkan pada item ini.'
  };
}

export async function executePillarItemTrigger({ item, campaign = null, step }) {
  if (!PILLAR_TRIGGER_STEPS.has(step)) {
    return { ok: false, statusCode: 400, code: 'PILLAR_INVALID_STEP', error: 'Step tidak valid' };
  }

  const { getDb, updatePillarCampaignItem, updatePillarCampaign } = await import('./db.js');
  const db = getDb();
  const resolvedCampaign = campaign || await db.prepare('SELECT * FROM pillar_campaigns WHERE id = ?').get(item.campaign_id);
  const updateFields = {};

  if (step === 'generate') {
    let nextStatus = 'pending';
    try {
      if (item.row_creative_payload) {
        const payload = JSON.parse(item.row_creative_payload);
        if (payload.source_product_url && payload.source_product_url.trim() !== '') {
          nextStatus = 'pending_sourcing';
        }
      }
    } catch (_) {}

    try {
      const oldImages = [];
      if (item.t2i_images_json) {
        try {
          const parsed = JSON.parse(item.t2i_images_json);
          if (Array.isArray(parsed)) oldImages.push(...parsed);
        } catch (_) {}
      }
      if (item.t2i_start_frame_path) oldImages.push(item.t2i_start_frame_path);

      for (const imgPath of oldImages) {
        if (typeof imgPath === 'string' && imgPath.includes('/uploads/start_frames/')) {
          const rel = imgPath.startsWith('/') ? imgPath.slice(1) : imgPath;
          const fullPath = path.join(process.cwd(), 'public', rel);
          if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
          }
        }
      }
    } catch (err) {
      console.warn(`[Trigger Helper] Non-fatal cleanup error for item #${item.id}:`, err.message);
    }

    try {
      const { pgQuery } = await import('./db-pg.js');
      await pgQuery(
        'DELETE FROM pillar_campaign_item_assets WHERE campaign_item_id = $1 AND asset_type = $2',
        [String(item.id), 'start_frame']
      );
    } catch (err) {
      console.warn(`[Trigger Helper] Failed to clean start_frame assets for item #${item.id}:`, err.message);
    }

    updateFields.generation_status = nextStatus;
    updateFields.result_json = null;
    updateFields.new_video_plan_json = null;
    updateFields.video_dna_json = null;
    updateFields.recipe_data_json = null;
    updateFields.recipe_revision = null;

    updateFields.t2i_start_frame_path = null;
    updateFields.t2i_images_json = null;
    updateFields.start_frame_status = 'pending';
    updateFields.start_frame_completed_count = 0;
    updateFields.start_frame_expected_count = 0;
    updateFields.regenerate_start_frames_status = null;
    updateFields.regenerate_start_frames_progress = null;

    updateFields.review_revision = null;
    updateFields.approved_revision = null;
    updateFields.approved_at = null;
    updateFields.approved_by = null;
    updateFields.review_state = 'pending_review';
    updateFields.review_reason = null;
    updateFields.review_actor_id = null;
    updateFields.review_state_updated_at = null;

    updateFields.tts_status = 'pending';
    updateFields.tts_batch_id = null;
    updateFields.visual_status = 'pending';
    updateFields.visual_tasks_json = '[]';
    updateFields.visual_clip_paths = null;
    updateFields.ffmpeg_status = 'pending';
    updateFields.ffmpeg_output_path = null;
    updateFields.upload_status = 'pending';
    updateFields.drive_link = null;
    updateFields.social_post_status = 'pending';
    updateFields.social_links_json = null;
    updateFields.workflow_status = 'creative_processing';
  } else if (step === 'start_frames') {
    updateFields.start_frame_status = 'pending';
    updateFields.regenerate_start_frames_status = null;
    updateFields.regenerate_start_frames_progress = null;
    updateFields.workflow_status = resolvedCampaign?.execution_mode === 'full_autopilot' || item.review_state === 'approved'
      ? 'production_processing'
      : 'start_frames_processing';
  } else if (step === 'tts_remux') {
    const visualPaths = parseVisualClipPaths(item.visual_clip_paths);
    if (item.visual_status !== 'completed' || visualPaths.length === 0) {
      return {
        ok: false,
        statusCode: 409,
        code: 'PILLAR_VISUALS_INCOMPLETE',
        error: 'Video G-Labs belum lengkap. TTS & Re-mux hanya dapat dijalankan jika visual berstatus completed.'
      };
    }
    updateFields.workflow_status = 'production_processing';
    updateFields.tts_status = 'pending';
    updateFields.tts_batch_id = null;
    updateFields.ffmpeg_status = 'pending';
    updateFields.ffmpeg_output_path = null;
    updateFields.upload_status = 'pending';
    updateFields.drive_link = null;
    updateFields.social_post_status = 'pending';
    updateFields.social_links_json = null;
  } else if (step === 'tts') {
    updateFields.tts_status = 'pending';
    updateFields.tts_batch_id = null;
    updateFields.visual_status = 'pending';
    updateFields.visual_clip_paths = null;
    updateFields.ffmpeg_status = 'pending';
    updateFields.ffmpeg_output_path = null;
    updateFields.upload_status = 'pending';
    updateFields.drive_link = null;
    updateFields.social_post_status = 'pending';
    updateFields.social_links_json = null;
  } else if (step === 'visuals') {
    updateFields.visual_status = 'pending';
    updateFields.visual_clip_paths = null;
    updateFields.ffmpeg_status = 'pending';
    updateFields.ffmpeg_output_path = null;
    updateFields.upload_status = 'pending';
    updateFields.drive_link = null;
    updateFields.social_post_status = 'pending';
    updateFields.social_links_json = null;
  } else if (step === 'ffmpeg') {
    updateFields.ffmpeg_status = 'pending';
    updateFields.ffmpeg_output_path = null;
    updateFields.upload_status = 'pending';
    updateFields.drive_link = null;
    updateFields.social_post_status = 'pending';
    updateFields.social_links_json = null;
  } else if (step === 'social') {
    updateFields.social_post_status = 'pending';
    updateFields.social_links_json = null;
  }

  updateFields.retry_count = 0;
  updateFields.review_reason = null;

  if (step === 'tts_remux' || step === 'tts') {
    try {
      const { resetStageExecution } = await import('./pillar-stage-execution-service.js');
      await resetStageExecution({ itemId: item.id, stage: 'tts' });
      await resetStageExecution({ itemId: item.id, stage: 'ffmpeg_upload' });
    } catch (_) {}
  } else if (step === 'ffmpeg') {
    try {
      const { resetStageExecution } = await import('./pillar-stage-execution-service.js');
      await resetStageExecution({ itemId: item.id, stage: 'ffmpeg_upload' });
    } catch (_) {}
  }

  if ((item.workflow_status === 'completed' || item.workflow_status === 'failed') && !updateFields.workflow_status) {
    updateFields.workflow_status = 'production_processing';
  }

  await updatePillarCampaignItem(item.id, updateFields);

  if (resolvedCampaign && resolvedCampaign.status !== 'running') {
    await updatePillarCampaign(item.campaign_id, { status: 'running' });
  }

  return {
    ok: true,
    step,
    message: step === 'tts_remux'
      ? `TTS baru dan re-mux dijadwalkan untuk item #${item.id}. Video G-Labs tetap dipertahankan.`
      : `Berhasil memicu kembali langkah ${step.toUpperCase()} untuk item #${item.id}. Scheduler akan segera memproses.`
  };
}

export async function retryPillarCampaign({
  campaignId,
  tenantId,
  itemId = null,
  mode = 'smart_resume',
  force = false,
  stage = null
}) {
  const { getDb } = await import('./db.js');
  const db = getDb();

  const campaign = await db.prepare(
    'SELECT * FROM pillar_campaigns WHERE id = ? AND tenant_id = ?'
  ).get(campaignId, tenantId);
  if (!campaign) {
    return {
      ok: false,
      statusCode: 404,
      code: 'PILLAR_CAMPAIGN_NOT_FOUND',
      error: `Campaign ${campaignId} tidak ditemukan di tenant aktif.`
    };
  }

  const items = await db.prepare(
    'SELECT * FROM pillar_campaign_items WHERE campaign_id = ? ORDER BY id ASC'
  ).all(campaign.id);

  if (!items || items.length === 0) {
    return {
      ok: false,
      statusCode: 409,
      code: 'PILLAR_CAMPAIGN_EMPTY',
      error: `Campaign ${campaignId} belum memiliki item produksi.`
    };
  }

  let targetItem = null;
  if (itemId !== undefined && itemId !== null && String(itemId).trim() !== '') {
    targetItem = items.find(i => String(i.id) === String(itemId).trim()) || null;
    if (!targetItem) {
      return {
        ok: false,
        statusCode: 404,
        code: 'PILLAR_ITEM_NOT_FOUND',
        error: `Item #${itemId} tidak ditemukan pada campaign ${campaignId}.`
      };
    }
  } else {
    targetItem =
      items.find(i => hasPillarItemFailure(i)) ||
      items.find(i => isPillarItemBlockedByCompliance(i) || isPillarItemAwaitingReview(i, campaign)) ||
      (force ? items.find(i => isPillarItemInProgress(i) || i.workflow_status !== 'completed') : null);

    if (!targetItem) {
      return {
        ok: false,
        statusCode: 409,
        code: 'PILLAR_NO_RETRYABLE_ITEM',
        error: `Tidak ditemukan item gagal (atau item macet dengan force=true) pada campaign ${campaignId}.`
      };
    }
  }

  const resolved = resolvePillarItemSmartResumeStep(targetItem, campaign, { force: Boolean(force) });
  if (!resolved.ok) {
    return resolved;
  }

  const inProgress = isPillarItemInProgress(targetItem);
  const hasFailed = hasPillarItemFailure(targetItem);

  if (inProgress && !force) {
    return {
      ok: false,
      statusCode: 409,
      code: 'PILLAR_ITEM_IN_PROGRESS',
      error: `Item #${targetItem.id} pada campaign ${campaign.id} sedang diproses; kirim force=true untuk mengambil alih item macet.`
    };
  }

  if (!hasFailed && !force) {
    return {
      ok: false,
      statusCode: 409,
      code: 'PILLAR_ITEM_NOT_FAILED',
      error: `Item #${targetItem.id} pada campaign ${campaign.id} tidak berstatus failed; kirim force=true untuk melanjutkan item macet.`
    };
  }

  let targetStep = resolved.step;
  if (stage) {
    if (!PILLAR_TRIGGER_STEPS.has(stage)) {
      return {
        ok: false,
        statusCode: 400,
        code: 'PILLAR_INVALID_STEP',
        error: `Stage '${stage}' tidak valid.`
      };
    }
    targetStep = stage;
  } else if (mode === 'restart_all') {
    targetStep = 'generate';
  }

  const execRes = await executePillarItemTrigger({
    item: targetItem,
    campaign,
    step: targetStep
  });
  if (!execRes.ok) {
    return execRes;
  }

  try {
    const { startCampaignScheduler } = await import('./campaign-scheduler.js');
    startCampaignScheduler();
  } catch (_) {}

  return {
    ok: true,
    statusCode: 200,
    campaign_id: campaign.id,
    pipeline_type: campaign.campaign_focus || 'pillar_campaign',
    item_id: targetItem.id,
    resumed_stage: targetStep,
    mode: stage ? `stage:${targetStep}` : mode,
    forced: Boolean(force),
    affected: 1,
    message: `Item #${targetItem.id} pada campaign ${campaign.id} dilanjutkan dari tahap ${targetStep.toUpperCase()}.`
  };
}
