import crypto from 'crypto';
import { pgQuery, withPgTransaction } from './db-pg.js';
import { tenantContext } from './tenant-context.js';
import { normalizeProductUrl } from './product-url-normalizer.js';
import { createProduct } from './product-repository.js';
import { getBrandProduct, upsertBrandProduct } from './brand-product-repository.js';
import { classifyProductPromoRole } from './blueprint-product-matcher-shared.js';
import { saveCleanProductImage, saveRawProductImage } from './product-image-storage.js';
import { generateValidatedProductCopy, validateProductCopy } from './research-copywriter.js';
import {
  loadResearchImageBuffer,
  persistResearchPhotoFromInput,
  toResearchImageProxyUrl
} from './research-image-service.js';
import {
  dispatchStudioForItems,
  pollResearchStudioBatch,
  resolveActiveItemSourcePhoto
} from './research-studio-service.js';
import {
  buildResearchReportRows,
  resolveReportScope,
  serializeResearchReportCsv
} from './research-report-csv.js';

function makeError(message, status = 400, code = 'RESEARCH_ERROR') {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function timingSafeHexEqual(leftHex, rightHex) {
  if (!leftHex || !rightHex || leftHex.length !== rightHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(leftHex, 'utf8'), Buffer.from(rightHex, 'utf8'));
}

export function sanitizeBatchRow(row) {
  if (!row) return null;
  const { batch_token_hash, ...rest } = row;
  return rest;
}

export function serializeResearchItem(row) {
  if (!row) return null;
  const rawPhoto = row.raw_photo_url || null;
  const uploadedPhoto = row.uploaded_photo_url || null;
  const cleanPhoto = row.clean_photo_url || null;
  const activeSource = resolveActiveItemSourcePhoto(row);
  return {
    ...row,
    raw_photo_proxy_url: toResearchImageProxyUrl(rawPhoto),
    uploaded_photo_proxy_url: toResearchImageProxyUrl(uploadedPhoto),
    clean_photo_proxy_url: toResearchImageProxyUrl(cleanPhoto),
    active_source_proxy_url: toResearchImageProxyUrl(activeSource)
  };
}

export async function verifyBatchToken(batchId, authHeader) {
  const match = String(authHeader || '').match(/^Bearer\s+(.+)$/i);
  const rawToken = match ? match[1].trim() : '';
  if (!rawToken) {
    throw makeError('Authorization Bearer batchToken wajib disertakan.', 401, 'MISSING_BATCH_TOKEN');
  }

  const res = await pgQuery('SELECT * FROM research_batches WHERE id = $1 LIMIT 1', [batchId]);
  const batch = res.rows[0];
  if (!batch) {
    throw makeError('Batch riset tidak ditemukan.', 404, 'BATCH_NOT_FOUND');
  }

  const presentedHash = sha256Hex(rawToken);
  if (!timingSafeHexEqual(presentedHash, batch.batch_token_hash)) {
    throw makeError('Token batch tidak valid untuk batch ini.', 403, 'INVALID_BATCH_TOKEN');
  }

  if (batch.token_expires_at && new Date(batch.token_expires_at) <= new Date()) {
    throw makeError('Token batch sudah kedaluwarsa.', 401, 'EXPIRED_BATCH_TOKEN');
  }

  return batch;
}

export async function createResearchBatch({
  tenantId,
  brandId = null,
  createdBy = null,
  inputMode = 'keywords',
  executionMode = 'manual_review',
  marketplace = 'auto',
  tag1 = '',
  name = '',
  config = {}
}) {
  if (!tenantId || tenantId === '__none__') {
    throw makeError('Tenant operasional wajib dipilih.', 403, 'TENANT_REQUIRED');
  }
  if (!['keywords', 'urls'].includes(inputMode)) {
    throw makeError('input_mode wajib "keywords" atau "urls".', 400, 'INVALID_INPUT_MODE');
  }
  if (!['full_auto', 'manual_review'].includes(executionMode)) {
    throw makeError('execution_mode wajib "full_auto" atau "manual_review".', 400, 'INVALID_EXECUTION_MODE');
  }

  let normalizedBrandId = String(brandId || '').trim() || null;
  if (normalizedBrandId) {
    const brandCheck = await pgQuery(
      'SELECT id FROM brand_profiles WHERE id = $1 AND tenant_id = $2 LIMIT 1',
      [normalizedBrandId, tenantId]
    );
    if (!brandCheck.rowCount) {
      throw makeError('Brand profile tidak ditemukan pada tenant aktif.', 404, 'BRAND_NOT_FOUND');
    }
  }

  const batchId = `rb_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const res = await pgQuery(
    `INSERT INTO research_batches (
      id, tenant_id, brand_id, name, input_mode, execution_mode, marketplace,
      tag_1, config, status, batch_token_hash, token_expires_at, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, 'created', $10, $11, $12)
    RETURNING *`,
    [
      batchId,
      tenantId,
      normalizedBrandId,
      String(name || '').trim() || null,
      inputMode,
      executionMode,
      String(marketplace || 'auto').trim() || 'auto',
      String(tag1 || '').trim() || null,
      JSON.stringify(config || {}),
      tokenHash,
      expiresAt,
      createdBy || null
    ]
  );

  return {
    batch: sanitizeBatchRow(res.rows[0]),
    batchToken: rawToken
  };
}

export async function listResearchBatches({ tenantId, limit = 30 }) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const res = await pgQuery(
    `SELECT b.*,
            bp.brand_name,
            (SELECT COUNT(*)::int FROM research_items ri WHERE ri.batch_id = b.id) AS item_count,
            (SELECT COUNT(*)::int FROM research_items ri WHERE ri.batch_id = b.id AND ri.published_product_id IS NOT NULL) AS published_count
     FROM research_batches b
     LEFT JOIN brand_profiles bp ON bp.id = b.brand_id AND bp.tenant_id = b.tenant_id
     WHERE b.tenant_id = $1
     ORDER BY b.created_at DESC
     LIMIT $2`,
    [tenantId, safeLimit]
  );
  return res.rows.map(sanitizeBatchRow);
}

export async function getResearchBatchDetail({
  batchId,
  tenantId,
  pollStudio = true,
  studioDeps = {}
}) {
  const batchRes = await pgQuery(
    `SELECT b.*, bp.brand_name
     FROM research_batches b
     LEFT JOIN brand_profiles bp ON bp.id = b.brand_id AND bp.tenant_id = b.tenant_id
     WHERE b.id = $1 AND b.tenant_id = $2
     LIMIT 1`,
    [batchId, tenantId]
  );
  if (!batchRes.rowCount) {
    throw makeError('Batch riset tidak ditemukan.', 404, 'BATCH_NOT_FOUND');
  }

  let batch = batchRes.rows[0];
  if (pollStudio && batch.status === 'processing_studio') {
    await pollResearchStudioBatch(batchId, tenantId, { studioDeps });
    const refreshed = await pgQuery(
      `SELECT b.*, bp.brand_name
       FROM research_batches b
       LEFT JOIN brand_profiles bp ON bp.id = b.brand_id AND bp.tenant_id = b.tenant_id
       WHERE b.id = $1 AND b.tenant_id = $2
       LIMIT 1`,
      [batchId, tenantId]
    );
    if (refreshed.rowCount) batch = refreshed.rows[0];
  }

  const itemsRes = await pgQuery(
    `SELECT * FROM research_items
     WHERE batch_id = $1 AND tenant_id = $2
     ORDER BY query_id ASC NULLS LAST, rank ASC NULLS LAST, created_at ASC`,
    [batchId, tenantId]
  );

  return {
    batch: sanitizeBatchRow(batch),
    items: itemsRes.rows.map(serializeResearchItem)
  };
}

async function findCatalogDuplicateId(tenantId, urls = []) {
  const candidates = Array.from(
    new Set(
      urls
        .filter(Boolean)
        .flatMap((u) => {
          const raw = String(u).trim();
          const norm = normalizeProductUrl(raw);
          return [raw, norm].filter(Boolean);
        })
    )
  );
  if (!candidates.length) return null;

  const res = await pgQuery(
    `SELECT id FROM product_extractions
     WHERE tenant_id = $1
       AND (normalized_source_url = ANY($2::text[]) OR source_url = ANY($2::text[]))
     ORDER BY created_at DESC
     LIMIT 1`,
    [tenantId, candidates]
  );
  return res.rows[0]?.id || null;
}

export async function ingestResearchItem({
  batch,
  payload,
  copyDeps = {},
  fetchImpl = globalThis.fetch
}) {
  const itemKey = String(payload?.item_key || payload?.source_url || '').trim();
  if (!itemKey) {
    throw makeError('item_key atau source_url wajib diisi.', 400, 'INVALID_ITEM_KEY');
  }

  const tenantId = batch.tenant_id;
  const existingRes = await pgQuery(
    'SELECT * FROM research_items WHERE batch_id = $1 AND item_key = $2 LIMIT 1',
    [batch.id, itemKey]
  );
  const existing = existingRes.rows[0] || null;
  const itemId = existing?.id || `ri_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  const sourceUrl = String(payload?.source_url || existing?.source_url || '').trim() || null;
  const canonicalUrl = String(payload?.canonical_url || existing?.canonical_url || sourceUrl || '').trim() || null;
  const normalizedSourceUrl = normalizeProductUrl(canonicalUrl || sourceUrl || '') || null;
  const duplicateProductId = await findCatalogDuplicateId(tenantId, [sourceUrl, canonicalUrl, payload?.url_produk_lengkap]);

  // Preserve saved local photo on re-sync (for example, late Shopee affiliate_link sync without photo_base64).
  let rawPhotoUrl = existing?.raw_photo_url || null;
  if (!rawPhotoUrl) {
    const selectedPhoto = payload?.selected_photo || {};
    if (selectedPhoto.photo_base64) {
      const saved = await persistResearchPhotoFromInput({
        tenantId,
        batchId: batch.id,
        itemId,
        kind: 'raw',
        photoBase64: selectedPhoto.photo_base64,
        fetchImpl
      });
      if (saved) rawPhotoUrl = saved.relativePath;
    } else if (selectedPhoto.photo_url) {
      try {
        const saved = await persistResearchPhotoFromInput({
          tenantId,
          batchId: batch.id,
          itemId,
          kind: 'raw',
          photoUrl: selectedPhoto.photo_url,
          fetchImpl
        });
        if (saved) rawPhotoUrl = saved.relativePath;
      } catch {
        rawPhotoUrl = selectedPhoto.photo_url;
      }
    }
  }

  const galleryUrls = Array.isArray(payload?.gallery_urls) && payload.gallery_urls.length > 0
    ? payload.gallery_urls
    : (existing?.gallery_urls || []);
  const galleryScores = Array.isArray(payload?.gallery_scores) && payload.gallery_scores.length > 0
    ? payload.gallery_scores
    : (existing?.gallery_scores || []);

  const itemStatus = String(payload?.status || existing?.status || 'complete').trim();
  const rawProduct = payload?.raw_product && typeof payload.raw_product === 'object'
    ? payload.raw_product
    : (existing?.raw_product || {});
  const keywordLabel = payload?.keyword_label !== undefined
    ? String(payload.keyword_label || '')
    : (existing?.keyword_label || '');

  // Preserve existing copy_draft on re-sync so user/AI copy is never clobbered.
  let copyDraft = existing?.copy_draft || null;
  let copyWarnings = Array.isArray(existing?.copy_warnings) ? existing.copy_warnings : [];
  let copyErrors = Array.isArray(existing?.copy_errors) ? existing.copy_errors : [];

  if (!copyDraft) {
    if (payload?.copy_draft && typeof payload.copy_draft === 'object') {
      const check = validateProductCopy(rawProduct, payload.copy_draft);
      copyDraft = check.draft || payload.copy_draft;
      copyWarnings = [...new Set([...(payload.copy_warnings || []), ...(check.warnings || [])])];
      copyErrors = check.errors || [];
    } else if (['complete', 'partial'].includes(itemStatus) && batch.config?.ai !== false && rawProduct?.name) {
      try {
        const copyRes = await generateValidatedProductCopy({
          product: rawProduct,
          keyword: keywordLabel,
          tenantId,
          fetchImpl,
          ...copyDeps
        });
        copyDraft = copyRes.draft;
        copyWarnings = copyRes.warnings || [];
        copyErrors = copyRes.valid ? [] : (copyRes.errors || []);
      } catch (copyErr) {
        copyWarnings = [`Copy AI tertunda: ${copyErr.message}`];
      }
    }
  }

  const selectedPhotoIndex = existing
    ? existing.selected_photo_index
    : (Number.isInteger(payload?.selected_photo?.photo_index) ? payload.selected_photo.photo_index : 0);
  const selectedPhotoSource = existing ? existing.selected_photo_source : 'scrape';
  const studioMode = existing ? existing.studio_mode : 'clean';

  const affiliateLink = payload?.affiliate_link
    ? String(payload.affiliate_link).trim()
    : (existing?.affiliate_link || null);
  const affiliateTag = payload?.affiliate_tag
    ? String(payload.affiliate_tag).trim()
    : (existing?.affiliate_tag || batch.tag_1 || null);
  const affiliateError = payload?.affiliate_error !== undefined
    ? (String(payload.affiliate_error || '').trim() || null)
    : (existing?.affiliate_error || null);

  const upsertRes = await pgQuery(
    `INSERT INTO research_items (
      id, batch_id, tenant_id, item_key, query_id, rank, position, keyword_label,
      input_url, source_url, canonical_url, normalized_source_url, url_produk_lengkap,
      marketplace, input_context, raw_product, raw_photo_url, gallery_urls, gallery_scores,
      selected_photo_index, selected_photo_source, studio_mode, copy_draft, copy_warnings,
      copy_errors, duplicate_product_id, affiliate_link, affiliate_tag, affiliate_error,
      status, error
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, $12, $13,
      $14, $15::jsonb, $16::jsonb, $17, $18::jsonb, $19::jsonb,
      $20, $21, $22, $23::jsonb, $24::jsonb,
      $25::jsonb, $26, $27, $28, $29,
      $30, $31
    )
    ON CONFLICT (batch_id, item_key) DO UPDATE SET
      query_id = COALESCE(EXCLUDED.query_id, research_items.query_id),
      rank = COALESCE(EXCLUDED.rank, research_items.rank),
      position = COALESCE(EXCLUDED.position, research_items.position),
      keyword_label = COALESCE(NULLIF(EXCLUDED.keyword_label, ''), research_items.keyword_label),
      source_url = COALESCE(EXCLUDED.source_url, research_items.source_url),
      canonical_url = COALESCE(EXCLUDED.canonical_url, research_items.canonical_url),
      normalized_source_url = COALESCE(EXCLUDED.normalized_source_url, research_items.normalized_source_url),
      url_produk_lengkap = COALESCE(NULLIF(EXCLUDED.url_produk_lengkap, ''), research_items.url_produk_lengkap),
      raw_photo_url = COALESCE(research_items.raw_photo_url, EXCLUDED.raw_photo_url),
      copy_draft = COALESCE(research_items.copy_draft, EXCLUDED.copy_draft),
      copy_warnings = CASE WHEN research_items.copy_draft IS NOT NULL THEN research_items.copy_warnings ELSE EXCLUDED.copy_warnings END,
      copy_errors = CASE WHEN research_items.copy_draft IS NOT NULL THEN research_items.copy_errors ELSE EXCLUDED.copy_errors END,
      duplicate_product_id = COALESCE(EXCLUDED.duplicate_product_id, research_items.duplicate_product_id),
      affiliate_link = COALESCE(NULLIF(EXCLUDED.affiliate_link, ''), research_items.affiliate_link),
      affiliate_tag = COALESCE(NULLIF(EXCLUDED.affiliate_tag, ''), research_items.affiliate_tag),
      affiliate_error = EXCLUDED.affiliate_error,
      status = EXCLUDED.status,
      error = COALESCE(NULLIF(EXCLUDED.error, ''), research_items.error),
      updated_at = NOW()
    RETURNING *`,
    [
      itemId,
      batch.id,
      tenantId,
      itemKey,
      payload?.query_id ?? existing?.query_id ?? null,
      payload?.rank ?? existing?.rank ?? null,
      payload?.position ?? existing?.position ?? null,
      keywordLabel,
      payload?.input_url || existing?.input_url || null,
      sourceUrl,
      canonicalUrl,
      normalizedSourceUrl,
      payload?.url_produk_lengkap || existing?.url_produk_lengkap || null,
      payload?.marketplace || existing?.marketplace || null,
      JSON.stringify(payload?.input_context || existing?.input_context || {}),
      JSON.stringify(rawProduct),
      rawPhotoUrl,
      JSON.stringify(galleryUrls),
      JSON.stringify(galleryScores),
      selectedPhotoIndex,
      selectedPhotoSource,
      studioMode,
      copyDraft ? JSON.stringify(copyDraft) : null,
      JSON.stringify(copyWarnings),
      JSON.stringify(copyErrors),
      duplicateProductId,
      affiliateLink,
      affiliateTag,
      affiliateError,
      itemStatus,
      payload?.error || existing?.error || null
    ]
  );

  if (batch.status === 'created') {
    await pgQuery(
      `UPDATE research_batches SET status = 'scraping', updated_at = NOW() WHERE id = $1 AND status = 'created'`,
      [batch.id]
    );
  }

  return serializeResearchItem(upsertRes.rows[0]);
}

export async function completeBatchScrape({
  batch,
  payload = {},
  copyDeps = {},
  studioDeps = {}
}) {
  const tenantId = batch.tenant_id;
  const counts = payload?.counts || {};
  const finishedAt = payload?.finished_at || new Date().toISOString();

  await pgQuery(
    `UPDATE research_batches
     SET counts = $1::jsonb, finished_at = $2, updated_at = NOW()
     WHERE id = $3 AND tenant_id = $4`,
    [JSON.stringify(counts), finishedAt, batch.id, tenantId]
  );

  if (batch.execution_mode === 'manual_review') {
    const updated = await pgQuery(
      `UPDATE research_batches
       SET status = 'awaiting_pre_studio', updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [batch.id, tenantId]
    );
    return {
      batch: sanitizeBatchRow(updated.rows[0]),
      studio_results: []
    };
  }

  // Full Automatic: finish any pending AI copy first, skip duplicates, then queue G-Labs.
  const itemsRes = await pgQuery(
    `SELECT * FROM research_items WHERE batch_id = $1 AND tenant_id = $2 ORDER BY query_id ASC NULLS LAST, rank ASC NULLS LAST`,
    [batch.id, tenantId]
  );
  const items = itemsRes.rows;

  for (const item of items) {
    if (!item.copy_draft && ['complete', 'partial'].includes(item.status) && batch.config?.ai !== false && item.raw_product?.name) {
      try {
        const copyRes = await generateValidatedProductCopy({
          product: item.raw_product,
          keyword: item.keyword_label || '',
          tenantId,
          ...copyDeps
        });
        await pgQuery(
          `UPDATE research_items
           SET copy_draft = $1::jsonb, copy_warnings = $2::jsonb, copy_errors = $3::jsonb, updated_at = NOW()
           WHERE id = $4 AND tenant_id = $5`,
          [
            copyRes.draft ? JSON.stringify(copyRes.draft) : null,
            JSON.stringify(copyRes.warnings || []),
            JSON.stringify(copyRes.valid ? [] : (copyRes.errors || [])),
            item.id,
            tenantId
          ]
        );
        item.copy_draft = copyRes.draft;
      } catch (err) {
        await pgQuery(
          `UPDATE research_items SET copy_warnings = $1::jsonb, updated_at = NOW() WHERE id = $2`,
          [JSON.stringify([`Copy AI tertunda: ${err.message}`]), item.id]
        );
      }
    }
  }

  const eligible = [];
  for (const item of items) {
    if (item.duplicate_product_id || !['complete', 'partial'].includes(item.status)) {
      await pgQuery(
        `UPDATE research_items SET studio_mode = 'skip', studio_status = 'skipped', updated_at = NOW() WHERE id = $1`,
        [item.id]
      );
      continue;
    }
    if (item.included) eligible.push(item);
  }

  const studioResults = await dispatchStudioForItems({
    batchId: batch.id,
    tenantId,
    items: eligible,
    studioDeps
  });

  const finalBatchRes = await pgQuery('SELECT * FROM research_batches WHERE id = $1', [batch.id]);
  return {
    batch: sanitizeBatchRow(finalBatchRes.rows[0]),
    studio_results: studioResults
  };
}

export async function updateResearchItemPhoto({
  batchId,
  itemId,
  tenantId,
  source = null,
  galleryIndex = null,
  uploadBuffer = null,
  studioMode = null,
  studioPromptNote = undefined,
  included = undefined
}) {
  const existingRes = await pgQuery(
    'SELECT * FROM research_items WHERE id = $1 AND batch_id = $2 AND tenant_id = $3 LIMIT 1',
    [itemId, batchId, tenantId]
  );
  if (!existingRes.rowCount) {
    throw makeError('Item riset tidak ditemukan.', 404, 'ITEM_NOT_FOUND');
  }
  const item = existingRes.rows[0];

  let nextUploadedUrl = item.uploaded_photo_url;
  let nextSelectedSource = item.selected_photo_source;
  let nextSelectedIndex = item.selected_photo_index;
  let nextStudioMode = item.studio_mode;

  if (source === 'upload') {
    if (!uploadBuffer) {
      throw makeError('File gambar wajib diunggah untuk mode upload.', 400, 'MISSING_UPLOAD_FILE');
    }
    const saved = await persistResearchPhotoFromInput({
      tenantId,
      batchId,
      itemId,
      kind: 'upload',
      buffer: uploadBuffer
    });
    nextUploadedUrl = saved.relativePath;
    nextSelectedSource = 'upload';
  } else if (source === 'gallery') {
    const idx = Number(galleryIndex);
    const gallery = Array.isArray(item.gallery_urls) ? item.gallery_urls : [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= gallery.length) {
      throw makeError('Indeks galeri tidak valid.', 400, 'INVALID_GALLERY_INDEX');
    }
    nextUploadedUrl = null;
    nextSelectedSource = 'gallery';
    nextSelectedIndex = idx;
  } else if (source === 'scrape') {
    nextUploadedUrl = null;
    nextSelectedSource = 'scrape';
    nextSelectedIndex = 0;
  }

  if (studioMode !== null && studioMode !== undefined) {
    if (!['clean', 'use_original', 'skip'].includes(studioMode)) {
      throw makeError('studio_mode wajib "clean", "use_original", atau "skip".', 400, 'INVALID_STUDIO_MODE');
    }
    nextStudioMode = studioMode;
  }

  const nextNote = studioPromptNote !== undefined
    ? (String(studioPromptNote || '').trim() || null)
    : item.studio_prompt_note;
  const nextIncluded = typeof included === 'boolean' ? included : item.included;

  const updatedRes = await pgQuery(
    `UPDATE research_items
     SET uploaded_photo_url = $1,
         selected_photo_source = $2,
         selected_photo_index = $3,
         studio_mode = $4,
         studio_prompt_note = $5,
         included = $6,
         updated_at = NOW()
     WHERE id = $7 AND batch_id = $8 AND tenant_id = $9
     RETURNING *`,
    [
      nextUploadedUrl,
      nextSelectedSource,
      nextSelectedIndex,
      nextStudioMode,
      nextNote,
      nextIncluded,
      itemId,
      batchId,
      tenantId
    ]
  );

  return serializeResearchItem(updatedRes.rows[0]);
}

export async function startStudioForBatch({
  batchId,
  tenantId,
  itemIds = null,
  studioDeps = {}
}) {
  const detail = await getResearchBatchDetail({ batchId, tenantId, pollStudio: false });
  let targetItems = detail.items;
  if (Array.isArray(itemIds) && itemIds.length > 0) {
    const allowed = new Set(itemIds);
    targetItems = targetItems.filter(it => allowed.has(it.id));
  }
  const studioResults = await dispatchStudioForItems({
    batchId,
    tenantId,
    items: targetItems,
    studioDeps
  });
  const after = await getResearchBatchDetail({ batchId, tenantId, pollStudio: false });
  return {
    ...after,
    studio_results: studioResults
  };
}

export async function regenerateSingleItemStudio({
  batchId,
  itemId,
  tenantId,
  source = null,
  galleryIndex = null,
  uploadBuffer = null,
  studioPromptNote = undefined,
  studioDeps = {}
}) {
  if (source || studioPromptNote !== undefined) {
    await updateResearchItemPhoto({
      batchId,
      itemId,
      tenantId,
      source,
      galleryIndex,
      uploadBuffer,
      studioMode: 'clean',
      studioPromptNote
    });
  } else {
    await updateResearchItemPhoto({
      batchId,
      itemId,
      tenantId,
      studioMode: 'clean'
    });
  }

  const itemRes = await pgQuery(
    'SELECT * FROM research_items WHERE id = $1 AND batch_id = $2 AND tenant_id = $3 LIMIT 1',
    [itemId, batchId, tenantId]
  );
  if (!itemRes.rowCount) {
    throw makeError('Item riset tidak ditemukan.', 404, 'ITEM_NOT_FOUND');
  }
  const studioResults = await dispatchStudioForItems({
    batchId,
    tenantId,
    items: [itemRes.rows[0]],
    studioDeps
  });
  const afterRes = await pgQuery('SELECT * FROM research_items WHERE id = $1', [itemId]);
  return {
    item: serializeResearchItem(afterRes.rows[0]),
    studio_results: studioResults
  };
}

export async function updateResearchItemInline({
  batchId,
  itemId,
  tenantId,
  updates = {}
}) {
  const existingRes = await pgQuery(
    'SELECT * FROM research_items WHERE id = $1 AND batch_id = $2 AND tenant_id = $3 LIMIT 1',
    [itemId, batchId, tenantId]
  );
  if (!existingRes.rowCount) {
    throw makeError('Item riset tidak ditemukan.', 404, 'ITEM_NOT_FOUND');
  }
  const item = existingRes.rows[0];

  let nextDraft = item.copy_draft ? { ...item.copy_draft } : {};
  if (updates.copy_draft && typeof updates.copy_draft === 'object') {
    nextDraft = { ...nextDraft, ...updates.copy_draft };
  }
  const editableCopyKeys = ['nama_final', 'deskripsi_final', 'usp', 'pain_point', 'target_audience', 'kategori', 'tags', 'sumber_klaim', 'relevan_kata_kunci'];
  let touchedCopy = Boolean(updates.copy_draft);
  for (const key of editableCopyKeys) {
    if (updates[key] !== undefined) {
      nextDraft[key] = updates[key];
      touchedCopy = true;
    }
  }

  let nextWarnings = item.copy_warnings || [];
  let nextErrors = item.copy_errors || [];
  if (touchedCopy) {
    const check = validateProductCopy(item.raw_product || {}, nextDraft);
    nextDraft = check.draft || nextDraft;
    nextWarnings = check.warnings || [];
    nextErrors = check.errors || [];
  }

  const nextIncluded = typeof updates.included === 'boolean' ? updates.included : item.included;
  const nextStudioMode = updates.studio_mode && ['clean', 'use_original', 'skip'].includes(updates.studio_mode)
    ? updates.studio_mode
    : item.studio_mode;
  const nextNote = updates.studio_prompt_note !== undefined
    ? (String(updates.studio_prompt_note || '').trim() || null)
    : item.studio_prompt_note;
  const nextAffiliateLink = updates.affiliate_link !== undefined
    ? (String(updates.affiliate_link || '').trim() || null)
    : item.affiliate_link;

  const updated = await pgQuery(
    `UPDATE research_items
     SET copy_draft = $1::jsonb,
         copy_warnings = $2::jsonb,
         copy_errors = $3::jsonb,
         included = $4,
         studio_mode = $5,
         studio_prompt_note = $6,
         affiliate_link = $7,
         updated_at = NOW()
     WHERE id = $8 AND batch_id = $9 AND tenant_id = $10
     RETURNING *`,
    [
      touchedCopy || item.copy_draft ? JSON.stringify(nextDraft) : null,
      JSON.stringify(nextWarnings),
      JSON.stringify(nextErrors),
      nextIncluded,
      nextStudioMode,
      nextNote,
      nextAffiliateLink,
      itemId,
      batchId,
      tenantId
    ]
  );

  return serializeResearchItem(updated.rows[0]);
}

export async function publishResearchBatch({
  batchId,
  tenantId,
  brandId = undefined,
  itemIds = null,
  fetchImpl = globalThis.fetch
}) {
  return await tenantContext.run(tenantId, async () => {
    const detail = await getResearchBatchDetail({ batchId, tenantId, pollStudio: false });
    const batch = detail.batch;
    const targetBrandId = brandId !== undefined ? (String(brandId || '').trim() || null) : (batch.brand_id || null);

    let itemsToPublish = detail.items.filter(it => it.included && !it.published_product_id);
    if (Array.isArray(itemIds) && itemIds.length > 0) {
      const wanted = new Set(itemIds);
      itemsToPublish = itemsToPublish.filter(it => wanted.has(it.id));
    }

    if (!itemsToPublish.length) {
      throw makeError('Tidak ada item siap publish pada batch ini.', 400, 'NO_PUBLISHABLE_ITEMS');
    }

    const publishedResults = [];
    for (const item of itemsToPublish) {
      const draft = item.copy_draft || {};
      const productName = String(draft.nama_final || '').trim();
      const productDescription = String(draft.deskripsi_final || '').trim();
      const usp = String(draft.usp || '').trim();

      if (!productName || !productDescription || !usp) {
        throw makeError(`Item "${item.item_key}" belum memiliki nama_final, deskripsi_final, dan usp lengkap.`, 400, 'INCOMPLETE_COPY_DRAFT');
      }

      const productId = `pe_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const sourceRef = resolveActiveItemSourcePhoto(item);
      const cleanRef = item.studio_mode === 'use_original' ? sourceRef : (item.clean_photo_url || sourceRef);

      let rawCatalogPath = null;
      let rawPhotoSha256 = null;
      if (sourceRef) {
        const rawLoaded = await loadResearchImageBuffer({ sourcePathOrUrl: sourceRef, tenantId, fetchImpl });
        if (rawLoaded?.buffer) {
          const savedRaw = await saveRawProductImage({
            tenantId,
            productId,
            buffer: rawLoaded.buffer,
            originalName: 'research_raw'
          });
          rawCatalogPath = savedRaw.relativePath;
          rawPhotoSha256 = savedRaw.sha256;
        }
      }

      let cleanCatalogPath = rawCatalogPath;
      if (cleanRef) {
        const cleanLoaded = await loadResearchImageBuffer({ sourcePathOrUrl: cleanRef, tenantId, fetchImpl });
        if (cleanLoaded?.buffer) {
          const savedClean = await saveCleanProductImage({
            tenantId,
            productId,
            buffer: cleanLoaded.buffer,
            mimeType: cleanLoaded.mimeType
          });
          cleanCatalogPath = savedClean.relativePath;
        }
      }

      const sourceUrl = item.source_url || item.canonical_url || null;
      const normalizedSourceUrl = sourceUrl ? normalizeProductUrl(sourceUrl) : null;
      const rawResponseJson = JSON.stringify({
        source: 'research_v2',
        usp_source: 'manual',
        usp_approved: true,
        sumber_klaim: draft.sumber_klaim || '',
        research_batch_id: batchId,
        research_item_id: item.id
      });

      const created = await withPgTransaction(async () => {
        const productData = {
          id: productId,
          input_source: sourceUrl || 'Research v2',
          is_url: sourceUrl ? 1 : 0,
          product_name: productName,
          product_description: productDescription,
          unique_selling_point: usp,
          target_audience: draft.target_audience || '',
          pain_point_solved: draft.pain_point || '',
          key_visuals_extracted: JSON.stringify([]),
          raw_response: rawResponseJson,
          category: draft.kategori || null,
          tags: draft.tags || null,
          photo_url: cleanCatalogPath || rawCatalogPath || null,
          source_url: sourceUrl,
          normalized_source_url: normalizedSourceUrl,
          affiliate_link: item.affiliate_link || '',
          raw_description: item.raw_product?.description || productDescription,
          raw_photo_url: rawCatalogPath,
          ...(rawPhotoSha256 ? { raw_photo_sha256: rawPhotoSha256 } : {}),
          clean_photo_url: cleanCatalogPath,
          cleaned_photo_url: cleanCatalogPath,
          active_photo: cleanCatalogPath ? 'clean_photo_url' : (rawCatalogPath ? 'raw_photo_url' : null),
          is_in_packaging: 1,
          packaging_status: 'packaged',
          enrichment_status: 'pending',
          photo_status: 'approved',
          photo_provider: item.studio_mode === 'use_original' ? 'manual_upload' : (item.studio_provider || 'glabs'),
          import_status: 'completed',
          extraction_status: 'completed',
          promo_role: classifyProductPromoRole({
            product_name: productName,
            category: draft.kategori,
            tags: draft.tags,
            product_description: productDescription
          })
        };

        const inserted = await createProduct(productData);

        let brandLink = null;
        if (targetBrandId && item.affiliate_link) {
          await upsertBrandProduct({
            brandProfileId: targetBrandId,
            productId: inserted.id,
            affiliateLink: item.affiliate_link,
            trackingCode: item.affiliate_tag || batch.tag_1 || null,
            landingPageUrl: sourceUrl
          });
          brandLink = await getBrandProduct({ brandProfileId: targetBrandId, productId: inserted.id });
          if (!brandLink || brandLink.affiliate_link !== item.affiliate_link) {
            throw makeError(`Verifikasi tautan brand gagal untuk produk "${productName}".`, 500, 'BRAND_LINK_VERIFY_FAILED');
          }
        }

        await pgQuery(
          `UPDATE research_items
           SET published_product_id = $1, updated_at = NOW()
           WHERE id = $2 AND tenant_id = $3`,
          [inserted.id, item.id, tenantId]
        );

        return { product: inserted, brandLink };
      });

      publishedResults.push({
        item_id: item.id,
        product_id: created.product.id,
        brand_linked: Boolean(created.brandLink),
        clean_photo_url: created.product.clean_photo_url
      });
    }

    const remainingUnpublished = await pgQuery(
      `SELECT COUNT(*)::int AS cnt FROM research_items
       WHERE batch_id = $1 AND tenant_id = $2 AND included = TRUE AND published_product_id IS NULL`,
      [batchId, tenantId]
    );
    if ((remainingUnpublished.rows[0]?.cnt || 0) === 0) {
      await pgQuery(
        `UPDATE research_batches SET status = 'published', updated_at = NOW() WHERE id = $1 AND tenant_id = $2`,
        [batchId, tenantId]
      );
    }

    const updatedBatch = await getResearchBatchDetail({ batchId, tenantId, pollStudio: false });
    return {
      ...updatedBatch,
      published: publishedResults
    };
  });
}

export async function generateResearchBatchReportCsv({
  batchId,
  tenantId,
  scope = ''
}) {
  const batchRes = await pgQuery(
    `SELECT * FROM research_batches
     WHERE id = $1 AND tenant_id = $2
     LIMIT 1`,
    [batchId, tenantId]
  );
  if (!batchRes.rowCount) {
    throw makeError('Batch riset tidak ditemukan.', 404, 'BATCH_NOT_FOUND');
  }

  const batch = batchRes.rows[0];
  const effectiveScope = resolveReportScope(scope, batch.status);

  const itemsRes = await pgQuery(
    `SELECT * FROM research_items
     WHERE batch_id = $1 AND tenant_id = $2
     ORDER BY query_id ASC NULLS LAST, rank ASC NULLS LAST, created_at ASC`,
    [batchId, tenantId]
  );

  const rows = buildResearchReportRows(itemsRes.rows, { scope: effectiveScope });
  const csv = serializeResearchReportCsv(rows);

  return {
    batch: sanitizeBatchRow(batch),
    scope: effectiveScope,
    rowCount: rows.length,
    csv
  };
}
