import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECIPE_VISUAL_STYLES,
  normalizeRecipeVisualStyle,
  isWarmHomeStyle,
  buildWarmHomeSceneNames,
  buildWarmHomeStyleMandate,
  buildWarmHomeMicroPacing,
  resolveWarmHomeCookwareOverride,
  isWarmHomeCampaignConfig,
  buildMultiplierWarmHomeMandate,
  WARM_HOME_SHOT_TYPES
} from '../lib/recipe-visual-styles.js';

test('normalizeRecipeVisualStyle handles valid and fallback values', () => {
  assert.deepEqual(RECIPE_VISUAL_STYLES, ['default', 'warm_home_close_sequential']);
  assert.equal(normalizeRecipeVisualStyle('warm_home_close_sequential'), 'warm_home_close_sequential');
  assert.equal(normalizeRecipeVisualStyle('default'), 'default');
  assert.equal(normalizeRecipeVisualStyle('unknown_style'), 'default');
  assert.equal(normalizeRecipeVisualStyle(null), 'default');
  assert.equal(isWarmHomeStyle('warm_home_close_sequential'), true);
  assert.equal(isWarmHomeStyle('default'), false);
});

test('buildWarmHomeSceneNames supports 6, 8, 10 clips and isNoCook adaptation', () => {
  const s6 = buildWarmHomeSceneNames(6, { isNoCook: false });
  assert.ok(s6.includes('Hook Teaser'));
  assert.ok(s6.includes('Heat/Cook Bridge'));

  const s8 = buildWarmHomeSceneNames(8, { isNoCook: false });
  assert.ok(s8.includes('Stage 1 Ingredients Pour'));
  assert.ok(s8.includes('Stage 2 Ingredients Pour'));
  assert.ok(s8.includes('Heat/Cook Bridge'));
  assert.ok(s8.includes('Final Serving'));

  const s8NoCook = buildWarmHomeSceneNames(8, { isNoCook: true });
  assert.ok(s8NoCook.includes('Chilling/Setting Bridge'));
  assert.ok(!s8NoCook.includes('Heat/Cook Bridge'));

  const s10 = buildWarmHomeSceneNames(10, { isNoCook: false });
  assert.ok(s10.includes('Extra Sequential Step 1'));
  assert.ok(s10.includes('Extra Sequential Step 2'));
});

test('WARM_HOME_SHOT_TYPES defines all 5 close shots A-E and mandate includes rules', () => {
  assert.deepEqual(Object.keys(WARM_HOME_SHOT_TYPES), ['A', 'B', 'C', 'D', 'E']);
  const mandate = buildWarmHomeStyleMandate({ clipDuration: 4, targetClips: 8 });
  assert.ok(mandate.includes('8 clips x 4s'));
  assert.ok(mandate.includes('A)'));
  assert.ok(mandate.includes('E)'));
  assert.ok(mandate.includes('NO voice-over, NO music'));
  assert.equal(
    buildWarmHomeMicroPacing(4),
    '0.0s-4.0s: (locked-off stable close camera, brisk single continuous action starting from the exact end state of the previous clip)'
  );
});

test('resolveWarmHomeCookwareOverride adapts vessel shapes for loaf, pie, pudding, and jar', () => {
  assert.ok(resolveWarmHomeCookwareOverride('kue', 'Chocolate Banana Loaf')?.pan_bakeware.includes('loaf pan'));
  assert.ok(resolveWarmHomeCookwareOverride('kue', 'Cookie Pie')?.pan_bakeware.includes('round'));
  assert.ok(resolveWarmHomeCookwareOverride('dessert', 'Mint Chia Pudding')?.plating_vessel.includes('tumbler'));
  assert.ok(resolveWarmHomeCookwareOverride('minuman', 'Acar Kolang-Kaling')?.pan_bakeware.includes('glass storage jar'));
  assert.equal(resolveWarmHomeCookwareOverride('masakan', 'Tumis Kangkung'), null);
});

test('MT1: isWarmHomeCampaignConfig and buildMultiplierWarmHomeMandate support Multiplier configs', () => {
  assert.equal(isWarmHomeCampaignConfig({ recipe_visual_style: 'warm_home_close_sequential' }), true);
  assert.equal(isWarmHomeCampaignConfig({}, { video_dna: { visual_style: 'warm_home_authentic' } }), true);
  assert.equal(isWarmHomeCampaignConfig({ recipe_visual_style: 'default' }, {}), false);

  const mulMandate = buildMultiplierWarmHomeMandate({ clipDuration: 4, targetClips: 8 });
  assert.ok(mulMandate.includes('8 sequential 4s clips'));
  assert.ok(mulMandate.includes('A)'));
  assert.ok(mulMandate.includes('E)'));
  assert.ok(mulMandate.includes('electric motor base + rotary dial + fitted lid'));

  const voMandate = buildMultiplierWarmHomeMandate({ clipDuration: 5, targetClips: 6, isNoVo: false });
  assert.ok(voMandate.includes('VOICE-OVER SYNCED'));
  assert.ok(!voMandate.includes('NO voice-over, NO music'));
});
