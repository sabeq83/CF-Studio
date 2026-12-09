import { pgQuery } from './db-pg.js';
import { createJob } from './db.js';
import { assertAllowedBrand } from './operator-auth.js';
import { tenantContext } from './tenant-context.js';
import {
  completeBatchScrape,
  createResearchBatch,
  getResearchBatchDetail,
  ingestResearchItem,
  publishResearchBatch,
  sanitizeBatchRow
} from './research-batch-service.js';
import { generateValidatedProductCopy } from './research-copywriter.js';
import { dispatchStudioForItems, resolveActiveItemSourcePhoto } from './research-studio-service.js';
import {
  parseIdrPrice,
  parseIndonesianSoldCount,
  searchTokopediaProducts
} from './tokopedia-research-adapter.js';

function makeServiceError(message, status = 400, code = 'RESEARCH_OPERATOR_ERROR') {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function parseJsonObject(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return { ...raw };
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

async function mergeBatchConfig(batchId, tenantId, patch = {}) {
  const res = await pgQuery(
    'SELECT config FROM research_batches WHERE id = $1 AND tenant_id = $2 LIMIT 1',
    [batchId, tenantId]
  );
  if (!res.rowCount) return null;
  const current = parseJsonObject(res.rows[0].config);
  const next = { ...current, ...patch };
  await pgQuery(
    'UPDATE research_batches SET config = $1::jsonb, updated_at = NOW() WHERE id = $2 AND tenant_id = $3',
    [JSON.stringify(next), batchId, tenantId]
  );
  return next;
}

function normalizeKeywords(rawKeywords) {
  if (!Array.isArray(rawKeywords)) {
    throw makeServiceError('keywords wajib berupa array berisi 1 sampai 15 kata kunci.', 400, 'INVALID_KEYWORDS');
  }
  const cleaned = Array.from(new Set(rawKeywords.map(k => String(k || '').trim()).filter(Boolean)));
  if (cleaned.length < 1 || cleaned.length > 15) {
    throw makeServiceError('keywords wajib berisi 1 sampai 15 kata kunci unik.', 400, 'INVALID_KEYWORDS');
  }
  return cleaned;
}

function resolveTargetBrandForStart(identity, requestedBrandId) {
  const cleanRequested = requestedBrandId ? String(requestedBrandId).trim() : null;
  if (!identity.isMaster && Array.isArray(identity.allowedBrandIds)) {
    if (cleanRequested) {
      assertAllowedBrand(identity, cleanRequested, { requireBrandWhenRestricted: true });
      return cleanRequested;
    }
    if (identity.allowedBrandIds.length === 1) {
      return identity.allowedBrandIds[0];
    }
    assertAllowedBrand(identity, null, { requireBrandWhenRestricted: true });
  }
  return cleanRequested;
}

function resolveBatchExecutionAccess(identity, batchBrandId, requestedBrandId = undefined) {
  assertAllowedBrand(identity, batchBrandId, { requireBrandWhenRestricted: true });
  if (requestedBrandId !== undefined && requestedBrandId !== null && String(requestedBrandId).trim() !== '') {
    const clean = String(requestedBrandId).trim();
    assertAllowedBrand(identity, clean, { requireBrandWhenRestricted: true });
    return clean;
  }
  if (!identity.isMaster && Array.isArray(identity.allowedBrandIds)) {
    if (!batchBrandId && identity.allowedBrandIds.length === 1) {
      return identity.allowedBrandIds[0];
    }
    assertAllowedBrand(identity, batchBrandId, { requireBrandWhenRestricted: true });
  }
  return batchBrandId || null;
}

export async function startOperatorProductResearch({ identity, body = {}, deps = {} } = {}) {
  const keywords = normalizeKeywords(body.keywords);
  const marketplace = String(body.marketplace || 'tokopedia').trim().toLowerCase();
  if (marketplace !== 'tokopedia') {
    throw makeServiceError(
      `Marketplace "${marketplace}" belum didukung oleh adapter server-side Fase 1 (hanya "tokopedia"). Gunakan ekstensi CF_Extension_v2 di /research untuk Shopee.`,
      400,
      'UNSUPPORTED_MARKETPLACE'
    );
  }

  const sortBy = String(body.sort_by || 'relevance').trim().toLowerCase();
  if (!['relevance', 'sales', 'rating'].includes(sortBy)) {
    throw makeServiceError('sort_by wajib "relevance", "sales", atau "rating".', 400, 'INVALID_SORT_BY');
  }

  const maxProducts = body.max_products_per_keyword !== undefined
    ? Number(body.max_products_per_keyword)
    : 10;
  if (!Number.isInteger(maxProducts) || maxProducts < 1 || maxProducts > 30) {
    throw makeServiceError('max_products_per_keyword wajib bilangan bulat 1 sampai 30.', 400, 'INVALID_MAX_PRODUCTS');
  }

  const executionMode = String(body.execution_mode || 'manual_review').trim();
  if (!['manual_review', 'full_auto'].includes(executionMode)) {
    throw makeServiceError('execution_mode wajib "manual_review" atau "full_auto".', 400, 'INVALID_EXECUTION_MODE');
  }

  const autoPromote = body.auto_promote === true;
  const rawFilters = body.filters && typeof body.filters === 'object' && !Array.isArray(body.filters)
    ? body.filters
    : {};
  const filters = {
    ...(rawFilters.min_sold !== undefined && rawFilters.min_sold !== null ? { min_sold: Number(rawFilters.min_sold) } : {}),
    ...(rawFilters.min_rating !== undefined && rawFilters.min_rating !== null ? { min_rating: Number(rawFilters.min_rating) } : {}),
    ...(rawFilters.min_price !== undefined && rawFilters.min_price !== null ? { min_price: Number(rawFilters.min_price) } : {})
  };

  const effectiveBrandId = resolveTargetBrandForStart(identity, body.brand_id);

  const initialProgress = {};
  for (const kw of keywords) {
    initialProgress[kw] = { status: 'pending', collected: 0, error: null, reason_code: null };
  }

  const { batch } = await createResearchBatch({
    tenantId: identity.tenantId,
    brandId: effectiveBrandId,
    createdBy: `mcp:${identity.actor}`,
    inputMode: 'keywords',
    executionMode,
    marketplace: 'tokopedia',
    tag1: body.tag_1 || '',
    name: body.name || `Tokopedia MCP: ${keywords.slice(0, 3).join(', ')}`,
    config: {
      source: 'mcp_server',
      keywords,
      sort_by: sortBy,
      max_products_per_keyword: maxProducts,
      filters,
      auto_promote: autoPromote,
      ai: body.ai !== false,
      worker_status: 'queued',
      keyword_progress: initialProgress,
      marketplace_errors: []
    }
  });

  const createJobFn = deps.createJobFn || createJob;
  const jobPayload = {
    tenant_id: identity.tenantId,
    batch_id: batch.id,
    brand_id: effectiveBrandId,
    marketplace: 'tokopedia',
    keywords,
    sort_by: sortBy,
    max_products_per_keyword: maxProducts,
    filters,
    execution_mode: executionMode,
    auto_promote: autoPromote
  };
  const createdJob = await createJobFn('research_tokopedia', jobPayload);
  const jobId = String(createdJob?.id || '');

  await mergeBatchConfig(batch.id, identity.tenantId, { job_id: jobId });

  if (deps.triggerQueue !== false && process.env.ENABLE_BACKGROUND_SERVICES !== 'false') {
    setImmediate(async () => {
      try {
        const { processQueue } = await import('./scheduler.js');
        await processQueue('research_tokopedia');
      } catch (err) {
        console.warn('[Research Operator] Gagal memicu antrean langsung:', err.message);
      }
    });
  }

  return {
    success: true,
    job_id: jobId,
    batch_id: batch.id,
    status: 'queued',
    batch_status: batch.status,
    marketplace: 'tokopedia',
    brand_id: effectiveBrandId,
    execution_mode: executionMode,
    auto_promote: autoPromote,
    keywords
  };
}

export async function processTokopediaResearchJob(payload = {}, job = null, deps = {}) {
  const tenantId = String(payload?.tenant_id || job?.tenant_id || 'default_tenant').trim();
  const batchId = String(payload?.batch_id || '').trim();
  if (!batchId) {
    return { skip: true, reason: 'batch_id kosong pada payload research_tokopedia.' };
  }

  return await tenantContext.run(tenantId, async () => {
    const batchRes = await pgQuery(
      'SELECT * FROM research_batches WHERE id = $1 AND tenant_id = $2 LIMIT 1',
      [batchId, tenantId]
    );
    if (!batchRes.rowCount) {
      return { skip: true, reason: `Batch ${batchId} tidak ditemukan.` };
    }

    let batch = batchRes.rows[0];
    const config = parseJsonObject(batch.config);
    const keywords = Array.isArray(payload?.keywords) ? payload.keywords : (config.keywords || []);
    const sortBy = payload?.sort_by || config.sort_by || 'relevance';
    const maxProducts = Number(payload?.max_products_per_keyword || config.max_products_per_keyword || 10);
    const filters = payload?.filters || config.filters || {};
    const executionMode = payload?.execution_mode || batch.execution_mode || 'manual_review';
    const autoPromote = payload?.auto_promote === true || config.auto_promote === true;

    const keywordProgress = { ...(config.keyword_progress || {}) };
    const marketplaceErrors = [];

    await pgQuery(
      `UPDATE research_batches SET status = 'scraping', updated_at = NOW() WHERE id = $1 AND tenant_id = $2`,
      [batchId, tenantId]
    );
    await mergeBatchConfig(batchId, tenantId, {
      worker_status: 'running',
      started_at: new Date().toISOString()
    });

    let totalCollected = 0;
    const searchFn = deps.searchTokopediaFn || searchTokopediaProducts;

    for (let qIdx = 0; qIdx < keywords.length; qIdx++) {
      const kw = String(keywords[qIdx] || '').trim();
      if (!kw) continue;

      keywordProgress[kw] = { status: 'running', collected: 0, error: null, reason_code: null };
      await mergeBatchConfig(batchId, tenantId, { keyword_progress: keywordProgress });

      try {
        const res = await searchFn({
          keyword: kw,
          sortBy,
          maxProducts,
          filters,
          searchExecutor: deps.searchExecutor
        });

        const items = Array.isArray(res?.items) ? res.items : [];
        let kwCollected = 0;

        for (let rIdx = 0; rIdx < items.length; rIdx++) {
          const item = items[rIdx];
          const galleryUrls = Array.isArray(item.gallery_urls) ? item.gallery_urls.filter(Boolean) : [];
          const primaryPhoto = galleryUrls[0] || null;

          await ingestResearchItem({
            batch,
            payload: {
              item_key: item.product_url,
              query_id: qIdx + 1,
              rank: item.rank ?? (rIdx + 1),
              position: rIdx + 1,
              keyword_label: kw,
              source_url: item.product_url,
              canonical_url: item.product_url,
              marketplace: 'tokopedia',
              raw_product: {
                name: item.name || '',
                shop: item.shop || '',
                price: item.price_text || (item.price_idr ? `Rp${item.price_idr}` : ''),
                price_idr: item.price_idr ?? parseIdrPrice(item.price_text),
                sold_count: item.sold_count ?? parseIndonesianSoldCount(item.sold_text),
                rating: item.rating ?? null,
                review_count: item.review_count ?? null,
                commission_rate: item.commission_rate ?? null,
                description: item.description || '',
                source: 'tokopedia_playwright'
              },
              selected_photo: primaryPhoto
                ? { photo_url: primaryPhoto, photo_index: 0 }
                : {},
              gallery_urls: galleryUrls,
              status: item.warning ? 'partial' : 'complete',
              error: item.warning || null
            },
            copyDeps: deps.copyDeps,
            fetchImpl: deps.fetchImpl
          });

          kwCollected += 1;
          totalCollected += 1;
        }

        if (res?.blocked || res?.success === false) {
          const msg = res?.error || 'Tokopedia memblokir atau membatasi permintaan pencarian.';
          const code = res?.reason_code || 'MARKETPLACE_BLOCKED';
          keywordProgress[kw] = {
            status: kwCollected > 0 ? 'partial' : 'failed',
            collected: kwCollected,
            error: msg,
            reason_code: code
          };
          marketplaceErrors.push({
            keyword: kw,
            code,
            message: msg,
            at: new Date().toISOString()
          });
        } else {
          keywordProgress[kw] = {
            status: 'completed',
            collected: kwCollected,
            error: null,
            reason_code: null
          };
        }
      } catch (err) {
        const code = err?.code || 'TOKOPEDIA_SCRAPE_ERROR';
        const msg = err?.message || 'Gagal mengambil hasil pencarian Tokopedia.';
        keywordProgress[kw] = {
          status: 'failed',
          collected: 0,
          error: msg,
          reason_code: code
        };
        marketplaceErrors.push({
          keyword: kw,
          code,
          message: msg,
          at: new Date().toISOString()
        });
      }

      await mergeBatchConfig(batchId, tenantId, {
        keyword_progress: keywordProgress,
        marketplace_errors: marketplaceErrors
      });
    }

    if (totalCollected === 0 && marketplaceErrors.length > 0) {
      const summaryErr = marketplaceErrors.map(e => `[${e.keyword}] ${e.message}`).join('; ');
      await pgQuery(
        `UPDATE research_batches SET status = 'failed', error = $1, finished_at = NOW(), updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3`,
        [summaryErr.slice(0, 1000), batchId, tenantId]
      );
      await mergeBatchConfig(batchId, tenantId, {
        worker_status: 'failed',
        keyword_progress: keywordProgress,
        marketplace_errors: marketplaceErrors
      });
      return {
        success: false,
        batch_id: batchId,
        status: 'failed',
        collected_count: 0,
        marketplace_errors: marketplaceErrors
      };
    }

    const refreshedRes = await pgQuery('SELECT * FROM research_batches WHERE id = $1 LIMIT 1', [batchId]);
    batch = refreshedRes.rows[0];
    await completeBatchScrape({
      batch,
      payload: {
        counts: { total: totalCollected, errors: marketplaceErrors.length },
        finished_at: new Date().toISOString()
      },
      copyDeps: deps.copyDeps,
      studioDeps: deps.studioDeps
    });

    const finalWorkerStatus = marketplaceErrors.length > 0 ? 'partial' : 'completed';
    await mergeBatchConfig(batchId, tenantId, {
      worker_status: finalWorkerStatus,
      keyword_progress: keywordProgress,
      marketplace_errors: marketplaceErrors
    });

    if (autoPromote && executionMode === 'full_auto') {
      const detail = await getResearchBatchDetail({ batchId, tenantId, pollStudio: false });
      const readyIds = detail.items
        .filter(it => it.included && !it.duplicate_product_id && !it.published_product_id && it.copy_draft?.nama_final && it.copy_draft?.deskripsi_final && it.copy_draft?.usp)
        .filter(it => it.studio_status === 'completed' || it.studio_mode === 'use_original')
        .map(it => it.id);
      if (readyIds.length > 0) {
        await publishResearchBatch({
          batchId,
          tenantId,
          brandId: batch.brand_id || null,
          itemIds: readyIds,
          fetchImpl: deps.fetchImpl
        });
      }
    }

    return {
      success: true,
      batch_id: batchId,
      status: finalWorkerStatus,
      collected_count: totalCollected,
      marketplace_errors: marketplaceErrors
    };
  });
}

function resolveRealtimeStatus(batch, jobRow) {
  const cfg = parseJsonObject(batch?.config);
  const workerStatus = cfg.worker_status;
  if (batch?.status === 'failed' || jobRow?.status === 'failed' || workerStatus === 'failed') {
    return 'failed';
  }
  if (batch?.status === 'created' && (!jobRow || jobRow.status === 'pending')) {
    return 'queued';
  }
  if (batch?.status === 'scraping' || jobRow?.status === 'running' || workerStatus === 'running') {
    return 'running';
  }
  if (workerStatus === 'partial') {
    return 'partial';
  }
  if (['awaiting_pre_studio', 'processing_studio', 'ready_for_review', 'published'].includes(batch?.status)) {
    return 'completed';
  }
  return workerStatus || 'queued';
}

async function resolveBatchByRef({ tenantId, batchId = '', jobId = '' }) {
  const cleanBatch = String(batchId || '').trim();
  const cleanJob = String(jobId || '').trim();
  if (!cleanBatch && !cleanJob) {
    throw makeServiceError('Sertakan parameter batch_id atau job_id.', 400, 'MISSING_BATCH_OR_JOB_ID');
  }

  let res;
  if (cleanBatch) {
    res = await pgQuery(
      `SELECT * FROM research_batches WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [cleanBatch, tenantId]
    );
  } else {
    res = await pgQuery(
      `SELECT * FROM research_batches WHERE tenant_id = $1 AND config->>'job_id' = $2 ORDER BY created_at DESC LIMIT 1`,
      [tenantId, cleanJob]
    );
  }
  if (!res.rowCount) {
    throw makeServiceError('Batch atau job riset tidak ditemukan pada tenant ini.', 404, 'BATCH_NOT_FOUND');
  }
  return res.rows[0];
}

export async function getOperatorResearchStatus({ identity, batchId = '', jobId = '', deps = {} } = {}) {
  const batchRow = await resolveBatchByRef({ tenantId: identity.tenantId, batchId, jobId });
  assertAllowedBrand(identity, batchRow.brand_id, { requireBrandWhenRestricted: true });

  let detail = await getResearchBatchDetail({
    batchId: batchRow.id,
    tenantId: identity.tenantId,
    pollStudio: true,
    studioDeps: deps.studioDeps
  });

  const cfg = parseJsonObject(detail.batch.config);
  if (
    cfg.auto_publish_on_studio_ready === true
    && detail.batch.status === 'ready_for_review'
    && Array.isArray(cfg.auto_publish_item_ids)
    && cfg.auto_publish_item_ids.length > 0
  ) {
    const readyToPublish = detail.items
      .filter(it => cfg.auto_publish_item_ids.includes(it.id) && !it.published_product_id)
      .filter(it => it.studio_status === 'completed' || (it.studio_mode === 'use_original' && it.clean_photo_url))
      .map(it => it.id);
    if (readyToPublish.length > 0) {
      await publishResearchBatch({
        batchId: detail.batch.id,
        tenantId: identity.tenantId,
        brandId: cfg.auto_publish_brand_id !== undefined ? cfg.auto_publish_brand_id : detail.batch.brand_id,
        itemIds: readyToPublish,
        fetchImpl: deps.fetchImpl
      });
    }
    await mergeBatchConfig(detail.batch.id, identity.tenantId, {
      auto_publish_on_studio_ready: false
    });
    detail = await getResearchBatchDetail({ batchId: detail.batch.id, tenantId: identity.tenantId, pollStudio: false });
  }

  const effectiveJobId = String(jobId || cfg.job_id || '').trim() || null;
  let jobRow = null;
  if (effectiveJobId && /^\d+$/.test(effectiveJobId)) {
    const jobRes = await pgQuery('SELECT id, status, error_note, started_at, completed_at FROM scheduler_jobs WHERE id = $1 LIMIT 1', [Number(effectiveJobId)]);
    jobRow = jobRes.rows[0] || null;
  }

  const items = detail.items || [];
  const counts = {
    collected: items.length,
    valid: items.filter(it => ['complete', 'partial'].includes(it.status)).length,
    duplicated: items.filter(it => Boolean(it.duplicate_product_id)).length,
    studio_processing: items.filter(it => ['queued', 'processing'].includes(it.studio_status)).length,
    studio_completed: items.filter(it => it.studio_status === 'completed').length,
    studio_failed: items.filter(it => it.studio_status === 'failed').length,
    published: items.filter(it => Boolean(it.published_product_id)).length
  };

  return {
    success: true,
    batch_id: detail.batch.id,
    job_id: effectiveJobId,
    brand_id: detail.batch.brand_id || null,
    marketplace: detail.batch.marketplace,
    execution_mode: detail.batch.execution_mode,
    status: resolveRealtimeStatus(detail.batch, jobRow),
    batch_status: detail.batch.status,
    error: detail.batch.error || jobRow?.error_note || null,
    keywords: cfg.keywords || [],
    keyword_progress: cfg.keyword_progress || {},
    marketplace_errors: Array.isArray(cfg.marketplace_errors) ? cfg.marketplace_errors : [],
    counts,
    created_at: detail.batch.created_at,
    finished_at: detail.batch.finished_at || null
  };
}

export function serializeOperatorResearchCandidate(item, batch) {
  const raw = item?.raw_product && typeof item.raw_product === 'object' ? item.raw_product : {};
  const gallery = Array.isArray(item?.gallery_urls) ? item.gallery_urls : [];
  const selectedIdx = Number.isInteger(item?.selected_photo_index) ? item.selected_photo_index : 0;

  return {
    item_id: item.id,
    keyword: item.keyword_label || '',
    marketplace: item.marketplace || batch?.marketplace || 'tokopedia',
    product_name: item.copy_draft?.nama_final || raw.name || item.item_key,
    raw_product_name: raw.name || '',
    product_url: item.canonical_url || item.source_url || '',
    price_idr: raw.price_idr !== undefined && raw.price_idr !== null
      ? Number(raw.price_idr)
      : parseIdrPrice(raw.price),
    sold_count: raw.sold_count !== undefined && raw.sold_count !== null
      ? Number(raw.sold_count)
      : parseIndonesianSoldCount(raw.sold_text),
    rating: raw.rating !== undefined && raw.rating !== null ? Number(raw.rating) : null,
    review_count: raw.review_count !== undefined && raw.review_count !== null ? Number(raw.review_count) : null,
    commission_rate: raw.commission_rate !== undefined && raw.commission_rate !== null ? Number(raw.commission_rate) : null,
    description: raw.description || '',
    gallery_urls: gallery,
    selected_photo_index: selectedIdx,
    selected_photo_url: resolveActiveItemSourcePhoto(item),
    studio_mode: item.studio_mode || 'clean',
    clean_photo_status: item.studio_status || 'pending',
    clean_photo_url: item.clean_photo_url || null,
    studio_provider: item.studio_provider || null,
    studio_error: item.studio_error || null,
    duplicate_product_id: item.duplicate_product_id || null,
    published_product_id: item.published_product_id || null,
    included: Boolean(item.included),
    status: item.status,
    error: item.error || (item.studio_status === 'failed' ? item.studio_error : null) || null,
    copy_draft: item.copy_draft || null
  };
}

export async function listOperatorResearchCandidates({
  identity,
  batchId = '',
  keyword = '',
  onlyValid = false,
  limit = 50
} = {}) {
  const cleanBatchId = String(batchId || '').trim();
  if (!cleanBatchId) {
    throw makeServiceError('Parameter batch_id wajib diisi.', 400, 'MISSING_BATCH_ID');
  }

  const detail = await getResearchBatchDetail({
    batchId: cleanBatchId,
    tenantId: identity.tenantId,
    pollStudio: false
  });
  assertAllowedBrand(identity, detail.batch.brand_id, { requireBrandWhenRestricted: true });

  const cleanKeyword = String(keyword || '').trim().toLowerCase();
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));

  let items = detail.items || [];
  if (cleanKeyword) {
    items = items.filter(it => String(it.keyword_label || '').toLowerCase().includes(cleanKeyword));
  }
  if (onlyValid) {
    items = items.filter(it => ['complete', 'partial'].includes(it.status) && !it.duplicate_product_id);
  }

  const serialized = items.slice(0, safeLimit).map(it => serializeOperatorResearchCandidate(it, detail.batch));

  return {
    success: true,
    batch_id: detail.batch.id,
    batch_status: detail.batch.status,
    brand_id: detail.batch.brand_id || null,
    marketplace: detail.batch.marketplace,
    total: items.length,
    items: serialized
  };
}

export async function promoteOperatorResearchCandidates({ identity, body = {}, deps = {} } = {}) {
  const batchId = String(body.batch_id || '').trim();
  if (!batchId) {
    throw makeServiceError('Parameter batch_id wajib diisi.', 400, 'MISSING_BATCH_ID');
  }
  const rawIds = Array.isArray(body.item_ids) ? body.item_ids : [];
  const itemIds = Array.from(new Set(rawIds.map(id => String(id || '').trim()).filter(Boolean)));
  if (itemIds.length === 0 || itemIds.length > 50) {
    throw makeServiceError('item_ids wajib berisi 1 sampai 50 ID item.', 400, 'INVALID_ITEM_IDS');
  }

  const mode = body.mode === 'execute' ? 'execute' : 'preview';
  const detail = await getResearchBatchDetail({
    batchId,
    tenantId: identity.tenantId,
    pollStudio: false
  });

  const targetBrandId = resolveBatchExecutionAccess(
    identity,
    detail.batch.brand_id || null,
    body.brand_id !== undefined ? body.brand_id : undefined
  );

  if (targetBrandId) {
    const brandCheck = await pgQuery(
      'SELECT id FROM brand_profiles WHERE id = $1 AND tenant_id = $2 LIMIT 1',
      [targetBrandId, identity.tenantId]
    );
    if (!brandCheck.rowCount) {
      throw makeServiceError('Brand profile tidak ditemukan pada tenant aktif.', 404, 'BRAND_NOT_FOUND');
    }
  }

  const targetExecutionMode = body.execution_mode || detail.batch.execution_mode || 'manual_review';
  if (!['manual_review', 'full_auto'].includes(targetExecutionMode)) {
    throw makeServiceError('execution_mode wajib "manual_review" atau "full_auto".', 400, 'INVALID_EXECUTION_MODE');
  }

  const requestedStudioMode = body.studio_mode !== undefined ? String(body.studio_mode).trim() : null;
  if (requestedStudioMode && !['clean', 'use_original'].includes(requestedStudioMode)) {
    throw makeServiceError('studio_mode hanya mendukung "clean" atau "use_original".', 400, 'INVALID_STUDIO_MODE');
  }

  const itemById = new Map((detail.items || []).map(it => [it.id, it]));
  const missingItemIds = itemIds.filter(id => !itemById.has(id));
  const foundItems = itemIds.map(id => itemById.get(id)).filter(Boolean);

  const previewItems = foundItems.map(it => {
    const hasCopy = Boolean(it.copy_draft?.nama_final && it.copy_draft?.deskripsi_final && it.copy_draft?.usp);
    let action = targetExecutionMode === 'manual_review' ? 'prepare_pre_studio' : 'studio_and_publish';
    let reason = null;
    if (it.published_product_id) {
      action = 'skip_already_published';
      reason = `Sudah masuk katalog (${it.published_product_id})`;
    } else if (it.duplicate_product_id) {
      action = 'skip_duplicate';
      reason = `URL duplikat dengan produk katalog (${it.duplicate_product_id})`;
    }
    return {
      item_id: it.id,
      product_name: it.copy_draft?.nama_final || it.raw_product?.name || it.item_key,
      product_url: it.canonical_url || it.source_url || '',
      studio_mode: requestedStudioMode || it.studio_mode || 'clean',
      has_copy_draft: hasCopy,
      duplicate_product_id: it.duplicate_product_id || null,
      published_product_id: it.published_product_id || null,
      action,
      reason
    };
  });

  if (mode === 'preview') {
    return {
      success: true,
      mode: 'preview',
      dry_run: true,
      batch_id: batchId,
      brand_id: targetBrandId,
      execution_mode: targetExecutionMode,
      selected_count: foundItems.length,
      missing_item_ids: missingItemIds,
      items: previewItems
    };
  }

  // Execute mode
  if (missingItemIds.length > 0 && foundItems.length === 0) {
    throw makeServiceError(`Item tidak ditemukan pada batch ${batchId}: ${missingItemIds.join(', ')}`, 404, 'ITEM_NOT_FOUND');
  }

  const selectedSet = new Set(foundItems.map(it => it.id));
  for (const it of detail.items || []) {
    const isTarget = selectedSet.has(it.id);
    if (isTarget) {
      const nextStudioMode = requestedStudioMode || it.studio_mode || 'clean';
      await pgQuery(
        `UPDATE research_items
         SET included = TRUE, studio_mode = $1, updated_at = NOW()
         WHERE id = $2 AND batch_id = $3 AND tenant_id = $4`,
        [nextStudioMode, it.id, batchId, identity.tenantId]
      );
    } else if (!it.published_product_id) {
      await pgQuery(
        `UPDATE research_items
         SET included = FALSE, updated_at = NOW()
         WHERE id = $1 AND batch_id = $2 AND tenant_id = $3`,
        [it.id, batchId, identity.tenantId]
      );
    }
  }

  await pgQuery(
    `UPDATE research_batches
     SET brand_id = $1, execution_mode = $2, updated_at = NOW()
     WHERE id = $3 AND tenant_id = $4`,
    [targetBrandId, targetExecutionMode, batchId, identity.tenantId]
  );

  // Ensure copy_draft exists for eligible items
  const refreshedPre = await getResearchBatchDetail({ batchId, tenantId: identity.tenantId, pollStudio: false });
  const targetItems = refreshedPre.items.filter(it => selectedSet.has(it.id) && !it.published_product_id && !it.duplicate_product_id);

  for (const it of targetItems) {
    const hasCopy = Boolean(it.copy_draft?.nama_final && it.copy_draft?.deskripsi_final && it.copy_draft?.usp);
    if (!hasCopy && it.raw_product?.name) {
      try {
        const copyRes = await generateValidatedProductCopy({
          product: it.raw_product,
          keyword: it.keyword_label || '',
          tenantId: identity.tenantId,
          fetchImpl: deps.fetchImpl,
          ...(deps.copyDeps || {})
        });
        await pgQuery(
          `UPDATE research_items
           SET copy_draft = $1::jsonb, copy_warnings = $2::jsonb, copy_errors = $3::jsonb, updated_at = NOW()
           WHERE id = $4 AND tenant_id = $5`,
          [
            copyRes.draft ? JSON.stringify(copyRes.draft) : null,
            JSON.stringify(copyRes.warnings || []),
            JSON.stringify(copyRes.valid ? [] : (copyRes.errors || [])),
            it.id,
            identity.tenantId
          ]
        );
      } catch (copyErr) {
        if (targetExecutionMode === 'full_auto') {
          throw makeServiceError(
            `Copywriter gagal melengkapi item "${it.item_key}": ${copyErr.message}`,
            400,
            'INCOMPLETE_COPY_DRAFT'
          );
        }
      }
    }
  }

  if (targetExecutionMode === 'manual_review') {
    await pgQuery(
      `UPDATE research_batches
       SET status = 'awaiting_pre_studio', updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2`,
      [batchId, identity.tenantId]
    );
    return {
      success: true,
      mode: 'execute',
      execution_mode: 'manual_review',
      batch_id: batchId,
      brand_id: targetBrandId,
      status: 'awaiting_pre_studio',
      prepared_item_ids: targetItems.map(it => it.id),
      missing_item_ids: missingItemIds,
      review_path: `/research`
    };
  }

  // full_auto: dispatch Studio for pending/failed/stuck items (skip already completed clean items unless switching to use_original)
  const beforeStudio = await getResearchBatchDetail({ batchId, tenantId: identity.tenantId, pollStudio: false });
  const eligibleSelectedItems = beforeStudio.items.filter(it => selectedSet.has(it.id) && !it.published_product_id && !it.duplicate_product_id);
  const studioInputItems = eligibleSelectedItems.filter(it =>
    requestedStudioMode === 'use_original' ||
    it.studio_mode === 'use_original' ||
    it.studio_status !== 'completed' ||
    !it.clean_photo_url
  );
  if (studioInputItems.length > 0) {
    await pgQuery(
      `UPDATE research_items
       SET studio_error = NULL, studio_task_id = NULL, updated_at = NOW()
       WHERE batch_id = $1 AND tenant_id = $2 AND id = ANY($3::text[])`,
      [batchId, identity.tenantId, studioInputItems.map(it => it.id)]
    );
  }
  const studioResults = studioInputItems.length > 0
    ? await dispatchStudioForItems({
        batchId,
        tenantId: identity.tenantId,
        items: studioInputItems,
        studioDeps: deps.studioDeps || {}
      })
    : [];

  const afterStudio = await getResearchBatchDetail({ batchId, tenantId: identity.tenantId, pollStudio: false });
  const stillProcessing = afterStudio.items.filter(it => selectedSet.has(it.id) && ['queued', 'processing'].includes(it.studio_status));
  if (stillProcessing.length > 0) {
    await mergeBatchConfig(batchId, identity.tenantId, {
      auto_publish_on_studio_ready: true,
      auto_publish_item_ids: eligibleSelectedItems.map(it => it.id),
      auto_publish_brand_id: targetBrandId
    });
    return {
      success: true,
      mode: 'execute',
      execution_mode: 'full_auto',
      batch_id: batchId,
      brand_id: targetBrandId,
      status: 'processing_studio',
      studio_results: studioResults,
      pending_studio_item_ids: stillProcessing.map(it => it.id)
    };
  }

  const readyToPublishIds = afterStudio.items
    .filter(it => selectedSet.has(it.id) && !it.published_product_id && !it.duplicate_product_id)
    .filter(it => it.studio_status === 'completed' || (it.studio_mode === 'use_original' && it.clean_photo_url))
    .map(it => it.id);

  if (readyToPublishIds.length === 0) {
    return {
      success: false,
      mode: 'execute',
      execution_mode: 'full_auto',
      batch_id: batchId,
      brand_id: targetBrandId,
      status: afterStudio.batch.status,
      studio_results: studioResults,
      error: 'Tidak ada item yang siap dipublikasikan setelah tahap Studio.'
    };
  }

  const publishedRes = await publishResearchBatch({
    batchId,
    tenantId: identity.tenantId,
    brandId: targetBrandId,
    itemIds: readyToPublishIds,
    fetchImpl: deps.fetchImpl
  });

  return {
    success: true,
    mode: 'execute',
    execution_mode: 'full_auto',
    batch_id: batchId,
    brand_id: targetBrandId,
    status: publishedRes.batch?.status || 'published',
    published: publishedRes.published,
    missing_item_ids: missingItemIds
  };
}
