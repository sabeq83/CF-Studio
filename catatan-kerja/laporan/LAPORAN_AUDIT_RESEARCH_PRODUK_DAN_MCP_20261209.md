# Laporan Audit: Arsitektur Research Produk, Radar Produk, dan CF Studio MCP Server

- **Tanggal Audit:** 9 Desember 2026
- **Branch Repo:** `main`
- **Tujuan:** Memetakan implementasi aktual menu **Research Produk**, **Radar Produk (TeleRadar)**, dan sistem **MCP Server + Operator Credentials/Scopes** sebelum merancang penambahan tool MCP untuk otomasi alur riset produk (Paperclip Affiliate).

---

## 1. Ringkasan Eksekutif

1. **Research Produk (`/research`) dan Radar Produk (`/product-radar` / TeleRadar) adalah dua modul yang terpisah total** — memakai tabel PostgreSQL, layanan backend, kontrak API, dan alur masuk katalog yang berbeda.
2. **Backend Research Produk saat ini belum memiliki adapter scraping pencarian kata kunci marketplace di server.** Pada UI `/research`, proses scraping Shopee/Tokopedia dijalankan di browser pengguna melalui ekstensi Chrome **`CF_Extension_v2`** (`chrome.runtime.sendMessage`), sementara backend hanya membuat batch, menerima hasil push ekstensi, menjalankan AI Copywriter & Studio Foto, lalu mempublikasikan produk ke `product_extractions`. Scraper server-side (`lib/url-scraper.js` + `lib/playwright-scraper.js`) baru melayani scrape **per URL produk satuan**.
3. **Endpoint `/api/research/batches/*` saat ini menolak semua token operator** (`403 WEB_SESSION_REQUIRED` di `withProductResearchAccess`), sedangkan endpoint `/api/operator/v2/product-research/*` baru melayani modul **Radar Produk** dengan scope `product_research:ingest`, `product_research:read`, `product_research:curate`, `product_research:promote`, dan `product_research:mcp_promote`. Scope `product_research:run` maupun pembatasan `allowed_brand_ids` pada `operator_credentials` belum tersedia.

---

## 2. Perbandingan Arsitektur: Research Produk vs Radar Produk (TeleRadar)

| Aspek | Product Research (`/research`) | Radar Produk / TeleRadar (`/product-radar`) |
|---|---|---|
| **Tabel PostgreSQL** | `research_batches`, `research_items` (`lib/schema/migrate-research-v2.mjs`) | `product_research_batches`, `product_research_candidates`, `product_research_imports`, `product_research_telegram_identities` (`sot/menus/kartu/product-radar.md`) |
| **Frontend** | `app/research/page.js`, `lib/research-client-helpers.js` | `app/product-radar/page.js`, `CandidateDetailDrawer.js`, `radar-labels.js` |
| **Backend Service** | `lib/research-batch-service.js`, `lib/research-studio-service.js`, `lib/research-copywriter.js`, `lib/research-image-service.js` | `lib/product-research-repository.js`, `lib/product-research-ingest-service.js`, `lib/product-research-promotion-service.js`, `lib/product-research-bot-service.js` |
| **Sumber Data** | Ekstensi Chrome `CF_Extension_v2` mendorong item via bridge token (`POST /api/research/batches/[id]/items`) | TeleRadar mengirim batch kandidat via operator API (`POST /api/operator/v2/product-research/batches`, scope `product_research:ingest`) |
| **API Web** | `/api/research/batches/*` (guard: `withProductResearchAccess`) | `/api/v2/product-research/candidates/*` (guard: `withProductResearchAccess`) |
| **API Operator & MCP** | **Belum ada** | `/api/operator/v2/product-research/*` (`status`, `candidates`, `candidates/[ref]`, `candidates/[ref]/url`, `candidates/match-url`, `promote`, `submit`) dan tool MCP `cf_list_radar_candidates`, `cf_get_radar_candidate`, `cf_get_radar_status`, `cf_submit_radar_candidates` |
| **Alur Masuk Katalog** | `publishResearchBatch()` menulis langsung ke `product_extractions` (`usp_approved=true`, `usp_source='manual'`) dan menautkan `affiliate_link` ke `brand_products` bila `brand_id` dipilih | `promoteResearchCandidate()` mengklaim atomik di `product_research_imports` lalu memasukkan URL listing terverifikasi ke antrean `product_scraper` (`enqueueProductScrape`) |

