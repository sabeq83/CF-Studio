import crypto from 'crypto';
import { getDb, updatePillarCampaignItem } from './db.js';
import { pgQuery } from './db-pg.js';
import { getActiveTenantId } from './tenant-context.js';

export class PillarCampaignApprovalError extends Error {
  constructor(message, status = 400, code = 'PILLAR_APPROVAL_VALIDATION') {
    super(message);
    this.name = 'PillarCampaignApprovalError';
    this.status = status;
    this.code = code;
  }
}

function parseJson(value, fallback) {
  try { return JSON.parse(value || ''); } catch (_) { return fallback; }
}

export async function approvePillarCampaignItem(itemId, changes = {}) {
  if (!itemId) throw new PillarCampaignApprovalError('itemId is required');
  const db = getDb();
  const item = await db.prepare('SELECT * FROM pillar_campaign_items WHERE id = ?').get(itemId);
  if (!item) throw new PillarCampaignApprovalError('Campaign item not found', 404, 'PILLAR_ITEM_NOT_FOUND');
  const campaign = await db.prepare('SELECT * FROM pillar_campaigns WHERE id = ?').get(item.campaign_id);
  if (!campaign) throw new PillarCampaignApprovalError('Campaign not found', 404, 'PILLAR_CAMPAIGN_NOT_FOUND');
  const requestedRevision = changes.review_revision || '';
  const dbRevision = item.review_revision || '';
  if (dbRevision !== requestedRevision) {
    throw new PillarCampaignApprovalError('Revision review berubah. Muat ulang sebelum approval.', 409, 'PILLAR_APPROVAL_STALE_REVISION');
  }
  if (campaign.approval_mode === 'start_frames' && !['completed', 'skipped'].includes(item.start_frame_status)) {
    throw new PillarCampaignApprovalError('Seluruh start frame wajib siap sebelum approval.', 409, 'PILLAR_START_FRAMES_INCOMPLETE');
  }
  if (requestedRevision && item.approved_revision === requestedRevision && item.workflow_status === 'production_processing') {
    return { itemId: Number(itemId), workflowStatus: item.workflow_status, onlySaved: false, idempotent: true };
  }

  const newVideoPlan = changes.new_video_plan;
  const videoDna = changes.video_dna || {};
  if (!Array.isArray(newVideoPlan) || newVideoPlan.length === 0) {
    throw new PillarCampaignApprovalError('new_video_plan wajib berupa array yang tidak kosong.');
  }
  const oldResult = parseJson(item.result_json, {});
  const storyboard = newVideoPlan.map((plan, index) => ({
    scene: plan.clip_index || index + 1,
    duration: '8s',
    visual_description: plan.visual_action || plan.i2v_prompt || plan.t2v_prompt || plan.t2i_prompt || '',
    camera_movement: '',
    audio_mood: ''
  }));
  const voiceover = newVideoPlan.map((plan, index) => {
    const preservedSegments = Array.isArray(plan.voice_segments)
      ? plan.voice_segments
      : (Array.isArray(oldResult.voiceover?.[index]?.voice_segments) ? oldResult.voiceover[index].voice_segments : null);
    return {
      scene: plan.clip_index || index + 1,
      narration: plan.new_vo || '',
      duration: '8s',
      ...(preservedSegments ? { voice_segments: preservedSegments } : {})
    };
  });
  const promptList = key => newVideoPlan.map((plan, index) => ({
    clip: plan.clip_index || index + 1,
    prompt: plan[key] || ''
  }));
  const updatedResult = {
    ...oldResult,
    storyboard,
    voiceover,
    t2v_prompts: promptList('t2v_prompt'),
    t2i_prompts: promptList('t2i_prompt'),
    i2v_prompts: promptList('i2v_prompt'),
    tiktok_caption: changes.tiktok_caption || oldResult.tiktok_caption || '',
    ig_caption: changes.ig_caption || oldResult.ig_caption || '',
    yt_title: changes.yt_title || oldResult.yt_title || '',
    yt_desc: changes.yt_desc || oldResult.yt_desc || '',
    social_media_package: {
      ...(oldResult.social_media_package || {}),
      title: changes.yt_title || oldResult.yt_title || (oldResult.social_media_package?.title || ''),
      caption: changes.caption || changes.yt_desc || oldResult.yt_desc || (oldResult.social_media_package?.caption || '')
    }
  };

  const resolvedAudioMode = changes.audio_engine_mode || campaign.audio_engine_mode || ((changes.enable_tts === false || changes.enable_tts === 0) ? 'native_veo' : 'minimax_tts');
  const resolvedEnableTts = (resolvedAudioMode === 'no_vo' || resolvedAudioMode === 'native_veo')
    ? false
    : (changes.enable_tts !== undefined ? Boolean(changes.enable_tts) : Boolean(campaign.enable_tts));
  const settings = {
    audio_engine_mode: resolvedAudioMode,
    no_vo_audio_bed: changes.no_vo_audio_bed || campaign.no_vo_audio_bed || 'native_sfx_ambience',
    on_screen_text_mode: changes.on_screen_text_mode || campaign.on_screen_text_mode || 'short_caption_overlay',
    google_voice_persona: changes.google_voice_persona || campaign.google_voice_persona || 'Kore',
    enable_native_sfx: changes.enable_native_sfx !== undefined ? (changes.enable_native_sfx ? 1 : 0) : (campaign.enable_native_sfx !== undefined ? Number(campaign.enable_native_sfx) : 1),
    enable_native_ambience: changes.enable_native_ambience !== undefined ? (changes.enable_native_ambience ? 1 : 0) : (campaign.enable_native_ambience !== undefined ? Number(campaign.enable_native_ambience) : 1),
    anti_music_guardrail: changes.anti_music_guardrail !== undefined ? (changes.anti_music_guardrail ? 1 : 0) : (campaign.anti_music_guardrail !== undefined ? Number(campaign.anti_music_guardrail) : 1),
    enable_tts: resolvedEnableTts,
    enable_glabs: changes.enable_glabs !== undefined ? Boolean(changes.enable_glabs) : Boolean(campaign.enable_glabs),
    enable_ffmpeg: changes.enable_ffmpeg !== undefined ? Boolean(changes.enable_ffmpeg) : Boolean(campaign.enable_ffmpeg),
    voice_provider: changes.voice_provider || campaign.voice_provider || 'minimax',
    voice_persona: changes.voice_persona || campaign.voice_persona || 'Indonesian_casual_reporter_vv2',
    voice_speed: changes.voice_speed !== undefined ? Number(changes.voice_speed) : Number(campaign.voice_speed || 1),
    voice_volume: changes.voice_volume !== undefined ? Number(changes.voice_volume) : Number(campaign.voice_volume || 1),
    elevenlabs_model: changes.elevenlabs_model || campaign.elevenlabs_model || 'eleven_multilingual_v2',
    elevenlabs_stability: changes.elevenlabs_stability !== undefined ? Number(changes.elevenlabs_stability) : Number(campaign.elevenlabs_stability ?? 0.5),
    elevenlabs_similarity_boost: changes.elevenlabs_similarity_boost !== undefined ? Number(changes.elevenlabs_similarity_boost) : Number(campaign.elevenlabs_similarity_boost ?? 0.75),
    ffmpeg_video_scale: changes.ffmpeg_video_scale !== undefined ? Number(changes.ffmpeg_video_scale) : Number(campaign.ffmpeg_video_scale || 1),
    ffmpeg_sfx_volume: changes.ffmpeg_sfx_volume !== undefined ? Number(changes.ffmpeg_sfx_volume) : Number(campaign.ffmpeg_sfx_volume || 0),
    ffmpeg_bgm_volume: changes.ffmpeg_bgm_volume !== undefined ? Number(changes.ffmpeg_bgm_volume) : Number(campaign.ffmpeg_bgm_volume || 0.15),
    ffmpeg_sync_option: changes.ffmpeg_sync_option || campaign.ffmpeg_sync_option || 'smart_sync',
    enable_motion_text: changes.enable_motion_text !== undefined ? (changes.enable_motion_text ? 1 : 0) : (campaign.enable_motion_text !== undefined ? Number(campaign.enable_motion_text) : 1),
    motion_text_style: changes.motion_text_style || campaign.motion_text_style || 'floating_white_yellow',
    motion_text_position: changes.motion_text_position || campaign.motion_text_position || 'bottom',
    motion_hook_effect: changes.motion_hook_effect || campaign.motion_hook_effect || 'pop_bounce',
    motion_story_effect: changes.motion_story_effect || campaign.motion_story_effect || 'typewriter',
    motion_cta_effect: changes.motion_cta_effect || campaign.motion_cta_effect || 'pop_bounce',
    video_transition: changes.video_transition || campaign.video_transition || 'cut',
    transition_duration: changes.transition_duration !== undefined ? Number(changes.transition_duration) : Number(campaign.transition_duration || 0.5),
    finishing_template: changes.finishing_template || campaign.finishing_template || 'none',
    caption_mode: changes.caption_mode !== undefined ? changes.caption_mode : (campaign.caption_mode ?? 'full'),
    loudness_target: changes.loudness_target !== undefined ? Number(changes.loudness_target) : Number(campaign.loudness_target ?? -14)
  };

  const { applyVeoAudioDirectionToPrompt } = await import('./veo-native-audio.js');
  const { stripTtsMarkupTags } = await import('./tts-text-sanitizer.js');
  const isFaceless = String(campaign.face_visibility || 'Faceless').toLowerCase() !== 'on-camera';
  const isWarmHome = oldResult?.recipe_visual_style === 'warm_home_close_sequential' || oldResult?.video_dna?.visual_style === 'warm_home_authentic';
  const syncedVideoPlan = newVideoPlan.map((plan, index) => {
    const oldSb = (oldResult.storyboard || [])[index] || {};
    const oldVo = (oldResult.voiceover || [])[index] || {};
    const promptOpts = {
      audioEngineMode: settings.audio_engine_mode,
      noVoAudioBed: settings.no_vo_audio_bed,
      narrationText: stripTtsMarkupTags(plan.new_vo || ''),
      sfxCue: String(oldSb.ambient_sfx_cue || oldVo.ambient_sfx_cue || '').trim(),
      persona: settings.google_voice_persona,
      language: campaign.target_language || 'id-ID',
      isFaceless,
      withSfx: Number(settings.enable_native_sfx) !== 0,
      withAmbience: (settings.audio_engine_mode === 'no_vo' && isWarmHome) ? false : Number(settings.enable_native_ambience) !== 0,
      antiMusic: Number(settings.anti_music_guardrail) !== 0
    };
    return {
      ...plan,
      ...(plan.i2v_prompt ? { i2v_prompt: applyVeoAudioDirectionToPrompt({ ...promptOpts, basePrompt: plan.i2v_prompt }) } : {}),
      ...(plan.t2v_prompt ? { t2v_prompt: applyVeoAudioDirectionToPrompt({ ...promptOpts, basePrompt: plan.t2v_prompt }) } : {})
    };
  });
  newVideoPlan.splice(0, newVideoPlan.length, ...syncedVideoPlan);
  const syncedPromptList = key => newVideoPlan.map((plan, index) => ({
    clip: plan.clip_index || index + 1,
    prompt: plan[key] || ''
  }));
  updatedResult.t2v_prompts = syncedPromptList('t2v_prompt');
  updatedResult.t2i_prompts = syncedPromptList('t2i_prompt');
  updatedResult.i2v_prompts = syncedPromptList('i2v_prompt');
  if (Array.isArray(updatedResult.storyboard)) {
    updatedResult.storyboard = updatedResult.storyboard.map((sb, idx) => ({
      ...sb,
      ...(newVideoPlan[idx]?.i2v_prompt ? { i2v_prompt: newVideoPlan[idx].i2v_prompt } : {}),
      ...(newVideoPlan[idx]?.t2v_prompt ? { t2v_prompt: newVideoPlan[idx].t2v_prompt } : {})
    }));
  }
  // Lazy-add ElevenLabs columns if not yet present
  try { db.prepare('ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS elevenlabs_model TEXT DEFAULT NULL').run(); } catch (_) {}
  try { db.prepare('ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS elevenlabs_stability REAL DEFAULT 0.5').run(); } catch (_) {}
  try { db.prepare('ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS elevenlabs_similarity_boost REAL DEFAULT 0.75').run(); } catch (_) {}
  await db.prepare(`
    UPDATE pillar_campaigns
    SET enable_tts = ?, enable_glabs = ?, enable_ffmpeg = ?,
        audio_engine_mode = ?, no_vo_audio_bed = ?, on_screen_text_mode = ?,
        google_voice_persona = ?, enable_native_sfx = ?, enable_native_ambience = ?, anti_music_guardrail = ?,
        voice_provider = ?, voice_persona = ?, voice_speed = ?, voice_volume = ?,
        elevenlabs_model = ?, elevenlabs_stability = ?, elevenlabs_similarity_boost = ?,
        ffmpeg_video_scale = ?, ffmpeg_sfx_volume = ?, ffmpeg_bgm_volume = ?, ffmpeg_sync_option = ?,
        enable_motion_text = ?, motion_text_style = ?, motion_text_position = ?,
        motion_hook_effect = ?, motion_story_effect = ?, motion_cta_effect = ?,
        video_transition = ?, transition_duration = ?,
        finishing_template = ?, caption_mode = ?, loudness_target = ?
        ${changes.only_save ? '' : ", status = 'running', scheduler_pause_at = CASE WHEN scheduler_pause_at IN ('creative', 'storyboard', 'start_frames', 'tts') THEN NULL ELSE scheduler_pause_at END"}
    WHERE id = ?
  `).run(
    settings.enable_tts ? 1 : 0,
    settings.enable_glabs ? 1 : 0,
    settings.enable_ffmpeg ? 1 : 0,
    settings.audio_engine_mode,
    settings.no_vo_audio_bed,
    settings.on_screen_text_mode,
    settings.google_voice_persona,
    settings.enable_native_sfx,
    settings.enable_native_ambience,
    settings.anti_music_guardrail,
    settings.voice_provider,
    settings.voice_persona,
    settings.voice_speed,
    settings.voice_volume,
    settings.elevenlabs_model,
    settings.elevenlabs_stability,
    settings.elevenlabs_similarity_boost,
    settings.ffmpeg_video_scale,
    settings.ffmpeg_sfx_volume,
    settings.ffmpeg_bgm_volume,
    settings.ffmpeg_sync_option,
    settings.enable_motion_text,
    settings.motion_text_style,
    settings.motion_text_position,
    settings.motion_hook_effect,
    settings.motion_story_effect,
    settings.motion_cta_effect,
    settings.video_transition,
    settings.transition_duration,
    settings.finishing_template,
    settings.caption_mode,
    settings.loudness_target,
    campaign.id
  );

  const itemUpdates = {
    new_video_plan_json: JSON.stringify(newVideoPlan),
    video_dna_json: JSON.stringify(videoDna),
    result_json: JSON.stringify(updatedResult),
    selected_vo_version: changes.selected_vo_version || item.selected_vo_version || 'original'
  };
  if (!changes.only_save) {
    Object.assign(itemUpdates, {
      workflow_status: 'production_processing',
      tts_status: settings.enable_tts ? 'pending' : 'skipped',
      visual_status: settings.enable_glabs ? 'pending' : 'skipped',
      ffmpeg_status: settings.enable_ffmpeg ? 'pending' : 'skipped',
      social_post_status: 'pending',
      review_state: 'approved',
      review_reason: null,
      approved_revision: requestedRevision || item.review_revision || null,
      approved_at: new Date(),
      approved_by: changes.actor_id || null
    });
  }
  await updatePillarCampaignItem(itemId, itemUpdates);
  return {
    itemId: Number(itemId),
    workflowStatus: changes.only_save ? item.workflow_status : 'production_processing',
    onlySaved: Boolean(changes.only_save)
  };
}

