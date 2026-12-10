/**
 * Remotion Guard & Storyboard Timeline Calculator
 * 1. Global Remotion Composition Registry (ExplainerModularV1, HybridClipOverlayV1, ProductQuickSpecV1)
 * 2. Storyboard Validator + Claim Guard (reuses static-guard.js: 0 em-dash, forbidden phrases/claims, no_price_in_ads)
 * 3. Scene word density & Safe-Zone guards
 * 4. Draft (2.6 words/s) & Final (ffprobe audio duration synced) timeline builder
 */

import { validateStaticCompliance } from './static-guard.js';
import { wordTimingsToCaptions } from './remotion-captions.js';

export const DEFAULT_REMOTION_COMPOSITION_KEY = 'ExplainerModularV1';
export const DEFAULT_REMOTION_FPS = 30;
export const DEFAULT_WORDS_PER_SEC = 2.6;

export const REMOTION_ASPECT_RATIOS = Object.freeze({
  '9:16': { key: '9:16', width: 1080, height: 1920, label: '9:16 Reels / Shorts / TikTok (1080x1920)' },
  '4:5': { key: '4:5', width: 1080, height: 1350, label: '4:5 Feed Portrait (1080x1350)' }
});

export const ALLOWED_CAPTION_MODES = Object.freeze(['keyword_only', 'full_caption', 'off']);
export const ALLOWED_OVERLAY_TYPES = Object.freeze(['hook_card', 'chips', 'chat_bubble', 'badge', 'brand_cta', 'counter_card', 'none']);
export const ALLOWED_MEDIA_MODES = Object.freeze(['fullscreen', 'phone_frame']);
export const ALLOWED_BACKDROP_VARIANTS = Object.freeze(['grid_glow', 'particles', 'radar', 'minimal']);
export const ALLOWED_CAMERA_MOTIONS = Object.freeze(['zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'static']);

export const REMOTION_TEMPLATES = Object.freeze({
  ExplainerModularV1: {
    key: 'ExplainerModularV1',
    label: 'Explainer Modular v1',
    description: 'Video explainer 6 blok adegan modular (hook_card, problem_list, before_after, steps_flow, asset_showcase, brand_cta) dengan Brand Creative Identity, Google Fonts, CameraRig, SFX, dan mode subtitle keyword_only / full_caption.',
    supported_aspect_ratios: ['9:16', '4:5'],
    supported_blocks: ['hook_card', 'problem_list', 'before_after', 'steps_flow', 'asset_showcase', 'brand_cta'],
    supported_backdrop_variants: [...ALLOWED_BACKDROP_VARIANTS],
    supported_camera_motions: [...ALLOWED_CAMERA_MOTIONS],
    sfx_supported: true,
    whisper_captions_supported: true
  },
  HybridClipOverlayV1: {
    key: 'HybridClipOverlayV1',
    label: 'Hybrid Clip Overlay v1',
    description: 'Menggabungkan klip video AI/simulator (clip_url / demo_clips / phone_frame) dengan overlay hook_card, counter_card, chips, chat_bubble, badge, subtitle sinkron VO, logo brand, SFX, dan kartu CTA akhir.',
    supported_aspect_ratios: ['9:16', '4:5'],
    supported_overlays: [...ALLOWED_OVERLAY_TYPES],
    supported_media_modes: [...ALLOWED_MEDIA_MODES],
    supported_backdrop_variants: [...ALLOWED_BACKDROP_VARIANTS],
    supported_camera_motions: [...ALLOWED_CAMERA_MOTIONS],
    sfx_supported: true,
    whisper_captions_supported: true,
    scene_schema_hint: {
      required: ['voText'],
      optional: [
        'clip_url',
        'media_mode',
        'backdrop_clip_url',
        'overlay_type',
        'top_chip',
        'top_chip_tone',
        'title',
        'eyebrow',
        'chips',
        'ctaText',
        'duration_sec',
        'backdrop_variant',
        'camera_motion',
        'sfx_enabled',
        'highlight_words',
        'icon',
        'counter',
        'progress_pct',
        'bars'
      ]
    }
  },
  ProductQuickSpecV1: {
    key: 'ProductQuickSpecV1',
    label: 'Product Quick Spec v1',
    description: 'Motion graphics spesifikasi teknis, counter data, dan showcase visual untuk produk digital maupun katalog B2B tanpa biaya generasi AI video.',
    supported_aspect_ratios: ['9:16', '4:5'],
    supported_blocks: ['hook_card', 'spec_grid', 'application_list', 'asset_showcase', 'brand_cta'],
    supported_backdrop_variants: [...ALLOWED_BACKDROP_VARIANTS],
    supported_camera_motions: [...ALLOWED_CAMERA_MOTIONS],
    sfx_supported: true,
    whisper_captions_supported: true
  }
});

export function listRemotionTemplates() {
  return {
    templates: Object.values(REMOTION_TEMPLATES),
    aspect_ratios: Object.values(REMOTION_ASPECT_RATIOS),
    legacy_compositions: ['GarliBeeExplainer']
  };
}

export function getRemotionTemplate(compositionKey = DEFAULT_REMOTION_COMPOSITION_KEY) {
  const cleanKey = String(compositionKey || DEFAULT_REMOTION_COMPOSITION_KEY).trim();
  const tpl = REMOTION_TEMPLATES[cleanKey];
  if (!tpl) {
    const err = new Error(
      `Komposisi Remotion "${cleanKey}" tidak ditemukan. Tersedia: ${Object.keys(REMOTION_TEMPLATES).join(', ')}.`
    );
    err.code = 'REMOTION_TEMPLATE_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  return tpl;
}

export function normalizeRemotionAspectRatios(aspectRatios) {
  const rawList = Array.isArray(aspectRatios) && aspectRatios.length > 0
    ? aspectRatios
    : ['9:16', '4:5'];
  const deduped = [];
  for (const ar of rawList) {
    const clean = String(ar || '').trim();
    if (!REMOTION_ASPECT_RATIOS[clean]) {
      const err = new Error(
        `aspect_ratio "${ar}" tidak didukung oleh Remotion Modular v2. Pilih: ${Object.keys(REMOTION_ASPECT_RATIOS).join(', ')}.`
      );
      err.code = 'REMOTION_ASPECT_RATIO_INVALID';
      err.status = 400;
      throw err;
    }
    if (!deduped.includes(clean)) deduped.push(clean);
  }
  return deduped;
}

export function normalizeCaptionMode(mode, purpose = 'paid_ad') {
  const clean = String(mode || '').trim().toLowerCase();
  if (!clean) return purpose === 'paid_ad' ? 'keyword_only' : 'full_caption';
  if (clean === 'full') return 'full_caption';
  if (!ALLOWED_CAPTION_MODES.includes(clean)) {
    const err = new Error(`caption_mode "${mode}" tidak valid. Pilih: ${ALLOWED_CAPTION_MODES.join(', ')}.`);
    err.code = 'REMOTION_CAPTION_MODE_INVALID';
    err.status = 400;
    throw err;
  }
  return clean;
}

function extractVisualWordsForScene(scene = {}) {
  const textKeys = [
    'eyebrow', 'kicker', 'title', 'headline', 'subtitle', 'subheadline',
    'beforeLabel', 'before_label', 'beforeText', 'before_text',
    'afterLabel', 'after_label', 'afterText', 'after_text',
    'calloutBadge', 'calloutText', 'ctaText', 'cta_text', 'ctaTitle', 'cta_title',
    'tagline', 'noteText', 'badge_text', 'overlay_text', 'top_chip', 'topChip'
  ];
  const parts = [];
  for (const k of textKeys) {
    if (typeof scene[k] === 'string' && scene[k].trim()) {
      parts.push(scene[k].trim());
    }
  }
  if (scene.counter && typeof scene.counter === 'object') {
    for (const ck of ['label', 'prefix', 'suffix', 'progressLabel']) {
      if (typeof scene.counter[ck] === 'string' && scene.counter[ck].trim()) {
        parts.push(scene.counter[ck].trim());
      }
    }
  }
  for (const arrKey of ['steps', 'items', 'bullets', 'specs', 'chips', 'points']) {
    const list = scene[arrKey];
    if (Array.isArray(list)) {
      list.forEach(item => {
        if (typeof item === 'string') parts.push(item);
        else if (item && typeof item === 'object') {
          parts.push(item.title || item.label || item.key || '', item.sub || item.value || item.text || '');
        }
      });
    }
  }
  return parts
    .join(' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(Boolean);
}

/**
 * Validates storyboard structure, scene word limits, safe-zone compliance,
 * and Ad Compliance / Claim Guard.
 */
export function validateRemotionStoryboard({
  title = '',
  compositionKey = DEFAULT_REMOTION_COMPOSITION_KEY,
  aspectRatios = ['9:16', '4:5'],
  storyboard = {},
  identity = null,
  productMeta = null,
  purpose = 'paid_ad',
  noPriceInAds = undefined
} = {}) {
  getRemotionTemplate(compositionKey);
  const normalizedRatios = normalizeRemotionAspectRatios(aspectRatios);

  const issues = [];
  const sb = storyboard && typeof storyboard === 'object' ? storyboard : {};
  const scenes = Array.isArray(sb.scenes) && sb.scenes.length > 0
    ? sb.scenes
    : (Array.isArray(sb.clips) ? sb.clips : []);

  if (scenes.length < 2 || scenes.length > 10) {
    issues.push({
      path: 'storyboard.scenes',
      rule: 'SCENE_COUNT_INVALID',
      reason: `Jumlah adegan harus antara 2 sampai 10 (diterima: ${scenes.length}).`
    });
  }

  const safeZoneProfile = sb.safe_zone_profile || identity?.config_json?.safe_zone_profile || 'meta_default';
  if (sb.safe_zone_override === 'unsafe' || safeZoneProfile === 'none') {
    issues.push({
      path: 'storyboard.safe_zone_profile',
      rule: 'UNSAFE_ZONE_CONFIG',
      reason: 'Safe zone dilarang dinonaktifkan agar teks dan CTA tidak tertutup UI Reels/TikTok.'
    });
  }

  const cleanPurpose = String(purpose || 'paid_ad').trim().toLowerCase();

  scenes.forEach((sc, idx) => {
    if (!sc || typeof sc !== 'object') {
      issues.push({ path: `storyboard.scenes[${idx}]`, rule: 'INVALID_SCENE', reason: 'Adegan harus berupa objek.' });
      return;
    }

    const voText = String(sc.voText ?? sc.vo_text ?? sc.subtitle_text ?? '').trim();
    if (!voText && sb.require_vo !== false) {
      issues.push({
        path: `storyboard.scenes[${idx}].voText`,
        rule: 'VO_TEXT_REQUIRED',
        reason: 'Setiap adegan wajib memiliki voText atau subtitle_text.'
      });
    }

    if (sc.durationSec !== undefined || sc.duration_sec !== undefined) {
      const dur = Number(sc.durationSec ?? sc.duration_sec);
      if (!Number.isFinite(dur) || dur < 1.5 || dur > 20) {
        issues.push({
          path: `storyboard.scenes[${idx}].durationSec`,
          rule: 'SCENE_DURATION_INVALID',
          reason: `Durasi adegan harus antara 1.5 sampai 20 detik (diterima: ${sc.durationSec ?? sc.duration_sec}).`
        });
      }
    }

    if (compositionKey === 'HybridClipOverlayV1' && sc.overlay_type !== undefined) {
      const ov = String(sc.overlay_type).trim();
      if (!ALLOWED_OVERLAY_TYPES.includes(ov)) {
        issues.push({
          path: `storyboard.scenes[${idx}].overlay_type`,
          rule: 'OVERLAY_TYPE_INVALID',
          reason: `overlay_type "${ov}" tidak valid. Pilih: ${ALLOWED_OVERLAY_TYPES.join(', ')}.`
        });
      }
    }

    if (compositionKey === 'HybridClipOverlayV1') {
      const rawMediaMode = sc.media_mode ?? sc.mediaMode;
      if (rawMediaMode !== undefined && rawMediaMode !== null && String(rawMediaMode).trim() !== '') {
        const mm = String(rawMediaMode).trim().toLowerCase();
        if (!ALLOWED_MEDIA_MODES.includes(mm)) {
          issues.push({
            path: `storyboard.scenes[${idx}].media_mode`,
            rule: 'REMOTION_MEDIA_MODE_INVALID',
            reason: `media_mode "${rawMediaMode}" tidak valid. Pilih: ${ALLOWED_MEDIA_MODES.join(', ')}.`
          });
        }
      }
    }

    const rawBackdropVariant = sc.backdrop_variant ?? sc.backdropVariant;
    if (rawBackdropVariant !== undefined && rawBackdropVariant !== null && String(rawBackdropVariant).trim() !== '') {
      const bv = String(rawBackdropVariant).trim().toLowerCase();
      if (!ALLOWED_BACKDROP_VARIANTS.includes(bv)) {
        issues.push({
          path: `storyboard.scenes[${idx}].backdrop_variant`,
          rule: 'REMOTION_BACKDROP_VARIANT_INVALID',
          reason: `backdrop_variant "${rawBackdropVariant}" tidak valid. Pilih: ${ALLOWED_BACKDROP_VARIANTS.join(', ')}.`
        });
      }
    }

    const rawCameraMotion = sc.camera_motion ?? sc.cameraMotion;
    if (rawCameraMotion !== undefined && rawCameraMotion !== null && String(rawCameraMotion).trim() !== '') {
      const cm = String(rawCameraMotion).trim().toLowerCase();
      if (!ALLOWED_CAMERA_MOTIONS.includes(cm)) {
        issues.push({
          path: `storyboard.scenes[${idx}].camera_motion`,
          rule: 'REMOTION_CAMERA_MOTION_INVALID',
          reason: `camera_motion "${rawCameraMotion}" tidak valid. Pilih: ${ALLOWED_CAMERA_MOTIONS.join(', ')}.`
        });
      }
    }

    const visualWords = extractVisualWordsForScene(sc);
    const maxVisualWords = cleanPurpose === 'paid_ad' ? 28 : 42;
    if (visualWords.length > maxVisualWords) {
      issues.push({
        path: `storyboard.scenes[${idx}]`,
        rule: 'SCENE_TEXT_TOO_DENSE',
        reason: `Teks visual adegan ${idx + 1} (${visualWords.length} kata) melebihi batas ${maxVisualWords} kata.`
      });
    }
  });

  // Claim Guard + Paid Ad No-Price Guard (reused from static-guard.js)
  const compliance = validateStaticCompliance({
    title,
    payload: sb,
    caption: sb.caption || '',
    identity,
    productMeta,
    purpose: cleanPurpose,
    noPriceInAds
  });
  if (!compliance.passed) {
    issues.push(...compliance.issues);
  }

  return {
    passed: issues.length === 0,
    aspect_ratios: normalizedRatios,
    scene_count: scenes.length,
    issues
  };
}

/**
 * Estimates speech duration in seconds cleanly from Indonesian/English copy.
 */
export function estimateDraftDurationSec(text, explicitDurationSec = null, wordsPerSec = DEFAULT_WORDS_PER_SEC) {
  const numExplicit = Number(explicitDurationSec);
  if (Number.isFinite(numExplicit) && numExplicit >= 1.5 && numExplicit <= 20) {
    return Number(numExplicit.toFixed(2));
  }
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 3.0;
  const est = words.length / wordsPerSec + 0.7;
  return Number(Math.max(2.0, Math.min(20, est)).toFixed(2));
}

function buildLinearWordTimings(text, sceneStartSec, durationSec) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const usable = Math.max(0.4, durationSec - 0.15);
  const perWord = usable / words.length;
  return words.map((word, idx) => ({
    word,
    startSec: Number((sceneStartSec + idx * perWord).toFixed(3)),
    endSec: Number((sceneStartSec + (idx + 1) * perWord).toFixed(3))
  }));
}

/**
 * Synchronizes storyboard scenes against either draft speech estimates
 * or ffprobe-measured TTS studio audio segments so Audio == Visual 100%.
 */
export function computeRemotionTimeline({
  scenes = [],
  voMode = 'draft',
  measuredSegments = [],
  fps = DEFAULT_REMOTION_FPS,
  wordsPerSec = DEFAULT_WORDS_PER_SEC
} = {}) {
  const cleanMode = String(voMode || 'draft').trim().toLowerCase() === 'final' ? 'final' : 'draft';
  const safeFps = Number(fps) > 0 ? Number(fps) : DEFAULT_REMOTION_FPS;

  let cursorFrames = 0;
  const timelineScenes = (Array.isArray(scenes) ? scenes : []).map((sc, idx) => {
    const voText = String(sc?.voText ?? sc?.vo_text ?? sc?.subtitle_text ?? '').trim();
    const measured = Array.isArray(measuredSegments) ? measuredSegments[idx] : null;
    const padSec = measured && measured.padSec !== undefined ? Number(measured.padSec) : 0.25;

    let sceneDurationSec;
    if (cleanMode === 'final' && measured && Number(measured.durationSec) > 0) {
      sceneDurationSec = Number((Number(measured.durationSec) + Math.max(0, padSec)).toFixed(3));
    } else {
      sceneDurationSec = estimateDraftDurationSec(
        voText,
        sc?.durationSec ?? sc?.duration_sec,
        wordsPerSec
      );
    }

    const durationFrames = Math.max(45, Math.ceil(sceneDurationSec * safeFps));
    const startFrame = cursorFrames;
    const sceneStartSec = startFrame / safeFps;
    cursorFrames += durationFrames;

    let words = [];
    if (Array.isArray(measured?.wordTimings) && measured.wordTimings.length > 0) {
      words = measured.wordTimings.map(w => ({
        word: String(w.word || w.text || '').trim(),
        startSec: Number((sceneStartSec + Number(w.startSec ?? w.start ?? 0)).toFixed(3)),
        endSec: Number((sceneStartSec + Number(w.endSec ?? w.end ?? 0)).toFixed(3))
      })).filter(w => w.word);
    } else {
      const audioSpan = (cleanMode === 'final' && measured && Number(measured.durationSec) > 0)
        ? Number(measured.durationSec)
        : sceneDurationSec;
      words = buildLinearWordTimings(voText, sceneStartSec, audioSpan);
    }

    return {
      ...sc,
      id: sc.id || `scene_${idx + 1}`,
      voText,
      durationSec: Number((durationFrames / safeFps).toFixed(3)),
      startFrame,
      durationFrames,
      audioUrl: measured?.audioUrl || sc?.audioUrl || null,
      audioDurationSec: measured?.durationSec || null,
      words,
      captions: wordTimingsToCaptions(words, 0)
    };
  });

  const totalFrames = Math.max(safeFps * 2, cursorFrames);
  return {
    voMode: cleanMode,
    fps: safeFps,
    totalFrames,
    totalDurationSec: Number((totalFrames / safeFps).toFixed(2)),
    timelineScenes
  };
}
