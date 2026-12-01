# Rencana Implementasi: Gaya "Dapur Hangat — Dekat & Runut (ASMR)" untuk Kampanye Multiplier

- **Tujuan:** Memungkinkan gaya visual `warm_home_close_sequential` (**Dapur Hangat — Dekat & Runut / ASMR**) digunakan penuh di jalur **Multiplier Lab**, **Auto Pipeline (`multiplier_campaign`)**, dan **Preset Manager** (termasuk dukungan penyisipan produk afiliasi secara visual di klip bridging).
- **Basis Codebase:** Branch `fitur/gaya-resep-dapur-hangat` (`7524ba0`) yang berada di atas `main` (`8948624`, v2.75.0).
- **Strategi Branch (SOP Alur Branch):** Disarankan menyelesaikan uji Dev + merge `fitur/gaya-resep-dapur-hangat` ke `main` terlebih dahulu, lalu membuat branch baru `fitur/multiplier-dapur-hangat` dari `main` agar satu branch tetap satu fitur bersih (atau lanjut hanya jika pengguna menginstruksikan penggabungan di Dev).
- **Melibatkan UI:** **Ya** (dropdown gaya di `MultiplierConfigurationForm.js` Accordion 2 dan perluasan kondisi tampil di `Preset Manager`) → **Tahap 1 wajib mockup HTML** (`public/mockup_multiplier_dapur_hangat.html`), disetujui pengguna sebelum edit kode backend maupun React.
- **Perubahan database / migrasi:** **Tidak ada.** `recipe_visual_style` disimpan di JSON preset (`config.visual_engine.recipe_visual_style`) dan JSON konfigurasi tugas (`re_multiplier_tasks.vso_config_json` / `shared_config.vso`) yang sudah bertipe JSON.
- **Proteksi Regresi & Snapshot:** Gaya hanya aktif bila `recipe_visual_style === 'warm_home_close_sequential'`. Seluruh kampanye Multiplier lama (`recipe_visual_style` kosong/`'default'`) **tidak berubah** sedikit pun agar snapshot test (`vo-contract-prompt-snapshot.test.mjs` V3 Multiplier) tetap cocok 100% byte-for-byte.

---

## A. Hasil Audit Kode Jalur Multiplier

| # | Temuan | Lokasi | Dampak |
|---|---|---|---|
| **M1** | `buildMultiplierPhase2Prompt()` tidak membaca `recipe_visual_style`; selalu memakai framing generic (`Phase One XF IQ4` / VI standard) & tidak menyuntikkan katalog bidikan **Shot A–E** serta mandat adegan runut (`buildWarmHomeStyleMandate`). | `lib/prompts.js:4185-4827` | Remix Multiplier jatuh ke gaya standar, tidak se-dekat & se-runut Video Resep Dapur Hangat. |
| **M2** | `buildMultiplierStartFrameRequest()` menambahkan `(Framing Lock: chest-down tabletop close-up framing cropped cleanly below collarbones...)` pada semua prompt faceless bertangan live-action. | `lib/multiplier-start-frame-request.js:169-177` | Dapat bertabrakan dengan bidikan ekstrem makro `Shot A` (90° overhead full bowl) atau `Shot C` (makro ekstrem). |
| **M3** | `handleVisualGeneration` memanggil `compileVeoAmbientOnlyPrompt` dengan `withAmbience` default `true`, tidak mematikan ambience untuk `warm_home_close_sequential` seperti di worker OPC; dan `handleFFmpegMuxing` selalu mengirim `finishingMeta.hookTitle` (tidak dikosongkan untuk `isWarmHomeNoVo`). | `lib/re-multiplier-worker.js:1568-1574`, `lib/re-multiplier-worker.js:1869`, bdk. `lib/scheduler-processors.js:8600-8608, 9000-9030` | Berisiko muncul suara dengung ruangan (room-tone drone) di Veo ASMR & kartu hook muncul ganda di atas motion text. |
| **M4** | `executeAutonomousMultiplierPipeline()` tidak meneruskan `recipe_visual_style` ke `vsoConfig`. | `lib/autonomous-engine.js:1208-1246` | Auto Pipeline `multiplier_campaign` kehilangan `recipe_visual_style` saat menyusun task Multiplier. |
| **M5** | Preset `recipe_warm_home_asmr_omni4` hanya memiliki `campaign_kinds: ['recipe_campaign']` dan `is_bridging_active: false`. Belum ada preset sistem `multiplier_campaign` untuk Dapur Hangat ASMR. | `lib/operator-presets.js:370-416` | Preset tidak muncul di dropdown Multiplier Lab maupun Auto Pipeline tab `Video Multiplier`. |
| **M6** | Form `Preset Manager` hanya menampilkan dropdown `#preset-recipe-visual-style` bila `campaign_kinds.includes('recipe_campaign')`; dan `MultiplierConfigurationForm.js` belum punya state/input `recipeVisualStyle`. | `app/settings/presets/page.js:1161`, `app/components/campaign-forms/MultiplierConfigurationForm.js:231-247, 337-346, 976-989, 2569-2585` | Operator tidak bisa memilih atau menyimpan gaya Dapur Hangat khusus untuk preset/kampanye Multiplier dari UI. |

