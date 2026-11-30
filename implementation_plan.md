# Rencana Perbaikan & Redesign Content Flow Analytics (`/content-flow?view=analytics`)

**Target Branch:** `fitur/content-flow-analytics-v2` (dibuat dari `main` terbaru)  
**Dokumen Terkait:** [content-flow.md](sot/menus/kartu/content-flow.md)  
**Mode Antislop:** `during` (aturan diterapkan sejak perencanaan, mockup, hingga implementasi kode)

---

## 1. Hasil Audit & Jawaban Atas Pertanyaan Pengguna

### A. Kenapa Filter Brand Tidak Berfungsi Baik dengan Rentang Waktu Custom Tanggal?
Ditemukan **3 penyebab** di frontend dan backend:
1. **Putus Sinkronisasi Brand Tab Atas vs Dropdown Filter (`app/content-flow/page.js` & `ContentFlowAnalytics.js`)**:
   - Mengklik tab brand di header `app/content-flow/page.js` (`router.push('/content-flow?account=...')`) membuang parameter `&view=analytics`.
   - Mengubah dropdown `Brand Account` di dalam `ContentFlowAnalytics.js` (`handleBrandFilterChange`) hanya mengubah `draftFilters` tanpa memicu fetch dan tanpa menyelaraskan tab brand di atas, sehingga saat berpindah ke `Custom Range` dan mengganti brand/tanggal, tampilan lama masih bertahan sebelum klik **Terapkan Filter** (atau tertimpa ulang saat `accountQuery` berubah).
2. **Default `dateDimension = 'production'` + Pergeseran Timezone `production_date`**:
   - Ketika pengguna memilih rentang tanggal custom (mis. `2026-11-30` s/d `2026-11-30`) untuk melihat postingan hari tersebut, kueri masih menyaring `COALESCE(production_date, created_at)` (kapan video diproduksi, bukan kapan dipublish).
   - Selain itu, `produced_at` di `lib/contentflow-reporting.js` dibandingkan langsung tanpa `AT TIME ZONE 'Asia/Jakarta'`, dan `timelineSql` selalu mengelompokkan grafik berdasarkan `produced_at::timestamp` meskipun user memilih `Dimensi Tanggal = publish`.
3. **Kolom Platform Tidak Menyaring Tanggal Saat `dateDimension = 'production'`**:
   - Saat dimensi masih `production`, angka di kolom platform menghitung semua status `Published` sepanjang masa untuk aset produksi rentang itu, bukan jumlah post yang benar-benar publish pada tanggal custom yang dipilih.

### B. Kenapa Tabel Platform Tidak Semuanya Terisi & Apakah Menggambarkan yang Sebenarnya?
Berdasarkan pengecekan langsung di database `staging` untuk `momais_story` (`default_tenant`) pada `2026-11-30`:
- **Yang memang kondisi nyata:** `momais_story` saat ini memang baru mem-publish di **TikTok** dan **Facebook**; untuk **Instagram** dan **YouTube** memang masih `0` (masih `Not Published` / `Scheduled`).
- **Yang TIDAK akurat / tersembunyi akibat bug kode saat ini:**
  1. **Filter wajib `nextcloud_url IS NOT NULL AND nextcloud_url <> ''`** di `lib/contentflow-reporting.js` membuang banyak data (pada `momais_story`: hanya **22 dari 47** baris `content_flow_items` yang dihitung; `25` baris hilang; pada `nutribake`: `395` dari `1.014` baris hilang).
  2. **Ada post publish di `publishing_jobs` yang gagal sinkron ke `content_flow_items`**: Pada `momais_story`, `publishing_jobs` mencatat **3 TikTok `published`** + **2 Facebook `published`**, sedangkan `content_flow_items` hanya mencatat **2 TikTok `Published`** + **2 Facebook `Published`**. Penyebabnya: `syncContentFlowSummary` di `lib/publishing-worker.js` hanya mencocokkan `WHERE video_id = $4`, sehingga job dengan `content_id = 'opc_2509'` (`content_flow_items.id`, bukan `video_id`) terlewat dan status TikTok-nya tetap `Not Published`.
  3. **Platform `Threads` dan `LinkedIn` tidak dihitung dan tidak ditampilkan** sama sekali di `lib/contentflow-reporting.js` maupun tabel UI, padahal kolom `threads_status`/`threads_publish_date` dan `linkedin_status`/`linkedin_publish_date` serta job di `publishing_jobs` sudah ada.
  4. **`publishing_jobs.published_at` bernilai `NULL`** pada beberapa job Repliz yang sudah `published` (waktu tayang/selesai tercatat di `COALESCE(published_at, verified_at, scheduled_at, updated_at)`).

---

