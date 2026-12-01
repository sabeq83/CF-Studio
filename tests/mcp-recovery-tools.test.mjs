import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  IN_PROGRESS_STUCK_STATUSES,
  resolveMultiplierStageRetryTarget,
} from '../lib/multiplier-artifacts.js';
import { resolvePillarItemSmartResumeStep } from '../lib/pillar-retry-helper.js';
import { getContentAutomationNotificationRuntime } from '../lib/content-automation-notification-worker.js';

function loadGetContentAutomationRuntimeWithState(state) {
  const src = fs.readFileSync(path.join(process.cwd(), 'lib/content-automation-worker.js'), 'utf8');
  const match = src.match(/export function getContentAutomationRuntime\(\)[^\n]*/);
  assert.ok(match, 'getContentAutomationRuntime function must exist');
  const fnSource = match[0].replace(/^export\s+/, '');
  const context = { state };
  vm.runInNewContext(`${fnSource}; this.fn = getContentAutomationRuntime;`, context);
  return context.fn;
}

test('resolveMultiplierStageRetryTarget maps stages and enforces artifact prerequisites', () => {
  const baseTask = { id: 'mul_test_1', status: 'failed' };

  const ttsTarget = resolveMultiplierStageRetryTarget(baseTask, 'tts', []);
  assert.equal(ttsTarget.ok, true);
  assert.equal(ttsTarget.nextStatus, 'generating_audio');

  const t2iTarget = resolveMultiplierStageRetryTarget(baseTask, 't2i', []);
  assert.equal(t2iTarget.ok, true);
  assert.equal(t2iTarget.nextStatus, 'generating_t2i');

  const ffmpegRejected = resolveMultiplierStageRetryTarget(baseTask, 'ffmpeg', []);
  assert.equal(ffmpegRejected.ok, false);
  assert.equal(ffmpegRejected.statusCode, 409);

  const cloudRejected = resolveMultiplierStageRetryTarget(baseTask, 'cloud', []);
  assert.equal(cloudRejected.ok, false);
  assert.equal(cloudRejected.statusCode, 409);

  const invalidStage = resolveMultiplierStageRetryTarget(baseTask, 'unknown_stage', []);
  assert.equal(invalidStage.ok, false);
  assert.equal(invalidStage.statusCode, 400);

  assert.equal(IN_PROGRESS_STUCK_STATUSES.has('generating_t2i'), true);
  assert.equal(IN_PROGRESS_STUCK_STATUSES.has('completed'), false);
  assert.equal(IN_PROGRESS_STUCK_STATUSES.has('waiting_approval'), false);
});

test('runtime getters strip circular Timeout/interval objects so JSON.stringify succeeds', () => {
  const circularTimer = { _idlePrev: null };
  circularTimer._idleNext = circularTimer;

  const getAutoRuntime = loadGetContentAutomationRuntimeWithState({
    interval: circularTimer,
    running: false,
    lastTick: '2026-11-25T12:00:00.000Z',
    lastError: null,
  });

  const prevNotif = globalThis.__contentAutomationNotificationWorker;
  try {
    prevNotif.interval = circularTimer;
    prevNotif.lastTick = '2026-11-25T12:00:01.000Z';

    const autoRuntime = getAutoRuntime();
    const notifRuntime = getContentAutomationNotificationRuntime();

    assert.equal(autoRuntime.running, true);
    assert.equal('interval' in autoRuntime, false);
    assert.doesNotThrow(() => JSON.stringify(autoRuntime));

    assert.equal(notifRuntime.running, true);
    assert.equal('interval' in notifRuntime, false);
    assert.doesNotThrow(() => JSON.stringify(notifRuntime));
  } finally {
    prevNotif.interval = null;
  }
});

