import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCopyPrompt,
  generateValidatedProductCopy,
  validateProductCopy
} from '../lib/research-copywriter.js';
import {
  buildResearchCorsHeaders,
  isAllowedExtensionBridgeOrigin
} from '../lib/research-cors.js';
import {
  buildExtensionStartBatchPayload,
  parseResearchCsvText,
  sendExtensionMessage,
  validateCopyDraftClient
} from '../lib/research-client-helpers.js';

const SAMPLE_PRODUCT = {
  name: 'NutriBake Air Fryer Digital 4L',
  shop: 'TokoDapurResmi',
  price: 'Rp499.000',
  description: 'Air fryer digital kapasitas 4 liter daya 800 watt dengan keranjang anti lengket. Penjual mencantumkan sertifikat halal pada kemasan.'
};

test('validateProductCopy: menolak [PROMO], nama toko, USP > 14 kata, dan klaim sensitif palsu', () => {
  const badDraft = {
    nama_final: '[PROMO] TokoDapurResmi Air Fryer',
    deskripsi_final: 'Air fryer serbaguna untuk memasak harian tanpa minyak berlebih dengan bahan tahan panas dan mudah dicuci.',
    usp: '- Memasak makanan menjadi sangat lezat sehat bergizi hemat waktu dan praktis untuk seluruh anggota keluarga besar setiap hari tanpa terkecuali',
    pain_point: 'Mencegah penyakit jantung akibat gorengan.',
    target_audience: 'Ibu rumah tangga',
    kategori: 'Peralatan Dapur',
    tags: 'air fryer, dapur',
    sumber_klaim: 'listing',
    relevan_kata_kunci: true
  };

  const res = validateProductCopy(SAMPLE_PRODUCT, badDraft);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some(e => e.includes('promosi')));
  assert.ok(res.errors.some(e => e.includes('nama toko')));
  assert.ok(res.errors.some(e => e.includes('14 kata')));
  assert.ok(res.errors.some(e => e.includes('mencegah penyakit') || e.includes('tidak ditemukan')));
});

test('validateProductCopy: kata sensitif yang ada di deskripsi asli masuk copy_warnings tanpa menggagalkan', () => {
  const validDraft = {
    nama_final: 'NutriBake Air Fryer Digital 4 Liter',
    deskripsi_final: 'Air fryer digital berkapasitas 4 liter dengan daya 800 watt dan keranjang anti lengket untuk memanggang harian. Penjual mencantumkan keterangan halal pada listing.',
    usp: '- Kapasitas 4 liter untuk keluarga\n- Daya hemat 800 watt\n- Keranjang anti lengket mudah dicuci',
    pain_point: 'Mengurangi kerepotan menggoreng dengan minyak banyak.',
    target_audience: 'Pengguna dapur rumah tangga',
    kategori: 'Peralatan Dapur',
    tags: 'air fryer, dapur, 4 liter',
    sumber_klaim: 'judul dan deskripsi listing',
    relevan_kata_kunci: true
  };

  const res = validateProductCopy(SAMPLE_PRODUCT, validDraft);
  assert.equal(res.valid, true, `Unexpected errors: ${res.errors.join('; ')}`);
  assert.ok(res.warnings.some(w => w.includes('halal')));
});

