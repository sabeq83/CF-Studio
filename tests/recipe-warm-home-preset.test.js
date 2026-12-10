import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveOperatorPreset,
  listOperatorPresetsForCampaignKind,
  isSystemOperatorPreset
} from '../lib/operator-presets.js';

test('T7: recipe_warm_home_asmr_omni4 system preset has complete warm home ASMR configuration', () => {
  assert.equal(isSystemOperatorPreset('recipe_warm_home_asmr_omni4'), true);

  const preset = resolveOperatorPreset('recipe_warm_home_asmr_omni4');
  assert.equal(preset.schema_version, '2');
  assert.deepEqual(preset.campaign_kinds, ['recipe_campaign']);
  assert.equal(preset.basic_strategy.audio_engine_mode, 'no_vo');
  assert.equal(preset.basic_strategy.no_vo_audio_bed, 'native_sfx_ambience');
  assert.equal(preset.basic_strategy.on_screen_text_mode, 'short_caption_overlay');
  assert.equal(preset.visual_engine.video_model, 'omni_flash_12');
  assert.equal(preset.visual_engine.clip_duration, 4);
  assert.equal(preset.visual_engine.target_clips_count, 8);
  assert.equal(preset.visual_engine.recipe_visual_style, 'warm_home_close_sequential');
  assert.equal(preset.product_bridging.is_bridging_active, false);
  assert.equal(preset.workflow.audio_engine_mode, 'no_vo');
  assert.equal(preset.workflow.enable_tts, false);
  assert.equal(preset.workflow.enable_motion_text, true);
  assert.equal(preset.workflow.motion_text_style, 'minimal_white');
  assert.equal(preset.workflow.motion_text_position, 'top');

  const recipePresets = listOperatorPresetsForCampaignKind('recipe_campaign', '', 'clean_isolated_tenant');
  const keys = recipePresets.map(p => p.key);
  assert.ok(keys.includes('recipe_campaign'));
  assert.ok(keys.includes('recipe_warm_home_asmr_omni4'));

  // Legacy preset remains untouched
  const legacy = resolveOperatorPreset('recipe_campaign');
  assert.equal(legacy.basic_strategy.audio_engine_mode, 'minimax_tts');
  assert.equal(legacy.visual_engine.target_clips_count, 6);
  assert.equal(legacy.visual_engine.recipe_visual_style, undefined);
});

test('T7: Preset Manager form source wires recipe_visual_style in state, mapper, payload, and UI', () => {
  const pageSrc = fs.readFileSync(path.join(process.cwd(), 'app/settings/presets/page.js'), 'utf8');
  assert.ok(pageSrc.includes("recipe_visual_style: 'default'"));
  assert.ok(pageSrc.includes("recipe_visual_style: ve.recipe_visual_style || 'default'"));
  assert.ok(pageSrc.includes("recipe_visual_style: f.recipe_visual_style || 'default'"));
  assert.ok(pageSrc.includes('id="preset-recipe-visual-style"'));
  assert.ok(pageSrc.includes('warm_home_close_sequential'));
  assert.ok(pageSrc.includes("form.campaign_kinds.includes('multiplier_campaign')"));
});

test('MT5: multiplier_warm_home_asmr_omni4 system preset and MultiplierConfigurationForm wire recipe_visual_style', () => {
  assert.equal(isSystemOperatorPreset('multiplier_warm_home_asmr_omni4'), true);

  const mulPreset = resolveOperatorPreset('multiplier_warm_home_asmr_omni4');
  assert.deepEqual(mulPreset.campaign_kinds, ['multiplier_campaign']);
  assert.equal(mulPreset.basic_strategy.audio_engine_mode, 'no_vo');
  assert.equal(mulPreset.basic_strategy.generate_recipe, true);
  assert.equal(mulPreset.visual_engine.video_model, 'omni_flash_12');
  assert.equal(mulPreset.visual_engine.clip_duration, 4);
  assert.equal(mulPreset.visual_engine.target_clips_count, 8);
  assert.equal(mulPreset.visual_engine.recipe_visual_style, 'warm_home_close_sequential');
  assert.equal(mulPreset.product_bridging.is_bridging_active, true);
  assert.equal(mulPreset.product_bridging.vo_product_mention, 'none');
  assert.equal(mulPreset.workflow.enable_native_ambience, false);
  assert.equal(mulPreset.workflow.loudness_target, -21);
  assert.equal(mulPreset.workflow.motion_text_style, 'minimal_white');
  assert.equal(mulPreset.workflow.motion_text_position, 'top');

  const mulPresets = listOperatorPresetsForCampaignKind('multiplier_campaign', '', 'clean_isolated_tenant');
  assert.ok(mulPresets.some(p => p.key === 'multiplier_warm_home_asmr_omni4'));

  const formSrc = fs.readFileSync(path.join(process.cwd(), 'app/components/campaign-forms/MultiplierConfigurationForm.js'), 'utf8');
  assert.ok(formSrc.includes("const [recipeVisualStyle, setRecipeVisualStyle] = useState('default')"));
  assert.ok(formSrc.includes('setRecipeVisualStyle(config.visual_engine.recipe_visual_style'));
  assert.ok(formSrc.includes('id="multiplier-recipe-visual-style"'));
});
