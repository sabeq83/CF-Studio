import { isCleanTikTokCta } from './tiktok-caption-sanitizer.js';

export function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

function safeParseJson(raw, fallback = null) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function isCodeRemotionConfig(campaign = {}) {
  return campaign?.video_model === 'remotion_explainer_v1' || campaign?.visual_mode === 'code_remotion';
}

/**
 * Validasi kelengkapan output tahap generate (OPC / Pillar / Custom Storyboard)
 * sebelum item diloloskan ke Start Frame T2I / TTS / G-Labs atau ditandai completed.
 */
export function validatePillarGenerationCompleteness({
  parsed = {},
  newVideoPlan = [],
  campaign = {},
  targetClips = null,
  t2iImages = null,
  isCustomStoryboard = false,
  isCartoon = false,
  requireSyncedTopLevel = true
} = {}) {
  const safeParsed = (parsed && typeof parsed === 'object') ? parsed : {};
  const plan = Array.isArray(newVideoPlan) ? newVideoPlan : [];
  const expectedClips = Number(
    targetClips ||
    campaign?.target_clips_count ||
    safeParsed?.video_dna?.scene_count ||
    (plan.length > 0 ? plan.length : 4)
  );

  const visualMode = campaign?.visual_mode || 'hybrid_lock';
  const isRemotion = isCodeRemotionConfig(campaign);
  const audioMode = campaign?.audio_engine_mode || 'minimax_tts';
  const enableTts = campaign?.enable_tts !== 0 && campaign?.enable_tts !== false;
  const requiresVo = audioMode === 'native_veo' || (audioMode !== 'no_vo' && enableTts);
  const requiresCaption = Boolean(
    campaign?.auto_sync_contentflow ||
    campaign?.enable_social_post ||
    campaign?.post_facebook_draft ||
    campaign?.post_youtube_draft ||
    campaign?.post_tiktok_draft
  );
  const requiresTikTokCaption = Boolean(
    campaign?.auto_sync_contentflow ||
    campaign?.post_tiktok_draft
  );

  const missing = [];
  if (plan.length !== expectedClips) {
    missing.push({
      field: 'storyboard',
      clip: null,
      reason: `expected ${expectedClips} clips, got ${plan.length}`
    });
  }

  const seenClips = new Set();
  const parsedT2i = Array.isArray(safeParsed.t2i_prompts) ? safeParsed.t2i_prompts : [];
  const parsedI2v = Array.isArray(safeParsed.i2v_prompts) ? safeParsed.i2v_prompts : [];
  const parsedT2v = Array.isArray(safeParsed.t2v_prompts) ? safeParsed.t2v_prompts : [];
  const storyboardList = Array.isArray(safeParsed.storyboard) ? safeParsed.storyboard : [];
  const voiceoverList = Array.isArray(safeParsed.voiceover) ? safeParsed.voiceover : [];

  for (let c = 1; c <= expectedClips; c++) {
    const entry = plan.find(p => Number(p?.clip_index) === c);
    if (!entry) {
      missing.push({ field: 'clip_index', clip: c, reason: 'missing clip entry' });
      continue;
    }
    if (seenClips.has(c)) {
      missing.push({ field: 'clip_index', clip: c, reason: 'duplicate clip_index' });
      continue;
    }
    seenClips.add(c);

    // 1. Visual action / storyboard description
    const sb = storyboardList.find(s => Number(s?.scene || s?.clip_index || s?.clip) === c);
    const visualAction = String(
      entry.visual_action || sb?.visual_description || sb?.visual_action || ''
    ).trim();
    if (!visualAction) {
      missing.push({ field: 'visual_action', clip: c, reason: 'empty visual_action' });
    }

    // 2. Naskah VO
    if (requiresVo) {
      const voItem = voiceoverList.find(v => Number(v?.scene || v?.clip) === c);
      const voText = String(entry.new_vo || voItem?.narration || voItem?.voice_over || '').trim();
      if (countWords(voText) < 1) {
        missing.push({ field: 'voiceover', clip: c, reason: 'empty narration' });
      }
    }

    if (isRemotion) continue;

    // 3 & 4. Hybrid Lock (t2i_prompt & i2v_prompt)
    if (visualMode === 'hybrid_lock') {
      const hasPreexistingStartFrame = Boolean(
        (Array.isArray(t2iImages) && String(t2iImages[c - 1] || '').trim()) ||
        String(entry.start_frame_path || entry.start_frame_image_path || '').trim()
      );
      const t2iFromPlan = String(entry.t2i_prompt || '').trim();
      const t2iFromParsed = String(parsedT2i.find(p => Number(p?.clip) === c)?.prompt || '').trim();
      const t2iValid = requireSyncedTopLevel
        ? (t2iFromPlan.length >= 15 && t2iFromParsed.length >= 15)
        : (t2iFromPlan.length >= 15 || t2iFromParsed.length >= 15);
      if (!hasPreexistingStartFrame && !t2iValid) {
        missing.push({
          field: 't2i_prompt',
          clip: c,
          reason: t2iFromPlan.length < 15 ? 'plan empty/too short' : 'parsed.t2i_prompts out of sync'
        });
      }

      if (!isCartoon) {
        const i2vFromPlan = String(entry.i2v_prompt || '').trim();
        const i2vFromParsed = String(parsedI2v.find(p => Number(p?.clip) === c)?.prompt || '').trim();
        const i2vValid = requireSyncedTopLevel
          ? (i2vFromPlan.length >= 10 && i2vFromParsed.length >= 10)
          : (i2vFromPlan.length >= 10 || i2vFromParsed.length >= 10);
        if (!i2vValid) {
          missing.push({
            field: 'i2v_prompt',
            clip: c,
            reason: i2vFromPlan.length < 10 ? 'plan empty/too short' : 'parsed.i2v_prompts out of sync'
          });
        }
      }
    } else {
      // 5. Pure T2V (t2v_prompt)
      const t2vFromPlan = String(entry.t2v_prompt || '').trim();
      const t2vFromParsed = String(parsedT2v.find(p => Number(p?.clip) === c)?.prompt || '').trim();
      const t2vValid = requireSyncedTopLevel
        ? (t2vFromPlan.length >= 15 && t2vFromParsed.length >= 15)
        : (t2vFromPlan.length >= 15 || t2vFromParsed.length >= 15);
      if (!t2vValid) {
        missing.push({
          field: 't2v_prompt',
          clip: c,
          reason: t2vFromPlan.length < 15 ? 'plan empty/too short' : 'parsed.t2v_prompts out of sync'
        });
      }
    }
  }

  // 6. Caption & paket sosmed
  if (requiresCaption) {
    const mainCaption = String(
      safeParsed?.social_media_package?.caption ||
      safeParsed?.yt_desc ||
      safeParsed?.caption ||
      safeParsed?.new_caption ||
      ''
    ).trim();
    if (!mainCaption) {
      missing.push({ field: 'caption', clip: null, reason: 'main caption empty' });
    }
    if (requiresTikTokCaption) {
      const tiktokCap = String(
        safeParsed?.social_media_package?.caption_tiktok ||
        safeParsed?.tiktok_caption ||
        mainCaption
      ).trim();
      const isOrganicMode = !Boolean(campaign?.is_bridging_active);
      if (!tiktokCap || (isOrganicMode && !isCleanTikTokCta(tiktokCap))) {
        missing.push({
          field: 'tiktok_caption',
          clip: null,
          reason: !tiktokCap ? 'tiktok caption empty' : 'contains disallowed bio/link CTA'
        });
      }
    }
  }

  const clipErrors = missing.filter(m => m.clip !== null);
  const affectedClips = new Set(clipErrors.map(m => m.clip));
  const structuralFailure =
    missing.some(m => m.field === 'storyboard' || m.field === 'clip_index') ||
    affectedClips.size > 2 ||
    affectedClips.size > Math.floor(expectedClips / 2);

  return {
    ok: missing.length === 0,
    missing,
    affectedClips: [...affectedClips].sort((a, b) => a - b),
    structuralFailure,
    summary: missing.map(m => (m.clip ? `${m.field}(clip:${m.clip})` : m.field)).join(', ')
  };
}

