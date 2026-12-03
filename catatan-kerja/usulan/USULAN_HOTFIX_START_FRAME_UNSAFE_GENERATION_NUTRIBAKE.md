# Usulan Hotfix: Kegagalan Start Frame `PUBLIC_ERROR_UNSAFE_GENERATION` (`opc_261203_relxk5` & `opc_261203_x3sswp`)

- **Tanggal:** 3 Desember 2026
- **Lingkungan:** Server Staging (`5010`/`7010`, schema `staging`)
- **Kampanye Terdampak:** `opc_261203_relxk5` (item `#2700`, *Kukis oat pisang*) & `opc_261203_x3sswp` (item `#2701`, *Muffin cokelat yoghurt*)
- **Status:** Disetujui & diimplementasikan di hotfix `v2.78.1` (`hotfix/start-frame-unsafe-prompt-sanitization`)

---

## 1. Ringkasan Hasil Pemeriksaan Staging

1. **Status di Database Staging (`pillar_campaigns`, `pillar_campaign_items`, `pillar_campaign_item_assets`, `opc_start_frame_request_audits`):**
   - Kedua kampanye merupakan **Recipe Campaign** brand `nutribake` (`940e766b-76d0-49b7-b6d5-01dfb0041d40`) yang memakai Visual Identity **`vi_mwkmjhzd_f5a40b44`** (`nutribake_modern_pastry_v5_uji`). Ini adalah 2 kampanye `opc_*` pertama yang memakai VI tersebut.
   - Seluruh **16 klip** (8 klip × 2 kampanye) gagal generasi start frame pada model `nano_banana_2` (`NARWHAL`, `9:16`) dengan status aset `failed`, `attempt_count: 5`, `last_error_code: 'START_FRAME_PROVIDER_FAILED'`, dan `last_error_message`:
     ```text
     PUBLIC_ERROR_UNSAFE_GENERATION (flag=[3, None, [['type.googleapis.com/google.rpc.ErrorInfo', ['PUBLIC_ERROR_UNSAFE_GENERATION']]]])
     ```
   - Karena setiap klip diulang 5 kali oleh worker, terjadi **80 permintaan gagal** ke G-Labs (40 per kampanye). Kedua item kini terhenti di `start_frame_status: 'processing'`, `start_frame_completed_count: 0`, `regenerate_start_frames_status: 'failed'`, dan kampanye tetap berstatus `'running'`.

2. **Yang Sudah Disingkirkan sebagai Penyebab:**
   - **Bukan error akun/sesi Google:** Baris log `[06:16:58] Session expired ... slipwel.idn@gmail.com` hanya 1 akun; saat eksekusi (`06:42–06:49 WIB`) tercatat `accounts=66 valid=66`, dan kegagalan terjadi seragam di 4 akun berbeda (`asteracswa@gmail.com`, `tukuoya123@gmail.com`, `witdodosoloswa@gmail.com`, `witdodolume@gmail.com`).
   - **Bukan foto referensi produk:** Klip 1, 3, 4, 5, 6, dan 7 di kedua kampanye memiliki `reference_count: 0` (tanpa gambar referensi sama sekali) dan tetap ditolak `400: PUBLIC_ERROR_UNSAFE_GENERATION`.
   - **Bukan `negative_prompt`:** `generateImage()` di [lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L355-L361) tidak mengirim field `negative_prompt` ke G-Labs.

---

## 2. Akar Masalah Utama (Terbukti via Uji Biseksi ke G-Labs)

Melalui uji isolasi langsung terhadap `http://100.64.70.61:8765/api/image/generate` (`model: 'nano_banana_2'`, `aspect_ratio: '9:16'`) menggunakan teks prompt final aktual dari `opc_261203_relxk5` Klip 1, ditemukan bahwa **pemicu tunggal** penolakan `PUBLIC_ERROR_UNSAFE_GENERATION` adalah frasa **`no rings, no bracelets, no watch`** di dalam `subject.custom_description`:

| Uji | Perubahan dari Prompt Final `opc_261203_relxk5` Klip 1 | `task_id` | Hasil G-Labs |
|---|---|---|---|
| `ProbeA` | Subject diganti ke subject `opc_261202_7c2l51` (`zero rings/watch/bracelets`) | `c399307b` | **`completed`** |
| `ProbeB` | Subject `v5_uji` tanpa kalimat `skin tone / creases`, masih memuat `no rings, no bracelets, no watch` | `ad567fa3` | **`failed` (`PUBLIC_ERROR_UNSAFE_GENERATION`)** |
| `B1` | Subject `v5_uji` tanpa `skin tone / creases`, masih memuat `no rings, no bracelets, no watch` | `840c00b7` | **`failed` (`PUBLIC_ERROR_UNSAFE_GENERATION`)** |
| `B2` | `ProbeA` + `head and face 100% out of frame` & `mid-forearm` | `88a039d0` | **`completed`** |
| `C1` | `ProbeA` + `slender fingers` (`zero rings/watch/bracelets`) | `0088c85c` | **`completed`** |
| `C2` | `ProbeA` + `baker in every clip, aged about 25-35` + `no rings, no bracelets, no watch` | `5081fe49` | **`failed` (`PUBLIC_ERROR_UNSAFE_GENERATION`)** |
| `C3` | `POV... baker in every clip, aged 25-35` + `no rings, no bracelets, no watch` | `0efbf320` | **`failed` (`PUBLIC_ERROR_UNSAFE_GENERATION`)** |
| `D1` | `ProbeA` + hanya ganti `home cook` → `baker in every clip` | `488d3d01` | **`completed`** |
| `D2` | `ProbeA` + hanya ganti `short unpolished nails` → `short clean unpolished nails` | `94d0cc5b` | **`completed`** |
| `D3` | **`ProbeA` identik byte-per-byte**, hanya ganti `zero rings/watch/bracelets` → `no rings, no bracelets, no watch` | `09a4ec6c` | **`failed` (`PUBLIC_ERROR_UNSAFE_GENERATION`)** |
| `E1` | **Prompt asli utuh `opc_261203_relxk5` Klip 1** (termasuk `aged about 25–35`, `warm beige skin tone`, `normal fine creases`, `slender fingers`), hanya ganti `no rings, no bracelets, no watch` → `zero rings/watch/bracelets` | `0b1977ce` | **`completed`** |
| `E2` | Sama seperti `E1` tanpa `skin tone / creases` | `cfdb241e` | **`completed`** |

### Risiko Lanjutan di Staging
Pemindaian tabel `visual_identity_presets` di Staging menemukan **1 VI lain** dengan frasa identik `no rings, no bracelets, no watch`:
- **`vi_mx6qkat4_b10107c9`** (`nutribake_everyday_multilatar_v2`)

VI ini sudah terpasang pada beberapa jadwal `auto_pipeline_schedules` baru (dibuat `2026-12-02T23:28–23:30Z` / `06:28–06:30 WIB`, antara lain `apsched_1796254230046_d4510d`, `apsched_1796254230038_4767e4`, `apsched_1796254230031_d96314`, `apsched_1796254081006_f0951c`) sehingga berisiko gagal massal saat jadwal tersebut berjalan jika tidak segera ditangani.

---

## 3. Temuan Sekunder pada Kode (`lib/webhook-client.js` & `lib/start-frame-worker.js`)

1. **Regex `strictly` di `sanitizeImagePrompt` ([lib/webhook-client.js:268-269](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L268-L269)) merusak prompt positif:**
   ```js
   cleaned = cleaned.replace(/,?\s*strictly\s+no\s+[^).]+/gi, '');
   cleaned = cleaned.replace(/,?\s*strictly\s+\w+\s+\w+/gi, '');
   ```
   Baris 269 memakan kata `strictly` beserta 2 kata berikutnya secara membabi buta, sehingga prompt final yang terkirim ke G-Labs terpotong maknanya:
   - `cropped strictly below shoulders and collarbones` → `cropped and collarbones`
   - `focusing strictly on forearms and hands` → `focusing and hands`
   - `strictly identical terracotta clay` → `clay garment color`
   - `strictly zero marble veining` → `countertop veining` (berbalik makna menjadi meminta *veining*)

