import fs from 'node:fs';
import path from 'node:path';
import {
  createTtsBatch,
  createTtsClip,
  getCompletedTtsBatches,
  getDb,
  getSetting,
  getTtsBatchWithClips,
  listTtsBatches,
  saveClipWordTimings,
  updateTtsClip
} from './db.js';
import { getActiveTenantId } from './tenant-context.js';
import {
  ELEVENLABS_EN_VOICES,
  ELEVENLABS_ID_VOICES,
  ELEVENLABS_MODELS,
  GEMINI_VOICES,
  MINIMAX_ENGLISH_VOICES,
  MINIMAX_VOICES,
  getAvailableVoices,
  getDefaultVoicePersona
} from './voice-constants.js';
import { prepareTtsSpeechText } from './tts-text-sanitizer.js';
import { generateMinimaxVO } from './minimax-tts.js';
import { generateElevenLabsVOWithTimestamps, resolveElevenLabsVoice } from './elevenlabs-tts.js';
import { callGeminiTtsApi } from './gemini.js';
import { convertPcmToWav } from './audio-helper.js';

export const TTS_PROVIDERS = ['minimax', 'elevenlabs', 'gemini'];
export const MAX_TTS_BATCH_CLIPS = 30;
export const MAX_INLINE_AUDIO_BASE64_BYTES = 5 * 1024 * 1024; // 5 MB

export function getAudioExtForProvider(provider) {
  return provider === 'minimax' || provider === 'elevenlabs' ? 'mp3' : 'wav';
}

export function getMimeTypeForExt(ext) {
  return String(ext).toLowerCase() === 'wav' ? 'audio/wav' : 'audio/mpeg';
}

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeLanguage(language) {
  return String(language || '').toLowerCase().startsWith('en') ? 'en-US' : 'id-ID';
}

function getUploadBaseDir() {
  return path.join(process.cwd(), 'public', 'uploads', 'tts-studio');
}

export function resolveTtsClipFilePath(audioPath) {
  if (!audioPath || typeof audioPath !== 'string') return null;
  const trimmed = audioPath.trim();
  if (!trimmed || trimmed.includes('..')) return null;

  const cleanRel = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
  if (cleanRel.startsWith('uploads/tts-studio/')) {
    const fileName = path.basename(cleanRel);
    if (!fileName || fileName === '.' || fileName === '..') return null;
    if (`uploads/tts-studio/${fileName}` !== cleanRel) return null;
    return path.join(process.cwd(), 'public', 'uploads', 'tts-studio', fileName);
  }
  if (cleanRel.startsWith('temp/')) {
    const fileName = path.basename(cleanRel);
    if (!fileName || fileName === '.' || fileName === '..') return null;
    if (`temp/${fileName}` !== cleanRel) return null;
    return path.join(process.cwd(), 'public', 'temp', fileName);
  }
  return null;
}

export async function getTenantTtsKeyStatus(tenantId) {
  const activeTenant = tenantId || getActiveTenantId();
  const hasTenant = Boolean(activeTenant && activeTenant !== '__none__');

  let hasMinimaxKey = Boolean(getSetting('minimax_api_key', false) || process.env.MINIMAX_API_KEY);
  let hasElevenlabsKey = Boolean(getSetting('elevenlabs_api_key', false) || process.env.ELEVENLABS_API_KEY);
  let hasGeminiKey = Boolean(getSetting('gemini_api_key', false) || process.env.GEMINI_API_KEY);

  if (hasTenant) {
    try {
      const db = getDb();
      if (!hasMinimaxKey) {
        const row = await db.prepare("SELECT setting_value FROM tenant_settings WHERE setting_key = 'minimax_api_key' AND tenant_id = ?").get(activeTenant);
        hasMinimaxKey = Boolean(row?.setting_value && String(row.setting_value).trim());
      }
      if (!hasElevenlabsKey) {
        const row = await db.prepare("SELECT setting_value FROM tenant_settings WHERE setting_key = 'elevenlabs_api_key' AND tenant_id = ?").get(activeTenant);
        hasElevenlabsKey = Boolean(row?.setting_value && String(row.setting_value).trim());
      }
      if (!hasGeminiKey) {
        const row = await db.prepare("SELECT COUNT(*)::int AS cnt FROM gemini_api_keys WHERE tenant_id = ? AND status = 'active'").get(activeTenant);
        hasGeminiKey = Number(row?.cnt || 0) > 0;
      }
    } catch (_) {
      // Abaikan jika tabel belum siap pada mode unit test offline
    }
  }

  return {
    minimax: hasMinimaxKey,
    elevenlabs: hasElevenlabsKey,
    gemini: hasGeminiKey
  };
}

