import { createPillarCampaignBundle, getDb } from './db.js';
import { generateCampaignId } from './id-generator.js';
import { startCampaignScheduler } from './campaign-scheduler.js';
import { resolveAndValidateOpcProductLineage } from './opc-product-lineage.js';
import { resolveVisualIdentitySubmission } from './visual-override-resolver.js';
import { getDefaultWordsPerClip } from './words-per-clip-presets.js';
import { withPlannerConsumptionOwner } from './content-planner-consumption.js';
import { resolveEffectiveVisualMode } from './operator-presets.js';
import { getActiveTenantId } from './tenant-context.js';
import { normalizeBridgePayload } from './bridging/bridge-plan.js';
import { parseContentPayloadJson } from './vo-content-payload.js';

export class PillarCampaignIngestError extends Error {
  constructor(message, status = 400, code = 'PILLAR_INGEST_VALIDATION') {
    super(message);
    this.name = 'PillarCampaignIngestError';
    this.status = status;
    this.code = code;
  }
}

function extractSpreadsheetId(input) {
  if (!input) return null;
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : input.trim();
}

export function autoDetectNarrativeMode(row, options = {}) {
  if (row.narrative_mode && row.narrative_mode !== 'Storytelling' && row.narrative_mode !== 'auto') {
    return row.narrative_mode;
  }
  const voContract = options.voContentContract === 'on';
  const isKeywordMode = Boolean(options.isKeywordMode);
  const baseFields = `${row.pillar || ''} ${row.category_cep || ''} ${row.vfo || ''} ${row.strategic_angle || ''}`;
  const text = (voContract
    ? `${baseFields} ${row.context || ''} ${row.content_subject || ''}`
    : baseFields
  ).toLowerCase();
  if (voContract) {
    if (isKeywordMode || ['tips', 'tutorial', 'cara', 'harga', 'pilih', 'panduan', 'kesalahan', 'langkah', 'checklist', 'how to', 'guide', 'mistake', 'price'].some(term => text.includes(term))) {
      return 'Tips/Tutorial';
    }
    if (['edukasi', 'review', 'pengetahuan'].some(term => text.includes(term))) {
      return 'Educational Review';
    }
  } else if (['edukasi', 'tips', 'tutorial', 'review', 'pengetahuan'].some(term => text.includes(term))) {
    return 'Educational Review';
  }
  if (['promo', 'diskon', 'hard sell', 'hardsell', 'beli', 'penawaran'].some(term => text.includes(term))) {
    return 'Promo Hard Sell';
  }
  return 'Storytelling';
}

