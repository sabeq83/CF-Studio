/**
 * Shared Brand Mapping & Tenant Scoping Helpers for CF Performance (/performance)
 * Keeps brand-to-account resolution uniform across collector, accounts API, posts API, and health API.
 */

import { pgQuery } from './db-pg.js';

const COMMON_HANDLE_SUFFIXES = /(official|studio|channel|store|shop|id|co)$/i;

export function cleanBrandToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function stripSuffixForMatch(clean) {
  if (!clean || clean.length < 6) return clean;
  const stripped = clean.replace(COMMON_HANDLE_SUFFIXES, '');
  return stripped.length >= 4 ? stripped : clean;
}

function splitSignificantTokens(value) {
  return String(value || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(tok => tok.length >= 2 && !['id', 'co', 'official', 'studio', 'channel', 'the'].includes(tok));
}

/**
 * Resolve which tenant brand_profile matches a publishing_account.
 * Returns { brandId: string|null, brandName: string|null, matchScore: number }.
 */
export function resolveAccountBrand(accountOrName, brands = [], extraHint = '') {
  if (!Array.isArray(brands) || brands.length === 0) {
    return { brandId: null, brandName: null, matchScore: 0 };
  }

  const candidates = [];
  if (accountOrName && typeof accountOrName === 'object') {
    if (accountOrName.brandId || accountOrName.brand_id) {
      const directId = accountOrName.brandId || accountOrName.brand_id;
      const found = brands.find(b => b.id === directId);
      if (found) {
        return { brandId: found.id, brandName: found.brand_name, matchScore: 100 };
      }
    }
    if (accountOrName.contentAccountName) candidates.push(String(accountOrName.contentAccountName));
    if (accountOrName.display_name) candidates.push(String(accountOrName.display_name));
    if (accountOrName.displayName) candidates.push(String(accountOrName.displayName));
  } else if (accountOrName) {
    candidates.push(String(accountOrName));
  }
  if (extraHint) candidates.push(String(extraHint));

  let best = { brandId: null, brandName: null, matchScore: 0 };

  for (const rawCandidate of candidates) {
    const clean = cleanBrandToken(rawCandidate);
    if (clean.length < 3) continue;
    const cCore = stripSuffixForMatch(clean);
    const cTokens = splitSignificantTokens(rawCandidate);

    for (const brand of brands) {
      const bClean = cleanBrandToken(brand.brand_name);
      if (bClean.length < 3) continue;
      const bCore = stripSuffixForMatch(bClean);
      const bTokens = splitSignificantTokens(brand.brand_name);

      let score = 0;
      if (clean === bClean) {
        score = 100;
      } else if (cCore.length >= 4 && bCore.length >= 4 && cCore === bCore) {
        score = 92;
      } else if (bTokens.length > 0 && bTokens.every(bt => cTokens.includes(bt))) {
        score = 86 + Math.min(bCore.length, 10);
      } else if (bClean.length >= 4 && clean.includes(bClean)) {
        score = 80 + Math.min(bClean.length, 10);
      } else if (bCore.length >= 4 && cCore.includes(bCore)) {
        score = 75 + Math.min(bCore.length, 10);
      } else if (cCore.length >= 5 && bCore.includes(cCore)) {
        score = 66 + Math.min(cCore.length, 8);
      }

      if (score > best.matchScore) {
        best = { brandId: brand.id, brandName: brand.brand_name, matchScore: score };
      }
    }
  }

  return best.matchScore >= 65 ? best : { brandId: null, brandName: null, matchScore: 0 };
}

/**
 * Fetch brand_profiles belonging to active tenant, filtered by user RBAC brand assignments if non-admin.
 */
export async function getTenantScopedBrands(tenantId, user = null) {
  const res = await pgQuery(
    `SELECT id, brand_name FROM brand_profiles WHERE tenant_id = $1 ORDER BY brand_name ASC`,
    [tenantId]
  );
  const allBrands = res.rows || [];

  if (!user || user.role === 'admin' || user.role === 'superadmin') {
    return allBrands;
  }

  const assignedIds = new Set(Array.isArray(user.assignedBrandIds) ? user.assignedBrandIds : []);
  const assignedNames = new Set(
    (Array.isArray(user.assignedBrandNames) ? user.assignedBrandNames : [])
      .map(n => String(n).trim().toLowerCase())
  );

  return allBrands.filter(b =>
    assignedIds.has(b.id) || assignedNames.has(String(b.brand_name || '').trim().toLowerCase())
  );
}

/**
 * Query active publishing_accounts for a tenant and map them to tenant brands.
 */
export async function getTenantMappedAccounts({
  tenantId,
  brands = null,
  brandId = null,
  platform = null,
  accountId = null,
  onlyMapped = true,
  includeTokenCiphertext = false
} = {}) {
  const scopedBrands = Array.isArray(brands) ? brands : await getTenantScopedBrands(tenantId, null);

  let sql = `
    SELECT pa.id, pa.tenant_id, pa.platform, pa.display_name, pa.facebook_page_id,
           pa.instagram_user_id, pa.provider, pa.provider_account_id,
           ${includeTokenCiphertext ? 'pa.token_ciphertext,' : ''}
           pa.status, pa.insights_status, pa.insights_checked_at
    FROM publishing_accounts pa
    WHERE pa.tenant_id = $1 AND pa.status = 'active'
  `;
  const params = [tenantId];

  if (accountId) {
    params.push(accountId);
    sql += ` AND pa.id = $${params.length}`;
  }
  if (platform && platform !== 'all') {
    params.push(String(platform).toLowerCase());
    sql += ` AND pa.platform = $${params.length}`;
  }

  sql += ` ORDER BY pa.platform ASC, pa.display_name ASC`;
  const acctRes = await pgQuery(sql, params);

  const mappedAccounts = [];
  const unmappedAccounts = [];

  for (const acc of acctRes.rows) {
    const rb = resolveAccountBrand(acc, scopedBrands);
    const enriched = {
      ...acc,
      brandId: rb.brandId,
      brandName: rb.brandName || 'Tanpa Brand',
      isBrandMapped: Boolean(rb.brandId)
    };

    if (brandId && brandId !== 'all') {
      if (enriched.brandId === brandId) {
        mappedAccounts.push(enriched);
      } else if (!enriched.brandId) {
        unmappedAccounts.push(enriched);
      }
    } else if (enriched.brandId) {
      mappedAccounts.push(enriched);
    } else {
      unmappedAccounts.push(enriched);
    }
  }

  return {
    brands: scopedBrands,
    accounts: onlyMapped ? mappedAccounts : [...mappedAccounts, ...unmappedAccounts],
    mappedAccounts,
    unmappedAccounts
  };
}
