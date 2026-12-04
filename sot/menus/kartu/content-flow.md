# Kartu Menu: CF Library / CF Scheduling / CF Publishing

Terakhir dicek: 4 Desember 2026 · Versi aplikasi: v2.78.1+ (branch `fitur/label-ai-content-repliz`)
Alamat: `/content-flow` (`CF Library`), `/content-flow?view=publishing` (`CF Scheduling`), `/content-flow?view=analytics` (`CF Publishing`) · Kelompok: PUBLISHING · Kunci izin menu: `content_flow`

## Fungsi
Pusat staging dan penjadwalan konten jadi. Semua video dan artikel yang selesai diproduksi masuk ke sini dalam bentuk "slot" sebelum tayang. Pemasar bisa melihat kalender posting, mengatur waktu tayang per akun, dan memantau status tayang (antri, sudah tayang, gagal).

## Alur pakai
1. Konten selesai dari pipeline → otomatis masuk ContentFlow Hub sebagai slot baru.
2. Tinjau slot: edit caption, atur waktu tayang, pilih akun media sosial.
3. Konfirmasi jadwal; Repliz mengirim ke platform pada waktu yang ditentukan.
4. Pantau status di kalender atau daftar slot.

## Terhubung dengan
- Menerima konten dari: semua pipeline kampanye (RE Campaign, Auto Pipeline, Pillar, Video Studio, dll.).
- Mengirim ke: Repliz API (Instagram, TikTok, Facebook, YouTube, Threads, dll.).
- Perintah MCP: `cf_list_content_flow`, `cf_sync_content_flow`, `cf_list_publishing_accounts`, `cf_create_publishing_job`, `cf_publish_storyboard`, `cf_retry_publishing_job`, `cf_cancel_publishing_job`, `cf_list_publishing_jobs`.

## Lokasi (untuk agent)
- Halaman: `app/content-flow/page.js`, `app/content-flow/ContentFlowAnalytics.js`, `app/content-flow/ContentFlowAnalytics.module.css`, `app/content-flow/PublishingScheduler.js`, `app/content-flow/PublishingScheduler.module.css`
- API: `app/api/v2/contentflow-studio/` (assets, batches, calendar, slots), `app/api/content-flow/reporting/route.js`
- Logika inti: `lib/contentflow-repository.js`, `lib/contentflow-ingest.js`, `lib/contentflow-studio-adapters.js`, `lib/contentflow-reporting.js`, `lib/publishing-worker.js`

