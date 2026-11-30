import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { 
  getMultiplierTasks, 
  getMultiplierTasksByBatchId,
  getMultiplierTaskById,
  listMultiplierCampaignSummaries,
  createMultiplierTask,
  getSetting,
  setSetting,
  dbAll
} from '@/lib/db';
import { generateCampaignId } from '@/lib/id-generator';
import { normalizeBridgePayload } from '@/lib/bridging/bridge-plan';
import {
  IN_PROGRESS_STUCK_STATUSES,
  inspectMultiplierTaskArtifacts,
  resolveMultiplierStageRetryTarget,
} from '@/lib/multiplier-artifacts';

function applyNormalizedBridgingConfig(bridgingConfig, vsoConfig) {
  const defaultActive = bridgingConfig?.campaign_type !== 'pure_storytelling' && bridgingConfig?.is_bridging_active !== false;
  const normalized = normalizeBridgePayload(bridgingConfig, vsoConfig, {
    targetClips: vsoConfig?.target_clips_count || vsoConfig?.targetClipsCount || null,
    defaultActive
  });
  if (normalized.active && normalized.errors.length > 0) {
    return { error: normalized.errors[0] };
  }
  const updated = {
    ...(bridgingConfig || {}),
    is_bridging_active: normalized.active,
    bridging_mode: normalized.bridgingMode,
    bridgingMode: normalized.bridgingMode,
    vo_product_mention: normalized.voProductMention,
    voProductMention: normalized.voProductMention,
    bridge_at_clip: normalized.legacy.bridge_at_clip,
    bridge_duration_clips: normalized.legacy.bridge_duration_clips
  };
  if (normalized.active) {
    updated.bridge_segments = normalized.segments;
  } else {
    delete updated.bridge_segments;
  }
  return { bridgingConfig: updated };
}

import { withTenantContext } from '@/lib/auth';

