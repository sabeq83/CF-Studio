process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const { pgQuery, closePgPool } = await import('../lib/db-pg.js');
const {
  ensureOperatorCredentialsSchema,
  createOperatorCredential,
  deleteOperatorCredential
} = await import('../lib/operator-credentials-admin.js');
const { withTenantContext, withProductResearchAccess } = await import('../lib/auth.js');
const { assertAllowedBrand } = await import('../lib/operator-auth.js');
const {
  buildTokopediaSearchUrl,
  parseIdrPrice,
  parseIndonesianSoldCount,
  parseRatingAndReviews,
  unwrapTokopediaProductUrl,
  detectTokopediaBlock,
  filterTokopediaCandidates
} = await import('../lib/tokopedia-research-adapter.js');
const {
  processTokopediaResearchJob,
  promoteOperatorResearchCandidates,
  serializeOperatorResearchCandidate,
  startOperatorProductResearch
} = await import('../lib/research-operator-service.js');
const {
  DEFAULT_PRODUCT_PHOTO_GLABS_MODEL,
  generateWithGlabs,
  resolveProductPhotoGlabsModel
} = await import('../lib/product-photo-providers/glabs.js');
const {
  isGlabsPolicyOrRejectedError,
  normalizeGlabsImageModel
} = await import('../lib/webhook-client.js');
const { POST: startRoutePost } = await import('../app/api/operator/v2/research/start/route.js');
const { GET: statusRouteGet } = await import('../app/api/operator/v2/research/status/route.js');
const { GET: candidatesRouteGet } = await import('../app/api/operator/v2/research/candidates/route.js');
const { POST: promoteRoutePost } = await import('../app/api/operator/v2/research/promote/route.js');
const { POST: radarSubmitPost } = await import('../app/api/operator/v2/product-research/submit/route.js');
const { GET: contentCatalogGet } = await import('../app/api/operator/v2/content-catalog/route.js');
const webResearchGet = withProductResearchAccess(async () => Response.json({ success: true }));

const ONE_PIXEL_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1EAAAAASUVORK5CYII=',
  'base64'
);