2. **Worker Start Frame mengulang 5× error penolakan kebijakan (`PUBLIC_ERROR_UNSAFE_GENERATION`) dan membiarkan `start_frame_status` di `processing` ([lib/start-frame-worker.js:56-96](file:///Users/sabeqmmursyid/_cfstudio/lib/start-frame-worker.js#L56-L96)):**
   - Error `PUBLIC_ERROR_UNSAFE_GENERATION` / `Content violates policy` bersifat deterministik (akan selalu gagal jika prompt sama), tetapi `retryAsset()` menilainya dengan `MAX_ATTEMPTS = 5`, memboroskan 5× kuota & antrean per klip.
   - Saat attempt terminal tercapai, `retryAsset()` hanya menulis `regenerate_start_frames_status: 'failed'`, sementara `start_frame_status` pada `pillar_campaign_items` tetap `'processing'`.

---

## 4. Usulan Hotfix (4 Langkah, Tanpa Migrasi DB)

Target branch sesuai SOP: `hotfix/start-frame-unsafe-prompt-sanitization` dari `main` → uji lokal & verifikasi → merge `main` + rilis patch + deploy Staging (`--ref <sha>`).

### H1. Normalisasi Frasa Pemicu & Perbaikan Regex `strictly` di `sanitizeImagePrompt` ([lib/webhook-client.js](file:///Users/sabeqmmursyid/_cfstudio/lib/webhook-client.js#L239-L293))
- **Sebelum:**
  ```js
  cleaned = cleaned.replace(/\(Geometric Truth:\s*strictly\s+no\s+[^)]*\)/gi, '');
  cleaned = cleaned.replace(/,?\s*strictly\s+no\s+[^).]+/gi, '');
  cleaned = cleaned.replace(/,?\s*strictly\s+\w+\s+\w+/gi, '');
  ```
- **Sesudah:**
  1. Ganti pola larangan aksesori tangan yang memicu filter Flow (`no rings, no bracelets, no watch` maupun variasi daftar `no rings / bracelets / watch / jewelry`) menjadi frasa aman yang terbukti lolos (`zero rings/watch/bracelets`).
  2. Hapus hanya klausa negatif `strictly no ...` / `strictly zero ...` secara terkendali (atau cukup hilangkan kata `strictly` saja agar `cropped strictly below shoulders` → `cropped below shoulders`, `focusing strictly on forearms` → `focusing on forearms`, `strictly identical` → `identical`, dan `strictly zero marble veining` tidak berubah menjadi `countertop veining`).
- **Manfaat:** Item `#2700` dan `#2701` (`opc_261203_relxk5` & `opc_261203_x3sswp`) dapat langsung di-retry tanpa perlu regenerate naskah/storyboard Gemini ulang, dan seluruh jalur T2I lain otomatis terlindungi.

### H2. Fail-Fast Error Kebijakan Konten di `lib/start-frame-worker.js` ([lib/start-frame-worker.js:56-96](file:///Users/sabeqmmursyid/_cfstudio/lib/start-frame-worker.js#L56-L96))
- Tambah `isNonRetryablePolicyError(error)` untuk mendeteksi `PUBLIC_ERROR_UNSAFE_GENERATION` dan `Content violates policy`.
- Jika `isNonRetryablePolicyError(error)` bernilai `true`, perlakukan langsung sebagai terminal (`attempt_count = MAX_ATTEMPTS` / `terminal = true`) agar tidak mengulang 5× dengan prompt identik yang pasti ditolak.
- Saat terminal gagal di `retryAsset()`, perbarui juga `start_frame_status` item bila belum ada klip lain yang aktif berjalan, atau panggil `refreshStartFrameCheckpoint(asset.campaign_item_id)` saat tidak ada lagi aset aktif yang tersisa agar status item jujur.

### H3. Perbarui 2 Visual Identity NutriBake di Database Staging (`visual_identity_presets`)
- Ubah `subject.custom_description` pada:
  1. `vi_mwkmjhzd_f5a40b44` (`nutribake_modern_pastry_v5_uji`)
  2. `vi_mx6qkat4_b10107c9` (`nutribake_everyday_multilatar_v2`)
- Ganti `no rings, no bracelets, no watch` → `zero rings/watch/bracelets` (melalui `cf_update_visual_identity` atau menu Visual Identity setelah persetujuan), agar prompt baru dari Gemini (termasuk jalur T2V/I2V yang tidak melewati `sanitizeImagePrompt`) bersih sejak sumbernya.

### H4. Pemulihan 2 Kampanye Staging (`opc_261203_relxk5` & `opc_261203_x3sswp`)
- Setelah H1–H3 diterapkan ke Staging, jalankan retry `start_frames` untuk item `#2700` (`opc_261203_relxk5`) dan item `#2701` (`opc_261203_x3sswp`) lalu pantau 8/8 start frame selesai dan lanjut ke tahap video.

---

## 5. Rencana Verifikasi Jika Disetujui

1. Tambah unit test pada `tests/recipe-culinary-continuity.test.js` dan `tests/start-frame-hotfix-20261118.test.js` (atau file test baru) untuk memastikan:
   - `sanitizeImagePrompt()` mengubah `no rings, no bracelets, no watch` → `zero rings/watch/bracelets` dan tidak memotong kalimat positif (`cropped strictly below shoulders`, `focusing strictly on forearms`, `strictly zero marble veining`).
   - `isTerminalStartFrameAttempt()` langsung terminal (`true`) pada attempt ke-1 untuk error `PUBLIC_ERROR_UNSAFE_GENERATION` / `Content violates policy`.
2. Jalankan unit test (`PG_SEARCH_PATH=dev node --test ...`) dan build lokal (`DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`).
3. Rilis patch dari `main`, deploy Staging dengan atomic deploy, perbarui 2 VI di Staging, lalu retry `start_frames` pada `opc_261203_relxk5` & `opc_261203_x3sswp`.