export const GET = withTenantContext(async (request) => {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode');
    if (mode === 'summary') {
      const limit = Math.min(Math.max(Number(searchParams.get('limit') || 20), 1), 200);
      const offset = Math.max(Number(searchParams.get('offset') || 0), 0);
      const brandId = searchParams.get('brandId') || 'all';
      const status = searchParams.get('status') || 'all';
      const q = searchParams.get('q') || '';
      const { campaigns, total, hasMore } = await listMultiplierCampaignSummaries({ limit, offset, brandId, status, q });
      const isSchedulerActive = await getSetting('multiplier_scheduler_active') !== 'false';
      return NextResponse.json({
        success: true,
        campaigns,
        pagination: { total, limit, offset, hasMore },
        isSchedulerActive
      });
    }

    const batchId = searchParams.get('batchId');
    let tasks = [];
    if (batchId) {
      tasks = await getMultiplierTasksByBatchId(batchId);
    } else {
      tasks = await getMultiplierTasks();
    }

    // Deterministic steady ascending sorting (Baris 1 s/d N)
    tasks.sort((a, b) => {
      const aIdx = (a.row_index !== null && a.row_index !== undefined) ? Number(a.row_index) : 0;
      const bIdx = (b.row_index !== null && b.row_index !== undefined) ? Number(b.row_index) : 0;
      if (aIdx !== bIdx) return aIdx - bIdx;
      return (a.id || '').localeCompare(b.id || '', undefined, { numeric: true });
    });
    const taskIds = tasks.map(t => t.id);
    let syncedMap = {};
    if (taskIds.length > 0) {
      const placeholders = taskIds.map(() => '?').join(',');
      const cfRows = await dbAll(
        `SELECT id, source_item_id, video_id, pipeline_status FROM content_flow_items WHERE source_item_id IN (${placeholders}) OR id IN (${taskIds.map(() => '?').join(',')})`,
        [...taskIds, ...taskIds.map(tid => `multiplier_${tid}`)]
      );
      for (const cf of cfRows) {
        if (cf.source_item_id) syncedMap[cf.source_item_id] = cf;
        if (cf.id) syncedMap[cf.id] = cf;
      }
    }
    const productIds = [...new Set(tasks.map(t => t.target_product_id).filter(Boolean))];
    const productMap = {};
    if (productIds.length > 0) {
      const prodPlaceholders = productIds.map(() => '?').join(',');
      const prodRows = await dbAll(
        `SELECT id, product_name, active_photo, photo_status, clean_photo_url, cleaned_photo_url, raw_photo_url, generated_photo_url, photo_url
         FROM product_extractions WHERE id IN (${prodPlaceholders})`,
        productIds
      );
      for (const p of prodRows) {
        productMap[p.id] = p;
      }
    }
    for (const task of tasks) {
      const glabsTasks = await dbAll('SELECT * FROM glabs_tasks WHERE campaign_id = ? ORDER BY item_id ASC', [task.id]);
      task.glabs_tasks = glabsTasks.map(gt => ({
        ...gt,
        clip_index: Number(gt.item_id),
        prompt: gt.clip_index
      }));
      const matchedCf = syncedMap[task.id] || syncedMap[`multiplier_${task.id}`];
      task.is_synced_to_contentflow = Boolean(matchedCf);
      task.content_flow_item_id = matchedCf ? matchedCf.id : null;
      task.content_flow_video_id = matchedCf ? matchedCf.video_id : null;
      task.product_ref = task.target_product_id ? (productMap[task.target_product_id] || null) : null;
      task.artifacts = inspectMultiplierTaskArtifacts(task, glabsTasks);
    }
    const isSchedulerActive = await getSetting('multiplier_scheduler_active') !== 'false';
    return NextResponse.json({ success: true, tasks, isSchedulerActive });
  } catch (error) {
    console.error('[Multiplier API] GET error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
});

export const PATCH = withTenantContext(async (request) => {
  try {
    const body = await request.json();
    const { schedulerActive, action, batchId, taskId, id } = body;

    if (schedulerActive !== undefined || action === 'toggle_scheduler') {
      let nextState;
      if (schedulerActive !== undefined) {
        nextState = Boolean(schedulerActive);
      } else {
        const current = (await getSetting('multiplier_scheduler_active')) !== 'false';
        nextState = !current;
      }
      await setSetting('multiplier_scheduler_active', nextState ? 'true' : 'false');
      return NextResponse.json({ 
        success: true, 
        isSchedulerActive: nextState, 
        isActive: nextState 
      });
    }

    if (action === 'retry_task') {
      const { dbRun } = await import('@/lib/db');
      const targetTaskId = taskId || id;
      if (!targetTaskId) {
        return NextResponse.json({ success: false, error: 'taskId wajib disertakan untuk aksi retry_task' }, { status: 400 });
      }

      const task = await getMultiplierTaskById(targetTaskId);
      if (!task) {
        return NextResponse.json({ success: false, error: 'Task tidak ditemukan' }, { status: 404 });
      }

      const force = Boolean(body.force);
      const canRecoverStuck = force && IN_PROGRESS_STUCK_STATUSES.has(task.status);
      if (task.status !== 'failed' && !canRecoverStuck) {
        return NextResponse.json({
          success: false,
          error: `Task ${targetTaskId} berstatus '${task.status}', hanya task 'failed' (atau task in-progress macet dengan force=true) yang bisa di-retry.`
        }, { status: 409 });
      }

      const requestedStage = typeof body.stage === 'string' && body.stage.trim() ? body.stage.trim() : null;
      const mode = body.mode === 'restart_all' ? 'restart_all' : 'smart_resume';
      let nextStatus = 'pending_resolution';
      let resumedLabel = 'Dari Awal';
      let artifacts = null;

      if (requestedStage) {
        const glabsTasks = await dbAll('SELECT task_id, status, video_url FROM glabs_tasks WHERE campaign_id = ? ORDER BY item_id ASC', [targetTaskId]);
        const target = resolveMultiplierStageRetryTarget(task, requestedStage, glabsTasks);
        if (!target.ok) {
          return NextResponse.json({ success: false, error: target.error, artifacts: target.artifacts || null }, { status: target.statusCode || 400 });
        }
        nextStatus = target.nextStatus;
        resumedLabel = target.label;
        artifacts = target.artifacts;
      } else if (mode === 'smart_resume') {
        const glabsTasks = await dbAll('SELECT task_id, status, video_url FROM glabs_tasks WHERE campaign_id = ? ORDER BY item_id ASC', [targetTaskId]);
        artifacts = inspectMultiplierTaskArtifacts(task, glabsTasks);
        nextStatus = artifacts.recommended_resume_stage || 'pending_resolution';
        resumedLabel = artifacts.recommended_resume_label || nextStatus;
      }

      const sql = nextStatus === 'ffmpeg_muxing'
        ? `UPDATE re_multiplier_tasks
           SET status = ?, error_message = NULL, failed_stage = NULL, ffmpeg_output_path = NULL
           WHERE id = ? AND status = ?`
        : `UPDATE re_multiplier_tasks
           SET status = ?, error_message = NULL, failed_stage = NULL
           WHERE id = ? AND status = ?`;
      const result = await dbRun(sql, [nextStatus, targetTaskId, task.status]);

      return NextResponse.json({
        success: true,
        resumed_stage: nextStatus,
        resumed_label: resumedLabel,
        mode: requestedStage ? `stage:${requestedStage}` : mode,
        forced: canRecoverStuck,
        artifacts,
        message: requestedStage
          ? `Task ${targetTaskId} ditrigger ulang pada tahap ${resumedLabel} (${nextStatus}).`
          : (mode === 'restart_all'
              ? `Task ${targetTaskId} diulang dari awal (pending_resolution).`
              : `Task ${targetTaskId} dilanjutkan langsung dari tahap ${resumedLabel} (${nextStatus}).`),
        affected: result.changes || result.rowCount || 0
      });
    }

    if (action && batchId) {
      const { dbRun } = await import('@/lib/db');
      if (action === 'start_campaign') {
        const result = await dbRun(`
          UPDATE re_multiplier_tasks 
          SET status = 'pending_resolution', error_message = NULL 
          WHERE batch_id = ? AND status = 'draft'
        `, [batchId]);
        return NextResponse.json({ 
          success: true, 
          message: `Kampanye ${batchId} berhasil dimulai (${result.changes || result.rowCount || 0} tugas diaktifkan).`,
          affected: result.changes || result.rowCount || 0
        });
      } else if (action === 'pause') {
        await dbRun(`
          UPDATE re_multiplier_tasks 
          SET paused_previous_status = status, status = 'paused' 
          WHERE batch_id = ? AND status NOT IN ('completed', 'failed', 'paused')
        `, [batchId]);
        return NextResponse.json({ success: true, message: 'Kampanye berhasil dijeda.' });
      } else if (action === 'resume') {
        await dbRun(`
          UPDATE re_multiplier_tasks 
          SET status = COALESCE(paused_previous_status, 'pending_resolution'), paused_previous_status = NULL 
          WHERE batch_id = ? AND status = 'paused'
        `, [batchId]);
        return NextResponse.json({ success: true, message: 'Kampanye berhasil dilanjutkan.' });
      }
    }

    return NextResponse.json({ success: false, error: 'Field "schedulerActive" atau "action" + "batchId" / "taskId" tidak valid' }, { status: 400 });
  } catch (error) {
    console.error('[Multiplier API] PATCH error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
});

export const POST = withTenantContext(async (request) => {
  try {
    const contentType = request.headers.get('content-type') || '';
    let parsedBody = {};
    let productRefImagePath = null;
    const batchTaskId = generateCampaignId('mul');

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      parsedBody = {
        deconstruct_asset_id: formData.get('deconstruct_asset_id'),
        target_product_url: formData.get('target_product_url') || '',
        affiliate_url: formData.get('affiliate_url') || '',
        production_mode: formData.get('production_mode') || 'single', // 'single' or 'mass'
        csv_data_json: formData.get('csv_data_json') || null, // mass mode json array
        vso_config_json: formData.get('vso_config_json') || '{}',
        bridging_config_json: formData.get('bridging_config_json') || '{}',
        audio_config_json: formData.get('audio_config_json') || '{}',
        enable_vo_audit: Number(formData.get('enable_vo_audit') || 1),
        generate_recipe: Number(formData.get('generate_recipe') || 0),
        rows: formData.get('rows') ? JSON.parse(formData.get('rows')) : null,
        shared_config: formData.get('shared_config') ? JSON.parse(formData.get('shared_config')) : null,
        mode: formData.get('mode') || null,
        campaign_name: formData.get('campaign_name') || null,
        campaignName: formData.get('campaignName') || null,
        brand_profile_id: formData.get('brand_profile_id') || null,
        selectedBrandId: formData.get('selectedBrandId') || null,
        account_name: formData.get('account_name') || null,
        accountName: formData.get('accountName') || null,
        initial_status: formData.get('initial_status') || formData.get('status') || null,
        status: formData.get('status') || formData.get('initial_status') || null
      };

      // Handle product media file upload
      const file = formData.get('product_media');
      if (file && typeof file !== 'string' && file.name) {
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'products');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }

        const ext = path.extname(file.name) || '.png';
        const filename = `product_ref_multiplier_${batchTaskId}${ext}`;
        const filePath = path.join(uploadsDir, filename);
        fs.writeFileSync(filePath, buffer);
        productRefImagePath = `/uploads/products/${filename}`;
      } else {
        productRefImagePath = formData.get('product_ref_image_path') || null;
      }
    } else {
      parsedBody = await request.json();
    }

    const {
      deconstruct_asset_id,
      target_product_url,
      affiliate_url,
      production_mode = 'single',
      csv_data_json,
      vso_config_json,
      bridging_config_json,
      audio_config_json,
      enable_vo_audit = 1,
      generate_recipe = 0,
      rows,
      shared_config,
      mode,
      campaign_name,
      campaignName,
      brand_profile_id,
      selectedBrandId,
      account_name,
      accountName,
      initial_status,
      status
    } = parsedBody;

    const parsedGenerateRecipe = Number(generate_recipe || 0);
    const targetInitialStatus = (initial_status === 'draft' || status === 'draft') ? 'draft' : 'pending_resolution';

    // Support new format: rows payload in body
    if (rows && Array.isArray(rows)) {
      if (rows.length === 0) {
        return NextResponse.json({ success: false, error: 'rows tidak boleh kosong' }, { status: 400 });
      }
      if (rows.length > 20) {
        return NextResponse.json({ success: false, error: 'Maksimum 20 kombinasi per submit' }, { status: 400 });
      }

      let vsoConfig = {};
      let bridgingConfig = {};
      let audioConfig = {};
      try { vsoConfig = typeof vso_config_json === 'string' ? JSON.parse(vso_config_json) : (vso_config_json || {}); } catch(_) {}
      try { bridgingConfig = typeof bridging_config_json === 'string' ? JSON.parse(bridging_config_json) : (bridging_config_json || {}); } catch(_) {}
      try { audioConfig = typeof audio_config_json === 'string' ? JSON.parse(audio_config_json) : (audio_config_json || {}); } catch(_) {}

      // Validate each row
      for (const row of rows) {
        if (!row.deconstruct_asset_id) {
          return NextResponse.json({ success: false, error: 'Setiap baris wajib memiliki deconstruct_asset_id' }, { status: 400 });
        }
        const isPureStorytelling = row.campaign_type === 'pure_storytelling' || bridgingConfig.campaign_type === 'pure_storytelling' || bridgingConfig.is_bridging_active === false;
        if (!isPureStorytelling && !row.target_product_url && !row.target_product_id) {
          return NextResponse.json({ success: false, error: 'Setiap baris wajib memiliki target_product_url atau target_product_id' }, { status: 400 });
        }
      }

      const { createMultiplierBatchWithTasks } = await import('@/lib/db');

      if (productRefImagePath) {
        bridgingConfig.product_ref_image_path = productRefImagePath;
      }

      const normRes = applyNormalizedBridgingConfig(bridgingConfig, vsoConfig);
      if (normRes.error) {
        return NextResponse.json({ success: false, error: normRes.error }, { status: 400 });
      }
      bridgingConfig = normRes.bridgingConfig;

      // Standardisasi ID Kampanye Multiplier selaras Pillar ('opc') dan RE ('re'): mul_YYMMDD_6hex
      const batchId = generateCampaignId('mul');

      const effectiveCampaignName = campaign_name || campaignName || bridgingConfig.campaign_name || bridgingConfig.campaignName || audioConfig.campaignName || null;
      const effectiveBrandProfileId = brand_profile_id || selectedBrandId || bridgingConfig.brand_profile_id || audioConfig.brandProfileId || null;
      const effectiveAccountName = account_name || accountName || bridgingConfig.brandName || bridgingConfig.account_name || audioConfig.accountName || null;

      const batch = {
        batch_id: batchId,
        campaign_name: effectiveCampaignName,
        brand_profile_id: effectiveBrandProfileId,
        account_name: effectiveAccountName,
        shared_config: shared_config || { vso: vsoConfig, bridging: bridgingConfig, audio: audioConfig },
        enable_vo_audit: Number(enable_vo_audit !== undefined ? enable_vo_audit : 1),
        generate_recipe: parsedGenerateRecipe,
        initial_status: targetInitialStatus,
        status: targetInitialStatus
      };

      await createMultiplierBatchWithTasks(batch, rows);

      return NextResponse.json({
        success: true,
        message: targetInitialStatus === 'draft'
          ? `Berhasil menyimpan draft kampanye ${batchId} dengan ${rows.length} tugas.`
          : `Berhasil mendaftarkan batch ${batchId} dengan ${rows.length} tugas.`,
        batch_id: batchId,
        status: targetInitialStatus
      });
    }

    // Legacy formats
    if (!deconstruct_asset_id) {
      return NextResponse.json({ success: false, error: 'deconstruct_asset_id wajib diisi' }, { status: 400 });
    }

    // Parse sub configs
    let vsoConfig = {};
    let bridgingConfig = {};
    let audioConfig = {};
    try { vsoConfig = typeof vso_config_json === 'string' ? JSON.parse(vso_config_json) : (vso_config_json || {}); } catch(_) {}
    try { bridgingConfig = typeof bridging_config_json === 'string' ? JSON.parse(bridging_config_json) : (bridging_config_json || {}); } catch(_) {}
    try { audioConfig = typeof audio_config_json === 'string' ? JSON.parse(audio_config_json) : (audio_config_json || {}); } catch(_) {}

    // Make sure we attach product image if uploaded
    if (productRefImagePath) {
      bridgingConfig.product_ref_image_path = productRefImagePath;
    }

    const normLegacyRes = applyNormalizedBridgingConfig(bridgingConfig, vsoConfig);
    if (normLegacyRes.error) {
      return NextResponse.json({ success: false, error: normLegacyRes.error }, { status: 400 });
    }
    bridgingConfig = normLegacyRes.bridgingConfig;

    const tasksCreated = [];

    if (production_mode === 'mass' && csv_data_json) {
      let massRows = [];
      try {
        massRows = typeof csv_data_json === 'string' ? JSON.parse(csv_data_json) : csv_data_json;
      } catch(_) {}

      if (Array.isArray(massRows) && massRows.length > 0) {
        const formattedRows = massRows.map((row, i) => {
          const rowProductUrl = row.target_product_url || row.product_url || target_product_url || bridgingConfig.productUrl || '';
          return {
            deconstruct_asset_id,
            target_product_id: null,
            target_product_url: rowProductUrl,
            affiliate_url: row.affiliate_url || affiliate_url || ''
          };
        });

        const { createMultiplierBatchWithTasks } = await import('@/lib/db');
        await createMultiplierBatchWithTasks({
          batch_id: batchTaskId,
          shared_config: { vso: vsoConfig, bridging: bridgingConfig, audio: audioConfig },
          enable_vo_audit: Number(enable_vo_audit !== undefined ? enable_vo_audit : 1),
          generate_recipe: parsedGenerateRecipe
        }, formattedRows);

        return NextResponse.json({
          success: true,
          message: `Berhasil mendaftarkan massal ${formattedRows.length} tugas.`,
          batch_id: batchTaskId
        });
      }
    }

    // Fallback or single mode
    if (tasksCreated.length === 0) {
      await createMultiplierTask({
        id: batchTaskId,
        batch_id: batchTaskId,
        deconstruct_asset_id,
        target_product_url: target_product_url || bridgingConfig.productUrl || '',
        affiliate_url: affiliate_url || '',
        vso_config_json: JSON.stringify(vsoConfig),
        bridging_config_json: JSON.stringify(bridgingConfig),
        audio_config_json: JSON.stringify(audioConfig),
        status: targetInitialStatus,
        enable_vo_audit: Number(enable_vo_audit !== undefined ? enable_vo_audit : 1),
        generate_recipe: parsedGenerateRecipe
      });
      tasksCreated.push(batchTaskId);
    }

    return NextResponse.json({
      success: true,
      message: `${tasksCreated.length} task(s) berhasil dibuat.`,
      task_ids: tasksCreated
    });

  } catch (error) {
    console.error('[Multiplier API] POST error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
});