function makeRequest(url, { method = 'GET', token, tenantOverride, mcpTool, body } = {}) {
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (tenantOverride) headers.set('x-tenant-override', tenantOverride);
  if (mcpTool) headers.set('x-mcp-tool', mcpTool);
  if (body !== undefined) headers.set('content-type', 'application/json');
  return new Request(url, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

test('Tokopedia adapter pure parsers, URL canonicalizer, filters, and honest captcha detection', () => {
  assert.equal(
    buildTokopediaSearchUrl({ keyword: 'timbangan dapur', sortBy: 'sales', minPrice: 35000 }),
    'https://www.tokopedia.com/search?st=product&q=timbangan+dapur&ob=5&pmin=35000'
  );
  assert.equal(parseIdrPrice('Rp149.500'), 149500);
  assert.equal(parseIndonesianSoldCount('1,5rb+ terjual'), 1500);
  assert.equal(parseIndonesianSoldCount('250+ terjual'), 250);
  assert.deepEqual(parseRatingAndReviews('4,9', '(320 ulasan)'), { rating: 4.9, review_count: 320 });

  assert.equal(
    unwrapTokopediaProductUrl('https://ta.tokopedia.com/promo?r=https%3A%2F%2Fwww.tokopedia.com%2Ftokoku%2Ftimbangan-digital%3FextParam%3Dabc'),
    'https://www.tokopedia.com/tokoku/timbangan-digital'
  );
  assert.equal(unwrapTokopediaProductUrl('https://www.tokopedia.com/search?q=abc'), null);

  const captchaBlock = detectTokopediaBlock({ httpStatus: 200, title: 'Verifikasi Keamanan - Captcha' });
  assert.equal(captchaBlock.blocked, true);
  assert.equal(captchaBlock.reason_code, 'CAPTCHA_DETECTED');

  const rateLimitBlock = detectTokopediaBlock({ httpStatus: 429 });
  assert.equal(rateLimitBlock.blocked, true);
  assert.equal(rateLimitBlock.reason_code, 'RATE_LIMITED');

  const filtered = filterTokopediaCandidates(
    [
      { name: 'A', price_idr: 50000, sold_count: 100, rating: 4.9 },
      { name: 'B', price_idr: 15000, sold_count: 500, rating: 4.9 },
      { name: 'C', price_idr: 80000, sold_count: 5, rating: 4.9 },
      { name: 'D', price_idr: 80000, sold_count: 200, rating: 4.1 }
    ],
    { min_price: 30000, min_sold: 50, min_rating: 4.5 }
  );
  assert.deepEqual(filtered.map(x => x.name), ['A']);
});

test('Research Produk MCP Operator: scope 403, tenant/brand isolation, preview dry-run, and execute flows', async t => {
  await ensureOperatorCredentialsSchema();

  const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const tntA = `tnt_res_a_${suffix}`;
  const tntB = `tnt_res_b_${suffix}`;
  const brandAff = `brd_aff_${suffix}`;
  const brandOther = `brd_kawan_${suffix}`;
  const actor = { id: 'usr_superadmin_test' };
  const credIds = [];
  const batchIds = [];
  const jobIds = [];
  const productIds = [];

  await pgQuery(
    `INSERT INTO tenants (id, name, slug, timezone, status)
     VALUES ($1, $2, $3, 'Asia/Jakarta', 'active'),
            ($4, $5, $6, 'Asia/Jakarta', 'active')`,
    [tntA, `Research Test A ${suffix}`, `res-a-${suffix}`, tntB, `Research Test B ${suffix}`, `res-b-${suffix}`]
  );

  await pgQuery(
    `INSERT INTO brand_profiles (id, tenant_id, brand_name, tone_of_voice, visual_signature)
     VALUES ($1, $2, 'NutriBake Aff Test', 'Informatif', 'Clean studio'),
            ($3, $4, 'KawanKarier Test', 'Formal', 'Corporate studio')`,
    [brandAff, tntA, brandOther, tntA]
  );

  t.after(async () => {
    for (const bid of batchIds) {
      await pgQuery(`DELETE FROM research_batches WHERE id = $1`, [bid]).catch(() => {});
    }
    for (const jid of jobIds) {
      await pgQuery(`DELETE FROM scheduler_jobs WHERE id = $1`, [jid]).catch(() => {});
    }
    for (const pid of productIds) {
      await pgQuery(`DELETE FROM brand_products WHERE product_id = $1`, [pid]).catch(() => {});
      await pgQuery(`DELETE FROM product_extractions WHERE id = $1`, [pid]).catch(() => {});
    }
    for (const cid of credIds) {
      await pgQuery(`DELETE FROM operator_credentials WHERE id = $1`, [cid]).catch(() => {});
    }
    await pgQuery(`DELETE FROM brand_profiles WHERE id = ANY($1::text[])`, [[brandAff, brandOther]]).catch(() => {});
    await pgQuery(`DELETE FROM tenant_audit_events WHERE tenant_id = ANY($1::text[])`, [[tntA, tntB, 'default_tenant']]).catch(() => {});
    await pgQuery(`DELETE FROM tenants WHERE id = ANY($1::text[])`, [[tntA, tntB]]).catch(() => {});
    await fs.promises.rm(path.join(process.cwd(), 'public', 'uploads', 'research-batches', tntA), { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(path.join(process.cwd(), 'public', 'uploads', 'products', tntA), { recursive: true, force: true }).catch(() => {});
    await closePgPool();
  });

  // 1. Legacy operator WITHOUT product_research:* scopes
  const legacyCred = await createOperatorCredential({
    name: `Legacy Op ${suffix}`,
    tenant_id: tntA,
    scopes: ['content:read', 'content:create', 'automation:read']
  }, actor);
  credIds.push(legacyCred.credential.id);

  const legacyStart = await startRoutePost(makeRequest('http://localhost/api/operator/v2/research/start', {
    method: 'POST',
    token: legacyCred.token,
    body: { keywords: ['timbangan kue'] }
  }));
  assert.equal(legacyStart.status, 403);
  assert.equal((await legacyStart.json()).code, 'OPERATOR_SCOPE_FORBIDDEN');

  const legacyStatus = await statusRouteGet(makeRequest('http://localhost/api/operator/v2/research/status?batch_id=rb_x', {
    token: legacyCred.token
  }));
  assert.equal(legacyStatus.status, 403);
  assert.equal((await legacyStatus.json()).code, 'OPERATOR_SCOPE_FORBIDDEN');

  const legacyPromote = await promoteRoutePost(makeRequest('http://localhost/api/operator/v2/research/promote', {
    method: 'POST',
    token: legacyCred.token,
    body: { batch_id: 'rb_x', item_ids: ['ri_1'], mode: 'preview' }
  }));
  assert.equal(legacyPromote.status, 403);
  assert.equal((await legacyPromote.json()).code, 'OPERATOR_SCOPE_FORBIDDEN');

  const legacyRadarSubmit = await radarSubmitPost(makeRequest('http://localhost/api/operator/v2/product-research/submit', {
    method: 'POST',
    token: legacyCred.token,
    body: { candidate_refs: ['1'], mode: 'preview' }
  }));
  assert.equal(legacyRadarSubmit.status, 403);
  assert.equal((await legacyRadarSubmit.json()).code, 'OPERATOR_SCOPE_FORBIDDEN');

  // 2. Paperclip Affiliate credential on default_tenant: allowed ONLY on default_tenant, blocked on tntB
  const defaultPaperclip = await createOperatorCredential({
    name: `Paperclip Default ${suffix}`,
    tenant_id: 'default_tenant',
    allowed_tenant_ids: [],
    scopes: ['content:read', 'product_research:read', 'product_research:run', 'product_research:mcp_promote'],
    allowed_tools: [
      'cf_whoami',
      'cf_list_brand_profiles',
      'cf_search_catalog',
      'cf_get_product_detail',
      'cf_start_product_research',
      'cf_get_product_research_status',
      'cf_list_product_research_candidates',
      'cf_promote_product_research_candidates'
    ]
  }, actor);
  credIds.push(defaultPaperclip.credential.id);

  // Switch tenant to tntB -> 403 TENANT_FORBIDDEN
  const switchDenied = await statusRouteGet(makeRequest('http://localhost/api/operator/v2/research/status?batch_id=rb_none', {
    token: defaultPaperclip.token,
    tenantOverride: tntB
  }));
  assert.equal(switchDenied.status, 403);
  assert.equal((await switchDenied.json()).code, 'TENANT_FORBIDDEN');

  // Calling cf_create_publishing_job -> 403 TOOL_FORBIDDEN
  const publishHandler = withTenantContext(async () => new Response(JSON.stringify({ success: true })));
  const toolDenied = await publishHandler(makeRequest('http://localhost/api/v2/publishing', {
    method: 'POST',
    token: defaultPaperclip.token,
    mcpTool: 'cf_create_publishing_job',
    body: {}
  }), {});
  assert.equal(toolDenied.status, 403);
  assert.equal((await toolDenied.json()).code, 'TOOL_FORBIDDEN');

  // Web /api/research/batches still rejects operator tokens (WEB_SESSION_REQUIRED)
  const webDenied = await webResearchGet(makeRequest('http://localhost/api/research/batches', {
    token: defaultPaperclip.token
  }), {});
  assert.equal(webDenied.status, 403);
  assert.equal((await webDenied.json()).code, 'WEB_SESSION_REQUIRED');

  // Radar submit in preview mode writes ZERO DB rows (even on non-matching refs)
  const beforeImports = await pgQuery(`SELECT COUNT(*)::int AS cnt FROM product_research_imports WHERE tenant_id = 'default_tenant'`);
  const radarPreview = await radarSubmitPost(makeRequest('http://localhost/api/operator/v2/product-research/submit', {
    method: 'POST',
    token: defaultPaperclip.token,
    body: { candidate_refs: ['nonexistent_ref_preview_only'], mode: 'preview' }
  }));
  assert.equal(radarPreview.status, 200);
  const afterImports = await pgQuery(`SELECT COUNT(*)::int AS cnt FROM product_research_imports WHERE tenant_id = 'default_tenant'`);
  assert.equal(afterImports.rows[0].cnt, beforeImports.rows[0].cnt);

  // 3. Brand-isolated Paperclip Affiliate credential on tntA (locked to brandAff, NOT brandOther)
  const paperclipA = await createOperatorCredential({
    name: `Paperclip BrandA ${suffix}`,
    tenant_id: tntA,
    allowed_tenant_ids: [],
    allowed_brand_ids: [brandAff],
    scopes: ['content:read', 'product_research:read', 'product_research:run', 'product_research:mcp_promote']
  }, actor);
  credIds.push(paperclipA.credential.id);

  // Brand profiles via content-catalog shows only brandAff; direct check rejects brandOther with 403 BRAND_FORBIDDEN
  const catListRes = await contentCatalogGet(makeRequest('http://localhost/api/operator/v2/content-catalog', {
    token: paperclipA.token
  }));
  assert.equal(catListRes.status, 200);
  const catListBody = await catListRes.json();
  assert.deepEqual(catListBody.brands.map(b => b.id), [brandAff]);

  assert.throws(
    () => assertAllowedBrand({ isMaster: false, allowedBrandIds: [brandAff] }, brandOther),
    err => err.code === 'BRAND_FORBIDDEN' && err.status === 403
  );

  // Start research for brandOther -> 403 BRAND_FORBIDDEN
  const startForbiddenBrand = await startRoutePost(makeRequest('http://localhost/api/operator/v2/research/start', {
    method: 'POST',
    token: paperclipA.token,
    body: { keywords: ['kemeja kerja'], brand_id: brandOther }
  }));
  assert.equal(startForbiddenBrand.status, 403);
  assert.equal((await startForbiddenBrand.json()).code, 'BRAND_FORBIDDEN');

  // Start research for allowed brandAff -> queued
  const startOkRes = await startRoutePost(makeRequest('http://localhost/api/operator/v2/research/start', {
    method: 'POST',
    token: paperclipA.token,
    body: {
      keywords: ['timbangan kue digital'],
      brand_id: brandAff,
      marketplace: 'tokopedia',
      sort_by: 'sales',
      max_products_per_keyword: 5,
      execution_mode: 'manual_review'
    }
  }));
  assert.equal(startOkRes.status, 200);
  const startOk = await startOkRes.json();
  assert.equal(startOk.status, 'queued');
  assert.equal(startOk.auto_promote, false);
  batchIds.push(startOk.batch_id);
  if (/^\d+$/.test(startOk.job_id)) jobIds.push(Number(startOk.job_id));

  // Execute worker with mocked Tokopedia search & mock image fetch (no network calls)
  const mockFetch = async () => new Response(ONE_PIXEL_PNG_BUFFER, {
    status: 200,
    headers: { 'content-type': 'image/png' }
  });
  const mockCopyFetch = async () => new Response(JSON.stringify({
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            nama_final: 'Timbangan Kue Digital Presisi 5kg',
            deskripsi_final: 'Timbangan dapur digital kapasitas maksimal 5 kg dengan layar LCD jernih dan fitur tare untuk menimbang bahan kue secara presisi.',
            usp: '- Kapasitas hingga 5 kg\n- Layar LCD mudah dibaca\n- Fitur tare untuk wadah',
            pain_point: 'Memastikan takaran bahan kue akurat tanpa meleset.',
            target_audience: 'Pembuat kue rumahan',
            kategori: 'Peralatan Dapur',
            tags: 'timbangan, kue, dapur, digital',
            sumber_klaim: 'deskripsi listing Tokopedia',
            relevan_kata_kunci: true
          })
        }]
      }
    }]
  }), { status: 200, headers: { 'content-type': 'application/json' } });

  await processTokopediaResearchJob(
    {
      tenant_id: tntA,
      batch_id: startOk.batch_id,
      keywords: ['timbangan kue digital'],
      sort_by: 'sales',
      max_products_per_keyword: 5,
      execution_mode: 'manual_review',
      auto_promote: false
    },
    { id: Number(startOk.job_id), tenant_id: tntA },
    {
      fetchImpl: mockFetch,
      copyDeps: { fetchImpl: mockCopyFetch, apiKeyOverride: 'TEST_MOCK_API_KEY', modelOverride: 'gemini-2.5-flash' },
      searchExecutor: async ({ keyword }) => ({
        success: true,
        blocked: false,
        items: [{
          rank: 1,
          keyword,
          marketplace: 'tokopedia',
          product_url: 'https://www.tokopedia.com/tokodapur/timbangan-kue-digital-5kg',
          name: 'Timbangan Kue Digital 5kg Akurat',
          shop: 'tokodapur',
          price_idr: 85000,
          price_text: 'Rp85.000',
          sold_count: 420,
          rating: 4.9,
          review_count: 185,
          commission_rate: null,
          description: 'Timbangan dapur kapasitas 5kg dengan layar LCD.',
          gallery_urls: ['https://images.tokopedia.net/img/cache/700/sample-scale.png']
        }]
      })
    }
  );

  // Check status & candidate listing via operator HTTP routes
  const statusOkRes = await statusRouteGet(makeRequest(`http://localhost/api/operator/v2/research/status?batch_id=${startOk.batch_id}`, {
    token: paperclipA.token
  }));
  assert.equal(statusOkRes.status, 200);
  const statusOk = await statusOkRes.json();
  assert.equal(statusOk.status, 'completed');
  assert.equal(statusOk.batch_status, 'awaiting_pre_studio');
  assert.equal(statusOk.counts.collected, 1);

  const listCandRes = await candidatesRouteGet(makeRequest(`http://localhost/api/operator/v2/research/candidates?batch_id=${startOk.batch_id}`, {
    token: paperclipA.token
  }));
  assert.equal(listCandRes.status, 200);
  const listCand = await listCandRes.json();
  assert.equal(listCand.items.length, 1);
  const cand = listCand.items[0];
  assert.equal(cand.marketplace, 'tokopedia');
  assert.equal(cand.price_idr, 85000);
  assert.equal(cand.sold_count, 420);
  assert.equal(cand.rating, 4.9);
  assert.equal(cand.review_count, 185);
  assert.equal(cand.studio_mode, 'clean');
  assert.equal(cand.clean_photo_status, 'pending');
  assert.ok(Array.isArray(cand.gallery_urls));

  // Promote in PREVIEW mode: zero DB writes (published_product_id stays null, batch_status stays awaiting_pre_studio)
  const previewRes = await promoteRoutePost(makeRequest('http://localhost/api/operator/v2/research/promote', {
    method: 'POST',
    token: paperclipA.token,
    body: {
      batch_id: startOk.batch_id,
      item_ids: [cand.item_id],
      execution_mode: 'full_auto',
      mode: 'preview'
    }
  }));
  assert.equal(previewRes.status, 200);
  const previewBody = await previewRes.json();
  assert.equal(previewBody.mode, 'preview');
  assert.equal(previewBody.dry_run, true);

  const dbCheckAfterPreview = await pgQuery(
    `SELECT status, execution_mode FROM research_batches WHERE id = $1`,
    [startOk.batch_id]
  );
  assert.equal(dbCheckAfterPreview.rows[0].status, 'awaiting_pre_studio');
  assert.equal(dbCheckAfterPreview.rows[0].execution_mode, 'manual_review');

  // Execute promote in full_auto with mock studioDeps -> creates product in product_extractions
  const identityA = {
    tenantId: tntA,
    actor: paperclipA.credential.id,
    isMaster: false,
    allowedBrandIds: [brandAff]
  };
  const execRes = await promoteOperatorResearchCandidates({
    identity: identityA,
    body: {
      batch_id: startOk.batch_id,
      item_ids: [cand.item_id],
      brand_id: brandAff,
      execution_mode: 'full_auto',
      studio_mode: 'use_original',
      mode: 'execute'
    },
    deps: {
      fetchImpl: mockFetch,
      copyDeps: { fetchImpl: mockCopyFetch, apiKeyOverride: 'TEST_MOCK_API_KEY', modelOverride: 'gemini-2.5-flash' },
      studioDeps: { fetchImpl: mockFetch }
    }
  });
  assert.equal(execRes.success, true);
  assert.equal(execRes.status, 'published');
  assert.equal(execRes.published.length, 1);
  productIds.push(execRes.published[0].product_id);

  // Honest captcha failure reporting test
  const captchaBatch = await startOperatorProductResearch({
    identity: identityA,
    body: { keywords: ['mixer roti'], brand_id: brandAff },
    deps: { triggerQueue: false }
  });
  batchIds.push(captchaBatch.batch_id);
  if (/^\d+$/.test(captchaBatch.job_id)) jobIds.push(Number(captchaBatch.job_id));

  const captchaResult = await processTokopediaResearchJob(
    { tenant_id: tntA, batch_id: captchaBatch.batch_id, keywords: ['mixer roti'] },
    { id: Number(captchaBatch.job_id), tenant_id: tntA },
    {
      searchExecutor: async () => ({
        success: false,
        blocked: true,
        reason_code: 'CAPTCHA_DETECTED',
        error: 'Tokopedia menampilkan gerbang verifikasi/pembatasan (CAPTCHA_DETECTED).',
        items: []
      })
    }
  );
  assert.equal(captchaResult.status, 'failed');
  assert.equal(captchaResult.marketplace_errors[0].code, 'CAPTCHA_DETECTED');

  // content-catalog respects brand isolation too
  const catDenied = await contentCatalogGet(makeRequest(`http://localhost/api/operator/v2/content-catalog?brand=${brandOther}`, {
    token: paperclipA.token
  }));
  assert.equal(catDenied.status, 403);
  assert.equal((await catDenied.json()).code, 'BRAND_FORBIDDEN');
});

