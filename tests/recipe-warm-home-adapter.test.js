import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecipeCreativePrompts, processRecipeCampaignCreative } from '../lib/recipe-production-adapter.js';
import { compileVeoAmbientOnlyPrompt, sanitizeAsmrSfxCue } from '../lib/veo-native-audio.js';
import { buildPlaywrightAudioMix } from '../lib/finishing-overlay-renderer.js';
import { buildMultiplierPhase2Prompt } from '../lib/prompts.js';

function makeBaseItem(recipeVisualStyle = 'default') {
  return {
    id: 'item_test_warm_1',
    campaign_id: 'camp_test_warm_1',
    custom_prompt_summary: 'Cookie Pie Lumer',
    row_creative_payload: JSON.stringify({
      title: 'Cookie Pie Lumer',
      category: 'kue',
      hook: 'Cookie pie lumer renyah!',
      recipe_visual_style: recipeVisualStyle,
      cta: 'Simpan resepnya!'
    })
  };
}

test('T4: buildRecipeCreativePrompts applies warm_home_close_sequential and no_vo rules', () => {
  const res = buildRecipeCreativePrompts({
    item: makeBaseItem('warm_home_close_sequential'),
    campaign: {
      id: 'camp_test_warm_1',
      target_clips_count: 8,
      clip_duration: 4,
      target_language: 'id-ID',
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'no_vo',
      no_vo_audio_bed: 'native_sfx_ambience',
      on_screen_text_mode: 'short_caption_overlay',
      enable_tts: 0
    }
  });

  const combined = `${res.systemInstruction}\n${res.prompt}`;
  assert.equal(res.isWarmHome, true);
  assert.equal(res.isNoVoMode, true);
  assert.ok(combined.includes('RECIPE VISUAL STYLE: WARM HOME KITCHEN'));
  assert.ok(combined.includes('Top-down 90deg bowl-fill'));
  assert.ok(combined.includes('Extreme texture macro'));
  assert.ok(combined.includes('MANDAT MODE TANPA VOICEOVER'));
  assert.ok(combined.includes('ambient_sfx_cue'));
  assert.ok(combined.includes('extreme_close_multi_shot'));
  assert.ok(combined.includes('warm_home_authentic'));
  assert.ok(!combined.includes('Phase One XF IQ4'), 'Warm home prompt must not enforce Phase One studio lens');
  assert.ok(!combined.includes('Top-down 45-degree tabletop macro'), 'Warm home prompt must not enforce 45-degree wide framing');
});

test('T4: processRecipeCampaignCreative with mocked Gemini produces no_vo scenes with ambient_sfx_cue and skips VO gate', async () => {
  const scenes = Array.from({ length: 8 }, (_, idx) => ({
    index: idx + 1,
    scene_function: idx === 0 ? 'hook' : idx === 7 ? 'cta' : 'cooking_step',
    duration_seconds: 4,
    shot_type: ['D', 'A', 'A', 'C', 'C', 'B', 'B', 'E'][idx],
    visual_action: `Aksi dekat langkah ${idx + 1} di mangkuk kayu yang sama`,
    on_screen_text: idx === 0 ? 'Cookie Pie Lumer' : idx === 7 ? 'Simpan resepnya!' : '',
    voice_over: idx === 0 ? 'LLM accidentally generated VO' : '',
    ambient_sfx_cue: `ASMR sound step ${idx + 1}`,
    sfx_prompt: `ASMR sound step ${idx + 1}`,
    t2i_prompt: `(VERTICAL 9:16) Shot type ${['D', 'A', 'A', 'C', 'C', 'B', 'B', 'E'][idx]} warm home kitchen`,
    i2v_prompt: `(VERTICAL 9:16) 0.0s-4.0s brisk continuous action ${idx + 1}`,
    recipe_step_indices: [1],
    product_ids: []
  }));

  const mockResponse = JSON.stringify({
    recipe: {
      title: 'Cookie Pie Lumer',
      servings: 4,
      prep_minutes: 10,
      cook_minutes: 25,
      ingredients: [{ name: 'Mentega', amount: '200', unit: 'gr' }],
      steps: [{ index: 1, instruction: 'Aduk bahan dan panggang hingga kecokelatan.' }],
      tips: ['Sajikan hangat.']
    },
    scenes,
    video_dna: { visual_style: 'warm_home_authentic', camera_angle: 'extreme_close_multi_shot' },
    social_media_package: { cta: 'Simpan resepnya!', hashtags: ['#CookiePie'] }
  });

  let persistedPayload = null;
  const out = await processRecipeCampaignCreative({
    item: makeBaseItem('warm_home_close_sequential'),
    campaign: {
      id: 'camp_test_warm_1',
      target_clips_count: 8,
      clip_duration: 4,
      target_language: 'id-ID',
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'no_vo',
      no_vo_audio_bed: 'native_sfx_ambience',
      on_screen_text_mode: 'short_caption_overlay',
      enable_tts: 0,
      vo_quality_gate: 'enforce'
    },
    generateFn: async () => mockResponse,
    persistFn: async (_id, data) => {
      persistedPayload = data;
    }
  });

  assert.equal(out.success, true);
  assert.equal(out.package.scenes.length, 8);
  assert.ok(out.package.scenes.every(s => s.voice_over === ''));
  assert.equal(out.package.scenes[0].on_screen_text, 'Cookie Pie Lumer');
  assert.equal(out.package.storyboard[0].shot_type, 'D');
  assert.equal(out.package.voiceover[3].ambient_sfx_cue, 'ASMR sound step 4');
  assert.equal(out.package.no_vo_audio_bed, 'native_sfx_ambience');
  assert.equal(out.package.on_screen_text_mode, 'short_caption_overlay');
  assert.equal(out.package.recipe_visual_style, 'warm_home_close_sequential');
  assert.equal(out.package.video_dna.camera_angle, 'extreme_close_multi_shot');
  assert.equal(persistedPayload.vo_quality_status, 'skipped');
});