---

## B. Rancangan Arsitektur Ringkas

1. **Helper Bersama (`lib/recipe-visual-styles.js`):** tambah helper terpusat `isWarmHomeConfig(...)` (dipakai bersama oleh worker OPC `scheduler-processors.js`, worker Multiplier `re-multiplier-worker.js`, dan `prompts.js`) serta `buildMultiplierWarmHomeMandate(...)` yang menyusun blok Shot A–E + aturan transisi runut versi Multiplier (menyelaraskan Original Storyboard menjadi adegan berurutan 1 gerakan per klip + `shot_type` opsional pada JSON output).
2. **Prompt Remake Multiplier (`lib/prompts.js`):** ketika `isWarmHomeStyle(aesthetics?.recipe_visual_style || vso?.recipe_visual_style)`:
   - Isi default environment & lighting memakai `WARM_HOME_DEFAULTS` jika VI tidak mengunci lokasi/cahaya custom.
   - Override `targetOpticsInstruction` memakai label sudut Shot A–E & optik `WARM_HOME_DEFAULTS.optics`.
   - Pakai `buildWarmHomeMicroPacing(clipDuration)` untuk micro-pacing pendek 4 dtk.
   - Sisipkan mandat Shot A–E + aturan runut (tidak mengubah prompt snapshot lama ketika `recipe_visual_style !== 'warm_home_close_sequential'`).
3. **Worker & T2I Start Frame (`lib/re-multiplier-worker.js`, `lib/multiplier-start-frame-request.js`):**
   - `buildMultiplierStartFrameRequest`: lewati injeksi `chest-down` `Framing Lock` bila `isWarmHomeStyle(aesthetics?.recipe_visual_style)` (cukup jaga negative/positive guardrail bebas wajah yang sudah ada di prompt layer).
   - `handleVisualGeneration`: set `withAmbience: isWarmHomeRecipe ? false : ...` pada `compileVeoAmbientOnlyPrompt`.
   - `handleFFmpegMuxing`: kosongkan `hookTitle` untuk `isWarmHomeNoVo` (selaras OPC `scheduler-processors.js:9030`) dan gunakan fallback `loudnessTarget` `-21` bila mode `no_vo` belum punya override `loudness_target`.
4. **Preset Sistem Baru (`multiplier_warm_home_asmr_omni4`):**
   - `campaign_kinds: ['multiplier_campaign']`, `video_model: 'omni_flash'`, `clip_duration: 4`, `target_clips_count: 8`, `recipe_visual_style: 'warm_home_close_sequential'`, `audio_engine_mode: 'no_vo'`, `no_vo_audio_bed: 'native_sfx_ambience'`, `on_screen_text_mode: 'short_caption_overlay'`, `motion_text_style: 'minimal_white'`, `motion_text_position: 'top'`, `loudness_target: -21`, `is_bridging_active: true`, `bridging_mode: 'select_existing'`, `vo_product_mention: 'none'`, `bridge_at_clip: 2`, `bridge_duration_clips: 1`, `generate_recipe: true`.
   - Preset lama `recipe_warm_home_asmr_omni4` (`recipe_campaign`) tetap utuh agar tidak mematahkan test & kontrak Video Resep.

---

## C. Rincian Perubahan per File (Code Sebelum & Code Sesudah)

### C1. `lib/recipe-visual-styles.js` — Tambah helper deteksi terpusat & mandat Multiplier

**Code Sebelum (bagian bawah `lib/recipe-visual-styles.js`, baris 115–137):**
```js
export function buildWarmHomeMicroPacing(clipDuration = 4) {
  const half = Math.max(1.5, Math.round((Number(clipDuration || 4) / 2) * 10) / 10);
  const end = Number(clipDuration || 4);
  return `0.0s-${half}s: (Focused tactile motion in extreme close framing), ${half}s-${end}.0s: (Crisp clean action completion — one continuous move per clip)`;
}
```

