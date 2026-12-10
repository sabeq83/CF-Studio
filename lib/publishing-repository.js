/**
 * Publishing Scheduler Repository Module
 * Provides tenant-aware PostgreSQL data access for publishing jobs, accounts, attempts, and control plane.
 */

import { getPgPool, pgQuery } from './db-pg.js';
import { sanitizeErrorMessage, validatePlatformMediaContract, validateProviderMediaContract, validateCarouselMediaUrls } from './publishing-contract.js';
import { sanitizeAndFormatTikTokCaption, resolveBrandTikTokCtaPolicy } from './tiktok-caption-sanitizer.js';
import crypto from 'crypto';

/**
 * Buat jobs penjadwalan publikasi per platform/target account.
 */
export async function createPublishingJobs({
  tenantId = 'default_tenant',
  userId = null,
  contentId,
  targets = [], // Array of { accountId, platform, scheduledAt, caption, mediaUrl, mediaType, publishMode }
}) {
  if (!contentId) throw new Error('contentId wajib disediakan.');
  if (!Array.isArray(targets) || targets.length === 0) throw new Error('Minimal satu target penjadwalan wajib dipilih.');

  const pool = getPgPool();
  const client = await pool.connect();
  const createdJobs = [];

  try {
    await client.query('BEGIN');

    for (const target of targets) {
      const {
        accountId,
        platform,
        publishMode = 'draft',
        mediaType = 'text_only',
        title = '',
        caption = '',
        mediaUrl = '',
        mediaUrls = [],
        mediaAlts = [],
        scheduledAt,
        approvalStatus = 'not_required',
        isAiGenerated = true
      } = target;

      // Verifikasi account ownership & status
      const accRes = await client.query(`
        SELECT id, platform, status, timezone, provider, provider_account_id FROM publishing_accounts
        WHERE id = $1 AND tenant_id = $2
      `, [accountId, tenantId]);

      if (accRes.rowCount === 0) {
        throw new Error(`Akun publishing '${accountId}' tidak ditemukan untuk tenant ini.`);
      }

      const acc = accRes.rows[0];
      if (acc.status === 'paused') {
        throw new Error(`Akun '${accountId}' sedang dijeda (paused).`);
      }

      if (platform && platform !== acc.platform) {
        throw new Error(`Platform target '${platform}' tidak cocok dengan akun '${accountId}' (${acc.platform}).`);
      }
      const targetPlatform = acc.platform;
      const targetProvider = acc.provider || 'meta';

      validateProviderMediaContract({
        provider: targetProvider,
        platform: targetPlatform,
        mediaType,
        publishMode
      });
      const normalizedMediaUrls = mediaType === 'carousel'
        ? validateCarouselMediaUrls(mediaUrls)
        : (Array.isArray(mediaUrls) ? mediaUrls.map(u => String(u || '').trim()).filter(Boolean) : []);
      const normalizedMediaAlts = Array.isArray(mediaAlts)
        ? mediaAlts.map(a => String(a || '').trim().slice(0, 500))
        : [];
      const effectiveMediaUrlSnapshot = String(mediaUrl || normalizedMediaUrls[0] || '').trim();
      const scheduledIso = new Date(scheduledAt).toISOString();
      const jobId = `pub_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const idempotencyKey = `pub_${tenantId}_${contentId}_${accountId}_${new Date(scheduledAt).getTime()}_${publishMode}`;

      // Resolve title_snapshot (Prioritas input target -> lookup content_flow_items)
      let resolvedTitle = (title || '').trim().replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 100);
      if (!resolvedTitle) {
        try {
          const titleLookup = await client.query(`
            SELECT COALESCE(NULLIF(social_media_package_json->>'title', ''), NULLIF(hook, ''), campaign_title) AS fallback_title
            FROM content_flow_items
            WHERE video_id = $1 AND tenant_id = $2
            LIMIT 1
          `, [contentId, tenantId]);
          if (titleLookup.rowCount > 0 && titleLookup.rows[0].fallback_title) {
            resolvedTitle = String(titleLookup.rows[0].fallback_title).trim().replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 100);
          }
        } catch (_) {}
      }

      const insertRes = await client.query(`
        INSERT INTO publishing_jobs (
          id, tenant_id, content_id, account_id, platform,
          publish_mode, media_type, title_snapshot, caption_snapshot, media_url_snapshot,
          media_urls_json, media_alts_json,
          scheduled_at, status, approval_status, idempotency_key, created_by, provider,
          is_ai_generated, provider_state_json
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11::jsonb, $12::jsonb,
          $13, $14, $15, $16, $17, $18, $19, $20::jsonb
        )
        ON CONFLICT (tenant_id, idempotency_key) DO UPDATE
          SET title_snapshot = COALESCE(EXCLUDED.title_snapshot, publishing_jobs.title_snapshot),
              media_urls_json = CASE WHEN jsonb_array_length(EXCLUDED.media_urls_json) > 0 THEN EXCLUDED.media_urls_json ELSE publishing_jobs.media_urls_json END,
              media_alts_json = CASE WHEN jsonb_array_length(EXCLUDED.media_alts_json) > 0 THEN EXCLUDED.media_alts_json ELSE publishing_jobs.media_alts_json END,
              updated_at = CURRENT_TIMESTAMP
        RETURNING *
      `, await (async () => {
        let finalCaption = caption;
        let providerState = {};
        if (targetPlatform === 'tiktok') {
          let resolvedDefaultCta = target.defaultCtaTiktok || '';
          let resolvedCtaMode = target.tiktokCtaMode || null;
          if (!resolvedDefaultCta && !resolvedCtaMode) {
            const brandPolicy = await resolveBrandTikTokCtaPolicy({
              tenantId,
              brandProfileId: target.brandProfileId || null,
              contentId
            });
            if (brandPolicy) {
              resolvedDefaultCta = brandPolicy.default_cta_tiktok || '';
              resolvedCtaMode = brandPolicy.tiktok_cta_mode || null;
            }
          }
          const guard = sanitizeAndFormatTikTokCaption({
            caption: finalCaption,
            defaultCtaTiktok: resolvedDefaultCta,
            tiktokCtaMode: resolvedCtaMode
          });
          finalCaption = guard.caption;
          if (guard.sanitized || guard.appendedCta) {
            console.warn(`[Publishing Repository] TikTok caption sanitizer diterapkan untuk ${contentId}/${accountId}:`, {
              sanitized: guard.sanitized,
              removedPatterns: guard.removedPatterns,
              appendedCta: guard.appendedCta
            });
            providerState = {
              caption_sanitization: {
                sanitized: guard.sanitized,
                removed_patterns: guard.removedPatterns,
                appended_cta: guard.appendedCta || null,
                tiktok_cta_mode: guard.tiktokCtaMode,
                sanitized_at: new Date().toISOString()
              }
            };
          }
        }
        return [
          jobId,
          tenantId,
          contentId,
          accountId,
          targetPlatform,
          publishMode,
          mediaType,
          resolvedTitle || null,
          finalCaption,
          effectiveMediaUrlSnapshot,
          JSON.stringify(normalizedMediaUrls),
          JSON.stringify(normalizedMediaAlts),
          scheduledIso,
          approvalStatus === 'pending_approval' ? 'scheduled' : 'scheduled',
          approvalStatus,
          idempotencyKey,
          userId,
          targetProvider,
          !!isAiGenerated,
          JSON.stringify(providerState)
        ];
      })());

      createdJobs.push(insertRes.rows[0]);
    }

    await client.query('COMMIT');
    return createdJobs;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List publishing jobs dengan pagination dan multi-filter.
 */
export async function listPublishingJobs(tenantId = 'default_tenant', filters = {}) {
  const {
    view = 'all', // 'queue', 'calendar', 'history', 'all'
    status,
    platform,
    accountId,
    brand,
    contentId,
    date, // 'YYYY-MM-DD' (WIB) atau 'all'
    startDate,
    endDate,
    search,
    includeSummary = false,
    limit = 50,
    offset = 0
  } = filters;

  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500);
  const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
  const normalizedDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
    ? date.trim()
    : null;
  const scheduledWibDateExpr = `(j.scheduled_at AT TIME ZONE 'Asia/Jakarta')::date`;
  const publishedWibDateExpr = `(COALESCE(j.published_at, j.verified_at, j.updated_at, j.scheduled_at) AT TIME ZONE 'Asia/Jakarta')::date`;

  const baseConditions = ['j.tenant_id = $1'];
  const params = [tenantId];
  let paramIdx = 2;

  if (accountId && accountId !== 'all') {
    baseConditions.push(`j.account_id = $${paramIdx++}`);
    params.push(accountId);
  }

  if (brand && brand !== 'all') {
    const cleanBrand = brand.trim();
    const cleanToken = cleanBrand.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanToken) {
      baseConditions.push(`(
        LOWER(TRIM(COALESCE(c.account_name, ''))) = LOWER(TRIM($${paramIdx}))
        OR LOWER(TRIM(COALESCE(bp.brand_name, ''))) = LOWER(TRIM($${paramIdx}))
        OR LOWER(TRIM(COALESCE(c.brand_profile_id, ''))) = LOWER(TRIM($${paramIdx}))
        OR LOWER(TRIM(COALESCE(pc.brand_profile_id, ''))) = LOWER(TRIM($${paramIdx}))
        OR LOWER(TRIM(COALESCE(a.display_name, ''))) = LOWER(TRIM($${paramIdx}))
        OR REGEXP_REPLACE(LOWER(COALESCE(c.account_name, '')), '[^a-z0-9]', '', 'g') = $${paramIdx + 1}
        OR REGEXP_REPLACE(LOWER(COALESCE(bp.brand_name, '')), '[^a-z0-9]', '', 'g') = $${paramIdx + 1}
        OR REGEXP_REPLACE(LOWER(COALESCE(a.display_name, '')), '[^a-z0-9]', '', 'g') = $${paramIdx + 1}
        ${cleanToken.length >= 4 ? `OR REGEXP_REPLACE(LOWER(COALESCE(a.display_name, '')), '[^a-z0-9]', '', 'g') LIKE $${paramIdx + 2}` : ''}
      )`);
      params.push(cleanBrand);
      params.push(cleanToken);
      if (cleanToken.length >= 4) {
        params.push(`%${cleanToken}%`);
        paramIdx += 3;
      } else {
        paramIdx += 2;
      }
    }
  }

  if (contentId) {
    baseConditions.push(`j.content_id = $${paramIdx++}`);
    params.push(contentId);
  }

  if (startDate) {
    const startIso = new Date(startDate).toISOString();
    baseConditions.push(`(
      j.scheduled_at >= $${paramIdx}
      OR (j.status = 'published' AND COALESCE(j.published_at, j.verified_at, j.updated_at, j.scheduled_at) >= $${paramIdx})
    )`);
    params.push(startIso);
    paramIdx++;
  }

  if (endDate) {
    const endIso = new Date(endDate).toISOString();
    baseConditions.push(`(
      j.scheduled_at <= $${paramIdx}
      OR (j.status = 'published' AND COALESCE(j.published_at, j.verified_at, j.updated_at, j.scheduled_at) <= $${paramIdx})
    )`);
    params.push(endIso);
    paramIdx++;
  }

  if (search && search.trim()) {
    baseConditions.push(`(
      j.caption_snapshot ILIKE $${paramIdx}
      OR j.content_id ILIKE $${paramIdx}
      OR a.display_name ILIKE $${paramIdx}
      OR COALESCE(j.title_snapshot, '') ILIKE $${paramIdx}
      OR COALESCE(c.nama_produk, '') ILIKE $${paramIdx}
      OR COALESCE(c.hook, '') ILIKE $${paramIdx}
      OR COALESCE(c.campaign_title, '') ILIKE $${paramIdx}
    )`);
    params.push(`%${search.trim()}%`);
    paramIdx++;
  }

  const nonPlatformConditions = [...baseConditions];
  const nonPlatformParams = [...params];

  if (platform && platform !== 'all') {
    baseConditions.push(`j.platform = $${paramIdx++}`);
    params.push(platform);
  }

  const baseWhereClause = baseConditions.join(' AND ');
  const baseParams = [...params];

  const listConditions = [...baseConditions];
  if (status && status !== 'all') {
    if (status === 'failed') {
      listConditions.push(`j.status IN ('failed', 'needs_review')`);
    } else if (status === 'scheduled_active') {
      listConditions.push(`j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying')`);
    } else {
      listConditions.push(`j.status = $${paramIdx++}`);
      params.push(status);
    }
  }

  if (normalizedDate) {
    if (status === 'published') {
      listConditions.push(`${publishedWibDateExpr} = $${paramIdx++}::date`);
      params.push(normalizedDate);
    } else if (status && status !== 'all') {
      listConditions.push(`${scheduledWibDateExpr} = $${paramIdx++}::date`);
      params.push(normalizedDate);
    } else {
      listConditions.push(`(
        (j.status = 'published' AND ${publishedWibDateExpr} = $${paramIdx}::date)
        OR (j.status != 'published' AND ${scheduledWibDateExpr} = $${paramIdx}::date)
      )`);
      params.push(normalizedDate);
      paramIdx++;
    }
  }

  if (!status || status === 'all') {
    if (view === 'queue') {
      listConditions.push(`j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying', 'retry_wait')`);
    } else if (view === 'history') {
      listConditions.push(`j.status IN ('draft_created', 'published', 'failed', 'cancelled', 'needs_review')`);
    }
  }

  const whereClause = listConditions.join(' AND ');
  const sharedFromJoins = `
    FROM publishing_jobs j
    LEFT JOIN publishing_accounts a ON (j.account_id = a.id AND a.tenant_id = j.tenant_id)
    LEFT JOIN content_flow_items c ON ((c.video_id = j.content_id OR c.id = j.content_id) AND c.tenant_id = j.tenant_id)
    LEFT JOIN pillar_campaign_items pci ON (
      j.content_id ~ '^opc_[0-9]{1,9}$'
      AND pci.id = SUBSTRING(j.content_id FROM '^opc_([0-9]+)')::int
    )
    LEFT JOIN pillar_campaigns pc ON (pci.campaign_id = pc.id AND pc.tenant_id = j.tenant_id)
    LEFT JOIN brand_profiles bp ON (
      bp.id = COALESCE(NULLIF(c.brand_profile_id, ''), pc.brand_profile_id)
      AND bp.tenant_id = j.tenant_id
    )
  `;

  const countQuery = `
    SELECT COUNT(*)::int AS total
    ${sharedFromJoins}
    WHERE ${whereClause}
  `;
  const countRes = await pgQuery(countQuery, params);
  const total = countRes.rows[0]?.total || 0;

  const dataQuery = `
    SELECT
      j.*,
      a.display_name AS account_name,
      a.timezone AS account_timezone,
      COALESCE(
        NULLIF(j.title_snapshot, ''),
        NULLIF(c.social_media_package_json->>'title', ''),
        NULLIF(c.hook, ''),
        NULLIF(c.campaign_title, ''),
        NULLIF(pc.campaign_name, ''),
        j.content_id
      ) AS content_title,
      c.nama_produk AS product_name,
      c.url_asset AS content_media_url,
      COALESCE(
        NULLIF(c.account_name, ''),
        NULLIF(bp.brand_name, '')
      ) AS brand_profile
    ${sharedFromJoins}
    WHERE ${whereClause}
    ORDER BY
      CASE
        WHEN j.status = 'published' THEN COALESCE(j.published_at, j.verified_at, j.updated_at, j.scheduled_at)
        WHEN j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying', 'retry_wait') THEN j.scheduled_at
      END ASC,
      j.created_at DESC
    LIMIT $${paramIdx++} OFFSET $${paramIdx++}
  `;

  const rowsRes = await pgQuery(dataQuery, [...params, safeLimit, safeOffset]);

  // Metrics summary tersaring sesuai scope brand/platform/account/search/date (tanpa filter tab view/status)
  const metricsParams = normalizedDate ? [...baseParams, normalizedDate] : baseParams;
  const dateMetricParamRef = normalizedDate ? `$${baseParams.length + 1}::date` : null;
  const scheduledDateFilter = dateMetricParamRef ? `AND ${scheduledWibDateExpr} = ${dateMetricParamRef}` : '';
  const publishedDateFilter = dateMetricParamRef
    ? `AND ${publishedWibDateExpr} = ${dateMetricParamRef}`
    : `AND ${publishedWibDateExpr} = (NOW() AT TIME ZONE 'Asia/Jakarta')::date`;
  const publishedTotalExpr = dateMetricParamRef
    ? `COUNT(*) FILTER (WHERE j.status = 'published' AND ${publishedWibDateExpr} = ${dateMetricParamRef})`
    : `COUNT(*) FILTER (WHERE j.status = 'published')`;

  const metricsQuery = `
    SELECT
      COUNT(*) FILTER (WHERE j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying') ${scheduledDateFilter}) AS scheduled_count,
      COUNT(*) FILTER (WHERE j.status = 'published' ${publishedDateFilter}) AS published_today_count,
      COUNT(*) FILTER (WHERE j.status = 'retry_wait' ${scheduledDateFilter}) AS retry_wait_count,
      COUNT(*) FILTER (WHERE j.status IN ('failed', 'needs_review') ${scheduledDateFilter}) AS needs_action_count,
      ${publishedTotalExpr} AS published_total_count
    ${sharedFromJoins}
    WHERE ${baseWhereClause}
  `;
  const metricsRes = await pgQuery(metricsQuery, metricsParams);
  const metrics = metricsRes.rows[0] || {
    scheduled_count: 0,
    published_today_count: 0,
    retry_wait_count: 0,
    needs_action_count: 0,
    published_total_count: 0
  };

  let summary = null;
  if (includeSummary) {
    const buildSummaryWhere = (conds, pList) => {
      if (!normalizedDate) return { whereSql: conds.join(' AND '), queryParams: pList };
      const idx = pList.length + 1;
      return {
        whereSql: `${conds.join(' AND ')} AND (
          (j.status = 'published' AND ${publishedWibDateExpr} = $${idx}::date)
          OR (j.status != 'published' AND ${scheduledWibDateExpr} = $${idx}::date)
        )`,
        queryParams: [...pList, normalizedDate]
      };
    };

    const platScope = buildSummaryWhere(nonPlatformConditions, nonPlatformParams);
    const fullScope = buildSummaryWhere(baseConditions, baseParams);
    const brandNameExpr = `COALESCE(NULLIF(TRIM(c.account_name), ''), NULLIF(TRIM(bp.brand_name), ''), 'Umum')`;
    const productNameExpr = `COALESCE(NULLIF(TRIM(c.nama_produk), ''), 'Non-produk / Umum')`;
    const statusAggCols = `
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying'))::int AS scheduled,
      COUNT(*) FILTER (WHERE j.status = 'published')::int AS published,
      COUNT(*) FILTER (WHERE j.status IN ('failed', 'needs_review'))::int AS failed,
      COUNT(*) FILTER (WHERE j.status = 'retry_wait')::int AS retry_wait
    `;
    const platAggCols = `
      COUNT(*) FILTER (WHERE LOWER(j.platform) = 'tiktok')::int AS tiktok,
      COUNT(*) FILTER (WHERE LOWER(j.platform) = 'facebook')::int AS facebook,
      COUNT(*) FILTER (WHERE LOWER(j.platform) = 'instagram')::int AS instagram,
      COUNT(*) FILTER (WHERE LOWER(j.platform) = 'youtube')::int AS youtube,
      COUNT(*) FILTER (WHERE LOWER(j.platform) = 'threads')::int AS threads,
      COUNT(*) FILTER (WHERE LOWER(j.platform) = 'linkedin')::int AS linkedin
    `;

    const [platRes, brandRes, prodRes] = await Promise.all([
      pgQuery(`
        SELECT LOWER(TRIM(j.platform)) AS platform, ${statusAggCols}
        ${sharedFromJoins}
        WHERE ${platScope.whereSql}
        GROUP BY LOWER(TRIM(j.platform))
      `, platScope.queryParams),
      pgQuery(`
        SELECT ${brandNameExpr} AS brand, ${statusAggCols}, ${platAggCols}
        ${sharedFromJoins}
        WHERE ${fullScope.whereSql}
        GROUP BY ${brandNameExpr}
        ORDER BY total DESC, brand ASC
      `, fullScope.queryParams),
      pgQuery(`
        SELECT ${productNameExpr} AS product_name, ${brandNameExpr} AS brand, ${statusAggCols}, ${platAggCols}
        ${sharedFromJoins}
        WHERE ${fullScope.whereSql}
        GROUP BY ${productNameExpr}, ${brandNameExpr}
        ORDER BY total DESC, product_name ASC
      `, fullScope.queryParams)
    ]);

    const platformsMap = {};
    for (const row of platRes.rows || []) {
      if (row.platform) {
        platformsMap[row.platform] = {
          total: row.total || 0,
          scheduled: row.scheduled || 0,
          published: row.published || 0,
          failed: row.failed || 0,
          retry_wait: row.retry_wait || 0
        };
      }
    }

    summary = {
      platforms: platformsMap,
      brands: brandRes.rows || [],
      products: prodRes.rows || []
    };
  }

  return {
    total,
    limit: safeLimit,
    offset: safeOffset,
    items: rowsRes.rows,
    metrics: {
      scheduled: parseInt(metrics.scheduled_count || 0, 10),
      publishedToday: parseInt(metrics.published_today_count || 0, 10),
      retryWait: parseInt(metrics.retry_wait_count || 0, 10),
      needsAction: parseInt(metrics.needs_action_count || 0, 10)
    },
    publishedTotal: parseInt(metrics.published_total_count || 0, 10),
    ...(summary ? { summary } : {})
  };
}