/**
 * Validasi ringan berbasis baris DB item (result_json & new_video_plan_json)
 * untuk keperluan smart_resume dan auto-retry scheduler.
 */
export function validatePillarGenerationCompletenessFromItem(item = {}, campaign = {}) {
  const hasExplicitScriptColumns =
    Object.prototype.hasOwnProperty.call(item, 'result_json') ||
    Object.prototype.hasOwnProperty.call(item, 'new_video_plan_json');

  if (!hasExplicitScriptColumns) {
    return { ok: true, missing: [], affectedClips: [], structuralFailure: false, summary: '' };
  }

  const parsed = safeParseJson(item?.result_json, null);
  const plan = safeParseJson(item?.new_video_plan_json, null);
  const t2iImages = safeParseJson(item?.t2i_images_json, null);

  if (!parsed && !Array.isArray(plan)) {
    return {
      ok: false,
      missing: [{ field: 'result_json', clip: null, reason: 'missing parsed output' }],
      affectedClips: [],
      structuralFailure: true,
      summary: 'result_json'
    };
  }

  const safeParsed = (parsed && typeof parsed === 'object') ? parsed : {};
  let effectivePlan = Array.isArray(plan) ? plan : null;
  if (!effectivePlan || effectivePlan.length === 0) {
    const sourceList = Array.isArray(safeParsed.scenes) && safeParsed.scenes.length > 0
      ? safeParsed.scenes
      : (Array.isArray(safeParsed.storyboard) ? safeParsed.storyboard : []);
    if (sourceList.length > 0) {
      effectivePlan = sourceList.map((entry, idx) => {
        const clipNum = Number(entry?.clip_index || entry?.scene_index || entry?.scene || entry?.index || (idx + 1));
        const voObj = (Array.isArray(safeParsed.voiceover) ? safeParsed.voiceover : []).find(v => Number(v?.scene) === clipNum);
        const t2iObj = (Array.isArray(safeParsed.t2i_prompts) ? safeParsed.t2i_prompts : []).find(p => Number(p?.clip) === clipNum);
        const i2vObj = (Array.isArray(safeParsed.i2v_prompts) ? safeParsed.i2v_prompts : []).find(p => Number(p?.clip) === clipNum);
        const t2vObj = (Array.isArray(safeParsed.t2v_prompts) ? safeParsed.t2v_prompts : []).find(p => Number(p?.clip) === clipNum);
        return {
          clip_index: clipNum,
          visual_action: entry?.visual_action || entry?.visual_description || '',
          new_vo: entry?.voice_over || entry?.narration || voObj?.narration || '',
          t2i_prompt: entry?.t2i_prompt || t2iObj?.prompt || '',
          i2v_prompt: entry?.i2v_prompt || i2vObj?.prompt || '',
          t2v_prompt: entry?.t2v_prompt || t2vObj?.prompt || ''
        };
      });
    } else {
      effectivePlan = [];
    }
  }

  // Untuk item minimal/stub (mis. unit test start_frames dengan result_json='{"storyboard":[]}' tanpa target_clips_count)
  const hasAnyPromptArray = Boolean(
    (Array.isArray(safeParsed.t2i_prompts) && safeParsed.t2i_prompts.length > 0) ||
    (Array.isArray(safeParsed.i2v_prompts) && safeParsed.i2v_prompts.length > 0) ||
    (Array.isArray(safeParsed.t2v_prompts) && safeParsed.t2v_prompts.length > 0)
  );
  if (
    effectivePlan.length === 0 &&
    !hasAnyPromptArray &&
    !campaign?.target_clips_count &&
    item?.visual_status !== 'failed'
  ) {
    return { ok: true, missing: [], affectedClips: [], structuralFailure: false, summary: '' };
  }

  let effectiveCustomStoryboard = false;
  let rowPayload = safeParseJson(item?.row_creative_payload, {});
  if (item?.content_kind === 'custom_storyboard' || rowPayload?.content_kind === 'custom_storyboard') {
    effectiveCustomStoryboard = true;
  }

  const effectiveIsCartoon =
    campaign?.content_world === 'cartoon_universe' ||
    rowPayload?.content_world === 'cartoon_universe';

  const inferredTargetClips = Number(
    campaign?.target_clips_count ||
    safeParsed?.video_dna?.scene_count ||
    (effectivePlan.length > 0 ? effectivePlan.length : 4)
  );

  return validatePillarGenerationCompleteness({
    parsed: safeParsed,
    newVideoPlan: effectivePlan,
    campaign,
    targetClips: inferredTargetClips,
    t2iImages,
    isCustomStoryboard: effectiveCustomStoryboard,
    isCartoon: effectiveIsCartoon,
    requireSyncedTopLevel: false
  });
}
