# Rencana Implementasi: Gerbang Validasi Output Generate (`VO`, `T2I`, `I2V`, `T2V`, `Caption`) & Smart Resume

- **Acuan Usulan:** `usulan-cf-studio-validasi-output-generate-dan-smart-resume.md` (`2026-12-01`)
- **Basis Codebase:** `/Users/sabeqmmursyid/_cfstudio` (branch aktif saat ini: `main` / `v2.74.1`)
- **Rencana Branch Baru:** `fitur/opc-generation-validation-smart-resume`
- **Catatan UI:** Perubahan ini 100% berada pada lapisan backend/worker/scheduler/recovery (`lib/` & `tests/`), tidak mengubah UI halaman web app sehingga tidak memerlukan Mockup HTML (`public/mockup_*.html`).

---

## Ringkasan Audit Kode Aktual vs Usulan

Dari pengecekan langsung di `_cfstudio`, seluruh celah pada usulan terkonfirmasi dan ditemukan beberapa detail penting tambahan pada kode aktual:

1. **Nama & Lokasi Fungsi Aktual (`lib/scheduler-processors.js`):**
   - Generator OPC berjalan di **`processPillarGenerator`** (`baris 5373–7547`), bukan `processPillarCampaignGeneration`.
   - Worker video G-Labs berjalan di **`processPillarGlabs`** (`baris 7860–8611`).
2. **Urutan Eksekusi T2I Start Frame (`baris 6470–7189` vs `7221`):**
   - Di `processPillarGenerator`, **pre-rendering T2I Start Frame & Visual QC** (`shouldRunT2i`, `baris 6475–7189`) berjalan **sebelum** update `generation_status: 'completed'` (`baris 7221`).
   - Jika gerbang validasi + repair + retry hanya ditaruh di baris `7221`, kuota T2I Start Frame (6 gambar) dan Visual QC tetap terbakar dulu sebelum kegagalan dideteksi.
   - **Desain rencana ini:** Jalankan **Validasi + Targeted Repair (Tingkat 1) + Full Generate Retry (Tingkat 2) + Fail-Fast (Tingkat 3)** tepat setelah `newVideoPlan` & `voiceover` selesai dibentuk (sekitar **baris `6208`**, *sebelum* VO compliance/quality gate & Start Frame T2I), lalu jalankan **final assertion tanpa LLM** tepat sebelum baris `7221` untuk memastikan proses downstream (VO compliance rewrite, VO quality gate, replacements) tidak mengosongkan field apa pun.
3. **Celah Sinkronisasi `i2v_prompts` & `t2v_prompts` (`baris 6146–6151` & `8472–8539`):**
   - Saat ini hanya `parsed.t2i_prompts` yang disinkronkan dari `newVideoPlan`, dan itu pun hanya jika `parsed.t2i_prompts.length > 0`. `parsed.i2v_prompts` dan `parsed.t2v_prompts` tidak disinkronkan, padahal `processPillarGlabs` (`baris 8251`, `8279`, `8472`, `8535`) membacanya secara langsung.
4. **Celah `parseGeminiJSON` Strategy 6 (`lib/json-parser.js` baris `57–71`):**
   - Bila 5 strategi JSON parse gagal, Strategy 6 tidak melempar error melainkan mengembalikan `{ storyboard: [], voiceover: [], t2v_prompts: [], ... }`. Tanpa gerbang validasi, hasil kosong ini bisa lolos. Gerbang validasi baru akan menandainya sebagai kerusakan menyeluruh (`storyboard.length !== targetClips`) sehingga otomatis memicu Tingkat 2 (Full Generate Retry).
5. **Celah Ganda pada Auto-Retry & Error Logging (`lib/campaign-scheduler.js` & `lib/pillar-retry-helper.js`):**
   - Bukan hanya `resolvePillarItemSmartResumeStep()` (`lib/pillar-retry-helper.js`) yang mengirim item prompt-hilang kembali ke `step: 'visuals'`; **auto-retry internal scheduler** di `lib/campaign-scheduler.js` (`baris 846–855`) juga langsung mereset `visual_status === 'failed'` ke `visuals` hingga `3x`.
   - Di `processPillarGlabs` (`lib/scheduler-processors.js` `baris 8602–8610`), blok `catch` belum menyimpan pesan error ke `review_reason`, sehingga `item` di DB tidak menyimpan jejak `"I2V prompt for clip X not found"`.

---

## Execution Task List