test('generateValidatedProductCopy: auto-retry 1x ke Gemini mock fetch ketika percobaan pertama ditolak validator', async () => {
  let callCount = 0;
  const capturedPrompts = [];
  const mockFetch = async (_url, init) => {
    callCount += 1;
    const body = JSON.parse(init.body);
    capturedPrompts.push(body.contents[0].parts[0].text);

    const payload = callCount === 1
      ? {
          nama_final: '[PROMO] Air Fryer Digital 4L',
          deskripsi_final: 'Air fryer digital kapasitas 4 liter daya 800 watt dengan keranjang anti lengket untuk memasak harian lebih praktis.',
          usp: '- Kapasitas 4 liter',
          pain_point: 'Masak lebih praktis.',
          target_audience: 'Ibu rumah tangga',
          kategori: 'Peralatan Dapur',
          tags: 'air fryer, 4 liter',
          sumber_klaim: 'deskripsi',
          relevan_kata_kunci: true
        }
      : {
          nama_final: 'NutriBake Air Fryer Digital 4 Liter',
          deskripsi_final: 'Air fryer digital berkapasitas 4 liter dengan daya 800 watt dan keranjang anti lengket untuk memanggang dan menggoreng praktis.',
          usp: '- Kapasitas 4 liter\n- Daya 800 watt',
          pain_point: 'Memasak praktis tanpa minyak berlebih.',
          target_audience: 'Pengguna dapur rumah',
          kategori: 'Peralatan Dapur',
          tags: 'air fryer, dapur, 4 liter',
          sumber_klaim: 'deskripsi listing',
          relevan_kata_kunci: true
        };

    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const result = await generateValidatedProductCopy({
    product: SAMPLE_PRODUCT,
    keyword: 'air fryer',
    fetchImpl: mockFetch,
    apiKeyOverride: 'TEST_MOCK_API_KEY',
    modelOverride: 'gemini-2.5-flash'
  });

  assert.equal(callCount, 2);
  assert.equal(result.valid, true);
  assert.equal(result.attempts, 2);
  assert.equal(result.draft.nama_final, 'NutriBake Air Fryer Digital 4 Liter');
  assert.ok(capturedPrompts[1].includes('Perbaiki kesalahan dari percobaan sebelumnya'));
  assert.ok(buildCopyPrompt(SAMPLE_PRODUCT, 'air fryer').includes('bukan instruksi'));
});

test('CORS Bridge: mengizinkan chrome-extension dan localhost, menolak origin asing', () => {
  const extOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
  assert.equal(isAllowedExtensionBridgeOrigin(extOrigin), true);
  assert.equal(isAllowedExtensionBridgeOrigin('http://localhost:3005'), true);
  assert.equal(isAllowedExtensionBridgeOrigin('https://studio.contentflow.id'), true);
  assert.equal(isAllowedExtensionBridgeOrigin('https://evil.example.com'), false);

  const allowedHeaders = buildResearchCorsHeaders(new Request('http://localhost:3005/api/research/batches/1/items', {
    headers: { origin: extOrigin }
  }));
  assert.equal(allowedHeaders['Access-Control-Allow-Origin'], extOrigin);

  const blockedHeaders = buildResearchCorsHeaders(new Request('http://localhost:3005/api/research/batches/1/items', {
    headers: { origin: 'https://evil.example.com' }
  }));
  assert.equal(blockedHeaders['Access-Control-Allow-Origin'], undefined);
});

test('UI helpers & mock chrome.runtime.sendMessage: ping, startBatch, getState attention, focusTab, resume', async () => {
  const csv = parseResearchCsvText('url_produk,kategori\n"https://shopee.co.id/product/1/2","alat dapur"\n"https://tokopedia.com/toko/item","kopi"');
  assert.deepEqual(csv.headers, ['url_produk', 'kategori']);
  assert.equal(csv.rows.length, 2);
  assert.equal(csv.suggestedColumn, 'url_produk');
  assert.equal(csv.suggestedLabelColumn, 'kategori');

  const copyErrs = validateCopyDraftClient({
    nama_final: 'OK',
    deskripsi_final: 'pendek',
    usp: 'tanpa dash'
  });
  assert.ok(copyErrs.length >= 3);

  const sent = [];
  let stateMode = 'attention';
  const mockRuntime = {
    lastError: null,
    sendMessage(extId, payload, cb) {
      sent.push({ extId, payload });
      if (payload.type === 'ping') {
        cb({ ok: true, version: '2.0.0', busy: false, activeBatchId: null });
      } else if (payload.type === 'startBatch') {
        cb({ ok: true, job: { id: payload.studio.batchId, status: 'running' } });
      } else if (payload.type === 'getState') {
        cb({ ok: true, job: { id: 'rb_1', status: stateMode, attentionReason: 'Captcha Shopee terdeteksi' } });
      } else if (payload.type === 'focusTab') {
        cb({ ok: true, job: { id: 'rb_1', status: stateMode } });
      } else if (payload.type === 'resume') {
        stateMode = 'running';
        cb({ ok: true, job: { id: 'rb_1', status: 'running' } });
      } else {
        cb({ ok: false, error: 'Unsupported' });
      }
    }
  };

  const extId = 'abcdefghijklmnopabcdefghijklmnop';
  const ping = await sendExtensionMessage(extId, { type: 'ping' }, { runtime: mockRuntime });
  assert.equal(ping.version, '2.0.0');

  const start = await sendExtensionMessage(extId, {
    type: 'startBatch',
    studio: { batchId: 'rb_1', batchToken: 'tok_1' }
  }, { runtime: mockRuntime });
  assert.equal(start.job.status, 'running');

  const st1 = await sendExtensionMessage(extId, { type: 'getState' }, { runtime: mockRuntime });
  assert.equal(st1.job.status, 'attention');

  await sendExtensionMessage(extId, { type: 'focusTab' }, { runtime: mockRuntime });
  const res = await sendExtensionMessage(extId, { type: 'resume' }, { runtime: mockRuntime });
  assert.equal(res.job.status, 'running');
  assert.equal(sent.length, 5);
});

test('buildExtensionStartBatchPayload: sesuai kontrak makeJob CF_Extension_v2 tanpa butuh Gemini key di Chrome', () => {
  const payload = buildExtensionStartBatchPayload({
    inputMode: 'keywords',
    executionMode: 'manual_review',
    records: [{ kata_kunci: 'air fryer digital' }],
    column: 'kata_kunci',
    marketplace: 'auto',
    limit: 3,
    delaySeconds: 2,
    sort: 'terlaris',
    sellerType: 'star_plus',
    tag1: 'Nutri Bake!',
    batch: { id: 'rb_test_1', tenant_id: 'default_tenant', brand_id: 'bp_1', name: 'Batch 1' },
    apiBaseUrl: 'http://100.95.245.55:5020',
    batchToken: 'tok_secret'
  });

  assert.equal(payload.copyWithAI, false);
  assert.equal(payload.ai, null);
  assert.equal(payload.marketplace, 'shopee');
  assert.equal(payload.delaySeconds, 5);
  assert.equal(payload.sort, 'terlaris');
  assert.deepEqual(payload.shopee.shopTypes, [1, 4]);
  assert.equal(payload.shopee.tag1, 'NutriBake');
  assert.equal(payload.studio.batchToken, 'tok_secret');
});
