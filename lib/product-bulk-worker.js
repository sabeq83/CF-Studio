/**
 * product-bulk-worker.js
 * Refactored v2 — PostgreSQL tenant-aware, split stages:
 *   1. Enrichment via Gemini (metadata + prompts)
 *   2. Photo dispatch (Gemini sync or G-Labs async)
 *   3. G-Labs polling & result save
 *
 * Aturan:
 * - Tidak menggunakan SQLite (getDb()) untuk operasi product baru.
 * - Tidak menggunakan rembg / bg-remover.js.
 * - Input reference AI selalu raw_photo_url.
 * - Output clean hanya menulis clean_photo_url dan cleaned_photo_url (mirror).
 * - generated_photo_url dan active_photo tidak ditulis oleh pipeline ini.
 */

import fs from 'fs';
import path from 'path';
import { executeWithKeyPool, createResilientGeminiModel, resolveModelChain, runWithGeminiTrace } from './gemini.js';
import { PRODUCT_TRUTH_DEFINITIONS, ensureEnglishProductTruths } from './product-truth-language.js';
import { getActiveTenantId, tenantContext } from './tenant-context.js';
import { pgQuery, withPgTransaction, getPgPool } from './db-pg.js';
import { getSetting } from './db.js';
import { pollGlabsPhotoTask } from './product-photo-providers/glabs.js';
import { buildCleanProductPrompt, buildGptProductPrompt, resolveProductPhotoProvider } from './product-photo-service.js';
import { saveCleanProductImage, readLocalImageToBuffer, sha256Hex, detectImageMime } from './product-image-storage.js';
import { parseRawResponseSafe } from './product-manual-lock.js';

const pendingTaskModels = new Map();

// ============================================================
// LOGGING
// ============================================================

function safeTenantId(tenantId) {
  if (!tenantId) return 'default';
  return String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
}

function logToBulk(message, tenantId) {
  try {
    const logDir = path.join(process.cwd(), 'public');
    if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
    const safeId = safeTenantId(tenantId || getActiveTenantId());
    const logPath = path.join(logDir, `product_bulk_logs_${safeId}.txt`);
    const timestamp = new Date().toLocaleString('id-ID');
    const logLine = `[${timestamp}] ${message}`;
    console.log(`[Product Bulk Worker] ${message}`);
    fs.appendFileSync(logPath, `${logLine}\n`);
  } catch (err) {
    console.error('[Bulk Worker Logger Error]:', err.message);
  }
}

// ============================================================
// REPOSITORY CLAIM HELPERS (tenant-aware, FOR UPDATE SKIP LOCKED)
// ============================================================

/**
 * Klaim batch produk yang perlu enrichment.
 * Tandai enrichment_status = 'processing' agar worker lain tidak memproses ulang.
 */
