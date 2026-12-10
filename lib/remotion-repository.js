/**
 * Remotion Projects Repository
 * Tenant-scoped PostgreSQL CRUD + atomic FIFO queue claim (concurrency: 1).
 */

import crypto from 'crypto';
import { pgQuery, withPgTransaction } from './db-pg.js';

function parseJson(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function hydrateRemotionRow(row) {
  if (!row) return null;
  return {
    ...row,
    aspect_ratios_json: parseJson(row.aspect_ratios_json, ['9:16', '4:5']),
    storyboard_json: parseJson(row.storyboard_json, {}),
    vo_config_json: parseJson(row.vo_config_json, {}),
    output_urls_json: parseJson(row.output_urls_json, {}),
    content_flow_ids_json: parseJson(row.content_flow_ids_json, {})
  };
}

export async function listRemotionProjects(
  tenantId,
  { brandId = null, productId = null, renderStatus = null, approvalStatus = null, allowedBrandIds = null, limit = 30, offset = 0 } = {}
) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const conditions = ['r.tenant_id = $1'];
  const params = [tenantId];
  let idx = 2;

  if (brandId && brandId !== 'all') {
    conditions.push(`r.brand_id = $${idx++}`);
    params.push(brandId);
  }
  if (productId) {
    conditions.push(`r.product_id = $${idx++}`);
    params.push(productId);
  }
  if (renderStatus && renderStatus !== 'all') {
    conditions.push(`r.render_status = $${idx++}`);
    params.push(renderStatus);
  }
  if (approvalStatus && approvalStatus !== 'all') {
    conditions.push(`r.approval_status = $${idx++}`);
    params.push(approvalStatus);
  }
  if (Array.isArray(allowedBrandIds)) {
    if (allowedBrandIds.length === 0) return { total: 0, items: [] };
    conditions.push(`r.brand_id = ANY($${idx++}::text[])`);
    params.push(allowedBrandIds);
  }

  const whereSql = conditions.join(' AND ');
  const countRes = await pgQuery(`SELECT COUNT(*)::int AS total FROM remotion_projects r WHERE ${whereSql}`, params);
  const rowsRes = await pgQuery(
    `SELECT r.*, ci.label AS identity_label, ci.identity_key, ci.logo_url AS identity_logo_url,
            bp.brand_name, p.product_name, p.product_type
     FROM remotion_projects r
     LEFT JOIN carousel_identities ci ON ci.id = r.carousel_identity_id AND ci.tenant_id = r.tenant_id
     LEFT JOIN brand_profiles bp ON bp.id = r.brand_id AND bp.tenant_id = r.tenant_id
     LEFT JOIN product_extractions p ON p.id = r.product_id AND p.tenant_id = r.tenant_id
     WHERE ${whereSql}
     ORDER BY r.created_at DESC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, safeLimit, safeOffset]
  );

  return {
    total: countRes.rows[0]?.total || 0,
    items: rowsRes.rows.map(hydrateRemotionRow)
  };
}

export async function getRemotionProjectById(tenantId, idOrContentFlowId) {
  if (!idOrContentFlowId) return null;
  const cleanId = String(idOrContentFlowId).trim();
  const res = await pgQuery(
    `SELECT r.*, ci.label AS identity_label, ci.identity_key, ci.logo_url AS identity_logo_url,
            bp.brand_name, p.product_name, p.product_type
     FROM remotion_projects r
     LEFT JOIN carousel_identities ci ON ci.id = r.carousel_identity_id AND ci.tenant_id = r.tenant_id
     LEFT JOIN brand_profiles bp ON bp.id = r.brand_id AND bp.tenant_id = r.tenant_id
     LEFT JOIN product_extractions p ON p.id = r.product_id AND p.tenant_id = r.tenant_id
     WHERE r.tenant_id = $1 AND (
       r.id = $2
       OR EXISTS (
         SELECT 1 FROM jsonb_each_text(COALESCE(r.content_flow_ids_json, '{}'::jsonb)) kv
         WHERE kv.value = $2
       )
     )
     LIMIT 1`,
    [tenantId, cleanId]
  );
  return hydrateRemotionRow(res.rows[0] || null);
}

export async function createRemotionProject(tenantId, data = {}) {
  const id = data.id || `rem_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const res = await pgQuery(`
    INSERT INTO remotion_projects (
      id, tenant_id, brand_id, product_id, carousel_identity_id,
      composition_key, aspect_ratios_json, angle_tag, purpose, title,
      storyboard_json, vo_mode, vo_config_json,
      output_urls_json, contact_sheet_url, content_flow_ids_json,
      render_status, render_progress_pct, approval_status, created_by
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7::jsonb, $8, $9, $10,
      $11::jsonb, $12, $13::jsonb,
      $14::jsonb, $15, $16::jsonb,
      $17, $18, $19, $20
    )
    RETURNING *
  `, [
    id,
    tenantId,
    data.brand_id,
    data.product_id || null,
    data.carousel_identity_id || null,
    data.composition_key,
    JSON.stringify(data.aspect_ratios_json || ['9:16', '4:5']),
    data.angle_tag || null,
    data.purpose || 'paid_ad',
    data.title,
    JSON.stringify(data.storyboard_json || {}),
    data.vo_mode || 'draft',
    JSON.stringify(data.vo_config_json || {}),
    JSON.stringify(data.output_urls_json || {}),
    data.contact_sheet_url || null,
    JSON.stringify(data.content_flow_ids_json || {}),
    data.render_status || 'queued',
    Number(data.render_progress_pct || 0),
    data.approval_status || 'pending_approval',
    data.created_by || 'operator'
  ]);

  return hydrateRemotionRow(res.rows[0]);
}

/**
 * Atomic FIFO claim enforcing concurrency = 1 across the entire cluster.
 * Also safely reclaims stale locks older than leaseTimeoutSec.
 */
export async function claimNextQueuedRemotionProject({
  workerId = `rem_worker_${process.pid}`,
  leaseTimeoutSec = 900,
  queryFn = null
} = {}) {
  const runInClient = async (client) => {
    await client.query(`
      UPDATE remotion_projects
      SET render_status = 'failed',
          render_error = COALESCE(render_error, 'Worker render timeout / lease expired'),
          locked_at = NULL,
          locked_by = NULL,
          updated_at = CURRENT_TIMESTAMP
      WHERE render_status = 'rendering'
        AND locked_at IS NOT NULL
        AND locked_at < NOW() - ($1 || ' seconds')::interval
    `, [String(leaseTimeoutSec)]);

    // Strict concurrency: 1 guard across cluster
    const activeRes = await client.query(
      `SELECT id FROM remotion_projects WHERE render_status = 'rendering' LIMIT 1`
    );
    if ((activeRes?.rowCount || 0) > 0) {
      return null;
    }

    const nextRes = await client.query(`
      SELECT * FROM remotion_projects
      WHERE render_status = 'queued'
      ORDER BY created_at ASC, id ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `);
    const row = nextRes?.rows?.[0];
    if (!row) return null;

    const lockedRes = await client.query(`
      UPDATE remotion_projects
      SET render_status = 'rendering',
          render_progress_pct = 5,
          render_error = NULL,
          locked_at = CURRENT_TIMESTAMP,
          locked_by = $2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, [row.id, workerId]);

    return hydrateRemotionRow(lockedRes?.rows?.[0] || row);
  };

  if (typeof queryFn === 'function') {
    return runInClient({ query: queryFn });
  }
  return withPgTransaction(runInClient);
}

export async function updateRemotionProgress(projectId, pct) {
  const cleanPct = Math.min(99, Math.max(0, Math.round(Number(pct) || 0)));
  await pgQuery(
    `UPDATE remotion_projects SET render_progress_pct = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
    [projectId, cleanPct]
  ).catch(() => {});
}

export async function markRemotionRendered(
  projectId,
  { outputUrls = {}, contactSheetUrl = null, contentFlowIds = {} } = {}
) {
  const res = await pgQuery(`
    UPDATE remotion_projects
    SET render_status = 'rendered',
        render_progress_pct = 100,
        render_error = NULL,
        output_urls_json = $2::jsonb,
        contact_sheet_url = $3,
        content_flow_ids_json = $4::jsonb,
        locked_at = NULL,
        locked_by = NULL,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING *
  `, [
    projectId,
    JSON.stringify(outputUrls || {}),
    contactSheetUrl || null,
    JSON.stringify(contentFlowIds || {})
  ]);
  return hydrateRemotionRow(res.rows[0] || null);
}

export async function markRemotionFailed(projectId, errorMessage) {
  const res = await pgQuery(`
    UPDATE remotion_projects
    SET render_status = 'failed',
        render_error = $2,
        locked_at = NULL,
        locked_by = NULL,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING *
  `, [projectId, String(errorMessage || 'Remotion render failed').slice(0, 1500)]);
  return hydrateRemotionRow(res.rows[0] || null);
}

export async function approveOrRejectRemotionProject(
  tenantId,
  idOrContentFlowId,
  { action, actor = 'operator', reason = '' } = {}
) {
  const normalizedAction = String(action || '').trim().toLowerCase();
  if (!['approve', 'reject'].includes(normalizedAction)) {
    const err = new Error('action wajib berupa "approve" atau "reject".');
    err.code = 'REMOTION_APPROVAL_ACTION_INVALID';
    err.status = 400;
    throw err;
  }

  const existing = await getRemotionProjectById(tenantId, idOrContentFlowId);
  if (!existing) {
    const err = new Error(`Video Remotion "${idOrContentFlowId}" tidak ditemukan di tenant ini.`);
    err.code = 'REMOTION_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  const nextStatus = normalizedAction === 'approve' ? 'approved' : 'rejected';
  const rejectionReason = normalizedAction === 'reject'
    ? (String(reason || '').trim() || 'Ditolak saat review operator')
    : null;

  const res = await pgQuery(`
    UPDATE remotion_projects
    SET approval_status = $1,
        approved_by = $2,
        approved_at = CURRENT_TIMESTAMP,
        rejection_reason = $3,
        updated_at = CURRENT_TIMESTAMP
    WHERE tenant_id = $4 AND id = $5
    RETURNING *
  `, [nextStatus, actor, rejectionReason, tenantId, existing.id]);

  const flowIds = Object.values(existing.content_flow_ids_json || {}).filter(Boolean);
  if (flowIds.length > 0) {
    const nextPipelineStatus = nextStatus === 'approved' ? 'Approved Ready' : 'Rejected';
    await pgQuery(
      `UPDATE content_flow_items SET pipeline_status = $1 WHERE tenant_id = $2 AND id = ANY($3::text[])`,
      [nextPipelineStatus, tenantId, flowIds]
    ).catch(() => {});
  }

  return hydrateRemotionRow(res.rows[0]);
}
