import { 
  getDb, 
  updateMultiplierTask, 
  getNextPendingMultiplierTask, 
  getPendingMultiplierTasks,
  getEligibleSequentialMultiplierTasks,
  getTtsBatchWithClips, 
  createTtsBatch, 
  createTtsClip, 
  updateTtsClip,
  insertGlabsTask,
  updateGlabsTaskStatus,
  getSetting
} from './db.js';
import { getGeminiModel } from './gemini.js';
import { buildMultiplierPhase2Prompt, cleanYoutubeTitle } from './prompts.js';
import { parseGeminiJSON } from './json-parser.js';
import { generateMinimaxVO } from './minimax-tts.js';
import { generateVideo, generateImage, getTaskStatus, getFileUrl } from './webhook-client.js';
import { getActiveTenantId } from './tenant-context.js';
import { resolveBridgePlan, readBridgeInputs, describeBridgePlan } from './bridging/bridge-plan.js';
import { resolveCampaignProductPhotoPath } from './product-reference-resolver.js';
import { buildMultiplierStartFrameRequest } from './multiplier-start-frame-request.js';
import { buildGlabsImageLaneKey } from './glabs-image-lane-service.js';
import { resolveProductRefLaneSettings } from './product-ref-lane-settings.js';
import { runStaggeredT2iBatch } from './t2i-staggered-runner.js';
import { extractSceneVoText, normalizeStoryboardVoFields, prepareTtsSpeechText, repairMissingSceneVoiceovers, sanitizeVoiceoverItems, stripTtsMarkupTags } from './tts-text-sanitizer.js';
import { concatAudioClipsToFile } from './audio-helper.js';
import { STAGE_TO_FAILED_CODE, parseJsonSafe } from './multiplier-resume.js';
import { formatWibDateTime } from './date-wib.js';
import fs from 'fs';
import path from 'path';

// Helper to convert file to base64
const fileToBase64 = (filePath) => {
  const absolutePath = filePath.startsWith('/') ? path.join(process.cwd(), 'public', filePath) : filePath;
  if (!fs.existsSync(absolutePath)) return null;
  const buffer = fs.readFileSync(absolutePath);
  
  let mimeType = 'image/png';
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    mimeType = 'image/jpeg';
  } else if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    mimeType = 'image/png';
  } else if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) {
    mimeType = 'image/webp';
  }
  
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
};

function resolveNormalizedBridging(bridging = {}, aesthetics = {}) {
  const inputs = readBridgeInputs(bridging, aesthetics, { defaultActive: true });
  const plan = resolveBridgePlan(inputs);
  return {
    targetClips: plan.targetClips,
    isBridgingActive: plan.active,
    bridgeAtClip: plan.firstBridgeClip,
    bridgeDurationClips: plan.legacy.bridge_duration_clips,
    visualMode: inputs.visualMode,
    plan
  };
}


let _logWriteCounter = 0;
const MAX_LOG_BYTES = 200_000;   // 200 KB
const KEEP_LOG_LINES = 500;      // baris terbaru yang dipertahankan
const LOG_CHECK_INTERVAL = 50;   // periksa setiap 50 kali tulis

function maybeTruncateLog(logFile) {
  try {
    const stat = fs.statSync(logFile);
    if (stat.size > MAX_LOG_BYTES) {
      const content = fs.readFileSync(logFile, 'utf8');
      const lines = content.split('\n').filter(Boolean);
      const kept = lines.slice(-KEEP_LOG_LINES);
      const truncated =
        `[AUTO-TRUNCATED: ${new Date().toISOString()} — menjaga ${KEEP_LOG_LINES} baris terbaru]\n` +
        kept.join('\n') + '\n';
      fs.writeFileSync(logFile, truncated);
    }
  } catch (err) {
    console.error('Failed to truncate log:', err.message);
  }
}

export function logToMultiplier(message) {
  try {
    const logDir = path.join(process.cwd(), 'public');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    const tenantId = getActiveTenantId();
    const logFile = path.join(logDir, `multiplier_logs_${tenantId}.txt`);
    const timestamp = new Date().toLocaleTimeString('id-ID', { hour12: false });
    const logMessage = `[${timestamp}] ${message}\n`;
    console.info(`[Multiplier Log] ${message}`);
    fs.appendFileSync(logFile, logMessage);
    _logWriteCounter++;
    if (_logWriteCounter % LOG_CHECK_INTERVAL === 0) {
      maybeTruncateLog(logFile);
    }
  } catch (err) {
    console.error('Failed to write multiplier log:', err.message);
  }
}

export async function processSingleMultiplierTask(task) {
  if (!task || !task.id) return;
  const { tenantContext } = await import('./tenant-context.js');
  const db = getDb();
  const tenantId = task.tenant_id || 'default_tenant';

  await tenantContext.run(tenantId, async () => {
    const rowNum = (task.row_index !== undefined && task.row_index !== null) ? Number(task.row_index) + 1 : '?';
    logToMultiplier(`[Multiplier Worker] [Task ${task.id}] Baris ${rowNum} executing stage: ${task.status}`);
    let currentStatus = task.status;

    try {
      let activeTask = task;
      
      let maxIterations = 3;
      while (maxIterations > 0) {
        logToMultiplier(`[Multiplier Worker] [Chain Loop] Task ${activeTask.id} (Baris ${rowNum}) running stage: ${currentStatus}`);

        if (currentStatus === 'pending_resolution' || currentStatus === 'resolving_product') {
          await handleProductResolution(activeTask);
        } else if (currentStatus === 'remaking') {
          await handleStoryboardRemake(activeTask);
        } else if (currentStatus === 'generating_t2i') {
          await handleT2iGeneration(activeTask);
        } else if (currentStatus === 'generating_audio') {
          await handleAudioGeneration(activeTask);
        } else if (currentStatus === 'generating_visuals') {
          await handleVisualGeneration(activeTask);
        } else if (currentStatus === 'ffmpeg_muxing') {
          await handleFFmpegMuxing(activeTask);
        } else if (currentStatus === 'uploading_assets') {
          await handleAssetUpload(activeTask);
        } else {
          break; // Terminal state (completed, failed, waiting_approval, paused)
        }

        // Fetch updated status to check if we can transition immediately
        const nextTask = await db.prepare('SELECT * FROM re_multiplier_tasks WHERE id = ?').get(activeTask.id);
        if (!nextTask || nextTask.status === currentStatus) {
          break;
        }

        // Yield if waiting for G-Labs async rendering tasks
        if (nextTask.status === 'generating_visuals' && nextTask.glabs_task_ids) {
          break;
        }

        currentStatus = nextTask.status;
        activeTask = nextTask;
        maxIterations--;
      }
    } catch (error) {
      const failedStage = STAGE_TO_FAILED_CODE[currentStatus] || null;
      console.error(`[Multiplier Worker] Error processing task ${task.id} (stage=${currentStatus}):`, error.message);
      logToMultiplier(`[Multiplier Worker] Error processing task ${task.id} (${failedStage || currentStatus}): ${error.message}`);
      await updateMultiplierTask(task.id, {
        status: 'failed',
        error_message: error.message,
        ...(failedStage ? { failed_stage: failedStage } : {})
      });
    }
  });
}

export async function processNextMultiplierTask() {
  const tasks = await getEligibleSequentialMultiplierTasks(2);
  if (!tasks || tasks.length === 0) return;
  for (const task of tasks) {
    await processSingleMultiplierTask(task);
  }
}

// -------------------------------------------------------------
// STAGE 1: Product Resolution (Scraping and DNA Extraction)
// -------------------------------------------------------------
async function handleProductResolution(task) {
  await updateMultiplierTask(task.id, { status: 'resolving_product' });

  const db = getDb();
  const bridging = JSON.parse(task.bridging_config_json || '{}');
  let productDNA = {};
  let resolvedProductId = task.target_product_id || null;

  const productSnapshot = task.product_snapshot_json ? (typeof task.product_snapshot_json === 'string' ? JSON.parse(task.product_snapshot_json) : task.product_snapshot_json) : null;

  const isPureStorytelling = task.campaign_type === 'pure_storytelling' ||
                             bridging.campaign_type === 'pure_storytelling' ||
                             bridging.is_bridging_active === false ||
                             (!task.target_product_id && !task.target_product_url && !bridging.targetProductId && !bridging.productUrl && !bridging.manualProductName);

  if (isPureStorytelling) {
    logToMultiplier(`[Multiplier Worker] Task ${task.id} running in Pure Storytelling / Non-Product mode`);
    
    // Load niche KB snippet if specified
    if (bridging.nicheKbName && !bridging.nicheKbContent) {
      try {
        const kbPath = path.join(process.cwd(), 'kb', bridging.nicheKbName);
        if (fs.existsSync(kbPath)) {
          bridging.nicheKbContent = fs.readFileSync(kbPath, 'utf8').slice(0, 1500);
        }
      } catch (_) {}
    }

    productDNA = {
      product_name: '',
      product_description: bridging.angleTitle || bridging.editorialTopic || task.editorial_topic || '',
      unique_selling_point: bridging.editorialOutro || task.editorial_outro || '',
      is_pure_storytelling: true
    };
  } else if (productSnapshot) {
    logToMultiplier(`[Multiplier Worker] Using product snapshot for task ${task.id}: ${productSnapshot.product_name}`);
    
    // Fetch live product from product_extractions to check for fresh truth/geometric data
    let liveProduct = null;
    try {
      const prodId = productSnapshot.product_id || resolvedProductId;
      if (prodId) {
        liveProduct = await db.prepare('SELECT * FROM product_extractions WHERE id = ?').get(prodId);
      }
    } catch (err) {
      console.warn(`[Multiplier Worker] Failed to fetch live product info for fallback:`, err.message);
    }

    productDNA = {
      product_name: productSnapshot.product_name,
      product_description: productSnapshot.product_description,
      unique_selling_point: productSnapshot.product_usp || productSnapshot.unique_selling_point || '',
      product_truth: productSnapshot.product_truth || (liveProduct ? (liveProduct.product_truth || liveProduct.clean_photo_t2i_prompt) : '') || productSnapshot.clean_photo_t2i_prompt || '',
      geometric_truth: productSnapshot.geometric_truth || (liveProduct ? liveProduct.geometric_truth : '') || '',
      clean_photo_t2i_prompt: productSnapshot.clean_photo_t2i_prompt || (liveProduct ? liveProduct.clean_photo_t2i_prompt : '') || '',
      t2i_prompt: productSnapshot.t2i_prompt || (liveProduct ? liveProduct.t2i_prompt : '') || '',
      cara_pakai: productSnapshot.cara_pakai || liveProduct?.cara_pakai || '',
      takaran_label: productSnapshot.takaran_label || liveProduct?.takaran_label || '',
      penyimpanan: productSnapshot.penyimpanan || liveProduct?.penyimpanan || '',
      rasa_tekstur: productSnapshot.rasa_tekstur || liveProduct?.rasa_tekstur || '',
      fakta_produksi: productSnapshot.fakta_produksi || liveProduct?.fakta_produksi || ''
    };
    resolvedProductId = productSnapshot.product_id || resolvedProductId;

    // Always prefer live canonical product photo (respecting active_photo) when available
    const liveImg = liveProduct ? resolveCampaignProductPhotoPath(liveProduct) : null;
    const snapshotImg = productSnapshot.product_image_url || productSnapshot.photo_url;
    const resolvedImgPath = liveImg || snapshotImg || bridging.productRefImagePath || bridging.product_ref_image_path || null;
    if (resolvedImgPath) {
      bridging.productRefImagePath = resolvedImgPath;
    }
  } else if (bridging.bridgingMode === 'select_existing') {
    const product = await db.prepare(
      `SELECT * FROM product_extractions WHERE id = ? AND COALESCE(product_type, 'physical_affiliate') = 'physical_affiliate'`
    ).get(bridging.targetProductId || resolvedProductId);
    if (!product) throw new Error(`Product ID ${bridging.targetProductId || resolvedProductId} not found in database`);
    productDNA = {
      product_name: product.product_name || '',
      product_description: product.product_description || '',
      unique_selling_point: product.unique_selling_point || '',
      product_truth: product.product_truth || product.clean_photo_t2i_prompt || '',
      geometric_truth: product.geometric_truth || '',
      clean_photo_t2i_prompt: product.clean_photo_t2i_prompt || '',
      t2i_prompt: product.t2i_prompt || '',
      cara_pakai: product.cara_pakai || '',
      takaran_label: product.takaran_label || '',
      penyimpanan: product.penyimpanan || '',
      rasa_tekstur: product.rasa_tekstur || '',
      fakta_produksi: product.fakta_produksi || ''
    };
    resolvedProductId = product.id;

    // Resolve canonical reference image path respecting active_photo
    const resolvedImgPath = resolveCampaignProductPhotoPath(product, [bridging.product_ref_image_path, bridging.productRefImagePath]);
    if (resolvedImgPath) {
      bridging.productRefImagePath = resolvedImgPath;
    }
  } else if (bridging.bridgingMode === 'manual_input') {
    productDNA = {
      product_name: bridging.manualProductName || '',
      product_description: bridging.manualProductDesc || '',
      unique_selling_point: bridging.manualProductUsp || ''
    };
  } else if (bridging.bridgingMode === 'url_extract') {
    const url = task.target_product_url || bridging.productUrl;
    if (!url) throw new Error("Product URL is missing for url_extract mode");

    logToMultiplier(`[Multiplier Worker] Scraping and extracting DNA for URL: ${url}`);
    const { scrapeUrl } = await import('./url-scraper.js');
    const scraped = await scrapeUrl(url);
    const sourceContent = scraped.fullText;

    const { buildProductAgentPrompt } = await import('./prompts.js');
    const { parseGeminiJSON } = await import('./json-parser.js');

    const prompt = buildProductAgentPrompt(sourceContent, true);
    const model = await getGeminiModel();
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    const parsed = parseGeminiJSON(responseText);
    const extracted = parsed.product_data || parsed;

    // Save permanently to local product extraction database
    const newProductId = `pe_mult_${Date.now()}`;
    await db.prepare(`
      INSERT INTO product_extractions (id, input_source, is_url, product_name, product_description, unique_selling_point, raw_response)
      VALUES (?, ?, 1, ?, ?, ?, ?)
    `).run(
      newProductId,
      url,
      extracted.product_name || '',
      extracted.product_description || '',
      typeof extracted.unique_selling_point === 'string'
        ? extracted.unique_selling_point
        : JSON.stringify(extracted.unique_selling_point || ''),
      responseText
    );

    productDNA = {
      product_name: extracted.product_name || '',
      product_description: extracted.product_description || '',
      unique_selling_point: extracted.unique_selling_point || ''
    };
    resolvedProductId = newProductId;

    // Self-healing download of product image if hybrid_lock is active
    const visualMode = bridging.visualMode || 'pure_t2v';
    const scrapedImageUrl = extracted.scraped_image_url || '';
    if (visualMode === 'hybrid_lock' && scrapedImageUrl) {
      try {
        const { downloadECommerceImage } = await import('./url-scraper.js');
        const safeFilename = `product_ref_multiplier_${task.id}_${Date.now()}.png`;
        const localImagePath = `/uploads/products/${safeFilename}`;
        const absoluteLocalPath = path.join(process.cwd(), 'public', 'uploads', 'products', safeFilename);
        const uploadsDir = path.dirname(absoluteLocalPath);
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }
        await downloadECommerceImage(scrapedImageUrl, absoluteLocalPath);
        bridging.productRefImagePath = localImagePath;
        bridging.productFilenameDeclare = safeFilename;
      } catch (err) {
        console.error(`[Multiplier Worker] Product image self-healing failed:`, err.message);
      }
    }
  }

  // Create campaign binding
  if (resolvedProductId) {
    try {
      const { createOrUpdateCampaignProductBinding } = await import('./campaign-product-binding.js');
      const { getActiveTenantId } = await import('./tenant-context.js');
      const tenantId = getActiveTenantId();
      const brandProfileId = bridging.brandProfileId || bridging.brand_profile_id || null;

      await createOrUpdateCampaignProductBinding({
        tenantId,
        sourceType: 'multiplier',
        sourceCampaignId: task.id,
        sourceItemId: null,
        brandProfileId,
        productId: resolvedProductId,
        explicitAffiliateOverride: null,
        affiliateRequired: false
      });
    } catch (bindErr) {
      console.error('[Multiplier Ingest Binding Warning]:', bindErr.message);
    }
  }

  // Update bridging config with resolved product data
  bridging.resolvedDNA = productDNA;
  await updateMultiplierTask(task.id, { 
    bridging_config_json: JSON.stringify(bridging),
    status: 'remaking'
  });
}

