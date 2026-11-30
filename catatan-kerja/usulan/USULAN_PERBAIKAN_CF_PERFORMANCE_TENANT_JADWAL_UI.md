# Usulan Perbaikan & Redesign Halaman CF Performance (`/performance`)

Tanggal: 30 November 2026  
Status: **Usulan (menunggu review & persetujuan pengguna)**  
Menu Terkait: [CF Performance](../../sot/menus/kartu/performance.md) (`/performance`)

---

## 1. Ringkasan Permintaan & Temuan Audit Kode

Saat ini modul `CF Performance` (Gelombang 1) sudah terpasang di Dev (`5020`), namun hasil audit pada [app/performance/page.js](../../app/performance/page.js), [lib/metrics-collector.js](../../lib/metrics-collector.js), [lib/campaign-scheduler.js](../../lib/campaign-scheduler.js), dan [app/api/v2/analytics/*](../../app/api/v2/analytics/accounts/route.js) menemukan beberapa celah utama:

1. **Pengambilan Data (`Ambil Data Sekarang`) Belum Tersaring Brand Tenant & RBAC:**
   - `POST /api/v2/analytics/collect` belum memakai `withTenantContext()` dan belum memfilter akun berdasarkan `brand_profiles` milik tenant (maupun `user.assignedBrandNames` untuk user non-admin). Akibatnya `collectMetrics()` menarik **semua** `publishing_accounts` aktif pada tenant tersebut (termasuk akun yang belum terdaftar sebagai brand tenant atau di luar brand yang sedang difilter pengguna).
   - Tombol `⚡ Ambil Data Sekarang` di UI belum mengirimkan filter `brandId` / `accountIds` yang sedang dipilih, dan tidak memiliki pengaman *cooldown* / anti-double-click.
   - `collectMetrics()` menyaring job dengan `created_at >= eightDaysAgo` (seharusnya `COALESCE(published_at, updated_at, created_at)`), dan nilai `insights_status` yang ditulis collector (`'ok'`, `'unavailable'`) tidak sinkron dengan yang dibaca `health/route.js` (`'available'`, `'permission_missing'`).
2. **Penjadwalan Otomatis Masih Hardcoded ke `default_tenant` & Jam `03.00 WIB`:**
   - Blok scheduler di `lib/campaign-scheduler.js` (baris 1054–1079) hanya menjalankan `collectMetrics({ tenantId: 'default_tenant' })` (tenant lain tidak pernah ditarik otomatis), default jamnya `03.00 WIB`, dan saklar `analytics_collector_active` default nonaktif.
3. **Halaman `/performance` Masih Hardcode Brand & Belum Menampilkan Matriks Brand × Platform:**
   - Dropdown **Filter Brand** di `app/performance/page.js` (baris 204–209) masih di-hardcode hanya 4 brand (`dapurbotani`, `nutribake`, `habitfolk`, `siasatsehat`), tidak membaca `brand_profiles` sesuai tenant aktif.
   - `GET /api/v2/analytics/posts` memfilter `brandId` **setelah** `LIMIT`/`OFFSET` SQL, sehingga paginasi dan angka total video per brand menjadi tidak akurat.
   - `resolveBrand()` di `accounts/route.js` & `posts/route.js` memakai `includes()` dua arah yang rentan salah cocok antar-brand mirip (mis. `nutri...`), dan belum ada ringkasan **Brand × Platform** yang rapi.
   - Masih terdapat warna hardcoded (`#3b82f6`, `#f472b6`, `rgba(...)`) di `app/performance/page.js`.

---

## 2. Usulan Perbaikan

### Poin 1 — Scope Pengambilan Data ("Ambil Data") Sesuai Brand & Tenant
1. **Terapkan `withTenantContext()`** pada seluruh endpoint `/api/v2/analytics/*` (`collect`, `accounts`, `posts`, `health`).
2. **Helper Pemetaan Brand Terpadu (`lib/analytics-brand-mapper.js` / shared helper):**
   - Cocokkan `publishing_accounts.display_name` (dan `content_flow_items.account_name` bila terhubung lewat `publishing_jobs.content_id`) ke daftar `brand_profiles` milik **tenant aktif** secara presisi (normalisasi lowercase + hapus spasi/simbol/suffix `id` tanpa substring match sembarangan).
3. **Saring Akun Saat `collectMetrics()` Dijalankan:**
   - Secara default, **hanya proses akun `publishing_accounts` yang terpetakan ke `brand_profiles` milik tenant aktif** (dan sesuai `user.assignedBrandNames` bagi operator/non-admin). Akun yatim/non-brand di luar tenant brand tidak ikut memakan kuota panggilan API.
   - Jika pengguna sedang memilih 1 Brand di UI `/performance`, tombol **Ambil Data** cukup menarik akun milik brand tersebut (dengan opsi **"Ambil Brand Ini"** atau **"Ambil Semua Brand Tenant"**).
   - Tambahkan **lock & cooldown** (mis. jeda minimal 3–5 menit antar manual collect pada scope yang sama) untuk mencegah klik ganda yang membebani server & rate-limit Meta/Repliz.
   - Sinkronkan status `insights_status` (`available` / `unavailable` / `permission_missing`) antara `metrics-collector.js` dan `health/route.js`.

### Poin 2 — Jadwal Pengambilan Data Terjadwal (Dini Hari WIB, Anti-Lonjakan)
- **Evaluasi Usulan Jam `00.00–01.00 WIB`:**
  - Jam `00.00–01.00 WIB` sangat baik dari sisi **beban server internal** karena aktivitas operator UI dan antrean render/publish jauh lebih rendah dibanding siang hari.
  - Namun tepat pada `00.00–00.15 WIB`, API eksternal (Meta Graph & Repliz) sering masih memproses pergantian hari (*midnight rollover*) untuk angka final hari kemarin (`D-1`).
- **Rekomendasi Jadwal Terukur:**
  1. **Jendela Terjadwal Dini Hari `00.30–01.30 WIB` (Default `00:30 WIB`):** memberi jeda ±30 menit pasca pergantian hari agar data `D-1` dari Meta/Repliz stabil, tetap jauh sebelum jam operasional pagi.
  2. **Antrean Multi-Tenant Bertahap (*Staggered*):** alih-alih hardcoded `default_tenant`, iterasi seluruh tenant aktif (`tenants` / tenant dengan `brand_profiles` + `publishing_accounts` aktif) dengan **maksimal 1 tenant per tick / jeda antar-tenant** dan catatan idempoten per tenant (`analytics_collector_last_run_date:<tenantId>`) agar CPU, DB pool, dan koneksi eksternal tidak melonjak bersamaan.
  3. **Aktifkan Default Scheduler (dengan Guard Aman):** nyalakan saklar `analytics_collector_active` secara default atau berikan toggle langsung di panel status `CF Performance` / `Settings` lengkap dengan tampilan **Jadwal Berikutnya** & **Terakhir Jalan**.

### Poin 3 — Coding Ulang Halaman `CF Performance` (`/performance`)
Tata ulang halaman agar berfokus pada **3 tingkat keterbacaan**: **Per Brand → Per Platform → Per Post**, dengan 100% Semantic CSS Tokens (`app/theme.css`) dan responsif mobile/tablet/desktop:

1. **Filter Bar Dinamis Sesuai Tenant:**
   - **Brand:** diisi dinamis dari `brand_profiles` tenant aktif (disaring `assignedBrandNames` untuk non-admin) — menghapus daftar 4 brand hardcoded.
   - **Platform:** `Semua Platform`, `Facebook`, `Instagram`, `TikTok`, `YouTube`, `Threads` (plus `LinkedIn` jika ada akun).
   - **Rentang Waktu:** `7 Hari Terakhir`, `14 Hari Terakhir`, `30 Hari Terakhir`.
   - **Snapshot Umur Post:** `Latest`, `24 Jam (h24)`, `72 Jam (h72)`, `7 Hari (d7)`.
   - **Tombol Ambil Data + Info Jadwal:** menampilkan info ringkas jadwal otomatis (`00:30 WIB`) & waktu sync terakhir, plus tombol **Ambil Data** sesuai brand/tenant aktif.
2. **4 Kartu Ringkasan Eksekutif:**
   - **Total Views**, **Total Reach**, **Total Interaksi**, dan **Pertumbuhan Followers** (masing-masing dengan % perubahan vs periode sebelumnya).
3. **Ringkasan Per Brand × Platform (Matriks & Kartu Brand):**
   - Menampilkan setiap **Brand** milik tenant beserta rincian **per Platform** (`Facebook`, `Instagram`, `TikTok`, `YouTube`, `Threads`): Views, Reach, Interaksi, Followers, dan jumlah post teranalisis + status koneksi (`Insights Aktif` / `Perlu Ditautkan`).
   - Klik salah satu baris Brand atau sel Platform langsung memfilter daftar post di bawah.
4. **Tabel Statistik Tiap Post (Server-Side Filtered & Sorted):**
   - Memperbaiki filtering `brandId` di `GET /api/v2/analytics/posts` agar dilakukan di **level query SQL sebelum `LIMIT/OFFSET`** sehingga total & paginasi akurat.
   - Kolom: **Post / Konten (+ link permalink)**, **Brand & Platform**, **Tanggal Publish (WIB)**, **Views**, **Reach**, **Klik**, **Interaksi (Like / Komen / Share / Simpan)**, **Durasi Tonton Rata-rata & %**, **Skor**, serta **Status (`Menang` / `Standar` / `Lemah` / `Belum Matang <72j`)**.
5. **Panel Status Akun & Koneksi (Ringkas di Bawah):**
   - Hanya menampilkan akun milik brand pada tenant aktif beserta status insight dan tautan cepat ke `/settings` jika ada halaman Facebook yang belum tertaut ke App Meta.

---

## 3. Tahapan Pengerjaan (Jika Usulan Disetujui)

1. **Mockup HTML (`public/mockup_cf_performance_v2.html`)** — review UI Brand × Platform × Post & Light/Dark Mode sebelum edit kode.
2. **Perbaikan Backend (`lib/analytics-brand-mapper.js`, `lib/metrics-collector.js`, `lib/campaign-scheduler.js`, `app/api/v2/analytics/*`)** — `withTenantContext()`, filter brand tenant + RBAC, cooldown collect, multi-tenant staggered scheduler jam `00:30 WIB`, serta perbaikan paginasi SQL `posts/route.js`.
3. **Coding Ulang UI (`app/performance/page.js` + CSS Module)** — 100% semantic tokens, brand dinamis per tenant, matriks Brand × Platform, dan tabel post lengkap.
4. **Unit Test, Build & Deploy Dev (`5020`)** — verifikasi di Dev sebelum dipertimbangkan naik ke Staging.
