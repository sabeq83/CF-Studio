import { pgQuery } from './db-pg.js';
import { tenantContext } from './tenant-context.js';
import {
  buildCleanProductPrompt,
  generateCleanProductPhoto,
  resolveProductPhotoProvider
} from './product-photo-service.js';
import { pollGlabsPhotoTask } from './product-photo-providers/glabs.js';
import { loadResearchImageBuffer, saveResearchBatchImage } from './research-image-service.js';

export function resolveActiveItemSourcePhoto(item) {
  if (!item) return null;
  if (item.uploaded_photo_url) return item.uploaded_photo_url;
  const gallery = Array.isArray(item.gallery_urls) ? item.gallery_urls : [];
  if (item.selected_photo_source === 'gallery' && gallery[item.selected_photo_index]) {
    return gallery[item.selected_photo_index];
  }
  return item.raw_photo_url || gallery[item.selected_photo_index] || gallery[0] || null;
}

export function buildResearchStudioPrompt(item) {
  const productName = item?.copy_draft?.nama_final || item?.raw_product?.name || '';
  const basePrompt = buildCleanProductPrompt({ product_name: productName });
  const note = String(item?.studio_prompt_note || '').trim();
  if (!note) return basePrompt;
  return `${basePrompt}\nAdditional user selection note (lower priority than keeping product identity accurate): ${note}`;
}

async function ensureLocalReferenceDataUri(item, tenantId, { fetchImpl = globalThis.fetch } = {}) {
  const sourceRef = resolveActiveItemSourcePhoto(item);
  if (!sourceRef) {
    throw new Error('Foto sumber tidak tersedia untuk diproses Studio.');
  }

  const loaded = await loadResearchImageBuffer({
    sourcePathOrUrl: sourceRef,
    tenantId,
    fetchImpl
  });
  if (!loaded?.buffer) {
    throw new Error('Gagal memuat foto sumber dari storage maupun URL.');
  }

  let localPath = loaded.localPath;
  if (!localPath) {
    const saved = await saveResearchBatchImage({
      tenantId,
      batchId: item.batch_id,
      itemId: item.id,
      kind: 'raw',
      buffer: loaded.buffer
    });
    localPath = saved.relativePath;
    if (!item.raw_photo_url) {
      await pgQuery(
        `UPDATE research_items SET raw_photo_url = $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3`,
        [localPath, item.id, tenantId]
      );
    }
  }

  const dataUri = `data:${loaded.mimeType};base64,${loaded.buffer.toString('base64')}`;
  return { dataUri, localPath, buffer: loaded.buffer, mimeType: loaded.mimeType };
}

export async function refreshBatchStudioStatus(batchId, tenantId) {
  const pendingRes = await pgQuery(
    `SELECT COUNT(*)::int AS cnt
     FROM research_items
     WHERE batch_id = $1 AND tenant_id = $2 AND studio_status IN ('queued', 'processing')`,
    [batchId, tenantId]
  );
  const remaining = pendingRes.rows[0]?.cnt || 0;
  if (remaining === 0) {
    const updated = await pgQuery(
      `UPDATE research_batches
       SET status = 'ready_for_review', updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 AND status IN ('processing_studio', 'scraping', 'awaiting_pre_studio')
       RETURNING *`,
      [batchId, tenantId]
    );
    return updated.rows[0] || null;
  }
  return null;
}

