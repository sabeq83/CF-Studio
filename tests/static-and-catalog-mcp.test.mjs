process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import {
  PRODUCT_TYPES,
  normalizeProductType,
  parseProductTypeFilter,
  resolveProductPipelineFlags
} from '../lib/product-types.js';
import { PRODUCT_IMPORT_COLUMNS } from '../lib/product-repository.js';
import { validateSingleProductCreate } from '../lib/product-validation.js';
import { PT_GIM_CAROUSEL_IDENTITY_SEEDS, LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS } from '../lib/carousel-defaults.js';
import { createDefaultBatchRenderer } from '../lib/carousel-render-service.js';
import { validateStaticCompliance } from '../lib/static-guard.js';
import {
  listStaticTemplates,
  getStaticTemplate,
  normalizeStaticAspectRatio
} from '../lib/static-templates/index.js';
import { renderStaticImageAsset } from '../lib/static-render-service.js';
import {
  enforceStaticApprovalGate,
  resolveStaticPayloadForSchedule
} from '../lib/publishing-service.js';
import { exportAdPack } from '../lib/ad-pack-service.js';
import { MCP_TOOL_CATALOG_PREVIEW } from '../lib/operator-credentials-admin.js';
import { createCfStudioServer } from '../apps/mcp/tools.mjs';
import { closePgPool } from '../lib/db-pg.js';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

async function setupMcpClient(handler) {
  const calls = [];
  const mockRequest = async (reqPath, opts = {}) => {
    calls.push({ path: reqPath, opts });
    return handler(reqPath, opts);
  };
  const server = createCfStudioServer(mockRequest);
  const client = new Client({ name: 'test-wave2-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return {
    client,
    calls,
    async close() {
      await Promise.all([client.close(), server.close()]);
    }
  };
}

function isPngBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
}

test('Gelombang 2 Multi-Type Catalog & Cross-Division Guard', () => {
  assert.deepEqual(PRODUCT_TYPES, ['physical_affiliate', 'digital_product', 'b2b_catalog']);
  assert.ok(PRODUCT_IMPORT_COLUMNS.includes('product_type'));
  assert.ok(PRODUCT_IMPORT_COLUMNS.includes('product_meta_json'));
  assert.ok(PRODUCT_IMPORT_COLUMNS.includes('asset_kit_json'));

  assert.equal(normalizeProductType(undefined), 'physical_affiliate');
  assert.equal(normalizeProductType('digital_product'), 'digital_product');
  assert.equal(normalizeProductType('b2b_catalog'), 'b2b_catalog');
  assert.equal(parseProductTypeFilter('all'), '');
  assert.equal(parseProductTypeFilter('digital_product'), 'digital_product');
  assert.throws(() => normalizeProductType('unknown_type'), { code: 'INVALID_PRODUCT_TYPE', status: 400 });

  // Guard: digital_product & b2b_catalog must force autoEnrichCleanPhoto=false & skip G-Labs Studio Foto
  const digiFlags = resolveProductPipelineFlags({
    productType: 'digital_product',
    rawPhotoRelPath: '/uploads/mock.png',
    requestedAutoEnrichCleanPhoto: true
  });
  assert.equal(digiFlags.autoEnrichCleanPhoto, false);
  assert.equal(digiFlags.photoStatus, 'approved');
  assert.equal(digiFlags.skipRadarCheck, true);
  assert.equal(digiFlags.skipGlabsStudioFoto, true);

  const b2bFlags = resolveProductPipelineFlags({
    productType: 'b2b_catalog',
    rawPhotoRelPath: '/uploads/spec.png',
    requestedAutoEnrichCleanPhoto: true
  });
  assert.equal(b2bFlags.autoEnrichCleanPhoto, false);
  assert.equal(b2bFlags.skipRadarCheck, true);

  const affFlags = resolveProductPipelineFlags({
    productType: 'physical_affiliate',
    rawPhotoRelPath: '/uploads/aff.png',
    requestedAutoEnrichCleanPhoto: true
  });
  assert.equal(affFlags.autoEnrichCleanPhoto, true);
  assert.equal(affFlags.photoStatus, 'pending');
  assert.equal(affFlags.skipRadarCheck, false);

  // Validation allows UI create for digital_product without packaging_status or rawPhoto
  const digiValidation = validateSingleProductCreate({
    product: {
      product_name: 'Kit CV Tertarget',
      product_type: 'digital_product',
      product_description: 'Paket template CV ATS dan panduan lolos screening HRD.'
    },
    rawPhoto: null,
    isNewUI: true
  });
  assert.deepEqual(digiValidation.errors, {});

  // Cross-division SQL isolation checks across affiliate/multiplier/auto-pipeline/photo-worker modules
  const guardedModules = [
    'lib/product-bulk-worker.js',
    'lib/affiliate-studio-brand-product-read-adapter.js',
    'lib/affiliate-studio-builder-adapter.js',
    'lib/affiliate-studio-campaign-program-adapter.js',
    'lib/public-affiliate-catalog-service.js',
    'lib/blueprint-product-matcher.js',
    'lib/multiplier-angle-generator.js',
    'lib/re-multiplier-worker.js',
    'lib/autonomous-engine.js'
  ];
  for (const rel of guardedModules) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    assert.ok(
      src.includes("COALESCE(p.product_type, 'physical_affiliate') = 'physical_affiliate'")
      || src.includes("COALESCE(pe.product_type, 'physical_affiliate') = 'physical_affiliate'")
      || src.includes("COALESCE(product_type, 'physical_affiliate') = 'physical_affiliate'"),
      `${rel} wajib memfilter default product_type = 'physical_affiliate'`
    );
  }
});