/**
 * Detail satu publishing job beserta log attempts.
 */
export async function getPublishingJobById(tenantId = 'default_tenant', jobId) {
  const jobRes = await pgQuery(`
    SELECT 
      j.*,
      a.display_name AS account_name,
      a.facebook_page_id,
      a.instagram_user_id,
      a.timezone AS account_timezone,
      a.status AS account_status,
      COALESCE(NULLIF(j.title_snapshot, ''), NULLIF(c.social_media_package_json->>'title', ''), NULLIF(c.hook, ''), NULLIF(c.campaign_title, ''), NULLIF(pc.campaign_name, ''), j.content_id) AS content_title,
      c.nama_produk AS product_name,
      c.url_asset AS content_media_url,
      COALESCE(NULLIF(c.account_name, ''), NULLIF(bp.brand_name, '')) AS brand_profile
    FROM publishing_jobs j
    LEFT JOIN publishing_accounts a ON (j.account_id = a.id AND a.tenant_id = j.tenant_id)
    LEFT JOIN content_flow_items c ON ((c.video_id = j.content_id OR c.id = j.content_id) AND c.tenant_id = j.tenant_id)
    LEFT JOIN pillar_campaign_items pci ON (
      j.content_id ~ '^opc_[0-9]{1,9}$'
      AND pci.id = SUBSTRING(j.content_id FROM '^opc_([0-9]+)')::int
    )
    LEFT JOIN pillar_campaigns pc ON (pci.campaign_id = pc.id AND pc.tenant_id = j.tenant_id)
    LEFT JOIN brand_profiles bp ON (
      bp.id = COALESCE(NULLIF(c.brand_profile_id, ''), pc.brand_profile_id)
      AND bp.tenant_id = j.tenant_id
    )
    WHERE j.id = $1 AND j.tenant_id = $2
  `, [jobId, tenantId]);

  if (jobRes.rowCount === 0) return null;

  const attemptsRes = await pgQuery(`
    SELECT * FROM publishing_attempts
    WHERE job_id = $1 AND tenant_id = $2
    ORDER BY attempt_number ASC, started_at ASC
  `, [jobId, tenantId]);

  return {
    ...jobRes.rows[0],
    attempts: attemptsRes.rows
  };
}

