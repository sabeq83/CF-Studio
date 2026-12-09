import { extractRequiredHashtags, normalizeSocialMediaPackage } from './smart-affiliate-package-builder.js';
import { resolveBrandHashtag } from './prompts.js';
import { sanitizeAndFormatTikTokCaption } from './tiktok-caption-sanitizer.js';
import { validatePillarGenerationCompleteness } from './opc-generation-validator.js';

/**
 * Menyinkronkan array prompt top-level (t2i_prompts, i2v_prompts, t2v_prompts) dari newVideoPlan
 * agar proses downstream (processPillarGlabs, export-builder, UI) membaca sumber yang seragam.
 */
export function syncParsedPromptsFromPlan(parsed = {}, newVideoPlan = [], visualMode = 'hybrid_lock') {
  if (!parsed || typeof parsed !== 'object') return parsed;
  const plan = Array.isArray(newVideoPlan) ? newVideoPlan : [];
  if (visualMode === 'hybrid_lock') {
    parsed.t2i_prompts = plan.map(p => ({ clip: p.clip_index, prompt: p.t2i_prompt || '' }));
    parsed.i2v_prompts = plan.map(p => ({ clip: p.clip_index, prompt: p.i2v_prompt || '' }));
    parsed.t2v_prompts = [];
  } else {
    parsed.t2v_prompts = plan.map(p => ({
      clip: p.clip_index,
      scenes_covered: String(p.clip_index),
      duration: `${p.duration_seconds || 8}s`,
      prompt: p.t2v_prompt || ''
    }));
    parsed.t2i_prompts = [];
    parsed.i2v_prompts = [];
  }
  return parsed;
}

export function buildVoiceoverFromPlan(newVideoPlan = [], existingVoiceoverList = []) {
  const existing = Array.isArray(existingVoiceoverList) ? existingVoiceoverList : [];
  return (Array.isArray(newVideoPlan) ? newVideoPlan : []).map((p, idx) => {
    const clipNum = p.clip_index || (idx + 1);
    const aiVo = existing.find(v => Number(v?.scene || v?.clip) === Number(clipNum)) || {};
    return {
      scene: clipNum,
      narration: p.new_vo || '',
      duration: p.duration_seconds ? `${p.duration_seconds}s` : (aiVo.duration || '8s'),
      cta_facebook: p.cta_facebook || aiVo.cta_facebook || '',
      cta_tiktok: p.cta_tiktok || aiVo.cta_tiktok || '',
      voice_segments: p.voice_segments || aiVo.voice_segments || null
    };
  });
}

