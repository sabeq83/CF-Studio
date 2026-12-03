# Kartu Menu: Pillar Campaign

Terakhir dicek: 3 Desember 2026 · Versi aplikasi: v2.78.1
Alamat: `/pillar-campaigns` · Kelompok: WORKFLOW · Kunci izin menu: `pillar_campaign`

## Fungsi
Mesin kampanye konten strategis berbasis pilar editorial. Mengambil baris dari Content Planner, mengembangkannya menjadi seri video edukasi/storytelling brand. Berbeda dengan RE Campaign yang iklan produk langsung — Pillar Campaign lebih ke konten nilai, membangun kepercayaan audiens.

## Alur pakai
1. Pilih baris dari Content Planner atau buat topik baru.
2. Sistem membuat naskah per klip berbasis pilar strategis dan angle yang dipilih.
3. Tinjau naskah dan gambar awal; setujui untuk render.
4. Hasil masuk ContentFlow Hub.

## Terhubung dengan
- Butuh data dari: Content Planner, Brand Profile, Visual Identity, Preset.
- Perintah MCP: `cf_get_storyboard_status`, `cf_approve_storyboard`, `cf_cancel_storyboard`, `cf_retry_pipeline_job` (smart-resume item gagal/macet tanpa membuang klip visual yang sudah selesai; terblokir pada `vo_claim_blocked`, `vo_quality_blocked`, dan `creative_review`).

## Lokasi (untuk agent)
- Halaman: `app/pillar-campaigns/page.js`, `app/pillar-campaigns/[id]/page.js`
- API: `app/api/v2/pillar-campaigns/` (route, [id], bulk, ingest-planner, items)
- Logika inti: `lib/pillar-campaign-approval.js`, `lib/pillar-campaign-ingest.js`, `lib/glabs-poll-guard.js`, `lib/opc-generation-validator.js`, `lib/opc-generation-repair.js`, `lib/pillar-retry-helper.js`
- Tabel data: `pillar_campaigns`, `strategic_campaigns` (tenant-isolated)

