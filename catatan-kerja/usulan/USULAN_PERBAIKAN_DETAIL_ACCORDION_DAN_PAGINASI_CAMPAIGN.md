# Usulan Perbaikan: Pembersihan Accordion Konfigurasi Detail Kampanye & Infinite Scroll Daftar Multiplier / Pillar Campaign

Tanggal: 29 November 2026  
Status: **Usulan (Menunggu Persetujuan Pengguna)**

---

## Ringkasan

1. **Halaman Detail Kampanye (Multiplier, RE Campaign, Pillar Campaign)**: Menghapus 4 accordion *Info Konfigurasi* read-only (`Basic Creative Strategy`, `Aesthetics & Visual Settings`, `Product Bridging Settings`, `Visual Identity`) karena pengaturannya kini dikelola terpusat di menu Preset. Khusus Pillar Campaign, **Accordion E (`Finishing Pass Override & Live Preview`) tetap dipertahankan** karena berisi kontrol interaktif per kampanye.
2. **Performa Loading Menu Multiplier Labs & Pillar Campaign**: Saat ini memang **seluruh data dimuat di awal tanpa batas (limit/offset)**, ditambah pola **query N+1**, **kolom JSON besar**, **scan file disk sinkron** (khusus Multiplier), serta **polling interval pendek**. Diusulkan memakai **paginasi server (20 kampanye per muat) + Infinite Scroll (`IntersectionObserver`)** di frontend, sekaligus query ringkas berbasis agregasi SQL di backend agar waktu muat awal turun drastis dan beban pool koneksi Staging (`PGPOOL_MAX=3`) tetap aman.

---

## Bagian 1 — Pembersihan 4 Accordion Info Konfigurasi di Halaman Detail

### 1.1 Temuan di Codebase

Keempat accordion pada tangkapan layar pengguna muncul identik sebagai blok `<details>` read-only di tiga halaman detail:

| Menu | File Target | Baris Saat Ini | Accordion yang Dihapus | Catatan Elemen Sekitar |
|---|---|---|---|---|
| **Multiplier Labs** | `app/multiplier-lab/[id]/page.js` | `913–1036` | Accordion A–D (`Basic Creative Strategy`, `Aesthetics & Visual Settings`, `Product Bridging Settings`, `Visual Identity`) | Header atas (`783–806`) sudah menampilkan Judul, ID, Brand, Tanggal Dibuat, Jumlah Angle, dan Status. Tidak ada tombol aksi di dalam A–D. |
| **RE Campaign** | `app/re-campaigns/[id]/page.js` | `4617–4786` | Accordion 1–4 (4 judul sama persis) | Header atas (`4480–4528`) sudah menampilkan Judul, Mode (`FULL AUTO PILOT` / `MANUAL REVIEW`), ID, Brand, dan Tanggal Dibuat. Tidak ada tombol aksi di dalam 1–4. |
| **Pillar Campaign** | `app/pillar-campaigns/[id]/page.js` | `3833–4012` | Accordion A–D (4 judul sama persis) | **Accordion E (`🎬 Finishing Pass Override & Live Preview`, baris `4013+`) WAJIB DIPERTAHANKAN** karena memiliki form edit template finishing per kampanye. |

### 1.2 Dampak & Rencana Perubahan
- Menghapus blok wrapper 4 accordion A–D / 1–4 pada ketiga file detail di atas sehingga pengguna langsung melihat ringkasan header, tombol aksi utama, lalu langsung masuk ke daftar **Item Produksi Video** (dan panel *Finishing Pass Override* di Pillar Campaign).
- Membersihkan state/variabel pembantu yang tidak lagi direferensikan setelah 4 accordion dihapus (misalnya helper `getVisualOverrideLabel` / `visualOverrides` jika tidak dipakai di bagian lain file), dengan verifikasi agar tidak memengaruhi logika edit item atau render.
- **Tanpa mengubah struktur database maupun backend**: semua kolom konfigurasi di database tetap utuh untuk worker/produksi.

---

## Bagian 2 — Analisa Penyebab Lambat & Usulan Infinite Scroll (Multiplier Labs & Pillar Campaign)

### 2.1 Bukti Pengukuran di Server Staging (`default_tenant`)

Hasil inspeksi langsung schema `staging` per 29 November 2026:

