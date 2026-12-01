export const RECIPE_VISUAL_STYLES = ['default', 'warm_home_close_sequential'];

export function normalizeRecipeVisualStyle(v) {
  return RECIPE_VISUAL_STYLES.includes(v) ? v : 'default';
}

export function isWarmHomeStyle(v) {
  return normalizeRecipeVisualStyle(v) === 'warm_home_close_sequential';
}

export const WARM_HOME_SHOT_TYPES = {
  A: 'Top-down 90deg bowl-fill: locked-off overhead shot, bowl rim almost touching frame edges, contents fill 80-90% of frame',
  B: 'Low 30deg pour close-up: locked-off low angle, receiving vessel fills ~70% of frame, pour stream centered',
  C: 'Extreme texture macro: lens almost touching solid food, batter, toppings, or finished drink, food fills 90-100% of frame, background fully blurred (NEVER use Shot C for an operating blender or motor appliance)',
  D: 'Hand-to-lens at counter height: fingers lift, crack, squish, or pull apart the food toward the lens, food fills ~70% of frame',
  E: 'Serving shot 30-45deg: spoon or fork entering the dish to crack/scoop/cut, dish fills ~70% of frame'
};

export const WARM_HOME_DEFAULTS = {
  environment: 'on a warm wooden countertop or end-grain cutting board in a tidy home kitchen, heavily blurred background with small ingredient bowls, glass jars, linen towel, window light, and indoor plant',
  lighting: 'soft natural side window daylight, warm appetizing tones, gentle soft shadows',
  optics: 'high-end smartphone footage, natural authentic home-kitchen look, locked-off stable camera framing, shallow depth of field',
  props: 'brass/gold spoons, ceramic, clear glass or warm wooden bowls, glass jars, unbleached parchment paper, linen towel, scattered raw ingredients as natural background garnish'
};

/**
 * Build sequential scene outline for warm home close-up ASMR recipes.
 * Adapts to clip counts (6, 8, 10, or generic) and no-cook vs cooked recipes.
 */
export function buildWarmHomeSceneNames(n = 8, { isNoCook = false } = {}) {
  const count = Number(n) || 8;
  const bridgeLabel = isNoCook
    ? 'Chilling/Setting Bridge (into fridge or freezer -> thickened/chilled state in same vessel)'
    : 'Heat/Cook Bridge (oven-mitted hands into/out of oven or simmering pot, visible steam)';

  if (count <= 4) {
    return `Hook Teaser (finished dish sensory close-up), Grouped Ingredients Pour (same bowl), Mixing & Transfer + ${bridgeLabel}, Final Serving (matching Hook angle)`;
  }
  if (count <= 6) {
    return [
      'Hook Teaser (finished dish sensory cut/crack/scoop)',
      'Base & Wet Ingredients Pour (1-2 ingredients in order into same bowl)',
      'Mixing Until Texture Changes & Add-ins',
      'Transfer to Pan/Glass & Topping Sprinkle',
      bridgeLabel,
      'Final Serving (same dish as Hook from different angle)'
    ].join(', ');
  }
  if (count <= 8) {
    return [
      'Hook Teaser (finished dish sensory crack/cut/ooze/scoop)',
      'Stage 1 Ingredients Pour (1-2 base ingredients in recipe order into empty bowl)',
      'Stage 2 Ingredients Pour (next ingredients added into the SAME bowl)',
      'Mixing Action (whisk/spatula until texture visibly changes)',
      'Mix-ins & Folding (chocolate chips/berries/fillings folded into same bowl)',
      'Transfer to Cooking/Serving Vessel & Topping Sprinkle (bridge start)',
      bridgeLabel,
      'Final Serving (matching Hook dish from another close angle)'
    ].join(', ');
  }
  const extraSteps = Array.from({ length: count - 8 }, (_, idx) => `Extra Sequential Step ${idx + 1}`).join(', ');
  return [
    'Hook Teaser (finished dish sensory crack/cut/ooze/scoop)',
    'Stage 1 Ingredients Pour (same bowl)',
    'Stage 2 Ingredients Pour (same bowl)',
    'Mixing Until Texture Changes',
    'Mix-ins & Folding',
    extraSteps,
    'Transfer to Vessel & Topping Sprinkle',
    bridgeLabel,
    'Final Serving (matching Hook dish from another close angle)'
  ].filter(Boolean).join(', ');
}

