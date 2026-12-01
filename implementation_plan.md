# Rencana Implementasi: Gaya Video Resep "Dapur Hangat — Dekat & Runut (ASMR)"

- **Acuan Usulan:** [`catatan-kerja/usulan/USULAN_GAYA_VISUAL_VIDEO_RESEP_DAPUR_HANGAT.md`](../usulan/USULAN_GAYA_VISUAL_VIDEO_RESEP_DAPUR_HANGAT.md) (revisi 2, 1 Des 2026)
- **Basis Codebase:** `main` @ `8948624` (v2.75.0 — gerbang validasi OPC & smart resume sudah naik)
- **Branch baru:** `fitur/gaya-resep-dapur-hangat` (dari `main` terbaru)
- **Melibatkan UI:** Ya (dropdown di Preset Manager) → **Tahap 1 = mockup HTML**, wajib disetujui sebelum menyentuh backend/React.
- **Perubahan database / migrasi:** **Tidak ada.** Semua kolom yang dibutuhkan sudah ada di `pillar_campaigns`; gaya disimpan di JSON preset dan JSON payload item.
- **Dampak ke Staging:** Preset lama `recipe_campaign` tidak diubah isinya. Ada satu perbaikan bug alur preset → kampanye resep (B1) yang ikut memengaruhi kampanye resep lama → wajib uji regresi (Tahap 6).

> **Catatan untuk agent pelaksana:** salin file ini menjadi `implementation_plan.md` di folder utama setelah membuat branch, dan arsipkan `implementation_plan.md` lama (rencana gerbang validasi OPC, sudah rilis v2.75.0) ke `catatan-kerja/rencana/opc_generation_validation_arsip_20261201.md` + daftarkan di `_DAFTAR_ISI.md`.

---

## A. Ringkasan Gaya (yang ingin dicapai)

1. **Kamera super dekat** — setiap klip memakai satu dari 5 bidikan: A mangkuk penuh layar (90°), B tuang dekat (30°), C tekstur super dekat, D tangan ke lensa, E sajian. Tidak ada bidikan lebar.
2. **Adegan runut** — klip 1 = teaser hasil jadi; klip 2 dst mengikuti urutan resep, satu gerakan per klip, tiap klip mulai dari keadaan akhir klip sebelumnya, perubahan mentah → matang wajib lewat adegan penghubung.
3. **Google Omni Flash 4 detik**, 8 klip (32 dtk) bawaan.
4. **Tanpa narasi — ASMR saja** — mode `no_vo` + `native_sfx_ambience`; hook dan outro jadi teks layar; resep lengkap di caption.

---

## B. Hasil Audit Kode (temuan yang menentukan langkah)