## Aturan penting & jebakan
1. Dokumen `sot/menus/contentflow-studio.md` kemungkinan milik halaman **lama** (`/contentflow-studio`), bukan `/content-flow` yang sekarang aktif — perlu dicek kecocokannya.
2. Status slot: `draft` → `scheduled` → `published` / `failed`. Slot `failed` bisa di-retry.
3. Akun publishing harus sudah terhubung di Settings atau lewat Repliz sebelum bisa menjadwalkan. Di modal `Status & Koneksi Akun Sosial Media`, akun yang sudah tidak dipakai dapat **Diarsipkan** (`status='archived'`, tersembunyi dari daftar aktif & kebal re-aktivasi saat sync tanpa menghapus riwayat posting/metrik) atau **Dihapus Permanen** (`DELETE /api/v2/publishing/accounts/[id]` dengan pemeriksaan dampak jadwal aktif & riwayat `ON DELETE CASCADE`).
4. Link post (permalink) disusun dari postId Repliz, kecuali **Instagram** (sejak v2.50.3): link resmi shortcode diambil dari Repliz Get One Content (`getReplizContent`), karena postId Instagram berupa ID angka yang tidak bisa dibuka. Link lama diperbaiki dengan `scripts/backfill-instagram-permalink.mjs`.
5. Filter & badge `Instant Factory` telah dihapus; tabel `pipeline_assets` dilabeli netral sebagai `Pipeline v5.4` (`source_type = 'pipeline'`).
6. Media staging Google Drive/R2 untuk Repliz memakai deduplikasi 1 file per video lintas platform (`mediaKey` di `appProperties`) dan dibersihkan otomatis berbasis status (`published`/`draft_created`: 2 jam, `cancelled`: 1 jam, `failed`/`needs_review`: 3 hari, `scheduled` tidak dihapus; dijaga *ref-counting* lintas platform).
7. **Publishing Stats (`/content-flow?view=analytics`):** mendukung filter `today` & `yesterday` (WIB), custom kalender, sinkron tab brand atas + dropdown + URL `&view=analytics`, menggabungkan event terdeduplikasi dari `publishing_jobs` (`status='published'`) + fallback `content_flow_items` untuk 6 platform (`tiktok`, `facebook`, `instagram`, `youtube`, `threads`, `linkedin`) tanpa membuang item tanpa `nextcloud_url`, serta menyediakan matriks publish harian (`Tanggal WIB × Platform`) dan modal detail post. `syncContentFlowSummary` mencocokkan `(video_id = $4 OR id = $4)`.
8. Penjadwalan ke `platform = 'tiktok'` (`schedulePublishingJobs` dan `createPublishingJobs`) melewati sanitizer akhir untuk menghapus ajakan ke `"bio"` dan URL eksternal dari `caption_snapshot` tanpa menghapus kata berawalan `bio-` seperti `"biologis"`, dan mencatat audit sanitasi di `provider_state_json`.
9. **UI & Filter CF Scheduling (`/content-flow?view=publishing`):** tata letak selaras `CF Publishing` (`ContentFlowAnalytics`) dengan filter card 1 baris memakai dropdown `Waktu (WIB)` (`Hari Ini` default, `Besok`, `Kemarin`, `Semua Hari`, `Pilih Tanggal (Kalender)` + `<input type="date">`), `Brand`, `Platform`, `Status`, dan `Cari` (`title_snapshot`, `nama_produk`, `content_id`, akun). Tersedia 4 hero KPI status (`Terjadwal`, `Published`, `Failed`, `Menunggu Retry`), 6 kartu distribusi per platform, tabel `Ringkasan per Brand`, tabel `Ringkasan per Produk` (pencarian lokal + tombol `Sorot di Daftar`), serta tab `Daftar Jadwal` (`Waktu (WIB)`, `Brand & Produk`, `Konten & Platform`, `Status` + cuplikan error, `Aksi`) dan `Kalender Bulanan` berbasis WIB. Agregasi platform/brand/produk dihitung di PostgreSQL (`includeSummary=1` pada `listPublishingJobs`), `Published` menurut tanggal terbit aktual (`published_at` WIB) sedangkan lainnya menurut `scheduled_at` WIB. (`metricsQuery` di `lib/publishing-repository.js` tetap kompatibel penuh dengan filter brand, platform, accountId, search).
10. **Pelabelan AI Content (`isAiGenerated`) via Repliz:** `validateScheduleRequest`, `cf_create_publishing_job`, `cf_publish_storyboard`, `contentflow-studio-publishing`, dan `agent-publishing-service` ber-default `is_ai_generated: true` (dengan opsi opt-out `false`) dan `media_type: 'reels'` untuk video vertikal pendek agar Facebook mengirim `type: 'reel'` (syarat resmi `isAiGenerated` Facebook di Repliz API), sementara YouTube/TikTok/Threads tetap menerima `isAiGenerated: true`. Untuk **Instagram** dan **Facebook non-Reel (`image`/`video`)** yang belum didukung `isAiGenerated` oleh Repliz, modal `PublishingScheduler` menampilkan peringatan status per platform dan notifikasi Telegram (`maybeEmitReplizReadyDigest` & `maybeEmitPublishedDigest`) menambahkan pengingat label manual *"AI info"*.

## Belum ada / batasan
- Kalender belum menampilkan konten dari platform lain yang posting manual (hanya yang lewat sistem ini).

## Dokumen lengkap
`sot/menus/contentflow-studio.md` — ⚠️ verifikasi apakah ini dokumen untuk `/content-flow` atau halaman lama.
