# Usulan Hotfix: Card Metrik ContentFlow Scheduling (`/content-flow?view=publishing`) Tidak Berubah Saat Berganti Brand

- **Tanggal:** 1 Desember 2026
- **Menu Terkait:** CF Scheduling (`/content-flow?view=publishing`) · Kartu: [sot/menus/kartu/content-flow.md](../../sot/menus/kartu/content-flow.md)
- **Target Branch Hotfix:** `hotfix/contentflow-publishing-brand-metrics` (dari `main`)
- **Status:** Usulan perbaikan (menunggu persetujuan implementasi)

---

## 1. Gejala Masalah

Di halaman `/content-flow?view=publishing`, saat pengguna berganti brand (baik lewat tab brand di bagian atas halaman maupun lewat dropdown `Semua Brand Profile` di toolbar `PublishingScheduler`):
- Daftar baris pada tabel **Antrean / Kalender / Riwayat Publikasi** ikut tersaring sesuai brand terpilih.
- **Namun 4 card metrik utama** (**Terjadwal**, **Published Hari Ini**, **Menunggu Retry**, **Perlu Tindakan**) serta badge jumlah **`Antrean (N)`** **tidak ikut berubah** dan tetap menampilkan total global seluruh brand dalam 1 tenant.

---

## 2. Analisa Akar Masalah (Hasil Audit Codebase)

