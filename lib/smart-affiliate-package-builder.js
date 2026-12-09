/**
 * Smart Affiliate Package Builder (Unified Multi-Engine & Multi-Platform)
 * 
 * Mengorkestrasi pencocokan produk brand affiliate ke naskah konten dan
 * menghasilkan Social Media Package adaptif:
 * - Facebook: CTA dengan link Shopee aktif (clickable) sebelum deretan hashtag.
 * - Selain Facebook (Instagram, TikTok, YouTube Shorts, Threads): 100% CTA diarahkan ke Link di Bio.
 */

import { pgQuery } from './db-pg.js';
import {
  sanitizeAndFormatTikTokCaption,
  isCleanTikTokCta,
  resolveTikTokCtaMode
} from './tiktok-caption-sanitizer.js';

/**
 * Mengambil seluruh produk affiliate yang aktif terikat pada Brand Profile tertentu
 * @param {Object} params
 * @param {string} params.tenantId
 * @param {string} params.brandProfileId
 * @returns {Promise<Array<Object>>}
 */
export async function resolveBrandAffiliateCatalog({ tenantId, brandProfileId }) {
  if (!brandProfileId) return [];
  const sql = `
    SELECT 
      bp.id AS brand_product_id,
      bp.brand_profile_id,
      bp.product_id,
      bp.affiliate_link,
      bp.landing_page_url,
      p.product_name,
      p.category,
      p.unique_selling_point,
      p.clean_photo_url,
      p.photo_url
    FROM brand_products bp
    JOIN product_extractions p ON bp.product_id = p.id
    WHERE bp.tenant_id = $1 
      AND bp.brand_profile_id = $2
      AND bp.is_active = TRUE 
      AND bp.affiliate_link IS NOT NULL 
      AND bp.affiliate_link != ''
    ORDER BY p.product_name ASC
  `;
  try {
    const res = await pgQuery(sql, [tenantId || 'default_tenant', brandProfileId]);
    return res.rows || [];
  } catch (err) {
    console.warn('[resolveBrandAffiliateCatalog Error]:', err.message);
    return [];
  }
}

/**
 * Memilih produk terbaik dari etalase brand berdasarkan relevansi kata kunci topik
 * @param {Object} params
 * @param {Array<Object>} params.products
 * @param {string} params.topic
 * @param {string} [params.preferredProductId]
 * @returns {Object|null}
 */
export function selectBestProductMatch({ products = [], topic = '', preferredProductId = null }) {
  if (!Array.isArray(products) || products.length === 0) return null;

  // 1. Jika ada preferensi manual dari pengguna
  if (preferredProductId) {
    const found = products.find(p => p.product_id === preferredProductId || p.brand_product_id === preferredProductId);
    if (found) return found;
  }

  const normTopic = String(topic || '').toLowerCase();
  if (!normTopic.trim()) return products[0];

  const topicWords = normTopic
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);

  let bestProduct = products[0];
  let maxScore = -1;

  for (const p of products) {
    let score = 0;
    const pName = String(p.product_name || '').toLowerCase();
    const pCat = String(p.category || '').toLowerCase();
    const pUsp = String(p.unique_selling_point || '').toLowerCase();

    // Exact full name match in topic
    if (normTopic.includes(pName)) score += 10;

    for (const w of topicWords) {
      if (pName.includes(w)) score += 3;
      if (pCat.includes(w)) score += 1.5;
      if (pUsp.includes(w)) score += 1;
    }

    if (score > maxScore) {
      maxScore = score;
      bestProduct = p;
    }
  }

  return bestProduct;
}

/**
 * Membersihkan blok CTA (Bio CTA & Shopee Link) serta trailing hashtags yang mungkin sudah ada di dalam naskah
 * agar tidak terjadi duplikasi saat proses adaptasi platform.
 * @param {string} caption
 * @returns {string}
 */
