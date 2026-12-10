process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import {
  MEDIA_TYPES,
  validateProviderMediaContract,
  validatePlatformMediaContract,
  validateScheduleRequest,
  validateCarouselMediaUrls
} from '../lib/publishing-contract.js';
import {
  enforceCarouselApprovalGate,
  resolveCarouselPayloadForSchedule
} from '../lib/publishing-service.js';
import {
  getReplizPostType,
  buildReplizSchedulePayload,
  stageCarouselMediaFailClosed
} from '../lib/publishing-worker.js';
import {
  validatePaletteWcagAA,
  validateCarouselClaims
} from '../lib/carousel-guard.js';
import {
  PT_GIM_CAROUSEL_IDENTITY_SEEDS,
  PT_GIM_TENANT_ID
} from '../lib/carousel-defaults.js';
import { listCarouselTemplates, getCarouselTemplate } from '../lib/carousel-templates/index.js';
import { renderCarouselSlides, createDefaultBatchRenderer } from '../lib/carousel-render-service.js';
import { assertTenantScope, assertAllowedBrand } from '../lib/operator-auth.js';
import { MCP_TOOL_CATALOG_PREVIEW } from '../lib/operator-credentials-admin.js';
import { createCfStudioServer } from '../apps/mcp/tools.mjs';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

const SAMPLE_5_SLIDES = [
  {
    type: 'cover',
    kicker: 'EDUKASI AKUSTIK',
    judul: 'Gema vs Suara Tembus di Ruang Rapat',
    sub: 'Dua masalah suara berbeda yang membutuhkan susunan material yang tepat.',
    catatan: 'Simak 5 slide ringkas sebelum menentukan spesifikasi partisi.'
  },
  {
    type: 'compare',
    kicker: 'PERBANDINGAN',
    judul: 'Kenali Sumber Kebisingan Ruang Anda',
    blok: [
      { status: 'warn', label: 'Gema Dalam Ruang', judul: 'Suara Memantul di Dinding Keras', isi: 'Terjadi saat permukaan ruang keras sehingga percakapan terdengar bergaung.' },
      { status: 'ok', label: 'Suara Tembus', judul: 'Suara Bocor Antar Ruangan', isi: 'Membutuhkan rangka partisi rapat serta lapisan insulasi akustik di rongga dinding.' }
    ],
    catatan: 'Penanganan yang tepat dimulai dari identifikasi jalur rambat suara.'
  },
  {
    type: 'produk',
    kicker: 'SOLUSI KATALOG PT GIM',
    kategori: 'INSULASI AKUSTIK',
    nama_produk: 'Rockwool Slab D60 / D80',
    spesifikasi: ['Densitas 60-80 kg/m3', 'Tebal 50 mm', 'Ukuran 600 x 1200 mm'],
    poin: [
      { label: 'FUNGSI UTAMA', isi: 'Membantu menyerap energi suara di dalam rongga partisi gypsum.' },
      { label: 'APLIKASI', isi: 'Ruang rapat kantor, ruang podcast, ruang musik, dan partisi hotel.' }
    ],
    sumber: 'Katalog resmi PT Global Isolasi Mandiri · Gudang Sidoarjo'
  },
  {
    type: 'langkah',
    kicker: 'CHECKLIST LAPANGAN',
    judul: '3 Langkah Sebelum Memesan Material',
    langkah: [
      { judul: 'Ukur Luas Bidang Dinding', isi: 'Catat panjang, tinggi, dan jumlah bidang partisi yang akan diisi.' },
      { judul: 'Periksa Celah Pintu & Plafon', isi: 'Celah kecil di kusen atau atas plafon sering menjadi jalur bocor utama.' },
      { judul: 'Konsultasikan Kebutuhan Proyek', isi: 'Diskusikan densitas serta estimasi pengiriman dari gudang Sidoarjo.' }
    ]
  },
  {
    type: 'penutup',
    kicker: 'KONSULTASI PROYEK',
    judul: 'Siap Rancang Ruang Lebih Nyaman?',
    ringkas: 'Tim teknis kami membantu menghitung kebutuhan lembar Rockwool sesuai ukuran ruang Anda.',
    cta_judul: 'Konsultasi Gratis via WA di Bio',
    cta_sub: 'Respon cepat jam kerja untuk proyek kantor, studio, maupun rumah.',
    kirim_data: 'Kirim dimensi ruang (P x L x T) dan foto kondisi dinding saat ini.'
  }
];

