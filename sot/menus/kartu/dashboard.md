# Kartu Menu: Dashboard

Terakhir dicek: 29 November 2026 · Versi aplikasi: branch `fitur/dashboard-production-stats-wib`
Alamat: `/dashboard` · Kelompok: SYSTEM · Kunci izin menu: (semua pengguna)

## Fungsi
Halaman Statistik Produksi Terpadu lintas engine (**Pillar**, **Multiplier**, **Auto Pipeline**, **Recipe Labs**, **RE Campaign**) berbasis zona waktu **WIB (`Asia/Jakarta`)**. Menampilkan filter rentang tanggal/brand/engine, 5 kartu KPI (selesai & rasio sukses, total dimulai, proses/review, gagal & macet >= 60 menit, durasi rata-rata & sync ContentFlow), grafik tren harian (Per Status / Per Engine), diagnosa tahap gagal + throughput Mesin Render Visual, matriks per brand & per engine, tabel item gagal/macet/menunggu review dengan tautan langsung, serta ekspor CSV (WIB).

## Tata Letak Mobile & Responsif (Tahap 1 Fondasi Bersama)
- Pada desktop (>1024px), sidebar desktop tetap berada di sisi kiri (260px) tanpa perubahan.
- Pada HP (≤640px) dan tablet (641-1024px), sidebar desktop disembunyikan dan digantikan dengan MobileNav (Bilah Atas 52px dengan tombol "Menu" membuka drawer navigasi 100dvh).
- Pada HP (≤640px), tersedia bilah bawah navigasi cepat (56px) untuk 4 aksi utama: Dashboard, Auto Pipeline, ContentFlow Hub, dan Menu.
- Grid statistik otomatis tersusun 2 kolom di HP dan kartu metrik/tabel tersusun 1 kolom tanpa kebocoran geser samping (zero horizontal scroll leak).

## Alur pakai
1. Buka `/dashboard` setelah login; filter bawaan menampilkan 14 hari terakhir (WIB).
2. Sesuaikan filter Rentang Waktu (`Hari Ini`, `7d`, `14d`, `30d`, `Bulan Ini`, `Bulan Lalu`, `Custom`), Brand, atau Engine.
3. Klik batang tanggal pada grafik untuk memeriksa rincian harian, atau klik **Tinjau** / **Buka** pada item bermasalah untuk menindaklanjuti di halaman kampanye terkait.
4. Klik **Export CSV (WIB)** untuk mengunduh ringkasan brand dan daftar item bermasalah.

## Terhubung dengan
- Membaca agregasi PostgreSQL dari `pillar_campaign_items`, `re_multiplier_tasks`, `auto_pipeline_jobs`, `re_campaign_items`, `recipe_items`, `glabs_tasks`, `content_flow_items`, dan `publishing_jobs` (terisolasi `tenant_id` dan RBAC `assignedBrandNames`).
- Perintah MCP: `cf_get_studio_stats` tetap dilayani oleh endpoint legacy `GET /api/v2/dashboard/stats`.

## Lokasi (untuk agent)
- Halaman: `app/dashboard/page.js`
- API baru: `app/api/v2/dashboard/production-stats/route.js` (`GET` JSON & `format=csv`)
- Logika inti: `lib/production-stats.js`, `lib/date-wib.js`
- Endpoint legacy (MCP): `app/api/v2/dashboard/stats/route.js`, `app/api/stats/route.js`

## Aturan penting & jebakan
1. Seluruh tanggal/batas hari pada query menggunakan `Asia/Jakarta` (WIB); kolom `timestamp without time zone` dibaca sebagai UTC via parser OID `1114` di `lib/db-pg.js`.
2. Nama vendor mesin render internal (`G-Labs`) disamarkan di UI dan pesan diagnosa sebagai **Mesin Render Visual**.
3. User non-admin otomatis dibatasi hanya pada brand di `user.assignedBrandNames`.

## Belum ada / batasan
- Belum ada notifikasi push atau pembaruan real-time (halaman perlu di-refresh manual).

## Dokumen lengkap
Tidak ada dokumen khusus. Halaman ini statis presentasional.
