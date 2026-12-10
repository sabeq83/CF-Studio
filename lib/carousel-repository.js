/**
 * Carousel Repository Module
 * Tenant-scoped PostgreSQL CRUD for carousel_identities and carousel_projects.
 */

import crypto from 'crypto';
import { pgQuery } from './db-pg.js';
import { DEFAULT_CAROUSEL_LAYOUT_KEY, DEFAULT_CAROUSEL_PALETTE } from './carousel-defaults.js';
import { validatePaletteWcagAA } from './carousel-guard.js';

function parseJson(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function hydrateIdentityRow(row) {
  if (!row) return null;
  const config = parseJson(row.config_json, {});
  const palette = {
    ...DEFAULT_CAROUSEL_PALETTE,
    ...(config.palette && typeof config.palette === 'object' ? config.palette : {})
  };
  return {
    ...row,
    config_json: {
      ...config,
      palette,
      forbidden_phrases: Array.isArray(config.forbidden_phrases) ? config.forbidden_phrases : [],
      ...(config.no_price_in_ads !== undefined ? { no_price_in_ads: Boolean(config.no_price_in_ads) } : {}),
      ...(config.default_vo && typeof config.default_vo === 'object' ? { default_vo: config.default_vo } : {}),
      ...(config.safe_zone_profile !== undefined && config.safe_zone_profile !== null ? { safe_zone_profile: config.safe_zone_profile } : {})
    },
    wcag_audit: validatePaletteWcagAA(palette)
  };
}

function hydrateProjectRow(row) {
  if (!row) return null;
  return {
    ...row,
    slides_json: parseJson(row.slides_json, []),
    captions_json: parseJson(row.captions_json, {}),
    media_urls_json: parseJson(row.media_urls_json, [])
  };
}

export async function listCarouselIdentities(
  tenantId,
  { brandId = null, allowedBrandIds = null, includeArchived = false } = {}
) {
  const conditions = ['tenant_id = $1'];
  const params = [tenantId];
  let idx = 2;

  if (!includeArchived) {
    conditions.push(`status = 'active'`);
  }
  if (brandId) {
    conditions.push(`brand_id = $${idx++}`);
    params.push(brandId);
  }
  if (Array.isArray(allowedBrandIds)) {
    if (allowedBrandIds.length === 0) return [];
    conditions.push(`brand_id = ANY($${idx++}::text[])`);
    params.push(allowedBrandIds);
  }

  const res = await pgQuery(
    `SELECT * FROM carousel_identities WHERE ${conditions.join(' AND ')} ORDER BY updated_at DESC, label ASC`,
    params
  );
  return res.rows.map(hydrateIdentityRow);
}

export async function getCarouselIdentity(tenantId, idOrKey) {
  if (!idOrKey) return null;
  const res = await pgQuery(
    `SELECT * FROM carousel_identities WHERE tenant_id = $1 AND (id = $2 OR identity_key = $2) LIMIT 1`,
    [tenantId, String(idOrKey).trim()]
  );
  return hydrateIdentityRow(res.rows[0] || null);
}

export async function getDefaultCarouselIdentityForBrand(tenantId, brandId) {
  const res = await pgQuery(
    `SELECT * FROM carousel_identities WHERE tenant_id = $1 AND brand_id = $2 AND status = 'active' ORDER BY updated_at DESC LIMIT 1`,
    [tenantId, String(brandId).trim()]
  );
  return hydrateIdentityRow(res.rows[0] || null);
}

export async function upsertCarouselIdentity(tenantId, input = {}, { actor = 'system' } = {}) {
  const brandId = String(input.brand_id || '').trim();
  const identityKey = String(input.identity_key || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
  const label = String(input.label || '').trim();
  const logoUrl = input.logo_url !== undefined ? String(input.logo_url || '').trim() : null;
  const defaultLayoutKey = String(input.default_layout_key || DEFAULT_CAROUSEL_LAYOUT_KEY).trim();
  const status = ['active', 'archived'].includes(String(input.status || 'active')) ? String(input.status || 'active') : 'active';

  if (!brandId) {
    const err = new Error('brand_id wajib diisi.');
    err.code = 'CAROUSEL_BRAND_REQUIRED';
    err.status = 400;
    throw err;
  }
  if (!identityKey) {
    const err = new Error('identity_key wajib diisi (huruf kecil, angka, underscore, atau strip).');
    err.code = 'CAROUSEL_IDENTITY_KEY_REQUIRED';
    err.status = 400;
    throw err;
  }
  if (!label) {
    const err = new Error('label wajib diisi.');
    err.code = 'CAROUSEL_LABEL_REQUIRED';
    err.status = 400;
    throw err;
  }

  const rawConfig = input.config_json && typeof input.config_json === 'object' ? input.config_json : {};
  const mergedPalette = {
    ...DEFAULT_CAROUSEL_PALETTE,
    ...(rawConfig.palette && typeof rawConfig.palette === 'object' ? rawConfig.palette : {}),
    ...(input.palette && typeof input.palette === 'object' ? input.palette : {})
  };

  const wcagAudit = validatePaletteWcagAA(mergedPalette);
  if (!wcagAudit.passed) {
    const failedSummary = wcagAudit.failures
      .map(f => `${f.label} (${f.fg} di ${f.bg} = ${f.ratio}:1 < 4.5:1)`)
      .join('; ');
    const err = new Error(`Palet warna tidak lulus WCAG AA (>= 4.5:1): ${failedSummary}`);
    err.code = 'WCAG_CONTRAST_FAILED';
    err.status = 422;
    err.wcag_audit = wcagAudit;
    throw err;
  }

  const forbiddenPhrases = Array.isArray(input.forbidden_phrases)
    ? input.forbidden_phrases
    : (Array.isArray(rawConfig.forbidden_phrases) ? rawConfig.forbidden_phrases : []);

  const noPriceInAds = input.no_price_in_ads !== undefined
    ? Boolean(input.no_price_in_ads)
    : (rawConfig.no_price_in_ads !== undefined ? Boolean(rawConfig.no_price_in_ads) : undefined);

  const defaultVo = input.default_vo && typeof input.default_vo === 'object'
    ? input.default_vo
    : (rawConfig.default_vo && typeof rawConfig.default_vo === 'object' ? rawConfig.default_vo : undefined);

  const safeZoneProfile = input.safe_zone_profile !== undefined
    ? input.safe_zone_profile
    : (rawConfig.safe_zone_profile !== undefined ? rawConfig.safe_zone_profile : undefined);

  const configJson = {
    ...rawConfig,
    brand_name: rawConfig.brand_name || label,
    tagline: input.tagline !== undefined ? String(input.tagline || '').trim() : (rawConfig.tagline || ''),
    entity: input.entity !== undefined ? String(input.entity || '').trim() : (rawConfig.entity || ''),
    location: input.location !== undefined ? String(input.location || '').trim() : (rawConfig.location || ''),
    default_cta_title: input.default_cta_title !== undefined
      ? String(input.default_cta_title || '').trim()
      : (rawConfig.default_cta_title || 'Konsultasi Gratis via WA di Bio'),
    default_cta_sub: input.default_cta_sub !== undefined
      ? String(input.default_cta_sub || '').trim()
      : (rawConfig.default_cta_sub || ''),
    logo_tile_mode: rawConfig.logo_tile_mode || 'white_emblem_tile',
    ribbon_colors: Array.isArray(rawConfig.ribbon_colors) && rawConfig.ribbon_colors.length === 3
      ? rawConfig.ribbon_colors
      : [mergedPalette.stripe_1 || mergedPalette.dark_accent, mergedPalette.stripe_2 || mergedPalette.dark_accent_2, mergedPalette.stripe_3 || mergedPalette.dark_bg],
    palette: mergedPalette,
    forbidden_phrases: Array.from(new Set(forbiddenPhrases.map(p => String(p || '').trim()).filter(Boolean))),
    ...(noPriceInAds !== undefined ? { no_price_in_ads: noPriceInAds } : {}),
    ...(defaultVo !== undefined ? { default_vo: defaultVo } : {}),
    ...(safeZoneProfile !== undefined && safeZoneProfile !== null && safeZoneProfile !== '' ? { safe_zone_profile: safeZoneProfile } : {})
  };

  const id = input.id
    ? String(input.id).trim()
    : `ci_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const res = await pgQuery(`
    INSERT INTO carousel_identities (
      id, tenant_id, brand_id, identity_key, label, logo_url,
      default_layout_key, config_json, status, version, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8::jsonb, $9, 1, $10
    )
    ON CONFLICT (tenant_id, identity_key) DO UPDATE SET
      brand_id = EXCLUDED.brand_id,
      label = EXCLUDED.label,
      logo_url = COALESCE(EXCLUDED.logo_url, carousel_identities.logo_url),
      default_layout_key = EXCLUDED.default_layout_key,
      config_json = EXCLUDED.config_json,
      status = EXCLUDED.status,
      version = carousel_identities.version + 1,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `, [
    id,
    tenantId,
    brandId,
    identityKey,
    label,
    logoUrl,
    defaultLayoutKey,
    JSON.stringify(configJson),
    status,
    actor
  ]);

  return hydrateIdentityRow(res.rows[0]);
}

export async function listCarouselProjects(
  tenantId,
  { brandId = null, approvalStatus = null, allowedBrandIds = null, limit = 30, offset = 0 } = {}
) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 30, 1), 100);
  const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);

  const conditions = ['p.tenant_id = $1'];
  const params = [tenantId];
  let idx = 2;

  if (brandId && brandId !== 'all') {
    conditions.push(`p.brand_id = $${idx++}`);
    params.push(brandId);
  }
  if (approvalStatus && approvalStatus !== 'all') {
    conditions.push(`p.approval_status = $${idx++}`);
    params.push(approvalStatus);
  }
  if (Array.isArray(allowedBrandIds)) {
    if (allowedBrandIds.length === 0) return { items: [], total: 0 };
    conditions.push(`p.brand_id = ANY($${idx++}::text[])`);
    params.push(allowedBrandIds);
  }

  const whereSql = conditions.join(' AND ');
  const countRes = await pgQuery(`SELECT COUNT(*)::int AS total FROM carousel_projects p WHERE ${whereSql}`, params);
  const rowsRes = await pgQuery(`
    SELECT
      p.*,
      ci.identity_key,
      ci.label AS identity_label,
      ci.logo_url AS identity_logo_url,
      bp.brand_name
    FROM carousel_projects p
    LEFT JOIN carousel_identities ci ON ci.id = p.carousel_identity_id AND ci.tenant_id = p.tenant_id
    LEFT JOIN brand_profiles bp ON bp.id = p.brand_id AND bp.tenant_id = p.tenant_id
    WHERE ${whereSql}
    ORDER BY p.created_at DESC
    LIMIT $${idx++} OFFSET $${idx++}
  `, [...params, safeLimit, safeOffset]);

  return {
    total: countRes.rows[0]?.total || 0,
    items: rowsRes.rows.map(hydrateProjectRow)
  };
}

export async function getCarouselProjectById(tenantId, projectId) {
  if (!projectId) return null;
  const res = await pgQuery(`
    SELECT
      p.*,
      ci.identity_key,
      ci.label AS identity_label,
      ci.logo_url AS identity_logo_url,
      bp.brand_name
    FROM carousel_projects p
    LEFT JOIN carousel_identities ci ON ci.id = p.carousel_identity_id AND ci.tenant_id = p.tenant_id
    LEFT JOIN brand_profiles bp ON bp.id = p.brand_id AND bp.tenant_id = p.tenant_id
    WHERE p.tenant_id = $1 AND (p.id = $2 OR p.content_flow_id = $2)
    LIMIT 1
  `, [tenantId, String(projectId).trim()]);
  return hydrateProjectRow(res.rows[0] || null);
}

export async function createCarouselProject(tenantId, record) {
  const res = await pgQuery(`
    INSERT INTO carousel_projects (
      id, tenant_id, brand_id, carousel_identity_id, layout_template_key,
      title, slides_json, captions_json, media_urls_json, contact_sheet_url,
      content_flow_id, render_status, approval_status, created_by
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7::jsonb, $8::jsonb, $9::jsonb, $10,
      $11, $12, $13, $14
    )
    RETURNING *
  `, [
    record.id,
    tenantId,
    record.brand_id,
    record.carousel_identity_id || null,
    record.layout_template_key,
    record.title,
    JSON.stringify(record.slides_json || []),
    JSON.stringify(record.captions_json || {}),
    JSON.stringify(record.media_urls_json || []),
    record.contact_sheet_url || null,
    record.content_flow_id || null,
    record.render_status || 'rendered',
    record.approval_status || 'pending_approval',
    record.created_by || 'system'
  ]);
  return hydrateProjectRow(res.rows[0]);
}

export async function approveOrRejectCarouselProject(tenantId, projectId, { action, actor = 'operator', reason = '' }) {
  const cleanAction = String(action || '').trim().toLowerCase();
  if (!['approve', 'reject'].includes(cleanAction)) {
    const err = new Error('action wajib bernilai "approve" atau "reject".');
    err.code = 'INVALID_APPROVAL_ACTION';
    err.status = 400;
    throw err;
  }

  const nextStatus = cleanAction === 'approve' ? 'approved' : 'rejected';
  const cleanReason = cleanAction === 'reject' ? String(reason || '').trim() : null;
  if (cleanAction === 'reject' && !cleanReason) {
    const err = new Error('Alasan penolakan (reason) wajib diisi saat menolak draf carousel.');
    err.code = 'REJECTION_REASON_REQUIRED';
    err.status = 400;
    throw err;
  }

  const res = await pgQuery(`
    UPDATE carousel_projects
    SET
      approval_status = $1,
      approved_by = $2,
      approved_at = CURRENT_TIMESTAMP,
      rejection_reason = $3,
      updated_at = CURRENT_TIMESTAMP
    WHERE tenant_id = $4 AND (id = $5 OR content_flow_id = $5)
    RETURNING *
  `, [nextStatus, actor, cleanReason, tenantId, String(projectId).trim()]);

  if (res.rowCount === 0) {
    const err = new Error(`Carousel "${projectId}" tidak ditemukan.`);
    err.code = 'CAROUSEL_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  const updated = hydrateProjectRow(res.rows[0]);

  if (updated.content_flow_id) {
    try {
      const pipelineStatus = nextStatus === 'approved' ? 'Completed' : 'Rejected';
      await pgQuery(`
        UPDATE content_flow_items
        SET
          pipeline_status = $1,
          social_media_package_json = COALESCE(social_media_package_json, '{}'::jsonb) || jsonb_build_object(
            'approval_status', $2::text,
            'approved_by', $3::text,
            'rejection_reason', $4::text
          ),
          updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = $5 AND (id = $6 OR video_id = $7)
      `, [pipelineStatus, nextStatus, actor, cleanReason || '', tenantId, updated.content_flow_id, updated.id]);
    } catch (syncErr) {
      console.warn('[Carousel Repository] Gagal update ContentFlow approval state:', syncErr.message);
    }
  }

  return updated;
}
