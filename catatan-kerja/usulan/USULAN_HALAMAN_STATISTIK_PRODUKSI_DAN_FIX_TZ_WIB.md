# Usulan: Halaman Statistik Produksi (`/production-stats`) & Perbaikan Timezone Tanggal ke WIB (`GMT+7`) di Pillar & Multiplier

**Tanggal**: 29 November 2026  
**Status**: Usulan (Menunggu Review & Persetujuan Pengguna)  
**Scope**:
1. **Bagian 1 — Perbaikan Tanggal GMT+0 → WIB (`GMT+7`)** pada halaman Pillar Campaign, Multiplier Labs, dan lapisan parser PostgreSQL (`timestamp without time zone`).
2. **Bagian 2 — Halaman Statistik Produksi Terpadu** (`/production-stats`) untuk memantau output produksi harian/mingguan/bulanan lintas *engine*, lintas *brand*, bottleneck kegagalan, dan korelasinya hingga *publishing*.

---

## Bagian 1: Analisis & Usulan Perbaikan Tanggal GMT+0 → WIB (`GMT+7`)

### 1.1 Akar Masalah (Temuan Lapangan di Database & Kode)

Hasil pemeriksaan langsung pada database PostgreSQL (`100.78.186.123:5432/maknaflow_db`, schema `staging` & `dev`) dan kode aplikasi menunjukkan adanya **pergeseran ganda (-7 jam + +7 jam)** yang membuat UI menampilkan **jam GMT+0**:

1. **PostgreSQL Server memakai `TimeZone = Etc/UTC`**, sementara kolom `created_at` pada tabel `pillar_campaigns`, `pillar_campaign_items`, `re_multiplier_tasks`, dan `re_campaigns` bertipe **`timestamp without time zone`** (berbeda dengan `auto_pipeline_jobs` dan `publishing_jobs` yang sudah memakai `timestamp with time zone`).
   - Bukti langsung pada data `staging` (dibandingkan pada `2026-11-29 16:30 WIB` / `09:30 UTC`):
     - `auto_pipeline_jobs` (`timestamptz`) untuk `mul_261129_9t443l`: `2026-11-29 08:50:10.127972+00` (= **15:50:10 WIB**).
     - `re_multiplier_tasks` (`timestamp without time zone`) untuk `mul_261129_9t443l`: `'2026-11-29 08:50:15.963183'` (disimpan dalam **UTC**, tetapi tanpa penanda zona waktu).
     - `pillar_campaigns` (`timestamp without time zone`) untuk `cst_e77a2d458f81`: `'2026-11-29 09:20:45.847259'` (= **16:20:45 WIB**, 10 menit lalu).
2. **`lib/db-pg.js` belum mengatur parser untuk OID `1114` (`timestamp without time zone`)**.
   - Di `lib/db-pg.js` baris 8, baru ada `types.setTypeParser(1082, (val) => val)` untuk tipe `DATE`.
   - Pada `ecosystem.macmini.config.cjs`, proses Next.js & API Server berjalan dengan `TZ: 'Asia/Jakarta'`.
   - Karena tidak ada custom parser OID `1114`, `node-postgres` (`pg-types`) mem-parsing `'2026-11-29 08:50:15.963183'` seolah-olah itu waktu lokal `Asia/Jakarta` (`+07:00`), lalu mengonversinya ke objek `Date` UTC: `2026-11-29T01:50:15.963Z` (**mundur 7 jam!**).
3. **Frontend hanya memanggil `new Date(val).toLocaleString('id-ID')` tanpa `timeZone: 'Asia/Jakarta'`**.
   - Browser pengguna di WIB menambahkan kembali `+7 jam` terhadap `2026-11-29T01:50:15.963Z`, sehingga yang tampil di layar adalah **`08:50:15`** (angka GMT+0), bukan **`15:50:15`** (WIB).
   - Bila dibuka dari browser di timezone lain (mis. UTC), tampilannya malah mundur menjadi `01:50:15` (-14 jam dari WIB).

> [!WARNING]
> **Dampak Sampingan di Backend**: Karena `pg` memundurkan `created_at` sebanyak 7 jam untuk kolom `timestamp without time zone`, setiap perhitungan umur/timeout di Node.js seperti `Date.now() - new Date(row.created_at)` pada tabel tersebut akan terbaca **420 menit (7 jam) lebih tua** dari umur sebenarnya.

### 1.2 Daftar Lokasi UI yang Terdampak