/**
 * Klaim atomik job yang sudah jatuh tempo dengan `FOR UPDATE SKIP LOCKED`.
 * Transaksi langsung dicommit agar koneksi database tidak tertahan selama network request eksternal.
 */
export async function claimDuePublishingJob(workerId) {
  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Cek apakah ada job yang siap diproses dan akunnya tidak dijeda
    const selectSql = `
      SELECT 
        j.id, j.tenant_id, j.content_id, j.account_id, j.platform,
        j.publish_mode, j.media_type, j.title_snapshot, j.caption_snapshot, j.media_url_snapshot,
        j.media_urls_json, j.media_alts_json,
        j.scheduled_at, j.status, j.approval_status, j.attempt_count, j.max_attempts,
        j.external_container_id, j.external_post_id, j.external_media_status,
        j.external_object_type, j.provider_stage, j.provider_state_json, j.verified_at,
        j.provider, j.external_schedule_id, j.is_ai_generated,
        a.token_ciphertext, a.facebook_page_id, a.instagram_user_id,
        a.timezone AS account_timezone, a.provider_account_id,
        a.status AS account_status, a.display_name AS account_display_name,
        COALESCE(NULLIF(j.title_snapshot, ''), NULLIF(c.social_media_package_json->>'title', ''), NULLIF(c.hook, ''), c.campaign_title, j.content_id) AS content_title,
        c.nama_produk AS product_name,
        c.url_asset AS content_media_url,
        c.account_name AS brand_profile
      FROM publishing_jobs j
      JOIN publishing_accounts a ON j.account_id = a.id
      LEFT JOIN content_flow_items c ON (c.video_id = j.content_id AND c.tenant_id = j.tenant_id)
      LEFT JOIN publishing_control ctrl ON ctrl.tenant_id = j.tenant_id
      WHERE 
        (ctrl.is_paused IS NOT TRUE)
        AND j.approval_status != 'pending_approval'
        AND j.approval_status != 'rejected'
        AND (
          (j.status = 'scheduled' AND (
            (j.provider = 'repliz' AND j.external_schedule_id IS NULL)
            OR j.scheduled_at <= CURRENT_TIMESTAMP
          ) AND j.attempt_count < j.max_attempts)
          OR (j.status = 'retry_wait' AND j.next_attempt_at <= CURRENT_TIMESTAMP AND j.attempt_count < j.max_attempts)
          OR (j.status IN ('processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying') AND j.next_attempt_at <= CURRENT_TIMESTAMP)
        )
        AND (j.locked_at IS NULL OR j.locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
      ORDER BY j.scheduled_at ASC
      LIMIT 1
      FOR UPDATE OF j SKIP LOCKED
    `;

    const res = await client.query(selectSql);
    if (res.rowCount === 0) {
      await client.query('COMMIT');
      return null;
    }

    const job = res.rows[0];

    // 2. Tandai job sedang diproses & update locked_at (Hanya naikkan attempt_count pada eksekusi baru, bukan polling status)
    await client.query(`
      UPDATE publishing_jobs
      SET 
        status = 'processing',
        locked_at = CURRENT_TIMESTAMP,
        locked_by = $1,
        attempt_count = CASE 
          WHEN status = 'retry_wait' THEN attempt_count + 1
          WHEN status = 'scheduled' AND external_schedule_id IS NULL THEN attempt_count + 1
          ELSE attempt_count
        END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `, [workerId, job.id]);

    await client.query('COMMIT');
    return job;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Catat attempt ke tabel `publishing_attempts`.
 */
export async function appendPublishingAttempt({
  tenantId = 'default_tenant',
  jobId,
  attemptNumber,
  correlationId,
  stage,
  outcome,
  httpStatus = null,
  providerErrorCode = null,
  sanitizedMessage = null,
  externalContainerId = null,
  externalPostId = null,
  startedAt = new Date().toISOString(),
  finishedAt = new Date().toISOString()
}) {
  const attemptId = `att_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  return pgQuery(`
    INSERT INTO publishing_attempts (
      id, tenant_id, job_id, attempt_number, correlation_id,
      stage, outcome, http_status, provider_error_code,
      sanitized_message, external_container_id, external_post_id,
      started_at, finished_at
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9,
      $10, $11, $12,
      $13, $14
    )
    ON CONFLICT (job_id, attempt_number, stage) DO UPDATE
      SET 
        outcome = EXCLUDED.outcome,
        http_status = EXCLUDED.http_status,
        provider_error_code = EXCLUDED.provider_error_code,
        sanitized_message = EXCLUDED.sanitized_message,
        external_container_id = EXCLUDED.external_container_id,
        external_post_id = EXCLUDED.external_post_id,
        finished_at = EXCLUDED.finished_at
    RETURNING *
  `, [
    attemptId,
    tenantId,
    jobId,
    attemptNumber,
    correlationId || `corr_${Date.now()}`,
    stage,
    outcome,
    httpStatus,
    providerErrorCode,
    sanitizeErrorMessage(sanitizedMessage),
    externalContainerId,
    externalPostId,
    startedAt,
    finishedAt
  ]);
}

/**
 * Perbarui status akhir dan metadata job hasil publikasi.
 */
export async function markPublishingResult(tenantId = 'default_tenant', jobId, {
  status,
  externalContainerId = null,
  externalPostId = null,
  externalPermalink = null,
  lastErrorCode = undefined,
  lastErrorMessage = undefined,
  nextAttemptAt = null,
  publishedAt = null,
  externalMediaStatus = null,
  externalObjectType = null,
  providerStage = null,
  providerState = null,
  verifiedAt = null,
  externalScheduleId = null,
  external_schedule_id = null,
  media_url_snapshot = null,
  mediaUrlSnapshot = null
}) {
  const updateErrorCode = lastErrorCode !== undefined;
  const updateErrorMessage = lastErrorMessage !== undefined;
  const finalScheduleId = externalScheduleId || external_schedule_id;
  const finalMediaUrl = media_url_snapshot || mediaUrlSnapshot;

  return pgQuery(`
    UPDATE publishing_jobs
    SET 
      status = COALESCE($1, status),
      external_container_id = COALESCE($2, external_container_id),
      external_post_id = COALESCE($3, external_post_id),
      external_permalink = COALESCE($4, external_permalink),
      last_error_code = CASE WHEN $14 = TRUE THEN $5 ELSE last_error_code END,
      last_error_message = CASE WHEN $15 = TRUE THEN $6 ELSE last_error_message END,
      next_attempt_at = $7,
      published_at = COALESCE($8, published_at),
      locked_at = NULL,
      locked_by = NULL,
      external_media_status = COALESCE($9, external_media_status),
      external_object_type = COALESCE($10, external_object_type),
      provider_stage = COALESCE($11, provider_stage),
      provider_state_json = COALESCE($12::jsonb, provider_state_json),
      verified_at = COALESCE($13, verified_at),
      external_schedule_id = COALESCE($18, external_schedule_id),
      media_url_snapshot = COALESCE($19, media_url_snapshot),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $16 AND tenant_id = $17
    RETURNING *
  `, [
    status,
    externalContainerId,
    externalPostId,
    externalPermalink,
    lastErrorCode === undefined ? null : lastErrorCode,
    lastErrorMessage === undefined ? null : (lastErrorMessage ? sanitizeErrorMessage(lastErrorMessage) : null),
    nextAttemptAt,
    publishedAt,
    externalMediaStatus,
    externalObjectType,
    providerStage,
    providerState ? JSON.stringify(providerState) : null,
    verifiedAt,
    updateErrorCode,
    updateErrorMessage,
    jobId,
    tenantId,
    finalScheduleId,
    finalMediaUrl
  ]);
}

/**
 * Pemulihan pekerjaan stale (hang / crash) yang terkunci melebihi batas waktu.
 */
export async function recoverStalePublishingJobs(staleMinutes = 5) {
  return pgQuery(`
    UPDATE publishing_jobs
    SET 
      status = CASE 
        WHEN external_post_id IS NOT NULL OR external_container_id IS NOT NULL THEN 'verifying'
        WHEN attempt_count >= max_attempts THEN 'failed'
        ELSE 'retry_wait'
      END,
      next_attempt_at = CASE
        WHEN attempt_count < max_attempts THEN CURRENT_TIMESTAMP + INTERVAL '2 minutes'
        ELSE NULL
      END,
      locked_at = NULL,
      locked_by = NULL,
      last_error_code = 'STALE_LOCK_RECOVERY',
      last_error_message = 'Job pulih dari crash atau timeout proses worker.',
      updated_at = CURRENT_TIMESTAMP
    WHERE 
      status IN ('processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying')
      AND locked_at < CURRENT_TIMESTAMP - ($1 || ' minutes')::INTERVAL
    RETURNING id, tenant_id, status
  `, [String(staleMinutes)]);
}

/**
 * Ubah jadwal job (Reschedule).
 */
export async function reschedulePublishingJob(tenantId = 'default_tenant', jobId, newScheduledAt) {
  const dateObj = new Date(newScheduledAt);
  if (isNaN(dateObj.getTime())) throw new Error('Tanggal baru tidak valid.');

  const res = await pgQuery(`
    UPDATE publishing_jobs
    SET 
      scheduled_at = $1,
      status = 'scheduled',
      next_attempt_at = NULL,
      last_error_code = NULL,
      last_error_message = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $2 AND tenant_id = $3 AND status NOT IN ('published', 'processing', 'publishing')
    RETURNING *
  `, [dateObj.toISOString(), jobId, tenantId]);

  if (res.rowCount === 0) {
    throw new Error('Gagal menjadwal ulang. Job mungkin sedang diproses atau sudah published.');
  }

  return res.rows[0];
}

/**
 * Batalkan job (Cancel).
 */
export async function cancelPublishingJob(tenantId = 'default_tenant', jobId, reason = null) {
  const res = await pgQuery(`
    UPDATE publishing_jobs
    SET 
      status = 'cancelled',
      cancelled_at = CURRENT_TIMESTAMP,
      last_error_message = COALESCE($1, 'Dibatalkan oleh pengguna.'),
      locked_at = NULL,
      locked_by = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $2 AND tenant_id = $3 AND status NOT IN ('published')
    RETURNING *
  `, [reason, jobId, tenantId]);

  if (res.rowCount === 0) {
    throw new Error('Job tidak dapat dibatalkan atau sudah published.');
  }

  const job = res.rows[0];
  if (job && job.content_id && job.platform) {
    const colMap = {
      facebook: 'facebook_status',
      instagram: 'instagram_status',
      tiktok: 'tiktok_status',
      youtube: 'youtube_status',
      threads: 'threads_status',
      linkedin: 'linkedin_status'
    };
    const col = colMap[job.platform.toLowerCase()];
    if (col) {
      try {
        await pgQuery(`
          UPDATE content_flow_items
          SET ${col} = 'Not Published', updated_at = CURRENT_TIMESTAMP
          WHERE video_id = $1 AND tenant_id = $2
        `, [job.content_id, tenantId]);
      } catch (syncErr) {
        console.warn(`[Publishing Repository] Gagal sync cancel ke content_flow_items:`, syncErr.message);
      }
    }
  }

  return job;
}

/**
 * Manual retry dengan policy safety (verifikasi status, konfirmasi reconnect jika error permission).
 */
export async function retryPublishingJobWithPolicy(tenantId = 'default_tenant', jobId, { actorId = null, confirmedReconnect = false } = {}) {
  const jobRes = await pgQuery(`
    SELECT * FROM publishing_jobs
    WHERE id = $1 AND tenant_id = $2
  `, [jobId, tenantId]);

  if (jobRes.rowCount === 0) {
    const notFoundErr = new Error('Job tidak ditemukan.');
    notFoundErr.status = 404;
    throw notFoundErr;
  }

  const job = jobRes.rows[0];
  if (!['failed', 'needs_review', 'cancelled'].includes(job.status)) {
    const invalidErr = new Error('Hanya job gagal, butuh tinjauan, atau dibatalkan yang dapat dicoba ulang.');
    invalidErr.status = 400;
    throw invalidErr;
  }

  // Jika job gagal karena Facebook permission di Repliz, tolak kecuali admin mengonfirmasi reconnect
  if (job.last_error_code === 'REPLIZ_FACEBOOK_PERMISSION_REQUIRED' && !confirmedReconnect) {
    const permErr = new Error('Koneksi Facebook Page di Repliz memerlukan otorisasi ulang (reconnect). Silakan hubungkan ulang akun di Repliz dan centang konfirmasi sebelum mencoba lagi.');
    permErr.status = 409;
    permErr.code = 'RECONNECT_CONFIRMATION_REQUIRED';
    throw permErr;
  }

  const updateRes = await pgQuery(`
    UPDATE publishing_jobs
    SET 
      status = 'scheduled',
      scheduled_at = CURRENT_TIMESTAMP,
      next_attempt_at = NULL,
      attempt_count = 0,
      last_error_code = NULL,
      last_error_message = NULL,
      locked_at = NULL,
      locked_by = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND tenant_id = $2
    RETURNING *
  `, [jobId, tenantId]);

  await appendPublishingAttempt({
    tenantId,
    jobId,
    attemptNumber: (job.attempt_count || 0) + 1,
    correlationId: `manual_retry_${Date.now()}`,
    stage: 'manual_retry',
    outcome: 'scheduled',
    sanitizedMessage: `Manual retry diinisiasi oleh ${actorId || 'operator'}.`
  });

  return updateRes.rows[0];
}

/**
 * Manual retry legacy fallback.
 */
export async function retryPublishingJob(tenantId = 'default_tenant', jobId) {
  return retryPublishingJobWithPolicy(tenantId, jobId, { confirmedReconnect: true });
}

/**
 * Simpan provider state allowlisted dan update pesan/kode error jika ada.
 */
export async function recordReplizProviderState(tenantId = 'default_tenant', jobId, safeState = {}) {
  const stateJson = JSON.stringify(safeState || {});
  const res = await pgQuery(`
    UPDATE publishing_jobs
    SET
      provider_state_json = $1::jsonb,
      provider_stage = COALESCE($2, provider_stage),
      last_error_code = COALESCE($3, last_error_code),
      last_error_message = COALESCE($4, last_error_message),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $5 AND tenant_id = $6
    RETURNING *
  `, [
    stateJson,
    safeState.providerStatus || safeState.status || null,
    safeState.errorCode || safeState.providerErrorCode || null,
    safeState.errorMessage || null,
    jobId,
    tenantId
  ]);
  return res.rows[0] || null;
}

/**
 * Catat status kesehatan (health) akun publishing (misal isConnected dari Repliz API).
 */
export async function recordPublishingAccountHealth(tenantId = 'default_tenant', accountId, health = {}) {
  const isConnected = health.isConnected !== false;
  const status = isConnected ? 'active' : 'disconnected';
  const res = await pgQuery(`
    UPDATE publishing_accounts
    SET
      status = $1,
      last_verified_at = CURRENT_TIMESTAMP,
      last_error_code = $2,
      last_error_message = $3,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $4 AND tenant_id = $5
    RETURNING *
  `, [
    status,
    health.errorCode || health.lastErrorCode || null,
    health.message || health.lastErrorMessage || null,
    accountId,
    tenantId
  ]);
  return res.rows[0] || null;
}


/**
 * Approve job live publishing yang butuh persetujuan.
 */
export async function approvePublishingJob(tenantId = 'default_tenant', jobId, userId) {
  const res = await pgQuery(`
    UPDATE publishing_jobs
    SET 
      approval_status = 'approved',
      approved_by = $1,
      approved_at = CURRENT_TIMESTAMP,
      status = 'scheduled',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $2 AND tenant_id = $3 AND approval_status = 'pending_approval'
    RETURNING *
  `, [userId, jobId, tenantId]);

  if (res.rowCount === 0) {
    throw new Error('Job tidak membutuhkan approval atau sudah disetujui sebelumnya.');
  }

  return res.rows[0];
}

/**
 * Hapus satu publishing job berdasarkan ID (termasuk attempts terkait).
 */
export async function deletePublishingJobById(tenantId = 'default_tenant', jobId) {
  await pgQuery(
    `DELETE FROM publishing_attempts WHERE job_id = $1 AND tenant_id = $2`,
    [jobId, tenantId]
  ).catch(() => {});

  const res = await pgQuery(
    `DELETE FROM publishing_jobs 
     WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [jobId, tenantId]
  );
  return res.rowCount > 0;
}