**Code Sesudah (tambahan fungsi terpusat di bagian bawah `lib/recipe-visual-styles.js`):**
```js
export function buildWarmHomeMicroPacing(clipDuration = 4) {
  const half = Math.max(1.5, Math.round((Number(clipDuration || 4) / 2) * 10) / 10);
  const end = Number(clipDuration || 4);
  return `0.0s-${half}s: (Focused tactile motion in extreme close framing), ${half}s-${end}.0s: (Crisp clean action completion — one continuous move per clip)`;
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

export function buildMultiplierWarmHomeMandate({ clipDuration = 4, targetClips = 8 } = {}) {
  const shotCatalog = Object.entries(WARM_HOME_SHOT_TYPES)
    .map(([k, v]) => `  ${k}) ${v}`)
    .join('\n');
  return [
    `WARM HOME CLOSE & SEQUENTIAL MULTIPLIER MANDATE ("Dapur Hangat — Dekat & Runut"):`,
    `- TARGET FORMAT: ${targetClips} sequential ${clipDuration}s clips in extreme close-up tabletop framing (NO wide kitchen shots).`,
    `- FRAMING CATALOG (pick ONE shot_type per clip, fill 70-100% of 9:16 frame):\n${shotCatalog}`,
    `- SEQUENTIAL ACTION CONTINUITY: Adapt the Original Storyboard steps into concrete chronological cooking actions — Clip 1 is a tactile close-up teaser of the FINISHED dish/result; Clip 2..${Math.max(2, targetClips - 1)} execute steps in real culinary order (one physical move per clip, matching vessel from previous clip, mandatory physical heat/chill transition clip when raw turns cooked/set); final clip serves the finished result from a fresh close angle.`,
    `- COOKWARE & BLENDER COMPLETENESS: Keep locked cookware palette identical across clips; if using a blender/chopper/mixer, always describe complete countertop unit with electric motor base + rotary dial + fitted lid while operating.`,
    buildWarmHomeStyleMandate({ clipDuration, targetClips })
  ].join('\n');
}
```

---

### C2. `lib/prompts.js` — Dukungan `warm_home_close_sequential` di `buildMultiplierPhase2Prompt`