## 2. Desain Perbaikan (Coding Ulang Fokus pada Total Post Published per Hari × Brand × Platform)

1. **Tambahkan Filter `today` ("Hari Ini") dan `yesterday` ("Kemarin")** berbasis WIB (`Asia/Jakarta`) di backend (`REPORTING_RANGES`) dan UI (quick-pills + dropdown).
2. **Jadikan `date_dimension = 'publish'` sebagai default utama** (tetap bisa switch ke `'production'`), karena tujuan utama halaman ini adalah mengetahui *berapa total post yang sudah publish pada hari tertentu, brand tertentu, di platform tertentu*.
3. **Sumber Kebenaran Publikasi Terpadu (Accurate Count)**:
   - Untuk hitungan **Total Post Published per Platform × Tanggal × Brand**, gunakan gabungan terdeduplikasi antara:
     - `publishing_jobs` (`status = 'published'`, tanggal WIB dari `COALESCE(published_at, verified_at, scheduled_at, updated_at) AT TIME ZONE 'Asia/Jakarta'`), dipetakan ke brand via `content_flow_items` (`video_id = content_id OR id = content_id`) atau fallback `publishing_accounts.display_name`.
     - Ditambah fallback dari `content_flow_items` (`*_status = 'Published'`) untuk item yang di-publish manual di luar `publishing_jobs`, **tanpa** membuang aset yang belum punya `nextcloud_url`.
   - Perbaiki `syncContentFlowSummary` di `lib/publishing-worker.js` agar mencocokkan `(video_id = $4 OR id = $4)`.
   - Tampilkan status kesiapan platform per brand (apakah akun platform terdaftar di `publishing_accounts` atau memang belum terhubung / belum ada publish `0`).
4. **Struktur UI Baru (Minimalis, Jelas, Bebas Slop, 100% Semantic CSS Tokens)**:
   - **Unified Filter Bar** (sinkron dengan URL `&account=...&view=analytics` dan tab brand atas): dropdown **Rentang Waktu** (`Hari Ini`, `Kemarin`, `7 Hari`, `30 Hari`, `Bulan Ini`, `Bulan Lalu`, `Semua`, `Custom Tanggal`) + input kalender `Dari Tanggal`–`Sampai Tanggal` otomatis muncul saat `Custom`, Brand Account, Platform (filter fokus opsional: Semua / TikTok / Facebook / Instagram / YouTube / Threads / LinkedIn), dan Dimensi Tanggal (`Tanggal Publish` default vs `Tanggal Produksi`).
   - **Ringkasan Utama (Hero Answer + Kartu Platform)**: langsung menampilkan total post published untuk kombinasi filter aktif + breakdown 6 platform (angka besar monospaced, persentase/kontribusi, indikator status akun terhubung vs `0` post).
   - **Tabel Matriks Harian (`Tanggal WIB × Platform`)**: memperlihatkan jumlah post ter-publish per hari untuk setiap platform (`Tanggal | Total Post | TikTok | Facebook | Instagram | YouTube | Threads | LinkedIn`) — klik baris/sel tanggal langsung menampilkan daftar detail konten yang publish pada hari/platform tersebut.
   - **Tabel Ringkasan per Brand (`Brand × Platform`)** & **Tabel Produk** (disederhanakan agar fokus ke performa distribusi publish).
   - **Modal/Drawer Daftar Post Ter-publish**: menampilkan `video_id`, judul/hook, produk, platform, jam tayang WIB, status, dan tautan permalink.

---

## 3. Execution Task List

- [x] **Tahap 0 — Persiapan Branch**: Buat branch `fitur/content-flow-analytics-v2` dari `main` terbaru.
- [x] **Tahap 1 — Mockup HTML Interaktif (`public/mockup_content_flow_analytics_v2.html`)**: Buat mockup mandiri (100% semantic CSS tokens Light/Dark Mode, responsif mobile/tablet/desktop sesuai `antislop-ui`, `antislop-layoutmobile`, `antislop-human`) dengan simulasi filter `Hari Ini`, `Kemarin`, `Custom Range`, Brand (`momais_story`, `nutribake`, `Semua Brand`), Platform, Matriks Harian (`Tanggal × Platform`), Ringkasan Brand, dan Drawer Detail Post; tayangkan lewat `npm run mockup:serve` (`http://127.0.0.1:4199/mockup_content_flow_analytics_v2.html`) untuk persetujuan pengguna **sebelum** mengedit backend dan React/Next.js.
- [x] **Tahap 2 — Perbaikan Backend & Worker Sync (`lib/contentflow-reporting.js`, `app/api/content-flow/reporting/route.js`, `lib/publishing-worker.js`)**: Tambah `today`/`yesterday`, perbaiki agregasi publish WIB terdeduplikasi (`publishing_jobs` + `content_flow_items`, 6 platform, tanpa drop `nextcloud_url` kosong), tambah `daily_matrix` & `published_posts_detail` (untuk modal drill-down), perbaiki `timeline` mode `publish`, serta perbaiki matcher `syncContentFlowSummary`.
- [x] **Tahap 3 — Coding Ulang UI & Sinkronisasi Tab (`app/content-flow/ContentFlowAnalytics.js`, `app/content-flow/page.js`)**: Terapkan UI baru sesuai mockup yang disetujui, sinkronkan state brand antara tab atas `page.js` dan filter `ContentFlowAnalytics.js` sambil mempertahankan `&view=analytics`, plus export CSV matriks harian & brand.
- [x] **Tahap 4 — Verifikasi, Dokumentasi & Deploy Dev (`5020`)**: Perbarui dan jalankan unit test `tests/contentflow-reporting.test.js` (`PG_SEARCH_PATH=dev`), verifikasi `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`, perbarui kartu [content-flow.md](sot/menus/kartu/content-flow.md), push branch `fitur/content-flow-analytics-v2`, dan deploy ke Dev (`5020`) untuk uji manual pengguna.

