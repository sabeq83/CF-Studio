# Implementation Plan: Otomasi Research Produk Tokopedia via CF Studio MCP & Isolasi Brand Operator

**Branch:** `fitur/mcp-product-research`  
**Mode antislop:** `during` (session override)

## Ringkasan Tujuan

1. Menambahkan adapter pencarian kata kunci server-side untuk **Tokopedia** (`Fase 1`) berbasis Playwright / Chrome CDP yang berjalan asinkron melalui antrean `scheduler_jobs` (`research_tokopedia`) dan menyimpan hasilnya ke tabel `research_batches` dan `research_items` agar tampil utuh di UI `/research` tanpa mengubah alur `CF_Extension_v2`.
2. Membuka 4 endpoint operator baru di `/api/operator/v2/research/*` (`start`, `status`, `candidates`, `promote`) dan 4 tool MCP baru (`cf_start_product_research`, `cf_get_product_research_status`, `cf_list_product_research_candidates`, `cf_promote_product_research_candidates`) tanpa mengubah modul TeleRadar (`cf_*_radar_*`) dan tanpa melemahkan guard `WEB_SESSION_REQUIRED` pada `/api/research/batches/*`.
3. Menambahkan isolasi brand opsional (`allowed_brand_ids_json` nullable, kompatibel mundur) pada `operator_credentials`, scope `product_research:run`, dan kontrolnya di `/settings/mcp-access` agar token **Paperclip Affiliate** dapat dikunci ke `default_tenant`, `is_master: false`, brand tertentu, dan daftar tool terbatas.

## Execution Task List

- [x] Persiapkan branch `fitur/mcp-product-research` dari `main` dan susun `implementation_plan.md`.
- [x] **Tahap 1 (UI Mockup):** Buat mockup HTML `public/mockup_mcp_access_brand_scope.html` dengan semantic tokens Light/Dark Mode untuk kontrol `allowed_brand_ids` di `/settings/mcp-access`.
- [x] **Tahap 2A (Brand Isolation & Scopes):** Tambah kolom nullable `allowed_brand_ids_json` di `lib/db-pg.js` & `lib/operator-credentials-admin.js`, daftarkan scope `product_research:run`, preset `paperclip_affiliate`, helper `assertAllowedBrand` di `lib/operator-auth.js`, propagasi di `lib/auth.js`, `/api/operator/v1/whoami`, `/api/v2/brand-profiles*`, dan `/api/operator/v2/content-catalog`.
- [x] **Tahap 2B (Tokopedia Adapter & Worker):** Buat `lib/tokopedia-research-adapter.js` (parser, filter `min_sold`/`min_rating`/`min_price`, sort `relevance`/`sales`/`rating`, deteksi jujur captcha/rate-limit/login-wall) dan `lib/research-operator-service.js`, serta daftarkan queue `research_tokopedia` di `lib/db.js`, `lib/scheduler.js`, dan `lib/scheduler-processors.js`.
- [x] **Tahap 2C (Operator Routes & MCP Tools):** Buat route `/api/operator/v2/research/{start,status,candidates,promote}` dan daftarkan 4 tool MCP di `apps/mcp/tools.mjs` (`cf_start_product_research`, `cf_get_product_research_status`, `cf_list_product_research_candidates`, `cf_promote_product_research_candidates`).
- [x] **Tahap 2D (UI `/settings/mcp-access` & Dokumentasi):** Perbarui `app/settings/mcp-access/page.js`, `apps/mcp/README.md`, `sot/menus/kartu/mcp-access.md`, dan `sot/menus/kartu/research.md`.
- [x] **Tahap 3 (Verifikasi):** Tambah unit & integration test baru, jalankan `test:mcp`, test research/operator scope/tenant/brand/preview, dan `PG_SEARCH_PATH=dev DISABLE_AUTO_MIGRATIONS=true npm run build`.

---

## Before & After Code Snippets

### 1. `lib/operator-auth.js` (Isolasi Brand Opsional)

**Code Sebelum (Current/Before):**
```js
  const allowedTools = parseJsonArrayColumn(credential.allowed_tools_json);
  touchCredentialLastUsed(credential.id);

  return {
    tenantId: effectiveTenantId,
    defaultTenantId: credential.tenant_id,
    actor: credential.id,
    name: credential.name,
    scopes,
    isMaster,
    allowedTenantIds,
    allowedTools,
    expiresAt: credential.expires_at || null
  };
```