- [x] **Tahap 1 — Persiapan Branch & Modul Inti Validasi (`lib/opc-generation-validator.js`)**: Buat branch `fitur/opc-generation-validation-smart-resume` dari `main`, lalu buat modul murni `validatePillarGenerationCompleteness()` dan `validatePillarGenerationCompletenessFromItem()` (mendukung validasi struktur storyboard/klip, VO non-`no_vo`, `t2i_prompt`, `i2v_prompt`, `t2v_prompt`, dan caption/paket sosmed memakai aturan `isCleanTikTokCta`).
- [x] **Tahap 2 — Helper Targeted Repair & Sync (`lib/opc-generation-repair.js` / `lib/scheduler-processors.js`)**: Implementasikan resolver berjenjang Tingkat 1 (Targeted Repair prompt visual maks `<= 2` klip, repair caption/paket sosmed + `normalizeSocialMediaPackage()`, repair VO 1 klip) serta sinkronisasi seragam `newVideoPlan` ↔ `parsed.t2i_prompts` / `parsed.i2v_prompts` / `parsed.t2v_prompts`.
- [x] **Tahap 3 — Integrasi Gerbang Validasi 3-Tingkat di `processPillarGenerator` & Fallback di `processPillarGlabs` (`lib/scheduler-processors.js`)**: Pasang gerbang Validasi + Tingkat 1 (Targeted Repair) + Tingkat 2 (`1x` Full Generate Retry) + Tingkat 3 (Fail-Fast Gate sebelum VO compliance/T2I/TTS), tambah final assertion & `parsed.generation_validation` sebelum baris `7221`, tambah fallback lookup `new_video_plan_json` di `processPillarGlabs` (`baris 8250`, `8279`, `8472`, `8535`), dan simpan `review_reason` di `catch` `processPillarGlabs`.
- [x] **Tahap 4 — Perbaikan Smart Resume & Auto-Retry Scheduler (`lib/pillar-retry-helper.js`, `lib/campaign-scheduler.js`)**: Perbarui `resolvePillarItemSmartResumeStep()` agar mengecek kelengkapan `result_json`/`new_video_plan_json` dan pola error `I2V/T2V/T2I prompt for clip ... not found` saat `visual_status`/`start_frame_status`/`tts_status === 'failed'` dan mengarahkan ke `step: 'generate'`; selaraskan auto-retry di `lib/campaign-scheduler.js` (`baris 804–905`) agar ikut memanggil validator/resolver yang sama dan membersihkan field `generate` secara penuh.
- [x] **Tahap 5 — Penguatan Instruksi Prompt `lib/prompts.js` *(jika disetujui di Usulan Tambahan)***: Tegaskan di `buildPillarSharedPromptContext()` (`dynamicPromptFields` & `dynamicImportantRules`) bahwa `t2i_prompts`, `i2v_prompts` (`hybrid_lock`), dan `t2v_prompts` (`pure_t2v`) wajib memuat tepat `1..targetClips` tanpa melompati klip mana pun.
- [x] **Tahap 6 — Unit Test, Verifikasi Build & Deploy Dev (`tests/`, `PG_SEARCH_PATH=dev`)**: Tambah unit test validator, targeted repair, fail-fast, dan `resolvePillarItemSmartResumeStep` (`tests/opc-generation-validation.test.mjs` & `tests/mcp-recovery-tools.test.mjs`), jalankan test suite + `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`, lalu commit, push branch `fitur/*`, dan deploy ke Dev (`5020`). *(Catatan: pembaruan `config.json` `cf-recovery-monitor` hanya dilakukan setelah perubahan aktif di Staging).*

---

## Potongan Kode Sebelum & Sesudah (Before & After)

### 1. `lib/opc-generation-validator.js` (File Baru — Fungsi Validasi Terpusat & Ringan)

Memisahkan validasi murni tanpa I/O agar bisa dipakai bersama oleh `processPillarGenerator` (`scheduler-processors.js`), `resolvePillarItemSmartResumeStep` (`pillar-retry-helper.js`), `campaign-scheduler.js`, dan unit test.