function buildVisualPromptRepairPrompt({
  missingVisualItems,
  newVideoPlan,
  campaign,
  tempCampaign,
  productData,
  visualOverrides
}) {
  const visualMode = campaign?.visual_mode || 'hybrid_lock';
  const clipDuration = Number(tempCampaign?.clip_duration || campaign?.clip_duration || 8);
  const aspectRatio = tempCampaign?.aspect_ratio || campaign?.aspect_ratio || '9:16';

  const clipsToRepair = [...new Set(missingVisualItems.map(m => Number(m.clip)).filter(Boolean))].sort((a, b) => a - b);
  const clipSpecs = clipsToRepair.map(c => {
    const missingFields = missingVisualItems.filter(m => Number(m.clip) === c).map(m => m.field);
    const entry = newVideoPlan.find(p => Number(p?.clip_index) === c) || {};
    const prevEntry = newVideoPlan.find(p => Number(p?.clip_index) === c - 1) || null;
    const nextEntry = newVideoPlan.find(p => Number(p?.clip_index) === c + 1) || null;
    return {
      clip: c,
      missing_fields: missingFields,
      product_visible: Boolean(entry.product_visible),
      visual_action: entry.visual_action || '',
      narration: entry.new_vo || '',
      existing_t2i_prompt: entry.t2i_prompt || '',
      existing_i2v_prompt: entry.i2v_prompt || '',
      existing_t2v_prompt: entry.t2v_prompt || '',
      neighbor_prev: prevEntry ? { clip: prevEntry.clip_index, visual_action: prevEntry.visual_action, i2v_prompt: prevEntry.i2v_prompt || '', t2i_prompt: prevEntry.t2i_prompt || '' } : null,
      neighbor_next: nextEntry ? { clip: nextEntry.clip_index, visual_action: nextEntry.visual_action, i2v_prompt: nextEntry.i2v_prompt || '', t2i_prompt: nextEntry.t2i_prompt || '' } : null
    };
  });

  const sceneBrief = tempCampaign?.resolved_scene_brief || null;
  const productContext = productData ? {
    product_name: productData.product_name || '',
    product_truth: productData.product_truth || '',
    geometric_truth: productData.geometric_truth || ''
  } : null;

  return `You are MAKNA Prompt Repair Engineer.
Task: Generate ONLY the missing visual prompt fields for the specified clip(s) below. Keep everything consistent with the clip's visual_action, narration, product_visible flag, and neighboring clips.

RULES:
1. Return ONLY valid JSON (an array of objects or {"repairs": [...]}), no markdown explanation.
2. Write ALL prompt values strictly in English, single-line plain text (no newlines, no NEGATIVE PROMPT, no spoken narration/dialogue, no music/BGM).
3. Aspect ratio is ${aspectRatio}, clip duration is ${clipDuration}s, visual_mode is ${visualMode}.
4. For each clip object, include "clip" and ONLY the requested missing field(s) among: "t2i_prompt", "i2v_prompt", "t2v_prompt".
   - t2i_prompt format: "(VERTICAL ${aspectRatio}) --ar ${aspectRatio} --no landscape [LAYER 1: OPTICS] ... [LAYER 2: SUBJECT & VISUAL TRUTH] ... [LAYER 3: SCENE & LIGHT] ... [LAYER 4: KINETIC IMPLICATION] ..."
   - i2v_prompt format: "(VERTICAL ${aspectRatio}) --ar ${aspectRatio} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Filename]), (Consistency: MAX). ... [LAYER 2: MICRO-PACING & ACTION] 0-${Math.ceil(clipDuration / 2)}s: ... ${Math.ceil(clipDuration / 2)}-${clipDuration}s: ... [LAYER 3: SFX] SFX: subtle natural room ambience"
   - t2v_prompt format: "(VERTICAL ${aspectRatio}) --ar ${aspectRatio} --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] ... [LAYER 1: SCENE & OPTICS] ... [LAYER 2: MICRO-PACING & ACTION] ... [LAYER 3: SFX] SFX: subtle natural room ambience"

CONTEXT:
- Content Pillar: ${tempCampaign?.content_pillar || campaign?.content_pillar || ''}
- Visual Style: ${tempCampaign?.visual_style || campaign?.visual_style || 'Cinematic'}
- Scene Brief: ${JSON.stringify(sceneBrief)}
- Visual Overrides: ${JSON.stringify(visualOverrides ? { subject_demographic: visualOverrides.subject_demographic, wardrobe_style: visualOverrides.wardrobe_style, lighting_style: visualOverrides.lighting_style } : null)}
- Product Truth: ${JSON.stringify(productContext)}

CLIPS TO REPAIR:
${JSON.stringify(clipSpecs, null, 2)}

Return JSON format:
{
  "repairs": [
    { "clip": 2, "i2v_prompt": "..." }
  ]
}`;
}

function buildCaptionRepairPrompt({ newVideoPlan, campaign, tempCampaign, productData, brandConfig }) {
  const targetLang = tempCampaign?.target_language || campaign?.target_language || 'id-ID';
  const voSummary = newVideoPlan.map(p => `Clip ${p.clip_index}: ${p.new_vo || p.visual_action || ''}`).join('\n');
  const brandName = brandConfig?.brand_name || campaign?.brand_name || campaign?.account_name || 'MAKNA';
  const brandHashtag = `#${String(brandName).replace(/[^a-zA-Z0-9]/g, '') || 'MAKNA'}`;
  const defaultCtaTiktok = brandConfig?.default_cta_tiktok || '';

  return `You are MAKNA Social Copywriter.
Generate complete social media metadata in ${targetLang} based on the video script and product info below.
RULES:
1. Return ONLY valid JSON with keys: "title", "caption", "caption_facebook", "caption_tiktok", "caption_bio", "hashtags".
2. "hashtags" must have 3-5 hashtags starting with "${brandHashtag}".
3. CRITICAL for "caption_tiktok": NEVER mention "bio", "link di bio", "tautan di bio", or any external URL.${defaultCtaTiktok ? ` End TikTok CTA with: "${defaultCtaTiktok}".` : ''}
4. For "caption_facebook": include {{AFFILIATE_LINK}} placeholder if a product is attached.

BRAND: ${brandName}
PILLAR: ${tempCampaign?.content_pillar || campaign?.content_pillar || ''}
PRODUCT: ${productData?.product_name || tempCampaign?.product_name || 'None'}
SCRIPT SUMMARY:
${voSummary}`;
}