| Menu | Jumlah Data di Staging (`default_tenant`) | Ukuran Data Baris DB | Sumber Beban Utama Saat Memuat Halaman |
|---|---|---|---|
| **Multiplier Labs** | **343 tasks** (**231 batches/kampanye**) | **~4,2 MB** (`re_multiplier_tasks`) | 1) `GET /api/v2/multiplier` memuat seluruh 343 baris (`SELECT t.*` + `original_storyboard_json`).<br>2) Loop N+1 menjalankan **343 query terpisah** `SELECT * FROM glabs_tasks WHERE campaign_id = ?`.<br>3) Loop memanggil `inspectMultiplierTaskArtifacts()` yang melakukan **`fs.existsSync` / `fs.statSync` sinkron** ke disk untuk tiap klip dari 343 task — padahal kartu daftar batch hanya butuh angka ringkasan (`total`, `storyboard_done`, `tts_done`, `visuals_done`, `completed`, `failed`, `processing`).<br>4) Polling ulang setiap **5 detik** (`MultiplierConfigurationForm.js:409-411`). |
| **Pillar Campaign** | **281 kampanye** | **~1,45 MB** (`pillar_campaigns`) | 1) `GET /api/v2/pillar-campaigns` memuat seluruh 281 kampanye (`SELECT c.*` termasuk kolom JSON panjang).<br>2) `Promise.all` menjalankan **281 query agregasi terpisah** ke `pillar_campaign_items` secara bersamaan, berebut kapasitas pool koneksi Staging (`PGPOOL_MAX=3`).<br>3) Polling ulang setiap **10 detik** (`app/pillar-campaigns/page.js:473`).<br>4) Pada mount awal juga memuat `/api/product-agent` (seluruh katalog produk) sebelum pengguna membuka bagian bridging (`app/pillar-campaigns/page.js:440`). |

**Kesimpulan**: Benar, penyebab utamanya adalah **seluruh data riwayat dimuat sekaligus di awal**, diperparah oleh pola **query N+1 (ratusan query per 1 kali buka halaman)**, payload kolom JSON storyboard/config yang tidak dipakai di kartu daftar, dan scan disk sinkron pada Multiplier.

---

### 2.2 Usulan Solusi: Paginasi Server + Infinite Scroll Bertahap

#### 1) Mekanisme Frontend (Infinite Scroll)
- **Muat Awal Ringkas**: Halaman hanya meminta **20 kampanye (batch) terbaru** (`limit=20`, `offset=0`).
- **Load Lanjutan Saat Scroll**: Letakkan elemen *sentinel* di bawah daftar kampanye dengan **`IntersectionObserver`** (`rootMargin: '200px'`). Ketika pengguna menggulir mendekati bagian bawah daftar dan `hasMore === true`, frontend otomatis memuat 20 kampanye berikutnya (`offset` bertambah 20) dan menempelkannya (*append*) ke daftar tanpa menghilangkan posisi scroll.
- **Fallback Tombol**: Sediakan juga tombol *"Muat 20 kampanye lagi"* / indikator loading di bawah daftar apabila *observer* belum terpicu pada layar tertentu.
- **Filter Brand di Server (`brandId`)**: Mengirimkan `filterBrandId` sebagai parameter query ke API (`?brandId=...`), bukan hanya memfilter di browser. Dengan begitu, ketika pengguna memilih brand tertentu, halaman pertama langsung menampilkan 20 kampanye teratas milik brand tersebut (tidak kosong karena terselip di halaman ke-5).

#### 2) Optimasi Query Backend (Kunci Kecepatan)

* **Multiplier Labs (`app/api/v2/multiplier/route.js` & `lib/db.js`)**:
  - Tambahkan mode ringkas khusus daftar dashboard: `GET /api/v2/multiplier?mode=summary&limit=20&offset=0&brandId=all`.
  - Di PostgreSQL, lakukan paginasi berbasis **batch** (`GROUP BY COALESCE(t.batch_id, t.id)` diurutkan `MAX(t.created_at) DESC LIMIT 20 OFFSET ...`), lalu hitung statistik kartu (`total`, `draft`, `completed`, `failed`, `paused`, `processing`, `storyboard_done`, `tts_done`, `visuals_done`) **langsung di SQL** — **tanpa** mengambil `remake_storyboard_json`, `original_storyboard_json`, **tanpa** N+1 query `glabs_tasks`, dan **tanpa** `inspectMultiplierTaskArtifacts()` di daftar halaman utama.
  - Kembalikan `{ success: true, campaigns, pagination: { total, limit, offset, hasMore }, isSchedulerActive }`.
  - Panggilan lama tanpa `mode=summary` (seperti detail `batchId=...` dan MCP `cf_list_multiplier_tasks`) tetap berjalan seperti semula (*backward-compatible*).

