import test from 'node:test';
import assert from 'node:assert/strict';
import { enforceExactRecipeHook, enforceNoVoRecipeScenes, validateRecipeProductionPackage } from '../lib/recipe-campaign-contract.js';

const buildPackage = voiceOver => ({
  recipe: {
    title: 'Brownies Sehat',
    ingredients: [{ name: 'Ubi' }],
    steps: [{ index: 1, instruction: 'Campurkan bahan.' }]
  },
  scenes: [{ index: 1, scene_function: 'hook', voice_over: voiceOver }],
  social_media_package: { caption_with_recipe: 'Resep lengkap.' }
});

test('enforceExactRecipeHook restores the planner hook verbatim in scene one', () => {
  const expectedHook = 'Bikin brownies fudgy tanpa tepung dan tanpa gula pasir berlebih untuk cemilan sehat keluarga!';
  const scenes = enforceExactRecipeHook([
    { index: 1, scene_function: 'hook', voice_over: 'Mau brownies sehat? Bikin yuk!' },
    { index: 2, scene_function: 'cooking_step', voice_over: 'Siapkan bahan.' }
  ], expectedHook);

  assert.equal(scenes[0].scene_function, 'hook');
  assert.equal(scenes[0].voice_over, expectedHook);
  assert.equal(scenes[1].voice_over, 'Siapkan bahan.');
});

test('validateRecipeProductionPackage rejects a non-exact planner hook', () => {
  assert.throws(
    () => validateRecipeProductionPackage(buildPackage('Hook yang diparafrasekan.'), {
      expectedHook: 'Hook planner wajib persis.',
      expectedSceneCount: 1
    }),
    /sama persis/
  );
});

test('validateRecipeProductionPackage rejects an unexpected scene count', () => {
  assert.throws(
    () => validateRecipeProductionPackage(buildPackage('Hook planner.'), { expectedSceneCount: 15 }),
    /tepat 15/
  );
});

test('enforceNoVoRecipeScenes clears VO, falls back hook/outro on_screen_text, and passes noVo validation', () => {
  const scenes = enforceNoVoRecipeScenes([
    { index: 1, scene_function: 'cooking_step', voice_over: 'Should be cleared', on_screen_text: '' },
    { index: 2, scene_function: 'cooking_step', voice_over: 'Middle VO', on_screen_text: '' },
    { index: 3, scene_function: 'cta', voice_over: 'End VO', on_screen_text: '' }
  ], {
    hook: 'Cookie Pie Lumer',
    outro: 'Simpan resepnya!'
  });

  assert.equal(scenes[0].scene_function, 'hook');
  assert.equal(scenes[0].voice_over, '');
  assert.equal(scenes[0].on_screen_text, 'Cookie Pie Lumer');
  assert.equal(scenes[1].voice_over, '');
  assert.equal(scenes[1].on_screen_text, '');
  assert.equal(scenes[2].voice_over, '');
  assert.equal(scenes[2].on_screen_text, 'Simpan resepnya!');

  const pkg = {
    recipe: {
      title: 'Cookie Pie',
      ingredients: [{ name: 'Tepung' }],
      steps: [{ index: 1, instruction: 'Panggang.' }]
    },
    scenes,
    social_media_package: { caption_with_recipe: 'Resep lengkap.' }
  };
  assert.equal(validateRecipeProductionPackage(pkg, { expectedSceneCount: 3, noVo: true }), true);

  assert.throws(
    () => validateRecipeProductionPackage({
      ...pkg,
      scenes: [{ index: 1, scene_function: 'hook', voice_over: 'Oops ada VO', on_screen_text: 'Judul' }, scenes[1], scenes[2]]
    }, { expectedSceneCount: 3, noVo: true }),
    /voice_over wajib kosong/
  );

  assert.throws(
    () => validateRecipeProductionPackage({
      ...pkg,
      scenes: [{ index: 1, scene_function: 'hook', voice_over: '', on_screen_text: '' }, scenes[1], scenes[2]]
    }, { expectedSceneCount: 3, noVo: true }),
    /teks layar scene pertama/
  );
});