async function setupMcpClient(handler) {
  const calls = [];
  const mockRequest = async (path, opts = {}) => {
    calls.push({ path, opts });
    return handler(path, opts);
  };
  const server = createCfStudioServer(mockRequest);
  const client = new Client({ name: 'carousel-test-client', version: '1.0.0' }, { capabilities: {} });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    calls,
    close: async () => Promise.all([client.close(), server.close()])
  };
}

test('1. Publishing contract supports carousel (2-5 slides, IG/FB/TikTok Repliz only, rejects YouTube & invalid slide count)', () => {
  assert.ok(MEDIA_TYPES.includes('carousel'));

  for (const platform of ['instagram', 'facebook', 'tiktok']) {
    const res = validateProviderMediaContract({
      provider: 'repliz',
      platform,
      mediaType: 'carousel',
      publishMode: 'live'
    });
    assert.equal(res.mediaType, 'carousel');
  }

  assert.throws(
    () => validateProviderMediaContract({ provider: 'repliz', platform: 'youtube', mediaType: 'carousel', publishMode: 'live' }),
    /YouTube tidak mendukung/i
  );

  assert.throws(
    () => validateProviderMediaContract({ provider: 'repliz', platform: 'linkedin', mediaType: 'carousel', publishMode: 'live' }),
    /hanya mendukung platform/i
  );

  assert.throws(
    () => validatePlatformMediaContract({ platform: 'instagram', mediaType: 'carousel', publishMode: 'live' }),
    /Repliz/i
  );

  assert.throws(() => validateCarouselMediaUrls(['https://cdn.example.com/s1.png']), /2 sampai 5/);
  assert.throws(() => validateCarouselMediaUrls([
    'https://cdn.example.com/s1.png',
    'https://cdn.example.com/s2.png',
    'https://cdn.example.com/s3.png',
    'https://cdn.example.com/s4.png',
    'https://cdn.example.com/s5.png',
    'https://cdn.example.com/s6.png'
  ]), /2 sampai 5/);
  assert.throws(() => validateCarouselMediaUrls([
    'https://cdn.example.com/s1.png',
    'https://cdn.example.com/s2.mp4'
  ]), /bukan video/i);

  const req = validateScheduleRequest({
    content_id: 'car_123',
    account_ids: ['acc_ig_1'],
    platform: 'instagram',
    media_type: 'carousel',
    media_urls: [
      'https://cdn.example.com/s1.png',
      'https://cdn.example.com/s2.png',
      'https://cdn.example.com/s3.png'
    ],
    media_alts: ['Slide 1', 'Slide 2', 'Slide 3'],
    publish_mode: 'draft',
    scheduled_at: '2026-12-15T09:00:00Z'
  });
  assert.equal(req.media_urls.length, 3);
  assert.equal(req.media_url, 'https://cdn.example.com/s1.png');
  assert.equal(req.is_ai_generated, false);

  assert.throws(
    () => validateScheduleRequest({
      content_id: 'car_123',
      account_ids: ['acc_yt_1'],
      platform: 'youtube',
      media_type: 'carousel',
      media_urls: ['https://cdn.example.com/s1.png', 'https://cdn.example.com/s2.png'],
      publish_mode: 'draft',
      scheduled_at: '2026-12-15T09:00:00Z'
    }),
    /YouTube/i
  );
});

