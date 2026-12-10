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
import { VIDEO_MODELS, isOmniFlashModel, normalizeUiVideoModel } from '../lib/words-per-clip-presets.js';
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