---

## 3. Marketplace yang Didukung, Mekanisme Scraping, & Mode Foto (`auto` vs `manual`)

### 3.1 Dukungan Marketplace & Mekanisme Scraping

- **Menu Research Produk (`/research`):**
  - Marketplace yang didukung pada UI dan helper payload (`app/research/page.js`, `lib/research-client-helpers.js` baris 75–135) adalah **`shopee`** dan **`tokopedia`** (dengan fallback `marketplace: 'auto'` di `createResearchBatch`, yang pada mode `keywords` di `buildExtensionStartBatchPayload` diarahkan ke `'shopee'`).
  - **Celah kritis yang ditemukan:** Tidak ada fungsi keyword search scraper marketplace di backend Node.js. Saat pengguna menekan **Mulai Scrape** di `app/research/page.js` (`handleStartBatch`, baris 362–439):
    1. UI memanggil `POST /api/research/batches` untuk membuat row `research_batches` (status `created`) beserta `batchToken` (TTL 24 jam).
    2. UI memanggil `sendExtensionMessage(extensionId, startPayload)` via `chrome.runtime.sendMessage` ke ekstensi **`CF_Extension_v2`** di Chrome pengguna.
    3. Ekstensi melakukan pencarian/scraping marketplace langsung di tab browser pengguna, lalu mengirim item per item ke `POST /api/research/batches/[id]/items` (`verifyBatchToken`) dan menandai selesai di `POST /api/research/batches/[id]/scrape-complete`.
- **Scraper Server-Side yang Ada (`cf_scrape_product_url` / `product_scraper`):**
  - `cf_scrape_product_url` (`apps/mcp/tools.mjs` baris 1951–1961) memanggil `POST /api/v2/products/scrape` → `enqueueProductScrape` (`lib/product-catalog-service.js`) → worker `processProductScraper` (`lib/scheduler-processors.js` baris 9673) → `scrapeUrl(url)` (`lib/url-scraper.js` baris 70–185).
  - `scrapeUrl()` mendukung URL `shopee.co.id`, `tokopedia.com`, dan URL umum melalui `scrapeUrlPlaywright` (`lib/playwright-scraper.js`, via Chrome CDP port `9222` atau Playwright persistent profile) dengan fallback Gemini Search Grounding.
  - **Belum ada** modul server-side untuk mencari kata kunci di halaman hasil pencarian Shopee/Tokopedia, melakukan sorting (`relevance`/`sales`/`rating`), maupun menyaring hasil pencarian (`min_sold`, `min_rating`, `min_price`).

### 3.2 Cara Kerja Mode Foto `auto` vs `manual`