export async function approvePillarCampaignItemUnchanged(itemId, options = {}) {
  const db = getDb();
  const item = await db.prepare('SELECT * FROM pillar_campaign_items WHERE id = ?').get(itemId);
  if (!item) throw new PillarCampaignApprovalError('Campaign item not found', 404, 'PILLAR_ITEM_NOT_FOUND');
  const result = parseJson(item.result_json, {});
  return approvePillarCampaignItem(itemId, {
    new_video_plan: parseJson(item.new_video_plan_json, []),
    video_dna: parseJson(item.video_dna_json, {}),
    tiktok_caption: result.tiktok_caption,
    ig_caption: result.ig_caption,
    yt_title: result.yt_title,
    yt_desc: result.yt_desc,
    review_revision: options.review_revision || item.review_revision || null,
    actor_id: options.actor_id || null
  });
}

const REVIEW_ACTIONS = new Set(['approve', 'hold', 'resume', 'reject']);

export async function transitionPillarReview({ itemId, action, reviewRevision, reason = null, actorId = null, idempotencyKey = null, changes = null }) {
  if (!REVIEW_ACTIONS.has(action)) throw new PillarCampaignApprovalError('Review action tidak valid.', 400, 'PILLAR_REVIEW_ACTION_INVALID');
  
  const tenantId = getActiveTenantId();
  const item = (await pgQuery(`SELECT i.* FROM pillar_campaign_items i
    JOIN pillar_campaigns c ON c.id=i.campaign_id WHERE c.tenant_id=$1 AND i.id=$2`, [tenantId, itemId])).rows[0];
  if (!item) throw new PillarCampaignApprovalError('Campaign item not found', 404, 'PILLAR_ITEM_NOT_FOUND');

  const dbRevision = item.review_revision || '';
  const reqRevision = reviewRevision || '';

  if (!reqRevision && dbRevision) {
    throw new PillarCampaignApprovalError('review_revision wajib diisi.', 400, 'PILLAR_REVIEW_REVISION_REQUIRED');
  }
  if (dbRevision !== reqRevision) {
    throw new PillarCampaignApprovalError('Revision review berubah. Muat ulang sebelum melanjutkan.', 409, 'PILLAR_APPROVAL_STALE_REVISION');
  }

  if (['hold', 'reject'].includes(action) && !String(reason || '').trim()) throw new PillarCampaignApprovalError('Alasan wajib diisi.', 400, 'PILLAR_REVIEW_REASON_REQUIRED');
  const key = idempotencyKey || `review:${tenantId}:${itemId}:${reqRevision}:${action}`;
  const actionId = `pra_${crypto.createHash('sha256').update(`${tenantId}:${key}`).digest('hex').slice(0, 24)}`;
  const inserted = await pgQuery(
    `INSERT INTO pillar_campaign_review_actions(id,tenant_id,campaign_item_id,review_revision,action,idempotency_key,actor_id,reason)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,
    [actionId, tenantId, String(itemId), reqRevision, action, key, actorId, reason]
  );
  if (!inserted.rowCount) {
    const existing = (await pgQuery('SELECT result_json FROM pillar_campaign_review_actions WHERE tenant_id=$1 AND idempotency_key=$2', [tenantId, key])).rows[0];
    if (existing?.result_json) return { ...(typeof existing.result_json === 'string' ? JSON.parse(existing.result_json) : existing.result_json), idempotent: true };
    throw new PillarCampaignApprovalError('Review action sedang diproses.', 409, 'PILLAR_REVIEW_ACTION_IN_PROGRESS');
  }
  try {
    let result;
    if (action === 'approve') {
      if (['held', 'rejected'].includes(item.review_state)) throw new PillarCampaignApprovalError('Item masih ditahan atau ditolak.', 409, 'PILLAR_REVIEW_STATE_BLOCKED');
      result = changes
        ? await approvePillarCampaignItem(itemId, { ...changes, review_revision: reqRevision, actor_id: actorId })
        : await approvePillarCampaignItemUnchanged(itemId, { review_revision: reqRevision, actor_id: actorId });
      await updatePillarCampaignItem(itemId, { review_state: 'approved', review_reason: null, review_actor_id: actorId, review_state_updated_at: new Date() });
    } else {
      const transitions = {
        hold: { from: ['draft', 'ready', 'resumed'], state: 'held', workflow: 'review_held' },
        resume: { from: ['held'], state: 'resumed', workflow: 'ready_for_review' },
        reject: { from: ['draft', 'ready', 'resumed', 'held'], state: 'rejected', workflow: 'review_rejected' }
      };
      const transition = transitions[action];
      const current = item.review_state === 'draft' && item.workflow_status === 'ready_for_review' ? 'ready' : item.review_state;
      if (!transition.from.includes(current)) throw new PillarCampaignApprovalError(`Transisi ${current} → ${action} tidak diizinkan.`, 409, 'PILLAR_REVIEW_TRANSITION_INVALID');
      const changed = await pgQuery(`UPDATE pillar_campaign_items SET review_state=$1,review_reason=$2,review_actor_id=$3,
        review_state_updated_at=CURRENT_TIMESTAMP,workflow_status=$4 WHERE id=$5 AND review_revision=$6 AND review_state=$7 RETURNING id`,
      [transition.state, action === 'resume' ? null : reason, actorId, transition.workflow, itemId, reviewRevision, item.review_state]);
      if (!changed.rowCount) throw new PillarCampaignApprovalError('State review berubah oleh proses lain. Muat ulang item.', 409, 'PILLAR_REVIEW_CONCURRENT_UPDATE');
      result = { itemId: Number(itemId), action, reviewState: transition.state, workflowStatus: transition.workflow };
    }
    await pgQuery('UPDATE pillar_campaign_review_actions SET result_json=$1 WHERE id=$2', [JSON.stringify(result), actionId]);
    const eventLabels = {
      approve: ['review_approved', 'Item disetujui', 'Item OPC disetujui dan masuk antrean produksi.'],
      hold: ['review_held', 'Item ditahan', `Item OPC ditahan: ${reason}`],
      resume: ['review_resumed', 'Review dilanjutkan', 'Item OPC dikembalikan ke antrean review.'],
      reject: ['review_rejected', 'Item ditolak', `Item OPC ditolak: ${reason}`]
    };
    const [eventType, title, message] = eventLabels[action];
    const { emitCampaignItemEvent } = await import('./content-automation-event-service.js');
    await emitCampaignItemEvent({ tenantId, campaignId: item.campaign_id, itemId: String(itemId), revision: reviewRevision, eventType, title, message, actionUrl: `/pillar-campaigns/${item.campaign_id}` }).catch(() => {});
    return result;
  } catch (error) {
    await pgQuery('DELETE FROM pillar_campaign_review_actions WHERE id=$1 AND result_json IS NULL', [actionId]).catch(() => {});
    throw error;
  }
}