test('compileVeoAmbientOnlyPrompt omits room tone and hum when withAmbience is false', () => {
  const dryPrompt = compileVeoAmbientOnlyPrompt({
    basePrompt: 'Close-up spoon tapping chocolate shell',
    sfxCue: 'Crisp chocolate crack with brass spoon',
    withSfx: true,
    withAmbience: false,
    antiMusic: true
  });
  assert.ok(dryPrompt.includes('ZERO continuous background hum'));
  assert.ok(dryPrompt.includes('ZERO room tone'));
  assert.ok(!dryPrompt.includes('[AMBIENCE]'));

  const ambientPrompt = compileVeoAmbientOnlyPrompt({
    basePrompt: 'Interior sunlight on linen curtains',
    sfxCue: 'Soft linen rustle',
    withSfx: true,
    withAmbience: true,
    antiMusic: true
  });
  assert.ok(ambientPrompt.includes('[AMBIENCE]'));
});

test('T6: default recipe_campaign prompt preserves legacy Phase One 45-degree optics and hook fidelity', () => {
  const res = buildRecipeCreativePrompts({
    item: makeBaseItem('default'),
    campaign: {
      id: 'camp_legacy_1',
      target_clips_count: 6,
      clip_duration: 4,
      target_language: 'en-US',
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'minimax_tts',
      enable_tts: 1
    }
  });

  const combined = `${res.systemInstruction}\n${res.prompt}`;
  assert.equal(res.isWarmHome, false);
  assert.equal(res.isNoVoMode, false);
  assert.ok(combined.includes('Phase One XF IQ4 (150MP)'));
  assert.ok(combined.includes('Top-down 45-degree tabletop macro'));
  assert.ok(combined.includes('PLANNER HOOK FIDELITY (CRITICAL)'));
  assert.ok(combined.includes('top_down_45_degree_tabletop_macro'));
  assert.ok(!combined.includes('RECIPE VISUAL STYLE: WARM HOME KITCHEN'));
  assert.ok(!combined.includes('MANDAT MODE TANPA VOICEOVER'));
});

test('Blender completeness: smoothie recipe prompt specifies complete countertop blender with motor base & lid, not naked jar', () => {
  const res = buildRecipeCreativePrompts({
    item: {
      id: 'item_smoothie_1',
      campaign_id: 'camp_smoothie_1',
      custom_prompt_summary: 'Watermelon Mint Smoothie',
      row_creative_payload: JSON.stringify({
        title: 'Watermelon Mint Smoothie',
        category: 'minuman',
        hook: 'Smoothie semangka segar!',
        recipe_visual_style: 'warm_home_close_sequential',
        cta: 'Simpan resepnya!'
      })
    },
    campaign: {
      id: 'camp_smoothie_1',
      target_clips_count: 8,
      clip_duration: 4,
      target_language: 'id-ID',
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'no_vo',
      enable_tts: 0
    }
  });

  const combined = `${res.systemInstruction}\n${res.prompt}`;
  assert.ok(combined.includes('complete countertop blender (matte charcoal electric motor base with rotary dial, mounted clear glass blender pitcher, and fitted dark lid)'));
  assert.ok(combined.includes('APPLIANCE INTEGRITY & LID RULE'));
  assert.ok(combined.includes('NEVER use Shot C for an operating blender or motor appliance'));
  assert.ok(!combined.includes('or transparent blender jar'));

  // Also check Multiplier prompt injects APPLIANCE COMPLETENESS when blender is used
  const mulPrompt = buildMultiplierPhase2Prompt(
    [{ scene: 1, visual_description: 'Blend semangka dan es di blender', narration_transcript: 'Blend semangka' }],
    { is_pure_storytelling: true, product_name: '' },
    { clip_duration: 4, words_per_clip: '8-9 kata', visual_style_preset: 'Macrophotography' },
    { is_bridging_active: false, target_clips_count: 4, visual_mode: 'hybrid_lock' },
    { isVsoActive: true, characterConcept: 'faceless' },
    { enable_tts: true }
  );
  assert.ok(mulPrompt.includes('APPLIANCE COMPLETENESS'));
  assert.ok(mulPrompt.includes('matte electric motor base with control dial'));
});

test('ASMR anti-hum: sanitizeAsmrSfxCue strips hum/drone words and no_vo Playwright mix avoids loudnorm boost', () => {
  assert.equal(
    sanitizeAsmrSfxCue('Subtle air bubble pop and rich velvety texture hum'),
    'Subtle air bubble pop and rich velvety texture'
  );
  const veoPrompt = compileVeoAmbientOnlyPrompt({
    basePrompt: 'Clip 6 prompt',
    sfxCue: 'Creamy vortex blend hum with room tone',
    withAmbience: false,
    withSfx: true
  });
  assert.ok(!/\bhum\b/i.test(veoPrompt.split('Audio direction:')[1].replace('ZERO continuous background hum', '')));

  const noVoMix = buildPlaywrightAudioMix({ sfxCues: [], totalDuration: 32, loudnessTarget: -21, isNoVoMode: true });
  assert.ok(!noVoMix.audioFilterComplex.includes('loudnorm'));
  assert.ok(noVoMix.audioFilterComplex.includes('alimiter=limit=0.89:level=disabled'));

  const voMix = buildPlaywrightAudioMix({ sfxCues: [], totalDuration: 32, loudnessTarget: -14, isNoVoMode: false });
  assert.ok(voMix.audioFilterComplex.includes('loudnorm=I=-14'));
});
