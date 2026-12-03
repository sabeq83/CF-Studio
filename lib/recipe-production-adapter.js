import { getDb, updatePillarCampaignItem } from './db.js';
import { generateContentFlexible } from './gemini.js';
import { jsonrepair } from 'jsonrepair';
import { formatRecipeTextMarkdown, formatRecipeTextPlain, buildRecipeSocialPackage } from './recipe-social-package.js';
import { sanitizeAndFormatTikTokCaption } from './tiktok-caption-sanitizer.js';
import { enforceExactRecipeHook, enforceNoVoRecipeScenes, validateRecipeProductionPackage } from './recipe-campaign-contract.js';
import { resolveVisualOverrides } from './visual-override-resolver.js';
import { buildRecipeVoStepContractSection } from './content-format-constants.js';
import { resolvePromptAudioEngineConfig, buildNoVoVisualStorytellingBlock } from './prompts.js';
import { applyVeoAudioDirectionToPrompt } from './veo-native-audio.js';
import {
  normalizeRecipeVisualStyle,
  isWarmHomeStyle,
  buildWarmHomeSceneNames,
  WARM_HOME_SHOT_TYPES,
  WARM_HOME_DEFAULTS,
  buildWarmHomeStyleMandate,
  buildWarmHomeMicroPacing,
  resolveWarmHomeCookwareOverride
} from './recipe-visual-styles.js';
import { readBridgeInputs, resolveBridgePlan } from './bridging/bridge-plan.js';
import {
  sanitizeNonBridgingVisualPrompt,
  stripLeakedProductNames
} from './bridging/non-bridging-prompt-sanitizer.js';

/**
 * Deterministically strip product mentions, packaging cues, and commercial recipe titles
 * from non-bridging Recipe OPC scenes.
 */
export function sanitizeNonBridgingRecipeScene(scene = {}, {
  productName = '',
  recipeTitle = '',
  category = '',
  isPureT2v = false
} = {}) {
  const productNames = productName ? [productName] : [];
  const nextVisualAction = stripLeakedProductNames(scene.visual_action || '', productNames, 'bahan utama resep');
  const nextT2i = isPureT2v
    ? ''
    : sanitizeNonBridgingVisualPrompt(scene.t2i_prompt || '', {
        productNames,
        recipeTitle,
        category,
        isPreBridgeKitchenScene: true,
        stripProductTruth: true,
        appendPositivePrepLock: true
      });
  const nextT2v = isPureT2v
    ? sanitizeNonBridgingVisualPrompt(scene.t2v_prompt || '', {
        productNames,
        recipeTitle,
        category,
        isPreBridgeKitchenScene: true,
        stripProductTruth: true,
        appendPositivePrepLock: true
      })
    : (scene.t2v_prompt || '');

  return {
    ...scene,
    visual_action: nextVisualAction,
    t2i_prompt: nextT2i,
    ...(isPureT2v ? { t2v_prompt: nextT2v } : {}),
    product_ids: []
  };
}

function escapeInnerQuotes(jsonStr) {
  return jsonStr.split('\n').map(line => {
    const match = line.match(/^(\s*"[^"]+"\s*:\s*")(.*)("\s*,?\s*)$/);
    if (!match) return line;

    const prefix = match[1];
    const valueContent = match[2];
    const suffix = match[3];

    const sanitizedValue = valueContent.replace(/(?<!\\)"/g, '\\"');
    return prefix + sanitizedValue + suffix;
  }).join('\n');
}

export function extractBalancedJson(text) {
  const firstBrace = text.indexOf('{');
  const firstBracket = text.indexOf('[');
  
  let start = -1;
  let isArray = false;
  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    start = firstBrace;
    isArray = false;
  } else if (firstBracket !== -1) {
    start = firstBracket;
    isArray = true;
  }
  if (start === -1) return text;

  const openChar = isArray ? '[' : '{';
  const closeChar = isArray ? ']' : '}';

  let depth = 0;
  let inString = false;
  let escape = false;
  let end = -1;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === openChar) {
        depth++;
      } else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
  }

  return end !== -1 ? text.substring(start, end + 1) : text.substring(start);
}

export function safeParseRecipeJson(text) {
  let cleaned = String(text || '').replace(/^\uFEFF/, '').trim();
  const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) cleaned = jsonMatch[1].trim();

  // Step A: Extract balanced root JSON block
  const balanced = extractBalancedJson(cleaned);

  // Helper to attempt parsing with jsonrepair & position-slice fallback
  const tryParseWithRepair = (input) => {
    try {
      return JSON.parse(input);
    } catch (_) {}

    try {
      return JSON.parse(jsonrepair(input));
    } catch (repairErr) {
      // Check if jsonrepair stopped at an unexpected character position (e.g. trailing comma or noise)
      const posMatch = repairErr.message?.match(/at position (\d+)/);
      if (posMatch) {
        const pos = parseInt(posMatch[1], 10);
        if (pos > 10) {
          const sliced = input.substring(0, pos).trim().replace(/,\s*$/, '');
          try {
            return JSON.parse(jsonrepair(sliced));
          } catch (_) {}
          try {
            return JSON.parse(sliced);
          } catch (_) {}
        }
      }
      throw repairErr;
    }
  };

  // Strategy 1: Parse balanced directly or with repair
  try {
    return tryParseWithRepair(balanced);
  } catch (_) {}

  // Strategy 2: Pre-fix inner quotes on balanced, then tryParseWithRepair
  try {
    const preFixed = escapeInnerQuotes(balanced);
    return tryParseWithRepair(preFixed);
  } catch (_) {}

  // Strategy 3: Try full cleaned text with tryParseWithRepair
  try {
    return tryParseWithRepair(cleaned);
  } catch (_) {}

  // Strategy 4: Try full cleaned text preFixed
  try {
    const preFixedFull = escapeInnerQuotes(cleaned);
    return tryParseWithRepair(preFixedFull);
  } catch (_) {}

  // Strategy 5: Wrapped array recovery (for multiple root objects)
  try {
    const wrapped = `[${cleaned}]`;
    const parsedArr = tryParseWithRepair(wrapped);
    if (Array.isArray(parsedArr) && parsedArr.length > 0) {
      return Object.assign({}, ...parsedArr);
    }
  } catch (_) {}

  // Strategy 6: Aggressive control char strip & retry
  try {
    const stripped = escapeInnerQuotes(balanced).replace(/[\x00-\x09\x0b\x0c\x0e-\x1f]/g, '');
    return tryParseWithRepair(stripped);
  } catch (err) {
    console.error(`[Recipe Adapter Parser] Parse failure (length: ${cleaned.length}). Preview: ${cleaned.slice(0, 150)}... Snippet at end: ...${cleaned.slice(-150)}`);
    throw new Error(`Gagal mem-parse respons JSON Recipe dari AI: ${err.message}`);
  }
}

/**
 * Build pure system & user prompts for Single-Pass Recipe OPC generation.
 * Exported separately for deterministic prompt snapshot & style unit tests.
 */
