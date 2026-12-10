/**
 * Static Image Ad Compliance Guard
 * Reuses Claim Guard (no em-dash, forbidden phrases) + WCAG AA contrast helpers
 * from carousel-guard.js, and adds Paid Ad price guard (no_price_in_ads).
 */

import { validateCarouselClaims, validatePaletteWcagAA } from './carousel-guard.js';

export { validateCarouselClaims, validatePaletteWcagAA };

export const PRICE_PATTERN = /(?:Rp\.?\s*\d[\d.,]*|\b\d+(?:[.,]\d+)?\s*(?:rb|ribu|k|jt|juta|rupiah)\b)/i;

const VISUAL_ASSET_PATH_KEYS = new Set([
  'mockup_url',
  'before_image_url',
  'after_image_url',
  'image_url',
  'logo_url',
  'mockups',
  'media_url',
  'url'
]);

/**
 * Validates static ad/post payload against:
 * 1. Em-dash prohibition (—)
 * 2. Brand forbidden_phrases + product ad_rules.forbidden_claims
 * 3. Paid ad no_price_in_ads guard (rejects Rp / rb / ribu / jt figures in visible copy)
 */
export function validateStaticCompliance({
  title = '',
  payload = {},
  caption = '',
  identity = null,
  productMeta = null,
  purpose = 'paid_ad',
  noPriceInAds = undefined
} = {}) {
  const brandForbidden = Array.isArray(identity?.config_json?.forbidden_phrases)
    ? identity.config_json.forbidden_phrases
    : [];
  const adRules = productMeta?.ad_rules && typeof productMeta.ad_rules === 'object'
    ? productMeta.ad_rules
    : {};
  const productForbidden = [
    ...(Array.isArray(adRules.forbidden_claims) ? adRules.forbidden_claims : []),
    ...(Array.isArray(adRules.forbidden_phrases) ? adRules.forbidden_phrases : [])
  ];
  const mergedForbidden = Array.from(
    new Set([...brandForbidden, ...productForbidden].map(v => String(v || '').trim()).filter(Boolean))
  );

  // Strip URL fields before claim checks so image filenames don't false-positive on phrases/hyphens
  const sanitizedForCheck = stripVisualUrlFields({ title, payload, caption });
  const claimResult = validateCarouselClaims(sanitizedForCheck, mergedForbidden);
  const issues = [...claimResult.issues];

  const effectivePurpose = String(purpose || 'paid_ad').trim().toLowerCase();
  const enforceNoPrice = noPriceInAds !== undefined
    ? Boolean(noPriceInAds)
    : Boolean(identity?.config_json?.no_price_in_ads || adRules.no_price_in_ads);

  if (effectivePurpose === 'paid_ad' && enforceNoPrice) {
    walkStringsForPrice(sanitizedForCheck, 'static', issues);
  }

  return {
    passed: issues.length === 0,
    no_price_enforced: effectivePurpose === 'paid_ad' && enforceNoPrice,
    issues
  };
}

function stripVisualUrlFields(node) {
  if (Array.isArray(node)) return node.map(stripVisualUrlFields);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (VISUAL_ASSET_PATH_KEYS.has(k)) continue;
      out[k] = stripVisualUrlFields(v);
    }
    return out;
  }
  return node;
}

function walkStringsForPrice(node, path, issues) {
  if (typeof node === 'string') {
    const m = node.match(PRICE_PATTERN);
    if (m) {
      issues.push({
        path,
        rule: 'NO_PRICE_IN_ADS',
        match: m[0],
        reason: `nominal harga "${m[0]}" dilarang muncul pada iklan saat no_price_in_ads aktif`,
        excerpt: node.slice(0, 100)
      });
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => walkStringsForPrice(item, `${path}[${idx}]`, issues));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      walkStringsForPrice(v, `${path}.${k}`, issues);
    }
  }
}