**Code Sebelum (`lib/prompts.js` baris 4236–4245, 4446–4469, 4784–4804):**
```js
  const targetEnvInstruction = envPolicy === 'planner_driven'
    ? `[Per-clip location chosen from this scene's story beat: hook/problem clip = the place where the problem happens (named or implied in the hook line); preparation clips = home kitchen zone; final result clip = where the result is enjoyed. Never prepare food outdoors. Use "${fallbackLoc}" only if the beat implies no place.]`
    : (vsoEnvText || '[Location/Setting]');
  const targetLightInstruction = (vso?.lightingStyleCustom || vso?.lighting_style_custom || vso?.resolved?.lighting_prompt)
    ? (vso.lightingStyleCustom || vso.lighting_style_custom || vso.resolved.lighting_prompt)
    : '[Lighting Mood/Ambiance]';
```
```js
  const targetOpticsInstruction = (vso?.opticsPrompt || vso?.optics_prompt || vso?.resolved?.optics_prompt)
    || (envPolicy === 'planner_driven' ? opticsFromVI : null)
    || '(Angle: Top-down 45-degree tabletop macro / tight overhead culinary framing), (Shot on Phase One XF IQ4 (150MP), 100mm Macro Food Photography lens, soft appetizing shallow depth of field)';
```
```js
${vsoSection}

${visualModeInstructions}${applianceCompletenessRule}
```

**Code Sesudah (`lib/prompts.js`, mengimpor helper dari `./recipe-visual-styles.js`):**
```js
  const isWarmHomeRecipe = isWarmHomeCampaignConfig(aesthetics, vso, bridging);
  const targetEnvInstruction = envPolicy === 'planner_driven'
    ? `[Per-clip location chosen from this scene's story beat: hook/problem clip = the place where the problem happens (named or implied in the hook line); preparation clips = home kitchen zone; final result clip = where the result is enjoyed. Never prepare food outdoors. Use "${fallbackLoc}" only if the beat implies no place.]`
    : (vsoEnvText || (isWarmHomeRecipe ? WARM_HOME_DEFAULTS.environment : '[Location/Setting]'));
  const targetLightInstruction = (vso?.lightingStyleCustom || vso?.lighting_style_custom || vso?.resolved?.lighting_prompt)
    ? (vso.lightingStyleCustom || vso.lighting_style_custom || vso.resolved.lighting_prompt)
    : (isWarmHomeRecipe ? WARM_HOME_DEFAULTS.lighting : '[Lighting Mood/Ambiance]');
```
```js
  const warmHomeOpticsTuple = `(Angle: [Shot type A-E extreme close framing, 70-100% frame fill, never a wide shot]), (${WARM_HOME_DEFAULTS.optics})`;
  const targetOpticsInstruction = isWarmHomeRecipe
    ? warmHomeOpticsTuple
    : ((vso?.opticsPrompt || vso?.optics_prompt || vso?.resolved?.optics_prompt)
      || (envPolicy === 'planner_driven' ? opticsFromVI : null)
      || '(Angle: Top-down 45-degree tabletop macro / tight overhead culinary framing), (Shot on Phase One XF IQ4 (150MP), 100mm Macro Food Photography lens, soft appetizing shallow depth of field)');
  const effectiveKineticPacing = isWarmHomeRecipe ? buildWarmHomeMicroPacing(clipDuration) : kineticPacing;
  const effectiveActionPacing = isWarmHomeRecipe ? buildWarmHomeMicroPacing(clipDuration) : actionPacing;
  const effectiveGenericPacing = isWarmHomeRecipe ? buildWarmHomeMicroPacing(clipDuration) : genericPacing;
  const warmHomeMandateSection = isWarmHomeRecipe
    ? `\n\n${buildMultiplierWarmHomeMandate({ clipDuration, targetClips: targetClipsCount })}`
    : '';
```
Dan menyisipkan `${warmHomeMandateSection}` tepat sebelum/sesudah `${visualModeInstructions}${applianceCompletenessRule}`, serta menambah `"shot_type": "A"|"B"|"C"|"D"|"E"` hanya jika `isWarmHomeRecipe` true (sehingga snapshot lama 0% berubah).

---

### C3. `lib/multiplier-start-frame-request.js` — Hormati Shot A–E saat `warm_home_close_sequential`

**Code Sebelum (`lib/multiplier-start-frame-request.js` baris 169–177):**
```js
  if (isFacelessCropped) {
    effectivePrompt = effectivePrompt
      .replace(/eye-level medium shot showing the room context/gi, 'angled-down chest-down tabletop close-up focused on hands and workspace with blurred room context behind')
      .replace(/\bin a cheerful toast\b/gi, 'resting at tabletop height')
      .replace(/\btoward camera in toast\b/gi, 'gently over the tabletop');
    if (!/\(Framing Lock:/i.test(effectivePrompt)) {
      effectivePrompt = `${effectivePrompt} (Framing Lock: chest-down tabletop close-up framing cropped cleanly below collarbones, upper frame edge below shoulders, camera tilted downward focusing solely on hands and table objects)`;
    }
  }
```

**Code Sesudah (`lib/multiplier-start-frame-request.js`):**
```js
  const isWarmHomeStyleTask = isWarmHomeCampaignConfig(aesthetics, bridging);
  if (isFacelessCropped && !isWarmHomeStyleTask) {
    effectivePrompt = effectivePrompt
      .replace(/eye-level medium shot showing the room context/gi, 'angled-down chest-down tabletop close-up focused on hands and workspace with blurred room context behind')
      .replace(/\bin a cheerful toast\b/gi, 'resting at tabletop height')
      .replace(/\btoward camera in toast\b/gi, 'gently over the tabletop');
    if (!/\(Framing Lock:/i.test(effectivePrompt)) {
      effectivePrompt = `${effectivePrompt} (Framing Lock: chest-down tabletop close-up framing cropped cleanly below collarbones, upper frame edge below shoulders, camera tilted downward focusing solely on hands and table objects)`;
    }
  } else if (isFacelessCropped && isWarmHomeStyleTask) {
    effectivePrompt = effectivePrompt
      .replace(/eye-level medium shot showing the room context/gi, 'tight close-up culinary framing focused on hands and vessel')
      .replace(/\bin a cheerful toast\b/gi, 'resting at tabletop height')
      .replace(/\btoward camera in toast\b/gi, 'gently over the tabletop');
  }
```

---

### C4. `lib/re-multiplier-worker.js` — Selaraskan Audio ASMR (`withAmbience: false`, `hookTitle`, `-21 LUFS`)

**Code Sebelum (`lib/re-multiplier-worker.js` baris 1566–1574 & 1868–1875):**
```js
        const sfxCue = storyboard[c - 1]?.ambient_sfx_cue || '';
        const { compileVeoAmbientOnlyPrompt } = await import('./veo-native-audio.js');
        finalPrompt = compileVeoAmbientOnlyPrompt({
          basePrompt: expectedPrompt,
          sfxCue,
          withSfx: audioConfig.enable_native_sfx !== undefined ? Boolean(audioConfig.enable_native_sfx) : true,
          withAmbience: audioConfig.enable_native_ambience !== undefined ? Boolean(audioConfig.enable_native_ambience) : true,
          antiMusic: audioConfig.anti_music_guardrail !== undefined ? Boolean(audioConfig.anti_music_guardrail) : true
        });
```
```js
      bridgeAtClip: resolvedMuxBridgeClip,
      hookTitle: finishingMeta.hookTitle,
      isHerbalProduct: finishingMeta.isHerbalProduct,
      finishingPlan: finishingMeta.finishingPlan,
      finishingTemplate: finishingMeta.finishingTemplate,
      captionMode: finishingMeta.captionMode,
      loudnessTarget: finishingMeta.loudnessTarget,
```

**Code Sesudah (`lib/re-multiplier-worker.js`):**
```js
        const sfxCue = storyboard[c - 1]?.ambient_sfx_cue || '';
        const isWarmHomeRecipe = isWarmHomeCampaignConfig(aesthetics, bridging, audioConfig);
        const { compileVeoAmbientOnlyPrompt } = await import('./veo-native-audio.js');
        finalPrompt = compileVeoAmbientOnlyPrompt({
          basePrompt: expectedPrompt,
          sfxCue,
          withSfx: audioConfig.enable_native_sfx !== undefined ? Boolean(audioConfig.enable_native_sfx) : true,
          withAmbience: isWarmHomeRecipe ? false : (audioConfig.enable_native_ambience !== undefined ? Boolean(audioConfig.enable_native_ambience) : true),
          antiMusic: audioConfig.anti_music_guardrail !== undefined ? Boolean(audioConfig.anti_music_guardrail) : true
        });
```
```js
    const muxAudioEngine = audioConfig.audio_engine_mode || aesthetics.audio_engine_mode || 'minimax_tts';
    const isWarmHomeNoVo = muxAudioEngine === 'no_vo' && isWarmHomeCampaignConfig(aesthetics, bridging, audioConfig);
    const effectiveLoudnessTarget = isWarmHomeNoVo && audioConfig.loudness_target === undefined && aesthetics.loudness_target === undefined
      ? -21
      : finishingMeta.loudnessTarget;
    ...
      bridgeAtClip: resolvedMuxBridgeClip,
      hookTitle: isWarmHomeNoVo ? '' : finishingMeta.hookTitle,
      isHerbalProduct: finishingMeta.isHerbalProduct,
      finishingPlan: finishingMeta.finishingPlan,
      finishingTemplate: finishingMeta.finishingTemplate,
      captionMode: finishingMeta.captionMode,
      loudnessTarget: effectiveLoudnessTarget,
```

---

### C5. `lib/autonomous-engine.js` & `app/api/v2/recipes/autonomous-pipeline/route.js` — Bawa `recipe_visual_style` ke `vsoConfig`

**Code Sebelum (`lib/autonomous-engine.js` baris 1116–1128 & 1208–1246):**
```js
  const effectiveVisualStyle =
    overrides?.aesthetics?.visualStyle ||
    overrides?.aesthetics?.visual_style ||
    presetConfig?.visual_engine?.visual_style ||
    'photorealistic_clean';
```
```js
  const vsoConfig = {
    is_vso_active: true,
    visual_identity_preset_id: selectedVi,
    character_concept: 'faceless',
    visual_style_preset: effectiveVisualStyle,
    visualStyle: effectiveVisualStyle,
    ...
```

**Code Sesudah (`lib/autonomous-engine.js`):**
```js
  const effectiveVisualStyle =
    overrides?.aesthetics?.visualStyle ||
    overrides?.aesthetics?.visual_style ||
    presetConfig?.visual_engine?.visual_style ||
    'photorealistic_clean';
  const effectiveRecipeVisualStyle =
    overrides?.recipe_visual_style ||
    overrides?.aesthetics?.recipe_visual_style ||
    overrides?.visual_engine?.recipe_visual_style ||
    presetConfig?.visual_engine?.recipe_visual_style ||
    'default';
```
```js
  const vsoConfig = {
    is_vso_active: true,
    visual_identity_preset_id: selectedVi,
    character_concept: 'faceless',
    visual_style_preset: effectiveVisualStyle,
    visualStyle: effectiveVisualStyle,
    recipe_visual_style: effectiveRecipeVisualStyle,
    ...
```
Dan di `app/api/v2/recipes/autonomous-pipeline/route.js` (baris 270–286): teruskan `...(body.recipe_visual_style ? { recipe_visual_style: body.recipe_visual_style } : {})` dan `...(body.motion_text_position ? { motion_text_position: body.motion_text_position } : {})` ke `overrides`.

---

### C6. `lib/operator-presets.js` — Tambah preset sistem `multiplier_warm_home_asmr_omni4`

**Code Sebelum (`lib/operator-presets.js` baris 547–551, setelah `multiplier_deconstruct_remix`):**
```js
    }
  },
  recipe_labs_editorial_food: {
```

**Code Sesudah (`lib/operator-presets.js`):**
```js
    }
  },
  multiplier_warm_home_asmr_omni4: {
    schema_version: '2',
    label: 'Multiplier Dapur Hangat ASMR, 8 Klip Omni 4 dtk',
    campaign_kinds: ['multiplier_campaign'],
    planner_defaults: {
      target_audience: 'genz_casual',
      content_goal: 'Remix blueprint viral ke visual dapur dekat ASMR tanpa VO dengan sisipan produk opsional.'
    },
    basic_strategy: {
      narrative_mode: 'Storytelling',
      audio_engine_mode: 'no_vo',
      no_vo_audio_bed: 'native_sfx_ambience',
      on_screen_text_mode: 'short_caption_overlay',
      google_voice_persona: 'Puck',
      voice_provider: 'minimax',
      voice_persona: 'English_causual_narrator_vv1',
      voice_speed: 1.0,
      voice_volume: 1.0,
      tts_model_quality: 'speech-2.8-turbo',
      target_language: 'id-ID',
      target_demographic: 'genz_casual',
      target_demographic_custom: '',
      promotion_style: 'Softselling',
      enable_audio_segment: false,
      sfx_setting: 'with_sfx',
      enable_vo_audit: 0,
      generate_recipe: true,
      nextcloud_parent_folder: '/MAKNA_Multiplier',
      ai_directive: 'Remix blueprint ke video memasak ASMR tanpa narasi; kamera super dekat (bidikan A-E), adegan runut satu gerakan per klip, dapur rumah hangat.',
      mandatory_outro_line: 'Simpan & coba resep ini di rumah!'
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
    product_bridging: {
      is_bridging_active: true,
      bridging_mode: 'select_existing',
      vo_product_mention: 'none',
      bridge_at_clip: 2,
      bridge_duration_clips: 1
    },
    visual_swap: {
      is_vso_active: true,
      character_concept: 'faceless',
      subject_demographic: 'custom',
      wardrobe_style: 'custom',
      wardrobe_style_custom: '',
      lighting_style: 'window_daylight',
      lighting_style_custom: '',
      visual_style_preset: 'culinary_cinematic',
      visual_identity_preset_id: null,
      visual_identity_inline_config: null,
      visual_overrides_json: null
    },
    workflow: {
      approval_mode: 'storyboard',
      enable_tts: false,
      audio_engine_mode: 'no_vo',
      no_vo_audio_bed: 'native_sfx_ambience',
      on_screen_text_mode: 'short_caption_overlay',
      google_voice_persona: 'Puck',
      enable_native_sfx: true,
      enable_native_ambience: false,
      anti_music_guardrail: true,
      enable_glabs: true,
      enable_ffmpeg: true,
      ffmpeg_sync_option: 'smart_sync',
      ffmpeg_video_scale: 1.0,
      ffmpeg_sfx_volume: 0.0,
      ffmpeg_bgm_volume: 0.0,
      enable_motion_text: true,
      motion_text_style: 'minimal_white',
      motion_text_position: 'top',
      video_transition: 'cut',
      transition_duration: 0.3,
      finishing_template: 'none',
      caption_mode: 'hybrid',
      loudness_target: -21,
      vo_content_contract: 'off',
      vo_quality_gate: 'off',
      enable_social_post: false,
      upload_markdown: true,
      upload_spreadsheet: false,
      auto_sync_contentflow: true
    }
  },
  recipe_labs_editorial_food: {
```

---

### C7. `app/settings/presets/page.js` — Tampilkan dropdown gaya untuk `multiplier_campaign`

**Code Sebelum (`app/settings/presets/page.js` baris 1161–1186):**
```jsx
                    {Array.isArray(form.campaign_kinds) && form.campaign_kinds.includes('recipe_campaign') && (
                      <div style={{
                        padding: '12px 14px',
                        ...
                      }}>
                        <label className="form-label" htmlFor="preset-recipe-visual-style" style={{ margin: 0 }}>
                          Gaya Visual Resep
```

**Code Sesudah (`app/settings/presets/page.js`):**
```jsx
                    {Array.isArray(form.campaign_kinds) && (form.campaign_kinds.includes('recipe_campaign') || form.campaign_kinds.includes('multiplier_campaign')) && (
                      <div style={{
                        padding: '12px 14px',
                        ...
                      }}>
                        <label className="form-label" htmlFor="preset-recipe-visual-style" style={{ margin: 0 }}>
                          Gaya Visual Dapur / Resep
```

---

### C8. `app/components/campaign-forms/MultiplierConfigurationForm.js` — State, Preset, & Selector UI

**Code Sebelum (`MultiplierConfigurationForm.js` baris 91, 232–235, 337–340, 976–978, 2569–2577):**
```js
  const [visualStyle, setVisualStyle] = useState('Cinematic');
```
```js
    if (config.visual_engine) {
      setVisualStyle(config.visual_engine.visual_style || 'Cinematic');
```
```js
      visual_engine: {
        visual_style: visualStyle,
```
```js
        vso_config_json: JSON.stringify({
          narrativeMode, visualStyle, targetAi, videoModel, clipDuration, aspectRatio, faceVisibility, wordsPerClip,
```
```jsx
                      <div className="form-group">
                        <label className="form-label">Visual Style</label>
                        <select className="form-input" value={visualStyle} onChange={e => setVisualStyle(e.target.value)}>
                          <option value="Cinematic">Cinematic</option>
                          <option value="UGC">UGC</option>
                          <option value="Macrophotography">Macrophotography</option>
                        </select>
                      </div>
```

**Code Sesudah (`MultiplierConfigurationForm.js`):**
```js
  const [visualStyle, setVisualStyle] = useState('Cinematic');
  const [recipeVisualStyle, setRecipeVisualStyle] = useState('default');
```
```js
    if (config.visual_engine) {
      setVisualStyle(config.visual_engine.visual_style || 'Cinematic');
      setRecipeVisualStyle(config.visual_engine.recipe_visual_style || 'default');
```
```js
      visual_engine: {
        visual_style: visualStyle,
        recipe_visual_style: recipeVisualStyle,
```
```js
        vso_config_json: JSON.stringify({
          narrativeMode, visualStyle, recipe_visual_style: recipeVisualStyle, targetAi, videoModel, clipDuration, aspectRatio, faceVisibility, wordsPerClip,
```
```jsx
                      <div className="form-group">
                        <label className="form-label" htmlFor="multiplier-recipe-visual-style">Gaya Visual Dapur / Memasak</label>
                        <select
                          id="multiplier-recipe-visual-style"
                          className="form-input"
                          value={recipeVisualStyle}
                          onChange={e => setRecipeVisualStyle(e.target.value)}
                        >
                          <option value="default">Bawaan Multiplier (Standard Framing)</option>
                          <option value="warm_home_close_sequential">Dapur Hangat: Dekat &amp; Runut (ASMR)</option>
                        </select>
                      </div>
```
*(Plus badge/info singkat di UI bila `recipeVisualStyle === 'warm_home_close_sequential'`, memakai 100% Semantic CSS Tokens tanpa hardcoded colors.)*

---

### C9. `public/mockup_multiplier_dapur_hangat.html` — **File baru (Tahap 1)**
Mockup HTML interaktif mandiri (Light/Dark Mode toggle dengan Semantic CSS Tokens):
1. Simulasi **Multiplier Lab (`MultiplierConfigurationForm`)**: dropdown Preset menampilkan `Multiplier Dapur Hangat ASMR, 8 Klip Omni 4 dtk`, dropdown baru `Gaya Visual Dapur / Memasak` di Accordion 2, simulasi status Product Bridging (Organik vs Visual-Only Produk Afiliasi).
2. Simulasi **Preset Manager** dengan centang `Campaign Multiplier` yang langsung memunculkan dropdown `Gaya Visual Dapur / Resep`.
Disajikan via `npm run mockup:serve` → `http://127.0.0.1:4199/mockup_multiplier_dapur_hangat.html`.

### C10. Kartu Menu (`sot/menus/kartu/multiplier-lab.md`, `sot/menus/kartu/presets.md`) — Wajib diperbarui saat rilis Staging
Tambahkan catatan dukungan preset `multiplier_warm_home_asmr_omni4` dan `recipe_visual_style: 'warm_home_close_sequential'` pada Multiplier Lab & Preset Manager, beserta tanggal & versi rilis.

---

## D. Rencana Pengujian

| ID | Cakupan Uji | Target File |
|---|---|---|
| **MT1** | `isWarmHomeCampaignConfig` & `buildMultiplierWarmHomeMandate` (Shot A–E, 8×4 dtk, blender motor base) | `tests/recipe-visual-styles.test.js` |
| **MT2** | `buildMultiplierPhase2Prompt` dengan `recipe_visual_style: 'warm_home_close_sequential'` + bridging produk visual (`vo_product_mention: 'none'`) + `no_vo` menyuntikkan Shot A–E, `WARM_HOME_DEFAULTS`, & aturan blender | `tests/multiplier-warm-home-prompt.test.js` (baru) |
| **MT3** | **Regresi Snapshot:** `vo-contract-prompt-snapshot.test.mjs` V3 Multiplier (`recipe_visual_style` tidak diset) tetap lulus 100% identik byte-for-byte | `tests/vo-contract-prompt-snapshot.test.mjs` |
| **MT4** | `buildMultiplierStartFrameRequest` saat `recipe_visual_style: 'warm_home_close_sequential'` tidak menimpa bidikan Shot A–E dengan `chest-down Framing Lock`, namun tetap menyensor/mengunci `Product Truth` | `tests/multiplier-warm-home-prompt.test.js` |
| **MT5** | Preset `multiplier_warm_home_asmr_omni4` tersedia di `listOperatorPresetsForCampaignKind('multiplier_campaign')`, preset `recipe_warm_home_asmr_omni4` tetap utuh, UI wiring `MultiplierConfigurationForm.js` & `presets/page.js` valid | `tests/recipe-warm-home-preset.test.js` |
| **MT6** | Build produksi lokal (`DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`) sukses `exit 0` | CLI |

---

## Execution Task List

- [x] **Tahap 0 — Persiapan Branch:** Selesaikan/merge `fitur/gaya-resep-dapur-hangat` ke `main` (setelah lolos uji Dev), lalu `git checkout main && git pull && git checkout -b fitur/multiplier-dapur-hangat` dan salin rencana ini menjadi `implementation_plan.md` (atau sesuai instruksi branch dari pengguna).
- [x] **Tahap 1 — Mockup HTML (`public/mockup_multiplier_dapur_hangat.html`):** Buat mockup interaktif Light/Dark dengan Semantic CSS Tokens, sajikan di `http://127.0.0.1:4199/mockup_multiplier_dapur_hangat.html`, **tunggu persetujuan pengguna** sebelum menyentuh backend maupun React.
- [x] **Tahap 2 — Helper Bersama & Prompt Multiplier (`lib/recipe-visual-styles.js`, `lib/prompts.js`):** Implementasikan `isWarmHomeCampaignConfig`, `buildMultiplierWarmHomeMandate`, dan dukungan `warm_home_close_sequential` pada `buildMultiplierPhase2Prompt` (MT1, MT2, MT3).
- [x] **Tahap 3 — Worker, T2I Start Frame, & Auto Pipeline (`lib/multiplier-start-frame-request.js`, `lib/re-multiplier-worker.js`, `lib/autonomous-engine.js`, `app/api/v2/recipes/autonomous-pipeline/route.js`):** Selaraskan T2I framing, matikan `withAmbience` untuk audio ASMR anti-dengung, kosongkan `hookTitle` + fallback `-21 LUFS` untuk `isWarmHomeNoVo`, serta teruskan `recipe_visual_style` ke `vsoConfig` (MT4).
- [x] **Tahap 4 — Preset Sistem & Antarmuka (`lib/operator-presets.js`, `app/settings/presets/page.js`, `app/components/campaign-forms/MultiplierConfigurationForm.js`):** Tambah preset `multiplier_warm_home_asmr_omni4`, buka dropdown gaya untuk `multiplier_campaign` di Preset Manager, dan pasang dropdown `Gaya Visual Dapur / Memasak` di form Multiplier Lab (MT5).
- [x] **Tahap 5 — Verifikasi Lokal:** Jalankan seluruh test terkait dengan `PG_SEARCH_PATH=dev` (`tests/recipe-visual-styles.test.js`, `tests/multiplier-warm-home-prompt.test.js`, `tests/recipe-warm-home-preset.test.js`, `tests/vo-contract-prompt-snapshot.test.mjs`, `tests/recipe-warm-home-adapter.test.js`) dan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build` (MT6).
- [ ] **Tahap 6 — Commit, Push, & Deploy Atomic Dev:** Commit & push branch, jalankan `npm run deploy:dev:atomic -- --ref <full-sha> --apply --confirm-dev`, lakukan verifikasi pasca-deploy SOP (`current`, symlinks `shared/`, PM2 `online` + `pm_cwd` + `PG_SEARCH_PATH=dev` + `PGPOOL_MAX=3`, HTTP `200`).
- [ ] **Tahap 7 — Uji Manual Dev & Rilis Staging:** Berikan checklist uji Dev (`5020`) kepada pengguna (1 video Multiplier Dapur Hangat dengan produk bridging + 1 organik/tanpa produk). Setelah lolos uji & syarat Staging terpenuhi, perbarui `sot/menus/kartu/multiplier-lab.md` & `sot/menus/kartu/presets.md`, merge ke `main`, jalankan `npm run release-non-interactive`, dan deploy ke Staging.
