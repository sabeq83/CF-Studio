import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pgQuery, closePgPool } from '../lib/db-pg.js';
import {
  completeBatchScrape,
  createResearchBatch,
  getResearchBatchDetail,
  ingestResearchItem,
  publishResearchBatch,
  startStudioForBatch,
  updateResearchItemInline,
  updateResearchItemPhoto,
  verifyBatchToken
} from '../lib/research-batch-service.js';
import { pollResearchStudioBatch } from '../lib/research-studio-service.js';
import { POST as ingestRoutePost, OPTIONS as ingestRouteOptions } from '../app/api/research/batches/[id]/items/route.js';
import { GET as reportCsvRouteGet } from '../app/api/research/batches/[id]/report.csv/route.js';
import { activeSessionsCache } from '../lib/auth.js';

const ONE_PIXEL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1EAAAAASUVORK5CYII=';
const ONE_PIXEL_PNG_BUFFER = Buffer.from(ONE_PIXEL_PNG_BASE64, 'base64');

const TEST_TENANT = `test_res_${Date.now()}`;
const createdBatchIds = [];
const createdProductIds = [];
const createdBrandIds = [];

function makeMockCopyFetch(namaFinal = 'NutriBake Air Fryer Digital 4 Liter') {
  return async () => new Response(JSON.stringify({
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            nama_final: namaFinal,
            deskripsi_final: 'Air fryer digital berkapasitas 4 liter dengan kontrol suhu presisi dan keranjang anti lengket untuk penggunaan dapur sehari-hari.',
            usp: '- Kapasitas 4 liter untuk keluarga\n- Kontrol suhu presisi\n- Keranjang anti lengket mudah dibersihkan',
            pain_point: 'Mengurangi pemakaian minyak goreng berlebih.',
            target_audience: 'Pengguna dapur rumah tangga',
            kategori: 'Peralatan Dapur',
            tags: 'air fryer, dapur, 4 liter',
            sumber_klaim: 'judul dan deskripsi listing',
            relevan_kata_kunci: true
          })
        }]
      }
    }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

test.before(async () => {
  const brandId = `bp_res_${crypto.randomUUID().slice(0, 8)}`;
  createdBrandIds.push(brandId);
  await pgQuery(
    `INSERT INTO brand_profiles (id, tenant_id, brand_name, tone_of_voice, visual_signature)
     VALUES ($1, $2, 'NutriBake Test', 'Informatif', 'Clean white studio')`,
    [brandId, TEST_TENANT]
  );

  // Seed 1 existing catalog product to verify source_url duplicate detection
  const existingProdId = `pe_dup_${crypto.randomUUID().slice(0, 8)}`;
  createdProductIds.push(existingProdId);
  await pgQuery(
    `INSERT INTO product_extractions (id, tenant_id, product_name, source_url, normalized_source_url, is_url)
     VALUES ($1, $2, 'Produk Katalog Lama', 'https://shopee.co.id/product/999/111?sp_atk=abc', 'https://shopee.co.id/product/999/111', 1)`,
    [existingProdId, TEST_TENANT]
  );
});

test.after(async () => {
  for (const batchId of createdBatchIds) {
    await pgQuery('DELETE FROM research_batches WHERE id = $1', [batchId]).catch(() => {});
  }
  for (const productId of createdProductIds) {
    await pgQuery('DELETE FROM brand_products WHERE product_id = $1', [productId]).catch(() => {});
    await pgQuery('DELETE FROM product_extractions WHERE id = $1', [productId]).catch(() => {});
  }
  for (const brandId of createdBrandIds) {
    await pgQuery('DELETE FROM brand_profiles WHERE id = $1', [brandId]).catch(() => {});
  }
  await fs.promises.rm(path.join(process.cwd(), 'public', 'uploads', 'research-batches', TEST_TENANT), { recursive: true, force: true }).catch(() => {});
  await fs.promises.rm(path.join(process.cwd(), 'public', 'uploads', 'products', TEST_TENANT), { recursive: true, force: true }).catch(() => {});
  await closePgPool();
});