**Code Sesudah (Proposed/After):**
```js
import { isCleanTikTokCta } from './tiktok-caption-sanitizer.js';

export function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

export function validatePillarGenerationCompleteness({
  parsed = {},
  newVideoPlan = [],
  campaign = {},
  targetClips = null,
  t2iImages = null,
  isCustomStoryboard = false,
  isCartoon = false
} = {}) {
  const expectedClips = Number(targetClips || campaign?.target_clips_count || 4);
  const visualMode = campaign?.visual_mode || 'hybrid_lock';
  const audioMode = campaign?.audio_engine_mode || 'minimax_tts';
  const enableTts = campaign?.enable_tts !== 0 && campaign?.enable_tts !== false;
  const requiresVo = audioMode !== 'no_vo' && enableTts;
  const requiresCaption = Boolean(
    campaign?.auto_sync_contentflow ||
    campaign?.enable_social_post ||
    campaign?.post_facebook_draft ||
    campaign?.post_youtube_draft ||
    campaign?.post_tiktok_draft
  );
  const requiresTikTokCaption = Boolean(
    campaign?.auto_sync_contentflow ||
    campaign?.post_tiktok_draft
  );

  const missing = []; // { field, clip, reason }
  const plan = Array.isArray(newVideoPlan) ? newVideoPlan : [];

  // 1. Struktur Klip & Storyboard
  if (plan.length !== expectedClips) {
    missing.push({ field: 'storyboard', clip: null, reason: `expected ${expectedClips} clips, got ${plan.length}` });
  }

  const seenClips = new Set();
  const parsedT2i = Array.isArray(parsed?.t2i_prompts) ? parsed.t2i_prompts : [];
  const parsedI2v = Array.isArray(parsed?.i2v_prompts) ? parsed.i2v_prompts : [];
  const parsedT2v = Array.isArray(parsed?.t2v_prompts) ? parsed.t2v_prompts : [];

  for (let c = 1; c <= expectedClips; c++) {
    const entry = plan.find(p => Number(p?.clip_index) === c);
    if (!entry) {
      missing.push({ field: 'clip_index', clip: c, reason: 'missing clip entry' });
      continue;
    }
    if (seenClips.has(c)) {
      missing.push({ field: 'clip_index', clip: c, reason: 'duplicate clip_index' });
      continue;
    }
    seenClips.add(c);

    // 1b. visual_action / storyboard description
    const sb = (Array.isArray(parsed?.storyboard) ? parsed.storyboard : [])
      .find(s => Number(s?.scene || s?.clip_index || s?.clip) === c);
    const visualAction = String(entry.visual_action || sb?.visual_description || sb?.visual_action || '').trim();
    if (!visualAction) {
      missing.push({ field: 'visual_action', clip: c, reason: 'empty visual_action' });
    }

    // 2. Naskah VO
    if (requiresVo) {
      const voItem = (Array.isArray(parsed?.voiceover) ? parsed.voiceover : [])
        .find(v => Number(v?.scene || v?.clip) === c);
      const voText = String(entry.new_vo || voItem?.narration || '').trim();
      if (countWords(voText) < 1) {
        missing.push({ field: 'voiceover', clip: c, reason: 'empty narration' });
      }
    }

    // 3 & 4. Hybrid Lock (t2i_prompt + i2v_prompt)
    if (visualMode === 'hybrid_lock') {
      const hasPreexistingStartFrame = Boolean(
        (Array.isArray(t2iImages) && String(t2iImages[c - 1] || '').trim()) ||
        String(entry.start_frame_path || entry.start_frame_image_path || '').trim()
      );
      const t2iFromPlan = String(entry.t2i_prompt || '').trim();
      const t2iFromParsed = String(parsedT2i.find(p => Number(p?.clip) === c)?.prompt || '').trim();
      if (!hasPreexistingStartFrame && (t2iFromPlan.length < 15 || t2iFromParsed.length < 15)) {
        missing.push({ field: 't2i_prompt', clip: c, reason: t2iFromPlan.length < 15 ? 'plan empty/too short' : 'parsed.t2i_prompts out of sync' });
      }

      if (!isCartoon) {
        const i2vFromPlan = String(entry.i2v_prompt || '').trim();
        const i2vFromParsed = String(parsedI2v.find(p => Number(p?.clip) === c)?.prompt || '').trim();
        if (i2vFromPlan.length < 10 || i2vFromParsed.length < 10) {
          missing.push({ field: 'i2v_prompt', clip: c, reason: i2vFromPlan.length < 10 ? 'plan empty/too short' : 'parsed.i2v_prompts out of sync' });
        }
      }
    } else {
      // 5. Pure T2V (t2v_prompt)
      const t2vFromPlan = String(entry.t2v_prompt || '').trim();
      const t2vFromParsed = String(parsedT2v.find(p => Number(p?.clip) === c)?.prompt || '').trim();
      if (t2vFromPlan.length < 15 || t2vFromParsed.length < 15) {
        missing.push({ field: 't2v_prompt', clip: c, reason: t2vFromPlan.length < 15 ? 'plan empty/too short' : 'parsed.t2v_prompts out of sync' });
      }
    }
  }

  // 6. Caption & Paket Sosmed
  if (requiresCaption) {
    const mainCaption = String(
      parsed?.social_media_package?.caption ||
      parsed?.yt_desc ||
      parsed?.caption ||
      parsed?.new_caption ||
      ''
    ).trim();
    if (!mainCaption) {
      missing.push({ field: 'caption', clip: null, reason: 'main caption empty' });
    }
    if (requiresTikTokCaption) {
      const tiktokCap = String(
        parsed?.social_media_package?.caption_tiktok ||
        parsed?.tiktok_caption ||
        mainCaption
      ).trim();
      const isOrganicMode = !Boolean(campaign?.is_bridging_active);
      if (!tiktokCap || (isOrganicMode && !isCleanTikTokCta(tiktokCap))) {
        missing.push({ field: 'tiktok_caption', clip: null, reason: !tiktokCap ? 'tiktok caption empty' : 'contains disallowed bio/link CTA' });
      }
    }
  }

  // Klasifikasi tingkat kerusakan untuk repair vs full retry
  const clipErrors = missing.filter(m => m.clip !== null);
  const affectedClips = new Set(clipErrors.map(m => m.clip));
  const structuralFailure =
    missing.some(m => m.field === 'storyboard' || m.field === 'clip_index') ||
    affectedClips.size > 2 ||
    affectedClips.size > Math.floor(expectedClips / 2);

  return {
    ok: missing.length === 0,
    missing,
    affectedClips: [...affectedClips].sort((a, b) => a - b),
    structuralFailure,
    summary: missing.map(m => (m.clip ? `${m.field}(clip:${m.clip})` : m.field)).join(', ')
  };
}
```