function buildVoRepairPrompt({ clipNum, newVideoPlan, campaign, tempCampaign }) {
  const targetLang = tempCampaign?.target_language || campaign?.target_language || 'id-ID';
  const wordsPerClip = tempCampaign?.words_per_clip || campaign?.words_per_clip || '17-19 kata';
  const entry = newVideoPlan.find(p => Number(p?.clip_index) === clipNum) || {};
  const prev = newVideoPlan.find(p => Number(p?.clip_index) === clipNum - 1) || null;
  const next = newVideoPlan.find(p => Number(p?.clip_index) === clipNum + 1) || null;

  return `You are MAKNA Voiceover Editor.
Write a natural voiceover narration ONLY for Clip ${clipNum} in ${targetLang} (${wordsPerClip}), bridging seamlessly between the previous and next clips.
RULES:
1. Return ONLY valid JSON: { "clip": ${clipNum}, "narration": "..." }
2. No medical cure claims, no forbidden disease-cure promises, no AI directive leaks.

CONTEXT:
- Previous clip (${clipNum - 1}): ${prev?.new_vo || '(none)'}
- Target Clip ${clipNum} visual_action: ${entry.visual_action || ''}
- Next clip (${clipNum + 1}): ${next?.new_vo || '(none)'}`;
}

/**
 * Tingkat 1 Targeted Repair: menambal sebagian field yang bolong tanpa mengulang bagian lain yang sudah valid.
 */
