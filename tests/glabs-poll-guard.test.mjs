import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  GLABS_MAX_POLL_NETWORK_RETRIES,
  GLABS_STALE_TASK_AGE_MS,
  evaluateGlabsPollFailure,
  evaluatePollRetryBudget,
  inspectDownloadedVideoFrameHealth,
  isTransientGlabsNetworkError,
  shouldSkipZombiePillarPoll,
} from '../lib/glabs-poll-guard.js';

const ROOT = process.cwd();

test('isTransientGlabsNetworkError identifies fetch failed, timeouts, and socket error codes', () => {
  assert.equal(isTransientGlabsNetworkError(new TypeError('fetch failed')), true);
  const errConn = new Error('connect');
  errConn.code = 'EHOSTUNREACH';
  assert.equal(isTransientGlabsNetworkError(errConn), true);
  assert.equal(isTransientGlabsNetworkError({ name: 'TimeoutError', message: 'aborted' }), true);
  assert.equal(isTransientGlabsNetworkError(new Error('invalid JSON payload')), false);
});

test('evaluateGlabsPollFailure marks stale (>24h) unreachable tasks and 404/410 as fatal', () => {
  const now = Date.parse('2026-11-24T11:00:00Z');
  const staleCreated = new Date(now - GLABS_STALE_TASK_AGE_MS - 60_000).toISOString();
  const freshCreated = new Date(now - 5 * 60_000).toISOString();

  const staleRes = evaluateGlabsPollFailure({
    err: new TypeError('fetch failed'),
    taskId: '43eccb56',
    taskCreatedAt: staleCreated,
    nowMs: now,
  });
  assert.equal(staleRes.fatal, true);
  assert.equal(staleRes.markGlabsFailed, true);

  const freshRes = evaluateGlabsPollFailure({
    err: new TypeError('fetch failed'),
    taskId: '84ba3b35',
    taskCreatedAt: freshCreated,
    nowMs: now,
  });
  assert.equal(freshRes.fatal, false);
  assert.equal(freshRes.isNetworkError, true);

  const http404 = evaluateGlabsPollFailure({
    err: Object.assign(new Error('Not Found'), { status: 404 }),
    taskId: 'deadbeef',
    taskCreatedAt: freshCreated,
    nowMs: now,
  });
  assert.equal(http404.fatal, true);
  assert.equal(http404.markGlabsFailed, true);
});

test('evaluatePollRetryBudget stops infinite polling loops after max consecutive network errors', () => {
  let retryCount = 0;
  for (let tick = 1; tick < GLABS_MAX_POLL_NETWORK_RETRIES; tick++) {
    const res = evaluatePollRetryBudget({ networkErrorsInTick: 2, currentRetryCount: retryCount });
    assert.equal(res.exceedLimit, false);
    assert.equal(res.nextRetryCount, tick);
    retryCount = res.nextRetryCount;
  }

  const finalRes = evaluatePollRetryBudget({ networkErrorsInTick: 1, currentRetryCount: retryCount });
  assert.equal(finalRes.exceedLimit, true);
  assert.equal(finalRes.nextRetryCount, GLABS_MAX_POLL_NETWORK_RETRIES);
});

test('shouldSkipZombiePillarPoll skips completed workflows stuck in visual_status=processing without blocking re-ffmpeg', () => {
  assert.equal(shouldSkipZombiePillarPoll({ workflow_status: 'completed', visual_status: 'processing', ffmpeg_status: 'pending' }), true);
  assert.equal(shouldSkipZombiePillarPoll({ workflow_status: 'production_processing', visual_status: 'processing' }), false);
  assert.equal(shouldSkipZombiePillarPoll({ workflow_status: 'completed', visual_status: 'completed', ffmpeg_status: 'pending' }), false);
});

