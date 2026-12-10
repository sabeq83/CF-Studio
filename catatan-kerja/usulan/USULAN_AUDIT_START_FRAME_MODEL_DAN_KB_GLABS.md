# Audit & Usulan: Model Generator Start Frame (`nano_banana_pro` vs `nano_banana_2`) dan Sinkronisasi KB G-Labs Webhook Integration

- **Tanggal:** 10 Desember 2026
- **Status:** Usulan (menunggu review & persetujuan pengguna sebelum mengubah kode/KB)
- **Referensi Eksternal:** `https://github.com/duckmartians/G-Labs-Studio/blob/main/WEBHOOK_INTEGRATION.en.md`

---

## 1. Ringkasan Eksekutif

Hasil audit kode menunjukkan bahwa generator Start Frame di CF Studio **masih menggunakan `nano_banana_pro` sebagai default di sebagian besar jalur** (Multiplier Lab, RE Campaign, Bridge Injector, Recipe Labs, dan pengaturan default `webhook_image_model`), sementara **hanya jalur Pillar/OPC** ([lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js#L165-L210)) yang memakai `nano_banana_2` secara default (dengan pengecualian otomatis naik ke `nano_banana_pro` untuk konten *stylized 3D / cartoon* dan *multi-character*).

Sementara itu, dokumentasi resmi terbaru G-Labs Studio (`WEBHOOK_INTEGRATION.en.md`, edisi v6.0.9–v6.1.4 Desember 2026) menyatakan dua hal kritis:
1. **Default `POST /api/image/generate` adalah `nano_banana_2`**, dan **`nano_banana_pro` akan di-retire Google pada `2026-12-22`** (12 hari dari tanggal audit ini), dengan arahan migrasi ke `nano_banana_3`.
2. **Pada `POST /api/video/generate`, sejak `2026-12-09` (kemarin)** Google sudah me-retire `veo_31_fast`, `veo_31_quality` (pengganti: `veo_31_lite`) dan `omni_flash` (pengganti: `omni_flash_12`). Memanggil ID lama akan langsung ditolak dengan `400 MODEL_RETIRED`.

Di sisi lain, salinan KB lokal di repositori ([sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) dan [docs/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/docs/WEBHOOK_INTEGRATION.en.md)) masih tertinggal di versi v5.0.8+ (9 November 2026), kedua file tersebut tidak identik, dan belum ada aturan eksplisit di [AGENTS.md](file:///Users/sabeqmmursyid/_cfstudio/AGENTS.md) yang menetapkannya sebagai sumber acuan wajib untuk setiap perbaikan/update G-Labs.

---

## 2. Hasil Audit Codebase

### 2.1 Peta Pemakaian `nano_banana_pro` vs `nano_banana_2` pada Start Frame & G-Labs Image

| Jalur / Modul | Lokasi Kode | Perilaku Saat Ini | Status |
|---|---|---|---|
| **Settings Global (`webhook_image_model`)** | [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js#L42), [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js#L309), [app/api/settings/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/settings/route.js#L79) | Default state & API fallback adalah **`nano_banana_pro`**; dropdown opsi pertama juga `nano_banana_pro`. | ❌ Masih Pro |
| **Pillar / OPC Start Frame** | [lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js#L135-L210) | Default umum **`nano_banana_2`** (tidak membaca `webhook_image_model`). Otomatis memilih `nano_banana_pro` bila VI `stylized_3d_character`/`cartoon_universe`, `lineup_*`, `char_* >= 2`, atau `cast >= 2`. `VALID_START_FRAME_MODELS` belum memuat `nano_banana_3`. | ⚠️ Sebagian Pro |
| **Pillar Wardrobe Ref** | [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L6636) | Memakai **`nano_banana_2`**. | ✅ Sudah `nano_banana_2` |
| **Multiplier Worker Start Frame** | [lib/re-multiplier-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/re-multiplier-worker.js#L1062), [lib/multiplier-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js#L36), [lib/multiplier-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js#L190) | Membaca `webhook_image_model \|\| 'nano_banana_pro'`; default parameter fungsi juga `'nano_banana_pro'`. | ❌ Masih Pro |
| **API Regen Start Frame / T2I Multiplier** | [app/api/v2/multiplier/[id]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-start-frames/route.js#L59), [app/api/v2/multiplier/[id]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-t2i/route.js#L24) | Fallback `await getSetting('webhook_image_model') \|\| 'nano_banana_pro'`. | ❌ Masih Pro |
| **RE Campaign Start Frame (Analyzer, RE+AM, RE Glabs)** | [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L1636), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L2985), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L3896) | Fallback `getSetting('webhook_image_model') \|\| 'nano_banana_pro'`. | ❌ Masih Pro |
| **API Regen Start Frame / T2I RE Campaign** | [app/api/v2/re-campaigns/items/[itemId]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-start-frames/route.js#L80), [app/api/v2/re-campaigns/items/[itemId]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-t2i/route.js#L31) | Fallback `await getSetting('webhook_image_model') \|\| 'nano_banana_pro'`. | ❌ Masih Pro |
| **Bridge Injector Start Frame** | [app/api/v2/bridge-injector/generate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/generate-t2i/route.js#L90), [app/api/v2/bridge-injector/items/[itemId]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/items/%5BitemId%5D/regenerate-t2i/route.js#L82), [lib/campaign-scheduler.js](file:///Users/sabeqmmursyid/_cfstudio/lib/campaign-scheduler.js#L1575) | `generate-t2i` **hardcoded** `'nano_banana_pro'`; dua lainnya fallback `'nano_banana_pro'`. | ❌ Masih Pro |
| **YouTube Studio Start Frame** | [lib/youtube-studio-start-frame-adapter.js](file:///Users/sabeqmmursyid/_cfstudio/lib/youtube-studio-start-frame-adapter.js#L71-L74) | Fallback kode `'nano_banana_2'`, namun masih membaca `webhook_image_model` terlebih dahulu (yang default-nya Pro). | ⚠️ Ikut Settings |
| **Recipe Labs (Non-Start-Frame)** | [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L11075), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L11124), [app/components/campaign-forms/RecipeLabsConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/RecipeLabsConfigurationForm.js#L2438) | **Hardcoded** `model: 'nano_banana_pro'` di mode `sequential` dan `threading`. | ❌ Masih Pro |
| **Universe Reference Asset Generator** | [lib/reference-asset-service.js](file:///Users/sabeqmmursyid/_cfstudio/lib/reference-asset-service.js#L173) | **Hardcoded** `model: 'nano_banana_pro'`. | ❌ Masih Pro |
| **Webhook Client (`generateImage`)** | [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L314-L335), [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L405-L432), [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L679-L718) | `GLABS_IMAGE_MODEL = 'nano_banana_2'`, `normalizeGlabsImageModel()` sudah mengenal `nano_banana_3`. Fallback otomatis hanya dari `nano_banana_pro` → `nano_banana_2` pada error kuota/reject. | ⚠️ Perlu guard `MODEL_RETIRED` |
| **Foto Produk G-Labs, Threads, Scraper Polish** | [lib/product-photo-providers/glabs.js](file:///Users/sabeqmmursyid/_cfstudio/lib/product-photo-providers/glabs.js#L4), [lib/threads-series-pipeline.js](file:///Users/sabeqmmursyid/_cfstudio/lib/threads-series-pipeline.js#L85), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L9575) | Sudah memakai **`nano_banana_2`** (`v2.81.1`). | ✅ Sudah `nano_banana_2` |

### 2.2 Kesenjangan KB Lokal vs `WEBHOOK_INTEGRATION.en.md` Terbaru

| Aspek | Kondisi Lokal (`docs/` & `sot/global/`) | Spesifikasi Terbaru GitHub (`duckmartians/G-Labs-Studio`) |
|---|---|---|
| **Versi & Ukuran** | v5.0.8+ (Nov 2026): `sot/global/WEBHOOK_INTEGRATION.en.md` (~30,9 KB) dan `docs/WEBHOOK_INTEGRATION.en.md` (~34,1 KB), isi keduanya berbeda. | v6.0.9–v6.1.4 (Des 2026), ~155 KB (2.361 baris). |
| **Model Image Flow (§5.1)** | Hanya `nano_banana_pro`, `nano_banana_2`, `nano_banana_2_lite`. | Default `nano_banana_2`; tambah **`nano_banana_3`** (native 1K/2K, upscale 4K/8K ULTRA) & `thinking_level` (`low`/`medium`/`high`); **`nano_banana_pro` retired `2026-12-22`** (migrasi ke `nano_banana_3`). |
| **Model Video Flow (§5.2 & §5.7)** | Mencantumkan `veo_31_fast`, `veo_31_quality`, `omni_flash`. | **Retired per `2026-12-09`**: `veo_31_fast`, `veo_31_quality` → **`veo_31_lite`**; `omni_flash` → **`omni_flash_12`** (3–15 detik). Pemanggilan ID lama menghasilkan `400 MODEL_RETIRED`. |
| **Endpoint & Fitur Baru** | Belum ada `/api/models`, `/v1/*`, `/mcp`, `/api/accounts`, `POST /api/stop`, `auto_fix_prompt`, `use_characters`, `nano_pics`, `omni_vids`, `meta_muse`, `dreamina`, `{"path": ...}` + `@tag`. | Seluruh skema, error code (`400 MODEL_RETIRED`, `499 STOPPED_BY_CLIENT`, dll.), serta `/api/models` dan `/api/accounts` terdokumentasi lengkap. |

### 2.3 Temuan Kritis Sekunder: Video Model Retired (`omni_flash`, `veo_31_fast`, `veo_31_quality`)

Dari audit lintas codebase terkait G-Labs, ditemukan banyak file yang masih menggunakan ID video yang **sudah retired sejak `2026-12-09`**:
- **Settings UI:** [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js#L2591-L2596) masih memiliki `<option value="veo_31_fast">`, `<option value="veo_31_quality">`, dan `<option value="omni_flash">`, serta belum menyediakan `omni_flash_12`.
- **Form & Preset:** `omni_flash` masih menjadi opsi/default di [app/settings/presets/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/presets/page.js#L1090), [app/components/campaign-forms/MultiplierConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/MultiplierConfigurationForm.js#L2509), [app/components/campaign-forms/ReCampaignConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/ReCampaignConfigurationForm.js#L1536), [app/components/campaign-forms/PillarConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/PillarConfigurationForm.js#L256), [app/pillar-campaigns/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/pillar-campaigns/page.js#L1949), [app/auto-pipeline/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/auto-pipeline/page.js#L477), [lib/words-per-clip-presets.js](file:///Users/sabeqmmursyid/_cfstudio/lib/words-per-clip-presets.js#L7-L11), [lib/operator-presets.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-presets.js#L332), [lib/operator-content-contract.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-content-contract.js#L97), [lib/autonomous-engine.js](file:///Users/sabeqmmursyid/_cfstudio/lib/autonomous-engine.js#L106), [lib/recipe-campaign-ingest.js](file:///Users/sabeqmmursyid/_cfstudio/lib/recipe-campaign-ingest.js#L194), dan [lib/youtube-studio-visual-adapter.js](file:///Users/sabeqmmursyid/_cfstudio/lib/youtube-studio-visual-adapter.js#L12).

---

## 3. Usulan Perbaikan

### Paket A — Menjadikan `WEBHOOK_INTEGRATION.en.md` Sebagai KB Resmi G-Labs

1. **Sinkronkan KB ke Versi Terbaru GitHub:**
   - Ganti isi [sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) dengan versi terbaru dari `https://raw.githubusercontent.com/duckmartians/G-Labs-Studio/main/WEBHOOK_INTEGRATION.en.md`.
   - Samakan [docs/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/docs/WEBHOOK_INTEGRATION.en.md) (atau jadikan catatan penunjuk ke `sot/global/WEBHOOK_INTEGRATION.en.md`) agar tidak ada dua versi KB yang saling bertentangan.
2. **Daftarkan Aturan Wajib di `AGENTS.md`:**
   - Tambahkan seksi baru `# SOP Integrasi G-Labs Studio (KB Webhook Integration)` di [AGENTS.md](file:///Users/sabeqmmursyid/_cfstudio/AGENTS.md) yang menetapkan:
     - [sot/global/WEBHOOK_INTEGRATION.en.md](file:///Users/sabeqmmursyid/_cfstudio/sot/global/WEBHOOK_INTEGRATION.en.md) sebagai **sumber kebenaran (KB)** utama untuk seluruh endpoint, nama model, parameter, batasan tier, dan kode error G-Labs.
     - Sebelum mengimplementasikan perbaikan/update terkait G-Labs, agen wajib mengecek KB tersebut dan bila perlu memverifikasi pembaruan dari URL sumber upstream `https://github.com/duckmartians/G-Labs-Studio/blob/main/WEBHOOK_INTEGRATION.en.md` (atau `GET /api/models`).
     - Perbarui kartu menu terkait ([sot/menus/kartu/settings.md](file:///Users/sabeqmmursyid/_cfstudio/sot/menus/kartu/settings.md), dll.) setiap kali ada perubahan perilaku G-Labs.

---

### Paket B — Penyeragaman Default Start Frame & Image G-Labs ke `nano_banana_2` (+ Kesiapan `nano_banana_3`)

1. **Ubah Default `webhook_image_model` ke `nano_banana_2`:**
   - [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js#L42) & [app/api/settings/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/settings/route.js#L79): default `'nano_banana_2'`. Pada dropdown `#webhook-image-model`, jadikan `Nano Banana 2 (Default)` opsi paling atas, tambahkan keterangan pada `Nano Banana Pro (Akan Pensiun 22 Des 2026)`, dan pertahankan `Nano Banana 3`.
   - Sediakan helper terpusat `resolveDefaultGlabsImageModel(settingValue)` atau gunakan `normalizeGlabsImageModel(getSetting('webhook_image_model') || GLABS_IMAGE_MODEL)` di [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L314-L335).
2. **Ubah Semua Jalur Start Frame & Regen T2I dari Fallback `nano_banana_pro` → `nano_banana_2`:**
   - **Multiplier:** [lib/re-multiplier-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/re-multiplier-worker.js#L1062), [lib/multiplier-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/multiplier-start-frame-request.js#L36), [app/api/v2/multiplier/[id]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-start-frames/route.js#L59), [app/api/v2/multiplier/[id]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/multiplier/%5Bid%5D/regenerate-t2i/route.js#L24).
   - **RE Campaign:** [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L1636), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L2985), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L3896), [app/api/v2/re-campaigns/items/[itemId]/regenerate-start-frames/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-start-frames/route.js#L80), [app/api/v2/re-campaigns/items/[itemId]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/re-campaigns/items/%5BitemId%5D/regenerate-t2i/route.js#L31).
   - **Bridge Injector:** [app/api/v2/bridge-injector/generate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/generate-t2i/route.js#L90) (hapus hardcode `'nano_banana_pro'`), [app/api/v2/bridge-injector/items/[itemId]/regenerate-t2i/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/v2/bridge-injector/items/%5BitemId%5D/regenerate-t2i/route.js#L82), [lib/campaign-scheduler.js](file:///Users/sabeqmmursyid/_cfstudio/lib/campaign-scheduler.js#L1575).
   - **Pillar Glabs (line hygiene):** [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L8303) (`'nano_banana_2'`).
3. **Pembaruan `lib/opc-start-frame-request.js`:**
   - Tambahkan `'nano_banana_3'` ke `VALID_START_FRAME_MODELS` ([lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js#L135)).
   - **Perlu Keputusan Pengguna untuk jalur Stylized 3D / Multi-Character** ([lib/opc-start-frame-request.js](file:///Users/sabeqmmursyid/_cfstudio/lib/opc-start-frame-request.js#L181-L205)):
     - *Opsi 1 (Direkomendasikan sesuai KB G-Labs):* Pindahkan auto-select stylized/multi-character dari `'nano_banana_pro'` ke **`'nano_banana_3'`** (pengganti resmi Pro menjelang retirement `2026-12-22`), dengan fallback ke `'nano_banana_2'` jika kuota/ditolak.
     - *Opsi 2:* Turunkan semuanya ke `'nano_banana_2'` (perilaku seragam 100% tanpa model Pro/3).
4. **Jalur Non-Start-Frame Hardcoded (`Recipe Labs` & `Universe Reference`):**
   - [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L11075), [lib/scheduler-processors.js](file:///Users/sabeqmmursyid/_cfstudio/lib/scheduler-processors.js#L11124): ganti hardcode `'nano_banana_pro'` ke `getSetting('webhook_image_model') || 'nano_banana_2'` (atau `'nano_banana_2'`), dan perbarui teks panduan di [app/components/campaign-forms/RecipeLabsConfigurationForm.js](file:///Users/sabeqmmursyid/_cfstudio/app/components/campaign-forms/RecipeLabsConfigurationForm.js#L2438).
   - [lib/reference-asset-service.js](file:///Users/sabeqmmursyid/_cfstudio/lib/reference-asset-service.js#L173): ganti hardcode `'nano_banana_pro'` ke `normalizeGlabsImageModel(getSetting('webhook_image_model') || 'nano_banana_2')` (atau `'nano_banana_3'` jika memilih Opsi 1).
5. **Pengaman `MODEL_RETIRED` & Fallback di `lib/webhook-client.js`:**
   - Perluas logika fallback di `generateImage()` dan `getTaskStatus()` agar bukan hanya `isQuotaError` / `isGlabsPolicyOrRejectedError`, tetapi juga bila G-Labs mengembalikan `MODEL_RETIRED` (atau ketika `nano_banana_pro` / `nano_banana_3` gagal submit), otomatis turun dengan aman ke `nano_banana_2` (kecuali bila dipanggil untuk uji eksplisit).
   - Untuk tenant yang di DB `tenant_settings`-nya sudah terlanjur tersimpan `webhook_image_model = 'nano_banana_pro'`, tentukan apakah perlu dibersihkan/diupdate ke `'nano_banana_2'` saat migrasi atau melalui UI Settings.

---

### Paket C (Tambahan Sangat Disarankan) — Penyesuaian Video Model Retired (`2026-12-09`)

Mengingat G-Labs Studio sudah me-retire `omni_flash`, `veo_31_fast`, dan `veo_31_quality` sejak **9 Desember 2026**, diusulkan juga agar dalam rilis/branch terpisah atau sekalian:
1. Tambah `normalizeGlabsVideoModel(model)` di [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L558) yang otomatis memetakan:
   - `'omni_flash'` → `'omni_flash_12'`
   - `'veo_31_fast'` / `'veo_31_quality'` → `'veo_31_lite'`
   Sehingga kampanye/preset lama di DB tidak gagal dengan `400 MODEL_RETIRED`.
2. Perbarui dropdown & enum di Settings ([app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js#L2591-L2596)), Preset, Campaign Forms, `lib/words-per-clip-presets.js`, dan `lib/operator-content-contract.js` untuk memakai `omni_flash_12` serta menandai/menghapus model retired.

---

## 4. Poin Konfirmasi Sebelum Eksekusi

Mohon konfirmasi pengguna atas 4 keputusan berikut sebelum saya membuat branch `fitur/...` dan mulai implementasi:
1. **Paket A (KB & `AGENTS.md`):** Setuju memperbarui `sot/global/WEBHOOK_INTEGRATION.en.md` (+ sinkronisasi `docs/WEBHOOK_INTEGRATION.en.md`) dari GitHub dan menambahkan aturan rujukan KB G-Labs di `AGENTS.md`?
2. **Aturan Stylized 3D / Multi-Character di `lib/opc-start-frame-request.js`:** Pilih **Opsi 1** (pindah ke `nano_banana_3` dengan fallback `nano_banana_2`) atau **Opsi 2** (semuanya pakai `nano_banana_2`)?
3. **Nilai `webhook_image_model = 'nano_banana_pro'` yang sudah tersimpan di DB tenant:** Apakah sekalian dimigrasikan ke `'nano_banana_2'` di schema `dev` / `staging`, atau cukup ubah fallback kode + biarkan tenant memilih ulang di Settings (dengan auto-fallback `MODEL_RETIRED` → `nano_banana_2`)?
4. **Paket C (Video Model Retired `omni_flash` → `omni_flash_12`, `veo_31_fast`/`quality` → `veo_31_lite`):** Apakah sekalian dikerjakan pada kesempatan yang sama atau di branch terpisah?