/**
 * Hapus seluruh publishing job berstatus 'failed' atau 'needs_review' milik tenant.
 */
export async function clearFailedPublishingJobs(tenantId = 'default_tenant') {
  const failedJobsRes = await pgQuery(
    `SELECT id FROM publishing_jobs WHERE tenant_id = $1 AND status IN ('failed', 'needs_review')`,
    [tenantId]
  );
  const ids = failedJobsRes.rows.map(r => r.id);
  if (ids.length === 0) return 0;

  await pgQuery(
    `DELETE FROM publishing_attempts WHERE tenant_id = $1 AND job_id = ANY($2::text[])`,
    [tenantId, ids]
  ).catch(() => {});

  const res = await pgQuery(
    `DELETE FROM publishing_jobs 
     WHERE tenant_id = $1 AND status IN ('failed', 'needs_review') RETURNING id`,
    [tenantId]
  );
  return res.rowCount;
}

/**
 * Dapatkan atau set status kontrol pause/resume global tenant.
 */
export async function getPublishingControl(tenantId = 'default_tenant') {
  const res = await pgQuery(`
    SELECT * FROM publishing_control WHERE tenant_id = $1
  `, [tenantId]);

  if (res.rowCount === 0) {
    return { tenant_id: tenantId, is_paused: false };
  }
  return res.rows[0];
}