| # | Temuan | Lokasi | Akibat bila diabaikan |
|---|---|---|---|
| **B1** | **Bug:** `buildPresetHydratedGlobalFields(presetCfg, effectivePresetKey)` dipanggil dengan 2 argumen posisi, padahal fungsinya menerima **satu objek** `{ effectivePresetKey, presetConfig, executionMode, overrides }`. Hasilnya `presetConfig` = `undefined` → semua nilai jatuh ke bawaan (`audio_engine_mode: 'minimax_tts'`, dst). | `lib/recipe-campaign-ingest.js:78`, `lib/autonomous-engine.js:111` | Pengaturan preset (mode suara, scheduler_pause_at, approval) tidak terbawa lewat jalur ini. |
| **B2** | `campaignData` kampanye resep **tidak mengirim** `audio_engine_mode`, `no_vo_audio_bed`, `on_screen_text_mode`. `createPillarCampaign` lalu menebak: `enable_tts=0` → `'native_veo'`. | `lib/recipe-campaign-ingest.js:150-218`, `lib/db.js:2426` | Preset ASMR tersimpan sebagai `native_veo` (bukan `no_vo`). Akibatnya: (a) prompt Omni tidak diberi arahan "tanpa suara manusia/musik" (`compileVeoAmbientOnlyPrompt` hanya untuk `no_vo`, `scheduler-processors.js:8597`); (b) gerbang validasi v2.75.0 menganggap VO **wajib** untuk `native_veo` (`opc-generation-validator.js:48`) → smart resume (`pillar-retry-helper.js:141`) akan **terus mengulang generate** saat ada kegagalan hilir. |
| **B3** | Kontrak resep **memaksa** VO klip 1 = hook persis: `enforceExactRecipeHook()` menimpa `voice_over` klip 1, dan `validateRecipeProductionPackage()` melempar error bila tidak sama. | `lib/recipe-campaign-contract.js:76-108`, `lib/recipe-production-adapter.js:592,638` | Mode tanpa VO akan selalu punya narasi di klip 1, atau gagal validasi. |
| **B4** | Adapter resep selalu meminta `voice_over` per adegan dan menyebut `max ${wordsPerClip}`; tidak membaca mode suara sama sekali. | `lib/recipe-production-adapter.js:431-432, 472, 520-524` | Gemini tetap menulis narasi. |
| **B5** | Isian suara ASMR per klip dibaca G-Labs dari **`ambient_sfx_cue`**, sedangkan adapter resep menulis **`sfx_prompt`**. | `scheduler-processors.js:8582-8586` vs adapter `:618` | Suara ASMR per gerakan tidak pernah sampai ke Omni. |
| **B6** | Helper siap pakai untuk mode tanpa VO sudah ada tapi **belum diekspor**: `resolvePromptAudioEngineConfig()` dan `buildNoVoVisualStorytellingBlock()`. | `lib/prompts.js:77, 120` | — (dipakai ulang, tidak menulis ulang aturan). |
| **B7** | Jalur hilir tanpa VO **sudah siap**: TTS dilewati (`scheduler-processors.js:7679`), FFmpeg menerima `audioEngineMode`, `noVoAudioBed`, `onScreenTexts` dari `scenes[].on_screen_text` (`:8995-9013`), `isMissingTtsBatchForItem` aman untuk `skipped` (`:8735`). | — | Tidak perlu diubah. |
| **B8** | Form Preset menyusun ulang `visual_engine` secara eksplisit (field yang tidak dikenal hilang saat disimpan). `visual_style` divalidasi enum oleh `operator-content-contract.js:124`. | `app/settings/presets/page.js:40-74, 136-150, 261-268` | Gaya baru **jangan** memakai `visual_style`; pakai field baru `recipe_visual_style` dan tambahkan di 3 tempat form. |
| **B9** | Kampanye resep diproses lewat `processPillarGenerator` yang langsung `return processRecipeCampaignCreative(...)` (`scheduler-processors.js:5431-5434`) **sebelum** gerbang validasi tingkat-1 (`:5905`). Jadi gerbang hanya menyentuh resep lewat smart resume. | — | Cukup pastikan `audio_engine_mode='no_vo'` tersimpan benar (B2). |
| **B10** | Adapter sudah membaca `clip_duration` (bawaan 4) dan `target_clips_count` dari kampanye; `omni_flash` mendukung 4 dtk (`words-per-clip-presets.js:11`). | — | Tidak perlu perubahan model. |

---

## C. Rancangan Teknis

- **Field preset baru:** `visual_engine.recipe_visual_style` = `'default'` | `'warm_home_close_sequential'` (bawaan `'default'` → perilaku lama 100%).
- **Alur data:** preset → `autonomous-engine` (resolve) / `recipe-campaign-ingest` (baca dari `presetCfg`) → **`row_creative_payload.recipe_visual_style`** per item (tanpa kolom DB baru) → adapter.
- **Modul baru `lib/recipe-visual-styles.js`:** semua teks gaya (susunan adegan, bidikan A–E, look, ASMR) dikumpulkan di sini agar adapter tetap ringkas dan mudah diuji.
- **Mode tanpa VO di adapter:** pakai `resolvePromptAudioEngineConfig(campaign, payload)`; bila `isNoVoMode` → VO kosong, hook → `on_screen_text` klip 1, outro → `on_screen_text` klip terakhir, `ambient_sfx_cue` wajib per klip, gate kualitas VO dilewati.
- **Preset sistem baru:** `recipe_warm_home_asmr_omni4` — Omni Flash, 4 dtk, 8 klip, `no_vo`, `native_sfx_ambience`, `short_caption_overlay`, `recipe_visual_style: 'warm_home_close_sequential'`, bridging nonaktif.

---

## D. Rincian Perubahan per File (Sebelum → Sesudah)

### D1. `lib/recipe-campaign-ingest.js` — perbaikan B1, B2 + bawa gaya ke payload

**Code Sebelum (baris 75-89):**
```js
const presetCfg = await getOperatorPresetConfigAsync(effectivePresetKey, tId);
if (presetCfg) {
  const hydrated = buildPresetHydratedGlobalFields(presetCfg, effectivePresetKey);
  const pb = presetCfg.product_bridging || {};
  effectiveGlobalSettings = {
    ...hydrated,
    // ...bridging...
    ...effectiveGlobalSettings
  };
}
```

