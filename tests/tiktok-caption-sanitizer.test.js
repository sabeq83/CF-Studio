process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeAndFormatTikTokCaption,
  resolveTikTokCtaMode,
  isCleanTikTokCta
} from '../lib/tiktok-caption-sanitizer.js';
import {
  buildPlatformAdaptiveCaptions,
  normalizeSocialMediaPackage,
  buildAffiliatePromptInstruction
} from '../lib/smart-affiliate-package-builder.js';
import { buildRecipeSocialPackage } from '../lib/recipe-social-package.js';
import { validateScheduleRequest } from '../lib/publishing-contract.js';
import { buildOrganicPillarPrompt, buildMultiplierPhase2Prompt } from '../lib/prompts.js';
import { createPublishingJobs } from '../lib/publishing-repository.js';
import { pgQuery } from '../lib/db-pg.js';

after(() => {
  setTimeout(() => process.exit(0), 50);
});

test('1. Sanitizer strips all bio CTA variants and external URLs while keeping valid sentences and hashtags', () => {
  const input = [
    'Menata perlengkapan dan nutrisi harian di malam hari memberikan ketenangan tersendiri sebelum beristirahat. Cek tautan di bio untuk koleksi lengkapnya!',
    '',
    '👉 Info Bahan/Produk:',
    'Bahan & produk rekomendasi (Pagibaik Rolled Oat Gluten Free) yang mimin pakai bisa kamu cek di Link di Bio ya! ✨',
    '',
    '🛒 Rekomendasi Bahan/Produk Resmi:',
    'Beli produk asli di Shopee kami:',
    'https://s.shopee.co.id/abc123xyz',
    '',
    'Info lanjut hubungi WA di bio ya!',
    'More recipes? Link in bio!',
    '',
    '#DapurBotani #OatSehat #ResepHarian'
  ].join('\n');

  const res = sanitizeAndFormatTikTokCaption({
    caption: input,
    defaultCtaTiktok: 'Simpan resep ini dan share ke temanmu ya!',
    tiktokCtaMode: 'organic_engagement'
  });

  assert.equal(res.sanitized, true);
  assert.ok(!/\bbio\b/i.test(res.caption), `Should have 0 "bio" words, got:\n${res.caption}`);
  assert.ok(!/https?:\/\//i.test(res.caption), 'Should have 0 external URLs');
  assert.ok(!res.caption.includes('👉 Info Bahan/Produk'), 'Should remove Info Bahan/Produk block');
  assert.ok(!res.caption.includes('🛒 Rekomendasi'), 'Should remove Shopee block');
  assert.ok(res.caption.includes('Menata perlengkapan dan nutrisi harian di malam hari'), 'Should preserve valid body sentence');
  assert.ok(res.caption.includes('Simpan resep ini dan share ke temanmu ya!'), 'Should append clean default_cta_tiktok');
  assert.ok(res.caption.includes('#DapurBotani #OatSehat #ResepHarian'), 'Should preserve hashtags at the end');
  assert.ok(res.caption.indexOf('Simpan resep ini') < res.caption.indexOf('#DapurBotani'), 'CTA must appear before hashtags');
});

test('2. Sanitizer preserves normal biological/bio-prefixed Indonesian words', () => {
  const input = 'Proses biologis dan reaksi biokimia probiotik alami membantu menjaga simbiosis tubuh.\n\n#EdukasiSehat #Biologis';
  const res = sanitizeAndFormatTikTokCaption({
    caption: input,
    tiktokCtaMode: 'none'
  });

  assert.equal(res.sanitized, false);
  assert.ok(res.caption.includes('biologis'));
  assert.ok(res.caption.includes('biokimia'));
  assert.ok(res.caption.includes('probiotik'));
  assert.ok(res.caption.includes('simbiosis'));
});

test('3. Rejects dirty default_cta_tiktok containing bio or external URL', () => {
  assert.equal(isCleanTikTokCta('Cek link di bio ya!'), false);
  assert.equal(isCleanTikTokCta('Beli di https://s.shopee.co.id/xyz'), false);
  assert.equal(isCleanTikTokCta('Simpan video ini biar nggak lupa recook ya!'), true);

  const res = sanitizeAndFormatTikTokCaption({
    caption: 'Tips sarapan hangat 5 menit. #TipsPagi',
    defaultCtaTiktok: 'Cek link di bio sekarang!',
    tiktokCtaMode: 'organic_engagement'
  });
  assert.ok(!/\bbio\b/i.test(res.caption), 'Dirty default_cta_tiktok must not be appended');
  assert.equal(res.appendedCta, null);
});

test('4. Adaptive captions separate Facebook Shopee link vs TikTok clean caption', () => {
  const adapted = buildPlatformAdaptiveCaptions({
    baseCaption: 'Bikin overnight oat praktis 3 menit.',
    hashtags: ['#DapurBotani', '#SarapanSehat'],
    matchedProduct: {
      product_id: 'prod_oat',
      product_name: 'Pagibaik Rolled Oat Gluten Free',
      affiliate_link: 'https://s.shopee.co.id/oat123'
    },
    defaultCtaTiktok: 'Menurutmu topping apa paling pas? Komen di bawah!',
    tiktokCtaMode: 'organic_engagement'
  });

  assert.ok(adapted.caption_facebook.includes('https://s.shopee.co.id/oat123'));
  assert.ok(!/\bbio\b/i.test(adapted.caption_tiktok));
  assert.ok(!/https?:\/\//i.test(adapted.caption_tiktok));
  assert.ok(adapted.caption_tiktok.includes('Menurutmu topping apa paling pas? Komen di bawah!'));
  assert.strictEqual(adapted.platform_captions.tiktok, adapted.caption_tiktok);
});

test('5. Recipe social package & prompt builders enforce anti-bio TikTok instructions', () => {
  const pkg = buildRecipeSocialPackage(
    {
      title: 'Overnight Oat Kayu Manis',
      ingredients: [{ name: 'Rolled Oat', amount: '50', unit: 'g' }],
      steps: [{ index: 1, instruction: 'Rendam semalaman.' }]
    },
    {
      hook: 'Sarapan tanpa ribet!',
      hashtags: ['#DapurBotani'],
      matchedProduct: {
        product_id: 'p1',
        product_name: 'Rolled Oat',
        affiliate_link: 'https://s.shopee.co.id/oat'
      },
      defaultCtaTiktok: 'Save resep ini buat besok pagi!',
      tiktokCtaMode: 'organic_engagement'
    }
  );

  assert.ok(pkg.caption_facebook.includes('https://s.shopee.co.id/oat'));
  assert.ok(!/\bbio\b/i.test(pkg.caption_tiktok));
  assert.ok(pkg.caption_tiktok.includes('Save resep ini buat besok pagi!'));
  assert.strictEqual(pkg.platform_captions.tiktok, pkg.caption_tiktok);

  const organicPrompt = buildOrganicPillarPrompt(
    [],
    { campaign_name: 'OPC Test', content_pillar: 'Nutrisi Harian', target_clips_count: 4 },
    null,
    { brand_name: 'Momais Story', default_cta_tiktok: 'Komen pilihanmu di bawah ya!' },
    null
  );
  assert.ok(organicPrompt.includes('"caption_tiktok"'));
  assert.ok(organicPrompt.includes('Komen pilihanmu di bawah ya!'));

  const mulPrompt = buildMultiplierPhase2Prompt(
    [{ scene: 1, visual: 'Test', voice_over: 'Test' }],
    { product_name: 'Oat' },
    { default_cta_tiktok: 'Simpan resep ini!', tiktok_cta_mode: 'organic_engagement' },
    { is_bridging_active: true, target_clips_count: 4 },
    {},
    { targetLanguage: 'id-ID' }
  );
  assert.ok(mulPrompt.includes('"caption_tiktok"'));
  assert.ok(mulPrompt.includes('Simpan resep ini!'));
});

test('6. Schedule CTA mode precedence & publishing contract validation', () => {
  assert.equal(
    resolveTikTokCtaMode({
      scheduleConfig: { tiktok_cta_mode: 'yellow_basket' },
      brandProfile: { tiktok_cta_mode: 'organic_engagement', default_cta_tiktok: 'Save!' }
    }),
    'yellow_basket'
  );
  assert.equal(
    resolveTikTokCtaMode({
      brandProfile: { default_cta_tiktok: 'Follow untuk resep harian!' }
    }),
    'organic_engagement'
  );
  assert.equal(resolveTikTokCtaMode({}), 'none');

  const validated = validateScheduleRequest({
    content_id: 'opc_2531',
    account_ids: ['acc_tt_1'],
    publish_mode: 'live',
    media_type: 'video',
    media_url: 'https://storage.example.com/v.mp4',
    scheduled_at: new Date().toISOString(),
    caption: 'Test',
    caption_tiktok: 'Test bersih',
    tiktok_cta_mode: 'organic_engagement'
  });
  assert.equal(validated.caption_tiktok, 'Test bersih');
  assert.equal(validated.tiktok_cta_mode, 'organic_engagement');

  assert.throws(() => validateScheduleRequest({
    content_id: 'opc_2531',
    account_ids: ['acc_tt_1'],
    publish_mode: 'live',
    media_type: 'video',
    media_url: 'https://storage.example.com/v.mp4',
    scheduled_at: new Date().toISOString(),
    caption: 'Test',
    tiktok_cta_mode: 'invalid_mode'
  }), /tiktok_cta_mode/);
});

test('7. Affiliate prompt supports yellow_basket mode cleanly without mentioning bio', () => {
  const promptText = buildAffiliatePromptInstruction({
    brandProducts: [{ product_id: 'p1', product_name: 'Panci', affiliate_link: 'https://s.shopee.co.id/panci' }],
    isAffiliateEnabled: true,
    tiktokCtaMode: 'yellow_basket'
  });
  assert.ok(promptText.includes('"caption_tiktok"'));
  assert.ok(promptText.includes('keranjang kuning kiri bawah'));
});

test('8. createPublishingJobs enforces final TikTok sanitizer guardrail and preserves Facebook Shopee link', async () => {
  const testTenant = `test_tt_guard_${Date.now()}`;
  const fbAccId = `acc_fb_guard_${Date.now()}`;
  const ttAccId = `acc_tt_guard_${Date.now()}`;
  try {
    await pgQuery(
      `INSERT INTO publishing_accounts (id, tenant_id, platform, display_name, provider, provider_account_id, status)
       VALUES ($1, $2, 'facebook', 'Test FB Guard', 'repliz', $3, 'active'),
              ($4, $2, 'tiktok', 'Test TikTok Guard', 'repliz', $5, 'active')`,
      [fbAccId, testTenant, `rep_fb_${Date.now()}`, ttAccId, `rep_tt_${Date.now()}`]
    );

    const jobs = await createPublishingJobs({
      tenantId: testTenant,
      contentId: `opc_guard_${Date.now()}`,
      targets: [
        {
          accountId: fbAccId,
          publishMode: 'live',
          mediaType: 'video',
          title: 'Test FB Title',
          caption: 'Resep oat hangat malam ini.\n\n🛒 Beli bahan resmi:\nhttps://s.shopee.co.id/test123\n\n#DapurBotani',
          mediaUrl: 'https://drive.usercontent.google.com/download?id=test_vid&export=download',
          scheduledAt: new Date(Date.now() + 60000).toISOString()
        },
        {
          accountId: ttAccId,
          publishMode: 'live',
          mediaType: 'video',
          title: 'Test TT Title',
          caption: 'Proses biologis pencernaan lebih tenang dengan sarapan hangat. Cek tautan di bio untuk koleksi lengkapnya!\n\n👉 Info Bahan/Produk:\nBahan rekomendasi bisa kamu cek di Link di Bio ya! ✨\nhttps://s.shopee.co.id/test123\n\n#DapurBotani #Biologis',
          mediaUrl: 'https://drive.usercontent.google.com/download?id=test_vid&export=download',
          scheduledAt: new Date(Date.now() + 60000).toISOString(),
          defaultCtaTiktok: 'Simpan resep ini untuk besok pagi ya!',
          tiktokCtaMode: 'organic_engagement'
        }
      ]
    });

    const fbJob = jobs.find(j => j.platform === 'facebook');
    const ttJob = jobs.find(j => j.platform === 'tiktok');

    assert.ok(fbJob.caption_snapshot.includes('https://s.shopee.co.id/test123'), 'FB job must retain Shopee link');
    assert.ok(!/\bbio\b/i.test(ttJob.caption_snapshot), `TikTok snapshot must have 0 "bio", got: ${ttJob.caption_snapshot}`);
    assert.ok(!/https?:\/\//i.test(ttJob.caption_snapshot), 'TikTok snapshot must have 0 external URLs');
    assert.ok(ttJob.caption_snapshot.includes('Proses biologis pencernaan lebih tenang'), 'TikTok snapshot must keep normal bio-prefixed word & valid sentence');
    assert.ok(ttJob.caption_snapshot.includes('Simpan resep ini untuk besok pagi ya!'), 'TikTok snapshot must append clean default_cta_tiktok');
    assert.ok(ttJob.caption_snapshot.includes('#DapurBotani #Biologis'), 'TikTok snapshot must keep hashtags');
    assert.equal(ttJob.provider_state_json?.caption_sanitization?.sanitized, true);
  } finally {
    await pgQuery('DELETE FROM publishing_jobs WHERE tenant_id = $1', [testTenant]).catch(() => {});
    await pgQuery('DELETE FROM publishing_accounts WHERE tenant_id = $1', [testTenant]).catch(() => {});
  }
});