export async function setPublishingControl(tenantId = 'default_tenant', { isPaused, pausedBy = null, pauseReason = null }) {
  const res = await pgQuery(`
    INSERT INTO publishing_control (tenant_id, is_paused, paused_at, paused_by, pause_reason, updated_at)
    VALUES ($1, $2, CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE NULL END, $3, $4, CURRENT_TIMESTAMP)
    ON CONFLICT (tenant_id) DO UPDATE
      SET 
        is_paused = EXCLUDED.is_paused,
        paused_at = EXCLUDED.paused_at,
        paused_by = EXCLUDED.paused_by,
        pause_reason = EXCLUDED.pause_reason,
        updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `, [tenantId, isPaused, pausedBy, pauseReason]);

  return res.rows[0];
}

/**
 * Simpan atau perbarui akun publishing Meta.
 */
export async function savePublishingAccount({
  id = null,
  tenantId = 'default_tenant',
  provider = 'meta',
  platform,
  displayName,
  facebookPageId = null,
  instagramUserId = null,
  linkedFacebookPageId = null,
  tokenCiphertext = null,
  tokenExpiresAt = null,
  permissions = [],
  timezone = 'Asia/Jakarta',
  status = 'active',
  lastVerifiedAt = new Date().toISOString(),
  providerAccountId = null,
  preserveArchived = true
}) {
  const permsJson = JSON.stringify(permissions || []);

  if (provider === 'repliz') {
    const existingRes = await pgQuery(`
      SELECT id FROM publishing_accounts
      WHERE tenant_id = $1 AND provider = 'repliz' AND provider_account_id = $2
      LIMIT 1
    `, [tenantId, providerAccountId]);

    if (existingRes.rowCount > 0) {
      const existingId = existingRes.rows[0].id;
      const statusExpr = preserveArchived
        ? `CASE WHEN publishing_accounts.status = 'archived' THEN 'archived' ELSE $2 END`
        : `$2`;
      const updateRes = await pgQuery(`
        UPDATE publishing_accounts
        SET 
          display_name = $1,
          status = ${statusExpr},
          timezone = $3,
          last_verified_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $4 AND tenant_id = $5
        RETURNING id, tenant_id, platform, display_name, provider, provider_account_id, timezone, status, created_at, updated_at
      `, [displayName, status, timezone, existingId, tenantId]);
      return updateRes.rows[0];
    }

    const accountId = id || `acc_repliz_${platform}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const insertRes = await pgQuery(`
      INSERT INTO publishing_accounts (
        id, tenant_id, provider, platform, display_name,
        provider_account_id, status, timezone, last_verified_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      )
      RETURNING id, tenant_id, platform, display_name, provider, provider_account_id, timezone, status, created_at, updated_at
    `, [accountId, tenantId, provider, platform, displayName, providerAccountId, status, timezone]);

    return insertRes.rows[0];
  }

  // 1. Cek apakah akun dengan kombinasi platform + page/ig id sudah ada (menghindari bug NULL pada PostgreSQL ON CONFLICT)
  const existingRes = await pgQuery(`
    SELECT id FROM publishing_accounts
    WHERE tenant_id = $1 AND platform = $2
      AND facebook_page_id IS NOT DISTINCT FROM $3
      AND instagram_user_id IS NOT DISTINCT FROM $4
    LIMIT 1
  `, [tenantId, platform, facebookPageId, instagramUserId]);

  if (existingRes.rowCount > 0) {
    const existingId = existingRes.rows[0].id;
    const metaStatusExpr = preserveArchived
      ? `CASE WHEN publishing_accounts.status = 'archived' THEN 'archived' ELSE $7 END`
      : `$7`;
    const updateRes = await pgQuery(`
      UPDATE publishing_accounts
      SET 
        display_name = $1,
        linked_facebook_page_id = $2,
        token_ciphertext = $3,
        token_expires_at = $4,
        permissions_json = $5,
        timezone = $6,
        status = ${metaStatusExpr},
        last_verified_at = $8,
        last_error_code = NULL,
        last_error_message = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $9 AND tenant_id = $10
      RETURNING id, tenant_id, platform, display_name, facebook_page_id, instagram_user_id, linked_facebook_page_id, token_expires_at, permissions_json, timezone, status, last_verified_at, created_at, updated_at, provider, provider_account_id
    `, [
      displayName,
      linkedFacebookPageId,
      tokenCiphertext,
      tokenExpiresAt,
      permsJson,
      timezone,
      status,
      lastVerifiedAt,
      existingId,
      tenantId
    ]);
    return updateRes.rows[0];
  }

  // 2. Insert baru jika belum ada
  const accountId = id || `acc_${platform}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const insertRes = await pgQuery(`
    INSERT INTO publishing_accounts (
      id, tenant_id, platform, display_name,
      facebook_page_id, instagram_user_id, linked_facebook_page_id,
      token_ciphertext, token_expires_at, permissions_json,
      timezone, status, last_verified_at, updated_at
    ) VALUES (
      $1, $2, $3, $4,
      $5, $6, $7,
      $8, $9, $10,
      $11, $12, $13, CURRENT_TIMESTAMP
    )
    RETURNING id, tenant_id, platform, display_name, facebook_page_id, instagram_user_id, linked_facebook_page_id, token_expires_at, permissions_json, timezone, status, last_verified_at, created_at, updated_at, provider, provider_account_id
  `, [
    accountId,
    tenantId,
    platform,
    displayName,
    facebookPageId,
    instagramUserId,
    linkedFacebookPageId,
    tokenCiphertext,
    tokenExpiresAt,
    permsJson,
    timezone,
    status,
    lastVerifiedAt
  ]);

  return insertRes.rows[0];
}

/**
 * Membersihkan baris akun duplikat lama untuk tenant.
 */
export async function cleanupDuplicatePublishingAccounts(tenantId = null) {
  try {
    const filterSql = tenantId ? 'AND a.tenant_id = $1' : '';
    const params = tenantId ? [tenantId] : [];
    // 1. Cleanup Meta accounts (provider = 'meta')
    await pgQuery(`
      DELETE FROM publishing_accounts a
      USING publishing_accounts b
      WHERE a.id < b.id
        AND a.tenant_id = b.tenant_id
        AND a.provider = b.provider
        AND a.platform = b.platform
        AND a.facebook_page_id IS NOT DISTINCT FROM b.facebook_page_id
        AND a.instagram_user_id IS NOT DISTINCT FROM b.instagram_user_id
        AND a.provider = 'meta'
        ${filterSql}
    `, params);

    // 2. Cleanup Repliz accounts (provider = 'repliz')
    await pgQuery(`
      DELETE FROM publishing_accounts a
      USING publishing_accounts b
      WHERE a.id < b.id
        AND a.tenant_id = b.tenant_id
        AND a.provider = b.provider
        AND a.platform = b.platform
        AND a.provider_account_id = b.provider_account_id
        AND a.provider = 'repliz'
        ${filterSql}
    `, params);
  } catch (err) {
    console.warn('[Publishing Accounts Cleanup Warning]:', err.message);
  }
}

/**
 * List semua akun publishing milik tenant (token ciphertext tidak disertakan untuk keamanan).
 */
export async function listPublishingAccounts(tenantId = 'default_tenant', { includeArchived = false } = {}) {
  await cleanupDuplicatePublishingAccounts(tenantId);
  const archiveClause = includeArchived ? '' : `AND COALESCE(status, 'active') != 'archived'`;
  const res = await pgQuery(`
    SELECT 
      id, tenant_id, platform, display_name, facebook_page_id,
      instagram_user_id, linked_facebook_page_id, token_expires_at,
      permissions_json, timezone, status, paused_at, last_verified_at,
      last_error_code, last_error_message, created_at, updated_at,
      provider, provider_account_id
    FROM publishing_accounts
    WHERE tenant_id = $1
      ${archiveClause}
    ORDER BY platform ASC, display_name ASC
  `, [tenantId]);

  return res.rows;
}

/**
 * Ambil satu akun publishing. Secara default ciphertext tidak dikembalikan kecuali `includeSecret === true`.
 */
export async function getPublishingAccountById(tenantId = 'default_tenant', accountId, includeSecret = false) {
  const selectCols = includeSecret 
    ? '*' 
    : 'id, tenant_id, platform, display_name, facebook_page_id, instagram_user_id, linked_facebook_page_id, token_expires_at, permissions_json, timezone, status, paused_at, last_verified_at, last_error_code, last_error_message, created_at, updated_at, provider, provider_account_id';

  const res = await pgQuery(`
    SELECT ${selectCols}
    FROM publishing_accounts
    WHERE id = $1 AND tenant_id = $2
  `, [accountId, tenantId]);

  return res.rows[0] || null;
}

/**
 * Update status/pause/error akun publishing.
 */
export async function updatePublishingAccount(tenantId = 'default_tenant', accountId, {
  status,
  displayName,
  timezone,
  lastErrorCode,
  lastErrorMessage
}) {
  const updates = [];
  const params = [accountId, tenantId];
  let pIdx = 3;

  if (status !== undefined) {
    updates.push(`status = $${pIdx++}`);
    params.push(status);
    if (status === 'paused') {
      updates.push(`paused_at = CURRENT_TIMESTAMP`);
    } else if (status === 'active') {
      updates.push(`paused_at = NULL`);
    }
  }

  if (displayName) {
    updates.push(`display_name = $${pIdx++}`);
    params.push(displayName);
  }

  if (timezone) {
    updates.push(`timezone = $${pIdx++}`);
    params.push(timezone);
  }

  if (lastErrorCode !== undefined) {
    updates.push(`last_error_code = $${pIdx++}`);
    params.push(lastErrorCode);
  }

  if (lastErrorMessage !== undefined) {
    updates.push(`last_error_message = $${pIdx++}`);
    params.push(sanitizeErrorMessage(lastErrorMessage));
  }

  updates.push(`updated_at = CURRENT_TIMESTAMP`);

  const res = await pgQuery(`
    UPDATE publishing_accounts
    SET ${updates.join(', ')}
    WHERE id = $1 AND tenant_id = $2
    RETURNING id, tenant_id, platform, display_name, facebook_page_id, instagram_user_id, timezone, status, paused_at, last_verified_at, last_error_code, last_error_message
  `, params);

  return res.rows[0] || null;
}

/**
 * Hitung dampak data terkait sebelum akun publishing dihapus permanen (ON DELETE CASCADE).
 */
export async function getPublishingAccountImpact(tenantId = 'default_tenant', accountId) {
  const jobsRes = await pgQuery(`
    SELECT
      COUNT(*) FILTER (WHERE status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying', 'retry_wait'))::int AS active_jobs,
      COUNT(*) FILTER (WHERE status = 'published')::int AS published_jobs,
      COUNT(*)::int AS total_jobs
    FROM publishing_jobs
    WHERE tenant_id = $1 AND account_id = $2
  `, [tenantId, accountId]);

  let dailyMetrics = 0;
  let postSnapshots = 0;
  try {
    const [dmRes, psRes] = await Promise.all([
      pgQuery(`SELECT COUNT(*)::int AS cnt FROM account_metric_daily WHERE tenant_id = $1 AND publishing_account_id = $2`, [tenantId, accountId]),
      pgQuery(`SELECT COUNT(*)::int AS cnt FROM post_metric_snapshots WHERE tenant_id = $1 AND publishing_account_id = $2`, [tenantId, accountId])
    ]);
    dailyMetrics = dmRes.rows[0]?.cnt || 0;
    postSnapshots = psRes.rows[0]?.cnt || 0;
  } catch (_) {
    // Abaikan jika tabel analitik belum tersedia di schema tertentu
  }

  const jobRow = jobsRes.rows[0] || {};
  return {
    activeJobs: jobRow.active_jobs || 0,
    publishedJobs: jobRow.published_jobs || 0,
    totalJobs: jobRow.total_jobs || 0,
    dailyMetrics,
    postSnapshots,
    metricRows: dailyMetrics + postSnapshots
  };
}

/**
 * Hapus akun publishing.
 */
export async function deletePublishingAccount(tenantId = 'default_tenant', accountId) {
  const res = await pgQuery(`
    DELETE FROM publishing_accounts
    WHERE id = $1 AND tenant_id = $2
    RETURNING id
  `, [accountId, tenantId]);

  return res.rowCount > 0;
}

/**
 * Simpan atau perbarui record file staging media (Google Drive).
 */
export async function saveMediaStaging({
  tenantId = 'default_tenant',
  jobId,
  provider = 'google_drive',
  externalFileId,
  publicUrl,
  status = 'verified',
  verifiedAt = new Date().toISOString(),
  expiresAt,
  lastError = null
}) {
  const id = `stg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const res = await pgQuery(`
    INSERT INTO publishing_media_staging (
      id, tenant_id, job_id, provider, external_file_id, public_url,
      status, verified_at, expires_at, last_error, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP)
    ON CONFLICT (tenant_id, job_id, provider) DO UPDATE SET
      external_file_id = EXCLUDED.external_file_id,
      public_url = EXCLUDED.public_url,
      status = EXCLUDED.status,
      verified_at = EXCLUDED.verified_at,
      expires_at = EXCLUDED.expires_at,
      last_error = EXCLUDED.last_error,
      deleted_at = NULL,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `, [
    id,
    tenantId,
    jobId,
    provider,
    externalFileId,
    publicUrl,
    status,
    verifiedAt,
    expiresAt,
    lastError
  ]);
  return res.rows[0];
}

/**
 * Ambil record media staging berdasarkan jobId.
 */
export async function getMediaStagingByJob(tenantId = 'default_tenant', jobId, provider = 'google_drive') {
  const res = await pgQuery(`
    SELECT * FROM publishing_media_staging
    WHERE tenant_id = $1 AND job_id = $2 AND provider = $3
  `, [tenantId, jobId, provider]);
  return res.rows[0] || null;
}

function resolveMediaRetentionPolicy({
  publishedGraceHours = process.env.PUBLISHING_STAGING_PUBLISHED_GRACE_HOURS,
  cancelledGraceHours = process.env.PUBLISHING_STAGING_CANCELLED_GRACE_HOURS,
  failedRetentionDays = process.env.PUBLISHING_STAGING_FAILED_RETENTION_DAYS
} = {}) {
  const parsedPublished = Number.parseInt(publishedGraceHours ?? '2', 10);
  const parsedCancelled = Number.parseInt(cancelledGraceHours ?? '1', 10);
  const parsedFailed = Number.parseInt(failedRetentionDays ?? '3', 10);

  return {
    publishedHours: Number.isFinite(parsedPublished) && parsedPublished >= 0 ? parsedPublished : 2,
    cancelledHours: Number.isFinite(parsedCancelled) && parsedCancelled >= 0 ? parsedCancelled : 1,
    failedDays: Number.isFinite(parsedFailed) && parsedFailed >= 0 ? parsedFailed : 3
  };
}

/**
 * Ambil daftar file media staging yang sudah aman dihapus berdasarkan status job,
 * masa retensi/grace period, dan ref-counting lintas sibling job yang berbagi external_file_id.
 */
export async function listExpiredMediaStaging(limit = 50, policyOverrides = {}) {
  const { publishedHours, cancelledHours, failedDays } = resolveMediaRetentionPolicy(policyOverrides);
  const tenantIds = Array.isArray(policyOverrides.tenantIds) && policyOverrides.tenantIds.length > 0
    ? policyOverrides.tenantIds.map(String)
    : null;

  const res = await pgQuery(`
    WITH staging_eval AS (
      SELECT
        s.id,
        s.tenant_id,
        s.job_id,
        s.provider,
        s.external_file_id,
        s.public_url,
        s.status,
        s.verified_at,
        s.expires_at,
        s.deleted_at,
        s.last_error,
        s.created_at,
        s.updated_at,
        j.status AS job_status,
        (
          j.status IN ('published', 'draft_created', 'cancelled', 'failed', 'needs_review')
          AND (
            s.expires_at <= CURRENT_TIMESTAMP
            OR (
              j.status IN ('published', 'draft_created')
              AND COALESCE(j.published_at, j.updated_at, s.verified_at, s.created_at)
                  <= CURRENT_TIMESTAMP - ($2::text || ' hours')::INTERVAL
            )
            OR (
              j.status = 'cancelled'
              AND COALESCE(j.cancelled_at, j.updated_at, s.verified_at, s.created_at)
                  <= CURRENT_TIMESTAMP - ($3::text || ' hours')::INTERVAL
            )
            OR (
              j.status IN ('failed', 'needs_review')
              AND COALESCE(j.updated_at, s.verified_at, s.created_at)
                  <= CURRENT_TIMESTAMP - ($4::text || ' days')::INTERVAL
            )
          )
        ) AS is_cleanup_eligible,
        COALESCE(j.published_at, j.cancelled_at, j.updated_at, s.expires_at) AS cleanup_order_at
      FROM publishing_media_staging s
      JOIN publishing_jobs j ON j.id = s.job_id
      WHERE s.deleted_at IS NULL
        AND ($5::text[] IS NULL OR s.tenant_id = ANY($5::text[]))
    )
    SELECT
      id, tenant_id, job_id, provider, external_file_id, public_url, status,
      verified_at, expires_at, deleted_at, last_error, created_at, updated_at, job_status
    FROM staging_eval e
    WHERE e.is_cleanup_eligible = TRUE
      AND NOT EXISTS (
        SELECT 1
        FROM staging_eval b
        WHERE b.provider = e.provider
          AND b.external_file_id = e.external_file_id
          AND b.is_cleanup_eligible = FALSE
      )
    ORDER BY e.cleanup_order_at ASC
    LIMIT $1
  `, [limit, String(publishedHours), String(cancelledHours), String(failedDays), tenantIds]);
  return res.rows;
}

/**
 * Tandai record media staging sebagai telah dihapus.
 */
export async function markMediaStagingDeleted(id) {
  const res = await pgQuery(`
    UPDATE publishing_media_staging
    SET deleted_at = CURRENT_TIMESTAMP, status = 'deleted', updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING *
  `, [id]);
  return res.rows[0] || null;
}

/**
 * Tandai seluruh record media staging yang berbagi external_file_id yang sama sebagai telah dihapus.
 */
export async function markMediaStagingDeletedByExternalFile(provider, externalFileId) {
  const res = await pgQuery(`
    UPDATE publishing_media_staging
    SET deleted_at = CURRENT_TIMESTAMP, status = 'deleted', updated_at = CURRENT_TIMESTAMP
    WHERE provider = $1 AND external_file_id = $2 AND deleted_at IS NULL
    RETURNING *
  `, [provider, externalFileId]);
  return res.rows;
}