test('Token auth & CORS: tolak 401/403 untuk token salah atau batch lain dan balas header CORS', async () => {
  const { batch: b1, batchToken: tok1 } = await createResearchBatch({
    tenantId: TEST_TENANT,
    brandId: createdBrandIds[0],
    inputMode: 'urls',
    executionMode: 'manual_review'
  });
  const { batch: b2 } = await createResearchBatch({
    tenantId: TEST_TENANT,
    inputMode: 'urls',
    executionMode: 'manual_review'
  });
  createdBatchIds.push(b1.id, b2.id);

  await assert.rejects(() => verifyBatchToken(b1.id, ''), (err) => err.status === 401);
  await assert.rejects(() => verifyBatchToken(b1.id, 'Bearer wrong_token'), (err) => err.status === 403);
  await assert.rejects(() => verifyBatchToken(b2.id, `Bearer ${tok1}`), (err) => err.status === 403);

  const verified = await verifyBatchToken(b1.id, `Bearer ${tok1}`);
  assert.equal(verified.id, b1.id);

  // HTTP route handler check (OPTIONS & 403)
  const extOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
  const optRes = await ingestRouteOptions(new Request(`http://localhost:3005/api/research/batches/${b1.id}/items`, {
    method: 'OPTIONS',
    headers: { origin: extOrigin }
  }));
  assert.equal(optRes.status, 204);
  assert.equal(optRes.headers.get('access-control-allow-origin'), extOrigin);

  const badPostRes = await ingestRoutePost(
    new Request(`http://localhost:3005/api/research/batches/${b2.id}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tok1}`,
        origin: extOrigin
      },
      body: JSON.stringify({ item_key: '1:https://shopee.co.id/product/1/2' })
    }),
    { params: Promise.resolve({ id: b2.id }) }
  );
  assert.equal(badPostRes.status, 403);
  assert.equal(badPostRes.headers.get('access-control-allow-origin'), extOrigin);
});