// -------------------------------------------------------------
// STAGE 2: Storyboard Remake via Gemini Phase 2
// -------------------------------------------------------------
async function handleStoryboardRemake(task) {
  const db = getDb();
  const asset = await db.prepare('SELECT * FROM re_deconstructed_assets WHERE id = ?').get(task.deconstruct_asset_id);
  if (!asset) throw new Error(`Source deconstruct asset ${task.deconstruct_asset_id} not found`);

  const originalStoryboard = JSON.parse(asset.original_storyboard_json || '[]');
  const bridging = JSON.parse(task.bridging_config_json || '{}');
  const aesthetics = JSON.parse(task.vso_config_json || '{}'); // UI stores aesthetics here
  const audio = JSON.parse(task.audio_config_json || '{}');

  const rowIndex = (task.row_index !== undefined && task.row_index !== null) ? Number(task.row_index) : 0;
  
  // Resolve Visual Identity V2 Preset secara otoritatif, atau fallback ke Visual Overrides per baris
  let resolvedVso = aesthetics;
  try {
    const { resolveVisualIdentitySubmission, resolveVisualOverrides } = await import('./visual-override-resolver.js');
    let targetPresetId = aesthetics.visual_identity_preset_id || aesthetics.visualIdentity?.preset_id;

    // Failsafe Auto-Healing: Cari preset_key atau profil brand jika VI tidak eksplisit di aesthetics
    const brandProfileId = task.brand_profile_id || aesthetics.brand_profile_id || bridging.brand_profile_id;
    if (!targetPresetId && (aesthetics.preset_key || audio.preset_key)) {
      try {
        const pKey = aesthetics.preset_key || audio.preset_key;
        const { getOperatorPresetConfigAsync, getOperatorPresetConfig } = await import('./operator-presets.js');
        const pCfg = (await getOperatorPresetConfigAsync(pKey, task.tenant_id)) || getOperatorPresetConfig(pKey, task.tenant_id);
        if (pCfg?.visual_swap?.visual_identity_preset_id) {
          targetPresetId = pCfg.visual_swap.visual_identity_preset_id;
        }
      } catch (_) {}
    }
    if (!targetPresetId && brandProfileId) {
      try {
        const { listVisualIdentityPresetsForBrand } = await import('./visual-override-resolver.js');
        const brandVis = await listVisualIdentityPresetsForBrand(brandProfileId);
        if (brandVis?.length > 0) targetPresetId = brandVis[0].id;
      } catch (_) {}
    }

    // Fetch brand profile visual_signature jika tersedia
    let brandVisualSignature = '';
    if (brandProfileId) {
      try {
        const bp = await db.prepare('SELECT visual_signature FROM brand_profiles WHERE id = ?').get(brandProfileId);
        if (bp?.visual_signature) brandVisualSignature = bp.visual_signature;
      } catch (bpErr) {
        console.warn(`[Multiplier Worker] Warning fetching brand visual signature:`, bpErr.message);
      }
    }

    const multiplierWardrobeSeed = `${task.batch_id || 'multiplier'}:${task.id || rowIndex}`;
    if (targetPresetId && targetPresetId !== 'custom') {
      const submission = await resolveVisualIdentitySubmission({
        preset_id: targetPresetId,
        inline_config: aesthetics.visual_identity_inline_config || aesthetics.visualIdentity?.inline_config,
        narrative_function: 'hook',
        item_index: rowIndex,
        stable_seed: multiplierWardrobeSeed
      });
      const resolvedSnapshot = submission.snapshot;

      // Cek apakah preset memiliki kapabilitas 3D / mechanism mode
      let mechanismSnapshot = null;
      const modeRouting = resolvedSnapshot.structured?.mode_routing || {};
      if (modeRouting.mechanism && modeRouting.mechanism !== 'culinary_cinematic') {
        try {
          const mechSub = await resolveVisualIdentitySubmission({
            preset_id: targetPresetId,
            inline_config: aesthetics.visual_identity_inline_config || aesthetics.visualIdentity?.inline_config,
            narrative_function: 'mechanism',
            item_index: rowIndex,
            stable_seed: multiplierWardrobeSeed
          });
          mechanismSnapshot = mechSub.snapshot;
        } catch (_) {}
      }

      const lockedColorLabel = resolvedSnapshot.resolved?.wardrobe_color_label || resolvedSnapshot.resolved_wardrobe_color || '';
      const lockedWardrobeDesc = resolvedSnapshot.legacy?.wardrobe_style_custom || resolvedSnapshot.resolved?.wardrobe_prompt || '';
      resolvedVso = {
        ...aesthetics,
        ...resolvedSnapshot.legacy,
        ...resolvedSnapshot.resolved,
        structured: resolvedSnapshot.structured,
        resolved: resolvedSnapshot.resolved,
        mechanismSnapshot: mechanismSnapshot?.resolved || null,
        visualSignature: brandVisualSignature || resolvedSnapshot.structured?.description || '',
        isVsoActive: aesthetics.isVsoActive !== undefined ? aesthetics.isVsoActive : true,
        characterConcept: resolvedSnapshot.legacy?.character_concept || 'faceless',
        subjectDemographic: resolvedSnapshot.legacy?.subject_demographic || 'custom',
        subjectDemographicCustom: resolvedSnapshot.legacy?.subject_demographic_custom || resolvedSnapshot.resolved?.subject_prompt || '',
        wardrobeStyle: 'custom',
        wardrobeStyleCustom: lockedWardrobeDesc,
        resolved_wardrobe_color: lockedColorLabel,
        resolvedWardrobeColor: lockedColorLabel,
        resolved_wardrobe_prompt: lockedWardrobeDesc,
        guardrails_face_visibility: resolvedSnapshot.structured?.guardrails?.face_visibility || '',
        faceless_mode: resolvedSnapshot.structured?.subject?.faceless_mode || '',
        lightingStyle: 'custom',
        lightingStyleCustom: resolvedSnapshot.legacy?.lighting_style_custom || resolvedSnapshot.resolved?.lighting_prompt || '',
        environmentPrompt: resolvedSnapshot.resolved?.environment_prompt || '',
        negativePrompt: resolvedSnapshot.resolved?.negative_prompt || ''
      };
    } else {
      // Legacy custom overrides fallback
      const rawOverrides = aesthetics.visual_overrides_json || aesthetics.visualIdentity?.visual_overrides_json || {
        character_concept: aesthetics.characterConcept || 'faceless',
        subject_demographic: aesthetics.subjectDemographic || 'syari_classic',
        wardrobe_style: aesthetics.wardrobeStyle || 'random',
        wardrobe_style_custom: aesthetics.wardrobeStyleCustom || '',
        lighting_style: aesthetics.lightingStyle || 'window_daylight',
        lighting_style_custom: aesthetics.lightingStyleCustom || '',
        visual_style_preset: aesthetics.visualStylePreset || 'cinematic_realistic'
      };

      const resolvedVisuals = resolveVisualOverrides({
        visualOverrides: rawOverrides,
        itemIndex: rowIndex,
        stableSeed: `${task.batch_id || 'multiplier'}:${task.id || rowIndex}`
      });

      resolvedVso = {
        ...aesthetics,
        ...resolvedVisuals,
        isVsoActive: aesthetics.isVsoActive !== undefined ? aesthetics.isVsoActive : true,
        characterConcept: resolvedVisuals.character_concept || aesthetics.characterConcept || 'faceless',
        subjectDemographic: resolvedVisuals.subject_demographic || aesthetics.subjectDemographic || 'syari_classic',
        wardrobeStyle: resolvedVisuals.wardrobe_style || aesthetics.wardrobeStyle,
        wardrobeStyleCustom: resolvedVisuals.wardrobe_style_custom || aesthetics.wardrobeStyleCustom || '',
        lightingStyle: resolvedVisuals.lighting_style || aesthetics.lightingStyle,
        lightingStyleCustom: resolvedVisuals.lighting_style_custom || aesthetics.lightingStyleCustom || ''
      };
    }
  } catch (vsoErr) {
    console.warn(`[Multiplier Worker] Visual override resolution fallback for task ${task.id}:`, vsoErr.message);
  }

  const vso = resolvedVso;

  const isBridgingNone = bridging.bridging_mode === 'none' || bridging.bridgingMode === 'none' || task.bridging_mode === 'none';
  const productDNA = isBridgingNone
    ? {
        is_pure_storytelling: true,
        product_name: '',
        product_description: '',
        unique_selling_point: ''
      }
    : (bridging.resolvedDNA || {
        product_name: bridging.manualProductName || '',
        product_description: bridging.manualProductDesc || '',
        unique_selling_point: bridging.manualProductUsp || ''
      });

  // Fallback to live product extractions if truth or geometric_truth is empty in productDNA
  if (!isBridgingNone && (productDNA.product_id || task.target_product_id || bridging.targetProductId)) {
    const prodId = productDNA.product_id || task.target_product_id || bridging.targetProductId;
    if (!productDNA.product_truth || !productDNA.geometric_truth || !productDNA.cara_pakai || !productDNA.fakta_produksi) {
      try {
        const liveProduct = await db.prepare('SELECT * FROM product_extractions WHERE id = ?').get(prodId);
        if (liveProduct) {
          productDNA.product_truth = productDNA.product_truth || liveProduct.product_truth || liveProduct.clean_photo_t2i_prompt || '';
          productDNA.geometric_truth = productDNA.geometric_truth || liveProduct.geometric_truth || '';
          productDNA.clean_photo_t2i_prompt = productDNA.clean_photo_t2i_prompt || liveProduct.clean_photo_t2i_prompt || '';
          productDNA.t2i_prompt = productDNA.t2i_prompt || liveProduct.t2i_prompt || '';
          productDNA.cara_pakai = productDNA.cara_pakai || liveProduct.cara_pakai || '';
          productDNA.takaran_label = productDNA.takaran_label || liveProduct.takaran_label || '';
          productDNA.penyimpanan = productDNA.penyimpanan || liveProduct.penyimpanan || '';
          productDNA.rasa_tekstur = productDNA.rasa_tekstur || liveProduct.rasa_tekstur || '';
          productDNA.fakta_produksi = productDNA.fakta_produksi || liveProduct.fakta_produksi || '';
        }
      } catch (err) {
        console.warn(`[Multiplier Worker] Storyboard Remake live product fallback failed:`, err.message);
      }
    }
  }

  // Ensure recipe flag is preserved into bridging config
  if (task.generate_recipe !== undefined && task.generate_recipe !== null) {
    bridging.generate_recipe = task.generate_recipe === 1 || task.generate_recipe === true;
  }

  // 1. Fetch Brand Profile & Brand Products untuk Injeksi Naskah Awal (Single-Pass Hulu)
  let brandProfile = null;
  let brandProductsList = [];
  try {
    const effectiveBrandId = task.brand_profile_id;
    if (effectiveBrandId) {
      brandProfile = await db.prepare('SELECT id, brand_name, default_cta_tiktok, tiktok_cta_mode FROM brand_profiles WHERE id = ? LIMIT 1').get(effectiveBrandId).catch(() => null);
      brandProductsList = await db.prepare(`
        SELECT bp.product_id, bp.affiliate_link, pe.product_name, pe.category, pe.unique_selling_point
        FROM brand_products bp
        JOIN product_extractions pe ON bp.product_id = pe.id
        WHERE bp.brand_profile_id = ?
          AND bp.is_active = TRUE
          AND bp.affiliate_link IS NOT NULL
          AND bp.affiliate_link != ''
          AND COALESCE(pe.product_type, 'physical_affiliate') = 'physical_affiliate'
      `).all(effectiveBrandId);
    }
    if (!brandProfile && task.account_name) {
      brandProfile = await db.prepare('SELECT id, brand_name, default_cta_tiktok, tiktok_cta_mode FROM brand_profiles WHERE LOWER(brand_name) = LOWER(?) LIMIT 1').get(task.account_name).catch(() => null);
    }
    if ((!brandProductsList || brandProductsList.length === 0) && task.account_name) {
      brandProductsList = await db.prepare(`
        SELECT bp.product_id, bp.affiliate_link, pe.product_name, pe.category, pe.unique_selling_point
        FROM brand_products bp
        JOIN product_extractions pe ON bp.product_id = pe.id
        LEFT JOIN brand_profiles bp_prof ON bp.brand_profile_id = bp_prof.id
        WHERE bp_prof.brand_name ILIKE ?
          AND bp.is_active = TRUE
          AND bp.affiliate_link IS NOT NULL
          AND bp.affiliate_link != ''
          AND COALESCE(pe.product_type, 'physical_affiliate') = 'physical_affiliate'
      `).all(`%${task.account_name}%`);
    }
  } catch (bpErr) {
    console.warn(`[Multiplier Worker] Fetch brand products warning:`, bpErr.message);
  }

  // Self-healing bridging parameters from preset_key when missing on task payload
  if (
    bridging.bridge_at_clip === undefined && bridging.bridgeAtClip === undefined ||
    bridging.bridging_mode === undefined && bridging.bridgingMode === undefined ||
    bridging.vo_product_mention === undefined && bridging.voProductMention === undefined
  ) {
    const pKey = bridging.preset_key || aesthetics.preset_key || audio.preset_key;
    if (pKey) {
      try {
        const { getOperatorPresetConfigAsync, getOperatorPresetConfig } = await import('./operator-presets.js');
        const pCfg = (await getOperatorPresetConfigAsync(pKey, task.tenant_id)) || getOperatorPresetConfig(pKey, task.tenant_id);
        if (pCfg?.product_bridging) {
          if (bridging.bridging_mode === undefined && bridging.bridgingMode === undefined && pCfg.product_bridging.bridging_mode !== undefined) {
            bridging.bridging_mode = pCfg.product_bridging.bridging_mode;
            bridging.bridgingMode = pCfg.product_bridging.bridging_mode;
          }
          if (bridging.vo_product_mention === undefined && bridging.voProductMention === undefined && pCfg.product_bridging.vo_product_mention !== undefined) {
            bridging.vo_product_mention = pCfg.product_bridging.vo_product_mention;
            bridging.voProductMention = pCfg.product_bridging.vo_product_mention;
          }
          const resolvedModeNow = bridging.bridging_mode || bridging.bridgingMode;
          const skipPresetBridgeAt = resolvedModeNow === 'visual_only_placement' && pCfg.product_bridging.bridging_mode !== 'visual_only_placement';
          if (!skipPresetBridgeAt && bridging.bridge_at_clip === undefined && bridging.bridgeAtClip === undefined && pCfg.product_bridging.bridge_at_clip !== undefined) {
            bridging.bridge_at_clip = Number(pCfg.product_bridging.bridge_at_clip);
            bridging.bridgeAtClip = bridging.bridge_at_clip;
          }
          if (!skipPresetBridgeAt && pCfg.product_bridging.bridge_duration_clips !== undefined && bridging.bridge_duration_clips === undefined && bridging.bridgeDurationClips === undefined) {
            bridging.bridge_duration_clips = Number(pCfg.product_bridging.bridge_duration_clips);
            bridging.bridgeDurationClips = bridging.bridge_duration_clips;
          }
          if (bridging.is_bridging_active === undefined && bridging.isBridgingActive === undefined && pCfg.product_bridging.is_bridging_active !== undefined) {
            bridging.is_bridging_active = Boolean(pCfg.product_bridging.is_bridging_active);
            bridging.isBridgingActive = bridging.is_bridging_active;
          }
        }
      } catch (_) {}
    }
  }

  const resolvedBridgeInputs = readBridgeInputs(bridging, aesthetics, { defaultActive: !isBridgingNone });
  const resolvedVoProductMention = resolvedBridgeInputs.voProductMention || 'full';
  bridging.vo_product_mention = resolvedVoProductMention;
  bridging.voProductMention = resolvedVoProductMention;

  const { buildAffiliatePromptInstruction, buildPlatformAdaptiveCaptions, normalizeSocialMediaPackage, selectBestProductMatch } = await import('./smart-affiliate-package-builder.js');
  const vsoConfigOuter = JSON.parse(task.vso_config_json || '{}');
  const resolvedTiktokCtaMode = vsoConfigOuter?.tiktok_cta_mode || bridging?.tiktok_cta_mode || brandProfile?.tiktok_cta_mode || null;
  const resolvedDefaultCtaTiktok = brandProfile?.default_cta_tiktok || '';
  const isAffiliateEnabled = bridging.is_affiliate_enabled !== undefined ? Boolean(bridging.is_affiliate_enabled) : true;
  const affiliatePromptInstruction = buildAffiliatePromptInstruction({
    brandProducts: brandProductsList,
    selectedProductId: task.target_product_id || null,
    isAffiliateEnabled,
    voProductMention: resolvedVoProductMention,
    defaultCtaTiktok: resolvedDefaultCtaTiktok,
    tiktokCtaMode: resolvedTiktokCtaMode
  });

  aesthetics.vo_content_contract = task.vo_content_contract || vsoConfigOuter.vo_content_contract || aesthetics.vo_content_contract || 'off';
  aesthetics.vo_quality_gate = task.vo_quality_gate || vsoConfigOuter.vo_quality_gate || aesthetics.vo_quality_gate || 'off';
  aesthetics.finishing_template = task.finishing_template || vsoConfigOuter.finishing_template || aesthetics.finishing_template || 'none';
  aesthetics.default_cta_tiktok = resolvedDefaultCtaTiktok;
  aesthetics.tiktok_cta_mode = resolvedTiktokCtaMode;
  bridging.vo_content_contract = aesthetics.vo_content_contract;

  logToMultiplier(`[Multiplier Worker] Prompting Gemini for storyboard remake of task ${task.id} (Row ${rowIndex + 1})`);
  const prompt = buildMultiplierPhase2Prompt(originalStoryboard, productDNA, aesthetics, bridging, vso, audio, rowIndex, affiliatePromptInstruction);

  const model = await getGeminiModel();
  const result = await model.generateContent(prompt);
  const responseText = result.response.text();
  const { parseGeminiJSON } = await import('./json-parser.js');
  const parsed = parseGeminiJSON(responseText);

  const rawYtTitle = parsed.yt_title || parsed.title || '';
  const firstVo = extractSceneVoText(parsed.storyboard?.[0]);
  const sanitizedYtTitle = cleanYoutubeTitle(rawYtTitle, firstVo);

  const ttsSanitizeOpts = {
    enableTts: audio?.audio_engine_mode === 'no_vo' ? false : (audio?.enableTts ?? audio?.enable_tts ?? true),
    voiceProvider: audio?.voiceProvider || audio?.voice_provider || 'minimax',
    ttsModelQuality: audio?.ttsModelQuality || audio?.tts_model_quality || 'speech-2.8-turbo'
  };
  let voiceover = normalizeStoryboardVoFields(sanitizeVoiceoverItems(parsed.storyboard || [], ttsSanitizeOpts));
  const isNoVoMode = audio?.audio_engine_mode === 'no_vo' || aesthetics?.audio_engine_mode === 'no_vo';
  const isTtsOrVoExpected = !isNoVoMode && ttsSanitizeOpts.enableTts !== false && ttsSanitizeOpts.enableTts !== 0;
  if (isTtsOrVoExpected && voiceover.some(v => !extractSceneVoText(v, { preferEdited: true }))) {
    logToMultiplier(`[Multiplier Worker] ⚠️ Adegan VO kosong terdeteksi pada task ${task.id}, menjalankan 1x auto-repair VO...`);
    const repairRes = await repairMissingSceneVoiceovers({
      storyboard: voiceover,
      generateFn: async (repairPrompt) => {
        const rr = await model.generateContent(repairPrompt);
        return rr.response.text();
      },
      parseJsonFn: parseGeminiJSON,
      targetLanguage: audio?.targetLanguage || audio?.target_language || 'id-ID',
      wordsPerClip: aesthetics?.wordsPerClip || aesthetics?.words_per_clip || '15-18 kata',
      narrativeMode: aesthetics?.narrativeMode || aesthetics?.narrative_mode || 'Storytelling',
      productName: resolvedVoProductMention === 'none' ? '' : (productDNA?.product_name || bridging?.productName || ''),
      voProductMention: resolvedVoProductMention,
      sanitizeOpts: ttsSanitizeOpts
    });
    voiceover = repairRes.storyboard;
    if (repairRes.repairedIndices.length > 0) {
      logToMultiplier(`[Multiplier Worker] ✅ Auto-repair berhasil mengisi VO adegan: ${repairRes.repairedIndices.map(i => i + 1).join(', ')}`);
    }
    if (repairRes.stillMissingScenes.length > 0) {
      logToMultiplier(`[Multiplier Worker] ⚠️ Adegan masih kosong setelah auto-repair VO: ${repairRes.stillMissingScenes.join(', ')}`);
    }
  }
  let safeVoiceover = voiceover;
  let complianceStatus = 'skipped';
  let complianceScore = 0;
  let complianceLog = null;
  let selectedVoVersion = 'original';
  let auditNeedsManualReview = false;
  let auditWarning = null;

  if (task.enable_vo_audit === 1 || task.enable_vo_audit !== 0) {
    try {
      logToMultiplier(`[Multiplier Worker] Running TikTok safe VO compliance audit for task ${task.id}...`);
      const originalVoLines = voiceover.map(v => extractSceneVoText(v));
      const fullOriginalVo = originalVoLines.join('\n');
      const { auditScriptForTikTok, validateMultiplierAuditRevision } = await import('./tiktok-compliance-service.js');
      // V0-1: Kirim HANYA teks VO per scene tanpa caption agar caption tidak bocor ke naskah suara
      const auditResult = await auditScriptForTikTok(fullOriginalVo, '');
      const mappedAudit = validateMultiplierAuditRevision({
        auditResult,
        originalLines: originalVoLines
      });

      if (mappedAudit.warning) {
        auditWarning = mappedAudit.warning;
        logToMultiplier(`[Multiplier Worker] ⚠️ Compliance audit revision warning: ${mappedAudit.warning}`);
      }

      if (mappedAudit.isRevisionApplied) {
        safeVoiceover = sanitizeVoiceoverItems(voiceover.map((v, idx) => {
          const revisedText = mappedAudit.mappedLines[idx];
          return {
            ...v,
            voice_over: revisedText,
            tiktok_safe_vo: revisedText,
            narration_transcript: revisedText,
            voiceover: revisedText,
            narration: revisedText
          };
        }), ttsSanitizeOpts);
        selectedVoVersion = 'tiktok_safe';
      } else if (mappedAudit.needsManualReview) {
        auditNeedsManualReview = true;
      }

      complianceStatus = mappedAudit.needsManualReview ? 'review' : (auditResult.verdict || auditResult.status || 'pass');
      
      const scoreMap = {
        'low': 10,
        'medium': 45,
        'high': 75,
        'critical': 95,
        'pass': 10,
        'revise': 45,
        'fail': 80,
        'block': 95,
        'review': 85
      };
      const scoreStr = String(auditResult.risk_score || complianceStatus || 'low').toLowerCase();
      complianceScore = scoreMap[scoreStr] !== undefined ? scoreMap[scoreStr] : (parseInt(scoreStr, 10) || 10);

      complianceLog = {
        ...auditResult,
        ...(auditWarning ? { mapping_warning: auditWarning } : {}),
        selected_vo_version: selectedVoVersion
      };
    } catch (err) {
      console.error('[Multiplier Worker] Compliance audit error:', err.message);
    }
  }

  // Selaras dengan Organic Pillar Campaign & Auto Pipeline:
  // Jika task berada dalam mode full_autopilot (misal dari Auto Pipeline / Skedul Rutin),
  // lewati waiting_approval dan langsung loncat ke generating_audio untuk produksi end-to-end.
  // Pengecualian V0-1: jika revisi compliance tidak valid (jumlah scene mismatch / kontaminasi), kunci ke waiting_approval.
  const vsoConfig = JSON.parse(task.vso_config_json || '{}');

  // V4: VO Quality Validator & Gate untuk Multiplier (off | warn | enforce)
  const multGateMode = ['off', 'warn', 'enforce'].includes(task.vo_quality_gate || vsoConfig.vo_quality_gate)
    ? (task.vo_quality_gate || vsoConfig.vo_quality_gate)
    : 'off';
  let multVoQualityScoreJson = null;
  let multVoQualityStatus = 'skipped';
  let multVoQualityBlocked = false;

  if (multGateMode !== 'off') {
    try {
      const { evaluateAndGateVoQuality, rewriteVoWithQualityFeedback } = await import('./vo-quality-validator.js');
      const { resolveIsClaimRestrictedTarget } = await import('./tiktok-compliance-service.js');
      const isHerbalOrHealth = resolveIsClaimRestrictedTarget({
        category: productDNA?.category || bridging?.category || '',
        tags: productDNA?.tags || '',
        productName: productDNA?.product_name || '',
        niche: bridging?.angleTitle || '',
        knowledgeDomain: bridging?.knowledge_domain || bridging?.niche || '',
        presetNiche: bridging?.preset_niche || '',
        brandName: task.account_name || ''
      });
      const gateRes = await evaluateAndGateVoQuality({
        clips: safeVoiceover,
        gateMode: multGateMode,
        sourceRecipeLock: parsed.source_recipe_lock || null,
        isHerbalOrHealth,
        targetLanguage: audio?.targetLanguage || 'id-ID',
        wordsPerClip: aesthetics?.wordsPerClip || aesthetics?.words_per_clip || '17-19 kata',
        clipDuration: Number(aesthetics?.clipDuration || aesthetics?.clip_duration || 8),
        mandatoryOutroLine: aesthetics?.mandatoryOutroLine || '',
        finishingPlan: parsed.finishing_plan || bridging.finishing_plan || null,
        expectedClipsCount: Array.isArray(safeVoiceover) ? safeVoiceover.length : null,
        rewriteFn: async (validation, lines) => {
          return await rewriteVoWithQualityFeedback({
            voLines: lines,
            validation,
            targetLanguage: audio?.targetLanguage || 'id-ID',
            wordsPerClip: aesthetics?.wordsPerClip || aesthetics?.words_per_clip || '17-19 kata',
            sourceRecipeLock: parsed.source_recipe_lock || null,
            generateFn: async (rwPrompt) => {
              const rwRes = await model.generateContent(rwPrompt);
              return rwRes.response.text();
            }
          });
        }
      });

      multVoQualityScoreJson = gateRes.scoreJson ? JSON.stringify(gateRes.scoreJson) : null;
      multVoQualityStatus = gateRes.status || 'skipped';
      multVoQualityBlocked = Boolean(gateRes.blocked);

      if (gateRes.rewritten && Array.isArray(gateRes.voLines) && gateRes.voLines.length === safeVoiceover.length) {
        safeVoiceover = sanitizeVoiceoverItems(safeVoiceover.map((v, idx) => {
          const updatedText = gateRes.voLines[idx];
          return {
            ...v,
            voice_over: updatedText,
            tiktok_safe_vo: updatedText,
            narration_transcript: updatedText,
            voiceover: updatedText,
            narration: updatedText
          };
        }), ttsSanitizeOpts);
      }

      if (multVoQualityBlocked) {
        const blockReason = (gateRes.scoreJson?.reasons || []).join(' | ') || 'VO Multiplier gagal gate kualitas V4';
        auditWarning = auditWarning ? `${auditWarning} | ${blockReason}` : blockReason;
        auditNeedsManualReview = true;
      }
    } catch (qErr) {
      logToMultiplier(`[Multiplier Worker] V4 Quality gate warning: ${qErr.message}`);
    }
  }

  const stillMissingVoScenes = isTtsOrVoExpected
    ? safeVoiceover.map((v, idx) => (!extractSceneVoText(v, { preferEdited: true }) ? idx + 1 : null)).filter(Boolean)
    : [];
  if (stillMissingVoScenes.length > 0) {
    const missingReason = `Naskah VO adegan ${stillMissingVoScenes.join(', ')} masih kosong setelah auto-repair. Silakan lengkapi sebelum lanjut ke T2I/TTS.`;
    auditWarning = auditWarning ? `${auditWarning} | ${missingReason}` : missingReason;
    auditNeedsManualReview = true;
  }

  const isAutopilot = vsoConfig.execution_mode === 'full_autopilot' || vsoConfig.approval_mode === 'auto';
  const resolvedVisualMode = bridging.visualMode || bridging.visual_mode || vsoConfig.visual_mode || 'pure_t2v';
  const hasT2iPrompts = Array.isArray(parsed.prompts) && parsed.prompts.some(p => Boolean(p?.t2i_prompt));
  const nextStatus = (auditNeedsManualReview || multVoQualityBlocked)
    ? 'waiting_approval'
    : (resolvedVisualMode === 'hybrid_lock' && hasT2iPrompts)
      ? 'generating_t2i'
      : (isAutopilot ? 'generating_audio' : 'waiting_approval');

  // Platform-Adaptive Caption & Social Media Package (FB Shopee & Non-FB Link di Bio)
  let finalCaption = parsed.caption || '';
  let socialMediaPackage = null;
  try {
    let matchedProduct = null;
    if (task.affiliate_url || productDNA?.affiliate_link) {
      matchedProduct = {
        product_id: productDNA.product_id || task.target_product_id,
        product_name: productDNA.product_name,
        affiliate_link: task.affiliate_url || productDNA.affiliate_link
      };
    } else if (task.target_product_id) {
      try {
        const bp = await db.prepare('SELECT affiliate_link FROM brand_products WHERE product_id = ? AND is_active = TRUE AND affiliate_link IS NOT NULL AND affiliate_link != \'\' LIMIT 1').get(task.target_product_id);
        if (bp?.affiliate_link) {
          matchedProduct = {
            product_id: task.target_product_id,
            product_name: productDNA.product_name,
            affiliate_link: bp.affiliate_link
          };
        }
      } catch (_) {}
    }

    // 2. Sinkronkan dengan Pilihan AI (selected_product_id / selected_product_name)
    if (!matchedProduct && isAffiliateEnabled && Array.isArray(brandProductsList) && brandProductsList.length > 0) {
      const aiPkg = parsed.social_media_package || {};
      const aiSelectedId = aiPkg.selected_product_id;
      const aiSelectedName = aiPkg.selected_product_name;

      if (aiSelectedId || aiSelectedName) {
        const found = brandProductsList.find(p =>
          (aiSelectedId && (p.product_id === aiSelectedId || p.brand_product_id === aiSelectedId)) ||
          (aiSelectedName && String(p.product_name || '').toLowerCase() === String(aiSelectedName).toLowerCase())
        );
        if (found && found.affiliate_link) {
          matchedProduct = {
            product_id: found.product_id,
            product_name: found.product_name,
            affiliate_link: found.affiliate_link
          };
        }
      }

      // 3. Smart Fallback: hanya jika AI tidak memilih produk ber-link valid
      if (!matchedProduct) {
        const topicForMatching = task.campaign_name || parsed.title || parsed.yt_title || '';
        matchedProduct = selectBestProductMatch({
          products: brandProductsList.filter(p => p.affiliate_link && String(p.affiliate_link).trim() !== ''),
          topic: topicForMatching
        });
      }
    }

    if (parsed.social_media_package && typeof parsed.social_media_package === 'object') {
      socialMediaPackage = normalizeSocialMediaPackage(parsed.social_media_package, matchedProduct, {
        defaultCtaTiktok: resolvedDefaultCtaTiktok,
        tiktokCtaMode: resolvedTiktokCtaMode
      });
      if (!socialMediaPackage.title) socialMediaPackage.title = sanitizedYtTitle;
    } else {
      const adapted = buildPlatformAdaptiveCaptions({
        baseCaption: parsed.caption || '',
        hashtags: parsed.hashtags || [],
        matchedProduct,
        defaultCtaTiktok: resolvedDefaultCtaTiktok,
        tiktokCtaMode: resolvedTiktokCtaMode
      });
      socialMediaPackage = {
        title: sanitizedYtTitle,
        ...adapted
      };
    }

    // Preserve social_media_package & V3 recipe lock/finishing inside bridging_config_json
    bridging.social_media_package = socialMediaPackage;
    finalCaption = socialMediaPackage.caption_facebook || socialMediaPackage.caption || finalCaption;
  } catch (socErr) {
    console.warn('[Multiplier Worker] Warning generating adaptive social package:', socErr.message);
  }

  if (parsed.source_recipe_lock && typeof parsed.source_recipe_lock === 'object') {
    bridging.source_recipe_lock = parsed.source_recipe_lock;
  }
  if (Array.isArray(parsed.on_screen_amounts) && parsed.on_screen_amounts.length > 0) {
    bridging.on_screen_amounts = parsed.on_screen_amounts;
  }
  const activeFinishingTpl = String(task.finishing_template || vsoConfig?.finishing_template || 'none').trim().toLowerCase();
  const isMultiplierVoContractOn = (
    task.vo_content_contract === 'on' ||
    vsoConfig?.vo_content_contract === 'on' ||
    aesthetics?.vo_content_contract === 'on' ||
    bridging?.vo_content_contract === 'on' ||
    audio?.vo_content_contract === 'on'
  );
  if (isMultiplierVoContractOn && (parsed.finishing_plan || (activeFinishingTpl !== 'none' && Array.isArray(parsed.on_screen_amounts) && parsed.on_screen_amounts.length > 0))) {
    try {
      const { mergeOnScreenAmountsIntoFinishingPlan } = await import('./finishing-plan-validator.js');
      bridging.finishing_plan = mergeOnScreenAmountsIntoFinishingPlan({
        finishingPlan: parsed.finishing_plan || {},
        onScreenAmounts: parsed.on_screen_amounts || [],
        clipCount: Array.isArray(safeVoiceover) ? safeVoiceover.length : 4
      });
    } catch (fpErr) {
      console.warn('[Multiplier Worker] Warning merging on_screen_amounts into finishing_plan:', fpErr.message);
    }
  }

  const persistedVsoConfig = (() => {
    try {
      const base = JSON.parse(task.vso_config_json || '{}') || {};
      const next = {
        ...base,
        ...(resolvedVso?.resolved_wardrobe_color ? { resolved_wardrobe_color: resolvedVso.resolved_wardrobe_color } : {}),
        ...(resolvedVso?.resolved_wardrobe_prompt ? { resolved_wardrobe_prompt: resolvedVso.resolved_wardrobe_prompt } : {}),
        ...(resolvedVso?.guardrails_face_visibility ? { guardrails_face_visibility: resolvedVso.guardrails_face_visibility } : {}),
        ...(resolvedVso?.faceless_mode ? { faceless_mode: resolvedVso.faceless_mode } : {})
      };
      return next;
    } catch (_) {}
    return null;
  })();

  const multAudioMode = audio?.audio_engine_mode || aesthetics?.audio_engine_mode || 'minimax_tts';
  const multNoVoBed = audio?.no_vo_audio_bed || aesthetics?.no_vo_audio_bed || 'native_sfx_ambience';
  const multPersona = audio?.google_voice_persona || aesthetics?.google_voice_persona || 'Kore';
  const multIsFaceless = (aesthetics?.characterConcept || aesthetics?.character_concept || 'faceless') === 'faceless'
    && aesthetics?.guardrails_face_visibility !== 'allowed';
  const multWithSfx = audio?.enable_native_sfx !== undefined ? Boolean(audio.enable_native_sfx) : true;
  const { isWarmHomeCampaignConfig } = await import('./recipe-visual-styles.js');
  const multIsWarmHome = isWarmHomeCampaignConfig(aesthetics, bridging, audio);
  const multWithAmbience = (multAudioMode === 'no_vo' && multIsWarmHome)
    ? false
    : (audio?.enable_native_ambience !== undefined ? Boolean(audio.enable_native_ambience) : true);
  const multAntiMusic = audio?.anti_music_guardrail !== undefined ? Boolean(audio.anti_music_guardrail) : true;
  const { applyVeoAudioDirectionToPrompt } = await import('./veo-native-audio.js');

  const compiledPrompts = (Array.isArray(parsed.prompts) ? parsed.prompts : []).map((p, idx) => {
    const sbRow = safeVoiceover[idx] || {};
    const promptOpts = {
      audioEngineMode: multAudioMode,
      noVoAudioBed: multNoVoBed,
      narrationText: extractSceneVoText(sbRow, { preferEdited: true }),
      sfxCue: sbRow.ambient_sfx_cue || '',
      persona: multPersona,
      language: audio?.target_language || audio?.targetLanguage || 'id-ID',
      isFaceless: multIsFaceless,
      withSfx: multWithSfx,
      withAmbience: multWithAmbience,
      antiMusic: multAntiMusic
    };
    return {
      ...p,
      ...(p?.i2v_prompt ? { i2v_prompt: applyVeoAudioDirectionToPrompt({ ...promptOpts, basePrompt: p.i2v_prompt }) } : {}),
      ...(p?.t2v_prompt ? { t2v_prompt: applyVeoAudioDirectionToPrompt({ ...promptOpts, basePrompt: p.t2v_prompt }) } : {})
    };
  });

  await updateMultiplierTask(task.id, {
    remake_storyboard_json: JSON.stringify(safeVoiceover),
    original_voiceover: JSON.stringify(voiceover),
    tiktok_safe_voiceover: JSON.stringify(safeVoiceover),
    compliance_status: complianceStatus,
    compliance_score: complianceScore,
    compliance_log_json: complianceLog ? JSON.stringify(complianceLog) : null,
    selected_vo_version: selectedVoVersion,
    ...(multVoQualityScoreJson ? { vo_quality_score_json: multVoQualityScoreJson } : {}),
    vo_quality_status: multVoQualityStatus,
    t2i_i2v_prompts_json: JSON.stringify(compiledPrompts),
    bridging_config_json: JSON.stringify(bridging),
    ...(persistedVsoConfig ? { vso_config_json: JSON.stringify(persistedVsoConfig) } : {}),
    new_caption: finalCaption,
    yt_title: sanitizedYtTitle,
    error_message: auditWarning || null,
    status: nextStatus
  });
}