---

## 4. Potongan Kode Sebelum & Sesudah (Before & After)

### 4.1 `lib/contentflow-reporting.js`

**Code Sebelum (Current/Before)** (baris 4–68 & 161–180):
```js
export const REPORTING_DATE_DIMENSIONS = new Set(['production', 'publish']);
export const REPORTING_PIPELINE_STATUSES = new Set(['all', 'Completed', 'In Production']);
export const REPORTING_RANGES = new Set(['7d', '30d', 'this_month', 'last_month', 'all', 'custom']);
...
  const dateDimension = params.date_dimension || params.dateDimension || 'production';
...
  if (!range) {
    if (rawDateFrom || rawDateTo) {
      range = 'custom';
    } else {
      range = '30d';
    }
  }
...
  if (range === '7d') {
    dateTo = todayStr;
    dateFrom = addDaysJakarta(todayStr, -6);
  } else if (range === '30d') {
    ...
  }
...
  const baseWhere = [
    'tenant_id = $1',
    "nextcloud_url IS NOT NULL AND nextcloud_url <> ''"
  ];
```

**Code Sesudah (Proposed/After):**
```js
export const REPORTING_DATE_DIMENSIONS = new Set(['publish', 'production']);
export const REPORTING_PIPELINE_STATUSES = new Set(['all', 'Completed', 'In Production']);
export const REPORTING_RANGES = new Set(['today', 'yesterday', '7d', '30d', 'this_month', 'last_month', 'all', 'custom']);
export const REPORTING_PLATFORMS = new Set(['all', 'tiktok', 'facebook', 'instagram', 'youtube', 'threads', 'linkedin']);
...
  const dateDimension = params.date_dimension || params.dateDimension || 'publish';
  const platformFilter = String(params.platform || 'all').toLowerCase();
...
  if (range === 'today') {
    dateFrom = todayStr;
    dateTo = todayStr;
  } else if (range === 'yesterday') {
    const yest = addDaysJakarta(todayStr, -1);
    dateFrom = yest;
    dateTo = yest;
  } else if (range === '7d') {
    dateTo = todayStr;
    dateFrom = addDaysJakarta(todayStr, -6);
  }
...
  // Hapus filter wajib nextcloud_url agar seluruh aset & publish tercatat akurat.
  // Gabungkan event publish dari publishing_jobs (status='published') + fallback content_flow_items (*_status='Published'),
  // terdeduplikasi per (video_id/content_id, platform) dengan timestamp WIB (Asia/Jakarta),
  // serta kembalikan: summary, platforms (6 platform), connected_platforms_by_brand, daily_matrix, brands, products, published_posts.
```

---

### 4.2 `app/api/content-flow/reporting/route.js`

**Code Sebelum (Current/Before)** (baris 7–35):
```js
    const { searchParams } = new URL(request.url);
    const filters = parseAndValidateReportingFilters(searchParams);
    ...
    const result = await getContentFlowReporting({ ...filters, allowedAccounts });
    return NextResponse.json({ success: true, filters, ...result });
```

**Code Sesudah (Proposed/After):**
```js
    const { searchParams } = new URL(request.url);
    const filters = parseAndValidateReportingFilters(searchParams);
    // Mendukung parameter baru: range=today|yesterday|..., platform=all|tiktok|facebook|instagram|youtube|threads|linkedin,
    // serta default date_dimension=publish (tetap backward-compatible jika klien mengirim date_dimension=production).
    ...
    const result = await getContentFlowReporting({ ...filters, allowedAccounts });
    return NextResponse.json({ success: true, filters, ...result });
```

