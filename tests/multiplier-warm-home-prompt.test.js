process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { buildMultiplierPhase2Prompt } from '../lib/prompts.js';
import { buildMultiplierStartFrameRequest } from '../lib/multiplier-start-frame-request.js';
import { WARM_HOME_DEFAULTS } from '../lib/recipe-visual-styles.js';

after(() => {
  setTimeout(() => process.exit(0), 50).unref();
});

test('MT2: buildMultiplierPhase2Prompt applies warm_home_close_sequential, Shot A-E, no_vo, and visual affiliate bridging', () => {
  const prompt = buildMultiplierPhase2Prompt(
    [
      { scene: 1, visual_description: 'Smoothie mangga kental di gelas', narration_transcript: '' },
      { scene: 2, visual_description: 'Masukkan potongan mangga ke blender', narration_transcript: '' }
    ],
    {
      id: 'prod_madu_1',
      product_name: 'Madu Murni Nusantara',
      unique_selling_point: '100% madu murni alami tanpa pemanis tambahan',
      product_truth: 'Clear octagonal glass jar with wooden honey dipper and minimalist cream label',
      geometric_truth: 'Octagonal glass jar'
    },
    {
      clip_duration: 4,
      words_per_clip: '8-9 kata',
      visual_style_preset: 'Macrophotography',
      recipe_visual_style: 'warm_home_close_sequential',
      audio_engine_mode: 'no_vo',
      no_vo_audio_bed: 'native_sfx_ambience',
      on_screen_text_mode: 'short_caption_overlay'
    },
    {
      is_bridging_active: true,
      bridging_mode: 'select_existing',
      vo_product_mention: 'none',
      bridge_at_clip: 2,
      bridge_duration_clips: 1,
      target_clips_count: 8,
      visual_mode: 'hybrid_lock',
      productFilenameDeclare: 'prod_madu_1.png'
    },
    { isVsoActive: true, characterConcept: 'faceless' },
    {
      audio_engine_mode: 'no_vo',
      no_vo_audio_bed: 'native_sfx_ambience',
      on_screen_text_mode: 'short_caption_overlay',
      targetLanguage: 'id-ID',
      enable_tts: false
    }
  );

  assert.ok(prompt.includes('WARM HOME CLOSE & SEQUENTIAL MULTIPLIER MANDATE'));
  assert.ok(prompt.includes('Shot type A-E extreme close framing'));
  assert.ok(prompt.includes(WARM_HOME_DEFAULTS.environment));
  assert.ok(prompt.includes('0.0s-4.0s: (locked-off stable close camera'));
  assert.ok(prompt.includes('MANDAT MODE TANPA VOICEOVER'));
  assert.ok(prompt.includes('"shot_type": "D"'));
  assert.ok(prompt.includes('APPLIANCE COMPLETENESS'));
  assert.ok(prompt.includes('Madu Murni Nusantara'));
  assert.ok(prompt.includes('Clear octagonal glass jar'));
});

test('MT4: buildMultiplierStartFrameRequest preserves Shot A-E close framing for warm_home_close_sequential without chest-down override', () => {
  const res = buildMultiplierStartFrameRequest({
    clipIndex: 1,
    prompt: '(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Angle: [Shot type A-E extreme close framing]). [LAYER 2: SUBJECT] (Anchor: Delicate female hands stirring mango chunks in glass bowl), (Geometric Truth: strictly no product shown).',
    bridging: {
      is_bridging_active: true,
      bridge_at_clip: 2,
      bridge_duration_clips: 1,
      target_clips_count: 8
    },
    aesthetics: {
      characterConcept: 'faceless',
      recipe_visual_style: 'warm_home_close_sequential',
      aspect_ratio: '9:16'
    }
  });

  assert.equal(res.isBridgeClip, false);
  assert.ok(!res.providerRequest.prompt.includes('chest-down tabletop close-up framing cropped cleanly below collarbones'));
  assert.ok(res.providerRequest.prompt.includes('Shot type A-E extreme close framing'));
});

test('buildMultiplierPhase2Prompt supports Warm Home style cleanly with active VO (minimax_tts)', () => {
  const prompt = buildMultiplierPhase2Prompt(
    [{ scene: 1, visual_description: 'Adonan cokelat dituang ke loyang', narration_transcript: 'Bikin brownies lumer cepat!' }],
    { is_pure_storytelling: true, product_name: '' },
    {
      clip_duration: 5,
      words_per_clip: '12-15 kata',
      visual_style_preset: 'Macrophotography',
      recipe_visual_style: 'warm_home_close_sequential',
      audio_engine_mode: 'minimax_tts'
    },
    { is_bridging_active: false, target_clips_count: 5, visual_mode: 'hybrid_lock' },
    { isVsoActive: true, characterConcept: 'faceless' },
    { audio_engine_mode: 'minimax_tts', targetLanguage: 'id-ID', enable_tts: true }
  );

  assert.ok(prompt.includes('WARM HOME CLOSE & SEQUENTIAL MULTIPLIER MANDATE'));
  assert.ok(prompt.includes('VOICE-OVER SYNCED'));
  assert.ok(!prompt.includes('NO voice-over, NO music'));
  assert.ok(!prompt.includes('MANDAT MODE TANPA VOICEOVER'));
  assert.ok(prompt.includes('"narration_transcript": "Naskah suara yang dibaca voiceover'));
});