// Tahap Baru: Generasi Start Frame T2I (Akhir Fase 1)
async function handleT2iGeneration(task, { force = false } = {}) {
  await updateMultiplierTask(task.id, { status: 'generating_t2i', failed_stage: null });
  const db = getDb();
  const bridging = JSON.parse(task.bridging_config_json || '{}');
  const aesthetics = JSON.parse(task.vso_config_json || '{}');
  const prompts = JSON.parse(task.t2i_i2v_prompts_json || '[]');
  const imageModel = getSettingVal('webhook_image_model') || 'nano_banana_2';

  const targetProdId = bridging.targetProductId || task.target_product_id || null;
  let liveProduct = null;
  if (targetProdId) {
    try {
      liveProduct = await db.prepare('SELECT * FROM product_extractions WHERE id = ?').get(targetProdId);
    } catch (err) {
      console.warn(`[Multiplier Worker] T2I Generation live product lookup warning:`, err.message);
    }
  }

  let brandProfile = null;
  if (task.brand_profile_id) {
    try {
      const { getBrandProfile } = await import('./db.js');
      brandProfile = await getBrandProfile(task.brand_profile_id).catch(() => null);
    } catch (_) {}
  }

  const existingT2i = parseJsonSafe(task.t2i_images_json, []);
  const totalCount = prompts.length;
  const t2iPattern = getSettingVal('webhook_t2i_pattern') || 'threading';
  const { laneMode: productRefLaneMode, staggerSec: productRefStaggerSec } = resolveProductRefLaneSettings(getSettingVal);

  if (t2iPattern === 'threading' && productRefLaneMode === 'shared_staggered') {
    const t2iImages = new Array(totalCount).fill(null);
    const staggeredTasks = [];
    const laneKey = buildGlabsImageLaneKey(brandProfile);

    for (let i = 0; i < totalCount; i++) {
      const clip = prompts[i];
      const clipIndex = clip.scene || clip.clip || (i + 1);
      const promptText = clip.t2i_prompt || '';

      const prevImg = Array.isArray(existingT2i) ? existingT2i[i] : null;
      if (!force && typeof prevImg === 'string' && prevImg.trim()) {
        const relPrev = prevImg.startsWith('/') ? prevImg.slice(1) : prevImg;
        const absPrev = path.join(process.cwd(), 'public', relPrev);
        if (fs.existsSync(absPrev) && fs.statSync(absPrev).size > 0) {
          logToMultiplier(`[Multiplier Worker] ✅ Reusing existing start frame for clip ${clipIndex}/${totalCount} of task ${task.id}`);
          t2iImages[i] = prevImg;
          continue;
        }
      }

      if (!promptText) {
        continue;
      }

      const built = buildMultiplierStartFrameRequest({
        task,
        clipIndex,
        prompt: promptText,
        product: liveProduct,
        bridging,
        aesthetics,
        imageModel,
        webhookOverride: brandProfile
      });

      staggeredTasks.push({
        arrayIndex: i,
        clipIndex,
        built,
        laneKey,
        providerRequest: built.providerRequest
      });
    }

    if (staggeredTasks.length > 0) {
      logToMultiplier(`[Multiplier Worker] Running ${staggeredTasks.length} T2I start frames for task ${task.id} in shared_staggered mode (stagger=${productRefStaggerSec}s)`);
      await runStaggeredT2iBatch({
        tasks: staggeredTasks,
        staggerSec: productRefStaggerSec,
        pollIntervalMs: 2000,
        maxAttempts: 60,
        onSubmitted: async ({ task: stTask, taskId: glabsTaskId }) => {
          logToMultiplier(
            `[Multiplier Worker] [SharedStaggered] Submitted clip ${stTask.clipIndex}/${totalCount} of task ${task.id} (glabs_task=${glabsTaskId})` +
            (stTask.built.isBridgeClip ? ` [BRIDGE ref=${stTask.built.audit.referenceSourceField || 'none'} sha=${(stTask.built.audit.referenceSha256 || '').slice(0, 12)}]` : ' [NON-BRIDGE sanitized]')
          );
        },
        onCompleted: async ({ task: stTask, taskId: glabsTaskId, files }) => {
          let imageFile = files.find(f => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg')) || files[0];
          if (imageFile && (imageFile.startsWith('http://') || imageFile.startsWith('https://'))) {
            imageFile = imageFile.split('/').pop();
          }
          if (!imageFile) {
            logToMultiplier(`[Multiplier Worker] ⚠️ T2I clip ${stTask.clipIndex}/${totalCount} completed without image files (glabs_task=${glabsTaskId})`);
            return;
          }
          try {
            const t2iImageUrl = getFileUrl(imageFile);
            const targetDir = path.join(process.cwd(), 'public', 'uploads', 'start_frames');
            if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
            const localFilename = `generated_start_frame_${task.id}_clip${stTask.clipIndex}_${Date.now()}.png`;
            const localPath = path.join(targetDir, localFilename);
            const response = await fetch(t2iImageUrl);
            if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
            const arrayBuffer = await response.arrayBuffer();
            fs.writeFileSync(localPath, Buffer.from(arrayBuffer));
            t2iImages[stTask.arrayIndex] = `/uploads/start_frames/${localFilename}`;
          } catch (err) {
            logToMultiplier(`[Multiplier Worker] ⚠️ Gagal unduh/simpan T2I clip ${stTask.clipIndex}/${totalCount} untuk task ${task.id} (glabs_task=${glabsTaskId}): ${err.message}`);
            console.error(`[Multiplier Worker] Local save failed for clip ${stTask.clipIndex}:`, err.message);
          }
        },
        onFailed: async ({ task: stTask, taskId: glabsTaskId, error }) => {
          logToMultiplier(`[Multiplier Worker] ⚠️ T2I clip ${stTask.clipIndex}/${totalCount} gagal untuk task ${task.id} (glabs_task=${glabsTaskId || 'none'}): ${error}`);
        }
      });
    }

    const isAutopilot = aesthetics.execution_mode === 'full_autopilot' || aesthetics.approval_mode === 'auto';
    await updateMultiplierTask(task.id, {
      t2i_images_json: JSON.stringify(t2iImages),
      status: isAutopilot ? 'generating_audio' : 'waiting_approval'
    });
    return;
  }

  const t2iImages = [];

  for (let i = 0; i < totalCount; i++) {
    const clip = prompts[i];
    const clipIndex = clip.scene || clip.clip || (i + 1);
    const promptText = clip.t2i_prompt || '';

    const prevImg = Array.isArray(existingT2i) ? existingT2i[i] : null;
    if (!force && typeof prevImg === 'string' && prevImg.trim()) {
      const relPrev = prevImg.startsWith('/') ? prevImg.slice(1) : prevImg;
      const absPrev = path.join(process.cwd(), 'public', relPrev);
      if (fs.existsSync(absPrev) && fs.statSync(absPrev).size > 0) {
        logToMultiplier(`[Multiplier Worker] ✅ Reusing existing start frame for clip ${clipIndex}/${totalCount} of task ${task.id}`);
        t2iImages.push(prevImg);
        continue;
      }
    }

    if (!promptText) {
      t2iImages.push(null);
      continue;
    }

    const built = buildMultiplierStartFrameRequest({
      task,
      clipIndex,
      prompt: promptText,
      product: liveProduct,
      bridging,
      aesthetics,
      imageModel,
      webhookOverride: brandProfile
    });

    logToMultiplier(
      `[Multiplier Worker] Generating T2I start frame for clip ${clipIndex}/${totalCount} of task ${task.id}` +
      (built.isBridgeClip ? ` [BRIDGE ref=${built.audit.referenceSourceField || 'none'} sha=${(built.audit.referenceSha256 || '').slice(0, 12)}]` : ' [NON-BRIDGE sanitized]')
    );

    const t2iResult = await generateImage(built.providerRequest);

    if (!t2iResult?.task_id) {
      logToMultiplier(`[Multiplier Worker] Clip ${clipIndex} failed to submit`);
      t2iImages.push(null);
      continue;
    }

    let t2iImageUrl = null;
    const maxAttempts = 60; // 60 * 2 detik = 120 detik max (T2I dengan image reference sering butuh >50s)
    let lastStatus = 'pending';
    let lastErrorDetail = '';
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      let t2iStatusResult = null;
      try {
        t2iStatusResult = await getTaskStatus(t2iResult.task_id);
      } catch (pollErr) {
        lastStatus = 'poll_error';
        lastErrorDetail = pollErr.message;
        continue;
      }
      lastStatus = t2iStatusResult?.status ? String(t2iStatusResult.status).toLowerCase() : 'unknown';
      if (lastStatus === 'completed' || lastStatus === 'succeeded') {
        const files = t2iStatusResult.results || t2iStatusResult.files || [];
        let imageFile = files.find(f => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg')) || files[0];
        if (imageFile && (imageFile.startsWith('http://') || imageFile.startsWith('https://'))) {
          imageFile = imageFile.split('/').pop();
        }
        if (imageFile) {
          t2iImageUrl = getFileUrl(imageFile);
        } else {
          lastErrorDetail = 'completed without image files';
        }
        break;
      } else if (lastStatus === 'failed') {
        lastErrorDetail = t2iStatusResult?.error || t2iStatusResult?.message || t2iStatusResult?.detail || 'provider returned failed';
        break;
      }
    }

    if (t2iImageUrl) {
      try {
        const targetDir = path.join(process.cwd(), 'public', 'uploads', 'start_frames');
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
        const localFilename = `generated_start_frame_${task.id}_clip${clipIndex}_${Date.now()}.png`;
        const localPath = path.join(targetDir, localFilename);
        
        const response = await fetch(t2iImageUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
        const arrayBuffer = await response.arrayBuffer();
        fs.writeFileSync(localPath, Buffer.from(arrayBuffer));
        
        t2iImages.push(`/uploads/start_frames/${localFilename}`);
      } catch (err) {
        logToMultiplier(`[Multiplier Worker] ⚠️ Gagal unduh/simpan T2I clip ${clipIndex}/${totalCount} untuk task ${task.id} (glabs_task=${t2iResult.task_id}): ${err.message}`);
        console.error(`[Multiplier Worker] Local save failed for clip ${clipIndex}:`, err.message);
        t2iImages.push(null);
      }
    } else {
      const reason = lastStatus === 'failed'
        ? `G-Labs failed (${lastErrorDetail})`
        : (lastErrorDetail || `Polling timeout after ${maxAttempts * 2}s (lastStatus=${lastStatus})`);
      logToMultiplier(`[Multiplier Worker] ⚠️ T2I clip ${clipIndex}/${totalCount} gagal untuk task ${task.id} (glabs_task=${t2iResult.task_id}): ${reason}`);
      t2iImages.push(null);
    }

    // Safety Delay (5 seconds) to avoid G-Labs rate limit
    if (i < totalCount - 1) {
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  const isAutopilot = aesthetics.execution_mode === 'full_autopilot' || aesthetics.approval_mode === 'auto';
  await updateMultiplierTask(task.id, {
    t2i_images_json: JSON.stringify(t2iImages),
    status: isAutopilot ? 'generating_audio' : 'waiting_approval'
  });
}

// -------------------------------------------------------------
// STAGE 3: TTS Audio Generation and Merging
// -------------------------------------------------------------
async function handleAudioGeneration(task) {
  await updateMultiplierTask(task.id, { status: 'generating_audio' });

  const audioConfig = JSON.parse(task.audio_config_json || '{}');
  const vsoConfig = JSON.parse(task.vso_config_json || '{}');
  const audioMode = audioConfig.audio_engine_mode || vsoConfig.audio_engine_mode || 'minimax_tts';
  const isNoVo = audioMode === 'no_vo';
  const isNativeVeo = audioMode === 'native_veo';

  if (isNoVo || isNativeVeo || audioConfig.enableTts === 0 || audioConfig.enable_tts === false) {
    logToMultiplier(`[Multiplier Worker] ${isNoVo ? '🔇 Mode No-VO' : '🔊 Mode Native Veo / TTS Nonaktif'} untuk Task ${task.id}. Melewati TTS eksternal.`);
    delete audioConfig.combined_audio_path;
    audioConfig.tts_skipped_reason = isNoVo ? 'no_vo' : (isNativeVeo ? 'native_veo' : 'tts_disabled');
    const hasGlabs = audioConfig.enableGlabs === 1 || audioConfig.enableGlabs === true || audioConfig.enable_glabs === true || audioConfig.enable_glabs === 1 || (audioConfig.enableGlabs === undefined && audioConfig.enable_glabs === undefined);
    const nextStatus = (hasGlabs !== false) ? 'generating_visuals' : 'completed';
    await updateMultiplierTask(task.id, {
      audio_config_json: JSON.stringify(audioConfig),
      status: nextStatus
    });
    return;
  }

  const storyboard = JSON.parse(task.remake_storyboard_json || '[]');

  // V0-2: Filter klaim medis/herbal pada narration_transcript tepat sebelum TTS
  try {
    const prodSnap = JSON.parse(task.product_snapshot_json || '{}');
    const bridgingCfg = JSON.parse(task.bridging_config_json || '{}');
    const { resolveIsClaimRestrictedTarget, findVoClaimViolations } = await import('./tiktok-compliance-service.js');
    const isHerbalTarget = resolveIsClaimRestrictedTarget({
      category: prodSnap?.category || bridgingCfg?.category || '',
      tags: prodSnap?.tags || '',
      productName: prodSnap?.product_name || bridgingCfg?.manualProductName || '',
      niche: bridgingCfg?.niche || task.campaign_name || '',
      knowledgeDomain: bridgingCfg?.knowledge_domain || bridgingCfg?.niche || '',
      presetNiche: bridgingCfg?.preset_niche || '',
      brandName: task.account_name || ''
    });
    if (isHerbalTarget) {
      const voTextAll = storyboard.map(c => {
        const nar = extractSceneVoText(c, { preferEdited: true });
        const segs = Array.isArray(c.voice_segments) ? c.voice_segments.map(s => s?.text || '').join(' ') : '';
        return `${nar}\n${segs}`;
      }).join('\n');
      const hits = findVoClaimViolations(voTextAll, { strict: true });
      if (hits.length > 0) {
        const msg = `Diblokir sebelum TTS: ditemukan klaim medis/herbal (${hits.join(', ')}).`;
        logToMultiplier(`[Multiplier Worker] 🚨 ${msg}`);
        await updateMultiplierTask(task.id, {
          status: 'waiting_approval',
          error_message: msg
        });
        return;
      }
    }
  } catch (claimErr) {
    console.warn('[Multiplier Worker] Pre-TTS claim check warning:', claimErr.message);
  }

  const batchId = `multiplier_tts_${task.id}`;
  const provider = audioConfig.voiceProvider || audioConfig.voice_provider || 'minimax';
  const persona = audioConfig.voicePersona || audioConfig.voice_persona || 'Indonesian_SweetGirl';
  const modelQuality = audioConfig.ttsModelQuality || audioConfig.tts_model_quality || 'speech-2.8-turbo';
  const voiceSpeed = audioConfig.voiceSpeed || audioConfig.voice_speed || 1.0;
  const voiceVolume = audioConfig.voiceVolume || audioConfig.voice_volume || 1.0;

  const existingBatch = await getTtsBatchWithClips(batchId);
  const existingClipByIndex = new Map(
    (existingBatch?.clips || []).map((cl) => [Number(cl.clip_index), cl])
  );
  const sameVoiceConfig = Boolean(
    existingBatch &&
    existingBatch.provider_active === provider &&
    existingBatch.voice_persona === persona &&
    (existingBatch.tts_model_quality || 'speech-2.8-turbo') === modelQuality &&
    Number(existingBatch.config_speed ?? 1) === Number(voiceSpeed) &&
    Number(existingBatch.config_volume ?? 1) === Number(voiceVolume)
  );

  logToMultiplier(`[Multiplier Worker] Upserting TTS batch ${batchId}`);
  await createTtsBatch({
    id: batchId,
    source_type: 'multiplier',
    source_ref_id: task.id,
    provider_active: provider,
    voice_persona: persona,
    config_speed: voiceSpeed,
    config_volume: voiceVolume,
    tts_model_quality: modelQuality
  });

  const tempDir = path.join(process.cwd(), 'public', 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const clipsAudioPaths = [];

  for (let c = 0; c < storyboard.length; c++) {
    const rawText = extractSceneVoText(storyboard[c], { preferEdited: true });
    const text = prepareTtsSpeechText(rawText, { provider, modelQuality });
    if (!String(text || '').trim()) {
      throw new Error(`Naskah voiceover adegan ${c + 1} dari ${storyboard.length} kosong. Silakan isi VO adegan tersebut, klik Simpan, lalu Retry TTS.`);
    }
    const ext = provider === 'minimax' ? 'mp3' : 'wav';
    const clipId = `clip_${task.id}_${c}`;
    const outputClipName = `tts_clip_mult_${task.id}_${c}.${ext}`;
    const localClipPath = path.join(tempDir, outputClipName);
    const cleanSourceText = stripTtsMarkupTags(rawText);
    const prevClip = existingClipByIndex.get(c);
    const canReuseExistingClip = Boolean(
      sameVoiceConfig &&
      prevClip?.status === 'completed' &&
      prevClip?.source_text === cleanSourceText &&
      fs.existsSync(localClipPath) &&
      fs.statSync(localClipPath).size > 0
    );

    if (canReuseExistingClip) {
      logToMultiplier(`[Multiplier Worker] Reusing existing TTS clip ${c + 1}/${storyboard.length}`);
      clipsAudioPaths.push(localClipPath);
      continue;
    }

    await createTtsClip({
      id: clipId,
      batch_id: batchId,
      clip_index: c,
      source_text: cleanSourceText,
      audio_path: `/temp/${outputClipName}`,
      status: 'pending'
    });

    logToMultiplier(`[Multiplier Worker] Rendering TTS clip ${c + 1}/${storyboard.length}`);
    if (provider === 'minimax') {
      await generateMinimaxVO(text, persona, localClipPath, {
        speed: voiceSpeed,
        volume: voiceVolume,
        model: modelQuality,
        language: audioConfig.targetLanguage || audioConfig.target_language || 'id-ID'
      });
    } else {
      const { generateGeminiExact8sAudio } = await import('./gemini-8s-tts.js');
      await generateGeminiExact8sAudio(text, persona, localClipPath);
    }

    await updateTtsClip(clipId, { status: 'completed' });
    clipsAudioPaths.push(localClipPath);
  }

  // Combine clips using FFmpeg (dengan aresample=44100 + stereo MP3 agar kompatibel FFmpeg 8.x)
  const combinedAudioName = `tts_multiplier_combined_${task.id}.mp3`;
  const absoluteCombinedPath = path.join(tempDir, combinedAudioName);

  logToMultiplier(`[Multiplier Worker] Concatenating TTS audio clips...`);
  concatAudioClipsToFile(clipsAudioPaths, absoluteCombinedPath);

  audioConfig.combined_audio_path = `/temp/${combinedAudioName}`;
  const hasGlabs = audioConfig.enableGlabs === 1 || audioConfig.enableGlabs === true || audioConfig.enable_glabs === true || audioConfig.enable_glabs === 1 || (audioConfig.enableGlabs === undefined && audioConfig.enable_glabs === undefined);
  const nextStatus = (hasGlabs !== false) ? 'generating_visuals' : 'completed';
  await updateMultiplierTask(task.id, {
    audio_config_json: JSON.stringify(audioConfig),
    status: nextStatus
  });
}

async function handleVisualGeneration(task) {
  const db = getDb();
  const bridging = JSON.parse(task.bridging_config_json || '{}');
  const aesthetics = JSON.parse(task.vso_config_json || '{}');
  const audioConfig = JSON.parse(task.audio_config_json || '{}');
  const prompts = JSON.parse(task.t2i_i2v_prompts_json || '[]');

  const enableGlabs = audioConfig.enableGlabs === 1 || audioConfig.enableGlabs === true || audioConfig.enable_glabs === true || audioConfig.enable_glabs === 1 || (audioConfig.enableGlabs === undefined && audioConfig.enable_glabs === undefined);
  if (!enableGlabs) {
    logToMultiplier(`[Multiplier Worker] G-Labs visual generation is disabled. Skipping visuals stage.`);
    await updateMultiplierTask(task.id, { status: 'completed' });
    return;
  }

  const videoModel = aesthetics.videoModel || aesthetics.video_model || getSettingVal('webhook_video_model') || 'veo_31_lite';
  const aspect_ratio = aesthetics.aspectRatio || aesthetics.aspect_ratio || '9:16';
  
  const { visualMode, isBridgingActive, bridgeAtClip, plan } = resolveNormalizedBridging(bridging, aesthetics);

  // Determine if we need to submit or re-verify G-Labs tasks
  let needsSubmission = !task.glabs_task_ids;
  if (task.glabs_task_ids) {
    try {
      const ids = JSON.parse(task.glabs_task_ids);
      if (!Array.isArray(ids) || ids.length < prompts.length) {
        needsSubmission = true;
      } else {
        const failedCount = await db.prepare("SELECT count(*) as count FROM glabs_tasks WHERE task_id IN (" + ids.map(() => '?').join(',') + ") AND status = 'failed'").get(...ids);
        if (failedCount && failedCount.count > 0) {
          needsSubmission = true;
        }
      }
    } catch (_) {
      needsSubmission = true;
    }
  }

  // Case A: Submit visual tasks
  if (needsSubmission) {
    logToMultiplier(`[Multiplier Worker] Submitting/re-verifying video tasks to G-Labs for task ${task.id}`);
    
    let t2iImages = [];
    try {
      t2iImages = JSON.parse(task.t2i_images_json || '[]');
    } catch (_) {}

    const clipDuration = Number(aesthetics.clipDuration) || 4;

    const existingTaskIds = [];
    try {
      if (task.glabs_task_ids) {
        existingTaskIds.push(...JSON.parse(task.glabs_task_ids));
      }
    } catch (_) {}

    const submittedTaskIds = [];

    let brandProfile = null;
    if (task.brand_profile_id) {
      const { getBrandProfile } = await import('./db.js');
      brandProfile = await getBrandProfile(task.brand_profile_id).catch(() => null);
    }

    for (let c = 1; c <= prompts.length; c++) {
      const promptObj = prompts[c - 1] || {};
      const isIntroStart = plan.isProductClip(c) && plan.segmentOf(c)?.index === 0 && plan.isSegmentStart(c);
      const startFramePath = t2iImages[c - 1] || (isIntroStart ? bridging.generatedStartFrameUrl : null);
      const hasStartFrame = Boolean(startFramePath);
      const expectedPrompt = hasStartFrame
        ? (promptObj.i2v_prompt || promptObj.prompt || promptObj.t2v_prompt || '')
        : (promptObj.t2v_prompt || promptObj.prompt || promptObj.i2v_prompt || promptObj.t2i_prompt || '');
      
      const existingTaskId = existingTaskIds[c - 1];
      let reuseCompletedTask = false;

      if (existingTaskId) {
        let existingTask = await db.prepare('SELECT * FROM glabs_tasks WHERE task_id = ?').get(existingTaskId);
        if (existingTask) {
          if (existingTask.status === 'processing') {
            try {
              const taskResult = await getTaskStatus(existingTaskId);
              const taskStatus = (taskResult?.status || '').toLowerCase();
              if (taskStatus === 'completed') {
                const files = taskResult.results || taskResult.files || [];
                let videoFile = files.find(f => f.endsWith('.mp4')) || files[0];
                if (videoFile && (videoFile.startsWith('http://') || videoFile.startsWith('https://'))) {
                  videoFile = videoFile.split('/').pop();
                }
                if (videoFile) {
                  const completedUrl = getFileUrl(videoFile, existingTaskId);
                  await updateGlabsTaskStatus(existingTaskId, 'completed', completedUrl);
                  existingTask = await db.prepare('SELECT * FROM glabs_tasks WHERE task_id = ?').get(existingTaskId);
                }
              } else if (taskStatus === 'failed') {
                await updateGlabsTaskStatus(existingTaskId, 'failed');
                existingTask = await db.prepare('SELECT * FROM glabs_tasks WHERE task_id = ?').get(existingTaskId);
              }
            } catch (err) {
              console.warn(`[Multiplier Worker] Failed to poll G-Labs status:`, err.message);
            }
          }

          // Per-clip recovery: jika klip sudah selesai dan ada video_url, REUSE tanpa generate ulang
          if (existingTask.status === 'completed' && existingTask.video_url) {
            logToMultiplier(`[Multiplier Worker] ✅ Reusing completed video for clip ${c}: ${existingTaskId}`);
            submittedTaskIds.push(existingTaskId);
            reuseCompletedTask = true;
          }
        }
      }

      if (reuseCompletedTask) {
        await updateMultiplierTask(task.id, {
          glabs_task_ids: JSON.stringify(submittedTaskIds)
        });
        continue;
      }

      const audioMode = audioConfig.audio_engine_mode || aesthetics.audio_engine_mode || 'minimax_tts';
      const isNoVo = audioMode === 'no_vo';
      const isNativeVeo = audioMode === 'native_veo';
      const noVoAudioBed = audioConfig.no_vo_audio_bed || aesthetics.no_vo_audio_bed || 'native_sfx_ambience';
      const wantVeoAudio = isNativeVeo || (isNoVo && ['native_sfx_ambience', 'native_sfx_plus_bgm'].includes(noVoAudioBed));
      let finalPrompt = expectedPrompt;
      if (isNoVo && wantVeoAudio) {
        let storyboard = [];
        try {
          storyboard = JSON.parse(task.remake_storyboard_json || '[]');
        } catch (_) {}
        const sfxCue = storyboard[c - 1]?.ambient_sfx_cue || '';
        const { isWarmHomeCampaignConfig } = await import('./recipe-visual-styles.js');
        const isWarmHomeRecipe = isWarmHomeCampaignConfig(aesthetics, bridging, audioConfig);
        const { compileVeoAmbientOnlyPrompt } = await import('./veo-native-audio.js');
        finalPrompt = compileVeoAmbientOnlyPrompt({
          basePrompt: expectedPrompt,
          sfxCue,
          withSfx: audioConfig.enable_native_sfx !== undefined ? Boolean(audioConfig.enable_native_sfx) : true,
          withAmbience: isWarmHomeRecipe ? false : (audioConfig.enable_native_ambience !== undefined ? Boolean(audioConfig.enable_native_ambience) : true),
          antiMusic: audioConfig.anti_music_guardrail !== undefined ? Boolean(audioConfig.anti_music_guardrail) : true
        });
      } else if (isNativeVeo) {
        let storyboard = [];
        try {
          storyboard = JSON.parse(task.remake_storyboard_json || '[]');
        } catch (_) {}
        const clipNarration = extractSceneVoText(storyboard[c - 1], { preferEdited: true });
        if (clipNarration) {
          const { compileVeoNativeAudioPrompt } = await import('./veo-native-audio.js');
          const isFacelessAudio = (aesthetics.characterConcept || aesthetics.character_concept || 'faceless') === 'faceless'
            && aesthetics.guardrails_face_visibility !== 'allowed';
          finalPrompt = compileVeoNativeAudioPrompt({
            basePrompt: expectedPrompt,
            narrationText: clipNarration,
            persona: audioConfig.google_voice_persona || aesthetics.google_voice_persona || 'Kore',
            language: audioConfig.target_language || audioConfig.targetLanguage || 'id-ID',
            isFaceless: isFacelessAudio,
            withSfx: audioConfig.enable_native_sfx !== undefined ? Boolean(audioConfig.enable_native_sfx) : true,
            withAmbience: audioConfig.enable_native_ambience !== undefined ? Boolean(audioConfig.enable_native_ambience) : true,
            antiMusic: audioConfig.anti_music_guardrail !== undefined ? Boolean(audioConfig.anti_music_guardrail) : true
          });
        }
      }

      const is3dClipI2v = /\b3d\s*(?:bio-cellular|biomedical|cellular|cgi|simulation)\b/i.test(finalPrompt);
      const hasHumanOrHandsI2vCue = /\b(?:hands?|forearms?|sleeves?|wearing|shirt|gamis|tunic|\(Anchor:)\b/i.test(finalPrompt)
        && !/\b(?:unattended standalone still-life|nobody in scene|zero hands)\b/i.test(finalPrompt);
      const isFacelessI2v = (aesthetics.characterConcept || aesthetics.character_concept || 'faceless') === 'faceless'
        && aesthetics.guardrails_face_visibility !== 'allowed'
        && hasHumanOrHandsI2vCue;
      if (isFacelessI2v && !is3dClipI2v) {
        finalPrompt = finalPrompt
          .replace(/\bin a cheerful toast\b/gi, 'over the tabletop')
          .replace(/\btoward camera in toast\b/gi, 'gently over the tabletop');
        if (!/\(Camera Lock:/i.test(finalPrompt)) {
          finalPrompt = `${finalPrompt} (Camera Lock: steady chest-down tabletop framing cropped below collarbones, downward camera angle focused on hands and objects throughout motion)`;
        }
      }

      logToMultiplier(`[Multiplier Worker] 🎬 Submitting ${hasStartFrame ? 'I2V (Start Frame)' : 'T2V'} video task for clip ${c}/${prompts.length}${isNoVo ? ` (🔇 No-VO: ${noVoAudioBed})` : (isNativeVeo ? ' (🔊 Native Veo Audio)' : '')}...`);
      const videoResult = await generateVideo({
        prompt: finalPrompt,
        model: videoModel,
        aspect_ratio,
        mode: hasStartFrame ? 'start_image' : 'text_to_video',
        reference_images: hasStartFrame ? [startFramePath] : undefined,
        video_length: clipDuration,
        duration: clipDuration,
        noSoundOverride: wantVeoAudio,
        webhookOverride: brandProfile
      });

      if (!videoResult?.task_id) {
        throw new Error(`G-Labs video generation failed to submit for clip ${c}`);
      }

      const finalVideoTaskId = videoResult.task_id;
      submittedTaskIds.push(finalVideoTaskId);

      // Simpan ke glabs_tasks dengan object format yang aman dari type error bigint
      await insertGlabsTask({
        task_id: finalVideoTaskId,
        campaign_id: task.batch_id || task.id,
        item_id: null,
        clip_index: c - 1,
        prompt: finalPrompt,
        status: 'processing'
      });

      // Progressive update task IDs agar jika ada gangguan, progres tidak hilang
      await updateMultiplierTask(task.id, {
        glabs_task_ids: JSON.stringify(submittedTaskIds)
      });

      // Micro-pacing pacing delay: jeda 10s antar pengiriman klip baru (selaras Pillar Campaign)
      if (c < prompts.length) {
        logToMultiplier(`[Multiplier Worker] ⏳ Micro-pacing delay: menunggu 10 detik sebelum klip ${c + 1}...`);
        await new Promise(resolve => setTimeout(resolve, 10000));
      }
    }

    await updateMultiplierTask(task.id, {
      glabs_task_ids: JSON.stringify(submittedTaskIds)
    });
  } 
  // Case B: Poll G-Labs task IDs (all submitted and not failed)
  else {
    const taskIds = JSON.parse(task.glabs_task_ids);
    logToMultiplier(`[Multiplier Worker] Polling G-Labs visual task IDs for task ${task.id}:`, taskIds);

    const completedUrls = [];
    let allCompleted = true;
    let anyFailed = false;

    for (let i = 0; i < taskIds.length; i++) {
      const taskId = taskIds[i];
      const cached = await db.prepare('SELECT status, video_url FROM glabs_tasks WHERE task_id = ?').get(taskId);
      if (cached && cached.status === 'completed' && cached.video_url) {
        completedUrls[i] = cached.video_url;
        continue;
      }

      const taskResult = await getTaskStatus(taskId);
      const status = (taskResult?.status || '').toLowerCase();

      if (status === 'completed') {
        const files = taskResult.results || taskResult.files || [];
        let videoFile = files.find(f => f.endsWith('.mp4')) || files[0];
        if (videoFile && (videoFile.startsWith('http://') || videoFile.startsWith('https://'))) {
          videoFile = videoFile.split('/').pop();
        }
        if (videoFile) {
          const completedUrl = getFileUrl(videoFile, taskId);
          completedUrls[i] = completedUrl;
          await updateGlabsTaskStatus(taskId, 'completed', completedUrl);
        } else {
          allCompleted = false;
        }
      } else if (status === 'failed') {
        anyFailed = true;
        await updateGlabsTaskStatus(taskId, 'failed');
      } else {
        allCompleted = false;
      }
    }

    if (anyFailed) {
      throw new Error("One or more G-Labs video generation tasks failed.");
    }

    if (allCompleted && completedUrls.filter(Boolean).length === taskIds.length) {
      logToMultiplier(`[Multiplier Worker] All visual generation completed!`);

      // Download visual clips locally for FFmpeg processing
      const localPaths = [];
      const tempDir = path.join(process.cwd(), 'public', 'temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const { inspectDownloadedVideoFrameHealth } = await import('./glabs-poll-guard.js');
      for (let i = 0; i < completedUrls.length; i++) {
        const url = completedUrls[i];
        const filename = `mult_clip_${task.id}_${i}.mp4`;
        const localPath = path.join(tempDir, filename);
        if (!fs.existsSync(localPath) || fs.statSync(localPath).size === 0) {
          logToMultiplier(`[Multiplier Worker] Downloading visual clip ${i + 1} from ${url}`);
          const res = await fetch(url);
          if (!res.ok) {
            throw new Error(`Failed to download visual clip ${i + 1} from ${url}: ${res.statusText}`);
          }
          const buffer = Buffer.from(await res.arrayBuffer());
          fs.writeFileSync(localPath, buffer);
          const frameHealth = await inspectDownloadedVideoFrameHealth(localPath);
          if (!frameHealth.ok) {
            try { fs.unlinkSync(localPath); } catch (_) {}
            if (taskIds[i]) {
              await updateGlabsTaskStatus(taskIds[i], 'failed').catch(() => {});
            }
            throw new Error(`Black/blank video detected from G-Labs for clip ${i + 1} (avgYavg=${frameHealth.avgYavg})`);
          }
        }
        localPaths.push(localPath);
      }

      const hasFfmpeg = audioConfig.enableFfmpeg === 1 || audioConfig.enableFfmpeg === true || audioConfig.enable_ffmpeg === true;
      const muxAudioMode = audioConfig.audio_engine_mode || aesthetics.audio_engine_mode || 'minimax_tts';
      const isTtsOptionalMux = muxAudioMode === 'no_vo' || muxAudioMode === 'native_veo';

      if (hasFfmpeg && !isTtsOptionalMux && !audioConfig.combined_audio_path) {
        const recoveredCandidate = [`tts_multiplier_combined_${task.id}.mp3`, `tts_multiplier_combined_${task.id}.wav`]
          .find((fname) => {
            const fp = path.join(tempDir, fname);
            return fs.existsSync(fp) && fs.statSync(fp).size > 0;
          });
        if (recoveredCandidate) {
          audioConfig.combined_audio_path = `/temp/${recoveredCandidate}`;
          await updateMultiplierTask(task.id, {
            audio_config_json: JSON.stringify(audioConfig)
          });
          logToMultiplier(`[Multiplier Worker] Recovered missing combined_audio_path from disk for task ${task.id}: ${audioConfig.combined_audio_path}`);
        }
      }

      if (hasFfmpeg && (audioConfig.combined_audio_path || isTtsOptionalMux)) {
        // Alihkan task ke stage ffmpeg_muxing agar dieksekusi oleh handleFFmpegMuxing & processTtsStudioMuxing
        await updateMultiplierTask(task.id, { 
          status: 'ffmpeg_muxing'
        });
      } else {
        // Fallback hanya dijalankan jika audio TTS memang dinonaktifkan
        const { getCloudMasterFileName } = await import('./cloud-naming-helper.js');
        const combinedVideoName = getCloudMasterFileName(task.id, 'mp4');
        const outputPath = path.join(tempDir, combinedVideoName);
        
        const { execSync } = await import('child_process');
        const listFilePath = path.join(tempDir, `mult_list_${task.id}.txt`);
        const listContent = localPaths.map(p => `file '${p}'`).join('\n');
        fs.writeFileSync(listFilePath, listContent);
        
        logToMultiplier(`[Multiplier Worker] Merging video clips without voiceover (fallback)...`);
        execSync(`ffmpeg -y -f concat -safe 0 -i "${listFilePath}" -c copy "${outputPath}"`);
        
        await updateMultiplierTask(task.id, {
          ffmpeg_output_path: `/temp/${combinedVideoName}`,
          status: 'uploading_assets'
        });

        await uploadCompletedTaskToNextcloud(task.id, outputPath);

        await updateMultiplierTask(task.id, {
          status: 'completed'
        });
      }
    }
  }
}

// -------------------------------------------------------------
// STAGE 5: FFmpeg Muxing & Smart Sync Engine
// -------------------------------------------------------------
async function handleFFmpegMuxing(task) {
  await updateMultiplierTask(task.id, { status: 'ffmpeg_muxing' });

  const db = getDb();
  const audioConfig = JSON.parse(task.audio_config_json || '{}');
  const bridging = JSON.parse(task.bridging_config_json || '{}');
  const aesthetics = JSON.parse(task.vso_config_json || '{}');

  const { processTtsStudioMuxing } = await import('./video-studio-processor.js');

  const tempDir = path.join(process.cwd(), 'public', 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  // Local downloaded visual clips were saved previously, let's find them or download if missing
  const localPaths = [];
  const prompts = JSON.parse(task.t2i_i2v_prompts_json || '[]');
  const taskIds = JSON.parse(task.glabs_task_ids || '[]');

  for (let i = 0; i < prompts.length; i++) {
    const filename = `mult_clip_${task.id}_${i}.mp4`;
    const localPath = path.join(tempDir, filename);

    if (!fs.existsSync(localPath) || fs.statSync(localPath).size === 0) {
      const taskId = taskIds[i];
      let downloadUrl = null;
      if (taskId) {
        const glabsTask = await db.prepare('SELECT video_url FROM glabs_tasks WHERE task_id = ?').get(taskId);
        downloadUrl = glabsTask?.video_url;
      }
      if (downloadUrl) {
        logToMultiplier(`[Multiplier Worker] Downloading visual clip ${i + 1} for FFmpeg muxing from ${downloadUrl}`);
        const res = await fetch(downloadUrl);
        if (!res.ok) {
          throw new Error(`Failed to download visual clip ${i + 1} from ${downloadUrl}: ${res.statusText}`);
        }
        const buffer = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(localPath, buffer);
      } else {
        throw new Error(`Visual clip file ${filename} not found and no video_url available in glabs_tasks.`);
      }
    }
    localPaths.push(localPath);
  }

  const { getCloudMasterFileName } = await import('./cloud-naming-helper.js');
  const finalOutputName = getCloudMasterFileName(task.id, 'mp4');
  const finalOutputPath = path.join(tempDir, finalOutputName);

  logToMultiplier(`[Multiplier Worker] Running FFmpeg Smart Sync Studio Muxing...`);
  const { bridgeAtClip: resolvedMuxBridgeClip } = resolveNormalizedBridging(bridging, aesthetics);
  const { resolvePreRenderFinishingMeta } = await import('./tiktok-compliance-service.js');
  const finishingMeta = await resolvePreRenderFinishingMeta({ db, task });

  const { acquireProductionSlot } = await import('./render-slot.js');
  const _slot = await acquireProductionSlot({
    env: process.env.PG_SEARCH_PATH?.split(',')[0]?.trim() || 'staging',
    jobRef: `multiplier_${task.id}`,
    type: 're_multiplier'
  });
  try {
    let sb = [];
    try { sb = JSON.parse(task.remake_storyboard_json || '[]'); } catch (_) {}
    const onScreenTexts = Array.isArray(sb) ? sb.map(s => s?.on_screen_text || '') : null;
    const voiceoverTexts = Array.isArray(sb) ? sb.map(s => extractSceneVoText(s, { preferEdited: true })) : null;
    const { isWarmHomeCampaignConfig } = await import('./recipe-visual-styles.js');
    const muxAudioEngine = audioConfig.audio_engine_mode || aesthetics.audio_engine_mode || 'minimax_tts';
    const isWarmHomeNoVo = muxAudioEngine === 'no_vo' && isWarmHomeCampaignConfig(aesthetics, bridging, audioConfig);
    const effectiveLoudnessTarget = isWarmHomeNoVo && audioConfig.loudness_target === undefined && aesthetics.loudness_target === undefined
      ? -21
      : finishingMeta.loudnessTarget;
    await processTtsStudioMuxing({
      id: task.id,
      videoPath: JSON.stringify(localPaths),
      batchId: `multiplier_tts_${task.id}`,
      syncOption: audioConfig.ffmpegSyncOption || audioConfig.ffmpeg_sync_option || 'smart_sync',
      bgmPath: audioConfig.ffmpegBgmPath || audioConfig.ffmpeg_bgm_path || null,
      bgmVolume: audioConfig.ffmpegBgmVolume !== undefined ? audioConfig.ffmpegBgmVolume : (audioConfig.ffmpeg_bgm_volume !== undefined ? audioConfig.ffmpeg_bgm_volume : 0.00),
      sfxVolume: audioConfig.ffmpegSfxVolume !== undefined ? audioConfig.ffmpegSfxVolume : (audioConfig.ffmpeg_sfx_volume !== undefined ? audioConfig.ffmpeg_sfx_volume : 0.00),
      videoScale: audioConfig.ffmpegVideoScale !== undefined ? audioConfig.ffmpegVideoScale : (audioConfig.ffmpeg_video_scale !== undefined ? audioConfig.ffmpeg_video_scale : 1.0),
      audioEngineMode: muxAudioEngine,
      noVoAudioBed: audioConfig.no_vo_audio_bed || aesthetics.no_vo_audio_bed || 'native_sfx_ambience',
      onScreenTextMode: audioConfig.on_screen_text_mode || aesthetics.on_screen_text_mode || 'short_caption_overlay',
      onScreenTexts,
      voiceoverTexts,
      enableMotionText: audioConfig.enable_motion_text !== undefined ? (audioConfig.enable_motion_text ? 1 : 0) : (aesthetics.enable_motion_text !== undefined ? (aesthetics.enable_motion_text ? 1 : 0) : 1),
      motionTextStyle: audioConfig.motion_text_style || aesthetics.motion_text_style || 'floating_white_yellow',
      motionTextPosition: audioConfig.motion_text_position || aesthetics.motion_text_position || 'bottom',
      videoTransition: audioConfig.video_transition || aesthetics.video_transition || 'cut',
      transitionDuration: Number(audioConfig.transition_duration !== undefined ? audioConfig.transition_duration : (aesthetics.transition_duration !== undefined ? aesthetics.transition_duration : 0.5)),
      brandName: task.account_name || 'Brand',
      outputPath: finalOutputPath,
      bridgeAtClip: resolvedMuxBridgeClip,
      hookTitle: isWarmHomeNoVo ? '' : finishingMeta.hookTitle,
      isHerbalProduct: finishingMeta.isHerbalProduct,
      finishingPlan: finishingMeta.finishingPlan,
      finishingTemplate: finishingMeta.finishingTemplate,
      captionMode: finishingMeta.captionMode,
      loudnessTarget: effectiveLoudnessTarget,
      productData: finishingMeta.productData,
      captionText: finishingMeta.captionText,
      brand: finishingMeta.brand,
      targetLanguage: finishingMeta.targetLanguage,
      brandPatch: finishingMeta.brandPatch
    });
  } finally {
    await _slot.release();
  }

  await updateMultiplierTask(task.id, {
    ffmpeg_output_path: `/temp/${finalOutputName}`,
    status: 'uploading_assets',
    failed_stage: null
  });

  await finalizeCompletedMultiplierTask(task, finalOutputPath);
}

async function handleAssetUpload(task) {
  if (!task.ffmpeg_output_path) {
    throw new Error(`File hasil FFmpeg tidak tercatat untuk task ${task.id}; silakan jalankan ulang FFmpeg Muxing.`);
  }
  const rel = task.ffmpeg_output_path.startsWith('/') ? task.ffmpeg_output_path.slice(1) : task.ffmpeg_output_path;
  const finalOutputPath = fs.existsSync(task.ffmpeg_output_path)
    ? task.ffmpeg_output_path
    : path.join(process.cwd(), 'public', rel);
  if (!fs.existsSync(finalOutputPath)) {
    throw new Error(`File hasil FFmpeg tidak ditemukan di disk (${task.ffmpeg_output_path}); silakan jalankan ulang FFmpeg Muxing.`);
  }
  await updateMultiplierTask(task.id, { failed_stage: null });
  await finalizeCompletedMultiplierTask(task, finalOutputPath);
}

async function finalizeCompletedMultiplierTask(task, finalOutputPath) {
  await uploadCompletedTaskToNextcloud(task.id, finalOutputPath);

  await updateMultiplierTask(task.id, {
    status: 'completed',
    failed_stage: null,
    error_message: null
  });

  // Trigger ContentFlow database sync (hanya untuk task yang completed)
  try {
    const { syncCampaignToContentFlow } = await import('./contentflow-ingest.js');
    await syncCampaignToContentFlow(task.batch_id);
    logToMultiplier(`[Multiplier Worker] Task ${task.id} successfully synced to ContentFlow database.`);
  } catch (syncErr) {
    console.error(`[Multiplier Worker] ContentFlow sync failed for task ${task.id}:`, syncErr.message);
  }

  logToMultiplier(`[Multiplier Worker] Task ${task.id} completely finished!`);
}

// Helper to retrieve settings
function getSettingVal(key) {
  return getSetting(key);
}

// Build Markdown Narrative Asset for Multiplier Lab
function buildMultiplierMarkdownContent(task) {
  const lines = [];
  lines.push(`# Multiplier Lab Remake - Task #${task.id}`);
  lines.push('');
  lines.push(`**Target Product URL:** ${task.target_product_url || 'Manual Input'}`);
  if (task.affiliate_url) lines.push(`**Affiliate URL:** ${task.affiliate_url}`);
  lines.push(`**Tanggal Proses:** ${formatWibDateTime(task.created_at)}`);
  lines.push('');

  const bridging = JSON.parse(task.bridging_config_json || '{}');
  const vso = JSON.parse(task.vso_config_json || '{}');
  
  lines.push('---');
  lines.push('## ⚙️ Configuration Settings');
  lines.push('');
  lines.push(`- **Visual Style:** ${vso.visualStyle || 'Cinematic'}`);
  lines.push(`- **Narrative Mode:** ${vso.narrativeMode || 'Storytelling'}`);
  lines.push(`- **Face Visibility:** ${vso.faceVisibility || 'Faceless'}`);
  lines.push(`- **Words per Clip:** ${vso.wordsPerClip || '17-19 kata'}`);
  lines.push(`- **Visual Mode:** ${bridging.visualMode || 'pure_t2v'}`);
  const { isBridgingActive: mdActive, plan: mdPlan } = resolveNormalizedBridging(bridging, vso);
  lines.push(`- **Sandwich Protocol Bridging:** ${mdActive ? 'Active' : 'Inactive'}`);
  if (mdActive) {
    lines.push(`  - **Jadwal Kemunculan Produk:** ${describeBridgePlan(mdPlan)}`);
    lines.push(`  - **Mulai Promosi pada Klip Ke-:** ${mdPlan.firstBridgeClip}`);
    lines.push(`  - **Durasi Promosi (Jumlah Klip):** ${mdPlan.legacy.bridge_duration_clips}`);
  }
  lines.push('');

  if (task.new_caption) {
    lines.push('---');
    lines.push('## ✍️ Social Media Caption');
    lines.push('');
    lines.push(task.new_caption);
    lines.push('');
  }

  if (task.remake_storyboard_json) {
    lines.push('---');
    lines.push('## 📋 Storyboard & Narration');
    lines.push('');
    try {
      const storyboard = JSON.parse(task.remake_storyboard_json);
      const prompts = JSON.parse(task.t2i_i2v_prompts_json || '[]');
      storyboard.forEach((scene, index) => {
        lines.push(`### Adegan ${scene.scene || index + 1}`);
        lines.push(`**Visual Description:** ${scene.visual_description || ''}`);
        lines.push(`**Voiceover Narration:** "${stripTtsMarkupTags(extractSceneVoText(scene, { preferEdited: true }))}"`);
        
        const pObj = prompts[index];
        if (pObj) {
          lines.push(`- **T2V Prompt:** ${pObj.t2v_prompt || '-'}`);
          lines.push(`- **T2I Prompt:** ${pObj.t2i_prompt || '-'}`);
          lines.push(`- **I2V Motion:** ${pObj.i2v_prompt || '-'}`);
        }
        lines.push('');
      });
    } catch (e) {
      lines.push(`Failed to parse storyboard: ${e.message}`);
    }
  }

  return lines.join('\n');
}

// Upload Completed Video & MD Narrative to Nextcloud using Pillar Campaign standard
export async function uploadCompletedTaskToNextcloud(taskId, localVideoPath, force = false) {
  const storageProvider = getSettingVal('storage_provider') || 'gdrive';
  if (!force && storageProvider !== 'nextcloud') return;

  try {
    const db = getDb();
    const task = await db.prepare('SELECT * FROM re_multiplier_tasks WHERE id = ?').get(taskId);
    if (!task) return;

    const fs = await import('fs');
    const path = await import('path');
    const { uploadFileToNextcloud, uploadBufferToNextcloud, getOrCreatePublicShareLink, checkAndCreateFolder } = await import('./nextcloud-helper.js');
    const { getCloudFolderPath, getCloudMasterFileName, getCloudVoFileName, getCloudClipFileName, getCloudThumbFileName } = await import('./cloud-naming-helper.js');

    const audioConfig = JSON.parse(task.audio_config_json || '{}');
    const accountName = task.account_name || 'umum';
    const campaignId = task.batch_id || 'multiplier';
    const videoId = task.id;
    const targetParentFolder = audioConfig.nextcloudParentFolder || audioConfig.nextcloud_parent_folder || getSettingVal('nextcloud_target_folder') || null;

    // Standardized cloud folder: /<targetParentFolder>/<campaign_id>/<video_id>
    const remoteFolderPath = getCloudFolderPath({
      targetParentFolder,
      accountName,
      campaignId,
      videoId
    });

    logToMultiplier(`[Multiplier Worker] Syncing assets to standardized Nextcloud folder: ${remoteFolderPath}...`);
    await checkAndCreateFolder(remoteFolderPath);
    const uploadRoot = remoteFolderPath.replace(/\/+$/, '') + '/';

    // 1. Upload Master Final Video (<video_id>_final.mp4)
    const finalVideoName = getCloudMasterFileName(videoId, 'mp4');
    const remoteVideoPath = `${uploadRoot}${finalVideoName}`;
    let absVideoPath = localVideoPath;
    if (!fs.existsSync(absVideoPath)) {
      absVideoPath = path.join(process.cwd(), 'public', localVideoPath.replace(/^\//, ''));
    }
    if (!fs.existsSync(absVideoPath)) {
      throw new Error(`Local video file tidak ditemukan: ${localVideoPath} (dicari di ${absVideoPath})`);
    }

    logToMultiplier(`[Multiplier Worker] Uploading final video: ${finalVideoName}...`);
    const uploadedVideo = await uploadFileToNextcloud(absVideoPath, remoteVideoPath);

    // 2. Upload Master Final Voice-Over Audio (<video_id>_vo_final.mp3)
    if (audioConfig.combined_audio_path) {
      let voLocalPath = audioConfig.combined_audio_path;
      if (!fs.existsSync(voLocalPath)) {
        voLocalPath = path.join(process.cwd(), 'public', audioConfig.combined_audio_path.replace(/^\//, ''));
      }
      if (fs.existsSync(voLocalPath)) {
        const cloudVoName = getCloudVoFileName(videoId, 'mp3');
        logToMultiplier(`[Multiplier Worker] Uploading final VO audio: ${cloudVoName}...`);
        await uploadFileToNextcloud(voLocalPath, `${uploadRoot}${cloudVoName}`, false);
      }
    }

    // 3. Upload Klip Adegan Visual Individual (<video_id>_scene_c01.mp4, dst.)
    const tempDir = path.join(process.cwd(), 'public', 'temp');
    const prompts = JSON.parse(task.t2i_i2v_prompts_json || '[]');
    for (let c = 0; c < prompts.length; c++) {
      const clipLocal = path.join(tempDir, `mult_clip_${videoId}_${c}.mp4`);
      if (fs.existsSync(clipLocal)) {
        const cloudClipName = getCloudClipFileName({ videoId, type: 'scene', clipNo: c + 1, ext: 'mp4' });
        await uploadFileToNextcloud(clipLocal, `${uploadRoot}${cloudClipName}`, false);
      }
    }

    // 4. Upload Klip Audio TTS Individual (<video_id>_vo_c01.mp3, dst.)
    for (let c = 0; c < prompts.length; c++) {
      const voClipLocal = path.join(tempDir, `tts_clip_mult_${videoId}_${c}.mp3`);
      if (fs.existsSync(voClipLocal)) {
        const cloudVoClipName = getCloudClipFileName({ videoId, type: 'vo', clipNo: c + 1, ext: 'mp3' });
        await uploadFileToNextcloud(voClipLocal, `${uploadRoot}${cloudVoClipName}`, false);
      }
    }

    // 5. Upload Naskah Markdown & Resep (<video_id>_naskah_baru.md & <video_id>_naskah.md)
    const mdContent = buildMultiplierMarkdownContent(task);
    const mdName = `${videoId}_naskah_baru.md`;
    const remoteMdPath = `${uploadRoot}${mdName}`;
    logToMultiplier(`[Multiplier Worker] Uploading narrative markdown: ${mdName}...`);
    const uploadedMd = await uploadBufferToNextcloud(Buffer.from(mdContent, 'utf-8'), remoteMdPath);
    try {
      await uploadBufferToNextcloud(Buffer.from(mdContent, 'utf-8'), `${uploadRoot}${videoId}_naskah.md`);
    } catch (_) {}

    // 6. Upload Start Frame / Thumbnail (T2I Image)
    try {
      let t2iImages = [];
      if (task.t2i_images_json) {
        t2iImages = typeof task.t2i_images_json === 'string' ? JSON.parse(task.t2i_images_json) : task.t2i_images_json;
      }
      if (Array.isArray(t2iImages) && t2iImages.length > 0) {
        for (let idx = 0; idx < t2iImages.length; idx++) {
          const imgObj = t2iImages[idx];
          const imgRel = typeof imgObj === 'string' ? imgObj : (imgObj?.imagePath || imgObj?.imageUrl);
          if (imgRel) {
            let absImgPath = imgRel;
            if (!fs.existsSync(absImgPath)) {
              absImgPath = path.join(process.cwd(), 'public', imgRel.replace(/^\//, ''));
            }
            if (fs.existsSync(absImgPath)) {
              const ext = path.extname(absImgPath).replace('.', '') || 'jpg';
              const remoteThumbName = idx === 0 
                ? getCloudThumbFileName(videoId, ext) 
                : getCloudClipFileName({ videoId, type: 'frame', clipNo: idx + 1, ext });
              await uploadFileToNextcloud(absImgPath, `${uploadRoot}${remoteThumbName}`, false);
            }
          }
        }
      }
    } catch (thumbErr) {
      console.warn(`[Multiplier Worker] Optional thumbnail upload warning:`, thumbErr.message);
    }

    // 7. Dapatkan Public Share Link untuk folder
    let folderShareUrl = '';
    try {
      folderShareUrl = await getOrCreatePublicShareLink(remoteFolderPath);
    } catch (shareErr) {
      console.warn(`[Multiplier Worker] Gagal membuat public share link folder:`, shareErr.message);
    }

    const finalVideoUrl = uploadedVideo?.fileUrl || folderShareUrl;
    const finalMdUrl = uploadedMd?.fileUrl || folderShareUrl;
    const finalFolderUrl = folderShareUrl || finalVideoUrl;

    logToMultiplier(`[Multiplier Worker] Nextcloud sync completed for task ${taskId}. Folder: ${remoteFolderPath}`);
    await updateMultiplierTask(task.id, {
      nextcloud_video_url: finalVideoUrl,
      nextcloud_md_url: finalMdUrl,
      nextcloud_folder_url: finalFolderUrl
    });

    return {
      success: true,
      folderShareUrl: finalFolderUrl,
      videoUrl: finalVideoUrl,
      mdUrl: finalMdUrl
    };
  } catch (err) {
    console.error(`[Multiplier Worker] Nextcloud upload failed for task ${taskId}:`, err.message);
    throw err;
  }
}
