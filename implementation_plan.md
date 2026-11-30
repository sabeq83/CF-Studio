# Implementation Plan: Perbaikan & Redesign CF Performance (`/performance`)

**Tanggal:** 30 November 2026  
**Target Branch Dev:** `fitur/content-flow-analytics-v2`  
**Usulan Acuan:** [USULAN_PERBAIKAN_CF_PERFORMANCE_TENANT_JADWAL_UI.md](catatan-kerja/usulan/USULAN_PERBAIKAN_CF_PERFORMANCE_TENANT_JADWAL_UI.md)  
**Mockup Disetujui:** [public/mockup_cf_performance_v2.html](public/mockup_cf_performance_v2.html)  

---

## Execution Task List

- [x] **Tahap 1 — Mockup HTML (`public/mockup_cf_performance_v2.html`)**: Mockup interaktif dengan 100% semantic tokens (`Light`/`Dark`), tenant switcher, modal Ambil Data tersaring brand, modal jadwal `00:30 WIB`, matriks Per Brand × Per Platform, dan tabel post telah disetujui pengguna.
- [x] **Tahap 2 — Shared Brand Mapper & Scoping Collector (`lib/analytics-brand-mapper.js`, `lib/metrics-collector.js`)**: Buat helper pemetaan presisi `publishing_accounts` ke `brand_profiles` milik tenant (tanpa substring match kosong/salah cocok) + helper query `getTenantScopedBrands`, lalu perbaiki `collectMetrics()` agar hanya menarik akun milik brand tenant aktif, menyelaraskan `insights_status`, dan memakai `COALESCE(published_at, updated_at, created_at)`.
- [x] **Tahap 3 — Multi-Tenant Staggered Scheduler (`lib/metrics-scheduler.js`, `lib/campaign-scheduler.js`)**: Pindahkan logic tick analitik ke modul terpisah dengan jadwal default `00:30 WIB` (jendela `00:30–02:00 WIB`), memproses seluruh tenant aktif secara bertahap (maksimal 1 tenant per tick, kunci harian per `tenantId`).
- [x] **Tahap 4 — Amankan & Lengkapi Endpoint `/api/v2/analytics/*` (`collect`, `schedule`, `health`, `accounts`, `posts`)**: Terapkan `withTenantContext()`, RBAC brand (`assignedBrandIds`/`assignedBrandNames`), filter `brandId` di level SQL sebelum `LIMIT/OFFSET`, agregasi `brandBreakdown` (Brand × Platform), matrix post counts, cooldown manual collect (HTTP 429), dan endpoint pengaturan jadwal `/api/v2/analytics/schedule`.
- [x] **Tahap 5 — Redesign Halaman `CF Performance` (`app/performance/page.js`, `app/performance/performance.module.css`)**: Coding ulang UI sesuai mockup yang disetujui menggunakan 100% semantic tokens, dropdown brand dinamis sesuai tenant, modal Ambil Data tersaring brand/tenant, strip & modal jadwal `00:30 WIB`, 4 KPI, tab **Per Brand** & **Per Platform**, tabel/kartu post + modal detail post, serta state Loading/Empty/Error.
- [x] **Tahap 6 — Unit Test, Kartu Menu, Build & Deploy Dev (`5020`)**: Buat unit test mapper & collector/scheduler scoping (`PG_SEARCH_PATH=dev`), jalankan build lokal (`DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`), perbarui `sot/menus/kartu/performance.md`, commit, push, dan deploy ke Dev (`5020`).

---

## Potongan Kode Sebelum & Sesudah (Before & After)

### 1. `lib/analytics-brand-mapper.js` (File Baru)
Memisahkan logic pencocokan brand agar tidak tersebar duplikat di `accounts/route.js` & `posts/route.js` dan dipakai juga oleh `collectMetrics()`.

**Code Sesudah (Proposed/After):**
```js
export function cleanBrandToken(value) { ... }
export function resolveAccountBrand(account, brands = []) { ... }
export async function getTenantScopedBrands(tenantId, user = null) { ... }
export async function getTenantMappedAccounts({ tenantId, brands, brandId = null, platform = null, accountId = null, onlyMapped = true }) { ... }
```

### 2. `lib/metrics-collector.js`