test('2. Hard Approval Gate blocks live carousel before approved (409 CAROUSEL_NOT_APPROVED) and unlocks when approved', async () => {
  // Pending project -> live rejected with 409 CAROUSEL_NOT_APPROVED
  assert.throws(
    () => enforceCarouselApprovalGate({ carouselProject: { approval_status: 'pending_approval' }, publishMode: 'live' }),
    (err) => err.code === 'CAROUSEL_NOT_APPROVED' && err.status === 409
  );

  // Rejected project -> live rejected with 409 CAROUSEL_NOT_APPROVED
  assert.throws(
    () => enforceCarouselApprovalGate({ carouselProject: { approval_status: 'rejected' }, publishMode: 'live' }),
    (err) => err.code === 'CAROUSEL_NOT_APPROVED' && err.status === 409
  );

  // Draft mode allowed even when pending_approval
  const draftCheck = enforceCarouselApprovalGate({ carouselProject: { approval_status: 'pending_approval' }, publishMode: 'draft' });
  assert.equal(draftCheck.allowed, true);

  // resolveCarouselPayloadForSchedule auto-resolves approved carousel project
  const approvedRow = {
    id: 'car_ok_1',
    tenant_id: PT_GIM_TENANT_ID,
    brand_id: 'd3eae712-7f86-4e1b-b117-edc9feaf4665',
    title: 'Edukasi Akustik Ruang Rapat',
    captions_json: { instagram: 'Caption IG', facebook: 'Caption FB', tiktok: 'Caption TT' },
    media_urls_json: [
      '/uploads/carousels/t/car_ok_1/slide-01.png',
      '/uploads/carousels/t/car_ok_1/slide-02.png',
      '/uploads/carousels/t/car_ok_1/slide-03.png'
    ],
    approval_status: 'approved',
    content_flow_id: 'cf_car_ok_1'
  };

  const mockQueryPending = async () => ({ rows: [{ ...approvedRow, approval_status: 'pending_approval' }] });
  await assert.rejects(
    () => resolveCarouselPayloadForSchedule({
      tenantId: PT_GIM_TENANT_ID,
      rawBody: { content_id: 'car_ok_1', media_type: 'carousel', publish_mode: 'live' },
      queryFn: mockQueryPending
    }),
    (err) => err.code === 'CAROUSEL_NOT_APPROVED' && err.status === 409
  );

  const mockQueryApproved = async () => ({ rows: [approvedRow] });
  const enriched = await resolveCarouselPayloadForSchedule({
    tenantId: PT_GIM_TENANT_ID,
    rawBody: { content_id: 'car_ok_1', media_type: 'carousel', publish_mode: 'live' },
    queryFn: mockQueryApproved
  });
  assert.equal(enriched.media_urls.length, 3);
  assert.equal(enriched.media_url, '/uploads/carousels/t/car_ok_1/slide-01.png');
  assert.equal(enriched.platform_captions.instagram, 'Caption IG');
  assert.equal(enriched.is_ai_generated, false);
});

test('3. Repliz album payload, backward-compatibility, and idempotent multi-slide staging', async () => {
  assert.equal(getReplizPostType('instagram', 'carousel'), 'album');
  assert.equal(getReplizPostType('facebook', 'carousel'), 'album');
  assert.equal(getReplizPostType('tiktok', 'carousel'), 'album');
  assert.equal(getReplizPostType('instagram', 'reels'), 'video');
  assert.equal(getReplizPostType('facebook', 'reels'), 'reel');
  assert.equal(getReplizPostType('instagram', 'image'), 'image');
  assert.equal(getReplizPostType('facebook', 'text_only'), 'text');

  const slideUrls = [
    'https://r2.example.com/s1.png',
    'https://r2.example.com/s2.png',
    'https://r2.example.com/s3.png',
    'https://r2.example.com/s4.png',
    'https://r2.example.com/s5.png'
  ];
  const carouselPayload = buildReplizSchedulePayload(
    {
      provider_account_id: 'rep_acc_ig_1',
      scheduled_at: '2026-12-15T10:00:00.000Z',
      platform: 'instagram',
      media_type: 'carousel',
      caption_snapshot: 'Caption carousel IG',
      publish_mode: 'draft',
      is_ai_generated: false,
      media_alts_json: ['Cover', 'Compare', 'Produk', 'Langkah', 'Penutup']
    },
    slideUrls
  );
  assert.equal(carouselPayload.type, 'album');
  assert.equal(carouselPayload.medias.length, 5);
  assert.equal(carouselPayload.additionalInfo.isAiGenerated, false);
  assert.equal(carouselPayload.additionalInfo.isDraft, true);
  carouselPayload.medias.forEach((m, idx) => {
    assert.equal(m.type, 'image');
    assert.equal(m.customThumbnail, false);
    assert.equal(m.url, slideUrls[idx]);
    assert.equal(m.alt, ['Cover', 'Compare', 'Produk', 'Langkah', 'Penutup'][idx]);
  });

  // Backward compatibility for video / image / text_only
  const videoPayload = buildReplizSchedulePayload(
    {
      provider_account_id: 'rep_acc_tt_1',
      scheduled_at: '2026-12-15T10:00:00.000Z',
      platform: 'tiktok',
      media_type: 'reels',
      caption_snapshot: 'Caption video',
      publish_mode: 'live',
      is_ai_generated: true
    },
    'https://r2.example.com/video.mp4'
  );
  assert.equal(videoPayload.type, 'video');
  assert.equal(videoPayload.medias.length, 1);
  assert.equal(videoPayload.medias[0].type, 'video');
  assert.equal(videoPayload.additionalInfo.isAiGenerated, true);

  // Idempotent multi-slide staging: slide 1 & 2 already staged -> only slide 3 staged on retry
  const stagedCalls = [];
  const persistedStates = [];
  const stagedResult = await stageCarouselMediaFailClosed(
    {
      id: 'pub_car_retry_1',
      tenant_id: PT_GIM_TENANT_ID,
      media_type: 'carousel',
      media_urls_json: ['/uploads/s1.png', '/uploads/s2.png', '/uploads/s3.png'],
      provider_state_json: {
        staged_carousel_media_urls: {
          '/uploads/s1.png': 'https://cdn.example.com/staged-s1.png',
          '/uploads/s2.png': 'https://cdn.example.com/staged-s2.png'
        }
      }
    },
    {
      stageSingleFn: async (slideJob) => {
        stagedCalls.push(slideJob.media_url_snapshot);
        return `https://cdn.example.com/staged-${slideJob.media_url_snapshot.split('/').pop()}`;
      },
      persistStateFn: async (nextState) => {
        persistedStates.push(nextState);
      }
    }
  );
  assert.deepEqual(stagedCalls, ['/uploads/s3.png']);
  assert.deepEqual(stagedResult, [
    'https://cdn.example.com/staged-s1.png',
    'https://cdn.example.com/staged-s2.png',
    'https://cdn.example.com/staged-s3.png'
  ]);
  assert.equal(persistedStates.length, 1);
});