export async function runTargetedGenerationRepair({
  parsed,
  newVideoPlan,
  voiceover = [],
  validation,
  campaign = {},
  tempCampaign = {},
  productData = null,
  brandConfig = null,
  visualOverrides = null,
  rowPayload = {},
  applyReplacements = (str) => str,
  sanitizeTimeOfDayLighting = (str) => str,
  cleanYoutubeTitle = (t) => t,
  runRepairGeminiFn
}) {
  const visualMode = campaign?.visual_mode || 'hybrid_lock';
  const repairedClips = new Set();
  const repairedFields = new Set();

  if (!validation || validation.ok || typeof runRepairGeminiFn !== 'function') {
    return { repairedClips: [], repairedFields: [] };
  }

  const missingVisualItems = validation.missing.filter(m =>
    ['t2i_prompt', 'i2v_prompt', 't2v_prompt'].includes(m.field) && m.clip
  );

  // 1. Repair visual prompts (<= 2 clips)
  const distinctVisualClips = [...new Set(missingVisualItems.map(m => m.clip))];
  if (distinctVisualClips.length > 0 && distinctVisualClips.length <= 2) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const stillMissing = missingVisualItems.filter(m => {
        const entry = newVideoPlan.find(p => Number(p?.clip_index) === Number(m.clip));
        const val = String(entry?.[m.field] || '').trim();
        const minLen = m.field === 'i2v_prompt' ? 10 : 15;
        return val.length < minLen;
      });
      if (stillMissing.length === 0) break;

      try {
        const prompt = buildVisualPromptRepairPrompt({
          missingVisualItems: stillMissing,
          newVideoPlan,
          campaign,
          tempCampaign,
          productData,
          visualOverrides
        });
        const repairJson = await runRepairGeminiFn(prompt, 'targeted_prompt_repair');
        const list = Array.isArray(repairJson)
          ? repairJson
          : (Array.isArray(repairJson?.repairs) ? repairJson.repairs : []);

        const timeKey = tempCampaign?.resolved_scene_brief?.time_key || '';
        for (const item of list) {
          const cNum = Number(item?.clip || item?.clip_index);
          const planEntry = newVideoPlan.find(p => Number(p?.clip_index) === cNum);
          if (!planEntry) continue;

          for (const field of ['t2i_prompt', 'i2v_prompt', 't2v_prompt']) {
            if (typeof item[field] === 'string' && item[field].trim()) {
              let repairedVal = applyReplacements(item[field].trim(), cNum);
              if (timeKey) {
                repairedVal = sanitizeTimeOfDayLighting(repairedVal, timeKey);
              }
              if (repairedVal.trim()) {
                planEntry[field] = repairedVal.trim();
                repairedClips.add(cNum);
                repairedFields.add(field);
              }
            }
          }
        }
        syncParsedPromptsFromPlan(parsed, newVideoPlan, visualMode);
      } catch (err) {
        console.warn(`[OPC Targeted Repair] Prompt repair attempt ${attempt + 1} warning:`, err.message);
      }
    }
  }

  // 2. Repair caption / social_media_package if missing
  const needsCaptionRepair = validation.missing.some(m => m.field === 'caption' || m.field === 'tiktok_caption');
  if (needsCaptionRepair) {
    try {
      const captionPrompt = buildCaptionRepairPrompt({
        newVideoPlan,
        campaign,
        tempCampaign,
        productData,
        brandConfig
      });
      const capJson = await runRepairGeminiFn(captionPrompt, 'targeted_caption_repair');
      if (capJson && typeof capJson === 'object') {
        const rawPkg = {
          ...(typeof parsed.social_media_package === 'object' && parsed.social_media_package ? parsed.social_media_package : {}),
          ...capJson
        };
        const postAffiliateEnabled = rowPayload?.post_link_affiliate !== undefined
          ? Boolean(rowPayload.post_link_affiliate)
          : Boolean(productData);
        const affProduct = postAffiliateEnabled && productData
          ? { ...productData, product_id: productData.product_id || productData.id }
          : null;
        const normalizedPkg = normalizeSocialMediaPackage(rawPkg, affProduct, {
          defaultCtaTiktok: brandConfig?.default_cta_tiktok || '',
          tiktokCtaMode: rowPayload?.tiktok_cta_mode || brandConfig?.tiktok_cta_mode || null,
          brandHashtag: resolveBrandHashtag(brandConfig, campaign),
          requiredHashtags: extractRequiredHashtags(rowPayload)
        });
        const cleanTitle = cleanYoutubeTitle(
          normalizedPkg.title || capJson.title || parsed.yt_title || '',
          newVideoPlan?.[0]?.new_vo || ''
        );
        normalizedPkg.title = cleanTitle;
        parsed.social_media_package = normalizedPkg;
        parsed.yt_title = cleanTitle;
        parsed.yt_desc = normalizedPkg.caption || capJson.caption || '';
        parsed.caption = normalizedPkg.caption || capJson.caption || '';
        const tiktokSanitized = sanitizeAndFormatTikTokCaption({
          caption: normalizedPkg.caption_tiktok || capJson.caption_tiktok || normalizedPkg.caption || '',
          defaultCtaTiktok: brandConfig?.default_cta_tiktok || '',
          tiktokCtaMode: rowPayload?.tiktok_cta_mode || brandConfig?.tiktok_cta_mode || null
        });
        parsed.social_media_package.caption_tiktok = tiktokSanitized.caption;
        parsed.tiktok_caption = tiktokSanitized.caption;
        parsed.ig_caption = normalizedPkg.caption_bio || normalizedPkg.caption || '';
        repairedFields.add('caption');
      }
    } catch (err) {
      console.warn('[OPC Targeted Repair] Caption repair warning:', err.message);
    }
  }

  // 3. Repair VO if missing on exactly 1 clip
  const missingVoItems = validation.missing.filter(m => m.field === 'voiceover' && m.clip);
  if (missingVoItems.length === 1) {
    const clipNum = Number(missingVoItems[0].clip);
    try {
      const voPrompt = buildVoRepairPrompt({ clipNum, newVideoPlan, campaign, tempCampaign });
      const voJson = await runRepairGeminiFn(voPrompt, 'targeted_vo_repair');
      const repairedNarration = String(voJson?.narration || voJson?.new_vo || '').trim();
      if (repairedNarration) {
        const planEntry = newVideoPlan.find(p => Number(p?.clip_index) === clipNum);
        if (planEntry) planEntry.new_vo = repairedNarration;
        const voObj = Array.isArray(voiceover) ? voiceover.find(v => Number(v?.scene || v?.clip) === clipNum) : null;
        if (voObj) voObj.narration = repairedNarration;
        if (Array.isArray(parsed.voiceover)) {
          const parsedVo = parsed.voiceover.find(v => Number(v?.scene || v?.clip) === clipNum);
          if (parsedVo) {
            parsedVo.narration = repairedNarration;
          } else {
            parsed.voiceover.push({ scene: clipNum, narration: repairedNarration });
          }
        }
        repairedClips.add(clipNum);
        repairedFields.add('voiceover');
      }
    } catch (err) {
      console.warn(`[OPC Targeted Repair] VO repair clip ${clipNum} warning:`, err.message);
    }
  }

  return {
    repairedClips: [...repairedClips].sort((a, b) => a - b),
    repairedFields: [...repairedFields]
  };
}