- **Pada Research Produk (`/research`), mekanisme terbagi 2 lapisan:**
  1. **Lapisan Batch (`execution_mode` di `research_batches`, `lib/research-batch-service.js` baris 437–530):**
     - `manual_review` **(manual):** Setelah `completeBatchScrape()`, status batch berhenti di `awaiting_pre_studio`. Pengguna melakukan kurasi di **Gerbang Pre-Studio** (memilih foto dari `gallery_urls`, mengunggah foto pengganti lewat `POST .../photo`, mengganti `studio_mode`, atau mengisi `studio_prompt_note`), lalu memicu `POST /api/research/batches/[id]/start-studio` secara manual.
     - `full_auto` **(auto):** Di dalam `completeBatchScrape()`, backend otomatis menyelesaikan copywriter Gemini yang tertunda, melewati item duplikat/gagal, lalu langsung memanggil `dispatchStudioForItems()` ke G-Labs / Gemini Studio.
  2. **Lapisan Item (`studio_mode` di `research_items`, `lib/research-studio-service.js` baris 11–196):**
     - `clean`: Memproses foto sumber aktif (`uploaded_photo_url` → `gallery_urls[selected_photo_index]` → `raw_photo_url`) lewat AI Studio menjadi foto katalog latar putih (`clean_photo_url`).
     - `use_original`: Melewati pemrosesan AI Studio dan langsung menyalin foto sumber lokal ke `clean_photo_url` (`studio_provider = 'original'`).
     - `skip`: Tidak menjalankan Studio untuk item tersebut.
- **Pada Radar Produk (`/product-radar`):**
  - Tidak ada opsi mode foto `auto` vs `manual`. TeleRadar mengirim thumbnail/screenshot saat ingest; ketika kandidat dipromosikan lewat `promoteResearchCandidate()`, sistem memasukkan URL ke antrean `product_scraper` (`refresh_photo: false`, `repair_mode: false`) yang otomatis men-scrape ulang halaman produk dan menjalankan AI clean photo.

---

## 4. Audit MCP Server, Operator Credentials, dan Scope Enforcement

### 4.1 Tool MCP Produk & Radar Saat Ini (`apps/mcp/tools.mjs`)

- `cf_add_product` (baris 1751–1820): Menambah produk manual ke katalog. Memiliki guard Radar (`/api/operator/v2/product-research/candidates/match-url`): menolak `RADAR_CANDIDATE_EXISTS` jika `source_url` cocok dengan kandidat Radar non-arsip yang belum masuk katalog (kecuali `bypass_radar_check=true`). Pada mode Remote HTTP (`isRemoteHttp=true`), input `photo_file_path` ditolak dengan `VALIDATION_ERROR`.
- `cf_list_radar_candidates` (baris 1824–1839): `GET /api/operator/v2/product-research/candidates` (parameter: `mode: 'top'|'list'`, `trend`, `search`, `limit`). Mengembalikan bentuk ringkas `toCompactCandidate` (`lib/product-research-bot-service.js` baris 93–128): `id`, `number`, `batch_id`, `batch_label`, `observed_at`, `rank`, `name`, `brand`, `category`, `sold_per_week`, `trend`, `price`, `commission_rp`, `url_status`, `curation_status`, `process_status`, `cf_product_id`, `effective_url`, `score`, `weekly`. *(Belum memuat `rating`, `review_count`, `commission_rate`, `description`, `photo_urls`, `selected_photo_url`, `photo_mode`, `clean_photo_status`, maupun `duplicate_product_id`.)*
- `cf_get_radar_candidate` (baris 1842–1848): `GET /api/operator/v2/product-research/candidates/[ref]`.
- `cf_get_radar_status` (baris 1851–1856): `GET /api/operator/v2/product-research/status`.
- `cf_submit_radar_candidates` (baris 1859–1868): `POST /api/operator/v2/product-research/submit` (`candidate_refs[]`, `mode: 'preview'|'execute'` dengan default `'preview'`).
- `cf_scrape_product_url` & `cf_get_scrape_status` (baris 1951–1971): `POST /api/v2/products/scrape` dan `GET /api/v2/products/scrape/jobs/[job_id]`.

### 4.2 Scope Operator yang Dicek Saat Ini