export async function dispatchStudioForItems({
  batchId,
  tenantId,
  items,
  studioDeps = {}
}) {
  const generateFn = studioDeps.generateCleanProductPhoto || generateCleanProductPhoto;
  const resolveProviderFn = studioDeps.resolveProductPhotoProvider || resolveProductPhotoProvider;
  const fetchImpl = studioDeps.fetchImpl || globalThis.fetch;

  await pgQuery(
    `UPDATE research_batches SET status = 'processing_studio', updated_at = NOW() WHERE id = $1 AND tenant_id = $2`,
    [batchId, tenantId]
  );

  const results = [];
  for (const item of items) {
    try {
      if (!item.included || item.studio_mode === 'skip') {
        await pgQuery(
          `UPDATE research_items
           SET studio_status = 'skipped', studio_error = NULL, updated_at = NOW()
           WHERE id = $1 AND tenant_id = $2`,
          [item.id, tenantId]
        );
        results.push({ id: item.id, studio_status: 'skipped' });
        continue;
      }

      if (item.studio_mode === 'use_original') {
        const ref = await ensureLocalReferenceDataUri(item, tenantId, { fetchImpl });
        await pgQuery(
          `UPDATE research_items
           SET clean_photo_url = $1,
               studio_status = 'skipped',
               studio_provider = 'original',
               studio_task_id = NULL,
               studio_error = NULL,
               updated_at = NOW()
           WHERE id = $2 AND tenant_id = $3`,
          [ref.localPath, item.id, tenantId]
        );
        results.push({ id: item.id, studio_status: 'skipped', clean_photo_url: ref.localPath });
        continue;
      }

      const ref = await ensureLocalReferenceDataUri(item, tenantId, { fetchImpl });
      const prompt = buildResearchStudioPrompt(item);
      const productName = item?.copy_draft?.nama_final || item?.raw_product?.name || '';
      const provider = await resolveProviderFn({ product_name: productName }, tenantId);

      const output = await generateFn({
        product: { product_name: productName },
        referenceImage: ref.dataUri,
        prompt,
        provider,
        tenantId
      });

      if (output?.imageBuffer) {
        const savedClean = await saveResearchBatchImage({
          tenantId,
          batchId,
          itemId: item.id,
          kind: 'studio',
          buffer: output.imageBuffer
        });
        await pgQuery(
          `UPDATE research_items
           SET clean_photo_url = $1,
               studio_status = 'completed',
               studio_provider = $2,
               studio_task_id = NULL,
               studio_error = NULL,
               updated_at = NOW()
           WHERE id = $3 AND tenant_id = $4`,
          [savedClean.relativePath, output.provider || provider || 'gemini', item.id, tenantId]
        );
        results.push({ id: item.id, studio_status: 'completed', clean_photo_url: savedClean.relativePath });
      } else if (output?.taskId) {
        await pgQuery(
          `UPDATE research_items
           SET studio_status = 'processing',
               studio_provider = $1,
               studio_task_id = $2,
               studio_error = NULL,
               updated_at = NOW()
           WHERE id = $3 AND tenant_id = $4`,
          [output.provider || 'glabs', output.taskId, item.id, tenantId]
        );
        results.push({ id: item.id, studio_status: 'processing', studio_task_id: output.taskId });
      } else {
        throw new Error('Studio provider tidak mengembalikan hasil gambar maupun taskId.');
      }
    } catch (err) {
      await pgQuery(
        `UPDATE research_items
         SET studio_status = 'failed',
             studio_task_id = NULL,
             studio_error = $1,
             updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3`,
        [String(err.message || 'Gagal menjalankan Studio').slice(0, 500), item.id, tenantId]
      );
      results.push({ id: item.id, studio_status: 'failed', error: err.message });
    }
  }

  await refreshBatchStudioStatus(batchId, tenantId);
  return results;
}

export async function pollResearchStudioBatch(batchId, tenantId, { studioDeps = {} } = {}) {
  const pollFn = studioDeps.pollGlabsPhotoTask || pollGlabsPhotoTask;
  const res = await pgQuery(
    `SELECT id, batch_id, tenant_id, studio_task_id
     FROM research_items
     WHERE batch_id = $1
       AND tenant_id = $2
       AND studio_status = 'processing'
       AND studio_task_id IS NOT NULL`,
    [batchId, tenantId]
  );

  for (const row of res.rows) {
    try {
      const pollResult = await pollFn(row.studio_task_id);
      if (pollResult?.completed && pollResult.imageBuffer) {
        const savedClean = await saveResearchBatchImage({
          tenantId,
          batchId,
          itemId: row.id,
          kind: 'studio',
          buffer: pollResult.imageBuffer
        });
        await pgQuery(
          `UPDATE research_items
           SET clean_photo_url = $1,
               studio_status = 'completed',
               studio_error = NULL,
               updated_at = NOW()
           WHERE id = $2 AND tenant_id = $3`,
          [savedClean.relativePath, row.id, tenantId]
        );
      } else if (pollResult?.failed) {
        await pgQuery(
          `UPDATE research_items
           SET studio_status = 'failed',
               studio_error = $1,
               updated_at = NOW()
           WHERE id = $2 AND tenant_id = $3`,
          [String(pollResult.error || 'G-Labs task gagal').slice(0, 500), row.id, tenantId]
        );
      }
    } catch (err) {
      console.warn(`[Research Studio Poll Warning] item=${row.id}: ${err.message}`);
    }
  }

  return await refreshBatchStudioStatus(batchId, tenantId);
}

export async function pollAllPendingResearchStudioTasks(studioDeps = {}) {
  try {
    const res = await pgQuery(
      `SELECT DISTINCT batch_id, tenant_id
       FROM research_items
       WHERE studio_status = 'processing' AND studio_task_id IS NOT NULL`
    );
    for (const row of res.rows) {
      if (!row.tenant_id || row.tenant_id === '__none__') continue;
      await tenantContext.run(row.tenant_id, async () => {
        await pollResearchStudioBatch(row.batch_id, row.tenant_id, { studioDeps });
      });
    }
  } catch (err) {
    console.warn('[Research Studio Global Poll Warning]:', err.message);
  }
}
