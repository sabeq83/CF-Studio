import { NextResponse } from 'next/server.js';
import { withTenantContext } from '../../../../../lib/auth.js';
import { getDb, getSetting } from '../../../../../lib/db.js';
import { pgQuery } from '../../../../../lib/db-pg.js';
import {
  executeAutonomousRecipePipeline,
  executeAutonomousProductPipeline,
  executeAutonomousEditorialPipeline,
  executeAutonomousMultiplierPipeline,
  executeAutonomousRecipeLabsPipeline,
  executeCustomStoryboardPipeline,
  listVisualIdentityPresetsForBrand,
  resolveBrandRecipePreset
} from '../../../../../lib/autonomous-engine.js';
import { listOperatorPresetsForCampaignKind, hydrateOperatorPresetCache } from '../../../../../lib/operator-presets.js';
import { resolveAutonomousPipelineAffiliateOverrides } from '../../../../../lib/bridging/bridge-plan.js';
import { GRID_LAYOUT_COORDINATES } from '../../../../../lib/core/GridCoordinates.js';

export const GET = withTenantContext(async (request, _ctx, user) => {
  try {
    const { searchParams } = new URL(request.url);
    const rawBrandId = searchParams.get('brand_id') || searchParams.get('brand');
    const presetKey = searchParams.get('preset_key') || searchParams.get('presetKey');
    const pipelineType = searchParams.get('pipeline_type') || searchParams.get('campaign_type') || 'recipe_campaign';
    const action = searchParams.get('action');
    const tenantId = user?.tenantId || 'default_tenant';

    // 1. Auto-Hydrate operator preset cache dari database tenant_settings
    try {
      let tenantPresets = getSetting('operator_presets_json', false);
      if (!tenantPresets) {
        const sRes = await pgQuery(
          'SELECT setting_value FROM tenant_settings WHERE tenant_id = $1 AND setting_key = $2 LIMIT 1',
          [tenantId, 'operator_presets_json']
        );
        tenantPresets = sRes.rows[0]?.setting_value || '{}';
      }
      hydrateOperatorPresetCache(tenantId, tenantPresets);
    } catch (hErr) {
      console.warn('[Autonomous Pipeline GET] Preset cache hydration notice:', hErr.message);
    }

    // 2. Resolusi nama brand jika parameter berupa UUID
    let brandIdentifier = rawBrandId || '';
    if (rawBrandId) {
      try {
        const bpRes = await pgQuery(
          'SELECT brand_name FROM brand_profiles WHERE id = $1 OR brand_name = $1 LIMIT 1',
          [rawBrandId]
        );
        if (bpRes.rows[0]?.brand_name) {
          brandIdentifier = bpRes.rows[0].brand_name;
        }
      } catch (bpErr) {
        console.warn('[Autonomous Pipeline GET] Brand name resolution notice:', bpErr.message);
      }
    }

    // Sub-action: Preview dynamic angles untuk Multiplier Blueprint
    if (action === 'get_multiplier_angles') {
      const blueprintId = searchParams.get('blueprint_id') || searchParams.get('deconstruct_asset_id');
      const productId = searchParams.get('product_id') || null;
      const { generateDynamicMultiplierAngles } = await import('../../../../../lib/multiplier-angle-generator.js');
      const angles = await generateDynamicMultiplierAngles({
        blueprintId,
        productId,
        angleCount: 3,
        tenantId
      });
      return NextResponse.json({ success: true, angles });
    }

    const operatorPresets = listOperatorPresetsForCampaignKind(pipelineType, brandIdentifier, tenantId);
    const viPresets = await listVisualIdentityPresetsForBrand(rawBrandId);
    const targetPresetKey = presetKey || operatorPresets[0]?.key || null;
    const defaultPreset = await resolveBrandRecipePreset(rawBrandId, targetPresetKey, null, tenantId);

    let blueprints = [];
    if (pipelineType === 'multiplier_campaign' || searchParams.get('include_blueprints') === 'true') {
      try {
        const bpSearch = searchParams.get('blueprint_search')?.trim();
        let bpSql = `
          SELECT id, source_url, original_caption, viral_pattern_summary, niche, core_problem, core_solution, tags, created_at
          FROM re_deconstructed_assets
          WHERE tenant_id = $1
            AND status = 'deconstructed'
        `;
        const bpParams = [tenantId];
        if (bpSearch) {
          bpSql += `
            AND (
              source_url ILIKE $2
              OR id::text ILIKE $2
              OR core_problem ILIKE $2
              OR core_solution ILIKE $2
              OR niche ILIKE $2
              OR (tags IS NOT NULL AND tags::text ILIKE $2)
              OR viral_pattern_summary ILIKE $2
            )
          `;
          bpParams.push(`%${bpSearch}%`);
        }
        bpSql += ` ORDER BY created_at DESC LIMIT 250`;
        const bpRes = await pgQuery(bpSql, bpParams);
        blueprints = bpRes.rows || [];
        if (blueprints.length > 0) {
          try {
            const bpIds = blueprints.map(b => b.id);
            const mRes = await pgQuery(
              `SELECT m.deconstruct_asset_id, m.brand_profile_id, b.brand_name, m.promo_role, m.is_food_safe, COUNT(*)::int AS cnt
               FROM blueprint_product_matches m
               LEFT JOIN brand_profiles b ON b.id = m.brand_profile_id AND b.tenant_id = m.tenant_id
               WHERE m.tenant_id = $1 AND m.deconstruct_asset_id = ANY($2::text[])
               GROUP BY m.deconstruct_asset_id, m.brand_profile_id, b.brand_name, m.promo_role, m.is_food_safe`,
              [tenantId, bpIds]
            );
            const byBp = new Map();
            for (const mr of mRes.rows) {
              if (!byBp.has(mr.deconstruct_asset_id)) byBp.set(mr.deconstruct_asset_id, { is_food_safe: mr.is_food_safe, brands: {} });
              const bucket = byBp.get(mr.deconstruct_asset_id);
              const bKey = mr.brand_name || mr.brand_profile_id;
              if (!bucket.brands[bKey]) bucket.brands[bKey] = { brand_profile_id: mr.brand_profile_id, alat_dapur: 0, bahan_resep: 0 };
              if (mr.promo_role === 'alat_dapur') bucket.brands[bKey].alat_dapur = mr.cnt;
              if (mr.promo_role === 'bahan_resep') bucket.brands[bKey].bahan_resep = mr.cnt;
            }
            blueprints = blueprints.map(b => {
              const s = byBp.get(b.id);
              return {
                ...b,
                is_food_safe: s ? s.is_food_safe : !/(skincare|home\s*care)/i.test(b.niche || ''),
                match_summary: s ? s.brands : {},
              };
            });
          } catch (_) {}
        }
      } catch (bpErr) {
        console.warn('[Autonomous Pipeline GET] blueprints fetch warning:', bpErr.message);
      }
    }

    return NextResponse.json({ 
      success: true, 
      operator_presets: operatorPresets,
      presets: viPresets,
      vi_presets: viPresets, 
      default_preset: defaultPreset,
      blueprints: blueprints || [],
      grid_layouts: GRID_LAYOUT_COORDINATES
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
});

export const POST = withTenantContext(async (request, _context, user) => {
  try {
    const body = await request.json().catch(() => ({}));
    const pipelineType = body.pipeline_type || 'recipe_campaign';
    const tenantId = user?.tenantId || 'default_tenant';

    // Sub-action: generate angles on the fly
    if (body.action === 'generate_multiplier_angles') {
      const { generateDynamicMultiplierAngles } = await import('../../../../../lib/multiplier-angle-generator.js');
      const angles = await generateDynamicMultiplierAngles({
        blueprintId: body.blueprint_id || body.deconstruct_asset_id,
        productId: body.product_id || body.productId || null,
        angleCount: 3,
        tenantId
      });
      return NextResponse.json({ success: true, angles });
    }

    const affiliateOverride = resolveAutonomousPipelineAffiliateOverrides(body, pipelineType);

    const isRecipeEnabled = body.generate_recipe !== undefined
      ? Boolean(body.generate_recipe)
      : (body.generateRecipe !== undefined ? Boolean(body.generateRecipe) : undefined);
    const recipeOverride = isRecipeEnabled !== undefined ? { generate_recipe: isRecipeEnabled } : {};

    let result;
    if (pipelineType === 'custom_storyboard') {
      const idempotencyKey = request.headers.get('idempotency-key') || body.idempotency_key || null;
      const storyboardItems = Array.isArray(body.items) ? body.items : (Array.isArray(body.storyboard?.items) ? body.storyboard.items : null);
      if (Array.isArray(storyboardItems) && storyboardItems.length > 0) {
        if (storyboardItems.length > 12) {
          return NextResponse.json({ success: false, error: 'Maksimal 12 custom storyboard per batch request.' }, { status: 400 });
        }
        const { executeCustomStoryboardBatch } = await import('../../../../../lib/custom-storyboard-pipeline.js');
        result = await executeCustomStoryboardBatch({
          items: storyboardItems,
          brandId: body.brand_id || body.brandId || body.storyboard?.brand_id || null,
          presetKey: body.preset_key || body.presetKey || body.storyboard?.preset_key || null,
          promptMode: body.prompt_mode || body.promptMode || body.storyboard?.prompt_mode || null,
          tenantId,
          executionMode: body.execution_mode || body.executionMode || 'full_autopilot',
          idempotencyKey
        });
      } else {
        const rawStoryboard = body.storyboard || body;
        result = await executeCustomStoryboardPipeline({
          storyboard: {
            ...rawStoryboard,
            preset_key: rawStoryboard.preset_key || rawStoryboard.presetKey || body.preset_key || body.presetKey || null
          },
          tenantId,
          executionMode: body.execution_mode || body.executionMode || 'full_autopilot',
          idempotencyKey
        });
      }
    } else if (pipelineType === 'product_campaign') {
      result = await executeAutonomousProductPipeline({
        brandId: body.brand_id || body.brandId,
        productId: body.product_id || body.productId,
        productTitle: body.product_title || body.topic,
        promotionContext: body.promotion_context || body.promotionContext || body.topic_directive || null,
        selectedCep: body.selected_cep || body.selectedCep || null,
        presetKey: body.preset_key || body.presetKey || 'product_campaign',
        executionMode: body.execution_mode || body.executionMode || 'full_autopilot',
        tenantId,
        overrides: {
          ...(body.visual_identity_preset_id ? { visual_identity_preset_id: body.visual_identity_preset_id } : {}),
          ...(body.voice_provider ? { voice_provider: body.voice_provider } : {}),
          ...(body.voice_persona ? { voice_persona: body.voice_persona } : {}),
          ...(body.finishing_template !== undefined ? { finishing_template: body.finishing_template } : {}),
          ...(body.caption_mode !== undefined ? { caption_mode: body.caption_mode } : {}),
          ...(body.loudness_target !== undefined ? { loudness_target: Number(body.loudness_target) } : {}),
          ...affiliateOverride,
          ...(body.overrides || {})
        }
      });
    } else if (pipelineType === 'editorial_campaign') {
      const isKeywordMode = body.use_brand_pillars === false || Boolean(body.keyword);
      result = await executeAutonomousEditorialPipeline({
        brandId: body.brand_id || body.brandId,
        pillarTitle: body.content_pillar || body.pillar_title || body.topic,
        keyword: body.keyword || (isKeywordMode ? (body.content_pillar || body.pillar_title || body.topic) : null),
        useBrandPillars: body.use_brand_pillars !== undefined ? Boolean(body.use_brand_pillars) : !isKeywordMode,
        presetKey: body.preset_key || body.presetKey || 'brand_editorial_campaign',
        executionMode: body.execution_mode || body.executionMode || 'full_autopilot',
        tenantId,
        overrides: {
          ...(body.visual_identity_preset_id ? { visual_identity_preset_id: body.visual_identity_preset_id } : {}),
          use_brand_pillars: body.use_brand_pillars !== undefined ? Boolean(body.use_brand_pillars) : !isKeywordMode,
          keyword: body.keyword || (isKeywordMode ? (body.content_pillar || body.pillar_title || body.topic) : null),
          ...(body.finishing_template !== undefined ? { finishing_template: body.finishing_template } : {}),
          ...(body.caption_mode !== undefined ? { caption_mode: body.caption_mode } : {}),
          ...(body.loudness_target !== undefined ? { loudness_target: Number(body.loudness_target) } : {}),
          ...affiliateOverride,
          ...(body.overrides || {})
        }
      });
    } else if (pipelineType === 'multiplier_campaign') {
      const resolvedMultiplierProductId = body.bridging_mode === 'none'
        ? null
        : (body.product_id || body.productId || null);
      const resolvedBridgingMode = resolvedMultiplierProductId ? (body.bridging_mode || 'select_existing') : 'none';
      const resolvedVoProductMention = body.vo_product_mention ?? body.voProductMention ?? (resolvedBridgingMode === 'visual_only_placement' ? 'none' : 'full');
      const suppressProductAwareAngleByDefault = resolvedBridgingMode === 'visual_only_placement' || resolvedVoProductMention === 'none' || resolvedVoProductMention === 'cta_only';
      const resolvedProductAwareAngle = body.product_aware_angle !== undefined
        ? Boolean(body.product_aware_angle)
        : !suppressProductAwareAngleByDefault;
      result = await executeAutonomousMultiplierPipeline({
        brandId: body.brand_id || body.brandId,
        deconstructAssetId: body.deconstruct_asset_id || body.blueprint_id || body.deconstructAssetId,
        productId: resolvedMultiplierProductId,
        presetKey: body.preset_key || body.presetKey || 'multiplier_deconstruct_remix',
        executionMode: body.execution_mode || body.executionMode || 'full_autopilot',
        selectedAngle: body.selected_angle || body.selectedAngle || null,
        tenantId,
        overrides: {
          ...(body.visual_identity_preset_id ? { visual_identity_preset_id: body.visual_identity_preset_id } : {}),
          ...(body.recipe_visual_style ? { recipe_visual_style: body.recipe_visual_style } : {}),
          bridging_mode: resolvedBridgingMode,
          vo_product_mention: resolvedVoProductMention,
          product_aware_angle: resolvedProductAwareAngle,
          ...(body.enable_motion_text !== undefined ? { enable_motion_text: body.enable_motion_text } : {}),
          ...(body.motion_text_style !== undefined ? { motion_text_style: body.motion_text_style } : {}),
          ...(body.motion_text_position !== undefined ? { motion_text_position: body.motion_text_position } : {}),
          ...(body.video_transition !== undefined ? { video_transition: body.video_transition } : {}),
          ...(body.transition_duration !== undefined ? { transition_duration: body.transition_duration } : {}),
          ...(body.finishing_template !== undefined ? { finishing_template: body.finishing_template } : {}),
          ...(body.caption_mode !== undefined ? { caption_mode: body.caption_mode } : {}),
          ...(body.loudness_target !== undefined ? { loudness_target: Number(body.loudness_target) } : {}),
          ...affiliateOverride,
          is_bridging_active: Boolean(resolvedMultiplierProductId),
          ...recipeOverride,
          ...(body.overrides || {})
        }
      });
    } else if (pipelineType === 'threads_series') {
      const { executeAutonomousThreadsSeriesPipeline } = await import('../../../../../lib/threads-series-pipeline.js');
      result = await executeAutonomousThreadsSeriesPipeline({
        schedule: {
          id: `manual_${Date.now()}`,
          auto_publish_enabled: body.auto_publish !== false,
          repliz_account_ids: body.account_id ? [body.account_id] : []
        },
        pipelineConfig: {
          account_id: body.account_id,
          account_username: body.account_username,
          post_objective: body.post_objective || 'personal_product',
          personal_product_name: body.personal_product_name,
          personal_product_cta: body.personal_product_cta,
          affiliate_product_title: body.affiliate_product_title,
          affiliate_product_link: body.affiliate_product_link,
          pure_organic_topic: body.pure_organic_topic,
          visual_mode: body.visual_mode || 'glabs'
        },
        tenantId,
        targetPublishIso: body.publish_time || new Date(Date.now() + 10 * 60 * 1000).toISOString()
      });
    } else if (pipelineType === 'recipe_labs') {
      const recipeClass = body.recipe_classification || body.recipeClassification || body.category || 'Makanan';
      const targetLang = body.target_language || body.targetLanguage || 'id_ID';
      const outputStyle = body.output_style || body.outputStyle || 'recipe_infographic';
      const aspectRatio = body.aspect_ratio || body.aspectRatio || (outputStyle === 'recipe_infographic' ? '4:5' : '3:4');
      result = await executeAutonomousRecipeLabsPipeline({
        brandId: body.brand_id || body.brandId,
        category: recipeClass,
        recipeClassification: recipeClass,
        targetLanguage: targetLang,
        topic: body.topic || 'Resep Praktis Pilihan',
        aspectRatio,
        visualStyle: body.visual_style || body.visualStyle || 'Modern Minimalist Nordic Studio',
        handMode: body.hand_mode || body.handMode || 'objects_only',
        outputStyle,
        infographicTemplate: body.infographic_template || body.infographicTemplate || 'infographic_step_grid',
        infographicTheme: body.infographic_theme || body.infographicTheme || 'warm_cream',
        recipeSource: body.recipe_source || body.recipeSource || 'ai_generated',
        curatedRecipeId: body.curated_recipe_id || body.curatedRecipeId || null,
        librarySelectionMode: body.library_selection_mode || body.librarySelectionMode || 'manual',
        showBrandWatermark: body.show_brand_watermark !== undefined ? Boolean(body.show_brand_watermark) : true,
        brandWatermarkText: body.brand_watermark_text || body.brandWatermarkText || null,
        productId: body.product_id || body.productId || null,
        imagesPerRecipe: Number(body.images_per_recipe || body.imagesPerRecipe || 4),
        selectedLayoutId: body.selected_layout_id || body.selectedLayoutId || '4_editorial_split',
        gridGapSize: Number(body.grid_gap_size !== undefined ? body.grid_gap_size : 12),
        gridBorderRadius: Number(body.grid_border_radius !== undefined ? body.grid_border_radius : 16),
        gridOuterPadding: Number(body.grid_outer_padding !== undefined ? body.grid_outer_padding : 16),
        gridBgColor: body.grid_bg_color || body.gridBgColor || '#0d0d12',
        postToFacebook: body.post_to_facebook !== undefined ? Boolean(body.post_to_facebook) : true,
        tenantId,
        overrides: {
          aspect_ratio: aspectRatio,
          ...affiliateOverride,
          ...(body.overrides || {})
        }
      });
    } else {
      const hasEnableMotionText = body.enable_motion_text !== undefined || body.enableMotionText !== undefined;
      const isMotionEnabled = hasEnableMotionText
        ? Boolean(body.enable_motion_text !== undefined ? body.enable_motion_text : body.enableMotionText)
        : undefined;
      const rawTransitionDuration = body.transition_duration ?? body.transitionDuration;

      result = await executeAutonomousRecipePipeline({
        brandId: body.brand_id || body.brandId,
        presetKey: body.preset_key || body.presetKey || null,
        productId: body.product_id || body.productId || null,
        productMode: body.product_mode || body.productMode || null,
        bridgingMode: body.bridging_mode || body.bridgingMode || null,
        topic: body.topic,
        category: body.category || 'makanan_utama',
        recipeCount: body.recipe_count || body.recipeCount || 1,
        executionMode: body.execution_mode || body.executionMode || 'full_autopilot',
        visualIdentityPresetId: body.visual_identity_preset_id || body.visualIdentityPresetId || null,
        enableMotionText: isMotionEnabled,
        motionTextStyle: body.motion_text_style || body.motionTextStyle || null,
        overrides: {
          ...(body.finishing_template !== undefined ? { finishing_template: body.finishing_template } : {}),
          ...(body.caption_mode !== undefined ? { caption_mode: body.caption_mode } : {}),
          ...(body.loudness_target !== undefined ? { loudness_target: Number(body.loudness_target) } : {}),
          ...affiliateOverride,
          ...recipeOverride,
          ...(body.overrides || {})
        },
        motionTextPosition: body.motion_text_position || body.motionTextPosition || null,
        videoTransition: body.video_transition || body.videoTransition || null,
        transitionDuration: rawTransitionDuration !== undefined ? Number(rawTransitionDuration) : undefined,
        tenantId
      });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error('[API /api/v2/recipes/autonomous-pipeline Error]', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
});