**Code Sesudah:**
```js
const presetCfg = await getOperatorPresetConfigAsync(effectivePresetKey, tId);
if (presetCfg) {
  const hydrated = buildPresetHydratedGlobalFields({
    effectivePresetKey,
    presetConfig: presetCfg,
    executionMode: effectiveGlobalSettings.execution_mode,
    overrides: {}
  });
  const pb = presetCfg.product_bridging || {};
  effectiveGlobalSettings = {
    ...hydrated,
    recipe_visual_style: presetCfg.visual_engine?.recipe_visual_style || 'default',
    // ...bridging (tetap)...
    ...effectiveGlobalSettings
  };
}
```

**Code Sebelum (`campaignData`, sekitar baris 186-188):**
```js
words_per_clip: effectiveGlobalSettings.words_per_clip || '8-9 kata',
enable_tts: effectiveGlobalSettings.enable_tts !== undefined ? (effectiveGlobalSettings.enable_tts ? 1 : 0) : 1,
```

**Code Sesudah (meniru `lib/pillar-campaign-ingest.js:298-303`):**
```js
words_per_clip: effectiveGlobalSettings.words_per_clip || '8-9 kata',
audio_engine_mode: effectiveGlobalSettings.audio_engine_mode
  || ((effectiveGlobalSettings.enable_tts === 0 || effectiveGlobalSettings.enable_tts === false) ? 'native_veo' : 'minimax_tts'),
no_vo_audio_bed: effectiveGlobalSettings.no_vo_audio_bed || 'native_sfx_ambience',
on_screen_text_mode: effectiveGlobalSettings.on_screen_text_mode || 'short_caption_overlay',
enable_tts: ['no_vo', 'native_veo'].includes(effectiveGlobalSettings.audio_engine_mode)
  ? 0
  : (effectiveGlobalSettings.enable_tts !== undefined ? (effectiveGlobalSettings.enable_tts ? 1 : 0) : 1),
```

**Code Sebelum (`creativePayload`, sekitar baris 249-251):**
```js
  promotion_context: planner.promotion_context || '',
  custom_instructions: planner.custom_instructions || ''
};
```

**Code Sesudah:**
```js
  promotion_context: planner.promotion_context || '',
  custom_instructions: planner.custom_instructions || '',
  recipe_visual_style: effectiveGlobalSettings.recipe_visual_style || 'default'
};
```

> ⚠️ Perbaikan B1 membuat nilai preset (mis. `scheduler_pause_at`, `approval_mode`, `enable_vo_audit`) kini ikut terbawa bila UI/engine tidak mengirimnya. Nilai yang dikirim pemanggil tetap menang (`...effectiveGlobalSettings` di akhir). Wajib uji regresi T6.

### D2. `lib/autonomous-engine.js` — perbaikan B1 + teruskan gaya

**Code Sebelum (baris 111):**
```js
const hydratedFields = buildPresetHydratedGlobalFields(operatorPreset, activePresetKey);
```

**Code Sesudah:**
```js
const hydratedFields = buildPresetHydratedGlobalFields({
  effectivePresetKey: activePresetKey,
  presetConfig: operatorPreset,
  overrides: {}
});
```

**Tambahan di objek return (setelah `words_per_clip`):**
```js
words_per_clip: ve.words_per_clip || '8-9 kata',
recipe_visual_style: ve.recipe_visual_style || 'default',
```

Tidak perlu perubahan lain di `executeAutonomousRecipePipeline`: `globalSettings` dirakit dengan `...preset` (baris 358-359) lalu diteruskan ke `ingestRecipePlannerToPillarCampaign` (baris 392), jadi `recipe_visual_style`, `audio_engine_mode`, `no_vo_audio_bed`, dan `on_screen_text_mode` ikut terbawa otomatis.

### D3. `lib/prompts.js` — ekspor helper (B6)

**Code Sebelum:**
```js
function resolvePromptAudioEngineConfig(source = {}, secondary = {}) {
...
function buildNoVoVisualStorytellingBlock({ noVoAudioBed = 'native_sfx_ambience', ... } = {}) {
```

**Code Sesudah:**
```js
export function resolvePromptAudioEngineConfig(source = {}, secondary = {}) {
...
export function buildNoVoVisualStorytellingBlock({ noVoAudioBed = 'native_sfx_ambience', ... } = {}) {
```
(Isi fungsi tidak diubah.)

### D4. `lib/recipe-visual-styles.js` — **file baru**

**Code Sebelum:** (belum ada)

