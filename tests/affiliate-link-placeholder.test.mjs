import test from 'node:test';
import assert from 'node:assert/strict';
import { closePgPool } from '../lib/db-pg.js';
import {
  resolveAffiliateLinkPlaceholder,
  applyAffiliateLinkToSocialPackage,
  normalizeSocialMediaPackage,
  mergeRequiredHashtags,
  injectRequiredHashtagsIntoSocialPackage
} from '../lib/smart-affiliate-package-builder.js';
import { formatEnrichedCaption } from '../lib/shopee-affiliate-injector.js';

test('resolveAffiliateLinkPlaceholder substitutes link or strips cleanly without link', () => {
  const raw = 'Sarapan sehat 3 menit. Dapatkan produk aslinya di sini: {{AFFILIATE_LINK}} #nutribake';
  assert.equal(
    resolveAffiliateLinkPlaceholder(raw, 'https://s.shopee.co.id/9AM72T1vJz'),
    'Sarapan sehat 3 menit. Dapatkan produk aslinya di sini: https://s.shopee.co.id/9AM72T1vJz #nutribake'
  );
  const stripped = resolveAffiliateLinkPlaceholder(raw, null);
  assert.equal(stripped.includes('{{AFFILIATE_LINK}}'), false);
  assert.equal(stripped.includes('#nutribake'), true);
});

test('applyAffiliateLinkToSocialPackage resolves Facebook and strips non-Facebook placeholders', () => {
  const pkg = applyAffiliateLinkToSocialPackage({
    title: 'Judul Tes',
    caption: 'Edukatif {{AFFILIATE_LINK}} #tags',
    caption_facebook: 'Beli di Shopee: {{AFFILIATE_LINK}} #tags',
    caption_tiktok: 'Simpan resepnya! {{AFFILIATE_LINK}} #tags',
    platform_captions: {
      facebook: 'Cek resmi: {{AFFILIATE_LINK}}',
      tiktok: 'Komen ya {{AFFILIATE_LINK}}'
    }
  }, 'https://s.shopee.co.id/9AM72T1vJz');

  assert.equal(pkg.caption_facebook, 'Beli di Shopee: https://s.shopee.co.id/9AM72T1vJz #tags');
  assert.equal(pkg.platform_captions.facebook, 'Cek resmi: https://s.shopee.co.id/9AM72T1vJz');
  assert.equal(pkg.caption.includes('{{AFFILIATE_LINK}}'), false);
  assert.equal(pkg.caption_tiktok.includes('{{AFFILIATE_LINK}}'), false);
  assert.equal(pkg.platform_captions.tiktok.includes('{{AFFILIATE_LINK}}'), false);
});

test('formatEnrichedCaption replaces {{AFFILIATE_LINK}} in place without duplicating CTA', () => {
  const out = formatEnrichedCaption({
    originalCaption: 'Resep cepat! Beli bahan asli di sini: {{AFFILIATE_LINK}} #Herbal',
    matchedProduct: { product_name: 'Jahe Merah', affiliate_link: 'https://s.shopee.co.id/abc123' },
    ctaPhrase: 'Beli Jahe Merah:'
  });
  assert.equal(out, 'Resep cepat! Beli bahan asli di sini: https://s.shopee.co.id/abc123 #Herbal');
});

test('formatEnrichedCaption injects deterministic Shopee block before brand+product hashtags when placeholder was stripped', () => {
  const out = formatEnrichedCaption({
    originalCaption: 'Masak sehat lebih praktis di rumah.\n\n#nutribake #AstaMie #MealPrep #HomeCooking',
    matchedProduct: {
      product_name: 'Asta Gilingan Mie Manual Stainless Steel Pasta Maker',
      affiliate_link: 'https://s.shopee.co.id/gSHVaCvfl'
    }
  });
  assert.equal(out.includes('https://s.shopee.co.id/gSHVaCvfl'), true);
  assert.equal(out.includes('🛒 Dapatkan Asta Gilingan Mie Manual Stainless Steel Pasta Maker original di Shopee:'), true);
  assert.equal(out.endsWith('#nutribake #AstaMie #MealPrep #HomeCooking'), true);
});