/**
 * Orkestrasi Gerbang Validasi Output Generate 3-Tingkat:
 * - Tingkat 1: Targeted Repair (tambal bagian bolong bila struktur storyboard utuh & klip bolong <= 2)
 * - Tingkat 2: Full Generate Retry (maks 1x regenerasi penuh via fullGenerateFn)
 * - Tingkat 3: Fail-Fast Gate (tandai generation_status='failed', jangan lanjut ke T2I / TTS / G-Labs)
 */
export async function runOpcGenerationValidationGate({
  initialState,
  campaign = {},
  tempCampaign = {},
  productData = null,
  brandConfig = null,
  visualOverrides = null,
  rowPayload = {},
  targetClips = 4,
  isCustomStoryboard = false,
  isCartoon = false,
  applyReplacements = (str) => str,
  sanitizeTimeOfDayLighting = (str) => str,
  cleanYoutubeTitle = (t) => t,
  runRepairGeminiFn,
  fullGenerateFn
}) {
  let state = { ...initialState };
  const repairClipsSet = new Set();
  const repairFieldsSet = new Set();
  let fullRetried = false;

  const validateCurrent = (s) => validatePillarGenerationCompleteness({
    parsed: s.parsed,
    newVideoPlan: s.newVideoPlan,
    campaign,
    targetClips,
    isCustomStoryboard,
    isCartoon,
    requireSyncedTopLevel: true
  });

  const tryTargetedRepair = async (s, validation) => {
    if (validation.ok || validation.structuralFailure) return validation;
    const repairOutcome = await runTargetedGenerationRepair({
      parsed: s.parsed,
      newVideoPlan: s.newVideoPlan,
      voiceover: s.voiceover,
      validation,
      campaign,
      tempCampaign,
      productData,
      brandConfig,
      visualOverrides,
      rowPayload,
      applyReplacements,
      sanitizeTimeOfDayLighting,
      cleanYoutubeTitle,
      runRepairGeminiFn
    });
    for (const c of repairOutcome.repairedClips) repairClipsSet.add(c);
    for (const f of repairOutcome.repairedFields) repairFieldsSet.add(f);
    return validateCurrent(s);
  };

  let valResult = validateCurrent(state);
  if (!valResult.ok) {
    valResult = await tryTargetedRepair(state, valResult);
  }

  if (!valResult.ok && typeof fullGenerateFn === 'function') {
    fullRetried = true;
    try {
      const regenerated = await fullGenerateFn();
      if (regenerated && regenerated.parsed && Array.isArray(regenerated.newVideoPlan)) {
        state = { ...regenerated };
        repairClipsSet.clear();
        repairFieldsSet.clear();
        valResult = validateCurrent(state);
        if (!valResult.ok) {
          valResult = await tryTargetedRepair(state, valResult);
        }
      }
    } catch (retryErr) {
      console.warn('[OPC Validation Gate] Full generate retry failed:', retryErr.message);
    }
  }

  const meta = {
    passed: valResult.ok,
    repaired_clips: [...repairClipsSet].sort((a, b) => a - b),
    repaired_fields: [...repairFieldsSet],
    full_retried: fullRetried,
    ...(valResult.ok ? {} : { missing: valResult.missing, summary: valResult.summary })
  };

  return {
    ok: valResult.ok,
    validation: valResult,
    meta,
    state
  };
}

