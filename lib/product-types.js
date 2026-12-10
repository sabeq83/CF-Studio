/**
 * Multi-Type Product Catalog Helpers & Cross-Division Guards
 * Supports: 'physical_affiliate' | 'digital_product' | 'b2b_catalog'
 */

export const PRODUCT_TYPES = Object.freeze([
  'physical_affiliate',
  'digital_product',
  'b2b_catalog'
]);

export const DEFAULT_PRODUCT_TYPE = 'physical_affiliate';

/**
 * Validates and normalizes product_type for create/update mutations.
 * Throws 400 INVALID_PRODUCT_TYPE if an unrecognized non-empty value is given.
 */
export function normalizeProductType(value, { allowUndefined = false } = {}) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return allowUndefined ? undefined : DEFAULT_PRODUCT_TYPE;
  }
  const normalized = String(value).trim().toLowerCase();
  if (!PRODUCT_TYPES.includes(normalized)) {
    const err = new Error(
      `product_type "${value}" tidak valid. Pilih salah satu: ${PRODUCT_TYPES.join(', ')}.`
    );
    err.code = 'INVALID_PRODUCT_TYPE';
    err.status = 400;
    throw err;
  }
  return normalized;
}

/**
 * Parses an optional query filter for product_type ('all' or '' means no filter).
 */
export function parseProductTypeFilter(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean || clean === 'all') return '';
  return normalizeProductType(clean);
}

/**
 * Returns true when product_type is eligible for Affiliate / Marketplace / G-Labs Photo Studio workflows.
 */
export function isPhysicalAffiliateType(value) {
  const normalized = String(value || DEFAULT_PRODUCT_TYPE).trim().toLowerCase();
  return !normalized || normalized === DEFAULT_PRODUCT_TYPE;
}

/**
 * Parses and validates JSON object metadata fields (product_meta_json / asset_kit_json).
 */
export function normalizeProductJsonObject(value, fieldName = 'metadata') {
  if (value === undefined) return undefined;
  if (value === null || value === '') return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        const err = new Error(`${fieldName} harus berupa objek JSON.`);
        err.code = 'INVALID_PRODUCT_JSON';
        err.status = 400;
        throw err;
      }
      return parsed;
    } catch (parseErr) {
      if (parseErr.code === 'INVALID_PRODUCT_JSON') throw parseErr;
      const err = new Error(`${fieldName} bukan JSON valid: ${parseErr.message}`);
      err.code = 'INVALID_PRODUCT_JSON';
      err.status = 400;
      throw err;
    }
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return value;
  }
  const err = new Error(`${fieldName} harus berupa objek JSON.`);
  err.code = 'INVALID_PRODUCT_JSON';
  err.status = 400;
  throw err;
}

/**
 * Cross-division guard when adding or updating a catalog product:
 * - Non-physical_affiliate ('digital_product' | 'b2b_catalog') NEVER enters G-Labs AI Studio Foto,
 *   never auto-queues clean photo generation, and does not require an affiliate_link.
 */
export function resolveProductPipelineFlags({
  productType = DEFAULT_PRODUCT_TYPE,
  rawPhotoRelPath = null,
  requestedAutoEnrichCleanPhoto = false
} = {}) {
  const normalizedType = normalizeProductType(productType);
  const isAffiliate = isPhysicalAffiliateType(normalizedType);
  const autoEnrichCleanPhoto = isAffiliate
    ? Boolean(rawPhotoRelPath && requestedAutoEnrichCleanPhoto === true)
    : false;

  return {
    productType: normalizedType,
    isAffiliate,
    autoEnrichCleanPhoto,
    photoStatus: autoEnrichCleanPhoto ? 'pending' : 'approved',
    skipRadarCheck: !isAffiliate,
    skipGlabsStudioFoto: !isAffiliate
  };
}