| Halaman / Komponen | File & Baris | Ekspresi Saat Ini |
|---|---|---|
| Daftar Pillar Campaign | `app/pillar-campaigns/page.js:2741` | `new Date(c.created_at).toLocaleString('id-ID')` |
| Status Tick Worker Pillar | `app/pillar-campaigns/page.js:2522` | `new Date(schedulerDetail.last_tick_at).toLocaleTimeString('id-ID')` |
| Detail Pillar Campaign (Header) | `app/pillar-campaigns/[id]/page.js:3766` | `new Date(campaign.created_at).toLocaleString('id-ID')` |
| Detail Pillar Campaign (Per Item) | `app/pillar-campaigns/[id]/page.js:3956` | `new Date(item.created_at).toLocaleString('id-ID')` |
| Daftar Multiplier Labs | `app/components/campaign-forms/MultiplierConfigurationForm.js:3315` | `new Date(c.created_at).toLocaleString('id-ID')` |
| Detail Multiplier Labs | `app/multiplier-lab/[id]/page.js:793` | `new Date(firstTask.created_at).toLocaleString('id-ID')` |
| *(Sekalian untuk konsistensi)* | `app/components/campaign-forms/RecipeLabsConfigurationForm.js:2710`, `ReCampaignConfigurationForm.js:2378`, `lib/re-multiplier-worker.js:1925` | `new Date(...).toLocaleString('id-ID')` |

### 1.3 Usulan Solusi 2 Lapis

Perbaikan **wajib dilakukan di kedua lapis** (mengubah frontend saja **tidak** menyelesaikan masalah karena nilai ISO dari server sudah tergeser -7 jam):

1. **Lapis 1 — Backend / `lib/db-pg.js` (Akar Masalah)**:
   - Tambahkan parser OID `1114` (`TIMESTAMP WITHOUT TIME ZONE`) di `lib/db-pg.js` agar string timestamp naive dari PostgreSQL (`Etc/UTC`) selalu diparse sebagai **UTC** (bukan timezone OS/Node `Asia/Jakarta`), misalnya mengubah `'2026-11-29 08:50:15.963183'` → `new Date('2026-11-29T08:50:15.963183Z')` (dengan penanganan format spasi/`T` dan zona opsional secara aman).
   - **Catatan Keamanan & Audit**: Sebelum mengaktifkan parser OID `1114` secara global, kita lakukan verifikasi cepat pada kolom `timestamp without time zone` lain (mis. `youtube_episodes.target_publish_at`) untuk memastikan tidak ada kode yang sengaja menyimpan jam WIB mentah tanpa offset ke kolom `timestamp without time zone`.
   - *(Opsional jangka menengah, terpisah dari hotfix)*: Menjadwalkan migrasi kolom `created_at` pada tabel utama (`pillar_campaigns`, `pillar_campaign_items`, `re_multiplier_tasks`, `re_campaigns`) ke `TIMESTAMPTZ` menggunakan `AT TIME ZONE 'UTC'` agar seragam dengan tabel modern (`auto_pipeline_jobs`, `publishing_jobs`). Juga perhatikan di schema `public`, `re_multiplier_tasks.created_at` masih bertipe `text` sehingga perlu ditangani aman saat parsing.
2. **Lapis 2 — Frontend Shared Helper (`lib/date-wib.js`)**:
   - Buat helper terpusat `formatWibDateTime(value, opts)` yang memanggil `new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ... })` dan menyertakan penanda **`WIB`** secara konsisten (contoh: `29/11/2026, 15.50 WIB`), sekaligus aman jika menerima string naive atau ISO string maupun `null`/`Invalid Date`.
   - Terapkan pada seluruh titik Pillar Campaign & Multiplier Labs di tabel 1.2 (dan opsi ikut merapikan Recipe Labs & RE Campaign).

---

## Bagian 2: Usulan Halaman Statistik Produksi (`/production-stats`)

### 2.1 Mengapa Halaman Ini Dibutuhkan? (Celah Halaman yang Ada)

Saat ini sudah ada 3 halaman yang berkaitan dengan angka/monitoring, tetapi **tidak ada satu pun yang mengukur performa pabrik produksi secara menyeluruh**:

| Halaman Saat Ini | Fokus | Celah untuk Pemantauan Produksi |
|---|---|---|
| `/dashboard` (`app/dashboard/page.js`) | 4 kartu ringkas statis + stok & posted per brand | Tidak ada filter tanggal, tren produksi harian, breakdown per engine, tingkat keberhasilan, atau daftar job gagal/macet. |
| `/content-flow` → Tab Analytics (`ContentFlowAnalytics.js`) | Aset yang **sudah masuk** `content_flow_items` | Tidak melihat proses di hulu: item yang gagal render, masih `waiting_approval`, masih `processing`, atau belum pernah tersinkron ke ContentFlow. |
| `/reports` (`app/reports/page.js`, tersembunyi dari sidebar) | AI Token Meter + tabel legacy `scheduler_jobs` / `re_campaigns` / `glabs_campaigns` | Memakai tabel antrean lama (`scheduler_jobs`); tidak mencerminkan mesin produksi aktif saat ini (`pillar_campaign_items`, `re_multiplier_tasks`, `auto_pipeline_jobs`, `recipe_items`, `glabs_tasks`). |

### 2.2 Sumber Data Produksi yang Sudah Tersedia di Database

Seluruh metrik dapat dihitung langsung dari tabel PostgreSQL yang sudah ada (tanpa perlu membuat tabel baru terlebih dahulu):

- **Pillar / OPC**: `pillar_campaigns`, `pillar_campaign_items` (2.238 baris di `staging` — memiliki `generation_status`, `workflow_status`, `start_frame_status`, `tts_status`, `visual_status`, `ffmpeg_status`, `upload_status`).
- **Multiplier Labs**: `re_multiplier_tasks` (407 baris di `staging` — memiliki `status`, `failed_stage`, `brand_profile_id`, `account_name`, `batch_id`).
- **Auto Pipeline & Schedules**: `auto_pipeline_jobs`, `auto_pipeline_schedules` (253 job di `staging` — memiliki `pipeline_type`, `status`, `attempts`, `started_at`, `completed_at`).
- **RE Campaign & Recipe Labs**: `re_campaigns` + `re_campaign_items` (664 item), `recipe_campaigns` + `recipe_items`.
- **Render Engine (G-Labs)**: `glabs_tasks` (16.374 baris — `completed`, `failed`, `processing`).
- **Handoff & Tayang**: `content_flow_items` (5.470 item) & `publishing_jobs` (3.266 job — `published`, `scheduled`, `needs_review`, `retry_wait`, `cancelled`).
- **Biaya AI (Ringkasan)**: `ai_token_usage_ledger` (2.526 baris) untuk korelasi biaya token per konten jadi.

### 2.3 Rancangan Halaman Statistik Produksi (`/production-stats`)

#### A. Penempatan & Akses
- **Rute**: `/production-stats` (dan API `/api/v2/production-stats`).
- **Sidebar**: Ditambahkan di `lib/sidebar-nav.js` (usulan: di bawah `Dashboard` atau di grup `PUBLISHING` / `SYSTEM` dengan label **Statistik Produksi**).
- **Keamanan & Isolasi**:
  - Memakai `withTenantContext` (`tenant_id` aktif).
  - Untuk user non-admin, otomatis memfilter hanya pada brand di `user.assignedBrandNames`.

#### B. Filter Global (Berbasis Hari WIB `00:00–23:59`)
- **Rentang Waktu**: `Hari Ini`, `7 Hari Terakhir`, `30 Hari Terakhir` (default), `Bulan Ini`, `Bulan Lalu`, `Custom (YYYY-MM-DD s/d YYYY-MM-DD)`.
- **Brand Profile**: Semua Brand atau pilih 1 brand.
- **Jalur Produksi (Engine)**: `Semua`, `Pillar / OPC`, `Multiplier Labs`, `Auto Pipeline`, `RE Campaign`, `Recipe Labs`.
- *(Penting)*: Filter tanggal pada tabel berkolom `timestamp without time zone` memakai `(created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta'` agar perpindahan hari pukul `00:00 WIB` akurat, bukan bergeser ke `07:00 WIB`.

#### C. 5 Blok Utama di Halaman

1. **Blok 1 — 5 Kartu KPI Eksekutif**:
   - **Total Produksi Dimulai** (gabungan item/task seluruh engine pada periode terpilih).
   - **Selesai (`Completed`) & Tingkat Keberhasilan (%)**: mis. `142 / 158 (89,9%)`.
   - **Sedang Berjalan / Menunggu Review**: rincian `Processing` vs `Waiting Approval / Ready for Review`.
   - **Gagal / Macet (>60 menit)**: total gagal + task `processing` yang menggantung ≥ 60 menit (sebagai sinyal dini sebelum menumpuk).
   - **Rata-rata Waktu Produksi & Sync ke ContentFlow**: durasi rata-rata `Auto Pipeline` (`completed_at - started_at`) + persentase konten selesai yang sudah masuk ContentFlow / terjadwal tayang (`publishing_jobs`).
   - *(Opsional KPI ke-6)*: **Estimasi Biaya AI Periode Ini** (total USD/IDR & rata-rata biaya per konten jadi dari `ai_token_usage_ledger`).

