import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GLABS_IMAGE_MODEL,
  GLABS_VIDEO_MODEL,
  normalizeGlabsImageModel,
  normalizeGlabsVideoModel,
  isGlabsRetiredModelError
} from '../lib/webhook-client.js';
import {
  VIDEO_MODELS,
  isOmniFlashModel,
  normalizeUiVideoModel,
  mapRetiredVideoModelId,
  normalizePresetConfigVideoModels
} from '../lib/words-per-clip-presets.js';
import {
  hydrateOperatorPresetCache,
  getOperatorPresetConfig,
  listOperatorPresets,
  resolveOperatorPreset
} from '../lib/operator-presets.js';
import { normalizeOperatorContentRequest } from '../lib/operator-content-contract.js';
import { buildMultiplierStartFrameRequest } from '../lib/multiplier-start-frame-request.js';
import { mapRetiredVideoModel } from '../lib/schema/migrate-glabs-models.mjs';

test('normalizeGlabsImageModel supports nano_banana_3 and defaults to nano_banana_2', () => {
  assert.equal(GLABS_IMAGE_MODEL, 'nano_banana_2');
  assert.equal(normalizeGlabsImageModel(undefined), 'nano_banana_2');
  assert.equal(normalizeGlabsImageModel(''), 'nano_banana_2');
  assert.equal(normalizeGlabsImageModel('nano_banana'), 'nano_banana_2');
  assert.equal(normalizeGlabsImageModel('nano_banana_3'), 'nano_banana_3');
  assert.equal(normalizeGlabsImageModel('nano_banana_2_lite'), 'nano_banana_2_lite');
  assert.equal(normalizeGlabsImageModel('nano_banana_pro'), 'nano_banana_pro');
});

test('normalizeGlabsVideoModel maps retired video models per 2026-12-09 KB', () => {
  assert.equal(GLABS_VIDEO_MODEL, 'veo_31_lite');
  assert.equal(normalizeGlabsVideoModel(undefined), 'veo_31_lite');
  assert.equal(normalizeGlabsVideoModel('omni_flash'), 'omni_flash_12');
  assert.equal(normalizeGlabsVideoModel('omni_flash_12'), 'omni_flash_12');
  assert.equal(normalizeGlabsVideoModel('veo_31_fast'), 'veo_31_lite');
  assert.equal(normalizeGlabsVideoModel('veo_31_quality'), 'veo_31_lite');
  assert.equal(normalizeGlabsVideoModel('veo_31_fast_relaxed'), 'veo_31_lite_relaxed');
  assert.equal(normalizeGlabsVideoModel('veo_31_lite_relaxed'), 'veo_31_lite_relaxed');
});

test('isGlabsRetiredModelError detects MODEL_RETIRED messages', () => {
  assert.equal(isGlabsRetiredModelError('400 MODEL_RETIRED: use veo_31_lite'), true);
  assert.equal(isGlabsRetiredModelError('Model retired'), true);
  assert.equal(isGlabsRetiredModelError('429 quota exhausted'), false);
});

test('VIDEO_MODELS and UI video helpers exclude retired models and map legacy values', () => {
  const values = VIDEO_MODELS.map((m) => m.value);
  assert.deepEqual(values, ['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12']);
  assert.equal(isOmniFlashModel('omni_flash_12'), true);
  assert.equal(isOmniFlashModel('omni_flash'), true);
  assert.equal(isOmniFlashModel('veo_31_lite'), false);
  assert.equal(normalizeUiVideoModel('omni_flash'), 'omni_flash_12');
  assert.equal(normalizeUiVideoModel('veo_31_fast'), 'veo_31_lite');
  assert.equal(normalizeUiVideoModel('veo_31_quality'), 'veo_31_lite');
  assert.equal(mapRetiredVideoModel('omni_flash'), 'omni_flash_12');
});

test('buildMultiplierStartFrameRequest defaults to nano_banana_2', () => {
  const req = buildMultiplierStartFrameRequest({
    task: { id: 'mul_test_1' },
    clipIndex: 1,
    prompt: 'Warm wooden kitchen counter with fresh herbs',
    bridging: { isBridgingActive: false },
    aesthetics: { aspect_ratio: '9:16' }
  });
  assert.equal(req.providerRequest.model, 'nano_banana_2');
});