export async function getTtsVoiceCatalog({ provider, language, tenantId } = {}) {
  const normalizedLang = language ? normalizeLanguage(language) : null;
  const keyStatus = await getTenantTtsKeyStatus(tenantId);

  const providers = {
    minimax: {
      id: 'minimax',
      label: 'MiniMax AI (Premium MP3)',
      output_format: 'mp3',
      key_configured: keyStatus.minimax,
      models: [
        { id: 'speech-2.8-turbo', name: 'Speech 2.8 Turbo', desc: 'Cepat dan stabil untuk produksi rutin' },
        { id: 'speech-2.8-hd', name: 'Speech 2.8 HD', desc: 'Mendukung tag micro-acting seperti (laughs) & <#1.0#>' }
      ],
      parameters: {
        speed: { min: 0.5, max: 2.0, default: 1.0 },
        volume: { min: 0.5, max: 1.5, default: 1.0 }
      },
      voices: normalizedLang
        ? { [normalizedLang]: getAvailableVoices('minimax', normalizedLang) }
        : { 'id-ID': MINIMAX_VOICES, 'en-US': MINIMAX_ENGLISH_VOICES }
    },
    elevenlabs: {
      id: 'elevenlabs',
      label: 'ElevenLabs TTS Engine (Ultra-Realistic MP3)',
      output_format: 'mp3',
      key_configured: keyStatus.elevenlabs,
      supports_custom_voice_id: true,
      models: ELEVENLABS_MODELS,
      parameters: {
        speed: { min: 0.7, max: 1.2, default: 1.0 },
        stability: { min: 0.0, max: 1.0, default: 0.5 },
        similarity_boost: { min: 0.0, max: 1.0, default: 0.75 }
      },
      voices: normalizedLang
        ? { [normalizedLang]: getAvailableVoices('elevenlabs', normalizedLang) }
        : { 'id-ID': ELEVENLABS_ID_VOICES, 'en-US': ELEVENLABS_EN_VOICES }
    },
    gemini: {
      id: 'gemini',
      label: 'Gemini TTS Engine (WAV)',
      output_format: 'wav',
      key_configured: keyStatus.gemini,
      models: [
        { id: 'gemini-2.5-flash-preview-tts', name: 'Gemini 2.5 Flash Preview TTS', desc: 'Output WAV 24kHz dengan opsi Native 8s Duration Control' }
      ],
      parameters: {
        speed: { min: 0.5, max: 2.0, default: 1.0 },
        volume: { min: 0.5, max: 1.5, default: 1.0 },
        gemini_8s: { type: 'boolean', default: true }
      },
      voices: {
        all: GEMINI_VOICES
      }
    }
  };

  if (provider) {
    const cleanProvider = String(provider).trim().toLowerCase();
    if (!TTS_PROVIDERS.includes(cleanProvider)) {
      const err = new Error(`Provider TTS tidak dikenal: "${provider}". Pilih salah satu: ${TTS_PROVIDERS.join(', ')}.`);
      err.status = 400;
      throw err;
    }
    return {
      provider: cleanProvider,
      language: normalizedLang || 'all',
      key_configured: keyStatus[cleanProvider],
      catalog: providers[cleanProvider]
    };
  }

  return {
    providers: Object.values(providers),
    key_status: keyStatus
  };
}