**Code Sebelum (Current/Before)** (baris 49–88 & 183–209):
```js
export async function collectMetrics({ tenantId = 'default_tenant', now = new Date(), dryRun = false, accountId = null } = {}) {
  ...
  let accSql = `
    SELECT id, tenant_id, platform, display_name, facebook_page_id, instagram_user_id,
           provider, provider_account_id, token_ciphertext, status
    FROM publishing_accounts
    WHERE tenant_id = $1 AND status = 'active'
  `;
  ...
  const accRes = await pgQuery(accSql, accParams);
  const accounts = accRes.rows;
  ...
  SET insights_status = 'ok', ... // dan 'unavailable' untuk FB tanpa Meta
  ...
  WHERE tenant_id = $1 AND account_id = $2 AND status = 'published' AND created_at >= $3
```

**Code Sesudah (Proposed/After):**
```js
export async function collectMetrics({
  tenantId = 'default_tenant',
  now = new Date(),
  dryRun = false,
  accountId = null,
  brandId = null,
  allowedAccountIds = null,
  allowedBrandsOnly = true
} = {}) {
  // Saring akun hanya milik brand_profiles pada tenantId (+ filter brandId / allowedAccountIds)
  // Catat summary.skippedUnmappedCount
  // insights_status = 'available' | 'permission_missing' | 'unavailable'
  // publishing_jobs filter memakai COALESCE(published_at, updated_at, created_at) >= $3
}
```

### 3. `lib/campaign-scheduler.js` & `lib/metrics-scheduler.js`

**Code Sebelum (Current/Before)** (`lib/campaign-scheduler.js` baris 1054–1079):
```js
  // --- CONTENT PERFORMANCE ANALYTICS COLLECTOR TICK ---
  const analyticsCollectorActive = (await getSetting('analytics_collector_active')) === 'true';
  ...
  const result = await collectMetrics({ tenantId: 'default_tenant', now: new Date() });
```

**Code Sesudah (Proposed/After):**
```js
  // --- CONTENT PERFORMANCE ANALYTICS COLLECTOR TICK ---
  try {
    const { tickAnalyticsCollector } = await import('./metrics-scheduler.js');
    await tickAnalyticsCollector();
  } catch (analyticsCollectorErr) {
    console.error('[Analytics Collector Error]:', analyticsCollectorErr.message);
  }
```

### 4. `app/api/v2/analytics/{collect,health,accounts,posts,schedule}/route.js`

**Code Sebelum (Current/Before):**
```js
function getTenantId(req) {
  const user = getCurrentUser(req);
  if (user && user.tenantId && user.tenantId !== '__none__') return user.tenantId;
  return process.env.DEFAULT_TENANT_ID || 'default_tenant';
}
export async function GET(req) { ... } // tanpa withTenantContext & posts filter brandId setelah LIMIT
```

**Code Sesudah (Proposed/After):**
```js
export const GET = withTenantContext(async (req, _context, user) => {
  const tenantId = user.tenantId;
  const brands = await getTenantScopedBrands(tenantId, user);
  // Pre-filter accountIds berdasarkan brands (+ filter brandId/platform)
  // Query SQL memakai publishing_account_id = ANY($2::text[]) sebelum LIMIT/OFFSET
});
```

### 5. `app/performance/page.js` & `app/performance/performance.module.css`

**Code Sebelum (Current/Before)** (`app/performance/page.js` baris 204–209 & 404–405):
```jsx
<option value="dapurbotani">Dapur Botani</option>
<option value="nutribake">NutriBake ID</option>
<option value="habitfolk">HabitFolk</option>
<option value="siasatsehat">Siasat Sehat</option>
...
background: acc.provider === 'meta' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(236, 72, 153, 0.15)'
```

**Code Sesudah (Proposed/After):**
```jsx
// Dropdown Brand dinamis dari accountsData.brands sesuai tenant aktif & RBAC
// 100% semantic CSS tokens via performance.module.css
// Strip jadwal pagi + modal pengaturan jadwal (/api/v2/analytics/schedule)
// Modal konfirmasi Ambil Data tersaring brand tenant + cooldown handling
// 4 KPI + Matriks Per Brand & Per Platform (klik untuk drill-down) + Tabel/Kartu Post + Detail Modal
```
