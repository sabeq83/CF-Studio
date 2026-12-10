# Usulan & Audit Operator Presets Lintas Tenant Pasca Penyelarasan Model G-Labs (`v2.81.3`)

Tanggal: 10 Desember 2026  
Cakupan Audit: Data PostgreSQL (`staging`, `dev`, `public`), System Presets (`lib/operator-presets.js`), API & MCP Preset (`app/api/v2/operator-presets/`, `apps/mcp/tools.mjs`), serta UI Preset Manager (`app/settings/presets/page.js`)

---

## 1. Ringkasan Eksekutif

- **Status Data Database (`staging` & `dev`):** **SUDAH BERSIH & TERSELARASKAN.**  
  Seluruh **98 custom operator presets** pada 5 tenant aktif di schema `staging`, **18 custom operator presets** pada 2 tenant di schema `dev`, **11 System Presets** di `lib/operator-presets.js`, serta **74 jadwal aktif** di `auto_pipeline_schedules` (`staging`) sudah seluruhnya memakai model video aktif (`veo_31_lite` atau `omni_flash_12`, selain `remotion_explainer_v1`). Tidak ada lagi preset atau baris tenant yang menyimpan `nano_banana_pro`, `omni_flash`, `veo_31_fast`, `veo_31_quality`, atau `veo_31_fast_relaxed`.
- **Status Production (`public`):** Belum dideploy `v2.81.3` sesuai SOP manual approval; di `public` hanya terdapat `default_tenant` dengan 1 baris preset kustom (`video_model: unset`), sedangkan tenant lainnya belum memakai custom `operator_presets_json`.
- **Temuan Celah Kode (Perlu Tindak Lanjut):** Meskipun data eksisting sudah bersih, ditemukan **5 celah proteksi & kapabilitas kode** (schema MCP lama masih mengizinkan `omni_flash` dan menolak `omni_flash_12`, API `POST`/`PUT` serta loader `operator-presets.js` belum menormalisasi model pensiun saat write/read, kontrak OPC belum memetakan `veo_31_fast_relaxed`, dan Operator Preset belum memiliki opsi/override `start_frame_model` / `image_model` per preset).

---

## 2. Hasil Audit Data Lintas Tenant & Schema

### A. Schema `staging` (Lingkungan Konten Aktif)

| `tenant_id` | Nama Tenant | Custom Presets | Distribusi `visual_engine.video_model` | `webhook_image_model` | `webhook_video_model` | Model Pensiun |
|---|---|---:|---|---|---|---|
| `default_tenant` | Local Staging | 60 | `omni_flash_12` (31), `veo_31_lite` (29) | `nano_banana_2` | `veo_31_lite` | `0` |
| `tnt_mas-ibnu_e0eb25` | Mas Ibnu | 3 | `omni_flash_12` (3) | `nano_banana_2` | `veo_31_lite` | `0` |
| `tnt_pt-gim-sosmed_62d0d9` | PT GIM Sosmed | 7 | `veo_31_lite` (7) | `nano_banana_2` | `veo_31_lite` | `0` |
| `tnt_sy-benu_415f99` | SY Benu | 9 | `veo_31_lite` (8), `omni_flash_12` (1) | `nano_banana_2` | `veo_31_lite` | `0` |
| `tnt_sy-dodot_4ba27b` | SY Dodot | 19 | `veo_31_lite` (13), `omni_flash_12` (6) | `nano_banana_2` | `veo_31_lite` | `0` |
| `tnt_test_a_1786778800665` | Tenant A | 0 *(pakai System Presets)* | — | — | — | `0` |
| `tnt_test_b_1786778800665` | Tenant B | 0 *(pakai System Presets)* | — | — | — | `0` |

