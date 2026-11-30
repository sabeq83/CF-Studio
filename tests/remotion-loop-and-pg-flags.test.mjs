import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isDbFlagOn,
  isDbFlagOff,
  isCodeRemotionCampaign,
  resolvePublicAssetPath
} from '../lib/scheduler-processors.js';
import { buildDeployScript } from '../scripts/lib/macmini-atomic.js';

const rootDir = process.cwd();

test('isDbFlagOn and isDbFlagOff handle PostgreSQL BIGINT string values ("0"/"1") cleanly', () => {
  assert.equal(isDbFlagOn('1'), true);
  assert.equal(isDbFlagOn(1), true);
  assert.equal(isDbFlagOn(true), true);
  assert.equal(isDbFlagOn('0'), false);
  assert.equal(isDbFlagOn(0), false);
  assert.equal(isDbFlagOn(null), false);

  assert.equal(isDbFlagOff('0'), true);
  assert.equal(isDbFlagOff(0), true);
  assert.equal(isDbFlagOff(false), true);
  assert.equal(isDbFlagOff('1'), false);
  assert.equal(isDbFlagOff(1), false);
  assert.equal(isDbFlagOff(null), false);
  assert.equal(isDbFlagOff(undefined), false);
  assert.equal(isDbFlagOff(''), false);
});

test('isCodeRemotionCampaign detects remotion_explainer_v1 and code_remotion', () => {
  assert.equal(isCodeRemotionCampaign({ video_model: 'remotion_explainer_v1', visual_mode: 'hybrid_lock' }), true);
  assert.equal(isCodeRemotionCampaign({ video_model: 'omni_flash', visual_mode: 'code_remotion' }), true);
  assert.equal(isCodeRemotionCampaign({ video_model: 'omni_flash', visual_mode: 'hybrid_lock' }), false);
});

test('resolvePublicAssetPath handles web-relative, public-prefixed, and absolute OS paths without duplicating public/', () => {
  const tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-resolve-asset-'));
  try {
    const renderedDir = path.join(tmpCwd, 'public', 'rendered');
    fs.mkdirSync(renderedDir, { recursive: true });
    const sharedFile = path.join(renderedDir, 'pillar_explainer_2479_test.mp4');
    fs.writeFileSync(sharedFile, 'mock');

    assert.equal(
      resolvePublicAssetPath('/rendered/pillar_explainer_2479_test.mp4', tmpCwd),
      sharedFile
    );
    assert.equal(
      resolvePublicAssetPath('rendered/pillar_explainer_2479_test.mp4', tmpCwd),
      sharedFile
    );
    assert.equal(
      resolvePublicAssetPath('public/rendered/pillar_explainer_2479_test.mp4', tmpCwd),
      sharedFile
    );
    assert.equal(
      resolvePublicAssetPath(sharedFile, tmpCwd),
      sharedFile
    );
    // Legacy absolute path from a previous release falls back to current public/rendered if present
    assert.equal(
      resolvePublicAssetPath('/Users/masbenu/maknaflow-staging-atomic/releases/old-sha/public/rendered/pillar_explainer_2479_test.mp4', tmpCwd),
      sharedFile
    );
  } finally {
    fs.rmSync(tmpCwd, { recursive: true, force: true });
  }
});

test('scheduler-processors stores relative /rendered/ path and guards BIGINT flags & Remotion skip behavior', () => {
  const code = fs.readFileSync(path.join(rootDir, 'lib/scheduler-processors.js'), 'utf8');
  assert.match(code, /const relativeClipPath = `\/rendered\/\$\{finalFilename\}`;/);
  assert.match(code, /visual_clip_paths: JSON\.stringify\(\[relativeClipPath\]\)/);
  assert.match(code, /visual_tasks_json: JSON\.stringify\(\['remotion_native_render'\]\)/);
  assert.match(code, /if \(isDbFlagOff\(campaign\.enable_glabs\) && !isCodeRemotion\)/);
  assert.match(code, /if \(taskId && taskId !== 'remotion_native_render'\)/);
  assert.doesNotMatch(code, /visual_clip_paths:\s*JSON\.stringify\(\[outputPath\]\)/);
  assert.doesNotMatch(code, /if \(campaign\.enable_glabs === 0\)/);
  assert.doesNotMatch(code, /if \(campaign\.enable_ffmpeg === 0\)/);
});

test('campaign-scheduler uses isDbFlagOn/isDbFlagOff and resolvePublicAssetPath', () => {
  const code = fs.readFileSync(path.join(rootDir, 'lib/campaign-scheduler.js'), 'utf8');
  assert.doesNotMatch(code, /campaign\.enable_social_post === 1/);
  assert.doesNotMatch(code, /campaign\.enable_social_post !== 0/);
  assert.match(code, /resolvePublicAssetPath\(p\)/);
});

test('operator-presets restricts brand_explainer_remotion to brand_editorial', () => {
  const code = fs.readFileSync(path.join(rootDir, 'lib/operator-presets.js'), 'utf8');
  const idx = code.indexOf('brand_explainer_remotion:');
  assert.ok(idx > 0);
  const block = code.slice(idx, idx + 250);
  assert.match(block, /campaign_kinds:\s*\['brand_editorial'\]/);
});

test('atomic deploy script shares public/rendered across releases', () => {
  const script = buildDeployScript({ sha: 'a'.repeat(40), keep: 5 });
  assert.match(script, /ln -s "\$shared\/public\/rendered" "\$release\/public\/rendered"/);
});
