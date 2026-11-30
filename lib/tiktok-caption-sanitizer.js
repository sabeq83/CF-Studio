/**
 * TikTok Caption Formatter & Guardrail Sanitizer
 *
 * Memastikan seluruh caption untuk platform TikTok bebas dari ajakan ke bio
 * ("tautan di bio", "link di bio", "Link in bio", "WA di bio", dll.) dan URL eksternal,
 * serta menerapkan `tiktok_cta_mode` dan `brand_profile.default_cta_tiktok`.
 */

export const TIKTOK_CTA_MODES = ['none', 'organic_engagement', 'yellow_basket'];

// Mencocokkan ajakan ke bio sebagai kata utuh (\bbio\b) sehingga kata seperti
// "biologis", "biokimia", "probiotik", dan "simbiosis" tetap aman.
export const TIKTOK_BIO_CTA_REGEX =
  /(?:(?:tautan|link|cek|info|wa|kunjungi|buka|lihat|produk|selengkapnya|lengkapnya|detail|simak|klik|temukan|beli|order|pesan|more|check|visit)[^\n.!?]{0,60}\bbio\b|\b(?:di|lewat|melalui|ke|on|in|from|via)\s+(?:link\s+|tautan\s+)?bio\b|\bbio\s*(?:kami|ini|ya|moms|profile|profil|sekarang|kita|yaa)\b)/i;