test('Static Ad Templates Registry & Ad Compliance Guard (no_price_in_ads, em-dash, forbidden claims)', () => {
  const catalog = listStaticTemplates();
  const keys = catalog.templates.map(t => t.key);
  assert.deepEqual(keys, [
    'ad_hook_mockup_hp_v1',
    'ad_before_after_split_v1',
    'ad_hidden_cost_card_v1',
    'ad_product_spec_hero_v1',
    'post_editorial_single_v1'
  ]);
  assert.deepEqual(catalog.aspect_ratios.map(a => a.key), ['4:5', '1:1', '9:16']);
  assert.equal(normalizeStaticAspectRatio('1:1').height, 1080);
  assert.equal(normalizeStaticAspectRatio('9:16').height, 1920);
  assert.ok(getStaticTemplate('ad_product_spec_hero_v1'));

  const identity = {
    ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0],
    config_json: {
      ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0].config_json,
      no_price_in_ads: true,
      forbidden_phrases: ['100% lolos', 'dijamin kerja']
    }
  };
  const productMeta = {
    ad_rules: {
      forbidden_claims: ['pasti diterima BUMN']
    }
  };

  // Price guard blocks Rp / rb / ribu when purpose=paid_ad & no_price_in_ads=true
  const priceFail = validateStaticCompliance({
    title: 'Iklan Kit CV',
    payload: {
      headline: 'Cuma Rp 79.000 untuk Template CV Lengkap',
      cta_cue: 'Klik Link Sekarang'
    },
    identity,
    productMeta,
    purpose: 'paid_ad'
  });
  assert.equal(priceFail.passed, false);
  assert.ok(priceFail.issues.some(i => i.rule === 'NO_PRICE_IN_ADS'));

  const rbFail = validateStaticCompliance({
    title: 'Iklan Kit CV',
    payload: {
      headline: 'Mulai 50rb saja langsung pakai',
      cta_cue: 'Lihat Contoh Isi'
    },
    identity,
    productMeta,
    purpose: 'paid_ad'
  });
  assert.equal(rbFail.passed, false);
  assert.ok(rbFail.issues.some(i => i.rule === 'NO_PRICE_IN_ADS'));

  // Em-dash and product ad_rules forbidden_claims blocked
  const claimFail = validateStaticCompliance({
    title: 'Iklan B2B — Spesial',
    payload: {
      headline: 'Panduan lengkap pasti diterima BUMN',
      cta_cue: 'Pelajari Detail'
    },
    identity,
    productMeta,
    purpose: 'paid_ad'
  });
  assert.equal(claimFail.passed, false);
  assert.ok(claimFail.issues.some(i => i.rule === 'NO_EM_DASH'));
  assert.ok(claimFail.issues.some(i => i.rule === 'FORBIDDEN_PHRASE'));

  // Organic post does NOT block price if no other violation exists
  const organicPass = validateStaticCompliance({
    title: 'Info Paket Hemat',
    payload: {
      headline: 'Paket bundling mulai Rp 99.000 per bulan',
      cta_cue: 'Simpan info ini'
    },
    identity,
    productMeta,
    purpose: 'organic_post'
  });
  assert.equal(organicPass.passed, true);
});