**Code Sesudah (Proposed/After):**
```js
  const allowedTools = parseJsonArrayColumn(credential.allowed_tools_json);
  const allowedBrandIds = parseJsonArrayColumn(credential.allowed_brand_ids_json);
  touchCredentialLastUsed(credential.id);

  return {
    tenantId: effectiveTenantId,
    defaultTenantId: credential.tenant_id,
    actor: credential.id,
    name: credential.name,
    scopes,
    isMaster,
    allowedTenantIds,
    allowedTools,
    allowedBrandIds,
    expiresAt: credential.expires_at || null
  };
```
Ditambah helper `assertAllowedBrand(identity, brandId, { requireBrandWhenRestricted = false } = {})` yang melempar `OperatorAuthError(..., 'BRAND_FORBIDDEN', 403)` bila `allowedBrandIds` aktif dan brand di luar daftar.

### 2. `lib/operator-credentials-admin.js` (Scope `product_research:run` & `allowed_brand_ids_json`)

**Code Sebelum (Current/Before):**
```js
export const ALL_OPERATOR_SCOPES = [
  'content:read',
  'content:create',
  'content:approve',
  'automation:read',
  'automation:write',
  'publishing:approve',
  'product_research:read',
  'product_research:mcp_promote',
  'product_research:ingest',
  'research:read',
  'tenant:superadmin'
];
```

**Code Sesudah (Proposed/After):**
```js
export const ALL_OPERATOR_SCOPES = [
  'content:read',
  'content:create',
  'content:approve',
  'automation:read',
  'automation:write',
  'publishing:approve',
  'product_research:read',
  'product_research:run',
  'product_research:mcp_promote',
  'product_research:ingest',
  'research:read',
  'tenant:superadmin'
];
```
Ditambah preset `paperclip_affiliate`, daftar 4 tool baru pada `MCP_TOOL_CATALOG_PREVIEW`, kolom `allowed_brand_ids_json` pada `ensureOperatorCredentialsSchema()`, serta pengembalian daftar `brands` di `listOperatorCredentials()`.

### 3. `app/api/operator/v2/content-catalog/route.js` & `app/api/v2/brand-profiles/route.js`

**Code Sebelum (Current/Before):**
```js
    let profiles = await getAllBrandProfiles();
    if (user.role !== 'admin' && !user.isOperator) {
      const allowed = new Set(user.assignedBrandIds || []);
      profiles = profiles.filter(profile => allowed.has(profile.id));
    }
```

**Code Sesudah (Proposed/After):**
```js
    let profiles = await getAllBrandProfiles();
    if (user.role !== 'admin' && !user.isOperator) {
      const allowed = new Set(user.assignedBrandIds || []);
      profiles = profiles.filter(profile => allowed.has(profile.id));
    } else if (user.isOperator && !user.isMaster && Array.isArray(user.allowedBrandIds)) {
      const allowed = new Set(user.allowedBrandIds);
      profiles = profiles.filter(profile => allowed.has(profile.id));
    }
```

### 4. `apps/mcp/tools.mjs` (4 Tool Research Produk Baru)

**Code Sebelum (Current/Before):**
Hanya memiliki section `5b. Radar Produk` (`cf_list_radar_candidates`, `cf_get_radar_candidate`, `cf_get_radar_status`, `cf_submit_radar_candidates`).

**Code Sesudah (Proposed/After):**
Menambahkan section `5c. Product Research v2 (Tokopedia Server-Side & /research)` dengan 4 tool baru:
- `cf_start_product_research` -> `POST /api/operator/v2/research/start`
- `cf_get_product_research_status` -> `GET /api/operator/v2/research/status`
- `cf_list_product_research_candidates` -> `GET /api/operator/v2/research/candidates`
- `cf_promote_product_research_candidates` -> `POST /api/operator/v2/research/promote` (`mode: 'preview' | 'execute'`, default `'preview'`)

### 5. `app/settings/mcp-access/page.js` (Kontrol UI `allowed_brand_ids`)

**Code Sebelum (Current/Before):**
Form modal hanya menampilkan `allowed_tenant_ids`, `scopes`, dan `allowed_tools` (`limitTools`).

**Code Sesudah (Proposed/After):**
Menambahkan blok **Pembatasan Brand (Opsional)** tepat di bawah Allowlist Tenant dengan checkbox `Batasi ke brand tertentu` (`limitBrands`), checklist brand sesuai tenant yang dipilih, dan badge informasi brand pada tabel kredensial menggunakan semantic tokens `var(--surface-*)`, `var(--border-*)`, `var(--text-*)`, dan `var(--status-*)`.