export function normalizeTtsRequestConfig(input = {}) {
  const provider = String(input.provider || input.provider_active || 'minimax').trim().toLowerCase();
  if (!TTS_PROVIDERS.includes(provider)) {
    const err = new Error(`Provider TTS tidak valid: "${provider}". Gunakan minimax, elevenlabs, atau gemini.`);
    err.status = 400;
    throw err;
  }

  const language = normalizeLanguage(input.language || input.target_language || 'id-ID');
  const rawVoice = String(input.custom_voice_id || input.elevenlabs_custom_voice_id || input.voice_persona || '').trim();

  let voicePersona;
  if (provider === 'elevenlabs') {
    voicePersona = resolveElevenLabsVoice(rawVoice || getDefaultVoicePersona('elevenlabs', language), language);
  } else {
    voicePersona = rawVoice || getDefaultVoicePersona(provider, language);
  }

  let model;
  if (provider === 'elevenlabs') {
    const candidate = String(input.model || input.elevenlabs_model || input.tts_model_quality || 'eleven_multilingual_v2').trim();
    const validIds = new Set(ELEVENLABS_MODELS.map(m => m.id));
    model = validIds.has(candidate) ? candidate : 'eleven_multilingual_v2';
  } else if (provider === 'gemini') {
    model = 'gemini-2.5-flash-preview-tts';
  } else {
    model = String(input.model || input.tts_model_quality || 'speech-2.8-turbo').trim() || 'speech-2.8-turbo';
  }

  const speed = provider === 'elevenlabs'
    ? Number(clampNumber(input.speed, 0.7, 1.2, 1.0).toFixed(2))
    : Number(clampNumber(input.speed, 0.5, 2.0, 1.0).toFixed(2));

  const volume = provider === 'elevenlabs'
    ? 1.0
    : Number(clampNumber(input.volume, 0.5, 1.5, 1.0).toFixed(2));

  const stability = provider === 'elevenlabs'
    ? Number(clampNumber(input.stability ?? input.elevenlabs_stability, 0.0, 1.0, 0.5).toFixed(2))
    : null;

  const similarityBoost = provider === 'elevenlabs'
    ? Number(clampNumber(input.similarity_boost ?? input.elevenlabs_similarity_boost, 0.0, 1.0, 0.75).toFixed(2))
    : null;

  const gemini8s = provider === 'gemini' ? Boolean(input.gemini_8s ?? input.gemini8s ?? false) : false;

  return {
    provider,
    language,
    voicePersona,
    model,
    speed,
    volume,
    stability,
    similarityBoost,
    gemini8s
  };
}

