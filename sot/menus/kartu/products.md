# Kartu Menu: Product Database

Terakhir dicek: 10 Desember 2026 · Versi aplikasi: v2.82.0 (main)
Alamat: `/products` · Kelompok: PLANNING · Kunci izin menu: `product_database`

## Fungsi
Gudang data "DNA" produk jualan. Menyimpan info terstruktur (USP, target audiens, pain point, klaim, foto studio AI) hasil scraping e-commerce atau input manual. Data ini dipakai semua mesin kampanye sebagai bahan baku konten.

## Alur pakai
1. Tambah produk: tempel URL Shopee/Tokopedia atau isi form manual.
2. Sistem scrapes → AI ekstraksi → foto produk diproses (crop, hapus latar, generative polish).
3. Tinjau dan lengkapi data produk yang belum sempurna lewat Jendela Banding foto berdampingan dan tombol Enrich AI.
4. Produk siap dipilih di pipeline kampanye (Auto Pipeline, RE Campaign, Pillar Campaign, dll.).

## Terhubung dengan
- Pintu masuk baru: **Radar Produk** (`/product-radar`) — kandidat hasil riset TeleRadar dikurasi terlebih dahulu lalu dipromosikan ke katalog menggunakan `enqueueProductScrape`.
- Dipakai oleh: hampir semua menu kampanye.
- Perintah MCP: `cf_add_product` (diberi guard Radar: `source_url` yang sudah jadi kandidat Radar Produk diblokir kecuali `bypass_radar_check=true`; mendukung `usp_approved=true` untuk mengunci USP yang sudah disetujui pengguna via `raw_response.usp_source="manual"`; input manual tanpa URL tetap normal; lihat kartu `product-radar.md`), `cf_link_product_brand` (mengaitkan link afiliasi per brand profile tanpa mengubah link global dan memverifikasi ulang setelah simpan; dibatasi `allowed_brand_ids`), `cf_set_product_affiliate_link` (scope sempit `product_research:link_affiliate` lewat `/api/operator/v2/products/affiliate-link` dengan guard `BRAND_LINK_EXISTS` & opsi `sync_global_if_empty`, hanya mengisi link tanpa akses edit field produk lain), `cf_upload_product_photo`, `cf_regenerate_product_photo`, `cf_enrich_product`, `cf_get_product_detail`, `cf_update_product`, `cf_scrape_product_url`, `cf_get_scrape_status`.

## Lokasi (untuk agent)
- Halaman: `app/products/page.js`, `app/products/ProductDatabaseModal.js`, `app/products/[id]/page.js`
- Helper & view logic: `lib/product-card-photo-view.js`, `lib/product-truth-language.js`
- API: `app/api/v2/products/` (route, [id], [id]/photo-review, export, export-sheets, image, import, import-csv, re-enrich, regenerate-photos, scrape, scrape/jobs/[jobId])
- Tabel data: `product_extractions` (PostgreSQL, tenant-isolated; kolom foto mencakup `raw_photo_url`, `clean_photo_url`, `cleaned_photo_url`, `previous_clean_photo_url`)