test('resolvePillarItemSmartResumeStep maps non-multiplier stages and blocks non-technical review/compliance states', () => {
  const ffmpegResume = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    tts_status: 'completed',
    visual_status: 'completed',
    visual_clip_paths: '["/temp/clip1.mp4"]',
    ffmpeg_status: 'failed'
  });
  assert.equal(ffmpegResume.ok, true);
  assert.equal(ffmpegResume.step, 'ffmpeg');

  const ttsRemuxResume = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    visual_status: 'completed',
    visual_clip_paths: '["/temp/clip1.mp4"]',
    tts_status: 'failed'
  });
  assert.equal(ttsRemuxResume.ok, true);
  assert.equal(ttsRemuxResume.step, 'tts_remux');

  // Empty visual_clip_paths must not falsely choose tts_remux
  const ttsFallback = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    visual_status: 'completed',
    visual_clip_paths: '[]',
    tts_status: 'failed'
  });
  assert.equal(ttsFallback.ok, true);
  assert.equal(ttsFallback.step, 'tts');

  const startFrameResume = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    start_frame_status: 'failed',
    result_json: '{"storyboard":[]}'
  });
  assert.equal(startFrameResume.ok, true);
  assert.equal(startFrameResume.step, 'start_frames');

  const generateResume = resolvePillarItemSmartResumeStep({
    generation_status: 'failed'
  });
  assert.equal(generateResume.ok, true);
  assert.equal(generateResume.step, 'generate');

  for (const blockedItem of [
    { review_state: 'vo_claim_blocked', tts_status: 'paused_compliance' },
    { review_state: 'vo_quality_blocked', workflow_status: 'waiting_approval' },
    { workflow_status: 'creative_review', generation_status: 'completed' },
    { review_state: 'pending_review', generation_status: 'completed' }
  ]) {
    const blocked = resolvePillarItemSmartResumeStep(blockedItem, { execution_mode: 'creative_review' });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.statusCode, 409);
  }

  // Output generate cacat (clip 2 kehilangan i2v_prompt walau generation_status='completed') wajib diarahkan ke 'generate'
  const incompleteVisualPlan = Array.from({ length: 6 }, (_, idx) => ({
    clip_index: idx + 1,
    visual_action: `Aksi klip ${idx + 1}`,
    new_vo: `Narasi klip ${idx + 1}`,
    t2i_prompt: `(VERTICAL 9:16) Shot on 50mm lens clip ${idx + 1}`,
    i2v_prompt: idx === 1 ? '' : `(VERTICAL 9:16) Smooth pan clip ${idx + 1}`
  }));
  const missingI2vResume = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    start_frame_status: 'completed',
    tts_status: 'completed',
    visual_status: 'failed',
    result_json: JSON.stringify({
      storyboard: incompleteVisualPlan.map(p => ({ scene: p.clip_index, visual_description: p.visual_action })),
      voiceover: incompleteVisualPlan.map(p => ({ scene: p.clip_index, narration: p.new_vo })),
      t2i_prompts: incompleteVisualPlan.map(p => ({ clip: p.clip_index, prompt: p.t2i_prompt })),
      i2v_prompts: incompleteVisualPlan.map(p => ({ clip: p.clip_index, prompt: p.i2v_prompt }))
    }),
    new_video_plan_json: JSON.stringify(incompleteVisualPlan)
  }, {
    visual_mode: 'hybrid_lock',
    audio_engine_mode: 'minimax_tts',
    enable_tts: 1,
    target_clips_count: 6
  });
  assert.equal(missingI2vResume.ok, true);
  assert.equal(missingI2vResume.step, 'generate');

  // Review reason eksplisit "I2V prompt for clip 2 not found" wajib diarahkan ke 'generate'
  const reviewReasonResume = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    visual_status: 'failed',
    review_reason: 'Error: I2V prompt for clip 2 not found',
    result_json: '{"storyboard":[]}'
  });
  assert.equal(reviewReasonResume.ok, true);
  assert.equal(reviewReasonResume.step, 'generate');

  // Start frame gagal karena t2i_prompt klip 1 kosong di new_video_plan_json wajib diarahkan ke 'generate'
  const missingT2iPlan = [
    { clip_index: 1, visual_action: 'Hook', new_vo: 'Narasi 1', t2i_prompt: '', i2v_prompt: 'Pan clip 1' },
    { clip_index: 2, visual_action: 'Isi', new_vo: 'Narasi 2', t2i_prompt: '(VERTICAL 9:16) Shot on 50mm lens clip 2', i2v_prompt: 'Pan clip 2' }
  ];
  const missingT2iResume = resolvePillarItemSmartResumeStep({
    generation_status: 'completed',
    start_frame_status: 'failed',
    result_json: JSON.stringify({
      storyboard: missingT2iPlan.map(p => ({ scene: p.clip_index, visual_description: p.visual_action })),
      voiceover: missingT2iPlan.map(p => ({ scene: p.clip_index, narration: p.new_vo }))
    }),
    new_video_plan_json: JSON.stringify(missingT2iPlan)
  }, {
    visual_mode: 'hybrid_lock',
    audio_engine_mode: 'minimax_tts',
    enable_tts: 1,
    target_clips_count: 2
  });
  assert.equal(missingT2iResume.ok, true);
  assert.equal(missingT2iResume.step, 'generate');
});