test('Alur Manual Review: ingest + deteksi duplikat + idempotent affiliate re-sync + upload replace + use_original + start-studio + publish', async () => {
  const brandId = createdBrandIds[0];
  const { batch } = await createResearchBatch({
    tenantId: TEST_TENANT,
    brandId,
    inputMode: 'keywords',
    executionMode: 'manual_review',
    tag1: 'NutriBake'
  });
  createdBatchIds.push(batch.id);

  const copyDeps = {
    fetchImpl: makeMockCopyFetch('Air Fryer Digital 4 Liter'),
    apiKeyOverride: 'TEST_MOCK_API_KEY',
    modelOverride: 'gemini-2.5-flash'
  };

  // 1. Ingest item 1 (clean candidate) with photo_base64
  const item1 = await ingestResearchItem({
    batch,
    payload: {
      item_key: '1:https://shopee.co.id/product/101/202',
      query_id: 1,
      rank: 1,
      keyword_label: 'air fryer',
      source_url: 'https://shopee.co.id/product/101/202',
      canonical_url: 'https://shopee.co.id/product/101/202',
      marketplace: 'shopee',
      raw_product: {
        name: 'Air Fryer Digital 4L',
        shop: 'TokoResmi',
        description: 'Air fryer kapasitas 4 liter daya 800 watt dengan keranjang anti lengket.'
      },
      selected_photo: {
        photo_url: 'https://down-id.img.susercontent.com/file/abc',
        photo_base64: ONE_PIXEL_PNG_BASE64,
        photo_mime: 'image/png',
        photo_index: 0,
        photo_score: 70
      },
      gallery_urls: [
        'https://down-id.img.susercontent.com/file/abc',
        'https://down-id.img.susercontent.com/file/def'
      ],
      gallery_scores: [70, 82],
      status: 'complete'
    },
    copyDeps
  });
  assert.ok(item1.raw_photo_url.startsWith('/uploads/research-batches/'));
  assert.equal(item1.duplicate_product_id, null);
  assert.equal(item1.copy_draft.nama_final, 'Air Fryer Digital 4 Liter');

  // 2. Re-sync item 1 without photo_base64 to fill affiliate_link -> must NOT clobber raw_photo_url or copy_draft
  const item1Resync = await ingestResearchItem({
    batch,
    payload: {
      item_key: '1:https://shopee.co.id/product/101/202',
      source_url: 'https://shopee.co.id/product/101/202',
      affiliate_link: 'https://s.shopee.co.id/AFF_101',
      affiliate_tag: 'NutriBake',
      raw_product: { name: 'Air Fryer Digital 4L', description: 'Berubah' },
      selected_photo: { photo_url: 'https://example.com/other.jpg', photo_base64: '' },
      status: 'complete'
    },
    copyDeps: {
      fetchImpl: makeMockCopyFetch('Nama Berubah Seharusnya Tidak Dipakai'),
      apiKeyOverride: 'TEST_MOCK_API_KEY'
    }
  });
  assert.equal(item1Resync.raw_photo_url, item1.raw_photo_url);
  assert.equal(item1Resync.copy_draft.nama_final, 'Air Fryer Digital 4 Liter');
  assert.equal(item1Resync.affiliate_link, 'https://s.shopee.co.id/AFF_101');

  // 3. Ingest item 2 (duplicate source_url + will use_original)
  const item2 = await ingestResearchItem({
    batch,
    payload: {
      item_key: '2:https://shopee.co.id/product/999/111',
      query_id: 2,
      rank: 1,
      keyword_label: 'produk lama',
      source_url: 'https://shopee.co.id/product/999/111?utm_source=test',
      canonical_url: 'https://shopee.co.id/product/999/111',
      marketplace: 'shopee',
      raw_product: {
        name: 'Produk Katalog Lama',
        description: 'Produk katalog lama yang sudah ada di database dengan deskripsi lengkap minimal 80 karakter.'
      },
      selected_photo: { photo_base64: ONE_PIXEL_PNG_BASE64, photo_mime: 'image/png' },
      affiliate_link: 'https://s.shopee.co.id/AFF_999',
      status: 'complete'
    },
    copyDeps: {
      fetchImpl: makeMockCopyFetch('Produk Dapur Lama 500 ml'),
      apiKeyOverride: 'TEST_MOCK_API_KEY'
    }
  });
  assert.ok(item2.duplicate_product_id, 'Duplicate catalog product_id must be detected');

  // 4. scrape-complete in manual_review -> stops at awaiting_pre_studio
  const completed = await completeBatchScrape({ batch, payload: { counts: { total: 2, complete: 2 } } });
  assert.equal(completed.batch.status, 'awaiting_pre_studio');

  // 5. Upload/replace photo on item1 & mark item2 as use_original
  const updated1 = await updateResearchItemPhoto({
    batchId: batch.id,
    itemId: item1.id,
    tenantId: TEST_TENANT,
    source: 'upload',
    uploadBuffer: ONE_PIXEL_PNG_BUFFER,
    studioPromptNote: 'Pertahankan bodi hitam saja'
  });
  assert.equal(updated1.selected_photo_source, 'upload');
  assert.ok(updated1.uploaded_photo_url.startsWith('/uploads/research-batches/'));

  const updated2 = await updateResearchItemPhoto({
    batchId: batch.id,
    itemId: item2.id,
    tenantId: TEST_TENANT,
    studioMode: 'use_original'
  });
  assert.equal(updated2.studio_mode, 'use_original');

  // 6. Start Studio: G-Labs called ONLY for item1, NOT for item2 (use_original)
  const glabsCalledFor = [];
  const studioRes = await startStudioForBatch({
    batchId: batch.id,
    tenantId: TEST_TENANT,
    studioDeps: {
      resolveProductPhotoProvider: async () => 'glabs',
      generateCleanProductPhoto: async ({ prompt }) => {
        glabsCalledFor.push(prompt);
        return { mode: 'async', provider: 'glabs', taskId: 'task_glabs_item1' };
      }
    }
  });
  assert.equal(glabsCalledFor.length, 1);
  assert.ok(glabsCalledFor[0].includes('Pertahankan bodi hitam saja'));
  assert.equal(studioRes.batch.status, 'processing_studio');

  // 7. Poll Studio completion -> transitions to ready_for_review
  await pollResearchStudioBatch(batch.id, TEST_TENANT, {
    studioDeps: {
      pollGlabsPhotoTask: async (taskId) => {
        assert.equal(taskId, 'task_glabs_item1');
        return { completed: true, imageBuffer: ONE_PIXEL_PNG_BUFFER, mimeType: 'image/png' };
      }
    }
  });

  const detail = await getResearchBatchDetail({ batchId: batch.id, tenantId: TEST_TENANT, pollStudio: false });
  assert.equal(detail.batch.status, 'ready_for_review');

  // 8. Inline edit item1
  await updateResearchItemInline({
    batchId: batch.id,
    itemId: item1.id,
    tenantId: TEST_TENANT,
    updates: { nama_final: 'NutriBake Air Fryer Digital 4L Revisi' }
  });

  // 9. Publish -> verify usp_approved (usp_source='manual'), clean_photo_url active, and brand link verified
  const pubRes = await publishResearchBatch({ batchId: batch.id, tenantId: TEST_TENANT, brandId });
  assert.equal(pubRes.batch.status, 'published');
  assert.equal(pubRes.published.length, 2);

  for (const pub of pubRes.published) {
    createdProductIds.push(pub.product_id);
    assert.equal(pub.brand_linked, true);
    const prodRow = (await pgQuery('SELECT * FROM product_extractions WHERE id = $1', [pub.product_id])).rows[0];
    assert.equal(prodRow.photo_status, 'approved');
    assert.ok(prodRow.clean_photo_url.startsWith('/uploads/products/'));
    const rawMeta = JSON.parse(prodRow.raw_response);
    assert.equal(rawMeta.usp_source, 'manual');
    assert.equal(rawMeta.usp_approved, true);

    const bpRow = (await pgQuery(
      'SELECT * FROM brand_products WHERE product_id = $1 AND brand_profile_id = $2',
      [pub.product_id, brandId]
    )).rows[0];
    assert.ok(bpRow?.affiliate_link);
  }
});