export async function ingestPlannerToPillarCampaign({
  plannerId,
  selectedRowIds = [],
  campaignName,
  globalSettings = {},
  campaignId: requestedCampaignId = null,
  consumptionOwner = null
}) {
  if (!plannerId) throw new PillarCampaignIngestError('planner_id wajib diisi');
  const db = getDb();
  const effectiveTenant = globalSettings?.tenant_id || getActiveTenantId();
  const planner = await db.prepare(
    'SELECT * FROM content_planners WHERE id = ? AND (tenant_id = ? OR tenant_id = \'default_tenant\' OR tenant_id IS NULL)'
  ).get(plannerId, effectiveTenant);
  if (!planner) throw new PillarCampaignIngestError('Content Planner tidak ditemukan', 404, 'PLANNER_NOT_FOUND');

  let rows;
  if (Array.isArray(selectedRowIds) && selectedRowIds.length > 0) {
    const placeholders = selectedRowIds.map(() => '?').join(',');
    rows = await db.prepare(`SELECT * FROM content_planner_rows WHERE planner_id = ? AND id IN (${placeholders}) ORDER BY sequence ASC`).all(plannerId, ...selectedRowIds);
  } else {
    rows = await db.prepare('SELECT * FROM content_planner_rows WHERE planner_id = ? ORDER BY sequence ASC').all(plannerId);
  }
  if (!rows?.length) throw new PillarCampaignIngestError('Tidak ada baris strategi konten yang dapat di-ingest');
  if (selectedRowIds.length > 0 && rows.length !== new Set(selectedRowIds.map(String)).size) {
    throw new PillarCampaignIngestError('Sebagian row_ids tidak berasal dari planner ini.');
  }

  if (consumptionOwner) {
    const { assertStudioPlannerOwner } = await import('./content-planner-consumption.js');
    await assertStudioPlannerOwner({ plannerId, tenantId: planner.tenant_id, batchId: consumptionOwner, rowIds: rows.map(row => row.id) });
  }
  const isEditorial = planner.planner_focus === 'brand_editorial';
  // Kampanye dengan fokus product_campaign TIDAK BOLEH dibajak menjadi recipe_campaign
  const isRecipeCampaign = planner.planner_focus === 'recipe_campaign'
    || (planner.planner_focus !== 'product_campaign' && (
        Boolean(rows[0]?.recipe_idea_json)
        || rows.some(r => r.category_cep === 'Main Course' || r.category_cep === 'Beverage')
    ));
  const explicitProductId = globalSettings.target_product_id || null;
  const bridgingRequested = Boolean(globalSettings.is_bridging_active);
  if (isEditorial && bridgingRequested && !explicitProductId) {
    throw new PillarCampaignIngestError('Pilih produk secara eksplisit sebelum mengaktifkan Product Bridging pada Brand Editorial.');
  }

  // Auto-configure for cartoon universe (Tahap 2)
  const isCartoonUniverse = planner.content_world === 'cartoon_universe';
  const cartoonClipsDefault = isCartoonUniverse ? 7 : 4;
  const cartoonBridgeAt = isCartoonUniverse ? 4 : 2;
  const cartoonBridgeDuration = isCartoonUniverse ? 2 : 1;
  let universeStoryTemplate = null;
  if (isCartoonUniverse && planner.universe_config_json) {
    try { universeStoryTemplate = JSON.parse(planner.universe_config_json)?.story_template || 'pet_problem_solution_7beat'; } catch (_) { universeStoryTemplate = 'pet_problem_solution_7beat'; }
  }

  const campaignId = requestedCampaignId || generateCampaignId('opc');
  const finalCampaignName = campaignName?.trim() || `[OPC Planner] ${planner.title || planner.product_name}`;

  // Validate preset, product lineage, brand profile, and bridging segments BEFORE acquiring consumption lock
  let refImage = globalSettings.product_ref_image_path || (!isEditorial && !isRecipeCampaign ? (planner.product_ref_image || planner.product_photo_url) : null) || null;
  let targetProdId = explicitProductId || (!isEditorial && !isRecipeCampaign ? planner.product_id : null) || null;
  const brandProfileId = globalSettings.brand_profile_id || planner.brand_id || null;

  try {
    let product = null;
    if (!isEditorial && !isRecipeCampaign) {
      const lineage = await resolveAndValidateOpcProductLineage({ planner, explicitProductId, brandProfileId });
      product = lineage.product;
      targetProdId = lineage.productId;
    } else if (targetProdId) {
      product = await db.prepare('SELECT * FROM product_extractions WHERE id = ? AND tenant_id = ?').get(targetProdId, planner.tenant_id);
    }
    if (product) {
      if (!targetProdId) targetProdId = product.id;
      const { resolveActiveProductPhotoPath } = await import('./product-reference-resolver.js');
      refImage = resolveActiveProductPhotoPath(product, [refImage]);
    }
  } catch (error) {
    if (!isEditorial && !isRecipeCampaign) throw error;
  }

  let accountName = globalSettings.account_name || planner.account_name || null;
  if (brandProfileId) {
    const brandProfile = await db.prepare('SELECT id, brand_name FROM brand_profiles WHERE id = ?').get(brandProfileId);
    if (!brandProfile) {
      throw new PillarCampaignIngestError('Brand Account tidak ditemukan pada tenant aktif.', 400, 'BRAND_PROFILE_NOT_FOUND');
    }
    accountName = brandProfile.brand_name || accountName;
  }

  // [Fix v2.41.3] Auto-hydrate missing settings if operator_preset_key or preset_key is supplied
  const hydratePresetKey = globalSettings?.operator_preset_key || globalSettings?.preset_key;
  if (hydratePresetKey) {
    const { getOperatorPresetConfigAsync } = await import('./operator-presets.js');
    const presetCfg = await getOperatorPresetConfigAsync(hydratePresetKey, effectiveTenant);
    if (presetCfg) {
      const cfg = presetCfg.config || presetCfg;
      const sanitizedGlobal = { ...globalSettings };
      if (!sanitizedGlobal.visual_identity_preset_id) {
        delete sanitizedGlobal.visual_identity_preset_id;
      }
      globalSettings = {
        ...(cfg.basic_strategy || {}),
        ...(cfg.visual_engine || {}),
        ...(cfg.product_bridging || {}),
        ...(cfg.workflow || {}),
        visual_identity_preset_id: cfg.visual_identity_preset_id || cfg.visual_swap?.visual_identity_preset_id || sanitizedGlobal.visual_identity_preset_id,
        ...sanitizedGlobal
      };
    }
  }

  const campaignStatus = globalSettings.status || 'running';

  const identityResult = await resolveVisualIdentitySubmission({
    preset_id: globalSettings.visual_identity_preset_id || null,
    inline_config: globalSettings.visual_identity_inline_config || null,
    legacy_overrides_json: globalSettings.visual_overrides_json || null
  });

  // Prioritize Visual Identity's universe linkage over planner default
  const viUniverseSlug = identityResult.snapshot?.subject?.universe_slug || null;
  const viUniverseProfileId = identityResult.snapshot?.subject?.universe_profile_id || null;
  const effectiveUniverseProfile = viUniverseSlug || globalSettings.universe_profile || (planner.universe_profile && planner.universe_profile !== 'pawville' ? planner.universe_profile : null) || planner.universe_profile || (isCartoonUniverse ? 'pawville' : null);
  const effectiveIsCartoonUniverse = isCartoonUniverse || !!viUniverseSlug;

  let universeSnapshot = null;
  if (effectiveIsCartoonUniverse && effectiveUniverseProfile) {
    const { getUniverseManifest } = require('./universe-manifests.js');
    const { getUniverseDefaults } = require('./content-world-contract.js');
    const manifest = getUniverseManifest(effectiveUniverseProfile, { tenantId: planner?.tenant_id || null });
    const defaults = getUniverseDefaults(effectiveUniverseProfile) || {};

    universeSnapshot = {
      ...defaults,
      universe_type: defaults.universe_type || (viUniverseSlug ? 'character_driven' : 'animal'),
      depiction_policy: defaults.depiction_policy || null,
      historical_period: defaults.historical_period || null,
      character_lock_enabled: true,
      character_lock_scope: "all_character_clips",
      require_character_references: true,
      require_t2i_start_frame: true,
      allow_pure_t2v_for_character_clips: false,
      manifest: manifest
    };
  }

  const effectiveVisualMode = resolveEffectiveVisualMode({
    campaignFocus: planner.planner_focus || globalSettings.campaign_focus,
    contentKind: isRecipeCampaign ? 'recipe_campaign' : (isEditorial ? 'brand_editorial' : 'product_campaign'),
    hasProductReference: Boolean(targetProdId || refImage || globalSettings.target_product_id),
    isCartoonUniverse: effectiveIsCartoonUniverse,
    presetVisualMode: globalSettings.visual_mode,
    requestedVisualMode: globalSettings.visual_mode
  });

  const ingestTargetClips = globalSettings.target_clips_count ? Number(globalSettings.target_clips_count) : cartoonClipsDefault;
  const ingestBridgingActive = (isEditorial || isRecipeCampaign) ? (bridgingRequested ? 1 : 0) : (globalSettings.is_bridging_active !== undefined ? (globalSettings.is_bridging_active ? 1 : 0) : 1);
  const ingestVisualStyle = globalSettings.visual_style || (isRecipeCampaign ? 'photorealistic_culinary' : 'Cinematic');
  const ingestBridgeNorm = normalizeBridgePayload({
    is_bridging_active: Boolean(ingestBridgingActive),
    bridge_at_clip: globalSettings.bridge_at_clip ?? cartoonBridgeAt,
    bridge_duration_clips: globalSettings.bridge_duration_clips !== undefined ? Number(globalSettings.bridge_duration_clips) : cartoonBridgeDuration,
    bridge_segments: globalSettings.bridge_segments ?? null
  }, {}, {
    targetClips: ingestTargetClips,
    defaultActive: Boolean(ingestBridgingActive),
    singleZoneOnly: ingestVisualStyle === 'investigative_faceless'
  });
  if (ingestBridgeNorm.active && ingestBridgeNorm.errors.length > 0) {
    throw new PillarCampaignIngestError(ingestBridgeNorm.errors[0], 400, 'INVALID_BRIDGE_SEGMENTS');
  }

  return await withPlannerConsumptionOwner({
    plannerId,
    ownerType: consumptionOwner ? 'studio_batch' : 'opc_campaign',
    ownerId: consumptionOwner || campaignId,
    tenantId: planner.tenant_id
  }, async ({ reused }) => {
    const existingCampaign = await db.prepare('SELECT id, campaign_name, status FROM pillar_campaigns WHERE id = ?').get(campaignId);
    if (existingCampaign) {
      const existingItems = await db.prepare('SELECT COUNT(*) AS count FROM pillar_campaign_items WHERE campaign_id = ?').get(campaignId);
      const existingCount = Number(existingItems?.count || 0);
      if (existingCount !== rows.length) {
        throw new PillarCampaignIngestError(
          `Campaign ${campaignId} tidak lengkap (${existingCount}/${rows.length} item). Jalankan repair sebelum mencoba kembali.`,
          409,
          'OPC_INCOMPLETE_CAMPAIGN'
        );
      }
      return {
        campaignId,
        campaignName: existingCampaign.campaign_name,
        ingestedCount: existingCount,
        status: existingCampaign.status,
        reused: true
      };
    }

  const campaignData = {
    id: campaignId,
    tenant_id: planner.tenant_id || globalSettings.tenant_id || 'default_tenant',
    campaign_name: finalCampaignName,
    account_name: accountName,
    source_planner_id: planner.id,
    execution_mode: globalSettings.execution_mode || 'manual_review',
    status: campaignStatus,
    campaign_focus: planner.planner_focus || null,
    content_pillar: isRecipeCampaign ? 'Recipe Campaign' : (rows[0]?.pillar || 'Planner Content Pillar'),
    custom_hook: rows[0]?.hook || 'Planner Hook',
    visual_action_guideline: rows[0]?.visual_action || 'Planner Visual Action',
    custom_instruction: globalSettings.custom_instruction || planner.custom_instructions || '',
    ai_directive: globalSettings.ai_directive || globalSettings.custom_instruction || (isEditorial ? planner.brand_context : (isRecipeCampaign ? (planner.promotion_context || '') : planner.product_description)) || '',
    mandatory_outro_line: globalSettings.mandatory_outro_line || '',
    brand_profile_id: brandProfileId,
    target_demographic: globalSettings.target_demographic || planner.target_audience || null,
    target_demographic_custom: globalSettings.target_demographic_custom || null,
    narrative_mode: globalSettings.narrative_mode || (isRecipeCampaign ? 'Storytelling' : 'auto'),
    visual_style: ingestVisualStyle,
    face_visibility: globalSettings.face_visibility || 'Faceless',
    is_bridging_active: ingestBridgingActive,
    // Universe metadata forwarding to campaign level (Tahap 2)
    content_world: effectiveIsCartoonUniverse ? 'cartoon_universe' : (planner.content_world || 'real_world'),
    knowledge_domain: isRecipeCampaign ? 'food_culinary' : null,
    story_template: universeStoryTemplate,
    universe_profile: effectiveUniverseProfile || null,
    universe_snapshot_json: universeSnapshot ? JSON.stringify(universeSnapshot) : (planner.universe_config_json || null),
    target_clips_count: ingestTargetClips,
    bridge_at_clip: ingestBridgeNorm.legacy.bridge_at_clip,
    bridge_duration_clips: ingestBridgeNorm.legacy.bridge_duration_clips,
    bridge_segments: ingestBridgeNorm.storageJson,
    bridging_mode: globalSettings.bridging_mode || 'manual_input',
    target_product_id: targetProdId,
    ephemeral_product_data: isEditorial ? null : (planner.product_description || null),
    aspect_ratio: globalSettings.aspect_ratio || '9:16',
    target_ai: globalSettings.target_ai || 'Google Veo (8s)',
    video_model: globalSettings.video_model || 'veo_31_lite',
    visual_mode: effectiveVisualMode,
    product_ref_image_path: refImage,
    product_filename_declare: globalSettings.product_filename_declare || null,
    visual_overrides_json: identityResult.snapshot ? JSON.stringify(identityResult.snapshot) : null,
    visual_identity_preset_id: identityResult.ref?.id || null,
    visual_identity_preset_version: identityResult.ref?.version || null,
    audio_engine_mode: globalSettings.audio_engine_mode || ((globalSettings.enable_tts === 0 || globalSettings.enable_tts === false) ? 'native_veo' : 'minimax_tts'),
    no_vo_audio_bed: globalSettings.no_vo_audio_bed || 'native_sfx_ambience',
    on_screen_text_mode: globalSettings.on_screen_text_mode || 'short_caption_overlay',
    google_voice_persona: globalSettings.google_voice_persona || 'Kore',
    enable_native_sfx: globalSettings.enable_native_sfx !== undefined ? (globalSettings.enable_native_sfx ? 1 : 0) : 1,
    enable_native_ambience: globalSettings.enable_native_ambience !== undefined ? (globalSettings.enable_native_ambience ? 1 : 0) : 1,
    anti_music_guardrail: globalSettings.anti_music_guardrail !== undefined ? (globalSettings.anti_music_guardrail ? 1 : 0) : 1,
    enable_tts: (globalSettings.audio_engine_mode === 'no_vo' || globalSettings.audio_engine_mode === 'native_veo')
      ? 0
      : (globalSettings.enable_tts !== undefined ? (globalSettings.enable_tts ? 1 : 0) : 1),
    enable_glabs: globalSettings.enable_glabs ? 1 : 0,
    enable_ffmpeg: globalSettings.enable_ffmpeg !== undefined ? (globalSettings.enable_ffmpeg ? 1 : 0) : 1,
    enable_social_post: globalSettings.enable_social_post ? 1 : 0,
    upload_markdown: globalSettings.upload_markdown !== undefined ? (globalSettings.upload_markdown ? 1 : 0) : 1,
    upload_spreadsheet: globalSettings.upload_spreadsheet !== undefined ? (globalSettings.upload_spreadsheet ? 1 : 0) : 1,
    target_spreadsheet_id: extractSpreadsheetId(globalSettings.target_spreadsheet_id || planner.google_sheet_id),
    voice_provider: globalSettings.voice_provider || 'minimax',
    voice_persona: globalSettings.voice_persona || 'Indonesian_casual_reporter_vv2',
    words_per_clip: globalSettings.words_per_clip || (globalSettings.clip_duration ? getDefaultWordsPerClip(globalSettings.clip_duration) : '17-19 kata'),
    clip_duration: Number(globalSettings.clip_duration || 8),
    tts_model_quality: globalSettings.tts_model_quality || 'speech-2.8-turbo',
    voice_speed: globalSettings.voice_speed !== undefined ? Number(globalSettings.voice_speed) : 1,
    voice_volume: globalSettings.voice_volume !== undefined ? Number(globalSettings.voice_volume) : 1,
    target_language: globalSettings.target_language || 'id-ID',
    local_scheduler: globalSettings.local_scheduler !== undefined ? (globalSettings.local_scheduler ? 1 : 0) : 1,
    scheduler_pause_at: globalSettings.execution_mode === 'full_autopilot' ? null : (globalSettings.scheduler_pause_at || null),
    approval_mode: globalSettings.approval_mode || (globalSettings.execution_mode === 'full_autopilot' ? 'none' : 'creative'),
    auto_sync_contentflow: globalSettings.auto_sync_contentflow ? 1 : 0,
    is_mass_production: 1,
    ffmpeg_sync_option: globalSettings.ffmpeg_sync_option || 'smart_sync',
    ffmpeg_video_scale: globalSettings.ffmpeg_video_scale !== undefined ? Number(globalSettings.ffmpeg_video_scale) : 1,
    ffmpeg_sfx_volume: globalSettings.ffmpeg_sfx_volume !== undefined ? Number(globalSettings.ffmpeg_sfx_volume) : 0,
    ffmpeg_bgm_volume: globalSettings.ffmpeg_bgm_volume !== undefined ? Number(globalSettings.ffmpeg_bgm_volume) : 0.15,
    nextcloud_parent_folder: globalSettings.nextcloud_parent_folder || '/MAKNA_Assets',
    fb_draft_mode: globalSettings.fb_draft_mode || 'auto',
    sfx_setting: globalSettings.sfx_setting || 'without_sfx',
    enable_vo_audit: globalSettings.enable_vo_audit !== undefined ? Number(globalSettings.enable_vo_audit) : 0,
    enable_audio_segment: globalSettings.enable_audio_segment ? 1 : 0,
    voice_cast_json: globalSettings.voice_cast_json || null,
    enable_motion_text: globalSettings.enable_motion_text !== undefined ? (globalSettings.enable_motion_text ? 1 : 0) : 1,
    motion_text_style: globalSettings.motion_text_style || 'floating_white_yellow',
    motion_text_position: globalSettings.motion_text_position || 'bottom',
    video_transition: globalSettings.video_transition || 'cut',
    transition_duration: globalSettings.transition_duration !== undefined ? Number(globalSettings.transition_duration) : 0.5,
    finishing_template: globalSettings.finishing_template || 'none',
    caption_mode: globalSettings.caption_mode || 'hybrid',
    loudness_target: globalSettings.loudness_target !== undefined ? Number(globalSettings.loudness_target) : -14,
    vo_content_contract: globalSettings.vo_content_contract === 'on' ? 'on' : 'off',
    vo_quality_gate: ['off', 'warn', 'enforce'].includes(globalSettings.vo_quality_gate) ? globalSettings.vo_quality_gate : 'off'
  };

  const isKeywordMode = planner.use_brand_pillars === 0 || planner.use_brand_pillars === false || globalSettings.use_brand_pillars === false;
  const campaignItems = rows.map((row, index) => {
      const hasUrl = !isEditorial && !isRecipeCampaign && Boolean(planner.product_url?.trim());
      const hasImage = Boolean(refImage?.trim());
      const generationStatus = hasUrl && !hasImage ? 'pending_sourcing' : 'pending';
      const parsedContentPayload = parseContentPayloadJson(row.content_payload_json || row.content_payload);
      const narrativeMode = !globalSettings.narrative_mode || globalSettings.narrative_mode === 'auto'
        ? (isRecipeCampaign ? 'Storytelling' : autoDetectNarrativeMode(row, {
            voContentContract: campaignData.vo_content_contract,
            isKeywordMode
          }))
        : globalSettings.narrative_mode;

      if (isRecipeCampaign) {
        let recipeIdea = {};
        try {
          recipeIdea = typeof row.recipe_idea_json === 'string'
            ? JSON.parse(row.recipe_idea_json || '{}')
            : (row.recipe_idea_json || {});
        } catch (_) {
          recipeIdea = {};
        }

        const creativePayload = {
          sequence: row.sequence || (index + 1),
          row_number: index + 1,
          planner_row_id: row.id,
          planner_id: planner.id,
          content_kind: 'recipe_campaign',
          recipe_revision: row.recipe_revision || 1,
          title: recipeIdea.title || row.title,
          content_subject: recipeIdea.title || row.title || row.context || '',
          category: recipeIdea.category || row.category_cep || 'minuman',
          hook: recipeIdea.hook || row.hook,
          custom_hook: recipeIdea.hook || row.hook || '',
          visual_action_guideline: recipeIdea.visual_highlight || row.visual_action || '',
          visual_highlight: recipeIdea.visual_highlight || row.visual_action || '',
          primary_product_id: recipeIdea.primary_product_id || row.product_id || null,
          primary_product_name: recipeIdea.primary_product_name || row.product || row.product_reference || null,
          product_name: recipeIdea.primary_product_name || row.product || row.product_reference || null,
          product_role: recipeIdea.product_role || 'ingredient',
          featured_products: Array.isArray(recipeIdea.featured_products) ? recipeIdea.featured_products : [],
          integration_reason: recipeIdea.integration_reason || '',
          integration_step_hint: recipeIdea.integration_step_hint || '',
          estimated_servings: recipeIdea.estimated_servings || '1 Porsi',
          estimated_cooking_minutes: recipeIdea.estimated_cooking_minutes || 5,
          cta: recipeIdea.cta || row.cta || 'Cek link di bio!',
          target_audience: globalSettings.target_demographic || planner.target_audience || 'genz_casual',
          promotion_context: planner.promotion_context || '',
          custom_instructions: globalSettings.custom_instruction || planner.custom_instructions || '',
          visual_mode: effectiveVisualMode,
          generation_status: 'pending',
          narrative_mode: narrativeMode,
          content_world: planner.content_world || 'real_world',
          knowledge_domain: 'food_culinary',
          ...(globalSettings.product_hashtag ? { product_hashtag: globalSettings.product_hashtag } : {}),
          ...(Array.isArray(globalSettings.required_hashtags) ? { required_hashtags: globalSettings.required_hashtags } : {}),
          ...(parsedContentPayload ? { content_payload: parsedContentPayload } : {}),
          recipe_idea: recipeIdea
        };

        return {
          campaign_id: campaignId,
          sequence: index + 1,
          row_creative_payload: JSON.stringify(creativePayload),
          generation_status: 'pending',
          start_frame_status: effectiveVisualMode === 'hybrid_lock' ? 'pending' : 'skipped',
          target_prod_id: recipeIdea.primary_product_id || row.product_id || null,
          target_prod_name: recipeIdea.primary_product_name || row.product || row.product_reference || null,
          custom_prompt_summary: recipeIdea.title || row.title,
          content_kind: 'recipe_campaign',
          recipe_revision: row.recipe_revision || 1
        };
      }

      const itemContentKind = isEditorial ? 'brand_editorial' : 'product_campaign';
      const payload = {
        row_number: index + 1,
        content_kind: itemContentKind,
        planner_focus: planner.planner_focus || itemContentKind,
        use_brand_pillars: planner.use_brand_pillars !== undefined ? planner.use_brand_pillars : (globalSettings.use_brand_pillars !== undefined ? (globalSettings.use_brand_pillars ? 1 : 0) : 1),
        keyword: isKeywordMode ? (globalSettings.keyword || row.pillar || null) : null,
        content_pillar: row.pillar || '',
        category_cep: row.category_cep || '',
        ws_matrix: row.ws_matrix || '',
        context: row.context || '',
        vfo: row.vfo || '',
        strategic_angle: row.strategic_angle || '',
        evidence: row.evidence || row.research_evidence || null,
        commercial_intent: row.commercial_intent || null,
        cta_type: row.cta_type || null,
        custom_hook: row.hook || '',
        visual_action_guideline: row.visual_action || '',
        promotion_context: planner.promotion_context || row.promotion_context || null,
        source_product_url: isEditorial ? '' : (planner.product_url || ''),
        product_image_url: isEditorial ? '' : (planner.product_photo_url || ''),
        content_subject: row.content_subject || row.context || '',
        product_name: isEditorial ? (row.product_reference || '') : (row.product_reference || row.product || planner.product_name || ''),
        product_desc: isEditorial ? '' : (planner.product_description || ''),
        product_usp: isEditorial ? '' : (planner.product_usp || ''),
        ...(isEditorial ? {} : {
          product_id: globalSettings.target_product_id || planner.product_id || null,
          target_product_id: globalSettings.target_product_id || planner.product_id || null,
          affiliate_link: planner.affiliate_url || null
        }),
        ...(globalSettings.post_link_affiliate !== undefined ? { post_link_affiliate: Boolean(globalSettings.post_link_affiliate) } : {}),
        product_ref_image_path: refImage,
        visual_mode: effectiveVisualMode,
        generation_status: generationStatus,
        narrative_mode: narrativeMode,
        ...(globalSettings.product_hashtag ? { product_hashtag: globalSettings.product_hashtag } : {}),
        ...(Array.isArray(globalSettings.required_hashtags) ? { required_hashtags: globalSettings.required_hashtags } : {}),
        ...(parsedContentPayload ? { content_payload: parsedContentPayload } : {}),
        // Universe metadata forwarding (Tahap 1 → Tahap 2)
        content_world: effectiveIsCartoonUniverse ? 'cartoon_universe' : (planner.content_world || 'real_world'),
        story_template: universeStoryTemplate,
        main_character: row.main_character || null,
        supporting_characters: row.supporting_characters || null,
        story_premise: row.story_premise || null,
        pet_problem: row.pet_problem || null,
        product_role: row.product_role || null,
        product_reveal_beat: row.product_reveal_beat || null,
        universe_profile: effectiveUniverseProfile || row.universe_profile || null,
        universe_snapshot_json: universeSnapshot ? JSON.stringify(universeSnapshot) : (row.universe_snapshot_json || null)
      };
      return {
        campaign_id: campaignId,
        content_kind: itemContentKind,
        row_creative_payload: JSON.stringify(payload),
        generation_status: generationStatus,
        start_frame_status: effectiveVisualMode === 'hybrid_lock' ? 'pending' : 'skipped'
      };
  });

  await createPillarCampaignBundle({ campaign: campaignData, items: campaignItems });

  try {
    const { createOrUpdateCampaignProductBinding } = await import('./campaign-product-binding.js');
    const { pgQuery } = await import('./db-pg.js');
    const tenantId = planner.tenant_id || getActiveTenantId();

    const insertedItems = (await pgQuery(
      'SELECT id, row_creative_payload FROM pillar_campaign_items WHERE campaign_id = $1 ORDER BY id ASC',
      [campaignId]
    )).rows;

    for (const item of insertedItems) {
      let payload = {};
      try { payload = JSON.parse(item.row_creative_payload || '{}'); } catch (_) {}

      if (isRecipeCampaign) {
        const productList = Array.isArray(payload.featured_products) && payload.featured_products.length > 0
          ? Array.from(new Set(payload.featured_products.map(p => p.product_id).filter(Boolean)))
          : [payload.primary_product_id].filter(Boolean);

        for (const prodId of productList) {
          await createOrUpdateCampaignProductBinding({
            tenantId,
            sourceType: 'opc',
            sourceCampaignId: campaignId,
            sourceItemId: item.id,
            brandProfileId,
            productId: prodId,
            explicitAffiliateOverride: null,
            affiliateRequired: false
          });
        }
      } else {
        let productId = targetProdId;
        if (isEditorial && payload.product_name) {
          const pRow = (await pgQuery(
            'SELECT id FROM product_extractions WHERE tenant_id = $1 AND product_name ILIKE $2 LIMIT 1',
            [tenantId, payload.product_name]
          )).rows[0];
          if (pRow) productId = pRow.id;
        }

        if (productId) {
          await createOrUpdateCampaignProductBinding({
            tenantId,
            sourceType: 'opc',
            sourceCampaignId: campaignId,
            sourceItemId: item.id,
            brandProfileId,
            productId,
            explicitAffiliateOverride: null,
            affiliateRequired: false
          });
        }
      }
    }
  } catch (bindErr) {
    console.error('[OPC Ingest Binding Warning]: Failed to create bindings:', bindErr.message);
    if (!isEditorial && !isRecipeCampaign) {
      throw new PillarCampaignIngestError(bindErr.message, bindErr.status || 422, bindErr.code || 'OPC_PRODUCT_BINDING_UNAVAILABLE');
    }
  }

  // Record episode memory for cartoon universe (Tahap 3 — anti-repetition)
  if (isCartoonUniverse && planner.universe_profile) {
    try {
      const { createUniverseEpisode, getUniverseProfileBySlug } = require('./db.js');
      const universeRecord = await getUniverseProfileBySlug(planner.universe_profile);
      if (universeRecord) {
        for (const row of rows) {
          await createUniverseEpisode({
            universe_id: universeRecord.id,
            planner_row_id: row.id || null,
            campaign_item_id: campaignId,
            product_used: isEditorial ? null : (planner.product_name || null),
            problem_used: row.pet_problem || null,
            main_character: row.main_character || null,
            supporting_characters: row.supporting_characters || null,
            location: null,
            hook_keywords: row.hook || row.content_title || null,
            resolution_pattern: row.story_premise || null,
            cta_used: row.cta || null
          });
        }
        console.log(`[Ingest] Recorded ${rows.length} episode(s) for universe "${planner.universe_profile}".`);
      }
    } catch (epErr) {
      console.warn('[Ingest] Episode memory recording failed (non-blocking):', epErr.message);
    }
  }

  if (campaignStatus !== 'draft' && process.env.ENABLE_BACKGROUND_SERVICES !== 'false') {
    try { startCampaignScheduler(); }
    catch (error) { console.warn('[Ingest Planner to OPC] Failed to auto-start scheduler:', error.message); }
  }
  return { campaignId, campaignName: finalCampaignName, ingestedCount: rows.length, status: campaignStatus };
  });
}
