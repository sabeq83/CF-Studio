process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import module from 'node:module';

const repoRoot = process.cwd();
if (typeof module.registerHooks === 'function') {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('@/')) {
        const subPath = specifier.slice(2);
        const candidates = [
          path.join(repoRoot, subPath),
          path.join(repoRoot, `${subPath}.js`),
          path.join(repoRoot, subPath, 'index.js')
        ];
        const found = candidates.find(p => fs.existsSync(p) && fs.statSync(p).isFile());
        if (found) {
          return nextResolve(new URL(`file://${found}`).href, context);
        }
      }
      if (specifier === 'next/server') {
        const nextServerJs = path.join(repoRoot, 'node_modules/next/server.js');
        if (fs.existsSync(nextServerJs)) {
          return nextResolve(new URL(`file://${nextServerJs}`).href, context);
        }
      }
      return nextResolve(specifier, context);
    }
  });
}

const { pgQuery, closePgPool } = await import('../lib/db-pg.js');
const {
  ensureOperatorCredentialsSchema,
  createOperatorCredential,
  deleteOperatorCredential,
  OPERATOR_SCOPE_PRESETS,
  ALL_OPERATOR_SCOPES,
  MCP_TOOL_CATALOG_PREVIEW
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
const { POST: affiliateLinkPost } = await import('../app/api/operator/v2/products/affiliate-link/route.js');
const { GET: contentCatalogGet } = await import('../app/api/operator/v2/content-catalog/route.js');
const { PUT: brandProductsPut, DELETE: brandProductsDelete } = await import('../app/api/v2/brand-profiles/[id]/products/route.js');
const { POST: productBrandsPost } = await import('../app/api/v2/products/[id]/brands/route.js');
const { POST: productsPost } = await import('../app/api/v2/products/route.js');
const { PUT: productIdPut } = await import('../app/api/v2/products/[id]/route.js');
const { POST: publishingJobsPost } = await import('../app/api/v2/publishing/jobs/route.js');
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

test('Narrow product_research:link_affiliate scope, brand isolation, BRAND_LINK_EXISTS, and sync_global_if_empty', async t => {
  await ensureOperatorCredentialsSchema();

  assert.ok(ALL_OPERATOR_SCOPES.includes('product_research:link_affiliate'));
  assert.ok(MCP_TOOL_CATALOG_PREVIEW.includes('cf_link_product_brand'));
  assert.ok(MCP_TOOL_CATALOG_PREVIEW.includes('cf_set_product_affiliate_link'));
  const paperclipPreset = OPERATOR_SCOPE_PRESETS.find(p => p.id === 'paperclip_affiliate');
  assert.ok(paperclipPreset);
  assert.ok(paperclipPreset.scopes.includes('product_research:link_affiliate'));
  assert.equal(paperclipPreset.scopes.includes('content:create'), false);
  assert.equal(paperclipPreset.scopes.includes('automation:write'), false);

  const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const tenantId = `tnt_aff_${suffix}`;
  const nutribakeId = `brd_nutri_${suffix}`;
  const kawankarierId = `brd_kawan_${suffix}`;
  const prodEmptyId = `prod_empty_${suffix}`;
  const prodPresetLinkId = `prod_preset_${suffix}`;
  const credIds = [];

  await pgQuery(
    `INSERT INTO tenants (id, name, slug, timezone, status) VALUES ($1, $2, $3, 'Asia/Jakarta', 'active') ON CONFLICT (id) DO NOTHING`,
    [tenantId, 'Tenant Affiliate Test', tenantId]
  );
  await pgQuery(
    `INSERT INTO brand_profiles (id, tenant_id, brand_name, visual_signature) VALUES ($1, $2, 'NutriBake', 'Warm kitchen')`,
    [nutribakeId, tenantId]
  );
  await pgQuery(
    `INSERT INTO brand_profiles (id, tenant_id, brand_name, visual_signature) VALUES ($1, $2, 'KawanKarier', 'Office minimal')`,
    [kawankarierId, tenantId]
  );
  await pgQuery(
    `INSERT INTO product_extractions (id, tenant_id, product_name, product_description, unique_selling_point, affiliate_link, raw_photo_url)
     VALUES ($1, $2, 'Loyang Silikon Original', 'Deskripsi asli', 'Anti lengket asli', '', '/uploads/products/orig.png')`,
    [prodEmptyId, tenantId]
  );
  await pgQuery(
    `INSERT INTO product_extractions (id, tenant_id, product_name, product_description, unique_selling_point, affiliate_link)
     VALUES ($1, $2, 'Spatula Global Link', 'Deskripsi spatula', 'Tahan panas', 'https://s.shopee.co.id/existing-global')`,
    [prodPresetLinkId, tenantId]
  );

  t.after(async () => {
    for (const cid of credIds) {
      await deleteOperatorCredential({ id: cid }, { id: 'usr_superadmin_test' }).catch(() => {});
    }
    await pgQuery(`DELETE FROM brand_products WHERE tenant_id = $1`, [tenantId]).catch(() => {});
    await pgQuery(`DELETE FROM product_extractions WHERE tenant_id = $1`, [tenantId]).catch(() => {});
    await pgQuery(`DELETE FROM brand_profiles WHERE tenant_id = $1`, [tenantId]).catch(() => {});
    await pgQuery(`DELETE FROM tenants WHERE id = $1`, [tenantId]).catch(() => {});
  });

  const actor = { id: 'usr_superadmin_test' };
  const paperclipCred = await createOperatorCredential(
    {
      name: `Paperclip Affiliate ${suffix}`,
      tenant_id: tenantId,
      scopes: paperclipPreset.scopes,
      allowed_brand_ids: [nutribakeId]
    },
    actor
  );
  credIds.push(paperclipCred.credential.id);

  const contentCreateCred = await createOperatorCredential(
    {
      name: `Content Operator Restricted ${suffix}`,
      tenant_id: tenantId,
      scopes: ['content:read', 'content:create'],
      allowed_brand_ids: [nutribakeId]
    },
    actor
  );
  credIds.push(contentCreateCred.credential.id);

  // 1. Paperclip Affiliate BERHASIL mengisi link untuk brand yang diizinkan + sync global jika kosong, tanpa mengubah field lain
  const okRes = await affiliateLinkPost(makeRequest('http://localhost/api/operator/v2/products/affiliate-link', {
    method: 'POST',
    token: paperclipCred.token,
    mcpTool: 'cf_set_product_affiliate_link',
    body: {
      product_id: prodEmptyId,
      brand_id: nutribakeId,
      affiliate_link: 'https://s.shopee.co.id/nutri-loyang-1',
      tracking_code: 'NB_L1',
      product_name: 'HACKED NAME SHOULD BE IGNORED',
      unique_selling_point: 'HACKED USP'
    }
  }));
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.success, true);
  assert.equal(okJson.verified, true);
  assert.equal(okJson.changed, true);
  assert.equal(okJson.global_synced, true);
  assert.equal(okJson.brand_link.affiliate_link, 'https://s.shopee.co.id/nutri-loyang-1');
  assert.equal(okJson.brand_link.tracking_code, 'NB_L1');

  const prodAfterFirst = (await pgQuery(
    `SELECT product_name, unique_selling_point, affiliate_link, raw_photo_url FROM product_extractions WHERE id = $1`,
    [prodEmptyId]
  )).rows[0];
  assert.equal(prodAfterFirst.affiliate_link, 'https://s.shopee.co.id/nutri-loyang-1');
  assert.equal(prodAfterFirst.product_name, 'Loyang Silikon Original');
  assert.equal(prodAfterFirst.unique_selling_point, 'Anti lengket asli');
  assert.equal(prodAfterFirst.raw_photo_url, '/uploads/products/orig.png');

  // 1b. Produk dengan product_extractions.affiliate_link sudah terisi -> tidak ditimpa globalnya
  const okSecond = await affiliateLinkPost(makeRequest('http://localhost/api/operator/v2/products/affiliate-link', {
    method: 'POST',
    token: paperclipCred.token,
    mcpTool: 'cf_set_product_affiliate_link',
    body: {
      product_id: prodPresetLinkId,
      brand_id: nutribakeId,
      affiliate_link: 'https://s.shopee.co.id/nutri-spatula'
    }
  }));
  assert.equal(okSecond.status, 200);
  const okSecondJson = await okSecond.json();
  assert.equal(okSecondJson.global_synced, false);
  const prodSecondRow = (await pgQuery(`SELECT affiliate_link FROM product_extractions WHERE id = $1`, [prodPresetLinkId])).rows[0];
  assert.equal(prodSecondRow.affiliate_link, 'https://s.shopee.co.id/existing-global');

  // 2. Link berbeda dengan replace_existing=false ditolak BRAND_LINK_EXISTS (409) tanpa menimpa link lama
  const conflictRes = await affiliateLinkPost(makeRequest('http://localhost/api/operator/v2/products/affiliate-link', {
    method: 'POST',
    token: paperclipCred.token,
    mcpTool: 'cf_set_product_affiliate_link',
    body: {
      product_id: prodEmptyId,
      brand_id: nutribakeId,
      affiliate_link: 'https://s.shopee.co.id/nutri-loyang-2',
      replace_existing: false
    }
  }));
  assert.equal(conflictRes.status, 409);
  const conflictJson = await conflictRes.json();
  assert.equal(conflictJson.error_code, 'BRAND_LINK_EXISTS');
  const bpUnchanged = (await pgQuery(
    `SELECT affiliate_link FROM brand_products WHERE tenant_id = $1 AND brand_profile_id = $2 AND product_id = $3`,
    [tenantId, nutribakeId, prodEmptyId]
  )).rows[0];
  assert.equal(bpUnchanged.affiliate_link, 'https://s.shopee.co.id/nutri-loyang-1');

  // Dengan replace_existing=true berhasil diperbarui
  const replaceRes = await affiliateLinkPost(makeRequest('http://localhost/api/operator/v2/products/affiliate-link', {
    method: 'POST',
    token: paperclipCred.token,
    mcpTool: 'cf_set_product_affiliate_link',
    body: {
      product_id: prodEmptyId,
      brand_id: nutribakeId,
      affiliate_link: 'https://s.shopee.co.id/nutri-loyang-2',
      replace_existing: true
    }
  }));
  assert.equal(replaceRes.status, 200);
  assert.equal((await replaceRes.json()).brand_link.affiliate_link, 'https://s.shopee.co.id/nutri-loyang-2');

  // 3. Brand lain di luar allowed_brand_ids ditolak 403 BRAND_FORBIDDEN
  const crossBrandRes = await affiliateLinkPost(makeRequest('http://localhost/api/operator/v2/products/affiliate-link', {
    method: 'POST',
    token: paperclipCred.token,
    mcpTool: 'cf_set_product_affiliate_link',
    body: {
      product_id: prodEmptyId,
      brand_id: kawankarierId,
      affiliate_link: 'https://s.shopee.co.id/kawan-blocked'
    }
  }));
  assert.equal(crossBrandRes.status, 403);
  assert.equal((await crossBrandRes.json()).error_code, 'BRAND_FORBIDDEN');

  // 3b. Operator content:create dengan allowed_brand_ids juga ditolak 403 BRAND_FORBIDDEN pada PUT/DELETE brand-profiles/[id]/products & POST products/[id]/brands
  const putCrossBrand = await brandProductsPut(
    makeRequest(`http://localhost/api/v2/brand-profiles/${kawankarierId}/products`, {
      method: 'PUT',
      token: contentCreateCred.token,
      body: { productId: prodEmptyId, affiliateLink: 'https://s.shopee.co.id/blocked' }
    }),
    { params: Promise.resolve({ id: kawankarierId }) }
  );
  assert.equal(putCrossBrand.status, 403);
  assert.equal((await putCrossBrand.json()).error_code, 'BRAND_FORBIDDEN');

  const delCrossBrand = await brandProductsDelete(
    makeRequest(`http://localhost/api/v2/brand-profiles/${kawankarierId}/products?productId=${prodEmptyId}`, {
      method: 'DELETE',
      token: contentCreateCred.token
    }),
    { params: Promise.resolve({ id: kawankarierId }) }
  );
  assert.equal(delCrossBrand.status, 403);
  assert.equal((await delCrossBrand.json()).error_code, 'BRAND_FORBIDDEN');

  const postProductBrandsCross = await productBrandsPost(
    makeRequest(`http://localhost/api/v2/products/${prodEmptyId}/brands`, {
      method: 'POST',
      token: contentCreateCred.token,
      body: { brandProfileId: kawankarierId, affiliateLink: 'https://s.shopee.co.id/blocked' }
    }),
    { params: Promise.resolve({ id: prodEmptyId }) }
  );
  assert.equal(postProductBrandsCross.status, 403);
  assert.equal((await postProductBrandsCross.json()).error_code, 'BRAND_FORBIDDEN');

  // 4. Token Paperclip Affiliate tetap ditolak 403 OPERATOR_SCOPE_FORBIDDEN di endpoint produk umum, edit produk, publish sosmed, & PUT brand-products
  const blockedUpdateProd = await productIdPut(
    makeRequest(`http://localhost/api/v2/products/${prodEmptyId}`, {
      method: 'PUT',
      token: paperclipCred.token,
      mcpTool: 'cf_update_product',
      body: { product_name: 'Ubah Nama' }
    }),
    { params: Promise.resolve({ id: prodEmptyId }) }
  );
  assert.equal(blockedUpdateProd.status, 403);
  assert.equal((await blockedUpdateProd.json()).error_code, 'OPERATOR_SCOPE_FORBIDDEN');

  const blockedAddProd = await productsPost(
    makeRequest('http://localhost/api/v2/products', {
      method: 'POST',
      token: paperclipCred.token,
      mcpTool: 'cf_add_product',
      body: { product_name: 'Tambah Produk' }
    })
  );
  assert.equal(blockedAddProd.status, 403);
  assert.equal((await blockedAddProd.json()).error_code, 'OPERATOR_SCOPE_FORBIDDEN');

  const blockedPublish = await publishingJobsPost(
    makeRequest('http://localhost/api/v2/publishing/jobs', {
      method: 'POST',
      token: paperclipCred.token,
      mcpTool: 'cf_create_publishing_job',
      body: { account_id: 'acc_1', caption: 'test' }
    })
  );
  assert.equal(blockedPublish.status, 403);
  assert.equal((await blockedPublish.json()).error_code, 'OPERATOR_SCOPE_FORBIDDEN');

  const blockedLegacyLink = await brandProductsPut(
    makeRequest(`http://localhost/api/v2/brand-profiles/${nutribakeId}/products`, {
      method: 'PUT',
      token: paperclipCred.token,
      mcpTool: 'cf_link_product_brand',
      body: { productId: prodEmptyId, affiliateLink: 'https://s.shopee.co.id/nutri-via-legacy' }
    }),
    { params: Promise.resolve({ id: nutribakeId }) }
  );
  assert.equal(blockedLegacyLink.status, 403);
  assert.equal((await blockedLegacyLink.json()).error_code, 'OPERATOR_SCOPE_FORBIDDEN');
});