---

### 2. `lib/opc-generation-repair.js` (File Baru — Helper Sinkronisasi & Targeted Repair Tingkat 1)

**Code Sesudah (Proposed/After):**
```js
/**
 * Menyinkronkan array prompt top-level (t2i_prompts, i2v_prompts, t2v_prompts) dari newVideoPlan
 * agar proses downstream (processPillarGlabs, export-builder, UI) membaca sumber yang seragam.
 */
export function syncParsedPromptsFromPlan(parsed = {}, newVideoPlan = [], visualMode = 'hybrid_lock') {
  const plan = Array.isArray(newVideoPlan) ? newVideoPlan : [];
  if (visualMode === 'hybrid_lock') {
    parsed.t2i_prompts = plan.map(p => ({ clip: p.clip_index, prompt: p.t2i_prompt || '' }));
    parsed.i2v_prompts = plan.map(p => ({ clip: p.clip_index, prompt: p.i2v_prompt || '' }));
    parsed.t2v_prompts = [];
  } else {
    parsed.t2v_prompts = plan.map(p => ({
      clip: p.clip_index,
      scenes_covered: String(p.clip_index),
      duration: `${p.duration_seconds || 8}s`,
      prompt: p.t2v_prompt || ''
    }));
    parsed.t2i_prompts = [];
    parsed.i2v_prompts = [];
  }
  return parsed;
}

/**
 * Targeted Repair (Tingkat 1):
 * - Tambal t2i_prompt / i2v_prompt / t2v_prompt hanya untuk <= 2 klip yang kosong
 * - Tambal caption / social_media_package via normalizeSocialMediaPackage()
 * - Tambal VO 1 klip yang kosong (mode non-no_vo)
 * Menggunakan runRepairGeminiFn yang disuntik dari scheduler-processors agar mudah di-unit-test dengan mock.
 */
export async function runTargetedGenerationRepair({
  parsed,
  newVideoPlan,
  voiceover,
  validation,
  campaign,
  tempCampaign,
  productData,
  brandConfig,
  visualOverrides,
  applyReplacements,
  sanitizeTimeOfDayLighting,
  runRepairGeminiFn
}) {
  // 1. Repair visual prompts (<= 2 klip) -> terapkan applyReplacements & sanitizeTimeOfDayLighting -> update newVideoPlan + syncParsedPromptsFromPlan
  // 2. Repair caption jika missing includes 'caption' | 'tiktok_caption' -> panggil normalizeSocialMediaPackage()
  // 3. Repair VO jika missing includes 'voiceover' pada 1 klip -> isi newVideoPlan[idx].new_vo, voiceover[idx].narration, parsed.voiceover[idx].narration
  // Kembalikan { repairedFields, repairedClips }
}
```

---

### 3. `lib/scheduler-processors.js` (`processPillarGenerator` & `processPillarGlabs`)

#### A. Sinkronisasi `t2i_prompts` / `i2v_prompts` / `t2v_prompts` & Gerbang Validasi 3-Tingkat (`processPillarGenerator`)

