import { test } from 'node:test';
import assert from 'node:assert/strict';
import { determineSmartSyncOption } from '../lib/smart-sync-engine.js';
import { normalizeAudioConfig, syncAudioConfigKeyValue } from '../lib/multiplier-audio-config.js';
import { buildPresetHydratedGlobalFields } from '../lib/operator-presets.js';

test('1. determineSmartSyncOption guards against null/missing audio or video paths', async () => {
  const noAudio = await determineSmartSyncOption({
    videoPath: '/tmp/nonexistent-video.mp4',
    audioPath: null
  });
  assert.equal(noAudio, 'shortest', 'Null audioPath must return shortest without invoking ffprobe');

  const noVideo = await determineSmartSyncOption({
    videoPath: '',
    audioPath: '/tmp/nonexistent-audio.mp3'
  });
  assert.equal(noVideo, 'shortest', 'Empty videoPath must return shortest without invoking ffprobe');
});

test('2. multiplier-audio-config preserves native_veo persona & flags across updates', () => {
  const normalized = normalizeAudioConfig({
    audio_engine_mode: 'native_veo',
    google_voice_persona: 'Leda',
    enable_native_sfx: false,
    enable_native_ambience: true,
    anti_music_guardrail: false
  });

  assert.equal(normalized.audio_engine_mode, 'native_veo');
  assert.equal(normalized.enable_tts, false, 'native_veo disables external TTS');
  assert.equal(normalized.google_voice_persona, 'Leda');
  assert.equal(normalized.enable_native_sfx, false);
  assert.equal(normalized.enable_native_ambience, true);
  assert.equal(normalized.anti_music_guardrail, false);

  const switchedToTts = syncAudioConfigKeyValue(normalized, 'audio_engine_mode', 'minimax_tts');
  assert.equal(switchedToTts.audio_engine_mode, 'minimax_tts');
  assert.equal(switchedToTts.enable_tts, true, 'minimax_tts enables external TTS');
  assert.equal(switchedToTts.google_voice_persona, 'Leda', 'Persona preference stays preserved');

  const personaChanged = syncAudioConfigKeyValue(switchedToTts, 'google_voice_persona', 'Charon');
  assert.equal(personaChanged.google_voice_persona, 'Charon');
});

test('3. buildPresetHydratedGlobalFields forwards native_veo persona & flags from preset', () => {
  const fields = buildPresetHydratedGlobalFields({
    effectivePresetKey: 'nutribake_recipe_dapur_hangat_gtts',
    presetConfig: {
      workflow: {
        audio_engine_mode: 'native_veo',
        google_voice_persona: 'Leda',
        enable_native_sfx: true,
        enable_native_ambience: false,
        anti_music_guardrail: true,
        no_vo_audio_bed: 'native_sfx_ambience',
        on_screen_text_mode: 'burnt_in_safe'
      }
    }
  });

  assert.equal(fields.audio_engine_mode, 'native_veo');
  assert.equal(fields.google_voice_persona, 'Leda');
  assert.equal(fields.enable_native_sfx, 1);
  assert.equal(fields.enable_native_ambience, 0);
  assert.equal(fields.anti_music_guardrail, 1);
});
