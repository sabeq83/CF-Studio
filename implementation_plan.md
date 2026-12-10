# Implementation Plan: Mesin Carousel Native CF Studio (2 Lapis)

**Branch:** `fitur/carousel-engine`
**Referensi Arsitektur:** `rancangan-mesin-carousel-cf-studio-v2.md`, `gim_carousel_render_v2.py`, `PALET-WARNA-PT-GIM.md`
**Antislop Mode:** `during` · **Dials:** `ENERGY 2 (Balanced)` / `RHYTHM 2 (Structured asymmetric)` / `MOTION 1 (State transitions only)`

## Ringkasan Arsitektur (2 Lapis)

1. **Lapis 1: `Carousel Layout Template` (Global Registry di `lib/carousel-templates/`)**
   - Template pertama: `architectural_editorial_v1` (porting penuh desain `v2` rasio `1080x1350`, 5 tipe slide: `cover`, `compare`, `produk`, `langkah`, `penutup`, logo dalam emblem tile putih, pita 3 warna brand, auto-fit `FIT_JS` + deteksi `OVERFLOW`, dan generator contact sheet `kontak.png`).
2. **Lapis 2: `Carousel Identity` (`carousel_identities` di PostgreSQL)**
   - Per tenant & per brand: logo resmi, palet warna WCAG AA (`>= 4.5:1`), tagline, entitas & lokasi footer, CTA default, dan daftar `forbidden_phrases` untuk Claim Guard.
   - Seed awal tenant `tnt_pt-gim-sosmed_62d0d9`:
     - `ruang_akustik_id_v2` (`brand_id: d3eae712-7f86-4e1b-b117-edc9feaf4665`)
     - `solusi_thermal_id_v2` (`brand_id: 22341d47-b091-461c-ae43-28b340675187`)
3. **Alur Persetujuan & Publikasi 1 Pintu (Repliz `album` + ContentFlow Hub)**
   - Draf `carousel_projects` default berstatus `pending_approval`.
   - Hard approval gate di `lib/publishing-service.js`: tolak `media_type: 'carousel'` + `publish_mode: 'live'` dengan HTTP `409 CAROUSEL_NOT_APPROVED` jika `approval_status !== 'approved'`.
   - `lib/publishing-worker.js` men-stage setiap slide (2 sampai 5 URL) secara idempotent ke R2/Drive dan mengirim payload Repliz `type: 'album'` dengan `medias: [{ type: 'image', ... }]`.

## Keputusan Desain UI (Antislop R-31)

- **Warna:** 100% memakai semantic CSS tokens `app/theme.css` (Light & Dark Mode) untuk chrome aplikasi; warna hex brand hanya tampil di swatch palet dan preview slide agar warna konten tidak bentrok dengan antarmuka kontrol.
- **Tata letak:** Dibangun sekitar dua keputusan nyata operator: (1) meninjau `kontak.png` dan caption per platform lalu menekan Approve atau Reject, dan (2) menyunting `Carousel Identity` dengan meteran kontras WCAG AA langsung.
- **Tipografi:** Sans sistem (`Inter` sesuai `theme.css`) untuk label dan isi; monospace (`JetBrains Mono`) terbatas pada kode hex, rasio kontras, dan ID proyek agar mudah dipindai.
- **Responsivitas mobile:** Pada layar sempit, preview slide menumpuk rapi tanpa scroll horizontal, semua tombol aksi minimal `44px`, dan bar aksi Approve/Reject menempel di bawah layar tanpa menutupi konten.
- **Ikon & Status:** Tanpa emoji dekoratif dan tanpa karakter em-dash; setiap badge status memadukan warna + teks eksplisit agar tidak bergantung pada warna saja.

## Execution Task List

- [x] **Tahap 0: Persiapan Branch & Aset Logo Resmi**
  - Buat branch `fitur/carousel-engine` dari `main`.
  - Salin `logo-ruang-akustik.png` dan `logo-solusi-thermal.png` ke `public/assets/carousel-logos/`.
- [x] **Tahap 1: Mockup HTML Interaktif & Review Pengguna (Wajib Sebelum Edit Backend/UI)**
  - Buat `public/mockup_carousel_studio.html` (standalone, Light/Dark Mode semantic tokens, tab Approval `kontak.png` + tab Kelola `Carousel Identities` + live WCAG AA checker + modal Reject + state Empty/Loading/Error + mobile responsive).
  - Sajikan di `http://127.0.0.1:4199/mockup_carousel_studio.html` dan tunggu persetujuan pengguna.