export function buildRecipeCreativePrompts({ item = {}, campaign = {} } = {}) {
  let payload = {};
  try {
    payload = typeof item.row_creative_payload === 'string'
      ? JSON.parse(item.row_creative_payload || '{}')
      : (item.row_creative_payload || {});
  } catch (e) {
    payload = {};
  }

  // Kategori 1: Konten & Narasi
  const recipeTitle        = payload.title || item.custom_prompt_summary || 'Resep Kuliner Lezat';
  const hook               = payload.hook || payload.custom_hook || 'Rahasia resep kafe 3 menit di rumah!';
  const category           = payload.category || 'minuman';
  const targetAudience     = payload.target_audience || 'genz_casual';
  const promotionContext   = payload.promotion_context || campaign?.ai_directive || '';
  const customInstructions = payload.custom_instructions || '';
  const narrativeMode      = payload.narrative_mode || 'Educational Review';
  const aiDirective        = campaign?.ai_directive || payload.promotion_context || '';
  const mandatoryOutroLine = campaign?.mandatory_outro_line || '';
  const visualActionGuideline = payload.visual_action_guideline || payload.visual_highlight || '';

  // recipe_idea: pre-planned storyboard & steps from planner (AI reference baseline)
  let recipeIdeaText = '';
  if (payload.recipe_idea) {
    try {
      const ri = typeof payload.recipe_idea === 'string'
        ? JSON.parse(payload.recipe_idea)
        : payload.recipe_idea;
      const steps = Array.isArray(ri.steps)
        ? ri.steps.map(s => `  ${s.index}. ${s.instruction}`).join('\n')
        : '';
      const storyboardRef = Array.isArray(ri.storyboard)
        ? ri.storyboard.map(s => `  Scene ${s.index}: ${s.title} — VO: "${s.vo}" | Visual: "${s.visual}"`).join('\n')
        : '';
      const ingredientsList = Array.isArray(ri.ingredients)
        ? ri.ingredients.map(i => `  - ${i.amount} ${i.unit} ${i.name}`).join('\n')
        : '';
      recipeIdeaText = [
        ri.title ? `Resep: ${ri.title}` : '',
        ingredientsList ? `Bahan:\n${ingredientsList}` : '',
        steps ? `Langkah Memasak:\n${steps}` : '',
        ri.chef_tips?.length ? `Tips Chef: ${ri.chef_tips.join('; ')}` : '',
        storyboardRef ? `Referensi Storyboard Awal (kembangkan sesuai jumlah klip):\n${storyboardRef}` : '',
      ].filter(Boolean).join('\n');
    } catch (_) {}
  }

  // Kategori 2: Produk & Integrasi + Bridge Plan Resolution
  const targetClips         = Number(campaign?.target_clips_count) || 4;
  const resolvedProductId   = payload.primary_product_id || item.target_prod_id || campaign?.target_product_id || null;
  const fallbackProdName    = payload.primary_product_name || item.target_prod_name || campaign?.target_product_name || 'Produk Utama';
  const resolvedFeatured    = Array.isArray(payload.featured_products) && payload.featured_products.length > 0
    ? payload.featured_products
    : (resolvedProductId ? [{ product_id: resolvedProductId, name: fallbackProdName, role: 'featured', action_step: '' }] : []);
  const isOrganicRecipe     = !resolvedProductId && resolvedFeatured.length === 0;
  const productName         = isOrganicRecipe ? 'Resep Organik (Bahan Dapur Umum)' : fallbackProdName;
  const primaryProductId    = resolvedProductId;
  const integrationStepHint = payload.integration_step_hint || '';
  const cta                 = payload.cta || campaign?.mandatory_outro_line || 'Simpan & recook resep ini!';

  const bridgeInputs = readBridgeInputs(
    {
      ...campaign,
      target_clips_count: targetClips,
      is_bridging_active: !isOrganicRecipe && (campaign?.is_bridging_active !== undefined ? Boolean(campaign.is_bridging_active) : false)
    },
    {},
    { defaultActive: false }
  );
  const bridgePlan = resolveBridgePlan(bridgeInputs);
  const bridgedClipSet = new Set(bridgePlan.active ? bridgePlan.productClips : []);
  const bridgingPlanLines = (bridgePlan.active && bridgedClipSet.size > 0 && !isOrganicRecipe)
    ? bridgePlan.segments.map((seg) => {
        const rangeLabel = seg.start === seg.end ? `Klip ${seg.start}` : `Klip ${seg.start}-${seg.end}`;
        const roleDesc = seg.role === 'intro'
          ? `INTRO PRODUK (mulai perkenalkan kemasan fisik "${productName}" bersama bahan/adonan secara jelas & natural)`
          : (seg.role === 'recall'
            ? `RECALL & CTA PRODUK (tampilkan kembali kemasan fisik "${productName}" berdampingan dengan hasil hidangan matang)`
            : `FEATURED PRODUK (tampilkan "${productName}" secara natural dalam adegan)`);
        return `  * ${rangeLabel} [${seg.role}]: ${roleDesc}`;
      })
    : [];

  let featuredProductsText = isOrganicRecipe
    ? '  - Resep Kuliner Organik (Tanpa produk sponsor khusus, gunakan bahan pantry & bumbu dapur umum).'
    : `  - ${productName} (product_id: "${primaryProductId || 'prod_01'}")`;
  if (!isOrganicRecipe && resolvedFeatured.length > 0) {
    featuredProductsText = resolvedFeatured.map((p, i) =>
      `  ${i + 1}. ${p.name || productName} (role: ${p.role || 'ingredient'}, product_id: "${p.product_id || primaryProductId || ''}")\n     => ${p.action_step || ''}`
    ).join('\n');
  }

  // Kategori 3: Visual & Technical
  const clipDuration   = Number(campaign?.clip_duration) || 4;
  const wordsPerClip   = campaign?.words_per_clip || '8-9 kata';
  const targetLanguage = campaign?.target_language || 'id-ID';
  const aspectRatio    = campaign?.aspect_ratio || '9:16';
  const visualMode     = campaign?.visual_mode || payload?.visual_mode || 'hybrid_lock';
  const isPureT2v      = visualMode === 'pure_t2v';

  // Kategori 4: Visual Identity Resolution (VSO / Visual Overrides)
  let visualIdentity = null;
  if (campaign?.visual_overrides_json) {
    try {
      const rawVso = typeof campaign.visual_overrides_json === 'string'
        ? JSON.parse(campaign.visual_overrides_json)
        : campaign.visual_overrides_json;
      visualIdentity = resolveVisualOverrides({
        visualOverrides: rawVso,
        itemIndex: Math.max(0, Number(payload.row_number || 1) - 1),
        stableSeed: `${campaign.id}:${item.id}`,
        rowOverride: payload.wardrobe_color || ''
      });
    } catch (e) {
      console.warn('[Recipe Adapter] Failed to resolve visual_overrides_json:', e.message);
    }
  }

  const subjectAnchor = visualIdentity?.resolved?.subject_prompt
    || visualIdentity?.subject_demographic_custom
    || 'POV close-up culinary framing focusing strictly on female forearms and hands covered in modest flowing sleeves down to the wrists, featuring delicate female hands with smooth light Southeast Asian skin tone, slender fingers, and natural neat fingernails, hands actively manipulating ingredients and utensils on the tabletop workspace, camera tightly cropped from mid-forearm down to hands and tabletop';

  const wardrobeLock = visualIdentity?.resolved?.wardrobe_prompt
    || visualIdentity?.wardrobe_style_custom
    || 'in Amber Haze & Terracotta tones, warm and earthy colors, showcasing a classy aura perfect on matte or flowing fabric texture';

  const recipeVisualStyle = normalizeRecipeVisualStyle(payload.recipe_visual_style || campaign?.recipe_visual_style);
  const isWarmHome = isWarmHomeStyle(recipeVisualStyle);
  const { isNoVoMode, noVoAudioBed, onScreenTextMode } = resolvePromptAudioEngineConfig(campaign || {}, payload);

  const environmentLock = visualIdentity?.resolved?.environment_prompt
    || (isWarmHome
      ? WARM_HOME_DEFAULTS.environment
      : 'in a modern bright Nordic style kitchen, featuring clean white marble countertops and light oak wood cabinets');

  const lightingLock = visualIdentity?.resolved?.lighting_prompt
    || (isWarmHome
      ? WARM_HOME_DEFAULTS.lighting
      : 'illuminated by soft natural daylight coming from a side window, realistic soft-shadow roll-off, clean highlights');

  const isFaceless = visualIdentity?.structured?.guardrails?.face_visibility === 'prohibited'
    || visualIdentity?.character_concept === 'faceless'
    || visualIdentity?.structured?.subject?.faceless_mode === 'hands_only'
    || true; // Default faceless for culinary safety unless specified otherwise

  // Kategori-Aware Cookware & Toolset Kit Lock (V10 Culinary Continuity Standard)
  const getCookwareKit = (cat, title) => {
    const lower = ((cat || '') + ' ' + (title || '')).toLowerCase();
    let kit;
    if (/kue|cake|brownies|bolu|muffin|pie|tart|cookies|baking/i.test(lower)) {
      kit = {
        mixing_bowl: 'matte off-white ceramic mixing bowl with a rounded pouring spout',
        utensil: 'natural beechwood silicone spatula and whisk with wooden handle',
        pan_bakeware: '8x8 inch square matte charcoal non-stick baking pan lined with unbleached parchment paper',
        plating_vessel: 'minimalist matte cream ceramic dessert plate',
        category_label: 'Baking / Pastry'
      };
    } else if (/minuman|drink|latte|kopi|coffee|tea|smoothie|juice|jus|mocktail|shake/i.test(lower)) {
      const isBlendedDrink = /smoothie|juice|jus|shake|frappe|puree|blend/i.test(lower);
      kit = {
        mixing_bowl: 'heatproof clear glass measuring beaker with measurement marks',
        utensil: 'long-handled gold cocktail spoon and stainless milk frother',
        pan_bakeware: isBlendedDrink
          ? 'complete countertop blender (matte charcoal electric motor base with rotary dial, mounted clear glass blender pitcher, and fitted dark lid)'
          : 'small cast-iron warming pan or complete countertop blender (matte charcoal electric motor base with rotary dial, mounted clear glass blender pitcher, and fitted dark lid)',
        plating_vessel: 'clear fluted cylindrical highball glass with transparent glass straw',
        category_label: 'Beverage / Drink'
      };
    } else {
      kit = {
        mixing_bowl: 'stainless steel prep bowls with non-slip silicone base',
        utensil: 'matte dark-grey heat-resistant silicone tongs and beechwood turner',
        pan_bakeware: '28cm matte black cast-aluminum skillet with light oak wooden handle',
        plating_vessel: 'wide shallow Nordic stoneware serving bowl in warm terracotta tones',
        category_label: 'Culinary / Savory'
      };
    }
    if (isWarmHome) {
      const override = resolveWarmHomeCookwareOverride(cat, title);
      if (override) {
        return { ...kit, ...override };
      }
    }
    return kit;
  };

  const cookwareKit = getCookwareKit(category, recipeTitle);
  const usesMotorAppliance = /blender|chopper|food\s*processor|mixer|juicer/i.test(
    `${cookwareKit.pan_bakeware} ${recipeTitle} ${visualActionGuideline} ${recipeIdeaText}`
  );
  const applianceIntegrityRule = usesMotorAppliance
    ? `- APPLIANCE INTEGRITY & LID RULE (WAJIB UNTUK BLENDER/MESIN): Saat mengisi bahan, wadah kaca blender berada di atas dudukan mesin motor (tutup dibuka di samping) agar mesin bawah tetap terlihat. Saat proses memblender/menghaluskan, WAJIB tampilkan unit blender UTUH (dudukan motor listrik + tombol putar di atas meja, gelas kaca terpasang kokoh di atasnya, DAN tutup gelap terpasang rapat) dengan sudut kamera setinggi meja / 30deg — DILARANG memotong mesin atau menggambar cairan berputar di gelas tanpa mesin dan tanpa tutup. Hanya saat menuang keluar ke gelas saji, tangan mengangkat bagian wadah gelas yang dilepas (detached clear glass blender pitcher) dari dudukannya.`
    : '';

  const buildSceneNames = (n) => {
    if (isWarmHome) {
      return buildWarmHomeSceneNames(n, {
        isNoCook: /puding|pudding|minuman|drink|smoothie|salad|chia|yogurt|parfait|acar/i.test(`${category} ${recipeTitle}`)
      });
    }
    if (n <= 4) return 'Hook (Retention), Preparation, Cooking Action, Plating & CTA';
    if (n <= 6) return 'Hook, Preparation, Cooking Step 1, Cooking Step 2, Plating, CTA';
    const steps = Array.from({ length: n - 2 }, (_, i) => `Cooking Step ${i + 1}`).join(', ');
    return `Hook, ${steps}, CTA`;
  };

  const isFoodFirstMacro = visualIdentity?.structured?.subject?.faceless_mode === 'soft_bokeh_motion'
    || visualIdentity?.structured?.subject?.demographic_key === 'custom'
    || (typeof subjectAnchor === 'string' && /fresh food|food textures|macro framing|barely perceptible/i.test(subjectAnchor));

  const framingInstruction = isWarmHome
    ? `- FRAMING (MANDATORY, pick ONE shot_type per scene, never a wide shot):\n${Object.entries(WARM_HOME_SHOT_TYPES).map(([k, v]) => `  ${k}) ${v}`).join('\n')}`
    : (isFoodFirstMacro
      ? `- FRAMING: Satisfying culinary macro cinematography, extreme close-up knife-edge angle, razor-sharp focal point on food preparation, fresh ingredient textures, and locked cookware. Camera MUST prioritize hyper-satisfying ASMR food transformation with high sensory visual reward. Any chef presence is strictly secondary, subtle, and softly blurred in the creamy background bokeh (f/1.4), strictly avoiding prominent arms, sharp hands, or distracting human bodies.`
      : `- FRAMING: Top-down 45-degree tabletop macro or tight overhead culinary framing, strictly cropped from mid-forearm down to hands and tabletop workspace. Camera MUST focus exclusively on culinary hand movements, ingredients, and kitchen tools.`);

  const visualActionInstruction = isWarmHome
    ? `visual_action (detailed Indonesian camera & action breakdown specifying shot_type A-E extreme close framing, locked cookware, and exact end-state continuity from the previous scene)`
    : (isFoodFirstMacro
      ? `visual_action (detailed Indonesian camera & action breakdown focusing on food texture transformation, locked cookware, and satisfying culinary craft with high sensory reward)`
      : `visual_action (detailed Indonesian camera & action breakdown focusing on hands, locked cookware, and food transformation)`);

  const visualMandate = [
    `STRICT FACELESS & VISUAL IDENTITY MANDATE (MANDATORY & CRITICAL):`,
    `- FACE VISIBILITY: PROHIBITED (DILARANG KERAS MENAMPILKAN WAJAH, KEPALA, MATA, MULUT, ATAU POTRET MANUSIA).`,
    framingInstruction,
    `- ANCHOR: ${subjectAnchor}`,
    `- WARDROBE (100% IDENTIK & KONSISTEN DI SELURUH KLIP): ${wardrobeLock}`,
    `- ENVIRONMENT: ${environmentLock}`,
    `- LIGHTING: ${lightingLock}`,
    ``,
    `STRICT CULINARY CONTINUITY & COOKWARE TRUTH LOCK (CRITICAL):`,
    `- FOOD SUBJECT TRUTH: Makanan yang dibuat di SELURUH klip adalah 100% konsisten dengan judul resep: "${recipeTitle}". DILARANG KERAS memunculkan objek makanan lain yang tidak ada di resep.`,
    isWarmHome
      ? `- SEQUENTIAL FOOD TRANSFORMATION: Scene 1 is a tactile close-up teaser of the FINISHED "${recipeTitle}". From Scene 2 follow the real recipe order: ingredients added briskly in recipe order -> mixing -> transfer to ${cookwareKit.pan_bakeware} -> visible physical bridge scene for raw->cooked/chilled (oven-mitted hands into/out of oven, freezer tray, simmering pot, or thickened texture check) -> cooked/chilled result -> final serving matching Scene 1 from another close angle. Every scene STARTS from the exact end state of the previous scene.`
      : `- STEP-BY-STEP FOOD TRANSFORMATION: Status adonan/makanan wajib mengikuti alur logis (Bahan Mentah -> Pencampuran Adonan Kental -> Dituang ke ${cookwareKit.pan_bakeware} -> Dipanggang/Dimasak dalam wadah yang SAMA -> Hasil Matang dipotong/disajikan).`,
    `- LOCKED COOKWARE PALETTE (Wajib 100% konsisten di semua klip, DILARANG mengganti warna/material wadah di tengah video):`,
    `  * Mixing Bowl: ${cookwareKit.mixing_bowl}`,
    `  * Utensil: ${cookwareKit.utensil}`,
    `  * Pan / Bakeware / Oven Vessel: ${cookwareKit.pan_bakeware}`,
    `  * Serving / Plating: ${cookwareKit.plating_vessel}`,
    ...(isWarmHome ? [`  * Props: ${WARM_HOME_DEFAULTS.props}`] : []),
    ...(applianceIntegrityRule ? [applianceIntegrityRule] : []),
    `- INDONESIAN VISUAL ACTION (visual_action): Deskripsi aksi visual bahasa Indonesia WAJIB menyebutkan wadah terkunci dan status fisik adonan secara konsisten dan runtut (contoh: "Tangan menuangkan cokelat leleh ke dalam baskom keramik putih doff...", "Tangan menuangkan adonan kental dari baskom keramik putih doff ke loyang kotak hitam 20x20 cm beralas baking paper...", "Loyang kotak hitam berisi adonan brownies dimasukkan ke dalam oven...", "Brownies matang berkerak shiny dipotong di dalam loyang kotak hitam yang sama..."). DILARANG memunculkan wadah atau makanan yang melompat/inkonsisten.`,
    ...(isWarmHome ? [``, buildWarmHomeStyleMandate({ clipDuration, targetClips, isNoVo: isNoVoMode })] : [])
  ].join('\n');

  const foodTruthHint = '[Concrete physical food or loose bulk ingredient state inside open cookware ONLY, e.g. loose dark cocoa powder in ceramic bowl or glossy chocolate drink in fluted glass — NEVER repeat marketing recipe titles or mention packaged items]';
  const promptAngleLabel = isWarmHome
    ? '[Shot type A-E chosen for this scene — extreme close framing, 70-100% frame fill, never a wide shot]'
    : 'Top-down 45-degree tabletop macro / tight overhead culinary framing';
  const promptOpticsLabel = isWarmHome
    ? WARM_HOME_DEFAULTS.optics
    : 'Shot on Phase One XF IQ4 (150MP), 100mm Macro Food Photography lens, soft appetizing shallow depth of field';
  const promptPacingT2v = isWarmHome
    ? buildWarmHomeMicroPacing(clipDuration)
    : `0.0s-2.0s: (Top-down 45-degree camera focusing smoothly on action), 2.0s-${clipDuration}.0s: (Continuous fluid culinary action)`;
  const promptPacingI2v = isWarmHome
    ? buildWarmHomeMicroPacing(clipDuration)
    : `0.0s-2.0s: (Top-down 45-degree camera focusing smoothly on action), 2.0s-${clipDuration}.0s: (Smooth micro-movement)`;
  const promptPacingI2vExample = isWarmHome
    ? buildWarmHomeMicroPacing(clipDuration)
    : `0.0s-2.0s: (Top-down 45-degree camera focusing smoothly on product), 2.0s-${clipDuration}.0s: (Smooth continuous camera balance)`;

  const visualModeInstruction = isPureT2v
    ? `   - MANDATORY T2V FORMAT (100% English, Pure Text-to-Video single pass): (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Anchor: ${subjectAnchor}), (Wardrobe: ${wardrobeLock}), (Food Truth: ${foodTruthHint}), (Cookware Truth: [Vessel from locked cookware palette]). [LAYER 1: SCENE & OPTICS] (Angle: ${promptAngleLabel}), (${promptOpticsLabel}), (Environment: ${environmentLock}), (Lighting: ${lightingLock}). [LAYER 2: KINETIC ACTION & MICRO-PACING] ${promptPacingT2v}. [LAYER 3: SFX] [SFX: Sound effects].`
    : `   - MANDATORY T2I FORMAT (100% English): (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Angle: ${promptAngleLabel}), (${promptOpticsLabel}). [LAYER 2: SUBJECT, COOKWARE & VISUAL TRUTH] (Anchor: ${subjectAnchor}), (Wardrobe: ${wardrobeLock}), (Food Truth: ${foodTruthHint}), (Cookware Truth: [Vessel from locked cookware palette]), (Product Truth: ONLY on bridging clips). [LAYER 3: SCENE & LIGHT] (Environment: ${environmentLock}), (Lighting: ${lightingLock}). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Mid-action frozen motion]).\n   - MANDATORY I2V FORMAT (100% English): (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame Reference: CLIP_N_START_FRAME.png), (Consistency: MAX). [LAYER 2: MICRO-PACING & ACTION] ${promptPacingI2v}. [LAYER 3: SFX] [SFX: Sound effects].`;

  const isEnglish = (targetLanguage || '').toLowerCase().startsWith('en');
  const languageLabel = isEnglish ? 'English' : 'Bahasa Indonesia';
  const languageMandate = isEnglish ? [
    `🚨 CRITICAL LANGUAGE MANDATE (MANDATORY & ENFORCED):`,
    `- Target Language: ENGLISH (en-US).`,
    `- Generate ALL user-facing text fields (recipe title, ingredients names, instructions, chef tips, voice_over narration for every scene, on_screen_text, cta, hashtags) in 100% natural, fluent American English.`,
    `- STRICTLY FORBIDDEN: Do NOT output Indonesian words in voice_over, on_screen_text, or recipe copy.`
  ].join('\n') : [
    `🚨 CRITICAL LANGUAGE MANDATE (MANDATORY & ENFORCED):`,
    `- Bahasa target konten: BAHASA INDONESIA (id-ID).`,
    `- Seluruh teks naskah (judul resep, nama bahan, instruksi memasak, tips chef, voice_over tiap scene, on_screen_text, cta, hashtags) disusun dalam Bahasa Indonesia yang engaging, luwes, dan natural.`
  ].join('\n');

  const voFieldSpec = isNoVoMode
    ? `voice_over (MUST be empty string "")`
    : `voice_over (natural ${targetLanguage}, max ${wordsPerClip})`;
  const sfxFieldSpec = (isWarmHome || isNoVoMode)
    ? `ambient_sfx_cue (specific dry ASMR tactile foley matching THIS action, e.g. "crisp chocolate shell crack with brass spoon, thick batter folding with silicone spatula" — NEVER use words like "hum", "drone", "buzz", "hiss", "room tone", or "ambience"), sfx_prompt (same text)`
    : `sfx_prompt (culinary ambient sounds)`;
  const shotFieldSpec = isWarmHome ? `shot_type ("A"|"B"|"C"|"D"|"E"), ` : '';
  const onScreenTextSpec = (isWarmHome && isNoVoMode)
    ? `max 5 words, upper third; empty "" on middle action clips`
    : `short overlay graphic / measurement text`;

  const sceneRequirementsPrompt = isPureT2v
    ? `Each scene MUST contain: index, scene_function ("hook"|"cooking_step"|"product_spotlight"|"cta"), duration_seconds (${clipDuration}), ${shotFieldSpec}${visualActionInstruction}, on_screen_text (${onScreenTextSpec}), ${voFieldSpec}, ${sfxFieldSpec}, t2v_prompt (English 4-Layer Single-Pass T2V System), recipe_step_indices, product_ids.`
    : `Each scene MUST contain: index, scene_function ("hook"|"cooking_step"|"product_spotlight"|"cta"), duration_seconds (${clipDuration}), ${shotFieldSpec}${visualActionInstruction}, on_screen_text (${onScreenTextSpec}), ${voFieldSpec}, ${sfxFieldSpec}, t2i_prompt (English 4-Layer Optics System), i2v_prompt (English 3-Layer Micro-Pacing System), recipe_step_indices, product_ids.`;

  const sceneSchemaPrompts = isPureT2v
    ? `    "t2v_prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Anchor: ${subjectAnchor}), (Food Truth: ${foodTruthHint}), (Cookware Truth: [Vessel from locked cookware palette]). [LAYER 1: SCENE & OPTICS] (Angle: ${promptAngleLabel}), (${promptOpticsLabel}), (Environment: ${environmentLock}), (Lighting: ${lightingLock}). [LAYER 2: KINETIC ACTION & MICRO-PACING] ${promptPacingT2v}. [LAYER 3: SFX] [SFX: Sound effects].",`
    : `    "t2i_prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Angle: ${promptAngleLabel}), (${promptOpticsLabel}). [LAYER 2: SUBJECT, COOKWARE & VISUAL TRUTH] (Anchor: ${subjectAnchor}), (Wardrobe: ${wardrobeLock}), (Food Truth: ${foodTruthHint}), (Cookware Truth: [Vessel from locked cookware palette]). [LAYER 3: SCENE & LIGHT] (Environment: ${environmentLock}), (Lighting: ${lightingLock}). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Mid-action kinetic movement]).",\n    "i2v_prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame Reference: CLIP_1_START_FRAME.png), (Consistency: MAX). [LAYER 2: MICRO-PACING & ACTION] ${promptPacingI2vExample}. [LAYER 3: SFX] [SFX: Soft whirling hum].",`;

  const voContractActive = campaign?.vo_content_contract === 'on';
  const recipeStepContractBlock = voContractActive
    ? `\n${buildRecipeVoStepContractSection(targetLanguage)}\n`
    : '';

  const bridgingMandateBlock = bridgingPlanLines.length > 0
    ? [
        ``,
        `PRODUCT BRIDGING MANDATE (CRITICAL & STRICT CLIP TARGETING):`,
        `- Produk utama yang WAJIB diintegrasikan: "${productName}" (product_id: "${primaryProductId}").`,
        `- HANYA tampilkan produk fisik / kemasan "${productName}" pada klip bridging berikut:`,
        ...bridgingPlanLines,
        `- ATURAN KLIP BRIDGING ([${[...bridgedClipSet].join(', ')}]): deskripsi \`visual_action\` WAJIB menyebut "${productName}" terlihat jelas di area kerja dapur, \`product_ids\` WAJIB berisi ["${primaryProductId}"], dan \`t2i_prompt\` WAJIB mempertahankan (Product Truth: High fidelity photography of "${productName}", exact label geometry and packaging silhouette locked from reference image).`,
        `- ATURAN KLIP NON-BRIDGING (selain [${[...bridgedClipSet].join(', ')}]):`,
        `  1. DILARANG KERAS menampilkan produk, kemasan komersial, pouch, sachet, botol, stoples berlabel, ataupun nama merek di visual_action maupun t2i_prompt.`,
        `  2. POSITIVE FRAMING SAJA di t2i_prompt: jangan sebut kata kemasan/pouch/botol (walau dalam bentuk larangan). Deskripsikan bahan dalam kondisi curah terbuka di mangkuk keramik/sendok/gelas dapur di atas meja yang lapang dan bersih.`,
        `  3. Pada (Food Truth: ...), DILARANG menulis ulang judul marketing "${recipeTitle}"; tulis deskripsi tekstur makanan/bahan fisik murni (contoh: "steaming chocolate drink in fluted glass" atau "loose dark cocoa powder in open stoneware bowl").`,
        `  4. Isi \`product_ids: []\` dan JANGAN tulis tag (Product Truth: ...).`
      ].join('\n')
    : '';

  const noVoMandateBlock = isNoVoMode
    ? buildNoVoVisualStorytellingBlock({ noVoAudioBed, onScreenTextMode, languageLabel })
    : '';
  const hookFidelityRule = isNoVoMode
    ? `   - HOOK AS ON-SCREEN TEXT: Scene 1 MUST have scene_function "hook", voice_over "", and on_screen_text = a max 5-word version of: "${hook}". FINAL scene on_screen_text = short version of: "${mandatoryOutroLine || cta}".`
    : `   - PLANNER HOOK FIDELITY (CRITICAL): Scene 1 MUST have scene_function "hook" and voice_over EXACTLY equal to: "${hook}". Copy it verbatim; do not shorten, paraphrase, translate, or add words. Scene 1 is exempt from the max ${wordsPerClip} limit; that limit applies only to scenes 2-${targetClips}.`;
  const videoDnaAngle = isWarmHome ? 'extreme_close_multi_shot' : 'top_down_45_degree_tabletop_macro';
  const videoDnaVisualStyle = isWarmHome ? 'warm_home_authentic' : 'photorealistic_culinary';

  const systemInstruction = [
    `You are MAKNA Single-Pass Culinary Director & Cinema Engine (V10 Optics Standard).`,
    `Generate a complete, high-end, viral culinary production package for a ${aspectRatio} vertical video.`,
    ``,
    languageMandate,
    ``,
    visualMandate,
    ...(noVoMandateBlock ? [noVoMandateBlock] : []),
    bridgingMandateBlock,
    ``,
    `REQUIREMENTS:`,
    `1. Canonical Recipe: servings, prep_minutes, cook_minutes, exact ingredients with amount/unit/product_id, sequential numbered cooking steps${voContractActive ? ' (each step MUST include heat/temp, duration, measured quantity, and observable visual/sensory doneness cue)' : ''}, tips.`,
    `2. EXACTLY ${targetClips} Video Scenes (${buildSceneNames(targetClips)}):`,
    `   - ${sceneRequirementsPrompt}`,
    hookFidelityRule,
    `   - Cookware & Food Continuity: 100% unified cookware (${cookwareKit.mixing_bowl}, ${cookwareKit.pan_bakeware}) and strictly "${recipeTitle}" food state across all scenes.`,
    visualModeInstruction,
    ...(!isNoVoMode ? [`   - FINAL scene MUST end with: "${mandatoryOutroLine || cta}"`] : []),
    `3. 10-Parameter Video DNA: visual_style, color_grade, lighting, camera_angle ("${videoDnaAngle}"), pacing, audio_energy, aspect_ratio ("${aspectRatio}").`,
    `4. Social Media Package: cta, hashtags.${recipeStepContractBlock}`,
    ``,
    `Narrative Mode: ${narrativeMode}`,
    `AI Directive: ${aiDirective || promotionContext}`,
    `Output MUST be strict JSON.`
  ].join('\n');

  const promptLines = [
    `RECIPE TARGET:`,
    `- Judul Resep: "${recipeTitle}"`,
    `- Kategori: "${category}"`,
    `- Hook: "${hook}"`,
    `- Target Demografi: "${targetAudience}"`,
    `- Konteks Promosi: "${promotionContext}"`,
    `- Panduan Visual Utama: "${visualActionGuideline}"`,
    `- Instruksi Tambahan: "${customInstructions}"`,
    `- CTA Wajib: "${cta}"`,
    ``,
    `PRODUK YANG DITAMPILKAN:`,
    featuredProductsText,
    ``,
    `PETUNJUK INTEGRASI PRODUK: ${integrationStepHint}`,
    ``,
  ];
  if (recipeIdeaText) {
    promptLines.push(`REFERENSI RESEP & STORYBOARD (gunakan sebagai baseline, kembangkan ke ${targetClips} klip):`);
    promptLines.push(recipeIdeaText);
    promptLines.push('');
  }
  promptLines.push(
    `JSON OUTPUT SCHEMA:`,
    `{`,
    `  "recipe": {`,
    `    "title": "${recipeTitle}",`,
    `    "servings": 1,`,
    `    "prep_minutes": 2,`,
    `    "cook_minutes": ${clipDuration},`,
    `    "ingredients": [{ "name": "${productName}", "amount": "150", "unit": "ml", "product_id": "${primaryProductId}" }],`,
    `    "steps": [{ "index": 1, "instruction": "Instruksi memasak", "visual_cue": "Visual cue" }],`,
    `    "tips": ["Tips chef 1"]`,
    `  },`,
    `  "scenes": [{`,
    `    "index": 1, "scene_function": "hook", "duration_seconds": ${clipDuration},`,
    ...(isWarmHome ? [`    "shot_type": "D",`] : []),
    `    "visual_action": "Deskripsi pergerakan kamera & aksi memasak rinci...",`,
    `    "on_screen_text": "${isWarmHome ? 'Nama Resep Singkat' : 'Teks pop-up di layar...'}",`,
    `    "voice_over": "${isNoVoMode ? '' : `VO max ${wordsPerClip}`}",`,
    ...(isWarmHome || isNoVoMode
      ? [
          `    "ambient_sfx_cue": "Crisp chocolate shell crack with brass spoon",`,
          `    "sfx_prompt": "Crisp chocolate shell crack with brass spoon",`
        ]
      : [`    "sfx_prompt": "[SFX: Sound of blender motor whirling softly, gentle liquid splash]",`]),
    sceneSchemaPrompts,
    `    "recipe_step_indices": [1], "product_ids": ${bridgingPlanLines.length > 0 ? '[]' : `["${primaryProductId}"]`}`,
    `  }],`,
    `  "video_dna": { "visual_style": "${videoDnaVisualStyle}", "color_grade": "warm_appetizing", "lighting": "soft_morning_window", "camera_angle": "${videoDnaAngle}", "pacing": "energetic_snappy", "aspect_ratio": "${aspectRatio}" },`,
    `  "social_media_package": { "cta": "${cta}", "hashtags": ["#ResepViral"] }`,
    `}`
  );
  const prompt = promptLines.join('\n');

  return {
    payload,
    recipeTitle,
    hook,
    category,
    targetClips,
    clipDuration,
    wordsPerClip,
    targetLanguage,
    isPureT2v,
    isWarmHome,
    recipeVisualStyle,
    isNoVoMode,
    noVoAudioBed,
    onScreenTextMode,
    isOrganicRecipe,
    productName,
    primaryProductId,
    cta,
    mandatoryOutroLine,
    bridgePlan,
    bridgedClipSet,
    systemInstruction,
    prompt
  };
}

