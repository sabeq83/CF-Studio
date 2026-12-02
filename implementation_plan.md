# Implementation Plan: Perbaikan UI & Filter Halaman CF Scheduling (`/content-flow?view=publishing`) — v2 (Gaya CF Publishing)

Branch: `fitur/cf-scheduling-filter-ui`  
Referensi Usulan & Mockup Disetujui:
- [USULAN_PERBAIKAN_UI_CF_SCHEDULING_PUBLISHING.md](catatan-kerja/usulan/USULAN_PERBAIKAN_UI_CF_SCHEDULING_PUBLISHING.md)
- [public/mockup_cf_scheduling.html](public/mockup_cf_scheduling.html)

---

## Execution Task List

- [x] **Tahap 1: Mockup HTML v2 & Persetujuan Pengguna** (`public/mockup_cf_scheduling.html` gaya `ContentFlowAnalytics` disetujui)
- [x] **Tahap 2: Agregasi Platform, Brand, & Produk di Repository & API** (`lib/publishing-repository.js` & `app/api/v2/publishing/jobs/route.js`)
- [x] **Tahap 3: Pembaruan UI & CSS Module `PublishingScheduler` Gaya `CF Publishing`** (`app/content-flow/PublishingScheduler.module.css` & `app/content-flow/PublishingScheduler.js`)
- [x] **Tahap 4: Penambahan Unit Test Agregasi & Verifikasi Build Lokal** (`tests/publishing-repository-query.test.js`, unit tests, `PG_SEARCH_PATH=dev`)
- [x] **Tahap 5: Pembaruan Kartu Menu, Commit, Push, & Deploy ke Dev** (`sot/menus/kartu/content-flow.md`, `git push`, `npm run deploy:dev:atomic`)

### Bagian B: Arsipkan & Hapus Permanen Akun Sosial Media (`Status & Koneksi Akun`)

- [x] **Tahap B1: Mockup HTML Modal Akun & Persetujuan Pengguna** (`public/mockup_akun_publishing.html` disetujui)
- [x] **Tahap B2: Backend Proteksi Arsip, Hitung Dampak Cascade, & Endpoint** (`lib/publishing-repository.js`, `app/api/v2/publishing/accounts/route.js`, `app/api/v2/publishing/accounts/[id]/route.js`)
- [x] **Tahap B3: UI Modal Akun (Tombol Arsipkan/Pulihkan, Hapus Permanen, Dialog Dampak, & Semantic Tokens)** (`app/content-flow/PublishingScheduler.js`)
- [x] **Tahap B4: Unit Test Arsip/Dampak/Hapus Akun & Verifikasi JSX** (`tests/publishing-repository-query.test.js`)
- [x] **Tahap B5: Update Kartu Menu, Commit, Push, & Deploy Dev** (`sot/menus/kartu/content-flow.md`, `git push`, `npm run deploy:dev:atomic`)

#### Rancangan Perubahan Bagian B (Sebelum & Sesudah)

1. **`lib/publishing-repository.js`**:
   - **Sebelum**: `listPublishingAccounts(tenantId)` mengembalikan semua baris tanpa memfilter `archived`; `savePublishingAccount` menimpa `status` saat sinkronisasi; belum ada `getPublishingAccountImpact`.
   - **Sesudah**: `listPublishingAccounts(tenantId, { includeArchived = false })` mengecualikan `status = 'archived'` secara default; `savePublishingAccount` menjaga `status = 'archived'` saat sync (`CASE WHEN publishing_accounts.status = 'archived' THEN 'archived' ELSE $status END`); menambahkan `getPublishingAccountImpact(tenantId, accountId)` untuk menghitung `activeJobs`, `totalJobs`, `publishedJobs`, `dailyMetrics`, dan `postSnapshots`.
2. **`app/api/v2/publishing/accounts/route.js` & `[id]/route.js`**:
   - **Sebelum**: `GET /accounts` selalu mengembalikan semua status dan menandai akun Repliz hilang sebagai `disconnected`; `DELETE /accounts/[id]` langsung menghapus tanpa cek `activeJobs`.
   - **Sesudah**: `GET /accounts` mendukung `?includeArchived=1` dan melewatkan akun `archived` saat menandai `disconnected`; `GET /accounts/[id]?impact=1` mengembalikan `impact`; `PATCH /accounts/[id]` memvalidasi `status` termasuk `'archived'`; `DELETE /accounts/[id]` menolak dengan HTTP `409` jika `activeJobs > 0` kecuali `force=1`.
3. **`app/content-flow/PublishingScheduler.js`**:
   - **Sebelum**: Modal akun hanya punya `Periksa Status` dan `Reconnect`, memakai warna gelap hardcoded.
   - **Sesudah**: Memisahkan `accounts` (aktif) dan `allModalAccounts` (termasuk arsip), memakai token semantic `app/theme.css`, menambah checkbox `Tampilkan Akun Diarsipkan`, tombol `Arsipkan`/`Pulihkan`, tombol `Hapus Permanen`, serta dialog konfirmasi dampak data yang bisa ditutup dengan `Escape`.