**Code Sesudah (kerangka):**
```js
export const RECIPE_VISUAL_STYLES = ['default', 'warm_home_close_sequential'];

export function normalizeRecipeVisualStyle(v) {
  return RECIPE_VISUAL_STYLES.includes(v) ? v : 'default';
}

export function isWarmHomeStyle(v) {
  return normalizeRecipeVisualStyle(v) === 'warm_home_close_sequential';
}

// Susunan adegan runut: 8 klip bawaan, variasi 6/10, resep tanpa masak
export function buildWarmHomeSceneNames(n, { isNoCook = false } = {}) { /* tabel 3a usulan */ }

export const WARM_HOME_SHOT_TYPES = {
  A: 'Top-down 90deg bowl-fill: bowl rim almost touching frame edges, contents fill 80-90% of frame',
  B: 'Low 30deg pour close-up: receiving vessel fills ~70% of frame, pour stream centered',
  C: 'Extreme texture macro: lens almost touching the food, food fills 90-100% of frame, background fully blurred',
  D: 'Hand-to-lens at counter height: fingers lift or pull apart the food toward the lens, food fills ~70% of frame',
  E: 'Serving shot 30-45deg: spoon/fork entering the dish, dish fills ~70% of frame'
};

export const WARM_HOME_DEFAULTS = {
  environment: 'on a warm wooden countertop / cutting board in a tidy home kitchen, heavily blurred background (window, plant, glass jars)',
  lighting: 'soft side window daylight, warm appetizing tones, gentle soft shadows',
  optics: 'high-end smartphone footage, natural authentic look, shallow depth of field',
  props: 'brass/gold spoons, ceramic, glass or wooden bowls, glass jars, scattered raw ingredients as garnish'
};

export function buildWarmHomeStyleMandate({ clipDuration, targetClips }) { /* blok 3d usulan */ }
export function buildWarmHomeMicroPacing(clipDuration) {
  return `0.0s-${clipDuration}.0s: (single continuous action that starts exactly from the previous clip's end state)`;
}
```

### D5. `lib/recipe-production-adapter.js` — terapkan gaya + mode tanpa VO (B3, B4, B5)

**Code Sebelum (baris 330-335):**
```js
const environmentLock = visualIdentity?.resolved?.environment_prompt
  || 'in a modern bright Nordic style kitchen, featuring clean white marble countertops and light oak wood cabinets';
const lightingLock = visualIdentity?.resolved?.lighting_prompt
  || 'illuminated by soft natural daylight coming from a side window, realistic soft-shadow roll-off, clean highlights';
```

**Code Sesudah:**
```js
const recipeVisualStyle = normalizeRecipeVisualStyle(payload.recipe_visual_style);
const isWarmHome = isWarmHomeStyle(recipeVisualStyle);
const { isNoVoMode, noVoAudioBed, onScreenTextMode } = resolvePromptAudioEngineConfig(campaign || {}, payload);

const environmentLock = visualIdentity?.resolved?.environment_prompt
  || (isWarmHome ? WARM_HOME_DEFAULTS.environment
     : 'in a modern bright Nordic style kitchen, featuring clean white marble countertops and light oak wood cabinets');
const lightingLock = visualIdentity?.resolved?.lighting_prompt
  || (isWarmHome ? WARM_HOME_DEFAULTS.lighting
     : 'illuminated by soft natural daylight coming from a side window, realistic soft-shadow roll-off, clean highlights');
```

**Code Sebelum (baris 374-379, `buildSceneNames`) & 385-387 (`framingInstruction`):**
```js
const buildSceneNames = (n) => {
  if (n <= 4) return 'Hook (Retention), Preparation, Cooking Action, Plating & CTA';
  ...
};
const framingInstruction = isFoodFirstMacro ? `- FRAMING: Satisfying culinary macro ...` : `- FRAMING: Top-down 45-degree ...`;
```

**Code Sesudah:**
```js
const buildSceneNames = (n) => {
  if (isWarmHome) return buildWarmHomeSceneNames(n, { isNoCook: /puding|pudding|minuman|drink|smoothie|salad/i.test(`${category} ${recipeTitle}`) });
  if (n <= 4) return 'Hook (Retention), Preparation, Cooking Action, Plating & CTA';
  ...
};
const framingInstruction = isWarmHome
  ? `- FRAMING (MANDATORY, pick ONE per scene, never a wide shot):\n${Object.entries(WARM_HOME_SHOT_TYPES).map(([k, v]) => `  ${k}) ${v}`).join('\n')}`
  : (isFoodFirstMacro ? `...lama...` : `...lama...`);
