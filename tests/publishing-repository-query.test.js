import test, { after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import {
  listPublishingJobs,
  savePublishingAccount,
  listPublishingAccounts,
  updatePublishingAccount,
  getPublishingAccountImpact,
  deletePublishingAccount
} from '../lib/publishing-repository.js';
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

test('listPublishingJobs: date filter uses published_at (WIB) for published and scheduled_at (WIB) for others, plus product search', async () => {
  const ts = Date.now();
  const tenantId = `test_date_wib_${ts}`;
  const accId = `acc_wib_${ts}`;
  const cfOatId = `cf_oat_${ts}`;
  const cfCocoaId = `cf_cocoa_${ts}`;

  try {
    await pgQuery(
      `INSERT INTO publishing_accounts (id, tenant_id, platform, provider, display_name, status)
       VALUES ($1, $2, 'tiktok', 'repliz', 'NutriBake TT', 'active')`,
      [accId, tenantId]
    );

    await pgQuery(
      `INSERT INTO content_flow_items (id, tenant_id, source_type, source_campaign_id, source_item_id, account_name, nama_produk, video_id)
       VALUES
         ($1, $3, 'multiplier', 'cmp_1', '1', 'nutribake_id', 'Rolled Oat Premium 500g', $1),
         ($2, $3, 'multiplier', 'cmp_2', '2', 'nutribake_id', 'Cocoa Powder 250g', $2)`,
      [cfOatId, cfCocoaId, tenantId]
    );

    // Job 1: scheduled 1 Des 23:50 WIB, published 2 Des 00:05 WIB -> counts on 2026-12-02 Published
    // Job 2: scheduled 2 Des 10:00 WIB -> counts on 2026-12-02 Scheduled
    // Job 3: scheduled 2 Des 14:00 WIB -> failed -> counts on 2026-12-02 Failed
    // Job 4: scheduled 1 Des 12:00 WIB, published 1 Des 12:05 WIB -> counts on 2026-12-01 Published
    await pgQuery(
      `INSERT INTO publishing_jobs (
        id, tenant_id, account_id, content_id, platform, publish_mode, media_type,
        title_snapshot, caption_snapshot, media_url_snapshot, scheduled_at, published_at, status, created_by, idempotency_key
      ) VALUES
        ($1, $5, $6, $7, 'tiktok', 'live', 'video', 'Sarapan Oat', 'Cap 1', 'https://example.com/1.mp4', '2026-12-01T23:50:00+07:00', '2026-12-02T00:05:00+07:00', 'published', 'test', $1),
        ($2, $5, $6, $8, 'tiktok', 'live', 'video', 'Cokelat Hangat', 'Cap 2', 'https://example.com/2.mp4', '2026-12-02T10:00:00+07:00', NULL, 'processing', 'test', $2),
        ($3, $5, $6, $8, 'tiktok', 'live', 'video', 'Brownies Kukus', 'Cap 3', 'https://example.com/3.mp4', '2026-12-02T14:00:00+07:00', NULL, 'failed', 'test', $3),
        ($4, $5, $6, $7, 'tiktok', 'live', 'video', 'Smoothie Oat', 'Cap 4', 'https://example.com/4.mp4', '2026-12-01T12:00:00+07:00', '2026-12-01T12:05:00+07:00', 'published', 'test', $4)`,
      [`pub_d1_${ts}`, `pub_d2_${ts}`, `pub_d3_${ts}`, `pub_d4_${ts}`, tenantId, accId, cfOatId, cfCocoaId]
    );

    const dec2 = await listPublishingJobs(tenantId, { view: 'all', date: '2026-12-02', includeSummary: true });
    assert.deepEqual(dec2.metrics, {
      scheduled: 1,
      publishedToday: 1,
      retryWait: 0,
      needsAction: 1
    });
    assert.equal(dec2.total, 3);
    assert.equal(dec2.publishedTotal, 1);
    assert.equal(dec2.summary.platforms.tiktok.total, 3);
    assert.equal(dec2.summary.platforms.tiktok.published, 1);
    assert.equal(dec2.summary.brands.length, 1);
    assert.equal(dec2.summary.brands[0].brand, 'nutribake_id');
    assert.equal(dec2.summary.brands[0].tiktok, 3);
    assert.equal(dec2.summary.products.length, 2);
    assert.equal(dec2.summary.products[0].product_name, 'Cocoa Powder 250g');
    assert.equal(dec2.summary.products[0].scheduled, 1);
    assert.equal(dec2.summary.products[0].failed, 1);

    const dec1 = await listPublishingJobs(tenantId, { view: 'all', date: '2026-12-01' });
    assert.deepEqual(dec1.metrics, {
      scheduled: 0,
      publishedToday: 1,
      retryWait: 0,
      needsAction: 0
    });
    assert.equal(dec1.total, 1);

    // Search by nama_produk works
    const searchCocoa = await listPublishingJobs(tenantId, { view: 'all', date: '2026-12-02', search: 'Cocoa Powder' });
    assert.equal(searchCocoa.total, 2);
    assert.equal(searchCocoa.metrics.scheduled, 1);
    assert.equal(searchCocoa.metrics.needsAction, 1);

    // status=scheduled_active matches processing/scheduled
    const activeOnly = await listPublishingJobs(tenantId, { view: 'all', date: '2026-12-02', status: 'scheduled_active' });
    assert.equal(activeOnly.total, 1);
    assert.equal(activeOnly.items[0].title_snapshot, 'Cokelat Hangat');

    // Without date, publishedTotal returns all published across all dates
    const allDays = await listPublishingJobs(tenantId, { view: 'all' });
    assert.equal(allDays.publishedTotal, 2);
  } finally {
    await pgQuery('DELETE FROM publishing_jobs WHERE tenant_id = $1', [tenantId]).catch(() => {});
    await pgQuery('DELETE FROM content_flow_items WHERE tenant_id = $1', [tenantId]).catch(() => {});
    await pgQuery('DELETE FROM publishing_accounts WHERE tenant_id = $1', [tenantId]).catch(() => {});
  }
});

test('publishingAccounts: archive hides from active list, survives sync, impact counts jobs, and delete removes account', async () => {
  const ts = Date.now();
  const tenantId = `test_acc_archive_${ts}`;
  const providerAccId = `rep_acc_${ts}`;

  try {
    const created = await savePublishingAccount({
      tenantId,
      provider: 'repliz',
      platform: 'tiktok',
      displayName: 'Akun Uji Arsip',
      providerAccountId: providerAccId,
      status: 'active'
    });
    assert.equal(created.status, 'active');

    await pgQuery(
      `INSERT INTO publishing_jobs (
        id, tenant_id, account_id, content_id, platform, publish_mode, media_type,
        caption_snapshot, media_url_snapshot, scheduled_at, status, created_by, idempotency_key
      ) VALUES
        ($1, $3, $4, 'cnt_1', 'tiktok', 'live', 'video', 'Cap 1', 'https://example.com/1.mp4', NOW() + INTERVAL '2 hour', 'scheduled', 'test', $1),
        ($2, $3, $4, 'cnt_2', 'tiktok', 'live', 'video', 'Cap 2', 'https://example.com/2.mp4', NOW() - INTERVAL '2 hour', 'published', 'test', $2)`,
      [`pub_act_${ts}`, `pub_done_${ts}`, tenantId, created.id]
    );

    // Impact counts 1 active job, 1 published job, 2 total
    const impact = await getPublishingAccountImpact(tenantId, created.id);
    assert.equal(impact.activeJobs, 1);
    assert.equal(impact.publishedJobs, 1);
    assert.equal(impact.totalJobs, 2);

    // Archive account
    const archived = await updatePublishingAccount(tenantId, created.id, { status: 'archived' });
    assert.equal(archived.status, 'archived');

    // Syncing same Repliz account preserves archived status
    const afterSync = await savePublishingAccount({
      tenantId,
      provider: 'repliz',
      platform: 'tiktok',
      displayName: 'Akun Uji Arsip',
      providerAccountId: providerAccId,
      status: 'active'
    });
    assert.equal(afterSync.status, 'archived');

    // Default list excludes archived; includeArchived includes it
    const activeList = await listPublishingAccounts(tenantId);
    assert.equal(activeList.length, 0);
    const fullList = await listPublishingAccounts(tenantId, { includeArchived: true });
    assert.equal(fullList.length, 1);
    assert.equal(fullList[0].status, 'archived');

    // Delete removes account
    const deleted = await deletePublishingAccount(tenantId, created.id);
    assert.equal(deleted, true);
    const afterDelete = await listPublishingAccounts(tenantId, { includeArchived: true });
    assert.equal(afterDelete.length, 0);
  } finally {
    await pgQuery('DELETE FROM publishing_jobs WHERE tenant_id = $1', [tenantId]).catch(() => {});
    await pgQuery('DELETE FROM publishing_accounts WHERE tenant_id = $1', [tenantId]).catch(() => {});
  }
});