- [x] **Tahap 2: Migrasi Database PostgreSQL & Seed (`lib/db-pg.js`)**
  - Tambah migrasi advisory lock `migrateCarouselEngineFoundation()`: tabel `carousel_identities`, tabel `carousel_projects`, dan `ALTER TABLE publishing_jobs ADD COLUMN IF NOT EXISTS media_urls_json / media_alts_json`.
  - Seed idempotent 2 `carousel_identities` PT GIM (`ruang_akustik_id_v2` dan `solusi_thermal_id_v2`).
- [x] **Tahap 3: Publishing Contract, Repository, Service & Repliz `album` Worker**
  - Perbarui `lib/publishing-contract.js`: tambah `'carousel'` di `MEDIA_TYPES`, validasi 2 sampai 5 URL gambar, hanya `instagram`/`facebook`/`tiktok` pada `repliz`, tolak `youtube`.
  - Perbarui `lib/publishing-repository.js`: simpan/baca `media_urls_json` dan `media_alts_json` pada `createPublishingJobs` & `claimDuePublishingJob`.
  - Perbarui `lib/publishing-service.js`: auto-resolve carousel dari `content_id` + hard approval gate `409 CAROUSEL_NOT_APPROVED` untuk `publish_mode: 'live'`.
  - Perbarui `lib/publishing-worker.js`: `getReplizPostType(..., 'carousel') -> 'album'`, staging slide idempotent per URL di `processReplizJob()`, dan `buildReplizSchedulePayload()` mendukung array `medias[]` tanpa memecah backward compatibility.
- [x] **Tahap 4: Carousel Render Service, Template Registry & ContentFlow Sync**
  - Buat `lib/carousel-templates/index.js` & `lib/carousel-templates/architectural-editorial-v1.js` (5 tipe slide, `1080x1350`, emblem tile putih, pita 3 warna, `FIT_JS`, `kontak.png`).
  - Buat `lib/carousel-guard.js` (Claim Guard tolak em-dash & `forbidden_phrases`, plus WCAG AA contrast checker `>= 4.5:1`).
  - Buat `lib/carousel-render-service.js` & `lib/carousel-repository.js` (render Playwright/Chromium headless, simpan PNG + `kontak.png` ke `public/uploads/carousels/...` + optional R2/Drive upload, sinkron ke `content_flow_items` dengan `source_type: 'carousel'`).
- [x] **Tahap 5: Operator v2 API, Web API & MCP Tools**
  - Tambah helper `assertTenantScope` di `lib/operator-auth.js` dan perbarui scope `/api/v2/publishing` untuk mendukung `automation:write`.
  - Buat endpoint `app/api/operator/v2/carousels/...` (`templates`, `identities`, `route.js`, `[id]/approve`) + `app/api/v2/carousels/...` untuk UI web.
  - Daftarkan 5 tool baru (`cf_list_carousel_templates`, `cf_list_carousel_identities`, `cf_upsert_carousel_identity`, `cf_create_carousel`, `cf_approve_carousel`) & perluas `cf_create_publishing_job` di `apps/mcp/tools.mjs` + `lib/operator-credentials-admin.js` (`MCP_TOOL_CATALOG_PREVIEW`).
- [x] **Tahap 6: UI Ringkas CF Studio**
  - Buat halaman `/carousel-studio` (`app/carousel-studio/page.js` + `CarouselStudio.module.css`) dengan 2 tab: **Antrean Approval** (preview `kontak.png`, caption IG/FB/TikTok, tombol 1-klik Approve/Reject ramah HP) dan **Carousel Identities** (kelola logo, palet + indikator WCAG AA, tagline, frasa terlarang).
  - Tambahkan tautan navigasi di `lib/sidebar-nav.js` dan `lib/schema/user-schema.js`.
- [x] **Tahap 7: Pengujian Otomatis & Verifikasi Akhir**
  - Tulis `tests/carousel-studio-mcp.test.mjs` (kontrak 2 sampai 5 slides, tolak `youtube`, tolak `live` sebelum `approved`, payload Repliz `album`, Claim Guard + Overflow Guard, isolasi tenant/brand).
  - Jalankan `PG_SEARCH_PATH=dev node --test tests/carousel-studio-mcp.test.mjs tests/test-mcp-tools-parity.test.js tests/publishing-scheduler.test.js` dan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`.
  - Pastikan tidak ada publikasi live ke akun klien selama pengujian.

---

## Before & After Code Snippets (File Eksisting yang Dimodifikasi)

### 1. `lib/db-pg.js`

**Code Sebelum (Current/Before):**
```js
    const contentPerfMigrationPromise = migrateContentPerformanceAnalytics();
    const researchV2MigrationPromise = migrateResearchV2Bridge();
    const ttsStudioMigrationPromise = migrateTtsStudioElevenLabsMultiTenant();
    const glabsModelAlignmentPromise = migrateGlabsModelAlignment();
    pendingSchemaMigrationsPromise = pendingSchemaMigrationsPromise
      ? Promise.all([pendingSchemaMigrationsPromise, contentPerfMigrationPromise, researchV2MigrationPromise, ttsStudioMigrationPromise, glabsModelAlignmentPromise])
      : Promise.all([contentPerfMigrationPromise, researchV2MigrationPromise, ttsStudioMigrationPromise, glabsModelAlignmentPromise]);