export function stripCtaAndHashtags(caption) {
  if (!caption) return '';
  let cleaned = String(caption).trim();

  // 1. Bersihkan blok CTA Info Bahan / Produk (Bio CTA)
  cleaned = cleaned.replace(/(?:\r?\n)*👉\s*Info\s*(?:Bahan|Produk|Bahan\/Produk)?[\s\S]*?(?=(?:\r?\n\s*#|$))/gi, '');

  // 2. Bersihkan blok CTA Rekomendasi Resmi Shopee
  cleaned = cleaned.replace(/(?:\r?\n)*🛒\s*Rekomendasi\s*(?:Bahan|Produk|Bahan\/Produk)?\s*Resmi:[\s\S]*?(?=(?:\r?\n\s*#|$))/gi, '');

  // 3. Bersihkan sisa link shopee atau {{AFFILIATE_LINK}}
  cleaned = cleaned.replace(/https?:\/\/s\.shopee\.co\.id\/\S+/gi, '');
  cleaned = cleaned.replace(/\{\{AFFILIATE_LINK\}\}/gi, '');

  // 4. Bersihkan deretan hashtag yang menempel di akhir caption
  cleaned = cleaned.replace(/(?:\r?\n|\s)*(?:#[a-zA-Z0-9_\u00c0-\u00ff]+\s*)+$/g, '');

  return cleaned.trim();
}

/**
 * Mengganti placeholder {{AFFILIATE_LINK}} dengan link afiliasi sebenarnya,
 * atau menghapus placeholder secara rapi jika link tidak tersedia/nonaktif.
 * @param {string} caption
 * @param {string|null|undefined} affiliateLink
 * @returns {string}
 */
export function resolveAffiliateLinkPlaceholder(caption, affiliateLink = null) {
  if (typeof caption !== 'string' || !caption) return caption || '';
  if (!/\{\{AFFILIATE_LINK\}\}/i.test(caption)) return caption;

  const trimmedLink = typeof affiliateLink === 'string' ? affiliateLink.trim() : '';
  if (trimmedLink) {
    return caption.replace(/\{\{AFFILIATE_LINK\}\}/gi, trimmedLink);
  }

  return caption
    .replace(/(?:\r?\n)?(?:🛒[^\n]*\r?\n)?(?:Beli|Dapatkan|Cek)[^.!?\n#]*:\s*\{\{AFFILIATE_LINK\}\}/gi, '')
    .replace(/\s*\{\{AFFILIATE_LINK\}\}/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Menyelesaikan placeholder {{AFFILIATE_LINK}} pada objek social_media_package.
 * @param {Object} socialPackage
 * @param {string|null|undefined} affiliateLink
 * @returns {Object}
 */
export function applyAffiliateLinkToSocialPackage(socialPackage, affiliateLink = null) {
  if (!socialPackage || typeof socialPackage !== 'object') return socialPackage;

  if (typeof socialPackage.caption_facebook === 'string') {
    socialPackage.caption_facebook = resolveAffiliateLinkPlaceholder(socialPackage.caption_facebook, affiliateLink);
  }
  if (typeof socialPackage.caption === 'string') {
    socialPackage.caption = resolveAffiliateLinkPlaceholder(socialPackage.caption, null);
  }
  if (typeof socialPackage.caption_universal === 'string') {
    socialPackage.caption_universal = resolveAffiliateLinkPlaceholder(socialPackage.caption_universal, null);
  }
  if (typeof socialPackage.caption_bio === 'string') {
    socialPackage.caption_bio = resolveAffiliateLinkPlaceholder(socialPackage.caption_bio, null);
  }
  if (typeof socialPackage.caption_tiktok === 'string') {
    socialPackage.caption_tiktok = resolveAffiliateLinkPlaceholder(socialPackage.caption_tiktok, null);
  }
  if (socialPackage.platform_captions && typeof socialPackage.platform_captions === 'object') {
    if (typeof socialPackage.platform_captions.facebook === 'string') {
      socialPackage.platform_captions.facebook = resolveAffiliateLinkPlaceholder(socialPackage.platform_captions.facebook, affiliateLink);
    }
    if (typeof socialPackage.platform_captions.tiktok === 'string') {
      socialPackage.platform_captions.tiktok = resolveAffiliateLinkPlaceholder(socialPackage.platform_captions.tiktok, null);
    }
  }
  return socialPackage;
}

/**
 * Menormalkan satu token hashtag menjadi format `#TagBersih` (tanpa spasi/simbol liar).
 * @param {string} rawTag
 * @returns {string|null}
 */
export function normalizeHashtagToken(rawTag) {
  if (!rawTag) return null;
  const cleaned = String(rawTag).trim().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
  return cleaned ? `#${cleaned}` : null;
}

/**
 * Mengambil daftar hashtag wajib dari payload/config (`required_hashtags`, `product_hashtag`).
 * @param {Object|null|undefined} source
 * @returns {Array<string>}
 */
export function extractRequiredHashtags(source = null) {
  if (!source || typeof source !== 'object') return [];
  const raw = [];
  if (Array.isArray(source.required_hashtags)) raw.push(...source.required_hashtags);
  if (source.product_hashtag) raw.push(source.product_hashtag);
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const token = normalizeHashtagToken(item);
    if (!token) continue;
    const key = token.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(token);
    }
  }
  return out;
}

/**
 * Menggabungkan hashtag brand (Index 0), hashtag wajib (mis. nama produk), dan hashtag AI,
 * bebas duplikasi case-insensitive dengan batas maksimal `maxHashtags`.
 */
export function mergeRequiredHashtags(
  existingHashtags = [],
  { brandHashtag = null, requiredHashtags = [], maxHashtags = 5 } = {}
) {
  const existing = (Array.isArray(existingHashtags) ? existingHashtags : [])
    .map(normalizeHashtagToken)
    .filter(Boolean);
  const req = (Array.isArray(requiredHashtags) ? requiredHashtags : [requiredHashtags])
    .map(normalizeHashtagToken)
    .filter(Boolean);
  const resolvedBrand = normalizeHashtagToken(brandHashtag) || existing[0] || null;

  const ordered = [];
  const seen = new Set();
  const pushUnique = (tag) => {
    if (!tag) return;
    const key = tag.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(tag);
  };

  if (resolvedBrand) pushUnique(resolvedBrand);
  for (const tag of req) pushUnique(tag);
  for (const tag of existing) pushUnique(tag);

  const limit = Number.isFinite(Number(maxHashtags)) && Number(maxHashtags) > 0 ? Number(maxHashtags) : 5;
  return ordered.slice(0, limit);
}

/**
 * Mengganti/menambahkan deretan hashtag di akhir caption tanpa mengubah isi & CTA di atasnya.
 */
export function replaceTrailingHashtags(caption, hashtags = []) {
  const normalizedTags = (Array.isArray(hashtags) ? hashtags : [])
    .map(normalizeHashtagToken)
    .filter(Boolean);
  const raw = String(caption || '').trim();
  if (!raw || normalizedTags.length === 0) return raw;
  const withoutTrailing = raw.replace(/(?:\r?\n|\s)*(?:#[\p{L}\p{N}_]+\s*)+$/gu, '').trim();
  return `${withoutTrailing}\n\n${normalizedTags.join(' ')}`;
}

/**
 * Memastikan `social_media_package` (array hashtags dan caption per platform) selalu
 * menyertakan hashtag wajib (mis. hashtag nama produk) setelah hashtag brand.
 */
export function injectRequiredHashtagsIntoSocialPackage(
  socialPackage,
  { brandHashtag = null, requiredHashtags = [], maxHashtags = 5 } = {}
) {
  if (!socialPackage || typeof socialPackage !== 'object') return socialPackage;
  const req = extractRequiredHashtags({ required_hashtags: requiredHashtags });
  if (req.length === 0 && !brandHashtag) return socialPackage;

  const mergedTags = mergeRequiredHashtags(socialPackage.hashtags, {
    brandHashtag,
    requiredHashtags: req,
    maxHashtags
  });
  if (mergedTags.length === 0) return socialPackage;

  socialPackage.hashtags = mergedTags;
  for (const field of ['caption', 'caption_facebook', 'caption_bio', 'caption_tiktok', 'caption_universal']) {
    if (typeof socialPackage[field] === 'string' && socialPackage[field].trim()) {
      socialPackage[field] = replaceTrailingHashtags(socialPackage[field], mergedTags);
    }
  }
  if (socialPackage.platform_captions && typeof socialPackage.platform_captions === 'object') {
    for (const pKey of ['facebook', 'tiktok']) {
      if (typeof socialPackage.platform_captions[pKey] === 'string' && socialPackage.platform_captions[pKey].trim()) {
        socialPackage.platform_captions[pKey] = replaceTrailingHashtags(socialPackage.platform_captions[pKey], mergedTags);
      }
    }
  }
  return socialPackage;
}

/**
 * Membangun naskah Social Media Package adaptif (FB Shopee Link & Non-FB Link di Bio)
 * @param {Object} params
 * @param {string} params.baseCaption
 * @param {Array<string>} [params.hashtags]
 * @param {Object} [params.matchedProduct]
 * @param {string} [params.brandName]
 * @returns {Object}
 */
export function buildPlatformAdaptiveCaptions({
  baseCaption = '',
  hashtags = [],
  matchedProduct = null,
  brandName = '',
  defaultCtaTiktok = '',
  tiktokCtaMode = null,
  brandHashtag = null,
  requiredHashtags = []
}) {
  const cleanCaption = stripCtaAndHashtags(baseCaption);

  const req = extractRequiredHashtags({ required_hashtags: requiredHashtags });
  const formattedTags = (req.length > 0 || brandHashtag)
    ? mergeRequiredHashtags(hashtags, { brandHashtag, requiredHashtags: req, maxHashtags: 5 })
    : (Array.isArray(hashtags) && hashtags.length > 0
      ? hashtags.map(h => String(h).trim()).filter(Boolean).map(h => h.startsWith('#') ? h : `#${h}`)
      : []);
  const tagsStr = formattedTags.length > 0 ? '\n\n' + formattedTags.join(' ') : '';

  const tiktokFormatted = sanitizeAndFormatTikTokCaption({
    caption: `${cleanCaption}${tagsStr}`,
    defaultCtaTiktok,
    tiktokCtaMode: tiktokCtaMode || (isCleanTikTokCta(defaultCtaTiktok) ? 'organic_engagement' : 'none')
  });

  if (!matchedProduct || !matchedProduct.affiliate_link) {
    const unified = cleanCaption + tagsStr;
    return {
      caption_facebook: unified,
      caption_bio: unified,
      caption_tiktok: tiktokFormatted.caption,
      caption_universal: unified,
      caption: unified,
      platform_captions: {
        facebook: unified,
        tiktok: tiktokFormatted.caption
      },
      hashtags: formattedTags,
      matched_product: null
    };
  }

  const pName = matchedProduct.product_name || 'Bahan/Produk Rekomendasi';
  const affLink = matchedProduct.affiliate_link.trim();

  // 1. Facebook: Menyisipkan Link Shopee Aktif (Clickable) sebelum deretan Hashtag
  const fbCta = `\n\n🛒 Rekomendasi Bahan/Produk Resmi:\nBeli ${pName} asli di Shopee resmi kami di sini:\n${affLink}`;
  const captionFacebook = `${cleanCaption}${fbCta}${tagsStr}`;

  // 2. Instagram / YouTube Shorts / Threads: Diarahkan ke Link di Bio (NON-TikTok)
  const bioCta = `\n\n👉 Info Bahan/Produk:\nBahan & produk rekomendasi (${pName}) yang mimin pakai bisa kamu cek di Link di Bio ya! ✨`;
  const captionBio = `${cleanCaption}${bioCta}${tagsStr}`;

  return {
    caption_facebook: captionFacebook,
    caption_bio: captionBio,
    caption_tiktok: tiktokFormatted.caption,
    caption_universal: cleanCaption + tagsStr,
    caption: cleanCaption + tagsStr,
    platform_captions: {
      facebook: captionFacebook,
      tiktok: tiktokFormatted.caption
    },
    hashtags: formattedTags,
    matched_product: {
      product_id: matchedProduct.product_id,
      product_name: pName,
      affiliate_link: affLink,
      brand_profile_id: matchedProduct.brand_profile_id || null
    }
  };
}

/**
 * Menyusun blok instruksi prompt untuk disuntikkan ke Gemini AI (Single-Pass Engine)
 * @param {Object} params
 * @param {Array<Object>} params.brandProducts
 * @param {string} [params.selectedProductId]
 * @param {boolean} [params.isAffiliateEnabled]
 * @returns {string}
 */
export function buildAffiliatePromptInstruction({
  brandProducts = [],
  selectedProductId = null,
  isAffiliateEnabled = true,
  voProductMention = 'full',
  defaultCtaTiktok = '',
  tiktokCtaMode = null
}) {
  const cleanDefaultTiktok = isCleanTikTokCta(defaultCtaTiktok) ? String(defaultCtaTiktok).trim() : '';
  const resolvedTiktokMode = resolveTikTokCtaMode({
    explicitMode: tiktokCtaMode,
    brandProfile: cleanDefaultTiktok ? { default_cta_tiktok: cleanDefaultTiktok } : null
  });
  const tiktokPromptDirective = resolvedTiktokMode === 'yellow_basket'
    ? (cleanDefaultTiktok
        ? `Naskah lengkap KHUSUS TikTok TANPA menyebut "bio", "tautan di bio", "link bio", atau URL luar. Akhiri sebelum hashtags dengan CTA: "${cleanDefaultTiktok}" (atau arahkan ke keranjang kuning kiri bawah).`
        : 'Naskah lengkap KHUSUS TikTok TANPA menyebut "bio", "tautan di bio", "link bio", atau URL luar. Arahkan ke keranjang kuning kiri bawah secara natural.')
    : resolvedTiktokMode === 'organic_engagement'
      ? (cleanDefaultTiktok
          ? `Naskah lengkap KHUSUS TikTok TANPA menyebut "bio", "tautan di bio", "link bio", atau URL luar. Fokus hook + ringkasan nilai + akhiri sebelum hashtags dengan CTA engagement resmi brand: "${cleanDefaultTiktok}".`
          : 'Naskah lengkap KHUSUS TikTok TANPA menyebut "bio", "tautan di bio", "link bio", atau URL luar. Fokus hook + ringkasan nilai + ajakan simpan/komentar/ikuti akun.')
      : 'Naskah lengkap KHUSUS TikTok murni konten/edukasi TANPA menyebut "bio", "tautan di bio", "link bio", URL luar, atau ajakan jualan.';

  // Hanya operkan produk yang memiliki affiliate_link aktif dan terisi ke dalam prompt AI
  const activeAffiliateProducts = (brandProducts || []).filter(p => p.affiliate_link && String(p.affiliate_link).trim() !== '');

  if (!isAffiliateEnabled || activeAffiliateProducts.length === 0) {
    return `
ATURAN SOCIAL MEDIA PACKAGE & AFFILIATE:
- Konten ini berstatus Murni Edukasi / Non-Afiliasi (atau belum ada produk ber-link Shopee terverifikasi).
- Pada objek "social_media_package", hasilkan "caption" universal yang bersih, bernilai edukatif, dan diakhiri hashtags relevan. DILARANG mencantumkan link penjualan.
- Pada "caption_tiktok", DILARANG menyebut "bio", "tautan di bio", "link di bio", "link bio", "link in bio", "WA di bio", atau URL luar. ${cleanDefaultTiktok ? `Gunakan penutup brand: "${cleanDefaultTiktok}".` : ''}
`;
  }

  // Siapkan daftar etalase produk brand (maks 10 produk untuk efisiensi token)
  let candidateProducts = activeAffiliateProducts;
  if (selectedProductId) {
    const specific = activeAffiliateProducts.find(p => p.product_id === selectedProductId || p.brand_product_id === selectedProductId);
    if (specific) candidateProducts = [specific];
  }
  const displayProducts = candidateProducts.slice(0, 10).map((p, i) => 
    `${i + 1}. [ID: ${p.product_id}] "${p.product_name}" (Kategori: ${p.category || '-'})`
  ).join('\n');

  const voCtaRule = voProductMention === 'none'
    ? '2. DILARANG KERAS menulis kalimat ajakan beli (CTA), promosi, atau menyebut nama merek/produk di dalam naskah Voice-Over (termasuk Klip Terakhir). Arahkan rekomendasi & tautan affiliate produk HANYA ke field "social_media_package" ("caption_facebook", "caption_tiktok", dan "caption_bio").'
    : (voProductMention === 'cta_only'
      ? '2. Pada naskah penutup Voice-Over (Klip Terakhir), sisipkan HANYA 1 kalimat pointer netral dan singkat (misal: "Simpan dan coba di rumah ya") TANPA menyebut nama merek, nama produk, atau spesifikasi produk. Penyebutan nama produk dan tautan affiliate penuh hanya diletakkan di "social_media_package" ("caption_facebook").'
      : '2. Pada naskah penutup Voice-Over (Klip Terakhir), buat kalimat ajakan (CTA) yang natural dan selaras dengan produk tersebut.');

  return `
ATURAN INTEGRASI SMART AFFILIATE & SOCIAL MEDIA PACKAGE (SINGLE-PASS MULTI-PLATFORM):
Tersedia etalase produk resmi terverifikasi dari Brand Profile ini:
${displayProducts}

PETUNJUK AI:
1. Pilih 1 produk dari daftar di atas yang PALING SELARAS dengan tema/resep konten ini.
${voCtaRule}
3. Pada objek JSON "social_media_package", Anda WAJIB menghasilkan struktur multi-platform berikut:
   - "title": Judul video click-worthy (maksimal 80 karakter).
   - "caption": Teks naskah cerita/resep utama BERSIH (hanya intro hook + isi cerita/langkah/tips tanpa CTA produk dan tanpa deretan hashtags).
   - "caption_facebook": Naskah lengkap di mana sebelum deretan hashtag disematkan CTA rekomendasi produk resmi:
     "🛒 Rekomendasi Bahan/Produk Resmi:\\nBeli [Nama Produk Terpilih] asli di Shopee resmi kami di sini:\\n{{AFFILIATE_LINK}}"
   - "caption_tiktok": ${tiktokPromptDirective}
   - "caption_bio": Naskah lengkap khusus Instagram/Shorts/Threads di mana sebelum deretan hashtag disematkan CTA khusus non-FB non-TikTok:
     "👉 Info Bahan/Produk:\\nBahan & produk rekomendasi ([Nama Produk Terpilih]) yang mimin pakai bisa kamu cek di Link di Bio ya! ✨"
   - "selected_product_id": ID produk yang Anda pilih dari daftar di atas.
   - "selected_product_name": Nama produk yang Anda pilih dari daftar di atas.
   - "hashtags": Array string hashtag relevan (5-8 hashtags).
`;
}

/**
 * Menormalisasi payload respons Gemini AI dan menyematkan link affiliate nyata
 * @param {Object} rawSocialPackage
 * @param {Object} matchedProduct
 * @param {Object} [options]
 * @returns {Object}
 */
export function normalizeSocialMediaPackage(rawSocialPackage = {}, matchedProduct = null, options = {}) {
  if (!rawSocialPackage || typeof rawSocialPackage !== 'object') {
    rawSocialPackage = {};
  }

  const baseCaption = rawSocialPackage.caption || rawSocialPackage.caption_universal || '';
  const requiredHashtags = extractRequiredHashtags({
    required_hashtags: options.requiredHashtags,
    product_hashtag: options.productHashtag
  });
  const brandHashtag = options.brandHashtag || null;
  const hashtags = (requiredHashtags.length > 0 || brandHashtag)
    ? mergeRequiredHashtags(rawSocialPackage.hashtags, { brandHashtag, requiredHashtags, maxHashtags: 5 })
    : (Array.isArray(rawSocialPackage.hashtags) ? rawSocialPackage.hashtags : []);
  const defaultCtaTiktok = options.defaultCtaTiktok || options.default_cta_tiktok || '';
  const tiktokCtaMode = options.tiktokCtaMode || options.tiktok_cta_mode || null;

  // Jika matchedProduct tersedia dan memiliki link Shopee
  if (matchedProduct && matchedProduct.affiliate_link) {
    const pName = matchedProduct.product_name || 'Bahan/Produk Rekomendasi';
    const affLink = matchedProduct.affiliate_link.trim();

    // Selalu bangun platform-adaptive captions secara bersih dan bebas duplikasi
    const adapted = buildPlatformAdaptiveCaptions({
      baseCaption,
      hashtags,
      matchedProduct,
      defaultCtaTiktok,
      tiktokCtaMode,
      brandHashtag,
      requiredHashtags
    });

    let captionFb = rawSocialPackage.caption_facebook || '';
    if (captionFb && /\{\{AFFILIATE_LINK\}\}/i.test(captionFb)) {
      captionFb = resolveAffiliateLinkPlaceholder(captionFb, affLink);
    } else {
      captionFb = adapted.caption_facebook;
    }
    if (requiredHashtags.length > 0 || brandHashtag) {
      captionFb = replaceTrailingHashtags(captionFb, adapted.hashtags);
    }

    const rawTiktokSeed = rawSocialPackage.caption_tiktok || rawSocialPackage.platform_captions?.tiktok || '';
    const tiktokNormalized = sanitizeAndFormatTikTokCaption({
      caption: rawTiktokSeed ? `${stripCtaAndHashtags(rawTiktokSeed)}${adapted.hashtags.length ? '\n\n' + adapted.hashtags.join(' ') : ''}` : adapted.caption_tiktok,
      defaultCtaTiktok,
      tiktokCtaMode
    });

    return {
      title: rawSocialPackage.title || '',
      caption: stripCtaAndHashtags(baseCaption),
      caption_facebook: captionFb,
      caption_bio: adapted.caption_bio,
      caption_tiktok: tiktokNormalized.caption,
      caption_universal: adapted.caption_universal,
      platform_captions: {
        facebook: captionFb,
        tiktok: tiktokNormalized.caption
      },
      hashtags: adapted.hashtags,
      matched_product: {
        product_id: matchedProduct.product_id,
        product_name: pName,
        affiliate_link: affLink,
        brand_profile_id: matchedProduct.brand_profile_id || null
      }
    };
  }

  // Non-affiliate / tanpa produk affiliate
  const cleanBase = stripCtaAndHashtags(baseCaption);
  const formattedTags = hashtags.length > 0 ? '\n\n' + hashtags.map(h => h.startsWith('#') ? h : `#${h}`).join(' ') : '';
  const unified = cleanBase + formattedTags;
  const rawTiktokSeed = rawSocialPackage.caption_tiktok || rawSocialPackage.platform_captions?.tiktok || '';
  const tiktokNormalized = sanitizeAndFormatTikTokCaption({
    caption: rawTiktokSeed ? `${stripCtaAndHashtags(rawTiktokSeed)}${formattedTags}` : unified,
    defaultCtaTiktok,
    tiktokCtaMode
  });

  return {
    title: rawSocialPackage.title || '',
    caption: cleanBase,
    caption_facebook: rawSocialPackage.caption_facebook ? stripCtaAndHashtags(rawSocialPackage.caption_facebook) + formattedTags : unified,
    caption_bio: rawSocialPackage.caption_bio ? stripCtaAndHashtags(rawSocialPackage.caption_bio) + formattedTags : unified,
    caption_tiktok: tiktokNormalized.caption,
    caption_universal: unified,
    platform_captions: {
      facebook: rawSocialPackage.caption_facebook ? stripCtaAndHashtags(rawSocialPackage.caption_facebook) + formattedTags : unified,
      tiktok: tiktokNormalized.caption
    },
    hashtags,
    matched_product: null
  };
}
