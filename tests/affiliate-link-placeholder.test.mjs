import test from 'node:test';
import assert from 'node:assert/strict';
import { closePgPool } from '../lib/db-pg.js';
import {
  resolveAffiliateLinkPlaceholder,
  applyAffiliateLinkToSocialPackage,
  normalizeSocialMediaPackage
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

test.after(async () => {
  await closePgPool();
});