test('All Start Frame and Settings defaults avoid nano_banana_pro fallback', () => {
  const filesToCheck = [
    'app/api/settings/route.js',
    'app/api/v2/multiplier/[id]/regenerate-start-frames/route.js',
    'app/api/v2/multiplier/[id]/regenerate-t2i/route.js',
    'app/api/v2/re-campaigns/items/[itemId]/regenerate-start-frames/route.js',
    'app/api/v2/re-campaigns/items/[itemId]/regenerate-t2i/route.js',
    'app/api/v2/bridge-injector/generate-t2i/route.js',
    'app/api/v2/bridge-injector/items/[itemId]/regenerate-t2i/route.js',
    'lib/re-multiplier-worker.js',
    'lib/campaign-scheduler.js',
    'lib/scheduler-processors.js'
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    assert.doesNotMatch(
      content,
      /nano_banana_pro/,
      `${rel} must not contain nano_banana_pro fallback or hardcode`
    );
  }
});

test('normalizePresetConfigVideoModels and operator-presets loader normalize retired video models', () => {
  const mappedTop = normalizePresetConfigVideoModels({
    label: 'Legacy Top',
    video_model: 'veo_31_fast',
    visual_engine: { video_model: 'omni_flash', clip_duration: 5 }
  });
  assert.equal(mappedTop.video_model, 'veo_31_lite');
  assert.equal(mappedTop.visual_engine.video_model, 'omni_flash_12');
  assert.equal(mappedTop.visual_engine.clip_duration, 5);
  assert.equal(mapRetiredVideoModelId('veo_31_fast_relaxed'), 'veo_31_lite_relaxed');

  const testTenant = 'tnt_test_glabs_norm_unit';
  hydrateOperatorPresetCache(testTenant, {
    legacy_omni_custom: {
      label: 'Legacy Omni',
      schema_version: '2',
      campaign_kinds: ['product_campaign'],
      basic_strategy: { narrative_mode: 'Storytelling' },
      visual_engine: {
        visual_style: 'Cinematic',
        visual_mode: 'hybrid_lock',
        video_model: 'omni_flash',
        clip_duration: 4
      },
      workflow: { enable_glabs: true }
    },
    legacy_relaxed_custom: {
      label: 'Legacy Relaxed',
      schema_version: '2',
      visual_engine: { video_model: 'veo_31_fast_relaxed', clip_duration: 8 }
    }
  });

  const fetched = getOperatorPresetConfig('legacy_omni_custom', testTenant);
  assert.equal(fetched.visual_engine.video_model, 'omni_flash_12');

  const listed = listOperatorPresets(testTenant).find((p) => p.key === 'legacy_relaxed_custom');
  assert.equal(listed.config.visual_engine.video_model, 'veo_31_lite_relaxed');

  const resolvedOverride = resolveOperatorPreset(
    'product_campaign',
    { visual_engine: { video_model: 'veo_31_quality' } },
    testTenant
  );
  assert.equal(resolvedOverride.visual_engine.video_model, 'veo_31_lite');
});

test('normalizeOperatorContentRequest maps veo_31_fast_relaxed to veo_31_lite_relaxed', () => {
  const { production } = normalizeOperatorContentRequest({
    planner: {
      planner_focus: 'brand_editorial',
      title: 'Dapur Botani Editorial',
      account_name: 'Dapur Botani',
      brand_context: 'Peralatan dapur minimalis dan praktis untuk keluarga urban.',
      content_goal: 'Edukasi dan authority.',
      target_audience: 'Keluarga muda usia 25-44 tahun.',
      pillars: ['Smart Kitchen'],
      planner_count: 1,
      platform: 'tiktok'
    },
    opc: {
      preset: 'brand_editorial_campaign',
      visual_engine: { video_model: 'veo_31_fast_relaxed' }
    }
  });
  assert.equal(production.video_model, 'veo_31_lite_relaxed');
});

test('Paket A preset write endpoints and minor fixes are wired', () => {
  const apiCreate = fs.readFileSync(path.join(process.cwd(), 'app/api/v2/operator-presets/route.js'), 'utf8');
  const apiUpdate = fs.readFileSync(path.join(process.cwd(), 'app/api/v2/operator-presets/[key]/route.js'), 'utf8');
  const plannerModal = fs.readFileSync(path.join(process.cwd(), 'app/components/ImportPlannerModal.js'), 'utf8');
  const migrateSql = fs.readFileSync(path.join(process.cwd(), 'lib/schema/migrate-glabs-models.mjs'), 'utf8');

  assert.match(apiCreate, /normalizePresetConfigVideoModels/);
  assert.match(apiUpdate, /normalizePresetConfigVideoModels/);
  assert.match(plannerModal, /Veo Omni Flash 1\.2 \(\$\{pConfig\.visual_engine\?\.clip_duration \|\| 4\}s\)/);
  assert.doesNotMatch(migrateSql, /LIKE '%omni_flash%'/);
});
