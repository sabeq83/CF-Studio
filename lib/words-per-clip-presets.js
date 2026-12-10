/**
 * Centralized Presets & Helper for Words Per Clip (Batasan Kata per Klip) & Video Models
 * Calibrated against video duration physics (Omni Flash 4s, 6s, 8s, 10s & Veo 3.1 Lite 8s)
 */

export const VIDEO_MODELS = [
  { value: 'veo_31_lite', label: 'Google Veo 3.1 Lite (Standar Cepat)', supports10s: false },
  { value: 'veo_31_lite_relaxed', label: 'Google Veo 3.1 Lite Relaxed (Ultra)', supports10s: false },
  { value: 'omni_flash_12', label: '⚡ Google Veo Omni Flash 1.2 (Support 4s/6s/8s/10s)', supports10s: true }
];

export function isOmniFlashModel(model) {
  const m = String(model || '').trim().toLowerCase();
  return m === 'omni_flash_12' || m === 'omni_flash';
}

const RETIRED_VIDEO_MODEL_MAP = {
  omni_flash: 'omni_flash_12',
  veo_31_fast: 'veo_31_lite',
  veo_31_quality: 'veo_31_lite',
  veo_31_fast_relaxed: 'veo_31_lite_relaxed'
};

export function mapRetiredVideoModelId(model) {
  if (typeof model !== 'string') return model;
  const trimmed = model.trim();
  if (!trimmed) return model;
  return RETIRED_VIDEO_MODEL_MAP[trimmed.toLowerCase()] || model;
}

export function normalizeUiVideoModel(model) {
  const m = String(model || '').trim().toLowerCase();
  if (!m) return 'veo_31_lite';
  return RETIRED_VIDEO_MODEL_MAP[m] || model;
}

/**
 * Normalize top-level and visual_engine video_model fields on an operator preset object
 * without mutating the caller's object when replacements are needed.
 */
export function normalizePresetConfigVideoModels(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
  let next = config;
  const topMapped = mapRetiredVideoModelId(config.video_model);
  if (topMapped !== config.video_model) {
    next = { ...next, video_model: topMapped };
  }
  if (config.visual_engine && typeof config.visual_engine === 'object') {
    const veMapped = mapRetiredVideoModelId(config.visual_engine.video_model);
    if (veMapped !== config.visual_engine.video_model) {
      next = {
        ...next,
        visual_engine: { ...config.visual_engine, video_model: veMapped }
      };
    }
  }
  return next;
}

export const WORDS_PER_CLIP_CONFIG = {
  4: {
    default: '8-9 kata',
    options: [
      { value: '6-7 kata', label: '6-7 kata (Santai / Cinematic)' },
      { value: '8-9 kata', label: '8-9 kata (Standar UGC / Default)' },
      { value: '10-11 kata', label: '10-11 kata (Cepat / Punchy Hook)' }
    ]
  },
  6: {
    default: '12-14 kata',
    options: [
      { value: '10-11 kata', label: '10-11 kata (Santai / Cinematic)' },
      { value: '12-14 kata', label: '12-14 kata (Standar UGC / Default)' },
      { value: '15-16 kata', label: '15-16 kata (Cepat / Fast Promo)' }
    ]
  },
  8: {
    default: '17-19 kata',
    options: [
      { value: '15-16 kata', label: '15-16 kata (Santai / Cinematic)' },
      { value: '17-19 kata', label: '17-19 kata (Standar UGC / Default)' },
      { value: '20-22 kata', label: '20-22 kata (Cepat / Hard Sell)' }
    ]
  },
  10: {
    default: '22-24 kata',
    options: [
      { value: '18-20 kata', label: '18-20 kata (Santai / Cinematic)' },
      { value: '22-24 kata', label: '22-24 kata (Standar UGC / Default)' },
      { value: '25-28 kata', label: '25-28 kata (Cepat / Story Deep)' }
    ]
  }
};

export const ALL_WORDS_PER_CLIP_VALUES = [
  '6-7 kata', '8-9 kata', '10-11 kata',
  '12-14 kata', '15-16 kata', '17-19 kata',
  '18-20 kata', '20-22 kata', '20-24 kata',
  '22-24 kata', '25-28 kata'
];

export function getWordsPerClipOptions(duration = 8) {
  const dur = Number(duration) || 8;
  return WORDS_PER_CLIP_CONFIG[dur]?.options || WORDS_PER_CLIP_CONFIG[8].options;
}

export function getDefaultWordsPerClip(duration = 8) {
  const dur = Number(duration) || 8;
  return WORDS_PER_CLIP_CONFIG[dur]?.default || '17-19 kata';
}

/**
 * Menghitung jumlah segmen micro-pacing ideal per durasi klip video (interval 2s)
 * Contoh: 4s -> 2 segmen, 6s -> 3 segmen, 8s -> 4 segmen, 10s -> 5 segmen
 */
export function getMicroPacingSegmentCount(duration = 8) {
  const dur = Number(duration) || 8;
  return Math.max(1, Math.round(dur / 2));
}

/**
 * Menghasilkan template string Micro-Pacing terstruktur dinamis sesuai durasi klip
 * @param {number} duration - Durasi klip dalam detik (4, 6, 8, 10)
 * @param {boolean} isAudioSegmentEnabled - Apakah mode audio segmenting diaktifkan
 * @param {object} options - Opsi tambahan { hasTransitionLock: boolean, isGeneric: boolean, actionPlaceholder: string }
 */
export function getMicroPacingTemplate(duration = 8, isAudioSegmentEnabled = false, options = {}) {
  const dur = Number(duration) || 8;
  const count = getMicroPacingSegmentCount(dur);
  const segments = [];

  for (let i = 0; i < count; i++) {
    const startSec = i * 2;
    const endSec = Math.min((i + 1) * 2, dur);
    const startStr = String(startSec).padStart(2, '0');
    const endStr = String(endSec).padStart(2, '0');
    const timeTag = `[00:${startStr}-00:${endStr}]`;
    const isLast = (i === count - 1);
    const transitionLockTag = (isLast && options.hasTransitionLock) ? ' + [TRANSITION LOCK]' : '';

    if (isAudioSegmentEnabled) {
      segments.push(`(${timeTag}): (Visual Action: ...), (Audio Segment: \\"...\\")`);
    } else {
      const actionPlaceholder = options.actionPlaceholder || (options.isGeneric ? '[Move]' : '...');
      segments.push(`(${timeTag}): (Visual Action: ${actionPlaceholder}${transitionLockTag})`);
    }
  }

  return segments.join(', ') + '.';
}