test('normalizeSocialMediaPackage resolves {{AFFILIATE_LINK}} when product has link', () => {
  const pkg = normalizeSocialMediaPackage({
    title: 'Sarapan Oat',
    caption: 'Seduh hangat pagi hari.',
    caption_facebook: 'Seduh hangat pagi hari.\n\nDapatkan di sini: {{AFFILIATE_LINK}} #oat',
    hashtags: ['#oat']
  }, {
    product_id: 'pe_1',
    product_name: 'Rolled Oat',
    affiliate_link: 'https://s.shopee.co.id/9AM72T1vJz'
  });
  assert.equal(pkg.caption_facebook.includes('{{AFFILIATE_LINK}}'), false);
  assert.equal(pkg.caption_facebook.includes('https://s.shopee.co.id/9AM72T1vJz'), true);
});

test('mergeRequiredHashtags and injectRequiredHashtagsIntoSocialPackage enforce brand + product hashtags capped at 5', () => {
  const merged = mergeRequiredHashtags(['#oatmeal', '#OatsyOat', '#SarapanSehat', '#DietPraktis', '#Nutribake', '#Extra'], {
    brandHashtag: '#Nutribake',
    requiredHashtags: ['OatsyOat'],
    maxHashtags: 5
  });
  assert.deepEqual(merged, ['#Nutribake', '#OatsyOat', '#oatmeal', '#SarapanSehat', '#DietPraktis']);

  const pkg = normalizeSocialMediaPackage({
    title: 'Sarapan Oat Kilat',
    caption: 'Sarapan 3 menit anti lembek.',
    caption_facebook: 'Sarapan 3 menit anti lembek.\n\nCek link resmi: {{AFFILIATE_LINK}} #SarapanSehat #Diet',
    caption_tiktok: 'Sarapan 3 menit anti lembek.\n\nCek keranjang kiri bawah ya! #SarapanSehat #Diet',
    hashtags: ['#SarapanSehat', '#Diet', '#Oatmeal', '#MasakPraktis', '#IdeBekal']
  }, {
    product_id: 'pe_b59eea7f7b1740',
    product_name: 'Oatsy Rolled Oats 1 kg Triple Pack',
    affiliate_link: 'https://s.shopee.co.id/7AflFTYPpk'
  }, {
    brandHashtag: '#Nutribake',
    requiredHashtags: ['#OatsyOat'],
    tiktokCtaMode: 'yellow_basket'
  });

  assert.equal(pkg.hashtags.length, 5);
  assert.equal(pkg.hashtags[0], '#Nutribake');
  assert.equal(pkg.hashtags[1], '#OatsyOat');
  assert.equal(pkg.caption_facebook.includes('https://s.shopee.co.id/7AflFTYPpk'), true);
  assert.equal(pkg.caption_facebook.endsWith('#Nutribake #OatsyOat #SarapanSehat #Diet #Oatmeal'), true);
  assert.equal(pkg.caption_tiktok.endsWith('#Nutribake #OatsyOat #SarapanSehat #Diet #Oatmeal'), true);

  const injected = injectRequiredHashtagsIntoSocialPackage({
    caption: 'Cek alat baru!\n\n#OldTag',
    caption_tiktok: 'Cek alat baru! #OldTag',
    hashtags: ['#OldTag']
  }, { brandHashtag: '#Nutribake', requiredHashtags: ['#SekaiToast'] });
  assert.equal(injected.hashtags[1], '#SekaiToast');
  assert.equal(injected.caption_tiktok.includes('#SekaiToast'), true);
});

test.after(async () => {
  await closePgPool();
});