* **Pillar Campaign (`app/api/v2/pillar-campaigns/route.js` & `lib/db.js`)**:
  - Tambahkan parameter paginasi: `GET /api/v2/pillar-campaigns?limit=20&offset=0&brandId=all`.
  - Pilih **hanya kolom yang dipakai kartu** (`id`, `campaign_name`, `brand_profile_id`, `brand_name`, `status`, `is_mass_production`, `created_at`, `is_synced`), **tanpa** `SELECT c.*` yang mengangkut JSON panjang.
  - Hitung statistik `pillar_campaign_items` untuk 20 kampanye tersebut dengan **1 query batch** (`WHERE campaign_id = ANY($1::text[]) GROUP BY campaign_id`) — menurunkan 281 query menjadi **1 query**.
  - Kembalikan `{ campaigns, pagination: { total, limit, offset, hasMore }, isSchedulerActive }`.
  - *(Opsional ringan)*: Pada `app/pillar-campaigns/page.js`, tunda fetch `/api/product-agent` sampai pengguna membuka opsi *Product Bridging* (lazy load), atau ganti dengan endpoint search ringan saat memilih produk.

#### 3) Penyesuaian Polling Agar Tetap Hemat
- Saat polling periodik berjalan, frontend hanya menyegarkan halaman yang sedang tampil / sudah dimuat (`limit = loadedCount` saat ini, atau cukup jika tab aktif `document.visibilityState === 'visible'` dan ada kampanye berstatus `running` / non-final), sehingga tidak memicu refresh berat saat daftar diam atau tab di latar belakang.

---

## Ringkasan Estimasi Dampak

| Aspek | Sebelum | Sesudah Usulan |
|---|---|---|
| **Halaman Detail (3 menu)** | 4 accordion info konfigurasi menumpuk di atas tabel item produksi | Bersih, langsung ke aksi & item produksi (Accordion E di Pillar tetap ada) |
| **Query SQL per Load Multiplier** | 1 query raksasa + 343 query `glabs_tasks` + ratusan `fs.existsSync` | **1–2 query agregasi SQL** untuk **20 batch**, 0 scan disk |
| **Query SQL per Load Pillar** | 1 query `SELECT c.*` + 281 query stats item | **2 query ringan** (1 daftar 20 kampanye + 1 agregasi `ANY($1)`) |
| **Payload Jaringan Awal** | ~4,2 MB (Multiplier) / ~1,45 MB (Pillar) | **± 10–30 KB** per halaman (20 kampanye) |
| **Skalabilitas** | Makin lambat seiring bertambahnya ratusan kampanye | Kecepatan muat awal **konstan** walau data mencapai ribuan kampanye |

---

## Langkah Selanjutnya (Menunggu Persetujuan)
Jika usulan ini disetujui:
1. Membuat branch `fitur/detail-clean-infinite-campaign` dari `main`.
2. **Tahap 1 (SOP Mockup HTML)**: Menyajikan mockup HTML perubahan detail & infinite scroll daftar kampanye di `http://127.0.0.1:4199/` untuk review.
3. **Tahap 2**: Implementasi penghapusan 4 accordion pada 3 halaman detail (`multiplier-lab/[id]`, `re-campaigns/[id]`, `pillar-campaigns/[id]`).
4. **Tahap 3**: Implementasi API paginasi (`mode=summary`, `limit/offset`, `brandId`, batch stats) + Infinite Scroll (`IntersectionObserver`) di `MultiplierConfigurationForm.js` dan `app/pillar-campaigns/page.js`.
5. **Tahap 4**: Verifikasi lokal + unit test + deploy ke **Dev (`5020`)** untuk uji pengguna.
