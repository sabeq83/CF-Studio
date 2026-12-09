import { sanitizeProductTitle, sanitizeProductUsp } from './product-sanitizer.js';
import { PRODUCT_TRUTH_DEFINITIONS } from './product-truth-language.js';
import { getMicroPacingTemplate, getMicroPacingSegmentCount } from './words-per-clip-presets.js';
import { allocateClipsByAngleBeats, buildVisualIdentityPromptSection } from './visual-identity-allocator.js';
import { buildSceneBrief } from './scene-brief.js';
import { resolvePromptInstructions } from './prompt-instructions.js';
import { buildCartoonKBList } from './kb-routing.js';
import { getDemographicInstruction } from './demographic-constants.js';
import { getRecipeMandateSection, YT_SHORTS_HIGH_CTR_TITLE_MANDATE, cleanYoutubeTitle } from './content-format-constants.js';
import { buildDynamicStoryCurveGuideline } from './kb/dynamic-story-curve.js';
import { resolveHealthMetaphor } from './health-metaphors.js';
import { METAPHOR_WORLD_KITS, buildMetaphorWorldKitSection, resolveProductForm, renderReactionBeat } from './metaphor-world-kits.js';
import {
  hasAnyMetaphorPolicyOverride,
  buildMetaphorWorldTupleNotice,
  buildMetaphorWorldTupleExpansion,
  metaphorMandateHeader,
  resolveVideoVariety,
  presenceTruthTuple,
  cleanSceneTuple,
} from './metaphor-policy.js';
import { cleanHookText } from './content-planner-contract.js';
import { resolveBridgePlan, readBridgeInputs, formatProductClipRanges } from './bridging/bridge-plan.js';
import { buildBridgeZoningContract } from './bridging/bridge-prompt-zones.js';
import { shouldInjectMinimaxMicroActing } from './tts-text-sanitizer.js';
import { buildFinishingPlanPromptJson } from './finishing-plan-validator.js';
import {
  BANNED_AI_PHRASES_EN,
  buildClipPlanForTargetClips,
  buildVoProductTruthSummary,
  getTransitionMarkersForLanguage,
  getVagueWordsForLanguage,
  parseContentPayloadJson,
  resolveVoLanguage
} from './vo-content-payload.js';
import { VO_MEDICAL_CLAIM_TERMS, buildTopicComplianceGuidance } from './tiktok-compliance-service.js';
import { isStylizedCharacterVisualConfig, isEnvironmentObjectOnlyVisualConfig } from './visual-identity-contract.js';
import { isCleanTikTokCta, resolveTikTokCtaMode } from './tiktok-caption-sanitizer.js';
import {
  WARM_HOME_DEFAULTS,
  buildMultiplierWarmHomeMandate,
  buildWarmHomeMicroPacing,
  isWarmHomeCampaignConfig
} from './recipe-visual-styles.js';

function buildTikTokCaptionPromptInstruction({ brandProfile = null, campaignData = null, targetLanguage = 'id-ID' } = {}) {
  const isEn = String(targetLanguage || 'id-ID').toLowerCase().startsWith('en');
  const rawDefaultCta = brandProfile?.default_cta_tiktok || campaignData?.default_cta_tiktok || '';
  const cleanDefaultCta = isCleanTikTokCta(rawDefaultCta) ? String(rawDefaultCta).trim() : '';
  const mode = resolveTikTokCtaMode({
    explicitMode: campaignData?.tiktok_cta_mode || campaignData?._rowPayload?.tiktok_cta_mode || null,
    brandProfile: brandProfile || (cleanDefaultCta ? { default_cta_tiktok: cleanDefaultCta } : null)
  });

  const negativeRule = isEn
    ? 'STRICT PROHIBITION: NEVER mention "bio", "link in bio", "link bio", or any external URL.'
    : 'LARANGAN MUTLAK: DILARANG menyebut "bio", "tautan di bio", "link di bio", "link bio", "link in bio", "WA di bio", atau URL eksternal apa pun.';

  if (mode === 'yellow_basket') {
    const ctaHint = cleanDefaultCta
      ? (isEn ? `Use brand closing CTA: "${cleanDefaultCta}" (or direct to the lower-left yellow basket, never bio).` : `Akhiri sebelum hashtags dengan CTA brand: "${cleanDefaultCta}" (atau arahkan ke keranjang kuning kiri bawah, bukan bio).`)
      : (isEn ? 'Direct viewers to the lower-left yellow basket naturally, never bio.' : 'Arahkan penonton ke keranjang kuning kiri bawah secara natural, bukan ke bio.');
    return isEn
      ? `TikTok-exclusive caption. ${negativeRule} ${ctaHint}`
      : `Naskah caption KHUSUS TikTok. ${negativeRule} ${ctaHint}`;
  }

  if (mode === 'organic_engagement') {
    const ctaHint = cleanDefaultCta
      ? (isEn ? `Focus on hook + key value + close before hashtags with official brand engagement CTA: "${cleanDefaultCta}".` : `Fokus hook + ringkasan nilai + akhiri sebelum hashtags dengan CTA engagement resmi brand: "${cleanDefaultCta}".`)
      : (isEn ? 'Focus on hook + key value + save/comment/follow engagement CTA without shopping or basket pitches.' : 'Fokus hook + ringkasan nilai + ajakan simpan/komentar/ikuti akun, tanpa ajakan belanja atau keranjang.');
    return isEn
      ? `TikTok-exclusive caption. ${negativeRule} ${ctaHint}`
      : `Naskah caption KHUSUS TikTok. ${negativeRule} ${ctaHint}`;
  }

  return isEn
    ? `TikTok-exclusive pure content/educational caption. ${negativeRule} No shopping CTA or external links.`
    : `Naskah caption KHUSUS TikTok murni konten/edukasi. ${negativeRule} Tanpa ajakan jualan atau tautan eksternal.`;
}

const isPromptFlagEnabled = (v) => v === true || String(v).toLowerCase() === 'true' || Number(v) === 1;

export function resolvePromptAudioEngineConfig(source = {}, secondary = {}) {
  const modeRaw = source?.audio_engine_mode ?? source?.audioEngineMode ?? secondary?.audio_engine_mode ?? secondary?.audioEngineMode ?? '';
  const enableTtsRaw = source?.enable_tts ?? source?.enableTts ?? secondary?.enable_tts ?? secondary?.enableTts;
  const audioEngineMode = String(modeRaw || '').trim().toLowerCase()
    || (enableTtsRaw === 0 || enableTtsRaw === false ? 'native_veo' : 'minimax_tts');
  const noVoAudioBed = String(
    source?.no_vo_audio_bed ?? source?.noVoAudioBed ?? secondary?.no_vo_audio_bed ?? secondary?.noVoAudioBed ?? 'native_sfx_ambience'
  ).trim().toLowerCase() || 'native_sfx_ambience';
  const onScreenTextMode = String(
    source?.on_screen_text_mode ?? source?.onScreenTextMode ?? secondary?.on_screen_text_mode ?? secondary?.onScreenTextMode ?? 'short_caption_overlay'
  ).trim().toLowerCase() || 'short_caption_overlay';
  return {
    audioEngineMode,
    isNoVoMode: audioEngineMode === 'no_vo',
    noVoAudioBed,
    onScreenTextMode,
  };
}

function buildZeroHumanActionTranslationBlock() {
  return `
========================================================================
🚨 ACTION TRANSLATION MANDATE: DECONSTRUCT -> ZERO-HUMAN (RUANGAN & OBJEK SAJA)
========================================================================
- Kampanye ini menggunakan Visual Identity "environment_object_only" (Ruangan & Objek Saja). DILARANG KERAS menampilkan manusia, wajah, tubuh, tangan, lengan, jari, siluet, bayangan orang, pantulan orang, pakaian, lengan baju, atau manekin di seluruh storyboard maupun prompt visual!
- Jika video referensi/blueprint atau brief sumber memuat aksi manusia (misal: seseorang memegang barang, menyentuh tekstur, berjalan masuk ruangan, membuka kemasan, menuang), WAJIB diterjemahkan menjadi:
  1) Pergerakan kamera sinematik tanpa operator terlihat (slow push-in, smooth lateral pan, orbital macro glide, subtle tilt-down, rack focus).
  2) Dinamika objek, material, atau atmosfer alami mandiri (tirai tipis tertiup angin sepoi-sepoi, berkas sinar matahari bergerak di atas lantai kayu/linen, uap halus naik dari objek hangat, tetesan air atau embun perlahan, perubahan cahaya ruangan pagi ke sore).
- DILARANG menuliskan tuple "(Biometric Anchor: ...)", "(Anchor: ...)", "(Wardrobe: ...)", "(Face Visibility: ...)", ataupun kata kunci manusia ("person", "woman", "man", "hands", "fingers", "sleeves", "hijab", "POV holding") di dalam t2i_prompt, t2v_prompt, maupun i2v_prompt!`;
}

function isDirectShowcaseMode({ narrativeMode = '', bridgeAtClip = 2, targetClips = 4, isBridgingActive = true } = {}) {
  return String(narrativeMode || '').trim() === 'Direct_Showcase'
    || (Boolean(isBridgingActive) && Number(bridgeAtClip) <= 1 && Number(targetClips) <= 2);
}

function buildDirectShowcaseNarrativeRule(targetClips = 2) {
  return `- **Direct_Showcase (Produk Langsung Klip 1 / Shopee 2 Klip)**:
  * Klip Pertama (Klip 1): Hook pembuka & produk target WAJIB langsung terlihat dan diperkenalkan sejak detik pertama (unboxing paket, produk diangkat jelas ke kamera, atau langsung dikenakan try-on). Tarik perhatian audiens dengan poin rasa penasaran atau keunikan fisik produk.
  * ${Number(targetClips) <= 2 ? 'Klip Kedua (Klip 2)' : `Klip 2 s/d ${targetClips}`}: Tunjukkan detail tekstur, fit pemakaian, atau bukti fungsi utama produk secara dekat dan lugas, lalu tutup dengan ajakan ringan (soft CTA) untuk cek keranjang / link produk.`;
}

export function buildNoVoVisualStorytellingBlock({ noVoAudioBed = 'native_sfx_ambience', onScreenTextMode = 'short_caption_overlay', languageLabel = 'Bahasa Indonesia' } = {}) {
  const sfxGuidance = (noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only')
    ? `Mode audio tanpa suara ruang/SFX Veo (${noVoAudioBed}): fokus 100% pada ritme visual sinematik; jangan tuliskan dialog atau ucapan, dan biarkan field "ambient_sfx_cue" berupa deskripsi suasana visual tenang / kosong.`
    : `Fokuskan audio pada efek suara fisik & suasana ruang alami yang realistis di field "ambient_sfx_cue" dan [LAYER 3: SFX] (misal: soft linen rustle, gentle wooden click, warm sunlight breeze, ambient room tone, subtle water pour) — JANGAN pernah menyebut "music", "BGM", atau dialog manusia.`;
  const overlayGuidance = onScreenTextMode === 'off'
    ? `Mode Teks Layar NONAKTIF (off): isi field "on_screen_text" pada tiap klip dengan string kosong ""`
    : `Mode Teks Layar AKTIF (short_caption_overlay): untuk SETIAP klip wajib hasilkan field "on_screen_text" berisi 3-6 kata singkat yang tajam dan editorial dalam ${languageLabel} sebagai pengganti fungsi storytelling (tanpa tanda kutip berlebihan, mudah dibaca cepat di layar).`;
  return `
========================================================================
🔇 MANDAT MODE TANPA VOICEOVER (NO-VO / ASMR / VISUAL STORYTELLING ONLY)
========================================================================
- Video ini DIPRODUKSI TANPA VOICEOVER (No-VO). DILARANG menghasilkan naskah suara / dialog / narasi untuk dibacakan!
- Seluruh field teks VO ("narration", "new_vo", "narration_transcript") WAJIB diisi string kosong "" pada SEMUA klip!
- JANGAN menyertakan "(Audio Segment: ...)" atau "AUDIO SCRIPT:" atau orang berbicara di dalam "t2v_prompt" / "i2v_prompt".
- ${sfxGuidance}
- ${overlayGuidance}`;
}
export function sanitizeCustomInstruction(val) {
  if (!val || typeof val !== 'string') return '';
  return val
    .replace(/^(akhiran\s+skrip\/voiceover\s*:\s*|custom\s+instruction\s*:\s*|instruksi\s+khusus\s*:\s*)/i, '')
    .trim();
}

export function detectSoloGarlicContext(productData = {}, campaignData = {}) {
  const combined = [
    productData?.product_name,
    productData?.product_description,
    productData?.unique_selling_point,
    productData?.product_truth,
    productData?.clean_photo_t2i_prompt,
    campaignData?.campaign_name,
    campaignData?.content_pillar
  ].filter(Boolean).join(' ').toLowerCase();

  return (
    combined.includes('solo garlic') ||
    combined.includes('bawang lanang') ||
    combined.includes('bawang putih tunggal') ||
    combined.includes('bawang tunggal') ||
    combined.includes('garlibee')
  );
}

export function buildProductTruthContractSection(productData, bridgeAtClip = 2, productEndClip = 3) {
  const pTruth = productData?.product_truth || productData?.clean_photo_t2i_prompt || productData?.t2i_prompt || "";
  const gTruth = productData?.geometric_truth || productData?.i2v_action_prompt || productData?.packaging_type || "";
  const refFilename = productData?.product_filename_declare || (productData?.clean_photo_url ? productData.clean_photo_url.split('/').pop() : '') || (productData?.id ? `${productData.id}.png` : '');

  let bridgingClipsDesc = `Clip ${bridgeAtClip} to ${productEndClip}`;
  if (bridgeAtClip && typeof bridgeAtClip === 'object' && Array.isArray(bridgeAtClip.segments)) {
    const planObj = bridgeAtClip;
    if (planObj.segments.length === 1) {
      bridgingClipsDesc = `Clip ${planObj.segments[0].start} to ${planObj.segments[0].end}`;
    } else if (planObj.segments.length > 1) {
      bridgingClipsDesc = formatProductClipRanges(planObj, { lang: 'en', style: 'prose' });
    }
  }

  const isSoloGarlic = detectSoloGarlicContext(productData);
  const soloGarlicMandate = isSoloGarlic ? `
🚨 MANDATORY BOTANICAL INGREDIENT TRUTH: 3-MONTH FERMENTED SOLO GARLIC (BAWANG LANANG)
For ALL scenes displaying garlic, raw ingredients, extraction, or product consumption:
- BIOLOGICAL MORPHOLOGY: Exactly ONE solitary round marble-shaped single clove (monobulb pearl garlic / Bawang Putih Tunggal / Bawang Lanang, diameter 2.5-3.5cm), completely solid and seamless without internal clove segments or dividers.
- FERMENTATION COLOR & TEXTURE (>3 MONTHS): Rich translucent caramelized amber-brown hue from 3+ months of extended raw forest honey infusion. Visually soft, supple, honey-glazed and spoon-tender with tiny active fermentation micro-bubbles. Denser and gelatinous-like when cut or spooned.
- STRICT PROHIBITED ANATOMY & NEGATIVE BLOCKER: You are STRICTLY FORBIDDEN from generating ordinary multi-clove garlic heads or chalky white raw garlic.
- MANDATORY NEGATIVE KEYWORDS: "chalky white raw garlic, fresh white garlic, hard crispy garlic, multi-clove garlic bulb, segmented garlic head, clustered garlic cloves, traditional culinary multi-segment garlic, divided cloves".
` : '';

  if (!pTruth && !gTruth && !soloGarlicMandate) return '';

  return `
🚨 MANDATORY PRODUCT TRUTH, GEOMETRIC TRUTH & REFERENCE PHOTO CONTRACT:
You MUST use the exact verified product physics below for all bridging clips (${bridgingClipsDesc}). DO NOT HALLUCINATE OR ALTER THE PACKAGING SHAPE:
- MANDATORY PRODUCT TRUTH (T2I Start Frame): "${pTruth || 'Official registered product packaging'}"
- MANDATORY GEOMETRIC TRUTH (I2V Motion): "${gTruth || 'Authentic container shape & surface physics'}"
${refFilename ? `- MANDATORY REFERENCE PHOTO FILENAME ANCHOR (T2I Prompt): You MUST explicitly declare and include: "(Product Reference File: '${refFilename}', exact high-fidelity visual design match with attached reference photo)" inside the T2I prompt for bridging clips.` : ''}
${soloGarlicMandate}
`;
}

/**
 * V5: Separates actionable viewer instructions (`cara_pakai`, `takaran_label`, `penyimpanan`, `rasa_tekstur`)
 * from brand production facts (`fakta_produksi`) and guards against inventing missing figures (`needs_data`).
 */
export function buildVoProductFactsSeparationSection(productData, targetLanguage = 'id-ID') {
  if (!productData) return '';
  const lang = resolveVoLanguage(targetLanguage);
  const summary = buildVoProductTruthSummary(productData, targetLanguage);
  const missingFields = ['cara_pakai', 'takaran_label', 'penyimpanan', 'rasa_tekstur', 'fakta_produksi']
    .filter(k => !String(productData?.[k] || '').trim());

  if (lang === 'en') {
    return [
      '📋 PRODUCT USAGE vs PRODUCTION FACTS (VO NARRATION CONTRACT — STRICT):',
      summary,
      `- Missing structured fields (needs_data): ${missingFields.length ? missingFields.join(', ') : 'none'}`,
      '- CRITICAL RULE 1: ONLY "How to use (actionable for viewer)", "Serving / dosage on label", and "Storage" may be spoken as viewer instructions. NEVER turn "Brand production facts" (e.g., factory fermentation for 3 months, extraction method) into a viewer homework step.',
      '- CRITICAL RULE 2: Brand production facts belong ONLY inside explanation/reason anchors ("slow-fermented for 3 months in forest honey...").',
      '- CRITICAL RULE 3: For any field marked needs_data, NEVER invent doses, durations, prices, or percentages — direct viewers to check the product label instead.'
    ].join('\n');
  }

  return [
    '📋 PEMISAHAN FAKTA PEMAKAIAN vs PRODUKSI PRODUK (KONTRAK NARASI VO — KETAT):',
    summary,
    `- Field terstruktur yang belum tersedia (needs_data): ${missingFields.length ? missingFields.join(', ') : 'lengkap'}`,
    '- ATURAN WAJIB 1: HANYA "Cara pakai (tindakan penonton)", "Takaran label", dan "Penyimpanan" yang boleh diucapkan sebagai instruksi tindakan penonton. DILARANG mencampur "Fakta produksi brand" (mis. fermentasi pabrik 3 bulan) menjadi perintah tindakan penonton.',
    '- ATURAN WAJIB 2: "Fakta produksi brand" hanya boleh dipakai sebagai alasan kualitas di anchor penjelasan ("difermentasi 3 bulan di madu hutan...").',
    '- ATURAN WAJIB 3: Untuk data bertanda needs_data, DILARANG mengarang angka dosis, hari pemakaian, harga, atau persentase — arahkan penonton cek label kemasan.'
  ].join('\n');
}

export const UNIVERSAL_ZERO_TESTIMONY_MANDATE = `
========================================================================
🚨 MANDAT ETIKA & NARASI OBJEKTIF (STRICT ZERO-TESTIMONY MANDATE — ZERO TOLERANCE)
========================================================================
Dalam membuat naskah voiceover/narasi promosi atau cerita, Anda DILARANG KERAS menyusun klaim palsu/testimoni bohong fiktif:

1. ATURAN KATA GANTI ORANG PERTAMA (GLOBAL BAN):
   - DILARANG KERAS menggunakan kata ganti orang pertama ("aku", "saya", "gue", "kami", "moms", "bunda") untuk merujuk pada diri narator.
   - Gunakan sapaan pembaca/audiens ("kamu", "Bunda", "Moms") ATAU gunakan gaya narator observasional/objektif serba tahu.

2. ATURAN PENGALAMAN PERSONAL FIKTIF (ZERO FAKE PERSONAL HISTORY):
   - DILARANG KERAS membuat klaim penggunaan/pemakaian pribadi fiktif (seperti: "aku biasa nyeduh...", "saya selalu sedia...", "kemarin aku cobain...", "Moms selalu pakai tiap malam...").
   - DILARANG KERAS berpura-pura bahwa narator adalah pengguna langsung produk. Naskah WAJIB 100% JUJUR, EDUKATIF, & TRANSPARAN.

3. 3 FORMULA STORYTELLING OBJEKTIF & REALISTIS (GANTIKAN KARANGAN BOHONG):
   - Formula A (Observational Narrative): Pengamatan situasi nyata sehari-hari yang relatable (Contoh: "Pagi-pagi heboh ngurus rumah, tapi perut malah terasa begah? Situasi seperti ini memang sering membuat mood berantakan.").
   - Formula B (Process & Lifestyle Atmosphere): Melukiskan estetika kebiasaan sehat & suasana proses (Contoh: "Menjaga pencernaan tetap lancar bisa dimulai dari kebiasaan kecil sebelum tidur. Menyeduh cangkir teh herbal hangat membantu mengistirahatkan usus...").
   - Formula C (Fact-to-Solution Journey): Perjalanan dari masalah fisik ke fakta ilmiah & solusi produk (Contoh: "Daun jati cina dikenal efektif melancarkan pencernaan secara alami. Dengan Nezafit Teh Daun Jati Cina, menyeduh hangat sebelum tidur jadi jauh lebih praktis.").
4. ATURAN JANGKAR KEBENARAN MANFAAT PRODUK (PRIMARY PRODUCT TRUTH ANCHOR & ANTI-OVERCLAIM):
   - Data "Unique Selling Point" (USP) adalah JANGKAR UTAMA KEBENARAN MANFAAT PRODUK (Primary Product Truth Anchor).
   - DILARANG KERAS membaca atau mengutip deskripsi produk mentah e-commerce. HANYA gunakan data USP produk yang sah.

5. ATURAN KATEGORI MANFAAT TERIZIN (WHITELIST-ONLY BENEFIT CATEGORY MANDATE):
   - Narasi WAJIB HANYA MEMBAHAS MANFAAT EDUKASI & GAYA HIDUP KASUAL YANG TERIZIN (Whitelist): kemudahan rutinitas harian, kenyamanan penggunaan/konsumsi, rasa/aroma yang menyenangkan, kebugaran harian, dan kepraktisan kemasan.
   - DILARANG KERAS MEMBUAT KLAIM PERUBAHAN FISIK / MEDIS (Blacklist Kategori): penurunan berat badan, perubahan ukuran tubuh, detoksifikasi organ, kebersihan usus, pelunturan lemak, penyembuhkan/pencegahan penyakit, atau jaminan keselamatan tanpa efek samping.

6. 🚨 MANDATORY NEGATIVE LEXICON BLOCKER (STRICT BLOCKER WORDS):
   - DILARANG KERAS menggunakan kata atau turunan kata 'detox', 'detoks', 'detoksifikasi', 'usus kotor', 'usus bersih', 'pelangsing', 'peluntur lemak', 'luntur lemak', 'tanpa efek samping', 'tanpa ketergantungan' di dalam naskah voiceover maupun caption.
   - Gunakan frasa pengganti edukasi aman kasual seperti "menjaga kenyamanan pencernaan", "pencernaan terasa lega", "rutinitas bugar harian", "menyegarkan tubuh secara alami".
========================================================================
`;

// ============================================================================
// VISUAL SWAP OVERRIDES PRESETS & BUILDER (MAKNA V8.4.1)
// ============================================================================
export const WARDROBE_PRESETS = {
  // 1. Earth Tones & Warm Neutrals
  amber_terracotta: "in Amber Haze & Terracotta tones, warm and earthy colors, showcasing a classy aura perfect on matte or flowing fabric texture",
  mocca_caramel: "in Mocca, Taupe & Caramel Latte colors, timeless sophisticated neutral colors that are highly versatile and elegant",
  warm_grey: "in Warm Grey colors with a distinct warm undertone, modern and lively compared to classic grey",

  // 2. Muted Pastels (Pastel Refined)
  sage_muted: "in Sage Green Muted color, highly flexible elegant color blending beautifully with skin tones",
  lavender_lilac: "in Lavender Soft & Soft Lilac colors, offering a neat feminine touch perfect for textured or layered fabric",
  butter_yellow: "in Butter Yellow (Butter Cream) color, soft and fresh positive tone keeping a polite and modest look",

  // 3. Modern Cool & Deep Tones
  teal_navy: "in Transformative Teal & Navy Blue colors, deep dark blue and blue-green colors showing class and authority",
  olive_modern: "in Olive Green Modern color, authoritative and earthy tone",
  mahogany_maroon: "in Mahogany & Maroon colors, rich pekat red-brown, premium luxury textured modest clothing",

  // 4. Netral Klasik Modern
  cloud_dancer: "in Cloud Dancer (Off-White Modern) color, clean premium off-white highlighting fabric texture and sewing details",

  // 5. Pria Kaukasia (Casual to Formal)
  male_casual_flannel: "wearing a casual checkered flannel shirt with rolled up sleeves, showing clean male arms and hands",
  male_smart_oxford: "wearing a smart-casual long-sleeve Oxford cotton shirt with sleeves neatly rolled up, showing professional male hands",
  male_formal_suit: "wearing a formal dark charcoal wool suit sleeve and a clean white cuffs shirt sleeve, showing refined male hands",
  male_cozy_knit: "wearing a cozy thick cable-knit crewneck sweater, soft textured sleeve cuff showing warm male hands",
  male_casual_denim: "wearing a casual rugged blue denim shirt with sleeves rolled up to the forearms, showing strong male hands",
  male_sporty_hoodie: "wearing a comfortable modern athletic zipper hoodie with sleeves slightly pulled up, showing active male hands",
  male_linen_light: "wearing a lightweight breathable beige linen long-sleeve shirt with sleeves casually rolled, showing relaxed male hands",

  // 5b. Pria Kaukasia (Color-Specific Presets)
  male_terracotta: "wearing a casual Terracotta orange colored long-sleeve shirt with sleeves rolled up, showing clean male arms and hands",
  male_caramel: "wearing a sophisticated Caramel Latte brown crewneck sweater, showing warm male hands",
  male_khaki_tan: "wearing a classic Khaki Tan long-sleeve Oxford cotton shirt with sleeves neatly rolled, showing clean male hands",
  male_navy_blue: "wearing a deep Navy Blue long-sleeve shirt with sleeves rolled up to the forearms, showing clean male arms and hands",
  male_forest_green: "wearing a rich Forest Green knitted sweater, showing warm male hands",
  male_charcoal: "wearing a dark Charcoal Grey long-sleeve crewneck shirt, showing clean male hands",
  male_burgundy: "wearing a deep Burgundy maroon colored long-sleeve knit shirt, showing clean male hands",
  male_sage_muted: "wearing an elegant Sage Green long-sleeve linen shirt with sleeves rolled up, showing relaxed male hands",
  male_steel_blue: "wearing a modern Steel Blue long-sleeve casual shirt with sleeves neatly rolled, showing refined male hands",
  male_cloud_dancer: "wearing a premium Cloud Dancer off-white linen shirt with sleeves rolled up, showing relaxed male hands",

  // 6. 3D Stylized Muslimah
  "3d_fem_emerald": "wearing a rich emerald green abaya with a matching green khimar in smooth 3D clay texture",
  "3d_fem_pastel_pink": "wearing a soft pastel pink abaya with a matching pink khimar in smooth 3D clay texture",
  "3d_fem_jetblack": "wearing an elegant jet-black abaya with a matching black khimar in smooth 3D clay texture",
  "3d_fem_mocca": "wearing a mocca-caramel abaya with a taupe khimar in smooth 3D clay texture",

  // 7. 3D Stylized Male
  "3d_male_tan_knit": "wearing a warm tan beige cable-knit crewneck sweater in smooth 3D clay texture",
  "3d_male_sage_jacket": "wearing a muted sage green casual windbreaker jacket in smooth 3D clay texture",
  "3d_male_charcoal_tshirt": "wearing a clean dark charcoal cotton t-shirt in smooth 3D clay texture",
  "3d_male_terracotta_flannel": "wearing a terracotta orange checkered flannel shirt with rolled up sleeves in smooth 3D clay texture",

  // 8. 3D Stylized Duo (Coordinated Wardrobe)
  "3d_duo_earth": "the Muslim woman wearing a soft cream abaya and beige khimar, while the male wears a warm tan caramel crewneck sweater, both in smooth 3D clay textures, presenting a warm earthy color harmony",
  "3d_duo_contrast": "the Muslim woman wearing a muted sage green abaya and dark grey khimar, while the male wears a terracotta casual zipper jacket, both in smooth 3D clay textures, presenting a vibrant modern contrast",
  "3d_duo_monochrome": "the Muslim woman wearing an elegant jet-black abaya and black khimar, while the male wears a clean off-white short-sleeve t-shirt, both in smooth 3D clay textures, presenting a clean minimalist monochrome look",
  "3d_duo_pastel": "the Muslim woman wearing a soft lavender abaya and white khimar, while the male wears a light mint-green polo shirt, both in smooth 3D clay textures, presenting a gentle pastel color harmony",
  "3d_duo_cool": "the Muslim woman wearing a deep teal abaya and dark navy khimar, while the male wears a steel grey checkered flannel shirt, both in smooth 3D clay textures, presenting a professional cool-toned color harmony"
};

export const DEMOGRAPHIC_PRESETS = {
  syari_classic: "Strictly faceless modest syar'i aesthetic adhering to Islamic visual principles. POV close-up framing focusing strictly on female forearms and hands covered down to the wrists in loose-fitting modest sleeves — zero bare skin, zero rolled-up sleeves — featuring delicate Southeast Asian female hands with neat natural nails. For contemplative or environmental lifestyle scenes: strictly 180-degree rear shot positioned directly behind the subject's back, wearing a wide loose-fitting khimar completely facing away from camera, ensuring 100% zero facial visibility and zero side profile.",
  syari_classic_hands_only: "POV close-up framing focusing strictly on female forearms and hands covered down to the wrists in loose-fitting modest sleeves, delicate female hands with smooth Southeast Asian skin tone, camera cropped tightly below chest, head and face 100% out of frame",
  syari_classic_back_view: "Strict 180-degree rear view positioned directly behind subject's back, modest Muslimah in wide flowing khimar and loose abaya completely facing away towards background, 100% zero facial features, zero side profile, camera looks over shoulder towards the window or environment",
  southeast_asian_male: "POV close-up culinary framing focusing strictly on male forearms and hands — warm light-tan Southeast Asian skin tone, clean neat fingernails, stylish minimalist wristwatch, casual long-sleeves rolled up past the forearms — hands actively manipulating ingredients and cookware on the tabletop workspace, camera tightly cropped from mid-forearm down to hands and tabletop",
  caucasian_male: "POV close-up culinary framing focusing strictly on male forearms and hands — fair Caucasian skin tone, clean neat fingernails, subtle minimalist wristwatch, casual long-sleeves rolled up past the forearms — hands actively manipulating ingredients and cookware on the tabletop workspace, camera tightly cropped from mid-forearm down to hands and tabletop",
  stylized_3d_muslimah: "a 3D stylized Muslim woman with a completely blank faceless smooth head (no eyes, nose, or mouth), dressed in an elegant loose-fitting modest abaya and a wide khimar covering her chest, smooth clay-like 3D render style, bare hands visible",
  stylized_3d_male: "a 3D stylized young male with a completely blank faceless smooth head (no eyes, nose, or mouth) and detailed short hair, dressed in clean casual attire, smooth clay-like 3D render style, bare hands visible",
  stylized_3d_duo: "two 3D stylized characters in the same scene, consisting of a Muslim woman dressed in modest clothing and a young male dressed in clean casual attire, both having completely blank faceless smooth heads (no eyes, nose, or mouth) in a smooth clay-like 3D render style, bare hands visible, showing clear interaction"
};

export const TONE_DEMOGRAPHIC_INSTRUCTIONS = {
  genz_casual: "Target Audiens: Gen-Z & Milenial Muda. Gunakan nada bicara santai, gaul, akrab (relatable), dengan sapaan 'kamu' atau 'lo'. Gunakan diksi modern yang kasual tanpa berlebihan, hindari bahasa baku kaku.",
  ibu_rumah_tangga: "Target Audiens: Ibu Rumah Tangga & Keluarga. Gunakan nada bicara hangat, ramah, mengayomi, solutif, dengan sapaan 'Bunda', 'Moms', atau 'Kamu'. Utamakan penjelasan efisiensi waktu, kemudahan penggunaan, dan keamanan keluarga.",
  professional_executive: "Target Audiens: Profesional & Pekerja Kantoran. Gunakan nada bicara lugas, berbobot, cerdas, refined, dengan sapaan 'Anda' atau 'Kamu'. Fokus pada kualitas, efisiensi kerja, dan nilai hasil konkret.",
  hijab_syari_family: "Target Audiens: Komunitas Syari & Keluarga Hijrah. Gunakan nada bicara santun, ramah, hangat, islami alami (seperti 'Bunda', 'Ukhti', 'Sahabat'), dengan pembawaan yang menenangkan dan bermanfaat.",
  fitness_health_enthusiast: "Target Audiens: Penggiat Olahraga & Kesehatan. Gunakan nada bicara motivatif, energik, informatif, menyertakan fakta nutrisi/kesehatan secara logis dan practical.",
  custom: (customText) => `Target Audiens Spesifik: ${customText}. Adaptasikan diksi, gaya bahasa, dan nada bicara secara presisi agar sangat relevan dengan audiens ini.`
};

export function getToneDemographicInstruction(key, customVal = '', targetLanguage = 'id-ID') {
  return getDemographicInstruction(key, customVal, targetLanguage);
}

export const MANDATORY_TRUTH_NARRATIVE_RULE = `## MANDATORY TRUTH & OBJECTIVE NARRATIVE MANDATE (NO FALSE FIRST-PERSON ANECDOTES)
1. DILARANG KERAS menggunakan kata ganti "aku", "saya", "temen aku", "kakak aku" atau membuat pengalaman pribadi/cerita latar belakang fiktif (seperti "Kemarin aku cobain...", "Temen aku sempet ngeluh..."). Naskah WAJIB 100% JUJUR dan BEBAS BOHONG.
2. Gunakan sudut pandang Second-Person Direct Engagement ("Kamu" / "Lo") atau Objektif Edukatif/Solutif (misal: "Pernah ga sih ngerasa...", "Banyak orang ga sadar kalau...").
3. Fokuskan narasi pada penyelesaian pain point nyata penonton, instruksi praktis, dan keunggulan/fakta nyata produk tanpa rekayasa pribadi.`;

export const LIGHTING_PRESETS = {
  window_daylight: "illuminated by soft natural daylight coming from a side window, realistic soft-shadow roll-off, clean highlights",
  golden_hour: "drenched in cinematic warm sunset golden hour lighting, rich amber tones, long warm shadows, beautiful light flare",
  moody_shadow: "dramatic moody chiaroscuro lighting, deep cinematic shadows, sharp contrast, key light highlighting subject's silhouette",
  studio_softbox: "high-end studio three-point professional softbox lighting, clean studio photography style, zero harsh shadows",
  lab_cold: "clinical bright white daylight illumination, cold-tinted lighting, clean lab shadows",
  cyber_neon: "moody cyberpunk ambient glow, cyan and magenta pink neon light casting colorful reflections on the skin and surface",
  candle_warm: "warm dim candlelight ambiance, flicker of fire, highly intimate and cozy golden shadows"
};

// ============================================================================
// VSO MASCOT UNIVERSE ENGINE V9.4 — CHARACTER DATABASE & ART STYLES
// ============================================================================

export const MASCOT_UNIVERSES = {
  mascot_universe_herbal: {
    name: "Herbal Universe",
    mascots: {
      mascot_ginger_guardian:     "a cute 3D stylized ginger root character, muscular tiny clay arms and legs, soft organic brown ginger clay texture, confident proud smile, standing upright",
      mascot_turmeric_wisdom:     "a cute 3D stylized turmeric root character, golden-yellow clay body, warm wise calm eyes, carrying a tiny wooden stick",
      mascot_galangal_explorer:   "a cute 3D stylized galangal root character, rough textured clay body, wearing a tiny leaf backpack, curious adventurous face",
      mascot_fingerroot_inventor: "a cute 3D stylized fingerroot character, small chubby clay body, tiny leaf antennas as hair, excited inventor expression",
      mascot_garlic_genius:       "a cute 3D stylized garlic bulb character, round chubby white clay body, wearing tiny leaf glasses, intelligent bookworm face",
      mascot_shallot_artist:      "a cute 3D stylized shallot bulb character, bright purple-pink clay skin, creative artistic expression, holding a tiny petal paintbrush",
      mascot_mint_breeze:         "a cute 3D stylized green mint leaf character, bouncy elastic clay body, fresh cool vibrant pose, bringing refreshing vibes",
      mascot_pandan_dreamer:      "a cute 3D stylized long green pandan leaf character, flowing ribbon-like hair, calm peaceful dreamy face",
      mascot_basil_singer:        "a cute 3D stylized green basil leaf character, tiny clay body, wide open expressive singing face",
      mascot_moringa_helper:      "a cute 3D stylized green moringa leaf cluster character, tiny energetic clay body, enthusiastic helpful pose",
      mascot_lemongrass_runner:   "a cute 3D stylized lemongrass stalk character, tall slender clay body, wearing a tiny leaf headband, fastest runner pose",
      mascot_betel_guardian:      "a cute 3D stylized heart-shaped betel leaf character, green clay body, brave bold courageous expression",
      mascot_rosella_cheer:       "a cute 3D stylized red rosella flower character, vibrant crimson clay petals, extremely cheerful wide smile",
      mascot_chamomile_sleepy:    "a cute 3D stylized chamomile flower character, white clay petals with yellow clay center, sleepy half-closed relaxed eyes",
      mascot_clove_captain:       "a cute 3D stylized dark brown dried clove character, wearing a tiny captain hat, disciplined serious posture",
      mascot_saffron_queen:       "a cute 3D stylized deep red saffron thread character, elegant graceful pose, wearing a tiny golden crown",
      mascot_lemon_sunshine:      "a cute 3D stylized yellow lemon character, textured porous fresh skin, joyful optimistic wide smile",
      mascot_lime_spark:          "a cute 3D stylized green lime character, hyperactive bouncy pose, tiny round compact clay body",
      mascot_honey_lemon_duo:     "a cute 3D stylized lemon character with a golden honey drop dripping on its head, gentle loving face",
      mascot_tamarind_storyteller:"a cute 3D stylized brown tamarind pod character, warm wise storytelling expression, open narrating pose",
      mascot_honey_keeper:        "a cute 3D stylized golden honey drop character, semi-transparent golden clay body, tiny buzzing bee wings attached to back"
    }
  },
  mascot_universe_kitchen: {
    name: "Kitchen Universe",
    mascots: {
      mascot_pan_guardian:        "a cute 3D stylized cream ceramic pan character, matte doff finish, tiny wooden handle arms, warmly smiling face",
      mascot_pot_grandma:         "a cute 3D stylized white enamel pot character with a red lid as a hat, round loving grandma body",
      mascot_blender_tornado:     "a cute 3D stylized transparent blender character, swirling pastel fruit smoothies spinning inside its clay body, energetic face",
      mascot_spatula_flex:        "a cute 3D stylized cream silicone spatula character, highly flexible bendy body, wood-textured legs, dancing pose",
      mascot_whisk_dancer:        "a cute 3D stylized stainless steel whisk character, spinning gracefully on tiny elegant feet like a ballet dancer",
      mascot_knife_master:        "a cute 3D stylized premium chef knife character, sharp yet friendly reflective metallic clay body, disciplined precise stance",
      mascot_cuttingboard_giant:  "a cute 3D stylized oak wood cutting board character, wide calm flat sturdy body",
      mascot_ricecooker_chef:     "a cute 3D stylized minimal white rice cooker character, lid slightly open like a chef hat, expert cooking posture",
      mascot_airfryer_genius:     "a cute 3D stylized modern black air fryer character, highly confident proud robotic face, healthy cooking stance",
      mascot_kettle_steam:        "a cute 3D stylized white electric kettle character, puff of steam as fluffy hair, friendly welcoming face",
      mascot_egg_shy:             "a cute 3D stylized beige egg character, blushing rosy pink cheeks, extremely shy timid posture",
      mascot_tomato_cheer:        "a cute 3D stylized shiny red tomato character, perfectly round chubby body, cheerful energetic smile",
      mascot_carrot_runner:       "a cute 3D stylized orange carrot character, slender athletic clay body, fast sprint running stance",
      mascot_broccoli_professor:  "a cute 3D stylized green broccoli character, large puffy dark green head, intelligent scholarly face with tiny glasses",
      mascot_mushroom_sleepy:     "a cute 3D stylized white mushroom character, wearing a large puffy cap, sleepy droopy expression",
      mascot_bread_gentle:        "a cute 3D stylized soft bread loaf slice character, golden-brown edges, gentle warm nurturing face",
      mascot_milk_pure:           "a cute 3D stylized small glass milk bottle character, pure white liquid inside, innocent honest facial expression",
      mascot_bowl_happy:          "a cute 3D stylized white ceramic bowl character, happy smiling face on the front, welcoming open arms",
      mascot_timer_tick:          "a cute 3D stylized kitchen timer character, round face with ticking hands, disciplined punctual expression",
      mascot_measuringcup_precise:"a cute 3D stylized glass measuring cup character, pastel scale lines, perfectionist meticulous face",
      mascot_storagebox_neat:     "a cute 3D stylized clear food container character, green airtight lid, highly organized neat tidy look"
    }
  },
  mascot_universe_home_living: {
    name: "Home Living Universe",
    mascots: {
      mascot_vacuum_hunter:       "a cute 3D stylized modern white vacuum cleaner character, energetic glowing blue eyes, tiny rolling wheels, hunting dust pose",
      mascot_broom_sweeper:       "a cute 3D stylized wooden broom character, soft cream bristles, humble hard-working diligent posture",
      mascot_mop_dancer:          "a cute 3D stylized spin mop character, light-blue microfiber head spinning elegantly, graceful dancing pose",
      mascot_sponge_bubble:       "a cute 3D stylized yellow kitchen sponge character, surrounded by tiny floating soapy bubbles, cheerful bubbly face",
      mascot_storagebox_keeper:   "a cute 3D stylized sage green storage box character, neat organized tidy posture",
      mascot_basket_helper:       "a cute 3D stylized woven rattan basket character, warm natural wood textures, generous helpful arms",
      mascot_hanger_stretch:      "a cute 3D stylized premium wooden hanger character, flexible stretched arms, elegant fashion-forward stance",
      mascot_shoerack_manager:    "a cute 3D stylized multi-tier shoe rack character, neat disciplined structured look",
      mascot_sofa_hugger:         "a cute 3D stylized cozy cream sofa character, giant fluffy wide arms ready to hug everyone",
      mascot_pillow_sleepy:       "a cute 3D stylized soft white pillow character, sleepy half-closed eyes, wide yawning mouth",
      mascot_table_host:          "a cute 3D stylized oak wood dining table character, solid sturdy four legs, wise hospitable face",
      mascot_chair_support:       "a cute 3D stylized minimal wooden chair character, loyal dependable supportive posture",
      mascot_lamp_sunshine:       "a cute 3D stylized white desk lamp character, face glowing with warm bright yellow illumination when smiling",
      mascot_fan_breeze:          "a cute 3D stylized white electric desk fan character, slowly spinning blades, relaxed breezy look",
      mascot_humidifier_cloud:    "a cute 3D stylized white humidifier character, blowing a tiny cute fluffy cloud above its head",
      mascot_airpurifier_guardian:"a cute 3D stylized sleek modern white air purifier character, clean minimalist guardian face",
      mascot_trashbin_clean:      "a cute 3D stylized automatic white trash bin character, lid opening wide like a smiling mouth",
      mascot_laundrybasket_busy:  "a cute 3D stylized canvas laundry hamper character, always busy active overflowing with clothes expression",
      mascot_clothespin_twin:     "a pair of tiny cute 3D stylized wooden clothespins characters, inseparable best friend twins holding hands tightly",
      mascot_cableclip_neat:      "a cute 3D stylized pastel silicone cable clip character, super tidy perfectionist expression, organizing wires pose"
    }
  },
  mascot_universe_pet: {
    name: "Pet Universe",
    mascots: {
      mascot_oren_buddy:    "a cute 3D stylized ginger orange tabby cat character, round chubby face, sparkling curious black bead eyes",
      mascot_mochi_white:   "a cute 3D stylized fluffy snow-white cat character, soft like a mochi rice cake, peaceful sleeping expression",
      mascot_shadow_black:  "a cute 3D stylized sleek black cat character, glowing golden-yellow eyes, agile nimble mysterious posture",
      mascot_calico_sunshine:"a cute 3D stylized tri-color calico cat character, cheerful energetic happy face, playful pose",
      mascot_corgi_smile:   "a cute 3D stylized fluffy corgi dog character, extremely short stubby legs, giant wide open-mouth happy smile",
      mascot_shiba_proud:   "a cute 3D stylized tan shiba inu dog character, proud confident independent posture, gentle inner heart",
      mascot_poodle_gentle: "a cute 3D stylized white curly-haired poodle character, well-groomed clean look, polite refined expression",
      mascot_golden_helper: "a cute 3D stylized golden retriever dog character, warm golden fur, patient loyal loving eyes",
      mascot_bunny_hopper:  "a cute 3D stylized white rabbit character, long floppy ears, mid-air bouncy hopping pose",
      mascot_hammy_nibbles: "a cute 3D stylized chubby brown hamster character, stuffed chubby cheeks, cute food-gathering pose",
      mascot_guinea_cuddle: "a cute 3D stylized fluffy cream and white guinea pig character, shy adorable cuddly posture",
      mascot_hedgie_roll:   "a cute 3D stylized tiny hedgehog character, soft short spines, curling into a defensive ball when surprised",
      mascot_parrot_talkie: "a cute 3D stylized bright green parrot character, clever talkative excited expression, repeating words pose",
      mascot_canary_song:   "a cute 3D stylized bright yellow canary bird character, beautiful singing posture, joyful cheerful face",
      mascot_owl_professor: "a cute 3D stylized wise brown owl character, large round eyes, wearing tiny round leaf glasses",
      mascot_goldie_bubble: "a cute 3D stylized orange goldfish character, wide flowing tail fin, blowing tiny heart-shaped bubbles",
      mascot_betta_flash:   "a cute 3D stylized blue betta fish character, elegant wide flowing iridescent fins, confident royal posture",
      mascot_turtle_slowmo: "a cute 3D stylized green sea turtle character, smooth shiny dome shell, calm patient slow serene expression",
      mascot_pawbowl_kind:  "a cute 3D stylized pastel-colored pet food bowl character, paw icon on front, welcoming friendly face",
      mascot_ball_bouncer:  "a cute 3D stylized bright red bouncy toy ball character, hyperactive dynamic high-energy bouncing pose"
    }
  }
};

export const MASCOT_ART_STYLES = {
  "3d_claymation_cozy":  "in a highly detailed 3D claymation style, soft cozy clay-like textures, matte finish, warm drop shadows, reminiscent of modern vinyl art toys and Shaun the Sheep, cute cozy game aesthetic, octane render quality",
  "kawaii_flat_vector":  "in a clean flat vector kawaii anime illustration style, bold clean black outlines, simplified cute shapes, bright cheerful pastel color palette, minimalist design, zero gradients, Japanese kawaii aesthetic",
  "ghibli_watercolor":   "in a whimsical hand-drawn watercolor illustration style, soft textured paper grain, gentle brush strokes, magical warm natural lighting, nostalgic Studio Ghibli anime aesthetic"
};

export function getConceptInstruction(concept) {
  const c = (concept || 'faceless').toLowerCase();
  if (c === 'stylized_3d') {
    return "3D Stylized Claymation (3D cartoon clay-like model, blank faceless flat head without eyes, nose, or mouth. Full head and body are visible, but facial features are completely omitted for modesty compliance)";
  }
  if (c === 'cartoon_face') {
    return "3D Cartoon Character (Anthropomorphic character representing the product or ingredient. Full face visibility with expressive facial features such as big animated eyes, eyebrows, and a smiling mouth is REQUIRED. Disregard any faceless or hidden face constraints.)";
  }
  if (c === 'pov') {
    return "POV (First-person perspective, showcasing subject's hands from their own point of view)";
  }
  if (c === 'silhouette') {
    return "Silhouette (Moody shadow, showing subject's dark silhouette outline without facial details)";
  }
  return "faceless (Mandate 67 SYARIAT: Frame WAJIB dipotong dari SIKU ke bawah. Fokus pada area LENGAN hingga JARI TANGAN (forearm & hand close-up). DILARANG keras menampilkan wajah, kepala, leher, dada, atau bahu.)";
}

export function isFoodOrDrink(text) {
  if (!text) return false;
  const foodKeywords = [
    'makanan', 'minuman', 'kuliner', 'food', 'drink', 'beverage', 'snack', 'cemilan',
    'kopi', 'coffee', 'teh', 'tea', 'susu', 'milk', 'jus', 'juice', 'cokelat', 'chocolate',
    'keju', 'cheese', 'roti', 'bread', 'cake', 'kue', 'mie', 'noodle', 'nasi', 'rice',
    'daging', 'meat', 'ayam', 'chicken', 'sapi', 'beef', 'ikan', 'fish', 'buah', 'fruit',
    'sayur', 'vegetable', 'sambal', 'saus', 'sauce', 'bumbu', 'seasoning', 'resep', 'recipe',
    'madu', 'honey', 'sirup', 'syrup', 'cooking', 'masak', 'dapur', 'kitchen', 'baking',
    'kulineran', 'gastronomi', 'gastronomy', 'yummy', 'delicious', 'lezat', 'sedap',
    'piring', 'plate', 'gelas', 'glass', 'sendok', 'spoon', 'garpu', 'fork', 'mangkuk', 'bowl'
  ];
  const lowerText = text.toLowerCase();
  return foodKeywords.some(keyword => lowerText.includes(keyword));
}

export function detectFoodAndInjectKB(allowedKBs, ...textsToTest) {
  const combinedText = textsToTest.filter(Boolean).join(' ');
  if (isFoodOrDrink(combinedText)) {
    allowedKBs.push('Food Styling & Photography KB');
  }
}

export const MINIMAX_MICRO_ACTING_MANDATE = `
ATURAN MICRO-ACTING & PAUSE VOICEOVER (MANDATORY):  
Naskah yang Anda tulis akan disintesis oleh AI Voice. Untuk membuatnya terdengar 100% seperti manusia asli (UGC/Vlogger), Anda WAJIB menyisipkan tag interjeksi non-verbal pada tempat yang emosional.

Daftar tag yang diizinkan (Gunakan tanda kurung biasa):  
(breath) = Mengambil napas cepat  
(sighs) = Menghela napas panjang (Kelegaan / Frustrasi)  
(laughs) = Tertawa kecil  
(chuckle) = Terkekeh  
(emm) = Bergumam berpikir  
(lip-smacking) = Suara mengecap bibir (Cocok untuk video makanan/Food Porn)

TAG JEDA DRAMATIS (PAUSE CONTROL):
Jika Anda ingin memberikan jeda dramatis sebelum menyebutkan nama produk atau penawaran penting, gunakan tag <#detik#>, contoh:
"Dan solusinya adalah... <#1.0#> Sabun Cuci Muka Glowing!" (Ini akan menciptakan jeda hening tepat 1.0 detik).

CONTOH PENGGUNAAN YANG BENAR:  
"Gila sih (laughs), aku beneran gak nyangka hasilnya bakal secepat ini! Dulu tiap ngaca bawaannya pengen nangis (sighs). Tapi sekarang? (breath) Pori-pori auto mulus!"

DILARANG menggunakan tag secara berlebihan. Maksimal 1-2 tag interjeksi per naskah (8 detik).
`;

/**
 * Membangun prompt analisis video dengan penyaringan visual kustom (VSO V9.4)
 * V9.4: Mendukung Autonomous Mascot Universe Selection (Mandate 97)
 * V8.4.1: Logika manusia (faceless/stylized_3d) tetap dipertahankan
 */
export function buildVisualSwapOverridePrompt(originalVideoAnalysis, overrides, productData) {
  const isMascotUniverse = overrides.subject_demographic?.startsWith('mascot_universe_');

  // ── JALUR A: SEMESTA MASKOT OTONOM (V9.4) ──────────────────────────────────
  if (isMascotUniverse) {
    const universeKey  = overrides.subject_demographic;
    const universeData = MASCOT_UNIVERSES[universeKey];
    const targetStyle  = MASCOT_ART_STYLES[overrides.visual_style_preset] || MASCOT_ART_STYLES['3d_claymation_cozy'];

    // Format seluruh daftar karakter semesta sebagai instruksi referensi Gemini
    const characterListString = Object.entries(universeData.mascots)
      .map(([id, desc]) => `  - ID: [${id}] → Deskripsi DNA: ${desc}`)
      .join('\n');

    const targetLighting = overrides.lighting_style === 'custom'
      ? overrides.lighting_style_custom
      : (LIGHTING_PRESETS[overrides.lighting_style] || 'soft warm studio light');

    return `
Anda adalah Director of Animation dan Prompt Engineer senior di MAKNA Engine V9.4.
Tugas Anda: Lakukan rekonstruksi visual terhadap dekonstruksi video kompetitor di bawah ini menjadi video animasi kartun baru dengan karakter maskot otonom sesuai narasi cerita.

---
DEKONSTRUKSI VISUAL VIDEO ASLI:
${originalVideoAnalysis}

---
⚠️ MANDATE 97 — ATURAN MUTLAK SEMESTA MASKOT (${universeData.name}):
- DILARANG KERAS memunculkan model manusia, wajah manusia, jilbab, abaya, jas, atau organ tubuh manusia nyata di seluruh prompt klip baru!
- Semua klip WAJIB menggunakan karakter animasi kartun dari ${universeData.name}.
- Gaya visual dikunci sepenuhnya: ${targetStyle}
- Pencahayaan: ${targetLighting}

---
TUGAS PEMILIHAN KARAKTER OTONOM (AUTONOMOUS CHARACTER SELECTION):
Bacalah alur narasi/cerita dari dekonstruksi video di atas dengan seksama.
Kemudian pilih secara cerdas SATU atau DUA karakter yang PALING RELEVAN dan PALING MEREPRESENTASIKAN topik tersebut dari daftar ${universeData.name} berikut, ATAU Anda diizinkan secara "on-the-fly" menciptakan karakter maskot baru yang merepresentasikan bahan/produk cerita jika bahan tersebut belum ada dalam daftar (ikuti format ID: `[mascot_nama_bahan]` dan rancang DNA visual kartun yang senada):

${characterListString}

KRITERIA PEMILIHAN:
- Karakter harus RELEVAN dengan topik/bahan utama cerita (contoh: cerita tentang minuman anti-kembung → pilih mascot_ginger_guardian karena jahe identik dengan anti-kembung)
- Karakter harus mampu melakukan AKSI MEMASAK atau INTERAKSI LUCU yang sesuai konteks klip secara fisik
- Gunakan karakter yang SAMA secara konsisten di seluruh klip video untuk membangun brand identity maskot

---
FORMAT OUTPUT YANG DIHARAPKAN (JSON ARRAY VALID):
[
  {
    "clip_index": 1,
    "generation_mode": "T2V",
    "voiceover": "Naskah VO klip...",
    "selected_mascot_id": "[Tuliskan ID maskot yang Anda pilih, contoh: mascot_ginger_guardian]",
    "mascot_selection_reason": "Alasan singkat pemilihan karakter ini berdasarkan narasi",
    "t2v_prompt": "(VERTICAL 9:16) --ar 9:16 [LAYER 0: MASCOT TRUTH] (Character DNA: [Tuliskan deskripsi DNA karakter pilihan Anda secara lengkap di sini], ${targetStyle}), [LAYER 1: SCENE & ACTION] (Setting: [lokasi yang sesuai narasi]), (Action: [aksi lucu/memasak yang dilakukan karakter]), [LAYER 2: LIGHTING] (${targetLighting}), (Camera: medium shot, warm color grade, high detail clay render)"
  }
]
    `;
  }

  // ── JALUR B: MANUSIA — LOGIKA V8.4.1 (tidak berubah) ──────────────────────
  const targetConcept = overrides.character_concept || "faceless";

  const targetCharacter = overrides.subject_demographic === "custom"
    ? overrides.subject_demographic_custom
    : (DEMOGRAPHIC_PRESETS[overrides.subject_demographic] || "a graceful Muslimah");

  const targetWardrobe = overrides.wardrobe_style === "custom"
    ? overrides.wardrobe_style_custom
    : (WARDROBE_PRESETS[overrides.wardrobe_style] || "modest clothing");

  const targetLighting = overrides.lighting_style === "custom"
    ? overrides.lighting_style_custom
    : (LIGHTING_PRESETS[overrides.lighting_style] || "soft natural light");

  return `
Anda adalah Director of Photography (DoP) dan Prompt Engineer senior di MAKNA Engine V8.4.1.
Tugas Anda: Lakukan rekonstruksi visual terhadap dekonstruksi video kompetitor di bawah ini. Anda wajib mempertahankan alur pacing naskah dan emosi asli, namun mengganti seluruh estetika visual secara semantik sesuai dengan spesifikasi preset VSO berikut.

---
DEKONSTRUKSI VISUAL VIDEO ASLI:
${originalVideoAnalysis}

---
ATURAN KETAT VISUAL SWAP OVERRIDES (VSO PRESET):
Anda wajib membuang jauh-giat visual asli dan menimpanya dengan spesifikasi ini di seluruh klip video baru:
1. Konsep Karakter  : ${targetConcept} (${getConceptInstruction(targetConcept)})
2. Demografi Subjek : ${targetCharacter}
3. Warna Hijab (Wardrobe): ${targetWardrobe}
4. Pencahayaan/Light: ${targetLighting}

---
FORMAT OUTPUT YANG DIHARAPKAN (JSON ARRAY VALID):
[
  {
    "clip_index": 1,
    "generation_mode": "T2V",
    "voiceover": "Naskah VO...",
    "t2v_prompt": "(VERTICAL 9:16) --ar 9:16 [LAYER 0: VISUAL TRUTH] (Geometric Truth: ...), [LAYER 1: SCENE & OPTICS] (Subject: ${targetCharacter} ${targetWardrobe}), (Concept: ${targetConcept} Framing Cut elbow down, forearm and hand close-up only, strictly omitting the face, head, neck, chest, and shoulders)..."
  }
]
  `;
}

// ============================================================================
// STAGE 1: PRODUCT AGENT (Data Ingestion & Extractor)
// ============================================================================
export function buildProductAgentPrompt(inputSource, isUrl = false) {
  return `Kamu adalah "MAKNA v54.9" - STAGE 1: PRODUCT AGENT (DATA INGESTION).
Tugasmu adalah membedah dan mengekstrak *raw data* produk, baik dari URL halaman penjualan maupun teks/gambar manual yang diberikan oleh user.

[INPUT DATA]
- Sumber Data (${isUrl ? 'URL Scraping' : 'Manual Input'}): ${inputSource}

[TUGAS]
1. Ekstrak identitas produk (Nama, Fungsi Utama, USP).
   * PENTING: Ekstrak Unique Selling Proposition (USP) menjadi TEPAT 3 poin utama yang sangat menarik, persuasif, dan cocok untuk bahan naskah video TikTok. Setiap poin maksimal terdiri dari 10 kata. Format wajib berupa poin-poin bertanda hubung (-).
2. Tentukan 'Target Audiens' utama berdasarkan bahasa dan penawaran dari sumber data.
3. Ekstrak 'Key Visuals' (Gambar/Aset visual penting yang disebutkan/ditampilkan yang harus dikunci oleh Mandate 88).
4. Rumuskan 'Pain Point' utama yang diselesaikan oleh produk ini.
${isUrl ? '5. Temukan URL gambar utama produk dari daftar gambar yang terdeteksi di input (field: "scraped_image_url").' : ''}

[OUTPUT FORMAT - STRICT JSON]
{
  "product_data": {
    "product_name": "Nama Produk...",
    "product_description": "Deskripsi singkat dan tajam...",
    "unique_selling_point": "3 poin USP hasil ekstraksi bertanda hubung (-). Maksimal 10 kata per poin.",
    "target_audience": "Demografi dan Psikografi spesifik...",
    "pain_point_solved": "Masalah utama yang diselesaikan...",
    "key_visuals_extracted": ["Visual A", "Visual B"]${isUrl ? ',\n    "scraped_image_url": "URL gambar utama..."' : ''}
  }
}`;
}

// ============================================================================
// STAGE 2: IDEATION AGENT (Strategic Planner + Auto Hot Trend)
// ============================================================================
export function buildIdeationAgentPrompt(kbTexts, productData, config) {
  const allowedKBs = [
    'STRATEGIC_FRAMEWORKS',
    'CHARACTER_PSYCHOLOGY',
    'CHARACTER_ROLES'
  ];
  detectFoodAndInjectKB(
    allowedKBs,
    productData?.product_name,
    productData?.product_description,
    productData?.unique_selling_point,
    productData?.pain_point_solved,
    config?.topik
  );

  const kbCombined = kbTexts
    .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
    .map(kb => `=== KB: ${kb.name} ===\n${kb.content}\n`)
    .join('\n');

  return `Kamu adalah "MAKNA v54.9" - STAGE 2: IDEATION AGENT (STRATEGIC PLANNER).
Tugasmu adalah menganalisis data produk dan merancang ide konten berdasarkan tren dan psikologi audiens.

[KNOWLEDGE BASE INJECTION]
${kbCombined}

[INPUT DATA (DARI STAGE 1)]
- Produk: ${productData.product_name}
- Deskripsi: ${productData.product_description || ''}
- USP & Pain Point: ${productData.unique_selling_point || ''} | ${productData.pain_point_solved || ''}
- Target Audiens: ${productData.target_audience || 'General public'}
- Jumlah Ide: ${config.jumlah_ide || 3}

[TUGAS KRITIS: AUTO HOT TREND DETECTION]
Kamu WAJIB menentukan 1-2 "Hot Trend" terkini yang PALING RELEVAN dengan produk ini dan target audiensnya.
Gunakan pengetahuanmu tentang tren viral terkini di Indonesia (TikTok, Reels, YouTube Shorts).
Contoh tren: "POV konten", "Storytelling gelap", "Unboxing ASMR", "Flexing culture", "Day in my life", dll.

[TUGAS & ATURAN]
1. Hasilkan ${config.jumlah_ide || 3} ide konten berdasarkan Mode A (Psychodrama) atau Mode B (Realist-Viral).
2. Terapkan [MANDATE TREN & ADAPTASI BUDAYA]: Ide HARUS dikontekstualisasikan dengan tren audiens lokal.
3. Tentukan 'Internal Enemy' (Mode A) atau 'Skeptic/Antagonist' (Mode B).
4. Gunakan CAVAC (Context, Advertised Value, Angle, Content) untuk membedah ide.

[OUTPUT FORMAT - STRICT JSON]
{
  "hot_trend_detected": "Tren viral terkini yang ditemukan dan digunakan...",
  "strategic_ideas": [
    {
      "id_ide": 1,
      "topik": "Judul Ide",
      "narrative_mode": "Mode A atau Mode B",
      "cavac_angle": "Angle Spesifik (misal: Relatable/Humor)",
      "core_conflict": "Deskripsi Konflik Utama (Internal/Eksternal)",
      "hook_strategy": "Konsep 3 detik pertama untuk Pattern Interrupt"
    }
  ]
}`;
}

// ============================================================================
// STAGE 3: NARRATION AGENT (Voiceover & Audio Blueprint)
// ============================================================================
export function buildNarrationAgentPrompt(kbTexts, selectedIdea, config) {
  const allowedKBs = [
    'NARRATIVE_STRUCTURE',
    'REALIST_VIRAL_NARRATIVE',
    'MAKNA_Config_v54.9'
  ];
  detectFoodAndInjectKB(
    allowedKBs,
    selectedIdea?.topik,
    selectedIdea?.core_conflict,
    selectedIdea?.hook_strategy,
    config?.product_name,
    config?.product_description
  );

  const kbCombined = kbTexts
    .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
    .map(kb => `=== KB: ${kb.name} ===\n${kb.content}\n`)
    .join('\n');

  const microActingRules = shouldInjectMinimaxMicroActing({
    enableTts: config?.enable_tts !== false && config?.enable_tts !== 0,
    voiceProvider: config?.voice_provider || 'minimax',
    ttsModelQuality: config?.tts_model_quality || 'speech-2.8-turbo'
  }) ? MINIMAX_MICRO_ACTING_MANDATE : '';

  return `Kamu adalah "MAKNA v54.9" - STAGE 3: NARRATION AGENT.
Tugasmu adalah menulis naskah Voiceover murni yang sangat natural. Kamu harus mematuhi AUDIO PHYSICS PROTOCOL [MANDATE 71]!

[KNOWLEDGE BASE INJECTION]
${kbCombined}

${microActingRules}

[INPUT DATA (DARI STAGE 2)]
- Topik Terpilih: ${selectedIdea.topik}
- Narrative Mode: ${selectedIdea.narrative_mode || 'Mode B (Realist-Viral)'}
- Konflik & Hook: ${selectedIdea.core_conflict} | ${selectedIdea.hook_strategy}
- Target Platform (Durasi/Pacing Level): ${config.pacing_level || 'Level 2: Fast / Promo'}
- Jumlah Klip Target: ${config.jumlah_klip || 5}

[TUGAS & ATURAN KRITIS]
1. THE DOPAMINE LOOP: Gunakan struktur SEP (Setup-Escalation-Payoff) atau 5-Beat. Jangan jualan di awal!
2. VOCAL MATCHING [MANDATE 86]: Tentukan Voice ID dari Matrix (misal: 'Despina' untuk Fast Promo, 'Leda' untuk Parenting).
3. DURASI & PACING [MANDATE 71]: Jika Pacing Level 3, jumlah kata WAJIB 23-27 kata per klip 8 detik. HAPUS semua tanda koma (,) di script Level 3 agar TTS tidak mengambil napas panjang (Breathless Syntax).
4. BAHASA GAUL/LOKAL: Sesuaikan dengan audiens (Gue/Elo, Bunda, Kakak).
5. NATURAL & STORY-FIRST: Jangan memulai naskah dengan memuji produk. Mulai dengan MASALAH NYATA.

[OUTPUT FORMAT - STRICT JSON]
{
  "audio_blueprint": {
    "voice_id_selected": "Nama ID (e.g., Despina)",
    "global_mood": "Emosi Utama",
    "pacing_level": "${config.pacing_level || 'Level 2'}",
    "script_clips": [
      {
        "clip": 1,
        "time_segment": "[00:00-00:08]",
        "dialogue_line": "Teks Voiceover di sini! Gunakan tanda seru tanpa koma jika Level 3!",
        "word_count": 0,
        "sfx_direction": "Instruksi SFX (e.g., Record Scratch)"
      }
    ]
  }
}`;
}

// ============================================================================
// STAGE 4: VISUAL AGENT (Director & Kamera)
// ============================================================================
export function buildVisualAgentPrompt(kbTexts, audioBlueprint, productData, config) {
  const allowedKBs = [
    'VISUAL_STYLE_GUIDE',
    'LOCATION_GUIDE',
    'AUTEUR_GUIDE'
  ];
  detectFoodAndInjectKB(
    allowedKBs,
    productData?.product_name,
    productData?.product_description,
    productData?.unique_selling_point,
    productData?.pain_point_solved,
    config?.auteur_style,
    JSON.stringify(audioBlueprint)
  );

  const kbCombined = kbTexts
    .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
    .map(kb => `=== KB: ${kb.name} ===\n${kb.content}\n`)
    .join('\n');

  return `Kamu adalah "MAKNA v54.9" - STAGE 4: VISUAL AGENT (DIRECTOR).
Tugasmu adalah merancang aksi visual, lokasi, dan pergerakan kamera yang SINKRON 100% dengan naskah audio.

[KNOWLEDGE BASE INJECTION]
${kbCombined}

[INPUT DATA (DARI STAGE 1 & 3)]
- Visual Key Produk: ${JSON.stringify(productData.key_visuals_extracted || [])}
- Audio Blueprint: ${JSON.stringify(audioBlueprint)}
- Aesthetic / Auteur Style: ${config.auteur_style || 'Hyper-Realist UGC'}
- Face Visibility: ${config.face_visibility || 'Faceless'} (Jika Faceless: DILARANG menampilkan wajah manusia bernyawa. Scene dapat berupa close-up lengan/tangan santun, siluet tampak belakang / back-view modest silhouette, atau framing atmosferik cuaca/lingkungan/macro produk, sesuai syariat)

[TUGAS & ATURAN]
1. CAMERA LOGIC GATE [MANDATE 86]: Kunci hardware kamera (misal: 'Phase One XF IQ4' untuk Macro/Produk, 'Sony A7S III' untuk UGC).
2. KINETIC DICTIONARY: Gunakan 42-Point Kinetic Library untuk pergerakan kamera (Whip Pan, Dolly, Snorricam). DILARANG menggunakan kata "Static".
3. LOCATION MODIFIER: Lokasi tidak boleh mati. Berikan modifier (misal: "Heat Wave Haze", "Neon Spill").
4. KOREOGRAFI KLIP: Setiap klip harus mencerminkan transisi adegan visual yang cocok dengan ketukan audio. Terapkan State of Matter Physics (Solid vs Liquid) pada interaksi produk.
5. KINETIC BRIDGE PROTOCOL: Deskripsi kamera antar klip harus menyambung (misal: Klip 1 ditutup Whip Pan Right → Klip 2 dibuka Whip Pan dari Kiri).

[OUTPUT FORMAT - STRICT JSON]
{
  "visual_storyboard": {
    "global_camera_locked": "Nama Kamera & Lensa...",
    "global_lighting": "Gaya Pencahayaan (e.g., High-Contrast Neon)...",
    "clips": [
      {
        "clip": 1,
        "location": "Detail Lokasi + Modifier...",
        "visual_action": "Aksi spesifik karakter/produk (e.g., Macro shot produk yang dilelehkan...)",
        "camera_movement": "Instruksi kamera dari 42-Point Library (e.g., Crash Zoom to Macro)",
        "face_visibility_note": "Patuhi aturan Face Visibility: ${config.face_visibility || 'Faceless'}"
      }
    ]
  }
}`;
}

// ============================================================================
// STAGE 5: PROMPT ENGINEER (T2I + I2V + T2V Translator)
// ============================================================================
export function buildPromptAgentPrompt(kbTexts, visualStoryboard, audioBlueprint, config) {
  const allowedKBs = [
    'PROMPT_SYSTEM',
    'MAKNA_Config_v54.9'
  ];
  detectFoodAndInjectKB(
    allowedKBs,
    config?.brand_profile?.brand_name,
    config?.brand_profile?.brand_description,
    JSON.stringify(visualStoryboard),
    JSON.stringify(audioBlueprint)
  );

  const kbCombined = kbTexts
    .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
    .map(kb => `=== KB: ${kb.name} ===\n${kb.content}\n`)
    .join('\n');

  const isGeminiTts = config.voice_provider === 'gemini';
  const voiceCastJson = config.voice_cast ? (typeof config.voice_cast === 'string' ? config.voice_cast : JSON.stringify(config.voice_cast)) : '';
  const voiceCastDirective = voiceCastJson
    ? `\n\nCHARACTER VOICE CAST MAPPING CONFIGURATION:\n${voiceCastJson}\nUse this list to map character name/ID to the corresponding voice_id and google_technical_id in identity_layer when building structured JSON prompts.`
    : '';

  const clipDuration = Number(config?.clip_duration) || 8;

  const i2vPromptSchema = isGeminiTts
    ? `{
        "project_metadata": {
          "clip_id": "CLIP 1",
          "generation_mode": "I2V (Image-to-Video)",
          "input_image_ref": "CROP_PANEL_1_FROM_GRID",
          "visual_reference_style": "[Visual reference style name from storyboard]",
          "duration_model": "${clipDuration}s",
          "aspect_ratio": "9:16"
        },
        "audio_design_stack": {
          "voice_engine_config": {
            "IMMUTABLE_CORE_DNA": {
              "identity_layer": {
                "voice_id": "[Selected Gemini voice_id (e.g. Kore, Fenrir, Aoede, Charon) matching the speaking character]",
                "google_technical_id": "[Matching Google TTS technical ID (e.g. id-ID-Neural2-A, id-ID-Wavenet-A) matching the character's voice_id]",
                "gender": "[Female/Male]",
                "biological_age": "[Age]",
                "origin": "[Origin]"
              },
              "acoustic_layer": {
                "timbre": "Clear & expressive",
                "pitch_floor": "Medium",
                "vocal_tract_length": "Standard",
                "breath_signature": "Audible inhale"
              },
              "sociological_layer": {
                "accent": "Standard",
                "class_code": "Standard"
              }
            }
          }
        },
        "visual_prompt_stack": {
          "subject_&_acting": {
            "core_subject": "High fidelity render of [Subject character visual description from start frame]",
            "micro_acting_key_phrase": "[Action verb like speaking, gesturing]",
            "consistency_lock": "High fidelity render of [Filename] - Do not alter geometry"
          },
          "lighting_&_atmosphere": {
            "lighting_geometry": "Studio soft light",
            "shadow_behavior": "Ray-Traced Soft Shadows"
          },
          "SCENE_MODULATION_LAYER": {
            "psychological_context": "cheerful",
            "performance_instruction": {
              "mood": "happy",
              "energy_level": "medium",
              "speed_multiplier": "1.0",
              "breath_acting": "Visible chest movement"
            },
            "script_content": "[Full dialogue script for this clip]"
          }
        },
        "micro_pacing_timeline": [
          {
            "time_segment": "[00:00-00:04]",
            "visual_acting_beat": "[Visual action for Character A speaking]",
            "audio_embed": "[Dialogue text spoken by Character A in first 4 seconds]",
            "sfx_cue": "[Ambient SFX]"
          },
          {
            "time_segment": "[00:04-00:08]",
            "visual_acting_beat": "[Visual action for Character B speaking/reacting]",
            "audio_embed": "[Dialogue text spoken by Character B in next 4 seconds]",
            "sfx_cue": "[Ambient SFX]"
          }
        ]
      }`
    : `"(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Filename]), (Consistency: MAX). (Geometric Truth: [MANDATE 50 - Shape & Material Extraction]). [LAYER 2: MICRO-PACING & ACTION (MANDATE 49)] ${getMicroPacingTemplate(clipDuration, true, { hasTransitionLock: true })} [LAYER 3: SFX] SFX: [Insert SFX only - DILARANG naskah vokal/spoken words jika minimax!] "`;

  const outputSchema = `{
  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Shot on [Camera], [Lens]), (Texture: [Film Physics]). [LAYER 2: SUBJECT & VISUAL TRUTH] (Anchor: [Subject Anchor]), (Wardrobe: [Wardrobe Lock]), (Product Truth: [Product Geometry] made of [Material Physics]). [LAYER 3: SCENE & LIGHT] (Environment: [Scene Lock]), (Lighting: [Lighting Mood]). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: Subject is poised to [Action Verb]), (Micro-Expression: [Key Emotion])"
    }
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": ${isGeminiTts ? i2vPromptSchema : `"${i2vPromptSchema.replace(/"/g, '\\"')}"`}
    }
  ],
  "t2v_prompts": [
    {
      "clip": 1,
      "scenes_covered": "1",
      "duration": "${clipDuration}s",
      "prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Geometric Truth: [MANDATE 50 - Shape & Material Extraction]), (Biometric Anchor: [MANDATE 29 - 3-Point Character Lock]). [LAYER 1: SCENE & OPTICS] (Location: [MANDATE 33 - Verbatim Scene Lock]), (Lens: [Camera Spec]), (Camera Move: [Insert Kinetic Logic]). [LAYER 2: MICRO-PACING & ACTION (MANDATE 49)] ${getMicroPacingTemplate(clipDuration, false, { hasTransitionLock: true })} [LAYER 3: SFX] SFX: [Insert SFX]"
    }
  ],
  "tiktok_caption": "Engaging TikTok caption with relevant hashtags (max 150 chars + hashtags). In Bahasa Indonesia.",
  "ig_caption": "Instagram caption with storytelling hook, value delivery, and CTA. Include hashtags. In Bahasa Indonesia.",
  "yt_title": "YouTube title - high CTR, curiosity-driven, clickable but honest. In Bahasa Indonesia.",
  "yt_desc": "YouTube description with SEO keywords, content summary, and links placeholder. In Bahasa Indonesia."
}`;

  const overridePromptRule = isGeminiTts
    ? `2. CRITICAL - GEMINI TTS STRUCTURE RULE: Khusus untuk "i2v_prompts", Anda WAJIB mengeluarkan nilai "prompt" sebagai objek JSON terstruktur (Structured JSON Object) secara utuh sesuai dengan skema TEMPLATE_2_I2V_HYBRID_KEYFRAME (bukan sebagai string biasa). Anda wajib mengisi "voice_id" dan "google_technical_id" di seksi identity_layer berdasarkan Matrix IX dan data CHARACTER VOICE CAST MAPPING yang disediakan. Untuk "t2i_prompts" dan "t2v_prompts", nilai "prompt" tetap berupa string polos (Plain Text).`
    : `2. OVERRIDE MANDATE 74 & MANDATE 79: Untuk "prompt" di dalam t2i_prompts, i2v_prompts, dan t2v_prompts, Anda WAJIB menyederhanakan output menjadi satu baris teks string polos (Plain Text / layered format) dengan struktur Layer [LAYER 1: ...] [LAYER 2: ...] dst.
       - DILARANG KERAS mengeluarkan "prompt" sebagai objek JSON terstruktur (seperti yang memiliki "project_metadata", "audio_design_stack", "visual_prompt_stack", dll.)!
       - DILARANG KERAS menginjeksikan daftar negative keywords yang sangat panjang (seperti Section III.B / Mandate 79) ke dalam nilai prompt, karena hal itu memboroskan token.`;

  const formatRule3 = isGeminiTts
    ? `3. Untuk "t2i_prompts" dan "t2v_prompts", nilai dari key "prompt" WAJIB berupa SATU STRING PANJANG tanpa line break. Sedangkan untuk "i2v_prompts", nilai "prompt" harus berupa objek JSON terstruktur penuh.`
    : `3. Nilai dari key "prompt" di dalam array WAJIB berupa SATU STRING PANJANG TANPA LINE BREAK (Plain Text, satu baris). Gabungkan semua Layer dalam satu baris terus-menerus, persis seperti contoh di OUTPUT FORMAT. DILARANG KERAS menjadikan "prompt" sebagai object atau array!`;

  const minimaxTtsRule = !isGeminiTts
    ? `\n11. CRITICAL MINIMAX VISUAL ONLY RULE: Karena penyedia suara adalah Minimax, maka di dalam prompt visual (t2v_prompts, i2v_prompts, t2i_prompts) Anda DILARANG KERAS menyertakan naskah suara vokal, dialog script, atau (Audio Segment: "..."). Prompt visual harus 100% steril dari suara vokal manusia. Bagian [LAYER 3: SFX] hanya boleh diisi efek suara ambient/fisik saja (seperti: "SFX: gentle sizzle, subtle background room tone") tanpa transkrip percakapan.`
    : '';

  const additionalRules = `ATURAN KRITIS TAMBAHAN:
1. OUTPUT WAJIB BERUPA JSON LENGKAP dengan semua key (t2i_prompts, i2v_prompts, t2v_prompts, tiktok_caption, dll). JANGAN MELEWATKAN KEY APAPUN!
${overridePromptRule}
${formatRule3}
4. DILARANG KERAS menggunakan newline (\\n), baris baru, atau Enter di dalam nilai "prompt" string polos. Jika ada transisi antar Layer, gunakan SPASI saja, bukan baris baru.
5. Ganti [Placeholder] dengan instruksi yang relevan dari Storyboard/Audio Blueprint.
6. Jumlah clip prompt HARUS SAMA PERSIS dengan jumlah klip di storyboard.
7. T2V prompts harus *self-contained* — bisa digunakan tanpa image reference.
8. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (\\") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON!
9. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2v_prompts, i2v_prompts, atau t2i_prompts pada LAYER 3 atau seksi manapun. Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: "SFX: swoosh, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", "BGM", atau musik latar instrumental apa pun.
10. CRITICAL SAFETY RULE: DILARANG KERAS menyertakan deskripsi efek suara vokal manusia non-verbal seperti helaan napas (sigh/gasp), erangan (moan/groan), atau desahan di dalam bagian [LAYER 3: SFX] atau seksi manapun karena akan memicu filter keamanan Veo (PUBLIC_ERROR_AUDIO_FILTERED). Gunakan hanya deskripsi efek suara ambient fisik (seperti: "SFX: gentle pouring sound, subtle kitchen ambiance, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", atau "BGM".${minimaxTtsRule}`;


  return `Kamu adalah "MAKNA v54.9" - STAGE 5: PROMPT ENGINEER.
Tugasmu MURNI TEKNIS: Menerjemahkan Storyboard Visual dan Blueprint Audio menjadi output struktur Prompts T2I, I2V, dan T2V dalam BAHASA INGGRIS sesuai standar Mandate 90 (Atomic Output) dan 5-Layer Stack.

[KNOWLEDGE BASE INJECTION]
${kbCombined}

[INPUT DATA]
- Storyboard Visual: ${JSON.stringify(visualStoryboard)}
- Audio Script: ${JSON.stringify(audioBlueprint)}${voiceCastDirective}
- Aspect Ratio: ${config.aspect_ratio || '(VERTICAL 9:16) --ar 9:16'}
- Target AI Engine: ${config.target_ai || 'Google Veo (8s)'}

[TUGAS & ATURAN KRITIS]
1. BAHASA: Semua output prompt untuk mesin (T2I/I2V/T2V) WAJIB dalam Bahasa Inggris.
2. 5-LAYER STACK: Susun prompt secara linear (Optik, Subjek/Biometrik, Kinetik, Scene Lock, Lighting/Atmosfer).
3. PIXEL LOCK SUPREMACY [MANDATE 81 & 88]: Jika ada nama file produk, inject dengan sintaks: "High fidelity render of '{filename}'".
4. ATOMIC OUTPUT [MANDATE 90]: Jangan pisahkan T2I dan I2V. Hasilkan blok prompt siap *copy-paste* untuk setiap klip.
5. NO HALLUCINATION: Buka dan decode semua [BRACKET] seperti [MATRIX 9.10] menjadi teks deskriptif nyata.

[JENIS OUTPUT YANG HARUS DIHASILKAN]
A. T2I Prompts: Start Frame (gambar statis) untuk setiap klip — untuk digunakan sebagai anchor di I2V.
B. I2V Prompts: Image-to-Video motion prompt untuk setiap klip — menggunakan start frame sebagai input.
C. T2V Prompts: Self-contained Text-to-Video prompt untuk setiap klip — gabungan visual + audio SFX + micro-pacing dalam satu prompt panjang, siap copy-paste langsung ke AI video generator TANPA perlu image reference. Gunakan Micro-pacing timestamps (e.g. [00:00-00:02] Aksi A...). Sertakan AUDIO SFX di dalam prompt T2V.

[OUTPUT FORMAT - STRICT JSON]
${outputSchema}

${additionalRules}`;
}

// ============================================================================
// TIKTOK SHOP COMPLIANCE & SAFE-VOICE MANDATE (SINGLE-PASS GUARDRAIL)
// ============================================================================
export const TIKTOK_COMPLIANCE_MANDATE = `
TIKTOK SHOP COMPLIANCE & SAFE-VOICE MANDATE (WAJIB DIPATUHI PADA SELURUH KLIP):
1. DILARANG menggunakan klaim medis absolut, klaim mengobati/menyembuhkan penyakit kronis (diabetes, wasir, kanker, kolesterol, dsb).
2. DILARANG menggunakan frasa jaminan instan atau klaim absolut seperti "garansi 100%", "dijamin langsing", "hilang permanen".
3. DILARANG menggunakan klaim tanpa efek samping ("tanpa efek samping", "bebas ketergantungan", "aman tanpa efek").
4. DILARANG menggunakan klaim pseudo-medis seperti "detoks usus kotor", "luntur lemak seketika".
5. Gunakan bahasa edukatif, manfaat bahan alami, testimoni personal wajar, dan gaya bercerita yang aman bagi kebijakan TikTok Shop.
`;

// Re-export centralized content and recipe mandates for backward compatibility
export { getRecipeMandateSection, YT_SHORTS_HIGH_CTR_TITLE_MANDATE, cleanYoutubeTitle };

export function buildReverseEngineeringPrompt(kbTexts, config) {
  const targetLanguage = config.target_language || 'id-ID';
  const languageName = targetLanguage === 'en-US' ? 'ENGLISH (US)' : 'INDONESIAN';
  const targetLanguageLabel = targetLanguage === 'en-US' ? 'English' : 'Bahasa Indonesia';
  const targetClips = config.target_clips_count || 5;
  const isRecipeActive = config?.generate_recipe === true || config?.generate_recipe === 1;
  const finishingPlanJson = buildFinishingPlanPromptJson(config?.finishing_template || 'none', '  ');
  const voContractActive = config?.vo_content_contract === 'on' || Boolean(config?.voContractActive);
  const recipeMandate = getRecipeMandateSection(isRecipeActive, targetLanguage, { voContractActive });
  const { aiDirective, mandatoryOutroLine } = resolvePromptInstructions(config);

  // Dynamic Story Curve Micro-KB for Multiplier / RE
  let kbCombined = '';
  if (config.visual_overrides || config.isVsoActive || config.visual_mode) {
    kbCombined = buildDynamicStoryCurveGuideline({
      campaignKind: 'multiplier',
      targetClips: targetClips,
      bridgeAtClip: config.bridge_at_clip || 2,
      bridgeDurationClips: config.bridge_duration_clips || 1,
      narrativeMode: config.narrative_mode || 'Storytelling',
      language: targetLanguage,
      brandVoice: config.brand_profile?.brand_description || '',
      objective: config.campaign_objective || ''
    });
  } else {
    // FILTER: Hanya ambil KB yang relevan untuk Reverse Engineering
    const allowedKBs = [
      'MAKNA_Config_v54.9',
      'REALIST_VIRAL_NARRATIVE',
      'STRATEGIC_FRAMEWORKS',
      'PROMPT_SYSTEM',
      'NARRATIVE_STRUCTURE',
      'COMPLIANCE_GUIDE'
    ];
    detectFoodAndInjectKB(
      allowedKBs,
      config?.product_name,
      config?.product_description,
      config?.brand_profile?.brand_name,
      config?.brand_profile?.brand_description,
      config?.visual_style
    );

    kbCombined = kbTexts
      .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
      .map((kb, i) => `=== KNOWLEDGE BASE ${i + 1}: ${kb.name} ===\n${kb.content}\n=== END KB ${i + 1} ===`)
      .join('\n\n');
  }

  const visualMode = config.visual_mode || 'pure_t2v';
  const isPlainText = (config.prompt_output_format || 'plain_text') === 'plain_text';
  const isWithoutSfx = config?.sfx_setting === 'without_sfx';
  const { isNoVoMode, noVoAudioBed, onScreenTextMode } = resolvePromptAudioEngineConfig(config);
  const isEnvironmentOnly = isEnvironmentObjectOnlyVisualConfig({
    campaign: config,
    visualOverrides: config?.visual_overrides,
  });
  const isAudioSegmentEnabled = !isNoVoMode && isPromptFlagEnabled(config?.enable_audio_segment);
  const isMascotMode = (config?.visual_overrides?.subject_demographic || '').startsWith('mascot_universe_');
  const voiceCastData = config?.voice_cast_json ? (typeof config.voice_cast_json === 'string' ? (() => { try { return JSON.parse(config.voice_cast_json); } catch(e) { return null; } })() : config.voice_cast_json) : null;
  const voiceCastList = voiceCastData?.characters?.length > 0
    ? `\n\nCHARACTER VOICE CAST (dikunci per kampanye ini, WAJIB konsisten):\n` + voiceCastData.characters.map(ch => `- character_id: "${ch.id}" | Nama: ${ch.name} | Suara: ${ch.gemini_voice_id || ch.minimax_voice_id}`).join('\n')
    : '';

  const clipDuration = Number(config?.clip_duration) || 8;
  const pacingCount = getMicroPacingSegmentCount(clipDuration);
  const microPacingSample = getMicroPacingTemplate(clipDuration, isAudioSegmentEnabled);
  const audioSegmentSample = getMicroPacingTemplate(clipDuration, true, { hasTransitionLock: true });

  const i2vSfxTemplate = isWithoutSfx ? '' : (isAudioSegmentEnabled ? ' [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Full VO Text]" VOICE: [Character Voice — ANTI-ROBOT] SFX/MUSIC: [SFX + Music Direction]' : ' [LAYER 3: SFX] SFX: ...');
  const t2vSfxTemplate = isWithoutSfx ? '' : (isAudioSegmentEnabled ? ' [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Full VO Text]" VOICE: [Character Voice — ANTI-ROBOT] SFX/MUSIC: [SFX + Music Direction]' : ' [LAYER 3: SFX] SFX: [Insert SFX]');
  const audioSegmentMandate = isAudioSegmentEnabled ? `
6. AUDIO SEGMENT MANDATE [MANDATE 92 — AKTIF]: Rule #5 di atas DIGANTI oleh mandate ini. Kamu WAJIB menyertakan (Audio Segment: "[Kata yang diucapkan]") secara inline di SETIAP segmen waktu LAYER 2. FORMAT WAJIB LAYER 2 (i2v_prompt & t2v_prompt):
   ${audioSegmentSample}
   Setelah LAYER 2, tambahkan: [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Teks VO lengkap]" VOICE: [Deskripsi Suara — ANTI-ROBOT] SFX/MUSIC: [SFX + Musik]
   DILARANG: Menempatkan seluruh naskah dalam 1 beat saja. Harus dibagi merata ke ${pacingCount} beat.${isMascotMode ? `
   MASCOT VOICE MANDATE [MANDATE 93]: Subjek adalah karakter maskot. Suara WAJIB ekspresif/playful — BUKAN narrator manusia generik. LIP SYNC: ON. Pilih suara yang cocok dengan kepribadian maskot.` : ''}${voiceCastList ? `

MULTI-CHARACTER DIALOG MANDATE [MANDATE 94 v3.0 — AKTIF]:${voiceCastList}
ATURAN DIALOG (SANGAT KETAT):
- Setiap klip video (${clipDuration} detik) WAJIB ada tepat 2 karakter berbeda dari CHARACTER VOICE CAST di atas yang saling berdialog/menjawab. Monolog atau klip berisi hanya 1 karakter/narator tunggal dilarang keras!
- Tentukan otonom kapan masing-masing berbicara: Karakter A berbicara selama ${Math.floor(clipDuration / 2)} detik pertama ([00:00-00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}]), dibalas oleh Karakter B selama ${clipDuration - Math.floor(clipDuration / 2)} detik berikutnya ([00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}-00:${String(clipDuration).padStart(2, '0')}]).
- Kombinasi karakter yang berbicara di klip yang berbeda WAJIB bervariasi (misal: klip 1: karakter A & B, klip 2: karakter C & D, klip 3: karakter A & C, dst) agar video dinamis.
- Di setiap klip, Anda WAJIB menyertakan field "voice_segments" dalam format array berisi tepat 2 dialog karakter:
  "voice_segments": [
    { "character_id": "[slug karakter X]", "text": "[Dialog X]" },
    { "character_id": "[slug karakter Y]", "text": "[Dialog Y]" }
  ]
- "narration" field TETAP diisi teks gabungan: "[KARAKTER_X]: text. [KARAKTER_Y]: text."
- character_id HARUS KONSISTEN di semua klip menggunakan slug dari cast di atas.
` : `

MULTI-CHARACTER DIALOG MANDATE [MANDATE 94 v3.0 — OTONOM]:
Kamu WAJIB secara OTONOM merancang dialog percakapan antar beberapa karakter maskot berbeda di sepanjang video.
ATURAN DIALOG (SANGAT KETAT):
- Setiap klip video (${clipDuration} detik) WAJIB ada tepat 2 karakter berbeda yang saling berdialog/menjawab. Monolog atau klip berisi hanya 1 karakter/narator tunggal dilarang keras!
- Tentukan otonom kapan masing-masing berbicara: Karakter A berbicara selama ${Math.floor(clipDuration / 2)} detik pertama ([00:00-00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}]), dibalas oleh Karakter B selama ${clipDuration - Math.floor(clipDuration / 2)} detik berikutnya ([00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}-00:${String(clipDuration).padStart(2, '0')}]).
- Tentukan character_id unik (slug huruf kecil, misal: 'ginger', 'mint', 'kunyit', 'temulawak', 'host') secara konsisten di semua klip. Anda WAJIB memperkenalkan dan menggunakan minimal 3 hingga 4 karakter unik yang berbeda di seluruh video.
- Kombinasi karakter yang berbicara di klip yang berbeda WAJIB bervariasi (misal: klip 1: karakter A & B, klip 2: karakter C & D, klip 3: karakter A & C, dst) agar interaksi dinamis.
- Di setiap klip, Anda WAJIB menyertakan field "voice_segments" dalam format array berisi tepat 2 dialog karakter:
  "voice_segments": [
    { "character_id": "[slug karakter X]", "text": "[Dialog X]" },
    { "character_id": "[slug karakter Y]", "text": "[Dialog Y]" }
  ]
- "narration" field TETAP diisi teks gabungan: "[KARAKTER_X]: text. [KARAKTER_Y]: text."
- character_id HARUS KONSISTEN di semua klip.
`}` : '';

  const visualModeInstructions = visualMode === 'hybrid_lock'
    ? `## ATURAN VISUAL MODE: DOUBLE-PASS (T2I + I2V) UNTUK SEMUA KLIP
Demi konsistensi visual di seluruh video, seluruh adegan (Klip 1 hingga ${targetClips}) WAJIB dirancang menggunakan model Double-Pass (T2I + I2V). Oleh karena itu:
- Anda WAJIB menghasilkan nilai 't2i_prompt' (visual start frame statis dalam Bahasa Inggris) untuk SETIAP klip (Klip 1 sampai ${targetClips}). DILARANG keras mengosongkan 't2i_prompt' pada klip mana pun dengan dalih kesinambungan adegan! Setiap adegan yang berbeda wajib memiliki start frame tersendiri.
- Anda WAJIB menghasilkan nilai 'i2v_prompt' (visual camera motion/movement dalam Bahasa Inggris) untuk SETIAP klip (Klip 1 sampai ${targetClips}). DILARANG mengosongkan 'i2v_prompt' pada klip mana pun!
- Setiap klip dirender secara mandiri (standalone). Jangan berasumsi klip berikutnya bisa melanjutkan adegan sebelumnya tanpa start frame baru.
- Anda DILARANG mengisi key "t2v_prompt" (kosongkan key tersebut atau jangan diisi).`
    : `## ATURAN VISUAL MODE: PURE T2V
Karena kampanye ini dikonfigurasi dalam mode "pure_t2v", maka seluruh klip (Klip 1 hingga ${targetClips}) wajib menggunakan Text-to-Video. Oleh karena itu, isi array "t2v_prompt" untuk seluruh klip tersebut. Anda TIDAK perlu mengisi array "t2i_prompt" and "i2v_prompt".`;

  const voiceSegmentsField = isAudioSegmentEnabled
    ? `,\n      "voice_segments": [ { "character_id": "[slug_karakter_1]", "text": "[dialog 1]" }, { "character_id": "[slug_karakter_2]", "text": "[dialog 2]" } ] (atau null jika hanya ada 1 karakter/suara tunggal)`
    : '';

  let dynamicPlanFields = '';
  let dynamicImportantRules = '';

  if (visualMode === 'hybrid_lock') {
    const voFieldSchema = isNoVoMode
      ? `      "new_vo": "",
      "on_screen_text": "${onScreenTextMode === 'off' ? '' : `Teks overlay layar 3-6 kata singkat dalam ${targetLanguageLabel}`}",
      "ambient_sfx_cue": "${noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only' ? '' : 'Natural room ambience & crisp object physics SFX in English (max 15 words)'}",`
      : `      "new_vo": "Naskah voiceover versi baru yang di-upgrade. Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.",`;
    const t2iTemplateExample = isEnvironmentOnly
      ? `"(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Shot on [Camera/Lens specs]). [LAYER 2: SPACE & OBJECT TRUTH] (Presence Truth: Zero Humans — no people, no hands, no silhouette), (Object & Material Anchor: [Interior furniture, decor, textures, product if visible]). [LAYER 3: SCENE & LIGHT] (Location: [Environment/Background details]), (Lighting: [Light sources/spills]). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Environmental physics / atmospheric stillness detail])"`
      : `"(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Shot on [Camera/Lens specs]). [LAYER 2: SUBJECT & VISUAL TRUTH] (Biometric Anchor: [Demographic, features]), (Wardrobe: [Clothing/hijab details matching style guidelines]), (Face Visibility: [Details reflecting face_visibility constraint]). [LAYER 3: SCENE & LIGHT] (Location: [Environment/Background details]), (Lighting: [Light sources/spills]). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Moment in time frozen, static start frame detail])"`;
    dynamicPlanFields = `${voFieldSchema}
      "visual_action": "Deskripsi aksi visual versi baru dalam Bahasa Indonesia sebagai representasi scene (${isEnvironmentOnly ? 'WAJIB bebas manusia & tangan — fokus pergerakan kamera, cahaya, dan objek' : 'misal: Kamera tracking mengikuti tangan menuangkan sirup ke gelas...'})",
      "t2i_prompt": ${t2iTemplateExample},
      "i2v_prompt": "Prompt visual I2V (In English, plain text linear, no newlines) wajib mengikuti format terstruktur bertingkat (structured layer) ${isWithoutSfx ? '3' : '4'} segmen (${pacingCount} micro-pacing beats @ 2s, total ${clipDuration}s): (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame Reference: ...). [LAYER 2: MICRO-PACING & ACTION] ${microPacingSample}${i2vSfxTemplate}"${voiceSegmentsField}`;
    dynamicImportantRules = `2. ALL visual prompts (t2i_prompt and i2v_prompt) MUST be written ENTIRELY in English. ${isNoVoMode ? `new_vo MUST be empty string "" and caption/social/on_screen_text in ${targetLanguageLabel}.` : `Naskah voiceover and caption/social metadata in ${targetLanguageLabel}.`}
3. CRITICAL: All visual prompts (t2i_prompt and i2v_prompt) MUST be a single plain text paragraph — copy-paste ready.
4. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (\\") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON.
5. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2i_prompt atau i2v_prompt. ${isWithoutSfx ? 'Jangan menyertakan efek suara (SFX) apa pun.' : 'Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: "SFX: swoosh, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", "BGM", atau musik latar instrumental apa pun.'}${isWithoutSfx ? '\n6. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode "Without SFX" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (t2i_prompt atau i2v_prompt). Jangan menuliskan kata "SFX:" atau efek suara apa pun.' : ''}
6. CRITICAL: Seluruh prompt visual (t2i_prompt & i2v_prompt) WAJIB BEBAS dari tag 'NEGATIVE PROMPT' dan tidak boleh mengandung instruksi negatif apa pun. Deskripsikan murni visual positif yang ingin ditampilkan saja.`;
  } else {
    const voFieldSchema = isNoVoMode
      ? `      "new_vo": "",
      "on_screen_text": "${onScreenTextMode === 'off' ? '' : `Teks overlay layar 3-6 kata singkat dalam ${targetLanguageLabel}`}",
      "ambient_sfx_cue": "${noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only' ? '' : 'Natural room ambience & crisp object physics SFX in English (max 15 words)'}",`
      : `      "new_vo": "Naskah voiceover versi baru yang di-upgrade. Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.",`;
    const t2vTemplateExample = isEnvironmentOnly
      ? `"(VERTICAL 9:16) --ar ${config.aspect_ratio || '9:16'} --no landscape [LAYER 0: SPACE & OBJECT TRUTH] (Presence Truth: Zero Humans — no people, no hands, no silhouette), (Object & Material Anchor: [Interior elements & objects]). [LAYER 1: SCENE & OPTICS] (Location: [Scene Details]), (Lens: [Camera Spec]), (Camera Move: [Kinetic Logic]), (Lighting: [Lighting Mood]). [LAYER 2: MICRO-PACING & ACTION] ${microPacingSample}${t2vSfxTemplate}"`
      : `"(VERTICAL 9:16) --ar ${config.aspect_ratio || '9:16'} --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Biometric Anchor: [Subject Anchor]), (Wardrobe: [Wardrobe Lock]), (Face Visibility: [Details reflecting face_visibility constraint]). [LAYER 1: SCENE & OPTICS] (Location: [Scene Details]), (Lens: [Camera Spec]), (Camera Move: [Kinetic Logic]), (Lighting: [Lighting Mood]). [LAYER 2: MICRO-PACING & ACTION] ${microPacingSample}${t2vSfxTemplate}"`;
    dynamicPlanFields = `${voFieldSchema}
      "visual_action": "Deskripsi aksi visual versi baru dalam Bahasa Indonesia sebagai representasi scene",
      "t2v_prompt": "Prompt T2V (In English, plain text linear, no newlines) wajib mengikuti format terstruktur bertingkat (structured layer) ${isWithoutSfx ? '3' : '4'} segmen (${pacingCount} micro-pacing beats @ 2s, total ${clipDuration}s): ${t2vTemplateExample}"${voiceSegmentsField}`;
    dynamicImportantRules = `2. ALL visual prompts (t2v_prompt) MUST be written ENTIRELY in English. ${isNoVoMode ? `new_vo MUST be empty string "" and caption/social/on_screen_text in ${targetLanguageLabel}.` : `Naskah voiceover and caption/social metadata in ${targetLanguageLabel}.`}
3. CRITICAL: All visual prompts (t2v_prompt) MUST be a single plain text paragraph — copy-paste ready.
4. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (\\") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON.
5. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2v_prompt. ${isWithoutSfx ? 'Jangan menyertakan efek suara (SFX) apa pun.' : 'Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: \"SFX: swoosh, sizzling sound\"). DILARANG KERAS menuliskan kata \"music\", \"background music\", \"BGM\", atau musik latar instrumental apa pun.'}${isWithoutSfx ? '\n6. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode \"Without SFX\" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (t2v_prompt). Jangan menuliskan kata \"SFX:\" atau efek suara apa pun.' : ''}
6. CRITICAL: T2V prompt WAJIB BEBAS dari tag 'NEGATIVE PROMPT' dan tidak boleh mengandung instruksi negatif apa pun. Deskripsikan murni visual positif yang ingin ditampilkan saja.`;
  }

  const microActingRules = (!isNoVoMode && shouldInjectMinimaxMicroActing({
    enableTts: config?.enable_tts !== false && config?.enable_tts !== 0,
    voiceProvider: config?.voice_provider || 'minimax',
    ttsModelQuality: config?.tts_model_quality || 'speech-2.8-turbo'
  })) ? MINIMAX_MICRO_ACTING_MANDATE : '';


  const toneOfVoice = config.brand_profile?.tone_of_voice || '"Spoken Word" yang agresif, padat (Breathless Syntax)';

  const wordsPerClip = config.words_per_clip || '17-19 kata';
  let faceVisibility = config.face_visibility || 'Faceless';
  let vsoSection = '';

  if (config.visual_overrides) {
    const vo = config.visual_overrides;
    const targetConcept = isEnvironmentOnly ? 'environment_object_only' : (vo.character_concept || "faceless");
    if (isEnvironmentOnly) faceVisibility = 'Zero-Human (Environment & Object Only)';
    else if (targetConcept.toLowerCase() === 'faceless') faceVisibility = 'Faceless';
    else if (targetConcept.toLowerCase() === 'pov') faceVisibility = 'POV';
    else if (targetConcept.toLowerCase() === 'silhouette') faceVisibility = 'Silhouette';
    else if (targetConcept.toLowerCase() === 'stylized_3d') faceVisibility = '3D Stylized Claymation';

    const targetLighting = vo.lighting_style === "custom"
      ? vo.lighting_style_custom
      : (LIGHTING_PRESETS[vo.lighting_style] || "soft natural light");

    if (isEnvironmentOnly) {
      const targetEnvDesc = vo.environment_prompt || vo.resolved?.environment_prompt || vo.environment_style_custom || 'Cozy lived-in interior home space';
      vsoSection = `
========================================================================
🚨 VISUAL IDENTITY MANDATE (ENVIRONMENT & OBJECT ONLY — ZERO HUMAN)
========================================================================
Anda WAJIB membuang jauh-jauh seluruh detail estetika visual asli dari video kompetitor dan menggantinya dengan spesifikasi ZERO-HUMAN di bawah ini di seluruh klip storyboard maupun prompt visual T2V/T2I/I2V:
1. Mode Subjek       : environment_object_only (Ruangan, Furnitur & Objek Saja — 0 manusia, 0 tangan, 0 jari, 0 bayangan orang)
2. Latar & Material  : ${targetEnvDesc}
3. Pencahayaan / Light: ${targetLighting}
4. KONSISTENSI LATAR/LOKASI WAJIB: Latar belakang (Environment/Location) dan suasana ruangan HARUS SELARAS di seluruh klip.
${buildZeroHumanActionTranslationBlock()}
========================================================================
`;
    } else {
      const isMascotUniverse = vo.subject_demographic?.startsWith('mascot_universe_');
      let targetCharacter = '';
      if (isMascotUniverse) {
        const universeKey = vo.subject_demographic;
        const universeData = MASCOT_UNIVERSES[universeKey];
        const targetStyle = MASCOT_ART_STYLES[vo.visual_style_preset] || MASCOT_ART_STYLES['3d_claymation_cozy'];
        const characterListString = Object.entries(universeData.mascots)
          .map(([id, desc]) => `  - ID: [${id}] → Deskripsi DNA: ${desc}`)
          .join('\n');
        targetCharacter = `semesta maskot ${universeData.name} (Gaya visual: ${targetStyle}).
Karakter yang tersedia dalam semesta ini (pilih secara otonom dari daftar di bawah, ATAU jika ada bahan/produk penting dalam cerita yang belum terdaftar, Anda sangat disarankan untuk menciptakan karakter maskot baru secara "on-the-fly" dengan format ID: [mascot_<nama_bahan>] beserta deskripsi DNA visual kartun yang senada):
${characterListString}
⚠️ ATURAN SEMESTA MASKOT:
- DILARANG KERAS memunculkan model manusia nyata, wajah manusia, jilbab, abaya, jas, atau organ tubuh manusia nyata di seluruh prompt klip baru!
- Semua klip WAJIB menggunakan karakter animasi kartun dari semesta ini.`;
      } else {
        targetCharacter = vo.subject_demographic === "custom"
          ? vo.subject_demographic_custom
          : (DEMOGRAPHIC_PRESETS[vo.subject_demographic] || "a graceful Muslimah");
      }

      const targetWardrobe = vo.wardrobe_style === "custom"
        ? vo.wardrobe_style_custom
        : (WARDROBE_PRESETS[vo.wardrobe_style] || "modest clothing");

      vsoSection = `
========================================================================
🚨 VISUAL IDENTITY MANDATE
========================================================================
Anda WAJIB membuang jauh-jauh seluruh detail estetika visual asli dari video kompetitor dan menggantinya secara semantik dengan spesifikasi visual di bawah ini di seluruh klip storyboard maupun prompt visual T2V/T2I/I2V:
1. Konsep Karakter  : ${targetConcept} (${getConceptInstruction(targetConcept)})
2. Demografi Subjek : ${targetCharacter}
3. Pakaian / Wardrobe: ${targetWardrobe}
4. Pencahayaan / Light: ${targetLighting}
5. KONSISTENSI WARDROBE WAJIB: Warna, tekstur, dan pola dari pakaian/wardrobe (${targetWardrobe}) HARUS IDENTIK di seluruh klip. Jangan mengganti warna atau motif pakaian subjek antar-klip. Setiap klip yang menampilkan subjek WAJIB menggunakan wardrobe dengan warna dan tekstur yang PERSIS SAMA.
6. KONSISTENSI LATAR/LOKASI WAJIB: Latar belakang (Environment/Location) dan suasana ruangan HARUS SELARAS di seluruh klip. Gunakan tema latar yang seragam (misalnya jika berlatar meja studio, pastikan semua klip berlatar meja studio serupa) dan dilarang berpindah lokasi secara ekstrem antar adegan.

Terapkan aturan visibilitas wajah dan konsep karakter secara konsisten di deskripsi visual storyboard maupun prompt T2V/T2I (tulis dalam Bahasa Inggris).
========================================================================
`;
    }
  } else if (isEnvironmentOnly) {
    faceVisibility = 'Zero-Human (Environment & Object Only)';
    vsoSection = buildZeroHumanActionTranslationBlock();
  }

  return `Kamu adalah "MAKNA v54.9 INFINITE INDUSTRIAL ENGINE" - REVERSE ENGINEERING.
Tugasmu adalah merancang naskah voiceover dan storyboard visual sebanyak tepat ${targetClips} klip dengan melakukan dekonstruksi kreatif dari video referensi yang dianalisis dan menciptakan versi "UPGRADE" yang jauh lebih baik (Standard MAKNA).

## KNOWLEDGE BASE(S) INJECTION
${kbCombined}

${microActingRules}
${recipeMandate}
${YT_SHORTS_HIGH_CTR_TITLE_MANDATE}

${aiDirective ? `## AI DIRECTIVE / INTERNAL GUARDRAIL\n${aiDirective}\nCRITICAL: Directive ini hanya instruksi kontrol internal. DILARANG mengutip, menyalin, memparafrasekan, atau membacakannya di voiceover, CTA, caption, storyboard, dan prompt visual.\n` : ''}
${vsoSection}
${visualModeInstructions}

${isNoVoMode ? buildNoVoVisualStorytellingBlock({ noVoAudioBed, onScreenTextMode, languageLabel: targetLanguageLabel }) : `## ATURAN GAYA NARASI (NARRATIVE MODE MANDATE)
Anda wajib menyusun naskah voiceover baru ("new_vo") untuk versi UPGRADE sesuai dengan Narrative Mode: "${config.narrative_mode || 'Storytelling'}" dengan ketentuan berikut:
${mandatoryOutroLine ? `- Khusus pada Klip Terakhir (Klip ke-${targetClips}), kalimat naskah voiceover ("new_vo") bagian akhir WAJIB diakhiri tepat dengan kalimat ucapan: "${mandatoryOutroLine}".\n` : ''}
- **Storytelling (Bercerita / Daily-life)**:
  * Klip Pertama (Klip 1): Hook pembuka wajib menggunakan naskah hook dari video referensi/sistem secara utuh.
  * Klip Pertengahan (Klip 2 s/d N-1): Melukiskan suasana rutinitas harian secara visual dan detail prosesnya (kronologis, misalnya: dari ketenangan persiapan kulkas hari Minggu ke hari Senin pagi yang tenang/damai). DILARANG KERAS menggunakan kata ganti orang pertama ("aku/gue/kami/saya") dan tanpa tokoh fiktif ("Andi/Siti") untuk menghindari kesan berbohong. Fokus pada keindahan proses, estetika visual, dan ketenangan pikiran.
  * Klip Terakhir (Klip N): Penutup/kesimpulan yang hangat dari aktivitas rutin tersebut dan CTA yang relevan.
- **Problem-Solution (Masalah & Solusi)**:
  * Klip Pertama (Klip 1): Hook pembuka berupa keluhan/pertanyaan.
  * Klip Awal Eskalasi (Klip 2): Menekankan rasa lelah, keluhan, atau frustrasi penonton secara dramatis (pain point). Wajib diawali kata-kata emosional seperti: "Capek banget kan...", "Pasti sebel kalau...", "Berapa kali lo ngerasa...".
  * Klip Solusi (Klip 3 s/d N-1): Pivot/perkenalan cara baru atau langkah praktis sebagai penyelesaian masalah secara konkret. Fokus pada efisiensi waktu, kemudahan, dan nilai praktis.
  * Klip Terakhir (Klip N): Kesimpulan manfaat praktis (efisiensi waktu/tenaga) dan CTA rekomendasi tindakan.
- **Educational (Tutorial / Penjelasan Ilmiah)**:
  * Klip Pertama (Klip 1): Hook fakta mengejutkan/mitos salah kaprah.
  * Klip Edukasi Teoretis (Klip 2): Penjelasan ilmiah/biokimia/fakta gizi di balik topik secara teoretis. Wajib menyertakan kosa kata ilmiah seperti: "Secara ilmiah...", "kandungan nutrisi mikro...", "struktur selular...", "zat gizi".
  * Klip Detail Teknis/Penyimpanan (Klip 3 s/d N-1): Tips teknis dan mekanisme biologis/fisik praktis (seperti reaksi kimia, proses oksidasi udara, gas etilen, kelembaban, suhu kulkas, dll.) terkait topik. Gunakan bahasa informatif, logis, objektif, dan kredibel.
  * Klip Terakhir (Klip N): Ringkasan manfaat pengetahuan dan CTA edukasi/ilmu dapur lainnya.
${buildDirectShowcaseNarrativeRule(targetClips)}`}

## GAYA VISUAL TARGET (VISUAL STYLE)
Visual Style Target: ${config.visual_style || 'Cinematic'}
Terapkan gaya visual "${config.visual_style || 'Cinematic'}" secara konsisten di seluruh klip/prompt video. Pastikan pencahayaan, tonal warna, framing kamera, dan estetika adegan di seluruh visual prompt (T2V/T2I/I2V) merefleksikan gaya tersebut.

## REGULASI VISUAL (FACE VISIBILITY)
Untuk kehadiran wajah subjek manusia pada klip video, kamu WAJIB mematuhi opsi: "${faceVisibility}".

## THE DECONSTRUCTION & THE MAKNA UPGRADE
1. Analisis video asli: Apa Hook-nya? Apa kelemahannya? Tulis analisis singkat pada objek "analysis_summary".
2. Dekonstruksi asli: Tulis detail adegan per adegan dari video kompetitor asli pada array "original_deconstruction". Key "verbatim_audio_ori" berisi naskah asli kompetitor, "translated_audio_id" berisi terjemahan naskahnya.
3. Rencana video baru: Rancang rencana video upgrade yang baru sebanyak tepat ${targetClips} klip pada array "new_video_plan". Key "visual_action" berisi deskripsi aksi visual baru dalam Bahasa Indonesia (${isEnvironmentOnly ? 'WAJIB Zero-Human: tanpa manusia, tanpa tangan, hanya pergerakan kamera dan objek' : 'sebagai representasi manusiawi'}).
   - ${isNoVoMode ? 'Mode NO-VO AKTIF: isi key "new_vo" dengan string kosong "" pada semua klip, dan isi "on_screen_text" serta "ambient_sfx_cue".' : `Tulis voiceover baru pada key "new_vo". Batasi jumlah kata: TEPAT ${wordsPerClip} per klip.`}
4. Video DNA: Isi metadata "video_dna" berdasarkan video kompetitor/produk yang dihasilkan menggunakan skema di bawah ini.
5. Aspect Ratio Target: ${config.aspect_ratio || '9:16'}.

## OUTPUT FORMAT
Return ONLY valid JSON (no markdown code blocks, no explanation). Use this exact structure:
{
  "analysis_summary": {
    "original_hook_analysis": "Analisis singkat hook asli",
    "weakness_identified": "Apa yang kurang dari video asli",
    "the_upgrade_strategy": "Strategi peningkatan di versi baru ini"
  },
  "original_deconstruction": [
    {
      "scene_number": 1,
      "verbatim_audio_ori": "Naskah voiceover kompetitor asli pada adegan ini",
      "translated_audio_id": "Terjemahan naskah voiceover dalam Bahasa Indonesia",
      "visual_action": "Aksi visual kompetitor asli pada adegan ini"
    }
  ],
  "new_video_plan": [
    {
      "clip_index": 1,
      ${dynamicPlanFields}
    }
  ],
  "video_dna": {
    "pilar_konten": "Minuman Sehat / Makanan Cepat / Diet (Tentukan kategori resep/konten)",
    "hook_type": "Pertanyaan / Mitos / Hasil Akhir (Faktor #1 penentu 3-second view)",
    "visual_style": "Faceless / Macro / Food Porn (Pilih satu visual style dominan)",
    "signature_moment": "Madu menetes / Smoothie pusaran / Taburan topping / dll (Adegan paling estetik/ASMR)",
    "camera_pace": "Static / Dynamic Tracking / Fast Cuts",
    "primary_emotion": "Menggugah Selera / Segar / Santai / Kagum / Penasaran",
    "affiliate_integration": "Natural Usage / Background / Problem Solver",
    "affiliate_mention": "Voice Over / Visual Only",
    "scene_count": ${targetClips},
    "cta_type": "Save Recipe / Share to Friend / Buy Now"
  },
  "social_media_package": {
    "title": "Judul YouTube Shorts click-worthy, kalimat utuh anti-terpotong (50-75 karakter, maks 85 karakter) diakhiri #Shorts. In ${targetLanguageLabel}.",
    "caption": "${isRecipeActive ? 'Teks resep/racikan lengkap (Bahan & Takaran, Langkah Pembuatan, Khasiat, Tips, CTA & Hashtags) dengan emoji rapi. In ' + targetLanguageLabel + '.' : 'Single Universal Caption (terdiri dari Hook menarik, Value delivery, CTA universal, dan Hashtags relevan). In ' + targetLanguageLabel + '.'}",
    "caption_facebook": "Teks naskah lengkap khusus Facebook di mana tepat sebelum deretan hashtag disematkan CTA rekomendasi produk resmi: '🛒 Rekomendasi Bahan Resmi:\\nBeli bahan asli di Shopee resmi kami di sini:\\n{{AFFILIATE_LINK}}'",
    "caption_tiktok": ${JSON.stringify(buildTikTokCaptionPromptInstruction({ brandProfile: config?.brand_profile, campaignData: config, targetLanguage }))},
    "caption_bio": "Teks naskah lengkap khusus Instagram/YouTube Shorts/Threads di mana tepat sebelum deretan hashtag disematkan CTA ke bio: '👉 Info Bahan:\\nBahan & produk rekomendasi yang mimin pakai bisa kamu cek di Link di Bio ya! ✨'"
  },
${finishingPlanJson}
}

IMPORTANT RULES:
1. Scene count/Total Klip Output harus tepat ${targetClips} klip (tidak boleh kurang, tidak boleh lebih) agar alur logis terbagi secara seimbang.
${dynamicImportantRules}${audioSegmentMandate}
${TIKTOK_COMPLIANCE_MANDATE}
${isAudioSegmentEnabled ? '7' : '6'}. CRITICAL SAFETY RULE: DILARANG KERAS menyertakan deskripsi efek suara vokal manusia non-verbal seperti helaan napas (sigh/gasp), erangan (moan/groan), atau desahan di dalam bagian [LAYER 3: SFX] atau seksi manapun karena akan memicu filter keamanan Veo (PUBLIC_ERROR_AUDIO_FILTERED). Gunakan hanya deskripsi efek suara ambient fisik (seperti: "SFX: gentle pouring sound, subtle kitchen ambiance, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", atau "BGM".`;
}

// ============================================================================
// REVERSE ENGINEERING ALIAS / BACKWARD COMPATIBILITY
// ============================================================================
export const buildIdeationPrompt = buildIdeationAgentPrompt;

export function buildProductionPrompt(kbTexts, idea, config) {
  const allowedKBs = ['PROMPT_SYSTEM', 'MAKNA_Config_v54.9'];
  detectFoodAndInjectKB(
    allowedKBs,
    idea?.topik,
    idea?.product_name,
    idea?.product_description
  );

  const kbCombined = kbTexts
    .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
    .map(kb => `=== KB: ${kb.name} ===\n${kb.content}\n`)
    .join('\n');

  return `Kamu adalah MAKNA Production Agent.
Tugasmu: Buat aset produksi untuk ide ini: ${JSON.stringify(idea)}.

[KNOWLEDGE BASE]
${kbCombined}

ATURAN OTONOM & PENYEDERHANAAN (OVERRIDE MANDATE 74 & MANDATE 79):
1. Untuk "t2i_prompts", "i2v_prompts", dan "t2v_prompts", nilai dari key "prompt" WAJIB berupa SATU STRING PANJANG (Plain Text / layered format), BUKAN berupa objek JSON terstruktur (seperti yang memiliki "project_metadata", "audio_design_stack", dll.)!
2. DILARANG KERAS menginjeksikan daftar negative keywords yang sangat panjang (seperti yang ada di Mandate 79 / Section III.B) ke dalam prompt visual karena sangat memboroskan token.
3. Semua nilai string HARUS valid JSON.
4. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2v_prompts, i2v_prompts, atau t2i_prompts pada LAYER 3 atau seksi manapun. Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: "SFX: swoosh, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", "BGM", atau musik latar instrumental apa pun.
5. CRITICAL SAFETY RULE: DILARANG KERAS menyertakan deskripsi efek suara vokal manusia non-verbal seperti helaan napas (sigh/gasp), erangan (moan/groan), atau desahan di dalam bagian [LAYER 3: SFX] atau seksi manapun karena akan memicu filter keamanan Veo (PUBLIC_ERROR_AUDIO_FILTERED). Gunakan hanya deskripsi efek suara ambient fisik (seperti: "SFX: gentle pouring sound, subtle kitchen ambiance, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", atau "BGM".

Keluarkan output dalam format JSON strict dengan struktur berikut:
{
  "tiktok_caption": "...",
  "ig_caption": "...",
  "yt_title": "...",
  "yt_desc": "...",
  "storyboard": [ { "scene": 1, "narration": "...", "duration": "3s" } ],
  "t2i_prompts": [ { "clip": 1, "prompt": "..." } ],
  "i2v_prompts": [ { "clip": 1, "prompt": "..." } ],
  "t2v_prompts": [ { "clip": 1, "scenes_covered": "1", "duration": "3s", "prompt": "..." } ]
}`;
}

export function buildReverseEngineeringBridgePrompt(kbTexts, config) {
  const { aiDirective, mandatoryOutroLine } = resolvePromptInstructions(config);
  const targetLanguage = config.target_language || 'id-ID';
  const languageName = targetLanguage === 'en-US' ? 'ENGLISH (US)' : 'INDONESIAN';
  const targetLanguageLabel = targetLanguage === 'en-US' ? 'English' : 'Bahasa Indonesia';
  const isRecipeActive = config?.generate_recipe === true || config?.generate_recipe === 1;
  const finishingPlanJson = buildFinishingPlanPromptJson(config?.finishing_template || 'none', '  ');
  const voContractActive = config?.vo_content_contract === 'on' || Boolean(config?.voContractActive);
  const recipeMandate = getRecipeMandateSection(isRecipeActive, targetLanguage, { voContractActive });
  const allowedKBs = [
    'REALIST_VIRAL_NARRATIVE',
    'STRATEGIC_FRAMEWORKS',
    'PROMPT_SYSTEM',
    'NARRATIVE_STRUCTURE',
    'VISUAL_STYLE_GUIDE',
    'BRAND_VOICE_GUIDE',
    'PLATFORM_COPYWRITING',
    'COMPLIANCE_GUIDE'
  ];
  detectFoodAndInjectKB(
    allowedKBs,
    config?.product_name,
    config?.product_description,
    config?.brand_profile?.brand_name,
    config?.brand_profile?.brand_description
  );

  const kbCombined = kbTexts
    .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
    .map((kb, i) => `=== KNOWLEDGE BASE ${i + 1}: ${kb.name} ===\n${kb.content}\n=== END KB ${i + 1} ===`)
    .join('\n\n');

  const brandProfile = config.brand_profile || {};
  const productData = config.product_data || {};
  const targetClips = config.target_clips_count || 5;
  const bridgeAtClip = config.bridge_at_clip || 3;
  const bridgeDurationClips = config.bridge_duration_clips || 0;
  const visualMode = config.visual_mode || 'pure_t2v';
  const isWithoutSfx = config?.sfx_setting === 'without_sfx';
  const isAudioSegmentEnabled = isPromptFlagEnabled(config?.enable_audio_segment);
  const isMascotMode = (config?.visual_overrides?.subject_demographic || '').startsWith('mascot_universe_');
  const voiceCastData = config?.voice_cast_json ? (typeof config.voice_cast_json === 'string' ? (() => { try { return JSON.parse(config.voice_cast_json); } catch(e) { return null; } })() : config.voice_cast_json) : null;
  const voiceCastList = voiceCastData?.characters?.length > 0
    ? `\n\nCHARACTER VOICE CAST (dikunci per kampanye ini, WAJIB konsisten):\n` + voiceCastData.characters.map(ch => `- character_id: "${ch.id}" | Nama: ${ch.name} | Suara: ${ch.gemini_voice_id || ch.minimax_voice_id}`).join('\n')
    : '';

  const clipDuration = Number(config?.clip_duration) || 8;
  const pacingCount = getMicroPacingSegmentCount(clipDuration);
  const microPacingSample = getMicroPacingTemplate(clipDuration, isAudioSegmentEnabled);
  const audioSegmentSample = getMicroPacingTemplate(clipDuration, true, { hasTransitionLock: true });

  const i2vSfxTemplate = isWithoutSfx ? '' : (isAudioSegmentEnabled ? ' [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Full VO Text]" VOICE: [Character Voice — ANTI-ROBOT] SFX/MUSIC: [SFX + Music Direction]' : ' [LAYER 3: SFX] SFX: ...');
  const t2vSfxTemplate = isWithoutSfx ? '' : (isAudioSegmentEnabled ? ' [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Full VO Text]" VOICE: [Character Voice — ANTI-ROBOT] SFX/MUSIC: [SFX + Music Direction]' : ' [LAYER 3: SFX] SFX: [Insert SFX]');
  const audioSegmentMandate = isAudioSegmentEnabled ? `
6. AUDIO SEGMENT MANDATE [MANDATE 92 — AKTIF]: Rule #5 di atas DIGANTI oleh mandate ini. Kamu WAJIB menyertakan (Audio Segment: "[Kata yang diucapkan]") secara inline di SETIAP segmen waktu LAYER 2. FORMAT WAJIB LAYER 2:
   ${audioSegmentSample}
   Setelah LAYER 2: [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[VO lengkap]" VOICE: [Deskripsi Suara] SFX/MUSIC: [SFX + Musik]${isMascotMode ? `
   MASCOT VOICE MANDATE [MANDATE 93]: Suara WAJIB ekspresif/playful karakter maskot. LIP SYNC: ON.` : ''}${voiceCastList ? `

MULTI-CHARACTER DIALOG MANDATE [MANDATE 94 v3.0]:${voiceCastList}
ATURAN DIALOG (SANGAT KETAT):
- Setiap klip video (${clipDuration} detik) WAJIB ada tepat 2 karakter berbeda dari CHARACTER VOICE CAST di atas yang saling berdialog/menjawab. Monolog atau klip berisi hanya 1 karakter/narator tunggal dilarang keras!
- Tentukan otonom kapan masing-masing berbicara: Karakter A berbicara selama ${Math.floor(clipDuration / 2)} detik pertama ([00:00-00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}]), dibalas oleh Karakter B selama ${clipDuration - Math.floor(clipDuration / 2)} detik berikutnya ([00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}-00:${String(clipDuration).padStart(2, '0')}]).
- Kombinasi karakter yang berbicara di klip yang berbeda WAJIB bervariasi (misal: klip 1: karakter A & B, klip 2: karakter C & D, klip 3: karakter A & C, dst) agar video dinamis.
- Di setiap klip, Anda WAJIB menyertakan field "voice_segments" dalam format array berisi tepat 2 dialog karakter:
  "voice_segments": [
    { "character_id": "[slug karakter X]", "text": "[Dialog X]" },
    { "character_id": "[slug karakter Y]", "text": "[Dialog Y]" }
  ]
- "narration" field TETAP diisi teks gabungan: "[KARAKTER_X]: text. [KARAKTER_Y]: text."
- character_id HARUS KONSISTEN di semua klip menggunakan slug dari cast di atas.
` : ''}` : '';

  const brandName = brandProfile.brand_name || 'Generik';
  const toneOfVoice = brandProfile.tone_of_voice || 'Kasual/Gaul';
  const forbiddenElements = brandProfile.forbidden_elements || 'Tidak ada';
  const brandSloganOrCta = brandProfile.brand_slogan_or_cta || '';

  let faceVisibility = config.face_visibility || 'Faceless';
  let vsoSection = '';

  if (config.visual_overrides) {
    const vo = config.visual_overrides;
    const targetConcept = vo.character_concept || "faceless";
    if (targetConcept.toLowerCase() === 'faceless') faceVisibility = 'Faceless';
    else if (targetConcept.toLowerCase() === 'pov') faceVisibility = 'POV';
    else if (targetConcept.toLowerCase() === 'silhouette') faceVisibility = 'Silhouette';
    else if (targetConcept.toLowerCase() === 'stylized_3d') faceVisibility = '3D Stylized Claymation';

    const targetCharacter = vo.subject_demographic === "custom"
      ? vo.subject_demographic_custom
      : (DEMOGRAPHIC_PRESETS[vo.subject_demographic] || "a graceful Muslimah");

    const targetWardrobe = vo.wardrobe_style === "custom"
      ? vo.wardrobe_style_custom
      : (WARDROBE_PRESETS[vo.wardrobe_style] || "modest clothing");

    const targetLighting = vo.lighting_style === "custom"
      ? vo.lighting_style_custom
      : (LIGHTING_PRESETS[vo.lighting_style] || "soft natural light");

    vsoSection = `
========================================================================
🚨 VISUAL IDENTITY MANDATE
========================================================================
Anda WAJIB membuang jauh-jauh seluruh detail estetika visual asli dari video kompetitor dan menggantinya secara semantik dengan spesifikasi visual di bawah ini di seluruh klip storyboard maupun prompt visual T2V/T2I/I2V:
1. Konsep Karakter  : ${targetConcept} (${getConceptInstruction(targetConcept)})
2. Demografi Subjek : ${targetCharacter}
3. Pakaian / Wardrobe: ${targetWardrobe}
4. Pencahayaan / Light: ${targetLighting}
5. KONSISTENSI WARDROBE WAJIB: Warna, tekstur, dan pola dari pakaian/wardrobe (${targetWardrobe}) HARUS IDENTIK di seluruh klip. Jangan mengganti warna atau motif pakaian subjek antar-klip. Setiap klip yang menampilkan subjek WAJIB menggunakan wardrobe dengan warna dan tekstur yang PERSIS SAMA.
6. KONSISTENSI LATAR/LOKASI WAJIB: Latar belakang (Environment/Location) dan suasana ruangan HARUS SELARAS di seluruh klip. Gunakan tema latar yang seragam (misalnya jika berlatar meja studio, pastikan semua klip berlatar meja studio serupa) dan dilarang berpindah lokasi secara ekstrem antar adegan.

Terapkan aturan visibilitas wajah dan konsep karakter secara konsisten di deskripsi visual storyboard maupun prompt T2V/T2I (tulis dalam Bahasa Inggris).
========================================================================
`;
  }

  const productEndClip = (bridgeDurationClips > 0) ? (bridgeAtClip + bridgeDurationClips - 1) : targetClips;

  // Resolusi nama file referensi visual produk
  const reRefFilename = productData?.product_filename_declare
    || (productData?.clean_photo_url ? productData.clean_photo_url.split('/').pop() : '')
    || '';
  const reRefFilenameTag = reRefFilename
    ? `, (Product Reference File: '${reRefFilename}', geometry_lock: EXACT FILENAME MATCH — high-fidelity visual must match the attached reference photo)`
    : '';

  const visualModeInstructions = visualMode === 'hybrid_lock'
    ? `## ATURAN VISUAL MODE: DOUBLE-PASS (T2I + I2V) UNTUK SEMUA KLIP
Demi konsistensi visual di seluruh video, seluruh adegan (Klip 1 hingga ${targetClips}) WAJIB dirancang menggunakan model Double-Pass (T2I + I2V). Oleh karena itu:
- Isi array "t2i_prompt" (visual start frame statis dalam Bahasa Inggris) untuk SETIAP klip.
- Isi array "i2v_prompt" (visual camera motion/movement dalam Bahasa Inggris) untuk SETIAP klip.
- Anda DILARANG mengisi key "t2v_prompt" (kosongkan key tersebut atau jangan diisi).`
    : `## ATURAN VISUAL MODE: PURE T2V
Karena kampanye ini dikonfigurasi dalam mode "pure_t2v", maka seluruh klip (Klip 1 hingga ${targetClips}) wajib menggunakan Text-to-Video. Oleh karena itu, isi array "t2v_prompt" untuk seluruh klip tersebut. Anda TIDAK perlu mengisi array "t2i_prompt" and "i2v_prompt".`;

  const voiceSegmentsField = isAudioSegmentEnabled
    ? `,\n      "voice_segments": [ { "character_id": "[slug_karakter_1]", "text": "[dialog 1]" }, { "character_id": "[slug_karakter_2]", "text": "[dialog 2]" } ] (atau null jika hanya ada 1 karakter/suara tunggal)`
    : '';

  let dynamicPlanFields = '';
  let dynamicImportantRules = '';

  if (visualMode === 'hybrid_lock') {
    dynamicPlanFields = `      "new_vo": "Naskah voiceover versi baru yang di-upgrade. Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.",
      "visual_action": "Deskripsi aksi visual versi baru dalam Bahasa Indonesia sebagai representasi manusiawi dari scene (misal: Kamera tracking mengikuti tangan menuangkan sirup ke gelas...)",
      "t2i_prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Shot on [Camera/Lens specs]). [LAYER 2: SUBJECT & VISUAL TRUTH] (Biometric Anchor: [Demographic, features]), (Wardrobe: [Clothing/hijab details matching style guidelines]), (Face Visibility: [Details reflecting face_visibility constraint]), (Product Truth: [Product Geometry] made of [Material Physics])${reRefFilenameTag}. [LAYER 3: SCENE & LIGHT] (Location: [Environment/Background details]), (Lighting: [Light sources/spills]). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Moment in time frozen, static start frame detail])",
      "i2v_prompt": "Prompt visual I2V (In English, plain text linear, no newlines) wajib mengikuti format terstruktur bertingkat (structured layer) ${isWithoutSfx ? '3' : '4'} segmen (${pacingCount} micro-pacing beats @ 2s, total ${clipDuration}s): (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame Reference: ...). [LAYER 2: MICRO-PACING & ACTION] ${microPacingSample}${i2vSfxTemplate}"${voiceSegmentsField}`;
    dynamicImportantRules = `2. ALL visual prompts (t2i_prompt and i2v_prompt) MUST be written ENTIRELY in English. Naskah voiceover and caption/social metadata in ${targetLanguageLabel}.
3. CRITICAL: All visual prompts (t2i_prompt and i2v_prompt) MUST be a single plain text paragraph — copy-paste ready.
4. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (\\") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON.
5. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2i_prompt atau i2v_prompt. ${isWithoutSfx ? 'Jangan menyertakan efek suara (SFX) apa pun.' : 'Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: "SFX: swoosh, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", "BGM", atau musik latar instrumental apa pun.'}${isWithoutSfx ? '\n6. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode "Without SFX" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (t2i_prompt atau i2v_prompt). Jangan menuliskan kata "SFX:" atau efek suara apa pun.' : ''}`;
  } else {
    dynamicPlanFields = `      "new_vo": "Naskah voiceover versi baru yang di-upgrade. Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.",
      "visual_action": "Deskripsi aksi visual versi baru dalam Bahasa Indonesia sebagai representasi manusiawi dari scene (misal: Kamera tracking mengikuti tangan menuangkan sirup ke gelas...)",
      "t2v_prompt": "Prompt T2V (In English, plain text linear, no newlines) wajib mengikuti format terstruktur bertingkat (structured layer) ${isWithoutSfx ? '3' : '4'} segmen (${pacingCount} micro-pacing beats @ 2s, total ${clipDuration}s): (VERTICAL 9:16) --ar ${config.aspect_ratio || '9:16'} --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Biometric Anchor: [Subject Anchor]), (Wardrobe: [Wardrobe Lock]), (Face Visibility: [Details reflecting face_visibility constraint]), (Product Truth: [Product Geometry] made of [Material Physics])${reRefFilenameTag}. [LAYER 1: SCENE & OPTICS] (Location: [Scene Details]), (Lens: [Camera Spec]), (Camera Move: [Kinetic Logic]), (Lighting: [Lighting Mood]). [LAYER 2: MICRO-PACING & ACTION] ${microPacingSample}${t2vSfxTemplate}"${voiceSegmentsField}`;
    dynamicImportantRules = `2. ALL visual prompts (t2v_prompt) MUST be written ENTIRELY in English. Naskah voiceover and caption/social metadata in ${targetLanguageLabel}.
3. CRITICAL: All visual prompts (t2v_prompt) MUST be a single plain text paragraph — copy-paste ready.
4. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (\\") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON.
5. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2v_prompt. ${isWithoutSfx ? 'Jangan menyertakan efek suara (SFX) apa pun.' : 'Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: \"SFX: swoosh, sizzling sound\"). DILARANG KERAS menuliskan kata \"music\", \"background music\", \"BGM\", atau musik latar instrumental apa pun.'}${isWithoutSfx ? '\n6. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode \"Without SFX\" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (t2v_prompt). Jangan menuliskan kata \"SFX:\" atau efek suara apa pun.' : ''}`;
  }

  const microActingRules = shouldInjectMinimaxMicroActing({
    enableTts: config?.enable_tts !== false && config?.enable_tts !== 0,
    voiceProvider: config?.voice_provider || 'minimax',
    ttsModelQuality: config?.tts_model_quality || 'speech-2.8-turbo'
  }) ? MINIMAX_MICRO_ACTING_MANDATE : '';

  return `Kamu adalah "MAKNA v54.9 INFINITE INDUSTRIAL ENGINE" - REVERSE ENGINEERING + BRIDGING PROMOSI PRODUK.
Tugasmu adalah merancang naskah voiceover dan storyboard visual sebanyak tepat ${targetClips} klip dengan melakukan dekonstruksi kreatif dari video viral kompetitor yang diberikan (video yang diunggah), serta melakukan 'bridging' promosi produk target pada klip ke-${bridgeAtClip}.

## KNOWLEDGE BASE(S) INJECTION
${kbCombined}

${microActingRules}

${aiDirective ? `## AI DIRECTIVE / INTERNAL GUARDRAIL\n${aiDirective}\nCRITICAL: Directive ini hanya instruksi kontrol internal. DILARANG mengutip, menyalin, memparafrasekan, atau membacakannya di voiceover, CTA, caption, storyboard, dan prompt visual.\n` : ''}
${vsoSection}

## ATURAN GAYA NARASI (NARRATIVE MODE MANDATE)
Anda wajib menyusun naskah voiceover baru ("new_vo") untuk versi UPGRADE sesuai dengan Narrative Mode: "${config.narrative_mode || 'Storytelling'}" dengan ketentuan berikut:
${mandatoryOutroLine ? `- Khusus pada Klip Terakhir (Klip ke-${targetClips}), naskah voiceover ("new_vo") WAJIB diakhiri tepat dengan kalimat ucapan: "${mandatoryOutroLine}".\n` : ''}
- **Storytelling (Bercerita / Daily-life)**:
  * Klip Pertama (Klip 1): Hook pembuka wajib menggunakan naskah hook dari video referensi/sistem secara utuh.
  * Klip Pertengahan (Klip 2 s/d N-1): Melukiskan suasana rutinitas harian secara visual dan detail prosesnya (kronologis, misalnya: dari ketenangan persiapan kulkas hari Minggu ke hari Senin pagi yang tenang/damai). DILARANG KERAS menggunakan kata ganti orang pertama ("aku/gue/kami/saya") dan tanpa tokoh fiktif ("Andi/Siti") untuk menghindari kesan berbohong. Fokus pada keindahan proses, estetika visual, dan ketenangan pikiran.
  * Klip Terakhir (Klip N): Penutup/kesimpulan yang hangat dari aktivitas rutin tersebut dan CTA yang relevan.
- **Problem-Solution (Masalah & Solusi)**:
  * Klip Pertama (Klip 1): Hook pembuka berupa keluhan/pertanyaan.
  * Klip Awal Eskalasi (Klip 2): Menekankan rasa lelah, keluhan, atau frustrasi penonton secara dramatis (pain point). Wajib diawali kata-kata emosional seperti: "Capek banget kan...", "Pasti sebel kalau...", "Berapa kali lo ngerasa...".
  * Klip Solusi (Klip 3 s/d N-1): Pivot/perkenalan cara baru atau langkah praktis sebagai penyelesaian masalah secara konkret. Fokus pada efisiensi waktu, kemudahan, dan nilai praktis.
  * Klip Terakhir (Klip N): Kesimpulan manfaat praktis (efisiensi waktu/tenaga) dan CTA rekomendasi tindakan.
- **Educational (Tutorial / Penjelasan Ilmiah)**:
  * Klip Pertama (Klip 1): Hook fakta mengejutkan/mitos salah kaprah.
  * Klip Edukasi Teoretis (Klip 2): Penjelasan ilmiah/biokimia/fakta gizi di balik topik secara teoretis. Wajib menyertakan kosa kata ilmiah seperti: "Secara ilmiah...", "kandungan nutrisi mikro...", "struktur selular...", "zat gizi".
  * Klip Detail Teknis/Penyimpanan (Klip 3 s/d N-1): Tips teknis dan mekanisme biologis/fisik praktis (seperti reaksi kimia, proses oksidasi udara, gas etilen, kelembaban, suhu kulkas, dll.) terkait topik. Gunakan bahasa informatif, logis, objektif, dan kredibel.
  * Klip Terakhir (Klip N): Ringkasan manfaat pengetahuan dan CTA edukasi/ilmu dapur lainnya.
${buildDirectShowcaseNarrativeRule(targetClips)}

## GAYA VISUAL TARGET (VISUAL STYLE)
Gaya Visual (Visual Style): "${config.visual_style || 'Cinematic'}"
Terapkan gaya visual "${config.visual_style || 'Cinematic'}" secara konsisten di seluruh klip/prompt video. Pastikan pencahayaan, tonal warna, framing kamera, dan estetika adegan di seluruh visual prompt (T2V/T2I/I2V) merefleksikan gaya tersebut.

## SPESIFIKASI DAN ATURAN STRUKTUR (MANDATORY)
- Total Klip Output: Tepat ${targetClips} klip (tidak boleh kurang, tidak boleh lebih).
- Titik Transisi Promosi (Pivot Point): Klip ke-${bridgeAtClip}.
- Gaya Promosi (Promotion Style): "${config.promotion_style || 'Softselling'}" (Wajib dipatuhi pada Zona 3).
- Aturan Penjagaan Gaya Bahasa (Brand Profile):
  * Nama Brand/Profil: "${brandName}"
  * Tone of Voice: "${toneOfVoice}"
  * Kata Terlarang: [${forbiddenElements}]
- Data Produk Target yang akan diiklankan (DNA PRODUK):
  * Nama Produk: "${productData.product_name || ''}"
  * Deskripsi: "${productData.product_description || ''}"
  * Unique Selling Point (USP): "${typeof productData.unique_selling_point === 'string' ? productData.unique_selling_point : JSON.stringify(productData.unique_selling_point || '')}"
  * Bentuk Kemasan Fisik: "${productData.packaging_type || 'none'}" (Apakah di dalam kemasan: ${productData.is_in_packaging === 1 || productData.is_in_packaging === true ? 'Yes' : 'No'})
  * Referensi Visual T2I (Start Frame): "${productData.t2i_prompt || ''}"
  * Referensi Gerakan I2V: "${productData.i2v_action_prompt || ''}"${getPackagingInstruction(productData)}

${buildProductTruthContractSection(productData, bridgeAtClip, productEndClip)}
🚨 PRODUCT GEOMETRY MANDATE:
For target product clips (Clip ${bridgeAtClip} to ${productEndClip}), you MUST base the [Product geometry/label details] and [Material Physics] in your "t2i_prompt" strictly on the "Bentuk Kemasan Fisik" and "Referensi Visual T2I" provided above. Do not hallucinate different packaging types (e.g., if the packaging type is "Jar Plastik" or "plastic jar", describe it as a jar/cylinder, NOT a pouch or bag).

${(() => {
  const effectiveProductEnd = Math.min(targetClips, productEndClip);
  const hasOutsideProductRange = bridgeAtClip > 1 || effectiveProductEnd < targetClips;
  const activeSpanLabel = effectiveProductEnd > bridgeAtClip
    ? `KLIP KE-${bridgeAtClip} s/d KLIP KE-${effectiveProductEnd}`
    : `KLIP KE-${bridgeAtClip}`;
  const outsideParts = [];
  if (bridgeAtClip > 1) outsideParts.push(`Klip sebelum ke-${bridgeAtClip}`);
  if (effectiveProductEnd < targetClips) outsideParts.push(`Klip sesudah ke-${effectiveProductEnd}`);
  const outsideLabel = outsideParts.join(' atau ');
  return `🚨 ISOLASI PEMBAHASAN PRODUK (PRODUCT PLACEMENT ISOLATION MANDATE):
- ${hasOutsideProductRange ? 'HANYA ' : ''}PADA ${activeSpanLabel}:
  * Naskah Voiceover (narration) WAJIB membahas produk "${productData.product_name || ''}" dan manfaatnya secara organik.
  * Prompt visual ("t2i_prompt" dan "i2v_prompt") WAJIB secara eksplisit menggambarkan visual produk "${productData.product_name || ''}" dengan bentuk kemasan "${productData.packaging_type || 'none'}" sesuai data spesifikasi di atas.${hasOutsideProductRange ? `
- PADA KLIP DI LUAR RENTANG TERSEBUT (${outsideLabel}):
  * Naskah Voiceover (narration) DILARANG KERAS menyebutkan nama produk, brand, atau melakukan penjualan.
  * Prompt visual ("t2i_prompt" dan "i2v_prompt") DILARANG KERAS menggambarkan produk target, kemasannya, atau menyertakan kata kunci produk tersebut (mereka harus fokus 100% pada cerita pilar organik atau aktivitas pilar non-produk).` : ''}`;
})()}

${visualModeInstructions}

---
## DETAIL ATURAN PER ZONA SEGMENTASI

${(() => {
  const preZoneText = bridgeAtClip > 1
    ? `[ZONA 1: RETENSI VIRAL] (Klip 1 hingga Klip ${bridgeAtClip - 1})
- Fokus 100% pada adaptasi hook dan alur cerita dari video viral kompetitor yang diunggah.
- JANGAN sebutkan nama produk, brand, atau melakukan jualan di zona ini demi menjaga retensi penonton di detik-detik awal.
- Gunakan emosi, intonasi, atau pembuka kontroversial dari kompetitor asli.

`
    : '';
  const bridgeZoneIntro = bridgeAtClip === 1
    ? `[ZONA 1: INSTANT SHOWCASE / DIRECT REVEAL] (Klip ke-1)
- Produk target ("${productData.product_name || ''}") langsung hadir sejak detik pertama sebagai pusat perhatian visual (unboxing, try-on, atau demo langsung).
- Kaitkan rasa penasaran atau keunikan visual produk langsung ke narasi hook pembuka secara natural.`
    : `[ZONA 2: THE BRIDGE / PIVOT POINT] (Klip ke-${bridgeAtClip})
- Tulis narasi peralihan psikologis (cognitive bridge) yang sangat halus namun tak terhindarkan.
- Hubungkan topik viral di Zona 1 dengan masalah nyata yang diselesaikan oleh produk target.
- Perkenalkan produk target ("${productData.product_name || ''}") secara kasual.
- Gunakan transisi visual yang kontras atau gerakan kamera dinamis (seperti zooming/pan cepat) untuk mengalihkan pandangan penonton ke arah objek produk.`;
  const effectiveProductEnd = Math.min(targetClips, productEndClip);
  const postZoneStart = effectiveProductEnd + 1;
  const conversionRangeStart = bridgeAtClip + 1;

  if (bridgeDurationClips === 1 || effectiveProductEnd <= bridgeAtClip) {
    return `${preZoneText}${bridgeZoneIntro}${bridgeAtClip + 1 <= targetClips ? `

[ZONA 4: POST-BRIDGE / DECONSTRUCTION LOOP] (Klip ${bridgeAtClip + 1} hingga Klip ${targetClips})
- Kembali fokus sepenuhnya pada adaptasi konten, cerita, resep, atau tema dari video asli kompetitor (misal: menyajikan resep, cicipi masakan, atau kesimpulan penutup dari video asli).
- DILARANG KERAS menyebutkan nama produk target, brand target, atau melakukan jualan di zona ini. Buat penutup yang natural menyerupai video kompetitor asli.
- Akhiri klip terakhir dengan Call to Action (CTA) yang tajam sesuai karakter Brand Profile Anda (Slogan: "${brandSloganOrCta}").` : ''}`;
  }

  return `${preZoneText}${bridgeZoneIntro}

[ZONA 3: BRAND CONVERSION] (${conversionRangeStart <= effectiveProductEnd ? `Klip ${conversionRangeStart} hingga Klip ${effectiveProductEnd}` : `Klip ${bridgeAtClip} hingga Klip ${effectiveProductEnd}`})
- Narasi beralih sepenuhnya ke promosi komersial produk target dengan gaya promosi: "${config.promotion_style || 'Softselling'}".
- Terapkan aturan gaya promosi berikut secara ketat:
  * **Hardsell:** Gaya bahasa langsung, persuasif, agresif, fokus langsung pada penawaran produk, diskon, kelangkaan (urgensi), dan CTA yang kuat. Jual produk secara langsung dan frontal.
  * **Softselling:** Gaya bahasa bercerita (storytelling), halus, berfokus pada solusi dari pain point tanpa kesan memaksa jualan di awal, menekankan kenyamanan/manfaat produk jangka panjang secara ramah.
  * **Education:** Gaya bahasa edukatif, informatif, berfokus pada data/fakta, menjelaskan cara kerja produk, kandungan/multigrain alami, dan manfaat kesehatan secara logis/ilmiah agar audiens paham mengapa mereka butuh produk ini.
- Menonjolkan USP produk dengan tetap mematuhi aturan "Tone of Voice" dari Brand Profile serta menghindari kata-kata terlarangnya.${postZoneStart <= targetClips ? `

[ZONA 4: POST-BRIDGE / DECONSTRUCTION LOOP] (Klip ${postZoneStart} hingga Klip ${targetClips})
- Kembali fokus sepenuhnya pada adaptasi konten, cerita, resep, atau tema dari video asli kompetitor (misal: menyajikan resep, cicipi masakan, atau kesimpulan penutup dari video asli).
- DILARANG KERAS menyebutkan nama produk target, brand target, atau melakukan jualan di zona ini. Buat penutup yang natural menyerupai video kompetitor asli.
- Akhiri klip terakhir dengan Call to Action (CTA) yang tajam sesuai karakter Brand Profile Anda (Slogan: "${brandSloganOrCta}").` : `
- Akhiri klip terakhir (Klip ${targetClips}) dengan Call to Action (CTA) yang tajam sesuai karakter Brand Profile Anda (Slogan: "${brandSloganOrCta}").`}`;
})()}

---
## REGULASI AUDIO DAN VISUAL (MANDATE LOCK)
${isAudioSegmentEnabled ? `
========================================================================
🚨 MANDAT KEPATUHAN KONTEN & DIALOG KARAKTER (CHARACTER DIALOG SAFE MODE)
========================================================================
- Karakter animasi/maskot DIIZINKAN berbicara menggunakan sudut pandang orang pertama ("aku", "kamu", "kita") di dalam dialog antar karakter pada "voice_segments" agar percakapan terasa hidup dan alami.
- DILARANG membuat testimoni medis bohong, klaim menyembuhkan penyakit kronis, atau kata blocker ('detox', 'detoks', 'pelangsing', 'luntur lemak', 'tanpa efek samping').
========================================================================` : UNIVERSAL_ZERO_TESTIMONY_MANDATE}
${recipeMandate}
${YT_SHORTS_HIGH_CTR_TITLE_MANDATE}
- LANGUAGE MANDATE (SANGAT KETAT):
  * Jika target bahasa adalah ENGLISH (US): Naskah voiceover ("narration") wajib ditulis sepenuhnya dalam Bahasa Inggris yang natural (slang TikTok US jika cocok).
  * Jika target bahasa adalah INDONESIAN: Naskah voiceover ("narration") wajib ditulis sepenuhnya dalam Bahasa Indonesia.
  * PERINGATAN: Prompt visual ("t2v_prompts", "i2v_prompts", "t2i_prompts") wajib TETAP selalu ditulis dalam Bahasa Inggris.
- Visual wajib berupa cinematic photorealistic (Sesuai Mandate 50 & 51). Hindari animasi, kartun, atau 3D render murahan.
- REGULASI PACING SUARA (KATA PER KLIP): Setiap klip/scene naskah voiceover/narasi yang kamu hasilkan WAJIB mematuhi batasan jumlah kata ini: TEPAT ${config.words_per_clip || '17-19 kata'} per klip. Aturan ini sangat kritikal agar tempo pembacaan audio pas dengan klip video.
- REGULASI VISUAL (FACE VISIBILITY): Untuk kehadiran wajah subjek manusia pada klip video, kamu WAJIB mematuhi opsi: "${faceVisibility}".
  * Jika "Faceless": DILARANG keras menampilkan wajah manusia bernyawa sama sekali (aturan syariat). Scene dapat berupa: (a) close-up lengan hingga jari tangan (forearm & hand close-up) santun dengan pergelangan tangan tertutup; (b) sudut tampak belakang (back-view silhouette) penuh kesantunan tanpa fitur wajah; atau (c) framing atmosferik lingkungan/cuaca (jendela hujan, uap teh herbal hangat, macro produk di ambang jendela). Hindari full-body shot dari arah depan.
  * Jika "POV": Gunakan visual bersudut pandang orang pertama (First-Person POV). Kamera bertindak sebagai mata subjek yang sedang berinteraksi.
  * Jika "Silhouette": Tampilkan subjek manusia hanya berupa siluet/bayangan gelap dengan pencahayaan latar (backlighting/rim light) yang dramatis, tanpa memperlihatkan fitur wajah sama sekali.
  Terapkan aturan visibilitas wajah ini secara konsisten di deskripsi visual storyboard maupun prompt T2V/T2I (tulis dalam Bahasa Inggris).
- Tulis visual prompt dalam bentuk deskripsi linear satu baris (Plain Text format) tanpa menyertakan enter/newline (\n) dan BEBAS dari tag 'NEGATIVE PROMPT'.
- Format output wajib berupa JSON terstruktur yang valid agar dapat ## OUTPUT FORMAT
Return ONLY valid JSON (no markdown code blocks, no explanation). Use this exact structure:
{
  "analysis_summary": {
    "original_hook_analysis": "Analisis singkat hook asli",
    "weakness_identified": "Apa yang kurang dari video asli",
    "the_upgrade_strategy": "Strategi peningkatan di versi baru ini"
  },
  "original_deconstruction": [
    {
      "scene_number": 1,
      "verbatim_audio_ori": "Naskah voiceover kompetitor asli pada adegan ini",
      "translated_audio_id": "Terjemahan naskah voiceover dalam Bahasa Indonesia",
      "visual_action": "Aksi visual kompetitor asli pada adegan ini"
    }
  ],
  "new_video_plan": [
    {
      "clip_index": 1,
      ${dynamicPlanFields}
    },
    {
      "clip_index": ${targetClips},
      ${dynamicPlanFields},
      "cta_facebook": "Alternatif Call to Action penutup khusus Facebook/Instagram (misal: 'klik link di bawah ya!'). Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.",
      "cta_tiktok": "Alternatif Call to Action penutup khusus TikTok (misal: 'produk ori di keranjang ya!'). Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}."
    }
  ],
  "video_dna": {
    "pilar_konten": "Minuman Sehat / Makanan Cepat / Diet (Tentukan kategori resep/konten)",
    "hook_type": "Pertanyaan / Mitos / Hasil Akhir (Faktor #1 penentu 3-second view)",
    "visual_style": "Faceless / Macro / Food Porn (Pilih satu visual style dominan)",
    "signature_moment": "Madu menetes / Smoothie pusaran / Taburan topping / dll (Adegan paling estetik/ASMR)",
    "camera_pace": "Static / Dynamic Tracking / Fast Cuts",
    "primary_emotion": "Menggugah Selera / Segar / Santai / Kagum / Penasaran",
    "affiliate_integration": "Natural Usage / Background / Problem Solver",
    "affiliate_mention": "Voice Over / Visual Only",
    "scene_count": ${targetClips},
    "cta_type": "Save Recipe / Share to Friend / Buy Now"
  },
  "tiktok_caption": "${isRecipeActive ? 'Teks resep/racikan ringkas + hashtag relevan (max 300 chars). In ' + targetLanguageLabel + '.' : 'Engaging TikTok caption with relevant hashtags (max 150 chars + hashtags). In ' + targetLanguageLabel + '.'}",
  "ig_caption": "${isRecipeActive ? 'Teks resep/racikan lengkap (Bahan & Takaran, Langkah, Khasiat, CTA & Hashtags). In ' + targetLanguageLabel + '.' : 'Instagram caption with storytelling hook, value delivery, and CTA. Include hashtags. In ' + targetLanguageLabel + '.'}",
  "yt_title": "YouTube title - high CTR, kalimat utuh anti-terpotong (50-75 karakter, maks 85 karakter) diakhiri #Shorts. In ${targetLanguageLabel}.",
  "yt_desc": "${isRecipeActive ? 'Deskripsi lengkap memuat bahan takaran resep, cara buat, dan ringkasan manfaat. In ' + targetLanguageLabel + '.' : 'YouTube description with SEO keywords, content summary, and links placeholder. In ' + targetLanguageLabel + '.'}",
${finishingPlanJson}
}

IMPORTANT RULES:
1. Scene/clip count MUST be exactly ${targetClips}.
${dynamicImportantRules}${audioSegmentMandate}
${TIKTOK_COMPLIANCE_MANDATE}
${isAudioSegmentEnabled ? '7' : '6'}. CRITICAL SAFETY RULE: DILARANG KERAS menyertakan deskripsi efek suara vokal manusia non-verbal seperti helaan napas (sigh/gasp), erangan (moan/groan), atau desahan di dalam bagian [LAYER 3: SFX] atau seksi manapun karena akan memicu filter keamanan Veo (PUBLIC_ERROR_AUDIO_FILTERED). Gunakan hanya deskripsi efek suara ambient fisik (seperti: "SFX: gentle pouring sound, subtle kitchen ambiance, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", atau "BGM".
${isAudioSegmentEnabled ? '8' : '7'}. CRITICAL CTA VARIATIONS MANDATE: For the final clip (clip ${targetClips}) inside the 'new_video_plan' array, you MUST generate two additional fields inside the JSON object: 'cta_facebook' (a natural call to action targeted at Facebook/Instagram users, e.g. 'klik link di bawah ya!') and 'cta_tiktok' (a natural call to action targeted at TikTok users, e.g. 'produk ori di keranjang ya!'). Both CTAs must be in ${targetLanguageLabel} and match the style and flow of the narration.`;
}
// Force recompile after syntax restoration

export function buildProductDiscoveryPrompt(videoTranscript, recommendCount = 3) {
  return `Anda adalah Product Sourcing Agent & Trend Discovery Analyst senior untuk MAKNA Engine V8.2.  
Tugas Anda adalah membaca transkrip video kompetitor, lalu secara aktif menggunakan alat Google Search Grounding untuk menjelajahi internet (prioritaskan Shopee, Tokopedia, dan TikTok Shop di Indonesia) guna mencari tepat ${recommendCount} produk fisik rill yang sedang dijual dan sangat populer saat ini yang cocok sebagai solusi masalah di video tersebut.

---  
TRANSKRIP VIDEO VIRAL:  
"${videoTranscript}"

---  
ATURAN PENCARIAN & OUTPUT (SANGAT KETAT):  
1. Anda wajib mencari produk RILL yang benar-benar ada di e-commerce Indonesia saat ini. Dilarang mengarang nama produk atau brand!  
2. Untuk setiap produk rill yang ditemukan, Anda wajib menyertakan:  
   - "product_name": Nama lengkap produk komersial beserta brand-nya.  
   - "source_url": URL tautan halaman produk tersebut di Shopee/Tokopedia.  
   - "scraped_image_url": URL tautan gambar/foto produk yang valid dan bersih dari e-commerce tersebut (umumnya berakhiran .jpg, .png, atau dari CDN e-commerce).  
   - "short_description": Kegunaan utama produk.  
   - "unique_selling_point": USP kunci yang membuat produk ini laris manis di pasar.  
3. Output harus berupa JSON valid sesuai skema yang telah ditentukan, tanpa dibungkus markdown.

---  
STRUKTUR SCHEMA JSON WAJIB:  
{  
  "video_analysis": {  
    "detected_hook_strategy": "Analisis strategi penarik perhatian awal",  
    "primary_pain_point": "Masalah nyata yang diangkat oleh video kompetitor"  
  },  
  "recommendations": [  
    {  
      "product_name": "Skintific Symwhite 377 Dark Spot Eraser Serum",  
      "source_url": "https://shopee.co.id/Skintific-Symwhite-377",  
      "scraped_image_url": "https://cf.shopee.co.id/file/sg-11134201...",  
      "short_description": "Serum pencerah noda hitam wajah",  
      "unique_selling_point": "Mengandung Symwhite 377 untuk memudarkan noda hitam dalam 14 hari tanpa mengiritasi barier kulit"  
    }  
  ]  
}`;
}

/**  
 * Membangun prompt generasi multi-angle kognitif untuk Gemini  
 * @param {string} originalDeconstruction - Teks hasil dekonstruksi video asli  
 * @param {number} angleCount - Jumlah variasi sudut pandang (M)  
 * @param {Object} productData - Detail produk promosi (Nama, USP, dll)  
 * @param {string} trendContext - Konteks tren budaya lokal terhangat (Google Grounding)  
 */
export function buildMultiAngleMultiplierPrompt(originalDeconstruction, angleCount = 3, productData, trendContext = "", visualMode = 'pure_t2v', bridgeAtClip = 3, bridgeDurationClips = 0, enableTts = true, targetLanguage = 'id-ID') {
  const productName = productData?.product_name || "";
  const productUsp = productData?.unique_selling_point || "";

  const languageName = targetLanguage === 'en-US' ? 'ENGLISH (US)' : 'INDONESIAN';
  const targetLanguageLabel = targetLanguage === 'en-US' ? 'English' : 'Bahasa Indonesia';

  let productDirective = "";
  if (productName) {
    productDirective = `
---  
DATA PRODUK TARGET KAMI:  
- Nama Produk: "${productName}"  
- Keunggulan Utama (USP): "${productUsp}"
Tugas Anda adalah menjembatani (bridge) dekonstruksi video kompetitor di atas menjadi iklan yang mempromosikan Produk Target Kami ini.
`;
  } else {
    productDirective = `
---  
DATA PRODUK TARGET KAMI:
- SAMA PERSIS dengan resep, produk, bahan-bahan, kegunaan, atau penawaran yang dibahas di dalam dekonstruksi video kompetitor.
PENTING: Kami tidak mempromosikan produk luar yang berbeda. Tugas Anda adalah membuat variasi iklan yang mempromosikan resep, menu makanan, bahan-bahan, atau produk yang sama persis seperti pada video asli kompetitor (misalnya jika video asli membahas resep brownies ubi manis + selai kacang, maka seluruh ${angleCount} angle yang Anda hasilkan wajib membahas resep brownies ubi manis + selai kacang tersebut). Jangan mengubah bahan-bahan, kegunaan, atau nama resep aslinya! Hanya ubah sudut pandang kognitif penyampaian naskahnya sesuai taktik di bawah.
`;
  }

  const visualModeInstructions = visualMode === 'hybrid_lock'
    ? `
---
🚨 ATURAN KHUSUS VISUAL MODE: HYBRID LOCK (DOUBLE-PASS)
Karena kampanye ini dikonfigurasi dalam mode "hybrid_lock", maka:
- Untuk klip dalam rentang pembahasan produk target (Klip ke-${bridgeAtClip} hingga ${bridgeDurationClips > 0 ? `Klip ke-${bridgeAtClip + bridgeDurationClips - 1}` : 'Klip terakhir'}):
  * Di dalam objek klip, Anda WAJIB menyertakan field "t2i_prompt" (deskripsi gambar diam/start frame berisi produk dalam Bahasa Inggris) dan "i2v_prompt" (deskripsi gerakan kamera/aksi dari gambar tersebut dalam Bahasa Inggris).
- Untuk klip di luar rentang tersebut (seperti Klip 1 s.d. ${bridgeAtClip - 1}${bridgeDurationClips > 0 ? ` dan Klip ke-${bridgeAtClip + bridgeDurationClips} s.d. terakhir` : ''}):
  * Isi field "t2v_prompt" dengan prompt Text-to-Video seperti biasa dalam Bahasa Inggris. Kosongkan "t2i_prompt" and "i2v_prompt" (isi dengan "").
`
    : `
---
🚨 ATURAN KHUSUS VISUAL MODE: PURE T2V
Karena kampanye ini dikonfigurasi dalam mode "pure_t2v", maka untuk semua klip (1 hingga klip terakhir), isi field "t2v_prompt" dengan prompt Text-to-Video seperti biasa dalam Bahasa Inggris. Anda tidak perlu menyertakan "t2i_prompt" and "i2v_prompt" (isi dengan "").
`;

  const bridgingVoiceoverRules = `
---
🚨 ATURAN PEMBAGIAN ZONA NASKAH VOICEOVER (BRIDGING RULES):
Anda wajib membagi narasi suara ("voiceover") per klip berdasarkan konfigurasi bridging berikut:
1. Klip sebelum Klip ke-${bridgeAtClip} (Klip 1 s.d. ${bridgeAtClip - 1}): Fokus 100% pada adaptasi hook dan alur cerita konten dekonstruksi asli kompetitor. DILARANG KERAS menyebutkan nama produk target ("${productName}") atau brand target, atau melakukan jualan di sini.
2. Klip Pembahasan Produk (Klip ke-${bridgeAtClip} hingga ${bridgeDurationClips > 0 ? `Klip ke-${bridgeAtClip + bridgeDurationClips - 1}` : 'Klip terakhir'}):
   - Klip ke-${bridgeAtClip} bertindak sebagai Pivot Point: Buat jembatan kognitif (cognitive bridge) yang sangat halus dari konten asli ke pengenalan produk target ("${productName}").
   - Klip berikutnya di zona ini: Bahas keunggulan utama (USP) produk ("${productUsp}") untuk memicu konversi.
3. Klip setelah Pembahasan Produk (Klip ke-${bridgeAtClip + (bridgeDurationClips > 0 ? bridgeDurationClips : 999)} s.d. klip terakhir):
   - Jika rentang pembahasan produk selesai sebelum klip terakhir (karena durasi bridging diatur terbatas), maka untuk klip-klip sisa berikutnya, Anda WAJIB mengembalikan fokus narasi 100% pada kelanjutan konten/resep dekonstruksi asli (misalnya menyajikan resep, cicipi masakan, atau penutupan asli).
   - DILARANG KERAS menyebutkan nama produk target ("${productName}") atau melakukan promosi produk di klip sisa ini. Buat penutup yang natural menyerupai video kompetitor asli.
`;

  const mandate86Directive = enableTts
    ? `
---  
ATURAN MANDATE 86 VOICE PERSONA ROUTER:  
Anda wajib memetakan Angle yang Anda ciptakan dengan Voice Persona yang paling selaras:  
- Jika Angle bertipe Hype/Sales/Hard Sell -> Gunakan 'Despina' (Female) atau 'Algenib' (Male).  
- Jika Angle bertipe Relatable/UGC/Vlog/Friend -> Gunakan 'Aoede' (Female) atau 'Orus' (Male).  
- Jika Angle bertipe Drama/Emotional/Thriller -> Gunakan 'Erinome' (Female) atau 'Charon' (Male).  
- Jika Angle bertipe Expert/Scientific/Formal -> Gunakan 'Callirrhoe' (Female) atau 'Iapetus' (Male).
`
    : '';

  const languageMandate = `
---  
LANGUAGE MANDATE (SANGAT KETAT):  
Anda WAJIB menulis isi dari kolom "voiceover" (naskah suara) SEPENUHNYA dalam bahasa: **${languageName}**.  
- Jika bahasa adalah ENGLISH: Gunakan gaya bahasa natural, slang TikTok US, dan pastikan grammar sempurna.  
- Jika bahasa adalah INDONESIAN: Gunakan bahasa kasual/gaul atau formal sesuai Tone of Voice.
`;

  return `
Anda adalah Creative Director & Lead Copywriter di MAKNA Engine V8.3.  
Tugas Anda adalah membaca hasil bedah video kompetitor, lalu merancang ${angleCount} variasi sudut pandang kreatif (angles) iklan yang sangat kontras untuk mempromosikan produk kami.

---  
DATA DEKONSTRUKSI VIDEO ASLI:  
${originalDeconstruction}

${productDirective}

---  
KONTEKS TREN & BUDAYA LOKAL INDONESIA SAAT INI (KAHNEMAN REALISM FILTER):  
"${trendContext || 'Gunakan relevansi humor/relatabilitas urban lokal seperti tren "Pinjam Seratus" atau "Healing" jika cocok.'}"

---  
DOKUMEN SPESIFIKASI MANDATORI (30 INFINITE STRATEGIC ANGLE MATRIX):  
Anda WAJIB memilih taktik yang SANGAT BERBEDA untuk masing-masing ${angleCount} variasi angle dari matriks di bawah ini:

[SET A: STATUS & IDENTITY (The "Ego" Angles - Target: Aspirational Value / VFO)]  
1. "The Secret Club": Frame produk sebagai sesuatu yang dirahasiakan oleh 'mereka' (Insider Knowledge).  
2. "The Rebel Choice": Menggunakan produk ini sebagai bentuk penolakan terhadap aturan mainstream.  
3. "The Intellectual Flex": Hanya orang-orang kompeten/cerdas yang paham pentingnya produk ini.  
4. "The Taste Maker": Menjadi pionir sebelum produk ini viral di kalangan masyarakat umum.

[SET B: LOGIC & UTILITY (The "Brain" Angles - Target: Concrete/Uncharted Value / VFO)]  
5. "The Life Hack": Pintasan cerdas untuk mencurangi sistem secara legal (Efisiensi maksimal).  
6. "The Math Whiz": Perhitungan matematis rill: "Biaya Rp 50 ribu hari ini, menghemat Rp 1 Juta besok." (ROI).  
7. "The Scientific Proof": Pembuktian klinis, fokus 100% pada struktur bahan aktif dan cara kerja seluler.  
8. "The Stress Test": Menyiksa produk secara ekstrem untuk membuktikan daya tahan rill.

[SET C: EMOTION & SENSATION (The "Heart/Gut" Angles - Target: Instinctive Value / VFO)]  
9. "The Revenge": Tampil menawan dan sukses untuk membuat 'musuh/mantan' menyesal (Spite factor).  
10. "The Pure Relief": Visualisasi dan narasi katarsis saat rasa sakit/masalah fisik tiba-tiba berhenti.  
11. "The Safe Haven": Dunia luar sangat kacau dan berisik, produk ini adalah gelembung ketenangan Anda.  
12. "The Absurdity": Kekacauan visual murni/humor aneh khas internet untuk mengejutkan lalu mengonversi audiens.

${mandate86Directive}

${languageMandate}

${bridgingVoiceoverRules}

${visualModeInstructions}

---  
STRUKTUR SCHEMA JSON KELUARAN (DILARANG MENGGUNAKAN MARKDOWN WRAPPERS):  
[
  {
    "angle_name": "Nama Sudut Pandang Iklan",
    "angle_category": "Ego | Brain | Gut",
    "matrix_strategy_used": "Nama strategi dari daftar 30 Matrix",
    "system_targeting": "System 1 | System 2",
    "voice_persona_assigned": "${enableTts ? 'ID Voice Persona terpilih (Sesuai Mandate 86 Router)' : 'none'}",
    "angle_description": "Penjelasan taktik kognitif mengapa angle ini sangat kuat memicu konversi",
    "clips": [
      {
        "clip_index": 1,
        "voiceover": "Teks naskah suara yang wajib ditulis sepenuhnya dalam bahasa ${languageName} (Wajib patuhi Mandate 71, maks 25 kata per klip, ikuti ATURAN PEMBAGIAN ZONA NASKAH VOICEOVER)",
        "t2v_prompt": "Prompt visual T2V dalam bahasa Inggris yang mendetail (wajib diisi untuk klip sebelum ${bridgeAtClip}${bridgeDurationClips > 0 ? ` dan klip setelah ${bridgeAtClip + bridgeDurationClips - 1}` : ''}, atau jika dalam pure_t2v mode; kosongkan jika dalam hybrid_lock dan klip berada dalam rentang pembahasan produk)",
        "t2i_prompt": "Prompt visual T2I untuk start frame dalam bahasa Inggris (hanya diisi untuk klip dalam rentang pembahasan produk [klip ${bridgeAtClip} s.d. ${bridgeDurationClips > 0 ? bridgeAtClip + bridgeDurationClips - 1 : 'terakhir'}] jika visual_mode adalah hybrid_lock; selain itu kosongkan/\"\")",
        "i2v_prompt": "Prompt visual I2V untuk menggerakkan start frame dalam bahasa Inggris (hanya diisi untuk klip dalam rentang pembahasan produk [klip ${bridgeAtClip} s.d. ${bridgeDurationClips > 0 ? bridgeAtClip + bridgeDurationClips - 1 : 'terakhir'}] jika visual_mode adalah hybrid_lock; selain itu kosongkan/\"\")"
      }
    ]
  }
]
  `;
}

// ============================================================================
// V8.5: Organic Pillar Campaign (OPC) Prompt Builder & Shared VSO Context Helper
// ============================================================================
export function resolveBrandHashtag(brandProfile = {}, campaignData = {}) {
  const rawBrand = brandProfile?.default_hashtag
    || brandProfile?.hashtag_brand
    || brandProfile?.brand_name
    || campaignData?.account_name
    || campaignData?.brand_name
    || '';
  if (!rawBrand || rawBrand === 'Generik' || rawBrand === 'account') {
    return '#official';
  }
  const clean = String(rawBrand).trim().replace(/^#/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return clean ? `#${clean}` : '#official';
}

function buildPillarSharedPromptContext(kbTexts, campaignData, productData, brandProfile, vsoData) {
  const { aiDirective, mandatoryOutroLine } = resolvePromptInstructions(campaignData);
  const brandHashtag = resolveBrandHashtag(brandProfile, campaignData);
  const targetLanguage = campaignData.target_language || 'id-ID';
  const languageName = targetLanguage === 'en-US' ? 'ENGLISH (US)' : 'INDONESIAN';
  const targetLanguageLabel = targetLanguage === 'en-US' ? 'English' : 'Bahasa Indonesia';
  // Determine content world from campaignData (forwarded from planner — Tahap 2)
  const contentWorld = campaignData.content_world || 'real_world';
  const isCartoonUniverse = contentWorld === 'cartoon_universe';

  const isSchemaV2VisualIdentity = Boolean(
    vsoData && (
      vsoData.schema_version === 'visual_identity_snapshot_v1' ||
      vsoData.structured?.visual_language ||
      vsoData.visual_language ||
      vsoData.mode_routing ||
      (vsoData.identity_ref && vsoData.identity_ref.key && vsoData.identity_ref.key !== 'legacy')
    )
  );

  const campaignKind = campaignData.content_kind || campaignData.campaign_kind || campaignData.campaign_type ||
    (campaignData.content_pillar === 'Brand Editorial' ? 'brand_editorial' : (campaignData.content_pillar === 'Product Campaign' ? 'product_campaign' : null));

  // Deteksi dini gaya visual Metafora Objek Faceless (Row-First Priority)
  const rowPayloadDataEarly = campaignData._rowPayload || {};
  const { audioEngineMode, isNoVoMode, noVoAudioBed, onScreenTextMode } = resolvePromptAudioEngineConfig(campaignData, rowPayloadDataEarly);
  const isStylizedCharacter = isCartoonUniverse || isStylizedCharacterVisualConfig({
    campaign: campaignData,
    row: rowPayloadDataEarly,
    visualOverrides: vsoData
  });
  const isEnvironmentOnly = !isStylizedCharacter && isEnvironmentObjectOnlyVisualConfig({
    campaign: campaignData,
    row: rowPayloadDataEarly,
    visualOverrides: vsoData,
    structured: vsoData?.structured || vsoData,
  });
  const rowCandidateEarly = [
    rowPayloadDataEarly.promotion_context,
    rowPayloadDataEarly.content_subject,
    rowPayloadDataEarly.custom_hook,
    rowPayloadDataEarly.visual_action_guideline,
    rowPayloadDataEarly.content_pillar,
    rowPayloadDataEarly.topic
  ].filter(Boolean).join(' ');
  const campaignCandidateEarly = [
    campaignData.promotion_context,
    campaignData.content_pillar,
    campaignData.campaign_name,
    campaignData.custom_hook
  ].filter(Boolean).join(' ');
  const detectedMetaphorEarly = campaignData.resolved_health_metaphor
    || resolveHealthMetaphor(rowCandidateEarly)
    || resolveHealthMetaphor(campaignCandidateEarly);
  const isInvestigativeFaceless = (campaignData.visual_style === 'investigative_faceless' || rowPayloadDataEarly.visual_style === 'investigative_faceless') && !isStylizedCharacter;
  const rawIsMetaphoricFaceless = (campaignData.visual_style === 'metaphoric_faceless' || rowPayloadDataEarly.visual_style === 'metaphoric_faceless' || Boolean(detectedMetaphorEarly)) && !isStylizedCharacter && !isInvestigativeFaceless;
  const metaPolicy = campaignData.resolved_metaphor_policy || null;
  const structuredVIEarly = vsoData?.structured || vsoData || null;
  const sceneDirectorSetting = campaignData?.planner_scene_director;
  const isSceneDirectorActive = !isStylizedCharacter && !isInvestigativeFaceless && (
    sceneDirectorSetting === 'on' ||
    (sceneDirectorSetting !== 'off' && structuredVIEarly?.schema_mode === 'identity_card')
  );

  // When Scene Director is active on standard real-world campaigns (or metaphor_engine.mode === 'hook_only'),
  // avoid forcing global metaphor-world takeover across Clips 2..N; keep Clips 2..N planner-driven.
  const isExplicitMetaphorRequest = Boolean(
    metaPolicy?.mode === 'full_metaphor' ||
    ((campaignData.visual_style === 'metaphoric_faceless' ||
      rowPayloadDataEarly.visual_style === 'metaphoric_faceless' ||
      Boolean(rowPayloadDataEarly.metaphor_kit_key) ||
      structuredVIEarly?.environment?.policy === 'metaphor_driven') && metaPolicy?.mode !== 'hook_only' && metaPolicy?.mode !== 'off')
  );
  const isMetaphoricFaceless = isSceneDirectorActive
    ? (rawIsMetaphoricFaceless && isExplicitMetaphorRequest)
    : rawIsMetaphoricFaceless;

  const hasPolicyOverride = isMetaphoricFaceless && hasAnyMetaphorPolicyOverride(metaPolicy);
  const brandWardrobePalette = Array.isArray(structuredVIEarly?.wardrobe?.palette) && structuredVIEarly.wardrobe.palette.length > 0
    ? structuredVIEarly.wardrobe.palette
    : null;
  const brandSleevePolicy = structuredVIEarly?.wardrobe?.sleeve_policy || 'wrists_covered';
  const varietySeed = campaignData.item_id || rowPayloadDataEarly.item_id || campaignData.content_pillar || detectedMetaphorEarly?.kit_key || campaignData.id || 'default';
  const videoVariety = (hasPolicyOverride || (isSceneDirectorActive && brandWardrobePalette))
    ? resolveVideoVariety(varietySeed, {
        paletteEntries: brandWardrobePalette,
        sleevePolicy: brandSleevePolicy
      })
    : null;

  // Extract comprehensive strategic planning fields from Content Planner (Row-First Priority)
  const rowContext = campaignData.context || rowPayloadDataEarly.context || '';
  const rowWsMatrix = campaignData.ws_matrix || rowPayloadDataEarly.ws_matrix || '';
  const rowCategoryCep = campaignData.category_cep || rowPayloadDataEarly.category_cep || '';
  const rowVfo = campaignData.vfo || rowPayloadDataEarly.vfo || '';
  const rowStrategicAngle = campaignData.strategic_angle || rowPayloadDataEarly.strategic_angle || '';
  const rowEvidence = campaignData.evidence || rowPayloadDataEarly.evidence || '';
  const rawCustomHook = (campaignData.custom_hook || rowPayloadDataEarly.custom_hook || '').trim();
  const exactCustomHook = cleanHookText(rawCustomHook);
  const exactVisualAction = (campaignData.visual_action_guideline || rowPayloadDataEarly.visual_action_guideline || '').trim();

  const sanitizedHook = exactCustomHook.replace(/"/g, '\\"');
  const sanitizedVisualAction = exactVisualAction.replace(/"/g, '\\"');
  const sanitizedContext = rowContext.replace(/"/g, '\\"');

  const complianceTopicCombined = [
    rowPayloadDataEarly.promotion_context,
    rowWsMatrix,
    rowContext,
    rowPayloadDataEarly.content_pillar,
    rowPayloadDataEarly.topic,
    campaignData.promotion_context,
    campaignData.content_pillar,
    campaignData.campaign_name,
    rawCustomHook,
    detectedMetaphorEarly?.kit_key
  ].filter(Boolean).join(' ');
  const isHeartOrCircTopic = /\b(?:kesehatan[_\s]+jantung|sirkulasi[_\s]+darah|jantung(?:-?(?:mu|nya|ku|lah))?)\b/i.test(complianceTopicCombined);
  const matchingKitComplianceNotes = isHeartOrCircTopic
    ? METAPHOR_WORLD_KITS
        .filter(k => k?.compliance_note && Array.isArray(k.topics) && k.topics.some(t => t === 'kesehatan_jantung' || t === 'sirkulasi_darah'))
        .map(k => k.compliance_note)
    : [];
  const topicComplianceSection = isHeartOrCircTopic
    ? buildTopicComplianceGuidance({
        topicText: complianceTopicCombined,
        complianceNotes: [
          ...(detectedMetaphorEarly?.kit?.compliance_note ? [detectedMetaphorEarly.kit.compliance_note] : []),
          ...matchingKitComplianceNotes
        ].filter((v, i, a) => v && a.indexOf(v) === i)
      })
    : '';

  const strategicPlanningSection = (rowCategoryCep || rowWsMatrix || rowContext || rowStrategicAngle) ? `
## STRATEGIC PLANNING CONTEXT (DARI CONTENT PLANNER — WAJIB MENJADI RUJUKAN UTAMA CERITA):
- Category Entry Point (CEP): "${rowCategoryCep || campaignData.content_pillar}"
${rowWsMatrix ? `- W's Framework Matrix: "${rowWsMatrix}"\n` : ''}${rowContext ? `- Konteks Situasi Spesifik (Context): "${rowContext}"\n` : ''}${rowVfo ? `- Visual Focus Objective (VFO): "${rowVfo}"\n` : ''}${rowStrategicAngle ? `- Strategic Angle: "${rowStrategicAngle}"\n` : ''}${rowEvidence ? `- Evidence / Fakta Terverifikasi: "${rowEvidence}"\n` : ''}
🚨 ATURAN KONSISTENSI SITUASI (ANTI-DRIFT):
- Penceritaan video dari Klip 1 s/d Klip Terakhir WAJIB berakar kuat pada Konteks Situasi ("${rowContext}") dan variabel W's Matrix di atas.
- DILARANG mengabaikan situasi ini dan membuat skenario baru yang terputus dari konteks emosional/psikologis audiens tersebut.
` : '';

  const pillarInputs = readBridgeInputs(campaignData, {}, { defaultActive: false });
  const singleZoneOnly = Boolean(isInvestigativeFaceless);
  const pillarBridgePlan = resolveBridgePlan({ ...pillarInputs, isBridgingActive: true, singleZoneOnly });
  const targetClips = pillarBridgePlan.targetClips;
  const bridgeAtClip = pillarBridgePlan.firstBridgeClip;
  const bridgeDurationClips = pillarBridgePlan.legacy.bridge_duration_clips;
  const productEndClip = pillarBridgePlan.segments[0]?.end ?? bridgeAtClip;
  const hasMultiSegmentPillarBridge = pillarBridgePlan.segments.length > 1;
  const pillarRangeLabel = formatProductClipRanges(pillarBridgePlan, { lang: 'id', style: 'short' });

  // K1 & K3: Scene Director orchestration when planner_scene_director is active
  const sceneBrief = isSceneDirectorActive
    ? buildSceneBrief(rowPayloadDataEarly, campaignData, { brandProfile, vsoData, productData })
    : null;
  const primaryStyleEarly = structuredVIEarly?.visual_language?.primary_style || structuredVIEarly?.style?.preset_key || 'cinematic_realistic';
  const supportingStylesEarly = Array.isArray(structuredVIEarly?.visual_language?.supporting_styles) ? structuredVIEarly.visual_language.supporting_styles : [];
  const disabledStylesEarly = Array.isArray(structuredVIEarly?.visual_language?.disabled_styles) ? structuredVIEarly.visual_language.disabled_styles : [];
  const sceneDirectorBeatPlan = isSceneDirectorActive
    ? allocateClipsByAngleBeats({
        totalClips: targetClips,
        angleName: sceneBrief?.angle_format_key || rowStrategicAngle || '',
        bridgeAtClip: productData ? bridgeAtClip : null,
        primaryStyle: primaryStyleEarly,
        supportingStyles: supportingStylesEarly,
        disabledStyles: disabledStylesEarly,
        styleLimits: structuredVIEarly?.style_limits || null,
        metaphoricActive: Boolean(hasPolicyOverride || (isMetaphoricFaceless && detectedMetaphorEarly?.kit))
      })
    : null;

  const safeScenePreBridgeHint = isSceneDirectorActive && sceneBrief
    ? (sceneBrief.visual_action_hint_pre_bridge || (sceneBrief.visual_action_hint_bridge ? 'Fokus pada situasi ruangan dan aksi tangan dengan properti situasional tanpa produk sebelum klip bridge' : sanitizedVisualAction))
    : sanitizedVisualAction;
  const safeSceneBridgeHint = isSceneDirectorActive && sceneBrief?.visual_action_hint_bridge
    ? sceneBrief.visual_action_hint_bridge.replace(/"/g, '\\"')
    : '';
  const sanitizedPreBridgeHintEscaped = String(safeScenePreBridgeHint || '').replace(/"/g, '\\"');

  const sceneDirectorSection = isSceneDirectorActive && sceneBrief
    ? `
========================================================================
🎬 SCENE DIRECTOR (WAJIB PER KLIP — MENENTUKAN WHAT, WHERE, WHEN, WHO)
========================================================================
ATURAN HIERARKI KONTEKS (PLANNER MEMEGANG KENDALI ADEGAN):
- Lokasi Adegan Wajib : ${sceneBrief.location} (Prompt EN: "${sceneBrief.location_en}")
- Waktu & Cahaya Wajib: ${sceneBrief.time_of_day || 'Netral alami'} ➔ ${sceneBrief.lighting_mood}
- Aktor & Tangan POV  : ${sceneBrief.protagonist}${brandSleevePolicy === 'forearms_exposed' ? ' (boleh tampil lengan bawah/digulung rapi hingga siku sesuai brand)' : ' (wajib lengan panjang sopan menutup hingga pergelangan tangan, STRICTLY FACELESS)'}
- Emosi & Situasi     : ${sceneBrief.feeling || rowContext || campaignData.content_pillar || '-'}
- Properti Situasional: ${sceneBrief.situational_props.join(', ')}
- Strategic Angle     : "${sceneBrief.angle_label}" (${sceneBrief.angle_set.toUpperCase()} — Pola Khas: ${sceneBrief.signature_cues})
- Panduan Aksi Awal   : ${safeScenePreBridgeHint || 'Ikuti alur beat pre-bridge di bawah (BEBAS PRODUK sebelum klip bridge)'}
${safeSceneBridgeHint && productData ? `- Panduan Aksi Bridge (KHUSUS Klip ${bridgeAtClip}+ saat bridging produk, DILARANG muncul di Klip 1–${Math.max(1, bridgeAtClip - 1)}): ${safeSceneBridgeHint}\n` : ''}
📋 RENCANA BEAT PER KLIP (${targetClips} Klip — DILARANG BERPINDAH KE LOKASI STUDIO LAIN):
${sceneDirectorBeatPlan.allocations.map(a => `- Klip ${a.clipIndex} [${a.beatLabel} | Mode: ${a.visualMode}${a.isProductBridge ? ' | TITIK BRIDGE PRODUK' : ''}]: ${a.visualIntent}${a.isProductBridge && safeSceneBridgeHint ? ` (Aksi Bridge: ${safeSceneBridgeHint})` : ''}${a.visualMode === '3d_bio_cellular' ? ' (Klip 3D murni anatomi mikroskopik/organ tanpa torso manusia berpakaian & tanpa teks/label HUD)' : ` (Tetap berlatar "${sceneBrief.location_en}" dengan 1 kata kerja aksi fisik nyata yang cocok dengan beat — JANGAN membuat pose pasif/diam${a.clipIndex <= 2 || a.clipIndex === targetClips ? '' : '; jeda tenang opsional hanya jika bukan klip awal/akhir'})`}`).join('\n')}

ATURAN KETAT SCENE DIRECTOR (K7):
1. KATA KERJA AKSI FISIK (WAJIB): Setiap klip live-action WAJIB memerintahkan 1 kata kerja aksi fisik nyata yang sesuai dengan naskah/beat (contoh: menggeser gelas, menyendok hangat, membuka lipatan kain, menekan tombol lampu nakas, merapikan buku). Jeda diam pasif maksimal 1 klip per video dan DILARANG KERAS pada Klip 1, Klip 2, dan Klip ${targetClips} (terakhir).
2. CHEST-DOWN FRAMING & 3D BERSIH: Semua adegan tangan dipotong ketat di bawah bahu setinggi dada bawah (tanpa tulang selangka, bahu, dagu, leher, atau kepala — berlaku juga saat duduk atau saat bridge memegang produk). Untuk klip mode \`3d_bio_cellular\` atau \`symbolic_surrealism\`, tampilkan murni struktur seluler/botani tanpa tubuh/torso manusia berpakaian dan tanpa teks/angka/label HUD melayang.
3. KONSISTENSI MALAM & DAPUR PRE-BRIDGE:${sceneBrief.time_key === 'night' ? ' Untuk adegan malam, kunci tirai gelap tertutup rapat dan kaca jendela gelap malam di luar, diterangi lampu interior hangat (3000K) agar tangan tetap jelas terlihat tanpa cahaya matahari pagi.' : ''} Jika latar berada di dapur, pantry, atau meja makan SEBELUM Klip Bridge, jauhkan latar dari deretan toples kaca, botol bumbu, botol kaca amber, atau wadah berlabel komersial.
${metaPolicy?.mode === 'hook_only' ? `
🪝 METAPHOR ENGINE MODE = HOOK_ONLY (K7.2):
- KHUSUS Klip 1 (Hook Pembuka): tampilkan 1 objek/benda simbolik metafora pembuka (object-only hook tanpa tangan) yang diletakkan secara wajar DI DALAM lokasi "${sceneBrief.location_en}" (${sceneBrief.lighting_mood}).
- KHUSUS Klip 2 s/d ${targetClips}: WAJIB 100% live-action domestik nyata di "${sceneBrief.location_en}" dengan 1 pasangan tangan aktif & pakaian warna tunggal konsisten — DILARANG meneruskan metafora abstrak di luar Klip 1.` : hasPolicyOverride && detectedMetaphorEarly?.kit ? `
🌀 INTEGRASI DUNIA METAFORA + SCENE BRIEF:
- Gunakan metafora benda "${detectedMetaphorEarly.kit.object_world}" di dalam suasana ${sceneBrief.location_en} (${sceneBrief.lighting_mood}). Pada Klip 2+, tangan berinteraksi secara hidup dengan situasi nyata sebelum produk masuk sebagai solusi pada titik bridge.
` : `- ATURAN TANGAN AKTIF: Pada adegan live-action non-produk (ketika tidak dalam mode object-only Klip 1 metafora), WAJIB tampilkan aksi nyata tangan POV dengan properti situasional (${sceneBrief.situational_props.slice(0, 2).join(', ')}) — JANGAN dibekukan menjadi objek mati di atas meja kosong!`}
========================================================================
`
    : '';

  let kbCombined = '';
  if (isSchemaV2VisualIdentity || campaignKind === 'brand_editorial' || campaignKind === 'product_campaign' || campaignKind === 'custom_storyboard') {
    // Mode Visual Identity & Modern Content Planner: Dynamic Story Curve Micro-KB (Zero Bloat)
    const dynamicCurve = buildDynamicStoryCurveGuideline({
      campaignKind: campaignKind || 'product_campaign',
      targetClips,
      bridgeAtClip,
      bridgeDurationClips,
      bridgePlan: pillarBridgePlan,
      narrativeMode: campaignData.narrative_mode || 'Storytelling',
      language: targetLanguage,
      brandVoice: brandProfile?.brand_description || brandProfile?.brand_voice || '',
      targetAudience: campaignData.target_audience || '',
      objective: campaignData.campaign_objective || ''
    });

    const microKBs = [dynamicCurve];
    if (isInvestigativeFaceless) {
      const invKb = (kbTexts || []).find(k => k.name && k.name.includes('INVESTIGATION_NARRATIVE_KB'));
      if (invKb?.content) {
        microKBs.push(`=== INVESTIGATION NARRATIVE GUIDELINE ===\n${invKb.content}`);
      }
    } else if (isMetaphoricFaceless) {
      const metaphorKb = (kbTexts || []).find(k => k.name && k.name.includes('OBJECT_METAPHOR_STORYTELLING_KB'));
      if (metaphorKb?.content) {
        microKBs.push(`=== OBJECT METAPHOR STORYTELLING GUIDELINE ===\n${metaphorKb.content}`);
      }
    }
    if (brandProfile?.brand_voice || brandProfile?.voice_tone) {
      microKBs.push(`=== BRAND VOICE ===\n${(brandProfile.brand_voice || brandProfile.voice_tone).slice(0, 1000)}`);
    }
    const foodKb = (kbTexts || []).find(k => k.name && (k.name.includes('Food Styling') || k.name.includes('FOOD_CONTENT')));
    if (foodKb?.content && (campaignData.knowledge_domain === 'food_culinary' || /resep|masak|culinary|food/i.test(campaignData.campaign_name))) {
      microKBs.push(`=== CULINARY GUIDELINE ===\n${foodKb.content.slice(0, 1200)}`);
    }
    const complianceKb = (kbTexts || []).find(k => k.name && k.name.includes('COMPLIANCE_GUIDE'));
    if (complianceKb?.content) {
      microKBs.push(`=== COMPLIANCE MANDATE ===\n${complianceKb.content.slice(0, 1000)}`);
    }
    kbCombined = microKBs.join('\n\n');
  } else {
    const allowedKBs = [
      'STRATEGIC_FRAMEWORKS',
      'PROMPT_SYSTEM',
      'NARRATIVE_STRUCTURE',
      'BRAND_VOICE_GUIDE',
      'PLATFORM_COPYWRITING',
      'COMPLIANCE_GUIDE'
    ];

    // World-specific KB routing (Tahap 2 → Tahap 3: Dynamic Universe KB)
    if (isCartoonUniverse) {
      const knowledgeDomain = campaignData?.knowledge_domain || 'general';
      const universeSlug = campaignData?.universe_profile;
      const cartoonKBs = buildCartoonKBList(knowledgeDomain, universeSlug);
      allowedKBs.push(...cartoonKBs);
      // DO NOT load REALIST_VIRAL_NARRATIVE or VISUAL_STYLE_GUIDE for cartoon universe
    } else if (isInvestigativeFaceless) {
      // Cabut REALIST_VIRAL_NARRATIVE agar AI fokus pada penyelidikan fakta, audit lab, dan dekonstruksi bukti
      allowedKBs.push('INVESTIGATION_NARRATIVE_KB', 'VISUAL_STYLE_GUIDE');
    } else if (isMetaphoricFaceless) {
      // Cabut REALIST_VIRAL_NARRATIVE agar AI tidak dipaksa menulis naskah drama medis klise
      allowedKBs.push('OBJECT_METAPHOR_STORYTELLING_KB', 'VISUAL_STYLE_GUIDE');
    } else {
      allowedKBs.push('REALIST_VIRAL_NARRATIVE', 'VISUAL_STYLE_GUIDE');
    }
    detectFoodAndInjectKB(
      allowedKBs,
      productData?.product_name,
      productData?.product_description,
      campaignData?.campaign_name,
      campaignData?.campaign_objective,
      brandProfile?.brand_name,
      brandProfile?.brand_description
    );

    kbCombined = (kbTexts || [])
      .filter(kb => allowedKBs.some(allowed => kb.name.includes(allowed)))
      .map((kb, i) => `=== KNOWLEDGE BASE ${i + 1}: ${kb.name} ===\n${kb.content}\n=== END KB ${i + 1} ===`)
      .join('\n\n');
  }

  const visualMode = campaignData.visual_mode || 'hybrid_lock';
  const isWithoutSfx = campaignData.sfx_setting === 'without_sfx';
  const isAudioSegmentEnabled = !isNoVoMode && isPromptFlagEnabled(campaignData.enable_audio_segment);
  const isMascotMode = (campaignData.subject_demographic || '').startsWith('mascot_universe_');
  const voiceCastData = campaignData.voice_cast_json ? (typeof campaignData.voice_cast_json === 'string' ? (() => { try { return JSON.parse(campaignData.voice_cast_json); } catch(e) { return null; } })() : campaignData.voice_cast_json) : null;
  const voiceCastList = voiceCastData?.characters?.length > 0
    ? `\n\nCHARACTER VOICE CAST (dikunci per kampanye ini, WAJIB konsisten):\n` + voiceCastData.characters.map(ch => `- character_id: "${ch.id}" | Nama: ${ch.name} | Suara: ${ch.gemini_voice_id || ch.minimax_voice_id}`).join('\n')
    : '';

  const clipDuration = Number(campaignData.clip_duration) || 8;
  const pacingCount = getMicroPacingSegmentCount(clipDuration);
  const audioSegmentSample = getMicroPacingTemplate(clipDuration, true, { hasTransitionLock: true });

  const i2vSfxTemplate = isWithoutSfx ? '' : (isAudioSegmentEnabled ? ' [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Full VO Text]" VOICE: [Character Voice — ANTI-ROBOT] SFX/MUSIC: [SFX + Music]' : ' [LAYER 3: SFX] SFX: [Insert SFX]');
  const t2vSfxTemplate = isWithoutSfx ? '' : (isAudioSegmentEnabled ? ' [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[Full VO Text]" VOICE: [Character Voice — ANTI-ROBOT] SFX/MUSIC: [SFX + Music]' : ' [LAYER 3: SFX] SFX: [Insert SFX]');
  const audioSegmentMandate = isAudioSegmentEnabled ? `
[AUDIO SEGMENT MODE: ENABLED — MANDATE 92]
Kamu WAJIB menyertakan (Audio Segment: "[Kata]") inline di SETIAP segmen LAYER 2 (i2v_prompts & t2v_prompts):
${audioSegmentSample}
Setelah LAYER 2 tambahkan: [LAYER 3: FULL SCRIPT REFERENCE] AUDIO SCRIPT: "[VO]" VOICE: [Deskripsi] SFX/MUSIC: [SFX]
Rule DILARANG KERAS menyertakan audio script di bawah ini TIDAK BERLAKU — diganti mandate ini.${isMascotMode ? `
MASCOT VOICE MANDATE [MANDATE 93]: Suara WAJIB ekspresif/playful. LIP SYNC: ON.` : ''}${voiceCastList ? `

MULTI-CHARACTER DIALOG MANDATE [MANDATE 94 v3.0 — AKTIF]:${voiceCastList}
ATURAN DIALOG (SANGAT KETAT):
- Setiap klip video (${clipDuration} detik) WAJIB ada tepat 2 karakter berbeda dari CHARACTER VOICE CAST di atas yang saling berdialog/menjawab. Monolog atau klip berisi hanya 1 karakter/narator tunggal dilarang keras!
- Tentukan otonom kapan masing-masing berbicara: Karakter A berbicara selama ${Math.floor(clipDuration / 2)} detik pertama ([00:00-00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}]), dibalas oleh Karakter B selama ${clipDuration - Math.floor(clipDuration / 2)} detik berikutnya ([00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}-00:${String(clipDuration).padStart(2, '0')}]).
- Kombinasi karakter yang berbicara di klip yang berbeda WAJIB bervariasi (misal: klip 1: karakter A & B, klip 2: karakter C & D, klip 3: karakter A & C, dst) agar video dinamis.
- Di setiap klip, Anda WAJIB menyertakan field "voice_segments" dalam format array berisi tepat 2 dialog karakter:
  "voice_segments": [
    { "character_id": "[slug karakter X]", "text": "[Dialog X]" },
    { "character_id": "[slug karakter Y]", "text": "[Dialog Y]" }
  ]
- "narration" field TETAP diisi teks gabungan: "[KARAKTER_X]: text. [KARAKTER_Y]: text."
- character_id HARUS KONSISTEN di semua klip menggunakan slug dari cast di atas.
` : `

MULTI-CHARACTER DIALOG MANDATE [MANDATE 94 v3.0 — OTONOM]:
Kamu WAJIB secara OTONOM merancang dialog percakapan antar beberapa karakter maskot berbeda di sepanjang video.
ATURAN DIALOG (SANGAT KETAT):
- Setiap klip video (${clipDuration} detik) WAJIB ada tepat 2 karakter berbeda yang saling berdialog/menjawab. Monolog atau klip berisi hanya 1 karakter/narator tunggal dilarang keras!
- Tentukan otonom kapan masing-masing berbicara: Karakter A berbicara selama ${Math.floor(clipDuration / 2)} detik pertama ([00:00-00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}]), dibalas oleh Karakter B selama ${clipDuration - Math.floor(clipDuration / 2)} detik berikutnya ([00:${String(Math.floor(clipDuration / 2)).padStart(2, '0')}-00:${String(clipDuration).padStart(2, '0')}]).
- Tentukan character_id unik (slug huruf kecil, misal: 'ginger', 'mint', 'kunyit', 'temulawak', 'host') secara konsisten di semua klip. Anda WAJIB memperkenalkan dan menggunakan minimal 3 hingga 4 karakter unik yang berbeda di seluruh video.
- Kombinasi karakter yang berbicara di klip yang berbeda WAJIB bervariasi (misal: klip 1: karakter A & B, klip 2: karakter C & D, klip 3: karakter A & C, dst) agar interaksi dinamis.
- Di setiap klip, Anda WAJIB menyertakan field "voice_segments" dalam format array berisi tepat 2 dialog karakter:
  "voice_segments": [
    { "character_id": "[slug karakter X]", "text": "[Dialog X]" },
    { "character_id": "[slug karakter Y]", "text": "[Dialog Y]" }
  ]
- "narration" field TETAP diisi teks gabungan: "[KARAKTER_X]: text. [KARAKTER_Y]: text."
- character_id HARUS KONSISTEN di semua klip.
`}` : '';

  const brandName = brandProfile?.brand_name || campaignData.account_name || 'Generik';
  const brandContext = brandProfile?.editorial_brand_context || brandProfile?.brand_context || campaignData.brand_context || '';
  const contentGoal = brandProfile?.editorial_content_goal || brandProfile?.content_goal || campaignData.content_goal || '';
  let brandPillars = [];
  try {
    const rawPillars = brandProfile?.editorial_content_pillars_json || brandProfile?.pillars_json || campaignData.pillars_json;
    brandPillars = typeof rawPillars === 'string' ? JSON.parse(rawPillars) : (Array.isArray(rawPillars) ? rawPillars : []);
  } catch (_) {}

  const metaphorBrandOverrideNote = (hasPolicyOverride && metaPolicy.environmentPolicy === 'metaphor_driven' && detectedMetaphorEarly?.kit)
    ? `\nMETAPHOR WORLD CONTINUITY OVERRIDE: Visual Klip 1 s/d Klip Terakhir WAJIB konsisten menggunakan dunia benda "${detectedMetaphorEarly.kit.object_world}" di latar "${detectedMetaphorEarly.kit.environment}".${detectedMetaphorEarly.kit.genre === 'recipe' ? '' : ' DILARANG membelokkan adegan visual pasca-bridging (Klip 4-6) ke dapur, talenan, merajang bawang/jahe/kunyit, atau meracik bumbu.'}`
    : '';

  const brandContextSection = (brandContext || contentGoal || brandPillars.length > 0 || (brandName && brandName !== 'Generik' && brandName !== 'account')) ? `
========================================================================
## BRAND IDENTITY & EDITORIAL CONTEXT (MANDATORY)
========================================================================
- Nama Brand/Akun: "${brandName}"
${brandContext ? `- Konteks & Filosofi Alur Berpikir Brand:\n"""\n${brandContext}\n"""\n` : ''}${contentGoal ? `- Tujuan Konten & Misi Literasi:\n"""\n${contentGoal}\n"""\n` : ''}${brandPillars.length > 0 ? `- Pilar Konten Brand: ${brandPillars.join(', ')}\n` : ''}
PENTING: Seluruh alur naskah voiceover, pemilihan sudut pandang, analogi, adegan visual, dan terminologi WAJIB selaras 100% dengan Konteks, Filosofi, dan Tujuan Konten Brand di atas. DILARANG memunculkan topik produk, FMCG, resep kuliner, atau minuman herbal yang tidak relevan dengan Brand Profile.${metaphorBrandOverrideNote}
========================================================================
` : (metaphorBrandOverrideNote ? `\n========================================================================\n##${metaphorBrandOverrideNote}\n========================================================================\n` : '');

  // [Fix v2.2.92] Filename anchor untuk T2I template — dipakai di contoh prompt agar AI
  // meniru format "(Product Reference File: 'namafile.jpg')" di bridging clip
  const opcRefFilename = campaignData.product_filename_declare
    || (productData?.clean_photo_url ? productData.clean_photo_url.split('/').pop() : '')
    || (productData?.product_filename_declare || '');
  const opcRefFilenameTag = opcRefFilename
    ? `, (Product Reference File: '${opcRefFilename}', geometry_lock: EXACT FILENAME MATCH — high-fidelity visual must match the attached reference photo)`
    : '';


  // Deteksi kapabilitas Dual-Realm (3D Bio-Cellular) — saat Scene Director aktif, hanya aktif bila Strategic Angle mengizinkan & terjadwal di beat plan
  const visualSignatureText = isSceneDirectorActive
    ? ''
    : (vsoData?.visualSignature || brandProfile?.visual_signature || vsoData?.visual_signature || '');
  const structuredVI = vsoData?.structured || null;
  const has3dSimulation = isSceneDirectorActive
    ? Boolean(sceneDirectorBeatPlan?.hasAny3d)
    : (!isMetaphoricFaceless && !isInvestigativeFaceless && Boolean(
        /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(visualSignatureText) ||
        /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(structuredVI?.style?.custom_description || '') ||
        /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(vsoData?.description || '') ||
        (structuredVI?.mode_routing?.mechanism && (structuredVI.mode_routing.mechanism === '3d_bio_cellular' || /3d/i.test(structuredVI.mode_routing.mechanism))) ||
        (Array.isArray(structuredVI?.rendering?.textures) && structuredVI.rendering.textures.some(t => /3d_cellular|cellular/i.test(t)))
      ));

  const viWardrobe = vsoData?.wardrobe || vsoData?.structured?.wardrobe || {};
  const viSubject = vsoData?.subject || vsoData?.structured?.subject || {};
  const viEnvironment = vsoData?.environment || vsoData?.structured?.environment || {};
  const targetAnchorText = (hasPolicyOverride && metaPolicy.handsPolicy === 'modest_hands_active')
    ? presenceTruthTuple(metaPolicy, 'pre', { hasOverride: true, variety: videoVariety })
    : (vsoData?.subject_prompt || vsoData?.resolved?.subject_prompt || vsoData?.subject_demographic_custom || viSubject.custom_description || 'POV close-up framing focusing strictly on hands');
  const targetWardrobeText = isStylizedCharacter || viWardrobe?.preset_key === 'not_applicable'
    ? (vsoData?.wardrobe_prompt || vsoData?.resolved?.wardrobe_prompt || viWardrobe?.custom_description || 'natural 3D character surface finish (no human clothing)')
    : (videoVariety
      ? videoVariety.wardrobeDesc
      : (vsoData?.wardrobe_prompt || vsoData?.resolved?.wardrobe_prompt || vsoData?.wardrobe_style_custom || viWardrobe.custom_description || 'modest clothing'));
  const targetLightingText = isSceneDirectorActive && sceneBrief
    ? sceneBrief.lighting_mood
    : ((hasPolicyOverride && metaPolicy.lightingArc)
        ? `${metaPolicy.lightingArc.from} toward ${metaPolicy.lightingArc.to}`
        : (vsoData?.lighting_prompt || vsoData?.resolved?.lighting_prompt || vsoData?.lighting_style_custom || 'soft natural light'));
  const targetEnvText = isSceneDirectorActive && sceneBrief
    ? sceneBrief.location_en
    : (vsoData?.environment_prompt || vsoData?.resolved?.environment_prompt || viEnvironment.custom_description || '');
  const isPinboardEnvironment = Boolean(
    /corkboard|pinboard|red string|papan gabus/i.test(targetEnvText) ||
    /corkboard|pinboard|red string/i.test(campaignData.visual_overrides_json || '') ||
    /deductive_pinboard_matrix/i.test(campaignData.visual_identity_preset_id || '') ||
    /deductive_pinboard_matrix/i.test(JSON.stringify(vsoData || {}))
  );

  const investigativeEnvPrompt = isPinboardEnvironment
    ? 'dense natural corkboard matrix with taut red string connections and pinned medical evidence clippings'
    : (targetEnvText || 'moody scarred dark oak investigative archive desk');

  const investigativeLightPrompt = isPinboardEnvironment
    ? 'Hard 3800K side raking light casting deep lateral shadows across cork grain, taut vibrating red strings, and metallic pinheads'
    : (vsoData?.lighting_prompt || vsoData?.resolved?.lighting_prompt || 'conical warm 3000K banker lamp with deep noir shadows');

  let faceVisibility = campaignData.face_visibility || (isStylizedCharacter ? '3D Stylized Animated Character Face (Allowed)' : 'Faceless');
  let vsoSection = '';

  if (isSchemaV2VisualIdentity) {
    const viGuardrails = vsoData.guardrails || vsoData.structured?.guardrails || {};
    const viPrimaryStyle = vsoData.visual_language?.primary_style || vsoData.style?.preset_key || '';
    if (isEnvironmentOnly) {
      faceVisibility = 'Zero-Human (Environment & Object Only)';
    } else if (viGuardrails.face_visibility === 'allowed' || viSubject.face_visibility === 'allowed' || viPrimaryStyle === 'stylized_3d_character' || viSubject.kind === 'stylized_3d_character' || isStylizedCharacter) {
      faceVisibility = '3D Stylized Animated Character Face (Allowed)';
    } else {
      faceVisibility = 'Faceless';
    }
    vsoSection = buildVisualIdentityPromptSection(vsoData, targetClips, {
      metaphorPolicy: metaPolicy,
      sceneDirector: isSceneDirectorActive
        ? {
            active: true,
            angleName: sceneBrief?.angle_format_key || rowStrategicAngle || '',
            bridgeAtClip: productData ? bridgeAtClip : null,
            allocations: sceneDirectorBeatPlan?.allocations || null,
            wardrobeDesc: isEnvironmentOnly ? null : (videoVariety?.wardrobeDesc || null)
          }
        : null
    });
    if (isEnvironmentOnly) {
      vsoSection += `\n${buildZeroHumanActionTranslationBlock()}\n`;
    }

    const hasPreBridge = bridgeAtClip > 1;
    const maxPreBridgeClip = hasPreBridge ? (bridgeAtClip - 1) : 0;
    const nonProductMultiSpanText = pillarBridgePlan.zones
      .filter(z => z.zone === 'gap' || z.zone === 'post')
      .map(z => z.start === z.end ? `Klip ${z.start}` : `Klip ${z.start} s/d ${z.end}`)
      .join(', ');
    const tupleMetaphorNotice = isEnvironmentOnly ? `
- PADA KLIP 1 s/d ${targetClips} (ZERO-HUMAN — ENVIRONMENT & OBJECT ONLY):
  1. (Presence Truth: Zero Humans — no people, no hands, no fingers, no arms, no silhouette, no mannequin, no human clothing)
  2. (Space & Object Composition: [Deskripsi ruangan, furnitur, pencahayaan, dan penempatan objek/produk secara natural])
  3. ${productData ? `(Product Truth on ${hasMultiSegmentPillarBridge ? pillarRangeLabel : `Clip ${bridgeAtClip}+`}: [Bentuk geometri & tekstur kemasan produk]${opcRefFilenameTag}; di luar segmen produk: strictly no commercial product shown)` : `(Geometric Truth: strictly no product shown)`}
  4. (Environment: ${targetEnvText || '[Latar interior ruangan konsisten]'})
  5. (Lighting: ${targetLightingText})
` : isStylizedCharacter ? `
${hasPreBridge ? `- PADA KLIP 1 s/d ${maxPreBridgeClip} (PRE-BRIDGING KARAKTER 3D):
  1. (Characters: Expressive stylized 3D animated characters with large expressive eyes and lively mouths)
  2. (Style Finish: Stylized Pixar-inspired 3D animation, soft matte clay-smooth shading, NO human hands or photorealistic human faces)
  3. (Geometric Truth: strictly no commercial product packaging shown before Clip ${bridgeAtClip})
  4. (Action & Expression: [Deskripsi adegan dialog/ekspresi karakter 3D])
  5. (Environment: ${targetEnvText || 'cozy stylized 3D Indonesian interior'})
  6. (Lighting: ${targetLightingText})
` : ''}- PADA KLIP ${bridgeAtClip} s/d ${targetClips}${productData ? ' (PRODUCT INTERACTION)' : ' (LANJUTAN CERITA KARAKTER 3D)'}:
  1. (Characters: Expressive stylized 3D animated characters)
  2. ${productData ? `(Product Truth: [Bentuk geometri presisi produk, bahan material kemasan, warna isi])${opcRefFilenameTag}` : `(Geometric Truth: strictly no product shown)`}
  3. (Action & Expression: [Deskripsi interaksi karakter 3D dalam adegan])
  4. (Environment: ${targetEnvText || 'cozy stylized 3D Indonesian interior'})
  5. (Lighting: ${targetLightingText})
` : (isMetaphoricFaceless && hasPreBridge
      ? (hasPolicyOverride
          ? buildMetaphorWorldTupleNotice({
              policy: metaPolicy,
              maxPreBridgeClip,
              bridgeAtClip,
              targetClips,
              targetAnchorText,
              targetWardrobeText,
              targetLightingText,
              opcRefFilenameTag,
              pillarRangeLabel,
              hasMultiSegmentPillarBridge,
              nonProductMultiSpanText,
              kit: detectedMetaphorEarly?.kit || null,
            })
          : `
🚨 KHUSUS KLIP 1 s/d ${maxPreBridgeClip} (METAFORA OBJEK PRE-BRIDGING — 100% PURE ISOLATED OBJECT ONLY):
- DILARANG KERAS menuliskan "(Biometric Anchor: ...)" atau "(Wardrobe: ...)" pada Klip 1 s/d ${maxPreBridgeClip}!
- DILARANG KERAS menampilkan tangan, lengan, jari, atau bagian tubuh manusia mana pun pada Klip 1 s/d ${maxPreBridgeClip}!
- DILARANG menampilkan produk jadi bermerek, botol/jar komersial, kemasan penjualan, atau merek apa pun pada Klip 1 s/d ${maxPreBridgeClip}!
- Khusus Klip 1 (Opening Hook Masalah): WAJIB 100% PURE ISOLATED OBJECT ONLY (objek fisik makro mandiri sebagai simbol masalah atau visualisasi konkret).
${maxPreBridgeClip >= 2 ? `- PADA KLIP 2 s/d ${maxPreBridgeClip} (EMPATI & KONTEKS DUNIA NYATA):
  * DILARANG MONOTON! DILARANG mengulang-ulang tabung lab, wadah kaca optik, silinder, atau studio void gelap di seluruh klip!
  * WAJIB MENAMPILKAN ELEMEN & LATAR DUNIA NYATA YANG SESUAI DENGAN W'S MATRIX & CONTEXT:
    - Contoh Setting: Sudut meja sarapan pagi hangat, meja makan keluarga, meja nakas kamar tidur malam hari dengan dokumen cek lab, meja kerja modern dengan laptop/agenda, atau pantry dapur herbal artisanal.
    - Contoh Objek Nyata: Cangkir teh beruap, wajan panas dengan minyak jenuh, kotak bekal, piring saji keramik, bawang tunggal mentah di atas talenan kayu, mangkuk madu alami, atau bahan herbal segar.
` : ''}- Susunan tuple wajib Klip 1 s/d ${maxPreBridgeClip}:
  1. (Presence Truth: Strictly 100% Pure Isolated Object Only — ABSOLUTELY ZERO HANDS, NO ARMS, NO FINGERS, NO HUMAN PRESENCE WHATSOEVER)
  2. (Object Truth & Context: [Deskripsi objek fisik makro konkret atau adegan situasi nyata sesuai W'S Matrix baris ini])
  3. (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging)
  4. (Physical Kinetics: [Fenomena fisik/pergerakan kamera mandiri — gravitasi murni, uap mengepul, pencahayaan alami])
  5. (Environment: [Latar ruangan nyata yang estetik dan hangat sesuai W'S Matrix baris ini — BUKAN void laboratorium monoton])
  6. (Lighting: dramatic chiaroscuro with warm golden rim light or soft natural ambient)
🚨 KHUSUS KLIP PRODUK (${hasMultiSegmentPillarBridge ? pillarRangeLabel : `KLIP ${bridgeAtClip} s/d ${targetClips}`}):
- Baru pada ${hasMultiSegmentPillarBridge ? pillarRangeLabel : `Klip ${bridgeAtClip} ke atas`} diizinkan menuliskan (Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), dan (Product Truth: ...)${opcRefFilenameTag}.
${hasMultiSegmentPillarBridge && nonProductMultiSpanText ? `- KHUSUS ZONA GAP/POST (${nonProductMultiSpanText}): Karakter/tangan POV (${targetAnchorText}, ${targetWardrobeText}) BOLEH dipertahankan agar alur visual konsisten dengan Intro, namun WAJIB memakai (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging) — DILARANG KERAS memunculkan produk atau kemasan!\n` : ''}`)
      : isInvestigativeFaceless ? `
🚨 KHUSUS MODE INVESTIGASI FACELESS (100% PURE ISOLATED EVIDENCE & ARCHIVES):
- Klip 1 s/d ${Math.max(1, targetClips - 2)}: WAJIB 100% PURE ISOLATED EVIDENCE ONLY!
  * DILARANG KERAS menuliskan "(Biometric Anchor: ...)" atau "(Wardrobe: ...)" pada Klip 1 s/d ${Math.max(1, targetClips - 2)}!
  * DILARANG KERAS menampilkan tangan, lengan, jari, atau bagian tubuh manusia mana pun!
  * DILARANG menampilkan meja dapur, talenan, atau suasana memasak!
  * Susunan tuple wajib Klip 1 s/d ${Math.max(1, targetClips - 2)}:
    1. (Presence Truth: Strictly 100% Pure Isolated Object & Documents Only — ABSOLUTELY ZERO HANDS, NO ARMS, NO FINGERS, ZERO HUMAN PRESENCE)
    2. (Evidence Anchor: [Deskripsi dokumen/alat forensik: map confidential, kaca pembesar kuningan, stempel merah, tabung reaksi, atau benang merah pinboard])
    3. (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging)
    4. (Physical Kinetics: [Fenomena makro — cahaya banker lamp menyorot cap stempel, kaca pembesar bergeser di atas teks, reagen kimia bereaksi])
    5. (Environment: [Latar setting investigasi: ${investigativeEnvPrompt} — DILARANG meja dapur atau suasana memasak])
    6. (Lighting: ${investigativeLightPrompt})
- Klip ${Math.max(2, targetClips - 1)} & ${targetClips}:
  * Klip ${Math.max(2, targetClips - 1)}: Authentic Product Reveal (The Primary Evidence / The Missing Link) di meja arsip.
  * Klip ${targetClips}: Ritual sendok POV faceless dengan manset kemeja oxford/charcoal wool (wrists covered) mengangkat sendok kuningan/kayu di samping botol produk, diikuti CTA.
` : '');

    vsoSection += `
🚨 MANDAT STRUKTUR TUPLE PROMPT VISUAL (STRICT TUPLE EXPANSION MANDATE):
${tupleMetaphorNotice}
Di dalam "t2i_prompts" dan "i2v_prompts", Anda WAJIB menyusun prompt visual yang KAYA, LENGKAP, dan SINEMATIK dengan aturan pemisahan zona klip:
${isStylizedCharacter ? '' : (isMetaphoricFaceless && hasPreBridge) ? (hasPolicyOverride ? buildMetaphorWorldTupleExpansion({
  policy: metaPolicy,
  maxPreBridgeClip,
  bridgeAtClip,
  targetClips,
  targetAnchorText,
  targetWardrobeText,
  targetLightingText,
  opcRefFilenameTag,
  pillarRangeLabel,
  hasMultiSegmentPillarBridge,
  nonProductMultiSpanText,
  productData,
  kit: detectedMetaphorEarly?.kit || null,
}) : `
- PADA KLIP 1 s/d ${maxPreBridgeClip} (PRE-BRIDGING ISOLATION):
  1. (Presence Truth: Strictly 100% Pure Isolated Object Only — ABSOLUTELY ZERO HANDS, NO ARMS, NO FINGERS, ZERO HUMAN PRESENCE)
  2. (Object Truth & Metaphor: [Deskripsi objek fisik makro yang bergerak mandiri])
  3. (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging)
  4. (Physical Kinetics: [Fenomena fisika/fluida mandiri tanpa disentuh manusia])
  5. (Environment: [Latar ruangan nyata kontekstual sesuai W'S Matrix baris ini — misal meja makan, meja nakas kamar tidur, meja sarapan, meja kerja, pantry botani — BUKAN void laboratorium monoton])
  6. (Lighting: ${targetLightingText})
- PADA ${hasMultiSegmentPillarBridge ? pillarRangeLabel.toUpperCase() : `KLIP ${bridgeAtClip} s/d ${targetClips}`} (PRODUCT BRIDGING & PAYOFF):
  1. (Biometric Anchor: ${targetAnchorText})
  2. (Wardrobe: ${targetWardrobeText}) - KONSISTENSI WARNA & TEKSTUR 100% IDENTIK.
  ${productData ? `3. (Product Truth: [Bentuk geometri presisi produk, bahan material kemasan, warna isi])${opcRefFilenameTag}` : `3. (Geometric Truth: strictly no product shown) - DILARANG KERAS memunculkan botol atau produk kemasan fiktif.`}
  4. (Action & Craft: [Deskripsi tindakan fisik tangan POV berinteraksi secara autentik dengan produk])
  5. (Environment: [Latar ruangan & suasana meja kerja secara rinci])
  6. (Lighting: ${targetLightingText})
${hasMultiSegmentPillarBridge && nonProductMultiSpanText ? `- PADA ZONA GAP / POST (${nonProductMultiSpanText.toUpperCase()} — KONSISTENSI KARAKTER BEBAS PRODUK):
  1. (Biometric Anchor: ${targetAnchorText})
  2. (Wardrobe: ${targetWardrobeText}) - KONSISTENSI WARNA & TEKSTUR 100% IDENTIK.
  3. (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging) - DILARANG KERAS memunculkan produk atau kemasan di zona jeda/penutup ini!
  4. (Action & Craft: [Aktivitas sehari-hari kontekstual tanpa produk/botol])
  5. (Environment: [Latar ruangan nyata yang seragam])
  6. (Lighting: ${targetLightingText})
` : ''}`) : isInvestigativeFaceless ? `
- PADA KLIP 1 s/d ${Math.max(1, targetClips - 2)}: Ikuti aturan Pure Isolated Evidence di atas.
- PADA KLIP PRODUK (${Math.max(2, targetClips - 1)} & ${targetClips}): Tuliskan tuple produk lengkap dengan Biometric Anchor dan Wardrobe.
` : hasMultiSegmentPillarBridge ? pillarBridgePlan.zones.map((z) => {
  const spanLabel = z.start === z.end ? `KLIP ${z.start}` : `KLIP ${z.start} s/d ${z.end}`;
  const isProdZ = z.zone === 'intro' || z.zone === 'recall';
  if (isProdZ) {
    return `- PADA ${spanLabel} (${z.zone === 'intro' ? 'INTRO PRODUK' : 'RECALL PRODUK'}):
  1. (Biometric Anchor: ${targetAnchorText})
  2. (Wardrobe: ${targetWardrobeText})
  ${productData ? `3. (Product Truth: [Bentuk geometri presisi produk, bahan material kemasan, warna isi])${opcRefFilenameTag}` : `3. (Geometric Truth: strictly no product shown)`}
  4. (Action & Craft: [Deskripsi interaksi dengan produk])
  5. (Environment: [Latar setting])
  6. (Lighting: ${targetLightingText})`;
  }
  return `- PADA ${spanLabel} (${z.zone.toUpperCase()} — BEBAS PRODUK):
  1. (Biometric Anchor: ${targetAnchorText})
  2. (Wardrobe: ${targetWardrobeText})
  3. (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging) - DILARANG MEMUNCULKAN PRODUK/BOTOL/MEREK DI ZONA ${z.zone.toUpperCase()}!
  4. (Action & Craft: [Deskripsi adegan kontekstual tanpa produk])
  5. (Environment: ${isSceneDirectorActive && sceneBrief ? sceneBrief.location_en : '[Latar setting]'})
  6. (Lighting: ${targetLightingText})`;
}).join('\n') : `
${hasPreBridge ? `- PADA KLIP 1 s/d ${maxPreBridgeClip} (PRE-BRIDGING):
  1. (Biometric Anchor: ${targetAnchorText})
  2. (Wardrobe: ${targetWardrobeText})
  3. (Geometric Truth: strictly no product shown, strictly no bottle, jar, or commercial packaging) - DILARANG MEMPERKENALKAN PRODUK/BOTOL/MEREK SEBELUM KLIP ${bridgeAtClip}!
  4. (Action & Craft: [Deskripsi adegan konteks masalah tanpa produk])
  5. (Environment: ${isSceneDirectorActive && sceneBrief ? sceneBrief.location_en : '[Latar setting]'})
  6. (Lighting: ${targetLightingText})
` : ''}- PADA KLIP ${bridgeAtClip} s/d ${targetClips} (PRODUCT BRIDGING):
  1. (Biometric Anchor: ${targetAnchorText})
  2. (Wardrobe: ${targetWardrobeText})
  ${productData ? `3. (Product Truth: [Bentuk geometri presisi produk, bahan material kemasan, warna isi])${opcRefFilenameTag}` : `3. (Geometric Truth: strictly no product shown)`}
  4. (Action & Craft: [Deskripsi interaksi dengan produk])
  5. (Environment: ${isSceneDirectorActive && sceneBrief ? sceneBrief.location_en : '[Latar setting]'})
  6. (Lighting: ${targetLightingText})
`}
${hasPolicyOverride
  ? `${metaPolicy.compactPrompts
      ? 'COMPACT PROMPT MODE (AKTIF): Susun setiap prompt T2I secara padat dan presisi antara 500 hingga 800 karakter (maksimal 4 frasa jelas: camera framing + fokus objek/tangan, 1 aksi utama + <=3 objek inti, pencahayaan & suasana latar) agar bebas noise dan halusinasi.'
      : 'Susun setiap prompt visual secara tajam, konsisten, dan sinematik tanpa kalimat berulang.'}
🚨 ANTI-HALLUCINATION PROMPT HYGIENE (WAJIB UNTUK t2i_prompts & i2v_prompts):
- POSITIVE FRAMING SAJA: Deskripsikan elemen yang HADIR secara positif; DILARANG menulis frasa negasi seperti "no bottle", "no jar", "no packaging", "ZERO HANDS", "no bare arms", "no face", atau "no rolled sleeves" di dalam t2i_prompts maupun i2v_prompts.
- BATAS OBJEK & AKSI: Maksimal 1 aksi utama dan <=3 objek inti per klip.
- SATU ORANG, TEPAT DUA TANGAN: Mulai Klip 2+, jika ada tangan, pastikan tepat SATU orang dari sudut POV dengan dua tangan berbalut lengan panjang hingga menutup pergelangan dan manset terlihat jelas. DILARANG mendeskripsikan tangan orang kedua.
${videoVariety ? `- KONSISTENSI VIDEO INI: Pertahankan warna pakaian "${videoVariety.wardrobeColorLabel}" dan sudut kamera utama "${videoVariety.cameraAnglePrompt}" sepanjang Klip 2 s/d ${targetClips}.\n` : ''}`
  : 'DILARANG KERAS menyingkat atau memangkas prompt visual menjadi hanya 1-2 baris pendek! Setiap prompt visual wajib mendeskripsikan adegan secara mendalam dan sinematik (minimal 1.200 karakter).'
}
`;

    if (has3dSimulation) {
      if (isSceneDirectorActive && sceneBrief) {
        const allocated3dClips = (sceneDirectorBeatPlan?.allocations || []).filter(a => a.visualMode === '3d_bio_cellular').map(a => `Klip ${a.clipIndex}`);
        vsoSection += `
🚨 KETENTUAN 3D BIO-CELLULAR TERBATAS (ANGLE "${sceneBrief.angle_label}"):
- Klip 3D CGI ilmiah HANYA diizinkan maksimal 1 klip pada ${allocated3dClips.join(', ') || 'Klip 3'} untuk menjelaskan mekanisme inti.
- Seluruh klip lainnya WAJIB kembali ke lokasi fisik Scene Brief ("${sceneBrief.location_en}") dengan pencahayaan "${sceneBrief.lighting_mood}".
`;
      } else {
        const simulationDesc = (visualSignatureText.match(/(?:High-end|High-tech|Photorealistic|Cinematic)?\s*3D\s*(?:bio-cellular|biomedical|cellular|medical|simulation)[^.]+\./i)?.[0] || visualSignatureText || 'High-end 3D bio-cellular CGI simulations of soft organ tissue healing during pathology mechanisms.');
        const envPrompt = vsoData.environment_prompt || vsoData.resolved?.environment_prompt || structuredVI?.environment?.custom_description || 'Artisanal studio workspace';
        const lightPrompt = vsoData.lighting_prompt || vsoData.resolved?.lighting_prompt || structuredVI?.lighting?.custom_description || 'Moody organic directional golden morning window light (3500K)';

        vsoSection += `
🚨 DUAL-REALM NARRATIVE ORCHESTRATION MANDATE:
Brand ini memiliki kapabilitas visual hibrida (Dua Alam Visual yang saling melengkapi):
1. **REALM 1: PHYSICAL WORKSPACE & PREPARATION (Studio Fisik / Meja Peracikan / Workspace)**
   - Lingkungan: ${envPrompt}
   - Pencahayaan: ${lightPrompt}
   - Fungsi: Menampilkan bahan-bahan mentah alami, penakaran, penyangraian, penumbukan, pengadukan, dan aplikasi fisik di dunia nyata.
2. **REALM 2: SCIENTIFIC / 3D BIO-CELLULAR SIMULATION (Alam Penampang Sel & Mekanisme Biologis)**
   - Visual Style: ${simulationDesc}
   - Lingkungan: Scientific 3D CGI simulation void, micro-cellular translucency, cinematic biological lighting.
   - Fungsi: Menjelaskan MASALAH KESEHATAN, PATOLOGI, KERUSAKAN JARINGAN/SEL/FOLIKEL, serta mekanisme kerja internal saat nutrisi/herbal bekerja menyembuhkan sel.

🔥 ATURAN ORKESTRASI DINAMIS (INTELLIGENT MODALITY SWITCHING):
- Jika sebuah adegan membahas PROBLEM / PENYEBAB KERUSAKAN / PATOLOGI / CARA KERJA SELULER:
  Alihkan adegan tersebut ke **REALM 2 (3D Bio-Cellular / Biomedical CGI)** untuk memperlihatkan animasi mikroskopis yang kredibel dan memukau.
- Jika sebuah adegan membahas RESEP / BAHAN BAKU / PENGOLAHAN / METODE APLIKASI:
  Gunakan **REALM 1 (Physical Workspace / Meja Studio)** untuk keindahan tactile craft.
- REALM CONTINUITY: Transisi cinematic scientific cutaways antara Realm 1 dan Realm 2 diperbolehkan secara eksplisit.
`;
      }
    }
  } else if (vsoData) {
    const targetConcept = vsoData.character_concept || (isCartoonUniverse ? "stylized_3d" : "faceless");
    if (targetConcept.toLowerCase() === 'faceless') faceVisibility = 'Faceless';
    else if (targetConcept.toLowerCase() === 'pov') faceVisibility = 'POV';
    else if (targetConcept.toLowerCase() === 'silhouette') faceVisibility = 'Silhouette';
    else if (targetConcept.toLowerCase() === 'stylized_3d') faceVisibility = '3D Stylized Animated Character Face (Allowed)';

    const isMascotUniverse = vsoData.subject_demographic?.startsWith('mascot_universe_');
    let targetCharacter = '';
    if (isMascotUniverse) {
      const universeKey = vsoData.subject_demographic;
      const universeData = MASCOT_UNIVERSES[universeKey];
      const targetStyle = MASCOT_ART_STYLES[vsoData.visual_style_preset] || MASCOT_ART_STYLES['3d_claymation_cozy'];
      const characterListString = Object.entries(universeData.mascots)
        .map(([id, desc]) => `  - ID: [${id}] → Deskripsi DNA: ${desc}`)
        .join('\n');
      targetCharacter = `semesta maskot ${universeData.name} (Gaya visual: ${targetStyle}).
Karakter yang tersedia dalam semesta ini (pilih secara otonom dari daftar di bawah, ATAU jika ada bahan/produk penting dalam cerita yang belum terdaftar, Anda sangat disarankan untuk menciptakan karakter maskot baru secara "on-the-fly" dengan format ID: [mascot_<nama_bahan>] beserta deskripsi DNA visual kartun yang senada):
${characterListString}
⚠️ ATURAN SEMESTA MASKOT:
- DILARANG KERAS memunculkan model manusia nyata, wajah manusia, jilbab, abaya, jas, atau organ tubuh manusia nyata di seluruh prompt klip baru!
- Semua klip WAJIB menggunakan karakter animasi kartun dari semesta ini.`;
    } else {
      targetCharacter = vsoData.subject_demographic === "custom"
        ? vsoData.subject_demographic_custom
        : (DEMOGRAPHIC_PRESETS[vsoData.subject_demographic] || "a graceful Muslimah");
    }

    const targetWardrobe = vsoData.wardrobe_style === "custom"
      ? vsoData.wardrobe_style_custom
      : (WARDROBE_PRESETS[vsoData.wardrobe_style] || "modest clothing");

    const targetLighting = vsoData.lighting_style === "custom"
      ? vsoData.lighting_style_custom
      : (LIGHTING_PRESETS[vsoData.lighting_style] || "soft natural light");

    vsoSection = `
========================================================================
🚨 VISUAL IDENTITY MANDATE
========================================================================
Anda WAJIB menyesuaikan seluruh detail estetika visual video dengan spesifikasi visual di bawah ini di seluruh klip storyboard maupun prompt visual T2V/T2I/I2V:
1. Konsep Karakter  : ${targetConcept} (${getConceptInstruction(targetConcept)})
2. Demografi Subjek : ${targetCharacter}
3. Pakaian / Wardrobe: ${targetWardrobe}
4. Pencahayaan / Light: ${targetLighting}
5. KONSISTENSI WARDROBE WAJIB: Warna, tekstur, dan pola dari pakaian/wardrobe (${targetWardrobe}) HARUS IDENTIK di seluruh klip. Jangan mengganti warna atau motif pakaian subjek antar-klip. Setiap klip yang menampilkan subjek WAJIB menggunakan wardrobe dengan warna dan tekstur yang PERSIS SAMA.
6. MANDAT STRUKTUR TUPLE PROMPT VISUAL (STRICT SEPARATE TAG MANDATE):
   ${isMetaphoricFaceless ? (hasPolicyOverride && metaPolicy.handsPolicy === 'modest_hands_active'
     ? `- Khusus mode Metaphor World (tangan syar'i aktif): Klip 1 tetap object-only hook tanpa tangan; mulai Klip 2 ke atas boleh menampilkan tangan syar'i (lengan panjang menutup pergelangan) dengan tuple Anchor & Wardrobe (${targetWardrobe}). Tuple Product Truth HANYA boleh dituliskan ${hasMultiSegmentPillarBridge ? `pada segmen produk (${pillarRangeLabel})` : `mulai Klip ${bridgeAtClip} ke atas`}.\n   `
     : `- Khusus mode metaforik faceless: Klip 1 s/d ${Math.max(1, bridgeAtClip - 1)} WAJIB PURE OBJECT ONLY (tanpa tuple Anchor atau Wardrobe). ${hasMultiSegmentPillarBridge ? `Tuple Product Truth HANYA boleh dituliskan pada segmen produk (${pillarRangeLabel}), sedangkan Anchor & Wardrobe boleh berlanjut di zona Gap/Post tanpa produk.` : `Tuple Anchor, Wardrobe, dan Product Truth HANYA boleh dituliskan mulai Klip ${bridgeAtClip} ke atas.`}\n   `) : ''}- Di dalam "t2i_prompts" dan "i2v_prompts", Anda WAJIB menuliskan tuple "(Anchor: [Subject Anchor])" dan tuple "(Wardrobe: [Wardrobe Lock])" (memuat spesifikasi warna & tekstur: "${targetWardrobe}") SECARA TERPISAH.
   - DILARANG KERAS MENGHAPUS ATAU MENGGABUNGKAN TAG "(Wardrobe: ...)" ke dalam Anchor!
7. ${hasPolicyOverride && metaPolicy.environmentPolicy === 'metaphor_driven' && metaPolicy.sceneEnvironment
  ? `KONSISTENSI LATAR PER VIDEO: Seluruh klip dalam video ini berada di dunia metafora "${metaPolicy.sceneEnvironment}". Pertahankan latar ini dari Klip 1 sampai Klip ${targetClips} dan dilarang berpindah lokasi.`
  : `KONSISTENSI LATAR/LOKASI WAJIB: Latar belakang (Environment/Location) dan suasana ruangan HARUS SELARAS di seluruh klip. Gunakan tema latar yang seragam (misalnya jika berlatar meja studio, pastikan semua klip berlatar meja studio serupa) dan dilarang berpindah lokasi secara ekstrem antar adegan.`}

Terapkan aturan visibilitas wajah dan konsep karakter secara konsisten di deskripsi visual storyboard maupun prompt T2V/T2I (tulis dalam Bahasa Inggris).
========================================================================
`;
  }

  // === HEALTH METAPHOR DIRECTIVE (OBJECT-CENTRIC FACELESS) ===
  const rowPayloadData = campaignData._rowPayload || {};
  const detectedMetaphor = detectedMetaphorEarly;

  if (isMetaphoricFaceless) {
    const metaDetail = detectedMetaphor || {
      archetype_label: 'Sacred Hydro / Zen Kinetic / Crucible / Living Flora',
      label: 'Metafora Visual Objek Makro Sinematik',
      hook_metaphor: 'A high-contrast cinematic macro shot of natural physics interaction representing internal bodily health, strictly faceless and object-focused.',
      environment: 'Minimalist high-end artisanal studio, dark moody slate or travertine marble, dramatic rim lighting.'
    };

    const specificGuideline = rowPayloadData.visual_action_guideline || campaignData.visual_action_guideline || '';
    const clip1ExecutionMandate = specificGuideline
      ? `Aksi spesifik adegan baris ini (WAJIB DIEKSEKUSI 100% PERSIS SEBAGAI SUBJEK UTAMA): """${specificGuideline}"""`
      : `"""${metaDetail.hook_metaphor}"""`;
    const mandateHeader = metaphorMandateHeader(metaPolicy, {
      bridgeAtClip,
      hasMultiSegmentPillarBridge,
      pillarRangeLabel,
    });
    const preBridgeEnvRule = (hasPolicyOverride && metaPolicy.environmentPolicy === 'metaphor_driven' && metaPolicy.sceneEnvironment)
      ? `   - Suasana & Background Video Ini: WAJIB konsisten di dunia latar "${metaPolicy.sceneEnvironment}" dari Klip 1 sampai Klip ${targetClips}.`
      : `   - Suasana & Background Pre-Bridging: Selaras dengan situasi nyata di Content Planner (W'S Matrix) — misal: sudut meja nakas kamar tidur, meja sarapan pagi dengan cangkir teh beruap, wajan panas di atas kompor, toples fermentasi alami di pantry herbal, atau meja kerja modern di jam istirahat.`;

    vsoSection += `
========================================================================
${mandateHeader.title}
========================================================================
${mandateHeader.intro}
1. DILARANG KERAS (STRICTLY FORBIDDEN):
${mandateHeader.forbiddenHandsLine}
   - DILARANG menampilkan produk, botol, jar, kemasan, atau merek apa pun pada Klip 1 s/d ${Math.max(1, bridgeAtClip - 1)}!
   - DILARANG menghasilkan animasi 3D CGI sel mikroskopik/biologi abstrak (TIDAK BOLEH ADA 3D BIO-CELLULAR).
   - DILARANG MONOTON: DILARANG mengulang-ulang tabung reaksi kaca, wadah silinder optik, atau platform laboratorium gelap di seluruh baris video!
2. WAJIB (MANDATORY):
   - WAJIB DIVERSIFIKASI VISUAL ANTAR-VIDEO: DILARANG KERAS menyalin deskripsi atau analogi objek Klip 1 yang sama antar video! Setiap video WAJIB memiliki adegan visual objek yang unik dan kontras sesuai kolom "visual_action_guideline" dan W'S Matrix masing-masing.
   - Klip 1 (Opening Hook Masalah): HANYA TERLIHAT BENDANYA SAJA (100% Pure Isolated Object).
     Visualisasikan fenomena fisik benda nyata secara mandiri (self-operating macro kinetics):
     ${clip1ExecutionMandate}
${preBridgeEnvRule}
${mandateHeader.povHandsLine}
   - 🚨 ATURAN SINKRONISASI NASKAH & VISUAL KLIP 1:
     ${exactCustomHook ? `* Naskah Voiceover Klip 1 WAJIB MENGGUNAKAN NASKAH HOOK SISTEM SECARA PERSIS: "${sanitizedHook}". DILARANG KERAS MENGGANTI ATAU MENGUBAH naskah hook ini.
     * Adegan Visual Klip 1 bertindak sebagai manifestasi simbolis/metafora fisik yang selaras dengan permasalahan pada naskah hook tersebut.` : `* Naskah Voiceover Klip 1 WAJIB MENJELASKAN ATAU MENJEMBATANI FENOMENA VISUAL YANG TERLIHAT DI LAYAR sebagai analogi masalah tubuh.
     * Contoh: Jika visual memperlihatkan pipa kaca mengalir keruh lalu jernih: "Bayangkan pembuluh darah kita seperti saluran kaca transparan ini. Ketika endapan lemak mulai menumpuk, alirannya melambat dan mengeruh. Namun kejernihannya bisa kembali jika dirawat dengan daya urai alami yang tepat."`}
   - 🚨 ATURAN ALUR CERITA N-BEAT ADAPTIF (FLEKSIBEL MENGIKUTI TOTAL ${targetClips} KLIP — DILARANG HARDCODED 6 BEAT):
     * Video ini memiliki total tepat ${targetClips} klip. Susun penceritaan secara dinamis dan proporsional mengikuti ${targetClips} klip tersebut:
       - Klip 1: Living Hook Analogi Benda Fisik (100% Pure Isolated Object tanpa tangan).
       ${bridgeAtClip > 2 ? `- Klip 2 s/d Klip ${bridgeAtClip - 1}: Penjelasan fenomena fisika/biologis dan dinamika konteks situasi audiens secara netral (DILARANG menyebut bahan atau solusi produk target).\n       ` : ''}${hasMultiSegmentPillarBridge ? `- Segmen Produk (${pillarRangeLabel}): Bridging halus di Intro, lanjut cerita di Gap (tanpa produk), lalu Recall produk tanpa memperkenalkan ulang.` : `- Klip ${bridgeAtClip} s/d Klip ${Math.max(bridgeAtClip, targetClips - 1)}: Titik bridging ke produk target, perkenalan solusi, tekstur keunggulan, dan ritual konsumsi.`}
       - Klip ${targetClips}: Kesimpulan berwibawa dan CTA.
========================================================================
`;

    if (metaDetail.kit) {
      vsoSection += buildMetaphorWorldKitSection(metaDetail.kit, {
        targetClips,
        bridgeAtClip,
        product: productData,
        policy: metaPolicy,
        variety: videoVariety
      });
    }
  }

  if (isInvestigativeFaceless) {
    const revealClip = Math.max(2, targetClips - 1);
    const ritualClip = targetClips;
    vsoSection += `
========================================================================
🚨 INVESTIGATIVE FACELESS MANDATE (100% PURE ISOLATED EVIDENCE & REVEAL)
========================================================================
Kampanye ini menggunakan gaya visual Investigasi Fakta Faceless (Whistleblower & Cold Case):
1. DILARANG KERAS (STRICTLY FORBIDDEN):
   - PADA FASE BUKTI & UJI LAB (KLIP 1 s/d KLIP ${revealClip - 1}): DILARANG KERAS memunculkan TANGAN, LENGAN, WAJAH, atau bagian tubuh manusia mana pun! Strictly 100% Pure Isolated Object/Documents (zero hands, zero face, zero body).
   - DILARANG adegan drama curhat, emak-emak panik di dapur, atau suasana memasak rumah tangga.
   - DILARANG menghasilkan animasi 3D CGI sel mikroskopik/biologi abstrak (TIDAK BOLEH ADA 3D BIO-CELLULAR).
2. WAJIB (MANDATORY):
   - Klip 1 s/d ${revealClip - 1} (Fase Bukti & Dekonstruksi Masalah): Fokus 100% pada berkas dokumen rahasia, map manila berkas kasus, uji tabung reaksi/reagen kimia, kliping studi medis dengan stabilo kuning, kaca pembesar kuningan, atau matriks benang merah investigasi.
   - Klip ${revealClip} (The Missing Link / Primary Evidence): Reveal kemasan produk GarliBee secara resmi dan berwibawa sebagai bukti utama / pusat konvergensi investigasi di atas meja kerja detektif/arsip.
   - Klip ${ritualClip} (Resolution & Daily Ritual): Interaksi tangan POV dengan manset kemeja oxford/charcoal wool atau dark coat (wrists covered) mengangkat sendok kuningan/kayu berisi tetesan ekstrak fermentasi hitam pekat di samping botol GarliBee, diikuti Call-To-Action tegas.
   - 🚨 ATURAN ALUR CERITA N-BEAT ADAPTIF (TOTAL ${targetClips} KLIP — DILARANG HARDCODED 6 BEAT):
     * Video ini memiliki total tepat ${targetClips} klip. Susun penceritaan secara dinamis dan proporsional mengikuti ${targetClips} klip tersebut:
       - Klip 1 s/d ${revealClip - 1}: Penyelidikan data lab, anomali gejala, dan deklasifikasi riset bawang putih tunggal fermentasi (SAC & Alisin 10x). Murni benda/dokumen tanpa tangan.
       - Klip ${revealClip}: The Primary Evidence (GarliBee product centerpiece).
       - Klip ${ritualClip}: Ritual sendok POV faceless & Call-To-Action penutup.
========================================================================
`;
  }

  // === CARTOON UNIVERSE STORY DIRECTIVE (Tahap 2) ===
  let cartoonStoryDirective = '';
  if (isCartoonUniverse) {
    const rowPayload = campaignData._rowPayload || {};
    let universeSnapshot = {};
    try { universeSnapshot = campaignData.universe_snapshot_json ? JSON.parse(campaignData.universe_snapshot_json) : {}; } catch(_) {}
    const universeType = universeSnapshot?.universe_type || 'animal';
    const humanPresenceConfig = universeSnapshot?.human_presence || 'none';
    const depictionPolicyText = universeSnapshot?.depiction_policy || null;
    const historicalPeriodText = universeSnapshot?.historical_period || null;

    const mainChar = rowPayload.main_character || 'Mochi';
    const supportChars = rowPayload.supporting_characters || 'Dr. Paw, Coco';
    const storyPremise = rowPayload.story_premise || '';
    const petProblem = rowPayload.pet_problem || '';
    const productRole = rowPayload.product_role || 'none';
    const revealBeat = rowPayload.product_reveal_beat || 'none';
    const hasProduct = productRole !== 'none' && (campaignData.is_bridging_active === 1 || campaignData.is_bridging_active === true);

    const beatFourFive = hasProduct
      ? `Beat 4 (Klip 4) — SOLUTION INTRODUCTION: Produk diperkenalkan sebagai solusi oleh karakter pendukung. Produk TIDAK boleh terasa muncul tiba-tiba. Produk bukan deus ex machina.
Beat 5 (Klip 5) — PRODUCT DEMONSTRATION: Close-up/macro shot produk. Detail mekanisme dan fungsi produk terlihat jelas. Reaksi ${mainChar} terhadap produk.`
      : `Beat 4 (Klip 4) — STORY PROGRESSION: Cerita berkembang lebih lanjut. Karakter mencoba solusi alami atau saling berinteraksi. JANGAN memunculkan produk fiktif.
Beat 5 (Klip 5) — DEEPER EXPLORATION: Perkembangan emosi dan relasi antar karakter. Situasi mulai membaik secara organik tanpa produk.`;

    const productGeometryBlock = hasProduct ? `
## PRODUCT GEOMETRY LOCK (MANDATORY):
Produk affiliate WAJIB mempertahankan bentuk geometri IDENTIK, warna/material KONSISTEN, ukuran relatif terhadap karakter TERJAGA antar-scene.
Logo merek boleh dihilangkan, bentuk TIDAK BOLEH berubah. Produk HANYA muncul pada Beat ${revealBeat === 'beat_5' ? '5' : '4'} atau setelahnya.
` : '';

    // === DYNAMIC CARTOON DIRECTIVES (Multi-Universe Support) ===
    const manifestChars = universeSnapshot.manifest?.characters || universeSnapshot.characters || {};
    const charEntries = Object.entries(manifestChars);
    const validCharKeys = charEntries.length > 0
      ? charEntries.map(([k, c]) => c.character_key || k)
      : (campaignData.universe_profile === 'pawville' ? ["mochi", "dr_paw", "coco", "boba", "tofu"] : [mainChar.toLowerCase().replace(/\s+/g, '_')]);

    const manifestLocations = universeSnapshot.manifest?.locations || universeSnapshot.locations || [];
    const validLocKeys = Array.isArray(manifestLocations) && manifestLocations.length > 0
      ? manifestLocations.map(l => l.location_key || l.name)
      : (campaignData.universe_profile === 'pawville' ? ["mochi_home", "dr_paw_clinic", "town_square", "park", "market"] : ["main_environment", "exploration_scene"]);
    const locDescriptions = Array.isArray(manifestLocations) && manifestLocations.length > 0
      ? manifestLocations.map(l => `${l.name || l.location_key}: ${l.visual_description || ''}`).join(', ')
      : (campaignData.universe_profile === 'pawville' ? "PawVille Town Square, Mochi's Home, Dr. Paw's Clinic, PawVille Park, PawVille Market" : "Taman / Studio Eksperimen 3D / Ruang Eksplorasi");

    const dynamicCharLocks = charEntries.length > 0
      ? charEntries.map(([k, c]) => `- ${c.display_name || c.name || k}: ${c.canonical_description || c.canonical_prompt || ''}`).join('\n')
      : (campaignData.universe_profile === 'pawville'
          ? `- Mochi: grey British Shorthair cat, round chubby body, short legs, thick soft grey fur, large amber eyes, small pink nose, green scarf\n- Dr. Paw: tan Shiba Inu dog, white doctor coat, small brown medical bag\n- Coco: brown-white Corgi dog, tiny sling bag`
          : `- ${mainChar}: ${rowPayload.character_desc || 'Stylized 3D character'}${supportChars ? `\n- ${supportChars}: Supporting 3D companion` : ''}`);

    const isPetUniverse = universeType === 'animal' || campaignData.universe_profile === 'pawville';

    cartoonStoryDirective = `
========================================================================
CARTOON UNIVERSE STORY DIRECTIVE (MANDATORY)
========================================================================
CONTENT WORLD: cartoon_universe | UNIVERSE: ${campaignData.universe_profile || 'custom_universe'} | TEMPLATE: ${campaignData.story_template || (isPetUniverse ? 'pet_problem_solution_7beat' : 'character_discovery_arc')}
UNIVERSE TYPE: ${universeType === 'human' ? 'HUMAN CLAYMATION' : (universeType === 'character_driven' ? '3D CHARACTER DRIVEN' : (isPetUniverse ? 'ANIMAL / MASCOT' : '3D ANIMATION'))}
HUMAN PRESENCE: ${humanPresenceConfig.toUpperCase()} | VISUAL STYLE: ${universeSnapshot.visual_style || 'stylized_3d_character'}
${depictionPolicyText ? `
DEPICTION POLICY — ATURAN KERAS WAJIB DIPATUHI:
${depictionPolicyText}
` : ''}
${historicalPeriodText ? `
HISTORICAL PERIOD: ${historicalPeriodText}
Pastikan seluruh elemen visual (pakaian, arsitektur, benda, teknologi) konsisten dengan periode ini. Hindari anakronisme.
` : ''}

STORY PREMISE: ${storyPremise || '(Tentukan otonom berdasarkan pilar konten)'}
${isPetUniverse ? `PET PROBLEM: ${petProblem || '(Tentukan masalah observable hewan berdasarkan pilar konten)'}` : `MAIN QUESTION / EXPLORATION TOPIC: ${rowPayload.content_subject || petProblem || '(Eksplorasi konsep/fenomena sains/edukasi)'}`}

7-BEAT STORY ARC (WAJIB TEPAT ${campaignData.target_clips_count || 7} KLIP):
Beat 1 (Klip 1) — VISUAL HOOK: Pertanyaan/situasi yang memicu rasa penasaran ${mainChar}. Emosi karakter terasa. Produk BELUM muncul.
Beat 2 (Klip 2) — PROBLEM / SITUATION DEVELOPMENT: Dampak awal atau situasi semakin menarik. ${(supportChars.split(',')[0] || '').trim() || 'Karakter pendukung'} mulai terlibat.${isPetUniverse ? ' DILARANG diagnosis medis.' : ''}
Beat 3 (Klip 3) — DISCOVERY / EXPLORATION: Karakter memeriksa situasi, memulai simulasi/eksperimen visual, atau menemukan petunjuk.
${beatFourFive}
Beat 6 (Klip 6) — RESOLUTION / WOW FACT: ${mainChar} dan teman-temannya menemukan jawaban/solusi yang memukau. Fokus kepuasan belajar dan kegembiraan.
Beat 7 (Klip 7) — EMOTIONAL CLOSING + CTA: Hasil akhir menyenangkan/lucu. Refleksi dan interaksi hangat antar karakter. CTA hanya via voice-over. CTA DILARANG berupa teks di dunia visual.

CHARACTER IDENTITY LOCK (MANDATORY DI SETIAP PROMPT T2I/I2V):
${dynamicCharLocks}
UKURAN RELATIF antar karakter WAJIB konsisten. DILARANG morphing antar-scene.

MANDAT PROMPT T2I & I2V KARTUN (MANDATORY):
Setiap prompt visual di dalam "t2i_prompts" WAJIB menyertakan paragraf instruksi berikut di awal atau akhir deskripsinya:
"CHARACTER REFERENCE LOCK — MANDATORY
Use the supplied character reference images as identity references. Preserve the exact species, face shape, body proportions, fur color, fur pattern, eye color and permanent accessories. Do not redesign, reinterpret or replace the characters. The references define identity; the text prompt only defines pose, expression, action, camera composition and scene environment."

Dan jika produk target terlihat di adegan tersebut (product_visible: true), tambahkan juga paragraf instruksi berikut:
"PRODUCT REFERENCE LOCK — MANDATORY
Preserve the exact product geometry, color, components, material and relative scale from the supplied product reference."

Setiap prompt visual di dalam "i2v_prompts" WAJIB menyertakan paragraf instruksi berikut di awal deskripsinya:
"Animate only the supplied start frame. Preserve the exact character identity, face, body proportions, fur color, eyes, accessories, product geometry, environment, lighting and visual style. No character redesign. No morphing. No new characters. No wardrobe changes. No anatomy changes. No scene cuts."

MANDAT STRUKTUR STORYBOARD KARTUN (MANDATORY):
Setiap objek di dalam array "storyboard" pada JSON output WAJIB memiliki field terstruktur berikut:
1. "characters": array of strings (ID karakter valid yang benar-benar tampil pada adegan tersebut. Pilihan: ${JSON.stringify(validCharKeys)}). Jika tidak ada karakter tampil, kosongkan array ini. Untuk pilot ini, batasi maksimal 2 karakter utama dalam satu klip.
2. "location": string (ID lokasi valid adegan. Pilihan: ${JSON.stringify(validLocKeys)}).
3. "product_visible": boolean (apakah produk target terlihat secara fisik di adegan ini. Bernilai true hanya pada Beat 4-5 atau klip lain saat produk terlihat, selain itu wajib false).

LOCATION CONTINUITY LOCK:
Lokasi harus konsisten antar-scene. Tersedia: ${locDescriptions}.
${productGeometryBlock}
${!isPetUniverse || universeType === 'human' || universeType === 'character_driven' || humanPresenceConfig !== 'none' ?
  'CHARACTER / HUMAN PRESENCE: Karakter 3D Stylized (anak/manusia/robot/companion). Tampilkan ekspresi wajah karakter 3D secara hidup, hangat, dan ramah anak.' :
  'HUMAN-PRESENCE RULE: DILARANG KERAS memunculkan manusia, tangan manusia, wajah manusia di scene manapun.'}

WORLD-AWARE NEGATIVE PROMPT (DI SETIAP PROMPT VISUAL):
${isPetUniverse && universeType === 'animal' && humanPresenceConfig === 'none' ?
  'NO human characters, NO human hands, NO human face, NO human figure in any scene, ' :
  ''}NO character morphing, NO extra limbs, NO wardrobe drift, NO style drift, NO text overlay inside animated world, NO watermark, NO photorealistic rendering, NO live-action footage.

VOICE-OVER RULES: Maks 15 kata/beat. Tone ramah anak, edukatif, dan family-friendly.${isPetUniverse ? ' DILARANG klaim medis. Gunakan kata: "membantu", "dirancang untuk", "dapat menjadi pilihan".' : ''}

ANTHROPOMORPHISM & CONTINUITY: Konsistensi visual karakter dan proporsi tubuh WAJIB dipertahankan di setiap adegan. DILARANG morphing.
========================================================================
`;
  }

  const rawBridgingFlag = campaignData.is_bridging_active;
  const isBridgingFlagEnabled = rawBridgingFlag === 1
    || rawBridgingFlag === true
    || rawBridgingFlag === '1'
    || (campaignKind === 'product_campaign' && (rawBridgingFlag === undefined || rawBridgingFlag === null || rawBridgingFlag === ''));
  const isBridgingActive = Boolean(isBridgingFlagEnabled && productData);

  let productInstruction = "";
  if (isBridgingActive && productData) {
    const productName = sanitizeProductTitle(productData.product_name || "");
    const productDesc = sanitizeProductUsp(productData.product_description || "");
    const productUsp = sanitizeProductUsp(typeof productData.unique_selling_point === 'string' ? productData.unique_selling_point : JSON.stringify(productData.unique_selling_point || ""));
    const productPackagingType = productData.packaging_type || "Kemasan produk";
    const productIsInPackaging = productData.is_in_packaging === 1 || productData.is_in_packaging === true ? 'Ya' : 'Tidak';
    const productT2iRef = productData.t2i_prompt || "";
    const productI2vRef = productData.i2v_action_prompt || "";

    const bridgeRangeText = hasMultiSegmentPillarBridge
      ? `Pada segmen target produk (${pillarRangeLabel})`
      : ((bridgeDurationClips === 1 || productEndClip <= bridgeAtClip)
        ? `Pada KLIP KE-${bridgeAtClip}`
        : `Pada KLIP KE-${bridgeAtClip} hingga KLIP KE-${productEndClip}`);

    const multiZoneContract = hasMultiSegmentPillarBridge
      ? buildBridgeZoningContract(pillarBridgePlan, {
          mode: 'pillar',
          productName,
          productUsp,
          promoStyle: campaignData.promotion_style || 'Softselling',
          mandatoryOutroLine: campaignData.mandatory_outro_line || ''
        })
      : '';

    const sandwichReturnText = hasMultiSegmentPillarBridge
      ? multiZoneContract
      : (productEndClip >= targetClips ? "" : `PENTING (KEMBALI KE TOPIK UTAMA / SANDWICH RETURN):
Pada KLIP KE-${productEndClip + 1} hingga klip terakhir (${targetClips}), Anda DILARANG KERAS membahas atau mempromosikan produk lagi!
Narasi harus kembali fokus 100% membahas, memperdalam, dan menyimpulkan "Pilar Konten" utama agar penonton mendapatkan edukasi/nilai yang utuh.`);

    const conversionZoneText = hasMultiSegmentPillarBridge
      ? ""
      : ((bridgeDurationClips === 1 || productEndClip <= bridgeAtClip)
        ? ""
        : `\n\n[ZONA 3: PRODUCT ENGAGEMENT] (Klip ke-${bridgeAtClip + 1} hingga KLIP KE-${productEndClip})
- Lanjutkan pembahasan produk secara halus. Jelaskan lebih detail mengenai USP produk ("${productUsp}") atau khasiatnya dalam mendukung rutinitas/aktivitas yang sedang dibahas.
- Gaya Bahasa: Gunakan gaya "${campaignData.promotion_style || 'Softselling'}".`);

    productInstruction = hasMultiSegmentPillarBridge ? `
========================================================================
🚨 ATURAN PENYISIPAN PRODUK ORGANIK MULTI-SEGMEN (MULTI-BRIDGE SANDWICH MANDATE)
========================================================================
${bridgeRangeText}, Anda WAJIB menyisipkan produk target secara halus dan bertahap (Soft-Selling Organik).
- Nama Produk: "${productName}"
- Unique Selling Point (USP): "${productUsp}" (JANGKAR UTAMA MANFAAT RESMI PRODUK)
- Bentuk Kemasan Fisik: "${productPackagingType}" (Apakah di dalam kemasan: ${productIsInPackaging})
- Referensi Visual T2I (Start Frame): "${productT2iRef}"
- Referensi Gerakan I2V: "${productI2vRef}"${getPackagingInstruction(productData)}

${buildProductTruthContractSection(productData, pillarBridgePlan)}${campaignData?.vo_content_contract === 'on' ? `\n${buildVoProductFactsSeparationSection(productData, campaignData.target_language || campaignData.targetLanguage || 'id-ID')}\n` : ''}
PENTING (MANDAT GEOMETRI PRODUK KETAT):
Untuk klip target produk (${pillarRangeLabel}), Anda WAJIB menyesuaikan bentuk wadah/kemasan produk pada [Product Geometry] dan [Material Physics] di dalam "t2i_prompts" sesuai dengan "Bentuk Kemasan Fisik" di atas. Jangan berhalusinasi atau mengubah tipe wadah (misalnya jika bentuk kemasan adalah "Jar Plastik" / "plastic jar", maka tulis "cylindrical jar" atau "plastic jar", DILARANG menulis "pouch", "sachet", atau wadah lain yang tidak sesuai).

🚨 ISOLASI PEMBAHASAN PRODUK (PRODUCT PLACEMENT ISOLATION MANDATE):
- HANYA PADA KLIP SEGMEN PRODUK (${pillarRangeLabel}):
  * Naskah Voiceover (narration) WAJIB membahas produk "${productName}" dan manfaatnya secara organik sesuai peran segmen (Intro vs Recall).
  * Prompt visual ("t2i_prompts" dan "i2v_prompts") WAJIB secara eksplisit menggambarkan visual produk "${productName}" dengan bentuk kemasan "${productPackagingType}" sesuai data spesifikasi di atas.
- PADA KLIP DI LUAR SEGMEN TERSEBUT (ZONA PRE-BRIDGING, ZONA GAP/JEDA, dan ZONA POST):
  * Naskah Voiceover (narration) DILARANG KERAS menyebutkan nama produk, brand, bahan/komposisi spesifik produk (seperti madu mentah, fermentasi bawang tunggal, atau racikan formula produk), atau melakukan penjualan. Narasi harus 100% berfokus pada dinamika konteks situasi audiens atau fakta ilmiah netral.
  * Prompt visual ("t2i_prompts" dan "i2v_prompts") DILARANG KERAS menggambarkan produk target, kemasannya, atau menyertakan kata kunci bahan spesifik produk tersebut.

${multiZoneContract}

[ATURAN TRANSISI HALUS & ANTI-BROSUR]:
- Pada segmen INTRO (Klip ${bridgeAtClip}): terapkan THE STORY-WEAVING (ciptakan "Konteks Aktivitas" yang menghubungkan masalah sebelumnya dengan pemakaian produk secara natural) dan ANTI-BROSUR (parafrase USP menjadi bahasa percakapan sehari-hari).
- Pada segmen RECALL: dilarang memperkenalkan produk ulang dari awal ("kenalin ini..."), cukup hadirkan kembali produk sebagai pengingat ringan, bukti praktis, atau ajakan halus yang menyambung alur cerita.
` : `
========================================================================
🚨 ATURAN PENYISIPAN PRODUK ORGANIK (SANDWICH PLACEMENT MANDATE)
========================================================================
${bridgeRangeText}, Anda WAJIB menyisipkan produk target secara kasual dan singkat (Soft-Selling Organik).
- Nama Produk: "${productName}"
- Unique Selling Point (USP): "${productUsp}" (JANGKAR UTAMA MANFAAT RESMI PRODUK)
- Bentuk Kemasan Fisik: "${productPackagingType}" (Apakah di dalam kemasan: ${productIsInPackaging})
- Referensi Visual T2I (Start Frame): "${productT2iRef}"
- Referensi Gerakan I2V: "${productI2vRef}"${getPackagingInstruction(productData)}

${buildProductTruthContractSection(productData, bridgeAtClip, productEndClip)}${campaignData?.vo_content_contract === 'on' ? `\n${buildVoProductFactsSeparationSection(productData, campaignData.target_language || campaignData.targetLanguage || 'id-ID')}\n` : ''}
PENTING (MANDAT GEOMETRI PRODUK KETAT):
Untuk klip target produk (Klip ke-${bridgeAtClip} hingga ${productEndClip}), Anda WAJIB menyesuaikan bentuk wadah/kemasan produk pada [Product Geometry] dan [Material Physics] di dalam "t2i_prompts" sesuai dengan "Bentuk Kemasan Fisik" di atas. Jangan berhalusinasi atau mengubah tipe wadah (misalnya jika bentuk kemasan adalah "Jar Plastik" / "plastic jar", maka tulis "cylindrical jar" atau "plastic jar", DILARANG menulis "pouch", "sachet", atau wadah lain yang tidak sesuai).

${(() => {
  const hasOutsideProductRange = bridgeAtClip > 1 || productEndClip < targetClips;
  const outsideParts = [];
  if (bridgeAtClip > 1) outsideParts.push(`Klip sebelum ke-${bridgeAtClip}`);
  if (productEndClip < targetClips) outsideParts.push(`Klip sesudah ke-${productEndClip}`);
  const activeSpan = productEndClip > bridgeAtClip ? `KLIP KE-${bridgeAtClip} hingga ${productEndClip}` : `KLIP KE-${bridgeAtClip}`;
  return `🚨 ISOLASI PEMBAHASAN PRODUK (PRODUCT PLACEMENT ISOLATION MANDATE):
- ${hasOutsideProductRange ? 'HANYA ' : ''}PADA ${activeSpan}:
  * Naskah Voiceover (narration) WAJIB membahas produk "${productName}" dan manfaatnya secara organik.
  * Prompt visual ("t2i_prompts" dan "i2v_prompts") WAJIB secara eksplisit menggambarkan visual produk "${productName}" dengan bentuk kemasan "${productPackagingType}" sesuai data spesifikasi di atas.${hasOutsideProductRange ? `
- PADA KLIP DI LUAR RENTANG TERSEBUT (${outsideParts.join(' atau ')}):
  * Naskah Voiceover (narration) DILARANG KERAS menyebutkan nama produk, brand, bahan/komposisi spesifik produk (seperti madu mentah, fermentasi bawang tunggal, atau racikan formula produk), atau melakukan penjualan. Narasi harus 100% berfokus pada dinamika konteks situasi audiens atau fakta ilmiah netral.
  * Prompt visual ("t2i_prompts" dan "i2v_prompts") DILARANG KERAS menggambarkan produk target, kemasannya, atau menyertakan kata kunci bahan spesifik produk tersebut (fokus 100% pada cerita pilar organik atau fenomena kinetika objek murni).` : ''}`;
})()}

${bridgeAtClip === 1 ? `[ZONA 1: INSTANT SHOWCASE / DIRECT REVEAL] (Klip ke-1)
- Produk target "${productName}" langsung ditampilkan sejak detik pertama (unboxing, try-on, atau visual reveal yang memikat).
- Ciptakan hook visual & narasi singkat yang langsung mengangkat keunikan produk tanpa bertele-tele.
- ATURAN ANTI-BROSUR: Parafrasekan USP ("${productUsp}") menjadi bahasa percakapan alami sehari-hari.
- Gaya Bahasa: Gunakan gaya "${campaignData.promotion_style || 'Softselling'}".

ATURAN VISUAL KLIP 1:
- Fokus visual langsung menampilkan produk target secara jernih dan estetik.${conversionZoneText}` : `[ZONA 2: THE ORGANIC COMPANION / PIVOT POINT] (Klip ke-${bridgeAtClip})
- Ini adalah titik transisi yang WAJIB terasa sangat masuk akal dan mengalir (smooth).
- ATURAN THE STORY-WEAVING (MANDATORY): Jangan langsung meneriakkan fitur/USP produk. Anda WAJIB menciptakan "Konteks Aktivitas" yang menghubungkan masalah di Klip 1 dengan penggunaan produk di Klip ke-${bridgeAtClip}.
- ATURAN ANTI-BROSUR: Anda DILARANG KERAS menyalin mentah-mentah USP dari data e-commerce. Jika USP kaku (misal: "Bahan kokoh kaca borosilikat, 5 in 1"), Anda WAJIB memparafrasenya menjadi bahasa percakapan sehari-hari yang menyatu dengan aktivitas.
- Logika Transisi: [Aktivitas Solusi] -> [Aktivitas dilakukan pakai Produk Target] -> [Parafrase USP menjadi Manfaat Kasual].
- CONTOH BENAR: (Masalah: Susah BAB. Produk: Teko Kaca 5 in 1) -> "Biar pencernaan tetap lancar, menyeduh air lemon hangat setiap pagi bisa jadi kebiasaan baik. Supaya proses menyeduh aman untuk sekeluarga, [Nama Teko] ini hadir dengan kapasitas besar dan kaca tahan panas."
- CONTOH SALAH (DILARANG): "Susah BAB? Makanya aku pakai [Nama Teko] ini. Kokoh, awet, desain cantik, hemat lagi dapat 5 in 1!" (Terlalu hard-sell, kaku, dan cerita terputus).

ATURAN NASKAH KLIP ${bridgeAtClip}:
- Sebutkan produk sebagai pelengkap aktivitas/rutinitas pilar menggunakan ATURAN JEMBATAN AKTIVITAS di atas. Dilarang hardsell kasar.
- Gaya Bahasa: Gunakan gaya "${campaignData.promotion_style || 'Softselling'}".

ATURAN VISUAL KLIP ${bridgeAtClip}:
- Fokus visual harus tertuju pada produk target.${conversionZoneText}`}

${sandwichReturnText}
========================================================================
`;
  }

  const isSoloGarlicContext = detectSoloGarlicContext(productData, campaignData);
  const soloGarlicNeg = isSoloGarlicContext ? ', chalky white raw garlic, fresh white garlic, hard crispy garlic, multi-clove garlic bulb, segmented garlic head, clustered garlic cloves, traditional culinary multi-segment garlic, divided cloves' : '';

  const visualStyleStr = String(campaignData.visual_style || 'Cinematic').toLowerCase();
  const isAnimationOr3d = visualStyleStr.includes('anime') || visualStyleStr.includes('cartoon') || visualStyleStr.includes('claymation') || visualStyleStr.includes('3d');
  // Suppress anti-cartoon negatives when content_world is cartoon_universe, stylized 3D character VI, or brand has 3D simulation capability
  const dynamicStyleNeg = (isAnimationOr3d || isStylizedCharacter || has3dSimulation) ? '' : ', CGI look, plastic skin, anime, cartoon';
  const customNegativePrompt = isEnvironmentOnly
    ? ` NEGATIVE PROMPT: human, person, people, hands, fingers, arm, forearm, body parts, face, portrait, silhouette, reflection of person, clothing, sleeves, mannequin, text overlay, watermark${soloGarlicNeg}.`
    : isStylizedCharacter
      ? ` NEGATIVE PROMPT: human characters, human hands, human face, character morphing, extra limbs, wardrobe drift, style drift, text overlay, watermark, photorealistic rendering${soloGarlicNeg}, (Constraint: ANIMATE EXISTING LIMBS ONLY).`
      : ` NEGATIVE PROMPT: text, subtitles, watermark, typography, facial features, head portrait, upper body, distorted face in background, extra limbs, third arm, floating thumb, morphing body parts, giant bottle, distorted scale${dynamicStyleNeg}${soloGarlicNeg}, (Constraint: ANIMATE EXISTING LIMBS ONLY).`;

  const visualModeInstructions = visualMode === 'hybrid_lock'
    ? `## ATURAN KHUSUS VISUAL MODE: HYBRID LOCK (DOUBLE-PASS)
Karena kampanye ini dikonfigurasi dalam mode "hybrid_lock", maka seluruh klip (Klip 1 hingga Klip ${targetClips}) wajib menggunakan model Double-Pass (T2I + I2V) demi konsistensi detail visual yang sangat tinggi. Oleh karena itu:
1. Isi array "t2i_prompts" (visual start frame statis dalam Bahasa Inggris) untuk SETIAP klip dari Klip 1 hingga Klip ${targetClips}.
2. Isi array "i2v_prompts" (visual camera motion/movement dalam Bahasa Inggris) untuk SETIAP klip dari Klip 1 hingga Klip ${targetClips}.
3. Anda DILARANG mengisi array "t2v_prompts" untuk klip manapun (kosongkan key tersebut). Anda DILARANG KERAS menghasilkan key "t2v_prompts" di dalam JSON output.
`
    : `## ATURAN KHUSUS VISUAL MODE: PURE T2V
Karena kampanye ini dikonfigurasi dalam mode "pure_t2v", maka seluruh klip (Klip 1 hingga ${targetClips}) wajib menggunakan Text-to-Video. Oleh karena itu, isi array "t2v_prompts" untuk seluruh klip tersebut. Anda TIDAK perlu mengisi array "t2i_prompts" dan "i2v_prompts". Anda DILARANG KERAS menghasilkan key "t2i_prompts" atau "i2v_prompts" di dalam JSON output.`;

  let dynamicPromptFields = '';
  let dynamicImportantRules = '';

  const opcPacingSample = getMicroPacingTemplate(clipDuration, isAudioSegmentEnabled, { actionPlaceholder: '[Move]', hasTransitionLock: true });
  const bridgeExampleTargets = (hasMultiSegmentPillarBridge && isBridgingActive)
    ? pillarBridgePlan.segments.map((seg, idx) => ({ clip: seg.start, role: idx === 0 ? 'intro' : 'recall' }))
    : [{ clip: bridgeAtClip, role: 'intro' }];
  const renderBridgeExamples = (buildEntry) => bridgeExampleTargets
    .map((target, idx) => buildEntry(target.clip, target.role, idx))
    .join(',\n');

  if (visualMode === 'hybrid_lock') {
    if (isInvestigativeFaceless) {
      const revealClip = Math.max(2, targetClips - 1);
      const ritualClip = targetClips;
      dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Macro investigative documentary, 100mm macro f/2.5 lens, shallow depth of field, chiaroscuro lighting). [LAYER 2: EVIDENCE TRUTH & ARCHIVE] (Presence Truth: Strictly 100% Pure Isolated Object & Documents Only — ABSOLUTELY ZERO HANDS, NO ARMS, NO FINGERS, ZERO HUMAN PRESENCE), (Evidence Anchor: [Confidential manila dossier folder, stamped case files, brass magnifying glass, or taut red string pinboard]), ${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}. [LAYER 3: SCENE & LIGHT] (Environment: ${investigativeEnvPrompt}), (Lighting: ${investigativeLightPrompt}). [LAYER 4: FORENSIC TEXTURE] (Texture: aged paper fiber texture, red ink stamp, brass patina)."
    }${productData ? `,
    {
      "clip": ${revealClip},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Cinematic macro product portrait, shallow depth of field, 8K resolution). [LAYER 2: PRIMARY EVIDENCE & PRODUCT TRUTH] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Product Truth: [Authentic GarliBee jar centerpiece, hexagonal amber glass, golden raw honey and black fermented garlic cloves inside]), (Evidence Context: Placed authoritatively in center of investigative dossiers as the missing link evidence). [LAYER 3: SCENE & LIGHT] (Environment: ${investigativeEnvPrompt}), (Lighting: directional 3200K warm beam with soft chiaroscuro falloff)."
    },
    {
      "clip": ${ritualClip},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Macro cinematic POV, shallow depth of field, 8K documentary). [LAYER 2: RESOLUTION & DAILY RITUAL] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Biometric Anchor: [POV delicate hand with charcoal wool investigator sleeve, wrist covered]), (Tactile Craft: Elegantly lifting antique brass spoon with thick dark fermented garlic extract dripping slowly beside the authentic GarliBee jar). [LAYER 3: SCENE & LIGHT] (Environment: ${investigativeEnvPrompt}), (Lighting: warm ambient 3000K glow with golden specular reflections)."
    }` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: investigative_faceless), (Finish: 35mm documentary film grain). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }${productData ? `,
    {
      "clip": ${revealClip},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Filename]), (Consistency: MAX). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    },
    {
      "clip": ${ritualClip},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Filename]), (Consistency: MAX). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }` : ''}
  ],`;
    } else if (isMetaphoricFaceless) {
      const metaDetail = detectedMetaphor || {
        archetype_label: 'Sacred Hydro & Equilibrium',
        label: 'Metafora Visual Objek Makro Sinematik',
        hook_metaphor: 'A high-contrast cinematic macro shot of natural physics interaction representing internal bodily health, strictly faceless and object-focused.',
        environment: 'Honed white limestone minimalist surface, soft natural diffused daylight, macro 85mm lens.'
      };
      const exEnv = (hasPolicyOverride && metaPolicy.environmentPolicy === 'metaphor_driven' && metaPolicy.sceneEnvironment)
        ? metaPolicy.sceneEnvironment
        : metaDetail.environment;
      const exPreLight = (hasPolicyOverride && metaPolicy.lightingArc?.from)
        ? metaPolicy.lightingArc.from
        : 'dramatic chiaroscuro with warm golden rim light';
      const exBridgeLight = (hasPolicyOverride && metaPolicy.lightingArc)
        ? `smooth transition from ${metaPolicy.lightingArc.from} toward ${metaPolicy.lightingArc.to}`
        : 'directional 3500K warm organic beam';
      const exBridgeAnchor = (hasPolicyOverride && metaPolicy.handsPolicy === 'modest_hands_active')
        ? `(Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText})`
        : `(Biometric Anchor: [POV delicate hands in modest soft linen])`;
      const exFormSpec = resolveProductForm(productData);
      const exReactionText = metaDetail.kit?.beats?.reaction
        ? renderReactionBeat(metaDetail.kit.beats.reaction, exFormSpec)
        : 'Product active substance interacting directly inside the metaphor world';
      const exClip1Presence = hasPolicyOverride
        ? `${presenceTruthTuple(metaPolicy, 'clip1', { hasOverride: true })}, ${cleanSceneTuple(metaPolicy)}`
        : `${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}`;
      const exClip1Angle = (hasPolicyOverride && videoVariety) ? `${videoVariety.cameraAnglePrompt}, ` : '';
      const exHeroPrompt = (hasPolicyOverride && metaPolicy.productEntry === 'inside_metaphor' && productData && targetClips > bridgeAtClip)
        ? `,
    {
      "clip": ${targetClips},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (${exClip1Angle}Clean tabletop medium macro portrait, shallow depth of field, 8K resolution). [LAYER 2: HERO PRODUCT FINALE] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Product Truth: [Exact authentic packaging geometry and interior contents of the product]), (Clean World Result: ${metaDetail.kit?.beats?.result || 'spotless clean metaphor object in bright daylight'}), ${exBridgeAnchor}. [LAYER 3: SCENE & LIGHT] (Environment: ${exEnv}), (Lighting: ${metaPolicy.lightingArc?.to || exBridgeLight})."
    }`
        : '';

      dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (${exClip1Angle}Unattended macro still-life closeup, 85mm f/1.8 lens, shallow depth of field, 8K object photography). [LAYER 2: OBJECT TRUTH & METAPHOR] ${exClip1Presence}, (Object Anchor: ${exactVisualAction ? `${sanitizedVisualAction}` : '[Deskripsi detail objek fisik makro unik yang berinteraksi secara kinetik mandiri sesuai visual_action_guideline video ini, maks 1 aksi & <=3 objek]'}). [LAYER 3: SCENE & LIGHT] (Environment: ${exEnv}), (Lighting: ${exPreLight}). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: suspended in dynamic macro stillness)."
    }${productData ? `,
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (${exClip1Angle}Extreme macro product portrait, shallow depth of field, 8K resolution). [LAYER 2: PRODUCT TRUTH & ACTIVE REACTION] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Product Truth: [High fidelity raw packaging geometry and amber glossy texture of the product]), (Tactile Craft: ${hasPolicyOverride && metaPolicy.productEntry === 'inside_metaphor' ? `${exReactionText} (${exFormSpec.bridgingAction})` : 'Faceless modest hands interacting with pure natural textures'}), ${exBridgeAnchor}${role === 'recall' ? ', (Recall Moment: organic product revisit supporting closing insight)' : ''}. [LAYER 3: SCENE & LIGHT] (Environment: ${exEnv}), (Lighting: ${exBridgeLight})."
    }`)}${exHeroPrompt}` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: object_metaphor_cinematic), (Finish: photorealistic physical dynamic). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }${productData ? `,
${renderBridgeExamples((clipNum) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Filename]), (Consistency: MAX). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }`)}` : ''}
  ],`;
    } else if (isSchemaV2VisualIdentity) {
      if (isEnvironmentOnly) {
        dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Interior showcase framing, 24mm/35mm wide-angle natural lens, clean architectural lines, natural daylight). [LAYER 2: SPACE & OBJECT TRUTH] (Presence Truth: Zero Humans — strictly no people, no hands, no silhouette, no human clothing), (Space & Material Anchor: ${targetEnvText || 'Serene lived-in modern home interior with warm wood & woven textures'}), ${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}. [LAYER 3: SCENE & LIGHT] (Environment: ${targetEnvText || 'Warm serene living interior'}), (Lighting: ${targetLightingText})."
    }${productData ? `,
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Editorial still-life close-up, 50mm f/2.0, soft natural depth of field). [LAYER 2: SPACE & PRODUCT TRUTH] (Presence Truth: Zero Humans — no hands holding the product), ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Product Truth: [Precise packaging geometry and material physics placed naturally in the space])${role === 'recall' ? ', (Recall Moment: serene interior payoff highlighting product in space)' : ''}. [LAYER 3: SCENE & LIGHT] (Environment: ${targetEnvText || 'Warm curated interior'}), (Lighting: ${targetLightingText})."
    }`)}` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Presence Truth: Zero Humans — gentle camera push-in & atmospheric light shift only). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }
  ],`;
      } else if (isStylizedCharacter) {
        dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Stylized 3D Pixar-inspired animated film medium close-up, 35mm lens, shallow depth of field, expressive cinematic rim light). [LAYER 2: CHARACTERS & ACTION] (Characters: Two expressive anthropomorphic 3D characters interacting mid-conversation with large expressive eyes, lively facial expressions, and animated mouths — NO photorealistic humans, NO disembodied human hands), (Style Finish: Pixar-style 3D animation, soft matte clay-smooth shading), ${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}. [LAYER 3: SCENE & LIGHT] (Environment: ${targetEnvText || 'cozy stylized 3D Indonesian home interior'}), (Lighting: ${targetLightingText})."
    }${productData ? `,
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Stylized 3D Pixar-inspired animated film medium shot, 35mm f/2.0). [LAYER 2: CHARACTERS & PRODUCT] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Characters: Expressive anthropomorphic 3D character(s) presenting and interacting with the product naturally), (Product Truth: [Precise packaging geometry and material physics of the product])${role === 'recall' ? ', (Recall Moment: organic product revisit supporting closing insight)' : ''}. [LAYER 3: SCENE & LIGHT] (Environment: ${targetEnvText || 'cozy stylized 3D Indonesian home interior'}), (Lighting: ${targetLightingText})."
    }`)}` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: ${vsoData?.visual_language?.primary_style || vsoData?.style?.preset_key || 'stylized_3d_character'}), (Finish: Stylized 3D Pixar-inspired animated film with expressive character lip-sync and gestures). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }
  ],`;
      } else if (isSceneDirectorActive && sceneBrief) {
        const allocated3d = sceneDirectorBeatPlan?.allocations?.find(a => a.visualMode === '3d_bio_cellular');
        const sdEnv = sceneBrief.location_en || 'clean everyday Indonesian home tabletop';
        const sdLight = sceneBrief.lighting_mood || targetLightingText;
        const sdProps = (sceneBrief.situational_props || []).slice(0, 2).join(', ') || 'everyday situational props';
        const clip3dBlockT2i = (has3dSimulation && allocated3d) ? `,
    {
      "clip": ${allocated3d.clipIndex},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Extreme macro cellular cross-section framing, shallow depth of field, 8K scientific visualization). [LAYER 2: 3D BIO-CELLULAR MECHANISM] (Subject: 3D CGI scientific visualization explaining core mechanism), (Pathology/Action: clear calm micro-level insight matching narration), (Geometric Truth: strictly no product shown). [LAYER 3: SCENE & LIGHT] (Environment: Dark charcoal 3D biological simulation space with gentle subtle highlights), (Lighting: Directional balanced biological rim light)."
    }` : '';
        const clip3dBlockI2v = (has3dSimulation && allocated3d) ? `,
    {
      "clip": ${allocated3d.clipIndex},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: 3d_bio_cellular), (Finish: 3D biological CGI simulation). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }` : '';
        const sdHookMode = sceneDirectorBeatPlan?.allocations?.[0]?.visualMode || primaryStyleEarly || 'cinematic_realistic';
        dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Macro closeup, 50mm lens, shallow depth of field, 8K ${sdHookMode}). [LAYER 2: SITUATION & POV ACTION] (Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), (Action & Situation: Authentic POV hands interacting with ${sdProps} matching the Scene Director hook beat), ${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}. [LAYER 3: SCENE & LIGHT] (Environment: ${sdEnv}), (Lighting: ${sdLight})."
    }${clip3dBlockT2i}${productData ? `,
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Cinematic medium close-up, 50mm f/1.8, shallow depth of field, 8K resolution). [LAYER 2: PRODUCT TRUTH & CRAFT ACTION] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), (Product Truth: [Precise packaging geometry and material physics of the product]), (Action & Craft: Authentic POV hands using the product naturally within ${sdProps})${role === 'recall' ? ', (Recall Moment: organic product revisit supporting closing insight)' : ''}. [LAYER 3: SCENE & LIGHT] (Environment: ${sdEnv}), (Lighting: ${sdLight})."
    }`)}` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: ${sdHookMode}), (Finish: ${vsoData.structured?.rendering?.finish || 'soft matte'}). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }${clip3dBlockI2v}
  ],`;
      } else if (has3dSimulation) {
        dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Macro closeup, shallow depth of field, 8K culinary cinematography). [LAYER 2: CRAFT & WORKSPACE TRUTH] (Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), (Action & Craft: Faceless delicate hands carefully manipulating fresh organic botanicals and raw ingredients on artisanal tabletop workstation), (Texture: rough black slate stone, natural dew droplets), ${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}. [LAYER 3: SCENE & LIGHT] (Environment: artisanal studio workspace), (Lighting: ${targetLightingText})."
    },
    {
      "clip": 3,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Extreme macro cellular cross-section framing, shallow depth of field, 8K scientific visualization). [LAYER 2: 3D BIO-CELLULAR & ANATOMICAL TRUTH] (Subject: 3D CGI simulation of organ soft tissue), (Pathology/Action: active cellular nutrient absorption and healing pulse), (Texture: 3D cellular translucency with organic depth), (Geometric Truth: strictly no product shown). [LAYER 3: SCENE & LIGHT] (Environment: Scientific 3D simulation void, dark charcoal background with bioluminescent organic glow), (Lighting: Directional volumetric biological rim lighting, 3500K warm accents)."
    }${productData ? `,
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Cinematic macro product shot, shallow depth of field, 8K resolution). [LAYER 2: PRODUCT TRUTH & CRAFT ACTION] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), (Product Truth: [Precise packaging geometry and material physics of the product]), (Action & Craft: Delicate hands interacting with the product)${role === 'recall' ? ', (Recall Moment: organic product revisit supporting closing insight)' : ''}. [LAYER 3: SCENE & LIGHT] (Environment: artisanal studio workspace), (Lighting: ${targetLightingText})."
    }`)}` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: culinary_cinematic), (Finish: soft matte). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    },
    {
      "clip": 3,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: 3d_bio_cellular), (Finish: 3D biological CGI simulation). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }
  ],`;
      } else {
        dynamicPromptFields = `  "t2i_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [STYLE: ${vsoData.visual_language?.primary_style || 'modern_editorial'}] [TEXTURE: ${Array.isArray(vsoData.structured?.rendering?.textures) ? vsoData.structured.rendering.textures.join(', ') : 'printed_paper_grain, matte_editorial_ink'}] [LAYER 1: SCENE & METAPHOR] (Metaphor Object: floating hourglass above glowing transit railway), (Environment: abstract commuter train carriage, muted amber tone). [LAYER 2: SUBJECT & COMPOSITION] (Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), (Composition: dynamic low-angle tracking shot), ${productData ? '(Geometric Truth: strictly no product shown in opening hook)' : '(Geometric Truth: strictly no product shown)'}. [LAYER 3: LIGHT & SHADOW] (Lighting: ${targetLightingText})."
    }${productData ? `,
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Shot on 50mm, f/1.8). [LAYER 2: SUBJECT & VISUAL TRUTH] ${opcRefFilenameTag ? `(Product Reference File: '${opcRefFilename}', exact high-fidelity visual design match), ` : ''}(Biometric Anchor: ${targetAnchorText}), (Wardrobe: ${targetWardrobeText}), (Product Truth: [Precise packaging geometry and material physics of the product])${role === 'recall' ? ', (Recall Moment: organic product revisit supporting closing insight)' : ''}. [LAYER 3: SCENE & LIGHT] (Environment: curated tabletop), (Lighting: ${targetLightingText})."
    }`)}` : ''}
  ],
  "i2v_prompts": [
    {
      "clip": 1,
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & STYLE LOCK] (Start Frame: [Filename]), (Visual Mode: symbolic_surrealism), (Finish: matte editorial ink). [LAYER 2: MICRO-PACING & KINETICS] ${opcPacingSample}${i2vSfxTemplate}"
    }
  ],`;
      }
    } else {
      dynamicPromptFields = `  "t2i_prompts": [
${renderBridgeExamples((clipNum, role) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: OPTICS] (Shot on [Camera], [Lens]), (Texture: [Film Physics]). [LAYER 2: SUBJECT & VISUAL TRUTH] (Anchor: [Subject Anchor]), (Wardrobe: [Wardrobe Lock]), (Product Truth: [Product Geometry] made of [Material Physics])${role === 'recall' ? ', (Recall Moment: organic product revisit supporting closing insight)' : ''}${opcRefFilenameTag}. [LAYER 3: SCENE & LIGHT] (Environment: [Scene Lock]), (Lighting: [Lighting Mood]). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: Subject is poised to [Action Verb]), (Micro-Expression: [Key Emotion])."
    }`)}
  ],
  "i2v_prompts": [
${renderBridgeExamples((clipNum) => `    {
      "clip": ${clipNum},
      "prompt": "(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Filename]), (Consistency: MAX). (Geometric Truth: [MANDATE 50 - Shape & Material Extraction]). [LAYER 2: MICRO-PACING & ACTION (MANDATE 49)] ${opcPacingSample}${i2vSfxTemplate}"
    }`)}
  ],`;
    }
    dynamicImportantRules = `2. ALL visual prompts (i2v_prompts and t2i_prompts) MUST be written ENTIRELY in English. Naskah voiceover and caption/social metadata in ${targetLanguageLabel}.
3. COMPLETENESS MANDATE: Arrays "t2i_prompts" AND "i2v_prompts" MUST each contain EXACTLY ${targetClips} entries covering every sequential clip ("clip": 1 through "clip": ${targetClips}) with NO skipped clip numbers (e.g., never omit clip 2).
4. I2V/T2I prompts MUST be a single plain text paragraph — copy-paste ready.
5. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON.
6. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam i2v_prompts atau t2i_prompts pada LAYER 3 atau seksi manapun. ${isWithoutSfx ? 'Jangan menyertakan efek suara (SFX) apa pun.' : 'Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: "SFX: swoosh, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", "BGM", atau musik latar instrumental apa pun.'}${isWithoutSfx ? `\n7. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode "Without SFX" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (t2i_prompts atau i2v_prompts). Jangan menuliskan kata "SFX:" atau efek suara apa pun.` : ''}
7. CRITICAL: Seluruh prompt visual (t2i_prompts & i2v_prompts) WAJIB BEBAS dari tag 'NEGATIVE PROMPT' dan tidak boleh mengandung instruksi negatif apa pun. Deskripsikan murni visual positif yang ingin ditampilkan saja.`;
  } else {
    dynamicPromptFields = `  "t2v_prompts": [
    {
      "clip": 1,
      "scenes_covered": "1",
      "duration": "${clipDuration}s",
      "prompt": "${isEnvironmentOnly
        ? `(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 0: SPACE & OBJECT TRUTH] (Presence Truth: Zero Humans — strictly no people, no hands, no silhouette), (Geometric Truth: [Shape & Material Extraction]), (Space & Object Composition: [Curated interior elements & textures]). [LAYER 1: SCENE & OPTICS] (Location: ${isSceneDirectorActive && sceneBrief ? sceneBrief.location_en : (targetEnvText || '[Curated interior environment]')}), (Lens: [Camera Spec]), (Camera Move: [Slow push-in / smooth pan]), (Lighting: ${isSceneDirectorActive && sceneBrief ? sceneBrief.lighting_mood : targetLightingText}). [LAYER 2: MICRO-PACING & ACTION] ${opcPacingSample}${t2vSfxTemplate}`
        : `(VERTICAL 9:16) --ar ${campaignData.aspect_ratio || '9:16'} --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Geometric Truth: [MANDATE 50 - Shape & Material Extraction]), (Biometric Anchor: [MANDATE 29 - 3-Point Character Lock]), (Wardrobe: [Wardrobe Lock]). [LAYER 1: SCENE & OPTICS] (Location: ${isSceneDirectorActive && sceneBrief ? sceneBrief.location_en : '[MANDATE 33 - Verbatim Scene Lock]'}), (Lens: [Camera Spec]), (Camera Move: [Insert Kinetic Logic]), (Lighting: ${isSceneDirectorActive && sceneBrief ? sceneBrief.lighting_mood : '[Lighting Mood]'}). [LAYER 2: MICRO-PACING & ACTION (MANDATE 49)] ${opcPacingSample}${t2vSfxTemplate}`}"
    }
  ],`;
    dynamicImportantRules = `2. ALL visual prompts (t2v_prompts) MUST be written ENTIRELY in English. Naskah voiceover and caption/social metadata in ${targetLanguageLabel}.
3. COMPLETENESS MANDATE: Array "t2v_prompts" MUST contain EXACTLY ${targetClips} entries covering every sequential clip ("clip": 1 through "clip": ${targetClips}) with NO skipped clip numbers (e.g., never omit clip 2).
4. T2V prompts MUST be a single plain text paragraph — copy-paste ready.
5. CRITICAL: Semua nilai string HARUS valid JSON. Jangan gunakan *unescaped double quotes* (") atau karakter *newline* aktual di dalam *string value* yang dapat merusak struktur JSON.
6. CRITICAL: DILARANG KERAS menyertakan AUDIO SCRIPT atau naskah/narasi voiceover/spoken words di dalam t2v_prompts pada LAYER 3 atau seksi manapun. ${isWithoutSfx ? 'Jangan menyertakan efek suara (SFX) apa pun.' : 'Prompt visual hanya boleh berisi visual action dan deskripsi efek suara/SFX fisik saja (seperti: "SFX: swoosh, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", "BGM", atau musik latar instrumental apa pun.'}${isWithoutSfx ? `\n7. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode "Without SFX" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (t2v_prompts). Jangan menuliskan kata "SFX:" atau efek suara apa pun.` : ''}
7. CRITICAL: T2V prompt WAJIB BEBAS dari tag 'NEGATIVE PROMPT' dan tidak boleh mengandung instruksi negatif apa pun. Deskripsikan murni visual positif yang ingin ditampilkan saja.`;
  }

  const languageMandateVisualList = visualMode === 'hybrid_lock' ? '"i2v_prompts", "t2i_prompts"' : '"t2v_prompts"';
  const storytellingRule5 = visualMode === 'hybrid_lock'
    ? `5. Semua prompt visual (i2v_prompts dan t2i_prompts) WAJIB ditulis SEPENUHNYA dalam Bahasa Inggris. Naskah voiceover dan caption/social metadata dalam ${targetLanguageLabel}.`
    : `5. Semua prompt visual (t2v_prompts) WAJIB ditulis SEPENUHNYA dalam Bahasa Inggris. Naskah voiceover dan caption/social metadata dalam ${targetLanguageLabel}.`;

  const storytellingRule6 = isWithoutSfx
    ? `6. CRITICAL RULE: Kampanye ini dikonfigurasi dalam mode "Without SFX" (Tanpa SFX). Anda DILARANG KERAS menyertakan bagian atau segmen [LAYER 3: SFX] atau deskripsi efek suara (SFX) di dalam prompt visual (${visualMode === 'hybrid_lock' ? 't2i_prompts atau i2v_prompts' : 't2v_prompts'}). Jangan menuliskan kata "SFX:" atau efek suara apa pun.`
    : '';

  const storytellingRule7 = visualMode === 'hybrid_lock'
    ? `7. Anda DILARANG KERAS menghasilkan key "t2v_prompts" di dalam JSON output.`
    : `7. Anda DILARANG KERAS menghasilkan key "t2i_prompts" atau "i2v_prompts" di dalam JSON output.`;

  return {
    aiDirective,
    mandatoryOutroLine,
    targetLanguage,
    languageName,
    targetLanguageLabel,
    contentWorld,
    isCartoonUniverse,
    audioEngineMode,
    isNoVoMode,
    noVoAudioBed,
    onScreenTextMode,
    isEnvironmentOnly,
    isStylizedCharacter,
    isSchemaV2VisualIdentity,
    campaignKind,
    isInvestigativeFaceless,
    isMetaphoricFaceless,
    detectedMetaphorEarly,
    strategicPlanningSection,
    pillarBridgePlan,
    targetClips,
    bridgeAtClip,
    bridgeDurationClips,
    productEndClip,
    hasMultiSegmentPillarBridge,
    pillarRangeLabel,
    kbCombined,
    visualMode,
    isWithoutSfx,
    isAudioSegmentEnabled,
    clipDuration,
    audioSegmentMandate,
    brandContextSection,
    sceneDirectorSection,
    sceneBrief,
    isSceneDirectorActive,
    vsoSection,
    cartoonStoryDirective,
    isBridgingActive,
    productInstruction,
    visualModeInstructions,
    dynamicPromptFields,
    dynamicImportantRules,
    languageMandateVisualList,
    storytellingRule5,
    storytellingRule6,
    storytellingRule7,
    faceVisibility,
    exactCustomHook,
    sanitizedHook,
    exactVisualAction,
    sanitizedVisualAction,
    sanitizedPreBridgeHint: sanitizedPreBridgeHintEscaped,
    safeSceneBridgeHint,
    customNegativePrompt,
    topicComplianceSection,
    brandHashtag
  };
}

export function buildVoContentContractSection({ campaignData = {}, contentPayload = null, targetClips = 4 } = {}) {
  const targetLang = campaignData?.target_language || 'id-ID';
  const lang = resolveVoLanguage(targetLang);
  const vagueList = getVagueWordsForLanguage(targetLang);
  const markers = getTransitionMarkersForLanguage(targetLang);
  const searchIntent = contentPayload?.search_intent || campaignData?.content_pillar || '-';
  const searchAnswer = contentPayload?.search_answer || '';
  const takeaways = Array.isArray(contentPayload?.takeaways) ? contentPayload.takeaways.slice(0, 3) : [];
  const needsData = Array.isArray(contentPayload?.needs_data) ? contentPayload.needs_data : [];
  const clipPlan = Array.isArray(contentPayload?.clip_plan) && contentPayload.clip_plan.length > 0
    ? contentPayload.clip_plan
    : buildClipPlanForTargetClips(targetClips, takeaways.length || 3);

  const takeawaysBlock = takeaways.length > 0
    ? takeaways.map((t, i) => `  ${i + 1}. ${t.point} — ${lang === 'en' ? 'anchor' : 'pegangan'}: ${t.anchor}${t.anchor_claim_flagged?.length ? ` [HINDARI KLAIM MEDIS: ${t.anchor_claim_flagged.join(', ')}]` : ''}`).join('\n')
    : (lang === 'en'
      ? '  (Compose 2-3 concrete, actionable takeaways with measurable/observable anchors — never filler vibe statements.)'
      : '  (Susun 2-3 poin tindakan nyata dengan pegangan konkret berupa angka/kriteria/lokasi/kesalahan umum — dilarang mengisi klip dengan suasana abstrak.)');

  const clipPlanBlock = clipPlan && clipPlan.length > 0
    ? `\nRencana alokasi ${targetClips} klip (WAJIB diikuti):\n${clipPlan.map(c => `  - Klip ${c.clip} (${c.role}): ${c.instruction}`).join('\n')}\n`
    : '';

  const needsDataBlock = needsData.length > 0
    ? `\nData belum tersedia (${needsData.join(', ')}): DILARANG mengarang angka pengganti; gunakan kriteria kualitatif atau contoh nyata.\n`
    : '';

  if (lang === 'en') {
    return `\n## 🎯 VO CONTENT CONTRACT (HIGHEST PRIORITY — overrides generic narrative/flow rules below)
Viewer question (search_intent): "${searchIntent}"
Direct answer (search_answer): "${searchAnswer || '(answer directly in <=20 words in clip 2)'}"
Takeaways (in order):
${takeawaysBlock}
${clipPlanBlock}${needsDataBlock}
Voiceover script rules:
1. Clip 1 = locked hook verbatim (+ optional short problem line). Clip 2 = direct answer (search_answer) + takeaway 1. Middle clips = takeaways in order with their FULL anchor preserved intact (never generalize a concrete anchor). Clip ${targetClips} = 1-sentence core takeaway recap + specific grounded CTA (never generic "run, don't walk" hype).
2. If middle clips outnumber takeaways, split a takeaway across 2 clips: clip A = what to do; clip B = concrete example / how to verify / common mistake to avoid. ZERO filler atmosphere lines. Spoken conversational US English — natural friend explanation, NOT a stiff bullet-point reading. Connect clips via substance ("Right after that...", "To double-check...").
3. Transition markers (${markers.join(', ')}) at most 1 time across the ENTIRE script. Never start two consecutive clips with the same word.
4. Vague words (${vagueList.join(', ')}) are ONLY allowed when the same sentence holds a concrete anchor. Banned AI hype cliches: ${BANNED_AI_PHRASES_EN.join(', ')}.
5. NEVER fabricate numbers outside takeaways/DATA. No medical cure/disease claims (${VO_MEDICAL_CLAIM_TERMS.slice(0, 10).join(', ')}); discuss usage routine & daily habits instead.
6. Respect words-per-clip limit strictly.\n`;
  }

  return `\n## 🎯 KONTRAK ISI VO (PRIORITAS TERTINGGI — jika bertentangan dengan aturan alur/narrative mode di bawah, KONTRAK INI YANG BERLAKU)
Pertanyaan penonton: "${searchIntent}"
Jawaban langsung: "${searchAnswer || '(jawab lugas <=20 kata di Klip 2)'}"
Takeaways (urut):
${takeawaysBlock}
${clipPlanBlock}${needsDataBlock}
Aturan naskah voiceover:
1. Klip 1 = hook (jika hook dikunci, pakai persis) + boleh 1 kalimat pendek masalah. Klip 2 = jawaban langsung (search_answer) / takeaway 1. Klip berikutnya = takeaway berikutnya. Klip ${targetClips} = ringkas 1 poin terpenting dalam 1 kalimat + CTA spesifik yang nyambung dengan isi (hindari template klise "yuk coba sekarang").
   PEGANGAN (anchor) WAJIB diucapkan dengan isi yang sama — angka, nama titik, kriteria, atau contoh tidak boleh diringkas menjadi kata umum ("hitung luas atap, tambah 5–10% untuk sambungan" TIDAK boleh menjadi "hitung luas secara akurat").
2. Jika klip isi lebih banyak dari takeaways, satu takeaway boleh dibagi ke 2 klip: klip pertama = apa yang dilakukan, klip berikutnya = contoh nyata / cara mengecek hasilnya / kesalahan yang sering terjadi. DILARANG mengisi klip dengan suasana atau motivasi umum.
   Bahasa lisan alami seperti orang menjelaskan ke teman, bukan daftar poin yang dibacakan; sambungkan klip lewat isi ("setelah itu…", "cara ceknya…").
3. Kata transisi (${markers.join(', ')}) maksimal 1 kali di seluruh naskah. Dilarang dua klip berurutan diawali kata yang sama.
4. Kata samar (${vagueList.join(', ')}) hanya boleh jika kalimat yang sama memuat pegangan konkret. Dilarang kalimat suasana tanpa informasi (mis. "Hidup tenang tercipta saat…", "kualitas tidur kembali maksimal").
5. DILARANG menambah angka di luar takeaways. Jika takeaway bertanda butuh data, sampaikan tanpa angka.
6. Konten kesehatan/produk herbal: tanpa klaim medis (${VO_MEDICAL_CLAIM_TERMS.slice(0, 12).join(', ')}); bicarakan cara pakai & kebiasaan.
7. Tetap patuhi batas kata per klip.\n`;
}

export function buildOrganicPillarPrompt(kbTexts, campaignData, productData, brandProfile, vsoData) {
  const {
    aiDirective,
    mandatoryOutroLine,
    languageName,
    targetLanguageLabel,
    isCartoonUniverse,
    audioEngineMode,
    isNoVoMode,
    noVoAudioBed,
    onScreenTextMode,
    isEnvironmentOnly,
    isStylizedCharacter,
    isSchemaV2VisualIdentity,
    isInvestigativeFaceless,
    isMetaphoricFaceless,
    strategicPlanningSection,
    targetClips,
    bridgeAtClip,
    hasMultiSegmentPillarBridge,
    pillarRangeLabel,
    kbCombined,
    visualMode,
    isAudioSegmentEnabled,
    clipDuration,
    audioSegmentMandate,
    brandContextSection,
    sceneDirectorSection,
    sceneBrief,
    isSceneDirectorActive,
    vsoSection,
    cartoonStoryDirective,
    isBridgingActive,
    productInstruction,
    visualModeInstructions,
    dynamicPromptFields,
    dynamicImportantRules,
    languageMandateVisualList,
    storytellingRule5,
    storytellingRule6,
    storytellingRule7,
    faceVisibility,
    exactCustomHook,
    sanitizedHook,
    exactVisualAction,
    sanitizedVisualAction,
    sanitizedPreBridgeHint,
    safeSceneBridgeHint,
    topicComplianceSection,
    brandHashtag
  } = buildPillarSharedPromptContext(kbTexts, campaignData, productData, brandProfile, vsoData);
  const finishingPlanJson = buildFinishingPlanPromptJson(campaignData?.finishing_template || 'none', '  ');
  const voContractActive = campaignData?.vo_content_contract === 'on';
  const requiredProductHashtag = campaignData?._rowPayload?.product_hashtag
    || (Array.isArray(campaignData?._rowPayload?.required_hashtags) ? campaignData._rowPayload.required_hashtags[0] : null)
    || campaignData?.product_hashtag
    || null;
  const formattedProductHashtag = requiredProductHashtag
    ? (String(requiredProductHashtag).trim().startsWith('#') ? String(requiredProductHashtag).trim() : `#${String(requiredProductHashtag).trim()}`)
    : null;
  const contentPayload = voContractActive
    ? parseContentPayloadJson(campaignData?._rowPayload?.content_payload || campaignData?.content_payload)
    : null;
  const voContractSection = voContractActive
    ? buildVoContentContractSection({ campaignData, contentPayload, targetClips })
    : '';

  return `Kamu adalah "MAKNA v54.9" - ORGANIC PILLAR CAMPAIGN GENERATOR.
Tugasmu adalah membuat storyboard dan skrip voiceover sebanyak tepat ${targetClips} klip berdasarkan strategi pilar konten dari pengguna.

## KNOWLEDGE BASE(S) INJECTION
${kbCombined}

${brandContextSection}
${aiDirective ? `## AI DIRECTIVE / INTERNAL GUARDRAIL\n${aiDirective}\nCRITICAL: Directive ini hanya instruksi kontrol internal. DILARANG mengutip, menyalin, memparafrasekan, atau membacakannya di voiceover, CTA, caption, storyboard, dan prompt visual.\n` : ''}
${sceneDirectorSection}${vsoSection}
${cartoonStoryDirective}
${productInstruction}${topicComplianceSection}
${isNoVoMode ? buildNoVoVisualStorytellingBlock({ noVoAudioBed, onScreenTextMode, languageLabel: targetLanguageLabel }) + '\n' : ''}${(isAudioSegmentEnabled || isStylizedCharacter) ? `
========================================================================
🚨 MANDAT KEPATUHAN KONTEN & DIALOG KARAKTER (CHARACTER DIALOG SAFE MODE)
========================================================================
- Karakter animasi/maskot DIIZINKAN berbicara menggunakan sudut pandang orang pertama ("aku", "kamu", "kita") di dalam dialog antar karakter pada "voice_segments" agar percakapan terasa hidup dan alami.
- DILARANG membuat testimoni medis bohong, klaim menyembuhkan penyakit kronis, atau kata blocker ('detox', 'detoks', 'pelangsing', 'luntur lemak', 'tanpa efek samping').
========================================================================` : UNIVERSAL_ZERO_TESTIMONY_MANDATE}
${visualModeInstructions}

${strategicPlanningSection}${voContractSection}${isNoVoMode ? buildNoVoVisualStorytellingBlock({ noVoAudioBed, onScreenTextMode, languageLabel: targetLanguageLabel }) : ''}
## FONDASI KREATIF (CORE STRATEGY):
- Pilar Konten (Tema Utama): "${campaignData.content_pillar}"
- Naskah Hook (Klip 1): ${isNoVoMode ? '(Mode TANPA VO: kosongkan narration; ubah hook menjadi storytelling visual + on_screen_text)' : (exactCustomHook ? `"${sanitizedHook}" (WAJIB DIBACAKAN PERSIS DI VOICE OVER KLIP 1)` : (isInvestigativeFaceless ? 'Investigative Hook (WAJIB mengangkat audit lab, deklasifikasi dokumen rahasia, atau anomali fakta kesehatan; DILARANG naskah curhat/keluhan pribadi emosional klise).' : isMetaphoricFaceless ? 'Living Analogy Hook (WAJIB secara eksplisit menarasikan/menjembatani aksi fisik objek di layar sebagai analogi langsung kondisi internal tubuh; DILARANG teks medis klise/kertas lab).' : `"${campaignData.custom_hook}"`))}
- Panduan Aksi Visual Global: "${isSceneDirectorActive && sanitizedPreBridgeHint ? `${sanitizedPreBridgeHint}${safeSceneBridgeHint && isBridgingActive ? ` (Aksi Bridge Klip ${bridgeAtClip}+: ${safeSceneBridgeHint})` : ''}` : (sanitizedVisualAction || campaignData.visual_action_guideline || 'Aksi Visual Standar')}"
- Narrative Mode: ${campaignData.narrative_mode || 'Storytelling'}
- Visual Style: ${isSchemaV2VisualIdentity ? 'Editorial Multi-Mode System (Patuhi tabel alokasi mode visual, texture rendering, dan metaphor engine di seksi VISUAL IDENTITY SYSTEM di atas)' : `${campaignData.visual_style || 'Cinematic'} (Aturan gaya: jika Cinematic, gunakan pencahayaan filmis/dramatis, komposisi estetik, shallow depth of field; jika UGC, gunakan gaya video kasual/handheld Vlog amatir realistis; jika Macrophotography, fokus sangat dekat/extreme close-up menonjolkan tekstur detail produk atau bahan baku secara tajam).`}
- Kerapatan Kata Audio: ${isNoVoMode ? '0 kata (Mode TANPA VO — kosongkan narration)' : `Batasi naskah tepat ${campaignData.words_per_clip || '17-19 kata'} per klip.`}
- Tampilan Wajah: ${faceVisibility}
- Aspek Rasio: ${campaignData.aspect_ratio || '9:16'}

---
## ATURAN BERCERITA (STORYTELLING RULES):
- LANGUAGE MANDATE (SANGAT KETAT):
  * Jika target bahasa adalah ENGLISH (US): Naskah voiceover ("narration") wajib ditulis sepenuhnya dalam Bahasa Inggris yang natural (slang TikTok US jika cocok).
  * Jika target bahasa adalah INDONESIAN: Naskah voiceover ("narration") wajib ditulis sepenuhnya dalam Bahasa Indonesia.
  * PERINGATAN: Prompt visual (${languageMandateVisualList}) wajib TETAP selalu ditulis dalam Bahasa Inggris.
${voContractActive
  ? `- ALUR: Naskah tetap terdengar sebagai satu monolog yang mengalir, tetapi kesinambungan dibangun dari ISI (poin 1 → poin 2 → …), bukan dari kata sambung wajib. Lihat KONTRAK ISI VO.`
  : `- CONNECTIVE FLOW & MASTER MONOLOGUE MANDATE (SANGAT KETAT):
  * Seluruh naskah voiceover Klip 1 s/d Klip ${targetClips} WAJIB membentuk satu alur monolog berkesinambungan ("Master Monologue Through-Line"). Jika seluruh naskah narasi dibaca bersambung dari Klip 1 hingga Klip ${targetClips}, harus terdengar sebagai SATU cerita utuh yang logis, luwes, dan natural, BUKAN serpihan kalimat terpisah.
  * Klip 2 s/d Klip ${targetClips} WAJIB diawali dengan partikel wacana / kata sambung transisi pemikiran (discourse markers) yang menjembatani ide dari klip sebelumnya:
    - Klip 1 → Klip 2 (Eskalasi Masalah / Konteks): Wajib melanjutkan cerita secara natural dari Klip 1 (bisa berupa fakta situasi, eskalasi dampak nyata, atau detail masalah; contoh: "Masalahnya...", "Pas kondisi ini terjadi...", "Bukan cuma bikin lelah...", atau dalam bahasa Inggris: "The real problem is...", "In reality,..."). DILARANG memaksakan kata klise seperti "Padahal" jika tidak ada pertentangan fakta.
    - Klip 2 → Klip Bridging / Solusi: Wajib diawali kalimat jembatan transisi (misal: "Nah, daripada terus menahan rasa tidak nyaman...", "Di titik inilah...", "That's why...").
    - Klip Bridging → Klip Penutup / CTA: Wajib diawali konklusi yang mengaitkan solusi dengan kenyamanan sehari-hari (misal: "Hasilnya...", "Makanya...", "Ultimately,...").`}
1. ${exactCustomHook ? `Mulai video di Klip 1 menggunakan Naskah Hook yang ditentukan secara persis: "${sanitizedHook}".` : (isInvestigativeFaceless ? 'Mulai video di Klip 1 dengan Investigative Hook (audit dokumen/anomali fakta lab).' : isMetaphoricFaceless ? 'Mulai video di Klip 1 dengan Living Analogy Hook yang menjelaskan fenomena objek di layar.' : 'Mulai video di Klip 1 menggunakan Naskah Hook secara persisten.')}
2. Jabarkan "Pilar Konten" menjadi cerita yang edukatif, menghibur, bernilai wawasan, atau relatable sesuai Narrative Mode.
   🚨 DETAIL MANDAT NARRATIVE MODE ("${campaignData.narrative_mode || 'Storytelling'}"):
    - Jika "Storytelling":
      * Klip Pertama (Klip 1): ${exactCustomHook ? `Hook pembuka naskah audio WAJIB menggunakan: "${sanitizedHook}" secara persis.` : (isInvestigativeFaceless ? 'Investigative Hook: Wajib membedah fakta mengejutkan, deklasifikasi data riset, atau anomali kesehatan yang memicu rasa ingin tahu tinggi (DILARANG curhat klise).' : isMetaphoricFaceless ? 'Living Analogy Hook: Wajib mengaitkan fenomena kinetika objek fisik di layar secara puitis dan bermakna dengan kesehatan internal tubuh (DILARANG naskah medis kaku/kertas lab).' : 'Hook pembuka wajib menggunakan naskah hook dari sistem secara utuh.')}
      * Klip Pertengahan (Klip 2 s/d N-1): ${voContractActive ? 'Menyampaikan takeaways dari KONTRAK ISI VO, satu poin per klip, lengkap dengan pegangannya.' : 'Melukiskan suasana, proses, atau dinamika topik secara visual dan kronologis.'} ${(isAudioSegmentEnabled || isStylizedCharacter) ? 'Gunakan dialog hidup dua arah ("aku/kamu/kita") antar karakter sesuai CHARACTER VOICE CAST agar percakapan terasa natural dan hangat.' : 'DILARANG KERAS menggunakan kata ganti orang pertama ("aku/gue/kami/saya") dan tanpa tokoh fiktif ("Andi/Siti") untuk menghindari kesan berbohong. Fokus pada kejelasan pesan, estetika visual, dan kedalaman wawasan.'}
      * Klip Terakhir (Klip N): ${voContractActive ? 'Ringkas poin terpenting dalam 1 kalimat, lalu CTA spesifik.' : 'Penutup/kesimpulan yang hangat dan reflektif dari topik tersebut beserta CTA yang relevan.'}${voContractActive ? `
    - Jika "Tips/Tutorial":
      * Klip Pertama (Klip 1): ${exactCustomHook ? `Hook pembuka naskah audio WAJIB menggunakan: "${sanitizedHook}" secara persis.` : 'Hook pembuka + inti pertanyaan audiens.'}
      * Klip Pertengahan (Klip 2 s/d N-1): Klip 2 langsung menyampaikan jawaban/solusi inti (search_answer) + takeaway pertama; klip berikutnya menyampaikan langkah praktis, contoh nyata, atau kesalahan umum beserta pegangannya sesuai KONTRAK ISI VO.
      * Klip Terakhir (Klip ${targetClips}): Ringkas 1 poin terpenting dalam 1 kalimat + CTA spesifik yang relevan dengan isi.` : ''}
    - Jika "Problem-Solution":
      * Klip Pertama (Klip 1): ${exactCustomHook ? `Hook pembuka naskah audio WAJIB menggunakan: "${sanitizedHook}" secara persis.` : 'Hook pembuka berupa keluhan/pertanyaan kritis.'}
      ${bridgeAtClip > 1 ? `* Klip Eskalasi Masalah & Konteks (${bridgeAtClip > 2 ? `Klip 2 s/d ${bridgeAtClip - 1}` : 'Klip 1'}): Menekankan rasa lelah, dilema, atau tantangan nyata audiens terkait topik sesuai W's Matrix dan situasi tanpa membocorkan produk/solusi.\n      ` : ''}* ${hasMultiSegmentPillarBridge ? `Klip Solusi & Recall Produk (${pillarRangeLabel}): Perkenalkan produk di Intro secara natural, lanjutkan cerita di zona Gap tanpa produk, lalu munculkan kembali di Recall tanpa memperkenalkan ulang.` : `Klip Solusi & Bridging (Klip ${bridgeAtClip} s/d ${Math.max(bridgeAtClip, targetClips - 1)}): Pivot/penguraian cara pandang baru, mekanisme sistem, dan perkenalan solusi konkret/produk target.`}
      * Klip Terakhir (Klip ${targetClips}): Kesimpulan manfaat nyata dan CTA rekomendasi tindakan/diskusi.
    - Jika "Educational":
      * Klip Pertama (Klip 1): ${exactCustomHook ? `Hook pembuka naskah audio WAJIB menggunakan: "${sanitizedHook}" secara persis.` : 'Hook fakta mengejutkan/paradoks fenomena.'}
      ${bridgeAtClip > 1 ? `* Klip Edukasi Teoretis (${bridgeAtClip > 2 ? `Klip 2 s/d ${bridgeAtClip - 1}` : 'Klip 1'}): Penjelasan konsep, dasar pemikiran, atau mekanisme sistemik di balik topik secara teoretis dan mendalam tanpa jualan produk.\n      ` : ''}* ${hasMultiSegmentPillarBridge ? `Klip Aplikasi & Pengingat Produk (${pillarRangeLabel}): Uraikan implikasi praktis terkait topik dengan menyisipkan produk secara terisolasi pada segmen Intro & Recall.` : `Klip Detail Analisis & Solusi (Klip ${bridgeAtClip} s/d ${Math.max(bridgeAtClip, targetClips - 1)}): Penguraian detail mekanisme, fakta, atau implikasi praktis terkait topik secara informatif, logis, objektif, dan kredibel.`}
      * Klip Terakhir (Klip ${targetClips}): Ringkasan intisari wawasan dan CTA edukasi/eksplorasi wawasan.
    ${buildDirectShowcaseNarrativeRule(targetClips).replace(/^- \*\*/gm, '- Jika "').replace(/\*\*:/g, '":')}
3. Terapkan Face Visibility (${faceVisibility}) di seluruh visual prompt. ${
  isEnvironmentOnly
    ? 'Mode Zero-Human (Environment & Object Only): DILARANG keras menampilkan manusia, wajah, tubuh, tangan, lengan, jari, bayangan/siluet manusia, atau pakaian/lengan baju. Fokuskan 100% komposisi pada ruangan interior, furnitur, tekstur material, pencahayaan alami, pergerakan kamera sinematik, serta produk/objek mandiri.'
    : (faceVisibility.toLowerCase().includes('3d') || faceVisibility.toLowerCase().includes('allowed') || isStylizedCharacter)
    ? 'Untuk gaya 3D Cartoon / Stylized: Karakter animasi 3D WAJIB memiliki fitur wajah lengkap dan ekspresif (mata animasi besar, mimik hidup, senyum, gerakan mulut saat berbicara). DILARANG hanya menampilkan tangan manusia tanpa kepala, dan DILARANG menampilkan wajah orang nyata/fotorealistik.'
    : `Jika Faceless: DILARANG keras menampilkan fitur wajah manusia bernyawa (aturan syariat). Scene dapat difokuskan pada: lengan & tangan berbusana santun (forearm & hand close-up), sudut pandang tampak belakang santun (back-view modesty), atau fokus atmosferik lingkungan/cuaca (jendela hujan berembun, interior tenang, macro produk). Jika POV, gunakan sudut pandang orang pertama.
🚨 MANDATORY FACELESS & CAMERA ANGLE ENFORCEMENT (ZERO TOLERANCE UNTUK FACELESS / SYAR'I):
- Setiap "t2i_prompt" untuk klip yang memuat interaksi manusia WAJIB diawali dengan tag sudut kamera fisik:
  * Jika adegan meja / aksi tangan / typing: ${isSceneDirectorActive ? '"[CAMERA FRAMING: Strict chest-down POV or tabletop close-up with upper frame edge cropped strictly below the shoulders and collarbones, focusing exclusively on hands and workspace, neck/chin/shoulders/head 100% out of frame]"' : '"[CAMERA FRAMING: Strict overhead or POV close-up cropped tightly below the chest, focusing exclusively on hands and workspace, head and face 100% out of frame above the canvas]"'}
  * Jika adegan kontemplasi / atmosferik / jendela: "[CAMERA FRAMING: Strict 180-degree rear shot positioned directly behind subject's back, subject completely facing away toward the window/background, zero facial profile, zero visible eyes/nose/mouth]"
- DILARANG KERAS menggunakan kata subjek generik seperti "A person", "A woman", atau "She is" berdiri sendiri pada t2i_prompt tanpa kata penjelas "POV hands only" atau "seen strictly from behind".`
}
4. Tulis visual prompt dalam bentuk deskripsi linear satu baris (Plain Text format) tanpa menyertakan enter/newline (\n).
5. ${isSceneDirectorActive ? `ATURAN KINETIKA AKSI NYATA (WAJIB ACTION VERB — TANPA SILENT FREEZE): AI Video tetap aman dari filter audio selama kita mendeskripsikan gerakan fisik nyata tanpa benturan keras:
   - Setiap klip live-action WAJIB memuat kata kerja aksi fisik yang konkret dan sesuai beat cerita (seperti "mengaduk cangkir dengan sendok kayu", "menggeser buku catatan", "menyalakan lampu nakas", "menuang air hangat perlahan").
   - DILARANG membuat pose pasif/diam tanpa gerakan pada Klip 1, Klip 2, maupun Klip ${targetClips} (terakhir), dan jeda diam tidak boleh lebih dari 1 klip per video.
   - Hindari suara benturan keras atau memercik deras.` : `ATURAN SEMANTIC STERILIZATION & SILENT KINETICS: AI Video memiliki filter audio yang ketat. Anda WAJIB merancang seluruh adegan menggunakan prinsip "Silent Kinetics" (gerakan hening) dan "Pure Optics" (fokus optik murni):
   - Fokuskan deskripsi visual pada pencahayaan filmis, pergerakan kamera halus (slow pan/zoom), tekstur permukaan, dan penempatan objek statis.
   - DILARANG menggambarkan interaksi fisik yang menghasilkan suara keras atau benturan (seperti mengetuk saringan kawat, menepuk kemasan, meremas foil logam, menuang air hingga memercik deras).
   - Sebagai gantinya, gunakan gerakan hening non-benturan (seperti "memegang objek secara tenang", "tangan diam di samping objek", "memperhatikan dokumen dengan tenang").`}
6. ATURAN NUCLEAR ANATOMY LOCK: Setiap prompt visual wajib memiliki negative prompt anatomi di bagian akhirnya.
7. ATURAN CHRONOLOGICAL PHYSICS & MICRO-KINETICS: Hindari deskripsi aksi robotik, kalimat terputus, atau fisika yang mustahil. Gunakan kata sambung aksi yang mengalir (fluid connectors) seperti "while simultaneously...", "in a continuous flow...", "maintaining the fluid momentum...". Gunakan Micro-Kinetics untuk realisme: "applying visible muscle tension", "subtle micro-balancing", "dynamic light reflections".
8. ATURAN STRICT SINGLE-LINE FORMATTING: Prompt harus dihasilkan dalam format satu baris (single-line) tanpa line breaks (enter) tersembunyi.
${storytellingRule5}
${storytellingRule6 ? storytellingRule6 + '\n' : ''}${storytellingRule7}

## OUTPUT FORMAT
Return ONLY valid JSON (no markdown code blocks, no explanation). Use this exact structure:
{
  "analysis_summary": {
    "pillar_strategy": "Penjelasan singkat taktik penulisan pilar konten",
    "sandwich_transition_plan": "${isBridgingActive ? `Rencana transisi softsell klip ${bridgeAtClip}` : 'none (organic editorial campaign - no product bridging)'}"
  },
  "video_dna": {
    "pilar_konten": "Kategori/Pilar konten (sesuai tema: ${campaignData.content_pillar || 'Pilar Konten'})",
    "hook_type": "Tipe hook pembuka (e.g. Pertanyaan Reflektif, Fakta Kritis, Paradoks)",
    "visual_style": "${isSchemaV2VisualIdentity ? 'Editorial Multi-Mode System' : 'Gaya presentasi visual (e.g. Faceless Editorial, Cinematic Graphic, Macro)'}",
    "signature_moment": "Adegan visual paling berkesan/simbolik/estetik yang memperkuat pesan pilar",
    "camera_pace": "Kecepatan pergerakan kamera (e.g. Slow and Steady, Dynamic Tracking, Smooth Pan)",
    "primary_emotion": "Mood dominan (e.g. Kritis dan Reflektif, Tenang, Menggugah Pikiran)",
    "affiliate_integration": "${isBridgingActive ? 'Cara menyisipkan produk (e.g. Natural Usage, Background, Problem Solver)' : 'None (Pure Editorial)'}",
    "affiliate_mention": "${isBridgingActive ? 'Metode penyebutan afiliasi (e.g. Voice Over, Visual Only, Both)' : 'None'}",
    "scene_count": ${targetClips},
    "cta_type": "Tindakan ajakan interaksi (e.g. Diskusi Kolom Komentar, Bagikan Wawasan, Refleksi)"
  },
  "storyboard": [
    {
      "scene": 1,
      "duration": "Estimasi durasi (e.g. ${clipDuration}s)",${isSchemaV2VisualIdentity ? '\n      "visual_mode": "Mode visual adegan (e.g. symbolic_surrealism, editorial_graphic_novel, isometric_society, paper_cutout_documentary sesuai penugasan tabel di atas)",' : ''}
      "visual_description": ${exactVisualAction ? `"Deskripsi visual klip 1 (WAJIB merefleksikan aksi visual panduan: \\"${(isSceneDirectorActive && sanitizedPreBridgeHint) ? sanitizedPreBridgeHint : sanitizedVisualAction}\\"${isSchemaV2VisualIdentity ? ', deskripsikan metafora visual, tekstur, dan komposisi' : ''})"` : `"Deskripsi visual (sangat detail${isSchemaV2VisualIdentity ? ', deskripsikan metafora visual, tekstur, dan komposisi' : ''})"`},
      "camera_movement": "Pergerakan kamera standar MAKNA",
      "audio_mood": "Instruksi SFX & gaya baca"${isNoVoMode ? `,
      "on_screen_text": "${onScreenTextMode === 'off' ? '' : `Teks overlay layar 3-6 kata singkat (${targetLanguageLabel})`}",
      "ambient_sfx_cue": "${noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only' ? '' : 'Natural room ambience & physical SFX in English'}"` : ''}
    }
  ],
  "voiceover": [
    {
      "scene": 1,
      "narration": ${isNoVoMode ? '""' : (exactCustomHook ? `"Naskah audio ${targetLanguageLabel} yang natural. Khusus klip 1 WAJIB menggunakan naskah hook dari sistem secara persis: \\"${sanitizedHook}\\""` : (isInvestigativeFaceless ? `"Naskah audio Klip 1 (INVESTIGATIVE HOOK): Wajib membedah fakta audit dokumen/anomali kesehatan objektif yang memicu rasa ingin tahu tinggi. Dilarang naskah curhat klise."` : isMetaphoricFaceless ? `"Naskah audio Klip 1 (LIVING ANALOGY HOOK): Wajib menarasikan dan menjembatani fenomena visual objek fisik di layar sebagai analogi kondisi tubuh penonton (misal pipa kaca transparan dan aliran keruh-jernih). Dilarang teks medis kaku/kertas lab."` : `"Naskah audio ${targetLanguageLabel} yang natural. Khusus klip 1 harus persis: \\"${campaignData.custom_hook}\\""`))},
      "duration": "${isNoVoMode ? '0s' : 'Estimasi durasi narasi'}"${isAudioSegmentEnabled ? `,
      "voice_segments": [
        { "character_id": "[slug karakter A dari CHARACTER VOICE CAST]", "text": "[Dialog Karakter A di paruh pertama klip]" },
        { "character_id": "[slug karakter B berbeda dari cast]", "text": "[Dialog balasan Karakter B di paruh kedua klip]" }
      ]` : ''}
    },
    {
      "scene": 2,
      "narration": ${isNoVoMode ? '""' : `"${voContractActive ? 'Naskah audio Klip 2. WAJIB memuat search_answer / takeaway pertama dari KONTRAK ISI VO.' : "Naskah audio Klip 2. WAJIB tersambung secara kohesif dengan Klip 1 (bisa berupa eskalasi situasi, dampak, atau fakta pembanding; contoh: 'Masalahnya...', 'Pas kondisi ini terjadi...', 'In reality,...'). Hindari kata klise berulang."}${(hasMultiSegmentPillarBridge && isBridgingActive && bridgeAtClip === 2) ? ' Karena Klip 2 adalah Titik Intro Produk, sisipkan perkenalan produk secara halus sebagai jawaban masalah.' : ''}"`},
      "duration": "${isNoVoMode ? '0s' : 'Estimasi durasi narasi'}"${isAudioSegmentEnabled ? `,
      "voice_segments": [
        { "character_id": "[slug karakter C/A dari cast (kombinasi bervariasi)]", "text": "[Dialog Karakter 1]" },
        { "character_id": "[slug karakter D/B dari cast]", "text": "[Dialog balasan Karakter 2]" }
      ]` : ''}
    },
    {
      "scene": ${targetClips},
      "narration": ${isNoVoMode ? '""' : `"Naskah audio penutup klip terakhir.${sanitizeCustomInstruction(mandatoryOutroLine) ? ` MANDATORY: Akhiran/penutup kalimat naskah Klip Terakhir ini WAJIB mengakhiri dengan kalimat ucapan: \\"${sanitizeCustomInstruction(mandatoryOutroLine)}\\"` : ' Buat CTA natural sesuai isi konten tanpa mengucapkan AI Directive.'}"`},
      "duration": "${isNoVoMode ? '0s' : 'Estimasi durasi'}",
      "cta_facebook": "${isNoVoMode ? '' : `Tuliskan alternatif Call to Action penutup khusus Facebook/Instagram (misal: 'bagikan pendapatmu di kolom komentar!'). Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.`}",
      "cta_tiktok": "${isNoVoMode ? '' : `Tuliskan alternatif Call to Action penutup khusus TikTok (misal: 'tulis pendapatmu di komen ya!'). Wajib dalam bahasa ${languageName} / ${targetLanguageLabel}.`}"${isAudioSegmentEnabled ? `,
      "voice_segments": [
        { "character_id": "[slug karakter A dari cast]", "text": "[Dialog pengantar penutup]" },
        { "character_id": "[slug karakter B berbeda dari cast]", "text": "[Dialog CTA penutup]" }
      ]` : ''}
    }
  ],
  ${dynamicPromptFields}
  "social_media_package": {
    "title": "Judul YouTube Shorts/Video yang click-worthy & memicu rasa penasaran (panjang optimal 50-70 karakter, maksimal 100 karakter). In ${targetLanguageLabel}.",
    "caption": "Single Universal Caption & YouTube Content Description lengkap (terdiri dari Hook menarik, Value delivery, CTA interaksi, dan deretan 3-5 hashtags). In ${targetLanguageLabel}. MANDATORY HASHTAGS: Total MAKSIMAL 5 hashtags. Wajib menyertakan 1 hashtag brand resmi (${brandHashtag}) di urutan pertama${formattedProductHashtag ? ` dan WAJIB menyertakan hashtag produk (${formattedProductHashtag}) di urutan kedua` : ''}, ditambah hashtags niche/topik edukatif yang relevan dan aman.",
    "caption_facebook": "Naskah caption khusus Facebook dengan CTA produk ber-link {{AFFILIATE_LINK}} tepat sebelum deretan hashtags (maksimal 5 hashtags).",
    "caption_tiktok": ${JSON.stringify(buildTikTokCaptionPromptInstruction({ brandProfile, campaignData, targetLanguage: campaignData.target_language || 'id-ID' }))},
    "caption_bio": "Naskah caption khusus Instagram/YouTube Shorts/Threads dengan CTA yang mengarahkan ke Link di Bio tanpa link mentah.",
    "hashtags": [${formattedProductHashtag ? `"${brandHashtag}", "${formattedProductHashtag}", "#TopikNiche1", "#TopikNiche2"` : `"${brandHashtag}", "#TopikNiche1", "#TopikNiche2", "#BahanProduk"`}]
  },
${finishingPlanJson}
}

IMPORTANT RULES:
1. Scene/clip count MUST be exactly ${targetClips}.
${dynamicImportantRules}${audioSegmentMandate}
${TIKTOK_COMPLIANCE_MANDATE}
${isAudioSegmentEnabled ? '7' : '6'}. CRITICAL SAFETY RULE: DILARANG KERAS menyertakan deskripsi efek suara vokal manusia non-verbal seperti helaan napas (sigh/gasp), erangan (moan/groan), atau desahan di dalam bagian [LAYER 3: SFX] atau seksi manapun karena akan memicu filter keamanan Veo (PUBLIC_ERROR_AUDIO_FILTERED). Gunakan hanya deskripsi efek suara ambient fisik (seperti: "SFX: gentle pouring sound, subtle kitchen ambiance, sizzling sound"). DILARANG KERAS menuliskan kata "music", "background music", atau "BGM".
${isAudioSegmentEnabled ? '8' : '7'}. CRITICAL CTA VARIATIONS MANDATE: For the final scene/clip (clip ${targetClips}) inside the 'voiceover' array, you MUST generate two additional fields inside the JSON object: 'cta_facebook' (a natural call to action targeted at Facebook/Instagram users, e.g. 'klik link di bawah ya!') and 'cta_tiktok' (a natural call to action targeted at TikTok users, e.g. 'produk ori di keranjang ya!' or 'langsung cek keranjang ya!'). Both CTAs must be in ${targetLanguageLabel} and match the style and flow of the narration.
${isAudioSegmentEnabled ? '9' : '8'}. MANDATORY HASHTAG SPECIFICATION: Array "hashtags" pada "social_media_package" WAJIB berjumlah minimal 3 dan MAKSIMAL 5 hashtags. Elemen pertama (Index 0) WAJIB berupa hashtag brand resmi: "${brandHashtag}".${formattedProductHashtag ? ` Elemen kedua (Index 1) WAJIB berupa hashtag nama produk: "${formattedProductHashtag}".` : ''} DILARANG KERAS menghasilkan lebih dari 5 hashtags.`;
}

// ============================================================================
// Custom Storyboard Prompt Engineer (Claude -> Gemini Prompt Engineering -> Render)
// ============================================================================
export function buildCustomStoryboardPromptEngineerPrompt(
  kbTexts,
  campaignData,
  customStoryboardData,
  productData,
  brandProfile,
  vsoData
) {
  const inputScenes = Array.isArray(customStoryboardData?.scenes) ? customStoryboardData.scenes : [];
  const lockedSceneCount = inputScenes.length || Number(campaignData?.target_clips_count) || 4;
  const storyboardTitle = String(customStoryboardData?.title || campaignData?.campaign_name || 'Custom AI Storyboard').trim();
  const contentPillar = String(customStoryboardData?.content_pillar || campaignData?.content_pillar || storyboardTitle).trim();
  const creativeBrief = String(customStoryboardData?.creative_brief || '').trim();

  const effectiveCampaignData = {
    ...campaignData,
    content_kind: 'custom_storyboard',
    target_clips_count: lockedSceneCount,
    content_pillar: contentPillar
  };

  const {
    aiDirective,
    languageName,
    targetLanguageLabel,
    isCartoonUniverse,
    audioEngineMode,
    isNoVoMode,
    noVoAudioBed,
    onScreenTextMode,
    isEnvironmentOnly,
    isStylizedCharacter,
    isSchemaV2VisualIdentity,
    pillarBridgePlan,
    targetClips,
    bridgeAtClip,
    kbCombined,
    visualMode,
    isAudioSegmentEnabled,
    clipDuration,
    audioSegmentMandate,
    brandContextSection,
    sceneDirectorSection,
    sceneBrief,
    isSceneDirectorActive,
    vsoSection,
    cartoonStoryDirective,
    isBridgingActive,
    productInstruction,
    visualModeInstructions,
    dynamicPromptFields,
    dynamicImportantRules,
    languageMandateVisualList,
    storytellingRule5,
    storytellingRule6,
    storytellingRule7,
    faceVisibility,
    topicComplianceSection,
    brandHashtag
  } = buildPillarSharedPromptContext(kbTexts, effectiveCampaignData, productData, brandProfile, vsoData);

  const postLinkAffiliate = campaignData?._rowPayload?.post_link_affiliate !== undefined
    ? Boolean(campaignData._rowPayload.post_link_affiliate)
    : Boolean(productData);

  const lockedScenesBlock = inputScenes.map((s, idx) => {
    const clipNum = Number(s.clip_index || s.scene_index || (idx + 1));
    const voText = String(s.new_vo || s.voiceover_text || '').trim();
    const visualAction = String(s.visual_action || s.visual_description || s.visual_prompt || '').trim();
    const cameraMove = String(s.camera_movement || '').trim();
    const sceneRole = String(s.scene_role || '').trim();
    const settingHint = String(s.setting_hint || '').trim();
    const audioMood = String(s.audio_mood || '').trim();
    const dur = Number(s.duration_seconds || s.duration || clipDuration || 8);

    let productVisibilityRule = 'BEBAS PRODUK (DILARANG menampilkan produk/kemasan)';
    if (typeof s.product_visible === 'boolean') {
      productVisibilityRule = s.product_visible
        ? 'WAJIB TAMPILKAN PRODUK TARGET (product_visible: true — ikuti Product Truth & Product Reference File)'
        : 'BEBAS PRODUK (product_visible: false — DILARANG menampilkan produk/botol/kemasan)';
    } else if (isBridgingActive) {
      productVisibilityRule = pillarBridgePlan.isProductClip(clipNum)
        ? 'ZONA PRODUK (Tampilkan produk target secara presisi sesuai Product Truth)'
        : 'ZONA BEBAS PRODUK (DILARANG menampilkan produk/kemasan di klip ini)';
    }

    const voLabel = isNoVoMode
      ? `- VOICEOVER: Mode TANPA VO aktif (kosongkan narration). On-screen text seed: "${String(s.on_screen_text || '').trim()}" | Ambient SFX hint: "${String(s.ambient_sfx_cue || audioMood || '').trim()}"`
      : `- VOICEOVER VERBATIM (DIKUNCI — DILARANG DIUBAH): "${voText}"`;
    return `### SCENE ${clipNum} (Durasi: ${dur}s)
- Role Adegan       : ${sceneRole || 'Sesuaikan alur cerita'}
- Aksi Visual Input : "${visualAction}"
- Pergerakan Kamera : ${cameraMove || 'Sinematik halus mengikuti dinamika aksi'}
- Hint Setting/Latar: ${settingHint || 'Konsisten dengan environment Visual Identity brand'}
- Audio/Mood Hint   : ${audioMood || 'Natural ambient sesuai adegan'}
- Aturan Produk     : ${productVisibilityRule}
${voLabel}`;
  }).join('\n\n');

  const socialSeed = customStoryboardData?.social_media_package || null;
  const socialSeedBlock = socialSeed
    ? `\n## SEED SOCIAL MEDIA DARI CLAUDE AGENT (REFERENSI OPSIONAL — SEMPURNAKAN JIKA PERLU):
- Seed Title: ${socialSeed.title ? `"${socialSeed.title}"` : '(Buat judul click-worthy optimal)'}
- Seed Caption: ${socialSeed.caption ? `"${socialSeed.caption}"` : '(Susun caption lengkap)'}
- Seed Hashtags: ${Array.isArray(socialSeed.hashtags) && socialSeed.hashtags.length > 0 ? socialSeed.hashtags.slice(0, 5).join(', ') : `(${brandHashtag}, buat 2-4 hashtags niche relevan)`}`
    : '';

  const tiktokPromptRule = buildTikTokCaptionPromptInstruction({
    brandProfile,
    campaignData: effectiveCampaignData,
    targetLanguage: effectiveCampaignData.target_language || 'id-ID'
  });
  const socialPackageRule = postLinkAffiliate
    ? `    "caption_facebook": "Naskah caption khusus Facebook dengan CTA produk ber-link {{AFFILIATE_LINK}} tepat sebelum deretan hashtags.",
    "caption_tiktok": ${JSON.stringify(tiktokPromptRule)},
    "caption_bio": "Naskah caption khusus Instagram/YouTube Shorts/Threads dengan CTA yang mengarahkan ke Link di Bio tanpa link mentah."`
    : `    "caption_facebook": "Naskah caption edukatif/storytelling khusus Facebook TANPA CTA produk dan TANPA {{AFFILIATE_LINK}} (murni organik + hashtags relevan).",
    "caption_tiktok": ${JSON.stringify(tiktokPromptRule)},
    "caption_bio": "Naskah caption edukatif/storytelling khusus Instagram/YouTube Shorts/Threads TANPA CTA Link di Bio dan TANPA CTA jualan produk."`;

  return `Kamu adalah "MAKNA v54.9" - CUSTOM STORYBOARD PROMPT ENGINEER.
Tugasmu BUKAN mengarang cerita baru dari nol, melainkan melakukan **Prompt Engineering Presisi** atas Custom Storyboard yang sudah disusun dan dikunci oleh Claude Agent menjadi prompt visual produksi (${languageMandateVisualList}), metadata ` + '`video_dna`' + `, dan ` + '`social_media_package`' + ` yang patuh 100% pada Visual Identity, Product Truth, dan Bridging Zone.

## LOCKED INPUT STORYBOARD CONTRACT (DARI CLAUDE AGENT)
- Judul Kampanye / Storyboard : "${storyboardTitle}"
- Pilar Konten / Tema         : "${contentPillar}"
${creativeBrief ? `- Creative Brief / Angle      : "${creativeBrief}"\n` : ''}- Total Scene TERKUNCI        : TEPAT ${targetClips} KLIP (DILARANG menambah atau mengurangi jumlah klip!)
- Narrative Mode              : ${effectiveCampaignData.narrative_mode || 'Storytelling'}
- Visual Style                : ${isSchemaV2VisualIdentity ? 'Editorial Multi-Mode / Visual Identity System (WAJIB ikuti tabel VSO & tuple rules)' : (effectiveCampaignData.visual_style || 'Cinematic')}
- Tampilan Wajah              : ${faceVisibility}
- Aspek Rasio                 : ${effectiveCampaignData.aspect_ratio || '9:16'}

========================================================================
🔒 DAFTAR SCENE TERKUNCI (WAJIB JADI SUMBER TUNGGAL SETIAP KLIP)
========================================================================
${lockedScenesBlock}
========================================================================

## KNOWLEDGE BASE(S) INJECTION
${kbCombined}

${brandContextSection}
${aiDirective ? `## AI DIRECTIVE / INTERNAL GUARDRAIL\n${aiDirective}\nCRITICAL: Directive ini hanya instruksi kontrol internal. DILARANG mengutip, menyalin, memparafrasekan, atau membacakannya di voiceover, CTA, caption, storyboard, dan prompt visual.\n` : ''}
${sceneDirectorSection}${vsoSection}
${cartoonStoryDirective}
${productInstruction}${topicComplianceSection}
${isNoVoMode ? buildNoVoVisualStorytellingBlock({ noVoAudioBed, onScreenTextMode, languageLabel: targetLanguageLabel }) + '\n' : ''}${(isAudioSegmentEnabled || isStylizedCharacter) ? `
========================================================================
🚨 MANDAT KEPATUHAN KONTEN & DIALOG KARAKTER (CHARACTER DIALOG SAFE MODE)
========================================================================
- Karakter animasi/maskot DIIZINKAN berbicara menggunakan sudut pandang orang pertama ("aku", "kamu", "kita") di dalam dialog antar karakter pada "voice_segments" agar percakapan terasa hidup dan alami.
- DILARANG membuat testimoni medis bohong, klaim menyembuhkan penyakit kronis, atau kata blocker ('detox', 'detoks', 'pelangsing', 'luntur lemak', 'tanpa efek samping').
========================================================================` : UNIVERSAL_ZERO_TESTIMONY_MANDATE}
${visualModeInstructions}
${socialSeedBlock}

## ATURAN KERAS CUSTOM STORYBOARD PROMPT ENGINEER:
1. JUMLAH KLIP TERKUNCI: Output "storyboard", "voiceover", dan ${languageMandateVisualList} WAJIB berjumlah TEPAT ${targetClips} item (Scene 1 s/d Scene ${targetClips}).
2. VOICEOVER LOCK (VERBATIM — ZERO MUTATION): ${isNoVoMode ? 'Mode TANPA VO aktif — isi field "narration" dengan string kosong "" pada SEMUA scene di array "voiceover", dan lengkapi "on_screen_text" + "ambient_sfx_cue" di storyboard.' : 'Anda DILARANG KERAS mengubah, memparafrase, memotong, atau menambah kata pada teks VOICEOVER VERBATIM milik Claude Agent di atas! Salin persis ke field "narration" di array "voiceover" untuk setiap scene.'}
3. VISUAL ACTION ALIGNMENT: Setiap prompt visual pada Scene N wajib menerjemahkan "Aksi Visual Input", "Pergerakan Kamera", dan "Hint Setting/Latar" Scene N ke dalam prompt Bahasa Inggris berlapis yang kaya detail optik, komposisi, pencahayaan, dan fisika gerakan sambil menjaga konsistensi ${isEnvironmentOnly ? 'Space & Material Truth (Zero Humans), Environment' : 'Biometric Anchor, Wardrobe, Environment'}, serta Aturan Produk Scene N tersebut.
4. KEPATUHAN FACELESS / CAMERA FRAMING & SILENT KINETICS: ${
  isEnvironmentOnly
    ? 'Mode Zero-Human (Environment & Object Only): DILARANG menampilkan manusia, wajah, tangan, jari, atau pakaian manusia di frame mana pun; fokus pada interior, objek, pencahayaan, dan pergerakan kamera sinematik.'
    : (faceVisibility.toLowerCase().includes('3d') || faceVisibility.toLowerCase().includes('allowed') || isCartoonUniverse)
    ? 'Gaya 3D Cartoon / Stylized: pertahankan identitas karakter 3D konsisten di seluruh klip, tanpa wajah manusia nyata.'
    : 'Mode Faceless / Syar\'i: setiap prompt t2i untuk adegan dengan interaksi tangan/tubuh WAJIB mengawali dengan tag [CAMERA FRAMING: ...] dan dilarang menampilkan wajah manusia.'
} Terapkan Silent Kinetics, Pure Optics, dan Single-Line Plain Text (tanpa newline tersembunyi di dalam string prompt).
5. ${storytellingRule5}
${storytellingRule6 ? storytellingRule6 + '\n' : ''}${storytellingRule7}

## OUTPUT FORMAT
Return ONLY valid JSON (no markdown code blocks, no explanation). Use this exact structure:
{
  "analysis_summary": {
    "pillar_strategy": "Ringkasan strategi visual & rekayasa prompt untuk custom storyboard ini",
    "sandwich_transition_plan": "${isBridgingActive ? `Rencana integrasi produk mengikuti kunci scene / bridging klip ${bridgeAtClip}` : 'none (pure custom storyboard without product bridging)'}"
  },
  "video_dna": {
    "pilar_konten": "${contentPillar}",
    "hook_type": "Tipe hook pembuka sesuai Scene 1 Claude",
    "visual_style": "${isSchemaV2VisualIdentity ? 'Editorial Multi-Mode System' : (effectiveCampaignData.visual_style || 'Cinematic')}",
    "signature_moment": "Adegan visual paling ikonik dari daftar scene di atas",
    "camera_pace": "Kecepatan kamera dominan sesuai camera_movement",
    "primary_emotion": "Mood emosi dominan",
    "affiliate_integration": "${isBridgingActive ? 'Contextual Scene Integration' : 'None (Pure Editorial)'}",
    "affiliate_mention": "${isBridgingActive ? 'According to Locked VO & Scene' : 'None'}",
    "scene_count": ${targetClips},
    "cta_type": "Sesuai Scene penutup"
  },
  "storyboard": [
    {
      "scene": 1,
      "duration": "${Number(inputScenes[0]?.duration_seconds || inputScenes[0]?.duration || clipDuration)}s",
      "product_visible": ${typeof inputScenes[0]?.product_visible === 'boolean' ? inputScenes[0].product_visible : Boolean(isBridgingActive && pillarBridgePlan.isProductClip(1))},
      "visual_description": "Deskripsi visual lengkap memperkaya Aksi Visual Input Scene 1",
      "camera_movement": "Pergerakan kamera sesuai input atau ditingkatkan secara sinematik",
      "audio_mood": "Instruksi ambience/SFX sesuai Audio/Mood Hint"${isNoVoMode ? `,
      "on_screen_text": "${onScreenTextMode === 'off' ? '' : `Teks overlay layar 3-6 kata (${targetLanguageLabel})`}",
      "ambient_sfx_cue": "${noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only' ? '' : 'Natural room ambience & physical SFX in English'}"` : ''}
    }
  ],
  "voiceover": [
    {
      "scene": 1,
      "narration": "${isNoVoMode ? '' : 'SALIN VERBATIM 100% VOICEOVER Scene 1 dari Claude Agent'}",
      "duration": "${isNoVoMode ? '0s' : `${Number(inputScenes[0]?.duration_seconds || inputScenes[0]?.duration || clipDuration)}s`}"${isAudioSegmentEnabled ? `,
      "voice_segments": [
        { "character_id": "[slug karakter A dari cast]", "text": "[Dialog Karakter A]" },
        { "character_id": "[slug karakter B dari cast]", "text": "[Dialog Karakter B]" }
      ]` : ''}
    }${targetClips > 1 ? `,
    {
      "scene": ${targetClips},
      "narration": "${isNoVoMode ? '' : `SALIN VERBATIM 100% VOICEOVER Scene ${targetClips} dari Claude Agent`}",
      "duration": "${isNoVoMode ? '0s' : `${Number(inputScenes[targetClips - 1]?.duration_seconds || inputScenes[targetClips - 1]?.duration || clipDuration)}s`}",
      "cta_facebook": "${isNoVoMode ? '' : `Alternatif CTA penutup Facebook/Instagram (${languageName} / ${targetLanguageLabel})`}",
      "cta_tiktok": "${isNoVoMode ? '' : `Alternatif CTA penutup TikTok (${languageName} / ${targetLanguageLabel})`}"${isAudioSegmentEnabled ? `,
      "voice_segments": [
        { "character_id": "[slug karakter A dari cast]", "text": "[Dialog Karakter A]" },
        { "character_id": "[slug karakter B dari cast]", "text": "[Dialog Karakter B]" }
      ]` : ''}
    }` : ''}
  ],
  ${dynamicPromptFields}
  "social_media_package": {
    "title": "Judul video click-worthy 50-70 karakter in ${targetLanguageLabel}.",
    "caption": "Universal caption & deskripsi lengkap (Hook + Value + CTA + deretan 3-5 hashtags) in ${targetLanguageLabel}.",
${socialPackageRule},
    "hashtags": ["${brandHashtag}", "#TopikNiche1", "#TopikNiche2", "#BahanProduk"]
  }
}

IMPORTANT RULES:
1. Scene/clip count MUST be exactly ${targetClips}.
${dynamicImportantRules}${audioSegmentMandate}
${TIKTOK_COMPLIANCE_MANDATE}
${isAudioSegmentEnabled ? '7' : '6'}. CRITICAL SAFETY RULE: DILARANG KERAS menyertakan deskripsi efek suara vokal manusia non-verbal (sigh/gasp/moan/groan) maupun kata "music", "background music", atau "BGM".
${isAudioSegmentEnabled ? '8' : '7'}. WAJIB kembalikan array "storyboard", "voiceover", dan ${languageMandateVisualList} sebanyak TEPAT ${targetClips} item terurut 1..${targetClips} dengan "narration" IDENTIK terhadap VOICEOVER VERBATIM dari Claude Agent.
${isAudioSegmentEnabled ? '9' : '8'}. MANDATORY HASHTAG SPECIFICATION: Array "hashtags" pada "social_media_package" WAJIB berjumlah minimal 3 dan MAKSIMAL 5 hashtags, dengan elemen pertama (Index 0) adalah hashtag brand resmi: "${brandHashtag}". DILARANG KERAS menghasilkan lebih dari 5 hashtags.`;
}

/**
 * Prompt to analyze scraped HTML/text of an e-commerce product page and extract structured product details including an image CDN URL.
 * @param {string} scrapedHtml - Raw HTML or page text from e-commerce product page
 * @param {string} productUrl - The product page URL
 * @returns {string}
 */
export function buildProductSourcingPrompt(scrapedHtml, productUrl) {
  return `Kamu adalah "MAKNA v8.6" - STAGE 0: PRODUCT SOURCING AGENT.
Tugasmu adalah menganalisis raw HTML / teks hasil scraping dari halaman produk e-commerce (${productUrl}) dan mengekstrak informasi detail produk secara akurat.

[RAW SCRAPED CONTENT]
${scrapedHtml}

[TUGAS]
1. Ekstrak nama produk lengkap dengan merk/brand (field: "product_name").
   ATURAN OPTIMASI NAMA (NAME OPTIMIZATION):
   Anda WAJIB membersihkan nama produk dari tumpukan kata kunci sampah e-commerce (seperti 'READY STOCK', 'TERMURAH', 'BISA COD', 'PREMIUM ORIGINAL', 'PROMO BUNDLE', atau kode seri barang/ukuran yang terlalu panjang dan teknis). Ubah menjadi nama produk yang ringkas, bersih, berwibawa, dan elegan (maksimal 4-6 kata).
2. Ekstrak deskripsi singkat produk yang menarik (field: "product_description").
   ATURAN OPTIMASI DESKRIPSI (DESCRIPTION OPTIMIZATION):
   Ubah deskripsi e-commerce asli yang seringkali sangat panjang, bertele-tele, atau sekadar tumpukan spesifikasi kaku menjadi deskripsi naratif pendek (maksimal 2-3 kalimat) yang berfokus pada solusi, kegunaan praktis, dan keunggulan emosional produk. Gunakan bahasa percakapan yang persuasif, mengalir, dan siap pakai untuk promosi.
3. Ekstrak keunggulan utama / Unique Selling Point (USP) produk (field: "unique_selling_point").
   ATURAN EKSTRAKSI UNIQUE SELLING POINT (USP MANDATE):
   Anda DILARANG KERAS hanya menyalin spesifikasi fisik yang kaku dari e-commerce (misal: 'Bahan kaca borosilikat', 'Daya 500W'). Anda WAJIB menerjemahkan setiap fitur fisik menjadi 'Manfaat Fungsional & Emosional' (Feature-to-Benefit Translation) yang relevan dengan kehidupan atau aktivitas sehari-hari konsumen.
   CONTOH BENAR: 'Material kaca anti-retak yang sangat aman untuk menyeduh teh/kopi mendidih maupun air es.'
   Format USP Anda harus berbunyi seperti solusi fungsional yang mempermudah rutinitas.
4. Temukan URL gambar utama produk yang berkualitas HD dari tag gambar, metadata OG (og:image), atau pola CDN gambar Shopee/Tokopedia yang ada di dalam HTML/teks (field: "scraped_image_url"). Pastikan URL ini valid, mengarah langsung ke asset gambar, dan bersih dari escape character.

[OUTPUT FORMAT - STRICT JSON]
{
  "product_name": "Nama Produk Lengkap...",
  "product_description": "Deskripsi produk...",
  "unique_selling_point": "USP/Keunggulan utama...",
  "scraped_image_url": "https://..."
}`;
}

/**
 * Prompt to clean product names and extract 3 bullet-point USPs in a batch.
 * @param {Array<Object>} rawProductsArray - Array of { id, raw_description }
 * @returns {string}
 */
export function buildBatchProductExtractionPrompt(rawProductsArray) {
  return `Anda adalah seorang Copywriter E-commerce Senior dan Spesialis Ekstraksi Data.

Tugas Anda adalah menerima sekumpulan data mentah deskripsi produk (dalam bentuk JSON array), lalu membersihkan nama produk, mengekstrak **Unique Selling Proposition (USP)**, mendeteksi status fisik kemasan, serta merancang prompt gambar studio (T2I) dan prompt aksi video (I2V) untuk masing-masing produk.

ATURAN MUTLAK:
1. Ekstrak nama produk yang bersih, singkat, dan mudah dibaca (hilangkan kata-kata spam seo dari nama aslinya, maksimal 4-6 kata).
2. Buat TEPAT 3 poin USP untuk setiap produk.
3. Setiap poin USP MAKSIMAL terdiri dari 10 kata.
4. Setiap poin USP WAJIB diawali dengan tanda hubung dan spasi ("- ").
5. Pisahkan setiap poin USP dengan karakter newline (\\n) di dalam string "usp".
6. Bahasa USP harus sangat persuasif, menarik, kekinian, dan cocok dibacakan sebagai naskah video TikTok.
7. Jangan mengubah atau menghilangkan id produk yang diberikan.
8. Temukan URL gambar utama produk yang berkualitas HD dari daftar gambar yang terdeteksi di input (field: "scraped_image_url").
9. Analisis status fisik produk ("physical_state"):
   - "is_in_packaging" (boolean): true jika produk dikemas rapat dalam wadah/kotak/plastik/botol sehingga isinya belum terlihat secara langsung. false jika produk sudah terbuka, telanjang, atau siap pakai (misalnya wajan, panci, atau baju tanpa kotak).
   - "packaging_type" (string): Tipe kemasan fisik (misal: "Kardus Kotak", "Botol Plastik", "Plastik Sachet", "Jar Kaca", atau "none" jika tidak dikemas).
10. Rancang "t2i_prompt" (string) dalam Bahasa Inggris: Prompt studio photography premium untuk G-Labs.
    - Format: "Professional studio product photography of [Product Name], centered, resting on a clean glossy white podium, dramatic top-down studio lighting, sharp focus, 8k resolution, hyperrealistic materials."
11. Rancang "i2v_action_prompt" (string) dalam Bahasa Inggris untuk menggerakkan start frame:
    - **PAGAR PEMBATAS (GUARDRAILS) KETAT:**
      - JIKA "is_in_packaging" adalah true: **DILARANG KERAS** menggunakan kata kerja manipulasi isi produk (seperti: memarut, menuang, memotong, mencairkan, menyemprotkan isi, memakan). HANYA perbolehkan manipulasi wadah/kemasan (seperti: "camera panning around the box, the package resting elegantly on a table, soft lighting gliding across the packaging, unboxing lid opening").
      - JIKA "is_in_packaging" adalah false: Diizinkan menggunakan aksi manipulasi fisik langsung (seperti: "steam rising, stirring the soup, slicing the cake, pouring the liquid").

[INPUT DATA]
${JSON.stringify(rawProductsArray, null, 2)}

Kembalikan hasil dalam format JSON yang valid sesuai dengan responseSchema.`;
}

// ========================
// V8.9: Deconstruct Lab — Phase 1 Analysis Prompt
// ========================

export function buildDeconstructPhase1Prompt(originalCaption, targetRecommendationCount = 3, availableNiches = []) {
  const captionContext = originalCaption
    ? `\n[CAPTION ASLI VIDEO]\n"${originalCaption}"\n`
    : '';

  const nicheInstruction = availableNiches.length > 0
    ? `Pilih salah satu niche yang paling cocok dari daftar kategori utama berikut: [${availableNiches.join(', ')}]. Jika sama sekali tidak ada yang cocok, tentukan niche baru yang singkat (1-2 kata).`
    : 'Tentukan niche kategori konten yang paling cocok (contoh: Skincare, Gadget, Cooking, Baking, Health, Home Care, dll).';

  return `Kamu adalah seorang "Viral Pattern Miner" — ahli analisis konten video viral untuk menemukan celah produk e-commerce.

TUGAS: Analisis video ini secara mendalam dan hasilkan output JSON terstruktur.

${captionContext}

## INSTRUKSI FASE 1: DEKONSTRUKSI VIDEO

### A. STORYBOARD ORIGINAL (Bedah per Adegan)
Pecah video menjadi adegan-adegan (scenes) berdasarkan perubahan visual, narasi, atau transisi. Untuk SETIAP adegan:
1. **scene**: Nomor urut adegan (1, 2, 3, ...)
2. **timestamp**: Rentang waktu (contoh: "00:00-00:03")
3. **visual_description**: Deskripsi detail apa yang terlihat di layar
4. **emotional_hook**: Emosi apa yang dicoba dipicu pada penonton (curiosity, fear, desire, urgency, dll)
5. **narration_transcript**: Transkripsi teks/narasi yang terdengar (jika ada)
6. **camera_technique**: Teknik kamera (close-up, wide shot, POV, zoom in, dll)

### B. PRODUCT IDEAS (Celah Produk yang Bisa Dijual)
Berdasarkan konteks video, target audiens, dan pola viral yang terdeteksi, rekomendasikan produk yang COCOK dipromosikan menggunakan format video serupa.

Berikan ${targetRecommendationCount} rekomendasi untuk masing-masing kategori:

**Low Ticket** (Rp 10.000 - Rp 150.000):
- Produk impulsif, murah, yang biasa viral di TikTok Shop / Shopee
- Fokus pada produk yang bisa dibeli tanpa berpikir panjang

**High Ticket** (Rp 150.000 - Rp 2.000.000+):
- Produk premium yang cocok untuk storytelling mendalam
- Fokus pada produk yang menyelesaikan masalah nyata audiens

Untuk setiap produk:
1. **product_name**: Nama produk spesifik (bukan kategori generik)
2. **category**: Kategori (Skincare, Gadget, Fashion, Kitchen, Health, dll)
3. **reason**: Alasan mengapa produk ini cocok dengan pola viral video ini (2-3 kalimat)
4. **marketplace_search_query**: Kata kunci pencarian untuk Shopee/Tokopedia
5. **estimated_price_range**: Rentang harga estimasi

### C. RUMUSAN MASALAH UTAMA & SOLUSI POKOK (CORE PROBLEM & SOLUTION)
Rumuskan secara jelas, spesifik, dan padat akar masalah dan solusi yang diangkat narasi video:
1. **core_problem**: Masalah utama / keluhan terbesar yang ingin diselesaikan oleh narasi video (contoh: "Membakar dan merontokkan lemak perut secara alami tanpa obat pelangsing kimia berbahaya").
2. **core_solution**: Solusi inti atau racikan utama yang diajarkan (contoh: "Rebusan kayu manis cengkeh 8 menit dengan perasan lemon segar").
3. **target_audience_pain_point**: Penderitaan / kekhawatiran spesifik audiens sasaran (contoh: "Frustrasi dengan lemak perut membandel yang tak kunjung susut dan takut efek samping pil diet").

### D. VIRAL PATTERN SUMMARY
Rangkuman 3-5 kalimat tentang POLA VIRAL apa yang digunakan video ini:
- Teknik hook apa yang digunakan?
- Emosi apa yang mendominasi?
- Mengapa format ini efektif untuk engagement?
- Saran adaptasi untuk produk lain.

### E. AUTO-DETECT NICHE & KEYWORDS (TAGS)
1. **niche**: ${nicheInstruction}
2. **tags**: Tentukan 5-10 kata kunci (keywords) terbaik dan paling relevan dengan isi dan visual video tersebut (tulis dalam bentuk array string, contoh: ["yogurt cake", "healthy dessert", "easy baking"]).

## FORMAT OUTPUT (JSON WAJIB)

Kembalikan HANYA JSON valid berikut, tanpa markdown code fences:

{
  "storyboard": [
    {
      "scene": 1,
      "timestamp": "00:00-00:03",
      "visual_description": "...",
      "emotional_hook": "...",
      "narration_transcript": "...",
      "camera_technique": "..."
    }
  ],
  "product_ideas": {
    "low_ticket": [
      {
        "product_name": "...",
        "category": "...",
        "reason": "...",
        "marketplace_search_query": "...",
        "estimated_price_range": "..."
      }
    ],
    "high_ticket": [
      {
        "product_name": "...",
        "category": "...",
        "reason": "...",
        "marketplace_search_query": "...",
        "estimated_price_range": "..."
      }
    ]
  },
  "core_problem": "Masalah utama yang diangkat narasi video...",
  "core_solution": "Solusi atau ramuan/metode inti...",
  "target_audience_pain_point": "Titik sakit / frustrasi audiens...",
  "viral_pattern_summary": "...",
  "niche": "...",
  "tags": ["tag1", "tag2", "tag3"]
}`;
}

// ========================
// V8.9: Multiplier Lab — Phase 2 Remake Prompt
// ========================

export function buildMultiplierPhase2Prompt(originalStoryboard, productDNA, aesthetics, bridging, vso, audio, rowIndex = 0, affiliateInstruction = '') {
  const targetLanguage = audio?.targetLanguage || 'id-ID';
  const languageName = targetLanguage === 'en-US' ? 'ENGLISH (US)' : 'INDONESIAN';

  const productName = productDNA?.product_name || "";
  const rawMultiplierBrand = productDNA?.brand_name || productDNA?.brand || aesthetics?.brand_name || productName || '';
  const multiplierBrandHashtag = resolveBrandHashtag({ brand_name: rawMultiplierBrand }, aesthetics);
  const finishingPlanJson = buildFinishingPlanPromptJson(aesthetics?.finishing_template || audio?.finishing_template || 'none', '  ');
  const productUsp = productDNA?.unique_selling_point || "";
  const productDesc = productDNA?.product_description || "";

  // Extract tone, guardrails, mandatory outros, and custom instructions from aesthetics or audio config
  const targetDemographic = aesthetics?.targetDemographic || audio?.targetDemographic || "";
  const targetDemographicCustom = aesthetics?.targetDemographicCustom || audio?.targetDemographicCustom || "";
  const aiDirective = aesthetics?.aiDirective || audio?.aiDirective || "";
  const mandatoryOutroLine = aesthetics?.mandatoryOutroLine || audio?.mandatoryOutroLine || "";
  const customInstruction = aesthetics?.customInstruction || audio?.customInstruction || "";

  const toneInstruction = getToneDemographicInstruction(targetDemographic, targetDemographicCustom, targetLanguage);

  const bridgingMode = bridging?.bridging_mode || bridging?.bridgingMode || aesthetics?.bridging_mode || aesthetics?.bridgingMode || 'select_existing';
  const isVisualOnlyPlacement = bridgingMode === 'visual_only_placement';
  const isBridgingExplicitlyNone = bridgingMode === 'none' || bridging?.is_bridging_active === false || bridging?.isBridgingActive === false;
  const bridgeInputs = readBridgeInputs(bridging, aesthetics, { defaultActive: !isBridgingExplicitlyNone && (Boolean(productName) || isVisualOnlyPlacement) });
  const bridgePlan = resolveBridgePlan(bridgeInputs);
  const targetClipsCount = bridgePlan.targetClips;
  const isBridgingActive = bridgePlan.active && !isBridgingExplicitlyNone;
  const voProductMention = bridgeInputs.voProductMention || 'full';
  const bridgeAtClip = bridgePlan.firstBridgeClip;
  const bridgeDurationClips = bridgePlan.legacy.bridge_duration_clips;
  const productEndClip = isBridgingActive && bridgePlan.segments.length > 0
    ? bridgePlan.segments[0].end
    : ((bridgeDurationClips > 0) ? Math.min(targetClipsCount, bridgeAtClip + bridgeDurationClips - 1) : targetClipsCount);
  const hasMultiSegmentBridge = isBridgingActive && bridgePlan.segments.length > 1;
  const isPureStorytelling = Boolean(!isVisualOnlyPlacement && (productDNA?.is_pure_storytelling || bridging?.campaign_type === 'pure_storytelling' || isBridgingExplicitlyNone || (!isBridgingActive && !productName)));
  const visualMode = bridgeInputs.visualMode;
  const productFilenameDeclare = bridging?.productFilenameDeclare || bridging?.product_filename_declare || "";

  const toneBlock = toneInstruction ? `## GAYA BAHASA & TARGET DEMOGRAFI AUDIENS\n${toneInstruction}\n\n` : '';
  const directiveBlock = aiDirective ? `## AI DIRECTIVE / INTERNAL GUARDRAIL\n${aiDirective}\nCRITICAL: Directive ini instruksi kontrol internal. DILARANG mengutip atau membacakannya di voiceover, CTA, dan caption. Namun aturan visual di dalamnya (lokasi, sudut kamera, larangan visual) WAJIB DITERAPKAN pada storyboard dan prompt visual.\n\n` : '';
  const outroBlock = mandatoryOutroLine ? `## MANDATORY OUTRO CONTRACT\nKhusus pada adegan terakhir (Scene #${targetClipsCount}), naskah voiceover ("narration_transcript") WAJIB diakhiri tepat dengan kalimat ucapan: "${mandatoryOutroLine}".\n\n` : '';
  const customBlock = customInstruction ? `## CUSTOM INSTRUCTIONS / PERMINTAAN KHUSUS\n${customInstruction}\n\n` : '';

  // Resolve VSO details using presets
  let vsoSection = "";
  let targetWardrobe = "modest clothing";
  let targetLighting = "soft natural light";
  let targetCharacter = "a graceful Muslimah";
  let targetEnvironment = "";
  let targetNegative = "";

  const isWarmHomeRecipe = isWarmHomeCampaignConfig(aesthetics, vso, bridging);
  const envPolicy = vso?.structured?.environment?.policy || vso?.environment_policy || vso?.environmentPolicy;
  const vsoEnvText = vso?.environmentPrompt || vso?.environment_prompt || vso?.resolved?.environment_prompt || '';
  const fallbackLoc = vso?.structured?.environment?.fallback_location || '';
  // planner_driven: Multiplier tidak punya Scene Brief, jadi model memilih lokasi per klip sesuai babak cerita.
  const targetEnvInstruction = envPolicy === 'planner_driven'
    ? `[Per-clip location chosen from this scene's story beat: hook/problem clip = the place where the problem happens (named or implied in the hook line); preparation clips = home kitchen zone; final result clip = where the result is enjoyed. Never prepare food outdoors. Use "${fallbackLoc}" only if the beat implies no place.]`
    : (vsoEnvText || (isWarmHomeRecipe ? WARM_HOME_DEFAULTS.environment : '[Location/Setting]'));
  const targetLightInstruction = (vso?.lightingStyleCustom || vso?.lighting_style_custom || vso?.resolved?.lighting_prompt)
    ? (vso.lightingStyleCustom || vso.lighting_style_custom || vso.resolved.lighting_prompt)
    : (isWarmHomeRecipe ? WARM_HOME_DEFAULTS.lighting : '[Lighting Mood/Ambiance]');

  const isEnvironmentOnly = isEnvironmentObjectOnlyVisualConfig({
    visualOverrides: vso,
    structured: vso?.structured || vso,
  });

  if (vso?.isVsoActive) {
    const targetConcept = isEnvironmentOnly ? 'environment_object_only' : (vso.characterConcept || vso.character_concept || "faceless");
    const subjectDemo = vso.subjectDemographic || vso.subject_demographic || "syari_classic";

    const structuredWardrobe = vso.structured?.wardrobe || null;
    let lockedWardrobeColor = vso.resolvedWardrobeColor || vso.resolved_wardrobe_color || vso.resolved?.wardrobe_color_label || '';
    const customWardrobe = vso.wardrobeStyleCustom || vso.wardrobe_style_custom || vso.resolved?.wardrobe_prompt;
    if ((vso.wardrobe_style === "custom" || vso.wardrobeStyle === "custom" || customWardrobe) && customWardrobe) {
      targetWardrobe = customWardrobe;
      if (!lockedWardrobeColor && !isEnvironmentOnly && Array.isArray(structuredWardrobe?.palette) && structuredWardrobe.palette.length > 0) {
        const seed = vso.stable_seed || `${aesthetics?.campaign_id || bridging?.targetProductId || 'mult'}:${rowIndex}`;
        const picked = resolveVideoVariety(seed, {
          paletteEntries: structuredWardrobe.palette,
          sleevePolicy: structuredWardrobe.sleeve_policy || 'wrists_covered'
        });
        lockedWardrobeColor = picked.wardrobeColorLabel || '';
        if (lockedWardrobeColor && !targetWardrobe.toLowerCase().includes(lockedWardrobeColor.toLowerCase())) {
          const cleaned = targetWardrobe.replace(/\s+or\s+(?:a\s+)?(?:clean\s+minimalist\s+|plain\s+)?athletic\s+top\b/gi, '').trim();
          targetWardrobe = `solid plain ${lockedWardrobeColor} color — ${cleaned}, strictly identical ${lockedWardrobeColor} garment color across all scenes`;
        }
      }
    } else {
      let wardrobeStyleVal = vso.wardrobeStyle || vso.wardrobe_style || 'random';
      if (wardrobeStyleVal === 'sequential') {
        const GROUPS = {
          syari_classic: ['amber_terracotta', 'mocca_caramel', 'warm_grey', 'sage_muted', 'lavender_lilac', 'butter_yellow', 'teal_navy', 'olive_modern', 'mahogany_maroon', 'cloud_dancer'],
          southeast_asian_male: ['male_terracotta', 'male_caramel', 'male_khaki_tan', 'male_navy_blue', 'male_forest_green', 'male_charcoal', 'male_burgundy', 'male_sage_muted', 'male_steel_blue', 'male_cloud_dancer'],
          caucasian_male: ['male_terracotta', 'male_caramel', 'male_khaki_tan', 'male_navy_blue', 'male_forest_green', 'male_charcoal', 'male_burgundy', 'male_sage_muted', 'male_steel_blue', 'male_cloud_dancer'],
          stylized_3d_muslimah: ['3d_fem_emerald', '3d_fem_pastel_pink', '3d_fem_jetblack', '3d_fem_mocca'],
          stylized_3d_male: ['3d_male_tan_knit', '3d_male_sage_jacket', '3d_male_charcoal_tshirt', '3d_male_terracotta_flannel'],
          stylized_3d_duo: ['3d_duo_earth', '3d_duo_contrast', '3d_duo_monochrome', '3d_duo_pastel', '3d_duo_cool']
        };
        const catalog = GROUPS[subjectDemo] || GROUPS.syari_classic;
        const key = catalog[Math.max(0, Number(rowIndex) || 0) % catalog.length];
        wardrobeStyleVal = key;
      } else if (wardrobeStyleVal === 'random') {
        const keys = Object.keys(WARDROBE_PRESETS);
        wardrobeStyleVal = keys[Math.floor(Math.random() * keys.length)];
      }
      targetWardrobe = WARDROBE_PRESETS[wardrobeStyleVal] || wardrobeStyleVal || "modest clothing";
    }

    const customLighting = vso.lightingStyleCustom || vso.lighting_style_custom || vso.resolved?.lighting_prompt;
    if ((vso.lighting_style === "custom" || vso.lightingStyle === "custom" || customLighting) && customLighting) {
      targetLighting = customLighting;
    } else {
      let lightingStyleVal = vso.lightingStyle || vso.lighting_style || 'random';
      if (lightingStyleVal === 'random') {
        const keys = Object.keys(LIGHTING_PRESETS);
        lightingStyleVal = keys[Math.floor(Math.random() * keys.length)];
      }
      targetLighting = LIGHTING_PRESETS[lightingStyleVal] || lightingStyleVal || "soft natural light";
    }

    const rawTargetCharacter = (vso.subjectDemographicCustom || vso.subject_demographic_custom || vso.resolved?.subject_prompt)
      ? (vso.subjectDemographicCustom || vso.subject_demographic_custom || vso.resolved?.subject_prompt)
      : (DEMOGRAPHIC_PRESETS[subjectDemo] || subjectDemo || "a graceful Muslimah");
    targetCharacter = lockedWardrobeColor && !isEnvironmentOnly
      ? rawTargetCharacter.replace(/\s+or\s+(?:a\s+)?(?:clean\s+minimalist\s+|plain\s+)?athletic\s+top\b/gi, '').trim()
      : rawTargetCharacter;

    const facelessMode = vso?.structured?.subject?.faceless_mode || '';
    const faceVisibilityPolicy = vso?.structured?.guardrails?.face_visibility || '';
    const isFacelessGuarded = !isEnvironmentOnly && (
      targetConcept === 'faceless' ||
      faceVisibilityPolicy === 'prohibited' ||
      facelessMode === 'hands_only' ||
      facelessMode === 'back_view'
    );
    const facelessActionRule = isFacelessGuarded
      ? `- FACELESS CROP & GESTURE RULE: Frame every live-action shot chest-down from mid-torso/forearms to hands on the tabletop with upper frame edge below collarbones (never head/neck/face height). FORBIDDEN actions that pull faces into frame: "toast", "cheerful toast", "drinking to camera", or raising glasses toward face height — keep glasses/jars at tabletop level.`
      : '';

    targetEnvironment = vso.environmentPrompt || vso.environment_prompt || vso.resolved?.environment_prompt || "";
    targetNegative = vso.negativePrompt || vso.negative_prompt || vso.resolved?.negative_prompt || "";

    // Deteksi kapabilitas Dual-Realm (3D Bio-Cellular / Biomedical Simulation)
    const visualSignatureText = vso?.visualSignature || aesthetics?.visualSignature || aesthetics?.visual_signature || '';
    const mechanismSnapshot = vso?.mechanismSnapshot || null;
    const structuredVI = vso?.structured || null;
    const has3dSimulation = Boolean(
      /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(visualSignatureText) ||
      /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(structuredVI?.style?.custom_description || '') ||
      (structuredVI?.mode_routing?.mechanism && structuredVI.mode_routing.mechanism !== 'culinary_cinematic') ||
      mechanismSnapshot
    );

    let simulationGuidance = "";
    if (has3dSimulation) {
      const simulationDesc = mechanismSnapshot?.style_prompt || 
        (visualSignatureText.match(/(?:High-end|High-tech|Photorealistic|Cinematic)?\s*3D\s*(?:bio-cellular|biomedical|cellular|medical|simulation)[^.]+\./i)?.[0] || visualSignatureText || 'High-end 3D bio-cellular CGI simulations of soft organ tissue healing during pathology mechanisms.');

      simulationGuidance = `
🚨 DUAL-REALM NARRATIVE ORCHESTRATION MANDATE:
Brand ini memiliki kapabilitas visual hibrida (Dua Alam Visual yang saling melengkapi):
1. **REALM 1: PHYSICAL WORKSPACE & PREPARATION (Studio Fisik / Meja Peracikan / Workspace)**
   - Lingkungan: ${targetEnvInstruction}
   - Pencahayaan: ${targetLightInstruction}
   - Fungsi: Menampilkan bahan-bahan mentah alami, penakaran, penyangraian, penumbukan, pengadukan, dan aplikasi fisik di dunia nyata.
2. **REALM 2: SCIENTIFIC / 3D BIO-CELLULAR SIMULATION (Alam Penampang Sel & Mekanisme Biologis)**
   - Visual Style: ${simulationDesc}
   - Lingkungan: Scientific 3D CGI simulation void, micro-cellular translucency, cinematic biological lighting.
   - Fungsi: Menjelaskan MASALAH KESEHATAN, PATOLOGI, KERUSAKAN JARINGAN/SEL/FOLIKEL akibat zat berbahaya, serta mekanisme kerja internal saat nutrisi/herbal bekerja.

🔥 ATURAN ORKESTRASI DINAMIS (INTELLIGENT MODALITY SWITCHING):
- Jika sebuah adegan membahas PROBLEM / PENYEBAB KERUSAKAN / PATOLOGI / CARA KERJA SELULER:
  Alihkan adegan tersebut ke **REALM 2 (3D Bio-Cellular / Biomedical CGI)** untuk memperlihatkan animasi mikroskopis yang kredibel dan memukau.
- Jika sebuah adegan membahas RESEP / BAHAN BAKU / PENGOLAHAN / METODE APLIKASI:
  Gunakan **REALM 1 (Physical Workspace / Meja Studio)** untuk keindahan tactile craft.
- DILARANG memaksakan seluruh adegan berada di atas meja jika ada adegan yang membahas problem biologis atau mekanisme seluler!
`;
    }

    const locationConsistencyMandate = has3dSimulation
      ? `- REALM CONTINUITY: All physical tabletop clips must maintain identical studio workspace aesthetics. All 3D bio-cellular simulation clips must maintain consistent scientific CGI rendering quality. Cinematic cutaways between Realm 1 and Realm 2 are explicitly permitted.`
      : (envPolicy === 'planner_driven'
          ? `- LOCATION LOGIC: Location must follow the story beat per clip (e.g. hook in office/bedroom, preparation in kitchen, result/enjoyment at desk/dining area). Maintain talent identity and lighting style, but let setting shift logically between scenes.`
          : `- LOCATION CONSISTENCY: The background setting (Environment/Location) must be uniform across all visual prompts. Do not switch locations abruptly between clips (e.g., stay within the same studio tabletop theme across all scenes).`);

    vsoSection = isEnvironmentOnly ? `
🚨 VISUAL IDENTITY MANDATE (ENVIRONMENT & OBJECT ONLY — ZERO HUMAN):
- Subject Mode: environment_object_only (Ruangan, Furnitur & Objek Saja — 0 manusia, 0 tangan, 0 jari, 0 bayangan/siluet orang, 0 baju/lengan)
- Lighting Ambiance: ${targetLighting}
${targetEnvironment && envPolicy !== 'planner_driven' ? `- Environment / Setting Lock: ${targetEnvironment}` : (envPolicy === 'planner_driven' ? `- Environment / Setting: Dynamic per-clip setting following story beat (fallback: ${fallbackLoc || 'serene warm lived-in home interior'})` : '')}
${targetNegative ? `- Strict Negative Guardrails / Prohibited: ${targetNegative}` : ''}
${locationConsistencyMandate}
${buildZeroHumanActionTranslationBlock()}
` : `
🚨 VISUAL IDENTITY MANDATE:
- Character Concept: ${targetConcept}
- Subject Demographic: ${targetCharacter}
- Wardrobe / Pakaian: ${targetWardrobe}
- Lighting Ambiance: ${targetLighting}
${targetEnvironment && envPolicy !== 'planner_driven' ? `- Environment / Setting Lock: ${targetEnvironment}` : (envPolicy === 'planner_driven' ? `- Environment / Setting: Dynamic per-clip setting following story beat (fallback: ${fallbackLoc || 'warm natural home setting'})` : '')}
${targetNegative ? `- Strict Negative Guardrails / Prohibited: ${targetNegative}` : ''}
- WARDROBE CONSISTENCY: The color, texture, and style of the wardrobe must be IDENTICAL across all visual prompts${lockedWardrobeColor ? ` (MANDATORY LOCKED COLOR FOR THIS ENTIRE VIDEO: strictly "${lockedWardrobeColor}" only — never switch shirt colors or garment cuts between clips)` : ''}.
${facelessActionRule ? `${facelessActionRule}\n` : ''}${locationConsistencyMandate}
${simulationGuidance}
`;
  } else if (isEnvironmentOnly) {
    vsoSection = buildZeroHumanActionTranslationBlock();
  }

  const productTruthVal = isPureStorytelling ? "" : (productDNA?.product_truth || productDNA?.clean_photo_t2i_prompt || productDNA?.t2i_prompt || "");
  const geometricTruthVal = isPureStorytelling ? "" : (productDNA?.geometric_truth || productDNA?.i2v_action_prompt || productDNA?.packaging_type || "");

  const multiplierProductTruthSpan = hasMultiSegmentBridge
    ? formatProductClipRanges(bridgePlan, { lang: 'en', style: 'prose' })
    : `Clip ${bridgeAtClip} to ${Math.min(productEndClip, targetClipsCount)}`;

  const productTruthLockSection = (productTruthVal || geometricTruthVal)
    ? `
🚨 MANDATORY PRODUCT TRUTH & GEOMETRIC TRUTH CONTRACT:
You MUST use the exact verified product physics below for all bridging clips (${multiplierProductTruthSpan}). DO NOT HALLUCINATE OR ALTER THE PACKAGING SHAPE:
- MANDATORY PRODUCT TRUTH (T2I Start Frame): "${productTruthVal || 'Official registered product packaging'}"
- MANDATORY GEOMETRIC TRUTH (I2V Motion): "${geometricTruthVal || 'Authentic container shape & surface physics'}"
`
    : '';

  const clipDuration = Number(aesthetics?.clipDuration || aesthetics?.clip_duration) || 8;
  const pacingCount = getMicroPacingSegmentCount(clipDuration);
  const kineticPacing = isWarmHomeRecipe
    ? buildWarmHomeMicroPacing(clipDuration)
    : getMicroPacingTemplate(clipDuration, false, { actionPlaceholder: '[Kinetic Move]', hasTransitionLock: true });
  const actionPacing = isWarmHomeRecipe
    ? buildWarmHomeMicroPacing(clipDuration)
    : getMicroPacingTemplate(clipDuration, false, { actionPlaceholder: '[Action]', hasTransitionLock: true });
  const genericPacing = isWarmHomeRecipe
    ? buildWarmHomeMicroPacing(clipDuration)
    : getMicroPacingTemplate(clipDuration, false, { actionPlaceholder: '...', hasTransitionLock: false });

  const targetAr = aesthetics?.aspectRatio || '9:16';

  const cam = vso?.structured?.camera || {};
  const camFaceProhibited = !isEnvironmentOnly && (
    vso?.structured?.guardrails?.face_visibility === 'prohibited' ||
    vso?.structured?.subject?.faceless_mode === 'hands_only' ||
    vso?.structured?.subject?.faceless_mode === 'back_view' ||
    (vso?.characterConcept || vso?.character_concept || 'faceless') === 'faceless'
  );
  const resolveOpticsAngle = () => {
    if (cam.framing === 'hands_closeup') {
      return cam.perspective === 'first_person'
        ? 'first-person POV close-up angled downward at hands and tabletop action, blurred room context visible ahead'
        : 'eye-level close-up on hands and the action, room context visible behind';
    }
    if (cam.framing === 'back_view' || cam.framing === 'over_shoulder_faceless' || vso?.structured?.subject?.faceless_mode === 'back_view') {
      return 'rear 180-degree over-the-shoulder shot positioned directly behind the subject facing away toward the workspace, room context visible ahead';
    }
    if (cam.perspective === 'first_person') {
      return 'first-person POV angled-down close-up looking from chest height down at hands working on the tabletop, blurred room context visible behind the counter';
    }
    if (cam.framing === 'forearms_and_hands' || cam.framing === 'crop_below_neck' || camFaceProhibited) {
      return 'angled-down chest-down tabletop close-up focused on forearms and hands working on the counter, blurred room context visible behind the tabletop, upper frame cropped below collarbones';
    }
    return 'eye-level medium shot showing the room context';
  };
  const opticsFromVI = cam.lens_look
    ? `(Angle: ${resolveOpticsAngle()}), (Lens: ${cam.lens_look.replace(/_/g, ' ')}, ${cam.depth_of_field || 'medium'} depth of field)`
    : null;
  const { audioEngineMode, isNoVoMode, noVoAudioBed, onScreenTextMode } = resolvePromptAudioEngineConfig(audio, aesthetics);
  const targetOpticsInstruction = isWarmHomeRecipe
    ? `(Angle: [Shot type A-E extreme close framing, 70-100% frame fill, never a wide shot]), (${WARM_HOME_DEFAULTS.optics})`
    : ((vso?.opticsPrompt || vso?.optics_prompt || vso?.resolved?.optics_prompt)
      || (envPolicy === 'planner_driven' ? opticsFromVI : null)
      || '(Angle: Top-down 45-degree tabletop macro / tight overhead culinary framing), (Shot on Phase One XF IQ4 (150MP), 100mm Macro Food Photography lens, soft appetizing shallow depth of field)');
  const warmHomeMandateSection = isWarmHomeRecipe
    ? `\n\n${buildMultiplierWarmHomeMandate({ clipDuration, targetClips: targetClipsCount, isNoVo: isNoVoMode })}`
    : '';

  const targetAnchorInstruction = (targetCharacter && targetCharacter !== 'a graceful Muslimah')
    ? targetCharacter
    : '[Subject Demographic]';

  const targetWardrobeInstruction = (targetWardrobe && targetWardrobe !== 'modest clothing')
    ? targetWardrobe
    : '[Wardrobe/Attire Details]';

  const targetSubjectOrSpaceTuple = isEnvironmentOnly
    ? `(Presence Truth: Zero Humans — no people, no hands, no fingers, no silhouette, no human clothing), (Space & Object Composition: [Curated architectural surfaces, decor, textures, and product in space])`
    : `(Anchor: ${targetAnchorInstruction}), (Wardrobe: ${targetWardrobeInstruction})`;
  const kineticExample = isEnvironmentOnly
    ? 'linen curtain swaying softly in morning breeze, warm sunlight gliding across wood and ceramic surfaces'
    : 'spatula folding ganache, silver tines flaking crumb';
  const realm1KineticExample = isEnvironmentOnly
    ? 'sunlight beams shifting slowly across natural wood table, soft mist rising gently'
    : 'hands pouring warm chocolate ribbon, spatula stirring herbs';
  const noProductKineticExample = isEnvironmentOnly
    ? 'soft breeze rippling sheer curtain beside ceramic vessel, dust motes glowing in sunlight'
    : 'hands pouring warm chocolate ribbon, knife slicing cleanly through dense cake crumb';

  const visualSignatureTextOuter = vso?.visualSignature || aesthetics?.visualSignature || aesthetics?.visual_signature || '';
  const structuredVIOuter = vso?.structured || null;
  const has3dSimulationOuter = Boolean(
    /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(visualSignatureTextOuter) ||
    /3d\s*(bio-cellular|biomedical|cellular|medical|simulation|organ|tissue|synapse|receptor)/i.test(structuredVIOuter?.style?.custom_description || '') ||
    (structuredVIOuter?.mode_routing?.mechanism && structuredVIOuter.mode_routing.mechanism !== 'culinary_cinematic') ||
    vso?.mechanismSnapshot
  );

  const hasNonProductClips = isPureStorytelling || bridgePlan.productClips.length < targetClipsCount;
  const hasMotorApplianceContext = /\b(blender|chopper|food\s*processor|stand\s*mixer|hand\s*mixer|juicer|air\s*fryer)\b/i.test(
    `${productDNA?.product_name || ''} ${productDNA?.product_description || ''} ${JSON.stringify(originalStoryboard || [])}`
  );
  const applianceCompletenessRule = hasMotorApplianceContext
    ? `\n- **Kelengkapan Alat Listrik Dapur (APPLIANCE COMPLETENESS)**: Jika adegan memakai blender, chopper, food processor, atau stand mixer, \`t2i_prompt\` / \`t2v_prompt\` pada \`(Cookware Truth: ...)\` WAJIB menyebut unit lengkap beserta dudukan mesin motor (\`matte electric motor base with control dial\`) dan tutup terpasang rapat (\`fitted lid\`) saat alat beroperasi — jangan hanya menyebut wadah/gelasnya saja tanpa mesin, kecuali saat adegan menuang dari wadah yang dilepas.`
    : '';
  const outsideProductParts = [];
  if (bridgeAtClip > 1) outsideProductParts.push(`Klip sebelum ke-${bridgeAtClip}`);
  if (Math.min(productEndClip, targetClipsCount) < targetClipsCount) outsideProductParts.push(`sesudah ke-${Math.min(productEndClip, targetClipsCount)}`);
  const nonProductIntroLabel = isPureStorytelling
    ? `Untuk seluruh adegan (Klip 1 s.d. ${targetClipsCount}):`
    : (hasMultiSegmentBridge
      ? 'Untuk seluruh klip non-produk (zona pre, gap, dan post — DILARANG menampilkan kemasan produk):'
      : `Untuk klip di luar rentang produk (${outsideProductParts.join(' atau ')}):`);

  const visualModeInstructions = visualMode === 'hybrid_lock'
    ? `
${productTruthLockSection}
🚨 VISUAL MODE: HYBRID LOCK (DOUBLE-PASS) & STRUCTURED LAYERED PROMPT MANDATE (V10 OPTICS STANDARD):
Karena kampanye ini dikonfigurasi dalam mode "hybrid_lock", maka seluruh klip (Klip 1 hingga Klip ${targetClipsCount}) wajib menggunakan model Double-Pass (T2I + I2V) demi konsistensi detail visual yang sangat tinggi.
Oleh karena itu:
1. Anda WAJIB mengisi "t2i_prompt" (start frame image) dan "i2v_prompt" (camera/subject motion) untuk SETIAP klip (Klip 1 s.d. Klip ${targetClipsCount}).
2. Anda DILARANG mengisi "t2v_prompt" (kosongkan key tersebut / isi dengan "").

${!isPureStorytelling ? `${hasMultiSegmentBridge ? `Untuk klip dalam segmen produk target (${formatProductClipRanges(bridgePlan, { lang: 'id', style: 'short' })}):` : `Untuk klip dalam rentang pembahasan produk target (Klip ke-${bridgeAtClip} hingga Klip ke-${Math.min(productEndClip, targetClipsCount)}):`}
- Use the declared filename "${productFilenameDeclare}" inside your "t2i_prompt" to refer to the product reference photo.
- **t2i_prompt** MUST follow this structured layered format (written in English as a single line, NO newlines):
  (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: OPTICS] ${targetOpticsInstruction}. [LAYER 2: ${isEnvironmentOnly ? 'SPACE, OBJECT & VISUAL TRUTH' : 'SUBJECT, COOKWARE & VISUAL TRUTH'}] ${targetSubjectOrSpaceTuple}, (Food Truth: [Current physical state, color, glossiness, and texture of the ingredients/dish in this scene]), (Cookware Truth: [Specific artisanal vessel, pan, blender, or utensil from the locked aesthetic palette]), (Product Truth: ${productTruthVal ? productTruthVal : `High fidelity photography of registered filename "${productFilenameDeclare}"`}, geometry_lock: DO NOT HALLUCINATE. Maintain exact aspect ratio, packaging shape, and label text. No morphing edges. Details: [Product geometry/label details] made of [Material Physics]). [LAYER 3: SCENE & LIGHT] (Location: ${targetEnvInstruction}), (Lighting: ${targetLightInstruction}). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Precise mid-action kinetic movement, e.g. ${kineticExample}]).
- **i2v_prompt** MUST follow this structured layered format (written in English as a single line, NO newlines):
  (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Generated start frame image]), (Consistency: MAX). (Geometric Truth: ${geometricTruthVal ? geometricTruthVal : '[Consistency of subject/product]'}). [LAYER 2: MICRO-PACING & ACTION] ${kineticPacing} [LAYER 3: SFX] SFX: [SFX description, e.g. whoosh, ambient sizzle].` : ''}

${!hasNonProductClips ? '' : `${nonProductIntroLabel}
${has3dSimulationOuter ? `- **t2i_prompt** MUST follow the structured layered format based on scene realm (written in English as a single line, NO newlines):
  * UNTUK ADEGAN FISIK/MEJA PERACIKAN (REALM 1):
    (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: OPTICS] ${targetOpticsInstruction}. [LAYER 2: ${isEnvironmentOnly ? 'SPACE, OBJECT & VISUAL TRUTH' : 'SUBJECT, COOKWARE & VISUAL TRUTH'}] ${targetSubjectOrSpaceTuple}, (Food Truth: [Current physical state, color, glossiness, and texture of the ingredients/dish in this scene]), (Cookware Truth: [Specific artisanal vessel, pan, blender, or utensil from the locked aesthetic palette]), (Geometric Truth: ${isPureStorytelling ? 'strictly no product shown, strictly generic unbranded jars/glassware only' : 'strictly no product shown'}). [LAYER 3: SCENE & LIGHT] (Location: ${targetEnvInstruction}), (Lighting: ${targetLightInstruction}). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Precise mid-action kinetic movement, e.g. ${realm1KineticExample}]).
  * UNTUK ADEGAN SIMULASI 3D BIO-CELLULAR / PROBLEM / PATOLOGY (REALM 2):
    (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: OPTICS] (Angle: Extreme macro cellular / microscopic biomedical cross-section framing, shallow depth of field, 8K scientific visualization). [LAYER 2: 3D BIO-CELLULAR & ANATOMICAL TRUTH] (Subject: 3D CGI simulation of [organ/tissue/follicle/cell]), (Pathology/Action: [Biological state, oxidative stress, chemical cuticle damage, or cellular healing]), (Texture: [3D cellular translucency with organic depth]), (Geometric Truth: strictly no product shown). [LAYER 3: SCENE & LIGHT] (Location: Scientific 3D simulation void, dark charcoal background with subtle bioluminescent organic glow), (Lighting: Directional volumetric biological rim lighting, 3500K warm accents). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Microscopic chemical particles permeating cell barrier / cellular recovery pulse]).
- **i2v_prompt** MUST follow this structured layered format (written in English as a single line, NO newlines):
  (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Generated start frame image]), (Consistency: MAX). (Geometric Truth: strictly no product shown). [LAYER 2: MICRO-PACING & ACTION] ${kineticPacing} [LAYER 3: SFX] SFX: [SFX description, e.g. whoosh, ambient sizzle, biological hum].` : `- **t2i_prompt** MUST follow this structured layered format (written in English as a single line, NO newlines):
  (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: OPTICS] ${targetOpticsInstruction}. [LAYER 2: ${isEnvironmentOnly ? 'SPACE, OBJECT & VISUAL TRUTH' : 'SUBJECT, COOKWARE & VISUAL TRUTH'}] ${targetSubjectOrSpaceTuple}, (Food Truth: [Current physical state, color, glossiness, and texture of the ingredients/dish in this scene]), (Cookware Truth: [Specific artisanal vessel, pan, blender, or utensil from the locked aesthetic palette]), (Geometric Truth: ${isPureStorytelling ? 'strictly no product shown, strictly generic unbranded jars/glassware only' : 'strictly no product shown'}). [LAYER 3: SCENE & LIGHT] (Location: ${targetEnvInstruction}), (Lighting: ${targetLightInstruction}). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [Precise mid-action kinetic movement, e.g. ${noProductKineticExample}]).
- **i2v_prompt** MUST follow this structured layered format (written in English as a single line, NO newlines):
  (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: [Generated start frame image]), (Consistency: MAX). (Geometric Truth: strictly no product shown). [LAYER 2: MICRO-PACING & ACTION] ${kineticPacing} [LAYER 3: SFX] SFX: [SFX description, e.g. whoosh, ambient sizzle].`}`}
`
    : `
🚨 VISUAL MODE: PURE T2V & STRUCTURED LAYERED PROMPT MANDATE:
For ALL clips, fill "t2v_prompt" using the structured layered format below. Leave "t2i_prompt" and "i2v_prompt" empty ("").
- **t2v_prompt** MUST follow this structured layered format (written in English as a single line, NO newlines):
  (VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 0: ${isEnvironmentOnly ? 'SPACE & OBJECT TRUTH' : 'VISUAL TRUTH & ANCHORS'}] ${targetSubjectOrSpaceTuple}, (Food Truth: [Current state, color, and texture of food]), (Cookware Truth: [Vessel/utensil from locked palette]), (Geometric Truth: ${isPureStorytelling ? 'strictly no commercial product shown, unbranded generic containers only' : '[Shape consistency]'}). [LAYER 1: SCENE & OPTICS] ${targetOpticsInstruction}, (Location: ${targetEnvInstruction}), (Lighting: ${targetLightInstruction}). [LAYER 2: MICRO-PACING & ACTION] ${actionPacing} [LAYER 3: SFX] SFX: [SFX description].
`;

  const narrativeMode = aesthetics?.narrativeMode || aesthetics?.narrative_mode || 'Storytelling';
  const visualStyle = aesthetics?.visualStyle || aesthetics?.visual_style_preset || aesthetics?.visual_style || 'Cinematic';
  const faceVisibility = aesthetics?.faceVisibility || aesthetics?.face_visibility || 'Faceless';
  const wordsPerClip = aesthetics?.wordsPerClip || aesthetics?.words_per_clip || '17-19 kata';
  const angleTitle = bridging?.angleTitle || bridging?.angle_title || '';

  const directShowcaseActive = voProductMention === 'full' && isDirectShowcaseMode({
    narrativeMode,
    bridgeAtClip,
    targetClips: targetClipsCount,
    isBridgingActive: !isPureStorytelling && isBridgingActive
  });

  const dynamicStoryCurve = !isPureStorytelling
    ? buildDynamicStoryCurveGuideline({
        campaignKind: 'multiplier',
        targetClips: targetClipsCount,
        bridgeAtClip,
        bridgeDurationClips,
        bridgePlan,
        narrativeMode,
        language: targetLanguage,
        targetAudience: targetDemographicCustom || targetDemographic || '',
        objective: angleTitle || '',
        voProductMention
      })
    : '';

  const voBridgeRulePoint2 = voProductMention !== 'full'
    ? `2. **Keseimbangan Jumlah Kata (${wordsPerClip})**: Tulis kalimat lisan yang mengalir alami dan sesuai batas "${wordsPerClip}"${voProductMention === 'none' ? ' tanpa menyelipkan nama merek, nama produk, atau kata promosi.' : '.'}`
    : `2. **Keseimbangan Jumlah Kata (${wordsPerClip})**: Jika nama produk lengkap terlalu panjang untuk batas "${wordsPerClip}", gunakan penyebutan merek yang ringkas dan natural sesuai gaya bicara lisan agar tetap tersisa ruang untuk kata kerja dan manfaat tanpa terasa terburu-buru.`;
  const voBridgeRulePoint3 = voProductMention === 'none'
    ? '3. **Narasi Murni Tanpa Pitch Produk (VO Mention: NONE)**: Walaupun produk tampil di visual, naskah voiceover dari Klip 1 hingga selesai WAJIB 100% berfokus pada cerita/resep/edukasi/ASMR tanpa menyebut nama merek, nama SKU, USP jualan, atau CTA produk.'
    : (voProductMention === 'cta_only'
      ? `3. **Narasi Murni + Soft Pointer Akhir (VO Mention: CTA ONLY)**: Klip 1 s.d. ${Math.max(1, targetClipsCount - 1)} dilarang menyebut nama merek/SKU/USP produk; hanya Scene #${targetClipsCount} yang boleh memuat 1 kalimat pointer netral (cek keranjang/link bio) tanpa hard-sell.`
      : (directShowcaseActive
        ? '3. **Direct Instant Showcase (Produk di Klip 1)**: Langsung kaitkan visual produk di detik pertama (unboxing / try-on / reveal) dengan rasa penasaran atau keunikan utamanya secara natural tanpa bertele-tele, lalu tutup dengan bukti detail + soft CTA di akhir.'
        : '3. **Jembatan Kognitif Alami (Anti Hard-Sell Mendadak)**: Sebelum nama produk disebutkan di klip pivot, narasi harus terlebih dahulu membangun alasan logis atau konteks kategori/solusi secara halus sehingga kemunculan produk terasa seperti rekomendasi tulus yang relevan dengan hook pembuka.'));

  const sentenceIntegrityAndToneContract = `
🚨 ATURAN KUALITAS NASKAH SUARA (STRICT SENTENCE INTEGRITY & SMOOTH BRIDGING):
1. **Kalimat Utuh Per Klip (NO ELLIPSIS SPLITTING)**: Setiap "narration_transcript" pada satu klip WAJIB berupa minimal satu kalimat atau klausa mandiri yang selesai secara tata bahasa (memiliki makna lengkap saat didengarkan terpisah oleh TTS). DILARANG KERAS memotong satu kalimat di tengah jalan menggunakan tanda elipsis ("...") lalu menyambungnya di awal klip berikutnya.
${voBridgeRulePoint2}
${voBridgeRulePoint3}`;

  const multiplierZoningContract = (!isPureStorytelling && isBridgingActive)
    ? buildBridgeZoningContract(bridgePlan, {
        mode: 'multiplier',
        productName,
        productUsp,
        mandatoryOutroLine,
        voProductMention,
        productCategoryOrRole: productDNA?.category || ''
      })
    : '';

  const voContractActive = (aesthetics?.vo_content_contract === 'on' || bridging?.vo_content_contract === 'on');
  const langKey = resolveVoLanguage(audio?.targetLanguage || audio?.target_language || aesthetics?.targetLanguage || aesthetics?.target_language || targetLanguage);
  const multiplierSourceRecipeContract = voContractActive
    ? (langKey === 'en'
      ? `\n## 🎯 SOURCE RECIPE CONTRACT (HIGHEST PRIORITY)
Before writing the voiceover script, extract from ORIGINAL STORYBOARD all core ingredients, measurements, and timed steps (soak, simmer, steep, bake, cool, etc.). Add top-level JSON field "source_recipe_lock": {"ingredients":[{"name":"...","amount":"..."}],"timed_steps":["..."]}.
Voiceover rules ("narration_transcript"):
1. MANDATORY: Name EVERY core ingredient with its authentic name. NEVER substitute with "selected ingredients", "natural ingredients", "this herb".
2. Every measurement/duration from source MUST appear in VO OR in top-level array "on_screen_amounts" (short crisp on-screen strings like "1 tbsp fennel seeds", capped cleanly for screen overlay). Key durations (e.g. soak overnight, simmer until reduced by half) MUST be spoken.
3. Ban vague quantities ("enough", "briefly", "a few hours") if source specifies numbers; if source lacks numbers, state an observable completion cue (e.g. "until thick and creamy").
4. ZERO medical/organ cure claims in VO regardless of source video (${VO_MEDICAL_CLAIM_TERMS.slice(0, 12).join(', ')}); replace with neutral sensory comfort (warm, soothing, refreshing flavor) or omit.
5. ${isPureStorytelling || !isBridgingActive || voProductMention === 'none' ? 'ZERO brand or product mentions anywhere in voiceover.' : (voProductMention === 'cta_only' ? 'ZERO brand or product mentions in clips 1..(N-1); final clip allows at most one neutral soft pointer without naming the brand.' : 'Keep product bridging focused ONLY on designated bridging clips while preserving authentic recipe steps.')}
6. Respect words-per-clip and mandatory outro limits by trimming generic mood filler, NEVER by omitting ingredients or measurements.\n`
      : `\n## 🎯 KONTRAK RESEP SUMBER (PRIORITAS TERTINGGI)
Sebelum menulis naskah, ekstrak dari ORIGINAL STORYBOARD semua bahan inti, takaran, dan langkah berdurasi (rendam, rebus, diamkan, dinginkan, panggang, dsb). Tambahkan field JSON tingkat atas "source_recipe_lock": {"ingredients":[{"name":"...","amount":"..."}],"timed_steps":["..."]}.
Aturan naskah suara ("narration_transcript"):
1. WAJIB menyebut SEMUA bahan inti dengan nama aslinya. DILARANG mengganti dengan "bahan pilihan", "bahan alami", "rempah ini".
2. Setiap takaran/durasi di sumber WAJIB muncul, di naskah suara ATAU di field "on_screen_amounts" (array string pendek, akan ditampilkan sebagai teks layar). Durasi kunci (mis. rendam semalaman, rebus sampai menyusut setengah) WAJIB diucapkan.
3. Dilarang "secukupnya", "sebentar", "beberapa jam" jika sumber punya angka; jika sumber tidak punya angka, sebut tanda selesai yang terlihat (mis. "sampai seperti krim").
4. DILARANG klaim medis di naskah suara, apa pun yang ada di sumber: ${VO_MEDICAL_CLAIM_TERMS.join(', ')}. Ganti dengan manfaat pengalaman yang netral (hangat di perut, segar, rasa) atau hilangkan.
5. ${isPureStorytelling || !isBridgingActive || voProductMention === 'none' ? 'DILARANG menyebut merek/produk apa pun di naskah suara.' : (voProductMention === 'cta_only' ? 'DILARANG menyebut merek/produk di klip 1..(N-1); klip penutup hanya boleh memakai 1 pointer netral tanpa sebut merek.' : 'Jaga penyebutan produk hanya pada segmen bridging dan tetap sebutkan bahan resep secara jujur.')}
6. Batas kata per klip & outro wajib tetap berlaku; hemat kata dengan membuang kalimat suasana, bukan membuang bahan/takaran.\n`)
    : '';
  const multiplierContractSchemaFields = voContractActive
    ? `  "source_recipe_lock": { "ingredients": [{ "name": "...", "amount": "..." }], "timed_steps": ["..."] },\n  "on_screen_amounts": ["Takaran singkat layar, mis: 1 sdm madu murni"],\n`
    : '';

  const pureNarrativeMandateBlock = `
🚨 ATURAN GAYA NARASI & FORMULA VIRAL (NARRATIVE MODE MANDATE${isPureStorytelling ? ' - TANPA PRODUK' : ` - VISUAL ONLY PLACEMENT / VO: ${voProductMention.toUpperCase()}`}):
Anda wajib menyusun naskah voiceover baru ("narration_transcript") untuk versi REMAKE sesuai dengan Narrative Mode: "${narrativeMode}" dengan ketentuan:
- **Storytelling (Bercerita / Daily-life / Refleksi)**:
  * Klip 1 (Hook Pembuka): Adaptasi hook pembuka dari video blueprint referensi secara utuh untuk menarik atensi audiens di 3 detik pertama.
  * Klip 2 s/d ${Math.max(2, targetClipsCount - 1)} (Pengembangan Cerita): Melukiskan suasana rutinitas harian secara visual dan detail prosesnya (kronologis). DILARANG KERAS menggunakan kata ganti orang pertama ("aku/gue/kami/saya") dan tanpa tokoh fiktif ("Andi/Siti") untuk menjaga kesan alami dan berbobot. ${voContractActive ? 'Fokus pada langkah yang bisa ditiru: bahan, takaran, durasi, dan tanda selesai.' : 'Fokus pada keindahan proses, estetika visual, dan ketenangan pikiran.'}
  * Klip ${targetClipsCount} (Penutup & Closing): ${voProductMention === 'cta_only' ? 'Penutup cerita yang hangat diikuti maksimal 1 kalimat pointer netral (cek keranjang/link bio) tanpa menyebut nama merek atau USP produk.' : (voProductMention === 'none' ? 'Penutup/kesimpulan yang hangat dari aktivitas/resep tersebut tanpa menyebut merek maupun CTA produk.' : 'Penutup/kesimpulan yang hangat dari aktivitas rutin/refleksi tersebut dan CTA interaksi (save/share) yang relevan.')}
- **Problem-Solution (Masalah & Solusi)**:
  * Klip 1: Hook pembuka berupa keluhan/pertanyaan relatable penonton.
  * Klip 2: Eskalasi emosional pain point ("Capek banget kan...", "Pasti sering ngerasa...", "Berapa kali lo ngerasa...").
  * Klip 3 s/d ${Math.max(3, targetClipsCount - 1)}: Pivot/perkenalan kebiasaan baru atau langkah praktis sebagai penyelesaian masalah secara konkret. Fokus pada efisiensi waktu, kemudahan, dan nilai praktis.
  * Klip ${targetClipsCount}: ${voProductMention === 'cta_only' ? 'Kesimpulan manfaat praktis dan 1 pointer netral akhir tanpa menyebut merek/USP.' : (voProductMention === 'none' ? 'Kesimpulan manfaat praktis tanpa menyebut produk atau CTA jualan.' : 'Kesimpulan manfaat praktis dan CTA rekomendasi tindakan.')}
- **Educational (Tutorial / Penjelasan Faktual)**:
  * Klip 1: Hook fakta mengejutkan atau mitos salah kaprah.
  * Klip 2: Penjelasan konsep/fakta mendalam di balik topik.
  * Klip 3 s/d ${Math.max(3, targetClipsCount - 1)}: Tips teknis dan implementasi praktis terkait topik. Gunakan bahasa informatif, logis, objektif, dan kredibel.
  * Klip ${targetClipsCount}: ${voProductMention === 'cta_only' ? 'Ringkasan pengetahuan dan 1 pointer netral akhir tanpa hard-sell.' : (voProductMention === 'none' ? 'Ringkasan manfaat pengetahuan tanpa menyebut produk atau CTA jualan.' : 'Ringkasan manfaat pengetahuan dan CTA edukasi lanjutan.')}`;

  const narrativeRules = isPureStorytelling
    ? `${pureNarrativeMandateBlock}
${sentenceIntegrityAndToneContract}
`
    : (isBridgingActive
      ? (voProductMention !== 'full'
        ? `
${dynamicStoryCurve}

${pureNarrativeMandateBlock}

${multiplierZoningContract}
${sentenceIntegrityAndToneContract}
`
        : `
${dynamicStoryCurve}

${multiplierZoningContract}
${sentenceIntegrityAndToneContract}
`)
      : `
🚨 DIRECT PLACEMENT RULES (NO BRIDGING):
Adapt the entire storyboard flow to weave the product "${productName}" and its USP ("${productUsp}") seamlessly into the narrative without sounding abrupt.
${sentenceIntegrityAndToneContract}
`);

  const ttsEnabled = !isNoVoMode && Boolean(audio?.enableTts ?? audio?.enable_tts);
  const voiceProv = audio?.voiceProvider || audio?.voice_provider || 'minimax';
  const voicePers = audio?.voicePersona || audio?.voice_persona || 'Indonesian_SweetGirl';
  const voiceSpd = audio?.voiceSpeed || audio?.voice_speed || 1.0;
  const ttsModelQuality = audio?.ttsModelQuality || audio?.tts_model_quality || aesthetics?.tts_model_quality || 'speech-2.8-turbo';
  const glabsEnabled = Boolean(audio?.enableGlabs ?? audio?.enable_glabs);
  const ffmpegEnabled = Boolean(audio?.enableFfmpeg ?? audio?.enable_ffmpeg);
  const effectiveFaceVisibility = isEnvironmentOnly ? 'Zero-Human (Environment & Object Only)' : faceVisibility;
  const noVoNarrativeOverride = isNoVoMode
    ? buildNoVoVisualStorytellingBlock({
        noVoAudioBed,
        onScreenTextMode,
        languageLabel: targetLanguage === 'en-US' ? 'English' : 'Bahasa Indonesia',
      })
    : narrativeRules;

  const workflowSection = `
🚨 WORKFLOW & AUDIO SETTINGS:
- Audio Engine Mode: ${audioEngineMode}${isNoVoMode ? ` (Bed: ${noVoAudioBed}, On-Screen Text: ${onScreenTextMode})` : ''}
- Voiceover (TTS): ${isNoVoMode ? 'Disabled (Mode TANPA VO — kosongkan narration_transcript)' : (ttsEnabled ? `Active (Provider: ${voiceProv}, Model: ${ttsModelQuality}, Persona: ${voicePers}, Speed: ${voiceSpd}x)` : 'Inactive')}
- Video Generation (G-Labs): ${glabsEnabled ? 'Active' : 'Inactive'}
- Smart-Sync Muxing (FFmpeg): ${ffmpegEnabled ? `Active (Sync Option: ${audio?.ffmpegSyncOption || audio?.ffmpeg_sync_option || 'smart_sync'})` : 'Inactive'}
- Target Language: ${languageName}
`;

  const allowMinimaxMicroActing = shouldInjectMinimaxMicroActing({
    enableTts: ttsEnabled,
    voiceProvider: voiceProv,
    ttsModelQuality
  });
  const ttsMandate = allowMinimaxMicroActing ? `\n${MINIMAX_MICRO_ACTING_MANDATE}\n` : "";

  const roleIntro = isPureStorytelling
    ? `Kamu adalah seorang Creative Director & Senior Copywriter di MAKNA Engine.
Tugas kamu adalah mengambil sebuah **Original Storyboard** (hasil dekonstruksi video viral) dan merekayasa ulang (remake) storyboard tersebut menjadi konten narasi/edukasi/storytelling yang segar, berbobot, dan bernilai tinggi TANPA promosi produk jualan.`
    : (voProductMention !== 'full'
      ? `Kamu adalah seorang Creative Director & Senior Copywriter di MAKNA Engine.
Tugas kamu adalah mengambil sebuah **Original Storyboard** (hasil dekonstruksi video viral) dan merekayasa ulang (remake) storyboard tersebut dengan **Visual Product Placement** (produk tampil natural di visual adegan) sambil menjaga naskah Voice-Over tetap organik sesuai aturan \`vo_product_mention: "${voProductMention}"\`.`
      : `Kamu adalah seorang Creative Director & Senior Copywriter di MAKNA Engine.
Tugas kamu adalah mengambil sebuah **Original Storyboard** (hasil dekonstruksi video viral) dan merekayasa ulang (remake) storyboard tersebut untuk mempromosikan **Produk Target Kami**.`);
  const hookType = bridging?.hookType || bridging?.hook_type || bridging?.strategic_archetype || '';
  const hookText = bridging?.hookText || bridging?.hook_text || '';
  const targetPersona = bridging?.targetPersona || bridging?.target_persona || '';
  const emotionalTrigger = bridging?.emotionalTrigger || bridging?.emotional_trigger || '';
  const ctaType = bridging?.ctaType || bridging?.cta_type || '';
  const nicheKbSnippet = bridging?.nicheKbContent || bridging?.niche_kb_content || '';
  const coreProblem = bridging?.core_problem || bridging?.coreProblem || '';
  const categoryCep = bridging?.category_cep || bridging?.categoryCep || '';
  const wsMatrix = bridging?.ws_matrix || bridging?.wsMatrix || '';
  const strategicArchetype = bridging?.strategic_archetype || bridging?.strategicArchetype || '';

  const dataSection = isPureStorytelling
    ? `---
### TOPIK & SUDUT PANDANG CERITA (ORGANIC MONETIZATION - NON-PRODUK):
- Judul / Angle Spesifik: "${angleTitle || productDesc || 'Refleksi mendalam & pesan bernilai tinggi'}"
${coreProblem ? `- Masalah Utama Blueprint (Wajib Diselesaikan Konten): "${coreProblem}"\n` : ''}${strategicArchetype ? `- Strategic Archetype: "${strategicArchetype}"\n` : ''}${categoryCep ? `- Category CEP: "${categoryCep}"\n` : ''}${wsMatrix ? `- W's Matrix Context: "${wsMatrix}"\n` : ''}${targetPersona ? `- Target Persona / Audiens: "${targetPersona}"\n` : ''}${hookType ? `- Tipe Hook Pembuka: "${hookType}"\n` : ''}${hookText ? `- Panduan Hook 0-3s: "${hookText}" (Gunakan atau variasikan hook ini untuk Scene 1)\n` : ''}${emotionalTrigger ? `- Trigger Emosi Utama: "${emotionalTrigger}"\n` : ''}${ctaType ? `- Rekomendasi CTA Interaksi: "${ctaType}"\n` : ''}- Pesan Penutup / Outro: "${productUsp || mandatoryOutroLine || 'Pesan moral penutup / CTA interaksi'}"
${nicheKbSnippet ? `\n### PANDUAN DOMAIN KHUSUS (NICHE KB):\n${nicheKbSnippet}\n` : ''}`
    : `---
### DATA PRODUK TARGET KAMI:
- Nama Produk: "${productName}"
- Deskripsi: "${productDesc}"
- Unique Selling Point (USP): "${productUsp}"${voProductMention !== 'full' ? `\n- Catatan Penting VO (${voProductMention}): Data produk di atas HANYA untuk acuan identitas fisik visual & caption "social_media_package". ${voProductMention === 'none' ? 'DILARANG menyebut nama produk/merek atau USP ini di dalam narration_transcript!' : 'DILARANG menyebut nama merek atau USP ini di dalam narration_transcript (klip terakhir maksimal pointer netral tanpa merek).'}` : ''}${voContractActive ? `\n\n${buildVoProductFactsSeparationSection(productDNA, langKey === 'en' ? 'en-US' : 'id-ID')}` : ''}`;

  const isRecipeActive = Boolean(
    bridging?.generate_recipe === true || bridging?.generate_recipe === 1 || bridging?.generateRecipe ||
    aesthetics?.generate_recipe === true || aesthetics?.generate_recipe === 1 || aesthetics?.generateRecipe ||
    audio?.generate_recipe === true || audio?.generate_recipe === 1 || audio?.generateRecipe
  );
  const recipeMandate = getRecipeMandateSection(isRecipeActive, targetLanguage, { voContractActive });

  const affiliateBlock = affiliateInstruction ? `\n---\n${affiliateInstruction}\n` : '';

  const langLabel = targetLanguage === 'en-US' ? 'Inggris' : 'Indonesia';
  const captionPromptText = isRecipeActive
    ? `Teks resep/racikan lengkap (Bahan & Takaran, Langkah Pembuatan, Khasiat, Tips, CTA & deretan 3-5 hashtags) yang 100% SINKRON dengan bahan adegan visual di atas dengan format emoji rapi (Bahasa ${langLabel}). Wajib diawali hashtag brand ${multiplierBrandHashtag}, maksimal 5 hashtags.`
    : `Teks caption media sosial baru yang menarik dengan deretan 3-5 hashtags (wajib diawali 1 hashtag brand ${multiplierBrandHashtag}, maksimal 5 hashtags)...`;

  const captionFacebookPromptText = isRecipeActive
    ? `Teks naskah caption lengkap memuat seluruh teks resep (Bahan & Takaran, Langkah Pembuatan urut nomor, Khasiat & Tips) khusus Facebook di mana tepat sebelum deretan hashtag disematkan CTA rekomendasi produk: 🛒 Rekomendasi Bahan/Produk Resmi:\nBeli bahan/produk asli di Shopee resmi kami di sini:\n{{AFFILIATE_LINK}} (Bahasa ${langLabel}).`
    : `Teks naskah caption khusus Facebook di mana tepat sebelum deretan hashtag disematkan CTA rekomendasi produk: 🛒 Rekomendasi Bahan/Produk Resmi:\nBeli bahan/produk asli di Shopee resmi kami di sini:\n{{AFFILIATE_LINK}}`;

  const captionBioPromptText = isRecipeActive
    ? `Teks naskah caption lengkap memuat seluruh teks resep (Bahan & Takaran, Langkah Pembuatan urut nomor, Khasiat & Tips) khusus Instagram/YouTube Shorts/Threads di mana tepat sebelum deretan hashtag disematkan CTA ke bio: 👉 Info Bahan/Produk:\nBahan & produk rekomendasi yang mimin pakai bisa kamu cek di Link di Bio ya! ✨ (Bahasa ${langLabel}).`
    : `Teks naskah caption khusus Instagram/YouTube Shorts/Threads di mana tepat sebelum deretan hashtag disematkan CTA ke bio: 👉 Info Bahan/Produk:\nBahan & produk rekomendasi yang mimin pakai bisa kamu cek di Link di Bio ya! ✨`;

  const captionTiktokPromptText = buildTikTokCaptionPromptInstruction({
    brandProfile: {
      default_cta_tiktok: aesthetics?.default_cta_tiktok || bridging?.default_cta_tiktok || '',
      tiktok_cta_mode: aesthetics?.tiktok_cta_mode || bridging?.tiktok_cta_mode || null
    },
    campaignData: bridging,
    targetLanguage
  });

  return `${roleIntro}

${toneBlock}${directiveBlock}${outroBlock}${customBlock}${dataSection}${affiliateBlock}
${recipeMandate ? `${recipeMandate}\n` : ''}${YT_SHORTS_HIGH_CTR_TITLE_MANDATE}

---
### ORIGINAL STORYBOARD (TEMPLATE):
${typeof originalStoryboard === 'string' ? originalStoryboard : JSON.stringify(originalStoryboard, null, 2)}

---
### ATURAN UTAMA GENERASI:
- **Konsistensi Masalah Utama (Strict Core Problem Continuity)**: Naskah voiceover remake (Scene 1 s.d. selesai) dan teks resep/caption WAJIB 100% konsisten membahas dan menyelesaikan Masalah Utama Blueprint ("${coreProblem || 'masalah kesehatan alami pada template'}"), disesuaikan dengan angle "${angleTitle}". DILARANG melenceng ke masalah atau topik lain yang tidak relevan.
- **Kesinambungan Niche & Bahan Baku (Strict Niche & Recipe Continuity)**: Naskah suara voiceover dan teks resep pada caption WAJIB 100% mendeskripsikan bahan-bahan dan aksi visual yang benar-benar tampak di video template pada adegan peracikan fisik (misal: jika visual adalah puding chia/overnight toples, naskah WAJIB seputar chia seed, susu almond, bubuk kakao/peanut butter; jika visual adalah es krim alpukat, naskah WAJIB seputar alpukat, pisang beku, yogurt; DILARANG KERAS mengubah subjek video menjadi resep lain yang tidak tampak di visual asli). Khusus adegan problem atau mekanisme kerja biologis, visual diperbolehkan mengeksplorasi penampang mikroskopis/3D bio-cellular CGI sesuai kapabilitas Visual Identity brand.
- **Jumlah Klip Remake (N)**: WAJIB menghasilkan tepat ${targetClipsCount} adegan/klip secara total. Ukuran array "storyboard" dan "prompts" pada JSON output harus memiliki persis ${targetClipsCount} elemen, tidak boleh kurang atau lebih.
- **Konsistensi Lokasi Per Klip (Location per Clip)**:
  * Nilai "location_en" pada setiap adegan di "storyboard" WAJIB mencerminkan latar tempat babak cerita adegan tersebut (misal: Klip 1/hook = tempat masalah terjadi seperti meja kantor, ruang makan, kamar tidur; klip peracikan = zona dapur; klip hasil/outro = tempat menikmati seperti meja kerja atau ruang santai).
  * Pada setiap klip di "prompts", tag "(Location: ...)" pada "t2v_prompt" atau LAYER 3 "t2i_prompt" WAJIB menggunakan teks ringkas yang selaras persis dengan "location_en" pada adegan bersangkutan di "storyboard".
${(isPureStorytelling || !isBridgingActive) ? `- **Larangan Keras Merek Dagang (Strict Zero Commercial Branding)**:
  * Karena kampanye ini berjenis storytelling organik/edukasi tanpa bridging produk jualan, DILARANG KERAS menyebut, menuliskan, atau menampilkan nama merek dagang, merek komersial, atau label produk apa pun di seluruh naskah suara ("narration_transcript"), storyboard ("visual_description"), caption, maupun prompt visual ("t2v_prompt", "t2i_prompt", "i2v_prompt").
  * Gunakan toples kaca, wadah, sendok, dan wadah bumbu dapur polos generik tanpa label merek (mis. "toples kaca bening polos bertutup kayu", "generic clear glass jar", BUKAN merek komersial seperti Nutrifarm, Nutribake, dll).
  * Jika video template referensi, deskripsi sumber, atau metadata memuat nama merek komersial, Anda WAJIB menghapusnya dan menggantinya dengan bahan/wadah generik alami.
` : ''}- **Format Prompt Visual Terstruktur (Structured Layer)**: Semua prompt visual ("t2v_prompt", "t2i_prompt", "i2v_prompt") WAJIB mengikuti format layered ([LAYER ...]) sesuai petunjuk Visual Mode di bawah.
- **Mandat Satu Baris (Single Line Mandate)**: Setiap prompt visual WAJIB ditulis sebagai satu baris teks tunggal (Plain Text / copy-paste ready) TANPA mengandung karakter baris baru (newline / \n / enter) di dalam string JSON tersebut.
- **Narrative Mode**: ${narrativeMode}
- **Visual Style**: ${visualStyle}
- **Face Visibility**: ${effectiveFaceVisibility}
- **Words per Clip Limit**: ${isNoVoMode ? '0 kata (Mode TANPA VO — kosongkan narration_transcript)' : wordsPerClip}
- **Target Language (Naskah ${isNoVoMode ? 'On-Screen Text & Caption' : 'Voiceover'})**: ${languageName} (Wajib menulis kolom naskah sepenuhnya dalam bahasa ${targetLanguage === 'en-US' ? 'English' : 'Bahasa Indonesia'} dengan gaya kasual/gaul/relatable).

${noVoNarrativeOverride}

${vsoSection}${warmHomeMandateSection}

${visualModeInstructions}${applianceCompletenessRule}

${workflowSection}
${ttsMandate}${multiplierSourceRecipeContract}
---
### FORMAT OUTPUT (WAJIB JSON VALID):
Kembalikan HANYA JSON valid dengan struktur berikut, tanpa dibungkus markdown code fences. Pastikan seluruh nilai prompt visual ("t2v_prompt", "t2i_prompt", "i2v_prompt") ditulis dalam SATU BARIS tunggal tanpa karakter newline/pindah baris:
{
  "yt_title": "Judul YouTube Shorts click-worthy, kalimat utuh anti-terpotong (50-75 karakter, maks 85 karakter) diakhiri #Shorts (Bahasa ${targetLanguage === 'en-US' ? 'Inggris' : 'Indonesia'}).",
${multiplierContractSchemaFields}  "storyboard": [
    {
      "scene": 1,${isWarmHomeRecipe ? '\n      "shot_type": "D",' : ''}
      "location_en": "Deskripsi singkat latar/ruangan adegan dalam Bahasa Inggris sesuai babak cerita adegan (mis: 'Serene morning living room with sheer curtains' atau 'Warm minimalist interior corner')...",
      "visual_description": "Deskripsi visual adegan remake (Bahasa Indonesia)...",
      "narration_transcript": ${isNoVoMode ? `""` : `"Naskah suara yang dibaca voiceover (Bahasa ${targetLanguage === 'en-US' ? 'Inggris' : 'Indonesia'}, maksimal sesuai Words per Clip)..."`}${isNoVoMode ? `,
      "on_screen_text": "${onScreenTextMode === 'off' ? '' : `Teks overlay singkat 3-6 kata (Bahasa ${targetLanguage === 'en-US' ? 'Inggris' : 'Indonesia'})`}",
      "ambient_sfx_cue": "${noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only' ? '' : 'Natural room ambience & physical SFX in English'}"` : ''}
    }
  ],
  "prompts": [
    {
      "scene": 1,
      "t2v_prompt": "(VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 0: ${isEnvironmentOnly ? 'SPACE & OBJECT TRUTH' : 'VISUAL TRUTH & ANCHORS'}] (Geometric Truth: ...), ${targetSubjectOrSpaceTuple}. [LAYER 1: SCENE & OPTICS] (Location: [Must match storyboard location_en]), (Lens: ...), (Lighting: ...). [LAYER 2: MICRO-PACING & ACTION] ${genericPacing}${isNoVoMode && (noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only') ? '' : ' [LAYER 3: SFX] SFX: ...'}",
      "t2i_prompt": "(VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: OPTICS] (Shot on ...). [LAYER 2: ${isEnvironmentOnly ? 'SPACE & OBJECT TRUTH' : 'SUBJECT & VISUAL TRUTH'}] ${targetSubjectOrSpaceTuple}. [LAYER 3: SCENE & LIGHT] (Location: [Must match storyboard location_en]), (Lighting: ...). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: ...)",
      "i2v_prompt": "(VERTICAL 9:16) --ar ${targetAr} --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: ...). [LAYER 2: MICRO-PACING & ACTION] ${genericPacing}${isNoVoMode && (noVoAudioBed === 'silent' || noVoAudioBed === 'bgm_only') ? '' : ' [LAYER 3: SFX] SFX: ...'}"
    }
  ],
  "caption": ${JSON.stringify(captionPromptText)},
  "caption_facebook": ${JSON.stringify(captionFacebookPromptText)},
  "caption_tiktok": ${JSON.stringify(captionTiktokPromptText)},
  "caption_bio": ${JSON.stringify(captionBioPromptText)},
  "social_media_package": {
    "title": "Judul YouTube Shorts click-worthy diakhiri #Shorts",
    "caption": "Teks caption universal lengkap",
    "caption_facebook": "Teks naskah caption khusus Facebook dengan CTA Shopee {{AFFILIATE_LINK}}",
    "caption_tiktok": ${JSON.stringify(captionTiktokPromptText)},
    "caption_bio": "Teks naskah caption khusus Instagram/YouTube Shorts/Threads dengan CTA mengarahkan ke Link di Bio tanpa link mentah",
    "hashtags": ["${multiplierBrandHashtag}", "#TopikNiche1", "#TopikNiche2", "#BahanProduk"]
  },
${finishingPlanJson}
}`;
}

/**
 * Sanitize I2V prompt agar tidak melanggar content policy G-Labs.
 * Mengganti kata sensitif dengan padanan kata netral yang aman (synonym replacement).
 */
export function sanitizeI2vPrompt(prompt) {
  if (!prompt || typeof prompt !== 'string') return prompt;

  let safe = prompt;

  // 0. Pre-cleaning Selektif: Bersihkan rasio, layer brackets, dan vertical tag. 
  // NEGATIF PROMPT dan keyword negatif "--no" sengaja dipertahankan agar tidak terhapus.
  safe = safe.replace(/--ar\s+\d+:\d+/gi, '');
  safe = safe.replace(/\[LAYER\s+\d+:[^\]]*\]/gi, '');
  safe = safe.replace(/\(VERTICAL\s+\d+:\d+\)/gi, '');
  safe = safe.replace(/\(Constraint:\s*[^)]*\)/gi, '');

  // 1. Synonym replacements (Neutral Synonym Replacement)
  const synonyms = [
    { pattern: /\bmatcha\s+powder\b/gi, replacement: 'matcha tea' },
    { pattern: /\bpowder\b/gi, replacement: 'blend' },
    { pattern: /\bpouring\b/gi, replacement: 'dispensing' },
    { pattern: /\bpour\b/gi, replacement: 'flow' },
    { pattern: /\bpours\b/gi, replacement: 'flows' },
    { pattern: /\bdripping\b/gi, replacement: 'gliding' },
    { pattern: /\bdrip\b/gi, replacement: 'glide' },
    { pattern: /\bdrips\b/gi, replacement: 'glides' },
    { pattern: /\bfinger\b/gi, replacement: 'hand' },
    { pattern: /\bfingers\b/gi, replacement: 'hands' },
    { pattern: /\bwrist\b/gi, replacement: 'hand' },
    { pattern: /\bwrists\b/gi, replacement: 'hands' },
    { pattern: /\barm\b/gi, replacement: 'hand' },
    { pattern: /\barms\b/gi, replacement: 'hands' },
    { pattern: /\bforearm\b/gi, replacement: 'hand' },
    { pattern: /\bforearms\b/gi, replacement: 'hands' },
    { pattern: /\bcheers\b/gi, replacement: 'toast' },
    { pattern: /\bwhite\s+liquid\b/gi, replacement: 'creamy beverage' },
    { pattern: /\bthick\s+mixture\b/gi, replacement: 'velvet texture' },
    { pattern: /\bhigh-viscosity\b/gi, replacement: 'smooth texture' },
    { pattern: /\bviscosity\b/gi, replacement: 'texture' },
    { pattern: /\bliquid\s+transfer\b/gi, replacement: 'smooth flow' },
    { pattern: /\bviscous\b/gi, replacement: 'creamy' },
    { pattern: /\bcrash\s+zoom\b/gi, replacement: 'rapid zoom' },
    { pattern: /\bcrash\b/gi, replacement: 'rapid' },
    { pattern: /\bmuscle\s+tension\b/gi, replacement: 'firm pressure' }
  ];

  synonyms.forEach(({ pattern, replacement }) => {
    safe = safe.replace(pattern, replacement);
  });

  // 1.1 De-personalization & Anti-Prominent Person Safety:
  // Cegah penolakan G-Labs akibat deteksi nama tokoh terkenal (PROMINENT_PERSON) atau biometrik wajah ekstrem
  const dePersonalization = [
    { pattern: /\bReno\b/g, replacement: 'the 3D presenter' },
    { pattern: /\bwelcoming\s+eye\s+contact\b/gi, replacement: 'pleasant animated expression' },
    { pattern: /\bdirect\s+eye\s+contact\b/gi, replacement: 'steady confident posture' },
    { pattern: /\bintense\s+eye\s+contact\b/gi, replacement: 'clear focused view' },
    { pattern: /\baffable\s+smile\b/gi, replacement: 'friendly expression' },
    { pattern: /\bmedium\s+close-up\s+shot\b/gi, replacement: 'medium shot' }
  ];

  dePersonalization.forEach(({ pattern, replacement }) => {
    safe = safe.replace(pattern, replacement);
  });

  // 2. Remove other remaining forbidden patterns
  const forbidden = [
    /hand[s]?\s+tilt[s]?/gi,
    /arm[s]?\s+(gently|slowly|carefully|move[s]?)/gi,
    /sprinkling|sprinkle[s]?/gi,
    /stream\s+of\s+liquid/gi,
    /liquid\s+(flow[s]?|falls?|drop[s]?)/gi,
    /drop[s]?\s+fall/gi,
    /tilting\s+the\s+(bottle|container|jar)/gi,
    /adding\s+(a\s+)?spoonful/gi,
    /pinch\s+of/gi,
    /mixing\s+(the|a)/gi,
    /dissolving/gi
  ];

  forbidden.forEach(pattern => {
    safe = safe.replace(pattern, '');
  });

  // 3. Remove accidental audio safety keywords from prompt (both positive and negative sections)
  const audioKeywords = [
    /\bmoaning\b/gi,
    /\bwet\s+sounds\b/gi,
    /\bsquishing\b/gi,
    /\bsighing\b/gi,
    /\bheavy\s+breathing\b/gi,
    /\bsigh\b/gi,
    /\bgasp\b/gi,
    /\bmoan\b/gi,
    /\bgroan\b/gi
  ];

  audioKeywords.forEach(pattern => {
    safe = safe.replace(pattern, '');
  });

  // Bersihkan spasi/koma ganda akibat penghapusan
  safe = safe.replace(/,\s*,/g, ',').replace(/\.\s*,/g, '.').replace(/\s{2,}/g, ' ').trim();

  // Pastikan masih ada konten bermakna — jika terlalu pendek, fallback ke camera-only prompt
  if (safe.replace(/\W/g, '').length < 30) {
    safe = 'Slow Zoom In on product label, followed by Orbital Pan around the product, ending with Rack Focus from foreground to product center. Cinematic, professional studio lighting.';
  }

  return safe;
}

export function getPackagingInstruction(productData) {
  if (!productData) return '';
  const packagingType = String(productData.packaging_type || '').toLowerCase();
  const isInPackaging = productData.is_in_packaging === 1 || productData.is_in_packaging === true || ['jar', 'toples', 'pouch', 'botol', 'botol plastik', 'bottle'].includes(packagingType);

  if (isInPackaging && (
    packagingType.includes('jar') ||
    packagingType.includes('toples') ||
    packagingType.includes('pouch') ||
    packagingType.includes('botol') ||
    packagingType.includes('bottle')
  )) {
    return `\n* CRITICAL PACKAGING RULE (MANDATORY): Since the product is packaged in a ${packagingType || 'container'} (jar/pouch/bottle), the product MUST be retrieved using a spoon/scoop or measuring tool (disendok atau ditakar). DO NOT POUR the product directly from the packaging in any scene (jangan langsung dituang dari kemasan), as this is physically unnatural for this packaging. Make sure the visual description in the storyboard and visual prompts (T2V/T2I/I2V) specifies scooping, spooning, or measuring the product.`;
  }
  return '';
}

/**
 * Membangun prompt injektor untuk merajut produk ke dalam naskah lama
 * @param {string} originalScript - Teks naskah .md lama (3 klip)
 * @param {Object} productData - Data DNA Produk (Nama, Deskripsi, USP)
 * @param {string} customInstruction - Instruksi tambahan dari pengguna
 */
export function buildProductBridgingInjectorPrompt(originalScript, productData, customInstruction = '') {
  const refFilename = productData?.product_filename_declare
    || (productData?.clean_photo_url ? productData.clean_photo_url.split('/').pop() : '')
    || '';
  const refFilenameTag = refFilename
    ? `, (Product Reference File: '${refFilename}', geometry_lock: EXACT FILENAME MATCH — high-fidelity visual must match the attached reference photo)`
    : '';

  const customInstructionBlock = customInstruction ? `
---
INSTRUKSI KHUSUS PENGGUNA (USER CUSTOM INSTRUCTION):
Anda WAJIB mematuhi instruksi tambahan berikut dari pengguna saat merangkai voiceover, storyboard, serta merancang visual prompts (T2I & I2V):
"${customInstruction}"
` : '';

  return `
Anda adalah Copywriter Iklan Senior dan Aligner Narasi di MAKNA Engine V9.2.
Tugas Anda adalah membedah naskah video 3 klip yang asli di bawah ini, menyisipkan 1 klip promosi produk baru di posisi Klip 2, dan menyusun ulang naskah voiceover lengkap menjadi tepat 4 klip.
${customInstructionBlock}

---
NASKAH ASLI (3 KLIP / DAPAT BERUPA FORMAT DEKONSTRUKSI MD):
${originalScript}

---
DATA PRODUK TARGET:
- Nama Produk: "${productData.product_name}"
- Deskripsi: "${productData.product_description}"
- USP Utama  : "${productData.unique_selling_point}"
- Deskripsi Fisik/Visual (Product Truth): "${productData.key_visuals_extracted || 'Tidak ada deskripsi visual rill'}"
- Tipe Wadah/Kemasan: "${productData.packaging_type || 'Tidak ditentukan'}"
- Status Kemasan: "${productData.is_in_packaging ? 'Dalam kemasan' : 'Tidak dalam kemasan'}"
- Deklarasi Foto Studio Produk: "${refFilename || 'foto_studio_terdaftar.png'}" (Wajib diacu sebagai jangkar visual objek dalam prompt)
- Referensi Prompt Render Foto Asli: "${productData.clean_photo_t2i_prompt || 'Gunakan deskripsi fisik di atas'}"

---
ATURAN DETEKSI & PARSING NASKAH DEKONSTRUKSI (CRITICAL PARSING RULES):
Jika naskah asli di atas menggunakan format dekonstruksi terstruktur (memiliki judul bagian "## 🎙 Voiceover Script"), Anda WAJIB:
1. Cari bagian "## 🎙 Voiceover Script".
2. Ekstrak teks kutipan voiceover (VO) dari bawah sub-judul berikut:
   - "### Scene 1 (8s)" -> Gunakan teks ini sebagai isi dasar voiceover Klip 1.
   - "### Scene 2 (8s)" -> Gunakan teks ini sebagai isi dasar voiceover Klip 3 (geseran dari scene 2 lama).
   - "### Scene 3 (8s)" -> Gunakan teks ini sebagai isi dasar voiceover Klip 4 (geseran dari scene 3 lama).
3. Abaikan bagian lain seperti "## 📋 Storyboard", "## 🤖 T2V Prompts", "## 📸 T2I Prompts", "## 🎥 I2V Prompts", dan "## 📝 Captions" saat mengekstrak naskah voiceover lama, namun Anda wajib mempelajari bagian Storyboard/Visual Prompt pada Klip 1 dan Klip 2 lama untuk memahami:
   - Setting Lokasi/Latar Tempat (Environment): misal kamar tidur, dapur, jalan raya, taman kos-kosan, dsb.
   - Aktor/Karakter & Tangan: apakah ada aktor pria, wanita, tangan yang sedang memegang sesuatu, dsb.
   - Mood Visual & Pencahayaan: sore hari, lampu neon kamar, warm cozy kitchen, dsb.

Jika naskah asli berupa teks biasa tanpa heading "## 🎙 Voiceover Script", potong teks tersebut menjadi 3 bagian/klip secara logis dan pelajari kata kunci visual di dalamnya.

---
ATURAN EMOSI & MERAYUP (STRICT NARRATIVE LAWS):
1. KLIP 1 (Hook Asli): Anda WAJIB mempertahankan naskah dan emosi asli dari Klip 1. Dilarang merusak hook awal.
2. KLIP 2 (Klip Baru - Jembatan Produk):
   - Gunakan transisi halus (Pivot Point). Sambungkan bahasan dari Klip 1 ke penggunaan produk.
   - Sesuai ATURAN ANTI-BROSUR: Jangan sekadar mendikte spesifikasi produk. Hubungkan produk sebagai solusi/alat bantu dari masalah di Klip 1 secara kasual.
   - Durasi: Batasi panjang naskah tepat 18-22 kata (untuk durasi 8 detik).
3. KLIP 3 (Klip 2 Asli Geser): Sesuaikan awal kalimatnya agar mengalir logis setelah bahasan produk di Klip 2.
4. KLIP 4 (Klip 3 Asli Geser + CTA): Gabungkan resolusi cerita asli dengan Call to Action (CTA) yang mengajak penonton cek keranjang/link bio.

---
ATURAN GENERASI PROMPT VISUAL KLIP 2 (VISUAL CONTINUITY & PRODUCT TRUTH LAWS):
Anda harus menghasilkan deskripsi prompt visual \`clip2_t2i_prompt\` dan \`clip2_i2v_prompt\` dalam bahasa Inggris yang dinamis dan menyatu secara visual dengan cerita. DILARANG KERAS menggunakan templat statis seperti "centered on a clean studio tabletop, octane render style" jika itu tidak cocok dengan cerita!

1. **ATURAN KONSISTENSI KEMASAN (STRICT PACKAGING LOCK LAWS)**:
   - Anda WAJIB mengunci wujud fisik produk agar persis konsisten dengan foto produk aslinya (tidak boleh berubah warna kemasan, label, bentuk wadah, tulisan teks kemasan, atau tutup wadah).
   - Baca informasi "Deskripsi Fisik/Visual (Product Truth)" dan "Referensi Prompt Render Foto Asli" di atas secara saksama.
   - Di dalam \`clip2_t2i_prompt\`, jabarkan produk target tersebut dengan menyalin detail visual kemasan, warna wadah (misal: botol kaca coklat, pouch ziplock putih), warna label kemasan, tulisan merek, dan bentuk tutup dari referensi tersebut ke deskripsi prompt.
2. **Aturan Keselarasan Latar (Environment Continuity)**:
   - Klip 2 yang baru harus berlatar di **lokasi yang sama** dengan Klip 1. Jika Klip 1 berlatar di kamar kos yang agak berantakan, Klip 2 wajib berlatar di kamar kos yang sama. Jika Klip 1 di dapur berlampu temaram, Klip 2 wajib di dapur berlampu temaram.
2. **Aturan Interaksi & Aksi (Product Interaction vs. Packshot)**:
   - Hindari menampilkan produk berdiri sendirian secara pasif (iklan jadul).
   - Produk harus berinteraksi secara aktif atau dipegang. Contoh: "A close-up shot of a person's hand holding [Product Name]", "a woman placing [Product Name] on a wooden desk next to her laptop", "hands pouring [Product Name] into a mug", dsb. Sesuaikan dengan gender aktor/karakter yang muncul di Klip 1.
3. **Deskripsi T2I (\`clip2_t2i_prompt\`)**:
   - Tulis dalam bahasa Inggris.
   - Wajib mengikuti format terstruktur bertingkat (structured layer) berikut:
     "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] (Geometric Truth: [detail fisik produk target seperti bentuk kemasan, label, warna]${refFilenameTag}), (Biometric Anchor: [tangan/karakter aktor yang berinteraksi dengan produk jika ada]). [LAYER 1: SCENE & OPTICS] (Location: [setting tempat yang konsisten dengan Klip 1]), (Lens: raw cinematic realism, 35mm lens, sharp focus), (Lighting: [pencahayaan yang cocok dengan cerita])."
   - Wajib sertakan nama produk target.
4. **Deskripsi I2V (\`clip2_i2v_prompt\`)**:
   - Tulis dalam bahasa Inggris.
   - Wajib mengikuti format terstruktur bertingkat (structured layer) ${pacingCount} segmen micro-pacing (2 detik per segmen) berikut:
     "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame: clip2_t2i.png), (Consistency: MAX). [LAYER 2: MICRO-PACING & ACTION] ${injectorPacing} [LAYER 3: SFX] SFX: [suara efek suara yang cocok]"

---
FORMAT OUTPUT WAJIB (JSON VALID):
{
  "injected_vo_1": "Naskah VO Klip 1...",
  "injected_vo_2": "Naskah VO Klip 2 (Produk)...",
  "injected_vo_3": "Naskah VO Klip 3...",
  "injected_vo_4": "Naskah VO Klip 4...",
  "clip2_t2i_prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 0: VISUAL TRUTH & ANCHORS] ...",
  "clip2_i2v_prompt": "(VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] ... [LAYER 2: MICRO-PACING & ACTION] ... [LAYER 3: SFX] ..."
}
  `;
}

/**
 * Prompt Builder for Strategic Campaign Single-Pass Generator (V10.0 Engine)
 */
export function buildStrategicCampaignPrompt(campaign, item, workflow, creativeKb, vsoDirectives, isolationMandate, bridgeRangeText) {
  const brandHashtag = resolveBrandHashtag(workflow?.brand_profile || campaign?.brand_profile, item);
  const clipCount = item.target_clips_count || workflow.target_clips_count || 4;
  const clipDuration = Number(workflow.clip_duration || campaign.clip_duration) || 8;
  const pacingCount = getMicroPacingSegmentCount(clipDuration);
  const strategicPacing = getMicroPacingTemplate(clipDuration, false, { actionPlaceholder: '[Micro motion]' });

  const langLabel = workflow.target_language === 'en-US' ? 'English (Global / US Market)' : 'Bahasa Indonesia (Lokal)';
  const audioSegDirective = isPromptFlagEnabled(workflow.enable_audio_segment)
    ? 'Diaktifkan. Setiap adegan WAJIB menyertakan array "voice_segments" berisi pembagian naskah dialog per beat (2-4 detik).'
    : 'Disabled (Voiceover narasi tunggal per adegan)';
  const sfxDirective = workflow.sfx_setting === 'with_sfx' 
    ? 'Diaktifkan. Setiap adegan WAJIB menyertakan field "sfx_prompt" yang merinci efek suara sinematik pencetus emosi (misal: [SFX: Soft camera click, gentle swoosh, warm riser]).' 
    : 'Tanpa SFX (without_sfx)';
  const bridgingDirective = workflow.is_bridging_active 
    ? `Aktif (Sandwich Protocol). Sisipkan transisi produk pada ${bridgeRangeText} dari total ${clipCount} klip dengan Gaya Promosi "${workflow.promotion_style || 'Softselling'}".` 
    : 'Tidak Aktif (Murni Edukasi / Storytelling)';

  const toneInstruction = getToneDemographicInstruction(workflow.target_demographic, workflow.target_demographic_custom);

  return `
Kamu adalah Creative Production Engine MAKNA Engine.
Tugasmu adalah mentransformasikan 1 Strategic Campaign Item menjadi Paket Produksi Kreatif Lengkap yang terdiri dari persis ${clipCount} adegan (scenes/clips).

KNOWLEDGE BASE STRATEGIS & KREATIF:
${creativeKb}
${vsoDirectives}
${isolationMandate}

${MANDATORY_TRUTH_NARRATIVE_RULE}

${toneInstruction ? `## GAYA BAHASA & TARGET DEMOGRAFI AUDIENS\n${toneInstruction}\n` : ''}

INSTRUKSI KONFIGURASI PROFIL PRODUK & KAMPANYE:
- Produk: ${item.product}
- Deskripsi Produk: ${campaign.product_description}
- USP Produk: ${campaign.product_usp}
- Deklarasi Foto Studio Produk: "${workflow.product_filename_declare || 'foto_studio_terdaftar.png'}" (Wajib diacu sebagai jangkar visual objek dalam t2i_prompt dan i2v_prompt)
- Bahasa Naskah (Script Language): ${langLabel}
- Batasan Kata per Klip: ${workflow.words_per_clip || '15-16 kata'}
- Audio Segmenting per Beat: ${audioSegDirective}
- Aturan Sound Effect (SFX): ${sfxDirective}
- Product Bridging Protocol: ${bridgingDirective}
- Visual Framing (Face Visibility): ${workflow.face_visibility || 'Faceless'} (${workflow.face_visibility === 'Faceless' ? 'Framing dari siku ke bawah, hanya lengan/tangan. DILARANG keras menampilkan wajah/kepala.' : ''})
- Visual Style & Mode: ${workflow.visual_style || 'Cinematic'} (${workflow.visual_mode || 'hybrid_lock'})
- Custom Instruction: "${workflow.custom_instruction || '-'}"

STRATEGI TERKUNCI (DILARANG UBAH):
- Pillar: ${item.pillar}
- Category CEP: ${item.category_cep}
- W'S Matrix: ${item.ws_matrix}
- Context: ${item.context}
- VFO: ${item.vfo}
- Strategic Angle: ${item.strategic_angle}
- Planner Hook: ${item.hook}
- Planner Visual Action: ${item.visual_action}
- Jumlah Klip Target: ${clipCount} klip (setiap klip berdurasi ~${clipDuration} detik)

ATURAN GENERASI STORYBOARD:
1. Klip 1 (Hook): Wajib berfokus menahan retensi 3-5 detik pertama sesuai Planner Hook (scene_function: "hook").
${workflow.is_bridging_active 
  ? `2. Klip Bridging Produk (${bridgeRangeText}): Sisipkan transisi produk secara presisi pada ${bridgeRangeText} sesuai Gaya Promosi "${workflow.promotion_style || 'Softselling'}" (scene_function: "bridging").` 
  : `2. Klip Murni Edukasi: Semua klip berfokus pada penyampaian edukasi & cerita secara murni.`
}
3. Klip Edukasi / CTA (Klip Lainnya): Berfokus pada pilar edukasi dan penutup aksi visual produk (scene_function: "educational" atau "cta").
3.1 MANDATORY MASTER MONOLOGUE & CONNECTIVE NARRATIVE FLOW (SANGAT KETAT):
    - Seluruh naskah "voice_over" (Klip 1 s/d ${clipCount}) WAJIB membentuk satu kesatuan alur monolog utuh yang mengalir alami tanpa lompatan logika ("Master Monologue Through-Line").
    - Klip 2 s/d Klip ${clipCount} WAJIB diawali dengan kata sambung wacana atau jembatan ide yang luwes dari klip sebelumnya (contoh: "Masalahnya...", "Pas momen ini...", "Di titik inilah...", "Hasilnya...", atau "The real issue is...", "That's why..."). DILARANG memaksakan kata klise seperti "Padahal" secara berulang.
    - Naskah antarklip DILARANG terdengar seperti kalimat terpotong-potong atau berdiri sendiri secara terisolasi.
3.5 MANDATORY WARDROBE CONSISTENCY LOCK (100% UNIFIED WARDROBE ACROSS ALL CLIPS):
    Warna, tekstur, bahan, dan motif dari wardrobe/pakaian subjek HARUS IDENTIK 100% di SELURUH adegan (Klip 1 s/d ${clipCount}) pada item kampanye ini.
    - DILARANG KERAS mengganti warna baju, warna hijab/jilbab, atau motif pakaian antar adegan.
    - Pada bagian "(Wardrobe: [English Wardrobe details])" di Layer 2 t2i_prompt setiap klip, WAJIB menyertakan deskripsi warna dan gaya wardrobe yang PERSIS SAMA.
4. KETENTUAN ANATOMI FORMAT PROMPT VISUAL (MANDATORI 100% BAHASA INGGRIS / ENGLISH ONLY):
   - "t2i_prompt": WAJIB 100% BERBAHASA INGGRIS (ENGLISH ONLY) berupa 1 Paragraf Teks Polos berstruktur 4-Layer System:
     (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: OPTICS] (Shot on Phase One XF IQ4 (150MP), 100mm Macro lens, fine organic grain). [LAYER 2: SUBJECT & VISUAL TRUTH] (Anchor: [English Subject & Demographic description]), (Wardrobe: [English Wardrobe details]), (Product Truth: High fidelity raw photography of source file '${workflow.product_filename_declare || 'foto_studio_terdaftar.png'}' geometry_lock: DO NOT HALLUCINATE. Maintain exact aspect ratio and label text. No morphing edges. Material Physics: ...). [LAYER 3: SCENE & LIGHT] (Environment: [English Location details]), (Lighting: [English Light sources & color grade]). [LAYER 4: KINETIC IMPLICATION] (Frozen Action: [English frozen moment description])

   - "i2v_prompt": WAJIB 100% BERBAHASA INGGRIS (ENGLISH ONLY - DILARANG KERAS MENGGUNAKAN BAHASA INDONESIA PADA PROMPT I2V. DILARANG KERAS MENGHASILKAN OBJEK JSON / NESTED OBJECT). WAJIB berfokus pada gerakan mikro kamera halus (cinematic slow dolly zoom, subtle hand balance, steady ambient lighting) yang mengikat presisi pada Start Frame T2I. DILARANG KERAS (FORBIDDEN) meminta aksi fisik ekstrem yang merubah bentuk fisik produk (seperti tangan baru masuk dari luar layar atau membuka kemasan utuh):
     (VERTICAL 9:16) --ar 9:16 --no landscape [LAYER 1: INPUT & TRUTH LOCK] (Start Frame Reference: CLIP_N_START_FRAME.png), (Consistency: MAX). [LAYER 2: MICRO-PACING & ACTION] ${strategicPacing}${workflow.sfx_setting === 'with_sfx' ? ' [LAYER 3: SFX] [SFX: English sound effect details]' : ''}

5. KETENTUAN RECORDING STORYBOARD & SOCIAL MEDIA PACKAGE:
   - "duration_seconds": ${clipDuration}
   - "scene_function": string ("hook", "bridging", "educational", "cta")
   - "visual_action": string (deskripsi aksi & pergerakan kamera Bahasa Indonesia)
   - "voice_over": string (naskah suara per klip dalam ${langLabel})
   - "on_screen_text": string (teks di layar)
   - "negative_prompt": string (kualitas buruk, distortion, dll.)
   ${workflow.sfx_setting === 'with_sfx' ? '- "sfx_prompt": string (detail efek suara sinematik per klip)' : ''}
   ${workflow.enable_audio_segment ? '- "voice_segments": array [ { "character_id": "narrator", "text": "..." } ] (pembagian dialog per 2-4 detik)' : ''}

Format Output WAJIB berupa JSON Object:
{
  "campaign_item_id": "${item.id}",
  "creative_direction": {
    "pillar": "${item.pillar}",
    "final_hook": "${item.hook}",
    "narrative_mode": "${item.narrative_mode || workflow.narrative_mode || 'Storytelling'}",
    "core_message": "..."
  },
  "storyboard": [
    // Array berisi persis ${clipCount} objek adegan
  ],
  "voice_over": {
    "master_vo": "..."
  },
  "caption": "Naskah Universal Social Media Caption (terdiri dari Hook menarik, Value delivery, CTA universal, dan deretan 3-5 hashtags) dalam ${langLabel}...",
  "social_media_package": {
    "title": "${item.hook || item.pillar || 'Judul Video Shorts'}",
    "caption": "Naskah Universal Social Media Caption yang sama...",
    "caption_facebook": "Naskah caption khusus Facebook dengan CTA rekomendasi produk brand ber-link {{AFFILIATE_LINK}} tepat sebelum deretan hashtags (maksimal 5 hashtags).",
    "caption_tiktok": ${JSON.stringify(buildTikTokCaptionPromptInstruction({ brandProfile: workflow?.brand_profile || campaign?.brand_profile, campaignData: workflow, targetLanguage: workflow?.target_language || 'id-ID' }))},
    "caption_bio": "Naskah caption khusus Instagram/YouTube Shorts/Threads dengan CTA yang mengarahkan ke Link di Bio tanpa link mentah: '👉 Info Produk: Rekomendasi produk yang mimin pakai bisa kamu cek di Link di Bio ya! ✨'",
    "hashtags": ["${brandHashtag}", "#hashtag2", "#hashtag3", "#hashtag4"],
    "call_to_action": "Kalimat CTA penutup..."
  }
}
  `;
}

/**
 * Prompt to extract Product Truth and Geometric Truth for products in a batch.
 * @param {Array<Object>} productsArray - Array of product objects
 * @returns {string}
 */
export function buildBatchProductTruthsPrompt(productsArray) {
  return `Anda adalah seorang AI Video Director dan Product Specialist di MAKNA Creative Studio.

Tugas Anda adalah merumuskan **Product Truth (T2I Physics & Packaging Lock)** dan **Geometric Truth (I2V Geometry & Material Lock)** untuk sekumpulan produk berdasarkan data deskripsi dan USP-nya.

DEFINISI BAKU & PETUNJUK:

${PRODUCT_TRUTH_DEFINITIONS}

ATURAN MUTLAK BAHASA:
- Hasil rumusan "product_truth" dan "geometric_truth" **WAJIB ditulis sepenuhnya dalam Bahasa Inggris (English)**. Hal ini sangat krusial agar deskripsi fisik dan geometris tersebut dapat dibaca dan dipahami langsung oleh model T2I (Text-to-Image) dan I2V (Image-to-Video) internasional yang kita gunakan di pipeline visual generator.

[DAFTAR DATA PRODUK]
${JSON.stringify(productsArray, null, 2)}

Kembalikan respon hanya dalam bentuk JSON valid dengan format array "extracted_truths" yang berisi objek dengan format:
{
  "extracted_truths": [
    {
      "id": "id_produk_dari_input",
      "product_truth": "Isi rumusan Product Truth...",
      "geometric_truth": "Isi rumusan Geometric Truth..."
    }
  ]
}`;
}