test('scheduler-processors and campaign-scheduler integrate glabs poll guard cleanly', () => {
  const procSrc = fs.readFileSync(path.join(ROOT, 'lib/scheduler-processors.js'), 'utf8');
  assert.ok(procSrc.includes('GLABS_CLIP_DOWNLOAD_TIMEOUT_MS'));
  assert.ok(procSrc.includes('evaluateGlabsPollFailure'));
  assert.ok(procSrc.includes('evaluatePollRetryBudget'));

  const schedSrc = fs.readFileSync(path.join(ROOT, 'lib/campaign-scheduler.js'), 'utf8');
  assert.ok(schedSrc.includes('shouldSkipZombiePillarPoll'));
  assert.ok(procSrc.includes('inspectDownloadedVideoFrameHealth'));
});

test('inspectDownloadedVideoFrameHealth rejects solid-black outputs and accepts normal frames', async () => {
  const black = await inspectDownloadedVideoFrameHealth('/tmp/fake_black.mp4', {
    probeFn: async () => 'lavfi.signalstats.YAVG=16.0177\nlavfi.signalstats.YAVG=16.04\n'
  });
  assert.equal(black.ok, false);
  assert.equal(black.reason, 'black_video');
  assert.ok(black.avgYavg < 19);

  const valid = await inspectDownloadedVideoFrameHealth('/tmp/fake_valid.mp4', {
    probeFn: async () => 'lavfi.signalstats.YAVG=128.5\nlavfi.signalstats.YAVG=132.1\n'
  });
  assert.equal(valid.ok, true);
  assert.ok(valid.avgYavg > 100);

  const pollBlack = evaluateGlabsPollFailure({
    err: Object.assign(new Error('Black/blank video detected from G-Labs for clip #2 (avgYavg=16.02)'), { isBlackVideo: true }),
    taskId: '462e2213'
  });
  assert.equal(pollBlack.fatal, false);
  assert.equal(pollBlack.isBlackVideo, true);
  assert.equal(pollBlack.markGlabsFailed, true);
});

test('shouldFinalizeWorkflowCompleted holds failed items until auto-retry budget is exhausted', async () => {
  const { shouldFinalizeWorkflowCompleted } = await import('../lib/campaign-scheduler.js');
  const campaign = { enable_social_post: '0', post_facebook_draft: '0', post_youtube_draft: '0', post_tiktok_draft: '0' };

  assert.equal(
    shouldFinalizeWorkflowCompleted({
      workflow_status: 'production_processing',
      generation_status: 'completed',
      tts_status: 'skipped',
      visual_status: 'failed',
      ffmpeg_status: 'pending',
      retry_count: 0
    }, campaign, { isPillar: true }),
    false,
    'Retryable failed OPC item must stay in production_processing'
  );

  assert.equal(
    shouldFinalizeWorkflowCompleted({
      workflow_status: 'production_processing',
      generation_status: 'completed',
      tts_status: 'skipped',
      visual_status: 'failed',
      ffmpeg_status: 'pending',
      retry_count: 3
    }, campaign, { isPillar: true }),
    true,
    'Exhausted failed OPC item (retry_count >= 3) can finalize'
  );

  assert.equal(
    shouldFinalizeWorkflowCompleted({
      workflow_status: 'production_processing',
      generation_status: 'completed',
      tts_status: 'skipped',
      visual_status: 'completed',
      ffmpeg_status: 'completed',
      retry_count: 1
    }, campaign, { isPillar: true }),
    true,
    'Succeeded OPC item after auto-retry finalizes to completed'
  );

  assert.equal(
    shouldFinalizeWorkflowCompleted({
      workflow_status: 'production_processing',
      scrape_status: 'downloaded',
      analyze_status: 'analyzed',
      tts_status: 'completed',
      visual_status: 'failed',
      ffmpeg_status: 'pending',
      retry_count: 1
    }, campaign, { isPillar: false }),
    false,
    'Retryable failed RE item must stay in production_processing'
  );
});
