import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { 
  createPillarCampaignBundle,
  listPillarCampaigns,
  listPillarCampaignsPaginated,
  getPillarCampaignStatsMap,
  getDb,
  getSetting
} from '../../../../lib/db';
import { generateCampaignId } from '../../../../lib/id-generator';
import { withTenantContext } from '../../../../lib/auth';
import { resolveVisualIdentitySubmission } from '../../../../lib/visual-override-resolver';
import { normalizeBridgePayload } from '../../../../lib/bridging/bridge-plan';

function extractSpreadsheetId(input) {
  if (!input) return null;
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : input.trim();
}

export const GET = withTenantContext(async (request, _context, user) => {
  try {
    // Auto-start campaign scheduler if stopped (HMR recovery)
    const { startCampaignScheduler } = await import('../../../../lib/campaign-scheduler.js');
    startCampaignScheduler();

    const { searchParams } = new URL(request.url);
    const hasPagingParams = searchParams.has('limit') || searchParams.has('offset') || searchParams.has('brandId') || searchParams.has('status') || searchParams.has('q');
    const limit = hasPagingParams ? Math.min(Math.max(Number(searchParams.get('limit') || 20), 1), 200) : null;
    const offset = hasPagingParams ? Math.max(Number(searchParams.get('offset') || 0), 0) : 0;
    const brandId = searchParams.get('brandId') || 'all';
    const status = searchParams.get('status') || 'all';
    const q = searchParams.get('q') || '';

    const { campaigns, total, hasMore } = await listPillarCampaignsPaginated({ limit, offset, brandId, status, q });
    const statsMap = await getPillarCampaignStatsMap(campaigns.map(c => c.id));
    const emptyStats = {
      total: 0,
      generated: 0,
      generate_failed: 0,
      tts_completed: 0,
      visual_completed: 0,
      claim_blocked: 0,
      quality_blocked: 0
    };
    const withStats = campaigns.map(c => ({
      ...c,
      stats: statsMap[c.id] || emptyStats
    }));

    const isSchedulerActive = await getSetting('opc_campaigns_scheduler_active') !== 'false';
    return NextResponse.json({
      campaigns: withStats,
      pagination: {
        total,
        limit: limit ?? withStats.length,
        offset,
        hasMore
      },
      isSchedulerActive
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});

export const POST = withTenantContext(async (request, _context, user) => {
  try {
    const contentType = request.headers.get('content-type') || '';
    let parsedBody = {};
    let productRefImagePath = null;
    let productFilenameDeclare = null;

    const id = generateCampaignId('opc');

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      parsedBody = {
        campaign_name: formData.get('campaign_name'),
        account_name: formData.get('account_name') || null,
        status: formData.get('status') || 'running',
        content_pillar: formData.get('content_pillar'),
        custom_hook: formData.get('custom_hook'),
        visual_action_guideline: formData.get('visual_action_guideline'),
        custom_instruction: formData.get('custom_instruction') || '',
        brand_profile_id: formData.get('brand_profile_id') || null,
        narrative_mode: formData.get('narrative_mode') || 'Storytelling',
        visual_style: formData.get('visual_style') || 'Cinematic',
        face_visibility: formData.get('face_visibility') || 'Faceless',
        is_bridging_active: Number(formData.get('is_bridging_active') || 0),
        target_clips_count: Number(formData.get('target_clips_count') || 4),
        bridge_at_clip: Number(formData.get('bridge_at_clip') || 2),
        bridge_duration_clips: Number(formData.get('bridge_duration_clips') !== null ? formData.get('bridge_duration_clips') : 1),
        bridge_segments: formData.get('bridge_segments') || null,
        bridging_mode: formData.get('bridging_mode') || 'select_existing',
        target_product_id: formData.get('target_product_id') || null,
        ephemeral_product_data: formData.get('ephemeral_product_data') || null,
        aspect_ratio: formData.get('aspect_ratio') || '9:16',
        target_ai: formData.get('target_ai') || 'Google Veo (8s)',
        video_model: formData.get('video_model') || 'veo_31_lite',
        visual_mode: formData.get('visual_mode') || 'hybrid_lock',
        product_filename_declare: formData.get('product_filename_declare') || null,
        visual_overrides_json: formData.get('visual_overrides_json') || null,
        visual_identity_preset_id: formData.get('visual_identity_preset_id') || null,
        visual_identity_inline_config: formData.get('visual_identity_inline_config') || null,
        audio_engine_mode: formData.get('audio_engine_mode') || (Number(formData.get('enable_tts') || 0) === 0 ? 'native_veo' : 'minimax_tts'),
        no_vo_audio_bed: formData.get('no_vo_audio_bed') || 'native_sfx_ambience',
        on_screen_text_mode: formData.get('on_screen_text_mode') || 'short_caption_overlay',
        google_voice_persona: formData.get('google_voice_persona') || 'Kore',
        enable_native_sfx: formData.get('enable_native_sfx') !== null ? Number(formData.get('enable_native_sfx')) : 1,
        enable_native_ambience: formData.get('enable_native_ambience') !== null ? Number(formData.get('enable_native_ambience')) : 1,
        anti_music_guardrail: formData.get('anti_music_guardrail') !== null ? Number(formData.get('anti_music_guardrail')) : 1,
        enable_tts: Number(formData.get('enable_tts') || 0),
        enable_glabs: Number(formData.get('enable_glabs') || 0),
        enable_ffmpeg: Number(formData.get('enable_ffmpeg') || 0),
        enable_social_post: Number(formData.get('enable_social_post') || 0),
        post_facebook_draft: Number(formData.get('post_facebook_draft') || 0),
        facebook_page_id: formData.get('facebook_page_id') || null,
        facebook_server_url: formData.get('facebook_server_url') || null,
        upload_markdown: Number(formData.get('upload_markdown') || 0),
        upload_spreadsheet: Number(formData.get('upload_spreadsheet') || 0),
        voice_provider: formData.get('voice_provider') || 'minimax',
        voice_persona: formData.get('voice_persona') || 'Indonesian_casual_reporter_vv2',
        words_per_clip: formData.get('words_per_clip') || '17-19 kata',
        clip_duration: Number(formData.get('clip_duration') || 8),
        tts_model_quality: formData.get('tts_model_quality') || 'speech-2.8-turbo',
        voice_speed: Number(formData.get('voice_speed') || 1.0),
        voice_volume: Number(formData.get('voice_volume') || 1.0),
        target_language: formData.get('target_language') || 'id-ID',
        ffmpeg_sync_option: formData.get('ffmpeg_sync_option') || 'smart_sync',
        ffmpeg_video_scale: formData.get('ffmpeg_video_scale') !== null ? Number(formData.get('ffmpeg_video_scale')) : 1.0,
        ffmpeg_sfx_volume: formData.get('ffmpeg_sfx_volume') !== null ? Number(formData.get('ffmpeg_sfx_volume')) : 0.0,
        ffmpeg_music_volume: formData.get('ffmpeg_music_volume') !== null ? Number(formData.get('ffmpeg_music_volume')) : 0.4,
        ffmpeg_subtitles_mode: formData.get('ffmpeg_subtitles_mode') || 'dynamic',
        font_name: formData.get('font_name') || 'Arial Black',
        font_color: formData.get('font_color') || '&H00FFFFFF',
        font_size: formData.get('font_size') !== null ? Number(formData.get('font_size')) : 24,
        voiceover_type: formData.get('voiceover_type') || 'normal',
        compliance_check_enabled: Number(formData.get('compliance_check_enabled') || 0),
        target_audience: formData.get('target_audience') || 'General',
        brand_editorial_guide: formData.get('brand_editorial_guide') || '',
        sfx_setting: formData.get('sfx_setting') || 'without_sfx',
        enable_vo_audit: Number(formData.get('enable_vo_audit') || 0),
        enable_audio_segment: Number(formData.get('enable_audio_segment') || 0),
        target_demographic: formData.get('target_demographic') || null,
        target_demographic_custom: formData.get('target_demographic_custom') || null,
        ai_directive: formData.get('ai_directive') || null,
        mandatory_outro_line: formData.get('mandatory_outro_line') || null,
        execution_mode: formData.get('execution_mode') || 'manual_review'
      };

      const file = formData.get('product_ref_image');
      if (file && typeof file === 'object' && file.name) {
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'products');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }
        const ext = path.extname(file.name) || '.jpg';
        const filename = `${id}${ext}`;
        const finalPath = path.join(uploadsDir, filename);
        fs.writeFileSync(finalPath, buffer);
        productRefImagePath = `/uploads/products/${filename}`;
        productFilenameDeclare = file.name;
      }
    } else {
      parsedBody = await request.json();
      parsedBody.is_bridging_active = parsedBody.is_bridging_active ? 1 : 0;
      parsedBody.bridge_duration_clips = parsedBody.bridge_duration_clips !== undefined ? Number(parsedBody.bridge_duration_clips) : 1;
      parsedBody.enable_tts = parsedBody.enable_tts ? 1 : 0;
      parsedBody.enable_glabs = parsedBody.enable_glabs ? 1 : 0;
      parsedBody.enable_ffmpeg = parsedBody.enable_ffmpeg ? 1 : 0;
      parsedBody.enable_social_post = parsedBody.enable_social_post ? 1 : 0;
      parsedBody.upload_markdown = parsedBody.upload_markdown ? 1 : 0;
      parsedBody.upload_spreadsheet = parsedBody.upload_spreadsheet ? 1 : 0;
      parsedBody.tts_model_quality = parsedBody.tts_model_quality || 'speech-2.8-turbo';
      parsedBody.voice_speed = parsedBody.voice_speed !== undefined ? Number(parsedBody.voice_speed) : 1.0;
      parsedBody.voice_volume = parsedBody.voice_volume !== undefined ? Number(parsedBody.voice_volume) : 1.0;
      parsedBody.target_language = parsedBody.target_language || 'id-ID';
      parsedBody.ffmpeg_sync_option = parsedBody.ffmpeg_sync_option || 'smart_sync';
      parsedBody.ffmpeg_video_scale = parsedBody.ffmpeg_video_scale !== undefined ? Number(parsedBody.ffmpeg_video_scale) : 1.0;
      parsedBody.ffmpeg_sfx_volume = parsedBody.ffmpeg_sfx_volume !== undefined ? Number(parsedBody.ffmpeg_sfx_volume) : 0.0;
      parsedBody.ffmpeg_bgm_volume = parsedBody.ffmpeg_bgm_volume !== undefined ? Number(parsedBody.ffmpeg_bgm_volume) : 0.15;
      productFilenameDeclare = parsedBody.product_filename_declare || null;
      productRefImagePath = parsedBody.product_ref_image_path || null;
      parsedBody.nextcloud_parent_folder = parsedBody.nextcloud_parent_folder || '/MAKNA_Assets';
      parsedBody.fb_draft_mode = parsedBody.fb_draft_mode || 'auto';
      parsedBody.target_spreadsheet_id = parsedBody.target_spreadsheet_id || null;
      parsedBody.sfx_setting = parsedBody.sfx_setting || 'without_sfx';
      parsedBody.clip_duration = parsedBody.clip_duration !== undefined ? Number(parsedBody.clip_duration) : 8;
      parsedBody.enable_vo_audit = parsedBody.enable_vo_audit !== undefined ? Number(parsedBody.enable_vo_audit) : 0;
      parsedBody.enable_audio_segment = parsedBody.enable_audio_segment !== undefined ? Number(parsedBody.enable_audio_segment) : 0;
      parsedBody.ai_directive = parsedBody.ai_directive || null;
      parsedBody.mandatory_outro_line = parsedBody.mandatory_outro_line || null;
      parsedBody.execution_mode = parsedBody.execution_mode || 'manual_review';
    }

    if (parsedBody.visual_overrides_json) {
      try {
        const vso = JSON.parse(parsedBody.visual_overrides_json);
        if (vso && vso.subject_demographic && !vso.subject_demographic.startsWith('mascot_universe_')) {
          vso.visual_style_preset = null;
          parsedBody.visual_overrides_json = JSON.stringify(vso);
        }
      } catch (e) {}
    }

    const {
      campaign_name,
      status,
      content_pillar,
      custom_hook,
      visual_action_guideline,
      custom_instruction,
      brand_profile_id,
      narrative_mode,
      visual_style,
      face_visibility,
      is_bridging_active,
      target_clips_count,
      bridge_at_clip,
      bridge_duration_clips,
      bridge_segments,
      bridging_mode,
      target_product_id,
      ephemeral_product_data,
      aspect_ratio,
      target_ai,
      video_model,
      visual_mode,
      visual_overrides_json,
      visual_identity_preset_id,
      visual_identity_inline_config,
      audio_engine_mode,
      no_vo_audio_bed,
      on_screen_text_mode,
      google_voice_persona,
      enable_native_sfx,
      enable_native_ambience,
      anti_music_guardrail,
      enable_tts,
      enable_glabs,
      enable_ffmpeg,
      enable_social_post,
      post_facebook_draft,
      facebook_page_id,
      facebook_server_url,
      upload_markdown,
      upload_spreadsheet,
      voice_provider,
      voice_persona,
      words_per_clip,
      clip_duration,
      tts_model_quality,
      voice_speed,
      voice_volume,
      target_language,
      ffmpeg_sync_option,
      ffmpeg_video_scale,
      ffmpeg_sfx_volume,
      ffmpeg_bgm_volume,
      nextcloud_parent_folder,
      fb_draft_mode,
      target_spreadsheet_id,
      sfx_setting,
      enable_vo_audit,
      enable_audio_segment,
      target_demographic,
      target_demographic_custom,
      ai_directive,
      mandatory_outro_line
    } = parsedBody;

    if (!campaign_name?.trim()) {
      return NextResponse.json({ error: 'campaign_name is required' }, { status: 400 });
    }
    if (!content_pillar?.trim()) {
      return NextResponse.json({ error: 'content_pillar is required' }, { status: 400 });
    }
    if (!custom_hook?.trim()) {
      return NextResponse.json({ error: 'custom_hook is required' }, { status: 400 });
    }
    if (!visual_action_guideline?.trim()) {
      return NextResponse.json({ error: 'visual_action_guideline is required' }, { status: 400 });
    }

    const identityResult = await resolveVisualIdentitySubmission({
      preset_id: visual_identity_preset_id || null,
      inline_config: visual_identity_inline_config ? (typeof visual_identity_inline_config === 'string' ? JSON.parse(visual_identity_inline_config) : visual_identity_inline_config) : null,
      legacy_overrides_json: visual_overrides_json || null
    });

    let accountName = parsedBody.account_name || null;
    if (brand_profile_id) {
      const brand = await getDb().prepare('SELECT id, brand_name FROM brand_profiles WHERE id = ?').get(brand_profile_id);
      if (!brand) return NextResponse.json({ error: 'Brand Account tidak ditemukan pada tenant aktif' }, { status: 400 });
      accountName = brand.brand_name || accountName;
    }

    const effectiveVisualStyle = visual_style || 'Cinematic';
    const bridgeNorm = normalizeBridgePayload({
      is_bridging_active: Boolean(is_bridging_active),
      bridge_at_clip: bridge_at_clip || 2,
      bridge_duration_clips: bridge_duration_clips !== undefined ? Number(bridge_duration_clips) : 1,
      bridge_segments: bridge_segments ?? null
    }, {}, {
      targetClips: target_clips_count || 4,
      defaultActive: Boolean(is_bridging_active),
      singleZoneOnly: effectiveVisualStyle === 'investigative_faceless'
    });
    if (bridgeNorm.active && bridgeNorm.errors.length > 0) {
      return NextResponse.json({ error: bridgeNorm.errors[0] }, { status: 400 });
    }

    const campaignData = {
      id,
      campaign_name: campaign_name.trim(),
      account_name: accountName,
      status: status || 'running',
      content_pillar: content_pillar.trim(),
      custom_hook: custom_hook.trim(),
      visual_action_guideline: visual_action_guideline.trim(),
      custom_instruction: custom_instruction || '',
      brand_profile_id: brand_profile_id || null,
      narrative_mode: narrative_mode || 'Storytelling',
      visual_style: effectiveVisualStyle,
      face_visibility: face_visibility || 'Faceless',
      is_bridging_active: is_bridging_active ? 1 : 0,
      target_clips_count: target_clips_count || 4,
      bridge_at_clip: bridgeNorm.legacy.bridge_at_clip,
      bridge_duration_clips: bridgeNorm.legacy.bridge_duration_clips,
      bridge_segments: bridgeNorm.storageJson,
      bridging_mode: bridging_mode || 'select_existing',
      target_product_id: target_product_id || null,
      ephemeral_product_data: ephemeral_product_data || null,
      aspect_ratio: aspect_ratio || '9:16',
      target_ai: target_ai || 'Google Veo (8s)',
      video_model: video_model || 'veo_31_lite',
      execution_mode: parsedBody.execution_mode || 'manual_review',
      visual_mode: (target_product_id || productRefImagePath) ? 'hybrid_lock' : (visual_mode || 'hybrid_lock'),
      product_ref_image_path: productRefImagePath,
      product_filename_declare: productFilenameDeclare,
      visual_overrides_json: identityResult.snapshot ? JSON.stringify(identityResult.snapshot) : null,
      visual_identity_preset_id: identityResult.ref?.id || null,
      visual_identity_preset_version: identityResult.ref?.version || null,
      audio_engine_mode: audio_engine_mode || (enable_tts === 0 ? 'native_veo' : 'minimax_tts'),
      no_vo_audio_bed: no_vo_audio_bed || 'native_sfx_ambience',
      on_screen_text_mode: on_screen_text_mode || 'short_caption_overlay',
      google_voice_persona: google_voice_persona || 'Kore',
      enable_native_sfx: enable_native_sfx !== undefined ? (enable_native_sfx ? 1 : 0) : 1,
      enable_native_ambience: enable_native_ambience !== undefined ? (enable_native_ambience ? 1 : 0) : 1,
      anti_music_guardrail: anti_music_guardrail !== undefined ? (anti_music_guardrail ? 1 : 0) : 1,
      enable_tts: (audio_engine_mode === 'no_vo' || audio_engine_mode === 'native_veo') ? 0 : (enable_tts !== undefined ? Number(enable_tts) : 0),
      enable_glabs: enable_glabs !== undefined ? Number(enable_glabs) : 0,
      enable_ffmpeg: enable_ffmpeg !== undefined ? Number(enable_ffmpeg) : 0,
      enable_social_post: enable_social_post !== undefined ? Number(enable_social_post) : 0,
      post_facebook_draft: post_facebook_draft !== undefined ? Number(post_facebook_draft) : 0,
      facebook_page_id: facebook_page_id || null,
      facebook_server_url: facebook_server_url || null,
      upload_markdown: upload_markdown !== undefined ? Number(upload_markdown) : 0,
      upload_spreadsheet: upload_spreadsheet !== undefined ? Number(upload_spreadsheet) : 0,
      target_spreadsheet_id: extractSpreadsheetId(target_spreadsheet_id),
      target_markdown_url: null,
      voice_provider: voice_provider || 'minimax',
      voice_persona: voice_persona || 'Indonesian_casual_reporter_vv2',
      words_per_clip: words_per_clip || '17-19 kata',
      clip_duration: clip_duration || 8,
      tts_model_quality: tts_model_quality || 'speech-2.8-turbo',
      voice_speed: voice_speed !== undefined ? Number(voice_speed) : 1.0,
      voice_volume: voice_volume !== undefined ? Number(voice_volume) : 1.0,
      target_language: target_language || 'id-ID',
      local_scheduler: parsedBody.local_scheduler !== undefined ? (parsedBody.local_scheduler ? 1 : 0) : 1,
      scheduler_pause_at: parsedBody.scheduler_pause_at || null,
      ffmpeg_sync_option: ffmpeg_sync_option || 'smart_sync',
      ffmpeg_video_scale: ffmpeg_video_scale !== undefined ? Number(ffmpeg_video_scale) : 1.0,
      ffmpeg_sfx_volume: ffmpeg_sfx_volume !== undefined ? Number(ffmpeg_sfx_volume) : 0.0,
      ffmpeg_bgm_volume: ffmpeg_bgm_volume !== undefined ? Number(ffmpeg_bgm_volume) : 0.15,
      nextcloud_parent_folder: nextcloud_parent_folder || 'MAKNA_Production_Final',
      fb_draft_mode: fb_draft_mode || 'auto',
      sfx_setting: sfx_setting || 'without_sfx',
      enable_vo_audit: enable_vo_audit || 0,
      enable_audio_segment: enable_audio_segment || 0,
      target_demographic: target_demographic || null,
      target_demographic_custom: target_demographic_custom || null,
      ai_directive: ai_directive || null,
      mandatory_outro_line: mandatory_outro_line || null
    };

    await createPillarCampaignBundle({
      campaign: campaignData,
      items: [{ campaign_id: id }]
    });

    return NextResponse.json({ campaign: { id, campaign_name, status: campaignData.status }, expected_items: 1, created_items: 1 }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});