Detail tambahan di `staging`:
- **Durasi per klip preset:** `omni_flash_12` tersebar pada `4s` (37 preset), `5s` (3 preset di `default_tenant`: `dapurbotani_produk_7klip_4s`, `dapur_botani_8_klip`, `habitfolk_8_klip_omni`), dan `8s` (1 preset) — seluruhnya valid karena KB G-Labs `omni_flash_12` mendukung durasi `3–15s`. `veo_31_lite` berada pada `8s` (47 preset) dan unset/default (10 preset).
- **Jadwal aktif `auto_pipeline_schedules`:** **74 jadwal aktif** seluruhnya me-resolve ke preset valid pada tenant pemiliknya (`default_tenant`: `omni_flash_12`: 30, `veo_31_lite`: 44; `0` preset hilang).
- **Tabel terkait lainnya (`pillar_campaigns`, `re_campaigns`, `re_multiplier_tasks`, `auto_pipeline_schedules`, `brand_schedules`, `content_automation_schedules`, `visual_identity_presets`, `recipe_campaigns`, `youtube_channel_strategies`, `youtube_episodes`, `brand_profiles`):** Seluruhnya **0 kemunculan** model pensiun (`nano_banana_pro`, `omni_flash`, `veo_31_fast`, `veo_31_quality`).
- **Model Gambar di Level Preset:** `0/98` custom preset dan `0/11` system preset menyimpan field `image_model` / `start_frame_model`. Saat ini seluruh preset mengikuti setting tenant (`nano_banana_2`) + auto-selection `nano_banana_3` untuk stylized 3D / multi-karakter di `lib/opc-start-frame-request.js`.

### B. Schema `dev`

- `default_tenant` ("Local Staging"): **16 custom presets** (`omni_flash_12`: 9, `veo_31_lite`: 7) · `webhook_image_model=nano_banana_2` · `webhook_video_model=omni_flash_12` · `0` model pensiun.
- `tnt_pt-gim-sosmed_62d0d9` ("PT GIM Sosmed"): **2 custom presets** (`veo_31_lite`: 2) · `webhook_image_model=nano_banana_2` · `webhook_video_model=veo_31_lite` · `0` model pensiun.
- `tnt_sy-benu_76edaa`, `tnt_sy-dodot_4ba27b`, dan seluruh tenant uji `tnt_test_*`: **0 custom presets** (memakai System Presets) · `0` model pensiun.

---

## 3. Temuan Celah Kode & Risiko Regresi

| No | Lokasi | Temuan | Dampak |
|---|---|---|---|
| **1** | `apps/mcp/tools.mjs:1151` | `storyboardVideoDnaSchema` masih memakai `video_model: z.enum(['veo_31_lite', 'omni_flash']).optional()`. | Agen MCP gagal mengirim `omni_flash_12` atau `veo_31_lite_relaxed` karena ditolak validasi Zod, sementara nilai pensiun `omni_flash` masih dianggap valid. |
| **2** | `app/api/v2/operator-presets/route.js` & `[key]/route.js` | Endpoint `POST` dan `PUT` menyimpan `config` tanpa menormalisasi `config.visual_engine.video_model` (dan `config.video_model`) dengan `normalizeGlabsVideoModel()`. | Klien/MCP/script impor preset JSON lama masih dapat menulis ulang `'omni_flash'` atau `'veo_31_fast'` ke `tenant_settings.operator_presets_json`. |
| **3** | `lib/operator-presets.js` (`getOperatorPresetConfig`, `listOperatorPresets`, `resolveOperatorPreset`) | Loader & resolver preset belum memanggil `normalizeGlabsVideoModel()` saat membaca/menggabungkan preset (hanya `normalizePresetProductBridging()` yang dijalankan). | Preset dari cache/import lama tidak otomatis bersih di lapisan kontrak sebelum dikirim ke UI atau campaign generator. |
| **4** | `lib/operator-content-contract.js:97, 129-131` | `ENUMS.video_model` belum mencantumkan `'veo_31_fast_relaxed'`, dan `normalizeOpc()` belum memetakan `'veo_31_fast_relaxed'` → `'veo_31_lite_relaxed'`. | Payload OPC dengan alias legacy `veo_31_fast_relaxed` ditolak kontrak sebagai invalid enum. |
| **5** | `lib/operator-presets.js`, `app/settings/presets/page.js`, & `lib/opc-start-frame-request.js` | Belum ada field opsional `visual_engine.start_frame_model` (`auto` \| `nano_banana_2` \| `nano_banana_3`) pada Operator Preset. | Operator belum bisa mengunci `nano_banana_2` atau `nano_banana_3` per preset (misal preset produk tertentu butuh `nano_banana_3` atau preset 3D tertentu ingin dikunci ke `nano_banana_2` demi biaya/kuota). |
| **6** | `app/components/ImportPlannerModal.js:506` & `lib/schema/migrate-glabs-models.mjs:182` | `ImportPlannerModal.js` masih menampilkan teks statis `'Veo Omni Flash 1.2 (4s)'` alih-alih membaca `clip_duration` preset (mis. `5s` pada 3 preset DapurBotani/HabitFolk); dan query `LIKE '%omni_flash%'` di `migrate-glabs-models.mjs` ikut menyentuh baris `'omni_flash_12'` pada cek startup. | Minor: label preview durasi di modal Planner kurang akurat, dan query scan multiplier tidak perlu mem-parse baris yang sudah bermigrasi. |