async function synthesizeSingleClipToFile({
  provider,
  text,
  voicePersona,
  language,
  model,
  speed,
  volume,
  stability,
  similarityBoost,
  gemini8s,
  outputPath
}) {
  const cleanText = prepareTtsSpeechText(text, { provider, modelQuality: model });
  if (!cleanText) {
    const err = new Error('Teks klip kosong setelah sanitasi tag.');
    err.status = 400;
    throw err;
  }

  if (provider === 'elevenlabs') {
    const res = await generateElevenLabsVOWithTimestamps(cleanText, voicePersona, outputPath, {
      language,
      model,
      speed,
      stability,
      similarity_boost: similarityBoost
    });
    return {
      wordTimings: Array.isArray(res?.wordTimings) ? res.wordTimings : [],
      wordTimingsSource: res?.source || 'elevenlabs_standard'
    };
  }

  if (provider === 'minimax') {
    await generateMinimaxVO(cleanText, voicePersona, outputPath, {
      language,
      speed,
      volume,
      model
    });
    return { wordTimings: [], wordTimingsSource: null };
  }

  if (gemini8s) {
    const { generateGeminiExact8sAudio } = await import('./gemini-8s-tts.js');
    await generateGeminiExact8sAudio(cleanText, voicePersona, outputPath);
    return { wordTimings: [], wordTimingsSource: null };
  }

  const rawPcm = await callGeminiTtsApi(cleanText, voicePersona, { speed, volume });
  const wavBuffer = convertPcmToWav(rawPcm, 24000);
  const targetDir = path.dirname(outputPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  fs.writeFileSync(outputPath, wavBuffer);
  return { wordTimings: [], wordTimingsSource: null };
}

function buildClipResponseShape(clipRow, provider, options = {}) {
  const ext = clipRow.audio_path && clipRow.audio_path.toLowerCase().endsWith('.wav')
    ? 'wav'
    : (clipRow.audio_path && clipRow.audio_path.toLowerCase().endsWith('.mp3')
      ? 'mp3'
      : getAudioExtForProvider(provider));
  const mimeType = getMimeTypeForExt(ext);
  const absPath = resolveTtsClipFilePath(clipRow.audio_path);
  let fileSizeBytes = null;
  let audioBase64 = undefined;

  if (absPath && fs.existsSync(absPath)) {
    try {
      const stat = fs.statSync(absPath);
      fileSizeBytes = stat.size;
      if (options.includeAudioBase64) {
        if (stat.size <= MAX_INLINE_AUDIO_BASE64_BYTES) {
          audioBase64 = fs.readFileSync(absPath).toString('base64');
        } else {
          audioBase64 = null;
        }
      }
    } catch (_) {}
  }

  let parsedTimings = undefined;
  let wordTimingsCount = 0;
  if (clipRow.word_timings_json) {
    try {
      const arr = JSON.parse(clipRow.word_timings_json);
      if (Array.isArray(arr)) {
        wordTimingsCount = arr.length;
        if (options.includeWordTimings) {
          parsedTimings = arr;
        }
      }
    } catch (_) {}
  }

  return {
    id: clipRow.id,
    clip_index: Number(clipRow.clip_index),
    source_text: clipRow.source_text,
    audio_path: clipRow.audio_path,
    mime_type: mimeType,
    file_size_bytes: fileSizeBytes,
    status: clipRow.status,
    word_timings_source: clipRow.word_timings_source || null,
    word_timings_count: wordTimingsCount,
    ...(clipRow.error ? { error: clipRow.error } : {}),
    ...(parsedTimings !== undefined ? { word_timings: parsedTimings } : {}),
    ...(audioBase64 !== undefined ? { audio_base64: audioBase64 } : {})
  };
}

export async function synthesizeTtsBatch(input = {}) {
  const rawClips = Array.isArray(input.clips) ? input.clips : [];
  const clips = rawClips.map(c => String(c ?? '').trim()).filter(Boolean);
  if (clips.length === 0) {
    const err = new Error('Input clips wajib dikirim sebagai array teks tidak kosong.');
    err.status = 400;
    throw err;
  }
  if (clips.length > MAX_TTS_BATCH_CLIPS) {
    const err = new Error(`Maksimal ${MAX_TTS_BATCH_CLIPS} klip per batch TTS.`);
    err.status = 400;
    throw err;
  }

  const config = normalizeTtsRequestConfig(input);
  const uploadDir = getUploadBaseDir();
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const batchId = `ttsb_${Date.now()}`;
  const activeTenant = getActiveTenantId();
  const tenantId = input.tenantId || (activeTenant && activeTenant !== '__none__' ? activeTenant : 'default_tenant');

  await createTtsBatch({
    id: batchId,
    tenant_id: tenantId,
    source_type: input.sourceType || input.source_type || 'manual',
    source_ref_id: input.sourceRefId || input.source_ref_id || null,
    provider_active: config.provider,
    voice_persona: config.voicePersona,
    config_speed: config.speed,
    config_volume: config.volume,
    tts_model_quality: config.model,
    language: config.language,
    elevenlabs_stability: config.stability,
    elevenlabs_similarity_boost: config.similarityBoost
  });

  const ext = getAudioExtForProvider(config.provider);
  const resultClips = [];
  const allowInlineBase64 = Boolean(input.includeAudioBase64) && clips.length === 1;

  for (let i = 0; i < clips.length; i++) {
    const clipId = `ttsc_${Date.now()}_${i}`;
    const text = clips[i];
    const fileName = `tts_studio_${batchId}_clip_${i}.${ext}`;
    const localPath = path.join(uploadDir, fileName);
    const publicPath = `/uploads/tts-studio/${fileName}`;

    await createTtsClip({
      id: clipId,
      batch_id: batchId,
      clip_index: i,
      source_text: text,
      audio_path: publicPath,
      status: 'processing'
    });

    try {
      const synthRes = await synthesizeSingleClipToFile({
        provider: config.provider,
        text,
        voicePersona: config.voicePersona,
        language: config.language,
        model: config.model,
        speed: config.speed,
        volume: config.volume,
        stability: config.stability,
        similarityBoost: config.similarityBoost,
        gemini8s: config.gemini8s,
        outputPath: localPath
      });

      await updateTtsClip(clipId, { status: 'completed' });
      let timingsJson = null;
      if (synthRes.wordTimings && synthRes.wordTimings.length > 0) {
        await saveClipWordTimings(clipId, synthRes.wordTimings, synthRes.wordTimingsSource);
        timingsJson = JSON.stringify(synthRes.wordTimings);
      }

      resultClips.push(buildClipResponseShape({
        id: clipId,
        clip_index: i,
        source_text: text,
        audio_path: publicPath,
        status: 'completed',
        word_timings_json: timingsJson,
        word_timings_source: synthRes.wordTimingsSource
      }, config.provider, {
        includeWordTimings: Boolean(input.includeWordTimings),
        includeAudioBase64: allowInlineBase64
      }));
    } catch (err) {
      console.error(`[TTS Studio] Gagal sintesis klip ${i} batch ${batchId}:`, err);
      await updateTtsClip(clipId, { status: 'failed' });
      resultClips.push({
        id: clipId,
        clip_index: i,
        source_text: text,
        audio_path: publicPath,
        mime_type: getMimeTypeForExt(ext),
        file_size_bytes: null,
        status: 'failed',
        word_timings_source: null,
        word_timings_count: 0,
        error: err.message
      });
    }
  }

  return {
    batch: {
      id: batchId,
      tenant_id: tenantId,
      source_type: input.sourceType || input.source_type || 'manual',
      source_ref_id: input.sourceRefId || input.source_ref_id || null,
      provider_active: config.provider,
      voice_persona: config.voicePersona,
      language: config.language,
      tts_model_quality: config.model,
      config_speed: config.speed,
      config_volume: config.volume,
      elevenlabs_stability: config.stability,
      elevenlabs_similarity_boost: config.similarityBoost
    },
    clips: resultClips
  };
}

export async function regenerateTtsBatchClip(input = {}) {
  const batchId = String(input.batchId || input.batch_id || '').trim();
  const clipIndex = Number(input.clipIndex ?? input.clip_index);
  if (!batchId || !Number.isInteger(clipIndex) || clipIndex < 0) {
    const err = new Error('batch_id dan clip_index (>= 0) wajib valid.');
    err.status = 400;
    throw err;
  }

  const batch = await getTtsBatchWithClips(batchId);
  if (!batch) {
    const err = new Error(`Batch TTS '${batchId}' tidak ditemukan pada tenant aktif.`);
    err.status = 404;
    throw err;
  }

  const existingClip = (batch.clips || []).find(c => Number(c.clip_index) === clipIndex);
  const textToRender = String(input.text ?? existingClip?.source_text ?? '').trim();
  if (!textToRender) {
    const err = new Error(`Teks untuk klip ${clipIndex} tidak ditemukan.`);
    err.status = 400;
    throw err;
  }

  const config = normalizeTtsRequestConfig({
    provider: input.provider || batch.provider_active,
    language: input.language || batch.language || 'id-ID',
    voice_persona: input.voicePersona || input.voice_persona || batch.voice_persona,
    custom_voice_id: input.custom_voice_id || input.elevenlabs_custom_voice_id,
    model: input.model || batch.tts_model_quality,
    speed: input.speed !== undefined ? input.speed : batch.config_speed,
    volume: input.volume !== undefined ? input.volume : batch.config_volume,
    stability: input.stability !== undefined ? input.stability : batch.elevenlabs_stability,
    similarity_boost: input.similarityBoost !== undefined ? input.similarityBoost : batch.elevenlabs_similarity_boost,
    gemini_8s: input.gemini8s !== undefined ? input.gemini8s : false
  });

  const uploadDir = getUploadBaseDir();
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const ext = getAudioExtForProvider(config.provider);
  const fileName = `tts_studio_${batchId}_clip_${clipIndex}.${ext}`;
  const localPath = path.join(uploadDir, fileName);
  const publicPath = `/uploads/tts-studio/${fileName}`;

  let finalClipId = existingClip?.id;
  if (finalClipId) {
    await updateTtsClip(finalClipId, {
      status: 'processing',
      source_text: textToRender,
      audio_path: publicPath
    });
  } else {
    finalClipId = `ttsc_${Date.now()}_${clipIndex}`;
    await createTtsClip({
      id: finalClipId,
      batch_id: batchId,
      clip_index: clipIndex,
      source_text: textToRender,
      audio_path: publicPath,
      status: 'processing'
    });
  }

  try {
    const synthRes = await synthesizeSingleClipToFile({
      provider: config.provider,
      text: textToRender,
      voicePersona: config.voicePersona,
      language: config.language,
      model: config.model,
      speed: config.speed,
      volume: config.volume,
      stability: config.stability,
      similarityBoost: config.similarityBoost,
      gemini8s: config.gemini8s,
      outputPath: localPath
    });

    await updateTtsClip(finalClipId, { status: 'completed' });
    let timingsJson = null;
    if (synthRes.wordTimings && synthRes.wordTimings.length > 0) {
      await saveClipWordTimings(finalClipId, synthRes.wordTimings, synthRes.wordTimingsSource);
      timingsJson = JSON.stringify(synthRes.wordTimings);
    }

    return {
      batch_id: batchId,
      clip: buildClipResponseShape({
        id: finalClipId,
        clip_index: clipIndex,
        source_text: textToRender,
        audio_path: publicPath,
        status: 'completed',
        word_timings_json: timingsJson,
        word_timings_source: synthRes.wordTimingsSource
      }, config.provider, {
        includeWordTimings: Boolean(input.includeWordTimings),
        includeAudioBase64: Boolean(input.includeAudioBase64)
      })
    };
  } catch (err) {
    await updateTtsClip(finalClipId, { status: 'failed' });
    err.status = err.status || 500;
    throw err;
  }
}

export async function listTtsBatchesForApi({ provider, limit = 20, includeClips = false } = {}) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const rawBatches = includeClips ? await getCompletedTtsBatches() : await listTtsBatches();
  const filtered = provider
    ? rawBatches.filter(b => String(b.provider_active || '').toLowerCase() === String(provider).toLowerCase())
    : rawBatches;
  const sliced = filtered.slice(0, safeLimit);

  if (includeClips) {
    return sliced.map(b => ({
      ...b,
      clips: (b.clips || []).map(c => buildClipResponseShape(c, b.provider_active))
    }));
  }

  const db = getDb();
  return Promise.all(sliced.map(async b => {
    const counts = await db.prepare(`
      SELECT
        COUNT(*)::int AS total_clips,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)::int AS completed_clips,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END)::int AS failed_clips
      FROM tts_studio_clips
      WHERE batch_id = ?
    `).get(b.id);
    return {
      ...b,
      total_clips: Number(counts?.total_clips || 0),
      completed_clips: Number(counts?.completed_clips || 0),
      failed_clips: Number(counts?.failed_clips || 0)
    };
  }));
}