test('Static Image Real Headless Render (4:5, 1:1, 9:16) & Overflow Guard', async () => {
  const identity = PT_GIM_CAROUSEL_IDENTITY_SEEDS[0];
  const renderer = await createDefaultBatchRenderer();
  try {
    const res45 = await renderStaticImageAsset({
      title: 'Partisi Ruang Rapat Tanpa Gema',
      payload: {
        kicker: 'INSULASI AKUSTIK',
        headline: 'Ruang Rapat Tampak Rapi Tapi Suara Masih Bocor?',
        subheadline: 'Periksa celah partisi dan densitas peredam sebelum pasang gypsum.',
        bullets: ['Rockwool Slab D60', 'Densitas Teruji', 'Gudang Sidoarjo', 'Konsultasi Teknis'],
        cta_cue: 'Minta Rekomendasi Spesifikasi'
      },
      identity,
      layoutTemplateKey: 'ad_hook_mockup_hp_v1',
      aspectRatio: '4:5',
      purpose: 'paid_ad',
      renderer
    });
    assert.equal(isPngBuffer(res45.pngBuffer), true);
    assert.equal(res45.dimensions.width, 1080);
    assert.equal(res45.dimensions.height, 1350);
    assert.ok(String(res45.statusTitle).startsWith('OK'));

    const res11 = await renderStaticImageAsset({
      title: 'Perbandingan Insulasi',
      payload: {
        kicker: 'PERBANDINGAN',
        headline: 'Busa Tipis vs Rockwool D60',
        before_title: 'Material Tipis Biasa',
        after_title: 'Partisi Rockwool D60',
        before_points: ['Suara percakapan tembus', 'Mudah kempes'],
        after_points: ['Meredam frekuensi suara bicara', 'Rongga partisi tetap penuh'],
        cta_cue: 'Cek Contoh Susunan Partisi'
      },
      identity,
      layoutTemplateKey: 'ad_before_after_split_v1',
      aspectRatio: '1:1',
      purpose: 'paid_ad',
      renderer
    });
    assert.equal(isPngBuffer(res11.pngBuffer), true);
    assert.equal(res11.dimensions.height, 1080);

    const res916 = await renderStaticImageAsset({
      title: 'Story Spec Hero',
      payload: {
        kicker: 'SPESIFIKASI B2B',
        headline: 'Spesifikasi Rockwool Slab D60 Untuk Partisi Kantor',
        subheadline: 'Cocok untuk kontraktor interior dan kebutuhan peredam ruangan.',
        specs: [
          { label: 'Densitas', value: '60 kg/m3' },
          { label: 'Ketebalan', value: '50 mm' },
          { label: 'Ukuran', value: '600 x 1200 mm' },
          { label: 'Ketersediaan', value: 'Ready Sidoarjo' }
        ],
        cta_cue: 'Hubungi Tim Teknis via WA'
      },
      identity,
      layoutTemplateKey: 'ad_product_spec_hero_v1',
      aspectRatio: '9:16',
      purpose: 'paid_ad',
      renderer
    });
    assert.equal(isPngBuffer(res916.pngBuffer), true);
    assert.equal(res916.dimensions.height, 1920);
  } finally {
    await renderer.close();
  }

  // Overflow guard test with mock renderer reporting OVERFLOW
  await assert.rejects(
    () => renderStaticImageAsset({
      title: 'Overflow Static',
      payload: { headline: 'Teks terlalu panjang' },
      identity,
      layoutTemplateKey: 'post_editorial_single_v1',
      aspectRatio: '4:5',
      purpose: 'organic_post',
      renderer: {
        async render() {
          return { pngBuffer: TINY_PNG_BUFFER, statusTitle: 'OVERFLOW 1490>1350' };
        }
      }
    }),
    { code: 'STATIC_OVERFLOW_GUARD', status: 422 }
  );
});