```

**`visualMandate` (baris 393-411):** bila `isWarmHome`, ganti baris `STEP-BY-STEP FOOD TRANSFORMATION` menjadi versi runut + pengecualian klip 1:
```js
isWarmHome
  ? `- SEQUENTIAL FOOD TRANSFORMATION: Scene 1 is a teaser of the FINISHED "${recipeTitle}". From Scene 2 follow the real recipe order: ingredients added one at a time -> mixing -> transfer to ${cookwareKit.pan_bakeware} -> visible bridge scene for raw->cooked (oven / simmering / chilling) -> cooked result -> final serving matching Scene 1 from another angle. Each scene STARTS from the exact end state of the previous scene.`
  : `- STEP-BY-STEP FOOD TRANSFORMATION: ...lama...`,
```
dan tambahkan `buildWarmHomeStyleMandate({ clipDuration, targetClips })` di akhir array.

**Code Sebelum (baris 415-416, `visualModeInstruction`):** memuat `Shot on Phase One XF IQ4 (150MP), 100mm Macro Food Photography lens` dan `0.0s-2.0s: (Top-down 45-degree camera focusing smoothly on action)`.

**Code Sesudah:** bila `isWarmHome`, optik diganti `WARM_HOME_DEFAULTS.optics`, angle diganti `[Shot type A-E chosen for this scene]`, micro-pacing diganti `buildWarmHomeMicroPacing(clipDuration)`. Perlakuan sama untuk contoh JSON baris 435-436 dan template di baris 520-527. Gaya lama tidak berubah.

**Code Sebelum (baris 431-432, `sceneRequirementsPrompt`):**
```js
`Each scene MUST contain: index, scene_function (...), duration_seconds (${clipDuration}), ${visualActionInstruction}, on_screen_text (short overlay graphic / measurement text), voice_over (natural ${targetLanguage}, max ${wordsPerClip}), sfx_prompt (culinary ambient sounds), t2i_prompt (...), i2v_prompt (...), recipe_step_indices, product_ids.`
```

**Code Sesudah:**
```js
const voFieldSpec = isNoVoMode
  ? `voice_over (MUST be empty string "")`
  : `voice_over (natural ${targetLanguage}, max ${wordsPerClip})`;
const sfxFieldSpec = isWarmHome || isNoVoMode
  ? `ambient_sfx_cue (specific ASMR foley matching THIS action, e.g. "thick batter folding with silicone spatula, soft ceramic clink"), sfx_prompt (same text)`
  : `sfx_prompt (culinary ambient sounds)`;
const shotFieldSpec = isWarmHome ? `shot_type ("A"|"B"|"C"|"D"|"E"), ` : '';
`Each scene MUST contain: index, scene_function (...), duration_seconds (${clipDuration}), ${shotFieldSpec}${visualActionInstruction}, on_screen_text (${isWarmHome ? 'max 5 words, upper third' : 'short overlay graphic / measurement text'}), ${voFieldSpec}, ${sfxFieldSpec}, t2i_prompt (...), i2v_prompt (...), recipe_step_indices, product_ids.`
```

**Code Sebelum (baris 472, hook fidelity):**
```js
`   - PLANNER HOOK FIDELITY (CRITICAL): Scene 1 MUST have scene_function "hook" and voice_over EXACTLY equal to: "${hook}". ...`,
```

**Code Sesudah:**
```js
isNoVoMode
  ? `   - HOOK AS ON-SCREEN TEXT: Scene 1 MUST have scene_function "hook", voice_over "", and on_screen_text = a max 5-word version of: "${hook}". FINAL scene on_screen_text = short version of: "${mandatoryOutroLine || cta}".`
  : `   - PLANNER HOOK FIDELITY (CRITICAL): ...lama...`,
```
Baris `FINAL scene MUST end with: "${mandatoryOutroLine || cta}"` (baris 475) hanya dipakai bila bukan `isNoVoMode`. Bila `isNoVoMode`, sisipkan `buildNoVoVisualStorytellingBlock({ noVoAudioBed, onScreenTextMode, languageLabel })` setelah `visualMandate`.

**Code Sebelum (baris 592 & 637-640):**
```js
const scenesArray = enforceExactRecipeHook(parsed.scenes || [], hook);
...
validateRecipeProductionPackage(finalPackage, { expectedHook: hook, expectedSceneCount: targetClips });
```

**Code Sesudah:**
```js
const scenesArray = isNoVoMode
  ? enforceNoVoRecipeScenes(parsed.scenes || [], { hook, outro: mandatoryOutroLine || cta })
  : enforceExactRecipeHook(parsed.scenes || [], hook);