test('4. Claim Guard, WCAG AA validator, template registry, and Overflow Guard work deterministically', async () => {
  // Both PT GIM seeded palettes pass WCAG AA >= 4.5:1
  assert.equal(PT_GIM_CAROUSEL_IDENTITY_SEEDS.length, 2);
  for (const seed of PT_GIM_CAROUSEL_IDENTITY_SEEDS) {
    const audit = validatePaletteWcagAA(seed.config_json.palette);
    assert.equal(audit.passed, true, `Seed ${seed.identity_key} must pass WCAG AA: ${JSON.stringify(audit.failures)}`);
  }

  // Low contrast palette rejected
  const badPalette = {
    ...PT_GIM_CAROUSEL_IDENTITY_SEEDS[0].config_json.palette,
    muted: '#999999',
    card_bg: '#FFFFFF'
  };
  const badAudit = validatePaletteWcagAA(badPalette);
  assert.equal(badAudit.passed, false);
  assert.ok(badAudit.failures.some(f => f.key === 'muted_on_card_bg'));

  // Claim Guard rejects em-dash & forbidden phrases
  const forbidden = PT_GIM_CAROUSEL_IDENTITY_SEEDS[0].config_json.forbidden_phrases;
  const emDashCheck = validateCarouselClaims({ title: 'Judul — dengan em-dash', slides: [] }, forbidden);
  assert.equal(emDashCheck.passed, false);
  assert.ok(emDashCheck.issues.some(i => i.rule === 'NO_EM_DASH'));

  const claimCheck = validateCarouselClaims({ title: 'Ruangan jadi kedap 100% dan dijamin tenang' }, forbidden);
  assert.equal(claimCheck.passed, false);
  assert.ok(claimCheck.issues.some(i => i.phrase === 'kedap 100%'));
  assert.ok(claimCheck.issues.some(i => i.phrase === 'dijamin'));

  const cleanCheck = validateCarouselClaims({ title: 'Edukasi Akustik Ruang Rapat', slides: SAMPLE_5_SLIDES }, forbidden);
  assert.equal(cleanCheck.passed, true);

  // Template registry exposes architectural_editorial_v1
  const templates = listCarouselTemplates();
  assert.ok(templates.some(t => t.key === 'architectural_editorial_v1'));
  const tpl = getCarouselTemplate('architectural_editorial_v1');
  assert.equal(tpl.width, 1080);
  assert.equal(tpl.height, 1350);

  // Overflow Guard rejects with offending slide numbers
  let callIndex = 0;
  const mockOverflowRenderer = {
    async render() {
      callIndex++;
      // Slide 2 overflows
      const statusTitle = callIndex === 2 ? 'OVERFLOW' : 'OK 1.00';
      return { pngBuffer: TINY_PNG_BUFFER, statusTitle };
    }
  };
  await assert.rejects(
    () => renderCarouselSlides({
      title: 'Tes Overflow',
      slides: SAMPLE_5_SLIDES,
      identity: PT_GIM_CAROUSEL_IDENTITY_SEEDS[0],
      layoutTemplateKey: 'architectural_editorial_v1',
      renderer: mockOverflowRenderer
    }),
    (err) => err.code === 'CAROUSEL_OVERFLOW_DETECTED' && err.status === 422 && err.overflow_slides.includes(2)
  );

  // Clean mocked render produces 5 PNGs + kontak.png
  const mockCleanRenderer = {
    async render() {
      return { pngBuffer: TINY_PNG_BUFFER, statusTitle: 'OK 0.96' };
    }
  };
  const rendered = await renderCarouselSlides({
    title: 'Tes Bersih 5 Slide',
    slides: SAMPLE_5_SLIDES,
    identity: PT_GIM_CAROUSEL_IDENTITY_SEEDS[0],
    layoutTemplateKey: 'architectural_editorial_v1',
    renderer: mockCleanRenderer
  });
  assert.equal(rendered.slideBuffers.length, 5);
  assert.ok(Buffer.isBuffer(rendered.contactSheetBuffer));
  assert.equal(rendered.slideStatuses.every(s => !s.overflow), true);
});