---

## 4. Usulan Perbaikan

### Paket A — Hardening Kontrak & Proteksi Write/Read Preset (Disarankan Prioritas Utama)
1. **Perbarui `apps/mcp/tools.mjs` (`storyboardVideoDnaSchema` & helper preset MCP):**
   - Ubah enum `video_model` agar menerima model aktif `['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12']` (serta opsional menerima alias legacy `omni_flash`/`veo_31_fast` hanya jika dinormalisasi di server, atau langsung standarkan ke model aktif).
   - Pada handler `cf_create_preset`, `cf_clone_preset`, dan `cf_update_preset`, pastikan `config` melewati normalizer server API.
2. **Normalisasi otomatis di API & Loader Operator Presets:**
   - Tambahkan normalisasi `normalizeGlabsVideoModel()` pada `normalize()` di `app/api/v2/operator-presets/route.js` dan pada `PUT` di `app/api/v2/operator-presets/[key]/route.js` untuk `config.visual_engine.video_model` maupun `config.video_model` (dan tolak model pensiun/asing dengan pesan jelas jika tidak dikenal setelah pemetaan).
   - Terapkan normalizer serupa saat membaca/resolving di `lib/operator-presets.js` (`resolveOperatorPreset` dan `listOperatorPresets`) serta tambahkan pemetaan `'veo_31_fast_relaxed'` → `'veo_31_lite_relaxed'` di `lib/operator-content-contract.js`.
3. **Perapian Minor:**
   - Perbarui `app/components/ImportPlannerModal.js:506` untuk menampilkan durasi aktual `pConfig.visual_engine?.clip_duration || 4` (untuk Omni Flash 1.2) / `8` (untuk Veo 3.1 Lite).
   - Optimalkan query `LIKE` pada `lib/schema/migrate-glabs-models.mjs:182` agar tidak memindai baris yang hanya berisi `omni_flash_12` (misal cek `~ '"(omni_flash|veo_31_fast|veo_31_quality|veo_31_fast_relaxed)"'`).

### Paket B — Opsional: Dukungan `start_frame_model` per Operator Preset
- Tambahkan dropdown opsional **"Model Gambar Start Frame"** di `app/settings/presets/page.js` (`Auto — Ikuti Settings & Heuristik VI`, `Nano Banana 2 (nano_banana_2)`, `Nano Banana 3 (nano_banana_3)`), tersimpan di `visual_engine.start_frame_model`.
- Di `lib/opc-start-frame-request.js` (`resolveOpcStartFrameModel`), prioritaskan urutan: `explicit modelOverride` → `preset.visual_engine.start_frame_model` (jika bukan `auto`) → heuristik stylized 3D / multi-karakter (`nano_banana_3`) → `webhook_image_model` tenant (`nano_banana_2`).

### Paket C — Catatan saat Naik ke Production (`public`)
- Bila nantinya deployment ke Production (`public`) diizinkan pengguna, jalankan terlebih dahulu `scripts/migrate-glabs-models-20261210.mjs --dry-run` → `--apply` pada `PG_SEARCH_PATH=public` untuk mengaudit dan menyelaraskan seluruh tenant di schema `public`.

---

## 5. Rencana Verifikasi Jika Disetujui
1. Tambah unit test untuk `POST`/`PUT /api/v2/operator-presets`, `resolveOperatorPreset()`, `normalizeOpc('veo_31_fast_relaxed')`, dan validasi enum MCP `apps/mcp/test/mcp.test.mjs`.
2. Jalankan `PG_SEARCH_PATH=dev node --test tests/glabs-model-alignment.test.mjs ...`, `PG_SEARCH_PATH=dev npm run test:operator-presets`, `npm run test:mcp`, dan build lokal `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build` sebelum deploy ke **Dev** (`5020`/`7020`).