**Code Sebelum (Current/Before)** (`baris 6146–6151`, `6198–6210`, `7221–7234`):
```js
    if (Array.isArray(parsed.t2i_prompts) && parsed.t2i_prompts.length > 0) {
      parsed.t2i_prompts = newVideoPlan.map(p => ({
        clip: p.clip_index,
        prompt: p.t2i_prompt
      }));
    }
    ...
    newVideoPlan = sanitizeVoiceoverItems(newVideoPlan, opcSanitizeOpts);
    // 1. Run VO compliance checker if enabled
    let voiceover = newVideoPlan.map((p, idx) => ({
      scene: p.clip_index || (idx + 1),
      narration: p.new_vo || "",
      duration: p.duration_seconds ? `${p.duration_seconds}s` : "8s",
      cta_facebook: p.cta_facebook || "",
      cta_tiktok: p.cta_tiktok || "",
      voice_segments: p.voice_segments || null
    }));

    // K7.1-C + D-0a/D-0b: Guard anti-klaim herbal & skincare...
    ...
    await updatePillarCampaignItem(item.id, {
      generation_status: 'completed',
      generation_progress: null,
      result_json: JSON.stringify(parsed),
      new_video_plan_json: JSON.stringify(newVideoPlan),
      ...
    });
```

**Code Sesudah (Proposed/After)**:
```js
    // Sinkronkan t2i_prompts, i2v_prompts, dan t2v_prompts secara seragam dari newVideoPlan
    syncParsedPromptsFromPlan(parsed, newVideoPlan, visualMode);
    ...
    newVideoPlan = sanitizeVoiceoverItems(newVideoPlan, opcSanitizeOpts);
    let voiceover = buildVoiceoverFromPlan(newVideoPlan);

    // GERBANG VALIDASI OUTPUT GENERATE (Tingkat 1 Targeted Repair -> Tingkat 2 1x Full Retry -> Tingkat 3 Fail-Fast)
    // Dijalankan SEBELUM VO compliance, VO quality gate, dan Start Frame T2I agar nol kuota terbuang jika output cacat.
    let genValidationMeta = { passed: true, repaired_clips: [], repaired_fields: [], full_retried: false };
    let valResult = validatePillarGenerationCompleteness({
      parsed, newVideoPlan, campaign, targetClips, isCustomStoryboard, isCartoon: effectiveContentWorld === 'cartoon_universe'
    });

    if (!valResult.ok) {
      if (!valResult.structuralFailure) {
        // Tingkat 1: Targeted Repair (maks 1-2x untuk field/klip yang bolong)
        const repairOutcome = await runTargetedGenerationRepair({ ... });
        genValidationMeta.repaired_clips = repairOutcome.repairedClips;
        genValidationMeta.repaired_fields = repairOutcome.repairedFields;
        valResult = validatePillarGenerationCompleteness({ ... });
      }

      if (!valResult.ok) {
        // Tingkat 2: Full Generate Retry (maks 1x di dalam worker, otomatis rotasi key pool)
        genValidationMeta.full_retried = true;
        // Jalankan ulang generate storyboard + parse + mapping newVideoPlan + syncParsedPromptsFromPlan + 1x targeted repair jika perlu
        valResult = validatePillarGenerationCompleteness({ ... });
      }

      if (!valResult.ok) {
        // Tingkat 3: Fail-Fast Gate — DILARANG menulis generation_status: 'completed'
        const failReason = `[INCOMPLETE_GENERATION] missing: ${valResult.summary}`;
        const { logSystemError } = await import('./error-logger.js');
        await logSystemError('OPC Generator', new Error(failReason), item.campaign_id);
        await updatePillarCampaignItem(item.id, {
          generation_status: 'failed',
          generation_progress: null,
          workflow_status: 'failed',
          review_reason: failReason,
          result_json: JSON.stringify({ ...parsed, generation_validation: { passed: false, missing: valResult.missing, ...genValidationMeta } }),
          new_video_plan_json: JSON.stringify(newVideoPlan)
        });
        return { processed: false, item_id: item.id, incomplete_generation: true, reason: failReason };
      }
    }

    // Lanjut K7.1-C VO Compliance Rewrite, JIT Voice Cast, TikTok Audit, VO Quality Gate, dan Start Frame T2I...
    ...
    // Final assertion ringan tepat sebelum generation_status: 'completed' (baris ~7221)
    syncParsedPromptsFromPlan(parsed, newVideoPlan, visualMode);
    const finalGate = validatePillarGenerationCompleteness({
      parsed, newVideoPlan, campaign, targetClips, t2iImages: t2iImagePaths, isCustomStoryboard, isCartoon: effectiveContentWorld === 'cartoon_universe'
    });
    if (!finalGate.ok) {
      const failReason = `[INCOMPLETE_GENERATION] missing after post-processing: ${finalGate.summary}`;
      // Fail-fast sebelum pernah menulis generation_status: 'completed'
      ...
    }
    parsed.generation_validation = {
      passed: true,
      repaired_clips: genValidationMeta.repaired_clips,
      repaired_fields: genValidationMeta.repaired_fields,
      full_retried: genValidationMeta.full_retried
    };
```