test('5. Headless Chromium real render smoke test (1080x1350 PNG + kontak.png + FIT_JS)', async () => {
  const renderer = await createDefaultBatchRenderer();
  try {
    const rendered = await renderCarouselSlides({
      title: 'Smoke Test Akustik',
      slides: SAMPLE_5_SLIDES,
      identity: PT_GIM_CAROUSEL_IDENTITY_SEEDS[0],
      layoutTemplateKey: 'architectural_editorial_v1',
      renderer
    });
    assert.equal(rendered.slideBuffers.length, 5);
    assert.ok(rendered.slideBuffers[0].length > 5000, 'Rendered slide PNG should be non-trivial');
    assert.ok(rendered.contactSheetBuffer.length > 5000, 'Rendered contact sheet PNG should be non-trivial');
    assert.equal(rendered.slideStatuses.every(s => s.status.startsWith('OK')), true);
  } finally {
    await renderer.close();
  }
});

test('6. Tenant & Brand isolation guards reject unauthorized scopes cleanly', () => {
  const scopedIdentity = {
    tenantId: PT_GIM_TENANT_ID,
    allowedTenantIds: [PT_GIM_TENANT_ID],
    allowedBrandIds: ['d3eae712-7f86-4e1b-b117-edc9feaf4665'],
    isMaster: false
  };

  assert.equal(assertTenantScope(scopedIdentity, PT_GIM_TENANT_ID), PT_GIM_TENANT_ID);
  assert.throws(
    () => assertTenantScope(scopedIdentity, 'tnt_other_client_999'),
    (err) => err.code === 'TENANT_FORBIDDEN' && err.status === 403
  );

  assert.doesNotThrow(() => assertAllowedBrand(scopedIdentity, 'd3eae712-7f86-4e1b-b117-edc9feaf4665'));
  assert.throws(
    () => assertAllowedBrand(scopedIdentity, '22341d47-b091-461c-ae43-28b340675187'),
    (err) => err.code === 'BRAND_FORBIDDEN' && err.status === 403
  );
  assert.throws(
    () => assertAllowedBrand(scopedIdentity, '', { requireBrandWhenRestricted: true }),
    (err) => err.code === 'BRAND_FORBIDDEN' && err.status === 403
  );
});

