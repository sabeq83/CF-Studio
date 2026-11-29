# Rencana Implementasi: Dashboard Statistik Produksi (`/dashboard`) & Perbaikan Timezone WIB (`GMT+7`)

**Branch:** `fitur/dashboard-production-stats-wib`  
**Basis Usulan:** [USULAN_HALAMAN_STATISTIK_PRODUKSI_DAN_FIX_TZ_WIB.md](catatan-kerja/usulan/USULAN_HALAMAN_STATISTIK_PRODUKSI_DAN_FIX_TZ_WIB.md)

## Keputusan Desain yang Disetujui Pengguna
1. **Pengganti `/dashboard`**: Statistik Produksi menggantikan halaman [app/dashboard/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/dashboard/page.js) secara langsung (tidak menambah menu baru di sidebar; `cf_get_studio_stats` MCP tetap dilayani oleh `/api/v2/dashboard/stats` untuk kompatibilitas mundur).
2. **Tanpa Kartu Biaya Token**: Ringkasan biaya token (`ai_token_usage_ledger`) tidak ditampilkan di `/dashboard` dan tetap dipusatkan di `/reports`.
3. **Konsistensi Tanggal WIB Menyeluruh**: Perbaikan timezone ke WIB (`Asia/Jakarta`, `GMT+7`) diterapkan pada Pillar Campaign, Multiplier Labs, serta diseragamkan sekalian ke Recipe Labs (`RecipeLabsConfigurationForm.js`) dan RE Campaign (`ReCampaignConfigurationForm.js`).
4. **Cakupan Dashboard, Penamaan Engine & Penyamaran Mesin Render**: Statistik Produksi di `/dashboard` mencakup seluruh jalur produksi (**Pillar**, **Multiplier**, **Auto Pipeline**, **RE Campaign**, **Recipe Labs**). Label tampilan engine disederhanakan menjadi **`Pillar`** (bukan `Pillar / OPC`) dan **`Multiplier`** (bukan `Multiplier Labs`). Seluruh label/teks UI tidak menampilkan nama `G-Labs` secara eksplisit (disamarkan menjadi **Mesin Render Visual** / **Render Engine**).

---

## Execution Task List

