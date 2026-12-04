import { NextResponse } from 'next/server';
import { getPillarCampaign, listPillarCampaignItems, getDb, updatePillarCampaign, deletePillarCampaign } from '../../../../../lib/db';
import path from 'path';
import { withTenantContext } from '../../../../../lib/auth';
import { parseFinishingOverrideFields } from '../../../../../lib/finishing-template-registry';
import { parseVoOverrideFields } from '../../../../../lib/vo-contract-registry';

export const GET = withTenantContext(async (request, { params }, user) => {
  try {
    // Auto-start campaign scheduler if stopped (HMR recovery)
    const { startCampaignScheduler } = await import('../../../../../lib/campaign-scheduler.js');
    startCampaignScheduler();

    const { id } = await params;
    const campaign = await getPillarCampaign(id);
    if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });

    const db = getDb();
    
    // Resolve product details for single campaign
    if (campaign.is_bridging_active) {
      if (campaign.bridging_mode === 'select_existing' && campaign.target_product_id) {
        const product = await db.prepare('SELECT * FROM product_extractions WHERE id = ?').get(campaign.target_product_id);
        if (product) {
          campaign.product_name = product.product_name || '';
          campaign.product_desc = product.product_description || '';
          campaign.product_usp = product.unique_selling_point || '';
          campaign.source_product_url = product.input_source || '';
        }
      } else if (campaign.bridging_mode === 'manual_input' && campaign.ephemeral_product_data) {
        try {
          const product = JSON.parse(campaign.ephemeral_product_data);
          campaign.product_name = product.product_name || '';
          campaign.product_desc = product.product_description || '';
          campaign.product_usp = product.unique_selling_point || product.usp || '';
          campaign.source_product_url = '';
        } catch (e) {}
      }
    }

    const items = await listPillarCampaignItems(id);
    for (const item of items) {
      if (item.tts_status === 'completed' && item.tts_batch_id) {
        item.tts_clips = await db.prepare('SELECT * FROM tts_studio_clips WHERE batch_id = ? ORDER BY clip_index ASC').all(item.tts_batch_id);
      } else {
        item.tts_clips = [];
      }

      // Load G-Labs tasks for the item
      item.glabs_tasks = await db.prepare('SELECT * FROM glabs_tasks WHERE campaign_id = ? AND item_id = ? ORDER BY clip_index ASC').all(id, item.id);
    }

    const stats = await db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN generation_status = 'completed' THEN 1 ELSE 0 END) as generated,
        SUM(CASE WHEN generation_status = 'failed' THEN 1 ELSE 0 END) as generate_failed,
        SUM(CASE WHEN tts_status = 'completed' THEN 1 ELSE 0 END) as tts_completed,
        SUM(CASE WHEN visual_status = 'completed' THEN 1 ELSE 0 END) as visual_completed,
        SUM(CASE WHEN tts_status = 'paused_compliance' OR review_state = 'vo_claim_blocked' THEN 1 ELSE 0 END) as claim_blocked,
        SUM(CASE WHEN review_state = 'vo_quality_blocked' THEN 1 ELSE 0 END) as quality_blocked
      FROM pillar_campaign_items WHERE campaign_id = ?
    `).get(id);

    const { getSetting } = await import('../../../../../lib/db');
    const storageProvider = await getSetting('storage_provider') || 'gdrive';
    const nextcloudUrl = await getSetting('nextcloud_url') || '';

    return NextResponse.json({ 
      campaign, 
      items, 
      stats, 
      storage_provider: storageProvider, 
      nextcloud_url: nextcloudUrl 
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});

export const PATCH = withTenantContext(async (request, { params }, user) => {
  try {
    const { id } = await params;
    const body = await request.json();
    
    const updates = {};
    if (body.status !== undefined && ['running', 'paused', 'completed', 'draft', 'cancelled'].includes(body.status)) {
      updates.status = body.status;
    }
    if (body.execution_mode !== undefined && ['full_autopilot', 'manual_review'].includes(body.execution_mode)) {
      updates.execution_mode = body.execution_mode;
    }
    if (body.local_scheduler !== undefined) {
      updates.local_scheduler = body.local_scheduler ? 1 : 0;
    }
    if (body.scheduler_pause_at !== undefined) {
      updates.scheduler_pause_at = body.scheduler_pause_at || null;
    }
    if (body.enable_glabs !== undefined) {
      updates.enable_glabs = body.enable_glabs ? 1 : 0;
    }
    if (body.audio_engine_mode !== undefined) {
      updates.audio_engine_mode = body.audio_engine_mode;
      if (body.audio_engine_mode === 'no_vo' || body.audio_engine_mode === 'native_veo') {
        updates.enable_tts = 0;
      }
    }
    if (body.no_vo_audio_bed !== undefined) {
      updates.no_vo_audio_bed = body.no_vo_audio_bed;
    }
    if (body.on_screen_text_mode !== undefined) {
      updates.on_screen_text_mode = body.on_screen_text_mode;
    }
    if (body.google_voice_persona !== undefined) {
      updates.google_voice_persona = body.google_voice_persona || 'Kore';
    }
    if (body.enable_native_sfx !== undefined) {
      updates.enable_native_sfx = body.enable_native_sfx ? 1 : 0;
    }
    if (body.enable_native_ambience !== undefined) {
      updates.enable_native_ambience = body.enable_native_ambience ? 1 : 0;
    }
    if (body.anti_music_guardrail !== undefined) {
      updates.anti_music_guardrail = body.anti_music_guardrail ? 1 : 0;
    }
    if (body.enable_tts !== undefined && updates.enable_tts === undefined) {
      updates.enable_tts = body.enable_tts ? 1 : 0;
    }
    if (body.enable_ffmpeg !== undefined) {
      updates.enable_ffmpeg = body.enable_ffmpeg ? 1 : 0;
    }
    if (body.enable_social_post !== undefined) {
      updates.enable_social_post = body.enable_social_post ? 1 : 0;
    }
    if (body.post_facebook_draft !== undefined) {
      updates.post_facebook_draft = body.post_facebook_draft ? 1 : 0;
    }
    if (body.facebook_page_id !== undefined) {
      updates.facebook_page_id = body.facebook_page_id || null;
    }
    if (body.nextcloud_parent_folder !== undefined) {
      updates.nextcloud_parent_folder = body.nextcloud_parent_folder ? body.nextcloud_parent_folder.trim() : 'MAKNA_Production_Final';
    }
    if (body.fb_draft_mode !== undefined) {
      updates.fb_draft_mode = body.fb_draft_mode || 'auto';
    }
    if (body.voice_provider !== undefined) {
      updates.voice_provider = body.voice_provider;
    }
    if (body.voice_persona !== undefined) {
      updates.voice_persona = body.voice_persona;
    }
    if (body.voice_speed !== undefined) {
      updates.voice_speed = Number(body.voice_speed);
    }
    if (body.voice_volume !== undefined) {
      updates.voice_volume = Number(body.voice_volume);
    }
    if (body.enable_audio_segment !== undefined) {
      updates.enable_audio_segment = body.enable_audio_segment ? 1 : 0;
    }
    if (body.voice_cast_json !== undefined) {
      updates.voice_cast_json = body.voice_cast_json || null;
    }
    const finishingParsed = parseFinishingOverrideFields(body, { allowNull: true });
    if (finishingParsed.error) {
      return NextResponse.json({ error: finishingParsed.error }, { status: finishingParsed.status });
    }
    const voParsed = parseVoOverrideFields(body, { allowNull: true });
    if (voParsed.error) {
      return NextResponse.json({ error: voParsed.error }, { status: voParsed.status });
    }
    Object.assign(updates, finishingParsed.updates, voParsed.updates);
    
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid update fields' }, { status: 400 });
    }
    
    const campaign = await getPillarCampaign(id);
    await updatePillarCampaign(id, updates);

    if (updates.status === 'cancelled') {
      const db = getDb();
      await db.prepare(`
        UPDATE pillar_campaign_items
        SET workflow_status = 'cancelled'
        WHERE campaign_id = ? AND workflow_status NOT IN ('completed', 'failed')
      `).run(id);
      try {
        const { pgQuery } = await import('../../../../../lib/db-pg');
        await pgQuery(`
          UPDATE pillar_campaign_item_assets
          SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
          WHERE campaign_id = $1 AND status IN ('queued', 'waiting_lane', 'retry_wait')
        `, [id]);
      } catch (_) {}
    }
    
    try {
      const campaignName = campaign ? campaign.campaign_name : id;
      const changeSummary = Object.entries(updates)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      const { writeLogToFile } = await import('../../../../../lib/console-hook');
      const { getActiveTenantId } = await import('../../../../../lib/tenant-context');
      const tenantId = getActiveTenantId();
      const logFile = path.join(process.cwd(), 'public', `opc_logs_${tenantId}.txt`);
      writeLogToFile(logFile, `Campaign "${campaignName}" updated: [${changeSummary}]`);
    } catch (logErr) {
      // Fail silently
    }
    
    return NextResponse.json({ success: true, updates });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});

export const DELETE = withTenantContext(async (request, { params }, user) => {
  try {
    const { id } = await params;
    await deletePillarCampaign(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});