## Aturan penting & jebakan
1. Pillar Campaign bersifat editorial — klaim produk eksplisit tidak sesuai di sini; gunakan RE Campaign untuk iklan produk.
2. Ingest dari Content Planner via endpoint `ingest-planner`; baris yang sudah diingest tidak bisa dikirim ulang tanpa reset.
3. Dokumen `sot/menus/STRATEGIC_PILLAR_CAMPAIGN.md` berisi panduan strategi (bukan panduan teknis).
4. **Gambar awal (start frame) sejak v2.54.1 & fail-fast policy (v2.78.1)**: klip yang gagal saat pra-render (timeout jalur G-Labs, deadlock) otomatis diantrekan ulang ke durable worker, jadi item tidak lagi diam di `partial`. Menunggu jalur/polling G-Labs tidak dihitung sebagai percobaan (batas 5; error sementara 8). Penolakan kebijakan konten (`PUBLIC_ERROR_UNSAFE_GENERATION` / `START_FRAME_POLICY_REFUSED`) langsung gagal cepat (`attempt=1`) tanpa mengulang 5× dan menyinkronkan `start_frame_status` ke `failed`/`partial`; `sanitizeImagePrompt` di `lib/webhook-client.js` menormalisasi frasa pemicu `no rings, no bracelets, no watch` → `zero rings/watch/bracelets` serta menjaga frasa positif setelah `strictly`.
5. **Regenerasi**: ulang satu klip (`items/[itemId]/regenerate-t2i`) kini membawa klip lain yang sudah jadi ke revisi baru (hitungan tidak turun). `items/[itemId]/regenerate-start-frames` menerima `{"only_missing": true}` untuk membuat ulang hanya klip kosong; tanpa opsi itu tetap membuat ulang semua klip.
6. **Pantauan mesin**: `GET /api/v2/pillar-campaigns/scheduler-control` menampilkan `start_frame_worker` (last_tick, last_claim_at, stuck_recoveries) dan langkah penjadwal terlama. Pekerja start frame pulih sendiri bila satu putaran menggantung > 10 menit. Kirim produksi banyak video sekaligus tetap sebaiknya diberi jeda 10–15 menit (CFA sudah bertahap).
7. **Mode Tanpa VO (`no_vo`) & Guard Polling G-Labs (`lib/glabs-poll-guard.js`)**: Form & API Pillar mendukung `audio_engine_mode`, `no_vo_audio_bed`, dan `on_screen_text_mode`. Scheduler mencegah loop polling zombie pada item `workflow_status = 'completed'` (`shouldSkipZombiePillarPoll`), membatasi unduhan clip G-Labs dengan timeout 15 detik, dan menghentikan retry error jaringan sementara setelah batas percobaan (`GLABS_MAX_POLL_NETWORK_RETRIES = 6`).
8. **Shopee 2 Klip `Direct_Showcase` (`bridge_at_clip: 1`):** `PillarConfigurationForm.js` menyediakan opsi `Direct_Showcase`; `lib/prompts.js` dan `lib/kb/dynamic-story-curve.js` tidak lagi mencetak `PADA KLIP 1 s/d 1 (PRE-BRIDGING)` maupun `KLIP 2 SAMPAI 1`, dan `lib/start-frame-visual-qc.js` menilai Klip 1 unboxing (`hands_only`) serta try-on (`crop_below_neck`) sebagai `PRODUCT/HERO FRAME`.
9. **Infinite Scroll, Pencarian & Detail Bersih (v2.71.0):** Daftar kampanye (`/pillar-campaigns`) memakai paginasi server 20 kampanye per muat (`IntersectionObserver` + tombol fallback) melalui `listPillarCampaignsPaginated` dan 1 query batch `getPillarCampaignStatsMap` (menggantikan N+1 query stats), dilengkapi box pencarian nama/ID kampanye (`q`), filter status (`all`/`completed`/`failed`/`running`/`paused`), filter brand di server, serta *lazy load* `/api/product-agent` saat form dibuka. Halaman detail (`app/pillar-campaigns/[id]/page.js`) tidak lagi menampilkan 4 accordion *Info Konfigurasi* maupun panel *Finishing Pass Override & Live Preview*.
10. **Tampilan Waktu WIB (`GMT+7`, v2.72.0):** Parser OID `1114` di `lib/db-pg.js` dan helper `lib/date-wib.js` (`formatWibDateTime`, `formatWibTime`) memastikan seluruh `created_at` dan tick scheduler di daftar/detail Pillar ditampilkan dalam zona waktu `Asia/Jakarta` (WIB), bukan GMT+0.
11. **Gerbang Validasi Output Generate & Smart Resume ke `generate` (v2.75.0):** `processPillarGenerator` menjalankan validasi kelengkapan terpusat (`lib/opc-generation-validator.js`) + resolver 3-tingkat (`lib/opc-generation-repair.js`: Targeted Repair maks 2 klip/caption/VO, 1x Full Retry, dan Fail-Fast `[INCOMPLETE_GENERATION]` sebelum Start Frame T2I/TTS) serta menyinkronkan `t2i_prompts`, `i2v_prompts`, dan `t2v_prompts` secara seragam dengan `new_video_plan_json`. `resolvePillarItemSmartResumeStep()` (`lib/pillar-retry-helper.js`) dan auto-retry scheduler (`lib/campaign-scheduler.js`) otomatis mengarahkan item gagal akibat prompt hilang/cacat kembali ke tahap `generate`.

## Belum ada / batasan
- Belum ada integrasi otomatis dari Content Planner ke Pillar Campaign (harus manual ingest).

## Dokumen lengkap
`sot/menus/pillar-campaigns.md`, `sot/menus/STRATEGIC_PILLAR_CAMPAIGN.md`