1. **Pada `/api/operator/v2/product-research/*`** (via `runOperatorRadarRoute` → `authenticateOperator` di `lib/operator-auth.js` baris 221–223; gagal mengembalikan `403 OPERATOR_SCOPE_FORBIDDEN`):
   - `product_research:ingest` → `POST /batches`
   - `product_research:read` → `GET /status`, `GET /candidates`, `GET /candidates/[ref]`, `GET /candidates/match-url`
   - `product_research:curate` → `POST /candidates/[ref]/url`
   - `product_research:promote` → `POST /promote` (wajib `telegram_user_id` terdaftar)
   - `product_research:mcp_promote` → `POST /submit` (dipakai `cf_submit_radar_candidates`)
2. **Pada `/api/research/batches/*` (Menu Research Produk):**
   - Seluruh route memakai `withProductResearchAccess` (`lib/auth.js` baris 522–557), yang secara eksplisit menolak token operator (`if (user?.isOperator) return 403 WEB_SESSION_REQUIRED`).
3. **Pada `operator_credentials` (`lib/operator-auth.js` & `lib/operator-credentials-admin.js`):**
   - `ALL_OPERATOR_SCOPES` (baris 51–63) mencakup `content:read`, `content:create`, `content:approve`, `automation:read`, `automation:write`, `publishing:approve`, `product_research:read`, `product_research:mcp_promote`, `product_research:ingest`, `research:read`, `tenant:superadmin`. **Scope `product_research:run` belum terdaftar.**
   - Isolasi tenant sudah ketat via `allowed_tenant_ids_json` (override di luar allowlist langsung ditolak `403 TENANT_FORBIDDEN` tanpa fallback).
   - Pembatasan tool sudah ada via `allowed_tools_json` (`403 TOOL_FORBIDDEN`).
   - **Pembatasan per-brand (`allowed_brand_ids`) belum ada** di skema `operator_credentials` maupun di `resolveOperatorCredentialAccess` / `withTenantContext`.

---

## 5. Gap & Keputusan Desain Sebelum Implementasi Tahap 2

Agar implementasi **Tahap 2** selaras dengan kondisi codebase saat ini, terdapat 3 keputusan arsitektur yang perlu disepakati sebelum menulis kode di branch `fitur/*`:

1. **Sumber Eksekusi `cf_start_product_research`:**
   - **Opsi A (Disarankan):** Membangun adapter pencarian keyword marketplace server-side (Tokopedia & Shopee via Playwright / Chrome CDP di `lib/playwright-scraper.js`, berjalan asinkron di queue `scheduler_jobs` / worker dengan pelaporan error captcha/login/rate-limit secara jujur) yang menyimpan hasil ke **`research_batches` + `research_items`** (sehingga muncul pula di menu UI `/research`, memiliki `gallery_urls`, `rating`, `review_count`, `description`, `photo_mode`, `clean_photo_status`, `duplicate_product_id`, dan publish ke `product_extractions` + `brand_products`).
   - **Opsi B:** `cf_start_product_research` hanya membuat job `research_batches` berstatus `queued`/`created` di DB yang menunggu ekstensi/worker eksternal mendorong item ke endpoint ingest.
2. **Kontrak Tool Kandidat & Promote:**
   - Menambah tool khusus alur Research Produk v2 (`cf_start_product_research`, `cf_get_product_research_status`, `cf_list_product_research_candidates`, `cf_promote_product_research_candidates`) yang membaca/menulis `research_batches` + `research_items`, **sekaligus** memperbarui `cf_list_radar_candidates`, `cf_get_radar_candidate`, dan `cf_submit_radar_candidates` (dukungan parameter `brand_id`, `photo_mode`, dan field metrik lengkap yang kompatibel mundur untuk batch TeleRadar maupun Research v2).
3. **Isolasi Brand pada `operator_credentials`:**
   - Menambah kolom `allowed_brand_ids_json` pada tabel `operator_credentials` (beserta UI `/settings/mcp-access` & validasi di endpoint brand/research/catalog) agar kredensial **Paperclip Affiliate** di `default_tenant` dapat dikunci hanya ke brand affiliate tertentu dan ditolak bila mencoba mengakses brand lain (mis. `kawankarier`).