test('Alur Full Automatic: scrape-complete otomatis antre G-Labs untuk item valid dan melewati duplikat', async () => {
  const { batch } = await createResearchBatch({
    tenantId: TEST_TENANT,
    brandId: createdBrandIds[0],
    inputMode: 'urls',
    executionMode: 'full_auto'
  });
  createdBatchIds.push(batch.id);

  const copyDeps = {
    fetchImpl: makeMockCopyFetch('Timbangan Kopi Digital Presisi 0.1g'),
    apiKeyOverride: 'TEST_MOCK_API_KEY'
  };

  await ingestResearchItem({
    batch,
    payload: {
      item_key: '1:https://tokopedia.com/alat/timbangan-1',
      source_url: 'https://tokopedia.com/alat/timbangan-1',
      marketplace: 'tokopedia',
      raw_product: {
        name: 'Timbangan Kopi Digital',
        description: 'Timbangan kopi digital presisi 0.1 gram dengan timer seduh otomatis dan alas silikon.'
      },
      selected_photo: { photo_base64: ONE_PIXEL_PNG_BASE64, photo_mime: 'image/png' },
      status: 'complete'
    },
    copyDeps
  });

  await ingestResearchItem({
    batch,
    payload: {
      item_key: '2:https://shopee.co.id/product/999/111',
      source_url: 'https://shopee.co.id/product/999/111',
      marketplace: 'shopee',
      raw_product: {
        name: 'Produk Katalog Lama',
        description: 'Duplikat yang sudah ada di katalog.'
      },
      selected_photo: { photo_base64: ONE_PIXEL_PNG_BASE64, photo_mime: 'image/png' },
      status: 'complete'
    },
    copyDeps
  });

  let studioCalls = 0;
  const done = await completeBatchScrape({
    batch,
    payload: { counts: { total: 2, complete: 2 } },
    copyDeps,
    studioDeps: {
      resolveProductPhotoProvider: async () => 'gemini',
      generateCleanProductPhoto: async () => {
        studioCalls += 1;
        return { imageBuffer: ONE_PIXEL_PNG_BUFFER, mimeType: 'image/png', provider: 'gemini' };
      }
    }
  });

  assert.equal(studioCalls, 1, 'Duplicate item must be skipped in full_auto');
  assert.equal(done.batch.status, 'ready_for_review');
});

