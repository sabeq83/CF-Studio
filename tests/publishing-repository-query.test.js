import test, { after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import { listPublishingJobs } from '../lib/publishing-repository.js';
import { pgQuery, closePgPool } from '../lib/db-pg.js';

after(async () => {
  await closePgPool();
});

test('listPublishingJobs: handles multiplier content_id without integer overflow error', async () => {
  const tenantId = 'test_tenant_query_safety_' + Date.now();
  const accountId = 'acc_test_' + Date.now();
  const multiplierContentId = 'multiplier_mul_261112_3844l6';
  const jobId = `pub_test_${Date.now()}`;
  const idempotencyKey = `idem_${Date.now()}`;

  try {
    // 1. Create temporary publishing account
    await pgQuery(
      `INSERT INTO publishing_accounts (
        id, tenant_id, platform, provider, display_name, status
      ) VALUES ($1, $2, 'facebook', 'meta', 'Test Page', 'active')`,
      [accountId, tenantId]
    );

    // 2. Create temporary publishing job with multiplier content_id
    await pgQuery(
      `INSERT INTO publishing_jobs (
        id, tenant_id, account_id, content_id, platform, publish_mode, media_type,
        caption_snapshot, media_url_snapshot, scheduled_at, status, created_by, idempotency_key
      ) VALUES ($1, $2, $3, $4, 'facebook', 'live', 'reels', 'Test caption', 'https://example.com/video.mp4', NOW() + INTERVAL '1 hour', 'scheduled', 'test', $5)`,
      [jobId, tenantId, accountId, multiplierContentId, idempotencyKey]
    );

    // 3. Query listPublishingJobs for queue view
    const queueResult = await listPublishingJobs(tenantId, { view: 'queue' });
    assert.ok(queueResult, 'Result should be returned');
    assert.equal(queueResult.items.length, 1, 'Should find 1 scheduled job');
    assert.equal(queueResult.items[0].content_id, multiplierContentId);

    // 4. Query listPublishingJobs for all view
    const allResult = await listPublishingJobs(tenantId, { view: 'all' });
    assert.ok(allResult, 'Result should be returned');
    assert.equal(allResult.items.length, 1);
  } finally {
    // Cleanup
    await pgQuery('DELETE FROM publishing_jobs WHERE tenant_id = $1', [tenantId]);
    await pgQuery('DELETE FROM publishing_accounts WHERE tenant_id = $1', [tenantId]);
  }
});

test('listPublishingJobs: metrics strictly scope to selected brand, platform, and preserve counts across tabs/status', async () => {
  const ts = Date.now();
  const tenantId = `test_metrics_brand_${ts}`;
  const accAlpha = `acc_alpha_${ts}`;
  const accBeta = `acc_beta_${ts}`;
  const brandAlphaId = `bp_alpha_${ts}`;
  const brandBetaId = `bp_beta_${ts}`;
  const cfAlphaId = `cf_alpha_${ts}`;
  const cfBetaId = `cf_beta_${ts}`;

  try {
    await pgQuery(
      `INSERT INTO brand_profiles (id, tenant_id, brand_name, visual_signature)
       VALUES ($1, $3, 'Brand Alpha', 'sig'), ($2, $3, 'Brand Beta', 'sig')`,
      [brandAlphaId, brandBetaId, tenantId]
    );

    await pgQuery(
      `INSERT INTO publishing_accounts (id, tenant_id, platform, provider, display_name, status)
       VALUES ($1, $3, 'tiktok', 'repliz', 'Alpha TT', 'active'),
              ($2, $3, 'facebook', 'repliz', 'Beta FB', 'active')`,
      [accAlpha, accBeta, tenantId]
    );

    await pgQuery(
      `INSERT INTO content_flow_items (id, tenant_id, source_type, source_campaign_id, source_item_id, account_name, video_id, brand_profile_id)
       VALUES ($1, $5, 'multiplier', 'cmp_a', '1', 'brandalpha', $1, $3),
              ($2, $5, 'multiplier', 'cmp_b', '2', 'brandbeta', $2, $4)`,
      [cfAlphaId, cfBetaId, brandAlphaId, brandBetaId, tenantId]
    );

    // Brand Alpha: 1 scheduled, 1 processing, 1 published today (WIB), 1 retry_wait, 0 failed
    // Brand Beta:  1 scheduled, 0 processing, 1 published today (WIB), 0 retry_wait, 2 failed
    await pgQuery(
      `INSERT INTO publishing_jobs (
        id, tenant_id, account_id, content_id, platform, publish_mode, media_type,
        caption_snapshot, media_url_snapshot, scheduled_at, published_at, status, created_by, idempotency_key
      ) VALUES
        ($1, $11, $9,  $12, 'tiktok',   'live', 'video', 'A1', 'https://example.com/a1.mp4', NOW() + INTERVAL '1 hour', NULL, 'scheduled',  'test', $1),
        ($2, $11, $9,  $12, 'tiktok',   'live', 'video', 'A2', 'https://example.com/a2.mp4', NOW() + INTERVAL '2 hour', NULL, 'processing', 'test', $2),
        ($3, $11, $9,  $12, 'tiktok',   'live', 'video', 'A3', 'https://example.com/a3.mp4', NOW() - INTERVAL '1 hour', NOW(), 'published', 'test', $3),
        ($4, $11, $9,  $12, 'tiktok',   'live', 'video', 'A4', 'https://example.com/a4.mp4', NOW() + INTERVAL '3 hour', NULL, 'retry_wait', 'test', $4),
        ($5, $11, $10, $13, 'facebook', 'live', 'video', 'B1', 'https://example.com/b1.mp4', NOW() + INTERVAL '1 hour', NULL, 'scheduled',  'test', $5),
        ($6, $11, $10, $13, 'facebook', 'live', 'video', 'B2', 'https://example.com/b2.mp4', NOW() - INTERVAL '1 hour', NOW(), 'published', 'test', $6),
        ($7, $11, $10, $13, 'facebook', 'live', 'video', 'B3', 'https://example.com/b3.mp4', NOW() - INTERVAL '2 hour', NULL, 'failed',     'test', $7),
        ($8, $11, $10, $13, 'facebook', 'live', 'video', 'B4', 'https://example.com/b4.mp4', NOW() - INTERVAL '3 hour', NULL, 'needs_review', 'test', $8)`,
      [
        `pub_a1_${ts}`, `pub_a2_${ts}`, `pub_a3_${ts}`, `pub_a4_${ts}`,
        `pub_b1_${ts}`, `pub_b2_${ts}`, `pub_b3_${ts}`, `pub_b4_${ts}`,
        accAlpha, accBeta, tenantId, cfAlphaId, cfBetaId
      ]
    );

    const allRes = await listPublishingJobs(tenantId, { view: 'queue', brand: 'all' });
    assert.deepEqual(allRes.metrics, {
      scheduled: 3, // A1 + A2 + B1
      publishedToday: 2, // A3 + B2
      retryWait: 1, // A4
      needsAction: 2 // B3 + B4
    });

    // Brand Alpha via display name ("Brand Alpha")
    const alphaRes = await listPublishingJobs(tenantId, { view: 'queue', brand: 'Brand Alpha' });
    assert.deepEqual(alphaRes.metrics, {
      scheduled: 2,
      publishedToday: 1,
      retryWait: 1,
      needsAction: 0
    });

    // Brand Alpha via slug ("brandalpha") even on history/failed view
    const alphaHistoryRes = await listPublishingJobs(tenantId, { view: 'history', status: 'failed', brand: 'brandalpha' });
    assert.deepEqual(alphaHistoryRes.metrics, {
      scheduled: 2,
      publishedToday: 1,
      retryWait: 1,
      needsAction: 0
    });
    assert.equal(alphaHistoryRes.total, 0);

    // Brand Beta
    const betaRes = await listPublishingJobs(tenantId, { view: 'queue', brand: 'Brand Beta' });
    assert.deepEqual(betaRes.metrics, {
      scheduled: 1,
      publishedToday: 1,
      retryWait: 0,
      needsAction: 2
    });

    // Platform filter also scopes metrics
    const fbOnlyRes = await listPublishingJobs(tenantId, { view: 'queue', brand: 'all', platform: 'facebook' });
    assert.deepEqual(fbOnlyRes.metrics, {
      scheduled: 1,
      publishedToday: 1,
      retryWait: 0,
      needsAction: 2
    });
  } finally {
    await pgQuery('DELETE FROM publishing_jobs WHERE tenant_id = $1', [tenantId]).catch(() => {});
    await pgQuery('DELETE FROM content_flow_items WHERE tenant_id = $1', [tenantId]).catch(() => {});
    await pgQuery('DELETE FROM publishing_accounts WHERE tenant_id = $1', [tenantId]).catch(() => {});
    await pgQuery('DELETE FROM brand_profiles WHERE tenant_id = $1', [tenantId]).catch(() => {});
  }
});