#### B. Fallback Lookup & Error Reason di `processPillarGlabs` (`lib/scheduler-processors.js`)

**Code Sebelum (Current/Before)** (`baris 8250–8252`, `8279–8287`, `8472–8479`, `8535–8539`, `8602–8610`):
```js
const expectedPrompt = isHybridLockClip ?
  ((parsed.i2v_prompts || []).find(p => Number(p.clip) === c)?.prompt || '') :
  ((parsed.t2v_prompts || []).find(p => Number(p.clip) === c)?.prompt || '');
...
const t2iPromptObj = (parsed.t2i_prompts || []).find(p => Number(p.clip) === c);
let t2iPromptText = t2iPromptObj ? t2iPromptObj.prompt : '';
...
const i2vPromptObj = (parsed.i2v_prompts || []).find(p => Number(p.clip) === c);
let i2vPromptText = i2vPromptObj ? i2vPromptObj.prompt : '';
...
const t2vPromptObj = (parsed.t2v_prompts || []).find(p => Number(p.clip) === c);
const t2vPromptText = t2vPromptObj ? t2vPromptObj.prompt : '';
...
  } catch (err) {
    const { logSystemError } = await import('./error-logger.js');
    logSystemError('OPC G-Labs', err, item.campaign_id);
    await updatePillarCampaignItem(item.id, {
      visual_status: 'failed',
      visual_tasks_json: JSON.stringify(taskIds)
    });
    throw err;
  }
```

**Code Sesudah (Proposed/After)**:
```js
let parsedVideoPlan = [];
try {
  parsedVideoPlan = item.new_video_plan_json
    ? (typeof item.new_video_plan_json === 'string' ? JSON.parse(item.new_video_plan_json) : item.new_video_plan_json)
    : [];
} catch (_) { parsedVideoPlan = []; }
const getPlanPrompt = (clipNum, key) => {
  const entry = (Array.isArray(parsedVideoPlan) ? parsedVideoPlan : []).find(p => Number(p?.clip_index) === Number(clipNum))
    || parsedVideoPlan?.[Number(clipNum) - 1];
  return String(entry?.[key] || '').trim();
};
...
// Untuk T2I, I2V, T2V: cek parsed.<type>_prompts -> fallback ke new_video_plan_json -> baru throw Error dengan ringkasan diagnosa klip
let i2vPromptText = (i2vPromptObj ? i2vPromptObj.prompt : '') || getPlanPrompt(c, 'i2v_prompt');
...
  } catch (err) {
    const { logSystemError } = await import('./error-logger.js');
    logSystemError('OPC G-Labs', err, item.campaign_id);
    await updatePillarCampaignItem(item.id, {
      visual_status: 'failed',
      visual_tasks_json: JSON.stringify(taskIds),
      review_reason: err?.message || 'OPC G-Labs visual generation failed'
    });
    throw err;
  }
```

---

### 4. `lib/pillar-retry-helper.js` (`resolvePillarItemSmartResumeStep`)

**Code Sebelum (Current/Before)** (`baris 118–152` & `179–191`):
```js
  const hasScript = Boolean(item.result_json || item.new_video_plan_json);
  const startFrameNeedsRetry = ...;
  if (startFrameNeedsRetry && hasScript) {
    return {
      ok: true,
      step: 'start_frames',
      reason: 'Start frame gagal/macet sementara naskah LLM sudah tersedia.'
    };
  }
  ...
  const generationExplicitlyIncomplete =
    item.generation_status === 'failed' ||
    item.generation_status === 'pending' ||
    item.generation_status === 'pending_sourcing' ||
    item.generation_status === 'processing';
  ...
  if (visualsNeedRetry) {
    return {
      ok: true,
      step: 'visuals',
      reason: 'Tahap render visual G-Labs gagal/macet.'
    };
  }
```

