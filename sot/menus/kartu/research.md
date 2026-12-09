# Kartu Menu: Product Research

Terakhir dicek: 9 Desember 2026 · Versi aplikasi: fitur/fix-glabs-product-photo-model
Alamat: `/research` · Kelompok: PLANNING · Kunci izin menu: `product_research`

## Fungsi
Menjadi orkestrator riset produk Shopee dan Tokopedia dari web app CF Studio melalui bridge `chrome.runtime.sendMessage` ke ekstensi Chrome `CF_Extension_v2`, serta jalur server-side asinkron Tokopedia via MCP (`research_tokopedia`), lengkap dengan AI Copywriter Gemini di backend, Gerbang Pre-Studio (`manual_review` / `full_auto`), pembersihan foto katalog putih G-Labs, dan publikasi langsung ke `Product Database`.

## Alur pakai
1. Buka **PLANNING → Product Research** (`/research`), hubungkan ID ekstensi `CF_Extension_v2` dari `chrome://extensions` dengan **Uji Koneksi (Ping)** (bagian ID ringkas otomatis saat sudah terhubung; gunakan **Ubah ID** untuk mengganti).
2. Di **2. Buat Batch Riset**, pilih Brand Tujuan, Mode Eksekusi (`manual_review` atau `full_auto`), Mode Sumber (`keywords` atau `urls`), unggah CSV, petakan kolom utama/label dan marketplace, atur opsi Shopee di lipatan **Pengaturan Lanjutan Marketplace & Shopee**, lalu klik **Mulai Scrape**.
3. Pantau progres worker ekstensi di **3. Monitor Progres Live**; bila muncul peringatan captcha/login (`attention`), klik **Buka Tab Kerja** untuk menyelesaikan verifikasi di Chrome lalu klik **Lanjutkan**.
4. Di **4. Layar Review Batch**:
   - Mode `manual_review` berhenti di **Gerbang Pre-Studio**: tinjau foto sumber pada `photoDock` ringkas (klik foto / **Perbesar Foto** untuk lightbox zoom), pilih foto alternatif dari **Galeri Hasil Scrape**, unggah foto pengganti (`upload/replace`), centang **Pakai Foto Asli (Lewati G-Labs)** jika foto asli sudah bersih, isi catatan seleksi G-Labs, lalu klik **Proses G-Labs / Studio**.
   - Setelah Studio selesai, tinjau perbandingan **Foto Studio** vs **Foto Sumber** (`Bandingkan Besar`), regenerasi atau ulangi foto gagal/macet lewat **Retry Studio** / **Retry Studio Gagal/Macet** (**Ganti Foto & Regenerate Studio**), edit **Nama Final** / **USP** / **Deskripsi Final**, simpan perubahan inline, lalu klik **Setujui & Masuk Katalog** untuk menerbitkan item ke `product_extractions` (`usp_approved=true`) dan menautkan affiliate ke brand tujuan.
   - Dari toolbar header detail batch (mulai item valid tersedia hingga `published`), klik **Unduh Laporan CSV** (`laporan-riset-<batchId>.csv`) berisi kolom `nama_produk`, `url_marketplace` kanonik, dan `url_affiliate` terdeduplikasi; saat batch `published` atau sudah memiliki item terpublikasi, tersedia pemilih cakupan (**Hanya yang dipublish** default vs **Semua hasil valid**).

## Terhubung dengan
- **Ekstensi Chrome `CF_Extension_v2`**: bridge eksternal `ping`, `startBatch`, `getState`, `pause`, `resume`, `retryPage`, `skip`, `retrySync`, `focusTab` (dibatasi `externally_connectable` + `RESEARCH_BRIDGE_ORIGINS` / CORS `lib/research-cors.js`).
- **Server-Side Tokopedia MCP Adapter**: `lib/tokopedia-research-adapter.js`, `lib/research-operator-service.js`, queue `research_tokopedia` (`lib/scheduler.js`), endpoint `/api/operator/v2/research/*`, dan 4 tool MCP (`cf_start_product_research`, `cf_get_product_research_status`, `cf_list_product_research_candidates`, `cf_promote_product_research_candidates`).
- **Gemini Key Pool & Brand Profiles**: `lib/research-copywriter.js` memakai Gemini Key Pool tenant dan meneruskan link affiliate ke `brand_products` bila brand tujuan dipilih.
- **G-Labs / Studio**: `lib/research-studio-service.js` mengirim pekerjaan foto katalog putih ke worker G-Labs dan mem-poll statusnya lewat `lib/campaign-scheduler.js`.
- **Product Database**: item yang dipublikasikan disimpan ke `product_extractions` dengan deteksi duplikat URL (`canonical_url` / `normalized_source_url`) dan idempoten re-sync link affiliate.

## Lokasi (untuk agent)
- Halaman & CSS: `app/research/page.js`, `app/research/research.module.css`, `lib/research-client-helpers.js`
- Layanan backend & migrasi: `lib/research-batch-service.js`, `lib/research-report-csv.js`, `lib/research-copywriter.js`, `lib/research-image-service.js`, `lib/research-studio-service.js`, `lib/research-cors.js`, `lib/schema/migrate-research-v2.mjs`, `lib/campaign-scheduler.js`
- API Web & Bridge Ekstensi: `app/api/research/batches/` (`route.js`, `[id]/route.js`, `[id]/items/route.js`, `[id]/scrape-complete/route.js`, `[id]/start-studio/route.js`, `[id]/publish/route.js`, `[id]/report.csv/route.js`, `[id]/items/[itemId]/route.js`, `[id]/items/[itemId]/photo/route.js`, `[id]/items/[itemId]/regenerate-studio/route.js`), `app/api/research/image/route.js`
- Proxy & Auth bypass route bridge token: `middleware.js` (`/api/research/*`)
- Tabel data PostgreSQL: `research_batches`, `research_items` (indeks `idx_rb_tenant_created`, `idx_rb_tenant_status`, `idx_ri_batch_order`, `idx_ri_tenant_studio_processing`)
- Pengujian: `tests/research-v2-unit.test.js`, `tests/research-v2-integration.test.js`

## Aturan penting & jebakan
1. Ekstensi `CF_Extension_v2` tidak menyimpan atau memanggil Gemini API key sendiri; seluruh copywriting dan validasi (`validateProductCopy`: nama 8-70 karakter tanpa promosi/kapital semua, deskripsi 80-900 karakter bebas kontak, USP 1-5 baris `"- "` maksimal 14 kata/baris) dijalankan di backend CF Studio.
2. Endpoint bridge ekstensi (`items`, `scrape-complete`, `image`) memakai autentikasi `Authorization: Bearer <batchToken>` yang diikat ke `batchId` + header CORS terverifikasi (`lib/research-cors.js`).
3. Pilihan item di UI (ganti thumbnail galeri, upload foto, checkbox, inline copy) memperbarui state per item secara langsung dari respons API (`applyUpdatedItem`) dan memakai polling `{ silent: true }` agar daftar card tidak berkedip/unmount.
4. Rollback rilis aplikasi tidak menghapus tabel `research_batches` atau `research_items` pada database PostgreSQL.
