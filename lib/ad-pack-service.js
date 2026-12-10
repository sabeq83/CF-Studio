/**
 * Ad Creative Pack Export Service
 * Validates that every creative asset is approved, stages files fail-closed
 * to Google Drive (verified HTTP 200), persists ad_creative_packs, and
 * emits a Paperclip Advertiser-ready manifest JSON.
 */

import crypto from 'crypto';
import { pgQuery } from './db-pg.js';
import { stageMediaToDrive } from './publishing-drive-staging.js';

function parseJsonSafe(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function normalizeRequestedItemRefs({ itemIds = [], staticIds = [], carouselIds = [], remotionIds = [] } = {}) {
  const refs = [];
  const seen = new Set();

  const pushRef = (raw, explicitKind = null) => {
    if (!raw) return;
    const id = typeof raw === 'object' ? String(raw.id || raw.content_id || '').trim() : String(raw).trim();
    const kind = typeof raw === 'object' && raw.kind ? String(raw.kind).trim() : explicitKind;
    if (!id || seen.has(id)) return;
    seen.add(id);
    refs.push({ id, kind });
  };

  if (Array.isArray(itemIds)) itemIds.forEach(item => pushRef(item, null));
  if (Array.isArray(staticIds)) staticIds.forEach(id => pushRef(id, 'static'));
  if (Array.isArray(carouselIds)) carouselIds.forEach(id => pushRef(id, 'carousel'));
  if (Array.isArray(remotionIds)) remotionIds.forEach(id => pushRef(id, 'remotion'));
  return refs;
}

function isApprovedStatus(status) {
  const clean = String(status || '').trim().toLowerCase();
  return clean === 'approved' || clean === 'approved ready' || clean === 'published';
}

export async function listAdCreativePacks(
  tenantId,
  { brandId = null, productId = null, allowedBrandIds = null, limit = 30, offset = 0 } = {}
) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const conditions = ['tenant_id = $1'];
  const params = [tenantId];
  let idx = 2;

  if (brandId && brandId !== 'all') {
    conditions.push(`brand_id = $${idx++}`);
    params.push(brandId);
  }
  if (productId) {
    conditions.push(`product_id = $${idx++}`);
    params.push(productId);
  }
  if (Array.isArray(allowedBrandIds)) {
    if (allowedBrandIds.length === 0) return { total: 0, items: [] };
    conditions.push(`brand_id = ANY($${idx++}::text[])`);
    params.push(allowedBrandIds);
  }

  const whereSql = conditions.join(' AND ');
  const countRes = await pgQuery(`SELECT COUNT(*)::int AS total FROM ad_creative_packs WHERE ${whereSql}`, params);
  const rowsRes = await pgQuery(
    `SELECT * FROM ad_creative_packs WHERE ${whereSql} ORDER BY created_at DESC LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, safeLimit, safeOffset]
  );

  return {
    total: countRes.rows[0]?.total || 0,
    items: (rowsRes.rows || []).map(row => ({
      ...row,
      items_json: parseJsonSafe(row.items_json, []),
      drive_manifest_json: parseJsonSafe(row.drive_manifest_json, {})
    }))
  };
}

export async function exportAdPack(
  {
    tenantId,
    brandId,
    productId = null,
    packName,
    angleTag = null,
    itemIds = [],
    staticIds = [],
    carouselIds = [],
    remotionIds = [],
    createdBy = 'operator'
  },
  { queryFn = pgQuery, stageToDriveFn = stageMediaToDrive } = {}
) {
  const cleanBrandId = String(brandId || '').trim();
  const cleanPackName = String(packName || '').trim();
  if (!cleanBrandId) {
    const err = new Error('brand_id wajib diisi.');
    err.code = 'AD_PACK_BRAND_REQUIRED';
    err.status = 400;
    throw err;
  }
  if (!cleanPackName) {
    const err = new Error('pack_name wajib diisi.');
    err.code = 'AD_PACK_NAME_REQUIRED';
    err.status = 400;
    throw err;
  }

  const refs = normalizeRequestedItemRefs({ itemIds, staticIds, carouselIds, remotionIds });
  if (refs.length === 0) {
    const err = new Error('Minimal 1 item kreatif (static_id / carousel_id / remotion_id / item_ids) wajib disertakan untuk ekspor Ad Pack.');
    err.code = 'AD_PACK_EMPTY_ITEMS';
    err.status = 400;
    throw err;
  }

  const resolvedMediaQueue = [];
  const verifiedItemsSummary = [];
  let inferredProductId = productId ? String(productId).trim() : null;

  for (const ref of refs) {
    const isCarouselGuess = ref.kind === 'carousel' || ref.id.startsWith('car_') || ref.id.startsWith('cf_car_');
    const isStaticGuess = ref.kind === 'static' || ref.id.startsWith('stc_') || ref.id.startsWith('cf_stc_');
    const isRemotionGuess = ref.kind === 'remotion' || ref.id.startsWith('rem_') || ref.id.startsWith('cf_rem_');

    let matchedRow = null;
    let matchedKind = null;

    if (!isCarouselGuess && !isRemotionGuess) {
      const sRes = await queryFn(
        `SELECT id, tenant_id, brand_id, product_id, layout_template_key, aspect_ratio, angle_tag,
                purpose, title, media_url, approval_status, content_flow_id
         FROM static_projects
         WHERE tenant_id = $1 AND (id = $2 OR content_flow_id = $2)
         LIMIT 1`,
        [tenantId, ref.id]
      );
      if (sRes?.rows?.[0]) {
        matchedRow = sRes.rows[0];
        matchedKind = 'static';
      }
    }

    if (!matchedRow && !isStaticGuess && !isRemotionGuess) {
      const cRes = await queryFn(
        `SELECT id, tenant_id, brand_id, layout_template_key, title, media_urls_json, approval_status, content_flow_id
         FROM carousel_projects
         WHERE tenant_id = $1 AND (id = $2 OR content_flow_id = $2)
         LIMIT 1`,
        [tenantId, ref.id]
      );
      if (cRes?.rows?.[0]) {
        matchedRow = cRes.rows[0];
        matchedKind = 'carousel';
      }
    }

    if (!matchedRow && !isStaticGuess && !isCarouselGuess) {
      const rRes = await queryFn(
        `SELECT id, tenant_id, brand_id, product_id, composition_key, aspect_ratios_json, angle_tag,
                purpose, title, output_urls_json, approval_status, render_status, content_flow_ids_json
         FROM remotion_projects
         WHERE tenant_id = $1 AND (
           id = $2
           OR EXISTS (
             SELECT 1 FROM jsonb_each_text(COALESCE(content_flow_ids_json, '{}'::jsonb)) kv
             WHERE kv.value = $2
           )
         )
         LIMIT 1`,
        [tenantId, ref.id]
      );
      if (rRes?.rows?.[0]) {
        matchedRow = rRes.rows[0];
        matchedKind = 'remotion';
      }
    }

    if (!matchedRow) {
      const cfRes = await queryFn(
        `SELECT id, tenant_id, brand_profile_id, source_type, campaign_title, url_asset, pipeline_status
         FROM content_flow_items
         WHERE tenant_id = $1 AND (id = $2 OR video_id = $2 OR source_item_id = $2)
         LIMIT 1`,
        [tenantId, ref.id]
      );
      if (cfRes?.rows?.[0]) {
        matchedRow = cfRes.rows[0];
        matchedKind = 'content_flow';
      }
    }

    if (!matchedRow) {
      const err = new Error(`Aset kreatif "${ref.id}" tidak ditemukan di tenant ini.`);
      err.code = 'AD_PACK_ITEM_NOT_FOUND';
      err.status = 404;
      throw err;
    }

    const rowBrandId = matchedRow.brand_id || matchedRow.brand_profile_id || cleanBrandId;
    if (rowBrandId && rowBrandId !== cleanBrandId) {
      const err = new Error(`Aset kreatif "${ref.id}" milik brand "${rowBrandId}", bukan "${cleanBrandId}".`);
      err.code = 'AD_PACK_BRAND_MISMATCH';
      err.status = 400;
      throw err;
    }

    const approvalVal = matchedKind === 'content_flow'
      ? matchedRow.pipeline_status
      : matchedRow.approval_status;
    if (!isApprovedStatus(approvalVal)) {
      const err = new Error(
        `Aset kreatif "${ref.id}" belum berstatus approved (status saat ini: ${approvalVal || 'unknown'}). Semua aset Ad Pack wajib approved sebelum diekspor ke Google Drive.`
      );
      err.code = matchedKind === 'remotion' ? 'REMOTION_NOT_APPROVED' : 'AD_PACK_ITEM_NOT_APPROVED';
      err.status = 409;
      throw err;
    }

    if (matchedKind === 'static') {
      if (!inferredProductId && matchedRow.product_id) {
        inferredProductId = matchedRow.product_id;
      }
      if (!matchedRow.media_url) {
        const err = new Error(`Aset statis "${matchedRow.id}" belum memiliki media_url hasil render.`);
        err.code = 'AD_PACK_MEDIA_MISSING';
        err.status = 409;
        throw err;
      }
      const resolvedItem = {
        ref_id: matchedRow.id,
        kind: 'static',
        format: matchedRow.purpose === 'paid_ad' ? 'static_ad' : 'static_post',
        aspect_ratio: matchedRow.aspect_ratio || '4:5',
        angle_tag: matchedRow.angle_tag || angleTag || null,
        layout_template_key: matchedRow.layout_template_key,
        title: matchedRow.title,
        media_type: 'image',
        source_url: matchedRow.media_url
      };
      resolvedMediaQueue.push(resolvedItem);
      verifiedItemsSummary.push({
        id: matchedRow.id,
        kind: 'static',
        aspect_ratio: resolvedItem.aspect_ratio,
        angle_tag: resolvedItem.angle_tag,
        approval_status: matchedRow.approval_status
      });
    } else if (matchedKind === 'carousel') {
      const urls = parseJsonSafe(matchedRow.media_urls_json, []);
      if (!Array.isArray(urls) || urls.length === 0) {
        const err = new Error(`Carousel "${matchedRow.id}" belum memiliki slide gambar hasil render.`);
        err.code = 'AD_PACK_MEDIA_MISSING';
        err.status = 409;
        throw err;
      }
      urls.forEach((slideUrl, idx) => {
        resolvedMediaQueue.push({
          ref_id: `${matchedRow.id}_slide_${idx + 1}`,
          parent_id: matchedRow.id,
          kind: 'carousel_slide',
          format: 'carousel_album_slide',
          slide_number: idx + 1,
          aspect_ratio: '4:5',
          angle_tag: angleTag || null,
          layout_template_key: matchedRow.layout_template_key,
          title: `${matchedRow.title} (Slide ${idx + 1})`,
          media_type: 'image',
          source_url: slideUrl
        });
      });
      verifiedItemsSummary.push({
        id: matchedRow.id,
        kind: 'carousel',
        slide_count: urls.length,
        aspect_ratio: '4:5',
        angle_tag: angleTag || null,
        approval_status: matchedRow.approval_status
      });
    } else if (matchedKind === 'remotion') {
      if (!inferredProductId && matchedRow.product_id) {
        inferredProductId = matchedRow.product_id;
      }
      const outputUrls = parseJsonSafe(matchedRow.output_urls_json, {});
      const entries = Object.entries(outputUrls || {}).filter(([, url]) => Boolean(url));
      if (entries.length === 0) {
        const err = new Error(`Video Remotion "${matchedRow.id}" belum memiliki output MP4 hasil render.`);
        err.code = 'AD_PACK_MEDIA_MISSING';
        err.status = 409;
        throw err;
      }
      entries.forEach(([ratio, videoUrl]) => {
        resolvedMediaQueue.push({
          ref_id: `${matchedRow.id}_${ratio.replace(':', 'x')}`,
          parent_id: matchedRow.id,
          kind: 'remotion',
          format: 'remotion_video',
          aspect_ratio: ratio,
          angle_tag: matchedRow.angle_tag || angleTag || null,
          composition_key: matchedRow.composition_key,
          title: `${matchedRow.title} (${ratio})`,
          media_type: 'video',
          source_url: videoUrl
        });
      });
      verifiedItemsSummary.push({
        id: matchedRow.id,
        kind: 'remotion',
        aspect_ratios: entries.map(([ratio]) => ratio),
        angle_tag: matchedRow.angle_tag || angleTag || null,
        approval_status: matchedRow.approval_status
      });
    } else {
      const mediaUrl = matchedRow.url_asset;
      if (!mediaUrl) {
        const err = new Error(`ContentFlow item "${matchedRow.id}" belum memiliki url_asset.`);
        err.code = 'AD_PACK_MEDIA_MISSING';
        err.status = 409;
        throw err;
      }
      const isVideo = /\.(mp4|mov|webm)(\?|$)/i.test(mediaUrl);
      resolvedMediaQueue.push({
        ref_id: matchedRow.id,
        kind: 'content_flow',
        format: matchedRow.source_type || (isVideo ? 'video_ad' : 'static_ad'),
        aspect_ratio: isVideo ? '9:16' : '4:5',
        angle_tag: angleTag || null,
        title: matchedRow.campaign_title || matchedRow.id,
        media_type: isVideo ? 'video' : 'image',
        source_url: mediaUrl
      });
      verifiedItemsSummary.push({
        id: matchedRow.id,
        kind: 'content_flow',
        approval_status: matchedRow.pipeline_status
      });
    }
  }

  let lpUrl = null;
  if (inferredProductId) {
    const pRes = await queryFn(
      `SELECT id, product_name, product_type, product_meta_json
       FROM product_extractions
       WHERE tenant_id = $1 AND id = $2
       LIMIT 1`,
      [tenantId, inferredProductId]
    );
    const prod = pRes?.rows?.[0] || null;
    if (prod) {
      const meta = parseJsonSafe(prod.product_meta_json, {});
      lpUrl = meta?.funnel?.lp_url || meta?.lp_url || null;
    }
  }

  const packId = `adp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const stagedEntries = [];

  for (let i = 0; i < resolvedMediaQueue.length; i++) {
    const item = resolvedMediaQueue[i];
    const stageJob = {
      id: `${packId}_${i + 1}`,
      tenant_id: tenantId,
      content_id: item.ref_id,
      media_type: item.media_type,
      media_url_snapshot: item.source_url,
      platform: 'meta_ads'
    };

    const uploaded = await stageToDriveFn(stageJob);
    if (!uploaded?.directDownloadUrl) {
      const err = new Error(`Staging Google Drive gagal menghasilkan URL langsung untuk "${item.ref_id}".`);
      err.code = 'AD_PACK_DRIVE_STAGING_FAILED';
      err.status = 502;
      throw err;
    }

    stagedEntries.push({
      ref_id: item.ref_id,
      ...(item.parent_id ? { parent_id: item.parent_id } : {}),
      ...(item.slide_number ? { slide_number: item.slide_number } : {}),
      format: item.format,
      aspect_ratio: item.aspect_ratio,
      angle_tag: item.angle_tag || angleTag || null,
      title: item.title,
      lp_url: lpUrl,
      drive_file_id: uploaded.fileId || null,
      drive_url: uploaded.directDownloadUrl,
      source_url: item.source_url,
      http_verified: 200,
      reused: Boolean(uploaded.reused)
    });
  }

  const manifest = {
    pack_id: packId,
    pack_name: cleanPackName,
    brand_id: cleanBrandId,
    product_id: inferredProductId,
    angle_tag: angleTag || null,
    lp_url: lpUrl,
    verified_http_200: true,
    asset_count: stagedEntries.length,
    drive_urls: stagedEntries,
    created_at: new Date().toISOString()
  };

  const insertRes = await queryFn(
    `INSERT INTO ad_creative_packs (
      id, tenant_id, brand_id, product_id, pack_name, angle_tag,
      items_json, drive_manifest_json, status, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, 'exported', $9)
    RETURNING *`,
    [
      packId,
      tenantId,
      cleanBrandId,
      inferredProductId,
      cleanPackName,
      angleTag || null,
      JSON.stringify(verifiedItemsSummary),
      JSON.stringify(manifest),
      createdBy
    ]
  );

  const row = insertRes?.rows?.[0] || {
    id: packId,
    tenant_id: tenantId,
    brand_id: cleanBrandId,
    product_id: inferredProductId,
    pack_name: cleanPackName,
    angle_tag: angleTag || null,
    items_json: verifiedItemsSummary,
    drive_manifest_json: manifest,
    status: 'exported',
    created_by: createdBy
  };

  return {
    pack_id: packId,
    status: row.status || 'exported',
    manifest,
    pack: {
      ...row,
      items_json: parseJsonSafe(row.items_json, verifiedItemsSummary),
      drive_manifest_json: parseJsonSafe(row.drive_manifest_json, manifest)
    }
  };
}