---

### 4.3 `lib/publishing-worker.js`

**Code Sebelum (Current/Before)** (baris 222–231):
```js
    await pgQuery(`
      UPDATE content_flow_items
      SET
        ${cols.status} = $1,
        ${cols.date} = CASE WHEN $1 = 'Published' THEN $2 ELSE ${cols.date} END,
        ${cols.permalink} = COALESCE($3, ${cols.permalink}),
        updated_at = CURRENT_TIMESTAMP
      WHERE video_id = $4 AND tenant_id = $5
    `, [statusText, nowIso, permalink, content_id, tenant_id]);
```

**Code Sesudah (Proposed/After):**
```js
    await pgQuery(`
      UPDATE content_flow_items
      SET
        ${cols.status} = $1,
        ${cols.date} = CASE WHEN $1 = 'Published' THEN $2 ELSE ${cols.date} END,
        ${cols.permalink} = COALESCE($3, ${cols.permalink}),
        updated_at = CURRENT_TIMESTAMP
      WHERE (video_id = $4 OR id = $4) AND tenant_id = $5
    `, [statusText, nowIso, permalink, content_id, tenant_id]);
```

---

### 4.4 `app/content-flow/page.js`

**Code Sebelum (Current/Before)** (baris 1168–1204):
```jsx
              <button
                className={`contentflow-brand-tab ${accountFilter === 'all' ? 'contentflow-brand-tab-active' : ''}`}
                onClick={() => {
                  setAccountFilter('all');
                  router.push('/content-flow?account=all');
                }}
              >
...
                      onClick={() => {
                        setAccountFilter(acc);
                        router.push(`/content-flow?account=${encodeURIComponent(acc)}`);
                      }}
```

**Code Sesudah (Proposed/After):**
```jsx
              <button
                className={`contentflow-brand-tab ${accountFilter === 'all' ? 'contentflow-brand-tab-active' : ''}`}
                onClick={() => handleSelectBrandTab('all')}
              >
...
                      onClick={() => handleSelectBrandTab(acc)}
// Di mana handleSelectBrandTab(acc) mempertahankan searchParams aktif (termasuk view=analytics)
// dan ContentFlowAnalytics juga menerima callback onAccountChange untuk menyinkronkan URL + tab atas saat dropdown Brand diubah.
```

---

### 4.5 `app/content-flow/ContentFlowAnalytics.js`

**Code Sebelum (Current/Before)** (baris 63–141 & 409–416):
```jsx
export default function ContentFlowAnalytics({ accountQuery = 'all' }) {
  const [draftFilters, setDraftFilters] = useState({
    range: '30d',
    dateDimension: 'production',
    dateFrom: get30DaysAgoString(),
    dateTo: getTodayString(),
    account: accountQuery,
    product: 'all',
    pipelineStatus: 'all'
  });
...
  useEffect(() => {
    if (accountQuery && accountQuery !== draftFilters.account) {
      setDraftFilters(prev => ({ ...prev, account: accountQuery, product: 'all' }));
      setActiveFilters(prev => ({ ...prev, account: accountQuery, product: 'all' }));
    }
  }, [accountQuery]);
...
  const handleBrandFilterChange = (newBrand) => {
    setDraftFilters(prev => ({ ...prev, account: newBrand, product: 'all' }));
  };
...
              <option value="7d">7 Hari Terakhir</option>
              <option value="30d">30 Hari Terakhir</option>
              <option value="this_month">Bulan Ini</option>
              <option value="last_month">Bulan Lalu</option>
              <option value="all">Semua Data (Global)</option>
              <option value="custom">Custom Range</option>
```

**Code Sesudah (Proposed/After):**
```jsx
export default function ContentFlowAnalytics({ accountQuery = 'all', onAccountChange }) {
  // Default ke 'today' + dateDimension 'publish' (atau preset cepat Hari Ini / Kemarin / 7d / 30d / Bulan Ini / Custom)
  // Auto-apply saat memilih preset waktu, brand, platform, maupun dimensi tanggal;
  // saat range === 'custom', validasi tanggal langsung di UI dan terapkan secara konsisten bersama brand aktif.
  // Tampilan difokuskan ulang menjadi:
  // 1) Filter Bar + Quick Range Pills (Hari Ini, Kemarin, 7 Hari, 30 Hari, Bulan Ini, Bulan Lalu, Semua, Custom)
  // 2) Hero Summary & 6 Platform Cards (TikTok, Facebook, Instagram, YouTube, Threads, LinkedIn) dengan status koneksi akun
  // 3) Matriks Harian Published (Tanggal WIB × Platform) + klik baris/sel untuk daftar post detail
  // 4) Ringkasan per Brand & Produk + Export CSV
```
