# Kartu Menu: CF Performance

Terakhir dicek: 30 November 2026 &bull; Versi aplikasi: Gelombang 2 (`fitur/content-flow-analytics-v2`)
Alamat: `/performance` &bull; Kelompok: PUBLISHING &bull; Kunci izin menu: `content_flow`

## Fungsi
Pusat analitik performa konten multi-platform khusus brand milik tenant aktif. Menampilkan ringkasan KPI eksekutif, matriks perbandingan **Per Brand &rarr; Per Platform**, dan tabel statistik **Per Post** (views, reach, klik, interaksi, durasi tonton, skor keterlibatan, status).

## Cakupan Platform & Isolasi Tenant
- **Isolasi Brand Tenant & RBAC**: Dropdown Brand, KPI, matriks ringkasan, tabel post, dan penarikan manual **Ambil Data** hanya memproses `publishing_accounts` yang terpetakan ke `brand_profiles` milik tenant aktif (serta disaring oleh `assignedBrandIds` / `assignedBrandNames` untuk non-admin).
- **Facebook**: Diambil langsung via App Meta (Graph API v25.0) untuk halaman yang ditautkan dengan Page Access Token.
- **Instagram, TikTok, YouTube, Threads**: Diambil via Repliz API (Paket Gold).

## Alur Pakai
1. Buka menu **CF Performance** di kelompok **PUBLISHING** pada sidebar.
2. Pilih filter **Brand Tenant** (dinamis sesuai tenant), **Platform**, **Rentang Waktu** (`7d`, `14d`, `30d`), **Umur Snapshot Post** (`latest`, `h24`, `h72`, `d7`), atau cari judul konten.
3. Amati 4 kartu KPI utama dan bagian **Ringkasan Per Brand dan Per Platform** (tab **Per Brand** maupun **Per Platform**). Klik sel platform untuk memfilter daftar post di bawah.
4. Klik judul postingan pada tabel/kartu **Statistik Tiap Post** untuk membuka modal detail metrik.
5. Klik **Ambil Data** untuk menarik metrik khusus brand tenant yang dipilih (terlindungi cooldown 3 menit) atau atur jam penarikan dini hari otomatis (default `00:30 WIB` bertahap antar-tenant) lewat tombol **Jadwal Pagi**.

## Terhubung Dengan
- Database: `account_metric_daily`, `post_metric_snapshots`, `publishing_accounts`, `brand_profiles`, `tenant_settings`.
- API Server (`withTenantContext`):
  - `GET /api/v2/analytics/accounts`: KPI agregat & `brandBreakdown` (Per Brand &times; Platform) khusus tenant/brand.
  - `GET /api/v2/analytics/posts`: statistik post terfilter SQL sebelum `LIMIT/OFFSET` + `matrixStats`.
  - `GET /api/v2/analytics/health`: status akun brand tenant, akun non-brand yang dilewati, & jadwal collector.
  - `POST /api/v2/analytics/collect`: trigger pengambilan metrik manual khusus brand tenant + cooldown 3 menit.
  - `GET/POST /api/v2/analytics/schedule`: baca & ubah jadwal penarikan dini hari (`analytics_collector_*`).
- Scheduler: `lib/metrics-scheduler.js` (dipanggil oleh `lib/campaign-scheduler.js`, default `00:30 WIB`, maksimal 1 tenant per tick untuk mencegah lonjakan server).
- Perintah MCP: `cf_get_account_metrics`, `cf_get_post_metrics`, `cf_collect_metrics_now`.

## Lokasi (untuk Agent)
- Halaman & CSS: `app/performance/page.js`, `app/performance/performance.module.css`
- Modul Inti: `lib/analytics-brand-mapper.js`, `lib/metrics-collector.js`, `lib/metrics-scheduler.js`, `lib/meta-insights-client.js`, `lib/repliz-metrics-normalizer.js`
- Mockup Acuan: `public/mockup_cf_performance_v2.html`

## Aturan Penting & Jebakan
1. Akun `publishing_accounts` yang namanya tidak cocok dengan `brand_profiles` milik tenant akan dilewati saat penarikan metrik (dicatat di `unmappedCount` agar tidak memboroskan kuota API).
2. Halaman Facebook tanpa Page Token di App Meta berstatus `permission_missing` (`Perlu Ditautkan`), bukan angka 0 palsu.
3. Data Repliz menerapkan aturan nol mencurigakan (K3): video &ge; 24 jam bernilai 0 di seluruh metrik disimpan sebagai NULL dengan `insight_available = false`.