---

## Rancangan Perubahan Kode (Sebelum & Sesudah)

### 1. `lib/publishing-repository.js`

Menambahkan dukungan parameter `date` (`YYYY-MM-DD` WIB, atau `all`), `status: 'scheduled_active'`, perluasan `search` ke `nama_produk` dan `title_snapshot`, pembatasan `limit` aman hingga `500` (untuk kebutuhan kalender bulanan), serta `publishedTotal` tanpa mengubah bentuk objek `metrics` agar backward-compatible dengan test existing.

**Code Sebelum (Current/Before):**
```js
export async function listPublishingJobs(tenantId = 'default_tenant', filters = {}) {
  const {
    view = 'all', // 'queue', 'calendar', 'history', 'all'
    status,
    platform,
    accountId,
    brand,
    contentId,
    startDate,
    endDate,
    search,
    limit = 50,
    offset = 0
  } = filters;
// ...
  if (search && search.trim()) {
    baseConditions.push(`(j.caption_snapshot ILIKE $${paramIdx} OR j.content_id ILIKE $${paramIdx} OR a.display_name ILIKE $${paramIdx})`);
    params.push(`%${search.trim()}%`);
    paramIdx++;
  }

  const baseWhereClause = baseConditions.join(' AND ');
  const baseParams = [...params];

  const listConditions = [...baseConditions];
  if (status && status !== 'all') {
    if (status === 'failed') {
      listConditions.push(`j.status IN ('failed', 'needs_review')`);
    } else {
      listConditions.push(`j.status = $${paramIdx++}`);
      params.push(status);
    }
  }
// ...
  const metricsQuery = `
    SELECT
      COUNT(*) FILTER (WHERE j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying')) AS scheduled_count,
      COUNT(*) FILTER (WHERE j.status = 'published' AND (j.published_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date) AS published_today_count,
      COUNT(*) FILTER (WHERE j.status = 'retry_wait') AS retry_wait_count,
      COUNT(*) FILTER (WHERE j.status IN ('failed', 'needs_review')) AS needs_action_count
    ${sharedFromJoins}
    WHERE ${baseWhereClause}
  `;
```

**Code Sesudah (Proposed/After):**
```js
export async function listPublishingJobs(tenantId = 'default_tenant', filters = {}) {
  const {
    view = 'all', // 'queue', 'calendar', 'history', 'all'
    status,
    platform,
    accountId,
    brand,
    contentId,
    date, // 'YYYY-MM-DD' (WIB) atau 'all'/kosong
    startDate,
    endDate,
    search,
    limit = 50,
    offset = 0
  } = filters;
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500);
  const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
  const normalizedDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : null;
  const scheduledWibDateExpr = `(j.scheduled_at AT TIME ZONE 'Asia/Jakarta')::date`;
  const publishedWibDateExpr = `(COALESCE(j.published_at, j.verified_at, j.updated_at, j.scheduled_at) AT TIME ZONE 'Asia/Jakarta')::date`;
// ...
  if (search && search.trim()) {
    baseConditions.push(`(
      j.caption_snapshot ILIKE $${paramIdx}
      OR j.content_id ILIKE $${paramIdx}
      OR a.display_name ILIKE $${paramIdx}
      OR COALESCE(j.title_snapshot, '') ILIKE $${paramIdx}
      OR COALESCE(c.nama_produk, '') ILIKE $${paramIdx}
      OR COALESCE(c.hook, '') ILIKE $${paramIdx}
      OR COALESCE(c.campaign_title, '') ILIKE $${paramIdx}
    )`);
    params.push(`%${search.trim()}%`);
    paramIdx++;
  }

  const baseWhereClause = baseConditions.join(' AND ');
  const baseParams = [...params];

  const listConditions = [...baseConditions];
  if (status && status !== 'all') {
    if (status === 'failed') {
      listConditions.push(`j.status IN ('failed', 'needs_review')`);
    } else if (status === 'scheduled_active') {
      listConditions.push(`j.status IN ('scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying')`);
    } else {
      listConditions.push(`j.status = $${paramIdx++}`);
      params.push(status);
    }
  }
  if (normalizedDate) {
    if (status === 'published') {
      listConditions.push(`${publishedWibDateExpr} = $${paramIdx++}::date`);
      params.push(normalizedDate);
    } else if (status && status !== 'all') {
      listConditions.push(`${scheduledWibDateExpr} = $${paramIdx++}::date`);
      params.push(normalizedDate);
    } else {
      listConditions.push(`(
        (j.status = 'published' AND ${publishedWibDateExpr} = $${paramIdx}::date)
        OR (j.status != 'published' AND ${scheduledWibDateExpr} = $${paramIdx}::date)
      )`);
      params.push(normalizedDate);
      paramIdx++;
    }
  }
// metricsQuery memakai normalizedDate bila tersedia, atau TODAY WIB untuk publishedToday + publishedTotal
```

---

### 2. `app/api/v2/publishing/jobs/route.js`

Meneruskan query parameter `date` ke `listPublishingJobs` dan mengembalikan `publishedTotal` di payload JSON.

**Code Sebelum (Current/Before):**
```js
    const startDate = searchParams.get('start_date') || searchParams.get('startDate') || '';
    const endDate = searchParams.get('end_date') || searchParams.get('endDate') || '';
    const search = searchParams.get('search') || searchParams.get('q') || '';
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const result = await listPublishingJobs(tenantId, {
      view, status, platform, accountId, brand, contentId, startDate, endDate, search, limit, offset
    });

    return NextResponse.json({
      success: true,
      data: result.items,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      metrics: result.metrics
    });
```

**Code Sesudah (Proposed/After):**
```js
    const date = searchParams.get('date') || '';
    const startDate = searchParams.get('start_date') || searchParams.get('startDate') || '';
    const endDate = searchParams.get('end_date') || searchParams.get('endDate') || '';
    const search = searchParams.get('search') || searchParams.get('q') || '';
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const result = await listPublishingJobs(tenantId, {
      view, status, platform, accountId, brand, contentId, date, startDate, endDate, search, limit, offset
    });

    return NextResponse.json({
      success: true,
      data: result.items,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      metrics: result.metrics,
      publishedTotal: result.publishedTotal
    });
```

---

### 3. `app/content-flow/PublishingScheduler.module.css` & `app/content-flow/PublishingScheduler.js`

Menerapkan desain dari mockup yang telah disetujui memakai semantic CSS tokens (`app/theme.css`), menjaga seluruh modal & kontrol operasional (`Pause Worker`, `Status & Koneksi Akun`, `Jadwalkan Konten`, `Reschedule`, `Approve`, `Cancel`, `Retry`, `Delete`, `Sync Meta`, `Detail Drawer`, `Bersihkan Gagal`) tetap bekerja penuh.

**Code Sebelum (Current/Before):**
```jsx
  const [activeTab, setActiveTab] = useState('queue'); // 'queue', 'calendar', 'history'
  const [metrics, setMetrics] = useState({ scheduled: 0, publishedToday: 0, retryWait: 0, needsAction: 0 });
  // Filters: tanpa datePreset/selectedDate, searchTerm tidak punya input di UI
  // 4 Card Metrics statis (Terjadwal, Published Hari Ini, Menunggu Retry, Perlu Tindakan)
  // Tabel 5 kolom: Konten | Tujuan | Jadwal / Waktu | Status | Aksi (tanpa Brand & Produk)
```

**Code Sesudah (Proposed/After):**
```jsx
  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'calendar'
  const [datePreset, setDatePreset] = useState('today'); // 'today' | 'tomorrow' | 'yesterday' | 'all' | 'custom'
  const [selectedDate, setSelectedDate] = useState(() => getWibDateOffset(0));
  const [metrics, setMetrics] = useState({ scheduled: 0, publishedToday: 0, retryWait: 0, needsAction: 0, publishedTotal: 0 });
  // Bar filter 1 baris: Waktu (WIB) dropdown ('Hari Ini', 'Besok', 'Kemarin', 'Semua Hari', 'Pilih Tanggal (Kalender)')
  //   + input date saat 'custom', Brand, Platform, Status, Cari (judul/ID/produk/akun), Reset
  // Strip Ringkasan Terikat Filter: Scope label + 4 tombol metrik interaktif (Terjadwal, Published, Failed, Menunggu Retry)
  // Tabel 5 kolom: Waktu (WIB) | Brand & Produk | Konten & Platform | Status (termasuk cuplikan error gagal) | Aksi
  // Kalender Bulanan: fetch 1 bulan penuh (WIB, limit 500) + ringkasan T/P/F per hari + klik tanggal lompat ke Daftar Jadwal hari tsb
```

---

### 4. `tests/publishing-repository-query.test.js` & `sot/menus/kartu/content-flow.md`

- Menambahkan test baru di `tests/publishing-repository-query.test.js` untuk memverifikasi:
  - filter `date` (WIB): `scheduled`/`failed`/`retry_wait` berdasarkan `scheduled_at` WIB, sedangkan `published` berdasarkan `published_at` WIB (termasuk kasus jadwal malam kemarin yang terbit setelah `00:00 WIB` hari ini).
  - filter `search` mencocokkan `c.nama_produk` dan `j.title_snapshot`.
  - filter `status: 'scheduled_active'` dan `publishedTotal`.
- Memperbarui butir perilaku CF Scheduling pada `sot/menus/kartu/content-flow.md`.