### A. Akar Masalah Utama: `metricsQuery` di `lib/publishing-repository.js` Mengabaikan Filter
Pada `listPublishingJobs(tenantId, filters)` ([lib/publishing-repository.js](../../lib/publishing-repository.js#L184-L349)):
1. Filter `brand`, `platform`, `accountId`, `contentId`, `startDate`, `endDate`, dan `search` dirangkai ke `conditions` dan hanya dipakai oleh `countQuery` (baris 266–278) serta `dataQuery` (baris 282–315).
2. Sebaliknya, `metricsQuery` (baris 320–329) ditulis terpisah tanpa `JOIN` dan hanya memakai `WHERE tenant_id = $1`:
   ```sql
   SELECT
     COUNT(*) FILTER (WHERE status = 'scheduled' AND scheduled_at >= NOW()) AS scheduled_count,
     COUNT(*) FILTER (WHERE status = 'published' AND published_at >= CURRENT_DATE) AS published_today_count,
     COUNT(*) FILTER (WHERE status = 'retry_wait') AS retry_wait_count,
     COUNT(*) FILTER (WHERE status IN ('failed', 'needs_review')) AS needs_action_count
   FROM publishing_jobs
   WHERE tenant_id = $1
   ```
   Karena `metricsQuery` tidak menerapkan filter `brand` (maupun `platform`, `accountId`, `search`), nilai `metrics` yang dikembalikan `/api/v2/publishing/jobs` ke [PublishingScheduler.js](../../app/content-flow/PublishingScheduler.js#L528) selalu agregat global seluruh tenant.

### B. 3 Celah Pendukung yang Ikut Menyebabkan Angka/Filter Brand Tidak Akurat

1. **JOIN & Pencocokan Brand Kurang Lengkap untuk Non-OPC dan Beda Spasi/Huruf:**
   - Pada `countQuery` dan `dataQuery` ([lib/publishing-repository.js](../../lib/publishing-repository.js#L269-L276)), `brand_profiles` (`bp`) hanya di-JOIN melalui `pillar_campaigns` (`pc.brand_profile_id = bp.id`, khusus `opc_*`), **belum** melalui `c.brand_profile_id` (ContentFlow item dari Multiplier, Recipe Labs, Strategic, dan RE Campaign).
   - Selain itu, tab atas ContentFlow ([app/content-flow/page.js](../../app/content-flow/page.js#L1138)) mengirim `?account=` berbasis `content_flow_items.account_name` (sering lowercase/tanpa spasi seperti `dapurbotani`, `momais_story`), sedangkan dropdown di `PublishingScheduler` ([PublishingScheduler.js](../../app/content-flow/PublishingScheduler.js#L299-L310)) menggabungkan `brand_profiles.brand_name` (mis. `Dapur Botani` / `Momais Story`). Pencocokan SQL saat ini memakai `LOWER(TRIM(...)) = LOWER(TRIM($param))`, sehingga `'Dapur Botani'` dan `'dapurbotani'` **gagal cocok** pada `c.account_name` atau `bp.brand_name` (hanya mengandalkan `a.display_name ILIKE '%brand%'` yang rawan tidak cocok atau salah cocok).

2. **Sinkronisasi Dua Arah & Format Nilai antara Tab Brand Atas (`page.js`) dan Dropdown Brand (`PublishingScheduler.js`):**
   - `PublishingScheduler` menerima `controlledBrandProfileId={accountQuery !== 'all' ? accountQuery : null}` ([page.js](../../app/content-flow/page.js#L853)), namun tidak mengirim callback `onBrandChange` ke `page.js`. Akibatnya, mengganti brand lewat dropdown di toolbar `PublishingScheduler` tidak memperbarui tab brand di atas maupun parameter `?account=` di URL.
   - Ketika `controlledBrandProfileId` bernilai lowercase/slug (mis. `momais_story`) sedangkan `allBrandOptions` menyimpan `Momais Story` atau `Momais_Story`, nilai `<select value={filterBrandProfile}>` di [PublishingScheduler.js](../../app/content-flow/PublishingScheduler.js#L1350) tidak cocok persis secara string sehingga tampilan dropdown tetap terlihat seperti `"Semua Brand Profile"`.

3. **Definisi Metrik `Terjadwal` & Zona Waktu `Published Hari Ini` (WIB):**
   - `metrics.scheduled` saat ini memakai `status = 'scheduled' AND scheduled_at >= NOW()`, sedangkan tab **Antrean** (`view === 'queue'`) menampilkan seluruh status aktif (`scheduled`, `processing`, `creating_container`, `uploading_media`, `waiting_media`, `publishing`, `verifying`, `retry_wait`) termasuk job `scheduled` yang baru jatuh tempo menunggu claim worker. Akibatnya angka card `Terjadwal` dan badge tab `Antrean (N)` bisa lebih kecil daripada jumlah baris antrean yang tampil.
   - `metrics.publishedToday` memakai `published_at >= CURRENT_DATE` (UTC `00:00` = `07:00 WIB`), bukan batas hari **WIB (`Asia/Jakarta`)**, sehingga publikasi antara `00:00–06:59 WIB` tidak terhitung sebagai hari ini.

---

## 3. Usulan Perbaikan Hotfix

### 3.1. Backend: Pisahkan `baseConditions` dan `listConditions` pada `listPublishingJobs` ([lib/publishing-repository.js](../../lib/publishing-repository.js))
1. Pisahkan filter ke dua lapis:
   - **`baseConditions` (untuk `metricsQuery`, `countQuery`, dan `dataQuery`):** `tenant_id`, `brand`, `platform`, `accountId`, `contentId`, `startDate`, `endDate`, dan `search`.
   - **`listConditions` (hanya untuk `countQuery` dan `dataQuery`):** `baseConditions` + `status` + `view` (`queue` / `history`).
   - Dengan pemisahan ini:
     - Saat pengguna berganti **brand**, **platform**, **akun**, atau **pencarian**, ke-4 card metrik langsung mengikuti scope filter tersebut.
     - Saat pengguna berpindah tab (`Antrean` / `Kalender` / `Riwayat Publikasi`) atau mengklik card **Perlu Tindakan** (`status = 'failed'`), ke-4 card metrik **tidak ikut terpotong menjadi 0** untuk status lain milik brand yang sedang dipilih.
2. Perluas JOIN dan pencocokan `brand` pada `countQuery`, `dataQuery`, dan `metricsQuery`:
   - JOIN `brand_profiles` berbasis `COALESCE(NULLIF(c.brand_profile_id, ''), pc.brand_profile_id) = bp.id AND bp.tenant_id = j.tenant_id`, plus fallback `LEFT JOIN brand_profiles bp_acc` bila perlu atau pencocokan token alfanumerik terbersih:
     ```sql
     REGEXP_REPLACE(LOWER(COALESCE(c.account_name, '')), '[^a-z0-9]', '', 'g') = $cleanBrandToken
     OR REGEXP_REPLACE(LOWER(COALESCE(bp.brand_name, '')), '[^a-z0-9]', '', 'g') = $cleanBrandToken
     OR REGEXP_REPLACE(LOWER(COALESCE(a.display_name, '')), '[^a-z0-9]', '', 'g') = $cleanBrandToken
     OR LOWER(TRIM(COALESCE(c.brand_profile_id, ''))) = LOWER(TRIM($rawBrand))
     OR LOWER(TRIM(COALESCE(pc.brand_profile_id, ''))) = LOWER(TRIM($rawBrand))
     ```
     *(Dan fallback `a.display_name ILIKE` hanya bila panjang token >= 4 untuk menghindari tabrakan nama pendek; atau manfaatkan `resolveAccountBrand` / token cleanup yang selaras dengan [lib/analytics-brand-mapper.js](../../lib/analytics-brand-mapper.js#L10-L14)).*
3. Selaraskan definisi `metricsQuery`:
   - `scheduled_count`: hitung seluruh status antrean non-retry (`j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying')`) agar **Terjadwal + Menunggu Retry** selalu konsisten dengan isi tab **Antrean**.
   - `published_today_count`: hitung dalam zona waktu **WIB** (`j.status = 'published' AND (j.published_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date`).

### 3.2. Frontend: Sinkronisasi Brand Selector & Label Dinamis Card ([app/content-flow/PublishingScheduler.js](../../app/content-flow/PublishingScheduler.js) & [app/content-flow/page.js](../../app/content-flow/page.js))
1. **Sinkronkan nilai `controlledBrandProfileId` dengan `allBrandOptions`:**
   - Saat `controlledBrandProfileId` berubah, cocokan secara normalisasi token (`replace(/[^a-z0-9]/gi, '').toLowerCase()`) terhadap opsi `allBrandOptions` agar `<select value={filterBrandProfile}>` selalu menampilkan brand aktif yang benar (dan jika belum ada di opsi, tambahkan sementara ke opsi agar dropdown tidak fallback ke `"Semua Brand Profile"`).
2. **Sinkronisasi dua arah (`onBrandChange`):**
   - Tambahkan prop opsional `onBrandChange` pada `PublishingScheduler`, dan teruskan `handleSelectBrandTab` dari `app/content-flow/page.js`. Saat dropdown brand diubah di dalam `PublishingScheduler`, tab brand di atas dan URL `?account=...` ikut ter-update.
3. **Perjelas sublabel card saat filter brand/platform aktif:**
   - Pada 4 card metrik di `PublishingScheduler.js`, tampilkan konteks filter aktif bila bukan `'all'` (mis. `Antrean aktif · @DapurBotani` atau `WIB · Semua platform` / `WIB · tiktok`) agar operator langsung tahu angka tersebut ter-filter ke brand/platform yang dipilih.
   - *Tidak ada perubahan layout besar atau warna baru* — tetap 100% memakai semantic CSS design tokens yang sudah ada (`var(--surface)`, `var(--text-muted)`, `var(--link)`, dst.).

---

## 4. Rencana Verifikasi

1. **Unit / Integration Test (`PG_SEARCH_PATH=dev`):**
   - Tambahkan skenario test baru di [tests/publishing-repository-query.test.js](../../tests/publishing-repository-query.test.js) (atau file test baru) dengan 2 brand berbeda (mis. `BrandAlpha` dan `BrandBeta`) + 1 job `scheduled`, 1 job `published` hari ini WIB, 1 job `retry_wait`, dan 1 job `failed`:
     - Memverifikasi `listPublishingJobs(tenantId, { view: 'queue', brand: 'all' })` mengembalikan metrik gabungan kedua brand.
     - Memverifikasi `listPublishingJobs(tenantId, { view: 'queue', brand: 'BrandAlpha' })` dan varian lowercase/tanpa spasi (`'brandalpha'`) hanya menghitung metrik milik `BrandAlpha` (bukan `BrandBeta`).
     - Memverifikasi `view: 'history'` dan `status: 'failed'` tetap mengembalikan metrik lengkap milik `BrandAlpha` pada 4 card.
     - Memverifikasi `platform: 'tiktok'` menyaring metrik ke platform tersebut.
2. **Build Lokal:**
   - Jalankan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build` untuk memastikan tidak ada regresi kompilasi/Next.js.
3. **Uji Manual di Staging/Dev (`/content-flow?view=publishing`):**
   - Pilih tab brand A → angka card **Terjadwal**, **Published Hari Ini**, **Menunggu Retry**, **Perlu Tindakan**, dan tab **Antrean (N)** hanya menampilkan milik brand A.
   - Pindah ke brand B atau ganti lewat dropdown → angka langsung berubah sesuai brand B, dan tab/URL ikut sinkron.
   - Kembali ke **Semua Akun / Semua Brand Profile** → angka kembali ke total tenant.