- [x] **Tahap 1 — Mockup HTML Interaktif (`public/mockup_dashboard_production_stats.html`)**: Buat mockup standalone (Light/Dark Mode, Semantic CSS Tokens dari `app/theme.css`, responsif desktop/tablet/mobile, simulasi state Normal/Empty/Loading/Error, filter WIB, grafik tren harian semua engine, matriks brand & engine dengan label `Pillar` dan `Multiplier`, diagnosa bottleneck dengan nama mesin render disamarkan + aksi cepat, serta preview perbandingan perbaikan timestamp WIB di Pillar & Multiplier) dan sajikan di `http://127.0.0.1:4199/mockup_dashboard_production_stats.html` untuk review pengguna sebelum mengedit backend atau React/Next.js.
- [x] **Tahap 2 — Perbaikan Timezone Backend & Helper WIB (`lib/db-pg.js`, `lib/date-wib.js`, `lib/re-multiplier-worker.js`)**: Tambahkan parser OID `1114` (`TIMESTAMP WITHOUT TIME ZONE`) di `lib/db-pg.js` agar string naive PostgreSQL (`Etc/UTC`) dibaca sebagai UTC (bukan timezone OS `Asia/Jakarta`), buat helper bersama `lib/date-wib.js` (`parseDbTimestampUtc`, `formatWibDateTime`, `formatWibTime`, `getWibDateKey`), dan tambahkan unit test `tests/date-wib-timezone.test.js`.
- [x] **Tahap 3 — Pembaruan Tampilan Tanggal WIB di UI Campaign (`app/pillar-campaigns/page.js`, `app/pillar-campaigns/[id]/page.js`, `app/multiplier-lab/[id]/page.js`, `app/components/campaign-forms/MultiplierConfigurationForm.js`, `RecipeLabsConfigurationForm.js`, `ReCampaignConfigurationForm.js`)**: Ganti seluruh `.toLocaleString('id-ID')` / `.toLocaleTimeString('id-ID')` di halaman daftar & detail kampanye menjadi helper WIB (`Asia/Jakarta` + label `WIB`).
- [x] **Tahap 4 — Backend Statistik Produksi (`lib/production-stats.js`, `app/api/v2/dashboard/production-stats/route.js`)**: Bangun agregasi PostgreSQL terisolasi tenant + RBAC brand untuk seluruh engine (`pillar_campaign_items`, `re_multiplier_tasks`, `auto_pipeline_jobs`, `re_campaign_items`, `recipe_items`, `glabs_tasks` yang dilabeli netral sebagai Mesin Render Visual, `content_flow_items`, `publishing_jobs`) berbasis hari WIB (`00:00–23:59`), lengkap dengan endpoint export CSV dan unit test `tests/production-stats.test.js`.
- [x] **Tahap 5 — Implementasi UI `/dashboard` (`app/dashboard/page.js`)**: Ganti halaman Dashboard lama dengan antarmuka Statistik Produksi terpadu semua engine sesuai mockup yang disetujui (label `Pillar` dan `Multiplier`, tanpa menyebut nama `G-Labs`, 100% semantic tokens, Light/Dark mode, mobile-ready, empty/loading/error state).
- [x] **Tahap 6 — Verifikasi, Build & Deploy Dev (`5020`)**: Jalankan unit test (`PG_SEARCH_PATH=dev`), `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`, perbarui kartu menu [dashboard.md](file:///Users/sabeqmmursyid/_cfstudio/sot/menus/kartu/dashboard.md), push branch `fitur/dashboard-production-stats-wib`, dan deploy ke server Dev (`5020`).

---

## Ringkasan Perubahan (Before & After)

### 1. `lib/db-pg.js` (Parser OID `1114` `TIMESTAMP WITHOUT TIME ZONE` sebagai UTC)

**Code Sebelum (Current/Before):**
```js
// Parse tipe PostgreSQL DATE (OID: 1082) sebagai raw string 'YYYY-MM-DD'
// Mencegah pergeseran hari akibat konversi UTC vs Local Timezone
types.setTypeParser(1082, (val) => val);
```

**Code Sesudah (Proposed/After):**
```js
// Parse tipe PostgreSQL DATE (OID: 1082) sebagai raw string 'YYYY-MM-DD'
// Mencegah pergeseran hari akibat konversi UTC vs Local Timezone
types.setTypeParser(1082, (val) => val);

// PostgreSQL server memakai TimeZone = Etc/UTC, sehingga kolom TIMESTAMP WITHOUT TIME ZONE (OID: 1114)
// menyimpan jam UTC tanpa offset. Paksa parsing sebagai UTC agar node-postgres tidak menganggapnya
// sebagai waktu lokal proses Node.js (TZ=Asia/Jakarta) dan menggesernya mundur -7 jam.
types.setTypeParser(1114, (val) => parsePgTimestampAsUtc(val));
```

---

### 2. `lib/date-wib.js` (File Baru — Helper Parsing & Format Tanggal WIB)

**Code Sebelum (Current/Before):**
```js
// Belum ada helper bersama; setiap halaman memanggil langsung:
new Date(c.created_at).toLocaleString('id-ID')
```

**Code Sesudah (Proposed/After):**
```js
export const WIB_TIME_ZONE = 'Asia/Jakarta';

export function parseTimestampSafe(value) { ... }
export function formatWibDateTime(value, { includeSeconds = true, includeSuffix = true } = {}) { ... }
export function formatWibTime(value, { includeSeconds = true, includeSuffix = true } = {}) { ... }
export function getWibDateString(dateObj = new Date()) { ... }
```

---

### 3. `app/pillar-campaigns/page.js`, `app/pillar-campaigns/[id]/page.js`, `app/multiplier-lab/[id]/page.js`, `MultiplierConfigurationForm.js`, `RecipeLabsConfigurationForm.js`, `ReCampaignConfigurationForm.js`

**Code Sebelum (Current/Before):**
```jsx
// app/pillar-campaigns/page.js:2741
{new Date(c.created_at).toLocaleString('id-ID')}
// app/pillar-campaigns/page.js:2522
{schedulerDetail.last_tick_at ? new Date(schedulerDetail.last_tick_at).toLocaleTimeString('id-ID') : 'belum ada'}
// app/pillar-campaigns/[id]/page.js:3766 & 3956
{new Date(campaign.created_at).toLocaleString('id-ID')}
{new Date(item.created_at).toLocaleString('id-ID')}
// app/multiplier-lab/[id]/page.js:793
{firstTask?.created_at ? new Date(firstTask.created_at).toLocaleString('id-ID') : '-'}
// app/components/campaign-forms/MultiplierConfigurationForm.js:3315
{new Date(c.created_at).toLocaleString('id-ID')}
// app/components/campaign-forms/RecipeLabsConfigurationForm.js:2710
{new Date(c.created_at).toLocaleString('id-ID')}
// app/components/campaign-forms/ReCampaignConfigurationForm.js:2378
{new Date(c.created_at).toLocaleString('id-ID')}
```

**Code Sesudah (Proposed/After):**
```jsx
import { formatWibDateTime, formatWibTime } from '@/lib/date-wib';

// Seluruh titik tampilan tanggal/waktu memakai helper WIB konsisten:
{formatWibDateTime(c.created_at)}
{schedulerDetail.last_tick_at ? formatWibTime(schedulerDetail.last_tick_at) : 'belum ada'}
{formatWibDateTime(campaign.created_at)}
{formatWibDateTime(item.created_at)}
{firstTask?.created_at ? formatWibDateTime(firstTask.created_at) : '-'}
```

---

### 4. `lib/production-stats.js` & `app/api/v2/dashboard/production-stats/route.js` (File Baru)

**Code Sebelum (Current/Before):**
```js
// Sebelumnya /dashboard hanya memanggil:
// GET /api/stats -> getStats() (angka total statis tanpa filter tanggal/engine)
// GET /api/v2/dashboard/stats -> stok & published count per brand dari content_flow_items
```

**Code Sesudah (Proposed/After):**
```js
// app/api/v2/dashboard/production-stats/route.js
// GET /api/v2/dashboard/production-stats?range=30d&brand=all&engine=all&format=json|csv
// Dilindungi withTenantContext(user), memfilter tenant_id dan RBAC user.assignedBrandNames.
// Cakupan engine: Pillar, Multiplier, Auto Pipeline, RE Campaign, Recipe Labs,
// plus kesehatan Mesin Render Visual (glabs_tasks) dan handoff/tayang (content_flow_items, publishing_jobs).
// Mengembalikan: { kpis, dailyTrend, brandMatrix, engineBreakdown, bottlenecks, attentionItems, renderHealth }
// Catatan: /api/v2/dashboard/stats tetap dipertahankan untuk MCP cf_get_studio_stats.
```

---

### 5. `app/dashboard/page.js` (Penggantian Halaman Dashboard Lama)

**Code Sebelum (Current/Before):**
```jsx
// app/dashboard/page.js (434 baris)
// Menampilkan 4 kartu statis (contentReadyCount, activeCampaignCount, productCount, platformStats),
// tabel 5 item terbaru content_flow_items, serta 2 kolom brand stock & platform progress.
```

**Code Sesudah (Proposed/After):**
```jsx
// app/dashboard/page.js
// Halaman Statistik Produksi Terpadu berbasis /api/v2/dashboard/production-stats:
// - Filter Bar WIB (Rentang Waktu, Brand, Engine: Pillar / Multiplier / Auto Pipeline / Recipe Labs / RE Campaign, Refresh, Export CSV)
// - 5 Kartu KPI Produksi (Selesai & Rasio Sukses, Total Dimulai, Proses/Review, Gagal & Macet >=60m, Durasi & Sync ContentFlow)
// - Grafik Tren Harian WIB (toggle Per Status vs Per Engine)
// - Diagnosa Bottleneck (failed_stage Multiplier, tahap gagal Pillar, Throughput Mesin Render Visual tanpa menyebut G-Labs)
// - Matriks Per Brand & Perbandingan Per Engine (label "Pillar" dan "Multiplier")
// - Tabel Item Perlu Tindakan (Gagal, Macet >=60m, Waiting Approval) dengan tautan langsung
```