export async function getTtsBatchDetailForApi({
  batchId,
  includeWordTimings = false,
  clipIndex = undefined,
  includeAudioBase64 = false
} = {}) {
  const batch = await getTtsBatchWithClips(batchId);
  if (!batch) {
    const err = new Error(`Batch TTS '${batchId}' tidak ditemukan pada tenant aktif.`);
    err.status = 404;
    throw err;
  }

  const targetClipIdx = clipIndex !== undefined && clipIndex !== null && clipIndex !== ''
    ? Number(clipIndex)
    : null;

  const clips = (batch.clips || [])
    .filter(c => targetClipIdx === null || Number(c.clip_index) === targetClipIdx)
    .map(c => buildClipResponseShape(c, batch.provider_active, {
      includeWordTimings,
      includeAudioBase64: Boolean(includeAudioBase64) && targetClipIdx !== null
    }));

  return {
    batch: {
      id: batch.id,
      tenant_id: batch.tenant_id || 'default_tenant',
      source_type: batch.source_type,
      source_ref_id: batch.source_ref_id,
      provider_active: batch.provider_active,
      voice_persona: batch.voice_persona,
      language: batch.language || 'id-ID',
      tts_model_quality: batch.tts_model_quality,
      config_speed: batch.config_speed,
      config_volume: batch.config_volume,
      elevenlabs_stability: batch.elevenlabs_stability ?? null,
      elevenlabs_similarity_boost: batch.elevenlabs_similarity_boost ?? null,
      created_at: batch.created_at
    },
    clips
  };
}