export function buildWarmHomeMicroPacing(clipDuration = 4) {
  const dur = Number(clipDuration) || 4;
  return `0.0s-${dur}.0s: (locked-off stable close camera, brisk single continuous action starting from the exact end state of the previous clip)`;
}

/**
 * Resolve dish-aware cookware overrides for warm_home_close_sequential so loaves, pies,
 * puddings, and jarred recipes keep natural vessel geometry across all clips.
 */
export function resolveWarmHomeCookwareOverride(category = '', title = '') {
  const lower = `${category || ''} ${title || ''}`.toLowerCase();
  if (/loaf|bolu|banana bread|cake loaf/i.test(lower)) {
    return {
      mixing_bowl: 'warm wooden or clear glass mixing bowl',
      pan_bakeware: 'rectangular metal loaf pan lined with unbleached parchment paper',
      plating_vessel: 'minimalist matte cream ceramic dessert plate'
    };
  }
  if (/pie|tart|galette/i.test(lower)) {
    return {
      mixing_bowl: 'warm wooden or matte cream ceramic mixing bowl',
      pan_bakeware: 'round dark springform pie pan lined with unbleached parchment paper',
      plating_vessel: 'minimalist matte cream ceramic dessert plate'
    };
  }
  if (/puding|pudding|chia|parfait|mousse|tiramisu|yogurt/i.test(lower)) {
    return {
      mixing_bowl: 'clear glass mixing bowl with visible ingredients',
      pan_bakeware: 'short wide clear glass dessert tumbler or parchment-lined chilling tray',
      plating_vessel: 'short wide clear glass dessert tumbler with brass/gold spoon'
    };
  }
  if (/acar|pickle|ferment|jar|stoples/i.test(lower)) {
    return {
      mixing_bowl: 'clear glass prep bowl and stainless mesh strainer',
      pan_bakeware: 'clear clamp-lid glass storage jar',
      plating_vessel: 'clear glass serving bowl with small wooden-handle spoon'
    };
  }
  return null;
}