**Code Sesudah (Proposed/After)**:
```js
  // Cek apakah item yang gagal/macet di start_frames, tts, atau visuals sebenarnya cacat di output generate
  const hasDownstreamFailure =
    item.start_frame_status === 'failed' ||
    item.start_frame_status === 'partial' ||
    item.tts_status === 'failed' ||
    item.visual_status === 'failed' ||
    (Boolean(force) && (item.start_frame_status === 'processing' || item.tts_status === 'processing' || item.visual_status === 'processing'));

  if (hasDownstreamFailure) {
    const promptErrorPattern = /(?:I2V|T2V|T2I) prompt for clip .* not found|\[INCOMPLETE_GENERATION\]/i;
    if (promptErrorPattern.test(String(item.review_reason || ''))) {
      return {
        ok: true,
        step: 'generate',
        reason: `Output generate tidak lengkap (${item.review_reason}); mengulang dari tahap generate.`
      };
    }

    const completeness = validatePillarGenerationCompletenessFromItem(item, campaign);
    if (!completeness.ok) {
      return {
        ok: true,
        step: 'generate',
        reason: `Output generate tidak lengkap (${completeness.summary}); mengulang dari tahap generate.`
      };
    }
  }
```

---

### 5. `lib/campaign-scheduler.js` (Auto-Retry Loop OPC `baris 804–905`)

**Code Sebelum (Current/Before)** (`baris 810–856`):
```js
          if (failedItem.generation_status === 'failed') {
            failedStep = 'generate';
            ...
            updateFields.generation_status = isPendingSourcing ? 'pending_sourcing' : 'pending';
            updateFields.result_json = null;
            ...
          } else if (failedItem.tts_status === 'failed') {
            failedStep = 'tts';
            ...
          } else if (failedItem.visual_status === 'failed') {
            failedStep = 'visuals';
            updateFields.visual_status = 'pending';
            updateFields.visual_clip_paths = null;
            ...
          }
```

**Code Sesudah (Proposed/After)**:
```js
          // Gunakan resolver yang sama dengan smart_resume agar visual_status='failed' akibat prompt hilang otomatis rute ke 'generate'
          const smartPlan = resolvePillarItemSmartResumeStep(failedItem, campaign, { force: false });
          if (failedItem.generation_status === 'failed' || (smartPlan.ok && smartPlan.step === 'generate')) {
            failedStep = 'generate';
            ...
            updateFields.generation_status = isPendingSourcing ? 'pending_sourcing' : 'pending';
            updateFields.result_json = null;
            updateFields.new_video_plan_json = null;
            updateFields.t2i_images_json = null;
            updateFields.t2i_start_frame_path = null;
            updateFields.start_frame_status = 'pending';
            updateFields.review_reason = null;
            ...
          } else if (failedItem.tts_status === 'failed') { ... }
          else if (failedItem.visual_status === 'failed') { ... }
```

---

### 6. `lib/prompts.js` *(Usulan Tambahan — Pencegahan di Sumber Prompt)*

**Code Sebelum (Current/Before)** (`baris 3362` & `3378`):
```js
dynamicImportantRules = `2. ALL visual prompts (i2v_prompts and t2i_prompts) MUST be written ENTIRELY in English. ...
3. I2V/T2I prompts MUST be a single plain text paragraph — copy-paste ready.
```

**Code Sesudah (Proposed/After)**:
```js
dynamicImportantRules = `2. ALL visual prompts (i2v_prompts and t2i_prompts) MUST be written ENTIRELY in English. ...
3. COMPLETENESS MANDATE: Arrays "t2i_prompts" AND "i2v_prompts" MUST each contain EXACTLY ${targetClips} entries covering every sequential clip ("clip": 1 through "clip": ${targetClips}) with NO skipped clip numbers (e.g., never omit clip 2).
4. I2V/T2I prompts MUST be a single plain text paragraph — copy-paste ready.
```
*(Demikian juga untuk `pure_t2v` pada baris `3378`: wajib tepat `${targetClips}` entri `"t2v_prompts"` berurutan `1..${targetClips}`).*

---

## Usulan Tambahan untuk Dipertimbangkan Pengguna

Selain 6 bagian di usulan utama, ada **5 poin tambahan** hasil audit kode aktual yang layak dipertimbangkan:

1. **Geser Gerbang Validasi + Repair ke Sebelum T2I Start Frame (`baris ~6208`), bukan hanya di baris `7221`:**
   - Pada kode aktual, pre-rendering Start Frame T2I (`6 gambar`) + Visual QC berjalan di `baris 6475–7189` **sebelum** baris `7221`. Menggeser gerbang validasi + repair + retry ke sebelum compliance/T2I mencegah pemborosan kuota G-Labs Start Frame sekaligus memastikan hasil *Full Retry* ikut melewati filter compliance & VO Quality Gate.