export async function claimPendingEnrichmentProducts({ tenantId, limit = 10 }) {
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(`
      SELECT id, product_name, raw_description, product_description, unique_selling_point, category, is_url, raw_response,
             packaging_status, packaging_type, is_in_packaging,
             raw_photo_url, clean_photo_url, cleaned_photo_url, generated_photo_url, photo_provider
      FROM product_extractions
      WHERE tenant_id = $1
        AND enrichment_status = 'pending'
      ORDER BY created_at ASC
      LIMIT $2
      FOR UPDATE SKIP LOCKED
    `, [tenantId, limit]);

    if (res.rowCount > 0) {
      const ids = res.rows.map(r => r.id);
      await client.query(`
        UPDATE product_extractions
        SET enrichment_status = 'processing', updated_at = NOW()
        WHERE id = ANY($1::text[]) AND tenant_id = $2
      `, [ids, tenantId]);
    }
    await client.query('COMMIT');
    return res.rows.map(r => ({ ...r, tenantId }));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Klaim batch produk yang perlu pemrosesan foto (status photo_status = 'pending').
 */
export async function claimPendingPhotoProducts({ tenantId, limit = 5 }) {
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(`
      SELECT id, product_name, raw_photo_url, clean_photo_t2i_prompt, photo_provider, photo_engine_request,
             packaging_status, packaging_type, enrichment_status
      FROM product_extractions
      WHERE tenant_id = $1
        AND COALESCE(product_type, 'physical_affiliate') = 'physical_affiliate'
        AND photo_status = 'pending'
        AND enrichment_status IN ('completed', 'needs_review', 'failed')
      ORDER BY created_at ASC
      LIMIT $2
      FOR UPDATE SKIP LOCKED
    `, [tenantId, limit]);

    if (res.rowCount > 0) {
      const ids = res.rows.map(r => r.id);
      await client.query(`
        UPDATE product_extractions
        SET photo_status = 'processing', updated_at = NOW()
        WHERE id = ANY($1::text[]) AND tenant_id = $2
      `, [ids, tenantId]);
    }
    await client.query('COMMIT');
    return res.rows.map(r => ({ ...r, tenantId }));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ============================================================
// FASE 1: ENRICHMENT VIA GEMINI (metadata + prompts)
// ============================================================

/**
 * Memilih file foto lokal terbaik untuk konteks Visual Grounding Enrich AI.
 */
export function resolveEnrichmentImageInput(job, readBufferFn = readLocalImageToBuffer, detectMimeFn = detectImageMime) {
  const candidates = [
    job?.cleaned_photo_url,
    job?.clean_photo_url,
    job?.raw_photo_url,
    job?.generated_photo_url
  ].filter(Boolean);

  for (const relPath of candidates) {
    const buf = readBufferFn(relPath);
    if (buf && buf.length > 0) {
      return {
        imagePath: relPath,
        imageBuffer: buf,
        mimeType: detectMimeFn(buf) || 'image/jpeg'
      };
    }
  }
  return { imagePath: null, imageBuffer: null, mimeType: null };
}

/**
 * Menentukan apakah packaging_type berasal dari input/editan manual pengguna
 * (bukan tebakan teks scraper awal atau backfill packaging_status oleh migrasi DB).
 */
export function isPackagingManualLocked(job) {
  const parsedRaw = parseRawResponseSafe(job?.raw_response);
  if (parsedRaw?.packaging_source === 'manual') return true;

  const hasScraperBaseline = Boolean(parsedRaw?.physical_state || parsedRaw?.vision_packaging_type);
  const currentType = String(job?.packaging_type || '').trim();
  const hasManualFlag = Boolean(job?.packaging_status && String(job.packaging_status).trim() !== '');

  if (job?.is_url !== undefined && job?.is_url !== null && Number(job.is_url) === 0) {
    return Boolean(currentType || hasManualFlag);
  }
  if (!hasScraperBaseline) {
    return Boolean(currentType || hasManualFlag);
  }

  const scraperType = String(parsedRaw?.physical_state?.packaging_type || '').trim();
  const visionType = String(parsedRaw?.vision_packaging_type || '').trim();
  if (currentType && currentType !== scraperType && currentType !== visionType) {
    return true;
  }
  return false;
}

/**
 * Menentukan apakah unique_selling_point berasal dari input/editan manual pengguna
 * atau kurasi Radar Produk (bukan ekstraksi scraper otomatis murni).
 */
export function isUspManualLocked(job) {
  const parsedRaw = parseRawResponseSafe(job?.raw_response);
  if (parsedRaw?.usp_source === 'manual') return true;
  if (parsedRaw?.curated_from_radar && job?.unique_selling_point && String(job.unique_selling_point).trim() !== '') return true;
  if (job?.is_url !== undefined && job?.is_url !== null && Number(job.is_url) === 0 && job?.unique_selling_point && String(job.unique_selling_point).trim() !== '') {
    return true;
  }
  return false;
}

/**
 * Menentukan pembaruan kolom kemasan: jaga pilihan manual user, tetapi izinkan
 * Enrich Vision mengoreksi tebakan scraper awal atau vision sebelumnya.
 */
export function resolveEnrichmentPackagingUpdates(job, aiItem) {
  const parsedRaw = parseRawResponseSafe(job?.raw_response);
  if (isPackagingManualLocked(job)) {
    return {
      packagingType: job.packaging_type || null,
      isInPackaging: job.is_in_packaging ?? (job.packaging_status === 'packaged' ? 1 : 0),
      packagingStatus: job.packaging_status || (job.is_in_packaging ? 'packaged' : 'unpackaged'),
      rawResponseJson: null
    };
  }
  const detectedType = String(aiItem?.detected_packaging_type || '').trim();
  const hasDetectedBool = typeof aiItem?.detected_is_in_packaging === 'boolean';
  const nextIsInPkg = hasDetectedBool ? (aiItem.detected_is_in_packaging ? 1 : 0) : (job?.is_in_packaging ?? null);
  const nextType = detectedType || job?.packaging_type || null;
  const nextStatus = nextIsInPkg === null ? (job?.packaging_status || null) : (nextIsInPkg === 1 ? 'packaged' : 'unpackaged');

  let rawResponseJson = null;
  if (detectedType || hasDetectedBool) {
    const nextRaw = {
      ...parsedRaw,
      packaging_source: 'vision_enrich',
      vision_packaging_type: detectedType || parsedRaw.vision_packaging_type || null
    };
    rawResponseJson = JSON.stringify(nextRaw);
  }

  return {
    packagingType: nextType,
    isInPackaging: nextIsInPkg,
    packagingStatus: nextStatus,
    rawResponseJson
  };
}

export async function generateProductEnrichmentWithGemini(prompt, { itemId = null, tenantId = null, imageBuffer = null, mimeType = 'image/jpeg' } = {}) {
  const resolved = await resolveModelChain({ role: 'light', taskType: 'PRODUCT_ENRICHMENT' });
  const parts = [];
  if (imageBuffer && Buffer.isBuffer(imageBuffer) && imageBuffer.length > 0) {
    parts.push({
      inlineData: {
        data: imageBuffer.toString('base64'),
        mimeType: mimeType || 'image/jpeg'
      }
    });
  }
  parts.push({ text: prompt });

  return await runWithGeminiTrace(
    { stage: 'product_enrichment', item_id: itemId, tenant_id: tenantId },
    () => executeWithKeyPool(1, async (apiKey) => {
      const { model } = await createResilientGeminiModel({
        apiKey,
        role: 'light',
        taskType: 'PRODUCT_ENRICHMENT',
        modelName: resolved.model,
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
        isExplicitKey: true
      });
      const result = await model.generateContent(parts);
      return result.response.text();
    }, { modelName: resolved.model, role: 'light', taskType: 'PRODUCT_ENRICHMENT' })
  );
}

export function resolveEnrichmentCategoryUpdate(job, aiItem) {
  const hasManualUsp = isUspManualLocked(job);
  const existingCategory = String(job?.category || '').trim();
  if (hasManualUsp && existingCategory) return null;
  return aiItem?.category || null;
}

async function enrichProduct(job) {
  const { id, product_name, raw_description, product_description, unique_selling_point, category, is_url, raw_response, packaging_status, packaging_type, is_in_packaging, tenantId } = job;
  const { imagePath, imageBuffer, mimeType } = resolveEnrichmentImageInput(job);
  const hasManualPackaging = isPackagingManualLocked({ is_url, raw_response, packaging_status, packaging_type, is_in_packaging });
  const hasManualUsp = isUspManualLocked({ raw_response, unique_selling_point, is_url });
  logToBulk(`[Enrichment] Memulai untuk "${product_name}" (${id})${imagePath ? ` [Vision: ${imagePath}]` : ' [Text-only]'}${hasManualUsp ? ' [USP: Manual/Curator Locked]' : ''}`, tenantId);

  const description = raw_description || product_description || '';
  const prompt = buildEnrichmentPrompt([{
    id,
    product_name,
    raw_description: description,
    packaging_status: hasManualPackaging ? packaging_status : null,
    packaging_type: hasManualPackaging ? packaging_type : null,
    unique_selling_point: hasManualUsp ? unique_selling_point : null,
    has_attached_image: Boolean(imageBuffer)
  }]);

  try {
    const rawResponse = await generateProductEnrichmentWithGemini(prompt, { itemId: id, tenantId, imageBuffer, mimeType });

    const enriched = JSON.parse(rawResponse);
    const rawItem = (enriched.products || [enriched])[0];
    if (!rawItem) throw new Error('Gemini tidak mengembalikan data produk');

    const item = await ensureEnglishProductTruths(rawItem, {
      itemId: id,
      tenantId,
      productName: product_name,
      logger: (msg) => logToBulk(msg, tenantId)
    });
    const pkgUpdates = resolveEnrichmentPackagingUpdates({ is_url, raw_response, packaging_status, packaging_type, is_in_packaging }, rawItem);

    let finalRawResponseJson = pkgUpdates.rawResponseJson;
    if (hasManualUsp && !finalRawResponseJson) {
      const parsedRaw = parseRawResponseSafe(raw_response);
      if (parsedRaw.usp_source !== 'manual') {
        parsedRaw.usp_source = 'manual';
        finalRawResponseJson = JSON.stringify(parsedRaw);
      }
    }

    const nextUsp = hasManualUsp
      ? unique_selling_point
      : JSON.stringify(item.unique_selling_point || []);

    await pgQuery(`
      UPDATE product_extractions
      SET unique_selling_point = $1,
          product_truth = $2,
          geometric_truth = $3,
          clean_photo_t2i_prompt = $4,
          t2i_prompt = NULL,
          i2v_action_prompt = NULL,
          category = COALESCE($5, category),
          packaging_type = COALESCE($6, packaging_type),
          is_in_packaging = COALESCE($7, is_in_packaging),
          packaging_status = COALESCE($8, packaging_status),
          raw_response = COALESCE($9, raw_response),
          enrichment_status = 'completed',
          enrichment_error = NULL,
          extraction_status = 'completed',
          updated_at = NOW()
      WHERE id = $10 AND tenant_id = $11
    `, [
      nextUsp,
      item.product_truth || null,
      item.geometric_truth || null,
      item.clean_photo_t2i_prompt || null,
      resolveEnrichmentCategoryUpdate({ raw_response, unique_selling_point, is_url, category }, item),
      pkgUpdates.packagingType,
      pkgUpdates.isInPackaging,
      pkgUpdates.packagingStatus,
      finalRawResponseJson,
      id,
      tenantId
    ]);

    // [Opsi B] Generasi foto dipisah secara total dari proses enrichment otomatis.
    // Kami TIDAK LAGI mengubah photo_status dari 'approved' menjadi 'pending' secara otomatis di sini.
    /*
    await pgQuery(`
      UPDATE product_extractions
      SET photo_status = 'pending', updated_at = NOW()
      WHERE id = $1 AND tenant_id = $2 AND photo_status = 'approved'
    `, [id, tenantId]);
    */

    logToBulk(`[Enrichment] ✅ "${product_name}" selesai diperkaya (generasi foto clean otomatis dilewati)`, tenantId);
  } catch (err) {
    logToBulk(`[Enrichment ERROR] "${product_name}": ${err.message}`, tenantId);
    let enrichmentError = err.message.slice(0, 500);
    const msgLower = err.message.toLowerCase();
    if (msgLower.includes('quota') || msgLower.includes('rate limit') || msgLower.includes('resource_exhausted') || msgLower.includes('429') || msgLower.includes('503')) {
      enrichmentError = `QUOTA_EXHAUSTED (dapat diulang): ${err.message}`.slice(0, 500);
    }
    await pgQuery(`
      UPDATE product_extractions
      SET enrichment_status = 'failed',
          enrichment_error = $1,
          extraction_status = 'failed',
          updated_at = NOW()
      WHERE id = $2 AND tenant_id = $3
    `, [enrichmentError, id, tenantId]).catch(() => {});
  }
}

export function buildEnrichmentPrompt(products) {
  return `Anda adalah expert E-commerce Copywriter, Visual Product Analyst, dan Branding Strategist.
Analisis produk berikut (BESERTA FOTO PRODUK TERLAMPIR jika tersedia) dan kembalikan JSON valid (tanpa markdown):
${JSON.stringify(products, null, 2)}

Definisi baku Product Truth & Geometric Truth:
${PRODUCT_TRUTH_DEFINITIONS}

Format output:
{
  "products": [
    {
      "id": "ID produk asli",
      "unique_selling_point": ["USP 1 (Bahasa Indonesia)", "USP 2 (Bahasa Indonesia)", "USP 3 (Bahasa Indonesia)"],
      "detected_packaging_type": "Jenis kemasan fisik utama dalam Bahasa Indonesia sesuai pengamatan foto (contoh: 'Jar Plastik', 'Botol Kaca', 'Standing Pouch', 'Kardus Kotak', 'Kaleng', atau 'Tanpa Kemasan')",
      "detected_is_in_packaging": true,
      "product_truth": "WAJIB Bahasa Inggris (English), 3-4 kalimat deskripsi tampilan luar produk/kemasan sesuai foto (warna dominan, letak logo, teks label aktual yang terlihat di foto, jenis tutup, aksen warna) untuk mengunci T2I",
      "geometric_truth": "WAJIB Bahasa Inggris (English), 2-3 kalimat bentuk 3D wadah & material/permukaan sesuai foto (silinder tegak, plastik bening/doff, tutup ulir, kaca tebal, dll.) untuk I2V",
      "category": "Kategori produk (Bahasa Indonesia)",
      "clean_photo_t2i_prompt": "Prompt Bahasa Inggris untuk foto produk clean berlatar putih — wajib akurat dengan foto produk, studio light, white background"
    }
  ]
}
Aturan & Ketentuan Khusus:
1. JSON wajib valid sesuai schema di atas.
2. ID harus sesuai dengan input.
3. "product_truth", "geometric_truth", dan "clean_photo_t2i_prompt" WAJIB ditulis sepenuhnya dalam Bahasa Inggris (English). Sebaliknya, "unique_selling_point" dan "category" WAJIB tetap dalam Bahasa Indonesia, dan "detected_packaging_type" juga ditulis dalam Bahasa Indonesia.
4. VISUAL GROUNDING KETAT: Bila foto terlampir (has_attached_image = true), amati foto terlebih dahulu sebelum menulis deskripsi. Bentuk wadah, tutup, warna dominan, dan material pada 'product_truth', 'geometric_truth', 'detected_packaging_type', dan 'clean_photo_t2i_prompt' WAJIB sesuai dengan foto terlampir, bukan ditebak dari nama atau kategori teks. Dilarang mengarang detail kemasan yang tidak terlihat pada foto.
5. Bila 'packaging_type' sudah terisi pada input (dari edit manual pengguna), WAJIB patuhi jenis kemasan tersebut untuk menyusun 'geometric_truth' dan 'clean_photo_t2i_prompt'.
6. Bila 'unique_selling_point' sudah terisi pada input (dari kurasi/edit manual pengguna), jadikan poin-poin tersebut sebagai referensi utama karakteristik produk.`;
}

// ============================================================
// FASE 2: DISPATCH FOTO (Gemini sync atau G-Labs async)
// ============================================================

export async function processProductPhoto(job) {
  const { id, product_name, raw_photo_url, clean_photo_t2i_prompt, photo_engine_request, tenantId } = job;
  logToBulk(`[Photo] Memproses foto untuk "${product_name}" (${id})`, tenantId);

  try {
    // Resolve reference image dari raw_photo_url
    let referenceImage = null;
    if (raw_photo_url) {
      const buf = readLocalImageToBuffer(raw_photo_url);
      if (buf) {
        const mime = detectImageMime(buf);
        referenceImage = `data:${mime};base64,${buf.toString('base64')}`;
      }
    }

    if (photo_engine_request === 'gpt_image_2') {
      if (!referenceImage) {
        throw new Error('Foto mentah belum tersimpan di server — upload foto mentah dulu.');
      }
      const prompt = buildGptProductPrompt(job);
      const { generateWithGlabs } = await import('./product-photo-providers/glabs.js');
      const result = await generateWithGlabs({ referenceImage, prompt, tenantId, engine: 'gpt_image_2' });
      pendingTaskModels.set(result.taskId, result.model || 'gpt_image_2');

      await pgQuery(`
        UPDATE product_extractions
        SET photo_task_id = $1,
            photo_provider = 'glabs',
            photo_status = 'processing',
            extraction_status = 'generating_image',
            updated_at = NOW()
        WHERE id = $2 AND tenant_id = $3
      `, [result.taskId, id, tenantId]);

      logToBulk(`[Photo] G-Labs (GPT Image 2) task ${result.taskId} dikirim untuk "${product_name}"`, tenantId);
      return;
    }

    const prompt = clean_photo_t2i_prompt || buildCleanProductPrompt(job);
    const provider = await resolveProductPhotoProvider(job, tenantId);

    if (provider === 'gemini') {
      const { generateWithGemini } = await import('./product-photo-providers/gemini.js');
      const result = await generateWithGemini({ referenceImage, prompt, tenantId });

      if (result.imageBuffer) {
        await saveAndCommitCleanPhoto({
          tenantId, productId: id, imageBuffer: result.imageBuffer,
          mimeType: result.mimeType, provider: 'gemini', photoModel: 'gemini', productName: product_name
        });
        return;
      }
    }

    // G-Labs async (jalur Nano Banana reguler)
    const { generateWithGlabs } = await import('./product-photo-providers/glabs.js');
    const result = await generateWithGlabs({ referenceImage, prompt, tenantId });
    pendingTaskModels.set(result.taskId, result.model || 'nano_banana');

    await pgQuery(`
      UPDATE product_extractions
      SET photo_task_id = $1,
          photo_provider = 'glabs',
          photo_status = 'processing',
          extraction_status = 'generating_image',
          updated_at = NOW()
      WHERE id = $2 AND tenant_id = $3
    `, [result.taskId, id, tenantId]);

    logToBulk(`[Photo] G-Labs task ${result.taskId} (${result.model || 'nano_banana'}) dikirim untuk "${product_name}"`, tenantId);
  } catch (err) {
    logToBulk(`[Photo ERROR] "${product_name}": ${err.message}`, tenantId);
    await pgQuery(`
      UPDATE product_extractions
      SET photo_status = 'failed',
          photo_error = $1,
          photo_engine_request = NULL,
          extraction_status = 'failed',
          updated_at = NOW()
      WHERE id = $2 AND tenant_id = $3
    `, [err.message.slice(0, 500), id, tenantId]).catch(() => {});
  }
}

// ============================================================
// FASE 3: POLLING G-LABS & SIMPAN HASIL
// ============================================================

export async function pollPendingProductPhotoTasks({ tenantId, limit = 20 }) {
  const res = await pgQuery(`
    SELECT id, product_name, photo_task_id, photo_engine_request, tenant_id
    FROM product_extractions
    WHERE tenant_id = $1
      AND photo_status = 'processing'
      AND photo_provider = 'glabs'
      AND photo_task_id IS NOT NULL
    ORDER BY updated_at ASC
    LIMIT $2
  `, [tenantId, limit]);

  for (const product of res.rows) {
    try {
      logToBulk(`[Polling] Memeriksa task ${product.photo_task_id} untuk "${product.product_name}"`, tenantId);
      const pollResult = await pollGlabsPhotoTask(product.photo_task_id);

      if (pollResult.completed) {
        const trackedModel = pendingTaskModels.get(product.photo_task_id);
        pendingTaskModels.delete(product.photo_task_id);
        const resolvedPhotoModel = product.photo_engine_request === 'gpt_image_2'
          ? 'gpt_image_2'
          : (trackedModel || 'nano_banana');

        await saveAndCommitCleanPhoto({
          tenantId,
          productId: product.id,
          imageBuffer: pollResult.imageBuffer,
          mimeType: pollResult.mimeType,
          provider: 'glabs',
          photoModel: resolvedPhotoModel,
          productName: product.product_name
        });
      } else if (pollResult.failed) {
        pendingTaskModels.delete(product.photo_task_id);
        logToBulk(`[Polling] ❌ Task gagal untuk "${product.product_name}": ${pollResult.error || 'G-Labs task failed'}`, tenantId);
        await pgQuery(`
          UPDATE product_extractions
          SET photo_status = 'failed',
              photo_error = $1,
              photo_engine_request = NULL,
              extraction_status = 'failed',
              updated_at = NOW()
          WHERE id = $2 AND tenant_id = $3
        `, [String(pollResult.error || 'G-Labs task gagal').slice(0, 500), product.id, tenantId]);
      }
      // masih processing: tidak ada update
    } catch (err) {
      logToBulk(`[Polling ERROR] task ${product.photo_task_id}: ${err.message}`, tenantId);
    }
  }
}

// ============================================================
// HELPER: SIMPAN CLEAN PHOTO & UPDATE DB
// ============================================================

async function saveAndCommitCleanPhoto({ tenantId, productId, imageBuffer, mimeType, provider, photoModel = null, productName }) {
  try {
    const saved = await saveCleanProductImage({ tenantId, productId, buffer: imageBuffer, mimeType });
    const sha256 = sha256Hex(imageBuffer);
    const autoApprove = Number(getSetting('product_photo_auto_approve') || '0') === 1;
    const newStatus = autoApprove ? 'approved' : 'needs_review';
    const newExtractionStatus = autoApprove ? 'completed' : 'completed'; // selalu completed (review di UI)

    await pgQuery(`
      UPDATE product_extractions
      SET previous_clean_photo_url = CASE
            WHEN COALESCE(NULLIF(cleaned_photo_url, ''), NULLIF(clean_photo_url, '')) IS NOT NULL
             AND COALESCE(NULLIF(cleaned_photo_url, ''), NULLIF(clean_photo_url, '')) <> $1
            THEN COALESCE(NULLIF(cleaned_photo_url, ''), NULLIF(clean_photo_url, ''))
            ELSE previous_clean_photo_url
          END,
          previous_photo_model = CASE
            WHEN COALESCE(NULLIF(cleaned_photo_url, ''), NULLIF(clean_photo_url, '')) IS NOT NULL
             AND COALESCE(NULLIF(cleaned_photo_url, ''), NULLIF(clean_photo_url, '')) <> $1
            THEN photo_model
            ELSE previous_photo_model
          END,
          clean_photo_url = $1,
          cleaned_photo_url = $1,
          photo_url = $1,
          photo_status = $2,
          photo_provider = $3,
          photo_model = $7,
          photo_engine_request = NULL,
          photo_error = NULL,
          extraction_status = $4,
          updated_at = NOW()
      WHERE id = $5 AND tenant_id = $6
    `, [
      saved.relativePath,
      newStatus,
      provider,
      newExtractionStatus,
      productId,
      tenantId,
      photoModel
    ]);

    // Jangan menulis generated_photo_url atau active_photo pada pipeline baru

    logToBulk(`[Photo] ✅ Clean photo disimpan untuk "${productName}": ${saved.relativePath} (${newStatus}, model=${photoModel || provider})`, tenantId);
  } catch (err) {
    logToBulk(`[Save Clean ERROR] "${productName}": ${err.message}`, tenantId);
    await pgQuery(`
      UPDATE product_extractions
      SET photo_status = 'failed',
          photo_error = $1,
          extraction_status = 'completed',
          updated_at = NOW()
      WHERE id = $2 AND tenant_id = $3
    `, [err.message.slice(0, 500), productId, tenantId]).catch(() => {});
  }
}

// ============================================================
// AUTO-RECOVERY UNTUK STALE / ZOMBIE JOBS
// ============================================================

/**
 * Auto-recovery untuk mendeteksi job yang macet/basi di status 'processing' (> 10 menit)
 */
export async function healStaleProcessingJobs({ tenantId }) {
  try {
    // 1. Reset enrichment_status yang gantung di 'processing' > 10 menit ke 'failed'
    await pgQuery(`
      UPDATE product_extractions
      SET enrichment_status = 'failed',
          enrichment_error = 'Pengayaan AI terputus (stale processing timeout)',
          extraction_status = 'completed',
          updated_at = NOW()
      WHERE tenant_id = $1
        AND enrichment_status = 'processing'
        AND updated_at < NOW() - INTERVAL '10 minutes'
    `, [tenantId]);

    // 2. Reset photo_status yang gantung di 'processing' tanpa photo_task_id > 10 menit ke 'failed'
    await pgQuery(`
      UPDATE product_extractions
      SET photo_status = 'failed',
          photo_error = 'Pemrosesan foto terputus (stale processing timeout)',
          photo_engine_request = NULL,
          extraction_status = 'completed',
          updated_at = NOW()
      WHERE tenant_id = $1
        AND photo_status = 'processing'
        AND (photo_task_id IS NULL OR photo_provider IS NULL)
        AND updated_at < NOW() - INTERVAL '10 minutes'
    `, [tenantId]);

    // 3. Sinkronisasi extraction_status yang tertinggal sebagai pending_image padahal foto sudah selesai/approved/failed
    await pgQuery(`
      UPDATE product_extractions
      SET extraction_status = 'completed',
          updated_at = NOW()
      WHERE tenant_id = $1
        AND extraction_status IN ('pending_image', 'generating_image', 'pending')
        AND (
          photo_status IN ('approved', 'needs_review', 'completed')
          OR (enrichment_status = 'completed' AND photo_status = 'failed')
        )
    `, [tenantId]);
  } catch (err) {
    console.error('[Bulk Worker Heal Error]:', err.message);
  }
}

// ============================================================
// ENTRY POINT — DIPANGGIL OLEH SCHEDULER
// ============================================================

// Fungsi bantu internal untuk menjalankan satu cycle per tenant
async function runBulkCycleForTenant(tenantId) {
  logToBulk('======= Bulk Worker Cycle Start =======', tenantId);

  // Auto-heal stale jobs
  await healStaleProcessingJobs({ tenantId });

  // Fase 1: Enrichment
  try {
    const enrichmentJobs = await claimPendingEnrichmentProducts({ tenantId, limit: 10 });
    if (enrichmentJobs.length > 0) {
      logToBulk(`Menemukan ${enrichmentJobs.length} produk pending enrichment.`, tenantId);
      for (const job of enrichmentJobs) {
        await enrichProduct(job);
      }
    }
  } catch (err) {
    logToBulk(`[Enrichment Claim ERROR]: ${err.message}`, tenantId);
  }

  // Fase 2: Photo dispatch
  try {
    const photoJobs = await claimPendingPhotoProducts({ tenantId, limit: 5 });
    if (photoJobs.length > 0) {
      logToBulk(`Menemukan ${photoJobs.length} produk pending foto.`, tenantId);
      for (const job of photoJobs) {
        await processProductPhoto(job);
      }
    }
  } catch (err) {
    logToBulk(`[Photo Claim ERROR]: ${err.message}`, tenantId);
  }

  // Fase 3: G-Labs polling
  try {
    await pollPendingProductPhotoTasks({ tenantId, limit: 20 });
  } catch (err) {
    logToBulk(`[Polling ERROR]: ${err.message}`, tenantId);
  }

  logToBulk('======= Bulk Worker Cycle End =======', tenantId);
}

export async function processProductBulkEnrichment() {
  let activeTenantId;
  try {
    // Gunakan AsyncLocalStorage langsung untuk mendeteksi context
    activeTenantId = tenantContext.getStore();
  } catch (_) {
    activeTenantId = null;
  }

  // Skenario A: Dipanggil dalam context request tenant tertentu (misal: API manual trigger)
  if (activeTenantId && activeTenantId !== '__none__') {
    await runBulkCycleForTenant(activeTenantId);
    return;
  }

  // Skenario B: Dipanggil secara global oleh Scheduler (background loop)
  // Ambil semua tenant_id yang memiliki antrean produk aktif
  try {
    const pendingTenants = await pgQuery(`
      SELECT DISTINCT tenant_id FROM product_extractions
      WHERE enrichment_status = 'pending'
         OR photo_status = 'pending'
         OR (photo_status = 'processing' AND photo_provider = 'glabs' AND photo_task_id IS NOT NULL)
    `);

    await Promise.all(pendingTenants.rows.map(async (row) => {
      const tId = row.tenant_id;
      if (tId && tId !== '__none__') {
        await tenantContext.run(tId, async () => {
          await runBulkCycleForTenant(tId);
        });
      }
    }));
  } catch (err) {
    console.error('[Product Bulk Worker] Gagal mendeteksi antrean tenant:', err.message);
  }
}