...
validateRecipeProductionPackage(finalPackage, {
  expectedHook: isNoVoMode ? '' : hook,
  expectedSceneCount: targetClips,
  noVo: isNoVoMode
});
```

**Pemetaan output (baris 610-630 & 692-707):** tambahkan `ambient_sfx_cue: scene.ambient_sfx_cue || scene.sfx_prompt || ''` dan `shot_type: scene.shot_type || ''` di `storyboard[]` dan `scenes[]`; `voiceover[].ambient_sfx_cue` diisi sama (dibaca G-Labs, B5). Tambahkan `no_vo_audio_bed` & `on_screen_text_mode` ke `finalPackage` (dibaca FFmpeg sebagai cadangan).

**Gate kualitas VO (baris 710):**
```js
// Sebelum
if (recipeGateMode !== 'off') {
// Sesudah
if (recipeGateMode !== 'off' && !isNoVoMode) {
```

**`video_dna`:** bila `isWarmHome` → `camera_angle: 'extreme_close_multi_shot'`, `visual_style: 'warm_home_authentic'`.

**`getCookwareKit`:** tetap; bila `isWarmHome` tambahkan baris `* Props: ${WARM_HOME_DEFAULTS.props}` di LOCKED COOKWARE PALETTE.

### D6. `lib/recipe-campaign-contract.js` — kontrak mode tanpa VO (B3)

**Code Sebelum:**
```js
export function validateRecipeProductionPackage(pkg, options = {}) {
  ...
  const expectedHook = String(options.expectedHook || '').trim();
  if (expectedHook) { ... }
```

**Code Sesudah:**
```js
export function enforceNoVoRecipeScenes(scenes, { hook = '', outro = '' } = {}) {
  if (!Array.isArray(scenes)) return [];
  const last = scenes.length - 1;
  return scenes.map((scene, i) => ({
    ...scene,
    scene_function: i === 0 ? 'hook' : scene.scene_function,
    voice_over: '',
    on_screen_text: String(scene.on_screen_text || (i === 0 ? hook : i === last ? outro : '')).trim()
  }));
}

export function validateRecipeProductionPackage(pkg, options = {}) {
  ...
  if (options.noVo) {
    if (pkg.scenes[0]?.scene_function !== 'hook') throw new Error('Scene pertama paket produksi resep wajib bertipe hook.');
    if (pkg.scenes.some(s => String(s.voice_over || '').trim())) throw new Error('Mode tanpa VO: voice_over wajib kosong di semua scene.');
    if (!String(pkg.scenes[0]?.on_screen_text || '').trim()) throw new Error('Mode tanpa VO: teks layar scene pertama (hook) wajib diisi.');
  }
  const expectedHook = String(options.expectedHook || '').trim();
  if (expectedHook) { ...tetap... }
```

### D7. `lib/operator-presets.js` — preset sistem baru

**Code Sebelum:** hanya ada `recipe_campaign` (label "Recipe Campaign Default", `omni_flash`, 4 dtk, 6 klip, `minimax_tts`).

**Code Sesudah (tambahan, `recipe_campaign` tidak disentuh):**
```js
recipe_warm_home_asmr_omni4: {
  schema_version: '2',
  label: 'Resep Dapur Hangat ASMR — 8 Klip Omni 4 dtk',
  campaign_kinds: ['recipe_campaign'],
  basic_strategy: {
    // salin dari recipe_campaign, lalu ubah:
    audio_engine_mode: 'no_vo',
    no_vo_audio_bed: 'native_sfx_ambience',
    on_screen_text_mode: 'short_caption_overlay',
    enable_audio_segment: false,
    enable_vo_audit: 0,
    ai_directive: 'Video resep ASMR tanpa narasi; kamera super dekat (bidikan A-E), adegan runut satu gerakan per klip, dapur rumah hangat.'
  },
  visual_engine: {
    visual_style: 'Macrophotography',
    visual_mode: 'hybrid_lock',
    video_model: 'omni_flash',
    clip_duration: 4,
    face_visibility: 'Faceless',
    target_clips_count: 8,
    words_per_clip: '8-9 kata',
    aspect_ratio: '9:16',
    recipe_visual_style: 'warm_home_close_sequential'
  },
  product_bridging: { is_bridging_active: false, bridging_mode: 'select_existing', bridge_at_clip: 2, bridge_duration_clips: 1 },
  workflow: { /* salin dari recipe_campaign */ audio_engine_mode: 'no_vo', enable_tts: false, enable_motion_text: true, motion_text_style: 'minimal_white', motion_text_position: 'top' }
}
```
Catatan hasil verifikasi kode & video sampel (`docs/_sample`):
- `lib/video-studio-processor.js:1162` & `1274–1313` hanya merender `onScreenTexts` saat `effectiveEnableMotionText === 1`, sehingga `enable_motion_text: true` wajib aktif dengan `motion_text_style: 'minimal_white'` dan `motion_text_position: 'top'` (bukan `0` / `floating_white_yellow`).
- `visual_style: 'Macrophotography'` dipakai agar konsisten dengan dropdown `app/settings/presets/page.js` dan enum `lib/operator-content-contract.js`.
- Penyempurnaan gaya di `lib/recipe-visual-styles.js` & `getCookwareKit`: aksi sensorik pembuka/penutup spesifik (crack shell, molten scoop, crispy snap, crumb squish), properti latar bokeh (mangkuk bahan, serbet linen, kertas roti), pengelompokan cepat 1–2 bahan di Klip 2–3 dengan kamera locked-off stabil, momen tabur topping/garnish, bridge fisik konkret (sarung oven / freezer / tekstur berubah), serta loyang/gelas adaptif terhadap judul resep.

### D8. `app/settings/presets/page.js` — dropdown "Gaya Visual Resep" (B8)

**Code Sebelum:** `DEFAULT_FORM` (baris ~40-74), `fromConfig` (baris 136-150), `toConfig` `visual_engine` (baris 261-268) tidak punya `recipe_visual_style`.

**Code Sesudah:**
```js
// DEFAULT_FORM
recipe_visual_style: 'default',
// fromConfig
recipe_visual_style: ve.recipe_visual_style || 'default',
// toConfig.visual_engine
recipe_visual_style: f.recipe_visual_style || 'default',
```
Dropdown (hanya tampil bila `form.campaign_kinds.includes('recipe_campaign')`), memakai token CSS semantik:
```jsx
<select value={form.recipe_visual_style} onChange={e => set('recipe_visual_style', e.target.value)}>
  <option value="default">Bawaan (Dapur Nordik, 45° dari atas)</option>
  <option value="warm_home_close_sequential">Dapur Hangat — Dekat & Runut (ASMR)</option>
</select>
```
Kartu preset: tampilkan badge kecil "🍳 Dapur Hangat" bila gaya aktif.

### D9. `public/mockup_preset_gaya_resep.html` — **file baru (Tahap 1)**

Mockup mandiri Light/Dark: form Preset bagian Visual Engine dengan dropdown baru, penjelasan singkat 5 bidikan A–E (gambar kotak sederhana), contoh susunan 8 klip, dan badge di kartu preset. Disajikan via `npm run mockup:serve` → `http://127.0.0.1:4199/mockup_preset_gaya_resep.html`.

### D10. Kartu menu (`sot/menus/kartu/presets.md`, `sot/menus/kartu/auto-pipeline.md`)

Tambah butir: field `recipe_visual_style`, preset sistem `recipe_warm_home_asmr_omni4`, dan catatan bahwa Video Resep kini mendukung mode `no_vo`. Perbarui tanggal & versi. (Wajib di commit rilis.)

---

## E. Pengujian

| ID | Uji | Cara |
|---|---|---|
| T1 | `normalizeRecipeVisualStyle`, `buildWarmHomeSceneNames(6/8/10, isNoCook)` | `tests/recipe-visual-styles.test.js` (baru) |
| T2 | Kontrak no-VO: `enforceNoVoRecipeScenes` mengosongkan VO, isi teks hook/outro; validator menolak VO terisi | tambah di `tests/recipe-campaign-contract.test.js` |
| T3 | Ingest: preset `recipe_warm_home_asmr_omni4` → `campaignData.audio_engine_mode === 'no_vo'`, `enable_tts === 0`, payload item berisi `recipe_visual_style` | tambah di `tests/recipe-campaign-ingest.test.js` |
| T4 | Adapter (Gemini di-mock): prompt memuat bidikan A–E & blok no-VO; tidak memuat "Phase One"; output `ambient_sfx_cue` terisi, VO kosong | tambah di `tests/recipe-hook-fidelity.test.js` / `recipe-dual-visual-mode.test.js` |
| T5 | Validator OPC v2.75.0: item resep `no_vo` dengan VO kosong → `ok: true` (tidak memicu smart resume ke generate) | tambah di `tests/opc-generation-validation.test.mjs` |
| T6 | **Regresi gaya lama:** preset `recipe_campaign` → prompt identik dengan sebelum (snapshot), hook fidelity tetap aktif; nilai `approval_mode`/`scheduler_pause_at` dari pemanggil tetap menang | `tests/recipe-hook-fidelity.test.js`, `tests/test-autonomous-recipe-pipeline.test.js`, `tests/preset-and-duration-ingest.test.js` |
| T7 | Roundtrip form preset menyimpan `recipe_visual_style` | `tests/operator-preset-roundtrip.test.js` |

Semua perintah diawali `PG_SEARCH_PATH=dev`; build lokal: `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`.

**Uji Dev (manual, setelah deploy SHA branch):** 3 kampanye dengan preset baru — (1) kue/baking, (2) minuman, (3) puding tanpa masak. Daftar cek pengguna: kamera sedekat referensi di tiap klip, wadah sama antar klip, urutan sesuai resep, tidak ada suara orang/musik, teks layar ≤5 kata di atas, caption memuat resep lengkap. Plus 1 kampanye dengan preset lama untuk memastikan tidak berubah.

---

## F. Risiko & Penanganan

| Risiko | Penanganan |
|---|---|
| Perbaikan B1 mengubah perilaku kampanye resep lama (nilai preset kini terbawa) | Nilai pemanggil tetap menang; uji regresi T6; sebutkan di catatan rilis. |
| Omni tetap menghasilkan suara orang/musik | Mode `no_vo` memakai `compileVeoAmbientOnlyPrompt` (ZERO speech/music); cek di uji Dev. |
| Gambar awal terlalu jauh → bidikan dekat gagal | Bidikan A–E juga dimasukkan ke `t2i_prompt`; Visual QC start frame yang ada tetap berjalan; amati klip 1 & bidikan C saat uji Dev. |
| `enable_motion_text: 0` mematikan teks layar | Verifikasi di T5/uji Dev; fallback `enable_motion_text: 1`. |
| Brand dengan Visual Identity khusus (mis. lengan tertutup, lokasi tertentu) | Gaya hanya mengisi bawaan saat VI kosong; anchor & wardrobe VI tetap dipakai. |

---

## Execution Task List

- [x] **Tahap 0 — Persiapan Branch**: `git checkout main && git pull`, `git checkout -b fitur/gaya-resep-dapur-hangat`; arsipkan `implementation_plan.md` lama ke `catatan-kerja/rencana/` + `_DAFTAR_ISI.md`; salin rencana ini menjadi `implementation_plan.md`.
- [x] **Tahap 1 — Mockup HTML** (`public/mockup_preset_gaya_resep.html`, D9): sajikan via server mockup lokal (`http://127.0.0.1:4199/mockup_preset_gaya_resep.html`), **tunggu persetujuan pengguna** sebelum lanjut.
- [x] **Tahap 2 — Perbaikan alur preset → kampanye resep** (D1, D2): perbaiki pemanggilan `buildPresetHydratedGlobalFields`, kirim field audio ke `campaignData`, bawa `recipe_visual_style` ke payload item. Tulis T3 & T6 (bagian ingest).
- [x] **Tahap 3 — Modul gaya & ekspor helper** (D3, D4): buat `lib/recipe-visual-styles.js`, ekspor 2 helper di `lib/prompts.js`. Tulis T1.
- [x] **Tahap 4 — Kontrak & adapter resep** (D5, D6): terapkan gaya `warm_home_close_sequential` dan mode `no_vo` (VO kosong, hook/outro → teks layar, `ambient_sfx_cue`, lewati gate VO). Tulis T2, T4, T5, T6 (snapshot prompt lama).
- [x] **Tahap 5 — Preset sistem & form Preset** (D7, D8): tambah `recipe_warm_home_asmr_omni4`, dropdown & badge di Preset Manager sesuai mockup yang disetujui. Verifikasi render `on_screen_text` dengan `enable_motion_text: true`, `motion_text_style: 'minimal_white'`, `motion_text_position: 'top'`. Tulis T7.
- [x] **Tahap 6 — Verifikasi lokal**: jalankan seluruh test resep/preset/OPC terkait dengan `PG_SEARCH_PATH=dev`, lalu `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`.
- [x] **Tahap 7 — Commit, push & deploy Dev**: commit + `git push -u origin fitur/gaya-resep-dapur-hangat` (tanpa `npm run release`); `npm run deploy:dev:atomic -- --ref <full-sha> --apply --confirm-dev`; verifikasi wajib SOP (current, manifest, HTTP 200, PM2, `pm_cwd`, `PG_SEARCH_PATH`, `PGPOOL_MAX`).
- [x] **Tahap 8 — Uji Dev oleh pengguna**: 3 video preset baru + 1 video preset lama; laporkan daftar cek ke pengguna. (Lulus uji Dev 1 Des 2026 setelah perbaikan blender motor base + ASMR per-clip balancing + G-Labs black frame guard.)
- [x] **Tahap 9 — Naik Staging (setelah lolos + minimal 1 hari atau izin pengguna)**: merge `--no-ff` ke `main`, `npm run release-non-interactive -- --type minor ...` dengan kartu menu D10 di commit yang sama, deploy SHA rilis ke Staging, hapus branch fitur.