2. **Tambahkan Aturan Eksplisit Kelengkapan `1..targetClips` di `lib/prompts.js`:**
   - Di `everyday_reveal2x` (3/15 gagal = 20%), contoh `i2v_prompts` di `dynamicPromptFields` pada mode Scene Director hanya menampilkan `"clip": 1`, sehingga Gemini terkadang menganggap `i2v_prompts` opsional per klip atau melompati klip 2. Menegaskan `EXACTLY ${targetClips} entries (clip 1..${targetClips})` di `lib/prompts.js` menekan kejadian bolong dari hulu.
3. **Samakan Routing `lib/campaign-scheduler.js` Auto-Retry dengan `smart_resume`:**
   - Tanpa update ini, item yang gagal di `OPC G-Labs` karena prompt hilang akan tetap di-retry otomatis ke `visuals` sebanyak `3x` oleh scheduler internal sebelum sempat disentuh `cf-recovery-monitor`.
   - *Catatan batas retry:* Jika `processPillarGenerator` gagal di Tingkat 3 (`generation_status: 'failed'`), scheduler auto-retry (`retry_count < 3`) masih akan mencoba ulang `generate` hingga 3 putaran. Apakah Anda ingin mempertahankan retry scheduler `3x` untuk `[INCOMPLETE_GENERATION]`, atau membatasinya (misal `1x` auto-retry saja)?
4. **Simpan `review_reason` di `catch` `processPillarGlabs` & Pertanyaan Cakupan Pipeline `RE`:**
   - Menyimpan `review_reason` saat `processPillarGlabs` gagal memastikan `smart_resume` selalu memiliki jejak error di kolom item.
   - Di `lib/scheduler-processors.js` juga masih ada pola identik `I2V prompt for clip ... not found in Gemini output` pada pipeline `RE` (`baris 3146`, `4150`, `4169`). Untuk fase ini kita fokus ke **OPC/Pillar/Custom Storyboard** dulu sesuai usulan, atau sekalian perkuat `RE` di fase lanjutan?
5. **Gunakan `isCleanTikTokCta` (dari `lib/tiktok-caption-sanitizer.js`) untuk Validasi Caption TikTok:**
   - Menghindari *false positive* pada kata aman seperti `"biologis"`, `"biokimia"`, `"probiotik"` dibanding cek substring `"bio"` mentah.

---

## Rencana Verifikasi

1. **Unit Test Baru (`tests/opc-generation-validation.test.mjs`)** (`PG_SEARCH_PATH=dev node --test tests/opc-generation-validation.test.mjs`):
   - `validatePillarGenerationCompleteness`: tolak `hybrid_lock` tanpa `i2v_prompt` klip 2 / `t2i_prompt` klip 4; tolak bila `parsed.i2v_prompts` tidak sinkron dengan `newVideoPlan`; loloskan `pure_t2v` tanpa `t2i/i2v` selama `t2v_prompt` lengkap; tolak `voiceover` kosong saat TTS aktif namun loloskan saat `no_vo`; tolak caption kosong; uji kasus fallback Strategy 6 `parseGeminiJSON` (`storyboard: []`) terdeteksi sebagai `structuralFailure`.
   - `runTargetedGenerationRepair` & orkestrasi 3-tingkat: simulasi Gemini bolong di `i2v_prompt` klip 2 → repair hanya klip 2 → `parsed.i2v_prompts` dan `newVideoPlan[1].i2v_prompt` sama-sama terisi, VO & klip lain tidak berubah; simulasi repair + full retry tetap gagal → `generation_status === 'failed'` dan mock T2I/TTS tidak dipanggil.
2. **Unit Test Smart Resume (`tests/mcp-recovery-tools.test.mjs`)**:
   - Item dengan `generation_status: 'completed'`, `visual_status: 'failed'`, dan `new_video_plan_json` / `result_json` tanpa `i2v_prompt` klip 2 → mengembalikan `step: 'generate'`.
   - Item dengan `generation_status: 'completed'`, `start_frame_status: 'failed'`, tanpa `t2i_prompt` klip 1 → mengembalikan `step: 'generate'`.
3. **Verifikasi Build Lokal:**
   - `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`
4. **Deploy Dev:**
   - Push branch `fitur/opc-generation-validation-smart-resume`, lalu `npm run deploy:dev:atomic -- --ref <full-git-sha> --apply --confirm-dev`.