test('Hard Approval Gate (409 STATIC_NOT_APPROVED) & Ad Pack Export (Approved Enforcement + Drive HTTP 200 Manifest)', async () => {
  assert.throws(
    () => enforceStaticApprovalGate({
      staticProject: { id: 'stc_1', approval_status: 'pending_approval' },
      publishMode: 'live'
    }),
    { code: 'STATIC_NOT_APPROVED', status: 409 }
  );

  // Draft mode permitted cleanly
  assert.equal(
    enforceStaticApprovalGate({
      staticProject: { id: 'stc_1', approval_status: 'pending_approval' },
      publishMode: 'draft'
    }).allowed,
    true
  );

  // resolveStaticPayloadForSchedule auto-populates media_url, title, caption when approved
  const resolvedApproved = await resolveStaticPayloadForSchedule({
    tenantId: 'tnt_test',
    rawBody: {
      content_id: 'stc_approved_1',
      publish_mode: 'live',
      account_ids: ['acc_ig_1']
    },
    queryFn: async () => ({
      rows: [{
        id: 'stc_approved_1',
        tenant_id: 'tnt_test',
        brand_id: 'brand_kk',
        title: 'Kit CV Mockup',
        caption: 'Caption siap tayang',
        media_url: '/uploads/statics/tnt_test/stc_approved_1/static-4x5.png',
        approval_status: 'approved',
        content_flow_id: 'cf_stc_approved_1'
      }]
    })
  });
  assert.equal(resolvedApproved.media_type, 'image');
  assert.equal(resolvedApproved.media_url, '/uploads/statics/tnt_test/stc_approved_1/static-4x5.png');
  assert.equal(resolvedApproved.caption, 'Caption siap tayang');

  // exportAdPack MUST reject unapproved items before touching Drive
  let driveCallCount = 0;
  await assert.rejects(
    () => exportAdPack(
      {
        tenantId: 'tnt_test',
        brandId: 'brand_kk',
        productId: 'prod_kit_cv',
        packName: 'Pack Hook A',
        angleTag: 'ats_pain',
        staticIds: ['stc_pending_1']
      },
      {
        queryFn: async () => ({
          rows: [{
            id: 'stc_pending_1',
            tenant_id: 'tnt_test',
            brand_id: 'brand_kk',
            product_id: 'prod_kit_cv',
            layout_template_key: 'ad_hook_mockup_hp_v1',
            aspect_ratio: '4:5',
            angle_tag: 'ats_pain',
            purpose: 'paid_ad',
            title: 'Draft Pending',
            media_url: '/uploads/statics/tnt_test/stc_pending_1/static-4x5.png',
            approval_status: 'pending_approval'
          }]
        }),
        stageToDriveFn: async () => {
          driveCallCount += 1;
          return { fileId: 'x', directDownloadUrl: 'https://drive.example/x' };
        }
      }
    ),
    { code: 'AD_PACK_ITEM_NOT_APPROVED', status: 409 }
  );
  assert.equal(driveCallCount, 0);

  // exportAdPack succeeds when static + carousel items are approved and pulls lp_url from product_meta_json.funnel
  const exported = await exportAdPack(
    {
      tenantId: 'tnt_test',
      brandId: 'brand_kk',
      productId: 'prod_kit_cv',
      packName: 'Kit CV Winning Batch 1',
      angleTag: 'ats_screening',
      staticIds: ['stc_ok_1'],
      carouselIds: ['car_ok_1']
    },
    {
      queryFn: async (sql, params) => {
        if (sql.includes('FROM static_projects')) {
          return {
            rows: [{
              id: 'stc_ok_1',
              tenant_id: 'tnt_test',
              brand_id: 'brand_kk',
              product_id: 'prod_kit_cv',
              layout_template_key: 'ad_hook_mockup_hp_v1',
              aspect_ratio: '4:5',
              angle_tag: 'ats_screening',
              purpose: 'paid_ad',
              title: 'Static Approved 4:5',
              media_url: '/uploads/statics/tnt_test/stc_ok_1/static-4x5.png',
              approval_status: 'approved'
            }]
          };
        }
        if (sql.includes('FROM carousel_projects')) {
          return {
            rows: [{
              id: 'car_ok_1',
              tenant_id: 'tnt_test',
              brand_id: 'brand_kk',
              layout_template_key: 'architectural_editorial_v1',
              title: 'Carousel Approved',
              media_urls_json: ['/uploads/carousels/s1.png', '/uploads/carousels/s2.png'],
              approval_status: 'approved'
            }]
          };
        }
        if (sql.includes('FROM product_extractions')) {
          return {
            rows: [{
              id: 'prod_kit_cv',
              product_name: 'Kit CV Tertarget',
              product_type: 'digital_product',
              product_meta_json: { funnel: { lp_url: 'https://kawankarier.id/kit-cv' } }
            }]
          };
        }
        if (sql.includes('INSERT INTO ad_creative_packs')) {
          return { rows: [{ id: params[0], status: 'exported' }] };
        }
        return { rows: [] };
      },
      stageToDriveFn: async (job) => ({
        fileId: `gdrive_${job.content_id}`,
        directDownloadUrl: `https://drive.usercontent.google.com/download?id=gdrive_${job.content_id}&export=download`,
        reused: false
      })
    }
  );

  assert.equal(exported.status, 'exported');
  assert.equal(exported.manifest.verified_http_200, true);
  assert.equal(exported.manifest.lp_url, 'https://kawankarier.id/kit-cv');
  assert.equal(exported.manifest.asset_count, 3); // 1 static + 2 carousel slides
  assert.equal(exported.manifest.drive_urls[0].aspect_ratio, '4:5');
  assert.equal(exported.manifest.drive_urls[0].format, 'static_ad');
  assert.equal(exported.manifest.drive_urls[0].angle_tag, 'ats_screening');
  assert.equal(exported.manifest.drive_urls[1].format, 'carousel_album_slide');
});