## Aturan penting & jebakan
1. Dokumen `sot/menus/products.md` masih menyebut **SQLite** dan `better-sqlite3` — sudah usang. Database sekarang PostgreSQL.
2. Foto produk tersimpan lokal di `public/uploads/products/`; jalur relatif tersimpan di DB.
3. Generative polish scraper memakai Nano Banana 2, rasio 1:1 (sejak v2.53.0), dan membutuhkan G-Labs API aktif (cek `tenant_settings`).
4. Import CSV memiliki format kolom wajib — gunakan template export dulu sebelum import massal.
5. Scraper Tokopedia mendeteksi halaman 404 / "Waduh, tujuanmu nggak ada!" dan membatalkan pipeline ekstraksi tanpa fallback grounding halusinasi.
6. Scheduler scraping mengisolasi produk dan foto per tenant (`tenant_id`).
7. Enrichment AI produk memakai `resolveModelChain({ role: 'light', taskType: 'PRODUCT_ENRICHMENT' })` dari Settings tenant dengan cadangan penuh dan **Multimodal Vision** (membaca foto produk aktual via `resolveEnrichmentImageInput` agar kemasan, warna, tutup, dan label akurat); bila semua model sibuk (503) menghasilkan `MODEL_BUSY (dapat diulang)` (`enrichment_retryable: true` di detail produk bila `enrichment_status === 'failed'`, plus `enrichment_retry_hint`). Manual `packaging_type` pilihan pengguna tetap dijaga, sementara tebakan awal scraper otomatis dikoreksi dari pengamatan foto.
8. Product Truth dan Geometric Truth wajib ditulis dalam Bahasa Inggris (3–4 kalimat Product Truth, 2–3 kalimat Geometric Truth) agar kompatibel dengan model video DNA AI, sementara USP dan Kategori tetap Bahasa Indonesia. Terdapat penjaga `ensureEnglishProductTruths` di worker pipeline.
9. Kartu produk default menampilkan foto bersih Studio (Hasil AI) sebagai thumbnail. Sakelar "Asli | Hasil AI" bersifat lokal tanpa write database. Klik thumbnail membuka Jendela Banding foto Asli vs Hasil AI berdampingan dengan aksi Setujui, Ganti Foto, dan Ulangi Generate.
10. Jika produk pernah digenerate ulang, versi clean sebelumnya disimpan di `previous_clean_photo_url` dan dapat dipulihkan lewat tombol "↩️ Tolak, pakai foto sebelumnya" (`POST /api/v2/products/[id]/photo-review` dengan `{ action: 'revert_previous' }`).
11. Jendela banding punya tombol **🧠 Ulangi dengan GPT** (manual, 1 produk per klik, memakai kuota akun ChatGPT di G-Labs melalui `/api/openai/generate`; membutuhkan foto mentah lokal di `/uploads/...`; gagal tidak mengubah foto lama dan tidak pindah ke Nano Banana; label model foto lama & baru disimpan di `previous_photo_model` / `photo_model`).
12. Tombol **⚡ Batch Scraper** aktif kembali (maks 50 URL/CSV, centang *Perbaiki & Lengkapi* default mati, CSV tidak menimpa link afiliasi kosong, antrean `product_scraper` maksimal 1 job berjalan sekaligus, dan kegagalan foto studio dicatat di `raw_response.studio_polish` tanpa mengubah `photo_status`).
13. Scraper galeri & foto produk (Revisi 02 + Vision Deteksi Kemasan): Playwright mengambil ≥ 5 kandidat tajam (≥ 600px) dari galeri thumbnail, Photo Picker memakai rubrik longgar (`text_area_pct` ≤ 30% tidak menggugurkan, menolak orang/kolase) serta ikut mendeteksi `selected_packaging_type`, kandidat non-orang skor ≥ 70 dibuatkan foto clean berstatus `needs_review` (fallback S7), crop memakai ruang 10% + bypass `rembg` otomatis bila latar sudah putih polos (≥ 95%).
14. **Proteksi Normalisasi URL Afiliasi Produk Baru (v2.57.1):** Penentuan link afiliasi pada saat menyimpan produk baru ke `product_extractions` memakai `normalizeProductUrl` dari `lib/product-url-normalizer.js` dan dilindungi unit test regresi agar kebal dari ReferenceError.
15. **Opsi Foto Siap Pakai / Profesional pada Modal Ganti Foto Produk (Tab Unggah Sendiri):** Pengguna dapat mencentang opsi "Foto ini sudah siap pakai / profesional" (`direct_use: true`). Foto yang diunggah langsung disimpan ke folder clean/raw dan status database langsung disetujui (`photo_status = 'approved'`, `photo_provider = 'manual_upload'`, `photo_reviewed_at = NOW()`) secara synchronous instan tanpa antrean scheduler worker, tanpa pembersihan background paksa (`@imgly`), dan tanpa AI regenerasi. Versi foto bersih sebelumnya tetap dicadangkan ke `previous_clean_photo_url` untuk keperluan pembatalan (revert).
16. **Klasifikasi Peran Promosi (`promo_role`) untuk Smart Matcher:** Setiap produk dapat diklasifikasikan sebagai `alat_dapur`, `bahan_resep`, atau `lainnya` (auto-deteksi via `classifyProductPromoRole`, dapat di-override manual di modal Edit Produk serta disaring di API/UI via `promo_role`). Perubahan ke `lainnya` langsung menghapus entri produk tersebut dari `blueprint_product_matches` via `syncProductPromoRoleInMatches`, dan perubahan ke `alat_dapur`/`bahan_resep` langsung memperbarui atau mengindeks ulang kecocokannya.
17. **Penguncian USP & Kategori Manual (`v2.67.1`):** Suntingan `unique_selling_point` lewat `PUT /api/v2/products/[id]` (baik multipart UI maupun JSON `cf_update_product`) atau kiriman `usp_approved: true` (JSON) menandai `raw_response.usp_source = "manual"` lewat `lib/product-manual-lock.js` tanpa membuang penanda lain (`packaging_source`, `curated_from_radar`) dan tanpa mengunci jika nilai USP tidak berubah. Selama `isUspManualLocked` aktif, `enrichProduct` tetap menghasilkan `product_truth`, `geometric_truth`, dan prompt foto, namun menjaga USP serta kategori lama yang sudah terisi (`resolveEnrichmentCategoryUpdate`).
18. **Multi-Type Product Catalog & Guard Lintas Divisi (`v2.82.0`):** Mendukung kolom `product_type` (`physical_affiliate` | `digital_product` | `b2b_catalog`), `product_meta_json`, dan `asset_kit_json` di `product_extractions` beserta filter tab UI (`Semua` | `Affiliate` | `Produk Digital` | `Katalog B2B`) dan filter opsional `product_type` di `cf_search_catalog`. Produk bertipe `digital_product` dan `b2b_catalog` otomatis melewati G-Labs AI Studio Foto (`auto_enrich_clean_photo=false`), melewati cek Radar Produk, tidak mewajibkan `affiliate_link`, serta dikecualikan dari query default Affiliate Researcher, Multiplier Lab, dan Auto Pipeline Product Campaign.

## Belum ada / batasan
- Scraper Playwright membutuhkan Chromium terinstall di server.

## Dokumen lengkap
`sot/menus/products.md` — ⚠️ sebagian sudah usang (menyebut SQLite); gunakan hanya untuk memahami alur AI ekstraksi dan konsep foto.