export function buildWarmHomeStyleMandate({ clipDuration = 4, targetClips = 8, isNoVo = true } = {}) {
  const dur = Number(clipDuration) || 4;
  const clips = Number(targetClips) || 8;
  const headerLine = isNoVo
    ? 'RECIPE VISUAL STYLE: WARM HOME KITCHEN — EXTREME CLOSE & SEQUENTIAL (ASMR, NO VOICE-OVER)'
    : 'RECIPE VISUAL STYLE: WARM HOME KITCHEN — EXTREME CLOSE & SEQUENTIAL (VOICE-OVER SYNCED)';
  const audioLine = isNoVo
    ? `- AUDIO: NO voice-over, NO music. Every clip MUST specify dry, crisp, contact-based ASMR foley in ambient_sfx_cue (e.g. "crisp chocolate shell crack with brass spoon", "dry sugar pour into wooden bowl, melted butter stream", "thick creamy swirl in glass"). NEVER write "blender whirring", "motor hum", "electrical buzz", or "room tone" unless a running motor base is visibly operating on screen.`
    : `- AUDIO & VO SYNC: Voice-over is ACTIVE according to the Workflow Audio settings above — align each close-up step smoothly with the spoken VO pacing while keeping crisp natural foley cues in SFX.`;
  const textLine = isNoVo
    ? `- ON-SCREEN TEXT: max 5 words, upper third, clean minimal text never covering food. Scene 1 = short recipe name/hook; key ingredient/temp scenes = short measurement; final scene = short CTA. Leave on_screen_text as "" on middle mixing/transfer clips that do not need text.`
    : `- ON-SCREEN TEXT: Keep any overlay text concise and cleanly positioned so it never covers the close-up food action; follow active finishing/caption settings.`;
  return [
    headerLine,
    `- ONE BRISK ACTION PER CLIP (${clips} clips x ${dur}s): each ${dur}-second clip has a locked-off stable close camera (no jarring panning/zooming) showing brisk, natural motion. Every clip STARTS from the exact end state of the previous clip (same vessel, same contents, only added or transformed).`,
    `- SENSORY HOOK & FINALE: Scene 1 & final Scene MUST show a specific tactile money-shot close to lens (spoon pressing crust into molten ooze, breaking crisp chocolate shell, pulling apart moist crumb, or snapping frozen cluster) from two complementary angles.`,
    `- SEQUENCE & GROUPED INGREDIENTS: Follow the real recipe order. In early ingredient clips, 1-2 compatible ingredients may enter briskly in sequence into the SAME bowl so all key recipe steps fit cleanly without rushing. Include a close-up garnish/topping sprinkle before baking/setting or before serving, and ALWAYS include a concrete physical bridge for raw->cooked/chilled transitions (oven-mitted hands into/out of oven, tray into/out of freezer, simmering pot with rising steam, or thickened texture check in the same bowl).`,
    `- CAMERA DISTANCE (MANDATORY, pick ONE shot_type A-E per clip, NEVER a wide shot of the whole table or kitchen; for operating blender/appliance scenes use counter-height 30deg Shot B or E so the electric motor base and fitted lid remain visible, never Shot C):`,
    `  A) ${WARM_HOME_SHOT_TYPES.A}`,
    `  B) ${WARM_HOME_SHOT_TYPES.B}`,
    `  C) ${WARM_HOME_SHOT_TYPES.C}`,
    `  D) ${WARM_HOME_SHOT_TYPES.D}`,
    `  E) ${WARM_HOME_SHOT_TYPES.E}`,
    `- HANDS: only fingers to wrist visible, natural relaxed movement, neat clean nails without distracting rings. Use clear disposable gloves only when kneading sticky dough; otherwise bare clean hands. No face, no body, no full arms (brand Visual Identity wardrobe rules still apply if configured).`,
    `- LOOK & BOKEH PROPS: ${WARM_HOME_DEFAULTS.optics}. ${WARM_HOME_DEFAULTS.environment}. ${WARM_HOME_DEFAULTS.lighting}. Keep small bowls of upcoming ingredients, glass jars, or scattered nuts/cocoa nibs softly blurred in the background behind the main bowl.`,
    audioLine,
    textLine,
    `- AVOID: wide shots of the whole table or kitchen, luxury catalog studio look, harsh studio lighting, plastic-looking glossy food, stiff robotic hands, or vessels/dishes suddenly changing between clips.`
  ].join('\n');
}

export function isWarmHomeCampaignConfig(...sources) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    if (normalizeRecipeVisualStyle(src.recipe_visual_style || src.recipeVisualStyle) === 'warm_home_close_sequential') {
      return true;
    }
    if (src.video_dna?.visual_style === 'warm_home_authentic') {
      return true;
    }
  }
  return false;
}

export function buildMultiplierWarmHomeMandate({ clipDuration = 4, targetClips = 8, isNoVo = true } = {}) {
  const dur = Number(clipDuration) || 4;
  const clips = Number(targetClips) || 8;
  const shotCatalog = Object.entries(WARM_HOME_SHOT_TYPES)
    .map(([k, v]) => `  ${k}) ${v}`)
    .join('\n');
  return [
    `WARM HOME CLOSE & SEQUENTIAL MULTIPLIER MANDATE ("Dapur Hangat — Dekat & Runut"):`,
    `- TARGET FORMAT: ${clips} sequential ${dur}s clips in extreme close-up tabletop framing (NO wide kitchen shots).`,
    `- FRAMING CATALOG (pick ONE shot_type per clip, fill 70-100% of 9:16 frame):\n${shotCatalog}`,
    `- SEQUENTIAL ACTION CONTINUITY: Adapt the Original Storyboard steps into concrete chronological cooking actions — Clip 1 is a tactile close-up teaser of the FINISHED dish/result; Clip 2..${Math.max(2, clips - 1)} execute steps in real culinary order (one physical move per clip, matching vessel from previous clip, mandatory physical heat/chill transition clip when raw turns cooked/set); final clip serves the finished result from a fresh close angle.`,
    `- COOKWARE & BLENDER COMPLETENESS: Keep locked cookware palette identical across clips; if using a blender/chopper/mixer, always describe complete countertop unit with electric motor base + rotary dial + fitted lid while operating.`,
    buildWarmHomeStyleMandate({ clipDuration: dur, targetClips: clips, isNoVo })
  ].join('\n');
}