```

**Code Sesudah (Proposed/After):**
```js
    const migrateCarouselEngineFoundation = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_carousel_engine_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS carousel_identities (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            identity_key TEXT NOT NULL,
            label TEXT NOT NULL,
            logo_url TEXT,
            default_layout_key TEXT NOT NULL DEFAULT 'architectural_editorial_v1',
            config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active',
            version INTEGER NOT NULL DEFAULT 1,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, identity_key)
          );
          CREATE INDEX IF NOT EXISTS idx_carousel_identities_tenant_brand_status
            ON carousel_identities (tenant_id, brand_id, status);

          CREATE TABLE IF NOT EXISTS carousel_projects (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            carousel_identity_id TEXT REFERENCES carousel_identities(id),
            layout_template_key TEXT NOT NULL,
            title TEXT NOT NULL,
            slides_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            captions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            media_urls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            contact_sheet_url TEXT,
            content_flow_id TEXT,
            render_status TEXT NOT NULL DEFAULT 'rendered',
            approval_status TEXT NOT NULL DEFAULT 'pending_approval',
            approved_by TEXT,
            approved_at TIMESTAMPTZ,
            rejection_reason TEXT,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_carousel_projects_tenant_status
            ON carousel_projects (tenant_id, approval_status, created_at DESC);

          ALTER TABLE publishing_jobs
            ADD COLUMN IF NOT EXISTS media_urls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS media_alts_json JSONB NOT NULL DEFAULT '[]'::jsonb;
        `);
        // Seed idempotent ruang_akustik_id_v2 & solusi_thermal_id_v2 untuk tenant tnt_pt-gim-sosmed_62d0d9
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_carousel_engine_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const carouselEngineMigrationPromise = migrateCarouselEngineFoundation();
    // Didaftarkan ke pendingSchemaMigrationsPromise bersama migrasi lain
```

### 2. `lib/publishing-contract.js`

**Code Sebelum (Current/Before):**
```js
export const MEDIA_TYPES = [
  'text_only',
  'image',
  'video',
  'reels'
];
```

**Code Sesudah (Proposed/After):**
```js
export const MEDIA_TYPES = [
  'text_only',
  'image',
  'video',
  'reels',
  'carousel'
];
export const CAROUSEL_ALLOWED_PLATFORMS = ['instagram', 'facebook', 'tiktok'];
export const CAROUSEL_MIN_SLIDES = 2;
export const CAROUSEL_MAX_SLIDES = 5;
```
Dan pada `validateProviderMediaContract` & `validateScheduleRequest`:
- Tolak `mediaType === 'carousel'` bila `provider !== 'repliz'` atau `platform === 'youtube'` atau `!CAROUSEL_ALLOWED_PLATFORMS.includes(platform)`.
- Normalisasi `media_urls` (wajib 2 sampai 5 URL gambar valid saat `media_type === 'carousel'`, kecuali bila akan di-resolve dari `carousel_projects` di service layer) dan `media_alts`.
- Default `is_ai_generated` menjadi `false` saat `media_type === 'carousel'` (jika tidak diset eksplisit).

### 3. `lib/publishing-repository.js`

**Code Sebelum (Current/Before):**
```js
        INSERT INTO publishing_jobs (
          id, tenant_id, content_id, account_id, platform,
          publish_mode, media_type, title_snapshot, caption_snapshot, media_url_snapshot,
          scheduled_at, status, approval_status, idempotency_key, created_by, provider,
          is_ai_generated, provider_state_json
        ) VALUES (...)
```

**Code Sesudah (Proposed/After):**
```js
        INSERT INTO publishing_jobs (
          id, tenant_id, content_id, account_id, platform,
          publish_mode, media_type, title_snapshot, caption_snapshot, media_url_snapshot,
          media_urls_json, media_alts_json,
          scheduled_at, status, approval_status, idempotency_key, created_by, provider,
          is_ai_generated, provider_state_json
        ) VALUES (...)
```
Serta ikut menyeleksi `j.media_urls_json, j.media_alts_json` pada `claimDuePublishingJob()`.

### 4. `lib/publishing-service.js`

**Code Sebelum (Current/Before):**
```js
  const validated = validateScheduleRequest(rawBody);
```

**Code Sesudah (Proposed/After):**
```js
  // Auto-resolve carousel_projects bila media_type === 'carousel' dan content_id merujuk carousel
  // Hard Approval Gate: bila publish_mode === 'live' dan carousel.approval_status !== 'approved',
  // throw Error dengan code = 'CAROUSEL_NOT_APPROVED', status = 409.
```

### 5. `lib/publishing-worker.js`

**Code Sebelum (Current/Before):**
```js
export function getReplizPostType(platform, mediaType) {
  if (mediaType === 'text_only') return 'text';
  if (mediaType === 'image') return 'image';
  ...
}

export function buildReplizSchedulePayload(job, resolvedMediaUrl, resolvedYoutubeTitle = '') {
  ...
  medias: resolvedMediaUrl ? [
    {
      alt: '',
      customThumbnail: false,
      type: job.media_type === 'image' ? 'image' : 'video',
      thumbnail: '',
      url: resolvedMediaUrl
    }
  ] : [],
```

**Code Sesudah (Proposed/After):**
```js
export function getReplizPostType(platform, mediaType) {
  if (mediaType === 'text_only') return 'text';
  if (mediaType === 'carousel') return 'album';
  if (mediaType === 'image') return 'image';
  ...
}

export function buildReplizSchedulePayload(job, resolvedMediaInput, resolvedYoutubeTitle = '') {
  const isCarousel = job.media_type === 'carousel';
  const isAiGeneratedContent = isCarousel
    ? job.is_ai_generated === true
    : job.is_ai_generated !== false;
  // Jika resolvedMediaInput array (carousel), petakan ke medias: [{ alt, customThumbnail: false, type: 'image', thumbnail: '', url }]
  // Jika string tunggal, perilaku 100% identik untuk video, reels, image, text_only.
}
```
Pada `processReplizJob()`: bila `job.media_type === 'carousel'`, stage tiap URL dari `media_urls_json` secara idempotent dengan menyimpan hasil `staged_carousel_media_urls` di `provider_state_json` sebelum mengirim payload `album`.

### 6. `lib/operator-auth.js` & `lib/operator-credentials-admin.js`

**Code Sebelum (Current/Before):**
```js
  if (pathname.startsWith('/api/v2/publishing')) {
    return ['content:approve', 'publishing:approve'];
  }
```

**Code Sesudah (Proposed/After):**
```js
export function assertTenantScope(identity, requestedTenantId) {
  // Validasi bahwa requestedTenantId diizinkan oleh identity (isMaster / tenantId / allowedTenantIds), jika tidak lempar OperatorAuthError 403 TENANT_FORBIDDEN
}

  if (pathname.startsWith('/api/v2/publishing')) {
    return ['content:approve', 'publishing:approve', 'automation:write'];
  }
```
Dan tambahkan 5 tool baru (`cf_list_carousel_templates`, `cf_list_carousel_identities`, `cf_upsert_carousel_identity`, `cf_create_carousel`, `cf_approve_carousel`) ke `MCP_TOOL_CATALOG_PREVIEW`.

### 7. `apps/mcp/tools.mjs`

**Code Sebelum (Current/Before):**
```js
media_type: z.enum(['video', 'reels', 'image', 'text_only']).default('reels'),
```

**Code Sesudah (Proposed/After):**
```js
media_type: z.enum(['video', 'reels', 'image', 'text_only', 'carousel']).default('reels'),
media_urls: z.array(z.string().max(2000)).min(2).max(5).optional(),
media_alts: z.array(z.string().max(500)).max(5).optional(),
```
Plus registrasi 5 tool MCP Carousel (`cf_list_carousel_templates`, `cf_list_carousel_identities`, `cf_upsert_carousel_identity`, `cf_create_carousel`, `cf_approve_carousel`) yang mengarah ke `/api/operator/v2/carousels/...`.

### 8. `lib/sidebar-nav.js` & `lib/schema/user-schema.js`

**Code Sebelum (Current/Before):**
```js
  { section: 'WORKFLOW' },
  { label: 'Auto Pipeline', href: '/auto-pipeline', icon: '⚡' },
```

**Code Sesudah (Proposed/After):**
```js
  '/carousel-studio': 'carousel_studio',
  // + menu item 'Carousel Studio' di bagian WORKFLOW & key 'carousel_studio' di ALL_MENU_KEYS
```