test('G-Labs product photo model resolution, studio_error exposure, and failed item retry', async t => {
  // 1. Model normalization & non-Pro default (never falls back to webhook_image_model)
  assert.equal(DEFAULT_PRODUCT_PHOTO_GLABS_MODEL, 'nano_banana_2');
  assert.equal(resolveProductPhotoGlabsModel(null), 'nano_banana_2');
  assert.equal(resolveProductPhotoGlabsModel(''), 'nano_banana_2');
  assert.equal(resolveProductPhotoGlabsModel('nano_banana'), 'nano_banana_2');
  assert.equal(normalizeGlabsImageModel('nano_banana_2_lite'), 'nano_banana_2_lite');
  assert.equal(normalizeGlabsImageModel('nano_banana_3'), 'nano_banana_3');
  assert.equal(isGlabsPolicyOrRejectedError('PUBLIC_ERROR_UNUSUAL_ACTIVITY'), true);

  let calledWith = null;
  const glabsRes = await generateWithGlabs(
    { referenceImage: 'data:image/png;base64,AA==', prompt: 'Clean studio photo', tenantId: 'default_tenant' },
    {
      getSettingFn: async key => (key === 'webhook_image_model' ? 'nano_banana_pro' : null),
      generateImageFn: async args => {
        calledWith = args;
        return { task_id: 'tsk_nonpro_1', effective_model: args.model };
      }
    }
  );
  assert.equal(calledWith.model, 'nano_banana_2');
  assert.equal(calledWith.fallbackOnReject, true);
  assert.equal(glabsRes.model, 'nano_banana_2');

  // 2. serializeOperatorResearchCandidate exposes studio_error & studio_provider
  const serializedFailed = serializeOperatorResearchCandidate({
    id: 'ri_fail_1',
    item_key: 'https://www.tokopedia.com/toko/loyang',
    studio_mode: 'clean',
    studio_status: 'failed',
    studio_provider: 'glabs',
    studio_error: 'PUBLIC_ERROR_UNUSUAL_ACTIVITY',
    raw_product: { name: 'Loyang Kue', price_idr: 55000 }
  }, { marketplace: 'tokopedia' });
  assert.equal(serializedFailed.studio_provider, 'glabs');
  assert.equal(serializedFailed.studio_error, 'PUBLIC_ERROR_UNUSUAL_ACTIVITY');
  assert.equal(serializedFailed.error, 'PUBLIC_ERROR_UNUSUAL_ACTIVITY');

  // 3. Retry previously failed / stuck processing item via promoteOperatorResearchCandidates
  const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const tntId = `tnt_retry_${suffix}`;
  const brandId = `brd_retry_${suffix}`;
  const createdProducts = [];
  let batchId = null;

  await pgQuery(`INSERT INTO tenants (id, name, slug, timezone, status) VALUES ($1, $2, $3, 'Asia/Jakarta', 'active')`, [tntId, `Retry ${suffix}`, `retry-${suffix}`]);
  await pgQuery(`INSERT INTO brand_profiles (id, tenant_id, brand_name, tone_of_voice, visual_signature) VALUES ($1, $2, 'Retry Brand', 'Informatif', 'Clean studio')`, [brandId, tntId]);

  t.after(async () => {
    if (batchId) await pgQuery(`DELETE FROM research_batches WHERE id = $1`, [batchId]).catch(() => {});
    for (const pid of createdProducts) {
      await pgQuery(`DELETE FROM brand_products WHERE product_id = $1`, [pid]).catch(() => {});
      await pgQuery(`DELETE FROM product_extractions WHERE id = $1`, [pid]).catch(() => {});
    }
    await pgQuery(`DELETE FROM brand_profiles WHERE id = $1`, [brandId]).catch(() => {});
    await pgQuery(`DELETE FROM tenants WHERE id = $1`, [tntId]).catch(() => {});
    await fs.promises.rm(path.join(process.cwd(), 'public', 'uploads', 'research-batches', tntId), { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(path.join(process.cwd(), 'public', 'uploads', 'products', tntId), { recursive: true, force: true }).catch(() => {});
    await closePgPool();
  });

  const started = await startOperatorProductResearch({
    identity: { tenantId: tntId, actor: 'op_retry', isMaster: false, allowedBrandIds: [brandId] },
    body: { keywords: ['loyang kue'], brand_id: brandId },
    deps: { triggerQueue: false }
  });
  batchId = started.batch_id;

  const copyJson = JSON.stringify({
    nama_final: 'Loyang Kue Bolu Anti Lengket',
    deskripsi_final: 'Loyang kue bolu berbahan kokoh anti lengket yang merata menghantarkan panas untuk memanggang bolu dan marmer cake rumahan.',
    usp: '- Lapisan anti lengket\n- Panas merata\n- Mudah dibersihkan',
    pain_point: 'Adonan kue lengket dan susah dilepas dari loyang.',
    target_audience: 'Pembuat kue rumahan',
    kategori: 'Peralatan Dapur',
    tags: 'loyang, kue, bolu',
    sumber_klaim: 'deskripsi listing',
    relevan_kata_kunci: true
  });
  const mockCopyFetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: copyJson }] } }]
  }), { status: 200, headers: { 'content-type': 'application/json' } });
  const mockImgFetch = async () => new Response(ONE_PIXEL_PNG_BUFFER, { status: 200, headers: { 'content-type': 'image/png' } });

  await processTokopediaResearchJob(
    { tenant_id: tntId, batch_id: batchId, keywords: ['loyang kue'] },
    { id: 99999, tenant_id: tntId },
    {
      fetchImpl: mockImgFetch,
      copyDeps: { fetchImpl: mockCopyFetch, apiKeyOverride: 'TEST_MOCK_API_KEY', modelOverride: 'gemini-2.5-flash' },
      searchExecutor: async ({ keyword }) => ({
        success: true,
        blocked: false,
        items: [{
          rank: 1,
          keyword,
          marketplace: 'tokopedia',
          product_url: 'https://www.tokopedia.com/tokoku/loyang-bolu-anti-lengket',
          name: 'Loyang Bolu Anti Lengket',
          price_idr: 55000,
          description: 'Loyang kue bolu anti lengket.',
          gallery_urls: ['https://images.tokopedia.net/img/cache/700/sample-loyang.png']
        }]
      })
    }
  );

  // Simulate previous failed Studio run on the item
  const itemRow = (await pgQuery(`SELECT id FROM research_items WHERE batch_id = $1 LIMIT 1`, [batchId])).rows[0];
  await pgQuery(
    `UPDATE research_batches SET status = 'ready_for_review', execution_mode = 'full_auto' WHERE id = $1`,
    [batchId]
  );
  await pgQuery(
    `UPDATE research_items SET studio_status = 'failed', studio_provider = 'glabs', studio_task_id = 'old_task', studio_error = 'PUBLIC_ERROR_UNUSUAL_ACTIVITY' WHERE id = $1`,
    [itemRow.id]
  );

  // Retry via promoteOperatorResearchCandidates -> clears old studio_error and completes with clean_photo_url
  const retryRes = await promoteOperatorResearchCandidates({
    identity: { tenantId: tntId, actor: 'op_retry', isMaster: false, allowedBrandIds: [brandId] },
    body: { batch_id: batchId, item_ids: [itemRow.id], brand_id: brandId, execution_mode: 'full_auto', mode: 'execute' },
    deps: {
      fetchImpl: mockImgFetch,
      studioDeps: {
        fetchImpl: mockImgFetch,
        resolveProductPhotoProvider: async () => 'glabs',
        generateCleanProductPhoto: async () => ({ imageBuffer: ONE_PIXEL_PNG_BUFFER, provider: 'glabs' })
      }
    }
  });
  assert.equal(retryRes.success, true);
  assert.equal(retryRes.status, 'published');
  assert.ok(retryRes.published[0].clean_photo_url);
  createdProducts.push(retryRes.published[0].product_id);

  const afterItem = (await pgQuery(`SELECT studio_status, studio_error, clean_photo_url FROM research_items WHERE id = $1`, [itemRow.id])).rows[0];
  assert.equal(afterItem.studio_status, 'completed');
  assert.equal(afterItem.studio_error, null);
  assert.ok(afterItem.clean_photo_url);
});
