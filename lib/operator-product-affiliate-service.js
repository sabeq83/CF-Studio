import { pgQuery } from './db-pg.js';
import { getBrandProduct, upsertBrandProduct } from './brand-product-repository.js';
import { assertAllowedBrand } from './operator-auth.js';

function createAffiliateLinkError(message, code, status, extra = {}) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  Object.assign(err, extra);
  return err;
}

function normalizeHttpUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /\s/.test(trimmed)) {
    throw createAffiliateLinkError(
      'affiliate_link wajib berupa URL http:// atau https:// yang valid tanpa spasi.',
      'INVALID_AFFILIATE_LINK',
      400
    );
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw createAffiliateLinkError(
      'affiliate_link wajib berupa URL http:// atau https:// yang valid.',
      'INVALID_AFFILIATE_LINK',
      400
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw createAffiliateLinkError(
      'affiliate_link wajib memakai protokol http:// atau https://.',
      'INVALID_AFFILIATE_LINK',
      400
    );
  }
  return trimmed;
}

function isBrandLinkActive(row) {
  return Boolean(row) && ![false, 0, '0'].includes(row.is_active);
}

/**
 * Mengisi atau memperbarui affiliate_link produk per brand dari jalur operator sempit.
 * Hanya menyentuh brand_products dan (opsional) product_extractions.affiliate_link bila masih kosong.
 */
export async function setOperatorProductAffiliateLink({ identity, body, deps = {} }) {
  if (!identity?.tenantId) {
    throw createAffiliateLinkError('Tenant operator tidak tersedia.', 'OPERATOR_UNAUTHORIZED', 401);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createAffiliateLinkError('Body permintaan tidak valid.', 'INVALID_REQUEST', 400);
  }

  const productId = String(body.product_id || '').trim();
  const brandId = String(body.brand_id || '').trim();
  if (!productId) {
    throw createAffiliateLinkError('Parameter product_id wajib diisi.', 'INVALID_REQUEST', 400);
  }
  if (!brandId) {
    throw createAffiliateLinkError('Parameter brand_id wajib diisi.', 'INVALID_REQUEST', 400);
  }

  const affiliateLink = normalizeHttpUrl(body.affiliate_link);
  const rawTrackingCode = body.tracking_code === undefined || body.tracking_code === null
    ? ''
    : String(body.tracking_code).trim();
  const trackingCode = rawTrackingCode ? rawTrackingCode.slice(0, 100) : null;
  const replaceExisting = body.replace_existing === true;
  const syncGlobalIfEmpty = body.sync_global_if_empty === undefined ? true : Boolean(body.sync_global_if_empty);

  assertAllowedBrand(identity, brandId, { requireBrandWhenRestricted: true });

  const queryFn = deps.pgQuery || pgQuery;
  const getBrandProductFn = deps.getBrandProduct || getBrandProduct;
  const upsertBrandProductFn = deps.upsertBrandProduct || upsertBrandProduct;

  const brandRes = await queryFn(
    'SELECT id, brand_name FROM brand_profiles WHERE id = $1 AND tenant_id = $2 LIMIT 1',
    [brandId, identity.tenantId]
  );
  if (brandRes.rowCount === 0) {
    throw createAffiliateLinkError(
      `Brand profile "${brandId}" tidak ditemukan di tenant aktif.`,
      'BRAND_NOT_FOUND',
      404
    );
  }

  const productRes = await queryFn(
    'SELECT id, product_name, affiliate_link FROM product_extractions WHERE id = $1 AND tenant_id = $2 LIMIT 1',
    [productId, identity.tenantId]
  );
  if (productRes.rowCount === 0) {
    throw createAffiliateLinkError(
      `Produk "${productId}" tidak ditemukan di tenant aktif.`,
      'PRODUCT_NOT_FOUND',
      404
    );
  }

  const productRow = productRes.rows[0];
  const existing = await getBrandProductFn({ brandProfileId: brandId, productId });
  const existingActive = isBrandLinkActive(existing);
  const currentLink = String(existing?.affiliate_link || '').trim();
  const currentTracking = existing?.tracking_code ? String(existing.tracking_code).trim() : null;

  if (existingActive && currentLink && currentLink !== affiliateLink && !replaceExisting) {
    throw createAffiliateLinkError(
      'Produk ini sudah punya link berbeda untuk brand tersebut. Kirim ulang dengan replace_existing=true hanya bila pengguna ingin menggantinya.',
      'BRAND_LINK_EXISTS',
      409,
      { brand_link: existing }
    );
  }

  const needsBrandWrite = !(
    existingActive
    && currentLink === affiliateLink
    && (!trackingCode || trackingCode === currentTracking)
  );

  if (needsBrandWrite) {
    await upsertBrandProductFn({
      brandProfileId: brandId,
      productId,
      affiliateLink,
      trackingCode
    });
  }

  const verifiedLink = await getBrandProductFn({ brandProfileId: brandId, productId });
  if (!isBrandLinkActive(verifiedLink) || String(verifiedLink.affiliate_link || '').trim() !== affiliateLink) {
    throw createAffiliateLinkError(
      'Link sudah dikirim, tetapi tidak terbaca sesuai pada pemeriksaan ulang.',
      'BRAND_LINK_NOT_VERIFIED',
      500,
      { brand_link: verifiedLink || null }
    );
  }

  let globalSynced = false;
  let globalAffiliateLink = productRow.affiliate_link ? String(productRow.affiliate_link).trim() : null;
  if (syncGlobalIfEmpty && !globalAffiliateLink) {
    const syncRes = await queryFn(
      `UPDATE product_extractions
       SET affiliate_link = $1, updated_at = NOW()
       WHERE id = $2 AND tenant_id = $3
         AND COALESCE(TRIM(affiliate_link), '') = ''
       RETURNING affiliate_link`,
      [affiliateLink, productId, identity.tenantId]
    );
    if (syncRes.rowCount > 0) {
      globalSynced = true;
      globalAffiliateLink = syncRes.rows[0].affiliate_link;
    }
  }

  return {
    success: true,
    verified: true,
    changed: needsBrandWrite,
    global_synced: globalSynced,
    brand_id: brandId,
    product_id: productId,
    brand_link: verifiedLink,
    global_affiliate_link: globalAffiliateLink
  };
}