2. **Blok 2 — Grafik Tren Produksi Harian (WIB)**:
   - Grafik batang bertumpuk (*stacked bar*) harian berdasarkan tanggal WIB.
   - Toggle tampilan: **Berdasarkan Status** (`Selesai` / `Proses & Review` / `Gagal`) atau **Berdasarkan Engine** (`Pillar`, `Multiplier`, `RE`, `Recipe Labs`).
   - Tooltip interaktif menampilkan rincian angka per hari.

3. **Blok 3 — Matriks Per Brand & Perbandingan Antar Engine**:
   - **Tabel Per Brand**: Brand, Total Dimulai, Selesai, Menunggu Approval, Gagal, Tingkat Sukses (%), Sudah di ContentFlow, Terjadwal/Published (`publishing_jobs`).
   - **Tabel Per Engine**: membandingkan performa Pillar, Multiplier, RE Campaign, Recipe Labs, dan Auto Pipeline (termasuk jadwal aktif vs paused).

4. **Blok 4 — Diagnosa Bottleneck & Daftar Aksi Cepat (Actionable)**:
   - **Peta Tahap Kegagalan**:
     - Multiplier: breakdown berdasarkan `failed_stage` (`remaking`, `t2i`, `tts`, `visuals`, `ffmpeg_muxing`, `uploading_assets`, dll.).
     - Pillar: breakdown tahap gagal (`start_frame_status`, `tts_status`, `visual_status`, `ffmpeg_status`, `upload_status`).
   - **Kesehatan Render G-Labs**: jumlah & rasio `completed` vs `failed` vs `processing` pada periode terpilih.
   - **Tabel Item Bermasalah / Tertahan Terbaru** (gagal, macet > 60 menit, atau `waiting_approval` lama): menampilkan waktu pembuatan dalam **WIB**, brand, engine, tahap gagal/alasan singkat, dan **tautan langsung** ke `/pillar-campaigns/[id]` atau `/multiplier-lab/[id]` agar operator langsung bisa melakukan review/retry.

5. **Blok 5 — Ekspor Laporan CSV**:
   - Tombol **Export CSV** (ringkasan per brand + daftar item bermasalah periode terpilih, format waktu WIB dan UTF-8 BOM untuk Excel).

### 2.4 Pertimbangan Performa & Kepatuhan Arsitektur

- **Ringan untuk `PGPOOL_MAX=3` (Dev/Staging)**: Agregasi dilakukan di PostgreSQL memakai CTE ringkas (`COUNT(*) FILTER (...)`), maksimal 2–3 query paralel per request, tanpa *N+1 query* dan tanpa scan file disk.
- **UI Universal Theme & Mobile-Ready**: 100% menggunakan semantic CSS tokens dari `app/theme.css` (Light & Dark Mode) dan tata letak responsif 1–2 kolom di layar HP.
- **Integrasi Bertahap (Sesuai SOP)**:
  1. Tahap 1 — Persiapan branch `fitur/production-stats-wib-tz` + **Mockup HTML interaktif** (`public/mockup_production_stats.html`) via `npm run mockup:serve` untuk disetujui pengguna.
  2. Tahap 2 — Perbaikan Timezone WIB (`lib/db-pg.js` OID 1114 parser + `lib/date-wib.js` + pembaruan UI Pillar & Multiplier + unit test TZ).
  3. Tahap 3 — Backend API `/api/v2/production-stats` + unit test agregasi & isolasi tenant/RBAC.
  4. Tahap 4 — Halaman UI `/production-stats` + entri sidebar + verifikasi di server Dev (`5020`).

---

## Pertanyaan Konfirmasi Sebelum Eksekusi

Mohon konfirmasi 3 hal singkat agar implementasi sesuai harapan:
1. **Perbaikan Tanggal WIB**: Apakah `RecipeLabsConfigurationForm.js` dan `ReCampaignConfigurationForm.js` sekalian diseragamkan memakai helper WIB bersama Pillar & Multiplier?
2. **Letak Menu Sidebar**: Apakah **Statistik Produksi** (`/production-stats`) diletakkan tepat di bawah **Dashboard** (paling atas), atau di dalam grup **PUBLISHING** / **SYSTEM**?
3. **Kartu KPI Biaya Token**: Apakah ringkasan biaya AI dari `ai_token_usage_ledger` perlu ditampilkan di halaman Statistik Produksi, atau cukup dipusatkan di `/reports` saja agar fokus ke volume & status produksi?