test('GET /api/research/batches/:id/report.csv: auth session, isolasi tenant, scope valid vs published, kanonisasi Shopee, deduplikasi & proteksi formula', async () => {
  const { batch } = await createResearchBatch({
    tenantId: TEST_TENANT,
    brandId: createdBrandIds[0],
    inputMode: 'urls',
    executionMode: 'manual_review'
  });
  createdBatchIds.push(batch.id);

  // Seed items covering:
  // 1) Shopee -i.<shop>.<item> without affiliate_link (published)
  // 2) Duplicate same Shopee product with /product/<shop>/<item> AND affiliate_link (not published) -> dedup in valid picks affiliate_link
  // 3) Formula injection payload in copy_draft.nama_final
  // 4) Failed item -> excluded
  // 5) Skipped Pre-Studio item (studio_mode = 'skip') -> excluded
  const itemsToInsert = [
    {
      id: `ri_rep_1_${crypto.randomUUID().slice(0, 6)}`,
      item_key: '1:https://shopee.co.id/Air-Fryer-i.555.777',
      query_id: 1,
      rank: 1,
      source_url: 'https://shopee.co.id/Air-Fryer-i.555.777?sp_atk=abc',
      canonical_url: 'https://shopee.co.id/Air-Fryer-i.555.777',
      marketplace: 'shopee',
      raw_product: { name: 'Air Fryer Mentah', shop_id: '555', item_id: '777' },
      copy_draft: { nama_final: '=HYPERLINK("https://evil.example","Air Fryer")' },
      affiliate_link: null,
      studio_mode: 'clean',
      included: true,
      status: 'complete',
      published_product_id: 'pe_rep_pub_1'
    },
    {
      id: `ri_rep_2_${crypto.randomUUID().slice(0, 6)}`,
      item_key: '2:https://shopee.co.id/product/555/777',
      query_id: 2,
      rank: 1,
      source_url: 'https://shopee.co.id/product/555/777',
      canonical_url: 'https://shopee.co.id/product/555/777',
      marketplace: 'shopee',
      raw_product: { name: 'Air Fryer Duplikat', shop_id: '555', item_id: '777' },
      copy_draft: { nama_final: '=HYPERLINK("https://evil.example","Air Fryer")' },
      affiliate_link: 'https://s.shopee.co.id/AFF_555_777',
      studio_mode: 'clean',
      included: true,
      status: 'complete',
      published_product_id: null
    },
    {
      id: `ri_rep_3_${crypto.randomUUID().slice(0, 6)}`,
      item_key: '3:https://tokopedia.com/toko/produk-valid',
      query_id: 3,
      rank: 1,
      source_url: 'https://tokopedia.com/toko/produk-valid?extParam=ivf',
      canonical_url: 'https://tokopedia.com/toko/produk-valid?extParam=ivf',
      marketplace: 'tokopedia',
      raw_product: { name: 'Teko Kopi 600ml' },
      copy_draft: null,
      affiliate_link: null,
      studio_mode: 'use_original',
      included: true,
      status: 'partial',
      published_product_id: null
    },
    {
      id: `ri_rep_4_${crypto.randomUUID().slice(0, 6)}`,
      item_key: '4:https://shopee.co.id/product/888/999',
      query_id: 4,
      rank: 1,
      source_url: 'https://shopee.co.id/product/888/999',
      marketplace: 'shopee',
      raw_product: { name: 'Item Gagal' },
      studio_mode: 'clean',
      included: true,
      status: 'failed',
      published_product_id: null
    },
    {
      id: `ri_rep_5_${crypto.randomUUID().slice(0, 6)}`,
      item_key: '5:https://shopee.co.id/product/888/1000',
      query_id: 5,
      rank: 1,
      source_url: 'https://shopee.co.id/product/888/1000',
      marketplace: 'shopee',
      raw_product: { name: 'Item Skip Pre-Studio' },
      studio_mode: 'skip',
      included: true,
      status: 'complete',
      published_product_id: null
    }
  ];

  for (const row of itemsToInsert) {
    await pgQuery(
      `INSERT INTO research_items (
        id, batch_id, tenant_id, item_key, query_id, rank, source_url, canonical_url,
        marketplace, raw_product, copy_draft, affiliate_link, studio_mode, included, status, published_product_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13, $14, $15, $16)`,
      [
        row.id,
        batch.id,
        TEST_TENANT,
        row.item_key,
        row.query_id,
        row.rank,
        row.source_url,
        row.canonical_url || null,
        row.marketplace,
        JSON.stringify(row.raw_product),
        row.copy_draft ? JSON.stringify(row.copy_draft) : null,
        row.affiliate_link,
        row.studio_mode,
        row.included,
        row.status,
        row.published_product_id
      ]
    );
  }

  const cookieName = process.env.SESSION_COOKIE_NAME || 'makna_session';
  const validTok = `tok_valid_${crypto.randomBytes(8).toString('hex')}`;
  const otherTenantTok = `tok_other_${crypto.randomBytes(8).toString('hex')}`;
  const noPermTok = `tok_noperm_${crypto.randomBytes(8).toString('hex')}`;

  activeSessionsCache[validTok] = {
    id: 'usr_test_valid',
    username: 'tester_valid',
    role: 'admin',
    tenantId: TEST_TENANT,
    tenant_id: TEST_TENANT,
    menuPermissions: ['product_research'],
    tenantDisabledMenus: []
  };
  activeSessionsCache[otherTenantTok] = {
    id: 'usr_test_other',
    username: 'tester_other',
    role: 'admin',
    tenantId: `${TEST_TENANT}_other`,
    tenant_id: `${TEST_TENANT}_other`,
    menuPermissions: ['product_research'],
    tenantDisabledMenus: []
  };
  activeSessionsCache[noPermTok] = {
    id: 'usr_test_noperm',
    username: 'tester_noperm',
    role: 'user',
    tenantId: TEST_TENANT,
    tenant_id: TEST_TENANT,
    menuPermissions: ['dashboard'],
    tenantDisabledMenus: []
  };

  try {
    // 1. Unauthenticated -> 401
    const unauthRes = await reportCsvRouteGet(
      new Request(`http://localhost:3005/api/research/batches/${batch.id}/report.csv`),
      { params: Promise.resolve({ id: batch.id }) }
    );
    assert.equal(unauthRes.status, 401);

    // 2. Missing menu permission -> 403
    const noPermRes = await reportCsvRouteGet(
      new Request(`http://localhost:3005/api/research/batches/${batch.id}/report.csv`, {
        headers: { cookie: `${cookieName}=${noPermTok}` }
      }),
      { params: Promise.resolve({ id: batch.id }) }
    );
    assert.equal(noPermRes.status, 403);

    // 3. Cross-tenant session -> 404
    const crossTenantRes = await reportCsvRouteGet(
      new Request(`http://localhost:3005/api/research/batches/${batch.id}/report.csv`, {
        headers: { cookie: `${cookieName}=${otherTenantTok}` }
      }),
      { params: Promise.resolve({ id: batch.id }) }
    );
    assert.equal(crossTenantRes.status, 404);

    // 4. Valid session, default scope (batch not published yet -> valid)
    const validRes = await reportCsvRouteGet(
      new Request(`http://localhost:3005/api/research/batches/${batch.id}/report.csv?scope=valid`, {
        headers: { cookie: `${cookieName}=${validTok}` }
      }),
      { params: Promise.resolve({ id: batch.id }) }
    );
    assert.equal(validRes.status, 200);
    assert.equal(validRes.headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.equal(
      validRes.headers.get('content-disposition'),
      `attachment; filename="laporan-riset-${batch.id}.csv"`
    );
    const validBuf = Buffer.from(await validRes.arrayBuffer());
    assert.deepEqual([...validBuf.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'Response wire bytes must start with UTF-8 BOM');
    const validCsv = validBuf.toString('utf8');
    assert.ok(validCsv.startsWith('\uFEFF"nama_produk","url_marketplace","url_affiliate"\r\n'));
    const validLines = validCsv.slice(1).split('\r\n');
    // Header + 2 deduplicated valid rows (ri_rep_1 & ri_rep_2 collapse to 1, ri_rep_3 kept, ri_rep_4 & ri_rep_5 excluded)
    assert.equal(validLines.length, 3);
    assert.ok(validLines[1].includes('"\'=HYPERLINK(""https://evil.example"",""Air Fryer"")"'));
    assert.ok(validLines[1].includes('"https://shopee.co.id/product/555/777"'));
    assert.ok(validLines[1].includes('"https://s.shopee.co.id/AFF_555_777"'));
    assert.equal(validLines[2], '"Teko Kopi 600ml","https://www.tokopedia.com/toko/produk-valid",""');

    // 5. scope=published -> only items with published_product_id (1 row)
    const pubRes = await reportCsvRouteGet(
      new Request(`http://localhost:3005/api/research/batches/${batch.id}/report.csv?scope=published`, {
        headers: { cookie: `${cookieName}=${validTok}` }
      }),
      { params: Promise.resolve({ id: batch.id }) }
    );
    assert.equal(pubRes.status, 200);
    const pubCsv = Buffer.from(await pubRes.arrayBuffer()).toString('utf8');
    const pubLines = pubCsv.slice(1).split('\r\n');
    assert.equal(pubLines.length, 2);
    assert.ok(pubLines[1].includes('"https://shopee.co.id/product/555/777"'));

    // 6. When batch status is published and scope is omitted, default scope is published
    await pgQuery(`UPDATE research_batches SET status = 'published' WHERE id = $1`, [batch.id]);
    const defaultPubRes = await reportCsvRouteGet(
      new Request(`http://localhost:3005/api/research/batches/${batch.id}/report.csv`, {
        headers: { cookie: `${cookieName}=${validTok}` }
      }),
      { params: Promise.resolve({ id: batch.id }) }
    );
    assert.equal(defaultPubRes.status, 200);
    const defaultPubLines = Buffer.from(await defaultPubRes.arrayBuffer()).toString('utf8').slice(1).split('\r\n');
    assert.equal(defaultPubLines.length, 2);
  } finally {
    delete activeSessionsCache[validTok];
    delete activeSessionsCache[otherTenantTok];
    delete activeSessionsCache[noPermTok];
  }
});
