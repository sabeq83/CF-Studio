# Rencana Implementasi: Penyeragaman Model G-Labs (`nano_banana_2` / `nano_banana_3` & `omni_flash_12`) serta KB Webhook Integration

- **Tanggal:** 10 Desember 2026
- **Branch Target:** `fitur/glabs-model-alignment-kb` (dari `main`)
- **Target Lingkungan Uji:** Dev (`http://100.95.245.55:5020` / API `7020`, schema `dev`)
- **Sumber Audit & Keputusan:** [USULAN_AUDIT_START_FRAME_MODEL_DAN_KB_GLABS.md](file:///Users/sabeqmmursyid/_cfstudio/catatan-kerja/usulan/USULAN_AUDIT_START_FRAME_MODEL_DAN_KB_GLABS.md)
- **Referensi KB Upstream:** `https://github.com/duckmartians/G-Labs-Studio/blob/main/WEBHOOK_INTEGRATION.en.md`

---

## Ringkasan Ruang Lingkup

Berdasarkan persetujuan pengguna terhadap 4 poin keputusan:
1. **Paket A (KB & `AGENTS.md`):** Menyinkronkan [sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) dan [docs/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/docs/WEBHOOK_INTEGRATION.en.md) dari GitHub upstream terbaru, serta menambahkan `# SOP Integrasi G-Labs Studio (KB Webhook Integration)` pada [AGENTS.md](file:///Users/sabeqmmursyid/_cfstudio/AGENTS.md).
2. **Paket B (Default `nano_banana_2` & Opsi 1 `nano_banana_3`):** Mengubah seluruh fallback default gambar/Start Frame dari `nano_banana_pro` → `nano_banana_2` (Settings, Multiplier, RE Campaign, Bridge Injector, Recipe Labs, Reference Asset), memindahkan auto-select *stylized 3D / multi-character* pada [lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js) ke `nano_banana_3` (Opsi 1), serta menambah fallback aman `MODEL_RETIRED` / quota ke `nano_banana_2` di [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js).
3. **Migrasi Data DB:** Memigrasikan secara idempoten nilai `tenant_settings` (`webhook_image_model = 'nano_banana_pro'` → `'nano_banana_2'`; `webhook_video_model` retired → penggantinya) serta konfigurasi preset/kampanye aktif yang masih memakai ID retired (`omni_flash` → `omni_flash_12`, `veo_31_fast`/`veo_31_quality` → `veo_31_lite`).
4. **Paket C (Video Model Retired per `2026-12-09`):** Menambahkan `normalizeGlabsVideoModel()` di [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js), memperbarui opsi & default video model di UI Settings, Preset Manager, Campaign Forms, Auto Pipeline, Operator Presets/Contract, dan Culinary Engine.

> [!NOTE]
> Sesuai **SOP Kontrol Eksekusi Rencana** & **SOP Mockup HTML Sebelum Perbaikan UI** di [AGENTS.md](file:///Users/sabeqmmursyid/_cfstudio/AGENTS.md), **Tahap 1** setelah pembuatan branch wajib menyajikan mockup HTML (`public/mockup_glabs_models_settings.html`) melalui server mockup lokal (`http://127.0.0.1:4199/mockup_glabs_models_settings.html`) untuk persetujuan pengguna **sebelum** mengedit kode backend maupun komponen React/Next.js.

---

## Execution Task List

### Tahap 0 — Persiapan Branch
- [x] Pastikan `git checkout main && git pull` bersih dan buat branch `fitur/glabs-model-alignment-kb` dari `main`.

### Tahap 1 — Mockup HTML UI (Pintu Review Pengguna)
- [x] Buat `public/mockup_glabs_models_settings.html` menggunakan 100% Semantic CSS Tokens (`var(--surface)`, `var(--text-primary)`, dll., kompatibel Light & Dark Mode) untuk menampilkan pratinjau perubahan UI:
  1. Kartu **G-Labs Webhook Settings** (`/settings`): dropdown `Image Model (Start Frame)` (`Nano Banana 2 (Default)`, `Nano Banana 3`, `Nano Banana 2 Lite`, `Nano Banana Pro (Pensiun 22 Des 2026)`), `Model Foto Produk`, dan `Video Model` (`Veo 3.1 Lite`, `Veo 3.1 Lite Relaxed (Ultra)`, `⚡ Veo Omni Flash 1.2 (3s–15s)` tanpa model retired).
  2. Selector **Video Model** pada Preset Manager & Campaign Forms (`VIDEO_MODELS` terpadu dengan dukungan `omni_flash_12` hingga 10s/15s).
  3. Pembaruan label teks panduan di `RecipeLabsConfigurationForm` dan badge model di Product Database (`Nano Banana 3`).
- [x] Jalankan/verifikasi via server mockup lokal (`http://127.0.0.1:4199/mockup_glabs_models_settings.html`) dan minta review & persetujuan pengguna sebelum masuk Tahap 2.

### Tahap 2 — Sinkronisasi KB G-Labs & Aturan `AGENTS.md`
- [x] Perbarui [sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) dari raw GitHub `https://raw.githubusercontent.com/duckmartians/G-Labs-Studio/main/WEBHOOK_INTEGRATION.en.md`.
- [x] Sinkronkan [docs/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/docs/WEBHOOK_INTEGRATION.en.md) agar identik dengan `sot/global/WEBHOOK_INTEGRATION.en.md`.
- [x] Tambahkan `# SOP Integrasi G-Labs Studio (KB Webhook Integration)` di [AGENTS.md](file:///Users/sabeqmmursyid/_cfstudio/AGENTS.md) sebagai rujukan wajib setiap perbaikan/update terkait G-Labs.

### Tahap 3 — Core Client, Contract & Helper (`lib/`)
- [x] Perbarui [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js):
  - Tambah `GLABS_VIDEO_MODEL = 'veo_31_lite'`, `normalizeGlabsVideoModel()`, dan `isGlabsRetiredModelError()`.
  - Pakai `normalizeGlabsVideoModel()` di `generateVideo()`.
  - Tambah fallback otomatis ke `nano_banana_2` pada `generateImage()` & `getTaskStatus()` saat `nano_banana_pro` atau `nano_banana_3` terkena error `MODEL_RETIRED`, quota, atau policy rejection.
- [x] Perbarui [lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js): tambah `'nano_banana_3'` ke `VALID_START_FRAME_MODELS` dan ubah auto-select stylized 3D / multi-character dari `'nano_banana_pro'` → `'nano_banana_3'` (Opsi 1).
- [x] Perbarui [lib/words-per-clip-presets.js](file:///Users/sabeqmmursyid/_cfstudio/lib/words-per-clip-presets.js): ganti `VIDEO_MODELS` ke `veo_31_lite`, `veo_31_lite_relaxed`, `omni_flash_12` dan tambah helper `isOmniFlashModel(model)` + `normalizeUiVideoModel(model)`.
- [x] Perbarui [lib/operator-presets.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-presets.js), [lib/operator-content-contract.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-content-contract.js), [lib/autonomous-engine.js](file:///Users/sabeqmmursyid/_cfstudio/lib/autonomous-engine.js), [lib/recipe-campaign-ingest.js](file:///Users/sabeqmmursyid/_cfstudio/lib/recipe-campaign-ingest.js), [lib/culinary-sequence-engine.js](file:///Users/sabeqmmursyid/_cfstudio/lib/culinary-sequence-engine.js), [lib/youtube-studio-generation-profiles.js](file:///Users/sabeqmmursyid/_cfstudio/lib/youtube-studio-generation-profiles.js), dan [lib/youtube-studio-visual-adapter.js](file:///Users/sabeqmmursyid/_cfstudio/lib/youtube-studio-visual-adapter.js).

### Tahap 4 — Jalur Start Frame, Worker & API Routes (`lib/` & `app/api/`)
- [x] Perbarui default `webhook_image_model` dari `'nano_banana_pro'` → `'nano_banana_2'` di [app/api/settings/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/settings/route.js) dan normalkan input saat `POST /api/settings` (`normalizeGlabsImageModel`, `normalizeGlabsVideoModel`).
- [x] Perbarui [lib/multiplier-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js), [lib/re-multiplier-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/re-multiplier-worker.js), [app/api/v2/multiplier/[id]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-start-frames/route.js), dan [app/api/v2/multiplier/[id]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-t2i/route.js) agar default ke `'nano_banana_2'`.
- [x] Perbarui [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js) (baris 1636, 2985, 3896, 8303, 11075, 11124), [app/api/v2/re-campaigns/items/[itemId]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-start-frames/route.js), dan [app/api/v2/re-campaigns/items/[itemId]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-t2i/route.js).
- [x] Perbarui Bridge Injector ([app/api/v2/bridge-injector/generate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/generate-t2i/route.js), [app/api/v2/bridge-injector/items/[itemId]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/items/%5BitemId%5D/regenerate-t2i/route.js), [lib/campaign-scheduler.js](file:///Users/sabeqmmursyid/_cfstudio/lib/campaign-scheduler.js#L1575)) dan [lib/reference-asset-service.js](file:///Users/sabeqmmursyid/_cfstudio/lib/reference-asset-service.js#L173).

### Tahap 5 — Migrasi Data DB Idempoten (`lib/db-pg.js` & Script CLI)
- [x] Buat script migrasi idempoten `scripts/migrate-glabs-models-20261210.mjs` dan fungsi migrasi startup idempoten di [lib/db-pg.js](file:///Users/sabeqmmursyid/_cfstudio/lib/db-pg.js) (hormat pada `DISABLE_AUTO_MIGRATIONS=true`) untuk:
  - `tenant_settings`: `webhook_image_model = 'nano_banana_pro'` → `'nano_banana_2'`; `webhook_video_model` (`omni_flash` → `omni_flash_12`, `veo_31_fast`/`veo_31_quality` → `veo_31_lite`, `veo_31_fast_relaxed` → `veo_31_lite_relaxed`).
  - `operator_presets_json` (di `tenant_settings`), `pillar_campaigns` (`video_model`), `re_campaigns` (`video_model`), `auto_pipeline_schedules` (`pipeline_config_json`), dan `re_multiplier_tasks` (`vso_config_json`).
- [x] Jalankan migrasi pada schema `dev` (dan catat untuk pemberitahuan sebelum naik ke Staging).

### Tahap 6 — Implementasi UI React/Next.js (`app/`) & Kartu Menu
- [x] Perbarui [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js): default `nano_banana_2`, dropdown Image & Video selaras mockup yang disetujui.
- [x] Perbarui [app/settings/presets/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/presets/page.js), [app/components/campaign-forms/MultiplierConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/MultiplierConfigurationForm.js), [app/components/campaign-forms/ReCampaignConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/ReCampaignConfigurationForm.js), [app/components/campaign-forms/PillarConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/PillarConfigurationForm.js), [app/pillar-campaigns/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/pillar-campaigns/page.js), [app/auto-pipeline/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/auto-pipeline/page.js), [app/api/v2/recipes/autonomous-pipeline/batches/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/recipes/autonomous-pipeline/batches/route.js), [app/components/ImportPlannerModal.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/ImportPlannerModal.js), [app/components/campaign-forms/RecipeLabsConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/RecipeLabsConfigurationForm.js), dan [app/products/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/products/page.js).
- [x] Perbarui [sot/menus/kartu/settings.md](file:///Users/sabeqmmursyid/_cfstudio/sot/menus/kartu/settings.md) sesuai SOP Konteks Menu.

### Tahap 7 — Pengujian Unit, Build Lokal & Deploy ke Dev
- [x] Perbarui unit test terdampak (`tests/start-frame-model-selection.test.js`, `tests/youtube-start-frame-model.test.js`, `tests/preset-and-duration-ingest.test.js`, `tests/recipe-warm-home-preset.test.js`, `tests/shopee-2clip-showcase.test.mjs`, `tests/test-autonomous-recipe-pipeline.test.js`, `tests/test-autonomous-preset-pipeline.test.js`, `tests/test-auto-pipeline-preset-integration.test.js`, `tests/test-auto-pipeline-menu-contentflow.test.js`, `tests/remotion-loop-and-pg-flags.test.mjs`) + tambah test baru untuk `normalizeGlabsVideoModel`, `MODEL_RETIRED` fallback, dan default `nano_banana_2`.
- [x] Jalankan seluruh unit test terkait dengan `PG_SEARCH_PATH=dev node --test ...` dan verifikasi build lokal `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`.
- [x] Commit & push branch `fitur/glabs-model-alignment-kb` (tanpa `npm run release`), lalu deploy atomic ke **Dev** (`5020`/`7020`) dan berikan daftar uji singkat ke pengguna.

---

## Detail Perubahan Kode (Before & After)

### 1. [AGENTS.md](file:///Users/sabeqmmursyid/_cfstudio/AGENTS.md)

**Code Sebelum (Current/Before)** — akhir file (baris 235–240):
```markdown
# SOP Pengujian Lokal & Unit Test

Setiap kali menjalankan unit test, integration test, skrip verifikasi lokal, atau `npm run build`:
1. **WAJIB Setel `PG_SEARCH_PATH=dev`**: Selalu awali perintah test/build lokal dengan `PG_SEARCH_PATH=dev` (misal `PG_SEARCH_PATH=dev node --test ...` atau `PG_SEARCH_PATH=dev npm run test:...`) agar guard database (`[DB_TEST_GUARD]`) tidak gagal dan memicu loop retry koneksi startup berulang-ulang.
2. **Build Lokal Aman**: Saat menjalankan `npm run build` secara lokal, sertakan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build` agar tidak menjalankan migrasi ke schema lain secara tidak sengaja.
```

**Code Sesudah (Proposed/After):**
```markdown
# SOP Pengujian Lokal & Unit Test

Setiap kali menjalankan unit test, integration test, skrip verifikasi lokal, atau `npm run build`:
1. **WAJIB Setel `PG_SEARCH_PATH=dev`**: Selalu awali perintah test/build lokal dengan `PG_SEARCH_PATH=dev` (misal `PG_SEARCH_PATH=dev node --test ...` atau `PG_SEARCH_PATH=dev npm run test:...`) agar guard database (`[DB_TEST_GUARD]`) tidak gagal dan memicu loop retry koneksi startup berulang-ulang.
2. **Build Lokal Aman**: Saat menjalankan `npm run build` secara lokal, sertakan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build` agar tidak menjalankan migrasi ke schema lain secara tidak sengaja.

# SOP Integrasi G-Labs Studio (KB Webhook Integration)

1. **Sumber Kebenaran (KB) Wajib**: Setiap kali mengerjakan audit, perbaikan bug, penambahan model, atau pembaruan integrasi yang berkaitan dengan **G-Labs Studio** (image, video, upscale, character library, polling, error code, atau endpoint `/api/*` & `/v1/*`), agen **WAJIB** merujuk [sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) sebagai KB resmi.
2. **Sinkronisasi Upstream GitHub**: Sumber upstream resmi KB ini adalah `https://github.com/duckmartians/G-Labs-Studio/blob/main/WEBHOOK_INTEGRATION.en.md`. Jika ada indikasi perubahan perilaku G-Labs (misal `MODEL_RETIRED`, model baru, parameter baru, atau perubahan error code), periksa terlebih dahulu pembaruan dokumen upstream tersebut dan sinkronkan ke `sot/global/WEBHOOK_INTEGRATION.en.md` serta `docs/WEBHOOK_INTEGRATION.en.md`.
3. **Aturan Model Default & Retired**: Jangan menggunakan model yang ditandai retired oleh KB tanpa pemetaan/normalizer di `lib/webhook-client.js`, dan jaga default Start Frame / image generik pada `nano_banana_2` sesuai spesifikasi resmi.
```

---

### 2. [sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) & [docs/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/docs/WEBHOOK_INTEGRATION.en.md)

**Code Sebelum (Current/Before):**
- Versi lama G-Labs Automation v5.0.8+ (9 Nov 2026, ~31–34 KB, isi `docs/` dan `sot/global/` berbeda).

**Code Sesudah (Proposed/After):**
- Salinan identik dari `https://raw.githubusercontent.com/duckmartians/G-Labs-Studio/main/WEBHOOK_INTEGRATION.en.md` (edisi G-Labs Studio v6.0.9–v6.1.4 Desember 2026, ~155 KB / 2.361 baris, mencakup `nano_banana_3`, retirement `nano_banana_pro` 2026-12-22, retirement video `veo_31_fast`/`veo_31_quality`/`omni_flash` 2026-12-09, `omni_flash_12`, `/api/models`, `/api/accounts`, `/v1/*`, `/mcp`, `MODEL_RETIRED`, dll.).

---

### 3. [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js)

**Code Sebelum (Current/Before)** — baris 92–110, 314–326, 404–434, 556–585, 675–719:
```js
function isQuotaError(errorMessage) {
  if (!errorMessage) return false;
  const msg = errorMessage.toLowerCase();
  return msg.includes('quota') || msg.includes('limit') || msg.includes('exhausted') || msg.includes('429');
}

export function isGlabsPolicyOrRejectedError(errorMessage) {
  if (!errorMessage) return false;
  const msg = String(errorMessage).toLowerCase();
  return (
    msg.includes('unsafe') ||
    msg.includes('policy') ||
    msg.includes('rejected') ||
    msg.includes('unusual_activity') ||
    msg.includes('prohibited') ||
    msg.includes('not allowed')
  );
}
...
export const GLABS_IMAGE_MODEL = 'nano_banana_2';
export const GLABS_PRODUCT_PHOTO_MODEL = 'nano_banana_2';
export const GLABS_IMAGE_POLL_INTERVAL_MS = 4000;

export function normalizeGlabsImageModel(model) {
  const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (normalized === 'nano_banana') return 'nano_banana_2';
  const valid = ['nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite', 'nano_banana_3'];
  if (valid.includes(normalized)) {
    return normalized;
  }
  return GLABS_IMAGE_MODEL;
}
...
      // Check for quota or policy rejection fallback
      const shouldFallback = primaryModel === 'nano_banana_pro' && (isQuotaError(errorMsg) || (fallbackOnReject && isGlabsPolicyOrRejectedError(errorMsg)));
      if (shouldFallback) {
        console.warn(`[Webhook Client] Submission of nano_banana_pro failed: ${errorMsg}. Fallback to nano_banana_2...`);
        const fallbackRes = await generateImage({ prompt, model: 'nano_banana_2', aspect_ratio, reference_images, expected_reference_sha256s, upscale, webhookOverride, skipDelay, fallbackOnReject: false });
        ...
      }
...
  const body = {
    prompt: silentPrompt,
    model: model || getSetting('webhook_video_model') || 'veo_31_lite',
    aspect_ratio: aspect_ratio || '9:16',
    mode: videoMode,
  };
...
      const job = await addGlabsJob('video', {
        prompt: silentPrompt,
        model: model || getSetting('webhook_video_model') || 'veo_31_lite',
...
  if (data?.status === 'failed') {
    const errorMsg = data.error || data.error_detail || data.message || '';
    if (isQuotaError(errorMsg)) {
      const params = taskParamsMap.get(taskId);
      if (params && params.model === 'nano_banana_pro') {
```

**Code Sesudah (Proposed/After):**
```js
function isQuotaError(errorMessage) {
  if (!errorMessage) return false;
  const msg = errorMessage.toLowerCase();
  return msg.includes('quota') || msg.includes('limit') || msg.includes('exhausted') || msg.includes('429');
}

export function isGlabsRetiredModelError(errorMessage) {
  if (!errorMessage) return false;
  const msg = String(errorMessage).toLowerCase();
  return msg.includes('model_retired') || msg.includes('retired');
}

export function isGlabsPolicyOrRejectedError(errorMessage) {
  if (!errorMessage) return false;
  const msg = String(errorMessage).toLowerCase();
  return (
    msg.includes('unsafe') ||
    msg.includes('policy') ||
    msg.includes('rejected') ||
    msg.includes('unusual_activity') ||
    msg.includes('prohibited') ||
    msg.includes('not allowed')
  );
}
...
export const GLABS_IMAGE_MODEL = 'nano_banana_2';
export const GLABS_PRODUCT_PHOTO_MODEL = 'nano_banana_2';
export const GLABS_VIDEO_MODEL = 'veo_31_lite';
export const GLABS_IMAGE_POLL_INTERVAL_MS = 4000;

export function normalizeGlabsImageModel(model) {
  const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (normalized === 'nano_banana') return 'nano_banana_2';
  const valid = ['nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite', 'nano_banana_3'];
  if (valid.includes(normalized)) {
    return normalized;
  }
  return GLABS_IMAGE_MODEL;
}

export function normalizeGlabsVideoModel(model) {
  const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (!normalized) return GLABS_VIDEO_MODEL;
  if (normalized === 'omni_flash') return 'omni_flash_12';
  if (normalized === 'veo_31_fast' || normalized === 'veo_31_quality') return 'veo_31_lite';
  if (normalized === 'veo_31_fast_relaxed') return 'veo_31_lite_relaxed';
  const valid = ['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12', 'omni_vids', 'meta_muse', 'dreamina'];
  if (valid.includes(normalized)) {
    return normalized;
  }
  return GLABS_VIDEO_MODEL;
}
...
      const canFallbackToNb2 = primaryModel === 'nano_banana_pro' || primaryModel === 'nano_banana_3';
      const shouldFallback = canFallbackToNb2 && (
        isGlabsRetiredModelError(errorMsg) ||
        isQuotaError(errorMsg) ||
        (fallbackOnReject && isGlabsPolicyOrRejectedError(errorMsg))
      );
      if (shouldFallback) {
        console.warn(`[Webhook Client] Submission of ${primaryModel} failed: ${errorMsg}. Fallback to nano_banana_2...`);
        const fallbackRes = await generateImage({ prompt, model: 'nano_banana_2', aspect_ratio, reference_images, expected_reference_sha256s, upscale, webhookOverride, skipDelay, fallbackOnReject: false });
        ...
      }
...
  const resolvedVideoModel = normalizeGlabsVideoModel(model || getSetting('webhook_video_model') || GLABS_VIDEO_MODEL);
  const body = {
    prompt: silentPrompt,
    model: resolvedVideoModel,
    aspect_ratio: aspect_ratio || '9:16',
    mode: videoMode,
  };
...
      const job = await addGlabsJob('video', {
        prompt: silentPrompt,
        model: resolvedVideoModel,
...
  if (data?.status === 'failed') {
    const errorMsg = data.error || data.error_detail || data.message || '';
    if (isQuotaError(errorMsg) || isGlabsRetiredModelError(errorMsg)) {
      const params = taskParamsMap.get(taskId);
      if (params && (params.model === 'nano_banana_pro' || params.model === 'nano_banana_3')) {
        console.warn(`[Webhook Client] Task ${taskId} (${params.model}) failed (${errorMsg}). Retrying with fallback model nano_banana_2...`);
        ...
```
*(Catatan: di `getTaskStatus()` juga tetap menyimpan `requested_model: params.model` dan `fallback_from: params.model` secara dinamis, tidak hardcoded `'nano_banana_pro'`.)*

---

### 4. [lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js)

**Code Sebelum (Current/Before)** — baris 135 & 160–210:
```js
const VALID_START_FRAME_MODELS = new Set(['nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite']);
...
/**
 * Select Start Frame G-Labs model:
 * - Explicit valid override (if provided) wins
 * - Stylized 3D / Cartoon VI or Multi-character cast/references -> 'nano_banana_pro'
 * - Otherwise -> 'nano_banana_2' (existing behavior)
 */
export function resolveOpcStartFrameModel({
  campaign = null,
  item = null,
  row = null,
  clipIndex = null,
  universeLinkInfo = null,
  references = [],
  modelOverride = null
} = {}) {
  const explicit = String(modelOverride || '').trim().toLowerCase();
  if (explicit && VALID_START_FRAME_MODELS.has(explicit)) {
    return explicit;
  }

  const resolvedRow = row || parse(item?.row_creative_payload);
  const linkInfo = universeLinkInfo || hasStylizedUniverseLink({ campaign, row: resolvedRow });
  if (linkInfo?.isStylized || linkInfo?.isCartoonWorld) {
    return 'nano_banana_pro';
  }

  const refNames = (references || []).map(r => String(r?.name || '').toLowerCase());
  const characterRefCount = refNames.filter(n => /^(?:char_|character_)/.test(n)).length;
  const hasLineupRef = refNames.some(n => /^lineup_/.test(n));
  if (characterRefCount >= 2 || hasLineupRef) {
    return 'nano_banana_pro';
  }

  const castData = parse(campaign?.voice_cast_json || resolvedRow?.voice_cast_json, null);
  const castChars = Array.isArray(castData?.characters) ? castData.characters : [];
  if (castChars.length >= 2) {
    return 'nano_banana_pro';
  }

  const plan = parse(item?.new_video_plan_json, []);
  if (Array.isArray(plan) && clipIndex !== null && clipIndex !== undefined) {
    const planEntry = plan.find(p => Number(p?.clip_index) === Number(clipIndex));
    if (planEntry) {
      const charIds = extractClipCharacterIds({ planEntry, voiceSegments: planEntry?.voice_segments });
      if (charIds.length >= 2) {
        return 'nano_banana_pro';
      }
    }
  }

  return 'nano_banana_2';
}
```

**Code Sesudah (Proposed/After):**
```js
const VALID_START_FRAME_MODELS = new Set(['nano_banana_3', 'nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite']);
...
/**
 * Select Start Frame G-Labs model:
 * - Explicit valid override (if provided) wins
 * - Stylized 3D / Cartoon VI or Multi-character cast/references -> 'nano_banana_3' (migrated from retiring nano_banana_pro)
 * - Otherwise -> 'nano_banana_2' (default behavior)
 */
export function resolveOpcStartFrameModel({
  campaign = null,
  item = null,
  row = null,
  clipIndex = null,
  universeLinkInfo = null,
  references = [],
  modelOverride = null
} = {}) {
  const explicit = String(modelOverride || '').trim().toLowerCase();
  if (explicit && VALID_START_FRAME_MODELS.has(explicit)) {
    return explicit;
  }

  const resolvedRow = row || parse(item?.row_creative_payload);
  const linkInfo = universeLinkInfo || hasStylizedUniverseLink({ campaign, row: resolvedRow });
  if (linkInfo?.isStylized || linkInfo?.isCartoonWorld) {
    return 'nano_banana_3';
  }

  const refNames = (references || []).map(r => String(r?.name || '').toLowerCase());
  const characterRefCount = refNames.filter(n => /^(?:char_|character_)/.test(n)).length;
  const hasLineupRef = refNames.some(n => /^lineup_/.test(n));
  if (characterRefCount >= 2 || hasLineupRef) {
    return 'nano_banana_3';
  }

  const castData = parse(campaign?.voice_cast_json || resolvedRow?.voice_cast_json, null);
  const castChars = Array.isArray(castData?.characters) ? castData.characters : [];
  if (castChars.length >= 2) {
    return 'nano_banana_3';
  }

  const plan = parse(item?.new_video_plan_json, []);
  if (Array.isArray(plan) && clipIndex !== null && clipIndex !== undefined) {
    const planEntry = plan.find(p => Number(p?.clip_index) === Number(clipIndex));
    if (planEntry) {
      const charIds = extractClipCharacterIds({ planEntry, voiceSegments: planEntry?.voice_segments });
      if (charIds.length >= 2) {
        return 'nano_banana_3';
      }
    }
  }

  return 'nano_banana_2';
}
```

---

### 5. [lib/multiplier-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js), [lib/re-multiplier-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/re-multiplier-worker.js), & API Multiplier Regen

**Code Sebelum (Current/Before):**
- [lib/multiplier-start-frame-request.js:36, 190](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js#L36):
```js
  imageModel = 'nano_banana_pro',
...
      model: imageModel || 'nano_banana_pro',
```
- [lib/re-multiplier-worker.js:1062](file:///Users/sabeqmmursyid/_cfstudio/lib/re-multiplier-worker.js#L1062):
```js
  const imageModel = getSettingVal('webhook_image_model') || 'nano_banana_pro';
```
- [app/api/v2/multiplier/[id]/regenerate-start-frames/route.js:59](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-start-frames/route.js#L59):
```js
    const imageModel = await getSetting('webhook_image_model') || 'nano_banana_pro';
```
- [app/api/v2/multiplier/[id]/regenerate-t2i/route.js:24](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-t2i/route.js#L24):
```js
    const imageModel = await getSetting('webhook_image_model') || 'nano_banana_pro';
```

**Code Sesudah (Proposed/After):**
- [lib/multiplier-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js):
```js
  imageModel = 'nano_banana_2',
...
      model: imageModel || 'nano_banana_2',
```
- [lib/re-multiplier-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/re-multiplier-worker.js):
```js
  const imageModel = getSettingVal('webhook_image_model') || 'nano_banana_2';
```
- [app/api/v2/multiplier/[id]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-start-frames/route.js) & [app/api/v2/multiplier/[id]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-t2i/route.js):
```js
    const imageModel = await getSetting('webhook_image_model') || 'nano_banana_2';
```

---

### 6. [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js) & API RE Campaign / Bridge Injector / Reference Asset

**Code Sebelum (Current/Before):**
- [lib/scheduler-processors.js:1636, 2985, 3896, 8303](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L1636):
```js
const imageModel = getS('webhook_image_model') || 'nano_banana_pro';
...
const imageModel = getSetting('webhook_image_model') || 'nano_banana_pro';
```
- [lib/scheduler-processors.js:11075, 11124](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L11075) (`processRecipeGLabs`):
```js
          const glabsResult = await generateImage({
            prompt: promptText,
            model: 'nano_banana_pro',
            aspect_ratio: getSlotAspectRatio(key),
...
```
- [app/api/v2/re-campaigns/items/[itemId]/regenerate-start-frames/route.js:80](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-start-frames/route.js#L80) & [regenerate-t2i/route.js:31](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-t2i/route.js#L31):
```js
const imageModel = await getSetting('webhook_image_model') || 'nano_banana_pro';
```
- [app/api/v2/bridge-injector/generate-t2i/route.js:90](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/generate-t2i/route.js#L90):
```js
    const res = await generateImage({
      prompt: finalPrompt,
      model: 'nano_banana_pro',
      aspect_ratio: '9:16',
      reference_images
    });
```
- [app/api/v2/bridge-injector/items/[itemId]/regenerate-t2i/route.js:82](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/items/%5BitemId%5D/regenerate-t2i/route.js#L82) & [lib/campaign-scheduler.js:1575](file:///Users/sabeqmmursyid/_cfstudio/lib/campaign-scheduler.js#L1575):
```js
const imageModel = await getSetting('webhook_image_model') || 'nano_banana_pro';
```
- [lib/reference-asset-service.js:173](file:///Users/sabeqmmursyid/_cfstudio/lib/reference-asset-service.js#L173):
```js
    const dispatchResult = await generateImage({
      prompt: builtPrompt.prompt,
      aspect_ratio: '1:1', // Standard 1:1 reference sheet
      model: 'nano_banana_pro' // Use nano_banana_pro as default reference generator
    });
```

**Code Sesudah (Proposed/After):**
- Semua fallback `webhook_image_model` di `lib/scheduler-processors.js` (`1636, 2985, 3896, 8303`), `app/api/v2/re-campaigns/...`, `app/api/v2/bridge-injector/items/[itemId]/regenerate-t2i/route.js`, dan `lib/campaign-scheduler.js:1575` diubah ke **`'nano_banana_2'`**.
- `processRecipeGLabs` (`lib/scheduler-processors.js:11075, 11124`) memakai `getSetting('webhook_image_model') || 'nano_banana_2'`.
- `app/api/v2/bridge-injector/generate-t2i/route.js`: import `getSetting` lalu pakai `const imageModel = (await getSetting('webhook_image_model')) || 'nano_banana_2';`.
- `lib/reference-asset-service.js:173`: ubah ke `'nano_banana_3'` (konsisten dengan Opsi 1 untuk karakter/referensi Universe & fallback ke `nano_banana_2` otomatis via `webhook-client.js`).

---

### 7. [lib/words-per-clip-presets.js](file:///Users/sabeqmmursyid/_cfstudio/lib/words-per-clip-presets.js), Preset & Kontrak Video Model

**Code Sebelum (Current/Before)** — [lib/words-per-clip-presets.js:6-12](file:///Users/sabeqmmursyid/_cfstudio/lib/words-per-clip-presets.js#L6-L12):
```js
export const VIDEO_MODELS = [
  { value: 'veo_31_lite', label: 'Google Veo 3.1 Lite (Standar Cepat)', supports10s: false },
  { value: 'veo_31_fast', label: 'Google Veo 3.1 Fast', supports10s: false },
  { value: 'veo_31_quality', label: 'Google Veo 3.1 Quality (Kualitas Tinggi)', supports10s: false },
  { value: 'veo_31_lite_relaxed', label: 'Google Veo 3.1 Relaxed', supports10s: false },
  { value: 'omni_flash', label: '⚡ Google Veo Omni Flash (Support 4s/6s/8s/10s)', supports10s: true }
];
```

**Code Sesudah (Proposed/After):**
```js
export const VIDEO_MODELS = [
  { value: 'veo_31_lite', label: 'Google Veo 3.1 Lite (Standar Cepat)', supports10s: false },
  { value: 'veo_31_lite_relaxed', label: 'Google Veo 3.1 Lite Relaxed (Ultra)', supports10s: false },
  { value: 'omni_flash_12', label: '⚡ Google Veo Omni Flash 1.2 (Support 4s/6s/8s/10s)', supports10s: true }
];

export function isOmniFlashModel(model) {
  const m = String(model || '').trim().toLowerCase();
  return m === 'omni_flash_12' || m === 'omni_flash';
}

export function normalizeUiVideoModel(model) {
  const m = String(model || '').trim().toLowerCase();
  if (m === 'omni_flash') return 'omni_flash_12';
  if (m === 'veo_31_fast' || m === 'veo_31_quality') return 'veo_31_lite';
  if (m === 'veo_31_fast_relaxed') return 'veo_31_lite_relaxed';
  return model || 'veo_31_lite';
}
```

**File terkait yang ikut diperbarui (Before → After):**
- [lib/operator-presets.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-presets.js#L332) (seluruh 6 preset `omni_flash`): `'omni_flash'` → `'omni_flash_12'`.
- [lib/operator-content-contract.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-content-contract.js#L97) & [#L126](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-content-contract.js#L126):
  - `ENUMS.video_model`: `['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12', 'omni_flash', 'veo_31_fast', 'veo_31_quality']` dengan normalisasi di `normalizeOpc()` (`omni_flash` → `omni_flash_12`, `veo_31_fast`/`quality` → `veo_31_lite`) agar caller lama tetap kompatibel namun tersimpan dalam ID aktif.
  - Guard `clip_duration === 10`: memakai `isOmniFlashModel(visual.video_model)`.
- [lib/autonomous-engine.js](file:///Users/sabeqmmursyid/_cfstudio/lib/autonomous-engine.js#L106), [lib/recipe-campaign-ingest.js](file:///Users/sabeqmmursyid/_cfstudio/lib/recipe-campaign-ingest.js#L194), [lib/culinary-sequence-engine.js](file:///Users/sabeqmmursyid/_cfstudio/lib/culinary-sequence-engine.js#L204), [lib/custom-storyboard-pipeline.js](file:///Users/sabeqmmursyid/_cfstudio/lib/custom-storyboard-pipeline.js#L208), [lib/youtube-studio-generation-profiles.js](file:///Users/sabeqmmursyid/_cfstudio/lib/youtube-studio-generation-profiles.js#L3), [lib/youtube-studio-visual-adapter.js](file:///Users/sabeqmmursyid/_cfstudio/lib/youtube-studio-visual-adapter.js#L12): gunakan `'omni_flash_12'` sebagai model untuk jalur Omni Flash (`profile.key` tetap `'google_flow_omni_flash'` agar tidak mematahkan FK/referensi episode YouTube Studio yang sudah ada, sementara `modelKey` pengiriman ke G-Labs menjadi `'omni_flash_12'`).

---

### 8. [app/api/settings/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/settings/route.js) & [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js)

**Code Sebelum (Current/Before):**
- [app/api/settings/route.js:79-80, 216-217](file:///Users/sabeqmmursyid/_cfstudio/app/api/settings/route.js#L79-L80):
```js
        webhook_image_model: await getSetting('webhook_image_model') || 'nano_banana_pro',
        webhook_video_model: await getSetting('webhook_video_model') || 'veo_31_lite_relaxed',
...
    if (webhook_image_model !== undefined) await setSetting('webhook_image_model', webhook_image_model);
    if (webhook_video_model !== undefined) await setSetting('webhook_video_model', webhook_video_model);
```
- [app/settings/page.js:42, 309, 2563-2597](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js#L2563-L2597):
```jsx
  const [webhookImageModel, setWebhookImageModel] = useState('nano_banana_pro');
...
      setWebhookImageModel(data.data.webhook_image_model || 'nano_banana_pro');
...
                <select id="webhook-image-model" className="form-input" value={webhookImageModel} onChange={e => setWebhookImageModel(e.target.value)}>
                  <option value="nano_banana_pro">Nano Banana Pro</option>
                  <option value="nano_banana_2">Nano Banana 2</option>
                  <option value="nano_banana_2_lite">Nano Banana 2 Lite</option>
                  <option value="nano_banana_3">Nano Banana 3</option>
                </select>
...
                <select className="form-input" value={webhookVideoModel} onChange={e => setWebhookVideoModel(e.target.value)}>
                  <option value="veo_31_lite">Veo 3.1 Lite (10 Credit)</option>
                  <option value="veo_31_fast">Veo 3.1 Fast (20 Credit)</option>
                  <option value="veo_31_quality">Veo 3.1 Quality (100 Credit)</option>
                  <option value="veo_31_lite_relaxed">Veo 3.1 Lite Relaxed (Ultra)</option>
                  <option value="veo_31_fast_relaxed">Veo 3.1 Fast Relaxed (Ultra)</option>
                  <option value="omni_flash">⚡ Veo Omni Flash (Support 4s/6s/8s/10s)</option>
                </select>
```

**Code Sesudah (Proposed/After):**
- [app/api/settings/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/settings/route.js):
```js
import { normalizeGlabsImageModel, normalizeGlabsVideoModel } from '@/lib/webhook-client';
...
        webhook_image_model: normalizeGlabsImageModel(await getSetting('webhook_image_model') || 'nano_banana_2'),
        webhook_video_model: normalizeGlabsVideoModel(await getSetting('webhook_video_model') || 'veo_31_lite_relaxed'),
...
    if (webhook_image_model !== undefined) await setSetting('webhook_image_model', normalizeGlabsImageModel(webhook_image_model));
    if (webhook_video_model !== undefined) await setSetting('webhook_video_model', normalizeGlabsVideoModel(webhook_video_model));
```
- [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js):
```jsx
  const [webhookImageModel, setWebhookImageModel] = useState('nano_banana_2');
...
      setWebhookImageModel(data.data.webhook_image_model || 'nano_banana_2');
...
                <select id="webhook-image-model" className="form-input" value={webhookImageModel} onChange={e => setWebhookImageModel(e.target.value)}>
                  <option value="nano_banana_2">Nano Banana 2 (Default)</option>
                  <option value="nano_banana_3">Nano Banana 3 (Native 2K / Pengganti Pro)</option>
                  <option value="nano_banana_2_lite">Nano Banana 2 Lite</option>
                  <option value="nano_banana_pro">Nano Banana Pro (Pensiun 22 Des 2026)</option>
                </select>
...
                <select className="form-input" value={webhookVideoModel} onChange={e => setWebhookVideoModel(e.target.value)}>
                  <option value="veo_31_lite">Veo 3.1 Lite</option>
                  <option value="veo_31_lite_relaxed">Veo 3.1 Lite Relaxed (Ultra)</option>
                  <option value="omni_flash_12">⚡ Veo Omni Flash 1.2 (Support 3s–15s)</option>
                </select>
```

---

### 9. UI Form & Katalog Lainnya (`app/`)

- **[app/settings/presets/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/presets/page.js)**, **[MultiplierConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/MultiplierConfigurationForm.js)**, **[ReCampaignConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/ReCampaignConfigurationForm.js)**, **[PillarConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/PillarConfigurationForm.js)**, **[app/pillar-campaigns/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/pillar-campaigns/page.js)**:
  - Saat load preset/kampanye ke state form, normalkan `video_model` lewat `normalizeUiVideoModel(...)`.
  - Kondisi opsi 10s dan reset `clipDuration` memakai `isOmniFlashModel(mod)`.
- **[app/auto-pipeline/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/auto-pipeline/page.js#L477)**, **[app/api/v2/recipes/autonomous-pipeline/batches/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/recipes/autonomous-pipeline/batches/route.js#L99)**, **[app/components/ImportPlannerModal.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/ImportPlannerModal.js#L506)**:
  - Default & deteksi label memakai `'omni_flash_12'` / `isOmniFlashModel(...)` (`'Veo Omni Flash 1.2 (4s)'`).
- **[app/components/campaign-forms/RecipeLabsConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/RecipeLabsConfigurationForm.js#L2438)**:
  - Ubah teks panduan `nano_banana_pro` → `nano_banana_2` (sesuai pengaturan G-Labs).
- **[app/products/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/products/page.js#L38-L55)**:
  - Tambah `case 'nano_banana_3': return 'Nano Banana 3';` pada `formatPhotoModelLabel()`.

---

### 10. Migrasi Data DB Idempoten ([lib/db-pg.js](file:///Users/sabeqmmursyid/_cfstudio/lib/db-pg.js) & `scripts/migrate-glabs-models-20261210.mjs`)

**Rancangan SQL/Node Idempoten (aman dijalankan ulang berkali-kali):**
1. `tenant_settings`:
   - `UPDATE tenant_settings SET setting_value = 'nano_banana_2' WHERE setting_key = 'webhook_image_model' AND setting_value = 'nano_banana_pro';`
   - `UPDATE tenant_settings SET setting_value = 'omni_flash_12' WHERE setting_key = 'webhook_video_model' AND setting_value = 'omni_flash';`
   - `UPDATE tenant_settings SET setting_value = 'veo_31_lite' WHERE setting_key = 'webhook_video_model' AND setting_value IN ('veo_31_fast', 'veo_31_quality');`
   - `UPDATE tenant_settings SET setting_value = 'veo_31_lite_relaxed' WHERE setting_key = 'webhook_video_model' AND setting_value = 'veo_31_fast_relaxed';`
2. `pillar_campaigns` & `re_campaigns` (`video_model`):
   - `UPDATE pillar_campaigns SET video_model = 'omni_flash_12' WHERE video_model = 'omni_flash';`
   - `UPDATE pillar_campaigns SET video_model = 'veo_31_lite' WHERE video_model IN ('veo_31_fast', 'veo_31_quality');`
   - `UPDATE re_campaigns SET video_model = 'omni_flash_12' WHERE video_model = 'omni_flash';`
   - `UPDATE re_campaigns SET video_model = 'veo_31_lite' WHERE video_model IN ('veo_31_fast', 'veo_31_quality');`
3. `auto_pipeline_presets` (`config_json`) & `auto_pipeline_schedules` (`overrides_json`):
   - Parse JSON aman; jika `visual_engine.video_model` / `video_model` bernilai `'omni_flash'` / `'veo_31_fast'` / `'veo_31_quality'`, perbarui ke `'omni_flash_12'` / `'veo_31_lite'` dan simpan kembali.

*(Catatan penting sesuai SOP: walaupun ini migrasi data non-struktural/tidak mengubah skema tabel, daftar perubahan data tetap diinformasikan ke pengguna sebelum nanti naik ke Staging.)*

---

## Rencana Verifikasi

1. **Verifikasi Mockup (Tahap 1):** Tinjau manual `http://127.0.0.1:4199/mockup_glabs_models_settings.html` di Light & Dark Mode sebelum menyentuh kode inti.
2. **Unit Test Lokal (`PG_SEARCH_PATH=dev`):**
   - `PG_SEARCH_PATH=dev node --test tests/start-frame-model-selection.test.js tests/youtube-start-frame-model.test.js tests/preset-and-duration-ingest.test.js tests/recipe-warm-home-preset.test.js tests/shopee-2clip-showcase.test.mjs tests/test-autonomous-recipe-pipeline.test.js tests/test-autonomous-preset-pipeline.test.js tests/test-auto-pipeline-preset-integration.test.js tests/test-auto-pipeline-menu-contentflow.test.js tests/remotion-loop-and-pg-flags.test.mjs tests/research-mcp-operator.test.js`
   - Tambah test verifikasi untuk:
     - `normalizeGlabsVideoModel()` (`omni_flash` → `omni_flash_12`, `veo_31_fast`/`quality` → `veo_31_lite`)
     - `resolveOpcStartFrameModel()` mengembalikan `'nano_banana_3'` untuk stylized/multi-character dan `'nano_banana_2'` untuk standar
     - `generateImage()` fallback dari `nano_banana_pro` / `nano_banana_3` ke `nano_banana_2` saat error `MODEL_RETIRED`
     - Default fallback `'nano_banana_2'` pada Multiplier/RE/Bridge/Settings
3. **Build Lokal Aman:**
   - `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`
4. **Deploy & Uji di Dev (`5020`/`7020`):**
   - Commit & push branch `fitur/glabs-model-alignment-kb`, deploy atomic via `npm run deploy:dev:atomic -- --ref <full-sha> --apply --confirm-dev`, lalu verifikasi di Dev UI `/settings`, `/settings/presets`, dan eksekusi test Start Frame / Video.
