/**
 * Static Image Projects Repository
 * Tenant-scoped PostgreSQL CRUD for static_projects.
 */

import crypto from 'crypto';
import { pgQuery } from './db-pg.js';

function parseJson(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function hydrateStaticRow(row) {
  if (!row) return null;
  return {
    ...row,
    payload_json: parseJson(row.payload_json, {})
  };
}

export async function listStaticProjects(
  tenantId,
  { brandId = null, productId = null, approvalStatus = null, purpose = null, allowedBrandIds = null, limit = 30, offset = 0 } = {}
) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const conditions = ['s.tenant_id = $1'];
  const params = [tenantId];
  let idx = 2;

  if (brandId && brandId !== 'all') {
    conditions.push(`s.brand_id = $${idx++}`);
    params.push(brandId);
  }
  if (productId) {
    conditions.push(`s.product_id = $${idx++}`);
    params.push(productId);
  }
  if (approvalStatus && approvalStatus !== 'all') {
    conditions.push(`s.approval_status = $${idx++}`);
    params.push(approvalStatus);
  }
  if (purpose && purpose !== 'all') {
    conditions.push(`s.purpose = $${idx++}`);
    params.push(purpose);
  }
  if (Array.isArray(allowedBrandIds)) {
    if (allowedBrandIds.length === 0) return { items: [], total: 0 };
    conditions.push(`s.brand_id = ANY($${idx++}::text[])`);
    params.push(allowedBrandIds);
  }

  const whereSql = conditions.join(' AND ');
  const countRes = await pgQuery(
    `SELECT COUNT(*)::int AS total FROM static_projects s WHERE ${whereSql}`,
    params
  );

  const listRes = await pgQuery(
    `SELECT s.*, ci.label AS identity_label, ci.identity_key, ci.logo_url AS identity_logo_url,
            bp.brand_name, p.product_name, p.product_type
     FROM static_projects s
     LEFT JOIN carousel_identities ci ON ci.id = s.carousel_identity_id AND ci.tenant_id = s.tenant_id
     LEFT JOIN brand_profiles bp ON bp.id = s.brand_id AND bp.tenant_id = s.tenant_id
     LEFT JOIN product_extractions p ON p.id = s.product_id AND p.tenant_id = s.tenant_id
     WHERE ${whereSql}
     ORDER BY s.created_at DESC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, safeLimit, safeOffset]
  );

  return {
    total: countRes.rows[0]?.total || 0,
    items: listRes.rows.map(hydrateStaticRow)
  };
}

export async function getStaticProjectById(tenantId, idOrContentFlowId) {
  if (!idOrContentFlowId) return null;
  const cleanId = String(idOrContentFlowId).trim();
  const res = await pgQuery(
    `SELECT s.*, ci.label AS identity_label, ci.identity_key, ci.logo_url AS identity_logo_url,
            bp.brand_name, p.product_name, p.product_type
     FROM static_projects s
     LEFT JOIN carousel_identities ci ON ci.id = s.carousel_identity_id AND ci.tenant_id = s.tenant_id
     LEFT JOIN brand_profiles bp ON bp.id = s.brand_id AND bp.tenant_id = s.tenant_id
     LEFT JOIN product_extractions p ON p.id = s.product_id AND p.tenant_id = s.tenant_id
     WHERE s.tenant_id = $1 AND (s.id = $2 OR s.content_flow_id = $2)
     LIMIT 1`,
    [tenantId, cleanId]
  );
  return hydrateStaticRow(res.rows[0] || null);
}

export async function createStaticProject(tenantId, data = {}) {
  const id = data.id || `stc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const res = await pgQuery(`
    INSERT INTO static_projects (
      id, tenant_id, brand_id, product_id, carousel_identity_id,
      layout_template_key, aspect_ratio, angle_tag, purpose,
      title, payload_json, caption, media_url, content_flow_id,
      render_status, approval_status, created_by
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9,
      $10, $11::jsonb, $12, $13, $14,
      $15, $16, $17
    )
    RETURNING *
  `, [
    id,
    tenantId,
    data.brand_id,
    data.product_id || null,
    data.carousel_identity_id || null,
    data.layout_template_key,
    data.aspect_ratio || '4:5',
    data.angle_tag || null,
    data.purpose || 'paid_ad',
    data.title,
    JSON.stringify(data.payload_json || {}),
    data.caption || null,
    data.media_url || null,
    data.content_flow_id || null,
    data.render_status || 'rendered',
    data.approval_status || 'pending_approval',
    data.created_by || 'operator'
  ]);

  return hydrateStaticRow(res.rows[0]);
}

export async function approveOrRejectStaticProject(
  tenantId,
  idOrContentFlowId,
  { action, actor = 'operator', reason = '' } = {}
) {
  const normalizedAction = String(action || '').trim().toLowerCase();
  if (!['approve', 'reject'].includes(normalizedAction)) {
    const err = new Error('action wajib berupa "approve" atau "reject".');
    err.code = 'STATIC_APPROVAL_ACTION_INVALID';
    err.status = 400;
    throw err;
  }

  const existing = await getStaticProjectById(tenantId, idOrContentFlowId);
  if (!existing) {
    const err = new Error(`Static project "${idOrContentFlowId}" tidak ditemukan di tenant ini.`);
    err.code = 'STATIC_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  const nextStatus = normalizedAction === 'approve' ? 'approved' : 'rejected';
  const rejectionReason = normalizedAction === 'reject'
    ? (String(reason || '').trim() || 'Ditolak saat review operator')
    : null;

  const res = await pgQuery(`
    UPDATE static_projects
    SET approval_status = $1,
        approved_by = $2,
        approved_at = CURRENT_TIMESTAMP,
        rejection_reason = $3,
        updated_at = CURRENT_TIMESTAMP
    WHERE tenant_id = $4 AND id = $5
    RETURNING *
  `, [nextStatus, actor, rejectionReason, tenantId, existing.id]);

  if (existing.content_flow_id) {
    const nextPipelineStatus = nextStatus === 'approved' ? 'Approved Ready' : 'Rejected';
    await pgQuery(
      `UPDATE content_flow_items SET pipeline_status = $1 WHERE tenant_id = $2 AND id = $3`,
      [nextPipelineStatus, tenantId, existing.content_flow_id]
    ).catch(() => {});
  }

  return hydrateStaticRow(res.rows[0]);
}