test('MCP Wave 2 Tools Registration, Catalog Preview & Cross-Division Routing', async () => {
  for (const name of [
    'cf_list_static_templates',
    'cf_create_static_image',
    'cf_approve_static_image',
    'cf_export_ad_pack'
  ]) {
    assert.ok(MCP_TOOL_CATALOG_PREVIEW.includes(name), `${name} wajib ada di MCP_TOOL_CATALOG_PREVIEW`);
  }

  const { client, calls, close } = await setupMcpClient(async (reqPath, opts) => {
    if (reqPath.includes('/api/operator/v2/product-research/candidates/match-url')) {
      return { success: true, matches: [{ number: 1, name: 'Botol Fisik', batch_label: 'W1', process_status: 'new' }] };
    }
    return { success: true, path: reqPath, body: opts?.body || null };
  });

  try {
    const listed = await client.listTools();
    const names = new Set(listed.tools.map(t => t.name));
    for (const expected of [
      'cf_list_static_templates',
      'cf_create_static_image',
      'cf_approve_static_image',
      'cf_export_ad_pack'
    ]) {
      assert.ok(names.has(expected), `Tool MCP ${expected} harus terdaftar`);
    }

    // cf_add_product for digital_product must skip radar check & force auto_enrich_clean_photo=false
    const addDigiRes = await client.callTool({
      name: 'cf_add_product',
      arguments: {
        product_name: 'Kit CV Tertarget',
        product_type: 'digital_product',
        source_url: 'https://kawankarier.id/kit-cv',
        auto_enrich_clean_photo: true,
        product_meta_json: { funnel: { lp_url: 'https://kawankarier.id/kit-cv' } },
        asset_kit_json: { mockups: ['https://cdn.example/cv-hp.png'] }
      }
    });
    const addDigiPayload = JSON.parse(addDigiRes.content[0].text);
    assert.equal(addDigiPayload.success, true, `Unexpected addDigiPayload: ${JSON.stringify(addDigiPayload)}`);
    assert.equal(calls.some(c => c.path.includes('match-url')), false, 'digital_product tidak boleh kena Radar check');
    const addDigiCall = calls.find(c => c.path === '/api/v2/products');
    assert.ok(addDigiCall, `Expected /api/v2/products call in ${JSON.stringify(calls)}`);
    assert.equal(addDigiCall.opts.body.auto_enrich_clean_photo, false);
    assert.equal(addDigiCall.opts.body.product_type, 'digital_product');

    // cf_add_product for physical_affiliate still enforces Radar check
    const affRes = await client.callTool({
      name: 'cf_add_product',
      arguments: {
        product_name: 'Botol Fisik',
        product_type: 'physical_affiliate',
        source_url: 'https://shopee.co.id/item-1'
      }
    });
    const affPayload = JSON.parse(affRes.content[0].text);
    assert.equal(affPayload.code, 'RADAR_CANDIDATE_EXISTS');

    await client.callTool({
      name: 'cf_search_catalog',
      arguments: { product_type: 'digital_product', product: 'CV', limit: 10 }
    });
    assert.ok(calls.some(c => c.path.includes('product_type=digital_product')));

    await client.callTool({
      name: 'cf_list_static_templates',
      arguments: {}
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/static-templates'));

    await client.callTool({
      name: 'cf_create_static_image',
      arguments: {
        brand_id: 'brand_kk',
        product_id: 'prod_kit_cv',
        layout_template_key: 'ad_hook_mockup_hp_v1',
        aspect_ratio: '4:5',
        purpose: 'paid_ad',
        title: 'Kit CV Hook 1',
        payload: { headline: 'CV ATS Siap Pakai', cta_cue: 'Lihat Preview' }
      }
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/static-images' && c.opts.method === 'POST'));

    await client.callTool({
      name: 'cf_approve_static_image',
      arguments: { static_id: 'stc_123', action: 'approve' }
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/static-images/stc_123/approve' && c.opts.body.action === 'approve'));

    await client.callTool({
      name: 'cf_export_ad_pack',
      arguments: {
        brand_id: 'brand_kk',
        product_id: 'prod_kit_cv',
        pack_name: 'Pack Angle A',
        static_ids: ['stc_123']
      }
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/ad-packs/export' && c.opts.method === 'POST'));
  } finally {
    await close();
  }
});

test.after(async () => {
  await closePgPool().catch(() => {});
});
