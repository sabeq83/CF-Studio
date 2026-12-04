/**
 * Multiplier Audio Config Normalizer & Synchronizer
 * Memastikan kompatibilitas dual-casing (camelCase & snake_case)
 * agar perubahan slider / workflow rendering tidak mereset voice persona.
 */

export function normalizeAudioConfig(rawInput) {
  let raw = rawInput;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw || '{}');
    } catch (_) {
      raw = {};
    }
  }
  raw = raw || {};

  const voiceProvider = raw.voice_provider || raw.voiceProvider || 'minimax';
  const voicePersona = raw.voice_persona || raw.voicePersona || (voiceProvider === 'gemini' ? 'Kore' : 'Indonesian_casual_reporter_vv2');
  const voiceSpeed = raw.voice_speed !== undefined ? Number(raw.voice_speed) : (raw.voiceSpeed !== undefined ? Number(raw.voiceSpeed) : 1.0);
  const voiceVolume = raw.voice_volume !== undefined ? Number(raw.voice_volume) : (raw.voiceVolume !== undefined ? Number(raw.voiceVolume) : 1.0);
  const audioEngineMode = raw.audio_engine_mode || raw.audioEngineMode || 'minimax_tts';
  const noVoAudioBed = raw.no_vo_audio_bed || raw.noVoAudioBed || 'native_sfx_ambience';
  const onScreenTextMode = raw.on_screen_text_mode || raw.onScreenTextMode || 'short_caption_overlay';
  const googleVoicePersona = raw.google_voice_persona || raw.googleVoicePersona || 'Kore';
  const enableNativeSfx = raw.enable_native_sfx !== undefined ? Boolean(raw.enable_native_sfx) : true;
  const enableNativeAmbience = raw.enable_native_ambience !== undefined ? Boolean(raw.enable_native_ambience) : true;
  const antiMusicGuardrail = raw.anti_music_guardrail !== undefined ? Boolean(raw.anti_music_guardrail) : true;
  const isTtsOptional = audioEngineMode === 'no_vo' || audioEngineMode === 'native_veo';
  const enableTts = isTtsOptional
    ? false
    : (raw.enable_tts !== undefined ? Boolean(raw.enable_tts) : (raw.enableTts !== undefined ? Boolean(raw.enableTts) : true));
  const enableGlabs = raw.enable_glabs !== undefined ? Boolean(raw.enable_glabs) : (raw.enableGlabs !== undefined ? Boolean(raw.enableGlabs) : true);
  const enableFfmpeg = raw.enable_ffmpeg !== undefined ? Boolean(raw.enable_ffmpeg) : (raw.enableFfmpeg !== undefined ? Boolean(raw.enableFfmpeg) : true);
  const ffmpegSyncOption = raw.ffmpeg_sync_option || raw.ffmpegSyncOption || 'smart_sync';
  const ffmpegVideoScale = raw.ffmpeg_video_scale !== undefined ? Number(raw.ffmpeg_video_scale) : (raw.ffmpegVideoScale !== undefined ? Number(raw.ffmpegVideoScale) : 1.1);
  const ffmpegSfxVolume = raw.ffmpeg_sfx_volume !== undefined ? Number(raw.ffmpeg_sfx_volume) : (raw.ffmpegSfxVolume !== undefined ? Number(raw.ffmpegSfxVolume) : 0.00);
  const ffmpegBgmVolume = raw.ffmpeg_bgm_volume !== undefined ? Number(raw.ffmpeg_bgm_volume) : (raw.ffmpegBgmVolume !== undefined ? Number(raw.ffmpegBgmVolume) : 0.00);

  return {
    ...raw,
    audio_engine_mode: audioEngineMode,
    audioEngineMode,
    no_vo_audio_bed: noVoAudioBed,
    noVoAudioBed,
    on_screen_text_mode: onScreenTextMode,
    onScreenTextMode,
    google_voice_persona: googleVoicePersona,
    googleVoicePersona,
    enable_native_sfx: enableNativeSfx,
    enable_native_ambience: enableNativeAmbience,
    anti_music_guardrail: antiMusicGuardrail,
    voice_provider: voiceProvider,
    voiceProvider,
    voice_persona: voicePersona,
    voicePersona,
    voice_speed: voiceSpeed,
    voiceSpeed,
    voice_volume: voiceVolume,
    voiceVolume,
    enable_tts: enableTts,
    enableTts,
    enable_glabs: enableGlabs,
    enableGlabs,
    enable_ffmpeg: enableFfmpeg,
    enableFfmpeg,
    ffmpeg_sync_option: ffmpegSyncOption,
    ffmpegSyncOption,
    ffmpeg_video_scale: ffmpegVideoScale,
    ffmpegVideoScale,
    ffmpeg_sfx_volume: ffmpegSfxVolume,
    ffmpegSfxVolume,
    ffmpeg_bgm_volume: ffmpegBgmVolume,
    ffmpegBgmVolume
  };
}

export function syncAudioConfigKeyValue(currentConfig, key, value) {
  const normalized = normalizeAudioConfig(currentConfig);
  const updated = { ...normalized, [key]: value };

  if (key === 'audio_engine_mode') {
    updated.audioEngineMode = value;
    if (value === 'native_veo' || value === 'no_vo') {
      updated.enable_tts = false;
      updated.enableTts = false;
    } else if (value === 'minimax_tts') {
      updated.enable_tts = true;
      updated.enableTts = true;
    }
  }
  if (key === 'audioEngineMode') updated.audio_engine_mode = value;
  if (key === 'no_vo_audio_bed') updated.noVoAudioBed = value;
  if (key === 'noVoAudioBed') updated.no_vo_audio_bed = value;
  if (key === 'on_screen_text_mode') updated.onScreenTextMode = value;
  if (key === 'onScreenTextMode') updated.on_screen_text_mode = value;
  if (key === 'google_voice_persona') updated.googleVoicePersona = value;
  if (key === 'googleVoicePersona') updated.google_voice_persona = value;
  if (key === 'voice_provider') updated.voiceProvider = value;
  if (key === 'voiceProvider') updated.voice_provider = value;
  if (key === 'voice_persona') updated.voicePersona = value;
  if (key === 'voicePersona') updated.voice_persona = value;
  if (key === 'voice_speed') updated.voiceSpeed = Number(value);
  if (key === 'voiceSpeed') updated.voice_speed = Number(value);
  if (key === 'voice_volume') updated.voiceVolume = Number(value);
  if (key === 'voiceVolume') updated.voice_volume = Number(value);
  if (key === 'enable_tts') updated.enableTts = Boolean(value);
  if (key === 'enableTts') updated.enable_tts = Boolean(value);
  if (key === 'enable_glabs') updated.enableGlabs = Boolean(value);
  if (key === 'enableGlabs') updated.enable_glabs = Boolean(value);
  if (key === 'enable_ffmpeg') updated.enableFfmpeg = Boolean(value);
  if (key === 'enableFfmpeg') updated.enable_ffmpeg = Boolean(value);
  if (key === 'ffmpeg_sync_option') updated.ffmpegSyncOption = value;
  if (key === 'ffmpegSyncOption') updated.ffmpeg_sync_option = value;
  if (key === 'ffmpeg_video_scale') updated.ffmpegVideoScale = Number(value);
  if (key === 'ffmpegVideoScale') updated.ffmpeg_video_scale = Number(value);

  return updated;
}