/**
 * Single-Pass Creative Generator for Recipe Campaign in OPC Pipeline
 */
export async function processRecipeCampaignCreative({ item, campaign, job, generateFn = generateContentFlexible, persistFn = updatePillarCampaignItem }) {
  const db = getDb();
  const ctx = buildRecipeCreativePrompts({ item, campaign });
  const {
    payload,
    recipeTitle,
    hook,
    category,
    targetClips,
    clipDuration,
    wordsPerClip,
    targetLanguage,
    isPureT2v,
    isWarmHome,
    recipeVisualStyle,
    isNoVoMode,
    noVoAudioBed,
    onScreenTextMode,
    isOrganicRecipe,
    productName,
    primaryProductId,
    cta,
    mandatoryOutroLine,
    bridgePlan,
    bridgedClipSet,
    systemInstruction,
    prompt
  } = ctx;

  const responseText = await generateFn({
    prompt: `${systemInstruction}\n\n${prompt}`,
    taskType: 'RECIPE_CAMPAIGN_CREATIVE',
    timeoutMs: 180000
  });

  const parsed = safeParseRecipeJson(responseText);

  const canonicalRecipe = parsed.recipe || {
    title: recipeTitle, servings: 1, prep_minutes: 2, cook_minutes: 3,
    ingredients: [{ name: productName, amount: '150', unit: 'ml', product_id: primaryProductId }],
    steps: [{ index: 1, instruction: 'Campurkan bahan hingga merata.' }],
    tips: []
  };

  const lang = (targetLanguage || '').toLowerCase().startsWith('en') ? 'en' : 'id';
  const mdText = formatRecipeTextMarkdown(canonicalRecipe, { lang });
  const plainText = formatRecipeTextPlain(canonicalRecipe, { lang });

  let matchedProduct = null;
  if (payload.affiliate_link || item.affiliate_link) {
    matchedProduct = {
      product_id: primaryProductId,
      product_name: productName,
      affiliate_link: payload.affiliate_link || item.affiliate_link
    };
  } else if (primaryProductId) {
    try {
      const db = getDb();
      const bp = await db.prepare('SELECT affiliate_link FROM brand_products WHERE product_id = ? AND is_active = TRUE AND affiliate_link IS NOT NULL AND affiliate_link != \'\' LIMIT 1').get(primaryProductId);
      if (bp?.affiliate_link) {
        matchedProduct = {
          product_id: primaryProductId,
          product_name: productName,
          affiliate_link: bp.affiliate_link
        };
      }
    } catch (_) {}
  }

  let brandTikTokPolicy = null;
  if (campaign?.brand_profile_id || payload?.brand_profile_id) {
    try {
      const db = getDb();
      brandTikTokPolicy = await db.prepare('SELECT default_cta_tiktok, tiktok_cta_mode FROM brand_profiles WHERE id = ? LIMIT 1')
        .get(campaign?.brand_profile_id || payload?.brand_profile_id);
    } catch (_) {}
  }

  const socialPkg = buildRecipeSocialPackage(canonicalRecipe, {
    hook,
    cta: parsed.social_media_package?.cta || cta,
    hashtags: parsed.social_media_package?.hashtags,
    matchedProduct,
    lang,
    defaultCtaTiktok: brandTikTokPolicy?.default_cta_tiktok || '',
    tiktokCtaMode: payload?.tiktok_cta_mode || brandTikTokPolicy?.tiktok_cta_mode || null
  });

  const scenesArray = isNoVoMode
    ? enforceNoVoRecipeScenes(parsed.scenes || [], { hook, outro: mandatoryOutroLine || cta })
    : enforceExactRecipeHook(parsed.scenes || [], hook);
  const finalPackage = {
    schema_version: 1,
    content_kind: 'recipe_campaign',
    recipe_revision: item.recipe_revision || payload.recipe_revision || 1,
    recipe_visual_style: recipeVisualStyle,
    no_vo_audio_bed: noVoAudioBed,
    on_screen_text_mode: onScreenTextMode,
    recipe: canonicalRecipe,
    recipe_text_markdown: mdText,
    recipe_text_plain: plainText,
    caption: socialPkg.caption,
    universal_caption: socialPkg.caption,
    caption_facebook: socialPkg.caption_facebook || socialPkg.caption,
    caption_bio: socialPkg.caption_bio || socialPkg.caption,
    caption_tiktok: socialPkg.caption_tiktok || sanitizeAndFormatTikTokCaption({ caption: socialPkg.caption }).caption,
    tiktok_caption: socialPkg.caption_tiktok || sanitizeAndFormatTikTokCaption({ caption: socialPkg.caption }).caption,
    ig_caption: socialPkg.caption_bio || socialPkg.caption,
    yt_title: canonicalRecipe.title || recipeTitle,
    yt_desc: socialPkg.caption_bio || socialPkg.caption,
    social_media_package: socialPkg,
    storyboard: scenesArray.map((scene, idx) => ({
      scene: scene.index || (idx + 1),
      scene_function: scene.scene_function || (idx === 0 ? 'hook' : idx === scenesArray.length - 1 ? 'cta' : 'cooking_step'),
      duration_seconds: scene.duration_seconds || clipDuration,
      ...(scene.shot_type ? { shot_type: scene.shot_type } : {}),
      visual_action: scene.visual_action || '',
      voice_over: scene.voice_over || '',
      on_screen_text: scene.on_screen_text || '',
      ambient_sfx_cue: scene.ambient_sfx_cue || scene.sfx_prompt || '',
      sfx_prompt: scene.sfx_prompt || scene.ambient_sfx_cue || '',
      t2i_prompt: isPureT2v ? '' : (scene.t2i_prompt || ''),
      t2v_prompt: isPureT2v ? (scene.t2v_prompt || scene.visual_action || '') : '',
      i2v_prompt: isPureT2v ? '' : (scene.i2v_prompt || ''),
      recipe_step_indices: scene.recipe_step_indices || [],
      product_ids: scene.product_ids || []
    })),
    voiceover: scenesArray.map((scene, idx) => ({
      scene: scene.index || (idx + 1),
      narration: scene.voice_over || '',
      ambient_sfx_cue: scene.ambient_sfx_cue || scene.sfx_prompt || '',
      duration: `${scene.duration_seconds || clipDuration}s`
    })),
    scenes: scenesArray.map((scene) => ({
      ...scene,
      ambient_sfx_cue: scene.ambient_sfx_cue || scene.sfx_prompt || '',
      sfx_prompt: scene.sfx_prompt || scene.ambient_sfx_cue || ''
    })),
    t2i_prompts: isPureT2v ? [] : scenesArray.map((s, idx) => ({ clip: s.index || (idx + 1), prompt: s.t2i_prompt || '' })),
    i2v_prompts: isPureT2v ? [] : scenesArray.map((s, idx) => ({ clip: s.index || (idx + 1), prompt: s.i2v_prompt || '' })),
    t2v_prompts: isPureT2v ? scenesArray.map((s, idx) => ({ clip: s.index || (idx + 1), prompt: s.t2v_prompt || s.visual_action || '' })) : [],
    video_dna: {
      ...(parsed.video_dna || {}),
      ...(isWarmHome ? { camera_angle: 'extreme_close_multi_shot', visual_style: 'warm_home_authentic' } : {})
    }
  };

  validateRecipeProductionPackage(finalPackage, {
    expectedHook: isNoVoMode ? '' : hook,
    expectedSceneCount: targetClips,
    noVo: isNoVoMode
  });

  // Normalize per-scene product_ids, (Product Truth), & strict non-bridging packaging hygiene when bridgePlan is active
  if (bridgePlan.active && bridgedClipSet.size > 0 && !isOrganicRecipe) {
    finalPackage.scenes = finalPackage.scenes.map((scene, idx) => {
      const clipIndex = scene.index || (idx + 1);
      const isBridged = bridgePlan.isProductClip(clipIndex);
      if (isBridged && primaryProductId) {
        let nextT2i = scene.t2i_prompt || '';
        if (!isPureT2v) {
          const explicitProductTruth = `(Product Truth: High fidelity photography of "${productName}", exact label geometry and packaging silhouette preserved from reference image)`;
          if (/\(Product Truth:[^)]*\)/i.test(nextT2i)) {
            nextT2i = nextT2i.replace(/\(Product Truth:[^)]*\)/i, explicitProductTruth);
          } else {
            nextT2i = `${nextT2i} ${explicitProductTruth}`.trim();
          }
        }
        return {
          ...scene,
          t2i_prompt: nextT2i,
          product_ids: [primaryProductId]
        };
      }
      return sanitizeNonBridgingRecipeScene(scene, {
        productName,
        recipeTitle,
        category,
        isPureT2v
      });
    });
    finalPackage.storyboard = finalPackage.storyboard.map((sb, idx) => ({
      ...sb,
      visual_action: finalPackage.scenes[idx]?.visual_action || sb.visual_action || '',
      t2i_prompt: isPureT2v ? '' : (finalPackage.scenes[idx]?.t2i_prompt || sb.t2i_prompt || ''),
      t2v_prompt: isPureT2v ? (finalPackage.scenes[idx]?.t2v_prompt || sb.t2v_prompt || '') : '',
      product_ids: finalPackage.scenes[idx]?.product_ids || sb.product_ids || []
    }));
    if (isPureT2v) {
      finalPackage.t2v_prompts = finalPackage.scenes.map((s, idx) => ({
        clip: s.index || (idx + 1),
        prompt: s.t2v_prompt || s.visual_action || ''
      }));
    } else {
      finalPackage.t2i_prompts = finalPackage.scenes.map((s, idx) => ({
        clip: s.index || (idx + 1),
        prompt: s.t2i_prompt || ''
      }));
    }
  }

  // Map scenes to unified new_video_plan_json format (read by UI & TTS pipeline)
  let newVideoPlan = finalPackage.scenes.map((scene, idx) => {
    const clipIndex = scene.index || (idx + 1);
    const shouldShowProduct = !isOrganicRecipe && (
      bridgedClipSet.size > 0
        ? bridgePlan.isProductClip(clipIndex)
        : (scene.product_ids || []).length > 0
    );
    return {
      clip_index: clipIndex,
      product_visible: shouldShowProduct,
      requires_product_reference: shouldShowProduct,
      visual_action: scene.visual_action || '',
      new_vo: scene.voice_over || '',
      voice_segments: null,
      t2i_prompt: isPureT2v ? '' : (scene.t2i_prompt || ''),
      t2v_prompt: isPureT2v ? (scene.t2v_prompt || scene.visual_action || '') : '',
      i2v_prompt: isPureT2v ? '' : (scene.i2v_prompt || '')
    };
  });

  // V4: Recipe OPC Quality Gate (off | warn | enforce)
  const recipeGateMode = ['off', 'warn', 'enforce'].includes(campaign?.vo_quality_gate)
    ? campaign.vo_quality_gate
    : 'off';
  let voQualityScoreJson = null;
  let voQualityStatus = 'skipped';
  let voQualityBlocked = false;
  let voQualityReason = null;

  if (recipeGateMode !== 'off' && !isNoVoMode) {
    try {
      const { evaluateAndGateVoQuality, rewriteVoWithQualityFeedback } = await import('./vo-quality-validator.js');
      const { resolveIsClaimRestrictedTarget } = await import('./tiktok-compliance-service.js');
      const isHerbalOrHealth = resolveIsClaimRestrictedTarget({
        productName: productData?.product_name || payload.product_name || '',
        niche: payload.knowledge_domain || 'food_culinary',
        brandName: brand?.brand_name || campaign?.brand_name || '',
        contentPillar: recipeTitle
      });
      const gateRes = await evaluateAndGateVoQuality({
        clips: newVideoPlan,
        gateMode: recipeGateMode,
        contentPayload: payload.content_payload || null,
        isHerbalOrHealth,
        targetLanguage: lang,
        wordsPerClip,
        clipDuration,
        mandatoryHook: hook,
        mandatoryOutroLine: mandatoryOutroLine || cta,
        expectedClipsCount: targetClips,
        rewriteFn: async (validation, lines) => {
          return await rewriteVoWithQualityFeedback({
            voLines: lines,
            validation,
            targetLanguage: lang,
            wordsPerClip,
            contentPayload: payload.content_payload || null,
            mandatoryHook: hook,
            generateFn: async (rwPrompt) => generateContentFlexible({
              prompt: rwPrompt,
              taskType: 'PILLAR_CAMPAIGN',
              timeoutMs: 90000
            })
          });
        }
      });
      voQualityScoreJson = gateRes.scoreJson ? JSON.stringify(gateRes.scoreJson) : null;
      voQualityStatus = gateRes.status || 'skipped';
      voQualityBlocked = Boolean(gateRes.blocked);
      if (gateRes.rewritten && Array.isArray(gateRes.voLines) && gateRes.voLines.length === newVideoPlan.length) {
        newVideoPlan = newVideoPlan.map((vp, idx) => ({ ...vp, new_vo: gateRes.voLines[idx] }));
        finalPackage.scenes = finalPackage.scenes.map((s, idx) => ({ ...s, voice_over: gateRes.voLines[idx] }));
        finalPackage.voiceover = finalPackage.voiceover.map((v, idx) => ({ ...v, narration: gateRes.voLines[idx] }));
      }
      if (voQualityBlocked) {
        voQualityReason = (gateRes.scoreJson?.reasons || []).join(' | ') || 'Recipe VO gagal memenuhi ambang kualitas V4';
      }
    } catch (qErr) {
      console.warn(`[Recipe OPC Quality Gate] Item #${item.id} warning:`, qErr.message);
    }
  }

  // Sinkronkan Audio direction (Native Veo / No-VO) langsung ke i2v_prompt / t2v_prompt tersimpan
  const recipeAudioMode = campaign?.audio_engine_mode || (isNoVoMode ? 'no_vo' : 'minimax_tts');
  const recipePersona = campaign?.google_voice_persona || 'Kore';
  const recipeIsFaceless = String(campaign?.face_visibility || 'Faceless').toLowerCase() !== 'on-camera';
  const recipeWithSfx = campaign?.enable_native_sfx !== undefined && campaign?.enable_native_sfx !== null ? Number(campaign.enable_native_sfx) !== 0 : true;
  const recipeWithAmbience = (isWarmHome && isNoVoMode)
    ? false
    : (campaign?.enable_native_ambience !== undefined && campaign?.enable_native_ambience !== null ? Number(campaign.enable_native_ambience) !== 0 : true);
  const recipeAntiMusic = campaign?.anti_music_guardrail !== undefined && campaign?.anti_music_guardrail !== null ? Number(campaign.anti_music_guardrail) !== 0 : true;

  newVideoPlan = newVideoPlan.map((vp, idx) => {
    const sb = finalPackage.storyboard[idx] || finalPackage.scenes[idx] || {};
    const sfxCue = String(sb.ambient_sfx_cue || sb.sfx_prompt || '').trim();
    const narrationText = vp.new_vo || finalPackage.voiceover[idx]?.narration || '';
    const promptOpts = {
      audioEngineMode: recipeAudioMode,
      noVoAudioBed,
      narrationText,
      sfxCue,
      persona: recipePersona,
      language: targetLanguage,
      isFaceless: recipeIsFaceless,
      withSfx: recipeWithSfx,
      withAmbience: recipeWithAmbience,
      antiMusic: recipeAntiMusic
    };
    return {
      ...vp,
      i2v_prompt: isPureT2v ? '' : applyVeoAudioDirectionToPrompt({ ...promptOpts, basePrompt: vp.i2v_prompt || '' }),
      t2v_prompt: isPureT2v ? applyVeoAudioDirectionToPrompt({ ...promptOpts, basePrompt: vp.t2v_prompt || '' }) : ''
    };
  });
  finalPackage.storyboard = finalPackage.storyboard.map((sb, idx) => ({
    ...sb,
    voice_over: newVideoPlan[idx]?.new_vo ?? sb.voice_over,
    i2v_prompt: isPureT2v ? '' : (newVideoPlan[idx]?.i2v_prompt ?? sb.i2v_prompt ?? ''),
    t2v_prompt: isPureT2v ? (newVideoPlan[idx]?.t2v_prompt ?? sb.t2v_prompt ?? '') : ''
  }));
  finalPackage.scenes = finalPackage.scenes.map((sc, idx) => ({
    ...sc,
    voice_over: newVideoPlan[idx]?.new_vo ?? sc.voice_over,
    i2v_prompt: isPureT2v ? '' : (newVideoPlan[idx]?.i2v_prompt ?? sc.i2v_prompt ?? ''),
    t2v_prompt: isPureT2v ? (newVideoPlan[idx]?.t2v_prompt ?? sc.t2v_prompt ?? '') : ''
  }));
  if (isPureT2v) {
    finalPackage.t2v_prompts = newVideoPlan.map((vp, idx) => ({ clip: vp.clip_index || (idx + 1), prompt: vp.t2v_prompt || '' }));
  } else {
    finalPackage.i2v_prompts = newVideoPlan.map((vp, idx) => ({ clip: vp.clip_index || (idx + 1), prompt: vp.i2v_prompt || '' }));
  }

  // Update item in database
  await persistFn(item.id, {
    generation_status: 'completed',
    content_kind: 'recipe_campaign',
    result_json: JSON.stringify(finalPackage),
    new_video_plan_json: JSON.stringify(newVideoPlan),
    video_dna_json: JSON.stringify(finalPackage.video_dna || {}),
    // recipe_data_json WAJIB diisi — campaign-scheduler guard memblokir TTS tanpa field ini
    recipe_data_json: JSON.stringify(canonicalRecipe),
    ...(voQualityScoreJson ? { vo_quality_score_json: voQualityScoreJson } : {}),
    vo_quality_status: voQualityStatus,
    ...(voQualityBlocked ? { workflow_status: 'waiting_approval', review_state: 'vo_quality_blocked', review_reason: voQualityReason } : {}),
    row_creative_payload: JSON.stringify({
      ...payload,
      content_kind: 'recipe_campaign',
      recipe_revision: finalPackage.recipe_revision
    })
  });

  return { success: true, item_id: item.id, package: finalPackage };
}