test('7. MCP Carousel tools & extended cf_create_publishing_job parity and draft dispatch', async () => {
  const newTools = [
    'cf_list_carousel_templates',
    'cf_list_carousel_identities',
    'cf_upsert_carousel_identity',
    'cf_create_carousel',
    'cf_approve_carousel'
  ];
  for (const name of newTools) {
    assert.ok(MCP_TOOL_CATALOG_PREVIEW.includes(name), `Expected ${name} in MCP_TOOL_CATALOG_PREVIEW`);
  }

  const mockMediaUrls = [
    '/uploads/carousels/tnt/car_test_1/slide-01.png',
    '/uploads/carousels/tnt/car_test_1/slide-02.png',
    '/uploads/carousels/tnt/car_test_1/slide-03.png'
  ];

  const { client, calls, close } = await setupMcpClient(async (path, opts) => {
    if (path === '/api/operator/v2/carousels/templates') {
      return { success: true, templates: listCarouselTemplates() };
    }
    if (path.startsWith('/api/operator/v2/carousels/identities') && (!opts.method || opts.method === 'GET')) {
      return { success: true, identities: PT_GIM_CAROUSEL_IDENTITY_SEEDS };
    }
    if (path === '/api/operator/v2/carousels/identities' && opts.method === 'POST') {
      return { success: true, identity: { id: 'ci_new_1', ...opts.body } };
    }
    if (path === '/api/operator/v2/carousels' && opts.method === 'POST') {
      return {
        success: true,
        carousel_id: 'car_test_1',
        content_id: 'cf_car_test_1',
        media_urls: mockMediaUrls,
        contact_sheet_url: '/uploads/carousels/tnt/car_test_1/kontak-car_test_1.png',
        approval_status: 'pending_approval'
      };
    }
    if (path === '/api/operator/v2/carousels/car_test_1/approve') {
      return { success: true, carousel: { id: 'car_test_1', approval_status: 'approved' } };
    }
    if (path === '/api/operator/v2/carousels/car_test_1') {
      return {
        success: true,
        carousel: {
          id: 'car_test_1',
          title: 'Tes Carousel Akustik',
          media_urls_json: mockMediaUrls,
          captions_json: { instagram: 'IG cap', facebook: 'FB cap' },
          approval_status: 'approved'
        }
      };
    }
    if (path === '/api/v2/publishing/jobs') {
      return { success: true, data: [{ id: 'pub_draft_1', publish_mode: opts.body.publish_mode }] };
    }
    return { success: true };
  });

  try {
    const { tools } = await client.listTools();
    const registeredNames = new Set(tools.map(t => t.name));
    for (const name of newTools) {
      assert.ok(registeredNames.has(name), `Tool ${name} must be registered on MCP server`);
    }

    await client.callTool({ name: 'cf_list_carousel_templates', arguments: {} });
    assert.equal(calls.at(-1).path, '/api/operator/v2/carousels/templates');

    await client.callTool({
      name: 'cf_list_carousel_identities',
      arguments: { brand_id: 'd3eae712-7f86-4e1b-b117-edc9feaf4665' }
    });
    assert.equal(calls.at(-1).path, '/api/operator/v2/carousels/identities?brand_id=d3eae712-7f86-4e1b-b117-edc9feaf4665');

    await client.callTool({
      name: 'cf_upsert_carousel_identity',
      arguments: {
        brand_id: 'd3eae712-7f86-4e1b-b117-edc9feaf4665',
        identity_key: 'ruang_akustik_id_v2',
        label: 'RUANG AKUSTIK ID'
      }
    });
    assert.equal(calls.at(-1).path, '/api/operator/v2/carousels/identities');
    assert.equal(calls.at(-1).opts.method, 'POST');

    const created = await client.callTool({
      name: 'cf_create_carousel',
      arguments: {
        brand_id: 'd3eae712-7f86-4e1b-b117-edc9feaf4665',
        carousel_identity_id: 'ruang_akustik_id_v2',
        title: 'Tes Carousel Akustik',
        slides: SAMPLE_5_SLIDES
      }
    });
    assert.equal(created.structuredContent.approval_status, 'pending_approval');

    const approved = await client.callTool({
      name: 'cf_approve_carousel',
      arguments: { carousel_id: 'car_test_1', action: 'approve' }
    });
    assert.equal(approved.structuredContent.carousel.approval_status, 'approved');

    // Draft publishing job auto-resolves media_urls from /api/operator/v2/carousels/car_test_1
    await client.callTool({
      name: 'cf_create_publishing_job',
      arguments: {
        content_id: 'car_test_1',
        account_ids: ['acc_ig_mock'],
        media_type: 'carousel',
        publish_mode: 'draft',
        scheduled_at: '2026-12-20T09:00:00+07:00'
      }
    });
    const pubCall = calls.at(-1);
    assert.equal(pubCall.path, '/api/v2/publishing/jobs');
    assert.equal(pubCall.opts.body.media_type, 'carousel');
    assert.equal(pubCall.opts.body.publish_mode, 'draft');
    assert.equal(pubCall.opts.body.is_ai_generated, false);
    assert.deepEqual(pubCall.opts.body.media_urls, mockMediaUrls);
    assert.equal(pubCall.opts.body.platform_captions.instagram, 'IG cap');
  } finally {
    await close();
  }
});