export const TIKTOK_RECIPE_INFO_BLOCK_REGEX =
  /(?:\r?\n)*👉\s*Info\s*(?:Bahan|Produk|Bahan\/Produk)?\s*:?[^\n]*(?:\r?\n(?![ \t]*#)[^\n]*)*/gi;

export const TIKTOK_SHOPEE_BLOCK_REGEX =
  /(?:\r?\n)*🛒\s*Rekomendasi\s*(?:Bahan|Produk|Bahan\/Produk)?(?:\s*Resmi)?\s*:?[^\n]*(?:\r?\n(?![ \t]*#)[^\n]*)*/gi;

export const EXTERNAL_URL_REGEX = /https?:\/\/\S+/gi;
export const AFFILIATE_PLACEHOLDER_REGEX = /\{\{AFFILIATE_LINK\}\}/gi;

const DANGLING_LINK_LEADIN_REGEX =
  /(?:dapatkan|beli|cek|kunjungi|pesan|order|temukan)\s+(?:produk(?:nya)?|bahan(?:nya)?|koleksi(?:nya)?|info\s+lengkap)?[^\n.!?]{0,40}(?:tautan|link)\s*(?:berikut|di\s*bawah|ini)\s*:?\s*$/i;

const TRAILING_HASHTAGS_LINE_REGEX = /(?:^|\r?\n)([ \t]*(?:#[a-zA-Z0-9_\u00c0-\u024f\u1e00-\u1eff]+(?:[ \t]+|$))+)\s*$/;

export function normalizeTikTokCtaMode(value) {
  if (!value || typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return TIKTOK_CTA_MODES.includes(normalized) ? normalized : null;
}

export function resolveTikTokCtaMode({ explicitMode = null, scheduleConfig = null, brandProfile = null } = {}) {
  const fromExplicit = normalizeTikTokCtaMode(explicitMode);
  if (fromExplicit) return fromExplicit;

  const fromSchedule = normalizeTikTokCtaMode(scheduleConfig?.tiktok_cta_mode);
  if (fromSchedule) return fromSchedule;

  const fromBrand = normalizeTikTokCtaMode(brandProfile?.tiktok_cta_mode);
  if (fromBrand) return fromBrand;

  const defaultCta = String(brandProfile?.default_cta_tiktok || '').trim();
  return isCleanTikTokCta(defaultCta) ? 'organic_engagement' : 'none';
}

export function isCleanTikTokCta(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  if (TIKTOK_BIO_CTA_REGEX.test(s)) return false;
  if (/https?:\/\/\S+/i.test(s)) return false;
  if (/\{\{AFFILIATE_LINK\}\}/i.test(s)) return false;
  if (/(?:shopee\.co\.id|shope\.ee)/i.test(s)) return false;
  return true;
}

function splitTrailingHashtags(rawCaption) {
  let text = String(rawCaption || '').replace(/\r\n/g, '\n').trim();
  if (!text) return { body: '', hashtags: '' };

  const hashtagChunks = [];
  while (true) {
    const match = text.match(TRAILING_HASHTAGS_LINE_REGEX);
    if (!match) break;
    const candidate = match[1].trim();
    if (!candidate) break;
    hashtagChunks.unshift(candidate);
    text = text.slice(0, match.index).trimEnd();
  }

  return {
    body: text.trim(),
    hashtags: hashtagChunks.join(' ').replace(/\s+/g, ' ').trim()
  };
}

function stripViolatingSentencesFromLine(line, removedPatterns) {
  if (!line || !line.trim()) return '';

  // Pisahkan kalimat di dalam satu baris supaya kalimat isi yang valid tidak ikut hilang
  const parts = line.split(/(?<=[.!?])\s+/);
  const kept = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    if (TIKTOK_BIO_CTA_REGEX.test(trimmed)) {
      removedPatterns.push('bio_cta');
      continue;
    }

    let cleanedPart = trimmed
      .replace(AFFILIATE_PLACEHOLDER_REGEX, '')
      .replace(EXTERNAL_URL_REGEX, '')
      .trim();

    if (cleanedPart !== trimmed) {
      removedPatterns.push('external_url');
    }

    if (!cleanedPart || DANGLING_LINK_LEADIN_REGEX.test(cleanedPart) || /^👉\s*$/.test(cleanedPart)) {
      if (cleanedPart) removedPatterns.push('dangling_link_leadin');
      continue;
    }

    kept.push(cleanedPart);
  }

  return kept.join(' ').replace(/[ \t]{2,}/g, ' ').trim();
}

/**
 * Membersihkan caption TikTok dari CTA bio & URL luar, lalu menerapkan penutup CTA
 * sesuai `tiktok_cta_mode` dan `default_cta_tiktok` (hanya bila lolos sanitizer).
 */
export function sanitizeAndFormatTikTokCaption({
  caption = '',
  defaultCtaTiktok = '',
  tiktokCtaMode = null,
  brandProfile = null,
  scheduleConfig = null
} = {}) {
  const removedPatterns = [];
  const rawInput = String(caption || '');
  const { body: initialBody, hashtags } = splitTrailingHashtags(rawInput);

  let working = initialBody;

  // 1. Hapus blok 👉 Info Bahan/Produk bila mengandung ajakan bio atau URL
  working = working.replace(TIKTOK_RECIPE_INFO_BLOCK_REGEX, (block) => {
    if (
      TIKTOK_BIO_CTA_REGEX.test(block) ||
      EXTERNAL_URL_REGEX.test(block) ||
      AFFILIATE_PLACEHOLDER_REGEX.test(block) ||
      /shopee/i.test(block)
    ) {
      removedPatterns.push('recipe_info_block');
      return '';
    }
    return block;
  });
  EXTERNAL_URL_REGEX.lastIndex = 0;
  AFFILIATE_PLACEHOLDER_REGEX.lastIndex = 0;

  // 2. Hapus blok 🛒 Rekomendasi Bahan/Produk Resmi Shopee
  working = working.replace(TIKTOK_SHOPEE_BLOCK_REGEX, () => {
    removedPatterns.push('shopee_block');
    return '';
  });

  // 3. Filter baris dan kalimat dari ajakan bio / URL eksternal / lead-in tautan
  const cleanedLines = [];
  for (const rawLine of working.split('\n')) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) {
      cleanedLines.push('');
      continue;
    }
    if (/^👉\s*Info\s*(?:Bahan|Produk|Bahan\/Produk)?\s*:?$/i.test(trimmedLine)) {
      removedPatterns.push('recipe_info_header');
      continue;
    }
    if (/^🛒\s*Rekomendasi\s*(?:Bahan|Produk|Bahan\/Produk)?(?:\s*Resmi)?\s*:?$/i.test(trimmedLine)) {
      removedPatterns.push('shopee_header');
      continue;
    }
    const cleanedLine = stripViolatingSentencesFromLine(trimmedLine, removedPatterns);
    if (cleanedLine) {
      cleanedLines.push(cleanedLine);
    }
  }

  let cleanBody = cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // 4. Resolusi CTA TikTok sesuai mode dan default_cta_tiktok
  const resolvedDefaultCta = String(defaultCtaTiktok || brandProfile?.default_cta_tiktok || '').trim();
  const cleanDefaultCta = isCleanTikTokCta(resolvedDefaultCta) ? resolvedDefaultCta : '';
  const effectiveMode = resolveTikTokCtaMode({
    explicitMode: tiktokCtaMode,
    scheduleConfig,
    brandProfile: brandProfile || (cleanDefaultCta ? { default_cta_tiktok: cleanDefaultCta } : null)
  });

  let appendedCta = null;
  const normalizedBodyLower = cleanBody.toLowerCase();
  const alreadyHasDefaultCta = cleanDefaultCta && normalizedBodyLower.includes(cleanDefaultCta.toLowerCase());
  const wasTooShortAfterStrip = removedPatterns.length > 0 && cleanBody.length < 25;

  if (effectiveMode === 'organic_engagement') {
    if (cleanDefaultCta && !alreadyHasDefaultCta) {
      cleanBody = cleanBody ? `${cleanBody}\n\n${cleanDefaultCta}` : cleanDefaultCta;
      appendedCta = cleanDefaultCta;
    }
  } else if (effectiveMode === 'yellow_basket') {
    const basketCta = cleanDefaultCta || 'Produk pilihan bisa langsung dicek di keranjang kuning kiri bawah ya!';
    if (!normalizedBodyLower.includes(basketCta.toLowerCase()) && !/keranjang\s*kuning/i.test(cleanBody)) {
      cleanBody = cleanBody ? `${cleanBody}\n\n${basketCta}` : basketCta;
      appendedCta = basketCta;
    }
  } else if (wasTooShortAfterStrip && cleanDefaultCta && !alreadyHasDefaultCta) {
    cleanBody = cleanBody ? `${cleanBody}\n\n${cleanDefaultCta}` : cleanDefaultCta;
    appendedCta = cleanDefaultCta;
  }

  const finalCaption = [cleanBody, hashtags].filter(Boolean).join('\n\n').trim();
  const uniqueRemoved = [...new Set(removedPatterns)];

  return {
    caption: finalCaption,
    sanitized: uniqueRemoved.length > 0,
    removedPatterns: uniqueRemoved,
    appendedCta,
    tiktokCtaMode: effectiveMode
  };
}

/**
 * Mengambil kebijakan CTA TikTok brand dari database (`default_cta_tiktok` dan `tiktok_cta_mode`).
 */
export async function resolveBrandTikTokCtaPolicy({ tenantId = 'default_tenant', brandProfileId = null, contentId = null } = {}) {
  try {
    const { pgQuery } = await import('./db-pg.js');
    let targetBrandId = brandProfileId || null;

    if (!targetBrandId && contentId) {
      const cfRes = await pgQuery(
        `SELECT brand_profile_id
         FROM content_flow_items
         WHERE (id = $1 OR video_id = $1) AND tenant_id = $2
         LIMIT 1`,
        [contentId, tenantId]
      );
      targetBrandId = cfRes.rows?.[0]?.brand_profile_id || null;
    }

    if (!targetBrandId) return null;

    const bpRes = await pgQuery(
      `SELECT id, brand_name, default_cta_tiktok, tiktok_cta_mode
       FROM brand_profiles
       WHERE (id = $1 OR LOWER(brand_name) = LOWER($1))
         AND (tenant_id = $2 OR tenant_id IS NULL OR tenant_id = 'default_tenant')
       LIMIT 1`,
      [targetBrandId, tenantId]
    );
    return bpRes.rows?.[0] || null;
  } catch (err) {
    console.warn('[TikTok Caption Sanitizer] Warning resolving brand CTA policy:', err.message);
    return null;
  }
}
