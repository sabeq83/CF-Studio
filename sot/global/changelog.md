# Changelog

## V2.83.1 — Hotfix HybridClipOverlayV1 4:5 Phone Spacing & Demo Clip Auto-Fill Guard (10/12/2026)
- Geser top_chip (top: 112) dan bingkai HP (py=178, vh=770) pada rasio 4:5 agar tidak menabrak BrandHeaderBar dan SubtitlePill
- Lewati auto-fill demo_clips pada scene counter_card, brand_cta, outro_cta, atau saat backdrop_variant diisi eksplisit

## V2.83.0 — Remotion Pro Polish v1 (11/11 Motion Skills) (10/12/2026)
- Integrasi penuh 11 skill motion graphics profesional ke ExplainerModularV1, HybridClipOverlayV1, dan ProductQuickSpecV1 tanpa breaking change
- Tambah Google Fonts PlusJakartaSans & Inter, BrandBackdrop 4 varian, CameraRig, KineticText, VectorIcon SVG draw, AnimatedCounter, UiMicroComponents, SFX WAV + AudioReactiveBars, auto-caption @remotion/captions + Whisper, dan aturan QA

## V2.82.1 — HybridClipOverlayV1 Phone Frame Mode & Top Chip (10/12/2026)
- Tambah dukungan media_mode phone_frame, backdrop_clip_url, dan top_chip (4:5 & 9:16) di HybridClipOverlayV1
- Tambah ALLOWED_MEDIA_MODES, validasi REMOTION_MEDIA_MODE_INVALID, audit Claim Guard top_chip, dan unit test render dual-ratio

## V2.82.0 — Mesin Carousel, Multi-Type Catalog, Static Ads & Remotion Modular v2 (10/12/2026)
- Tambah Mesin Carousel 2 Lapis (architectural_editorial_v1 x carousel_identities), dukungan Repliz album, Claim Guard, WCAG AA, dan Hard Approval Gate
- Tambah Multi-Type Product Catalog (physical_affiliate, digital_product, b2b_catalog) dengan guard lintas divisi serta Mesin Gambar Statis 4:5/1:1/9:16 dan ekspor Ad Creative Pack Drive
- Tambah Mesin Video Remotion Modular v2 (ExplainerModularV1, HybridClipOverlayV1, ProductQuickSpecV1) dual-ratio 9:16 & 4:5, integrasi TTS Studio, kontak-video.png, dan worker FIFO concurrency 1
- Tambah endpoint Operator/Web v2, UI Carousel & Studio di /carousel-studio, filter tipe produk di /products, kartu menu SOT, serta 13 MCP tools baru

## V2.81.4 — Hardening Operator Presets & MCP Model Normalization (10/12/2026)
- Normalisasi otomatis model video G-Labs pensiun pada API POST/PUT /api/v2/operator-presets, loader operator-presets, dan kontrak OPC termasuk veo_31_fast_relaxed
- Perbarui skema MCP cf_submit_custom_storyboard menjadi veo_31_lite, veo_31_lite_relaxed, dan omni_flash_12
- Tampilkan durasi klip preset aktual di ImportPlannerModal serta perketat regex scan migrasi re_multiplier_tasks

## V2.81.3 — G-Labs Model Alignment & KB Webhook Sync (10/12/2026)
- Jadikan nano_banana_2 default Start Frame dan fallback otomatis saat MODEL_RETIRED atau quota habis
- Tambahkan dukungan nano_banana_3 untuk stylized 3D dan multi-karakter menggantikan nano_banana_pro serta selaraskan model video ke veo_31_lite dan omni_flash_12
- Sinkronkan sot/global/WEBHOOK_INTEGRATION.en.md sebagai KB resmi G-Labs dan tambahkan migrasi data database idempoten

## V2.81.2 — Narrow Product Affiliate Link MCP Scope & Endpoint (09/12/2026)
- Tambahkan scope sempit product_research:link_affiliate ke preset paperclip_affiliate dan master_superadmin
- Tambahkan endpoint ketat POST /api/operator/v2/products/affiliate-link dan tool MCP cf_set_product_affiliate_link
- Tambahkan guard assertAllowedBrand pada route legacy brand-products

## V2.81.1 — Fix G-Labs Product Photo Model & Research Studio Retry (09/12/2026)
- Pisahkan product_photo_glabs_model dengan default nano_banana_2 agar foto produk tidak memakai nano_banana_pro
- Tambahkan dropdown Model Foto Produk G-Labs di Settings dan fallback otomatis saat model ditolak
- Ekspos studio_error dan studio_provider serta tambahkan tombol Retry Studio di /research dan Research MCP

## V2.81.0 — Otomasi Research Produk Tokopedia via MCP dan Isolasi Brand Operator (09/12/2026)
- Tambah adapter pencarian kata kunci Tokopedia server-side via Playwright/CDP pada antrean research_tokopedia serta deteksi captcha/blokir jujur
- Tambah endpoint /api/operator/v2/research/* dan 4 tool MCP (cf_start_product_research, cf_get_product_research_status, cf_list_product_research_candidates, cf_promote_product_research_candidates)
- Tambah kolom nullable allowed_brand_ids_json pada operator_credentials, scope product_research:run, preset Paperclip Affiliate, dan kontrol UI /settings/mcp-access

## V2.80.0 — TTS Studio ElevenLabs dan Akses MCP CF Studio (08/12/2026)
- Tambah penyedia ElevenLabs TTS Engine di /tts-studio beserta 14+14 voice persona ID/EN, pilihan model, Custom VoiceLab ID, Stability, Similarity Boost, serta semantic CSS tokens
- Perkuat isolasi multi-tenant tts_studio_batches, perbaiki fallback query tenant_settings, bug Path A, ekstensi .mp3, serta simpan audio ke public/uploads/tts-studio/
- Tambah endpoint /api/v2/tts-studio/* dan 5 tool MCP (cf_tts_list_voices, cf_tts_generate, cf_tts_list_batches, cf_tts_get_batch, cf_tts_regenerate_clip) serta update kartu menu dan unit test

## V2.79.0 — Label AI Content Repliz (FB Reel & YouTube) dan Sinkronisasi Persona Native Veo (04/12/2026)
- Default media_type reels untuk Facebook Reel serta is_ai_generated true lintas backend, Auto Pipeline, dan MCP
- Pengingat label AI manual pada UI PublishingScheduler dan notifikasi Telegram untuk Instagram serta Facebook non-Reel
- Sinkronisasi dialog dan persona TTS native_veo ke I2V prompt, perbaikan FFmpeg smart_sync No input specified, dan penjagaan workflow_status OPC/RE

## V2.78.1 — Hotfix Start Frame Unsafe Generation & Fail-Fast Policy (03/12/2026)
- Normalisasi frasa no rings, no bracelets, no watch ke zero rings/watch/bracelets di sanitizeImagePrompt agar tidak memicu PUBLIC_ERROR_UNSAFE_GENERATION di G-Labs
- Perbaiki regex strictly di lib/webhook-client.js agar tidak memotong frasa positif dan negasi zero marble veining
- Terapkan fail-fast pada error kebijakan konten G-Labs di lib/start-frame-worker.js dan sinkronkan start_frame_status
- Perbarui kartu menu pillar-campaigns.md serta tambah unit test

## V2.78.0 — Redesign CF Scheduling dan Arsip/Hapus Akun Publishing (03/12/2026)
- Perbarui UI /content-flow?view=publishing bergaya CF Publishing dengan filter dropdown Waktu (WIB), 4 KPI status (Published berdasarkan tanggal terbit aktual), 6 kartu platform, Ringkasan per Brand, dan Ringkasan per Produk
- Tambah agregasi PostgreSQL (platforms, brands, products) dan filter tanggal WIB pada listPublishingJobs serta kalender bulanan WIB
- Tambah fitur Arsipkan/Pulihkan dan Hapus Permanen aman dengan cek dampak jadwal/metrik CASCADE pada modal Status & Koneksi Akun Sosial Media
- Perbarui kartu menu content-flow.md dan tambah unit test repository

## V2.77.1 — Ekspor Laporan CSV Product Research (/research) (02/12/2026)
- Tambah endpoint GET /api/research/batches/:id/report.csv dengan session & isolasi tenant, kanonisasi URL Shopee & Tokopedia, deduplikasi, UTF-8 BOM, dan proteksi formula
- Tambah tombol Unduh Laporan CSV dan pemilih cakupan valid/published pada toolbar detail batch /research
- Tambah unit test dan integration test endpoint report.csv serta perbarui kartu menu research.md

## V2.77.0 — Gaya Video Dapur Hangat di Multiplier & Kompatibilitas VO + ASMR (02/12/2026)
- Tambah dukungan gaya visual warm_home_close_sequential dan preset multiplier_warm_home_asmr_omni4 pada Multiplier Lab, Auto Pipeline, serta Preset Manager
- Selaraskan T2I Start Frame, worker audio anti-dengung, dan framing Shot A-E pada pipeline Multiplier tanpa memutus Product Truth bridging
- Buka kompatibilitas gaya Dapur Hangat untuk mode Voice Over aktif (minimax_tts / native_veo) maupun Tanpa VO (no_vo) tanpa bentrok prompt
- Perbarui kartu menu multiplier-lab.md dan presets.md

## V2.76.0 — Gaya Video Resep Dapur Hangat (ASMR), Blender Utuh & Anti-Klip Hitam (01/12/2026)
- Tambah gaya visual warm_home_close_sequential (bidikan A-E dekat & runut), mode audio no_vo ASMR, dan preset sistem recipe_warm_home_asmr_omni4 serta UI Preset Manager
- Perkuat kelengkapan unit blender bermesin motor & tutup, perataan volume foley ASMR per klip anti-dengung, dan deteksi otomatis video hitam G-Labs dengan retry per klip
- Perbarui kartu menu presets.md dan auto-pipeline.md

## V2.75.0 — Gerbang Validasi Output Generate OPC & Smart Resume ke Generate (01/12/2026)
- Tambah validator kelengkapan output generate (VO, T2I, I2V, T2V, Caption) dan resolver 3-tingkat (Targeted Repair, 1x Full Retry, Fail-Fast sebelum Start Frame T2I/TTS)
- Sinkronkan parsed t2i/i2v/t2v_prompts dengan new_video_plan_json serta fallback lookup dan review_reason di processPillarGlabs
- Perbarui smart_resume (pillar-retry-helper.js) dan auto-retry scheduler agar output cacat diarahkan ke generate serta tegaskan kelengkapan klip di prompts.js
- Tambah unit test validasi/repair/smart_resume dan perbarui kartu menu pillar-campaigns.md

## V2.74.1 — Hotfix Metrik Filter Brand ContentFlow Publishing (01/12/2026)
- Terapkan filter brand, platform, akun, dan pencarian pada metricsQuery listPublishingJobs lintas OPC & non-OPC dengan batas hari WIB
- Sinkronkan dua arah tab brand atas ContentFlow dengan dropdown PublishingScheduler berbasis token normalisasi
- Tambah unit test filter metrik brand dan perbarui kartu menu content-flow.md

## V2.74.0 — CF Performance Analytics v2 & Caption TikTok Tanpa CTA Bio (30/11/2026)
- Isolasi brand tenant, jadwal dini hari bertahap, dan redesign UI CF Performance serta Publishing Stats
- Hapus ajakan CTA bio dan URL eksternal dari caption TikTok lintas prompt, formatter, dan sanitizer akhir publishing_jobs
- Pisahkan pengaturan tiktok_cta_mode pada Brand Profile, Auto Pipeline Schedule, dan MCP serta audit preset outro

## V2.73.0 — Product Research v2 & Bridge Ekstensi Chrome (30/11/2026)
- Tambah halaman /research dan REST API bridge untuk CF_Extension_v2 (Manual Review Pre-Studio & Full Automatic)
- Tambah layanan Copywriter Gemini bervalidasi ketat dan antrean foto katalog putih G-Labs/Studio dengan polling otomatis
- Tambah photo dock ringkas, click-to-zoom lightbox, update item di tempat tanpa kedip, serta kartu menu /research

## V2.72.0 — Dashboard Statistik Produksi & Perbaikan Tanggal WIB (29/11/2026)
- Ganti halaman /dashboard menjadi Statistik Produksi terpadu lintas engine (Pillar, Multiplier, Auto Pipeline, Recipe Labs, RE Campaign) berbasis waktu WIB
- Tambah API GET /api/v2/dashboard/production-stats (JSON & export CSV) terisolasi tenant dan RBAC brand dengan penyamaran label Mesin Render Visual
- Tambah parser PostgreSQL OID 1114 di lib/db-pg.js & helper lib/date-wib.js agar timestamp naive Etc/UTC tidak bergeser -7 jam
- Perbarui tampilan tanggal ke WIB (GMT+7) pada Pillar, Multiplier, Recipe Labs, dan RE Campaign serta perbarui kartu menu dashboard, pillar-campaigns, dan multiplier-lab

## V2.71.1 — Hotfix Infinite Loop Remotion & PG BIGINT Flags (29/11/2026)
- Simpan path relatif /rendered/ di jalur Remotion & gunakan resolvePublicAssetPath di scheduler dan FFmpeg
- Gunakan isDbFlagOn/isDbFlagOff untuk flag BIGINT PostgreSQL (enable_glabs, enable_ffmpeg, enable_tts, enable_social_post)
- Tambahkan await yang terlewat, batasi preset brand_explainer_remotion ke brand_editorial, dan symlink public/rendered di atomic deploy

## V2.71.0 — Pembersihan Detail Kampanye & Infinite Scroll Multiplier / Pillar (29/11/2026)
- Hapus 4 accordion Info Konfigurasi pada halaman detail Multiplier, RE Campaign, dan Pillar Campaign (serta panel Finishing Pass Override di Pillar)
- Tambah paginasi server 20 kampanye per muat dengan mode summary agregasi SQL untuk Multiplier dan batch stats untuk Pillar
- Tambah Infinite Scroll (IntersectionObserver), filter status (Completed/Failed/Running/Paused), dan box pencarian nama/ID kampanye di Multiplier & Pillar
- Perbarui kartu menu multiplier-lab, pillar-campaigns, dan re-campaigns

## V2.70.1 — Tool MCP Retry Non-Multiplier (cf_retry_pipeline_job) (29/11/2026)
- Tambah tool MCP cf_retry_pipeline_job dengan auto-routing untuk cst_*/opc_*, ocj_*/opj_*, dan UUID antrean Auto Pipeline
- Tambah endpoint POST /api/v2/pillar-campaigns/[id]/retry dengan smart_resume, proteksi vo_claim_blocked/vo_quality_blocked/creative_review, serta isolasi tenant pada item trigger
- Tambah endpoint retry operator job dan pemulihan force RE campaign serta integrasi skill cf-recovery-monitor

## V2.70.0 — Mode Visual Only Placement & Kontrol VO Product Mention di Multiplier (28/11/2026)
- Tambah bridging_mode visual_only_placement dengan kunci visual & reference_images di seluruh klip dan VO non-komersial
- Tambah kontrol vo_product_mention (full, cta_only, none) lintas prompt builder, story curve, affiliate CTA, worker, & auto-repair TTS
- Tambah dukungan pilihan mode & dropdown di Preset Manager, Multiplier Form, API v2, Auto Pipeline, serta MCP cf_create_multiplier_video
- Perbarui kartu menu presets & multiplier-lab serta tambah unit test regresi

## V2.69.0 — Mode Shared Staggered Start Frame & Fix Approval TTS Gate (28/11/2026)
- Tambah mode shared_staggered dengan Submit Stagger Gate atomik di PostgreSQL untuk Start Frame berfoto produk (OPC, Review Worker, & Multiplier)
- Tambah pengaturan Jalur Foto Produk & Jeda Antar-Submit (5-60 detik, default exclusive) di Settings API & UI
- Perbaiki approval Pillar Campaign agar membersihkan scheduler_pause_at='tts' dan meloloskan item approved ke tahap TTS

## V2.68.0 — Poster Infografis Resep 9 Template Hero Dominan & Recipe Library (28/11/2026)
- Mode Poster Infografis Resep satu halaman pada Recipe Labs & Auto Pipeline dengan 9 layout Hero dominan ~40% dan mode auto_rotate
- Dukungan sumber Recipe Library (curated_recipes lock, original_title & state adonan kumulatif, Stage 2 Hero reference lock, plus rasio G-Labs selaras orientasi Hero)
- Penamaan file poster dinamis (<nama_resep>_<kode_kampanye>.jpg), pemendekan judul otomatis, brand watermark anti-clip, kebijakan foto makro tanpa tangan, & kirim media_type image ke Repliz
- Hapus checkbox legacy Facebook Page di Auto Pipeline, default kolom topik kosong, & perbarui kartu menu Recipe Labs dan Auto Pipeline

## V2.67.1 — Hotfix Kunci Edit USP Manual & Kategori (27/11/2026)
- Kunci raw_response.usp_source=manual saat USP diedit via PUT UI/JSON atau usp_approved=true tanpa menimpa penanda lain
- Jaga kategori lama yang sudah terisi saat USP terkunci selama AI enrichment
- Perbarui kartu menu Product Database dan tambah unit test regresi

## V2.67.0 — Kunci USP Disetujui & Tautan Brand MCP (27/11/2026)
- Tambah alat MCP cf_link_product_brand untuk tautan afiliasi per brand tanpa menimpa link global
- Tambah parameter usp_approved pada cf_add_product untuk mengunci USP yang sudah disetujui pengguna via raw_response.usp_source=manual
- Perbarui kartu menu Product Database

## V2.66.0 — Halaman Publik Katalog Link Affiliate (/aff) (26/11/2026)
- Tambah halaman front-end publik /aff tanpa login (mobile-first, 1 kartu 1 brand, thumbnail 64x64, tombol Salin Link Aff)
- Tambah filter Brand Profile dropdown dan kotak pencarian full-width dengan tema Light/Dark semantic tokens
- Tambah API publik /api/public/affiliate-catalog dan /api/public/affiliate-catalog/image dengan isolasi tenant dan path traversal guard
- Arsipkan implementation plan ke catatan-kerja/rencana/

## V2.65.1 — Fix Startup Cache Race pada Cleanup Worker Drive Staging (26/11/2026)
- Tunggu ensureDbCachesLoaded sebelum tick cleanup awal agar kredensial Google Drive terbaca saat startup

## V2.65.0 — Cleanup Otomatis Berbasis Status & Deduplikasi Drive Staging Repliz (26/11/2026)
- Pembersihan file staging Drive/R2 berbasis status (published 2j, cancelled 1j, failed/needs_review 3h)
- Ref-counting lintas sibling job dan perbaikan multi-tenant cleanup worker
- Deduplikasi upload 1 file per video lintas platform via appProperties.mediaKey
- Perbarui kartu menu content-flow dan arsipkan rencana

## V2.64.2 — Fix Retry TTS Duplicate PK & FFmpeg 8.x Audio Concat (25/11/2026)
- Upsert idempoten tts_studio_batches & tts_studio_clips pada lib/db.js agar retry TTS tidak crash PK
- Reuse klip TTS valid di disk saat retry di handleAudioGeneration untuk hemat kuota
- Normalisasi concat audio FFmpeg (aresample=44100 + stereo MP3) via concatAudioClipsToFile di Multiplier & Scheduler

## V2.64.1 — Pemulihan Task Macet, Approve Multiplier, & Fix Cluster Health MCP (25/11/2026)
- Tambah cabang mul_* pada cf_approve_job ke POST /api/v2/multiplier/[id]/approve
- Tambah parameter opsional force & stage pada cf_retry_multiplier_task via resolveMultiplierStageRetryTarget
- Tambah status scheduled & needs_review pada cf_list_publishing_jobs
- Perbaiki serialisasi JSON cf_get_cluster_health agar tidak mengembalikan objek Timeout

## V2.64.0 — Notifikasi Telegram Per Brand (Forum Topic & Digest Multi-Platform) (25/11/2026)
- Tambah tabel brand_notification_preferences dan studio_notification_outbox untuk rute Telegram per brand berbasis Forum Topic
- Tambah brand-notification-service dengan fallback token/chat_id tenant, fail-open enqueue, dan agregasi 1 pesan gabungan multi-platform Repliz/tayang
- Hook notifikasi ke Auto Pipeline, Publishing Worker, dan Content Automations (awaiting_approval) serta pemrosesan outbox di worker 10 detik
- Tambah REST API, modal Notifikasi Telegram Per Brand dengan editor Bot & Chat ID Tenant di Brand Profiles, serta 3 MCP tools baru

## V2.63.1 — Hotfix Listener Port 7030 Remote MCP di PM2 (25/11/2026)
- Pastikan apps/mcp/server.mjs mendeteksi pm_exec_path dan symlink realpath saat dijalankan PM2
- Setel exec_mode fork untuk maknaflow-staging-mcp di ecosystem.macmini.config.cjs agar port 7030 aktif mendengar request

## V2.63.0 — Distribusi MCP Multi-PC dengan Privilege Tenant Terbatas (25/11/2026)
- Tambah kolom allowed_tenant_ids_json, allowed_tools_json, expires_at, last_used_at, dan notes pada operator_credentials
- Terapkan validasi tenant allowlist (403 TENANT_FORBIDDEN), scope guard /api/v2/* (403 OPERATOR_SCOPE_FORBIDDEN), dan token expiration
- Dukung Bearer token per-operator di Remote HTTP /mcp serta blokir file_path dan photo_file_path pada mode remote
- Tambah API admin dan halaman UI Settings -> Akses MCP & Operator (/settings/mcp-access) khusus superadmin dengan fallback salin clipboard non-HTTPS
- Perbarui kartu menu mcp-access dan users-tenants

## V2.62.2 — Hotfix Faceless Camera Optics & Crop Lock Multiplier (25/11/2026)
- Perbaiki mapping opticsFromVI untuk forearms_and_hands dan first_person agar tidak jatuh ke eye-level medium shot
- Tambah positive Framing Lock & Camera Lock tahan sanitizer pada T2I dan I2V Multiplier dengan guard aman NutriBake & DapurBotani

## V2.62.1 — Hotfix Wardrobe Lock & Audio Muxing Multiplier (25/11/2026)
- Kunci 1 warna solid deterministik dari wardrobe.palette per baris kampanye Multiplier tanpa membatasi warna antar-video
- Pertahankan combined_audio_path pada update-creative & polling UI serta pulihkan file audio gabungan dari disk sebelum fallback concat bisu

## V2.62.0 — Pemisahan Jadwal Produksi & Publishing Auto Pipeline (25/11/2026)
- Tambah kolom publish_date, publish_day_offset, dan last_run_target_date pada auto_pipeline_schedules
- Perbarui repository, validasi HTTP 400, scheduler runner timezone dinamis, dan run-now H-1
- Dukung generation_date, publish_date, dan publish_day_offset pada API dan MCP cf_create/update/list_schedules
- Perbarui UI form, tabel, dan kalender Auto Pipeline untuk jadwal produksi vs tayang terpisah

## V2.61.0 — VI & Preset Shopee 2 Klip Direct Showcase (Unboxing & Try-On) (24/11/2026)
- Tambah 2 System VI shopee_unboxing_pov_hands dan shopee_tryon_faceless_fit
- Tambah 2 Operator Preset shopee_2clip_showcase_vo dan shopee_2clip_showcase_no_vo serta opsi UI Direct_Showcase
- Perbaiki kurva cerita 2 klip, zona intro Klip 1, dan guard bridgeAtClip=1 di dynamic-story-curve, bridge-prompt-zones, dan prompts.js
- Pertahankan modest_hands_active pada metaphor-policy & start-frame-visual-qc untuk Klip 1 produk
- Perbarui 5 kartu menu terdampak

## V2.60.0 — Zero-Human Home & Living, Mode Tanpa VO, Smart Resume Multiplier & Guard Polling G-Labs (24/11/2026)
- Tambah Visual Identity zero_human dan 2 system VI Home & Living lengkap dengan metadata label
- Tambah mode audio_engine_mode no_vo dan on_screen_text_mode di Auto Pipeline, Multiplier, Pillar, RE, dan Preset
- Tambah Smart Resume Retry, tracking failed_stage, idempoten T2I, timeout T2I 120s, dan fix filtergraph SFX Multiplier
- Tambah lib/glabs-poll-guard.js untuk timeout download 15s, batas retry jaringan, dan cegah zombie poll Pillar
- Perbarui kartu menu terdampak

## V2.59.0 — Konsistensi Foto Produk Bridging Multiplier, Identity Lock T2I & UI Preview (24/11/2026)
- Hormati active_photo produk via resolver terpusat product-photo-policy dan product-reference-resolver
- Terapkan kontrak Identity Lock, subject wrapper, expected_reference_sha256s, webhookOverride, dan sanitasi non-bridging pada T2I Multiplier
- Tambahkan pratinjau foto referensi BridgingProductReferenceCard di Auto Pipeline, Multiplier Form, dan Multiplier Lab
- Perbaiki zoneOf, safeJsonParse, dan empty-state halaman detail Multiplier Lab
- Perbarui kartu menu auto-pipeline dan multiplier-lab

## V2.58.1 — Hotfix Tombol 1-Klik Auto Pipeline (Multiplier & All Types) (24/11/2026)
- Isolasi tenant blueprint Multiplier pada route autonomous-pipeline
- Feedback validasi inline saat prasyarat form Auto Pipeline belum lengkap
- Endpoint status polling recipe_labs /api/v2/recipes/autonomous-pipeline/status
- Perbarui kartu menu auto-pipeline

## V2.58.0 — Blueprint-Product Smart Matcher, promo_role & Autopilot 2+2 (23/11/2026)
- Tambah klasifikasi promo_role (alat_dapur, bahan_resep, lainnya) dan sinkronisasi otomatis ke matcher
- Tambah engine indeks blueprint_product_matches serta UI Deconstruct Lab, Multiplier Labs, dan Auto Pipeline
- Tambah mode jadwal Auto Smart Match 2+2 anti-duplikat dan perluasan tool MCP

## V2.57.13 — Pengaman Auto-Repair VO Kosong & Fallback Key Dinamis Multiplier (23/11/2026)
- Tambah fallback regex pencocokan key VO dinamis di extractSceneVoText
- Tambah 1x auto-repair otomatis untuk adegan VO kosong saat remaking sebelum T2I/TTS
- Tahan task di waiting_approval dengan pesan jelas bila VO masih kosong setelah auto-repair

## V2.57.12 — Hotfix Normalisasi VO Multiplier & Sinkronisasi Simpan (23/11/2026)
- Normalisasi alias dan typo key VO Gemini (termasuk narrating_transcript) menjadi narration_transcript dan narration
- Sinkronkan field narration dan narration_transcript saat simpan editan di Multiplier Labs (update-creative)
- Baca editan narration di worker TTS, filter klaim pre-TTS, Native Veo, dan export Markdown dengan guard error VO kosong

## V2.57.11 — Opsi Campaign Multiplier & Recipe Labs di Preset Manager (23/11/2026)
- Lengkapi opsi campaign_kinds (multiplier_campaign & recipe_labs) di form Preset Manager saat buat/edit/clone preset
- Sertakan multiplier_campaign saat Simpan Form sebagai Preset di Multiplier Labs
- Perbaiki fallback preset key Video Multiplier dan tambahkan petunjuk cepat ke Preset Manager di Auto Pipeline

## V2.57.10 — Alat MCP cf_start_deconstruct (23/11/2026)
- Alat MCP baru untuk memulai dekonstruksi aset yang sudah diingest
- Pemeriksaan status sebelum antre
- Tes paritas MCP

## V2.57.9 — Finalisasi Layout Mobile Tahap 3: Seluruh 16 Modul Tersisa (21/11/2026)
- Penguatan CSS Sistemik: Proteksi tabel universal bebas overflow (`display: block`, `max-width: 100%`, `overflow-x: auto`), modal & drawer otomatis bertransformasi menjadi bottom sheet (`.modal-backdrop-responsive`, `border-radius: 20px 20px 0 0`, `max-height: 92dvh`), serta pengamanan input, select, dan textarea (16px font, `max-width: 100%`, `min-width: 0`).
- Modul Planning: Responsivitas penuh pada Content Planner, Recipe Library, Deconstruct Lab, Preset Manager, Visual Identity Studio v2, Universe Manager, dan Brand Profile Manager. Modal builder dan starter picker terkonversi menjadi bottom sheet.
- Modul Workflow: Responsivitas Threads Labs, RE Campaign, Pillar Campaign, Recipe Labs, Multiplier Labs, dan Product Bridging. Form konfigurasi kampanye dan detail halaman mengeliminasi padding inline 32px yang memicu overflow horizontal.
- Modul Tools & Publishing: Recipe Exporter, Video Studio (grid 1 kolom Remotion Explainer di tablet dan HP), dan TTS Standalone Studio (container responsif 1 kolom dengan padding semantik).
- Modul System: Settings umum, User Management (modal edit user dan ubah password bottom sheet), serta Tenant Management (modal hak modul menu bottom sheet).
- Verifikasi Kluster & Staging: Teruji bebas regresi dengan `test-cluster-health.js` dan kompilasi Next.js 100% valid.

## V2.57.8 — Pemolesan Layout Mobile Tahap 2: Prioritas 1 & 2 (21/11/2026)
- Dashboard (/dashboard): Padding semantik mobile, 4 metrik eksekutif 2 kolom, quick launchpad 2 kolom sentuh 44px, recent items & progress publikasi 1 kolom vertikal
- Auto Pipeline (/auto-pipeline): Header fleksibel anti-overflow, form section responsif, proteksi field Brand, Preset Video, dan Mode Eksekusi 1 kolom penuh di mobile, opsi select text-overflow ellipsis, dan tab navigasi vertikal di layar HP
- ContentFlow Hub (/content-flow): Filter bar multi-level 1 kolom di HP, kartu video feed adaptif vertikal, dan bilah aksi massal melayang di atas bilah bawah navigasi
- Radar Produk (/product-radar): Filter bar kurasi chip responsif dan drawer detail kandidat TeleRadar otomatis menjadi bottom sheet di layar <= 640px
- Database Produk (/products): Grid katalog produk anti-bocor horizontal dan modal dialog tambah/edit produk & ganti foto AI terkonversi menjadi bottom sheet

## V2.57.7 — Fondasi Bersama Layout Mobile CF Studio (21/11/2026)
- Tiga breakpoint responsif: Desktop (>1024px utuh), Tablet (641-1024px), dan HP (≤640px)
- Komponen MobileNav bersama di dalam Sidebar: Bilah Atas (52px), Drawer menu akordeon (100dvh), dan Bilah Bawah (56px) 4 tujuan utama
- Aturan pelindung global: grid inline dipaksa 1 kolom kecuali kalender 7 hari dan stats mini 2 kolom
- Modal responsif otomatis menjadi bottom sheet di layar HP (lebar 100%, max-height 92dvh)
- Wadah gulir lokal tabel bebas geser samping dan touch target minimum 44px

## V2.57.6 — Opsi Foto Profesional Siap Pakai pada Modal Ganti Foto Produk (20/11/2026)
- Opsi langsung pasang foto profesional tanpa rembg dan AI
- Update database instan status approved tanpa queue
- Unit test regresi dan mockup interaktif produk

## V2.57.5 — Perbarui Alamat Repo di SOP (20/11/2026)
- Alamat repository di SOP rilis dan SOP deployment atomic diganti dari maknaflow.git ke sabeq83/CF-Studio.git

## V2.57.4 — Abaikan Folder Peta Graphify di Git (20/11/2026)
- Folder graphify-out (peta kode hasil graphify) ditambahkan ke .gitignore agar tidak ikut ter-commit

## V2.57.3 — Sinkronisasi Kurasi Radar Produk ke Database Produk (20/11/2026)
- Penerusan deskripsi dan USP kurasi ke antrean scraper melalui metadata_overrides
- Proteksi kunci manual USP pada background AI Enrichment
- Sinkronisasi instan edit kurator ke katalog jika kandidat sudah terhubung

## V2.57.2 — Perbaikan Tombol URL Kurator Radar Produk (19/11/2026)
- Tombol Simpan & Tandai Terverifikasi kini memverifikasi URL riset saat kolom kosong (label Verifikasi URL Riset)
- URL riset hasil pencarian (Terdekat) tetap wajib diganti URL listing
- URL ketikan yang belum disimpan diberi penanda, ikut tersimpan saat Simpan Edit Kurator, dan disimpan dulu sebelum Masukkan ke Database Produk
- Pesan sukses/gagal tampil menetap di bawah tombol

## V2.57.1 — Perbaikan ReferenceError normalizeUrl pada Scraper Produk (19/11/2026)
- Memperbaiki ReferenceError normalizeUrl menjadi normalizeProductUrl saat menyimpan produk baru ke Database Produk
- Test regresi jalur insert produk baru dan mapping URL afiliasi
- Perbarui kartu menu products dan product-radar

## V2.57.0 — MCP Universe Reference Manager & Character Lock (19/11/2026)
- 10 Tool Baru MCP Universe & Character Lock (cf_list_universes, cf_get_universe, cf_create_universe_character, cf_update_universe_character, cf_list_reference_assets, cf_upload_reference_asset, cf_approve_reference_asset, cf_reject_reference_asset, cf_link_visual_identity_universe, cf_preflight_character_lock)
- Mode Character Lock strict dengan allowlist character_keys tanpa fallback diam-diam dan proteksi REFERENCE_NOT_RESOLVED
- Approval aset referensi aman dari race condition dengan SELECT FOR UPDATE, validasi expected_sha256, dan invalidasi cache manifest otomatis
- Upload aset referensi mendukung dedup SHA-256 otomatis dan batas dimensi 4096px / 16 MP
- Endpoint audit universe-link dan character-lock-preflight untuk validasi pra-produksi

## V2.56.1 — Isolasi Tenant Universe (19/11/2026)
- Manifest Universe dibatasi per tenant
- ID karakter/Universe tidak bisa ditimpa data kiriman

## V2.56.0 — Radar Produk TeleRadar Lengkap (Kurasi, Bulk Approval, Tren Lintas Minggu, Skor Peluang, Bot & MCP) (19/11/2026)
- Menu Radar Produk (/product-radar) terisolasi dari katalog & kampanye
- Bulk approval hingga 50 item dengan pratinjau Valid/Duplikat/Tertahan & antrean 1-per-1
- Perbandingan tren lintas minggu & Skor Peluang transparan 0-100
- API operator bot Telegram & tool MCP Radar dengan guard cf_add_product

## V2.55.0 — Scraper Galeri Rubrik E-Commerce & Enrich Multimodal Vision (19/11/2026)
- Scraper galeri >= 5 kandidat >= 600px, rubrik e-commerce longgar (S5-S6)
- Fallback clean needs_review, crop 10% + bypass rembg latar putih (S7-S8)
- Enrichment retryable memakai isRetryableGeminiError saat gagal (S9)
- Enrich AI Multimodal Vision & deteksi kemasan dari foto dengan kunci edit manual

## V2.54.1 — Pemulihan Start Frame Otomatis (18/11/2026)
- Klip gambar awal yang gagal saat pra-render diantrekan ulang otomatis
- Menunggu antrean/polling G-Labs tidak dihitung sebagai percobaan gagal
- Ulang satu klip membawa klip yang sudah jadi (hitungan tidak turun)
- Regenerasi start frame mendukung only_missing
- Pekerja start frame pulih sendiri bila menggantung + status di scheduler-control
- Perbaikan pelepasan koneksi ganda yang menutupi deadlock

## V2.54.0 — Batch Scraper Aktif Kembali (18/11/2026)
- Tombol Batch Scraper aktif, maks 50 URL/CSV
- CSV tidak menimpa link afiliasi kosong
- Aturan data rumpang disatukan (S3)
- Kegagalan foto studio tercatat (S5)
- Maksimal 1 job scraper berjalan (S6)

## V2.53.0 — Foto Scraper Square & Tombol Manual GPT Image 2 (18/11/2026)
- Generative polish scraper diubah ke nano_banana_2 rasio 1:1 (square)
- Tombol manual Ulangi dengan GPT Image 2 di Jendela Banding (1 produk, konfirmasi kuota ChatGPT)
- Pelacakan model foto aktif & sebelumnya (photo_model, previous_photo_model) serta pemulihan saat revert
- Helper OpenAI GPT Image 2 (/api/openai/generate) tanpa fallback diam-diam & perbaikan unduh getFileUrl(file, taskId)

## V2.52.0 — Truth Bahasa Inggris, Kartu Produk Baru, Jendela Banding & Revert Foto (17/11/2026)
- Product Truth & Geometric Truth kini dalam bahasa Inggris baku untuk stabilitas video DNA AI
- Penjaga bahasa ensureEnglishProductTruths & skrip translate-product-truths (dry-run ready)
- Kartu produk baru dengan default foto bersih, sakelar Asli / Hasil AI lokal, badge pojok status, dan tombol Enrich AI
- Jendela Banding foto Asli vs Hasil AI berdampingan dengan aksi Setujui, Ganti Foto, Ulangi Generate, dan Tolak pakai foto sebelumnya
- Penyimpanan foto bersih sebelumnya ke kolom previous_clean_photo_url dan aksi revert_previous
- Pratinjau hanya-baca foto Asli dan Hasil AI di tab Foto & AI modal detail produk

## V2.51.0 — Hapus Instant Factory/Sheets Autopilot & Model AI Terpusat di Settings (17/11/2026)
- Menghapus fitur usang Instant Factory dan Sheets Autopilot beserta UI, endpoint API, scheduler, dan arsip dokumentasi terkait
- Memusatkan pemilih model Gemini teks dan vision ke menu Settings tenant lewat resolveModelChain dengan peran primary, light (gemini_model_light), dan vision
- Menambahkan dropdown Model ringan (tugas kecil) serta memperbarui keterangan Smart Routing dan menghapus model mati gemini-1.5-flash-8b / gemini-1.5-flash
- Melengkapi cadangan waterfall penuh di seluruh pemanggil teks/vision dan membedakan error MODEL_BUSY (503) dari QUOTA_EXHAUSTED (429)
- Memperbaiki pencatatan kuota key pool ke model aktual yang dipanggil

## V2.50.4 — Hotfix Scraper Foto Produk: Foto Clean, Deteksi 404, Validasi URL & Tenant MCP (17/11/2026)
- Perbaikan fatal processCleanInputPath is not defined
- Deteksi halaman 404 dan endpoint status scraping
- Validasi URL gambar dan decode entitas HTML
- Penerusan tenant_id sesi MCP ke job scheduler

## V2.50.3 — Link Instagram Asli dari Repliz (17/11/2026)
- Link post Instagram yang dipublish lewat Repliz kini diambil dari Repliz Get One Content (shortcode resmi, mis. instagram.com/p/Df0ukAtnJO2/), menggantikan link susunan sendiri dari ID angka yang tidak bisa dibuka
- Fungsi baru getReplizContent dan normalizeInstagramPermalink di lib/repliz-client.js; gagal mengambil link tidak menggagalkan job (tetap memakai link lama)
- Skrip backfill scripts/backfill-instagram-permalink.mjs (dry-run default, --apply untuk menulis) untuk memperbaiki link Instagram lama di publishing_jobs dan content_flow_items
- Dipakai notifikasi Telegram CF Autopipeline "Sudah tayang + link post"

## V2.50.2 — Character Lock untuk Custom Storyboard (CFA) (17/11/2026)
- Snapshot Visual Identity kini disimpan pada kampanye custom storyboard sehingga Character Lock (gambar acuan karakter Universe) aktif untuk jalur CFA
- Pengaman: VI default tidak tersimpan bila id VI tidak ditemukan
- Versi VI tidak lagi di-hardcode 1
- Unit test baru tests/custom-storyboard-character-lock.test.js
- Dokumen kerja Week 2 PT GIM (usulan VI multi-latar, draf brand profile, riset kata kunci, instruksi, cadangan)

## V2.50.1 — Kartu Konteks Menu & Perapian Folder (17/11/2026)
- Kartu konteks ringkas untuk 22 menu + peta menu
- Dokumen kerja dan skrip scratch dipindah ke folder terstruktur
- Tanpa perubahan perilaku aplikasi

## V2.50.0 — Video Studio Finishing Render Engine (16/11/2026)
- Integrasi 8 template finishing & Playwright overlay
- Dukungan audio upload Mode A single & Mode B per-clip
- Sistem slot render bersama mengalah ke produksi
- AI plan generator dan validator finishing

## V2.49.2 — Revisi 01 Scraper Foto Produk & Review UI (16/11/2026)
- Pencegahan audit bloat raw_response dan skrip fix-photo-audit-bloat
- Perbaikan penentuan status kegagalan needs_review pada foto
- Preservasi foto lama dan suffix timestamp pada refresh
- Preservasi kemasan botol dan kotak utuh pada AI crop
- Endpoint photo-review dan photo-replace multi-opsi
- Antarmuka peninjauan foto dan modal ganti foto 3-tab

## V2.49.1 — Perbaikan Scraper Foto Produk E-Commerce Bersih (16/11/2026)
- Scraper galeri foto Tokopedia DOM dan CDN baru
- Pemilihan foto bersih via Gemini Vision menolak foto berwajah dan infografis
- Smart spatial crop selalu aktif untuk produk baru
- Flag refresh_photo untuk pembaruan foto produk lama tanpa timpa metadata
- Perbaikan reference image Data URI G-Labs

## V2.49.0 — Finishing Satu Fokus, Skin General & Babak Natural (16/11/2026)
- Arsitektur Satu Fokus R1-R6 dengan Layer Scheduler dan proteksi tabrakan teks
- 6 Skin General Bebas Brand & Tokenized 100% var(--fx-*)
- Babak Natural Problem Solution tanpa nomor bulat dan tanpa bar kaku
- Eliminasi Hex di 8 Template HTML (Zero Hex & Safe Zone 15cqw)
- Migrasi finishing_skin & default_finishing_template di brand_profiles dev & staging

## V2.48.24 — Fix Multiplier per-clip location & optics for planner_driven VI (16/11/2026)
- Dynamic per-clip location and optics for planner_driven VI
- Strict anti-branding when bridging is none
- Preserve location_en in storyboard schema

## V2.48.23 — Fix 4 Celah CF Studio untuk CFA (platform_titles, compact storyboard, filter preset/VI, cancel cst) (15/11/2026)
- Dukungan platform_titles di publishing contract dan service
- Mode ringkas dan pelaporan error di cf_get_storyboard_status
- Filter brand dan query pada cf_list_presets dan cf_list_visual_identities
- Fitur pembatalan custom storyboard cst via PATCH dan tool cf_cancel_storyboard

## V2.48.22 — Fix topicComplianceSection di Custom Storyboard gemini_engineer (15/11/2026)
- Destructure topicComplianceSection pada buildCustomStoryboardPromptEngineerPrompt di lib/prompts.js
- Simpan error reason ke review_reason saat generator storyboard gagal di lib/scheduler-processors.js
- Tambah verifikasi regresi test untuk custom storyboard prompt engineer

## V2.48.21 — Perbaikan Preset Bridging & Story Arc Auto Pipeline (15/11/2026)
- Filter preset brand wajib penuhi kecocokan campaign_kinds untuk cegah kebocoran preset editorial ke produk
- Dropdown Auto Pipeline dikelompokkan dengan optgroup dan label spesifikasi bridging eksplisit
- Adaptive Story Arc dinamis membaca konfigurasi product_bridging preset terpilih
- Audit trail preset_key dan bridging_summary ditambahkan pada endpoint batches dan tabel riwayat

## V2.48.20 — Update CTA Template Finishing & Prompt ke CEK KERANJANG / ORDER NOW (15/11/2026)
- Ubah CTA Template Finishing di resolveCtaAndSavePrompt menjadi CEK KERANJANG (ID) dan ORDER NOW (EN)
- Ubah fallback CTA Remotion & Video Studio dari Cek Keranjang Kuning ke Cek Keranjang
- Bersihkan contoh & placeholder keranjang kuning pada prompt AI, KB, preset, UI form & test snapshot

## V2.48.19 — Block generic product and packaging on non-bridging clips (15/11/2026)
- Teruskan jadwal bridging ke Content Planner resep agar scene non-bridging bebas kemasan
- Tambah sanitizer Food Truth dan istilah kemasan deterministik pada Recipe Production Adapter dan Start Frame Gateway
- Tambah regression test untuk reproduksi kasus opc_261115_ghu8bo

## V2.48.18 — Fix PostgreSQL 42P18 error on manual recipe product selection (15/11/2026)
- Pisahkan query manual resolver berdasarkan brandId tanpa (? IS NULL)
- Pastikan mode manual selalu mengaktifkan bridging_mode select_existing di UI dan engine

## V2.48.17 — Support legacy photo_url fallback in campaign product reference resolver (15/11/2026)
- Fallback cleaned_photo_url/photo_url/generated_photo_url saat active_photo bukan canonical clean/raw
- Tambah regression test untuk produk migrasi OPC di Start Frame request

## V2.48.16 — Fix recipe campaign product bridging & auto-match katalog (15/11/2026)
- Tambah resolver auto-match produk aktif brand untuk recipe_campaign
- Propagasi product_bridging preset ke ingest, creative adapter, dan Start Frame
- Tambah UI kontrol Auto Katalog / Manual / Tanpa Produk di Auto Pipeline

## V2.48.15 — Fix start-frame worker jsonb CASE type mismatch and T2I Data URI reference encoding (15/11/2026)
- Fix CASE request_json jsonb vs text type mismatch in lib/start-frame-worker.js
- Add readLocalImageDataUrl in lib/base64-image-reference.js and use Data URI encoding across Multiplier regenerate-start-frames, regenerate-t2i, and sheets-autopilot repair-clip
- Add regression assertions in tests/base64-image-reference.test.js

## V2.48.14 — Fix leading-slash web path resolution in character reference resolver (15/11/2026)
- Fix fileToBase64 in cartoon-reference-resolver.js so /uploads/... web paths fall back to <cwd>/public
- Add regression test for leading-slash upload paths in start-frame-model-selection.test.js

## V2.48.13 — Selectable Start Frame G-Labs model and V-1 dialog mockup (15/11/2026)
- Select nano_banana_pro for stylized 3D or multi-character Start Frames with quota fallback logging and model-aware fingerprint
- Add V-1 public/mockup_dialog_karakter.html preview for dialog and voice cast settings

## V2.48.12 — Preserve approved item state across start frame checkpoint completion (15/11/2026)
- Preserve review_state=approved and workflow_status=production_processing in finalizeStartFrameCheckpoint when an approved item finishes Start Frames

## V2.48.11 — Fix deferred start frame checkpoint, approval pause gate preservation, and 3D VI allocation (15/11/2026)
- Defer start_frame_status checkpoint as pending during creative review instead of failing
- Preserve voice_segments and post-storyboard pause gates (visuals/tts/ffmpeg) in approvePillarCampaignItem
- Keep all clips stylized_3d_character when stylized 3D character VI has legacy mode_routing

## V2.48.10 — Fix autonomous pipeline preset VI and audio segment hydration (15/11/2026)
- Avoid overwriting preset visual_identity_preset_id with null in autonomous-pipeline API
- Forward operator_preset_key, enable_audio_segment, enable_glabs, and approval_mode from presets in autonomous-engine
- Fallback to preset_key during pillar-campaign-ingest preset hydration

## V2.48.9 — Fix Approve & Set Active Reference Asset Modal, Async Params & Attestation (15/11/2026)
- Fix Next.js 16 await params across reference-assets/[id] API routes
- Display inline errors and loading state inside ReferenceAssetManager review modal with Semantic CSS Tokens
- Allow stylized 3D and mascot characters/VIs to approve without human faceless checkbox
- Sync parent character reference_image_path and archive parity for character_sheet

## V2.48.8 — Fix G-Labs reference asset .results URL ingestion (14/11/2026)
- Read G-Labs .results array and direct HTTP URLs in refreshReferenceAssetGeneration (extractProviderImageUrl)

## V2.48.7 — Sidebar Universe Manager, Reference Asset Prompt Fix, and Stylized 3D Start-Frame Ref Wiring (14/11/2026)
- Restore Universe Manager (/settings/universes) and rename Multiplier Labs in Sidebar
- Fix reference-asset-prompt-builder for stylized 3D characters and config_json
- Resolve per-clip character and lineup start-frame references for VI stylized 3D + Universe without max_3d_clips clamp

## V2.48.6 — Fix stylized 3D character visual pipeline & enable_audio_segment (14/11/2026)
- Bypass Scene Director, POV human hands framing, and faceless QC for stylized 3D character VIs
- Normalize DB string enable_audio_segment and expose voice_segments schema for multi-voice character dialog

## V2.48.5 — D-0a + D-0b: Pengaman Klaim Dialog & Skincare BPOM (14/11/2026)
- D-0a: rewriteViolatingVoSentences dan gerbang pre-TTS memeriksa voice_segments serta teks bebas label speaker
- D-0b: Tambah resolveIsSkincareTarget dan daftar klaim terlarang skincare/kosmetik BPOM beserta tes positif dan negatif

## V2.48.4 — Fix Planner Orphan Lock Rollback & Preset Bridging Validation (14/11/2026)
- Lepas otomatis lock reserved jika ingest OPC gagal sebelum kampanye tercipta dan pulihkan lock reserved yatim (>30s)
- Jalankan seluruh validasi preset, produk, brand, dan bridge_segments sebelum mengambil lock content_planner_consumptions
- Validasi product_bridging.bridge_segments pada API/UI Operator Preset serta tampilkan peringatan dan blokir submit di ImportPlannerModal

## V2.48.3 — Panel Fitur Eksperimen & Fix Batch QC On Mode (14/11/2026)
- Tambah tab Pengaturan Fitur Eksperimen per-tenant dengan guard role Admin/Owner, validasi whitelist, reset per-kartu/semua, audit trail, dan meteran kuota harian
- Pusatkan pengaturan Start Frame QC & Rem Kuota ke tab Fitur Eksperimen (hapus duplikasi di Engine & AI Services)
- Perbaiki bug const parsed pada scheduler Batch QC mode on agar hasil pemeriksaan tersimpan ke database

## V2.48.2 — K7.1 Jalur B wardrobe lock, night lighting, heart claim & test DB guard (14/11/2026)
- K7.1-A: fix JPEG-bytes wardrobe_ref MIME detection & enforce locked Wardrobe + Lock Priority on Jalur B C2-C6
- K7.1-B: strip daylight phrases and lock night interior lighting across T2I/I2V & Batch QC
- K7.1-C: close enclitic claim suffix loophole, storyboard heart prevention & 1x targeted VO auto-rewrite
- K7.1-D: fail-loudly local test DB schema guard against empty/public PG_SEARCH_PATH (additive api_key_usages.model_name kept)

## V2.48.1 — Fix Batch QC shadow_diff args and verified QC model options (14/11/2026)
- Fix named object args in compareBatchVsPerClipQc call for live shadow_diff
- Replace 404 gemini-2.5-flash-lite dropdown option with live-verified gemini-3.1-flash-lite
- Add standalone mockup_fitur_eksperimen.html

## V2.48.0 — K7 Scene Director Polish, Batch Visual QC, Per-Model Key Pool & PT Reset (14/11/2026)
- K7.1-K7.8: Polish Scene Director (action verbs, hook_only metaphor, wardrobe reference image, chest-down framing, night curtains, pre-bridge kitchen jar ban, planner-driven QC, strip UI metadata tags)
- K7.9: Mode Batch Start Frame Visual QC + konsistensi lintas klip + mode shadow perbandingan per-klip
- K7.10 & Pra-Rilis: Quota pool per-(key_id, model_name), tanggal kuota America/Los_Angeles (auto-DST), model QC terpisah, saklar gemini_quota_brake <15% dengan info reset WIB, dan perhitungan seluruh retry HTTP
- K7.11-K7.12: Perbaikan whitelist DB & flag bigint Postgres pada VO Audit serta observability penuh [GEMINI_CALL] dan token meter
- PERHATIAN DEPLOY PRODUCTION: Migrasi otomatis tabel api_key_usages (tambah model_name, hapus PK lama date+key_id, buat unique index api_key_usages_date_key_model_uq) akan ikut berjalan otomatis di schema public saat Production dideploy nanti (Production tidak disentuh pada rilis Staging ini).

## V2.47.1 — Prevent Metaphor Kit Engine from hijacking Cinematic Scene Director campaigns (14/11/2026)
- Only engage Metaphor Kit auto-detection under Scene Director when visual_style is metaphoric_faceless, metaphor_kit_key is specified, or environment.policy is metaphor_driven
- Set metaphor_engine.enabled=false in K6 Identity Card v3 presets (DapurBotani, SiasatSehat, NutriBlend)
- Update prompt test assertion to verify Cinematic Scene Director resists stale resolved_metaphor_policy overrides

## V2.47.0 — Planner Scene Director (K1-K6) & Brand Identity Cards with R1-R6 fixes (14/11/2026)
- Add deterministic Scene Brief extractor (K1), 30 Strategic Angle visual formats (K3), and Scene Director prompt hierarchy behind planner_scene_director flag
- Add K6 Brand Identity Card v3 presets (DapurBotani, SiasatSehat, NutriBlend), catalog strip-location, and Diversity Guard report_only telemetry (K2, K4, K5, K6)
- Apply review fixes R1-R6: split product mentions into bridge-only action guide, prevent toples prop leak, brighten DapurBotani night mood, add cafe/car/prayer/kids/study locations and raw ID translation

## V2.46.4 — Longgarkan filter kata lemak konteks kuliner tanpa melonggarkan klaim medis/pelangsing (14/11/2026)
- Hapus token tunggal lemak dari STRICT_RAMUAN_CLAIM_TOKENS_RE dan ganti dengan daftar frasa klaim medis/pelangsing lengkap
- Tambahkan unit test untuk memastikan frasa kuliner seperti sisa lemak harian lolos sementara melunturkan lemak perut dan timbunan lemak tubuh tetap diblokir

## V2.46.3 — Hotfix F2.2 Visual QC, Framing Chest-Down, Wardrobe Konsisten & Loop TTS-FFmpeg (14/11/2026)
- Perbaiki rubrik Start-Frame Visual QC Clip 3 dan Clip 6 (expectsProduct=true) agar produk dan bahan alami tidak false positive
- Perketat framing eye_level_side dan three_quarter_front chest-down fokus tangan serta pastikan wardrobe solid plain selalu disuntikkan dan diverifikasi QC
- Perbaiki loop Batch TTS Studio null (#2140) pada stage execution, scheduler, FFmpeg pre-flight, dan tampilkan alasan error di UI
- Tetapkan compact_prompts default off (H6)

## V2.46.2 — Hotfix crash parsedResult halaman detail pillar campaign (F2.2-H1) (14/11/2026)
- Deklarasikan parsedResult secara aman di cakupan Storyboard app/pillar-campaigns/[id]/page.js agar detail campaign tidak ReferenceError
- Tambahkan unit test AST no-undef untuk mencegah variabel tidak terdeklarasi terulang

## V2.46.1 — Metaphor World Kit Anti-Hallucination & Start-Frame Visual QC (F2.1) (14/11/2026)
- Positive framing prompt hygiene, penghapusan negasi membandel, perbaikan sanitizeImagePrompt dan opsi compact_prompts
- Klip 1 murni objek tanpa hands-only injection, Klip 2-6 tepat 2 tangan 1 orang dengan manset tertutup plus rotasi warna baju & sudut kamera
- Klip 4-5 anti-drift kuliner, pemulihan Hero Product Finale Klip 6, dan reaksi kit adaptif product_form serta kontras lighting 4300K ke 5600K
- Tambah Start-Frame Visual QC Gate (lib/start-frame-visual-qc.js) dengan Gemini Vision, setting start_frame_visual_qc per tenant, auto-retry maks 2x, dan badge UI semantic tokens

## V2.46.0 — Metaphor World Kit + Metaphor Policy (F1+F2) (14/11/2026)
- Tambah 28 Metaphor World Kit (lib/metaphor-world-kits.js) + deteksi multi-topik + rotasi anti-repeat window 6 video di balik flag metaphor_kit_engine
- Tambah tabel dan migrasi idempoten metaphor_kit_usage plus resolver explicit, sticky, dan LRU fallback aman
- Tambah 4 switch Metaphor Policy (environment.policy, hands_policy, product_entry, lighting_arc) pada Visual Identity Contract dan lib/metaphor-policy.js
- Integrasi konsisten di processPillarGenerator, prompts.js, visual-identity-allocator.js, applyPromptReplacements, opc-start-frame-request.js, dan badge UI OPC
- Verifikasi gate kualitas Tahap E: 21/21 tes baru lulus, 44/44 tes regresi inti lulus, prompt diff DapurBotani, dan npm run build lulus

## V2.45.2 — NutriBlend Masuk Niche Kesehatan untuk Filter Klaim VO (14/11/2026)
- Brand NutriBlend terdeteksi sebagai niche kesehatan dari nama brand di jalur planner, TTS pilar, dan multiplier
- Produk elektronik/alat dapur NutriBlend tetap tidak dianggap herbal

## V2.45.1 — Koreksi Narasi VO v2.45.0 (K1-K5) & Penahan Item VO Terblokir (14/11/2026)
- Content Editor planner hanya berjalan saat vo_content_contract on (tidak ada panggilan Gemini tambahan saat flag off)
- Badge & alasan blokir klaim kesehatan / VO di bawah standar di UI Pillar & Multiplier, edit VO membuka blokir
- Mode narasi saat flag off identik dengan v2.44.22
- Deteksi niche herbal/kesehatan terpadu (substring, pilar editorial, knowledge_domain)
- fallback finishing_plan multiplier hanya saat flag on
- Scheduler menahan item VO terblokir walau full_autopilot; Simpan VO hanya mereset item terblokir

## V2.45.0 — Perbaikan Kualitas Narasi VO End-to-End (Fase V0-V5) (14/11/2026)
- Tambah flag vo_content_contract dan vo_quality_gate default off beserta filter klaim herbal terpusat dan perbaikan compliance Multiplier (Fase V0)
- Implementasi Content Payload Layer di Content Planner & worker fallback plus blok kontrak VO bahasa-sadar id-ID/en-US, Tips/Tutorial, dan Source Recipe Contract Multiplier (Fase V1-V3)
- Implementasi validator vo-quality-validator, quality gate warn/enforce dengan 1x auto-rewrite, API analitik/rewrite VO, MCP cf_get_vo_quality_report, dan UI review berbasis semantic CSS tokens (Fase V4)
- Tambah field fakta produk V5 (cara_pakai, takaran_label, penyimpanan, rasa_tekstur, fakta_produksi), pemisahan instruksi pemakaian vs fakta produksi, serta kontrak parameter langkah resep konkret dan anti-filler (Fase V5)

## V2.44.22 — Fix Pillar G-Labs Zombie Polling Loop on Expired 404 Clips & Scheduler Active Item Guard (14/11/2026)
- Deteksi HTTP 404/410 pada downloadAndUploadPillarClip dan downloadAndUploadReClip serta invalidasi cache glabs_tasks yang sudah expired di G-Labs Worker
- Normalisasi respons HTTP 404 pada getTaskStatus di lib/webhook-client.js menjadi status failed (TASK_NOT_FOUND)
- Validasi keberadaan file klip fisik di public/temp sebelum me-reuse completed task pada processPillarGlabs
- Perbaikan penempatan flag hasActiveItem pada lib/campaign-scheduler.js agar item ready_for_review tidak memblokir Auto-Retry item lain yang sudah approved

## V2.44.21 — Fase 4 Caption Refresh 3 gaya shared-layers dan chunker Revisi 03 R14-R18 (13/11/2026)
- Ekstrak shared subtitle chunker 2-3 kata maks 16 karakter dengan frasa terlindungi dan width guard <=88cqw pada seluruh 4 jalur render
- Satukan CSS dan renderSubtitle pada shared-layers.js serta bersihkan 8 template HTML dari CSS sub dan joinedLen
- Selaraskan 3 gaya floating_white_yellow floating_black_on_white dan minimal_white pada Playwright SVG dan preview builder

## V2.44.20 — Fase 4-T0 (R19): Perbaikan Default caption_mode & Diff-Only Override Campaign (13/11/2026)
- Tampilkan nilai efektif caption_mode (kosong/NULL -> full dengan label default campaign lama) & diff-only PATCH di Campaign Detail dan Operator Presets
- Tolak string kosong (400) untuk caption_mode/finishing_template/loudness_target pada PATCH/PUT campaign & presets tanpa fallback tersembunyi ke hybrid; terima null eksplisit untuk reset default
- Unit test & regresi lengkap F4-T0 (R19.1-R19.5) 42/42 pass

## V2.44.19 — Fase 3 Finishing Pass Live Preview, Lokalisasi Template & Staging Benchmark (13/11/2026)
- Finalisasi safe-zone right:15cqw dan lokalisasi id/en 7 template finishing plus finishing-data-extractor
- UI Live Preview iframe terisolasi 7+1 template dengan timeline scrubber di Campaign Detail Accordion E & Operator Presets + endpoint aman /api/v2/finishing/templates + PATCH override
- Audit benchmark 7 template Mac Mini Staging M4 (rata-rata 2.153x <= 3.0x, tanpa perlu Remotion) & mockup interactive F3-T2

## V2.44.18 — Implement Fase 2c-6 mitos_fakta finishing template (13/11/2026)
- Add templates/finishing/mitos-fakta.html with question hook badge, MITOS/FAKTA x-stamp, KENAPA reason bar, i18n labels, and RGBA end card
- Add finishing_plan.myth_fact schema in prompt builders, strict FAKTA isHerbalMedicalClaimPhrase medical-claim guard in validator, and timeline/SFX mapping
- Register mitos_fakta in FINISHING_TEMPLATE_REGISTRY and add Fase 2c-6 unit tests

## V2.44.17 — Preserve 720x1280 x-end bounds with clip-path RGBA transparency (13/11/2026)
- Use clip-path: inset(0 0 1px 0) with inset: 0 in .x-end so Chromium preserves PNG RGBA while keeping exact 720x1280 bounding box

## V2.44.16 — Fix RGBA alpha preservation on x-end finishing overlay frames (13/11/2026)
- Keep 1px bottom transparency in .x-end so Chromium preserves PNG RGBA format for FFmpeg image2
- Add IHDR colorType RGBA regression check for first and end-card frames in Fase 2c-5 tests

## V2.44.15 — Fase 2c-5 Polish: Anti-Collision Hook/Punch & Video Stream tpad Align (13/11/2026)
- Tambah guard !showHook pada activePunch di angka-banding.html
- Tambahkan videoDuration stream probe dan tpad stop_mode=clone pada video-studio-processor.js agar x-end tampil penuh saat audio lebih panjang dari video

## V2.44.14 — Fase 2c-5: Template Finishing angka_banding (13/11/2026)
- Tambah template angka-banding.html dengan x-compare, x-chips, dan counter x-num kondisional
- Tambah schema & guard ketat anti-angka palsu untuk compare, numbers, dan chips di finishing-plan-validator.js
- Tambah unit test dan Playwright Chromium capture Fase 2c-5

## V2.44.13 — Fase 2c-4 Polish: CTA Brand Profile, x-end Brand Normalization & Layout problem_solution (13/11/2026)
- Teruskan customCtaText brand dan normalisasi brand.name ke buildPhase1Timeline di lib/video-studio-processor.js
- Rapikan wrapping CTA pill dan spacing kata subtitle di problem-solution.html

## V2.44.12 — Fase 2c-4: Template Finishing problem_solution (13/11/2026)
- Tambah template problem-solution.html dengan x-chapter, x-chapter-track, x-callout leader line, dan x-lower/CTA/x-end
- Tambah schema dan validator VO-grounded chapters & callouts khusus problem_solution
- Tambah test unit dan capture Playwright Fase 2c-4

## V2.44.11 — Finishing Pass Fase 2c-3: Fix Chip Binding ramuan_ritual & Verifikasi Staging (13/11/2026)
- Selaraskan binding chip bahan ramuan-ritual.html ke format it.label & ing.until dari extractRecipeOverlayData serta tambahkan grid gap #oIngList
- Teruskan label fallback pada finishing-overlay-renderer.js dan perbarui fixture unit test Fase 2c-3
- Tuntaskan verifikasi render Staging item herbal 2117 dengan contact sheet 0.5s, loudness -14.8 LUFS, dan cek sinkronisasi 6 titik (0.000s-0.0001s)

## V2.44.10 — Finishing Pass Fase 2c-3: Template ramuan_ritual & Strict Compliance (13/11/2026)
- Tambah template ramuan-ritual.html dengan badge x-time, chip bahan hangat, ProductCard non-klaim opsional, x-notice wajib & x-end
- Aktifkan timing_badges di finishing_plan khusus ramuan_ritual dan strictest claim block tanpa memandang kategori produk
- Tambahkan unit test Fase 2c-3 dengan R6.6 grep bersih, capture Chromium & regresi calm_wellness/recipe_pop

## V2.44.9 — Finishing Pass Fase 2c-2: Template tips_listicle (R12.2) (13/11/2026)
- Tambah template HTML tips-listicle.html (x-tip slide-in safe zone, x-recap akhir, x-loc opsional, shared layers x-wm/x-end/x-lower/x-patch, 10% punch budget, nol hardcoded string R6.6)
- Daftarkan tips_listicle di centralized finishing-template-registry.js beserta prioritas suggestFinishingTemplate spesifik
- Tambah finishing_plan.tips (<=6 kata + VO grounding), punch_display, dan skema prompt bersyarat pada 4 builder lib/prompts.js
- Tambah unit test finishing-pass-fase2c2.test.mjs + verifikasi lengkap 27/27 test dan Next.js production build

## V2.44.8 — Finishing Pass Fase 2c-1: Shared Brand Layers, Tier-3 Speech Timing R12.3, & Brand Patch R12.4 (13/11/2026)
- Tambah 10 field Brand Profile R12.1 (logo_url, brand_color, brand_tagline, default_cta per platform, safety_notice_text, presenter, lokasi) hingga timeline.brand
- Tambah templates/finishing/shared-layers.js (x-wm, x-end, x-lower, x-patch, x-notice, i18n id/en, zero hardcoded string R6.6)
- Selaraskan fallback Tier-3 word-alignment-engine.js R12.3 pada interval sp dengan snap tanda baca <0.9s
- Tambah validator finishing_plan.brand_patch eksplisit R12.4 + unit test Fase 2c-1 & regresi calm_wellness/recipe_pop

## V2.44.7 — Finishing Pass Fase 2c-0: Pengaman Klip R10 & Registry Template R11 (13/11/2026)
- Tambah clip-pair-guard (parseClipNumberFromPath bebas ekstensi, sort numerik clip_index, cek durasi +/-0.3s, fail-safe skip finishing tanpa gagal total)
- Tambah finishing-template-registry terpusat untuk renderer, extractor (suggestFinishingTemplate null-default), processor, UI Presets, & MCP tools
- Perbarui finishing_pass_implementation_plan.md sesuai Revisi 02 R9-R13 (pembatalan Fase 2b, urutan Fase 2c-0..2c-6 & Fase 3)

## V2.44.6 — Finishing Pass Fase 2: Data Extractor, 3x Camera Zoompan, Calm Wellness & Recipe Pop Templates, dan Preset Propagation (13/11/2026)
- Tambah lib/finishing-data-extractor.js (resep max 4 chips + overflow, product card faktual, CTA & save prompt terparameter)
- Tambah lib/camera-motion-engine.js (3x Lanczos zoompan, shake 0.35s, punch-in, flash putih, public/sfx/tick.wav)
- Implementasi templates/finishing/calm-wellness.html dan recipe-pop.html bebas hardcode (R6.6) dengan zona aman TikTok
- Propagasi finishing_template, caption_mode, dan loudness_target ke preset.workflow, 7 jalur R8.3, MCP tools, UI presets, dan mockup Staging
- Verifikasi unit test 4/6/8 klip, build Next.js, dan smoke test Staging 3 video (-14.8..-14.9 LUFS)

## V2.44.5 — Finishing Pass Fase 1: Playwright HTML Overlay, ElevenLabs Timestamps, Gemini Finishing Plan & SFX Mix (13/11/2026)
- Tambah migrasi kolom PostgreSQL word_timings_json/caption_mode/finishing_template/loudness_target
- Aktifkan ElevenLabs with-timestamps + Tier 1-3 word alignment router & on-demand DB backfill
- Tambah validator & schema opsional finishing_plan di prompt Gemini dengan guard klaim medis herbal
- Implementasi renderer Playwright deterministic base-caption.html + SFX pop/whoosh sidechain mix & fallback Sharp/SVG

## V2.44.4 — Finishing Pass Fase 0: OFL Fonts, Herbal Hook Guard, Tier-3 Alignment, Global Overlay & Loudnorm -14 (13/11/2026)
- Tambah font OFL lokal (Anton, Montserrat Black/ExtraBold, Inter) + loader Fontconfig dan pengukuran TTF
- Tambah guard medis herbal + fitHookCard dan sanitasi ketat overlay markup
- Pindah overlay ke timeline global post-concat/xfade + Tier-3 silencedetect word alignment dan subtitle width guard
- Terapkan EBU R128 loudnorm -14 LUFS dan default transisi cut untuk campaign/preset baru

## V2.44.3 — Disable MiniMax Pause & Micro-Acting Tags on Non-HD Autopipeline (13/11/2026)
- Tambahkan helper lib/tts-text-sanitizer.js untuk kontrol tag <#detik#> & interjeksi serta sanitasi downstream
- Batasi MINIMAX_MICRO_ACTING_MANDATE hanya untuk speech-2.8-hd di prompts.js (nonaktif di default turbo 1-Klik & Skedul)
- Bersihkan tag TTS dari Motion Text/Subtitle, fallback Gemini/ElevenLabs TTS, ekspor Markdown, dan verifikasi unit test

## V2.44.2 — Custom Storyboard Gemini Prompt Engineer Workflow (13/11/2026)
- Default prompt_mode gemini_engineer pada MCP cf_submit_custom_storyboard dengan penyimpanan storyboard tervalidasi
- Tambahkan buildCustomStoryboardPromptEngineerPrompt di lib/prompts.js untuk mengunci VO dan durasi sambil menyusun T2I, I2V, DNA, dan paket sosmed via Gemini AI
- Integrasikan processPillarGenerator, review_state approved untuk full_autopilot di Start Frame checkpoint, dan verifikasi unit test

## V2.44.1 — Fix Product Campaign Bridging Decoupling & Multi-Segment Curve (13/11/2026)
- Pisahkan toggle post_link_affiliate dari is_bridging_active pada product_campaign
- Aktifkan multi-segment bridging pada Dynamic Story Curve dan contoh prompt T2I/I2V/VO product_campaign
- Dukung resolusi campaignKind dari campaign_type dan tambah unit test regresi bridging Clip 2 & 5

## V2.44.0 — Multi-Segment Product Bridging (Multiplier & Pillar) (13/11/2026)
- Central bridge-plan & zone prompt resolver with pre/intro/gap/recall/post zoning and single-segment snapshot parity
- Multi-segment BridgeSegmentsEditor UI across Multiplier, Pillar, and Operator Presets plus pillar_campaigns.bridge_segments schema support
- Multiplier, Pillar, Custom Storyboard MCP schema, and Auto-Pipeline multi-segment isolation & reference contracts

## V2.43.1 — Dynamic Multiplier Bridging, Smooth Copywriting & Custom Storyboard Preset (13/11/2026)
- Propagate dynamic bridge_at_clip and bridge_duration_clips across multiplier-pairing.js, prompts.js, and re-multiplier-worker.js without hardcoding
- Integrate Dynamic Story Curve, sentence integrity rules, and autopilot hybrid_lock T2I start frame transitions
- Add full preset_key inheritance to cf_submit_custom_storyboard MCP tool, autonomous-pipeline API, and custom-storyboard-pipeline.js

## V2.43.0 — MCP Parity Upgrade & Custom Storyboard E2E (12/11/2026)
- Upgrade operatorClient FormData/error diagnostics, server.mjs 15mb limit, and withTenantContext auth for brand-profiles and threads-series
- Add photo support to products POST and image endpoints plus cf_upload_product_photo and cf_regenerate_product_photo MCP tools
- Bring full 1-click and scheduled UI parity for Product Video, Multiplier+Product v2.42.2, batch schedules, and FIFO queue tools
- Fix Custom Storyboard G1-G9 gaps with batch 12, idempotency, cf_get/approve/publish_storyboard, fixed Repliz contract, Brand Profile, ContentFlow, Threads Series, and Deconstruct status tools

## V2.42.2 — Adopsi Multiplier 1 Blueprint + 1 Produk ke Auto Pipeline (12/11/2026)
- Tambah Product Bridging + pencarian produk pada Auto Pipeline 1-Klik & Modal Jadwal (1 Produk Andalan, Multi-Produk Bergilir, Tanpa Produk Spesifik)
- Perbaiki resolusi bridgingMode & product_snapshot_json pada autonomous-engine.js serta dukung angle product-aware di multiplier-angle-generator.js
- Tambah helper lib/multiplier-pairing.js dan unit test tests/multiplier-pairing.test.js

## V2.42.1 — ElevenLabs TTS on Pillar & RE Campaign Fase 2 (Single Narrator) (12/11/2026)
- Tambah opsi ElevenLabs TTS (Ultra-Realistic) pada dropdown Voice Provider di halaman detail Pillar Campaign dan RE Campaign Fase 2
- Voice Persona catalog 14 suara ID dan 14 suara EN otomatis sesuai target bahasa kampanye
- Selector ElevenLabs Model (Multilingual v2, Turbo v2.5, Flash v2.5) dan sliders Stability & Similarity Boost
- Pillar Campaign Approval lib: persist kolom elevenlabs_model, elevenlabs_stability, elevenlabs_similarity_boost dengan lazy ALTER TABLE
- Fix endpoint test-elevenlabs: smart fallback ke GET /v1/models saat scoped key tidak punya user_read permission

## V2.42.0 — Integrasi ElevenLabs TTS Engine untuk Multi-Tenant Settings dan Operator Presets (12/11/2026)
- Isolasi kredensial elevenlabs_api_key per-tenant di settings dengan zero leakage
- Katalog 28 voice persona resmi (14 Indonesia & 14 English) dengan fine-tuning sliders
- Modul pemanggil API ElevenLabs TTS di lib/elevenlabs-tts.js dan koneksi ke pipeline scheduler
- Antarmuka kartu konfigurasi dan uji koneksi API di settings serta editor preset

## V2.41.4 — Add Searchable Content Planner Picker and Consumed Status Badges to OPC Ingest Modal (12/11/2026)
- Searchable Content Planner Drawer with real-time title and brand query filtering
- Status badges distinguishing Belum Dipakai (Ready) vs Sudah Terpakai (Consumed)
- Quick filter chips for instant filtering by consumption status
- Preserves full multi-row selection and 100% preset config inheritance

## V2.41.3 — Simplifikasi Modal Ingest Content Planner ke OPC Studio (12/11/2026)
- Refaktorisasi ImportPlannerModal ke model preset-centric 1-screen tanpa 5 accordion manual
- Pilihan Sumber Planner dan checklist baris dinamis yang fleksibel
- Live Preset Snapshot Card untuk inspeksi parameter produksi secara transparan
- Backend auto-hydration operator preset pada lib/pillar-campaign-ingest.js

## V2.41.2 — Guardrail Syari Faceless & Anti-Face Leak Fix (12/11/2026)
- Camera framing enforcer & modular biometric anchor
- Refaktorisasi syari_classic back-view dan hands-only
- Regenerasi start frame opc_261111_2tt6sg klip 1 & 2

## V2.41.1 — Fix Publishing Scheduler Integer Overflow & Auto Pipeline Retry (12/11/2026)
- Fix integer overflow query pada listPublishingJobs untuk Multiplier IDs
- Dukungan JOIN dual-column c.video_id OR c.id pada content_flow_items
- Tambahkan self-healing auto retry pada Auto Pipeline Scheduler untuk jadwal failed

## V2.41.0 — Integrasi Remotion React Video Engine & Explainer Studio (11/11/2026)
- Instalasi dan konfigurasi Remotion React Engine v4
- Template explainer 30 detik GarliBee dengan 5 adegan terstruktur
- Interactive live canvas player di Video Studio dan API render asinkron
- Pendaftaran operator preset brand_explainer_remotion dan direct bypass di autopipeline

## V2.40.42 — Visual Identity Syar'iy Classic Atmospheric Serenity & Wholesome Home (11/11/2026)
- Daftarkan preset Schema V2 syari_classic_atmospheric_home dengan guardrail anti-monotoni
- Perluas framing syari_classic dan aturan faceless di lib/prompts.js untuk mendukung penceritaan cuaca & back-view modesty
- Sediakan mockup interaktif standalone HTML public/mockup_vi_syari_atmospheric_garlibee.html dan unit test scripts/test-vi-syari-atmospheric.mjs

## V2.40.41 — Perbaikan Resolusi Judul YouTube High-CTR pada Jadwal Autopipeline (11/11/2026)
- Ekstraksi pkg.title dari social_media_package_json pada Scheduler Autopipeline
- Fallback berjenjang pkg.title > hook > campaign_title pada Repliz dispatch
- Pengecekan cerdas dan pertahanan ganda pada worker YouTube untuk mencegah posting nama kampanye
- Automated test test-auto-pipeline-youtube-title.mjs

## V2.40.40 — Fokus Visual Klip 1 Opsional & Kesinambungan Narasi Storyboard (11/11/2026)
- Opsi Hook Visual Klip 1 Problem-First default dan Product-First demo
- Master Monologue Through-Line dan Connective Flow Mandate pada Storyboard Prompts
- Seleksi Hook Visual Mode pada PlannerConfigurationForm dengan Semantic Design Tokens
- Automated test test-product-pipeline-hook-and-flow.mjs

## V2.40.39 — Perbaikan 12 Ide Visual Preset AI Builder & Wajah Kartun Stickman (11/11/2026)
- Perbaiki error isometric_society supporting role dengan fallback cerdas
- Dukung wajah kartun stickman doodle clay tanpa terblokir faceless guardrails
- Tambahkan automated test 12 preset ide visual

## V2.40.38 — AI Visual Identity Builder 1-Kolom Hero Review & Auto Preview (11/11/2026)
- Restrukturisasi layout modal AI Visual Identity Builder ke 1-kolom vertikal dengan Hero Control Bar dan Kanvas Preview langsung di atas (Y ~110px)
- Auto-collapse composer menjadi compact concept bar setelah usulan dirakit
- Tombol Generate berpendar pulseGlow dan tombol cadangan di kanvas kosong
- Fitur auto-generate preview visual ke G-Labs Node 2 setelah usulan selesai

## V2.40.37 — feat: simplify AI Visual Identity Studio Builder with 1-prompt magic, 12 trend ideas, and live G-Labs preview (11/11/2026)
- Simplify AI Visual Identity Builder into 1-prompt magic modal with 12 trending 2026-2027 visual ideas
- Add /api/v2/visual-identities/ai/test-render route for live image generation via G-Labs Node 2
- Enhance Gemini visual synthesizer to assemble ready-to-use production English T2I prompts

## V2.40.36 — feat: update cf-studio MCP tools for recipe labs multi-aspect layout & photography environments (11/11/2026)
- Update cf_create_recipe_labs_post with 1:1, 3:4, 9:16 aspect ratios and 4 photography environments
- Update cf_run_auto_pipeline and test suite (61 tools)
- Sync Antigravity MCP schema cache and runbook

## V2.40.35 — feat: multi-aspect collage layout & 4 photography environments for recipe labs and auto pipeline scheduler (11/11/2026)
- Add 1:1, 3:4, and 9:16 collage layout support to Sharp engine
- Add 4 commercial photography environments with rich T2I prompt blueprint
- Propagate aspect_ratio and visual_style to Auto Pipeline Tab 1 and Tab 2 Scheduler

## V2.40.34 — Threaded Concurrent T2I Batch Dispatch for Recipe Labs (11/11/2026)
- Refaktorisasi processRecipeGLabs dari serial blocking menjadi Threaded Concurrent Batch
- Terapkan Fast Concurrent Dispatch untuk mengirim seluruh prompt T2I serentak ke G-Labs
- Terapkan Unified Concurrent Polling loop terpadu selaras dengan arsitektur Pillar Campaign
- Dukungan konfigurasi global webhook_t2i_pattern dan toleransi kegagalan parsial

## V2.40.33 — 1-Click Auto Pipeline Language-First Recipe Configuration & International Taxonomy (11/11/2026)
- Integrasikan selector Language-First pada formulir 1-Klik Instan Recipe Labs
- Terapkan taksonomi kuliner internasional/nasional dan dynamic placeholder pada Tab 1
- Kirim target_language dan recipe_classification ke autonomous-pipeline API
- Simpan konfigurasi bahasa dan klasifikasi resep ke recipe_campaigns.config_json untuk kepatuhan AI ketat

## V2.40.32 — Language-First Recipe Taxonomy & Multi-Tenant Lockdown for Auto-Pipeline and Threads Labs (11/11/2026)
- Perbaiki JSX syntax error pada form resep foto & teks Recipe Labs
- Implementasi taksonomi kuliner internasional (Language-First) dan penegakan keyword resep ketat
- Perbaiki scheduler runner dan error getS/nextPendingItem pada eksekusi otomatis resep
- Daftarkan permission keys mandiri dan pasang guardrails UI & API untuk mengunci Auto Pipeline dan Threads Labs per tenant

## V2.40.31 — Perbaikan Import getActiveTenantId pada Ingest Pillar Campaign (11/11/2026)
- Menambahkan import getActiveTenantId pada lib/pillar-campaign-ingest.js
- Memperbaiki error ingest planner tenant Mas Ibnu

## V2.40.30 — Isolasi Tenant Ketat pada Filter Brand Profile Publishing Scheduler (11/11/2026)
- Menambahkan klausa WHERE tenant_id pada API brand profiles dan lib/db
- Memperketat multi-join repository publishing dengan tenant_id
- Membersihkan generator dropdown brand options di antarmuka Publishing Scheduler

## V2.40.29 — Perbaikan Multi-Source Filter Brand & Pembersihan Job Needs Review (11/11/2026)
- Kueri filter brand diperluas mendukung multi-sumber (Content Flow, Pillar Campaign, dan Akun Sosmed)
- Perbaikan filter status yang saling menimpa view queue/history
- Fitur Bersihkan Gagal diperluas untuk menghapus status needs_review dan failed
- Sinkronisasi opsi brand profile di dropdown dengan akun terhubung
- Kartu metrik Perlu Tindakan dapat diklik untuk toggle filter

## V2.40.28 — UI Antrean 1 Kolom Penuh & Perbaikan Filter Brand Berspasi (11/11/2026)
- Tabel antrean penjadwalan diubah menjadi 1 kolom penuh (100% full-width)
- Slide-Over Sheet Drawer off-canvas dengan backdrop overlay untuk melihat detail publikasi
- Fitur Bersihkan Gagal (bulk clear failed jobs) dan hapus single job gagal
- Perbaikan kueri dan normalisasi filter brand profile berspasi dengan LOWER(TRIM())
- Mockup HTML antrean 1 kolom dan mockup analitik video Repliz

## V2.40.27 — Perapian Navigasi Sidebar & Collapsible Exclusive Accordion (11/11/2026)
- Membersihkan 11 menu navigasi yang tidak terpakai
- Mengubah nama Multiplier Lab menjadi Multiple Labs
- Menerapkan collapsible exclusive single-open accordion pada seksi sidebar
- Auto-expand seksi aktif sesuai rute URL
- Memperbaiki kompresi layout sidebar dengan flex-shrink dan semantic CSS tokens

## V2.40.26 — Arsitektur Antrean Auto-Pipeline Sequential FIFO Queue Engine (11/11/2026)
- Implementasi Batch Snapshot & Window Tolerance pada auto-pipeline-scheduler-runner
- Sequential FIFO execution loop dengan jeda napas 3 detik per task
- Tabel PostgreSQL auto_pipeline_jobs dan repository antrean
- Endpoint API antrean dan komponen AutoPipelineQueueDrawer di UI Auto-Pipeline
- Mockup interaktif mockup_auto_pipeline_queue.html

## V2.40.25 — Auto-Pipeline Threads Series & G-Labs Diffusion Engine (10/11/2026)
- Mesin Utas Berseri 3-5 Part Single-Pass Gemini Engine
- Integrasi G-Labs AI Image Node 2 & Text-Only Bypass
- Orkestrasi Auto-Pipeline 1-Klik & Jadwal Harian Repliz Scheduler
- Formulir Interaktif 3 Tujuan Postingan & Preview Live di Auto-Pipeline & Threads Labs

## V2.40.24 — Threads Labs Multi-Account Selector & On-Demand Sync (10/11/2026)
- Fitur pemilih akun Threads aktif di header Threads Labs
- Tombol Sync Akun Threads on-demand dari Repliz API
- Dukungan database threads_connected_accounts & selected_account_id
- 3 tool MCP baru: list_accounts, sync_accounts, select_account

## V2.40.23 — Rilis Modul Threads Labs & Integrasi 6 Tools MCP Server (10/11/2026)
- Pembentukan menu dan halaman mandiri Threads Labs di Sidebar (/threads-labs)
- Integrasi 6 tool MCP Server cf_threads_labs_* untuk kontrol AI Agent via chat
- Penyelarasan branding Threads Labs di antarmuka Affiliate Studio dan mockup

## V2.40.22 — Fitur Threads Affiliate Radar & Scheduled Scanner Repliz (10/11/2026)
- Implementasi modul Threads Affiliate Radar di Affiliate Studio
- Penjadwalan pencarian kata kunci otomatis (pilihan hari & jam WIB) via Repliz API
- Integrasi AI Cognitive Matcher untuk rekomendasi produk Shopee dan posting komentar Threads

## V2.40.21 — Auto restart MCP service on staging atomic deploy (10/11/2026)
- Tambahkan maknaflow-staging-mcp ke daftar pm2Apps STAGING_ATOMIC_CONFIG

## V2.40.20 — Dukungan Tanggal Spesifik pada MCP Schedule Tools (10/11/2026)
- Menambahkan parameter target_date dan schedule_mode pada cf_create_schedule dan cf_update_schedule
- Mendukung filter tanggal dan mode pada cf_list_schedules dan API auto-pipeline-schedules
- Sinkronisasi skema MCP client Antigravity

## V2.40.19 — Fitur Tampilan Tabel Skedul 1-Baris Sleek & Modern (10/11/2026)
- Membuat komponen ScheduleTableView dengan tampilan ketat 1-baris dan 100% Semantic CSS Tokens
- Menggantikan tampilan kartu tebal pada tab Skedul dengan tabel data horizontal berkecepatan scan tinggi
- Mendukung interaksi klik baris untuk edit jadwal dan aksi cepat

## V2.40.18 — Fitur Opsi Tampilan Kalender pada Tab Skedul Auto Pipeline (10/11/2026)
- Menambahkan segmented control switcher tampilan tabel dan kalender pada tab skedul
- Membuat komponen ScheduleCalendarView dengan penanggalan dinamis dan slot waktu semantic
- Mendukung penambahan jadwal langsung via klik tanggal kalender serta persistensi preferensi di localStorage

## V2.40.17 — Fix: Resilient MCP server bootstrap for Remote Tailscale Service (10/11/2026)
- Resilient main bootstrap tanpa wajib env token statis
- Mendukung endpoint /u/:token untuk dynamic operator token per request

## V2.40.16 — Fix: Add MCP SDK and Zod to root dependencies for Remote Tailscale Service (10/11/2026)
- Registrasi @modelcontextprotocol/sdk dan zod ke root dependencies
- Dukungan penuh untuk Remote MCP Service di port 7030 Mac Mini

## V2.40.15 — Feat: Master Multi-Tenant Operator & URL-Based Remote MCP via Tailscale (10/11/2026)
- Dukungan Master Operator dengan tenant switching dinamis cf_list_tenants dan cf_switch_tenant
- Dukungan Tailscale Tokenized URL endpoint /u/:token untuk akses asisten tanpa clone repo
- Konfigurasi PM2 maknaflow-staging-mcp port 7030 di Mac Mini

## V2.40.14 — Fix: Editorial Keyword Single Item Edit Display & Date Picker Timezone Drift (10/11/2026)
- Perbaikan isolasi kata kunci tunggal pada modal edit jadwal editorial
- Perbaikan PostgreSQL type parser DATE untuk mencegah pergeseran zona waktu kalender
- Mempertahankan konfigurasi keyword dan use_brand_pillars saat update jadwal

## V2.40.13 — Feat: Universal Batch Scheduling for All Video Lines (Recipe, Multiplier, Product Multi-Angle) (10/11/2026)
- Multi-Line Menu Resep Kuliner dengan auto-deteksi kategori masakan
- Multi-Blueprint Checkbox Selector untuk Multiplier Video
- Multi-Angle Promo Context untuk Produk Katalog unggulan
- Integrasi penuh Universal Batch dengan Calendar Date Stagger dan Day Stagger

## V2.40.12 — Feat: Calendar Date Scheduling Dual-Mode (Recurring vs Specific Date) & Stagger (10/11/2026)
- Dukungan mode tanggal kalender spesifik (one-time execution) dan rutin mingguan
- Siklus hidup auto-completion setelah publikasi Repliz
- Antarmuka modal date picker dan quick date presets
- Auto-stagger tanggal kalender untuk batch keyword dan produk katalog

## V2.40.11 — Feat: Keyword-Based Video Editorial & Batch Scheduler (Option A) (10/11/2026)
- Dukungan pilar brand OFF dan topik berbasis keyword pencarian
- Segmented control Pilar vs Keyword pada modal 1-klik instan
- Batch scheduler Option A untuk multi-line keywords dengan auto-stagger hari
- Single-pass prompt search intent dan dynamic campaign naming

## V2.40.10 — Fix: FFmpeg Pre-flight Self-Healing, Scheduler Isolation & Auto Pipeline Retry (10/11/2026)
- Pre-flight self-healing pada worker FFmpeg untuk verifikasi dan unduh on-the-fly klip video dan audio
- Smart auto-retry pada scheduler mengarahkan retry ke tahap visual jika berkas fisik tidak lengkap
- Akurasi status kampanye pada DB monitor menandai status failed alih-alih completed saat retry habis
- Tombol Coba Ulang interaktif pada visualizer Auto Pipeline untuk tahap TTS, Video, dan FFmpeg
- Isolasi scheduler runner ad-hoc/CLI dari looping polling 15s untuk mencegah split-brain asset split

## V2.40.9 — Fix 1-Klik Video Editorial & Tenant Isolation (10/11/2026)
- Perbaiki logika default bridging pada endpoint autonomous-pipeline agar tidak melempar error guardrail pada editorial
- Perbaiki bug ReferenceError presetViId pada executeAutonomousEditorialPipeline dan executeAutonomousProductPipeline
- Sertakan tenant_id pada query INSERT content_planner_rows dan pillar_campaigns untuk menjaga isolasi multi-tenant data
- Sinkronisasi konfigurasi brand_profiles, gemini_api_keys, dan tenant_settings untuk tenant pt-gim-sosmed ke schema dev

## V2.40.8 — Modernize Preset Manager with Smart Tabs, Filter Chips, and Rich Grid Cards (Option 1) (09/11/2026)
- Tambahkan horizontal tab bar per jenis campaign (Resep Kuliner, Produk, Brand, Multiplier, Recipe Labs) dengan badge counter otomatis
- Tambahkan toolbar filter search real-time, chip filter Audio Engine (Native Veo vs Minimax), dan chip filter Type (System vs Custom)
- Rombak flat list menjadi modern rich preset cards grid yang menampilkan ringkasan visual aspek rasio, video model, style, clips count, dan audio badge
- Sediakan standalone HTML mockup public/mockup_preset_manager.html untuk pengujian interaktif

## V2.40.7 — Implement Multi-Platform Recipe URL Scraper with Cookpad Driver, CLI and Modal UI (09/11/2026)
- Bangun modular scraper engine (lib/scrapers/) dengan Cookpad driver, auto-category extraction, pagination, dan deduplikasi URL
- Bangun API endpoint /api/recipe-scraper/crawl dengan export format CSV (title, category, url), TSV, dan JSON
- Sediakan CLI tool scripts/scrape-recipes.js untuk ekstraksi cepat massal dari terminal tanpa AI token
- Integrasikan tombol dan modal interaktif Scrape URL Resep pada Recipe Library (app/recipe-library/page.js)
- Tambahkan automated unit tests lengkap (tests/test-recipe-scraper.test.js)

## V2.40.6 — Align Recipe Library UI with MAKNA Flow Layout and Proportional Table Widths (09/11/2026)
- Bungkus halaman dengan .app-layout, .main-content, dan .page-container selaras menu standar
- Tetapkan lebar kolom proporsional pada tabel resep (28%, 26%, 20%, 10%, 8%, 8%)
- Selaraskan typography header, metrics cards, dan styling button aksi

## V2.40.5 — Implement Mode 2 Native Veo 3.1 Audio with Google Voice Personas in Operator Presets (09/11/2026)
- Tambahkan katalog 14 persona resmi Google Voice dan compiler arahan audio Veo 3.1 di lib/veo-native-audio.js
- Integrasikan pengaturan Audio Engine (Minimax TTS vs Native Veo) terpusat pada form Preset Pengaturan (/settings/presets)
- Alirkan parameter audio Mode 2 ke 4 pipeline Auto-Pipeline dan bypass kuota TTS Minimax saat Mode 2 aktif
- Perbarui Workers dan FFmpeg Video Studio Processor untuk mempreservasi audio track asli Veo 3.1 tanpa tertimpa kebisuan
- Tampilkan badge indikator audio informatif pada Inspector Card Auto-Pipeline
- Lulus pengujian unit test dan MCP test 100%

## V2.40.4 — Upgrade MCP Server Schedule Control and Discovery Tools (09/11/2026)
- Penambahan repliz_account_ids generate_recipe post_link_affiliate blueprint_id dan execution_mode pada cf_create_schedule
- Penambahan tools cf_update_schedule cf_toggle_schedule_pause dan cf_delete_schedule untuk kontrol penuh jadwal
- Penambahan tool discovery cf_search_blueprints dan optimasi cf_list_publishing_accounts untuk AI Agent

## V2.40.3 — Fix wordsPerClip static prerender on Auto Pipeline page (09/11/2026)
- Definisikan wordsPerClip pada page.js untuk meloloskan static prerender Next.js

## V2.40.2 — Full 100% Preset Inheritance across 4 Auto Pipeline Video Types (09/11/2026)
- Harmonisasi resolusi 100% parameter preset (Suara, AI Directive, VI V2, Mesin Visual, Subtitel & Transisi) pada 4 tipe video Auto Pipeline
- Perbaikan kebocoran Visual Identity dan aktivasi finishing subtitel/transisi pada Multiplier Video
- Failsafe auto-healing VI lookup di Multiplier Worker untuk mencegah visual fallback syari_classic
- Sinkronisasi modal 1-klik dan modal jadwal dengan kartu inspeksi VI dan finishing

## V2.40.1 — Recipe Library UI Page & Sidebar Navigation Integration (09/11/2026)
- Integrasi menu navigasi Recipe Library pada Sidebar kategori PLANNING
- Pembuatan halaman client app/recipe-library/page.js dengan tabel resep dan ringkasan metrik
- Modal detail resep dengan proteksi 100% bahan terkunci dan prompt foto 5-layer optical stack
- Modal batch importer hingga 50 URL dengan jeda acak 10-20 detik anti-bot dan integrasi 1-klik ke Auto Pipeline
- Kepatuhan 100% Semantic CSS Design Tokens app/theme.css

## V2.40.0 — Authoritative Recipe Importer & Sequential 50-URL Batch Polish Engine (09/11/2026)
- Implementasi Schema.org JSON-LD dan Cookpad recipe parser otoritatif
- Strict Guardrail perlindungan 100% bahan resep (frozen & no AI polish)
- AI Magic Polish single-pass pada title, summary, direction, dan 5-layer optical photo prompt
- Sequential batch processor hingga 50 URLs dengan jeda acak 10-20 detik anti-bot
- Endpoint API /api/v2/recipes/curated/import-batch dan tools MCP cf_import_recipe_batch & cf_list_curated_recipes
- Repositori database curated_recipes dan standalone interactive HTML mockup

## V2.39.0 — Add Custom Storyboard MCP Tool & Physical Rendering Engine (09/11/2026)
- Penambahan engine custom storyboard submission
- Registrasi tool cf_submit_custom_storyboard pada MCP
- Dukungan rendering langsung dari Claude dan LLM eksternal

## V2.38.2 — Add Scheduled Caption Duplicates Auto-Heal Utility (09/11/2026)
- Skrip sanitasi otomatis antrean publishing jobs lama
- Pembersihan caption snapshot duplikat di database staging

## V2.38.1 — Fix Caption Duplication & AI Affiliate Sync in Autopipeline (09/11/2026)
- Sanitasi stripCtaAndHashtags anti-duplikasi
- Filter produk ber-link aktif pada prompt AI
- Sinkronisasi produk pilihan AI di Multiplier Worker

## V2.38.0 — Ekspansi 7 Pilar CF Studio MCP Server (09/11/2026)
- Penambahan MCP Product Database (5 tools)
- Penambahan MCP Visual Identity Studio (5 tools)
- Penambahan MCP Strategy Presets (4 tools)
- Penambahan MCP Viral Deconstruction & Review (5 tools)
- Penambahan MCP Publishing & Observability (5 tools)

## V2.37.4 — Pembaruan Otomatis (09/11/2026)
- Pembaruan internal dan optimasi sistem.

## V2.37.3 — Dokumentasi Runbook CF Studio MCP & 29 Jadwal Autopipeline (09/11/2026)
- Menambahkan runbook operasional MCP CF Studio
- Mendokumentasikan konfigurasi IDE dan 29 jadwal aktif autopipeline

## V2.37.2 — Fix: Support private IP and Tailscale mesh for MCP operator client (09/11/2026)
- Dukungan IP privat dan Tailscale 100.64.0.0/10 pada MCP operator client

## V2.37.1 — Fix: Allow Bearer auth in middleware for Auto Pipeline MCP endpoints (09/11/2026)
- Izinkan Authorization Bearer header di middleware.js untuk rute Auto Pipeline

## V2.37.0 — CF Studio MCP V2: 5-Engine Auto Pipeline & Schedule Integration (09/11/2026)
- Rebranding MCP adapter ke @cf-studio/mcp v2.0.0 dan CF_STUDIO_* environment variables
- Dukungan 5 dedicated tools untuk seluruh engine Auto Pipeline: Product Video, Editorial Video, Recipe Video, Multiplier Video, dan Recipe Labs Post
- Penyediaan Universal Master Tool cf_run_auto_pipeline untuk eksekusi fleksibel via AI Agent
- Integrasi manajemen skedul otomatisasi cf_list_schedules, cf_create_schedule, dan cf_trigger_schedule_now
- Auth bridge di lib/auth.js untuk otentikasi operator credential pada endpoint Auto Pipeline
- Mempertahankan backward compatibility untuk tool alias legacy makna_*
- Unit test suite MCP v2 dan verifikasi build Next.js lulus 100%

## V2.36.1 — Kontrol Ekstraksi Resep Lengkap Video Multiplier pada Auto Pipeline (09/11/2026)
- Switch toggle generate_recipe di 1-Klik Launch & Modal Skedul Rutin Multiplier
- Passing parameter generate_recipe end-to-end dari API ke autonomous engine & scheduler runner
- Harmonisasi prompt Gemini AI Phase 2 agar teks resep lengkap dan Smart Affiliate CTA hadir utuh
- Mockup interaktif public/mockup_auto_pipeline_recipe_toggle.html dan unit test suite

## V2.36.0 — Rebranding MAKNA Flow to CF Studio (09/11/2026)
- Rebranding identitas aplikasi menjadi CF Studio
- Migrasi remote repository ke https://github.com/sabeq83/CF-Studio.git
- Pembaruan konfigurasi deployment atomic Mac Mini ke CF Studio

## V2.35.24 — Auto Pipeline Schedule Modal Format & Smart Brand Account Selection (09/11/2026)
- Auto-fill Nama Pengenal Jadwal dengan format Type Video - Brand Profile -
- Smart matching & auto-selection akun Repliz sesuai Brand Profile aktif
- Tombol aksi cepat Pilih Akun Brand Ini pada toolbar Repliz

## V2.35.23 — Fix ContentFlow Publishing Desync & Cleanup Stale Queued Jobs (09/11/2026)
- Auto-sync cancelPublishingJob to content_flow_items
- Map needs_review to Not Published in syncContentFlowSummary
- Reconcile stale scheduled statuses in database

## V2.35.22 — Fix Repliz Media Staging Nextcloud to R2, Error Classification & Delegated Early Scheduling (09/11/2026)
- Fix Nextcloud share link resolution appending /download
- Add binary guard against HTML upload to R2
- Fix Repliz error classifier for media format and robots.txt
- Enable early delegated scheduling to Repliz with future scheduleAt
- Heal nutribake_mul_s6so1p_01 media on R2

## V2.35.21 — Smart Shopee Affiliate di Naskah Awal Multiplier & 20 Riwayat Batch Seluruh Tipe (08/11/2026)
- Injeksi katalog produk brand ke prompt naskah awal Multiplier tanpa syarat bridging video
- Fallback cerdas worker mencocokkan produk brand dan menyematkan link Shopee aktif di caption Facebook
- Auto-heal caption mul_261108_s6so1p dengan link Shopee aktif Nutribake
- Penyediaan endpoint terpadu /batches menampilkan 20 riwayat terakhir lintas seluruh tipe video
- Dukungan multi-engine visualizer status pada /status route
- Pembaruan UI Auto Pipeline dengan filter pills dan badge tipe video

## V2.35.20 — Penyeragaman Toggle Smart Affiliate di Modal Skedul, 1-Klik, Modal Ingest & Manual (08/11/2026)
- Penyeragaman toggle affiliate pada modal skedul auto-pipeline
- Penambahan toggle affiliate pada form 1-klik instan auto-pipeline
- Pembaruan toggle affiliate pada modal ingest content planner dan form pembuatan manual
- Dukungan mode konten murni edukasi tanpa jualan

## V2.35.19 — Smart Affiliate Generator Multi-Engine (FB Shopee & Non-FB Link di Bio) (08/11/2026)
- Penyisipan produk affiliate cerdas sejak generator naskah awal 5 mesin konten
- Platform-adaptive captions: Facebook dengan live clickable Shopee link dan non-FB (IG, TikTok, Shorts, Threads) 100% diarahkan ke Link di Bio
- Integrasi Multiplier Lab, Recipe Video, Recipe Foto, Pillar Campaign & Publishing Dispatch Runner
- Pencegahan link mentah mati pada feed dan kepatuhan algoritma platform

## V2.35.18 — Optimasi Query Agregasi Multi Brand Link Katalog Produk (08/11/2026)
- Ganti query GROUP BY dengan correlated subquery json_agg pada listProductCatalog
- Mencegah error postgresql aggregate pada schema dev dan staging

## V2.35.17 — Injeksi Link Affiliate Google Sheets Tahap 1 (08/11/2026)
- Injeksi 178 link affiliate baru ke Staging dan 184 link ke Dev
- Skrip audit dan injeksi otomatis sheets-vs-db

## V2.35.16 — Database Produk Sync & Anti Duplication Pipeline (08/11/2026)
- Sinkronisasi database dev ke staging dengan proteksi anti duplikasi 3-lapis
- Penyediaan utility script sync-dev-to-staging-products.js

## V2.35.15 — Redesain Database Produk Simple Card & Multi-Brand Affiliate Links (08/11/2026)
- Redesain kartu produk menjadi ringkas dan hemat ruang (Simple Card)
- Filter status afiliasi cepat: Multi-Brand (≥2 Link), Ada Link, dan Belum Ada Link (Non-Afiliasi)
- Dukungan tautan afiliasi Shopee berbeda per Brand Profile (Dapur Botani vs Siasat Sehat)
- Pembaruan modal edit produk dengan live classification badge dan multi-brand hub

## V2.35.14 — Smart Shopee Affiliate Injector (Brand Profile Scoped) (08/11/2026)
- Pencocokan cerdas kata kunci caption ke link Shopee via Gemini AI
- Isolasi ketat produk etalase berdasarkan Brand Profile kampanye
- Toggle kontrol per-jadwal Post Link Affiliate Shopee (Facebook) di modal Auto Pipeline
- Penempatan link Shopee dan CTA kontekstual rapi sebelum hashtags

## V2.35.13 — Uniform 1-Click Launch Button & Theme Tokens (08/11/2026)
- Penyeragaman warna tombol luncurkan 1-klik di seluruh tipe kampanye Auto Pipeline
- Pendaftaran token resmi status-purple dan status-rose di app/theme.css

## V2.35.12 — Server-Side Search for Blueprint Video (08/11/2026)
- Server-side search Deconstruct Lab dengan parameterized ILIKE
- Debounced fetch pencarian ID URL numerik dan topik di Auto Pipeline

## V2.35.11 — Fix Blueprint Video Search by ID & Topic (08/11/2026)
- Pencarian blueprint Deconstruct Lab berdasar ID numerik URL, niche, dan topik
- Tampilan human-readable judul dan kategori blueprint di launcher & modal jadwal

## V2.35.10 — Filter Brand Profile & Nama Pengenal Jadwal Universal (08/11/2026)
- Filter Brand Profile pada tab jadwal Auto Pipeline
- Penyeragaman input Nama Pengenal Jadwal universal di seluruh tipe kampanye

## V2.35.9 — Integrasi Sudut Pandang Konteks Promosi pada Video Produk (07/11/2026)
- Input Sudut Pandang Konteks Promosi pada 1-Click Video Produk dengan quick chips
- Input Arahan Promosi Harian pada Modal Scheduler jadwal otomatis
- Forward promotion_context ke Content Planner AI Guardrail dan row_creative_payload
- Update dispatcher cron scheduler auto-pipeline untuk mendukung context promosi

## V2.35.8 — Integrasi Product Bridging Preset & 100% CEP-Driven Engine (07/11/2026)
- Exclude brand pillars pada product video untuk mengaktifkan 100% CEP-Driven mode
- Forward parameter product_bridging dari operator preset ke campaign settings
- Eliminasi false-positive recipe hijacking pada pillar campaign ingest
- Sinkronisasi eksekusi jadwal berkala auto-pipeline scheduler untuk campaign produk

## V2.35.7 — Universal Visual Mode Preset Resolution with Strict Product & Recipe Hybrid Lock Invariant (07/11/2026)
- Tambahkan helper resolveEffectiveVisualMode untuk sentralisasi resolusi visual mode
- Kunci mutlak visual_mode hybrid_lock pada Product Video dan Recipe Video demi konsistensi visual fisik
- Jadikan preset operator sebagai single source of truth untuk seluruh tipe video lainnya
- Hapus seluruh pembajakan visual_mode pure_t2v saat full autopilot di ingest, scheduler, dan API route

## V2.35.6 — Penyelarasan VI Preset Terpilih & Integrasi Target Bahasa Preset Operator (07/11/2026)
- Pindahkan resolusi operator preset ke Step 0 paling awal pada pipeline produk dan editorial
- Prioritaskan target_language dari preset operator (id-ID) untuk hook dan narasi bahasa Indonesia
- Selaraskan fallback visual_identity_preset_id ke vi_habitfolk_macro_craft (menghilangkan nilai inline)
- Tambahkan helper getOperatorPresetConfigAsync untuk query langsung tenant_settings
- Teruskan visual_identity_preset_id pada endpoint API autonomous pipeline

## V2.35.5 — Fix 1-Click Product Pipeline & Add CEP Selection to 1-Click and Schedule Modal (07/11/2026)
- Fix single-item count validation in content-planner-contract
- Add Category Entry Point (CEP) selection to 1-Click Product Pipeline and dynamic Adaptive Story Arc preview
- Add CEP selection to Schedule Modal and persist in pipeline_config_json
- Switch autonomous engine to ingestPlannerToPillarCampaign for product and editorial campaigns

## V2.35.4 — Adaptive Story Arc Engine & Product Catalog Newest First Sorting (07/11/2026)
- Implementasi fungsi generateAdaptiveStoryArc untuk 5 varian kampanye di Auto Pipeline
- Pengurutan katalog produk menjadi ORDER BY created_at DESC sehingga produk baru Garlibee tampil di posisi #1
- Peningkatan limit katalog produk hingga 300 item pada frontend dan 500 item pada backend
- Pembaruan styling timeline Story Arc dengan semantic CSS tokens dan indikator pivot produk

## V2.35.3 — Autonomous Engine Refactor & Multiplier Preset Clip Count Resolution (06/11/2026)
- Modernisasi lib/autonomous-recipe-engine.js ke lib/autonomous-engine.js dengan backward-compatible facade
- Resolusi target_clips_count dan parameter preset pada autonomous multiplier pipeline
- Pembaruan import path pada 1-click API, cron scheduler runner, dan test suite
- Perbaikan safe async ALTER TABLE pada createMultiplierTask

## V2.35.2 — Enable End-to-End Autopilot for Scheduled Multiplier Campaigns (06/11/2026)
- Bypass manual waiting_approval for autopilot multiplier tasks
- Set enable_glabs in multiplier audio config
- Auto-transition multiplier scheduled tasks from remaking to audio and visual generation

## V2.35.1 — Brand Preset Filtering in Auto Pipeline Modal (06/11/2026)
- Hydrate custom operator presets from tenant_settings
- Resolve brand UUID to brand name for accurate matching
- Synchronize presets on campaign card click and group with optgroup

## V2.35.0 — Auto Pipeline 5-in-1 Engine (Multiplier & Recipe Labs) (06/11/2026)
- Multi-campaign 5-in-1 engine support
- Multiplier viral angle variations with zero-repetition
- Recipe Labs composite grid 12-slot photo & FB article

## V2.34.0 — Multi-Campaign Support for Instant 1-Click Pipeline (06/11/2026)
- Adaptive 1-Click Instant UI for Product, Editorial, and Recipe
- Dynamic preset routing per campaign kind
- Single-pass product & editorial instant video generation

## V2.33.0 — Multi-Campaign Auto Pipeline Engine (Product & Editorial) (06/11/2026)
- Multi-campaign auto pipeline support (Product, Editorial, Recipe)
- Dedicated row generation for catalog products & brand pillars
- Campaign filter tabs & dynamic color-coded cards
- Integrated with Cloudflare R2 Staging and Tenant Isolation

## V2.32.170 — Fix Repliz R2 Staging & Tenant Context Isolation (06/11/2026)
- Dual media staging provider for Repliz (R2 Custom Domain & G-Drive)
- Fix scheduler tenant isolation and Gemini API key resolution
- Update staging constraint and settings UI for R2

## V2.32.169 — Auto Pipeline Run Now Non-Blocking & Smart Gemini Cascade (06/11/2026)
- Smart Gemini cascade: tangani Timeout 180s dan fast-cascade 503 tanpa membuang gemini-3.8-flash
- Non-blocking background runner pada Run Now API untuk mencegah timeout proxy
- Live UI spinner, status banner berjalan, dan auto-polling pada kartu jadwal Auto Pipeline

## V2.32.168 — Fix Planner Not Found pada Auto Pipeline Scheduler & Multi-Tenant Safety (06/11/2026)
- Sertakan tenant_id pada createDraftContentPlanner dan teruskan di executeContentPlanner
- Toleransi multi-tenant dan auto-healing record NULL pada withPlannerGenerationLease
- Auto-migrasi default default_tenant dan backfill database PostgreSQL
- Unit test isolasi tenant lease pada content planner

## V2.32.167 — Kategori Resep Kuliner Modal & Integrasi Bahasa Preset AI (05/11/2026)
- Kategori Resep Kuliner 4 card dengan smart auto-detection & manual override pada modal buat/edit jadwal auto pipeline
- Visualisasi badge bahasa target preset dan persona suara MiniMax pada modal jadwal
- Sinkronisasi otomatis voice persona saat ganti target_language di Preset Manager
- Mandat bahasa AI eksplisit pada recipe production adapter untuk menghasilkan VO naskah resep dan caption 100% selaras bahasa preset

## V2.32.166 — Fix Repliz Publishing Payload Mode to Live (05/11/2026)
- Memperbaiki properti publish_mode menjadi live dengan scheduled_at
- Membersihkan status last_error secara otomatis saat sukses dispatch ke Repliz

## V2.32.165 — Multi-Platform Repliz Selector dengan Live Search dan Format Waktu 24 Jam (05/11/2026)
- Menegaskan format 24 jam WIB dan petunjuk jam pada modal dan scheduler
- Menyempurnakan selector multi-platform Repliz dengan live search dan filter tabs
- Menambahkan tombol sinkronisasi live untuk 33+ akun Repliz API

## V2.32.164 — Auto Pipeline Scheduler dan Integrasi Multi-Platform Repliz Publishing (05/11/2026)
- Menambahkan fitur penjadwalan rutin otomatis dengan pengaturan waktu pembuatan dan waktu publish terpisah
- Mengintegrasikan auto-publish multi-platform Repliz (Instagram, TikTok, Facebook, YouTube)
- Menambahkan manajemen siklus hidup jadwal (active, paused, archived, run-now test)

## V2.32.163 — Integrasi Preset Manager dan Clean UI Auto Pipeline (05/11/2026)
- Menghubungkan menu Auto Pipeline dengan Preset Manager untuk resolusi klip dinamis 4, 6, dan 8 klip
- Memindahkan kontrol finishing subtitel dan transisi sepenuhnya ke Preset Manager
- Menyederhanakan UI Auto Pipeline menjadi super clean tanpa form override manual
- Menambahkan seeder preset habitfolk_6clips_quick, habitfolk_8clips_deep, dan dapurbotani_4clips_healthy

## V2.32.162 — Konfigurasi Efek Transisi Video di Menu Auto Pipeline (05/11/2026)
- Menambahkan selektor efek transisi video (7 opsi FFmpeg XFade) dan durasi di menu Auto Pipeline
- Mengintegrasikan parameter video_transition dan transition_duration ke API route dan autonomous engine
- Menyatukan kontrol pascaproduksi subtitel dan transisi dalam panel terpadu berdesain semantic tokens

## V2.32.161 — Perbaikan Motion Text minimal_white Super Slim & Zero Badge (05/11/2026)
- Memangkas tinggi kartu minimal_white dari 336px menjadi 75-100px auto-height
- Menghapus badge header HOOK dan brand pada minimal_white sehingga hanya menampilkan naskah narasi
- Update sampel video showcase dan mockup_minimal_white_card.html

## V2.32.160 — Perbaikan Motion Text floating_white_yellow Word Reveal & Spasi (05/11/2026)
- Implementasi word-by-word reveal pada floating_white_yellow dengan kata aktif warna kuning dan kata lewat putih
- Memperbaiki jarak spasi antar kata dengan atribut dx eksplisit dan xml:space=preserve di SVG engine
- Update video sampel showcase dan mockup_remux_showcase.html

## V2.32.159 — Mockup Galeri Showcase Motion Text & Transisi FFmpeg (05/11/2026)
- Menyediakan skrip generate-remux-showcase.js untuk batch render sampel motion text dan transisi video
- Membuat public/mockup_remux_showcase.html dengan semantic CSS tokens dan video player interaktif
- Menambahkan whitelist route mockup di middleware dan dukungan MIME type html pada temp streaming

## V2.32.158 — Auto Pipeline Form UI Cleanup & Horizontal Pixel Alignment (05/11/2026)
- Hapus 4 teks helper yang tidak perlu pada baris form Auto Pipeline
- Setel default Target Video Resep menjadi 1 video
- Selaraskan baris dropdown dan input secara horizontal presisi 1 garis
- Sediakan mockup perbandingan standalone HTML

## V2.32.157 — Auto Pipeline Motion Text Control & Style Selector (05/11/2026)
- Tambahkan toggle ON/OFF Motion Text dan 3 style cards pada Auto Pipeline
- Sediakan selector posisi subtitel layar dan live animation preview box
- Hubungkan parameter motion text dari API ke database pillar_campaigns dan worker FFmpeg
- Sediakan mockup interaktif standalone dan test suite verifikasi database

## V2.32.156 — Fix JSX Syntax in Auto Pipeline Visualizer (05/11/2026)
- Perbaiki penutupan sintaks ternary dan map JSX pada tabel riwayat kampanye Auto Pipeline
- Pastikan build produksi Webpack Next.js berhasil 100%

## V2.32.155 — 7-Stage Factual Live Execution Visualizer Auto Pipeline (05/11/2026)
- Implementasikan 7 kartu tahapan faktual pada Live Execution Visualizer Auto Pipeline
- Gantikan timer semu dengan status agregat riil dan polling adaptif 2.5s
- Tambahkan Live Telemetry Console Bar dan integrasi inspeksi klik riwayat kampanye
- Sediakan mockup HTML interaktif standalone dan test suite verifikasi status faktual

## V2.32.154 — Add Category Selector UI with Smart Auto-Detection (05/11/2026)
- Tambahkan 4 kartu pilihan kategori kuliner interaktif pada Form Auto Pipeline
- Implementasikan Smart Auto-Detection real-time berbasis kata kunci topik resep
- Perbarui fallback default engine dari minuman ke makanan_utama dan teruskan kategori ke API & engine
- Sediakan mockup HTML interaktif standalone dan test suite unit verifikasi kategori

## V2.32.153 — MCP MAKNA Flow untuk kampanye produk (05/11/2026)
- Tambah MCP server HTTP dan stdio melalui Operator API dengan isolasi tenant yang sudah ada
- Sediakan katalog, pembuatan kampanye idempoten, dan status dengan checkpoint creative review
- Tambah pengujian protokol dan panduan konfigurasi serta batas integrasi ChatGPT

## V2.32.152 — Fix brand_profiles column query in recipe scan (05/11/2026)
- Use bp.brand_name instead of bp.account_name in scanAndSyncExistingCampaigns

## V2.32.151 — Await updatePillarCampaignItem in G-Labs and FFmpeg stages (05/11/2026)
- Add await to updatePillarCampaignItem and insertGlabsTask in scheduler processors

## V2.32.150 — Fix dynamic import of universe manifests in scheduler (05/11/2026)
- Use await import for universe manifests in processPillarGlabs

## V2.32.149 — Enforce sequential recipe workflow and fix TTS voiceover fallback (05/11/2026)
- Add start frame stage before TTS and video
- Fix voiceover fallback in processPillarTts
- Guard visual completion by target_clips_count

## V2.32.148 — Fix Auto Pipeline approval revision type cast and verify HabitFolk recipe (05/11/2026)
- Fix PostgreSQL review_revision type casting in autonomous recipe engine
- Verify end-to-end recipe generation for HabitFolk air fryer baked potato

## V2.32.147 — Dedicated Auto Pipeline Menu and ContentFlow Hub Sync (05/11/2026)
- Add dedicated Auto Pipeline menu at top of WORKFLOW above YouTube Studio
- Create page app/auto-pipeline/page.js with dynamic brand preset filtering
- Enable auto_sync_contentflow to automatically synchronize completed videos to ContentFlow Hub

## V2.32.146 — Autonomous Recipe Pipeline Engine (05/11/2026)
- Add autonomous 1-click recipe engine and brand-filtered VI preset dropdown
- Support auto-approval and dynamic outro CTA on full autopilot
- Hydrate 8-clips @ 4s Omni Flash with Minimax persona

## V2.32.145 — Integrasi Motion Text Engine & Video Transitions Fase 2 (05/11/2026)
- Mesin motion text SVG Sharp 3 style (TikTok, CapCut, Clean White)
- Transisi video FFmpeg XFade multi-klip
- Kontrol UI Fase 2 di Settings & Quick VO modal
- Schema migration PostgreSQL dev & public

## V2.32.144 — Add Quick Edit Voiceover Modal for completed OPC items (04/11/2026)
- Add Quick Edit Voiceover modal in campaign detail UI
- Add PATCH endpoint for voiceover revision with auto-remux
- Retain visual clips during audio-only edits

## V2.32.143 — Reactivate Hook Matrix with 8-11 word limit and dynamic environment synchronization (04/11/2026)
- Enforce strict 8-11 word spoken hook contract in Content Planner
- Inject dynamic environment mandate in visual identity allocator and prompts engine
- Sanitize AI tags and prefixes from hook voiceovers

## V2.32.142 — Fix undeclared campaignData ReferenceError in processPillarGenerator (04/11/2026)
- Remove undeclared campaignData reference in processPillarGenerator and fallback to tempCampaign/campaign
- Cleanly support bridge_at_clip and target_clips_count resolution

## V2.32.141 — Fix ReferenceError clipIndex in scheduler applyReplacements (04/11/2026)
- Add missing clipIndex parameter to applyReplacements in processPillarGenerator and processReAnalyzer
- Export unified applyPromptReplacements helper with complete unit test coverage

## V2.32.140 — OPC Grounded Start Frames Queue and Inspection Utilities (04/11/2026)
- Add apply-grounded-campaign-w-matrix utility script
- Add check-revision-status monitor script
- Add queue-campaign-start-frames automation script

## V2.32.139 — Universal Grounded W'S Matrix Visual Diversity and Anti-Monotony (04/11/2026)
- Eliminate domestic furniture bans on pre-bridging clips in prompts.js
- Enforce grounded real-life context from W'S Matrix across all visual styles
- Forbid monotonous glass tube and floating pedestal repetition

## V2.32.138 — Fix Start Frame Premature Completion and Stale Path Overwrite (04/11/2026)
- Prevent finalizeStartFrameCheckpoint from overwriting in-flight assets with stale paths
- Synchronize t2i_images_json to nullify queued clips during revision queueing
- Keep start frame aggregates strictly truthful

## V2.32.137 — Fix Start Frame Product Isolation on Pre-Bridging Clips (04/11/2026)
- Clean visual identity presets from hardcoded brand and clip sequencing
- Enforce strict pre-bridge tuple isolation in prompt builder
- Make scheduler regex replacements clip-aware
- Add gateway prompt sanitizer in opc-start-frame-request

## V2.32.136 — Eliminasi Hardcoded Klip 3 & Isolasi Solusi Produk Pra-Bridging (03/11/2026)
- Dinamisasi aturan tangan POV dan alur cerita solusi agar adaptif mengikuti bridge_at_clip
- Pembersihan instruksi hardcoded bahan spesifik GarliBee pada fase sebelum bridging di KB Objek Metafora
- Perbaikan tipe data bridgeAtClip dari string ke number untuk mencegah bug konkatenasi string Zona 3
- Penyelarasan dynamic story curve micro-KB dengan titik bridging kampanye
- Penegasan isolasi ketat terhadap bahan dan formula produk sebelum titik bridging resmi

## V2.32.135 — Integrasi Penuh Data Content Planner ke Kampanye Pilar (OPC) (03/11/2026)
- Meneruskan field Category CEP, Ws Matrix, Context, VFO, Strategic Angle, dan Evidence dari Content Planner ke row_creative_payload kampanye pilar
- Menyuntikkan seksi STRATEGIC PLANNING CONTEXT ke prompt Gemini AI dan mengunci kepatuhan konteks situasi anti-drift
- Mengunci naskah hook asli dari Content Planner agar wajib dibacakan persis di voiceover Klip 1 tanpa tertimpa template analogi generik
- Mempertahankan aksi visual panduan Klip 1 pada storyboard dan t2i_prompts klip awal

## V2.32.134 — CF Content Planner Skill (03/11/2026)
- Complete portable CF Content Planner with optional content pillars and three planning modes
- Add deterministic distribution locked strategy validation and single field regeneration checks
- Add offline tests and realistic planning demonstrations

## V2.32.133 — Add Flexible Category Entry Point Selector to Content Planner (03/11/2026)
- Add sequential vs selective CEP strategy modes for product campaigns
- Support arbitrary subset of 6 CEP triggers with balanced round-robin distribution
- Harmonize selective CEP with CEP-As-Pillar architecture when brand pillars are disabled
- Persist CEP selection mode and active CEP array in metadata_json
- Add interactive segmented mode switch and multi-select badge pills to Content Planner form
- Add comprehensive unit test suite in tests/content-planner-selective-ceps.test.js

## V2.32.132 — Implement 100% CEP-As-Pillar Architecture When Brand Pillars Are Disabled (03/11/2026)
- Update buildDistributionPlan to mirror category_cep into pillar when pillars are explicitly empty
- Inject strict 100% CEP-driven prompt directive to Gemini AI in Content Planner
- Add comprehensive unit tests in tests/content-planner-cep-as-pillar.test.js

## V2.32.131 — Register 4 GarliBee Metaphor Visual Identity Presets (03/11/2026)
- Integrasi 4 preset visual identity metafor: hydraulic_pipeline_metaphor, decompression_gauge_metaphor, chrono_restoration_metaphor, luxury_rheology_metaphor
- Tambahkan unit test otomatis di tests/garlibee-metaphor-visual-identities.test.js
- Dokumentasi 5 visual mode dan naskah 6 CEP GarliBee di public/storyboards_5_new_modes_garlibee.md

## V2.32.130 — Integrate investigative_faceless visual style and presets (03/11/2026)
- Add investigative_faceless visual style to content planner and pillar campaign forms
- Register forensic_whistleblower_archive and deductive_pinboard_matrix presets
- Inject INVESTIGATION_NARRATIVE_KB into generator pipeline with dynamic N-clip pacing

## V2.32.129 — Make brand profile content pillars optional for product campaigns (03/11/2026)
- Add use_brand_pillars option to content planners
- Allow product campaigns to bypass brand pillars while preserving brand context and affiliate binding
- Add interactive toggle switch and pillar preview chips in PlannerConfigurationForm

## V2.32.128 — Register artisanal_apothecary_metaphor Visual Identity Preset (03/11/2026)
- Daftarkan preset visual identity artisanal_apothecary_metaphor dengan palet dark walnut dan amber apothecary
- Validasi schema v2 dan kompatibilitas vi_ prefix
- Sediakan mockup interaktif simulasi di public/mockup_artisanal_apothecary_preset.html

## V2.32.127 — Enforce Dynamic Living Analogy Script on Metaphor Hook (02/11/2026)
- Ganti kewajiban custom_hook statis dengan Living Analogy Hook pada mode metafor
- Cegah negative leakage naskah medis klise di KB

## V2.32.126 — Fix Metaphor Faceless Scope and Preset Key Prefix Resolution (02/11/2026)
- Hoist isMetaphoricFaceless ke outer function scope agar terakses di seluruh generator
- Support prefix vi_ pada getSystemVisualIdentity

## V2.32.125 — Integrate Living Analogy Metaphor KB and Botanical Kinetics VI (02/11/2026)
- Injeksi OBJECT_METAPHOR_STORYTELLING_KB dan hapus REALIST_VIRAL_NARRATIVE pada mode metafora
- Prioritas mutlak 100 persen pada visual_action_guideline pipa kaca transparan tanpa kamus statis
- Alur narasi adaptif N-Beat dinamis tanpa hardcoded 6 beat
- Daftarkan visual identity preset cinematic_botanical_kinetics

## V2.32.124 — Fix Clip 1 Visual Diversity and Dynamic Placeholders (02/11/2026)
- Ganti literal template prompt Klip 1 menjadi dynamic placeholder
- Prioritaskan visual_action_guideline per baris planner
- Terapkan deteksi metafora row-first

## V2.32.123 — Strict Pure Object Only for Metaphoric Clip 1 (02/11/2026)
- Cabut biometric anchor dan kitchen table di Klip 1 mode metafor
- Tegaskan 100% pure isolated object only tanpa tangan manusia

## V2.32.122 — Fix OPC Health Metaphor Context & Disable 3D Bio-Cellular in Metaphoric Mode (02/11/2026)
- Agregasi konteks lengkap untuk deteksi health metaphor di scheduler dan prompt builder
- Otomatis menonaktifkan 3D bio-cellular saat mode metaphoric_faceless aktif
- Penguncian visual_action_guideline hasil planner ke Klip 1

## V2.32.121 — Visual Style & Metafora Objek Faceless Content Planner (02/11/2026)
- Penambahan dropdown Visual Style pada form Content Planner dan modal ingest Pillar Campaign
- Penyelarasan AI Call 2 dan regeneratePlannerRow dengan mandat metafora objek faceless dan studio botani estetik
- Perbaikan evaluasi boolean is_locked pada PostgreSQL dan migrasi kolom visual_style

## V2.32.120 — Integrasi Metafora Objek Faceless untuk 22 Topik Kesehatan (02/11/2026)
- Kamus 22 topik metafora kesehatan di lib/health-metaphors.js
- Injeksi mandat object-centric faceless di lib/prompts.js
- Penyelarasan strategic processor di lib/scheduler-processors.js
- Opsi visual_style dan badge info metafora di UI Workbench

## V2.32.119 — Fix V2 Workbench Default Tab dan Auto-Hydration Klip 1-N (02/11/2026)
- Auto-hydration video plan dari result_json jika new_video_plan_json kosong
- Set default activeTab ke storyboard untuk item ready_for_review
- Bersihkan client cache saat trigger regenerate

## V2.32.118 — Restorasi Mandat Tuple Kaya dan Anti Prompt Singkat Schema V2 (02/11/2026)
- Injeksi Mandat Struktur Tuple Wajib pada Schema V2
- Perkaya template JSON dynamicPromptFields di mode hibrida
- Restorasi prompt baris 1-6 opc_261102_nat6jl ke panjang sinematik > 1.900 karakter

## V2.32.117 — Live Preset Resolution dan Fix Wardrobe Split Color opc_261102_nat6jl (02/11/2026)
- Live preset auto-refresh pada scheduler untuk mencegah stale snapshot
- Migrasi snapshot opc_261102_nat6jl ke Soft Mocca murni
- Fix prompt t2i_prompts items 1976-1981 dari split color mocca-hijau

## V2.32.116 — Kunci Warna Wardrobe Dapur Botani Female Soft Mocca dan Male Raw Linen (02/11/2026)
- Kunci 1 warna wardrobe tunggal Soft Mocca untuk Dapur Botani Female
- Kunci 1 warna wardrobe tunggal Unbleached Raw Linen untuk Dapur Botani Male
- Tambahkan negative prompt anti wardrobe color change antar scene
- Update database PostgreSQL staging dan dev serta unit test

## V2.32.115 — Konsolidasi Dual Preset Dapur Botani Female dan Male (02/11/2026)
- Hapus duplikat preset lama vi_dapurbotani_apothecary_3d di database staging dan dev
- Migrasi kampanye opc_261101_xpmvb1 ke vi_dapurbotani_apothecary_3d_female
- Konsolidasi seeder ke dua preset resmi Dapur Botani Female dan Male

## V2.32.114 — GarliBee Fermented Solo Garlic Botanical Truth dan Anti Multi-Clove (02/11/2026)
- Injeksi otomatis Botanical Truth Bawang Lanang fermentasi 3 bulan ke lib/prompts.js
- Negative blocker anti multi-clove dan anti raw white garlic di setiap klip
- Update database PostgreSQL produk GarliBee squircle glass jar
- Unit test dan mockup interaktif visual

## V2.32.113 — Dapur Botani Dual Visual Identity Male dan Female Syari (02/11/2026)
- Penambahan preset Dapur Botani Female Syari Classic wrists covered
- Penambahan preset Dapur Botani Male Botanist forearms exposed
- Update seeder PostgreSQL dan unit test

## V2.32.112 — Dual-Realm 3D Bio-Cellular di Organic Pillar Campaigns (02/11/2026)
- Integrasi Dual-Realm Orchestration ke buildOrganicPillarPrompt
- Pendaftaran style key 3d_bio_cellular di Visual Language Catalog
- Pembaruan preset Dapur Botani dan perbaikan negatif CGI prompt

## V2.32.111 — CEP Otomatis pada Mockup Product Campaign (01/11/2026)
- Hapus input dan validasi CEP manual pada target Product Campaign
- Tampilkan CEP otomatis oleh Content Planner dan contoh hasil pada review simulasi

## V2.32.110 — Mockup Jalur Brand Editorial dan Product Campaign (01/11/2026)
- Tambahkan jalur Content Planner Brand Editorial ke Pillar Campaign
- Tambahkan jalur Product Campaign berbasis CEP dengan produk wajib pada target
- Perluas simulasi batch dan review untuk lima jalur produksi

## V2.32.109 — Target Produksi Fleksibel pada Mockup Rutinitas (01/11/2026)
- Tambahkan pemilihan jalur, simpan, edit, dan hapus target produksi dinamis
- Pisahkan penyimpanan draf rutinitas dari penjadwalan simulasi
- Produksi simulasi mengikuti target yang dipilih termasuk beberapa sumber pada jalur yang sama

## V2.32.108 — Mockup Rutinitas Brand dan Review Harian (01/11/2026)
- Tambahkan mockup HTML interaktif rutinitas brand dengan semantic theme tokens light/dark
- Simulasikan produksi konten, Telegram, persetujuan review, dan penjadwalan Repliz tanpa layanan eksternal

## V2.32.107 — Dual-Realm Dynamic Visual Identity Orchestration di Multiplier Lab (31/10/2026)
- Ekstraksi visual_signature dan mechanism mode di Multiplier Worker
- Dual-Realm Narrative Orchestration di buildMultiplierPhase2Prompt untuk 3D bio-cellular cutaways
- Template prompt berlayer polimorfik antara adegan meja fisik dan simulasi 3D
- Unit test komprehensif untuk Dapur Botani, Siasat Sehat, dan Nutribake

## V2.32.106 — MiniMax TTS Resiliency: Multi-Gateway Failover Pool & Gemini Fallback (29/10/2026)
- Multi-gateway failover pool untuk mengatasi 503 gateway
- Auto retry dengan exponential backoff
- Automatic fallback ke Gemini TTS pada processPillarTts

## V2.32.105 — Penyempurnaan Recipe Exporter: Badge Exported Jelas, Clipboard Fallback, Cover 4:3 T2I & Database Persistence (28/10/2026)
- Badge exported tampak jauh lebih jelas dan tegas dengan solid fill hijau, aksen border kartu dan status terkirim
- Tombol salin URL R2 dan prompt dilengkapi helper safeCopyToClipboard dengan fallback execCommand untuk non-HTTPS
- Tombol Generate Cover 4:3 via G-Labs worker pada box prompt T2I
- Persistensi database: auto-save hasil AI Auto Enrich, tombol Simpan Draft, dan sinkronisasi naskah final saat push webadmin

## V2.32.104 — Fitur Pencarian Dinamis, Filter Asal Kampanye & Setting Bahasa Recipe Exporter (28/10/2026)
- Fix SQL tenant query pillar_campaign_items dan mapping metadata asal
- Filter chip asal kampanye dan dynamic selector di UI
- Smart search multi-field (campaign_id, nama, judul resep)
- Setting bahasa manual (auto/id/en) pada AI Auto Enrich

## V2.32.103 — Penyelarasan AI Auto Enrich Recipe Exporter ke Resilient Gemini Waterfall Engine (28/10/2026)
- Ganti manual Gemini call dengan getGeminiModel cascade
- Hapus timeout 20 detik
- Gunakan parseGeminiJSON

## V2.32.102 — Upgrade Multiplier Prompt Engine to Pillar Cinema Standard (28/10/2026)
- Phase One 150MP macro optics standard
- Direct anchor and distinct blurred wardrobe lock
- Food Truth and Cookware Truth slots
- Removal of micro-expression in faceless mode

## V2.32.101 — Fix ESM module specifiers in re-multiplier-worker (28/10/2026)
- Add .js extension to all relative dynamic imports in re-multiplier-worker

## V2.32.100 — Fix Multiplier Lab Visual Identity V2 Resolution (28/10/2026)
- Authoritative V2 preset resolution in re-multiplier-worker
- Clean hardcoded hijab wardrobe in prompts.js
- Prevent legacy syari fallback in MultiplierConfigurationForm

## V2.32.99 — Register 3 Visual Identity Presets (Dapur Botani, Nutribake, Siasat Sehat) (28/10/2026)
- Register Dapur Botani Earthy Apothecary 3D preset in Staging & Dev
- Register Nutribake Clean Modern Baking preset with anti-marble guarantee
- Register Siasat Sehat Clinical Biohack 3D Anatomy preset
- Add automated unit tests and interactive mockup showcase

## V2.32.98 — Recipe Exporter Multi-Tenant & Zero-Budget AI Key Pool (28/10/2026)
- Enforce Free Gemini Key Pool (Rp 0) per tenant di endpoint auto-enrich resep
- Integrasikan resep kampanye Multiplier Lab ke katalog Recipe Exporter
- Simpan preset Webadmin per tenant di tenant_settings via API presets
- Amankan seluruh pipeline resep dengan withTenantContext

## V2.32.97 — Perbaikan Video Mute Lokal, Smart Language Alignment & Perataan Textbox (28/10/2026)
- Membaca Video Lokal Mac Mini Langsung untuk FFmpeg Mute
- Upload Otomatis ke Cloudflare R2 Mengikuti Setting
- Smart Language Alignment Menyesuaikan Bahasa Asal Resep
- Penyelarasan Lebar Textbox Summary dan Direction 100%

## V2.32.96 — Perbaikan AI Auto Enrich dan Ingestion Resep Campaign (27/10/2026)
- Integrasi getGeminiModel Settings pada AI Auto Enrich
- Dukungan Ingestion Resep dari Pillar Campaign Items dan Content Planner Rows
- Pemolesan Resep Mempertahankan Bahan dan Langkah Asli

## V2.32.95 — Penyempurnaan Recipe Exporter Hub dan Status Ekspor (27/10/2026)
- Penyematan Sidebar Navigasi Standar pada Recipe Exporter Hub
- Live Data Ingestion dari Database via GET /api/recipes
- Penandaan Resep yang Sudah Diekspor ke Android Apps
- Audit Log Riwayat Ekspor di recipe_export_records

## V2.32.94 — Modul Export Recipe ke Android Apps & Cloudflare R2 Sync (27/10/2026)
- Modul Recipe Exporter di Sidebar dan Recipe Labs/Planner
- 1-Klik AI Auto Enrich 4 Elemen adaptif
- FFmpeg Muting dan Cloudflare R2 Sync
- Simulator Google Pixel 7 WebView

## V2.32.93 — Standarisasi Dynamic Micro-KB untuk Brand Editorial, Product Campaign, dan Multiplier Lab (26/10/2026)
- Pembuatan 3 Micro-KB mandiri (BRAND_EDITORIAL_GUIDE, PRODUCT_CAMPAIGN_GUIDE, MULTIPLIER_BRIDGING_GUIDE)
- Arsitektur Dynamic Story Curve adaptif N-klip (1 hingga 12 klip)
- Bypass menyeluruh cache 91K Master KB pada Brand Editorial, Product Campaign, Multiplier Lab, dan RE

## V2.32.92 — Standarisasi KB Pola Multiplier dan Recipe pada Pillar Campaign (26/10/2026)
- Daftarkan RECIPE_CAMPAIGN_CREATIVE dengan useKB false untuk bypass cache Master KB 91k token
- Terapkan Micro-Snippet KB 1500 chars pada OPC dengan Visual Identity
- Perluas deteksi isRecipeContent di scheduler processors dan ingest planner
- Simpan content_kind recipe_campaign secara konsisten pada createPillarCampaignItem

## V2.32.91 — Support Dual Visual Mode Pure T2V & Hybrid Lock di Recipe Campaigns (25/10/2026)
- Support Dual Visual Mode (Pure T2V & Hybrid Lock) pada Recipe Campaigns
- Menghilangkan hardcoded lock hybrid agar prompt T2V resep dieksekusi agnostik model (Omni Flash, Veo 3.1)
- Harmonisasi tab prompt di halaman detail kampanye dan form dropdown visual mode
- Menambahkan interactive simulation mockup di public/mockup_recipe_dual_visual_mode.html

## V2.32.90 — Fix Detail Kampanye OPC & Fallback Hybrid Glabs (25/10/2026)
- Pulihkan konstanta label visual overrides di lib/campaign-config-labels.js
- Tambahkan error boundary card & tombol coba lagi di halaman detail pillar campaign
- Tambahkan deteksi otomatis hybrid lock mode untuk resep/T2I prompts di scheduler processors
- Tambahkan unit test komprehensif untuk label konfigurasi kampanye

## V2.32.89 — Upgrade Multiplier Labs Bilingual & Ekosistem Modul Terpusat (24/10/2026)
- Upgrade Multiplier Labs mendukung konten US English penuh
- Modul Demografi Terpusat lib/demographic-constants.js untuk seluruh form
- Format Resep dan YouTube Shorts High-CTR bilingual di lib/content-format-constants.js
- Katalog Visual Styles, Audio-Video Sync, Niche KB, dan Compliance terpusat

## V2.32.88 — Fix ReferenceError lang in generateMinimaxVO (24/10/2026)
- Fix undefined lang variable in MiniMax TTS engine
- Explicitly define isEn and targetLanguage in generateMinimaxVO
- Add payload generation test for Indonesian and English in tests/minimax-english-voices.test.js

## V2.32.87 — Integrate 38 Official MiniMax English Voices Across All Video Campaign Menus (24/10/2026)
- Centralize MiniMax and Gemini voices into lib/voice-constants.js
- Register 38 official MiniMax English voices in backend minimax-tts.js
- Integrate 38 English voices to all 14 video campaign forms and detail views
- Add unit tests for voice registry

## V2.32.86 — Clean-slate Start Frame Reset on Storyboard Regeneration (24/10/2026)
- Clean up all start frames and asset records when retrying Generate Storyboard
- Add clear warning confirmation when regenerating storyboard in UI
- Add unit test for clean-slate start frame reset

## V2.32.85 — Multi-Language Recipe Caption Support (24/10/2026)
- Add English and Indonesian multi-language support to recipe-social-package
- Pass targetLanguage to recipe text formatters and social package in adapter
- Add unit tests for English recipe text formatting

## V2.32.84 — HabitFolk Food-First Visual Identity Fix (24/10/2026)
- Update HabitFolk preset to pure ASMR macro food prep without default caucasian male hands
- Adapt recipe production adapter framing to prioritize food transformation over hands
- Add habitfolk visual identity unit tests

## V2.32.83 — Fix Recipe AI Parser Unexpected Comma Noise (24/10/2026)
- Implement extractBalancedJson and error-position slicing recovery in safeParseRecipeJson
- Eliminate unexpected comma parser crash on trailing noise and commentary
- Add automated unit tests for trailing noise recovery

## V2.32.82 — Fix JSON parser glitch in Recipe OPC Pillar Generator (24/10/2026)
- Implement safeParseRecipeJson with jsonrepair multi-tier fallback
- Migrate recipe creative generation to generateContentFlexible with key pool
- Add jsonrepair fallback to recipe-planner and content-planner engines
- Add tests/recipe-json-repair.test.js suite

## V2.32.81 — Support Target Language in Content Planner (24/10/2026)
- Add target_language column to content_planners table with auto-migration
- Add SUPPORTED_PLANNER_LANGUAGES and normalizePlannerLanguage contract
- Inject critical English language mandate in AI Call 1 and Call 2 planner engines
- Add Target Language selector UI with HabitFolk auto-detection in PlannerConfigurationForm
- Add unit test suite tests/content-planner-language-support.test.js

## V2.32.80 — Support Sequential Wardrobe in Multiplier Lab (23/10/2026)
- Dukungan rotasi sequential wardrobe pada buildMultiplierPhase2Prompt per row
- Resolusi per-row visual overrides pada multiplier worker
- Sinkronisasi visual overrides pada MultiplierConfigurationForm

## V2.32.79 — Fix Tenant Context Multiplier Blueprint (23/10/2026)
- Bungkus endpoint generate-angles dengan withTenantContext
- Isolasi tenantContext.run pada multiplier angle generator
- Sanitasi regex UUID blueprintId defensif

## V2.32.78 — ContentFlow Studio Live Progress Tracker & Detail Logs (23/10/2026)
- Helper resolveLiveEngineState untuk tracking sub-status real-time engine domain
- Perkaya calendar dan slot detail API dengan live_engine data
- Tampilkan sub-status dan elapsed time pada kolom Status Produksi tabel studio
- Sediakan Live Tracker card, Visual Stepper 6 tahap, dan deep-link campaign sumber di modal log

## V2.32.77 — ContentFlow Studio Execution & Retry Enhancements (23/10/2026)
- Dukungan aktivasi batch v3 pada guard actions
- Aksi cepat dispatch_now dan quick retry di tabel serta modal slot
- Aktivasi ContentFlow Studio Worker di PM2 dev dan instrumentation
- Penanganan slot overdue langsung diprioritaskan saat aktivasi

## V2.32.76 — Perbaikan Bug & Fitur Mitigasi ContentFlow Studio (23/10/2026)
- Fix bug reset tanggal produksi ke tgl 1 pada wizard alokasi jadwal
- Perbaikan akun Repliz live sync tombol reload filter search & connected only
- Perbaikan guard alur status planner pillar sebelum dibawa ke wizard
- Tombol dan modal log audit trail eksekusi per baris konten
- Implementasi mitigasi manual terpilih Retry AI Worker & Reschedule Akun Target
- Filter dropdown brand profile tenant aktif reaktif pada kalender dan tabel
- Pembersihan CSS token 100% semantic dan standardisasi hierarki tipografi

## V2.32.75 — Validate Studio Campaign Wizard Steps (22/10/2026)
- Validasi prasyarat konfigurasi sebelum melanjutkan tiap langkah wizard
- Selaraskan indikator langkah Planner konfigurasi jadwal dan review
- Tunggu detail Planner dan pertahankan validasi submit canonical

## V2.32.74 — Guard Studio Planner Wizard Session (22/10/2026)
- Abaikan respons generator dari sesi wizard yang sudah ditutup
- Lindungi batch baru dari respons Planner lama dan penutupan saat commit
- Pertahankan konfigurasi canonical serta wizard campaign v2.32.73

## V2.32.73 — ContentFlow Studio Canonical Campaign Wizard (22/10/2026)
- Satukan konfigurasi menu asal dan wizard Studio untuk seluruh campaign
- Pertahankan Planner sekali pakai serta dukung RE mass dan mapping multi-angle tanpa duplikasi
- Validasi aset tenant dan pertahankan approval publishing
- Verifikasi paritas form integrasi terisolasi dan build produksi

## V2.32.72 — Fix Studio Wizard on HTTP (22/10/2026)
- Perbaiki tombol Buat Batch pada HTTP private IP
- Gunakan idempotency ID browser dengan fallback tanpa randomUUID
- Uji API crypto tidak tersedia dan build produksi

## V2.32.71 — ContentFlow Studio Campaign First (22/10/2026)
- Pilih campaign sebelum Planner dan pulihkan jalur Pillar
- Batch atomik, Planner sekali pakai, output mapping dan retry idempotent
- Koreksi approval aset final, timezone dan worker dispatch

## V2.32.70 — ContentFlow Studio (22/10/2026)
- Orkestrasi kampanye multi-engine terpadu
- Single-use Planner invariant & anti-bypass server guard
- Review kreatif & approval publishing terjadwal

## V2.32.69 — Fix Missing tenant_id on Recipe Campaigns (22/10/2026)
- Migrasi kolom tenant_id dan index pada recipe_campaigns dan recipe_items di seluruh schema
- Perbaiki Campaign Scheduler agar kebal dari error fetching tenantId
- Sertakan tenant_id aktif saat insert kampanye dan item recipe

## V2.32.68 — Recipe Labs Brand Account, Accordion & ContentFlow Hub Sync (22/10/2026)
- Tambah pilihan Brand Account pada form resep statis
- Hilangkan toggle dan panel posting Facebook Page dari Recipe Labs
- Implementasi accordion single-active pada card detil resep
- Auto-sync dan tombol manual sync ke ContentFlow Hub
- Dukungan filter sumber kampanye Recipe Labs di ContentFlow Hub

## V2.32.67 — Recipe Labs Enhancements: Bugfix Payload, Search Filter Dekonstruksi & Live Mockup Preset Kolase (22/10/2026)
- Fix ReferenceError body is not defined pada saat submit pembuatan kampanye Recipe Labs
- Menambahkan filter pencarian real-time dan badge info untuk referensi video dekonstruksi
- Menambahkan visual thumbnail preset cards dan live 1:1 preview mockup untuk layout kolase asimetris

## V2.32.66 — Arsitektur Skeduler Multi-Task & Non-Blocking Multiplier Lab (21/10/2026)
- Pemisahan query antrean Fase 1 (sekuensial naskah) dan Fase 2 (konkuren produksi)
- Refactor Multiplier worker processSingleMultiplierTask terisolasi per task
- Implementasi non-blocking multi-task queue di campaign-scheduler berbasis state.activeTasks
- Eliminasi bottleneck serial Fase 2 sehingga baris-baris dapat memproses TTS secara bersamaan

## V2.32.65 — Penyelarasan Skeduler Multiplier Campaign dengan Pillar Campaign (20/10/2026)
- Fase 1 Multiplier beralih langsung ke waiting_approval tanpa auto-render T2I
- Pelonggaran kunci sekuensial antar baris pada getEligibleSequentialMultiplierTasks
- Eliminasi double delay pengiriman start frame dan visual video

## V2.32.64 — Accordion dan Quick Jump Klip Multiplier dan Pillar (20/10/2026)
- Implementasi accordion klip storyboard pada Multiplier Lab dengan Klip 1 default terbuka
- Membuka klip lain otomatis menutup klip aktif sebelumnya
- Toolbar Quick Jump Klip pada Multiplier Lab dan Pillar Campaign

## V2.32.63 — Penyelarasan Generate All Start Frame Multiplier dan Pillar (20/10/2026)
- Hapus modal confirm popup pada generate all start frame di Multiplier Lab
- Tampilkan notifikasi toast 10 detik di pojok kanan bawah
- Transisi status Paused Ready for Review ke Fase 1 Generate Start Frame warna hijau pada Multiplier dan Pillar Campaign

## V2.32.62 — Fitur Tombol Copy Aset VO, T2I, dan I2V Multiplier Lab (20/10/2026)
- Tombol salin mandiri untuk Naskah VO, Prompt T2I Start Frame, dan Prompt I2V Motion pada detail kampanye Multiplier Lab
- Toolbar Bulk Copy untuk menyalin seluruh alur adegan sekaligus
- Simulasi mockup interaktif di public/mockup_multiplier_copy_assets.html

## V2.32.61 — Integrasi UI & API Triad Intelligence Deconstruction Lab (17/10/2026)
- Triad Intelligence Cards Masalah dan Solusi Utama pada Detail Blueprint
- Dukungan Inline Editing Rumusan Masalah pada Deconstruction Lab
- Penampilan Badge Masalah Utama pada Tabel Daftar Library Dekonstruksi
- Shortcut Peluncuran Kampanye Multiplier Lab dari Blueprint

## V2.32.60 — Integrasi Mesin Content Planner & Core Problem Continuity Multiplier Lab (17/10/2026)
- Penguncian Masalah Utama Blueprint pada Seluruh Sudut Pandang dan Remake
- Integrasi Matriks Content Planner CEP x Ws Matrix x 30 Strategic Archetypes (Fleksibel 3-20 Angles)
- Perbaikan Data Loss Payload Multiplier Lab saat Start Campaign
- Upgrade Engine Dekonstruksi V2 dan Backfill 169 Blueprint Eksisting

## V2.32.59 — Perbaikan Pengurutan Feed ContentFlow, Navigasi Langsung Multiplier & Rebind SiasatSehat (17/10/2026)
- Ubah pengurutan feed ContentFlow menjadi ORDER BY created_at DESC
- Integrasi tombol Buka di ContentFlow dan badge dinamis pada Multiplier Lab
- Rebind kampanye mul_261016_hdai8r ke brand siasatsehat

## V2.32.58 — Migrasi Database nextcloud_folder_url & Resolusi Path Aset Multiplier (16/10/2026)
- Penambahan kolom nextcloud_folder_url pada tabel re_multiplier_tasks
- Resolusi path absolut dan relatif publik untuk video, audio, dan thumbnail pada upload Nextcloud

## V2.32.57 — Penyelarasan Cloud Upload & ContentFlow Sync Multiplier Lab (16/10/2026)
- Dukungan targetParentFolder pada getCloudFolderPath untuk hierarki folder brand di Nextcloud
- Penyimpanan nextcloud_folder_url dan file naskah ganda .md pada re_multiplier_tasks
- Filter ketat ContentFlow ingest hanya untuk video status completed
- Endpoint dedicated POST /api/v2/multiplier-lab/[id]/sync-contentflow dan sync-nextcloud
- Pembaruan UI Multiplier Lab detail dengan tombol Buka Folder Aset dan badge Synced to ContentFlow

## V2.32.56 — Perbaikan FFMPEG Muxing Multiplier Lab & Penyelarasan Smart Sync Pilar Campaign (16/10/2026)
- Perbaikan percabangan if-else pada handleVisualGeneration agar task beralih ke ffmpeg_muxing
- Penyelarasan pemanggilan engine processTtsStudioMuxing dengan audio VO MiniMax
- Kelengkapan upload aset master VO dan klip adegan visual individual ke Nextcloud
- Re-muxing dan re-upload video Baris 1 kampanye mul_261016_mv3ivz

## V2.32.55 — Steady Ascending Ordering (1..N) for Multiplier Lab Campaign Detail (16/10/2026)
- Penambahan getMultiplierTasksByBatchId dengan SQL ORDER BY row_index ASC dan id ASC pada lib/db.js
- Pengurutan deterministik ascending pada API GET /api/v2/multiplier?batchId=...
- Pengurutan state tasks dan pengikatan nomor urut label berbasis row_index permanen pada app/multiplier-lab/[id]/page.js
- Mockup interaktif public/mockup_multiplier_steady_order.html dan unit test tests/multiplier-steady-order.test.js

## V2.32.54 — Fix Undefined generateRecipe in Multiplier Batch Task Creation (16/10/2026)
- Deklarasi variabel generateRecipe sebelum rowBridging pada fungsi createMultiplierBatchWithTasks di lib/db.js
- Pencegahan ReferenceError saat insert baris re_multiplier_tasks
- Unit test otomatis validasi pembuatan batch kampanye Multiplier Lab

## V2.32.53 — Dynamic Blueprint-Driven Niche & Recipe Continuity Engine (16/10/2026)
- Ekstraksi DNA Blueprint Anchor otomatis mengunci niche Health, Dessert, Herbal, atau Kuliner tanpa bias hardcoded
- Mandat ketat kesinambungan niche & entitas pada generator sudut pandang Gemini AI
- Pengikatan bahan baku visual blueprint pada teks resep caption dan voiceover di Phase 2 Multiplier
- Mockup interaktif dan unit test multi-niche verifikasi Blueprint #947017c1 dan #f467f5a1

## V2.32.52 — Multiplier Tab Numbering, Real-Time Phase Tracking, Final Video Card & Nextcloud Standardization (16/10/2026)
- Penomoran Tab 1 s/d Tab 6 dan Tab 3 khusus Resep Kuliner & Paket Medsos pada Multiplier Lab
- Pelacakan status kejadian Fase secara real-time pada kolom tabel baris konten (Generasi T2I, I2V, TTS, FFMPEG, Uploading Asset, Completed)
- Card interaktif Hasil Render Video Akhir (Final Output) pada Tab 2 dengan pemutar video dan tombol download
- Standarisasi penamaan output video (_final.mp4) dan sinkronisasi aset Nextcloud selaras Kampanye Pilar
- Perbaikan stale state React agar caption dan judul YouTube hasil generate langsung tampil di form

## V2.32.51 — Multiplier Worker Sekuensial, Save as Draft & Badge Visual Dinamis (15/10/2026)
- Eksekusi sekuensial antrean Multiplier baris demi baris via getEligibleSequentialMultiplierTasks
- Penghapusan Promise.all serentak di Multiplier Worker guna mencegah timeout 180s Gemini AI
- Fitur Simpan sebagai Draft dan Jalankan Kampanye pada Multiplier Lab
- Fitur Retry Baris pada task baris yang gagal di tampilan detail kampanye
- Badge status Storyboard, TTS Audio, dan Visual 100% dinamis tanpa status TTS palsu
- Penggantian istilah Video Render menjadi Visual di seluruh UI antarmuka Multiplier Lab

## V2.32.50 — Fix Runtime Error isPureStory is not defined di Multiplier Lab (15/10/2026)
- Deklarasi isPureStory pada submit handler pembuatan kampanye Multiplier Lab
- Dukungan penentuan otomatis mode Pure Storytelling vs Product Campaign
- Pembaruan mockup simulasi interaktif pilihan tipe kampanye

## V2.32.49 — Standardisasi ID Multiplier mul_YYMMDD, Lineage ContentFlow & Retensi 4 Accordion (15/10/2026)
- Standardisasi Campaign ID Multiplier mul_YYMMDD_6hex dan Task ID Baris N
- Lineage Video ID ContentFlow account_mul_hash_sequence yang traceable ke baris kampanye
- Retensi 100% seluruh konfigurasi 4 accordion dan injeksi ke prompt Gemini AI
- Patch database kampanye mtb_df60f17a012440f9 ke nutribake dan sinkronisasi Video ID

## V2.32.48 — Fix ContentFlow unique video constraint collision resolution and safePush (15/10/2026)
- Safely resolve duplicate video_ids across all campaigns using takenVideoIds set
- Gracefully update existing row on constraint collision in upsertContentFlowItem
- Add safePush to prevent uncaught ingestion errors

## V2.32.47 — Fix ContentFlow Multiplier Sync idempotency with existing video ID map (15/10/2026)
- Pre-fetch existing video IDs to prevent unique constraint conflicts
- Use Promise.allSettled for robust campaign ingestion

## V2.32.46 — Integrasi Multiplier Lab sebagai sumber kampanye di ContentFlow (15/10/2026)
- Tambahkan Multiplier Lab ke dropdown filter sumber kampanye dan badge kartu video ContentFlow
- Deteksi brand profile otomatis dari folder Nextcloud dan teruskan YouTube title serta resep ke content_flow_items
- Bypass allowedAccounts filtering untuk role superadmin di API ContentFlow

## V2.32.45 — Fix Multiplier Lab visual clip download and auto-recovery in FFmpeg muxing (15/10/2026)
- Ganti downloader yt-dlp ke direct HTTP fetch untuk klip video visual
- Tambahkan auto-recovery download klip dari glabs_tasks pada tahap handleFFmpegMuxing jika file lokal belum tersedia

## V2.32.44 — Penyelarasan Visual Generation Fase 2 Multiplier Lab dengan Pillar Campaign & Per-Clip Recovery (15/10/2026)
- Perbaikan type error bigint pada insertGlabsTask di lib/db.js
- Integrasi start frame t2i_images_json ke I2V start_image mode
- Penambahan micro-pacing delay 10s antar pengiriman klip video
- Per-clip recovery untuk me-reuse klip completed dan hanya me-regenerasi klip failed

## V2.32.43 — Perbaikan Sinkronisasi Voice Persona & Video Scale Zoom pada Multiplier Lab (15/10/2026)
- Normalisasi dual-casing camelCase dan snake_case pada audio_config_json
- Perbaikan mutator setCfgValue agar tidak mereset voice_persona saat video scale digeser
- Pencegahan penimpaan state lokal oleh polling interval fetchTasks

## V2.32.42 — Penguncian & Progress Real-Time Tombol Generate All T2I Multiplier Lab (15/10/2026)
- Penyelarasan status penguncian disabled pada tombol Generate All T2I selaras Organic Pillar Campaign
- Penambahan kolom regenerate_start_frames_status dan progress pada tabel re_multiplier_tasks
- Pembaruan backend API regenerate-start-frames dengan pengecekan idempotensi dan pelaporan progres real-time
- Pembaruan simulasi mockup HTML interaktif dengan visualisasi penguncian dan kenaikan progres

## V2.32.41 — Penyelarasan UI Multiplier Lab dengan Organic Pillar Campaign & Perbaikan Skeduler Otomatis (15/10/2026)
- Penyelarasan judul tiap baris item kampanye berbasis Angle dan High-CTR YouTube Title
- Penyelarasan layout kartu dan halaman detail Multiplier Lab dengan Organic Pillar Campaign
- Penyusunan 4 accordion konfigurasi dan Workflow & Production Settings Fase 2 dalam 1 kolom dengan Voice Provider & persona lengkap
- Perbaikan evaluasi scheduler Multiplier agar otomatis aktif dan dukungan toggle API

## V2.32.40 — Fix Multiplier Lab Angle Generator Column Schema Error (15/10/2026)
- Perbaiki kueri re_deconstructed_assets di Multiplier Lab angle generator dengan source_url dan alias kompatibilitas original_video_url
- Hapus kolom non-existent prompt_dna_json dan dukung narration_transcript serta injeksi viral_pattern_summary pada prompt Gemini

## V2.32.39 — G-Labs Prominent Person Guardrail & Pillar Campaign Resolution (14/10/2026)
- Tambah filter de-personalization pada sanitizeI2vPrompt untuk mencegah penolakan prominent_person oleh G-Labs Veo
- Perbaiki dan selesaikan seluruh 18 klip kampanye pilar opc_261012_lyg6eh di staging hingga 100% completed

## V2.32.38 — Multiplier Lab Recipe Toggle and YouTube High-CTR Titles (14/10/2026)
- Tambah toggle Hasilkan Resep pada formulir Multiplier Lab
- Integrasikan Recipe Mandate dan YouTube High-CTR Title pada buildMultiplierPhase2Prompt
- Sanitasi yt_title dan simpan ke re_multiplier_tasks serta UI campaign workbench

## V2.32.37 — RE Campaign Recipe Toggle and YouTube High-CTR Anti-Cutoff Titles (14/10/2026)
- Tambah toggle Hasilkan Resep Herbal & Kuliner pada formulir RE Campaign
- Integrasikan Recipe & Herbal Concoction Mandate ke Prompt Builder Gemini
- Terapkan formula High-CTR dan cleanYoutubeTitle anti-terpotong untuk YouTube Shorts
- Migrasi skema database kolom generate_recipe pada tabel re_campaigns

## V2.32.36 — Fix Repliz YouTube Video Title Using High-CTR Title Instead of Slug (14/10/2026)
- Perbaiki query claimDuePublishingJob dengan join content_flow_items
- Tambahkan title_snapshot pada publishing_jobs dan fallback di publishing-worker
- Tambahkan form input YouTube Title di modal scheduler

## V2.32.35 — Default AIGC Label Checked & Autopilot Live Publishing Without Approval (13/10/2026)
- Label AIGC default tercentang di modal scheduler
- Mode publikasi Live autopilot tanpa approval manual

## V2.32.34 — Fix Drive Staging Local Media & Needs Review Visibility (13/10/2026)
- Dukungan streaming file fisik lokal langsung ke Google Drive di drive-uploader
- Visibilitas status needs_review pada riwayat publikasi
- Reschedule antrean publikasi tertahan ke 17:47-19:57 WIB

## V2.32.33 — Perbaikan Judul High CTR YouTube Shorts OPC opc_261012_lyg6eh dan opc_261012_9ibcvk (13/10/2026)
- Pembaruan 39 judul YouTube Shorts berkualitas High CTR dan utuh tanpa terpotong
- Pencegahan pemotongan string statis pada skrip inject YouTube Title
- Sinkronisasi data judul baru pada tabel pillar_campaign_items dan content_flow_items

## V2.32.32 — Pemisahan Title & Caption Card ContentFlow serta Filter Platform YouTube (13/10/2026)
- Pemisahan visual Title dan Caption di tengah card ContentFlow
- Penambahan filter platform YouTube pada toolbar ContentFlow (5 kolom)
- Dukungan query youtube_status pada API dan repository
- Pencegahan PM2 reset pada atomic deployment macmini

## V2.32.31 — Skrip Batch Injection YouTube Title OPC (13/10/2026)
- Runner skrip inject-opc-youtube-titles.js dengan dukungan AI Gemini
- Penyuntikan YouTube Title pada kampanye opc_261012_lyg6eh dan opc_261012_9ibcvk
- Sinkronisasi data otomatis ke content_flow_items dan pipeline Repliz

## V2.32.30 — Integrasi YouTube Title pada Menu Pillar Campaign (13/10/2026)
- Dukungan YouTube Title pada AI prompt generator (Single-Pass Engine)
- Editor YouTube Title interaktif pada Workbench Pillar Campaign dengan live char counter
- Sinkronisasi otomatis YouTube Title ke Content Flow dan Publishing Scheduler

## V2.32.29 — Unified Bulk Publishing Scheduler Modal & Media Preview Guard (13/10/2026)
- Unified PublishingScheduler modal mendukung mode Single dan Bulk secara terpadu
- Media preview dinonaktifkan otomatis saat mode bulk untuk optimasi memori dan performa browser
- Endpoint batch POST /api/v2/publishing/bulk-jobs dengan kalkulasi interval fleksibel dan mode Live/Draft
- Integrasi seleksi multi-konten dan floating action dock pada Content Flow Library

## V2.32.28 — Sync Visual Identity Presets untuk Tenant PT GIM Sosmed (08/10/2026)
- Mendaftarkan preset visual identity, universe, character, location, dan brand profile ke tenant ID tnt_pt-gim-sosmed_62d0d9 di staging, dev, dan public schemas

## V2.32.27 — Registrasi 3 Identitas Visual PTGIM Sosmed (Reno, Maya, Bima) (08/10/2026)
- Mendaftarkan 3 Visual Identity Presets Schema v2 (solusi_thermal_id, ruang_akustik_id, jasa_insulasi_id) untuk tenant ptgim_sosmed
- Membuat Universe Profiles, Characters 3D (Reno, Maya, Bima), Locations, dan Brand Profiles di schema dev & staging
- Menyempurnakan resolver prompt agar mendukung face_visibility allowed pada karakter 3D

## V2.32.26 — Auto-Heal Brand-Product Binding on OPC Ingest (05/10/2026)
- Auto-activate and auto-bind brand_products in resolveAndValidateOpcProductLineage
- Prevent blocking OPC_PRODUCT_BINDING_UNAVAILABLE on valid tenant product import

## V2.32.25 — Fix Multi-Tenant Universe Manifest Cache & Planner Modal Validation (05/10/2026)
- Global manifest cache loader under __none__ tenant context
- Dynamic getUniverseManifestAsync fallback
- Defense-in-depth character reference check in ImportPlannerModal

## V2.32.24 — Fix Cartoon Universe Manifest Reference Availability & Planner Ingest (05/10/2026)
- Dukungan remote HTTP reference URL pada manifest API
- Auto-detection universe profile pada Import Planner Modal

## V2.32.23 — Paritas Referensi Karakter Universe & KB Kio Wonders (05/10/2026)
- Pembersihan negative prompt kartun di Start-Frames builder agar tidak memotong wajah/mata
- Menambahkan KB Universe Kio Wonders & WonderQuest Kids dengan dynamic fallback
- Paritas penuh injeksi gambar referensi karakter dari Universe Manager

## V2.32.22 — Dukungan Reference Images Karakter Universe ke T2I Start-Frames (05/10/2026)
- Menambahkan resolver async gambar karakter URL remote ke Base64 Data URL
- Otomatisasi injeksi referensi gambar karakter Universe ke payload T2I G-Labs pada Pillar Campaigns dan Start Frame Builder

## V2.32.21 — Deterministic Canonical Character T2I Prompt Injector (05/10/2026)
- Inject full canonical character descriptions into T2I prompts for cartoon universe scenes
- Parity with YouTube Studio canonical prompt injection in scheduler processors and regenerate-t2i API
- Update staging campaign opc_261005_1t11n5 Item 1595 with rigid Kio and BIMO canonical T2I prompts

## V2.32.20 — Fix PawVille Character Leakage & Universal Universe Linkage (05/10/2026)
- Eliminate hardcoded PawVille character leakage from prompt engine
- Prioritize Visual Identity universe linkage in campaign ingest and generator
- Dynamic character identity locks and story directives based on active universe manifest
- Sanitize staging campaign opc_261005_1t11n5 to Kio Wonders

## V2.32.19 — Integrasi Karakter Universe Manager ke Visual Identity Studio (05/10/2026)
- Mendukung linking Universe Profile ke Visual Identity subject config
- Menampilkan Grid Kartu Karakter live (Kio & BIMO) di Visual Identity Studio UI
- Sinkronisasi prompt DNA karakter ke deskripsi subjek Visual Identity
- Seeding data Kio Wonders dan WonderQuest Kids tertaut ke staging DB

## V2.32.18 — Harmonisasi Cartoon Universe & Stylized 3D Character Prompt Rules (05/10/2026)
- Export getWorldAwareKB di lib/kb-loader.js untuk perbaikan pemuatan KB kartun
- Harmonisasi Cartoon Continuity Validator untuk semesta 3D stylized human
- Penyesuaian Visual Identity Allocator & Prompts melepaskan faceless saat memakai gaya 3D cartoon
- Unit test validasi kelayakan karakter kartun 3D

## V2.32.17 — Fix Database Cache Startup Resilience & Settings Lazy-Load (03/10/2026)
- Continuous auto-retry cache load pada startup saat database connection lag
- Lazy-load ensureDbCachesLoaded pada API settings dan Google connection status
- Perbaikan ketersediaan kredensial Repliz dan integrasi di UI Staging/Dev

## V2.32.16 — Dukungan Page Source pada Deconstruct Lab (01/10/2026)
- Penambahan field input Page Source pada Modal Simpan URL ke Library (manual & CSV)
- Penambahan kolom Page Source persis sebelum kolom URL pada tabel Deconstruct Lab
- Auto-migration database dan backfill default Siasat Sehat untuk semua aset existing
- Dukungan detail view, metadata editor, dan unit test untuk Page Source

## V2.32.15 — Enforce top-down 45-deg macro angle in recipe prompt templates (01/10/2026)
- Add explicit top-down 45-deg angle to Layer 1 Optics in recipe adapter
- Synchronize I2V action camera movements to 45-deg angle
- Re-inject clean prompt structure to all 15 items in opc_260930_i2mczt

## V2.32.14 — Fix faceless culinary hands-only framing and prompt injection (01/10/2026)
- Refactor demographic presets to POV hands-first
- Inject negative prompt in startframe requests
- Standardize top-down 45-deg macro framing in recipe adapter
- Batch inject updated prompts into opc_260930_i2mczt

## V2.32.13 — Realignment Preset Visual Identity SasyaHouse ke Muslimah Student Lifestyle (30/09/2026)
- Revisi primary style dan mode routing SasyaHouse ke cinematic_realistic modern student lifestyle
- Pembersihan hardcoded food lighting dan uap panas makanan dari default global
- Aplikasi update preset sasyahouse_modern_muslimah_lifestyle ke schema staging dan dev

## V2.32.12 — Fix Visual Identity Edit Modal and Add Location Reference Assets (29/09/2026)
- Fix TypeError undefined map on PRIMARY_STYLE_KEYS in Visual Identity Studio
- Harden handleOpenEdit with safe deep fallbacks for sub-objects
- Expand Visual Reference Asset roles to include location for real photo conditioning

## V2.32.11 — Visual Identity Style Taxonomy & Safe Migration (28/09/2026)
- Tambah taxonomy 3-layer rendering medium dan art direction dengan default neutral cinematic_realistic
- Hapus silent fallback editorial_graphic_novel pada 5 system preset dan dynamic fallback allocator
- Update React UI Visual Identity Studio dan AI Builder dengan semantic CSS tokens
- Tambah audit dan migrasi aman preset tenant di PostgreSQL cluster

## V2.32.10 — Fix Empty Prompt Payload on Gemini Standard Requests (28/09/2026)
- Perbaiki pengiriman prompt text ke parts array pada standard request Gemini API di lib/gemini.js
- Cegah error No content is provided for sending chat message pada scheduler pillar_generator dan free tier
- Tambahkan unit test verifikasi payload generateContentFlexible di tests/gemini-content-payload.test.js

## V2.32.9 — Document Atomic Deployment SOT (28/09/2026)
- Add authoritative Git-based atomic deployment architecture and operating rules
- Define canonical Dev and Staging deploy, rollback, health, and database safety procedures

## V2.32.8 — Add Atomic Staging Deployment (28/09/2026)
- Deploy Staging from immutable Git releases with atomic activation
- Preserve runtime data in shared storage with validated rollback

## V2.32.7 — Harden Atomic Rollback Health Checks (27/09/2026)
- Retry Dev health checks while rollback processes start
- Restore the original release automatically when a rollback target stays unhealthy

## V2.32.6 — Enforce Atomic PM2 Release CWD (27/09/2026)
- Start Dev PM2 processes from the selected atomic release
- Reject activation when PM2 cwd or online status does not match the target

## V2.32.5 — Fix Atomic Shared Log Linking (27/09/2026)
- Ganti tracked public runtime logs dengan symlink shared sebelum build
- Pastikan kegagalan pre-activation membersihkan release dan mempertahankan PM2 legacy

## V2.32.4 — Fix Atomic Bootstrap Log Copy (27/09/2026)
- Perbaiki escaping find exec pada bootstrap Dev atomic
- Tambahkan regression assertion untuk command public runtime log copy

## V2.32.3 — Pilot Atomic Deployment Dev (27/09/2026)
- Tambahkan Git-based atomic deployment khusus Dev dengan hard guard non-Dev
- Pisahkan mutable runtime paths ke shared storage tanpa rsync delete
- Tambahkan health rollback retention contract tests dan runbook Dev

## V2.32.2 — Exact Recipe Planner Hook (27/09/2026)
- Pastikan VO klip pertama Recipe OPC memakai hook Content Planner secara verbatim
- Tambahkan validasi jumlah scene dan fidelity hook
- Sediakan repair terarah untuk sinkronisasi hook kampanye existing

## V2.32.1 — Add Reports & Token Meter to Sidebar Navigation (25/09/2026)
- Add Reports & Token Meter navigation link into Sidebar under SYSTEM section

## V2.32.0 — Implement AI Token Usage & Cost Metering Engine (25/09/2026)
- Add ai_token_usage_ledger schema migration to track Gemini API prompt and candidates tokens
- Create lib/ai-token-meter.js with Google AI Studio official Paid Tier pricing matrix
- Hook asynchronous token recording in lib/gemini.js on successful AI calls
- Add API route /api/reports/token-usage for monthly MTD usage and live activity logs
- Add AI Token & Cost Meter tab in Menu Reports with 4 metric cards, feature/model breakdown, and cost simulator
- Add unit tests for pricing formulas, caching discounts, and MTD aggregations

## V2.31.45 — Make Recipe Campaign Planner Count Flexible with Default 3 and Max 30 (25/09/2026)
- Convert Recipe Campaign planner count selector to pure number input with range 1 to 30
- Set default recipe count to 3 across frontend state, backend contracts, and planner engine
- Update validation contract constants MAX_RECIPE_COUNT to 30 and DEFAULT_RECIPE_COUNT to 3
- Add unit test for count flexibility and valid range bounds

## V2.31.44 — Proteksi Status Publikasi ContentFlow & Lineage Guard (25/09/2026)
- Proteksi status media sosial dan permalink pada upsertContentFlowItem
- Silent guard mode tanpa produk pada resolveLineageAndAffiliate
- Resolusi dinamis tenant_id dan tenantId pada auth dan settings API
- Auto-healing data status Facebook live di PostgreSQL

## V2.31.43 — Enforce 100 Percent Menu Settings Precedence for Gemini AI Models (24/09/2026)
- Strictly honor gemini_model_primary from database settings for all creative tasks
- Dynamically start waterfall chain with user primary and fallback models
- Remove hardcoded free tier overrides and update settings waterfall visualizer

## V2.31.42 — Fix POSIX Web Path Resolution and Multi-Layer Start Frame Reuse (23/09/2026)
- Create central resolvePublicFilePath and findExistingStartFrameFile in file-path-resolver
- Fix POSIX path.isAbsolute bug on web paths starting with /uploads
- Integrate disk pattern scanner fallback across processPillarGlabs, processReGlabs, and processIfcGlabs

## V2.31.41 — Fix Start Frame Reuse in Glabs, Forward video_length to Webhook, and Dinamise Gemini Models (23/09/2026)
- Reuse existing start frames in pillar_glabs to prevent duplicate T2I
- Forward video_length to G-Labs video generation for exact 4s/6s/8s/10s duration
- Dinamise Gemini AI models based on tier and menu settings
- Enhance visual identity narrative mode allocation for N-clips

## V2.31.40 — Integrate Schema v2 Visual Identity and Dynamic Mode Allocator on Pillar Campaigns (23/09/2026)
- Dynamic narrative mode allocator for 4-20 clips
- Inject Visual Identity Schema v2 prompt section with Metaphor Engine and textures
- Add visual_mode attribute to storyboard JSON output

## V2.31.39 — Fix Webhook Endpoint Resolver and Manual Review Gate for Pillar Campaigns (23/09/2026)
- Defensive resolveWebhookEndpoint helper dynamic from settings
- Add manual review pause gate before start frame T2I in OPC
- Form autofill protection and port sanitization for brand profiles

## V2.31.38 — Injeksi 4 Field Brand Identity ke Content Planner dan Pillar Generator (23/09/2026)
- Injeksi 4 field utama brand profile (brand_name, editorial_brand_context, editorial_content_goal, editorial_content_pillars_json) ke Content Planner dan Organic Pillar Campaign Generator
- Eliminasi bias analogi kuliner/teh herbal dan sesuaikan format sandwich_transition_plan pada kampanye non-bridging
- Perbaikan validasi universeConfig pada cartoon-continuity-validator

## V2.31.37 — Visual Identity Studio v2 (23/09/2026)
- Tambah multi-mode visual language dan narrative routing
- Tambah preset editorial Wa’y Siyasi
- Pertahankan kompatibilitas preset Visual Identity lama

## V2.31.36 — Multiplier Lab Non-Product Engine & Dynamic AI Angle Generator (23/09/2026)
- Dynamic AI Angle Generator dengan 5-Axis Permutation Matrix
- Zero-Repetition Anti-Duplication System
- Multi-Niche Knowledge Base Layering
- Dukungan 1-to-Multi Angle & Multi-to-1 Angle non-product bridging

## V2.31.35 — Strict Dedicated Multi-Tenant Credentials & Zero-Leakage Secrets (23/09/2026)
- Isolasi seluruh kredensial dan API key per tenant tanpa fallback ke default tenant
- Mencegah kebocoran kuota API Gemini Minimax Webhook dan Social token
- Menambahkan banner Workspace Context pada UI Settings

## V2.31.34 — Multiplier Lab Non-Product Mode with RE Viral Narrative Engine (23/09/2026)
- Menambahkan Switcher Mode Tanpa Produk (Pure Storytelling) di Multiplier Lab UI
- Bypass validasi wajib produk di API Route untuk kampanye narasi murni
- Integrasi formula viral RE Campaign (Storytelling, Problem-Solution, Educational) ke Multiplier Prompt Engine
- Menyesuaikan Worker Pipeline agar melewati pencarian produk & referensi foto saat mode storytelling aktif

## V2.31.33 — Add SOP Keamanan Secret & Zero Secret Exposure Rule (23/09/2026)
- Tambahkan SOP Keamanan Secret & Pencegahan Kebocoran API Key pada AGENTS.md
- Larangan hardcoded credential pada skrip pengujian & format placeholder netral

## V2.31.32 — Dual-Tier Adaptive Architecture & Smart Module Routing Gemini AI (23/09/2026)
- Arsitektur Dual-Tier: Buka katalog 8 model hemat pada Paid Tier (gemini-1.5-flash-8b s/d 3.8)
- Smart Module-Based Model Routing Matrix untuk 10 Menu Kampanye & Modul Pendukung
- Expanded Waterfall Fallback Chain proteksi 0% kegagalan
- Integrasi Menu Settings dinamis & status Context Caching Master KB

## V2.31.31 — Sanitize API Key placeholders & Hardcoded Test Keys (23/09/2026)
- Hapus hardcoded Google API Key pada test scripts
- Ganti format contoh dummy key di mockup dan settings dengan placeholder aman

## V2.31.30 — Fix Gemini Context Caching Model Parameter & Token Savings Log (23/09/2026)
- Fix parameter model pada getGenerativeModelFromCachedContent
- Tracking token savings cachedContentTokenCount pada log terminal
- Optimasi Paid Tier Context Caching untuk Master KB 81k token

## V2.31.29 — Visual Identity End-to-End Pipeline & VSO Terminology Renaming (22/09/2026)
- Penyelarasan submit visualIdentity pada form Single RE Campaign
- Resilient fallback pada resolveVisualIdentitySubmission
- Renaming seluruh istilah Visual Swap Overrides menjadi Visual Identity
- Update snapshot kampanye Staging re_260922_7ctaoy ke Caucasian Male

## V2.31.28 — Exponential Backoff Retry 4s-8s-16s & Resilient Waterfall Cascade (22/09/2026)
- Pola retry exponential 4s 8s 16s untuk meredakan error 503
- Kapasitas 4 percobaan per model sebelum cascade
- Penyempurnaan rantai cascade hingga gemini-flash-latest

## V2.31.27 — Pembersihan Croissant Hardcoded & Fix Sanitasi Negative Prompt (22/09/2026)
- Hapus kata kunci hardcoded croissant pada template T2I resep kuliner
- Perbaiki regex sanitasi negative prompt di webhook-client agar tidak bocor
- Validasi unit test sanitasi prompt T2I

## V2.31.26 — Eliminasi Double Safety Delay G-Labs (22/09/2026)
- Hapus sisa jeda manual loop di scheduler-processors dan multiplier-worker
- Standarisasi safety delay terpusat murni di webhook-client.js
- Performa eksekusi adegan video 2x lebih cepat tanpa jeda redundan

## V2.31.25 — Single-Pass TikTok Compliance & Zero-Token Lexicon Pre-Filter (22/09/2026)
- Injeksi guardrail kepatuhan TikTok langsung pada prompt generasi Call 1
- Zero-Token Lexicon Pre-Filter bypass 0ms untuk naskah aman
- Jeda cooldown 12s jika terdeteksi blocker untuk mencegah error 503 di Free Tier

## V2.31.24 — Culinary Continuity & Cookware Kit Lock pada Recipe Campaign (22/09/2026)
- Implementasi Locked Cookware Palette per kategori kuliner (Mixing Bowl, Pan, Utensils, Plating)
- Food-State Truth Lock dan larangan kontaminasi visual objek makanan asing pada prompt T2I/I2V

## V2.31.23 — Fix Resilient JSON Parser & Route Timeout Content Planner (22/09/2026)
- Konfigurasi maxDuration 120s dan force-dynamic pada route API execute Content Planner
- Resilient response parser di UI Content Planner untuk mencegah syntax error <!DOCTYPE HTML saat network glitch

## V2.31.22 — Fix NOT NULL Constraint Kolom Product pada Recipe Planner Organik (22/09/2026)
- Defensive fallback value pada query insert content_planner_rows untuk mode organik
- Auto-migrasi PostgreSQL DROP NOT NULL pada kolom product content_planner_rows

## V2.31.21 — Dukungan Recipe Campaign Tanpa Produk (Organik) & Konsistensi AI (22/09/2026)
- Dukungan pembuatan Recipe Campaign tanpa produk sponsor (Mode Resep Organik Murni)
- Mandat instruksi ketat AI untuk konsistensi resep canonical, takaran bahan, langkah memasak, dan storyboard kronologis
- Penyelarasan UI Content Planner dengan status badge Mode Resep Organik

## V2.31.20 — Recipe campaign: Visual Identity & Faceless Lock integration (22/09/2026)
- Integrasikan resolveVisualOverrides ke recipe adapter untuk mematuhi konfigurasi visual_overrides_json
- Terapkan Faceless Hands-Only mandate dan Wardrobe Terracotta lock
- Pastikan deskripsi aksi visual Indonesia berfokus pada gerakan tangan dan bahan resep

## V2.31.19 — Recipe campaign: V10 visual standard & unified caption (22/09/2026)
- Standardisasi prompt T2I 4-layer optics & I2V micro-pacing pada recipe adapter
- Satukan seluruh social media captions ke naskah resep utuh universal
- Lengkapi struktur storyboard, t2i_prompts, dan i2v_prompts di root result_json

## V2.31.18 — Recipe campaign: full config pass-through & TTS blocker fix (22/09/2026)
- Teruskan 11 field konfigurasi ke prompt AI: recipe_idea, visual_action_guideline, narrative_mode, mandatory_outro_line, ai_directive, featured_products, integration_step_hint, cta, clip_duration, words_per_clip, target_language
- recipe_data_json sekarang diisi saat generation selesai — fix blocker yang mencegah TTS berjalan
- Item 283-285 direset ke pending untuk regenerasi lengkap dengan semua konfigurasi

## V2.31.17 — Recipe campaign: jumlah klip dinamis dari target_clips_count (22/09/2026)
- processRecipeCampaignCreative sekarang membaca campaign.target_clips_count dan meneruskannya ke prompt AI — tidak lagi hardcode 4 klip
- Scene naming otomatis menyesuaikan jumlah klip yang dikonfigurasi
- Item 283-285 direset ke pending untuk regenerasi ulang dengan 20 klip sesuai konfigurasi

## V2.31.16 — Fix recipe campaign: storyboard tidak tampil di UI (22/09/2026)
- processRecipeCampaignCreative sekarang mengisi new_video_plan_json, video_dna_json, dan content_kind yang dibutuhkan UI
- Scenes dari result_json di-map ke unified clip format yang dibaca oleh storyboard renderer
- Backfill patch untuk item 283-285 yang sudah completed tapi belum punya new_video_plan_json

## V2.31.15 — Tambah gemini-flash-latest sebagai fallback terakhir cascade (22/09/2026)
- gemini-flash-latest ditambahkan sebagai tier ke-5 di GEMINI_CASCADE_ORDER — wildcard model Google yang aktif saat semua versi spesifik overloaded

## V2.31.14 — Gemini Waterfall: Full Cycle Retry & Anti-Loop Fix (22/09/2026)
- Tambah mekanisme 4-cycle retry loop di gemini.js — semua model 503 trigger pause 30 detik lalu coba ulang seluruh waterfall
- QUOTA_EXHAUSTED sekarang reset item ke pending bukan failed di processPillarGenerator untuk mencegah infinite loop scheduler
- Identifikasi root cause looping: auto-recovery scheduler salah reset status processing ke pending saat job error

## V2.31.13 — Hapus deprecated gemini-2.5-flash dan tingkatkan ketahanan Waterfall Gemini (21/09/2026)
- Hapus model deprecated gemini-2.5-flash dan gemini-2.0-flash dari daftar rekomendasi
- Integrasi getCascadeAction untuk cascade otomatis saat Google mengembalikan 404 atau 503
- Wrap seluruh eksekusi Gemini di scheduler-processors dengan makeModelResilient
- Update UI Pengaturan Model AI dengan 4 model aktif resmi dan live waterfall visualizer

## V2.31.12 — Integrasikan Waterfall Sequential Fallback ke generateContentFlexible (21/09/2026)
- Menghubungkan getModelWaterfallChain ke executeContentGeneration untuk eksekusi storyboard OPC

## V2.31.11 — Fix renderCollapsibleCard closing parenthesis di Menu Settings (21/09/2026)
- Memperbaiki penutupan fungsi renderCollapsibleCard pada Settings Page

## V2.31.10 — Fix JSX nesting tags di Menu Settings (21/09/2026)
- Menyempurnakan penutupan div dan rendering container Gemini Model Waterfall

## V2.31.9 — Fix JSX syntax di Menu Settings Waterfall visualizer (21/09/2026)
- Memperbaiki penutupan tag JSX pada Card Gemini Configuration Settings

## V2.31.8 — Implementasi Waterfall Sequential Fallback Gemini AI (21/09/2026)
- Menambahkan rantai fallback berurutan otomatis (3.8 -> 3.7 -> 3.6 -> 3.5 -> 2.5) saat Google 503
- Memperbarui Menu Settings dengan Live Waterfall Chain Visualizer
- Mencegah bottleneck dan loop retry berkepanjangan pada kampanye OPC

## V2.31.7 — Unifikasi Ingest ke OPC Recipe Campaign & Konfigurasi Dinamis Model Gemini AI (21/09/2026)
- Menyeragamkan tombol Ingest ke OPC pada Recipe Campaign agar membuka ImportPlannerModal
- Mendukung ingestion multi-product dan recipe lineage pada Pillar Campaign OPC
- Menambahkan pemilihan dinamis model Gemini AI (gemini-3.7-flash, gemini-3.8-flash, custom) di halaman Settings

## V2.31.6 — Enrich Recipe Campaign dynamic canonical recipe generation and drawer rendering (19/09/2026)
- Upgrade recipe planner engine schema to output complete canonical ingredients, steps, and storyboards
- Eliminate static hardcoded fallback ingredients in content planner recipe drawer
- Enrich multi-product synergy recipe rows with distinct measurements and steps

## V2.31.5 — Fix ImportPlannerModal preset loading, clip duration ingestion, and dynamic micro-pacing sync (17/09/2026)
- Synchronize clip_duration and calibrated word limits when applying presets in ImportPlannerModal
- Propagate clip_duration across pillar and RE campaign ingestion and PostgreSQL database layers
- Fix dynamic 2-beat micro-pacing for 4-second video clips
- Add unit tests and interactive mockup for preset duration loading

## V2.31.4 — Fix G-Labs image lane stale waiting lease auto-recovery (17/09/2026)
- Auto-expire stale waiting leases in glabs-image-lane-service
- Add startup cleanup in db-pg for orphaned waiting leases
- Unblock start frame generation on OPC campaigns

## V2.31.3 — Implement Multi-Product Synergy Strategy for Recipe Campaign (17/09/2026)
- Add Multi-Product Synergy Strategy mode
- Co-integrate ingredients and appliances into single recipe
- Register multi-product bindings per recipe item in OPC

## V2.31.2 — Fix OPC Ingest and Multi-Product Snapshot for Recipe Campaign (17/09/2026)
- Fix createPillarCampaignBundle signature in recipe campaign ingest
- Add persistent multi-product snapshot and auto-hydration from product_extractions
- Rotate all selected catalog products across generated recipe rows

## V2.31.1 — Fix Recipe Planner execution and key resolution (16/09/2026)
- Fix content_planner_rows column insertion for recipe campaign
- Fallback Gemini API key resolution to environment and key pool

## V2.31.0 — Recipe Campaign Content Planner (16/09/2026)
- Integrasi Recipe Campaign pada menu Content Planner
- Single-pass culinary engine & teks resep lengkap
- Start frame checkpoint & ContentFlow publishing

## V2.30.15 — Fix OPC Start Frame Product Reference on Bridge Duration Zero (16/09/2026)
- Support bridge_duration_clips = 0 to cover product references up to target_clips_count
- Fix T2I bridge lane isolation and start frame expected count in hybrid_lock mode
- Add automated tests for bridge_duration_zero contract and parity

## V2.30.14 — Fix OPC Scheduler Premature Visual Status and FFmpeg Guard (16/09/2026)
- Fix premature idempotent completion for asynchronous video stage in campaign scheduler
- Add preflight validation for visual_clip_paths in processPillarFfmpeg
- Harden videoPaths parsing and validation in processTtsStudioMuxing
- Add automated unit tests and reset stuck OPC campaign items

## V2.30.13 — Fix Ambiguous Tenant ID in Content Planner AI Engine (16/09/2026)
- Fix ambiguous tenant_id column in getProductHistoryDigest and getEditorialHistoryDigest
- Harden interceptQuery with table alias detection for JOIN queries
- Add multi-tenant content planner digest test suite

## V2.30.12 — Fix OPC Campaign Stale Processing & PM2 Memory Limit (14/09/2026)
- Naikkan max_memory_restart PM2 Staging ke 8G dan Dev ke 4G
- Implementasi auto-recovery stale processing items pada campaign scheduler
- Rekonsiliasi status idempotent stage untuk cegah looping
- Perbaiki async error handler pada processPillarGenerator

## V2.30.11 — Filter Active Content Planners di Affiliate Studio (12/09/2026)
- Filter out archived planners in Affiliate Studio planner adapter
- Update projectPlannerSummary to count active planners only

## V2.30.10 — Fix Content Planner Metadata Column & Dispatch Fields (12/09/2026)
- Add metadata_json and supporting columns to content_planners & rows migrations
- Ensure calendar dispatch populates complete column set without database column errors

## V2.30.9 — Harden API Tenant Wrapper with Async Cluster Session Fallback (12/09/2026)
- Enable getCurrentUserAsync fallback in withTenantContext for PM2 cluster workers
- Ensure session validity across multi-worker deployments

## V2.30.8 — Fix PostgreSQL Schema Search Path for Multi-Environment Shared Tables (12/09/2026)
- Add public fallback to PG_SEARCH_PATH in lib/db-pg.js
- Ensure staging and dev schemas resolve shared products catalog without 500 errors
- Restore full visibility of 24 content schedules in Staging environment

## V2.30.7 — Fix Content Calendar DB Query & Brand Profile Persistence (12/09/2026)
- Fix column p.price does not exist error in schedule listing
- Add brand_profile_id column and migration to affiliate_content_schedules
- Ensure robust calendar CRUD persistence and case-insensitive brand lookup

## V2.30.6 — Affiliate Studio Workflow V2 Continuous Pipeline (12/09/2026)
- Dual-View Content Calendar (30-day grid & row mode) with inline toolbar dispatch
- 6 CEP AI Planner with Bulk Approval and Ingest to Production
- Pillar Production Workspace with Scene Inspector (Storyboard, VO, T2I, I2V)
- Embedded Publishing with preflight checks and Controlled Scheduler
- Commercial Performance dashboard with Closed Advisory Learning Loop

## V2.30.5 — 1-Column Product Campaign with Search Box and 6 Category CEPs (12/09/2026)
- Penataan 1 kolom vertikal ergonomis pada form Product Campaign kalender konten
- Penambahan fitur live search box produk dengan lebar 100% selaras
- Standardisasi 6 Category CEP resmi MAKNA Flow pada kalender dan preview jadwal
- Penerapan 100% semantic CSS design tokens pada seluruh modal dan form

## V2.30.4 — Clean up product option label in Content Calendar (12/09/2026)
- Menampilkan hanya nama produk pada dropdown pilihan produk Product Campaign
- Menghapus tampilan teks harga kosong Rp 0

## V2.30.3 — Dynamic Proportional Pillar Multiplier for Brand Editorial Calendar (11/09/2026)
- Penyesuaian dropdown Jumlah Konten Brand Editorial berdasarkan total pilar brand aktif
- Dukungan opsi kelipatan 1x hingga 4x ide per pilar hingga 28 konten sebulan
- Penyelarasan opsi 4 siklus 6 CEP pada Product Campaign dan mockup standalone

## V2.30.2 — Streamline Product Edit Modal with 3-Tab Semantic UI (11/09/2026)
- Perombakan ProductDatabaseModal menjadi 3 tab ergonomis
- Penerapan 100 persen Semantic CSS tokens untuk Light dan Dark mode
- Penyatuan komponen modal pada menu Product Database dan Affiliate Studio

## V2.30.1 — Align Content Calendar Plan Modal with Brand Profile Pillars & Product Database Modal (11/09/2026)
- Integrasi ProductDatabaseModal lengkap pada tab products
- Penyelarasan layout modal kalender Brand Editorial di kiri dan Product Campaign di kanan
- Pilar konten dinamis dari brand profile aktif

## V2.30.0 — Affiliate Studio Content Calendar & Product Edit Modal (Repliz Aligned) (11/09/2026)
- Penyederhanaan Tab Products & Modal Edit Produk
- Penambahan Tab Content Calendar interaktif dengan multi-platform broadcast
- Penyelarasan arsitektur jadwal dengan Repliz Publishing API

## V2.29.48 — Penambahan Multi-Platform Publish Badges pada Searchbox ID Konten (11/09/2026)
- Menampilkan badge status publikasi per platform (IG, TikTok, FB, YouTube) atau Belum Terpublikasi pada dropdown searchbox Video ID
- Memudahkan identifikasi video fresh vs cross-posting dengan Semantic CSS

## V2.29.47 — Migrasi Semantic CSS Kalender Konten dan Modal Detail Harian (11/09/2026)
- Migrasi seluruh pewarnaan kalender konten dan modal detail ke Semantic CSS tokens
- Memastikan teks, produk ID, dan jadwal kontras dan tajam di Dark Theme dan Light Theme

## V2.29.46 — Perbaikan UI Kalender Proporsional & Modal Detail Harian Opsi B dengan Cancel Schedule (11/09/2026)
- Menyeragamkan ukuran kotak sel kalender bulanan menjadi proporsional (fixed height 132px) dengan format ringkas 2 baris (Platform-Jam dan Produk-Video ID)
- Menambahkan Modal Detail Jadwal Harian (Opsi B) dengan vertical scroller dan aksi Batalkan Jadwal untuk status pending/scheduled
- Menambahkan c.nama_produk AS product_name pada publishing repository query

## V2.29.45 — Penyempurnaan Kalender Konten Bulanan & Filter Brand Profile Modal (11/09/2026)
- Menambahkan tampilan kalender bulanan dengan navigasi bulan dan tombol tambah jadwal per tanggal
- Memperbarui filter kalender ke Brand Profile, Platform, dan Status
- Menambahkan filter Brand Profile di modal penjadwalan konten dengan sinkronisasi otomatis dari filter kalender

## V2.29.44 — Statistik Posting Berdasarkan Produk pada Content Flow Analytics (10/09/2026)
- Penambahan filter produk dinamis dan query agregasi productsSql pada reporting engine
- Penambahan tabel statistik posting konten per produk dan leaderboard top produk teraktif di /content-flow?view=analytics
- Integrasi modal dialog sampel video post per produk dan pembaruan export CSV produk
- Deployment otomatis ke server dev Mac Mini port 5020 & 7020

## V2.29.43 — AI Visual Identity Animal & Mascot Prompt Builder Enhancement (10/09/2026)
- Enhanced AI prompt builder with vivid character instructions for non-human animals and mascots
- Ensured custom_description is always populated for custom non-human entities

## V2.29.42 — Fix Non-Human Mascot Subject Prompt Resolution (10/09/2026)
- Memperbaiki resolusi subject_prompt untuk kategori non-human animal dan mascot agar menggunakan custom_description secara utuh
- Memperbaiki negative prompt khusus maskot agar tidak memblokir anatomi wajah hewan kartun

## V2.29.41 — Fix Visual Identity AI Builder and Central Resolver Freeform Synthesis (10/09/2026)
- Menambahkan preset demografi southeast_asian_male pada prompts.js dan system presets
- Memperbaiki Central Resolver agar mendukung custom subject, wardrobe, dan environment tanpa fallback otomatis ke Muslimah atau Nordic kitchen
- Meredesain prompt AI Visual Identity Builder dengan panduan sintesis kustom dan opsi enum lengkap

## V2.29.40 — Update Support Email to sabeq83@gmail.com (10/09/2026)
- Update Support Email in Privacy Policy to sabeq83@gmail.com
- Update Support Email in Terms of Service to sabeq83@gmail.com

## V2.29.39 — Rebrand to ContentFlow & Public Pages (10/09/2026)
- Rebrand MaknaFlow to ContentFlow
- Add Public Homepage, Privacy Policy, and Terms of Service
- Update Domain to contentflow-stg.ast402.my.id
- Add Internal Enterprise Scope Notices

## V2.29.38 — Quick Repair Button for Repliz Drive Folder (10/09/2026)
- Tambahkan tombol quick action Buat/Perbaiki Folder REPLIZ Publishing di Card Google Integration Settings

## V2.29.37 — Multi-Tenant Google Workspace OAuth & Token Isolation (10/09/2026)
- Injeksi tenantId ke dalam signed OAuth state & callback binding
- Capture tenantContext pada client.on tokens auto-refresh
- Isolasi google_tokens dan google_email di TENANT_PRIVATE_SETTING_KEYS

## V2.29.36 — Fix PM2 Staging Schema & Reschedule FB Backlog (10/09/2026)
- Injeksi PG_SEARCH_PATH staging default di ecosystem.macmini.config.cjs
- Reset akun FB ke active dan rescheduling 12 job FB needs_review
- Deploy & restart bersih PM2 di server Mac Mini Staging & Dev

## V2.29.35 — Publishing Scheduler Hardening & Auto-Reconnect Gate (09/09/2026)
- Sinkronisasi status kesehatan akun Repliz & reschedule backlog 40 postingan FB mulai 10 Sept 05:09 WIB jeda 2 jam
- Penambahan Live Auto-Reconnect & Health Probe saat submit jadwal (pre-flight gate)
- Penanganan non-silent error pada worker jika akun disconnected (mencegah silent stuck)
- Background periodic health sync setiap 30 menit & visual warning banner di UI

## V2.29.34 — Smart Dynamic Micro-Pacing Generator Sesuai Durasi Klip (09/09/2026)
- Dinamisasi micro-pacing I2V dan T2V berdasarkan durasi video
- Dukungan micro-pacing 4s (2 beat), 6s (3 beat), 8s (4 beat), 10s (5 beat)
- Integrasi dinamis pada seluruh prompt builder kampanye

## V2.29.33 — Penyelarasan Video Model Lengkap di Seluruh Menu Kampanye (07/09/2026)
- Penyelarasan dropdown Video Model terpusat VIDEO_MODELS
- Dukungan Omni Flash dan Veo 3.1 di semua menu kampanye

## V2.29.32 — Fix import aliases for words-per-clip-presets (07/09/2026)
- Gunakan alias @/lib/words-per-clip-presets untuk kompatibilitas Next.js webpack build

## V2.29.31 — Smart Dynamic Dropdown Batasan Kata Omni Flash & Veo (07/09/2026)
- Pacing kata per klip 4s, 6s, 8s, 10s
- Smart dynamic dropdown pada seluruh UI kampanye
- Update ENUM contract operator-content

## V2.29.30 — Strict Phase 2 Approval Gating pada Campaign Scheduler (05/09/2026)
- Implementasi strict whitelist approval gate pada skeduler OPC dan RE campaigns
- Mencegah eksekusi prematur TTS/I2V/FFmpeg untuk item yang belum di-approve oleh pengguna
- Mengunci item non-autopilot di Fase 1 hingga tombol Approve ditekan eksplisit

## V2.29.29 — Perbaikan UI Content Planner: Filter Brand, Pencarian Produk & Arsip (05/09/2026)
- Filter by Brand Profile & Akun
- Pencarian instan nama produk & judul planner
- Fitur arsip dan pemulihan content planner

## V2.29.28 — Schedule Modal Simplification, Locked Media Type and 10m WIB Default (04/09/2026)
- Locked media type to auto-detected vertical reels badge in schedule modal
- Removed cloud file selector and raw URL inputs for clean intuitive layout
- Integrated automatic large video preview player
- Set default schedule time to precise +10 minutes in Asia/Jakarta WIB timezone

## V2.29.27 — Quick Account Search & Schedule Modal Width Alignment (04/09/2026)
- Added instant multi-attribute account search filter in Content Flow Scheduling Modal
- Aligned scheduling modal width to 840px matching accounts hub
- Expanded video combobox input to full width for comfortable layout

## V2.29.26 — Social Media Accounts Connection & Health Hub Modal (04/09/2026)
- Added Social Media Accounts Connection & Health Hub modal in Content Flow Scheduler
- Added action bar button for account status overview and live health check
- Updated Repliz account management and reconnect link to https://repliz.com/user/account

## V2.29.25 — Fix Google Drive Direct 200 URL for TikTok Repliz Publishing (04/09/2026)
- Ganti format URL Google Drive staging menjadi direct usercontent streamable HTTP 200
- Perbaikan error internal TikTok akibat redirect HTTP 303
- Uji coba live posting TikTok Dapur Botani sukses terpublikasi

## V2.29.24 — Hardening TikTok Repliz OpenAPI Compliance & Default AI Generated (03/09/2026)
- Penyelarasan 100% skema payload Repliz OpenAPI untuk TikTok
- Default opsi AI Generated dicentang untuk TikTok
- Perbaikan error internal Repliz pada TikTok video posting

## V2.29.23 — Hardening Penanganan Kegagalan Provider Repliz (Facebook Permission & TikTok Retry Policy) (03/09/2026)
- Klasifikasi deterministik kegagalan provider Repliz (Facebook permission required vs TikTok transient internal)
- Pencegahan loop retry Facebook tanpa otorisasi ulang dan isolasi status kesehatan akun
- Policy retry otomatis dengan backoff untuk error transient TikTok dan pembatasan claim budget database
- Endpoint account health check dan proteksi konfirmasi reconnect pada manual retry
- UI kartu diagnosis actionable, integrasi link dashboard Repliz, dan tombol periksa koneksi akun

## V2.29.22 — Perbaikan UI Modal Publishing Scheduler (03/09/2026)
- Waktu tayang dinamis per-platform
- Default mode publikasi Live
- Dukungan multi-schedule pada backend jobs API

## V2.29.21 — Perbaiki akses folder Drive Repliz (03/09/2026)
- Buat folder publishing melalui OAuth app
- Diagnosa folder drive.file secara tepat
- Isolasi cache dan dukung Shared Drive

## V2.29.20 — Harden Google Drive Staging untuk Repliz (03/09/2026)
- Tambah OAuth dan folder readiness gate
- Pastikan upload dan anonymous probe sebelum Repliz
- Tambah reconnect UX dan cleanup staging Drive

## V2.29.19 — Update Label Accordion Section 4 Preset Manager Menjadi Visual Identity (02/09/2026)
- Mengubah judul Accordion 4 pada Preset Manager menjadi 4. Visual Identity agar selaras dengan Kampanye Pillar

## V2.29.18 — Penyelarasan Dropdown Visual Style dan Face Visibility di Preset Manager (02/09/2026)
- Menyelaraskan opsi dropdown Visual Style di Preset Manager menjadi Cinematic, UGC, dan Macrophotography
- Menyelaraskan opsi dropdown Face Visibility di Preset Manager menjadi Faceless, POV, Silhouette, dan Cartoon Face

## V2.29.17 — Set Default Modal Content Planner ke IRT dan 6 Baris (02/09/2026)
- Mengubah default target audiens modal Content Planner ke Ibu-ibu rumah tangga
- Mengubah default jumlah baris planner ke 6 baris plan (1x CEP)

## V2.29.16 — Restrukturisasi 2 Master Preset dan Isolasi Multi-Tenant Preset (02/09/2026)
- Menyederhanakan Master Preset sistem menjadi 2 generic template: Brand Editorial Campaign dan Product Campaign
- Menambahkan dukungan alias transparan untuk kompatibilitas key preset legacy
- Menerapkan isolasi ketat custom preset per-tenant dan membungkus API route preset dengan withTenantContext
- Sinkronisasi default preset pada Preset Manager UI dan Content Automations

## V2.29.15 — Isolasi ReGen Exclusive Reference Lane OPC (02/09/2026)
- Implementasi G-Labs Image Lane Leases dengan isolasi eksklusif untuk Product Bridge dan mode shared
- Endpoint ReGen T2I diubah menjadi pure durable HTTP 202 Accepted dengan idempotency
- Penyimpanan immutable revisioned start frames dengan pencegahan race condition
- Audit request lifecycle dan normalisasi pointer active_photo produk

## V2.29.14 — Optimasi Delay T2I dan Progres Realtime Start Frame (02/09/2026)
- Pemisahan delay safety media image 3-7s dan video 10-20s
- Eliminasi delay ganda pada batch threaded T2I
- Pelaporan generation_progress real-time per klip di UI dan scheduler

## V2.29.13 — Perbaiki Referensi Product Bridge (02/09/2026)
- Gunakan referensi produk Raw/Clean kanonis dan named @tag G-Labs
- Isolasi task Product Bridge dan selaraskan polling serta model image

## V2.29.12 — Integrasi Hermes Research ke Content Planner Tahap 1-3 (02/09/2026)
- Lineage research revision dan row evidence di PostgreSQL
- Locked distribution server-side dan claim risk validator
- SSRF-safe research source verifier
- UI Research badge, evidence drawer, dan row risk chips
- Live smoke Pagibaik Rolled Oat Gluten Free 6 start frames manual review

## V2.29.11 — Hermes Run-Once Final Safety Remediation (01/09/2026)
- Dual-credential atomic rotation with memory backup and rollback
- Fail-closed agent worker bootstrap and Staging config isolation
- DB integration natural exit and clean teardown
- Hermes auth preflight with bounded retry and secret redaction

## V2.29.10 — Hermes Run-Once Operational Closure and Live Authentication (01/09/2026)
- Perbaikan kredensial Hermes Dev dan persistensi token operator
- Perbaikan lifecycle reconciliation dan penanganan ready items start frames
- Integrasi test database Dev 15/15 assertions pass
- Verifikasi live smoke car_4dd16822ab764f41 reaching awaiting_manual_review 6/6 items ready

## V2.29.9 — Lossless Preset Configuration Persistence and Full Form Hydration (01/09/2026)
- Ensure 100% configuration constants saved in preset schema v2
- Deterministic form hydration across all campaign creators
- Set bridge_at_clip: 3 for 4-clip product campaign presets

## V2.29.8 — Hermes Run-Once Final Remediation to Full Operational Readiness (01/09/2026)
- Clean unit vs integration DB test separation
- Mac Mini Dev persistent Hermes Runs API and signed callback setup
- Verified smoke run car_005499dc50b8474b with 6 items paused at manual review and 0 publishing intents

## V2.29.7 — Remediasi Hermes Run-Once dan Penguatan Keamanan (01/09/2026)
- Fix schema query brand profile tanpa kolom status dan slug
- Penguatan feature flag fail-closed dan atomic advisory lock
- Validasi kompatibilitas preset Product Campaign vs Editorial
- Pemisahan scope minimal skill (automation:read/write) tanpa publishing scope
- Penambahan test suite DB integration, concurrency, preset, dan fail-closed

## V2.29.6 — Implementasi Hermes Run-Once Content Campaign (01/09/2026)
- Implementasi fast asynchronous run-once enqueue (<2s) dan bounded status monitoring
- Durable execution_mode run_once dan request_sha256 migration
- Research-first routing untuk run-now dan run-once
- Pembaruan Hermes skill dan Operator API reference dengan fail-fast rules
- Penambahan test suite unit dan integrasi content-run-once

## V2.29.5 — Align MAKNA Skill With Hermes Metadata (01/09/2026)
- Add Hermes-native skill metadata and prerequisites
- Keep conversational automation triggers concise and discoverable

## V2.29.4 — Add Hermes Conversational Automation Skill (01/09/2026)
- Add Hermes skill for research video scheduling and review workflows
- Expose tenant-scoped automation catalog and idempotent schedule creation
- Support bounded multi-video research while keeping auto-publish disabled

## V2.29.3 — Harden Hermes Automation Integration (01/09/2026)
- Persist research context and produce exactly one selected video
- Secure Hermes callbacks with scoped signed tokens and idempotency
- Gate Repliz publishing behind exact approval and scheduled policy

## V2.29.2 — Hermes Agent Content Automation (31/08/2026)
- Tambah riset Hermes terstruktur dan orchestration run durable
- Hubungkan produksi MAKNA ke publishing intent Repliz dengan approval policy
- Tambah idempotency observability dan guardrail auto-publish

## V2.29.1 — YouTube Studio Channel Audio Production (29/08/2026)
- Pusatkan audio mode, provider, speaker dan voice persona di level Channel
- Tambahkan registry cast Series dan Episode serta immutable production snapshot
- Pisahkan pipeline standalone TTS dan native scene audio termasuk ASMR
- Validasi embedded audio dan kompilasi prompt Google Flow per shot

## V2.29.0 — Implement Channel-scoped Audio & Speaker Registry (29/08/2026)
- Consolidate speaker castings and configuration at Channel level
- Create tenant-scoped Speaker Registry and Castings
- Introduce mutually exclusive standalone_tts and native_scene_audio modes
- Add ASMR audio block validation and custom Sonic Identity profiles
- Snapshot casting context in production package and skip voice jobs under native_scene_audio
- Deploy to Dev Mac Mini server and verify smoke tests

## V2.28.29 — Fix validateSeriesConcept array bug (28/08/2026)
- Memperbaiki penanganan validateSeriesConcept di generateSeriesConcepts agar memetakan concepts array yang dihasilkan AI

## V2.28.28 — Penyelarasan Key/Speaker ID Universe & Guide (28/08/2026)
- Pemberian label Key/Speaker ID di form pembuatan karakter
- Tampilan kolom Key/Speaker ID monospaced pada kartu detail karakter
- Penjelasan fitur Build Universe dengan AI dan pemetaan Key/Speaker ID di halaman Panduan

## V2.28.27 — Tambah Panduan Menu YouTube Studio (28/08/2026)
- Menambahkan tab Panduan di sebelah tab Analytics
- Membuat komponen dokumentasi langkah-demi-langkah GuideView dalam bahasa Indonesia
- Menerapkan style semantic CSS untuk kontainer panduan

## V2.28.26 — Integrasi Multi-Speaker Narrative & Audio Blocks (28/08/2026)
- Stage A: Konfigurasi tingkat channel, series, dan episode overrides
- Stage B: Ekstensi prompt research, blueprint, dan naskah Script v2
- Stage C: Segmented turns audio generator, auto-casting suara, dan FFmpeg audio block assembly
- Stage D & E: Speaker-aware visual planning, universe canonical prompts, dan lip-sync indicator

## V2.28.25 — Fix early return in resolveVisualIdentitySnapshot for sequential rotation (28/08/2026)
- Skip early return in resolveVisualIdentitySnapshot if structured config is present
- Allows context parameters like itemIndex to correctly determine dynamic wardrobe choices
- Successfully verify sequential wardrobe cycling via test script

## V2.28.24 — Dynamically render compatible wardrobe colors in Legacy Mode dropdown (28/08/2026)
- Define demographic-wardrobe mapping constants in VisualIdentitySelector.js
- Render legacy wardrobe styles dynamically based on chosen demographic with optgroup
- Deploy updated component to Dev server

## V2.28.23 — Integrate VisualIdentitySelector into ImportPlannerModal (28/08/2026)
- Replace legacy kumu VSO form input in ImportPlannerModal with VisualIdentitySelector component
- Implement dynamic loading of campaign configs into visualIdentity state
- Map new visualIdentity state to ingest payload and saved presetConfig
- Deploy updated layout to Dev server

## V2.28.22 — Simplify VisualIdentitySelector to 2 tabs and rename Visual Swap Overrides to Visual Identity (28/08/2026)
- Remove Inline Custom tab from VisualIdentitySelector
- Group visual presets into System and My Presets optgroups
- Rename Visual Swap Overrides and VSO to Visual Identity in recipe, multiplier, sheets, and pillar campaigns views including ImportPlannerModal
- Deploy to Dev server

## V2.28.21 — Fix: Bottom navigation rail and semantic CSS in EpisodeWorkspace (28/08/2026)
- Add Back and Next tab navigation buttons to bottom of EpisodeWorkspace stages
- Refactor hardcoded hex colors to semantic CSS variables
- Deploy changes to Dev Mac Mini server

## V2.28.20 — Fix: Exclude t2v visual mode from hybrid planner (27/08/2026)
- Enforce t2i_i2v exclusively for all visual shots generated by hybrid planner
- Add repository failsafe to auto-fill i2v_prompt if missing
- Deploy changes to Dev Mac Mini server

## V2.28.19 — Fix: Remove static visual asset generation modes from hybrid planner (27/08/2026)
- Remove static_asset and broll generation modes from hybrid planner instructions
- Ensure all shots use t2i_i2v or t2v automatic AI generator modes
- Deploy changes to Dev Mac Mini server

## V2.28.18 — Fix: Auto-succeed static visual assets during hybrid package approval (27/08/2026)
- Auto-succeed diagram, map, and text_overlay static assets during approvePromptPackage
- Prevent static visual assets from remaining in draft status indefinitely in hybrid mode
- Deploy changes to Dev Mac Mini server

## V2.28.17 — Fix: Prepend character canonical prompts in plan_json of package draft (27/08/2026)
- Pre-process visual shots to prepend character canonical prompts in plan_json during package draft creation
- Support fallback values of t2i_prompt and t2v_prompt for legacy mode visuals
- Deploy changes to Dev Mac Mini server

## V2.28.16 — Fix: Auto-round invalid shot durations in planners (27/08/2026)
- Add roundToNearestAllowed utility function to hybrid and production planners
- Normalize shot durations to the closest allowed profile durations before validation
- Deploy changes to Dev Mac Mini server

## V2.28.15 — Fix: Resolve character canonical prompts in T2I generation (27/08/2026)
- Fix universe profile retrieval in production plan route to query PostgreSQL instead of SQLite
- Fix duplicate variable shadowing on profile
- Add active strategy checks to start-frame, visual adapters and production repository
- Deploy changes to Dev Mac Mini server

## V2.28.14 — Fix: Increase Generative AI request timeout threshold to 180s (27/08/2026)
- Raise default Gemini API timeout from 60s to 180s in gemini.js and affiliate-studio-builder-adapter.js to prevent timeout exceptions
- Deploy changes to Dev Mac Mini server

## V2.28.13 — Feat: Use select dropdown for channel locale selection (27/08/2026)
- Convert Channel Profile locale text input into a select dropdown with id-ID and en-US options
- Deploy changes to Dev Mac Mini server

## V2.28.12 — Feat: Localize YouTube Studio AI generator outputs based on channel and episode locale (27/08/2026)
- Add target language directives to AI prompts for series concepts, episode suggestions, research brief, blueprint, and script writing
- Verify locale-specific text output generation (English for en-US, Indonesian for id-ID)
- Deploy changes to Dev Mac Mini server

## V2.28.11 — Feat: Add collapsible sections to Channel view and fix backlog workspace navigation (27/08/2026)
- Fix backlog workspace Open Workspace click routing to use ep.channel_id and ep.series_id
- Add collapsible headers and Expand/Collapse states for Knowledge Base, AI Strategy, and Content Series
- Deploy updates to Mac Mini dev

## V2.28.10 — Feat: Add download button for final video in YouTube Studio (27/08/2026)
- Add direct download link to final and preview video players
- Add dedicated Video Final (MP4) download card next to SRT download
- Deploy modifications to dev server

## V2.28.9 — Fix unawaited final render DB queue execution (25/08/2026)
- Menambahkan keyword await pada pemanggilan run() di route API final-render agar job diproses oleh scheduler

## V2.28.8 — Audio Ducking support in YouTube Studio Render (25/08/2026)
- Mengimplementasikan kompresor sidechain FFmpeg untuk Audio Ducking otomatis
- Menyediakan fallback audio sunyi otomatis jika file video input tidak memiliki stream suara
- Memastikan kestabilan filter graph dengan menggunakan filter asplit untuk menggandakan stream Voice-Over

## V2.28.7 — YouTube Standalone TTS and Episode Voice Persona English Support (25/08/2026)
- Menambahkan 45 suara Bahasa Inggris premium MiniMax di Standalone TTS Studio
- Menampilkan pilihan suara Inggris secara dinamis di YouTube Studio episode config sesuai locale
- Menambahkan instruksi lokalisasi ketat pada prompt perencanaan naskah AI

## V2.28.6 — YouTube Narrative Timeline Duration Sync (25/08/2026)
- Menambahkan narration budget dan duration validation
- Menyimpan durasi TTS aktual dan menjaga timeline saat muxing
- Memulihkan episode anak dengan narasi dan preview tersinkron

## V2.28.5 — Scope YouTube Assembly CTA (25/08/2026)
- Menampilkan tombol Assemble & Preview hanya pada tab Video Production
- Mencegah CTA assembly muncul pada Brief & Research dan tahap lain

## V2.28.4 — Fix YouTube Assembly Completion Polling (25/08/2026)
- Mengaktifkan polling selama job assembly queued atau running
- Mereset status paket saat re-assembly agar UI otomatis membuka Assemble & Review

## V2.28.3 — Fix YouTube Studio Runtime Initialization (25/08/2026)
- Memindahkan deklarasi view dan stage sebelum digunakan oleh polling effect
- Memulihkan render halaman YouTube Studio di server Dev

## V2.28.2 — Fix Dev UI Blank Page (25/08/2026)
- Memperbaiki error kompilasi global akibat reassignment variabel immutable pada scheduler processor
- Memulihkan akses halaman login, dashboard, dan YouTube Studio di server Dev

## V2.28.1 — Fix: Convert enabledMenusEnv to Set in Sidebar to prevent TypeError crash (25/08/2026)
- Fix enabledMenusSet.has TypeError crash by converting the NEXT_PUBLIC_ENABLED_MENUS comma-separated environment variable into a proper Set object

## V2.28.0 — Sync tab indicators and fix polling auto-redirect closures for assembly (25/08/2026)
- Add stage to polling useEffect dependencies to resolve stale closure issue
- Enable Assemble & Review tab during background assembly and show Muxing indicator with spinner

## V2.27.3 — Fix: Resolve local path normalization in resolveLocalPath for leading slash-less paths (25/08/2026)
- Normalize paths with a leading slash in resolveLocalPath to properly resolve voiceover temp/ files inside public/ folder

## V2.27.2 — Fix: Resolve column updated_at does not exist error on youtube_production_jobs (25/08/2026)
- Select created_at instead of non-existent updated_at column in getLatestAssemblyJob query

## V2.27.1 — Fix: Resolve race condition in URL selectedEpisode and selectedSeries synchronization (25/08/2026)
- Prevent URL sync logic from clearing active episode state during asynchronous list fetching

## V2.27.0 — Interactive glowing spinner UI and auto tab transition for timeline assembly (25/08/2026)
- Add getLatestAssemblyJob to repository and return it in production-plan API
- Manage assemblyJob state in Workspace and trigger auto-redirect when completed
- Render neon glowing circular spinner under Assemble button with inline CSS keyframe animations when assembly job is queued or running

## V2.26.4 — Fix: Keep Assemble button visible on preview_ready and completed statuses (25/08/2026)
- Update condition to keep manual assembly button available for rebuilding timeline

## V2.26.3 — Fix Timeline Preview routing: write assembly files to public/uploads/rendered (25/08/2026)
- Update youtube-studio-render-adapter to output assembly preview to public/uploads/rendered for dynamic caching bypass

## V2.26.2 — Fix resolveLocalPath for local videos and auto stage navigation (25/08/2026)
- Fix resolveLocalPath to correctly map /uploads/ path to public folder
- Add auto navigation to assemble-review tab upon successful queue compilation

## V2.26.1 — Fix EpisodeWorkspace syntax compilation issue (25/08/2026)
- Fix misplaced brackets at end of video-production stage in EpisodeWorkspace.js

## V2.26.0 — Assemble & Preview manual trigger + upgraded review UI (25/08/2026)
- Tombol Assemble & Preview di Video Production saat ada asset succeeded
- API route POST trigger-assembly untuk queue assembly job manual
- Handler handleTriggerAssembly di Workspace dengan auto-refresh
- Upgrade UI Assemble & Review: stats card, player card, subtitle download, completed banner

## V2.25.36 — Local Video Storage: download I2V sebelum simpan ke DB (24/08/2026)
- Worker download video I2V/T2V ke public/uploads/videos/ sebelum simpan path di DB
- Fix getMediaUrl untuk handle URL absolut http/https sebagai backward-compat
- Backfill 3 video Scene 0: download dari G-Labs ke local storage dan update DB

## V2.25.35 — Fix: Fragment wrapper modal lightbox (24/08/2026)
- Fix syntax error JSX sibling modal dengan Fragment wrapper

## V2.25.34 — Video Lightbox Modal 16:9 (24/08/2026)
- Kartu video succeeded kini tampil thumbnail + tombol play
- Klik play buka modal lightbox 16:9 dengan video autoplay
- Tutup modal via klik ✕ backdrop atau Escape key
- Animasi fadeIn + spring scaleIn pada modal

## V2.25.33 — Visual Asset Tab — I2V Trigger (24/08/2026)
- Pisahkan Visual Assets menjadi 2 tab: Start Frames (T2I) dan Video Clips (I2V/T2V)
- Tambah tombol Generate I2V di tab Video Clips dengan konteks-aware logic
- Tambah triggerI2VGeneration di repository (preserve image_path)
- Tambah API route POST /production-assets/[id]/generate-i2v

## V2.25.32 — Add TTS Voice Speed Control Slider (24/08/2026)
- Added voice_speed column auto-migration to youtube_episodes table.
- Updated setEpisodeGenerationProfile and generation-profile API routes to store and return voice speed settings.
- Integrated Voice Speed input slider in Model Generation & Voice Settings card in EpisodeWorkspace UI.

## V2.25.31 — Fix Rsync temp Exclusion & Gemini WAV conversion (24/08/2026)
- Added --exclude 'public/temp' to all deploy-macmini scripts to prevent deleting dynamic files during code deployment.
- Imported convertPcmToWav in youtube-studio-voice-adapter to wrap raw PCM buffer with WAV headers for Gemini TTS.

## V2.25.30 — Fix getMediaUrl Reference in YouTubeStudioWorkspace (24/08/2026)
- Defined the getMediaUrl utility helper in YouTubeStudioWorkspace.js to resolve ReferenceError during play actions.

## V2.25.29 — Bulk TTS Invalidation & Inline Play Controls (24/08/2026)
- Created invalidateAllVoiceoverAssets database transaction logic and bulk-tts route API.
- Replaced native audio player with inline premium custom Play/Pause toggle buttons inside Voiceover list.
- Added Regenerate All TTS bulk button trigger to the progress tracks list.

## V2.25.28 — TTS Voice Summary on Video Production Tab (24/08/2026)
- Added TTS Voice provider and persona summary to the production plan card header.
- Included a navigation hint to the Scene Plan tab for draft packages.

## V2.25.27 — Fix Timeline Preview Label & Media URLs (24/08/2026)
- Restored the deleted Timeline Preview Player label.
- Unified media URL resolutions across video players, audio tracks, and gallery grid items using the getMediaUrl path helper.

## V2.25.26 — Fix Visual Assets Filter in YouTube Studio Workspace (24/08/2026)
- Updated UI asset filter from 'visual' to any type that is not 'voiceover' to support 'generated_visual' asset types from database schema.

## V2.25.25 — Accordion Scenes & Media Gallery Layout in YouTube Studio (24/08/2026)
- Implemented collapsible accordion dividers per scene under the Visual & Voice Assets Blueprint section.
- Restructured the progress tracker by separating Voiceover audio tracks and rendering Video & Image assets inside a responsive media gallery grid layout.
- Updated styling details to cleanly support 16:9 thumbnail previews, error panels, audio players, and glassmorphic overlays.

## V2.25.24 — Premium UI Badges & Voice Settings in YouTube Studio (24/08/2026)
- Upgraded status badges and Regenerate buttons to premium glassmorphism styles with micro-animations.
- Exposed Voice Provider (Google TTS & Minimax API) and corresponding dynamic Voice Persona selections under Scene Plan stage.
- Integrated database migration to store voice provider and persona settings per-episode.
- Updated production worker to dynamically generate voiceover audio using chosen voice settings.

## V2.25.23 — Feat: Add inline visual previews to YouTube Studio progress tab (24/08/2026)
- Add image & video preview elements to EpisodeWorkspace UI
- Extend visual generation polling timeout to 5 minutes

## V2.25.22 — Fix: Add missing await to getAllSchedulerConfigs in scheduler.js (24/08/2026)
- Await configs loading to fix TypeError inside V4 scheduler tick loop

## V2.25.21 — Fix: Restore missing DEFAULT_CONFIGS in lib/db.js (24/08/2026)
- Prevent ReferenceError: DEFAULT_CONFIGS is not defined in scheduler V4 loop

## V2.25.20 — Fix: Resolve HTTP reference image URLs in start frame adapter (24/08/2026)
- Convert HTTP character reference image paths to base64 strings dynamically in generateStartFrame

## V2.25.19 — Fix: Inject character canonical prompts into planned t2i/t2v database columns directly (24/08/2026)
- Load universe characters and prepend canonical descriptions to visual shot prompts during production package creation
- Ensure start frame and visual adapters safeguard against double-prepending

## V2.25.18 — Attach full universe context to Blueprint, Script, and Research routes (24/08/2026)
- Load and inject universe characters and locations in blueprint/generate route
- Load and inject universe characters and locations in scripts/generate route
- Load and inject universe characters and locations in research route

## V2.25.17 — Fix Universe Manager UI forms scrolling on Edit (24/08/2026)
- Add smooth auto-scrolling to top of page when clicking Edit button on universe profiles, characters, or locations

## V2.25.16 — Implement Character Continuity and Hybrid Model in YT Studio (24/08/2026)
- Load full universe data in production-plan route
- Update planners to output subjects list and follow single line templates
- Dynamically resolve character references and inject canonical prompts into G-Labs webhook requests

## V2.25.15 — Fix YT Studio Production Plan Scene Index Sequential (24/08/2026)
- Fix prompt example and normalize scene and shot indices to be 1-indexed before validation

## V2.25.14 — Fix YT Studio Generate Plan Universe Import (24/08/2026)
- Fix getUniverseProfile and getVisualIdentity imports in production-plan API route

## V2.25.13 — Fix YT Studio Episode Ideas Parameters (24/08/2026)
- Fix generateEpisodeIdeas parameter list structure in generate route

## V2.25.12 — Fix YT Studio Series Adopt Button (24/08/2026)
- Fix Content Series adopt concept URL endpoint

## V2.25.11 — Affiliate Studio Brand Level Navigation (24/08/2026)
- Mengaktifkan tab navigasi Planner, Production, Publishing, dan Performance di tingkat Brand Profile
- Menyediakan aggregated database adapter dan endpoint API tingkat brand
- Mengintegrasikan komponen visual BrandCalendarView, BrandProductionRuns, BrandPublishingDashboard, dan BrandPerformanceOverview

## V2.25.10 — Affiliate Studio Assisted Campaign Program Builder (23/08/2026)
- Implement assisted builder adapter calling Gemini AI model to suggest marketing campaign blueprints
- Expose POST programs suggest API endpoint generating configurations
- Mount interactive Ask AI Assistant overlay modal inside program list UI
- Deploy boundary constraints and unit tests for campaign builder

## V2.25.9 — Affiliate Studio Insight & Learning Loop (23/08/2026)
- Create insight adapter calculating average metrics grouped by Hook, Strategic Angle, and Pillar
- Expose GET insights API route providing top creative assets details
- Integrate visual insights DNA card grids on UI program performance view
- Extend validations with integration and boundary tests

## V2.25.8 — Affiliate Studio Performance Foundation (23/08/2026)
- Create table affiliate_performance_snapshots to host views, likes, clicks, conversions, and revenue metrics
- Implement performance adapter with batch import and summaries methods
- Mount Performance tab inside program detail UI to display aggregated campaign results
- Add unit, integration, and boundary tests validating metrics pipeline

## V2.25.7 — Affiliate Studio Publishing Connection (23/08/2026)
- Develop publishing adapter checking preflight and status projections
- Map run state real-time with ContentFlow publishing jobs queue
- Render publishing preflight check badges and job deep link in Runs UI
- Complete validation with boundary and integration tests

## V2.25.6 — Affiliate Studio Creative Intelligence Connection (23/08/2026)
- Link Affiliate Studio programs to Creative Intelligence database creative fields
- Map program target demographic, AI directive, mandatory outro, and objective automatically on run launch
- Propagate creative payload values to launched engine campaign tables
- Verify with integration and boundary launch tests

## V2.25.5 — Affiliate Studio Smart Route Recommendation (23/08/2026)
- Introduce heuristics engine analyzing planner row context against product snapshots
- Expose smart route recommendation API endpoint
- Add inline Recommend trigger and popup modal detailed reasoning
- Complete validation with unit and boundary tests

## V2.25.4 — Affiliate Studio Engine Launch Connectors (23/08/2026)
- Introduce preflight check verifying product affiliate routing readiness
- Introduce idempotency keys on campaign program planner rows trigger
- Implement launch connectors for RE, Pillar, Recipe, Multiplier, Instant, and Bridging engines
- Verify with unit and integration testing validation

## V2.25.3 — Affiliate Studio Unified Production Visibility (23/08/2026)
- Connect existing campaigns engines to Affiliate Studio via runs sidecars
- Introduce affiliate_content_runs and affiliate_content_run_events
- Expose unified Production Queue and status reconciliation endpoints
- Complete boundary and integration tests validation

## V2.25.2 — Affiliate Studio Content Planner Connection (23/08/2026)
- Connect Content Planner to Campaign Program via sidecar
- Link/unlink content planners and map row-level products/funnels
- Expose Brand Calendar and coverage progress dashboard
- Complete boundary and integration tests validation

## V2.25.1 — Affiliate Studio Campaign Program Domain (23/08/2026)
- Add database tables for affiliate programs and audit events
- Implement server-side campaign program adapter with CRUD and immutable snapshots
- Create campaigns grid and detailed program views UI
- All tests and Next build passed successfully

## V2.25.0 — Affiliate Studio Product Portfolio (23/08/2026)
- Tambah Brand Product Portfolio read-only di Affiliate Studio
- Tambah readiness dan affiliate source berdasarkan resolver existing
- Tambah filter pagination tenant isolation dan product boundary tests

## V2.24.1 — Fix Affiliate Studio Projection Test (23/08/2026)
- Perbaikan placeholder prepared statement pada test integrasi brand-projection
- Penambahan seeding tenant test untuk memenuhi constraint asing PostgreSQL

## V2.24.0 — Affiliate Studio Brand Shell (23/08/2026)
- Tambah application shell Affiliate Studio berbasis Brand Profile
- Tambah overview read-only Product Planner Campaign dan ContentFlow
- Tambah assigned-brand isolation truthful projection dan deep links legacy

## V2.23.20 — Affiliate Studio Foundation (22/08/2026)
- Tambah kontrak dan boundary additive-only Affiliate Studio
- Tambah permission dan tenant feature flag default-deny
- Tambah capability API registry kosong dan regression tests

## V2.23.19 — Fix RE Campaign INSERT placeholder mismatch (22/08/2026)
- Fix mismatch between target columns (57) and placeholders (56) in INSERT INTO re_campaigns query

## V2.23.18 — Fix Gemini SDK systemInstruction placement (22/08/2026)
- Fix systemInstruction placement in suggest-briefs and suggest-prompt routes
- Add systemInstruction support in getGeminiModel and makeModelResilient wrapper

## V2.23.17 — YouTube Studio Hybrid Prompt Smoke (22/08/2026)
- Fix hybrid prompt asset typing and status route parameters
- Verify Dev episode pipeline through T2I and I2V prompt package

## V2.23.16 — YouTube Studio Hybrid Prompt API (22/08/2026)
- Connect hybrid T2I I2V prompt matrix to production API
- Guard legacy and hybrid approval paths
- Add authenticated Dev smoke test through prompt package

## V2.23.15 — YouTube Studio Max Width 1200px (22/08/2026)
- Expand workspace container width to 1200px to align with Visual Identity Studio

## V2.23.14 — YouTube Studio Align Widths (22/08/2026)
- Align single-column vertical layout max-width constraints with header title starting boundary

## V2.23.13 — YouTube Studio One-Column Layout (22/08/2026)
- Redesign all YouTube Studio views into a central single-column vertical flow
- Reposition Episode stage rail to a horizontal selector on top

## V2.23.12 — YouTube Studio Workspace Architecture (22/08/2026)
- Restructure YouTube Studio around channels series and episodes
- Add focused episode workspace and production hubs
- Align UI with semantic MAKNA Flow theme

## V2.23.11 — Fix sync-templates scope compatibility validation (22/08/2026)
- Definisikan pemetaan default scope-type untuk 8 jenis template KB lokal
- Sesuaikan relational scope properties saat batch insert draft
- Menyelesaikan kendala kegagalan import massal

## V2.23.10 — YouTube Studio KB Bulk Template Sync Support (22/08/2026)
- Implementasi route API sync-templates untuk import massal file KB dari local folder
- Tambah auto-fill judul KB dari nama file uploader di UI
- Tambah tombol Sync Templates Folder di toolbar utama Library

## V2.23.9 — Fix KB Library list browser caching (22/08/2026)
- Tambah cache-busting timestamp pada semua URL fetch KB Library list di front-end
- Memaksa refresh status KB secara instan setelah aksi aktivasi dan pengarsipan

## V2.23.8 — Fix Next.js 16 async route parameters resolution (22/08/2026)
- Await ctx.params pada dynamic route GET dan PATCH knowledge-bases
- [id]
- Mengatasi bug database query gagal akibat Promise params unresolved yang memicu error tidak ada revisi ditemukan

## V2.23.7 — YouTube Studio KB Card Instant Archive Support (22/08/2026)
- Tambah tombol ✕ Archive langsung pada card header utama KB Library
- Hubungkan tombol untuk memicu pencarian dan pengarsipan revisi teratas secara aman
- Pembaruan UX untuk eliminasi data draft/active KB ganda

## V2.23.6 — YouTube Studio KB Card Quick Activation Support (22/08/2026)
- Tambah tombol ✓ Activate Draft langsung di header card utama KB draft
- Hubungkan tombol untuk memicu pencarian revisi draft terbaru dan mengaktifkannya
- Sederhanakan alur kerja aktivasi draft KB

## V2.23.5 — YouTube Studio KB Preview Content Support (22/08/2026)
- Tambah area pratinjau JSON terformat di bawah riwayat revisi KB
- Buka detail revisi langsung setelah card utama diklik
- Rapikan peletakan tombol Activate dan Archive revisi

## V2.23.4 — YouTube Studio KB Archive & Beautification (22/08/2026)
- Sembunyikan KB status archived dari list default library
- Tambah tombol Archive (Hapus) pada riwayat revisi KB di UI
- Percantik tombol Buat Draft di tab AI dengan layout full-width premium

## V2.23.3 — YouTube Studio KB Custom Upload Dropzone UI (22/08/2026)
- Ganti input file basic browser dengan custom dropzone card UI yang premium
- Tambah hover translation effect dan file stats info (filename dan filesize)
- Perbarui CSS layout uploader agar konsisten dengan tema MAKNA Flow

## V2.23.2 — Fix KB upload schema prompt constraints (22/08/2026)
- Perketat prompt AI untuk draft generation dengan instruksi JSON schema rigid per-type
- Mencegah error validation missing required fields positioning saat parse file md

## V2.23.1 — YouTube Studio KB File Upload (22/08/2026)
- Tambah tab form selector AI Draft vs File Upload di KB Library
- Tambah parser file JSON terstruktur serta extraction bridge txt/md menggunakan AI
- Tambah styling dan error handling untuk file loader

## V2.23.0 — YouTube Studio Hybrid Production (22/08/2026)
- Tambah prompt matrix T2I I2V dan T2V
- Tambah approval start frame dan VO berbasis batch
- Tambah generation visual hybrid dengan selective revision

## V2.22.1 — Fix KB API route dynamic slug conflict (22/08/2026)
- Fix Next.js dynamic slug conflict channelId vs id pada channels route
- Fix Next.js dynamic slug conflict seriesId vs id pada series route
- Pindahkan kb-bindings routes ke bawah segment id yang sudah ada

## V2.22.0 — YouTube Studio Knowledge Base Foundation (22/08/2026)
- Tambah KB mandiri versioned 8-type untuk Channel dan Series
- Tambah DB migration 3 tabel baru dengan advisory lock dan revision history
- Tambah AI KB drafting dengan Gemini dan approval workflow (draft never auto-activate)
- Tambah scope resolver channel→series inheritance dan snapshot immutable
- Inject bounded KB context ke Research Blueprint Script dan Production Plan
- Tambah 7 KB API routes dengan tenant-safe permission
- Tambah UI KB Library one-column semantic CSS di YouTube Studio Workspace
- Tambah 9 automated tests schema lifecycle tenant-isolation snapshot

## V2.21.0 — YouTube Studio Production Factory (22/08/2026)
- Tambah production plan AI berbasis generation profile Google Flow
- Tambah visual asset dan voiceover jobs tenant-safe dengan preview render
- Tambah selective shot revision dan final render workflow
- Perbaiki scheduler_jobs enqueue ke native PostgreSQL
- Perbaiki migrasi ALTER TABLE youtube_production_packages untuk environment existing

## V2.20.10 — YouTube Studio Flexible Duration Profiles (22/08/2026)
- Tambah hierarchy durasi Channel Series dan Episode
- Tambah generation profile Google Flow berbasis capability
- Validasi durasi generated shot sebelum Production Factory

## V2.20.9 — YouTube Studio AI Series Suggestion (22/08/2026)
- Tambah saran konsep Content Series berbasis AI
- Integrasi tombol AI Suggestion dan kartu konsep di Langkah 3
- Gunakan Opsi A stateless components untuk local browser state

## V2.20.8 — YouTube Studio AI Blueprint and Script (22/08/2026)
- Tambah research brief AI dan blueprint episode tervalidasi
- Tambah script scene-by-scene dengan approval gate
- Tambah versioning editorial dan workflow Script Approved

## V2.20.7 — YouTube Studio Strategy Dashboard Refinement (21/08/2026)
- Ganti visualisasi JSON kasar dengan strategy dashboard berbasis kartu
- Tampilkan positioning, persona, format, pilar konten, dan monetisasi dengan rapi
- Sediakan toggle opsional untuk menampilkan config JSON asli

## V2.20.6 — YouTube Studio One-Column Workflow (21/08/2026)
- Refactor workflow editorial menjadi satu kolom vertikal
- Gunakan CSS Module semantik berbasis theme MAKNA Flow
- Perbaiki feedback dan pemilihan channel baru

## V2.20.5 — Fix client-side normalizeLocale import crash (21/08/2026)
- Tambah import normalizeLocale di YouTubeStudioWorkspace.js

## V2.20.4 — Fix Channel API import warning (21/08/2026)
- Hapus dependency updateChannelStrategy yang usang di route channel id

## V2.20.3 — YouTube Studio Editorial Workflow (21/08/2026)
- Tambah AI Channel Strategy dengan review dan activation
- Tambah series serta backlog ide episode AI
- Tambah workflow episode Planned yang tenant-safe

## V2.20.2 — YouTube Studio Checklist Sync (21/08/2026)
- Checklist updates in implementation plan SOT document

## V2.20.1 — YouTube Studio MVP (21/08/2026)
- Implementasi youtube_studio permission dan sidebar mapping
- Migrasi database schema PostgreSQL untuk YouTube Studio MVP
- Membuat repository, snapshot-service, planner, render-adapter, dan background worker
- Implementasi premium workspace UI dengan monitoring render job dan upload draft ke YouTube

## V2.20.0 — Visual Consistency Assets (21/08/2026)
- Ditambahkan tabel visual_reference_assets untuk registry subjek, wardrobe, dan style
- Diintegrasikan ReferenceAssetManager UI di Universe Manager dan Visual Identity Studio
- Dibuat secure managed storage dengan magic bytes check dan SSRF protection
- Dijalankan preflight check dan snapshot campaign untuk konsistensi pipeline

## V2.19.1 — Redesign & Standarisasi VSO UI (21/08/2026)
- Refaktor VisualIdentitySelector.js ke Vanilla CSS
- Standardisasi premium switch toggle di seluruh form kampanye
- Menambahkan cursor pointer dan klik interaktif pada toggle labels

## V2.19.0 — AI Visual Identity Builder (21/08/2026)
- Tambah Design with AI untuk Visual Identity
- Tambah compliance report dan faceless enforcement
- Tambah AI refinement dan handoff ke Studio editor

## V2.18.13 — Redesign Visual Identity Studio UI (21/08/2026)
- Add Sidebar layout component
- Redesign tabs and catalog cards with semantic CSS variables
- Restyle edit and create forms to follow theme styles
- Verify compile and reload on Dev Mac Mini

## V2.18.12 — Visual Identity Foundation Phase 2 (21/08/2026)
- Integrate operator presets and Preset Manager with visual identity reference
- Update export, detail, and regenerate consumers to display visual lineage
- Add regression and immutability tests
- Clean up direct constant lookups and update SOT docs

## V2.18.11 — Fix Character AI Image reference_image_path saving binding (20/08/2026)
- Load c.reference_image_path on character edit form load
- Set reference_image_path in charFormData when G-Labs T2I completed

## V2.18.10 — Implement Character AI Image Generation via G-Labs (20/08/2026)
- Buat route handler suggest-prompt untuk Gemini T2I prompt
- Integrasikan tombol Auto-Write Prompt dan Paint Image (AI) ke form karakter
- Tambahkan polling loop status G-Labs di frontend dan dukung binding path gambar

## V2.18.9 — Implement Creative Brief Generator feature (Fase 2) (20/08/2026)
- Buat service generator lib/universe-ai-suggest.js untuk memanggil Gemini
- Buat API route handler POST /api/v2/universe-ai/suggest-briefs
- Integrasikan input ide dasar, loading state, dan kartu opsi brief di modal UI

## V2.18.8 — Refactor AI builder modal styles to semantic CSS (20/08/2026)
- Ganti semua hex color hardcoded di modalStyles dengan CSS variables standar
- Ganti hex inline JSX di modal dengan semantic CSS tokens untuk theme-awareness

## V2.18.7 — Fix AI builder textarea styling (20/08/2026)
- Lebarkan box brief tambahan hingga 100%
- Perbesar tinggi textarea untuk brief tambahan menjadi nyaman

## V2.18.6 — AI Universe Builder MVP (20/08/2026)
- Tambah AI Universe Builder single-pass
- Tambah review dan atomic save universe
- Tambah faceless guardrail untuk human universe

## V2.18.5 — Tampilkan Tombol Simpan di Repliz Settings (20/08/2026)
- Menampilkan tombol Save Settings setiap saat di Repliz Publishing Integration
- Memungkinkan penyimpanan API URL dan GDrive Folder ID tanpa membuka kunci credentials

## V2.18.4 — Migrasi GDrive Folder ID ke Settings (20/08/2026)
- Migrasi config GDrive Folder ID Repliz ke database settings
- Menambahkan input Google Drive Folder ID di menu settings

## V2.18.3 — Perbaikan UI Publishing Scheduler (20/08/2026)
- Warna log status dinamis di CSS
- Penyederhanaan tombol aksi menjadi ikon panah saja

## V2.18.2 — Fix: Simpan media_url_snapshot di DB via markPublishingResult (20/08/2026)
- Update markPublishingResult di publishing-repository.js untuk mendukung update media_url_snapshot
- Ini memastikan URL Google Drive yang terbuat disimpan secara permanen di database

## V2.18.1 — Fix: Evaluasi env vars publishing-worker secara dinamis (20/08/2026)
- Pindahkan pembacaan env vars ke dalam fungsi ensurePublicMediaUrl dan resolveToProxyUrl
- Ini memperbaiki race condition di mana Next.js Next start belum selesai memuat .env ketika file di-import

## V2.18.0 — Auto-upload Nextcloud media ke Google Drive sebelum kirim ke Repliz (20/08/2026)
- Tambah uploadUrlToPublicDrive() di drive-uploader.js — stream langsung ke GDrive tanpa simpan ke disk
- Tambah ensurePublicMediaUrl() di publishing-worker.js — otomatis upload jika media dari Nextcloud
- Worker update media_url_snapshot di DB ke GDrive URL agar retry tidak upload ulang
- Fallback ke proxy URL jika GDrive folder tidak dikonfigurasi

## V2.17.2 — Fix Instagram type: gunakan video bukan reel untuk Repliz (20/08/2026)
- Instagram type diubah dari reel ke video agar Repliz tidak menggunakan Instagram native scheduling
- Native scheduling mengembalikan type:schedule postId yang tidak bisa di-resolve
- Mengikuti pattern TikTok yang berhasil menggunakan type video

## V2.17.1 — Fix middleware: izinkan /api/media-proxy dan /temp tanpa auth (20/08/2026)
- Tambah /api/media-proxy ke public routes agar Repliz bisa download tanpa session cookie
- Tambah /temp/ ke public routes

## V2.17.0 — Fix #3: Media Proxy via Cloudflare Tunnel untuk bypass robots.txt Nextcloud (20/08/2026)
- Buat endpoint GET /api/media-proxy yang fetch Nextcloud via Tailscale internal
- Tambah resolveToProxyUrl() di worker — URL Nextcloud otomatis dikonversi ke proxy URL
- Repliz kini bisa download video Facebook/Instagram tanpa diblokir robots.txt
- Tambah env var PUBLIC_MEDIA_PROXY_URL dan NEXTCLOUD_INTERNAL_BASE

## V2.16.6 — Fix Repliz: handle postId pending type & naikkan max_attempts ke 8 (20/08/2026)
- Fix: postId bertipe object 'schedule' dari Repliz kini diperlakukan sebagai pending bukan error
- Naikkan fallback max_attempts dari 3 ke 8 agar ada cukup polling cycles
- Reset job Instagram dan Facebook dapurbotani_opc_ir4y96_07 untuk retry otomatis

## V2.16.5 — Auto-sync ContentFlow status Scheduled saat job dibuat (19/08/2026)
- Perbaiki gap: status berubah ke Scheduled segera saat user submit schedule
- Tidak perlu tunggu worker pick up job
- Patch manual dapurbotani_opc_ir4y96_07 ke Scheduled

## V2.16.4 — Relayout tombol schedule di card ContentFlow (19/08/2026)
- Pindahkan tombol schedule di bawah tombol detail
- Ganti warna tombol schedule jadi hijau emerald
- Ganti teks tombol jadi Schedule

## V2.16.3 — Sederhanakan status publikasi ContentFlow menjadi 3 nilai (19/08/2026)
- Status platform hanya: Not Published / Scheduled / Published
- ContentFlow langsung tampilkan Scheduled saat job dikirim ke Repliz
- Gagal atau dibatalkan reset ke Not Published agar bisa dijadwalkan ulang

## V2.16.2 — Detail modal selalu fetch status terbaru dari DB (19/08/2026)
- openDetailModal kini async dan fetch data segar dari GET /api/content-flow/[id]
- Status platform (tiktok/IG/FB) dan permalink selalu up-to-date tanpa perlu refresh halaman
- Tambah endpoint GET /api/content-flow/[id] dan getContentFlowItemById di repository

## V2.16.1 — Tambah tombol Skedul langsung di kartu library (19/08/2026)
- Tombol ⏱️ Skedul tersedia langsung di setiap kartu video di Library
- Tidak perlu buka Detail modal terlebih dahulu untuk menjadwalkan
- Klik langsung membuka modal overlay scheduler Repliz Cloud

## V2.16.0 — Integrasi Repliz CF: Auto-sync permalink & modal scheduler di Library (19/08/2026)
- Migrasi kolom tiktok/youtube/threads/linkedin di content_flow_items
- Refactor syncContentFlowSummary jadi generik untuk semua 6 platform
- Helper buildPlatformPermalink konstruksi URL post dari postId + username
- Repliz success handler auto-save permalink ke ContentFlow DB
- Default provider Repliz Cloud di PublishingScheduler
- Modal overlay scheduler langsung di atas Library tanpa pindah tab

## V2.15.5 — Fix 5 Repliz integration bugs from OpenAPI spec audit (19/08/2026)
- Fix type mapping per platform — TikTok uses video not reel
- Resolve Nextcloud 303 redirect URL before sending to Repliz
- Fix retryReplizSchedule HTTP method POST→PUT per spec
- Fix error status reconciliation — catch both failed and error
- Increase API timeout from 10s to 30s

## V2.15.4 — Fix worker race condition on startup cache loading (19/08/2026)
- Prevent runPublishingTick from claiming jobs if cachesLoaded is false
- Export and set cachesLoaded boolean flag in db.js loadDbCaches

## V2.15.3 — Fix Repliz schedule ID saving and worker polling (19/08/2026)
- Fix markPublishingResult missing external_schedule_id parameter
- Include processing status in claimDuePublishingJob query
- Add tick log to Publishing Worker

## V2.15.2 — Fix error message silent overwrite in markPublishingResult (19/08/2026)
- Prevent markPublishingResult from overriding lastErrorMessage with Unknown error when parameter is omitted

## V2.15.1 — Fix status NOT NULL constraint on schedule update (19/08/2026)
- Fix markPublishingResult status update to use COALESCE

## V2.15.0 — Add AIGC label flag, OpenAPI payload compliance & scrollbar modal (19/08/2026)
- Add is_ai_generated column and UI checkbox
- Align media payload schema compliance
- Add scrollbar to scheduler modal

## V2.14.99 — Fix accounts deduplication cleanup query (19/08/2026)
- Fix cleanupDuplicatePublishingAccounts to split Meta and Repliz deduplication criteria

## V2.14.98 — Fix Repliz API response and payload mapping (19/08/2026)
- Fix list accounts parsing docs field
- Fix retry HTTP method to POST
- Correct schedule creation payload body properties

## V2.14.97 — Publishing Scheduler Provider Segmented Control UI (19/08/2026)
- Pilihan tab Meta Direct vs Repliz Cloud
- Dukungan sync terpisah per provider di modal skeduler
- Pembaruan visual checkbox target

## V2.14.96 — Repliz Content Flow Publishing (19/08/2026)
- Integrasi akun dan scheduling Repliz
- Sinkronisasi status, retry, dan cancel lintas platform
- Preflight media dan perlindungan credential

## V2.14.95 — Speedup Multiplier Lab & G-Labs Optimizations (19/08/2026)
- Stage chaining status loop in worker
- Auto sync completed tasks to Content Flow
- Add G-Labs safety delay (10-20s) and webhook overrides
- Enable G-Labs completed task reuse

## V2.14.94 — Align Multiplier Lab UI settings and background worker audio mappings (19/08/2026)
- Remove SFX/BGM Volume sliders and Enable Social Draft Post checkbox from UI
- Update Voice Persona select input to render options dynamically from GEMINI_VOICES and MINIMAX_VOICES
- Enforce default 0.00 volume and 1.1 scale on page init
- Modify background worker to support both camelCase and snake_case configs

## V2.14.93 — Optimize Multiplier Lab to process tasks in parallel (19/08/2026)
- Replace getNextPendingMultiplierTask with getPendingMultiplierTasks(8) in processNextMultiplierTask
- Use Promise.all to process up to 8 multiplier tasks concurrently in a single scheduler tick

## V2.14.92 — Restrict product reference images only to active bridge clips in Multiplier (19/08/2026)
- In handleT2iGeneration only pass productBase64 to generateImage if clipIndex is within active bridge range
- In manual regenerate-t2i API route restrict productBase64 to active bridgeAtClip
- In batch regenerate-start-frames API route restrict productBase64 to active bridge range

## V2.14.91 — Implement live product metadata and base64 image path fallback for Multiplier (19/08/2026)
- Add dynamic query fallback in handleProductResolution to read clean_photo_url and metadata from live DB
- Add dynamic fallback in handleStoryboardRemake to fetch latest product truth and geometric truth
- Add dynamic fallback in handleT2iGeneration to query and convert clean product photo to base64 if missing

## V2.14.90 — Implement hybrid context injection system for Content Planner (19/08/2026)
- Add promotion_context and custom_instructions columns migration in db-pg.js and db.sqlite-backup.js
- Map promotion_context and custom_instructions in createDraftContentPlanner
- Assemble dynamic prompts with CONTEXT INTEGRATION GUARDRAIL in executeContentPlanner
- Render promotionContext and customInstructions input fields in UI modal form

## V2.14.89 — Implement auto-niche detection and keyword tags extraction in deconstruction pipeline (19/08/2026)
- Add re_niches table migration and default data seeding in db-pg.js
- Update deconstruct prompt builder to accept availableNiches list and prompt Gemini to auto-detect niche and tags
- Support optional niche input in UI form and API route defaulting to Auto-Detect

## V2.14.88 — Fix Multiplier Lab product truth mapping and reference image casing (19/08/2026)
- Copy product_truth and geometric_truth from DB snapshots to productDNA in worker
- Resolve casing differences between product_ref_image_path and productRefImagePath in worker and regenerate endpoints

## V2.14.87 — Fix automatic generated start frames path (19/08/2026)
- Redirect background worker start frame saves from public/temp to public/uploads/start_frames
- Enable dynamic Content-Type header matching based on requested extension in temp router

## V2.14.86 — Add Presets capability to Multiplier Lab (19/08/2026)
- Add Gunakan Preset dropdown and save form as preset button
- Map visualStylePreset dropdown for Mascot Universe mode in VSO Accordion
- Sync operator presets database pool between Pillar and Multiplier campaigns

## V2.14.85 — Migrate product selection to server-side query (19/08/2026)
- Implement fetchProducts server search integration
- Connect search input button to trigger fetchProducts
- Align product list selection maps to display queried items

## V2.14.84 — Implement product library search, details modal, and bridging auto-lock (19/08/2026)
- Add searchbox inputs to filter products reactively
- Implement product detail modal popup showcasing descriptions, images, product truth, and marketplace links
- Auto-lock and display reference photo preview in bridging settings when product is selected

## V2.14.83 — Fix product recommendations parsing in Multiplier Lab detail modal (19/08/2026)
- Expose product_ideas_json on deconstruct list API
- Update page parsing to read from raw product_ideas_json instead of individual non-existent columns

## V2.14.82 — Enhance Multiplier Lab blueprint card and modal details popup (19/08/2026)
- Add shortened clickable source URL on card
- Add hover tooltip for AI insights block
- Implement interactive modal details popup with storyboard table and e-commerce recommendations

## V2.14.81 — Multiplier Lab Workflows Restoration & Accordion Alignment (19/08/2026)
- Restore Multiplier Lab dual workflows campaign creation form
- Align accordions 1-4 with OPC campaigns
- Move Workflow & Audio settings to Tab 2 of workbench detail in 1-column layout
- Update backend approve API to save custom configurations

## V2.14.80 — Fix logger endpoint query param and text parsing (19/08/2026)
- Change pollLogs parameter from service=multiplier to type=multiplier
- Parse system-logs response as text instead of JSON in frontend page and detail page

## V2.14.79 — Fix pause and resume buttons in Multiplier Lab (19/08/2026)
- Add paused_previous_status column migration for re_multiplier_tasks
- Implement campaign pause/resume PATCH handler in multiplier api route

## V2.14.78 — Fix pipeline status mapping and retry button (19/08/2026)
- Fix getStageStatus status parsing in multiplier workbench UI
- Add support for T2I stage retry in multiplier backend retry API

## V2.14.77 — Global Hybrid Lock & Lightweight Downloader (19/08/2026)
- Penyelarasan global hybrid_lock visual mode untuk seluruh klip di Multiplier Lab
- Implementasi lightweight HTTP fetch downloader menggantikan Playwright Chromium di multiplier worker
- Sukses verifikasi regenerasi penuh start frame T2I untuk seluruh 4 klip

## V2.14.76 — Implement Generate All T2I and expose all retry buttons (18/08/2026)
- Add bulk start frames regenerate API
- Add Generate All T2I button to Grid Preview
- Add retry button for completed and failed pipeline stages

## V2.14.75 — Fix properties mapping for storyboard (18/08/2026)
- Map narration_transcript and prompts to UI fields dynamically in fetchTasks

## V2.14.74 — Fix deconstruct and storyboard layout details (18/08/2026)
- Add original deconstruction storyboard table to Tab 1
- Stack storyboard edit clips vertically in 1 column in Tab 2

## V2.14.73 — Remove terminal log from Multiplier Tab 5 (18/08/2026)
- Clean up Tab 5 System Log by deleting terminal log preview

## V2.14.72 — Align Multiplier Lab detail layout to 1 column (18/08/2026)
- Convert vertical sidebar tabs to horizontal top tabs matching OPC style

## V2.14.71 — Fix Multiplier Lab centering layout (18/08/2026)
- Update layout wrappers to app-layout and main-content in campaigns list and detail pages

## V2.14.70 — Rekonstruksi Multiplier Lab Aligned OPC (18/08/2026)
- Pemisahan main page dan detail page kampanye
- Integrasi pipeline status dan retry per tahapan
- T2I regen dan replace pada start frame grid
- 5 Tab detail workbench terintegrasi

## V2.14.69 — Multiplier Lab UI Alignment & Rich 5-Tabs Layout (18/08/2026)
- Penyelarasan UI Multiplier Lab dengan visualisasi kaya RE dan OPC
- Restrukturisasi card batch induk menjadi 3-kolom grid
- Penyusunan ulang Tab 1 dengan detail produk target dan foto produk
- Penyusunan ulang Tab 2 dengan Grid Preview Start Frame Gambar T2I untuk hybrid_lock
- Penyelarasan Tab 3 Asset Vault, Tab 4 DNA Metadata, dan Tab 5 System Log dengan antrean GLabs

## V2.14.68 — Enforce 60-second request timeout in resilient generative AI model (18/08/2026)
- Wrap generative content promises inside makeModelResilient with 60s timeout to prevent infinite socket hangs on unstable networks

## V2.14.67 — Fix deconstruct assets original storyboard and compliance score type crash (18/08/2026)
- Menyertakan field original_storyboard_json pada API deconstruct agar halaman UI dapat memuat Tab 1 Dekonstruksi Asli
- Menambahkan mapping risk_score string ke integer untuk kolom bigint compliance_score guna mencegah crash bertipe data di PostgreSQL
- Menambahkan migrasi otomatis penambahan kolom error_message pada tabel re_multiplier_tasks

## V2.14.66 — Fix page.js JSX syntax closing tags (18/08/2026)
- Memperbaiki tag penutup JSX dan bracket pemicu error compiler webpack

## V2.14.65 — Align Multiplier Lab detail tabs to RE Campaign & Revert Worker to Sequential (18/08/2026)
- Menghilangkan tombol pause/resume/delete tingkat baris dan memusatkannya pada Batch Card
- Menampilkan info statistik status Fase 1 dan Fase 2 pada kartu Batch
- Menyelaraskan detail baris Multiplier Lab menjadi 5 tab utama persis menu RE Campaign
- Mengembalikan worker antrean ke sekuensial per baris LIMIT 1 (OPC-like) untuk menghindari quota rate limits
- Memperbaiki bug log berputar dengan menambahkan await pada seluruh update query database

## V2.14.64 — Implement parallel queue processing in Multiplier Lab (18/08/2026)
- Mengubah worker agar mengeksekusi hingga 4 tugas secara paralel menggunakan Promise.all sehingga proses remake massal berjalan jauh lebih cepat

## V2.14.63 — Restructure Multiplier Lab to 2-phase pipeline & Batch UI grouping (18/08/2026)
- Mengubah alur Multiplier Lab menjadi 2 fase dengan user approval sebelum merender video
- Menyatukan rendering daftar tugas massal menjadi satu Batch Card di UI

## V2.14.62 — Fix Multiplier Lab log filename multi-tenancy (18/08/2026)
- Mengubah penulisan logToMultiplier agar menyertakan tenant ID pada nama berkas logs sehingga dapat dibaca sistem poller logger

## V2.14.61 — Fix Webpack bundle dynamic require crash (18/08/2026)
- Mengubah dynamic require ke dynamic await import untuk re-multiplier-worker.js agar tidak menyebabkan crash TypeError b is not a function

## V2.14.60 — Multiplier Lab Title & Scheduler Fix (18/08/2026)
- Menampilkan judul kartu representatif [Blueprint] ke [Product Name] beserta short hash ID unik
- Memperbaiki otonomi scheduler Multiplier Lab agar mengambil antrean tugas dari semua tenant secara global di background thread

## V2.14.59 — Aesthetics & Visual Settings Alignment (18/08/2026)
- Pemindahan dropdown Visual Mode ke Accordion 2 (Aesthetics & Visual Settings)
- Penyelarasan opsi Visual Style menjadi Cinematic, UGC, dan Macrophotography
- Menerapkan penguncian otomatis (lock) foto referensi produk dan nama berkas jika produk dari pustaka database dipilih

## V2.14.58 — Multiplier Lab Configuration Alignment (18/08/2026)
- Penyelarasan lengkap 5 accordion konfigurasi Multiplier Lab sesuai RE Campaign
- Daftar dropdown Voice Persona lengkap untuk Gemini dan MiniMax
- Dukungan Parent Nextcloud, Target Demografi, internal guardrail, dan mandatory outro

## V2.14.57 — Multiplier Blueprint Product Workflows (18/08/2026)
- Tambah pencarian dan preview blueprint lengkap
- Tambah workflow multi blueprint dan multi produk
- Perbaiki task per baris dan antrean serial

## V2.14.56 — Sanitize URL and tenant details from deconstruct logs (18/08/2026)
- Menyembunyikan detail tautan URL video, file URI, dan suffix nama tenant dari log konsol dekonstruksi

## V2.14.55 — Align timezone to TIMESTAMPTZ and sanitize logs (18/08/2026)
- Mengubah tipe data created_at pada deconstruct tables ke TIMESTAMPTZ agar timezone GMT+7
- Men-sanitize log output deconstruct scheduler di console dengan mengganti printout JSON mentah menjadi label Processed

## V2.14.54 — Enforce Deconstruct Serial Queue Lock (18/08/2026)
- Membatasi eksekusi antrean Deconstruct Lab secara serial (satu per satu)
- Menambahkan label [Video X/Y] progres pada log dan terminal logger

## V2.14.53 — Integrated Gemini Key Pool on Deconstruct (18/08/2026)
- Mengintegrasikan Gemini API Key Pooling (executeWithKeyPool) pada Deconstruct Lab
- Memperbaiki properti fileUri pada upload video Gemini File API

## V2.14.52 — Migrated Deconstruct queue to Campaign Scheduler (18/08/2026)
- Memindahkan antrean Deconstruct Lab ke Campaign Local Scheduler
- Menambahkan Status Skeduler ON/OFF dan System Poller Logger di UI

## V2.14.51 — Centered Layout and Footer Space (18/08/2026)
- Penyelarasan layout terpusat pada Deconstruct Lab, Content Planner, Preset, Brand Profile, dan Universe Manager
- Penambahan footer Copyright 2026 MaknaFlow untuk batas scroll halaman

## V2.14.50 — Deconstruct URL Library (18/08/2026)
- Tambah library URL berbasis niche
- Tambah antrean dekonstruksi massal serial
- Tambah detail asset dan integrasi Recipe serta Multiplier Labs

## V2.14.49 — Meneruskan AI Directive dan Outro pada RE (17/08/2026)
- Meneruskan parameter ai_directive dan mandatory_outro_line dari campaign RE ke Gemini AI prompt builder di scheduler-processors.js

## V2.14.48 — Hapus Unggahan Video Final Redundan (17/08/2026)
- Menghapus pembuatan file cadangan video_final.mp4 redundan pada campaign RE, OPC, dan IFC
- Menstandarkan hanya pada file unik [filePrefix]_video_final.mp4 guna menghemat penyimpanan cloud dan menyederhanakan tracking

## V2.14.47 — Fix Voice Persona Desync in RE Campaign Creation (16/08/2026)
- Fix default state and reactive sanitizer for voice persona
- Sanitize backend voice persona payload
- Patch campaign re_260816_rmc0zt data in Postgres staging

## V2.14.46 — Content Flow Analytics Reporting (15/08/2026)
- Menambahkan dashboard statistik produksi dan publikasi Content Flow
- Menambahkan reporting tenant-aware per brand dan platform
- Menambahkan filter waktu grafik anomali data dan export CSV

## V2.14.45 — Peningkatan Validasi Affiliate Link Content Planner (15/08/2026)
- Menambahkan auto-resolve dan auto-lock affiliate link reaktif berdasarkan pilihan brand dan produk
- Menambahkan opsi checkbox kampanye non-affiliate
- Menambahkan notifikasi error 30 detik di tengah layar jika link affiliate belum dikonfigurasi di database

## V2.14.44 — Normalisasi Validasi review_revision Backend (15/08/2026)
- Melonggarkan validasi review_revision di backend agar mendukung null atau empty string pada kampanye pilar (OPC) baru
- Menghindari error review_revision wajib diisi jika revisi belum pernah terbuat di database

## V2.14.43 — Perbaikan Tombol Approve OPC (15/08/2026)
- Menambahkan review_revision pada payload handleApprove dan handleSaveDraft di halaman pilar-campaigns (OPC)
- Memperbaiki error review_revision wajib diisi ketika menyetujui kampanye

## V2.14.42 — Kompatibilitas Repair OPC Staging (15/08/2026)
- Hilangkan asumsi kolom updated_at pada campaign lama
- Pertahankan rollback transaksional repair OPC

## V2.14.41 — Perbaiki OPC Tenant Lineage dan Bridge Clip (15/08/2026)
- Kunci ingest OPC ke product_id tenant aktif
- Samakan single dan bulk start-frame regen ke canonical request
- Tambahkan repair aman untuk campaign OPC lintas tenant

## V2.14.40 — Perbaiki FFprobe Preflight Mac Mini (15/08/2026)
- Gunakan resolver FFprobe runtime yang tervalidasi
- Tetapkan FFPROBE_PATH pada PM2 Mac Mini
- Tambahkan regression test resolusi binary

## V2.14.39 — Perbaikan Facebook Reels Publishing (14/08/2026)
- Gunakan lifecycle resmi Facebook Reels video_reels dengan upload dan verifikasi status
- Pisahkan status draft live dan routing platform per akun
- Tambahkan preflight media state recovery UI serta regression tests

## V2.14.38 — Persist Downloaded State via LocalStorage (14/08/2026)
- Simpan status Downloaded di localStorage agar bertahan setelah refresh browser
- Verifikasi dan deployment ke server dev

## V2.14.37 — Update Download Video Button Behavior (14/08/2026)
- Ubah tombol Download Video menjadi Downloaded dan abu-abu setelah diklik sekali
- Perbaikan parameter handleDownload di detail modal
- Tombol download tetap aktif berfungsi setelah diunduh

## V2.14.36 — Perbaikan Clean Photo Reference OPC (14/08/2026)
- Gunakan foto Clean sebagai referensi Phase 1 dan Regen
- Validasi MIME byte length dan SHA payload Base64
- Samakan shared request builder dan tambahkan product identity lock
- Catat keterbatasan fidelity generatif G-Labs

## V2.14.35 — Perbaikan Canonical Product Reference OPC (14/08/2026)
- Satukan resolver foto produk Phase 1 dan Regen
- Kirim foto canonical hanya pada product clip
- Tambah regression matrix dan parity audit

## V2.14.34 — Fix: DB reference sebagai fallback murni + Regen teruskan extraReferences real_world (14/08/2026)
- Fix 1 (opc-start-frame-request.js): DB reference hanya dipakai sebagai fallback ketika extraReferences kosong DAN required — mencegah over-correction sekaligus tetap memberikan fallback saat productBase64 null
- Fix 2 (regenerate-t2i/route.js): Ganti isCartoon ? resolvedRefs.allReferences : [] menjadi resolvedRefs.allReferences — real_world bridge clips kini meneruskan photo reference ke G-Labs
- Kedua fix memastikan Phase 1 dan Regen menghasilkan foto produk identik hanya di bridge clip

## V2.14.33 — Fix: Over-correction — kembalikan guard requirement.required di opc-start-frame-request (14/08/2026)
- Bug: v2.14.32 menghapus guard requirement.required di buildOpcStartFrameRequest menyebabkan reference foto produk dikirim ke semua klip
- Fix: kembalikan guard requirement.required — reference DB hanya ditambahkan untuk bridge clips (required=true), non-bridge clips tetap pure T2I
- Kondisi throw error (extraReferences fallback) dari v2.14.32 tetap dipertahankan

## V2.14.32 — Fix: resolveProductBase64 async — image reference produk kini benar sampai ke G-Labs (14/08/2026)
- Bug #1 CRITICAL: getProductById dipanggil tanpa await di resolveProductBase64 — p = Promise bukan data produk, foto DB tidak pernah terbaca
- Bug #2 HIGH: resolveProductBase64 dideklarasikan sync tapi operasinya async — diubah menjadi async function + gunakan dynamic import
- Bug #3 MEDIUM: ProductReferenceUnavailableError di opc-start-frame-request.js hanya di-throw jika extraReferences juga kosong + defensive enrichment dari DB
- Fix await di semua 7 pemanggil resolveProductBase64 di scheduler-processors.js dan 3 route API (pillar/re-campaigns/bridge-injector regenerate-t2i)

## V2.14.31 — Fix: Product reference image tidak terkirim ke G-Labs di Phase 1 OPC (14/08/2026)
- Bug: productBase64 di-resolve di Phase 1 tapi tidak diteruskan sebagai extraReferences ke buildOpcStartFrameRequest
- Fix: submitStartFrame kini menghitung bridge clip range dan meneruskan productBase64 ke G-Labs, konsisten dengan logika regenerate-t2i
- Fix mencakup real_world (productBase64 dikirim ke bridge clips) dan cartoon_universe (resolver karakter digunakan)
- reference_images tidak lagi kosong pada generasi Phase 1 initial OPC hybrid_lock

## V2.14.30 — Perbaikan Parity Reference Start Frame OPC (14/08/2026)
- Samakan payload T2I initial dan Regen melalui shared request builder
- Gunakan active_photo Product Database sebagai reference canonical dan fail-closed pada product clip
- Tambahkan audit fingerprint aman, regression test, dan deploy Mac Mini Dev

## V2.14.29 — Integrasi Preset dan Product Database Content Automation (14/08/2026)
- Hubungkan OPC preset Content Automation ke Preset Manager dengan campaign kind eksplisit dan fallback kompatibel
- Gunakan Product Database canonical untuk picker Content Automation dan Content Planner
- Tambahkan migrasi Dev, regression tests, runbook, dan deploy Mac Mini Dev

## V2.14.28 — Product Campaign Pipeline Hardening (13/08/2026)
- Tenant-scoped Product Campaign feature flags dan admin controls
- Durable start-frame worker dengan lease, retry, dan recovery
- Review state machine dan idempotent production stage ledger
- Structured events, redaction tests, dan Dev runbook

## V2.14.27 — Product Campaign Modal Refinement (13/08/2026)
- Menampilkan seluruh Data Produk dengan status linked dan unlinked
- Menambahkan binding Brand-Product serta affiliate routing saat schedule disimpan
- Menambahkan tiga OPC preset Product Campaign berbasis metadata compatibility
- Memisahkan Target Audience dan Visual Subject dengan source resolution
- Menambahkan integration tests runbook dan deployment Mac Mini Dev

## V2.14.26 — Content Automation Product Campaign (13/08/2026)
- Menambahkan alur Product Campaign berbasis OPC hingga checkpoint start frame dan approval
- Menambahkan approval per item dan bulk serta produksi lanjutan TTS video FFmpeg
- Menambahkan sinkronisasi ContentFlow independen dan UI pemilihan brand-product
- Menambahkan dokumentasi implementasi prompt Antigravity dan mockup UI
- Deploy terverifikasi hanya pada Mac Mini Dev schema dev

## V2.14.25 — Perbaikan Bug Ganti Foto Produk (13/08/2026)
- Memperbaiki runtime crash TypeError akibat salah import validateRawProductImage di backend
- Menormalkan tipe upload cleaned menjadi clean di frontend dan backend

## V2.14.24 — Perbaikan UI Database Produk (13/08/2026)
- Meningkatkan kontras warna tombol Re-Enrich AI dan Re-Gen Photo dengan semantic CSS tokens
- Membatasi lebar maksimal search box produk agar lebih serasi dan tidak terlalu panjang

## V2.14.23 — Badge Tanggal dan Filter Ringkas ContentFlow (13/08/2026)
- Selaraskan badge tanggal selesai video dengan light dan dark theme
- Perkecil pencarian Video ID dan filter produk menjadi 180px

## V2.14.22 — Warna Subtab Brand Sidebar (13/08/2026)
- Hapus warna putih dan gradient hardcode pada subtab brand Sidebar
- Gunakan teks hijau gelap dan background hijau lembut untuk selected light theme

## V2.14.21 — Proporsi Tanggal Rilis dan Kontras Brand (12/08/2026)
- Batasi lebar field Tanggal Rilis modal ContentFlow menjadi 168px
- Pastikan selected brand light theme menggunakan teks hijau gelap yang nyaman dibaca

## V2.14.20 — Kontras Tab Brand ContentFlow (12/08/2026)
- Perkuat kontras tab Semua Akun dan nama brand pada light theme
- Tambahkan state hover dan selected yang konsisten pada light/dark theme

## V2.14.19 — Penyelarasan Ukuran Field dan Skedul Produk (12/08/2026)
- Perkecil search Video ID dan filter produk ContentFlow menjadi proporsional
- Perkecil form login dan field password
- Selaraskan header serta kartu Skedul Produk pada light theme

## V2.14.18 — Penyelarasan Detail Content Planner (12/08/2026)
- Selaraskan action bar, panel informasi, tabel, badge, dan inline editor detail Content Planner pada light theme
- Batasi lebar pencarian Video ID ContentFlow dan Publishing Scheduler

## V2.14.17 — Penyelarasan Lanjutan Light Theme ContentFlow (12/08/2026)
- Samakan dimensi tombol aset dan rapikan proporsi pencarian ContentFlow
- Perkuat kontras status platform, badge, dan thumbnail Video ID
- Selaraskan tab, filter, antrean, status, dan kalender Publishing Scheduler

## V2.14.16 — Harmonisasi Warna ContentFlow dan User Management (12/08/2026)
- Selaraskan tombol Nextcloud, Drive, download, dan modal ContentFlow pada light/dark theme
- Perbaiki surface tabel, badge role, dan badge brand User Management pada light theme

## V2.14.15 — Unified Light and Dark Theme System (12/08/2026)
- Menambahkan token warna semantik light dan dark untuk seluruh UI MAKNA Flow
- Menyelaraskan modal, form, status, sidebar, login, dan studio pada kedua tema
- Menghapus override warna inline yang rapuh dan menambahkan kontrol tema reusable

## V2.14.14 — Align Dashboard ContentFlow and User Table in Light Theme (12/08/2026)
- Convert dashboard, contentflow, and user management table hardcoded backgrounds directly to css variables
- Scan all pages using automated browser subagent to verify visual correctness
- Verified 100% theme alignment on Dashboard, ContentFlow, and User settings in Light Mode

## V2.14.13 — Convert Hardcoded Backgrounds to CSS Variables (12/08/2026)
- Convert universes, content-planner, and content-flow hardcoded inline dark backgrounds to var(--bg-primary) dan var(--bg-secondary) di level file JS
- Memastikan transisi tema berjalan instan tanpa bergantung pada selektor substring CSS

## V2.14.12 — Fix Shared Modals & Light-Gray Text Light Theme (12/08/2026)
- Overrode hardcoded dark backgrounds on ImportPlannerModal dan User Management modals
- Memetakan warna teks kustom abu-abu/perak terang secara inline ke slate gelap kontras
- Menyelaraskan visual seluruh panel overlay dan form input di Light Mode

## V2.14.11 — Fix Layout & Viewport Backgrounds Light Theme (12/08/2026)
- Override main-content viewport background to resolve dark page backgrounds on Content Planner and Universe Manager
- Override Video Editor Studio kustom CSS panel, tab, drag-zone, dan input selectors
- Override TTS Editor Studio kustom panel sections, input fields, persona cards, dan audio list items

## V2.14.10 — Penyelarasan Kontras Light Theme Semua Menu (12/08/2026)
- Menyematkan CSS attribute selectors untuk override teks putih/terang inline di seluruh menu
- Menyelaraskan form input, textarea, select, dan tabel secara otomatis di Light Mode
- Mengecualikan tombol solid dan status badge dari override warna

## V2.14.9 — Perbaikan Kontras Preset Manage (12/08/2026)
- Mengubah teks judul akordion preset dari putih statis ke text-primary

## V2.14.8 — Perbaikan Kontras Tombol Product Database (12/08/2026)
- Mengubah tulisan tombol card produk dari putih statis ke warna kontras adaptif tema

## V2.14.7 — Integrasi Fitur Light Theme (12/08/2026)
- Menambahkan toggle Light/Dark Mode di sidebar footer
- Mencegah flicker tema dengan script injeksi head
- Menggunakan CSS variables untuk badge brand dinamis agar kontras tinggi

## V2.14.6 — Align card download to fetch URL on-demand (12/08/2026)
- Align card-level download URL resolving logic with modal dynamically on click

## V2.14.5 — Fix card-level download button URL formatting (12/08/2026)
- Align card-level download filename prefix and suffix with Nextcloud standards

## V2.14.4 — Align modal buttons, add card download, and implement cooldown (12/08/2026)
- Realign modal buttons into two separate 2-column and 3-column rows
- Add direct Download Video button to list cards
- Implement 30-second gray cooldown state on download buttons

## V2.14.3 — Implement campaign sync badges, video download button, and contentflow filters (12/08/2026)
- Align Phase 1 product image lookup with Re-Gen
- Add Synced to ContentFlow badges to OPC, RE, Recipe, Multiplier, and Product Bridge campaigns
- Add Download Video Final button in ContentFlow modal
- Filter out video IDs without Nextcloud assets from ContentFlow list

## V2.14.2 — Fix strategic campaigns schema and typecast bindings query (12/08/2026)
- Add brand_profile_id column migration for strategic_campaigns
- Add parameter typecast for campaign_product_bindings

## V2.14.1 — Refine Preset Manager UI Form (12/08/2026)
- Hapus checkbox upload markdown & spreadsheet
- Tambah slider Video Scale, BGM/SFX Volume di FFmpeg dengan default 0
- Kondisionalkan visual_style_preset hanya untuk Semesta Maskot

## V2.14.0 — Standalone Preset Manager Page (12/08/2026)
- Membuat halaman Preset Manager mandiri di /settings/presets dengan 5 accordion form
- Menyisipkan Preset Manager di sidebar PLANNING yang dapat dikunci Superadmin per tenant
- Mengintegrasikan loader preset di Multiplier Lab untuk auto-fill parameter form
- Membersihkan tombol kelola presets lama di Content Automations

## V2.13.21 — Pilihan Mode Approval Content Automation (12/08/2026)
- Membuka opsi Full Auto (none) selain Manual Review (storyboard) di validasi kontrak
- Menambahkan dropdown Mode Approval di modal pembuatan jadwal UI
- Memperbarui test suite untuk validasi mode none

## V2.13.20 — Fix Facebook Graph API is_published field error (11/08/2026)
- Hapus field is_published yang tidak didukung dari query Graph API fetchMetaPostDetails

## V2.13.19 — Fix waiting_media query claim bug & Add UI Approve button (11/08/2026)
- Tambahkan status waiting_media pada query claim scheduler
- Tambahkan tombol Approve dan badge Pending Approval di halaman Publishing Scheduler

## V2.13.18 — Strict Role Check Enforcement Revert (11/08/2026)
- Mengembalikan hak akses otorisasi settings kembali ketat khusus untuk admin tenant

## V2.13.17 — Fix Superadmin Authorization Settings Access Bug (11/08/2026)
- Izinkan peran superadmin mengelola dan melihat kredensial di rute API settings

## V2.13.16 — Enable Background Publishing Worker by Default on Mac Mini (11/08/2026)
- Auto-start publishing worker by default in instrumentation.js
- Aktifkan ENABLE_PUBLISHING_WORKER dan ENABLE_FACEBOOK_LIVE di PM2 ecosystem config

## V2.13.15 — Facebook Live Mode Publishing and Meta Post Canonical URL Sync (11/08/2026)
- Dukungan penuh publikasi langsung Facebook Live (Published Mode) tanpa blokir safety guard
- Fungsi fetchMetaPostDetails untuk menarik URL kanonikal dan status resmi dari Meta Graph API
- Action sync-meta di PATCH /api/v2/publishing/jobs/[id]
- Tombol Sinkronkan URL Meta dan tautan Buka di Facebook pada Publishing Scheduler

## V2.13.14 — Fix Media Files Scanning and Auto-Resolve in Publishing Scheduler (11/08/2026)
- Export getContentFlowItemByVideoId di contentflow-repository
- Dukungan multi-host WebDAV fallback scanner di /api/content-flow/media-files
- Auto-trigger pemindaian media files saat modal Publishing Scheduler dibuka
- Auto-replace media_url dengan tautan download .mp4 tunggal

## V2.13.13 — Auto-Scan Folder Media Files and Direct Single File MP4 Download in Publishing Scheduler (11/08/2026)
- Endpoint pemindaian file folder Nextcloud /api/content-flow/media-files
- Komponen dropdown pemilih file media folder cloud di modal Publishing Scheduler
- Auto-select file video final dan auto-resolve direct download URL .mp4 tunggal untuk Facebook Graph API
- Tombol preview video langsung di dalam modal scheduler

## V2.13.12 — Fix Duplicate Publishing Accounts Upsert and Deduplication (11/08/2026)
- Eliminasi duplikasi akun Meta di database dengan resilient check-and-update upsert
- Auto-cleanup baris duplikat di tabel publishing_accounts
- Proteksi deduplikasi akun di dropdown Publishing Scheduler

## V2.13.11 — Fix Sidebar Logout Footer and Session Auth Resilience (11/08/2026)
- Pastikan footer Logout selalu tampil di Sidebar
- Tambahkan direct PostgreSQL session DB fallback di getCurrentUserAsync dan /api/auth/me

## V2.13.10 — Quick Add and Direct Verification for Meta Page IDs (11/08/2026)
- Fitur input Page ID manual dengan verifikasi langsung ke Meta Graph API
- Dukungan penuh Meta App dalam Development Mode dan Business Portfolio
- Auto-sync halaman manual ke publishing_accounts

## V2.13.9 — Publishing Scheduler & Meta Page Auto-Discovery Enhancements (11/08/2026)
- Auto-discovery dan multi-select toggle ON/OFF Facebook Page & Instagram di menu Settings
- Live search combobox Video ID dan autoload data media/caption di Publishing Scheduler
- Auto-sync akun Meta ke tabel publishing_accounts

## V2.13.8 — Fix product visual rendering lock overlay and heal stale processing status (11/08/2026)
- Fix legacy extraction_status lock overlay on products page
- Add self-healing background recovery for stale product processing jobs
- Heal database product status in dev schema

## V2.13.7 — Content Flow Publishing Scheduler (11/08/2026)
- Menambahkan antrean dan kalender publishing tenant-aware
- Menambahkan Facebook draft scheduler dan fondasi Instagram yang aman
- Menambahkan audit retry rekonsiliasi dan monitoring publishing

## V2.13.6 — Integrasi Modul Universe Manager Multi-Tenant (11/08/2026)
- Daftarkan universe_manager ke master ALL_MENU_KEYS agar dapat di-enable/disable per tenant
- Tambahkan access guard dan lock UI di halaman Universe Manager

## V2.13.5 — Brand-Product Affiliate Routing & Lineage to Content Flow Integration (11/08/2026)
- Implement Brand-Product junction table & tenant-scoped precedence affiliate resolution
- Add immutable campaign product binding snapshots across all 9 workflows
- Integrate lineage propagation & binding lookup into Content Flow pipeline and UI
- Add comprehensive verification test suites

## V2.13.4 — Perbaikan UI Lock Status Produk (11/08/2026)
- Mengubah extraction_status menjadi completed di akhir enrichProduct
- Membuka kunci card UI secara otomatis setelah AI Enrichment selesai

## V2.13.3 — Fitur Re-Enrichment AI dan Perbaikan Prompt Kemasan (11/08/2026)
- Mengubah tombol RE-Generate Truths menjadi Re-Enrich AI asinkron
- Menghapus prompt visual kampanye t2i dan i2v yang usang
- Menambahkan field edit manual Prompt Foto Clean di modal edit produk
- Mengintegrasikan parameter packaging_type ke Gemini Enrichment

## V2.13.2 — Pisah Generasi Foto Clean (11/08/2026)
- Memisahkan generasi foto clean otomatis dari enrichment
- Hapus tab Studio di card produk hanya sisakan Raw dan Clean
- Tambah tombol Generate/Re-Generate Clean Photo di setiap card produk

## V2.13.1 — Fix multi-tenant bulk worker getSetting TypeError (11/08/2026)
- Fix TypeError in saveAndCommitCleanPhoto by resolving synchronous getSetting call properly

## V2.13.0 — Product Database AI Photo Pipeline v2 (11/08/2026)
- Implementasi pipeline AI photo produk baru dengan 3-stage processing (enrichment, photo dispatch, polling)
- Refactor bulk worker ke tenant-aware PostgreSQL dengan skip locked concurrency
- Tambah product-validation, product-image-storage, product-photo-service libraries
- Tambah Gemini dan G-Labs photo providers yang dapat dikonfigurasi per tenant
- Refactor API routes ke multipart-safe dengan JSON backward compatibility
- UI form produk: radio packaging, required validation, photo preview, provider selection
- Normalisasi photo resolver: clean_photo_url prioritas utama untuk campaign consumer
- Tambah settings provider/model/auto-approve untuk pipeline foto
- Migrasi PostgreSQL: kolom enrichment_status, photo_status, photo_provider, normalized_source_url
- CSV import: 6-column canonical mapping dengan per-row errors dan duplicate mode

## V2.12.0 — Product Database AI Photo Pipeline v2 (11/08/2026)
- Implementasi pipeline AI photo produk baru dengan 3-stage processing (enrichment, photo dispatch, polling)
- Refactor bulk worker ke tenant-aware PostgreSQL dengan skip locked concurrency
- Tambah product-validation, product-image-storage, product-photo-service libraries
- Tambah Gemini dan G-Labs photo providers yang dapat dikonfigurasi per tenant
- Refactor API routes ke multipart-safe dengan JSON backward compatibility
- UI form produk: radio packaging, required validation, photo preview, provider selection
- Normalisasi photo resolver: clean_photo_url prioritas utama untuk campaign consumer
- Tambah settings provider/model/auto-approve untuk pipeline foto
- Migrasi PostgreSQL: kolom enrichment_status, photo_status, photo_provider, normalized_source_url
- CSV import: 6-column canonical mapping dengan per-row errors dan duplicate mode

## V2.11.3 — Fix Dynamic Universe Profiles Dropdown in Content Planner UI (10/08/2026)
- Perbaiki parsing respons endpoint API /api/v2/universe-profiles di content planner page.js dari data.profiles ke data.data
- Aktifkan pemuatan universe profile dinamis dari database di dropdown modal Generator

## V2.11.2 — Fix Universe Profile Field Mapping (10/08/2026)
- Tambahkan mapping helper record-to-form dan form-to-payload di page.js
- Perbaiki Visual Style preset detail preview di UI
- Perbaiki doubled path bug universes/universes/ di kb-loader.js
- Tambahkan regression test untuk field mapping

## V2.11.1 — Remove real_animal option from Content Planner UI (10/08/2026)
- Sembunyikan opsi Hewan Nyata dari selector Dunia Konten di generator baru
- Atur layout selector Dunia Konten ke 2 kolom grid (1fr 1fr)
- Pertahankan support data real_animal lama di DB/contract agar backward compatible

## V2.11.0 — Tahap 3.6: Universe Starter Presets & Centralized KB Routing (10/08/2026)
- Tambah 6 system preset universe bawaan (PawVille, Herbal Grove, Kitchen Town, Rumah Rapi, Jejak Peradaban Islam, General Clay Story)
- Buat StarterPickerModal di Universe Manager — clone preset jadi universe baru dengan 1 klik
- API baru: GET /api/v2/universe-presets, GET /api/v2/universe-presets/:key, POST /api/v2/universe-presets/:key/instantiate (atomic transaction)
- Centralized KB routing via lib/kb-routing.js — routing domain KB tidak lagi hardcode di prompts atau scheduler
- Fix bug fallback PawVille di kb-loader.js dan prompts.js — universe non-PawVille tidak bocor ke PAWVILLE_UNIVERSE_PROFILE
- Tambah 9 KB file baru: 5 domain KB (Herbal, Kitchen, Home Improvement, History, Islamic History) + 4 universe profile KB

## V2.10.0 — Tahap 3.6: Universe Starter Presets & Centralized KB Routing (10/08/2026)
- Tambah 6 system preset universe bawaan (PawVille, Herbal Grove, Kitchen Town, Rumah Rapi, Jejak Peradaban Islam, General Clay Story)
- Buat StarterPickerModal di Universe Manager — clone preset jadi universe baru dengan 1 klik
- API baru: GET /api/v2/universe-presets, GET /api/v2/universe-presets/:key, POST /api/v2/universe-presets/:key/instantiate (atomic transaction)
- Centralized KB routing via lib/kb-routing.js — routing domain KB tidak lagi hardcode di prompts atau scheduler
- Fix bug fallback PawVille di kb-loader.js dan prompts.js — universe non-PawVille tidak bocor ke PAWVILLE_UNIVERSE_PROFILE
- Tambah 9 KB file baru: 5 domain KB (Herbal, Kitchen, Home Improvement, History, Islamic History) + 4 universe profile KB

## V2.9.0 — Tahap 3.5: Human Claymation Universe Support (10/08/2026)
- Tambah universe_type (animal/mascot_object/human) di universe_profiles
- Tambah depiction_policy dan historical_period untuk universe bertipe human
- Tambah depiction_mode dan reference_type di universe_characters dan universe_locations
- Expand Knowledge Domain dari 3 ke 8 domain (history, islamic_history, kitchen, home_improvement, herbal)
- Prompt builder kini dinamis: HUMAN PRESENCE dan depiction_policy diinjeksi berdasarkan konfigurasi universe
- cartoon-continuity-validator disesuaikan untuk mendukung universe bertipe human
- Seed universe Jejak Peradaban Islam (domain: islamic_history, 2 karakter, 2 lokasi)
- Migrasi database migrateUniversePlatformV2 untuk kolom baru

## V2.8.1 — Fix: SQL parameters in universe CRUD (10/08/2026)
- Change PG specific parameter placeholders to standard positional ? placeholders to support query interception and sqliteToPgQuery mapping

## V2.8.0 — Tahap 3: Universe Platform (10/08/2026)
- 4 tabel baru tenant-aware (universe_profiles, universe_characters, universe_locations, universe_episodes)
- CRUD API 7 endpoint untuk universe profiles, characters, locations, episodes
- Universe Manager UI di /settings/universes dengan 4 tab
- Hybrid manifest loader (DB-backed dengan static fallback)
- Dynamic universe dropdown di Content Planner
- Episode memory dan anti-repetition per universe
- Seed PawVille dan KitchenTails ke database
- Dynamic KB routing di prompts.js
- Refaktor cartoon-continuity-validator dinamis dari snapshot
- Dokumentasi SOT universe-manager.md

## V2.7.1 — Kartun Tahap 2.5: Character Reference Lock (10/08/2026)
- Definisikan manifest karakter PawVille dan upload endpoint
- Sediakan UI Modal dengan Character Lock status check dan hybrid_lock enforcement
- Bangun snapshot universe_snapshot_json saat ingest campaign
- Integrasi storyboard contract characters array per clip dengan fallback terkontrol
- Helper resolveClipReferenceImages untuk meresolusi style/character/product references
- Visual worker processPillarGlabs, regenerate-start-frames, regenerate-t2i diperbarui
- Perluas Check 8 Character Reference Lock di cartoon continuity validator
- Uji otomatis baru scripts/test-cartoon-reference-lock.js

## V2.7.0 — Kartun Tahap 2: Storyboard & Production Continuity (10/08/2026)
- World-aware OPC prompt builder — deteksi cartoon via content_world
- 7-Beat Story Arc directive dengan character identity lock, location continuity lock, product geometry lock
- KB routing kondisional — cartoon KBs masuk, realist KBs keluar saat cartoon_universe
- World-aware negative prompt — suppress anti-cartoon negatives untuk cartoon mode
- Auto-configure 7 clips, bridge at beat 4, duration 2 untuk cartoon universe
- Metadata forwarding content_world/universe_profile/story_template dari planner ke OPC campaign
- Cartoon continuity validator post-generation (7 cek non-blocking)
- Pet-Story-Arc narrative mode option di Pillar Campaign dropdown
- Editorial mode — Beat 4-5 jadi story progression tanpa produk
- 35/35 automated tests passed

## V2.6.0 — Kartun Tahap 1: World-Aware Content Planner PawVille MVP (10/08/2026)
- Tambah 4 KB baru: PET_CONTENT_KB, CARTOON_UNIVERSE_STORY_ENGINE, CARTOON_VISUAL_CONTINUITY_KB, PAWVILLE_UNIVERSE_PROFILE
- Buat content-world-contract.js validator/normalizer terpusat
- Conditional KB routing di kb-loader.js: cartoon universe skip REALIST_VIRAL_NARRATIVE dan VISUAL_STYLE_GUIDE
- Migrasi PostgreSQL 4 kolom content_planners + 7 kolom content_planner_rows
- Content planner engine: cartoon directive, extra output fields (main_character, story_premise, pet_problem, product_role)
- UI: 3 selector baru (Content World, Knowledge Domain, Universe Profile) dengan PawVille preset auto-fill
- Detail page: info panel cartoon universe + metadata karakter per row
- Export CSV/MD dan OPC ingest forward universe metadata
- Test deterministik 53/53 passed

## V2.5.15 — Migrate Staging to Mac Mini & Decommission Node 1 (08/08/2026)
- Stop and disable old staging node services on 100.65.62.63
- Update deploy:staging npm script to deploy remotely to Mac Mini
- Update AGENTS.md rules with new Mac Mini Staging specs

## V2.5.14 — Align FFmpeg Controls Vertically (08/08/2026)
- Align Sync Option and Video Scale inputs vertically in a single column

## V2.5.13 — Fix Slider Reset Bug & Remove SFX/BGM Sliders (08/08/2026)
- Prevent background poll from overwriting unsaved slider and text changes in campaign detail page
- Remove SFX Volume and BGM Volume sliders from FFmpeg Muxing Section

## V2.5.12 — Product Bridge Form Layout Alignment (08/08/2026)
- Move bridge position and Nextcloud URL asset fields outside grid to render vertically full-width

## V2.5.11 — Product Bridge Enhancements (08/08/2026)
- Direct Nextcloud asset link in Tab 3
- Manual pipeline step retry options
- Dynamic bridge positioning at N clips
- Single campaign creation via Nextcloud URL asset

## V2.5.10 — Migrate Mac Mini deploy to remote build & batch save UI (08/08/2026)
- Remove local build step from deploy-macmini scripts
- Add .next and public/uploads excludes to rsync in deploy scripts
- Convert campaign details Render & TTS settings inputs to state-bound batch save

## V2.5.9 — Fix TTS and FFmpeg toggles in campaign detail page (08/08/2026)
- Fix switch input type checked check on detail page by wrapping enable_tts and enable_ffmpeg in Number() to allow loose type coercion

## V2.5.8 — Fix bridge_injector_items schema migrations (08/08/2026)
- Add compliance and voiceover columns to PostgreSQL auto-migration in db-pg.js

## V2.5.7 — Fix Product Bridge detail loading and bulk imports (08/08/2026)
- Fix tenant_id ambiguity SQL error on campaign details GET route
- Fix bulk items insertion by removing non-existent brand_profile_id column
- Use Promise.all to await bulk items insert completion
- Add dynamic auto-sync between brand account and brand profile select inputs

## V2.5.6 — Secure Product Bridge under Multi-tenancy (08/08/2026)
- Fix tenant_id ambiguity SQL error on GET bridge-injector list query
- Wrap items PUT and PATCH endpoints in withTenantContext
- Add strict campaign ownership check to all bridge-injector endpoints

## V2.5.5 — Dynamic Sidebar Menu Sorting (08/08/2026)
- Sort sidebar items inside sections dynamically: active items on top, tenant-disabled/locked items on bottom

## V2.5.4 — Move Recipe Labs to Workflow (08/08/2026)
- Move Recipe Labs to Workflow category in both Sidebar and Superadmin Tenant Management

## V2.5.3 — Reorganize Sidebar Menu Structure (08/08/2026)
- Categorize sidebar menus into 5 logical groups: Planning, Workflow, Publishing, Tools, and System
- Move Sheets Autopilot to Workflow group

## V2.5.2 — Fix TTS Batch ID collision under concurrency in OPC, RE, and IFC (08/08/2026)
- Fix concurrency duplicate key constraint violation on tts_studio_batches table by appending item.id to batchId
- Ensure OPC, RE, and IFC TTS batch generation use item.id prefix for 100% unique batch IDs

## V2.5.1 — Align Accordion 5 Workflow & Studio Settings in OPC with RE (08/08/2026)
- Penyelarasan Accordion 5 (Workflow Settings, TTS Audio Engine, & FFmpeg Studio Settings) pada pembuatan Single & Mass OPC
- Penyelarasan Accordion 5 pada Modal Ingest Content Planner
- Dukungan selector radio Mode Sinkronisasi (Auto-Pilot Smart Sync vs Kustom Manual) dan Video Scale slider 100%-200%

## V2.5.0 — Dual Mode Full Auto Pilot OPC & Universal Schema Migration (08/08/2026)
- Integrasi Dual Mode (Full Auto Pilot vs Manual Review) pada Single OPC, Mass OPC, dan Ingest Content Planner
- Penambahan Accordion 5 FFmpeg Video Studio Settings pada form pembuatan kampanye OPC
- Otomatisasi skeduler backend processPillarGenerator langsung ke production_processing pada mode Full Auto Pilot
- Migrasi skema database PostgreSQL untuk kolom execution_mode pada re_campaigns dan pillar_campaigns di dev, staging, dan public

## V2.4.0 — Superadmin Tenant Menu Locking & User Management Superadmin Isolation (08/08/2026)
- Add Superadmin Tenant Module & Sidebar Menu Locking (Feature Toggle)
- Update Sidebar component with locked module indicator and access restriction
- Add interactive Kelola Modul Menu modal in Tenant Management
- Isolate Superadmin accounts from tenant User Management listings and mutation handlers

## V2.3.2 — Fix RE Campaign execution_mode Multipart Parsing & Bulk Endpoint Alignment (08/08/2026)
- Extract execution_mode from multipart formData in Single Video Campaign creation
- Align mass campaign bulk ingestion endpoint with execution_mode, target_demographic, ai_directive, and mandatory_outro_line
- Support execution_mode in campaign PATCH route
- Lock visualMode to pure_t2v on preset load when Full Auto Pilot is active

## V2.3.1 — Refine RE Campaign Mode Selector Colors & Clean FFmpeg Controls (08/08/2026)
- Set Full Auto Pilot mode selector indicator to emerald green (#10b981)
- Keep Manual Review mode selector indicator in amber orange (#f59e0b)
- Remove BGM Volume slider from Accordion 5 FFmpeg Video Studio Settings

## V2.3.0 — RE Campaign Dual Mode: Full Auto Pilot (5 Accordions & Pure T2V) vs Manual Review (08/08/2026)
- Add Dual Mode pipeline switcher to RE Campaign creation modal: Full Auto Pilot and Manual Review
- Render 5 complete accordions including Workflow & Audio Settings (TTS, G-Labs, FFmpeg, Social Post)
- Enforce Pure T2V locking with informative badge in Full Auto Pilot mode
- Auto-advance workflow_status to production_processing for Full Auto Pilot in scheduler engine
- Add mode badge indicator to campaign detail header
- Add execution_mode column migration to PostgreSQL and database queries

## V2.2.250 — Fix ReferenceErrors in RE Campaign Modal (08/08/2026)
- Declare missing React state variables: productionMode, enableVoAudit, and massUploading in app/re-campaigns/page.js
- Prevent ReferenceErrors and rendering crashes when opening New Campaign modal
- Verify successful modal display on Mac Mini Dev UI

## V2.2.249 — Fix ContentFlow Ingestion Sequence Counter Bug (08/08/2026)
- Relocate campaignSeqCounters increments to start of loops in contentflow-ingest.js
- Prevent shifts in video_id sequence numbers when some items fail
- Fix duplicate unique constraint violations on tenant_id and video_id

## V2.2.248 — Implement Systemic Video Prompt Silence Directive and Silent Kinetics Framework (08/08/2026)
- Introduce automatic Silence Directive prefix injection at API payload level
- Adopt Silent Kinetics and Pure Optics framework for Gemini instructions in prompts.js
- Validate Item 85 pipeline success on Mac Mini Dev

## V2.2.247 — Fix FFmpeg and FFprobe Architecture Path Resolution (08/08/2026)
- Prioritize Homebrew native arm64 binaries of ffmpeg and ffprobe on Apple Silicon macOS to resolve spawn system error -86
- Deploy and verify pipeline run on Mac Mini Dev

## V2.2.246 — Fix isBridge ReferenceError on Start Frame Regen (07/08/2026)
- Declare isBridge dynamically in regenerate-t2i API route
- Deploy fix to Mac Mini Dev

## V2.2.245 — Fix Webhook Cache Sync on Campaign Scheduler (07/08/2026)
- Fix distributed cache desync between Next.js UI and Express API processes
- Dynamically reload settings cache on each scheduler tick in campaign-scheduler.js

## V2.2.244 — Setup Dev Mode on Mac Mini (07/08/2026)
- Add deploy:macmini-dev deployment script
- Configure maknaflow-dev-ui and dev-api in PM2 config

## V2.2.243 — Fix: trigger route status reset (07/08/2026)
- Reset workflow_status when triggering manual retries on completed items

## V2.2.242 — Fix Rsync Excludes (07/08/2026)
- Remove trailing slashes from rsync excludes in deploy scripts to prevent remote git deletion attempts

## V2.2.241 — Fix GLabs UI Clip Index Concatenation (07/08/2026)
- Parse task.clip_index as Number in frontend pages to prevent 11, 21, 31 rendering bug

## V2.2.240 — Rename Staging Deploy Command (07/08/2026)
- Rename deploy:macmini to deploy:macmini-staging in package.json

## V2.2.239 — Refactor Staging to Local Build (07/08/2026)
- Update deploy-macmini.js to use local build and rsync sync

## V2.2.238 — Setup Mac Mini Production Deployment (07/08/2026)
- Add deploy-macmini-prod script
- Add ecosystem.macmini-prod.config.cjs configuration
- Configure PGPOOL_MAX limits to staging and production

## V2.2.237 — Setup Mac Mini Staging Deployment (07/08/2026)
- Add deploy-macmini script
- Add ecosystem.macmini.config.cjs PM2 configuration
- Add deploy:macmini to package.json

## V2.2.236 — Fix Resolusi Host Webhook G-Labs (07/08/2026)
- Gunakan getGlabsTaskRouteSync sinkron untuk webhook
- Bungkus loop scheduler dalam tenantContext.run

## V2.2.235 — Integrasi Preset Kampanye Visual (06/08/2026)
- Load & Save Presets di OPC
- Load & Save Presets di RE
- Load & Save Presets di ImportPlannerModal

## V2.2.234 — Exclude negative prompt from all visual prompts in OPC and RE (06/08/2026)
- Remove hardcoded customNegativePrompt from OPC T2V, T2I, and I2V templates
- Add rule requiring visual prompts to be free of negative tags to OPC and RE builders

## V2.2.233 — Force Asia/Jakarta timezone for log timestamps (06/08/2026)
- Add timeZone: Asia/Jakarta option to Date formatting inside writeLogToFile and maybeTruncateLog in console-hook.js

## V2.2.232 — Migrate Node 1 Staging to systemd user services (06/08/2026)
- Update deploy-staging.js remote commands to reload and restart systemd user services
- Add maknaflow-staging-api.service and maknaflow-staging-ui.service files to Node 1 config

## V2.2.231 — Detailed G-Labs error logging and selective prompt sanitization (06/08/2026)
- Strip aspect ratio and layer brackets but preserve negative keywords in prompts
- Capture and log detailed error message when a G-Labs task fails in the scheduler

## V2.2.230 — Refine prompt safety replacements for G-Labs compatibility (06/08/2026)
- Revert formatting/length filters to preserve negative prompts and tags
- Map safety-blocked keywords (crash -> rapid, muscle tension -> firm pressure) via synonym replacement

## V2.2.229 — Revert 500 character limit from video prompt sanitizer (06/08/2026)
- Revert prompt truncation and rebuilding logic
- Retain negative prompt and Midjourney tag stripping for API compatibility

## V2.2.228 — Compress and sanitize video prompts for Google Veo API (06/08/2026)
- Strip negative prompts and tags from video prompts
- Extract and reconstruct structured prompts to keep them under 500 characters

## V2.2.227 — Fix G-Labs fetch failed error (06/08/2026)
- Introduce custom rawFetch helper using native http/https in lib/webhook-client.js
- Bypass Next.js fetch monkeypatch and Undici Keep-Alive issues

## V2.2.226 — Set up systemd auto-ON for developer server (06/08/2026)
- Create maknaflow-dev-api.service and maknaflow-dev-ui.service
- Update deploy-dev.js to manage processes via systemd user services

## V2.2.225 — Add Cache-Control headers to schedules route (06/08/2026)
- Add no-store Cache-Control header to schedules GET API route to prevent browser caching

## V2.2.224 — Fix staging deploy script API environment variables (06/08/2026)
- Add --env-file=.env.local and set API_PORT=7010 in deploy-staging.js

## V2.2.223 — Fix production deploy script API environment variables (06/08/2026)
- Add --env-file=.env.local and set API_PORT=6000 in deploy-production.js

## V2.2.222 — Fix dashboard stats PostgreSQL syntax error (06/08/2026)
- Fix double quotes around string literals in stats SQL queries

## V2.2.221 — Fix schedules product photo matching (06/08/2026)
- Fix case-insensitive and substring product photo matching for brand schedules
- Add unique ID generator to prevent PostgreSQL constraint errors on schedules insert

## V2.2.220 — Penyelarasan Final SOT dan SOP MAKNA Flow (05/08/2026)
- Penyelarasan referensi skema dev, port staging 5010/7010, path repositori dev, dan endpoint dedicated webhook di SOT & SOP

## V2.2.219 — Integrasi Skrip Deploy Dev 100.118.178.93 (05/08/2026)
- Menambahkan npm run deploy:dev untuk deploy langsung ke server developer
- Pembaruan dokumentasi alur kerja coding Macbook ke server developer

## V2.2.218 — Pembaruan Alur Kerja Coding Macbook ke Produksi (05/08/2026)
- Revisi alur kerja deploy agar diarahkan langsung ke port produksi demi kelancaran staging asisten

## V2.2.217 — Penyelarasan Port Server Dev 5000 dan 6000 (05/08/2026)
- Konfigurasi port 5000/6000 untuk server developer pada SOT dan SOP
- Pembaruan path environment Next.js di server developer

## V2.2.216 — Transisi Server Cluster Baru & Migrasi Database (05/08/2026)
- Mengubah default host webhook G-Labs ke 100.64.70.61
- Depresiasi auto SSH Tunnel karena G-Labs diakses langsung via Tailscale
- Mengubah port staging ke UI 5010 dan API 7010
- Migrasi penuh database lama ke skema staging terpusat

## V2.2.215 — Penyaringan contohbrand dan nutriblend (05/08/2026)
- Menambahkan filter pengabaian (ignore) untuk contohbrand dan nutriblend pada script migrasi
- Melakukan penghapusan baris data contohbrand dan nutriblend di tenant default

## V2.2.214 — Normalisasi Akun Dapurbotani di Migrasi (05/08/2026)
- Menambahkan otomatisasi normalisasi account_name dapurbotani pada script migrasi
- Melakukan update data lama di target database

## V2.2.213 — Migrasi Data Maknagrid ke Staging (05/08/2026)
- Menambahkan script migrate-maknagrid-to-staging.cjs
- Migrasi data content_flow_items dari Node 3 ke Node 2 secara aman

## V2.2.212 — Fix Schedules Group By Query Syntax (05/08/2026)
- Fix PostgreSQL GROUP BY grouping syntax error in content-flow schedules API

## V2.2.211 — Fix Content Flow Sync PK Conflict & Bridge Tenant Isolation (05/08/2026)
- Fix Content Flow sync pk conflicts with self-healing updates
- Add tenant isolation for bridge injector campaigns

## V2.2.210 — Konsolidasi Tenant Context Rute API Multi-Menu (05/08/2026)
- Menambahkan wrapper withTenantContext pada API User Management
- Menambahkan wrapper dengan tenant context pada API Products
- Menyelaraskan context tenant di API Settings Test & Content Flow Sync

## V2.2.209 — Fix RE campaigns tenant context and brand profile dropdown leak (05/08/2026)
- Wrap re-campaigns detail scheduler-control and angle-render routes in withTenantContext
- Remove hardcoded brand profiles from frontend dropdown

## V2.2.208 — Fix background schedulers tenant isolation (05/08/2026)
- Wrap tickCampaignScheduler in none tenant context
- Wrap runStep and executeJob execution in campaign tenant context

## V2.2.207 — Fix log context loss using globalThis (05/08/2026)
- Fix AsyncLocalStorage context loss on multiple Webpack entry points
- Share logContextStorage and tenantContext on globalThis

## V2.2.206 — Isolate poll loggers per tenant (05/08/2026)
- Wrap system-logs and scheduler control routes with tenant context
- Modify loggers to append tenantId suffix to filenames
- Update background campaigns and db scheduler to write tenant-specific logs

## V2.2.205 — Wrap Deconstruct, Multiplier, Recipe, and Sheet Auto Pilot with withTenantContext (05/08/2026)
- Wrap 3 Deconstruct Lab API routes
- Wrap 2 Multiplier Lab API routes
- Wrap 5 Recipe Lab API routes
- Wrap 7 Sheet Auto Pilot API routes
- Ensure full tenant context isolation across all remaining laboratory and autopilot features

## V2.2.204 — Wrap Bridge Injector and RE Campaigns routes with withTenantContext (05/08/2026)
- Wrap 9 Bridge Injector routes with withTenantContext
- Wrap 13 RE Campaigns routes with withTenantContext
- Ensure proper tenant context validation on all manual curation and trigger actions in Bridge Injector and RE Campaigns

## V2.2.203 — Wrap OPC routes with withTenantContext (05/08/2026)
- Wrap 12 OPC Campaign routes with withTenantContext
- Support tenant isolation for OPC bulk creation, approval, and generation manual triggers

## V2.2.202 — Fix OPC Ingest Tenant Context (05/08/2026)
- Wrap ingest-planner route with withTenantContext
- Support multi-tenant ingestion for content planner

## V2.2.201 — Simplify product database header and style import/export buttons to light blue (05/08/2026)
- Update subtitle text to 'Manage single source of truth for products.'
- Apply light blue style to Import CSV, Import ZIP, and Export ZIP buttons

## V2.2.200 — Improve Product Database UI and modal upload (05/08/2026)
- Rearrange header buttons below subtitle
- Lock Batch Scraper button and remove Export Sheets
- Add photo upload form to Add Product Modal

## V2.2.199 — Stack publication inputs vertically in modal (05/08/2026)
- Convert TikTok, Facebook, and Instagram inputs to vertical stacked layouts
- Update label names to Status Posting, Tanggal Rilis, and Permalink

## V2.2.198 — Redesign ContentFlow detail modal to split layout (05/08/2026)
- Redesign ContentFlow detail modal to a split two-column layout with fixed headers/footers
- Style copy caption button with a violet gradient when active

## V2.2.197 — Rearrange Instant Campaign below Sheets Autopilot in sidebar (05/08/2026)
- Move Instant Campaign navItem down to be directly below Sheets Autopilot

## V2.2.196 — Restrict sidebar navigation menus via env variable (05/08/2026)
- Add menu locking/disabling logic in Sidebar component based on NEXT_PUBLIC_ENABLED_MENUS
- Inject env variable configuration during deployment in deploy-node2-wsl.js

## V2.2.195 — Clean up temporary test scripts (05/08/2026)
- Remove scripts/test-cf-sync.js and scripts/query-campaign.js

## V2.2.194 — Select account_name in query script (05/08/2026)
- Select account_name field in query script

## V2.2.193 — Avoid duplicate key inserts in ContentFlow Satu Atap mode (05/08/2026)
- Check apiKey inside syncBridgeCampaignToContentFlow and return early if not set

## V2.2.192 — Update query script to find duplicate video_id (05/08/2026)
- Search content_flow_items for duplicate video_id

## V2.2.191 — Add test contentflow sync script (05/08/2026)
- Add scripts/test-cf-sync.js

## V2.2.190 — Fix RE brand profile mapping and API synchronization for ContentFlow (05/08/2026)
- Add brand_profiles table join for RE campaign items
- Update RE and OPC sync routes to invoke syncCampaignToContentFlow
- Call syncCampaignToContentFlow at the end of RE and OPC FFmpeg pipeline stages

## V2.2.189 — Use custom env parser in query script (05/08/2026)
- Remove dotenv dependency in query script

## V2.2.188 — Add database check script for RE campaigns (05/08/2026)
- Add scripts/query-campaign.js for inspection

## V2.2.187 — Fix dynamic require of db in campaign-scheduler (05/08/2026)
- Remove redundant require('db') from campaign loop in campaign-scheduler.js to fix TypeError: g is not a function in Next.js bundle

## V2.2.186 — Default Minimax, 0.0 Mux Vol, ContentFlow & Gemini Imports Fixes (05/08/2026)
- Default voice_provider to minimax and ffmpeg_bgm_volume to 0.0 for RE campaigns
- Fix logical OR bug resetting 0.0 volume to 0.15
- Use scanAndSyncExistingCampaigns from contentflow-ingest inside scheduler-processors
- Statically import getGeminiModel and helper functions in campaign-scheduler to resolve Next.js code-splitting chunks error

## V2.2.185 — Fix RE campaign Nextcloud sync timing and pure T2V mode handling (05/08/2026)
- Remove redundant cloud sync from processReTts
- Make isHybridLockClip dynamic based on visualMode
- Add aspect_ratio to T2V generation calls

## V2.2.184 — Fix RE campaigns T2V prompt structured layer formatting (04/08/2026)
- Update buildReverseEngineeringPrompt and buildReverseEngineeringBridgePrompt to output structured, layered T2V prompts matching the OPC style

## V2.2.183 — Fix missing awaits on campaign query promises (04/08/2026)
- Add missing awaits to getReCampaign, getPillarCampaign, getInstantCampaign, and getRecipeCampaignById inside scheduler-processors.js

## V2.2.182 — Fix unawaited async database calls in scheduler (04/08/2026)
- Add missing awaits to getAllKnowledgeBasesWithContent and getBrandProfile in scheduler-processors.js and sheets-autopilot-worker.js

## V2.2.181 — Fix not-null constraint violation on campaign items id (04/08/2026)
- Add id sequences for re_campaign_items and bridge_injector_items to prevent null value violations

## V2.2.180 — Delete .next build folder automatically during deploy (04/08/2026)
- Add rm -rf .next to deploy-node2-wsl.js to ensure clean builds

## V2.2.179 — Clean rebuild to fix stale compiled chunks (04/08/2026)
- Clean rebuild Next.js on Node 2 WSL to clear .next/cache
- Purge old compilation of RE campaigns route

## V2.2.178 — Fix ReferenceError ffmpeg_music_volume in RE campaigns (04/08/2026)
- Remove redundant duplicate parameters in createReCampaign call
- Remove reference to undefined ffmpeg_music_volume

## V2.2.177 — Enforce blank Custom Instruction and fixed AI Directive overrides (04/08/2026)
- Always set customInstruction to empty string
- Enforce AI Directive staging override for brand editorial focus

## V2.2.176 — Set ImportPlannerModal customInstruction to empty by default (04/08/2026)
- Empty Custom Instruction (Instruksi Tambahan AI) by default on load and state

## V2.2.175 — Configure ImportPlannerModal defaults and fix brand profiles fetch (04/08/2026)
- Set default ai_directive, mandatory_outro_line, nextcloud_parent_folder from profile
- Default targetClipsCount to 3
- Correct brand profiles fetch endpoint

## V2.2.174 — Fix pgQuery tenant parameter alignment when LIMIT exists (04/08/2026)
- Hitung suffixPlaceholderCount untuk splice tenantId pada posisi yang tepat

## V2.2.173 — Fix RE campaign sync endpoint and add filter in contentflow-ingest (04/08/2026)
- Implementasi POST /api/v2/re-campaigns/[id]/sync-contentflow API route
- Filter re_campaign_items scan by targetCampaignId

## V2.2.172 — Add stable ORDER BY sorting to ContentFlow ingest queries (04/08/2026)
- Tambahkan ORDER BY pci.id ASC pada pemindaian OPC di contentflow-ingest
- Tambahkan ORDER BY sci.sequence ASC, sci.id ASC pada Strategic
- Tambahkan ORDER BY rci.id ASC pada RE
- Tambahkan ORDER BY bi.id ASC pada Bridge

## V2.2.171 — Fix manual uploader columns and UI Buka Folder link mapping (04/08/2026)
- Ganti nextcloud_folder_url dan drive_folder_id dengan drive_link dan upload_status pada manual-asset-uploader
- Dukung drive_link sebagai fallback nextcloud_folder_url pada frontend detail kampanye pilar dan RE

## V2.2.170 — Fix Nextcloud exists-bug in checkAndCreateFolder (04/08/2026)
- Bypass client.exists di nextcloud-helper dengan try/catch pada client.createDirectory

## V2.2.169 — Fix Nextcloud checkAndCreateFolder guard and awaited batch IDs (04/08/2026)
- Tambahkan defensive guard pada checkAndCreateFolder di nextcloud-helper
- Tambahkan await pada getReBatchId dan getIfcBatchId di scheduler-processors

## V2.2.168 — Fix query ambiguity in ContentFlow Sync (04/08/2026)
- Spesifikasikan filter tenant_id secara eksplisit pada query JOIN di contentflow-ingest
- Sematkan -- tenant_id pada query shared tables untuk mem-bypass interseptor otomatis

## V2.2.167 — Fix isBridge visual_mode check (04/08/2026)
- Batasi status isBridge hanya pada visual_mode hybrid_lock di detail pilar

## V2.2.166 — Fix T2I conditional view on pure_t2v (04/08/2026)
- Sembunyikan grid preview T2I pada kampanye mode pure_t2v
- Kondisikan form input prompt T2I dan I2V sesuai dengan mode visual

## V2.2.165 — Fix admin brand mapping and remove sidebar default brand fallback (04/08/2026)
- Allow admin role to access all brand profiles of active tenant in buildUserObject
- Remove hardcoded default brand fallback list in Sidebar

## V2.2.164 — Isolate Content Planner and Brand Schedules routes by tenant (04/08/2026)
- Wrap all Content Planner endpoints in withTenantContext
- Wrap brand schedules endpoint and add brand profile tenant ownership validation

## V2.2.163 — Fix syntax error and restore imports in test-nextcloud route (04/08/2026)
- Fix nextcloud test route closing parentheses syntax
- Restore missing NextResponse and testNextcloudConnection imports

## V2.2.162 — Fix handler parameter mapping for non-dynamic routes (04/08/2026)
- Fix Next.js context shift that caused role check bypass/denial
- Wrap settings nextcloud test route in withTenantContext

## V2.2.161 — Fix query isolation whitespace and join bugs (04/08/2026)
- Fix query interceptor leading whitespace bypass
- Qualify tenant_id in join queries to avoid ambiguous columns

## V2.2.160 — Fix Settings API syntax wrapper (04/08/2026)
- Perbaiki penutup bracket GET dan POST handler di app/api/settings

## V2.2.159 — Global Tenant Data Isolation (04/08/2026)
- Implementasi withTenantContext wrapper global
- Isolasi Settings API kredensial
- Isolasi Pillar Campaigns, RE Campaigns, Instant Campaigns, dan Automations

## V2.2.158 — Hook User Init to Startup (04/08/2026)
- Menambahkan eksekusi inisialisasi dan migrasi hak akses pengguna otomatis pada saat server memuat database cache

## V2.2.157 — Realignment Access Permission RBAC (04/08/2026)
- Menyelaraskan kunci hak akses menu (Access Permissions) dengan menu navigasi sidebar aktif
- Memisahkan hak akses menu yang sebelumnya digabungkan untuk presisi kontrol akses
- Menambahkan migrasi otomatis schema perizinan menu lama saat server booting

## V2.2.156 — Fix Staging Node 2 Campaign Scheduler (04/08/2026)
- Mengaktifkan campaign scheduler secara default pada deployment Node 2 Staging
- Memperbaiki kendala kampanye opc_260804_opb4zk yang tertahan di status pending

## V2.2.155 — Dynamic Row Count Brand Editorial (04/08/2026)
- Jumlah baris Brand Editorial mengikuti kelipatan pilar hingga maksimal 30
- Validasi count konsisten pada draft dan eksekusi
- Prompt Gemini mengunci pemerataan ide per pilar

## V2.2.154 — Default Brand Editorial Profile (04/08/2026)
- Brand Profile menyimpan konteks tujuan dan pilar editorial
- Modal Brand Editorial memuat default dengan perlindungan overwrite
- Planner mempertahankan snapshot dan API diperketat per tenant

## V2.2.153 — Approval Skip Konflik ContentFlow (04/08/2026)
- Commit migrasi mendukung skip konflik yang disetujui eksplisit
- Dry-run hash tetap wajib dan data target tetap dipertahankan
- Regression test memastikan collision tidak tertimpa

## V2.2.152 — Hardening dan Migrasi ContentFlow Legacy (04/08/2026)
- Tenant isolation PostgreSQL untuk seluruh operasi ContentFlow
- Migrasi legacy dengan dry-run collision gate dan rollback batch
- Transfer aset resumable dengan verifikasi SHA-256

## V2.2.151 — Perbaiki Impor ZIP Produk PostgreSQL (04/08/2026)
- Hilangkan sukses palsu dan gunakan transaksi PostgreSQL nyata
- Terapkan repository produk tenant-scoped untuk CRUD impor dan ekspor
- Amankan validasi ZIP serta tambah regression test impor produk

## V2.2.150 — Stabilkan Worker Windows Pilot (03/08/2026)
- Matikan scheduler legacy pada Node 2 dan pertahankan worker automation khusus
- Perbaiki health gate agar koneksi HTTP 000 ditolak dan respons auth diterima

## V2.2.149 — Windows Pilot Content Automation (03/08/2026)
- Aktifkan worker automation dan notification secara aman di Windows WSL
- Tambah health gate port 5020 dan public base URL tanpa secret
- Tambah simulasi restart retry dedupe dan outbox recovery serta runbook rollback

## V2.2.148 — Calendar dan Run Health Automation (03/08/2026)
- Tambah calendar month/week dengan occurrence virtual dan overlay run aktual
- Tambah filter schedule brand status timezone dan detail event
- Tambah run-health tenant-scoped serta test integrasi Fase 2C

## V2.2.147 — Security and regression hardening (03/08/2026)
- Lindungi tenant Settings dan masked credentials
- Pisahkan AI directive dari mandatory outro secara konsisten
- Amankan sinkronisasi database dan audit log cleanup
- Tambahkan regression test Fase 1.2

## V2.2.146 — Fix: protect API Key fields from masking overwrites (03/08/2026)
- Menambahkan filter startsWith('••••••••') pada setting handler dan brand profile db helper untuk mencegah key tertimpa sensor bullet

## V2.2.145 — Fix: Auto trim system_audit_logs TypeError on db.exec (03/08/2026)
- Menambahkan mock method exec pada pg db helper di lib/db.js agar auto-trim system_audit_logs berjalan lancar tanpa melempar TypeError

## V2.2.144 — Sematkan AI Directive dan Outro Line di Import Content Planner (03/08/2026)
- Menambahkan input form AI Directive dan Mandatory Outro Line pada modal dialog ImportPlannerModal untuk OPC

## V2.2.143 — Fix: bypass env validation for STAGING_WEB_ORIGIN (03/08/2026)
- Bypass STAGING_WEB_ORIGIN dari deteksi forbiddenPattern Tailscale IP agar build di remote server staging berhasil

## V2.2.142 — Sematkan AI Directive dan Outro Line di OPC dan RE (03/08/2026)
- Menambahkan input form AI Directive dan Mandatory Outro Line di UI OPC dan RE
- Update Postgres database migration untuk RE campaigns
- Update prompts engine RE dan POST API routes

## V2.2.141 — Deploy Node 2 WSL Staging Infrastructure (03/08/2026)
- Tambah script setup-node2-wsl.sh untuk bootstrap WSL 2 Ubuntu di server Windows
- Tambah script deploy-node2-wsl.js untuk single-pass deployment dari Mac ke Node 2 via SSH
- Tambah ecosystem.staging.config.cjs untuk PM2 process management staging
- Update package.json dengan script deploy:node2-wsl dan setup:node2-wsl

## V2.2.140 — Deploy Node 2 WSL Staging Infrastructure (03/08/2026)
- Tambah script setup-node2-wsl.sh untuk bootstrap WSL 2 Ubuntu di server Windows
- Tambah script deploy-node2-wsl.js untuk single-pass deployment dari Mac ke Node 2 via SSH
- Tambah ecosystem.staging.config.cjs untuk PM2 process management staging
- Update package.json dengan script deploy:node2-wsl dan setup:node2-wsl

## V2.2.139 — AI Directive Guardrail dan Automation Preset Manager (02/08/2026)
- Pisahkan AI Directive dari Mandatory Outro Line dan cegah kebocoran voiceover
- Reparasi storyboard pilot tanpa menjalankan produksi
- Rapikan UI Content Automations dan tambah Admin Preset Manager serta bulk approval aman

## V2.2.138 — Native Content Automation Scheduler Fase 1 (02/08/2026)
- Tambah scheduler PostgreSQL daily weekly monthly dengan worker idempotent
- Tambah dashboard schedule run history notifikasi retry dan pause approval
- Jamin tujuh planner row serta pilot Nutribake berhenti di awaiting approval

## V2.2.137 — Operator OPC Review dan Wardrobe Sequence (02/08/2026)
- Tambahkan kontrak OPC v2 dan preset Nutribake Editorial
- Perbaiki wardrobe sequential dan stable random lintas pipeline
- Tambahkan review Markdown hemat token serta approval terikat revision

## V2.2.136 — Tombol Regenerate TTS dan Re-mux OPC (02/08/2026)
- Tambahkan aksi khusus regenerate TTS dan re-mux pada hasil OPC
- Pertahankan task dan video G-Labs saat audio dibuat ulang
- Validasi visual completed sebelum menjadwalkan re-mux

## V2.2.135 — Perbaikan FFmpeg OPC dan Urutan Upload Nextcloud (02/08/2026)
- Muxing OPC menunggu dan membaca batch TTS asynchronous dengan benar
- Validasi jumlah video dan audio mencegah hasil final parsial
- Sinkronisasi Nextcloud OPC hanya dilakukan setelah FFmpeg selesai

## V2.2.134 — Perbaikan OPC Planner dan Scheduler Staging (02/08/2026)
- Pembuatan campaign dan item OPC kini atomik dengan sequence PostgreSQL yang valid
- Brand account target demografi dan Visual Swap tampil konsisten dari planner ke detail campaign
- Scheduler staging menampilkan status efektif dan kampanye pilot berhasil masuk ready for review

## V2.2.133 — Aman Bootstrap Superadmin (02/08/2026)
- Pisahkan target production dan local staging pada CLI bootstrap superadmin

## V2.2.132 — Tenant Control Plane dan Content Operator (02/08/2026)
- Tambah bootstrap superadmin dan Tenant Management
- Perbaiki Gemini API Key Pool tenant-aware serta hasil impor
- Tambah Operator API multi-tenant dan plugin makna-content-operator

## V2.2.131 — Fix Gemini API Key PostgreSQL (02/08/2026)
- Menunggu async API key lookup sebelum memanggil Gemini
- Memperbaiki tenant query spacing sebelum ORDER BY
- Menambahkan migrasi kolom demographic OPC PostgreSQL
- Memverifikasi Gemini planner dan Content Flow sync dengan key tersimpan

## V2.2.130 — Headless Content Operator (02/08/2026)
- Menambahkan Operator API dan CLI untuk orkestrasi Content Planner ke OPC
- Menambahkan auth token, idempotency, tenant isolation, audit event, retry dan restart-safe worker
- Memisahkan service ingest dan approval OPC untuk UI serta headless workflow
- Mendokumentasikan operasi dan pengujian Content Planner editorial Nutribake

## V2.2.129 — Unifikasi Caption & 5 Tab Konsol RE-OPC (02/08/2026)
- Integrasi caption universal pada worker autopilot dan ekspor
- Unifikasi antarmuka 5 tab konsol RE Campaigns dan OPC Campaigns
- Menyisipkan caption editor di Tab 2 Storyboard RE

## V2.2.128 — Surgical backport from maknagrid (01/08/2026)
- Fix ReferenceErrors in sheets-autopilot and recipe-labs
- Implement dynamic Google OAuth redirect URI
- Align Subject tag to Biometric Anchor for Syari compliance
- Fix regex nested parentheses in prompts

## V2.2.127 — Fix Port API dari 4000 ke 6000 (31/07/2026)
- Memperbaiki deploy-production.js untuk menggunakan Port 6000 bagi API maknaflow untuk menghindari konflik dengan API maknagrid

## V2.2.126 — Fix Port UI dari 3000 ke 5000 (31/07/2026)
- Memperbaiki deploy-production.js untuk menggunakan Port 5000 bagi UI maknaflow untuk menghindari konflik dengan maknagrid

## V2.2.125 — Penyelarasan Skema Database dan UI (31/07/2026)
- Melakukan renaming tabel fisik database PostgreSQL (product_extractions->products, bridge_injector->product_bridging, ffmpeg_studio->video_studio, dll)
- Membuat Updatable Views untuk kompatibilitas ke belakang
- Menambahkan tabel pillar_campaigns dan pillar_campaign_items yang hilang di skrip PostgreSQL
- Menyelaraskan label menu Sidebar UI (Organic Pillar -> Pillar Campaign, Instant Factory -> Instant Campaign)

## V2.2.124 — Hapus total modul MAKNA Hub Sync dan reposisi Content Planner di Sidebar (31/07/2026)
- Menghapus modul cloud sync daemon, halaman frontend, API sync route, dan menempatkan Content Planner di posisi paling atas Workflow sidebar

## V2.2.123 — Hapus total modul dan API routing Strategic & G-Labs Campaign (31/07/2026)
- Menghapus berkas frontend, backend, engine, scheduler loop, dan scheduler processor Strategic & G-Labs Campaign

## V2.2.122 — Hapus menu Strategic Campaign di Sidebar (31/07/2026)
- Menghapus menu Strategic Campaign dan key map terkait di Sidebar

## V2.2.121 — Hapus menu G Labs Campaign di Sidebar (31/07/2026)
- Menghapus menu G Labs Campaign dan key map terkait di Sidebar

## V2.2.120 — Integrasi Redis dan BullMQ untuk Antrean Asinkron G-Labs (31/07/2026)
- Integrasi Redis Node 3 & antrean BullMQ
- Implementasi daemon worker Node 2 dengan concurrency limit
- Watchdog fail-retry asinkron otomatis

## V2.2.119 — Integrasi Redis dan BullMQ untuk Antrean Asinkron G-Labs (31/07/2026)
- Integrasi Redis Node 3 & antrean BullMQ
- Implementasi daemon worker Node 2 dengan concurrency limit
- Watchdog fail-retry asinkron otomatis

## V2.2.118 — Fix Casing & Duplikasi ContentFlow RE (31/07/2026)
- Normalisasi account_name ke lowercase pada sinkronisasi ContentFlow
- Gunakan ILIKE dan LOWER untuk query case-insensitive di API & DB
- Pemberantasan duplikasi ID cf_nutribake_re_* di script import

## V2.2.117 — Rencana B Gabungan (31/07/2026)
- Penyempurnaan Ingestion & Sinkronisasi DB Gambar Produk OPC
- Pemberian Failsafe Upload Markdown ke Nextcloud & Drive
- Pembaruan UI card video dengan Completed & Published dates

## V2.2.116 — Fix SQL Quote Identifiers (31/07/2026)
- Mengubah string literal SQL dari kutip ganda ke kutip tunggal di scheduler-processors.js
- Membetulkan string literal SQL bermasalah serupa di dashboard stats route.js

## V2.2.115 — Fix RE Sheets Warning (31/07/2026)
- Failsafe Google Sheets check pada RE Analyzer
- Mencegah warning log 'Cannot read properties of null (reading spreadsheets)' jika kampanye tidak terhubung ke Sheets

## V2.2.114 — Sentralisasi Model Gemini (31/07/2026)
- Sentralisasi konfigurasi model Gemini ke GEMINI_MODELS di gemini.js
- Menghilangkan hardcoding model gemini-3.5-flash di workers, processors, dan re-recomm-engine

## V2.2.113 — Perbaikan productData ReferenceError di Scheduler (31/07/2026)
- Memperbaiki ReferenceError productData is not defined pada processReAnalyzer
- Mendeklarasikan productData = null pada G-Labs scheduler lainnya

## V2.2.112 — Force T2I start frame generation (30/07/2026)
- Remove the enable_vo_audit check to ensure T2I start frames are generated on Phase 1 for all RE campaigns

## V2.2.111 — Sync brand selector states in forms (30/07/2026)
- Synchronize selectedBrandId automatically when selecting Brand Account in RE and OPC creation forms
- Remove redundant and confusing duplicate brand selection dropdowns

## V2.2.110 — Fix missing brand name and demographic configs (30/07/2026)
- Store target_demographic and target_demographic_custom parameters in RE and OPC campaigns
- Add LEFT JOIN brand_profiles to getReCampaign and getPillarCampaign DB operations
- Correct demographic rendering using a layout helper in RE and OPC detail views

## V2.2.109 — Streamline RE and OPC detail pages (30/07/2026)
- Clean up campaign detail layout to exactly 5 sections
- Apply new standardized 4-accordion configuration panel with precise key values
- Remove legacy schedulers and old info elements

## V2.2.109 — Implement separate staging/production deployers and align Campaign UI (30/07/2026)
- Add brand profiles LEFT JOIN to RE OPC and Bridge Injector listing APIs
- Add brand filter dropdown and campaign IDs to list cards
- Standardize action buttons with gradient design and remove Export MD
- Add 4-accordion configuration panel in RE and OPC detail pages
- Split deploy-node1.js into deploy-staging.js and deploy-production.js
- Add deploy:staging and deploy:production npm commands

## V2.2.108 — Implement rembg background removal and batch photos regeneration (30/07/2026)
- Add rembg CLI integration with local fallback support to bg-remover.js
- Create API endpoint app/api/v2/products/regenerate-photos/route.js to handle batch studio photo and prompt generation
- Integrate RE-Generate Photos orange-coral action button on products page UI

## V2.2.107 — Enforce English for product and geometric truths (30/07/2026)
- Update buildBatchProductTruthsPrompt to strictly enforce English output for generated truths

## V2.2.106 — Implement product truths regeneration and visual UUIDs (30/07/2026)
- Add API endpoint to batch regenerate product truths and geometry truths via Gemini AI
- Implement visual UUID display and copy clipboard action on product cards
- Render product truth and geometric truth status badges on UI cards

## V2.2.105 — Retain start frames and scripts during local media cleanup (30/07/2026)
- Optimize local file cleanup logic to keep start frame images and markdown script files
- Remove only heavy video and audio files from the temporary local directories

## V2.2.104 — Fix Next.js static files cache 404 via dynamic uploads routing (30/07/2026)
- Add custom Next.js uploads route handler to serve dynamic assets at runtime
- Sanitize paths to prevent directory traversal and protect local files
- Whitelist uploads folder path in middleware to allow access without login redirect

## V2.2.103 — Standardize Nextcloud upload folders and filenames for Bridge Injector (30/07/2026)
- Upload all source clips, TTS audio, scripts, and output videos to a newly generated public share folder
- Apply standardized naming conventions using cloud-naming-helper
- Automatically delete local temporary files post-upload
- Align Content Flow ingestion to use the newly generated Nextcloud share link

## V2.2.102 — Isolate session cookies dynamically between staging and production (30/07/2026)
- Prevent browser cookie collision between ports 3000 and 3010 on the same host
- Allow dynamic cookie name via SESSION_COOKIE_NAME environment variable

## V2.2.101 — Fix Nextcloud uploads, video dynamic suffix naming, manual product verification modal, and Content Flow sync route params (30/07/2026)
- Check and upload bulk video final to Nextcloud using public share tokens or fallback admin global credentials
- Dinamically add original clip 1 filename suffix to final video output uploads
- Add premium interactive VerificationModal to verify CSV products before execution
- Await route params promise in sync-contentflow route handler

## V2.2.100 — Add play/pause/run controls, save as draft, and minimax default for bridging injector (30/07/2026)
- Add Play/Pause/Resume action buttons to campaign cards
- Add Save as Draft button to campaign forms
- Bypass uploads folder in auth middleware to show Start Frame
- Change default TTS settings to Minimax

## V2.2.99 — Add account_name support and ContentFlow sync to Bridge Injector (29/07/2026)
- Add brand account_name support to bulk bridging
- Auto sync bridging outputs to ContentFlow after Nextcloud upload
- Create manual sync button in UI

## V2.2.98 — Fix product-bridge-inject page missing function (29/07/2026)
- Fix ReferenceError in product-bridge-inject page by adding missing fetchBrandProfiles function definition

## V2.2.97 — Fix migration search_path and sync staging tables (29/07/2026)
- Fix scripts/migrate-sqlite-to-postgres.js client connection search_path
- Sync all tables to PostgreSQL staging schema on Node 3

## V2.2.96 — Add Staging Deployment Support (29/07/2026)
- Add scripts/deploy-staging.js for automated staging deploy
- Add scripts/init-staging-db.js for PostgreSQL schema isolation
- Update lib/db-pg.js to support dynamic search_path
- Add npm script deploy:staging

## V2.2.95 — Perbaikan visual truth & geometry lock di menu RE dan Bridge Injector (29/07/2026)
- Menyisipkan placeholder Product Truth dan parameter nama file pada t2i_prompt RE Campaign
- Menambahkan logika ekstraksi nama file dan tag referensi gambar pada Bridge Injector

## V2.2.95 — Perbaikan visual truth & geometry lock di menu RE dan Bridge Injector (29/07/2026)
- Fix 1: Menyisipkan placeholder Product Truth dan parameter nama file `${reRefFilenameTag}` pada Layer 2 template output `t2i_prompt` di menu RE (`buildReverseEngineeringBridgePrompt`) agar geometry_lock tidak patah.
- Fix 2: Menambahkan logika ekstraksi nama file dan tag referensi gambar serta menyisipkannya ke template output `clip2_t2i_prompt` di Bridge Injector (`buildProductBridgingInjectorPrompt`).

## V2.2.94 — Fix hash collision folder Nextcloud OPC (last-6-chars) (29/07/2026)
- Fix kritis: formatVideoId dan getCampaignParentFolderName kini ambil 6 karakter TERAKHIR campaign ID sebagai hash unik
- Sebelumnya opc_260728_w6o1hy dan opc_260728_kxnf2w sama-sama hash opc260 lalu bertabrakan di folder yang sama
- Setelah fix: w6o1hy kxnf2w i0s8vb 0v062z 7wzmh7 st7iof semua unik per kampanye

## V2.2.93 — Fix folder Nextcloud OPC per-produk & per-brand (Dapur Botani) (29/07/2026)
- Fix 1: getProductSlug strip prefix OPC campaign_name agar slug unik per produk (nutrifarm_jahe bukan opc_20260728)
- Fix 2a: getCampaignParentFolderName self-heal account_name dari brand_profile_id agar folder dimulai dapurbotani bukan umum
- Fix 2b: syncOpcCampaignAssetsToNextcloud inject account_name dari brand_profile_id
- Fix 2c: 5 call site getCampaignParentFolderName OPC kini meneruskan db untuk self-heal

## V2.2.92 — Product Reference File anchor di T2I prompt OPC & RE (29/07/2026)
- Fix 1: Inject product_filename_declare & clean_photo_url ke productData OPC MassProd path
- Fix 2: Tambah opcRefFilenameTag ke template T2I buildOrganicPillarPrompt agar AI meniru format Product Reference File secara konkret
- Fix 3: resolveProductData kini return product_filename_declare product_truth geometric_truth di 3 mode (select_existing url_extract)

## V2.2.91 — Upgrade Gemini model ke 3.6-flash & fix 429 free tier detection (29/07/2026)
- Fix isDailyLimit: tambah keyword free_tier generate_content_free_tier agar key langsung di-exhaust bukan cooldown 45s
- Upgrade model default gemini-3.5-flash ke gemini-3.6-flash di 8 lokasi (model current lebih stabil)
- Update fallback chain: 3.6-flash to 3.5-flash to flash-latest

## V2.2.90 — Fix naskah.md 409 Conflict di Nextcloud Sync (29/07/2026)
- Tambah pengecekan exists() untuk backup naskah.md sebelum upload di semua 4 fungsi sync (OPC RE-Variant RE-Item IFC)
- File naskah.md backup tidak lagi di-upload jika sudah ada di Nextcloud sehingga error 409 Conflict tidak terjadi lagi

## V2.2.89 — Fix ref image reliability — clean_photo_url priority & DB cross-check (29/07/2026)
- Fix 1: Prioritaskan clean_photo_url atas photo_url di database cache check (OPC Sourcing)
- Fix 2: JIT Sourcing kini menyimpan clean_photo_url product_truth geometric_truth ke DB
- Fix 3: Fallback lookup by product_name jika cache by URL tidak ditemukan
- Fix 4: MassProd generator cross-check clean_photo_url dari DB untuk mencegah cross-contamination image antar-produk

## V2.2.88 — Fix OPC product truth & geometric truth contract (29/07/2026)
- Add DB fallback untuk product_truth/geometric_truth di OPC MassProd path
- Fix ref image salah di kampanye Jahe Merah (8 items pakai gambar Chia Organik)
- Isi product_truth & geometric_truth Kayu Manis di DB
- Reset 20 item bermasalah ke pending untuk regenerasi prompt ulang

## V2.2.87 — Fix webhook brand profile di semua modul T2I/I2V (28/07/2026)
- Fix OPC scheduler: gunakan brand_profile_id bukan account_name yang tidak ada di tabel
- Fix IFC scheduler: set brandProfile null karena tidak ada kolom brand
- Fix Strategic scheduler (T2I & I2V): prioritaskan brand_profile_id
- Fix Recipe G-Labs: gunakan brand_profile_id
- Fix UI Regen OPC T2I/Start-Frames: tambah webhookOverride
- Fix UI Regen RE T2I/Start-Frames: tambah webhookOverride
- Fix UI Regen Strategic T2I: tambah webhookOverride

## V2.2.86 — Filter Completed Items on Content Flow Feed (28/07/2026)
- Implementasi filter status produksi di backend dan frontend
- Default feed ke Completed status

## V2.2.85 — Standardisasi Penamaan Folder & Berkas Cloud Storage (28/07/2026)
- Standarisasi prefix nama berkas cloud storage
- Penambahan brand slug pada folder kampanye
- Modularisasi naming helpers

## V2.2.84 — Integrasi Parent Folder & Webhook ke Brand Profile (28/07/2026)
- Migrasi setelan folder Nextcloud/GDrive ke Brand Profile
- Implementasi dynamic routing task G-Labs
- Sederhanisasi UI Brand Profile Manager

## V2.2.83 — Make Ws Matrix dynamic and inject product details in Call 2 (28/07/2026)
- Hapus wsMatrices statis dan letakkan Ws Matrix dinamis langsung oleh AI di Call 1
- Suntikkan deskripsi produk dan USP ke creativeSystemInstruction Call 2
- Dinamiskan hashtags acuan di prompts.js

## V2.2.82 — Fix status filtering and make webhook host resolution dynamic (28/07/2026)
- Tambahkan status platform ke PG query
- Prioritaskan setting DB di atas env vars di webhook client

## V2.2.81 — Fix schedules progress count calculation (28/07/2026)
- Hitung progress harian di backend API dan hapus ketergantungan filter pagination

## V2.2.80 — Perbaikan Content Flow dan Standardisasi Nextcloud (28/07/2026)
- Perbaikan tombol copy clipboard fallback
- Sinkronisasi catatan & status platform ke DB pg
- Standardisasi penamaan folder/file video id + produk
- Unggah file naskah.md ke Nextcloud & Drive (Strategic & IFC)
- Tampilan visual completed scheduler card permanen di header

## V2.2.79 — Square 1:1 Product Photo Layout (27/07/2026)
- Mengubah foto produk menjadi square 1:1 berukuran 90px
- Mencegah foto produk meregang secara horizontal

## V2.2.79 — Square 1:1 Product Photo Layout (27/07/2026)
- Mengubah dimensi foto produk menjadi bentuk kotak bujur sangkar (1:1) berukuran `90px x 90px` di tengah kartu agar tampilan proporsional dan tidak meregang secara horizontal

## V2.2.78 — Fallback Product Name JOIN & Grouping Fix (27/07/2026)
- Pencocokan join berbasis nama produk jika product_id bukan UUID
- Mencegah multiplikasi baris data dengan subquery GROUP BY

## V2.2.78 — Fallback Product Name JOIN & Grouping Fix (27/07/2026)
- Memperbaiki kueri `LEFT JOIN` pada schedules API dengan mencocokkan string `product_name` apabila `product_id` di database menyimpan nama produk literal (bukan UUID)
- Menambahkan kueri bersarang dengan `GROUP BY product_name` untuk mencegah multiplikasi baris data duplikat

## V2.2.77 — Centered Proportional Layout & Large Product Photo Heroes (27/07/2026)
- Tata letak kartu rata tengah dan lebar flex grow proporsional
- Foto produk diposisikan di tengah sebagai hero utama
- Progress bar horizontal ramping setinggi 4px
- Penanganan onError untuk fallback otomatis foto produk

## V2.2.77 — Centered Proportional Layout & Large Product Photo Heroes (27/07/2026)
- Menyeimbangkan posisi kartu skedul produk menjadi rata tengah (`justifyContent: 'center'`) dengan lebar responsif dinamis (`flexGrow: 1`, `maxWidth: '200px'`)
- Memposisikan foto produk berukuran besar di bagian tengah kartu sebagai *hero element* utama di bawah nama produk
- Mengganti visualisasi lingkaran dengan batang progres horizontal setinggi `4px` yang ramping di bagian bawah kartu
- Menambahkan fallback dinamis di frontend menggunakan penanganan event `onError` gambar untuk merender ikon placeholder 📦 jika file foto tidak termuat

## V2.2.76 — Interactive Product Card Filter, Neon Glow & Photo Thumbnails (27/07/2026)
- Integrasi filter klik pada kartu produk ke tabel posting
- Efek neon glow border 2px dan elevasi kartu aktif
- Menampilkan foto cleaned thumbnail produk di atas kartu

## V2.2.76 — Interactive Product Card Filter, Neon Glow & Photo Thumbnails (27/07/2026)
- Menghubungkan kartu skedul produk dengan fungsi saringan produk (`productFilter`) untuk langsung menyaring daftar posting secara dinamis saat diklik
- Menghias kartu aktif yang terpilih dengan border neon hijau emerald 2px, pendaran cahaya intens, dan elevasi vertikal tambahan (`translateY(-6px)`)
- Menampilkan thumbnail foto produk (`28px x 28px`) pada bagian atas kartu yang bersumber dari data `cleaned_photo_url` atau `active_photo` produk di database
- Memperbarui API schedules GET handler untuk memuat relasi tabel `product_extractions` guna mengambil path file foto produk

## V2.2.75 — Premium 3:4 Product Schedule Cards & SVG Circular Progress (27/07/2026)
- Desain ulang kartu skedul ke rasio 3:4 dan progress ring SVG
- Tambahan hover translate & shadow glow untuk look premium
- Custom scrollbar transparan untuk slider di layar kecil

## V2.2.75 — Premium 3:4 Product Schedule Cards & SVG Circular Progress (27/07/2026)
- Desain ulang kartu pelacak skedul produk harian menjadi rasio 3:4 modern dengan efek glassmorphism dan border glowing
- Menggunakan visualisasi progres berbentuk lingkaran ring SVG dinamis dengan persentase dan hover animation
- Menambahkan kustomisasi scrollbar tipis transparan (`.custom-schedule-scroll`) agar estetika slider mulus di layar tablet/mobile

## V2.2.74 — Video ID Sequence Counter, Product Fallback Query, and ESM Require Fix (27/07/2026)
- Konter urutan dinamis video_id
- Fallback query produk dari source_product_url
- Impor pgQuery tingkat atas untuk perbaikan ReferenceError

## V2.2.74 — Video ID Sequence Counter, Product Fallback Query, and ESM Require Fix (27/07/2026)
- Mengimplementasikan penghitung urutan (`seqNum`) dinamis per kampanye agar Video ID ContentFlow memiliki format terstandardisasi (misal: `01`, `02`, `03`...)
- Menambahkan kueri fallback pencarian detail produk (`product_name` & `affiliate_link`) ke tabel `product_extractions` berbasis `source_product_url` jika target product metadata kosong/null
- Memperbaiki `ReferenceError: require is not defined` pada environment ESM dengan memindahkan impor `pgQuery` dari require inline ke import tingkat atas pada `lib/db.js`

## V2.2.73 — Asynchronous Awaited ContentFlow Ingest & ON CONFLICT LENGTH Fix (27/07/2026)
- Mengubah sync engine ke async/await agar PG sync ter-await sepenuhnya sebelum HTTP response
- Mengganti != '' dengan LENGTH() > 0 pada ON CONFLICT DO UPDATE SQLite & PG

## V2.2.73 — Asynchronous Awaited ContentFlow Ingest & ON CONFLICT LENGTH Fix (27/07/2026)
- Mengubah fungsi `scanAndSyncExistingCampaigns` menjadi `async` dan meng-`await` seluruh promise sync PostgreSQL via `Promise.all` sebelum mengirim respon API
- Memperbarui perbandingan `!= ''` pada klausa `ON CONFLICT` SQLite & PostgreSQL di `lib/db.js` dengan `LENGTH() > 0` untuk menghindari bug penulisan kutip oleh SWC compiler

## V2.2.72 — Clean Extra Closing Brackets in ImportPlannerModal (27/07/2026)
- Menghapus tanda kurung penutup ganda `)}` di line 390 pada `ImportPlannerModal.js` setelah restrukturisasi block kondisional

## V2.2.71 — Fix ImportPlannerModal Syntax Compile Error (27/07/2026)
- Memperbaiki penutupan tag kondisional `{!initialPlannerId}` pada `ImportPlannerModal.js` untuk mengatasi kegagalan kompilasi produksi Next.js

## V2.2.70 — Fix OPC ContentFlow Ingest SQL Compile Quote Issue (27/07/2026)
- Mengganti pembandingan string kosong `!= ''` dengan `LENGTH(cp.affiliate_url) > 0` untuk menghindari penulisan ulang tanda kutip oleh Next.js SWC minifier yang memicu error SQLite
- Sinkronisasi ulang data campaign outstanding `opc_260727_dnarsz` secara sukses ke PostgreSQL Node 3

## V2.2.69 — Fix OPC Auto-Ingest Workflow and Dynamic Tab 5 Cloud Storage (27/07/2026)
- Dinamisasi tampilan Tab 5 Cloud Storage pada Detail OPC dan RE merespons active storage_provider
- Perbaikan query JOIN brand_profiles di contentflow-ingest agar account_name OPC presisi
- Penambahan pemfilteran otomatis untuk menghapus item failed dan error pada OPC dan Strategic Campaign
- Melengkapi link_affiliate RE dan link_produk Strategic Campaign

## V2.2.68 — Purge All Dummy Data and Dummybrand References (27/07/2026)
- Pembersihan total data dummy seed dan dummybrand dari SQLite dan PostgreSQL Node 3
- Penghapusan hardcoded option dummybrand01 dan dummybrand02 dari UI seluruh modul
- Pembersihan dropdown produk ContentFlow

## V2.2.67 — SOT Update Single-Database ContentFlow Ingest Architecture (27/07/2026)
- Pembaruan SOT MAKNA_GRID_DISTRIBUTED_ARCHITECTURE_SOT dan SOP Cluster untuk arsitektur Single-Database Direct Sync Satu Atap
- Penghapusan variabel legacy CONTENT_FLOW_API_URL dari dokumentasi SOT
- Pembaruan Knowledge Base ContentFlow Ingestion Architecture

## V2.2.66 — Double-Shield Architecture for Wardrobe & Demographic Presets (27/07/2026)
- Penerapan Double-Shield Architecture pada DEMOGRAPHIC_PRESETS dan WARDROBE_PRESETS di lib/prompts.js
- Penambahan mandat penulisan tag Anchor dan Wardrobe terpisah di vsoSection system prompt OPC

## V2.2.65 — Sequential Wardrobe Injection & Engine Fallback (27/07/2026)
- Penambahan otomatis fallback tag Wardrobe pada scheduler-processors applyReplacements
- Injeksi 10 variasi warna wardrobe Syar'i sekuensial per-baris pada 18 item kampanye opc_260727_dnarsz di Node 1

## V2.2.64 — Precision Product Truth Prompt Injection for OPC (27/07/2026)
- Update product_truth dan geometric_truth presisi pada product_extractions
- Injeksi otomatis prompt T2I dan I2V Klip 3 presisi pada 18 item kampanye opc_260727_dnarsz
- Penyelarasan scheduler-processors productData

## V2.2.63 — Product Clean Verification & OPC Repair (27/07/2026)
- Penambahan Kartu Verifikasi Visual Produk pada Modal Content Planner & Import Modal
- Fallback Sync Engine product_ref_image_path ke foto clean aktif
- Pembaruan rujukan foto clean kampanye opc_260727_dnarsz di Node 1

## V2.2.62 — Make Admin Skedul Controller Flexible (Allow Empty Slots) (27/07/2026)
- Allow Admin to select -- (Kosong / Tidak Digunakan) -- on any slot in Skedul Controller modal
- Filter out empty schedule slots from Header Controller Card rendering
- Update API route to persist empty slot selections cleanly

## V2.2.61 — Upgrade ContentFlow Video Item Card Layout to 3-Column and 3/3 Published Glowing Border (27/07/2026)
- Implement 3-column video item card layout (Column 1: Thumbnail & Cloud Link, Column 2: Product Name -> Caption 10 Words -> Platform Status Bar, Column 3: Brand Tag, Hook, Detail & Status)
- Add top badge banner 🎉 3/3 PUBLISHED (ALL PLATFORMS) and emerald glowing border highlight for completed videos
- Set custom platform font colors in Detail Modal (TikTok: White, FB: Blue, IG: Red)

## V2.2.60 — Enhance Admin Skedul Controller Accessibility and Auto Brand Selection (27/07/2026)
- Make Admin Skedul button always accessible in top header and controller card header
- Add auto-brand selection logic when opening schedule modal from global overview
- Ensure seamless transition when editing 5 active products and target posting

## V2.2.59 — ContentFlow Workflow Upgrade: Home Global Overview, Header Controller, and Admin Schedule Settings (27/07/2026)
- Add Global Brand Overview Cards to Home Dashboard with TikTok/FB/IG posting stats & available completed video stock
- Implement Header Controller Card in ContentFlow showing 5 Active Products with format Product: 3/8
- Implement Admin-only Skedul Controller Modal for setting 5 active products and target post per day (1-6)
- Remove Brand filter select from ContentFlow search filter bar while maintaining assigned sidebar brand tabs

## V2.2.58 — Fix SQLite initSchema Syntax and PostgreSQL Upsert Clause for Captions (27/07/2026)
- Fix JS try catch block accidentally placed inside SQL template string in db.js initSchema
- Fix PostgreSQL ON CONFLICT DO UPDATE clause in upsertContentFlowItem to preserve non-empty captions and update link_affiliate
- Resync captions for all items in campaign opc_260726_1xk9de across SQLite Node 1 and PostgreSQL Node 3 DB

## V2.2.57 — Upgrade Push to Content Flow Engine for OPC Campaigns (27/07/2026)
- Upgrade POST /api/v2/pillar-campaigns/[id]/sync-contentflow handler to use scanAndSyncExistingCampaigns with target campaign ID
- Support targetCampaignId parameter and scalar subquery in lib/contentflow-ingest.js to guarantee zero data duplication

## V2.2.56 — Move Skipped Status to Platform Publishing Dropdowns & Clean UI (27/07/2026)
- Remove Skipped status from pipeline_status video card badges
- Remove Video Status control UI from ContentFlow Modal Header
- Add Skipped option with purple glow style to TikTok, Facebook, and Instagram publishing status dropdowns

## V2.2.55 — Add ContentFlow Video Status Skipped and Catatan Field (27/07/2026)
- Add Skipped video status option with purple glow badge in ContentFlow Modal and Video Cards
- Add Catatan (Notes) textarea field placed at the top above Product Data & Links in ContentFlow Modal
- Add catatan column migration and update allowedKeys in lib/db.js & API route

## V2.2.54 — Fix OPC Video Completion Auto-Ingest Sync Order in Scheduler (27/07/2026)
- Reorder updatePillarCampaignItem to update workflow_status=completed and drive_link in DB before triggering ContentFlow sync in lib/scheduler-processors.js
- Re-sync opc_130 and opc_131 live across SQLite Node 1 and PostgreSQL Node 3 DB

## V2.2.53 — Implement 5 ContentFlow UI/UX Refinements with High Contrast Sidebar Active State (27/07/2026)
- Add high-contrast Slate Gray vs Pure White Emerald Glow 3px Bar active state to Brand Sub-Menu in app/components/Sidebar.js
- Sync Header Quick Bar active tab and filter by user assigned brand names in app/content-flow/page.js
- Add inline Product Search Box to SKU filter in app/content-flow/page.js
- Add dynamic status (Published=Emerald, Scheduled=Amber) and publish date colors in detail modal

## V2.2.52 — Auto-Sync ContentFlow Affiliate Links via Multi-Level Fallback (27/07/2026)
- Add multi-level fallback for link_affiliate in lib/contentflow-ingest.js
- Populate affiliate_link for Omura product across Node 1 SQLite and PostgreSQL Node 3 DB

## V2.2.51 — Fix Nextcloud URL Classification and PostgreSQL Dual DB Ingest (27/07/2026)
- Add nextcloud_url = EXCLUDED.nextcloud_url to PostgreSQL ON CONFLICT clause in lib/db.js
- Auto-classify Nextcloud share links stored in drive_link column in lib/contentflow-ingest.js

## V2.2.50 — Enhance ContentFlow Ingestion Caption Fallbacks (27/07/2026)
- Add result_json.social_media_package.caption and result_json.tiktok_caption fallbacks to lib/contentflow-ingest.js

## V2.2.49 — Integrate ContentFlow Option 2 Brand Safety Deletion, Item Deletion, Auto-Close Modal, & Oldest-First Sorting (27/07/2026)
- Add Option 2 Red Danger Safety Confirmation Modal for Admin Brand Deletion (requiring typing brand name)
- Add DELETE /api/content-flow/[id] and DELETE /api/content-flow/brands API endpoints
- Auto-close Detail Modal after saving status changes
- Update query sorting to ORDER BY created_at ASC (oldest first)

## V2.2.48 — Integrate ContentFlow Assigned Brand Sidebar & Quick Tabs (27/07/2026)
- Add collapsible Brand Account sub-items under ContentFlow Hub in Sidebar.js
- Add Header Quick-Switch Brand Tab Bar with URL query param sync in content-flow/page.js
- Wrap useSearchParams in Suspense boundary for Next.js App Router compliance

## V2.2.47 — Fix ContentFlow OPC Ingestion SQL Query (27/07/2026)
- Fix SQL JOIN query for brand_profiles and product_extractions in lib/contentflow-ingest.js
- Resync OPC completed video items including Item #106 to content_flow_items table

## V2.2.46 — Mandatory Product Reference Photo Filename Declaration Engine (27/07/2026)
- Injeksi otomatis nama berkas foto referensi produk ke dalam buildProductTruthContractSection
- Deklarasi explicit visual anchor binding dengan formula non-ambigu aman dari kecenderungan square ratio
- Pembaruan rilis v2.2.46

## V2.2.45 — Full Human-Readable Log Synthesizer Engine for OPC Analyzer T2I and Webhook Client (27/07/2026)
- Penambahan 14 aturan regex baru di lib/log-sanitizer.js untuk mentransformasikan log OPC T2I, Compliance Audit, Safety Delay, dan ContentFlow
- Penyembunyian URL internal dan ID teknis secara otomatis dari tampilan UI
- Pembaruan rilis v2.2.45

## V2.2.44 — Universal 6-Module Product Truth and Geometric Truth Contract Ingestion (27/07/2026)
- Injeksi sentral buildProductTruthContractSection ke 5 Prompt Builder (OPC, RE, Multiplier, Strategic, Bridge Injector)
- Integrasi product_truth & geometric_truth ke Sheets Autopilot & Instant Factory Worker
- Auto-fallback override di Strategic Engine & Bridge Injector API
- Pembaruan rilis v2.2.44

## V2.2.43 — Product Truth and Geometric Truth Database Contract & UI Integration (26/07/2026)
- Penambahan kolom product_truth dan geometric_truth di database product_extractions
- Injeksi Mandatory Truth Contract ke System Prompt Gemini AI Call 1
- Integrasi Web UI Form Editor di Menu Produk Database
- Pembaruan rilis v2.2.43

## V2.2.42 — Human-Readable Log Synthesis and Zero-Config ContentFlow Direct Ingest (26/07/2026)
- Sintesis bahasa log FFmpeg & TTS menjadi Bahasa Indonesia yang bersih dan ramah
- Zero-Config ContentFlow Internal Direct Sync tanpa syarat API Key
- Pembaruan rilis v2.2.42

## V2.2.41 — Targeted Product Truth Lock and Conflict Guard for Bridging Clips (26/07/2026)
- Mandat geometry_lock DO NOT HALLUCINATE pada system prompts
- Conflict Guard Sanitizer pada webhook client untuk menghapus halusinasi cardboard box
- Pembaruan rilis v2.2.41

## V2.2.40 — Safe Hybrid Resolution for resolveProductBase64 to auto-use latest studio photo on re-gen (26/07/2026)
- Mendahulukan foto studio terbaru dari Database Produk (product_extractions) saat re-gen T2I
- Menghilangkan kebutuhan membuat kampanye baru saat mengganti foto produk di database
- Pembaruan rilis v2.2.40

## V2.2.39 — Universal Studio Photo Mandate across Strategic, RE, and Bridge Injector regenerate-t2i routes (26/07/2026)
- Standardisasi resolveProductBase64 pada seluruh API regenerate-t2i di Strategic, RE, dan Bridge Injector
- Kunci Foto Studio Bersih (clean_photo_url) universal di seluruh tombol T2I Web UI
- Pembaruan rilis v2.2.39

## V2.2.38 — Fix Web UI Regenerate Start Frame routes to enforce resolveProductBase64 Studio Photo Mandate (26/07/2026)
- Integrasi resolveProductBase64 pada regenerate-t2i dan regenerate-start-frames API routes
- Kunci Foto Studio Bersih saat user klik Re-generate pada Web UI
- Pembaruan rilis v2.2.38

## V2.2.37 — Mandat Permanen Studio Photo untuk OPC Engine dan Content Planner Ingest (26/07/2026)
- Prioritas Foto Studio Bersih (clean_photo_url) pada resolveProductBase64
- Auto-lock Studio Photo pada ingest-planner route
- Skrip perbaikan otomatis repair-studio-photos-all.js
- Pembaruan rilis v2.2.37

## V2.2.36 — Fix null check in rescan-re-contentflow-hooks script (26/07/2026)
- Penambahan validasi objek non-null pada parser rescan-re-contentflow-hooks.js
- Pembaruan rilis v2.2.36

## V2.2.35 — Layer 1 Engine Fallback Ingestion for RE Campaign Hooks in ContentFlow (26/07/2026)
- Penerapan Multi-Tier Fallback Hook Parser pada contentflow-ingest.js dan strategic-campaign-engine.js
- Penambahan skrip rescan-re-contentflow-hooks.js untuk pembaruan Hook otomatis seluruh kampanye RE

## V2.2.34 — Populate re_campaign_items for imported RE Campaign 66b4d649-8045-4edf-b3e4-375428108797 (26/07/2026)
- Penambahan sinkronisasi 25 item kampanye RE ke tabel re_campaign_items pada Node 1 SQLite dan Node 3 PostgreSQL
- Perbaikan tampilan UI menu /re-campaigns dan detail kampanye RE

## V2.2.33 — Fix crypto import syntax in id-generator.js (26/07/2026)
- Koreksi sintaks import crypto dari default export nodejs crypto pada lib/id-generator.js
- Pembaruan eksekusi impor kampanye RE nutribake

## V2.2.32 — Fix Hook and Caption Extraction for RE Campaign ContentFlow Sync (26/07/2026)
- Peningkatan parser Hook dari narration klip pertama dan Caption dari tiktok_caption/ig_caption pada import-re-campaign-to-nutribake.js
- Pembaruan migrasi data nutribake ke ContentFlow

## V2.2.31 — Mandatory resolveProductBase64 Resolution for OPC T2I Start Frames (26/07/2026)
- Penyelarasan pemanggilan Base64 produk T2I Start Frame menggunakan resolveProductBase64 pada OPC & IFC Generator
- Penambahan skrip pemulihan Start Frame kampanye opc_260726_der820

## V2.2.30 — Update Source of Truth (SOT) Documents for 3-Layered Compliance Architecture (26/07/2026)
- Pembaruan dokumen SOT TikTok Compliance Gate dengan arsitektur 3 layer
- Pembaruan dokumen SOT Organic Pillar Campaign dengan arsitektur terkini
- Pembaruan changelog global rilis v2.2.30

## V2.2.29 — 3-Layered Compliance Architecture with Local Pre-Prompt Product Title Sanitizer (26/07/2026)
- Penyaringan lokal nama produk e-commerce mentah sebelum masuk prompt Gemini AI
- Mandat Negative Lexicon Blocker pada Call 1
- Penyesuaian Closed-Loop Auto-Rewrite untuk kebersihan naskah kampanye aktif

## V2.2.28 — Universal Base64 Data-URI Auto-Sanitizer for I2V Video Generation in Webhook Client (26/07/2026)
- Penetapan Base64 Data-URI auto-sanitizer pada generateVideo di lib/webhook-client.js
- Penyesuaian mode: start_image dan Data-URI Base64 pada Multiplier & Autopilot Workers

## V2.2.27 — Mandatory Base64 product image reference resolution across all video campaign engines and Tab 2 Caption UI fix (26/07/2026)
- Penerapan helper resolveProductBase64 untuk pengiriman Base64 reference_images di seluruh 7 engine kampanye
- Perbaikan ekstraksi caption universal pada Tab 2 UI detail kampanye

## V2.2.26 — Enforce hashtag and caption compliance filter in lib/prompts.js (26/07/2026)
- Penegakan filter compliance pada Hashtags dan Caption agar bebas kata detox
- Peningkatan mutu caption universal pada social_media_package

## V2.2.25 — Fix parseGeminiJSON import path from json-parser.js in lib/tiktok-compliance-service.js (26/07/2026)
- Perbaikan path import parseGeminiJSON dari json-parser.js
- Penyelesaian error (0, parseGeminiJSON) is not a function pada AI Compliance Audit

## V2.2.24 — Fix JSDoc header syntax in lib/prompts.js and release v2.2.24 (26/07/2026)
- Perbaikan sintaks JSDoc header di lib/prompts.js
- Penyelesaian ReferenceError sanitizeCustomInstruction pada OPC Generator

## V2.2.23 — Fix sanitizeCustomInstruction declaration and resume OPC generator (26/07/2026)
- Penetapan fungsi sanitizeCustomInstruction secara eksplisit di lib/prompts.js
- Pemberhentian error ReferenceError pada OPC Generator scheduler

## V2.2.22 — Closed-Loop Dual-Pass Compliance Engine, Auto-Rewrite & Auto T2I Dispatch (26/07/2026)
- Isolasi total product_description mentah dari prompt context dan penegakan Whitelist Benefit Mandate
- Closed-Loop Dual-Pass Compliance Engine dengan Auto-Rewrite Naskah Aman otomatis sebelum disimpan
- Sanitasi metadata custom_instruction dan pencegahan kebocoran label UI ke audio narasi
- Otomatisasi pemicuan T2I Start Frame ke Webhook G-Labs secara langsung

## V2.2.21 — Universal product_usp Truth Anchor, Full COMPLIANCE_GUIDE AI Auditor, Caption UI Unification & Custom Instruction Lock (26/07/2026)
- Penegakan product_usp sebagai Primary Product Truth Anchor di seluruh Prompt Builder kampanye
- Integrasi utuh COMPLIANCE_GUIDE.md dan AI Gemini pada tiktok-compliance-service.js
- Pembersihan log info Google Sheets dan penanganan alias verdict/risk_score
- Unifikasi UI Tab 2 menjadi 1 single Caption field di seluruh halaman detail kampanye video
- Autofill default customInstruction menjadi akhiran skrip/voiceover : produk ori ada di keranjang ya!

## V2.2.20 — Fix fuser exit code safety in Single-Pass deploy script (26/07/2026)
- Penambahan
- true pada fuser port kill

## V2.2.19 — Fix Port Kill Logic in Single-Pass Deploy Script (26/07/2026)
- Penggantian pkill dengan fuser -k 3000/tcp dan 4000/tcp agar tidak membunuh proses SSH aktif

## V2.2.18 — Bulletproof Single-Pass Deploy Script for Node 1 (26/07/2026)
- Penambahan penanganan toleransi pkill
- true pada skrip deploy-node1.js
- Sanitasi escape character string SSH remote execution

## V2.2.17 — Implement Single-Pass Node 1 Deployment Script & Update Agent SOP (26/07/2026)
- Penambahan skrip automasi scripts/deploy-node1.js dan npm script deploy:node1 untuk eksekusi deployment 1-Call SSH
- Optimasi waktu tunggu kompilasi 120s untuk spesifikasi prosesor Intel Core i3 + RAM 16GB pada Node 1
- Eliminasi total polling SSH loop berulang yang memicu prompt persetujuan UI

## V2.2.16 — Implement UNIVERSAL_ZERO_TESTIMONY_MANDATE Across All Prompt Builders (26/07/2026)
- Penambahan modul UNIVERSAL_ZERO_TESTIMONY_MANDATE pada lib/prompts.js untuk melarang total kata ganti orang pertama (aku/saya/gue/moms) dan klaim pengakuan pribadi fiktif
- Sanitasi contoh sampel transisi produk lama yang mengandung kata ganti aku/saya
- Penyuntikan mandat secara universal ke seluruh Prompt Builder (OPC, RE, Strategic, Multiplier, Content Planner)

## V2.2.15 — Sync 250 Product Extractions & Image Assets to Node 1 SQLite DB (26/07/2026)
- Penambahan skrip utilitas scripts/sync-products-to-node1.js untuk sinkronisasi katalog produk
- Penyatuan 250 data produk dan 294 berkas foto produk dari MacBook lokal ke Node 1 Gateway UI

## V2.2.14 — Implement shouldSyncGoogleSheets Smart Helper & Audit All Generator Logics (26/07/2026)
- Penambahan helper shouldSyncGoogleSheets pada lib/google-auth.js untuk mendeteksi pilihan penyimpanan Nextcloud vs GDrive
- Eliminasi hardcoded uploadSpreadsheet = true dan pembungkusan aman Google Sheets sync di OPC, RE, Strategic, Instant Factory, Recipe Labs, dan Content Planner
- Pemberesan import path .js pada tiktok-compliance-service

## V2.2.13 — Fix Log Sanitizer Masking Rules & Export auditScriptForTikTok (26/07/2026)
- Ekspor fungsi auditScriptForTikTok pada lib/tiktok-compliance-service.js untuk mencegah TypeError compliance checker
- Pembaruan aturan sanitasi log lib/log-sanitizer.js dengan masking URL Shopee/E-commerce dan pembersihan log teknis poller

## V2.2.12 — Fix ReferenceError: count is not defined in createDraftContentPlanner (26/07/2026)
- Restore deklarasi variabel count pada lib/content-planner-engine.js
- Draft Content Planner dapat disimpan dengan sukses

## V2.2.11 — Fix db is not defined error in createDraftContentPlanner (26/07/2026)
- Restore inisialisasi const db = getDb() dan plannerId pada lib/content-planner-engine.js
- Memastikan simpan draft Content Planner sukses tanpa error

## V2.2.10 — Fix ReferenceError: plannerCount is not defined in Content Planner modal (26/07/2026)
- Restore deklarasi state plannerCount pada app/content-planner/page.js
- Memastikan modal pembuatan Content Planner berjalan tanpa error runtime

## V2.2.9 — Implement Autofill Title Format (namaakun - YYYYMMDD - 2 Kata nama produk) in Content Planner (26/07/2026)
- Otomatisasi pengisian Judul Content Planner dengan format namaakun - YYYYMMDD - 2 Kata nama produk
- Tombol ✨ Auto-fill pada modal UI untuk meregenerasi judul otomatis 1-klik
- Fallback naming engine backend yang selaras apabila judul dikosongkan

## V2.2.8 — Add Target Demografi Audiens Preset Dropdown to Content Planner Modal (26/07/2026)
- Integrasi dropdown Target Demografi Audiens (Gen-Z, IRT, Profesional, Syari, Fitness, Custom) pada modal Content Planner
- Penyelarasan intonasi & gaya bahasa Hook 3-detik Gemini AI dengan preset demografi
- Otomatisasi pengisian target demografi saat memilih produk dari database

## V2.2.7 — Migrate 250 products & image assets from _maknagen to MAKNA Grid (26/07/2026)
- Sukses menyalin 250 produk beserta metadata lengkap dari database _maknagen ke MAKNA Grid
- Sinkronisasi seluruh berkas gambar foto produk ke public/uploads/products

## V2.2.6 — Mask G Labs Webhook API Key & Dynamic IP Test Connection (26/07/2026)
- Implementasi pengamanan masking password (••••••••xxxxxx) pada API Key G Labs Webhook
- Tombol Test Connection Webhook kini menguji Host IP & Port yang sedang diketik secara real-time

## V2.2.5 — Fix SQLite db.exec schema initialization syntax error for Webhook Client (26/07/2026)
- Fix sintaks db.exec pada lib/db.js yang menyebabkan getSetting terganggu
- Koneksi G Labs Webhook ke 100.117.59.92:8765 kini terverifikasi 🟢 Online (HTTP 200 OK)

## V2.2.4 — Redesign Toast Notification UI: Compact Glassmorphism & Copy Error Button (26/07/2026)
- Redesign Notifikasi Toast: Kompak, cantik, max-width 420px di pojok kanan bawah
- Notifikasi sukses tampil singkat 3.5s
- Notifikasi error tampil lebih lama (15s) dengan tombol Copy Error Message dan tombol Tutup ✕

## V2.2.3 — Enhance Pause & Enable button contrast in Gemini Pool Manager (26/07/2026)
- Peningkatan kontras visual tombol Pause (amber glow) dan Enable (green glow) pada Gemini API Pool Manager

## V2.2.2 — Fix ReferenceError drive_target_folder when saving MiniMax settings (26/07/2026)
- Fix destructuring error variable drive_target_folder pada POST /api/settings route
- Penyimpanan API Key MiniMax, Gemini, dan Facebook kini 100% lancar tanpa error

## V2.2.1 — Optimize Gemini API Key Pool Validation Speed with Parallel Execution (26/07/2026)
- Optimisasi pengujian keaktifan API Key dari sekuensial menjadi paralel via Promise.all
- Waktu pengujian Bulk Add 23 API Keys dipangkas drastis dari 45 detik menjadi ~1.5 detik

## V2.2.0 — Settings UI Refactoring & Google Drive Setup Simplification (26/07/2026)
- Refaktorisasi Halaman Settings dengan 3 Tab Kategori Utama (Engine & AI, Storage & Cloud, Otomasi & Integrasi)
- Fitur Collapsible Cards dengan tombol Buka/Tutup dan memori localStorage
- Penyederhanaan Google Drive Setup menjadi 1 Default Target Folder tunggal
- Penghapusan Card Content Flow API & Penggantian Nama Card G Labs Webhook

## V2.1.6 — Fix duplicate state declaration in Settings page (26/07/2026)
- Pembersihan duplikasi deklarasi state poolAddMode pada app/settings/page.js
- Kompilasi Next.js build 25/25 halaman static sukses 100%

## V2.1.5 — Gemini API Key Validation & Health Check Engine (26/07/2026)
- Implementasi Triple-Guard API Key Validation (Pre-Validation ping test, Audit Health Check All Keys, dan Runtime Failover Auto-Disable)
- Penambahan tombol 🔍 Audit & Test All Keys dan 🗑️ Clean Dead Keys pada Gemini API Pool Manager
- Badge indikator visual LIVE, COOLDOWN, dan DEAD/INVALID pada daftar API Key

## V2.1.4 — Fix JSX closing brace in Settings Bulk API Key Importer (26/07/2026)
- Perbaikan sintaksis penutupan kurung kurawal fungsi addPoolKey di app/settings/page.js
- Verifikasi ulang kompilasi Next.js build 25/25 halaman static sukses

## V2.1.3 — Bulk Multi-Line Gemini API Key Importer (26/07/2026)
- Implementasi fungsi addApiKeysBulk di lib/db.js dengan transaksi atomic SQLite
- Dukungan bulk_keys payload pada API route POST /api/keys
- Fitur UI Bulk Add pada Gemini API Pool Manager di Settings dengan penamaan alias otomatis AISKey_01, AISKey_02, dst.

## V2.1.2 — Humanized System Poller Log Engine (Sanitizer Layer) (26/07/2026)
- Implementasi lib/log-sanitizer.js untuk menyaring istilah teknis backend AI, TTS, FFmpeg, Cloud, dan DB menjadi bahasa Indonesia sederhana
- Integrasi sanitizer layer pada API GET /api/system-logs dengan opsi ?raw=true
- Perlindungan arsitektur internal backend pada seluruh widget terminal UI kampanye

## V2.1.1 — Update SOP AGENTS.md dengan Execution Task List Real-time Progress (26/07/2026)
- Penambahan aturan seksi wajib Execution Task List pada implementation_plan.md
- Penambahan aturan pembaruan real-time checkbox progress [x] saat eksekusi

## V2.1.0 — TikTok Safe Compliance Audit Default YES di Semua Campaign Video (26/07/2026)
- Set default enableVoAudit ke 1 (YES) pada form OPC, RE, SC, Multiplier Lab, Product Bridge Inject, dan Instant Factory
- Implementasi TikTok Safe compliance auditor dan report card switcher pada Multiplier Lab, Bridge Injector, dan Instant Factory
- Eksekusi migrasi database SQLite untuk mendukung kolom compliance audit di semua jenis kampanye video

## V2.0.20 — Konsolidasi & Standarisasi Knowledge Base (KB) (26/07/2026)
- Merger folder kb-seeds dan kb_2call menjadi 1 folder terpusat kb
- Merge TikTok Shop Medical Misinformation Policy ke COMPLIANCE_GUIDE.md Section 21
- Standarisasi 7 Core KB di seluruh prompt builder RE, OPC, SC, Multiplier Lab, Content Planner, dan Recipe Labs
- Pembersihan 6 file KB redundan dan folder backup kb_makna549

## V2.0.19 — Fix Leftover setTargetSpreadsheetId ReferenceError v2.0.19 (25/07/2026)
- Fix ReferenceError setTargetSpreadsheetId is not defined pada RE, OPC, dan Strategic Campaign
- Memulihkan aksesibilitas halaman RE Campaign 100%

## V2.0.18 — Fix Spreadsheet ReferenceError, Auto-Fill Standardized Campaign Name, & Product Bridging Auto-Fetch v2.0.18 (25/07/2026)
- Fix ReferenceError targetSpreadsheetId is not defined pada seluruh form
- Auto-fill nama kampanye format baku [ MODUL YYYYMMDD ] - namaakun -
- Auto-fetch foto produk & deklarasi Mandate 88 dari database saat Product Bridging

## V2.0.17 — Align Brand Account Dropdown Above Campaign Name v2.0.17 (25/07/2026)
- Penambahan dropdown Nama Akun di atas Nama Kampanye pada seluruh form pembuat video
- Integrasi Multiplier Lab, SC, RE, OPC, Import Planner, Instant, Bridge, Recipe, & Sheets

## V2.0.16 — Fix Syntax Error & Deployment v2.0.16 (25/07/2026)
- Fix syntax error pada app/strategic-campaigns/page.js
- Penyempurnaan Target Demografi & Universal Caption 100%

## V2.0.15 — Sentralisasi Prompt SC, Preset Tone Demografi & Universal Caption (25/07/2026)
- Sentralisasi prompt SC & TONE_DEMOGRAPHIC_INSTRUCTIONS di lib/prompts.js
- Injeksi aturan MANDATORY TRUTH & OBJECTIVE NARRATIVE MANDATE (bebas cerita fiktif 'aku')
- Target Demografi & Tone Bahasa pada seluruh menu pembuatan video
- Single Universal Social Caption pada Tab 2 Detail

## V2.0.14 — Penyempurnaan OPC, RE & Standarisasi Campaign ID Terpusat (25/07/2026)
- Standarisasi baku Campaign ID terpusat (opc_YYMMDD_6HEX, re_YYMMDD_6HEX, sc_YYMMDD_6HEX) pada lib/id-generator.js
- Penyederhanaan Social Media Package menjadi 1 Single Universal Caption pada lib/prompts.js
- Penyempurnaan RE: hapus field Spreadsheet ID, default Nextcloud /MAKNA_Assets, auto-fill Product Bridging dari pustaka
- Default FFmpeg SFX Vol = 0.0 & BGM Vol = 0.0 pada form OPC & RE

## V2.0.13 — Fix OPC & RE Campaign Scheduler Default Active Check (25/07/2026)
- Fix opc_campaigns_scheduler_active dan re_campaigns_scheduler_active check dari === true menjadi !== false di lib/campaign-scheduler.js
- Mengaktifkan pemrosesan otomatis kampanye OPC & RE berstatus running secara default

## V2.0.12 — Penambahan Field Custom Host IP Webhook G Labs pada Menu Setting (25/07/2026)
- Penambahan input Host/IP Address Webhook G Labs (default 100.117.59.92) pada menu Setting
- Penyelarasan indikator live status URL Webhook secara dinamis
- Dukungan konfigurasi IP kustom G-Labs v5.0.8+ pada lib/webhook-client.js

## V2.0.11 — Fix DB Ingestion Schema Error pada Content Planner Ingest Route (25/07/2026)
- Fix pillar_campaign_items column custom_hook error dengan mengganti query raw ke createPillarCampaignItem terpusat

## V2.0.10 — Fix ReferenceError targetSpreadsheetId pada Modal Impor Planner & New Campaign OPC (25/07/2026)
- Fix ReferenceError targetSpreadsheetId is not defined pada ImportPlannerModal.js dan page.js
- Pengesahan fallback backend nextcloud_parent_folder ke /MAKNA_Assets

## V2.0.9 — Penyempurnaan & Harmonisasi UI OPC & Modal Impor V2.0 (25/07/2026)
- Penambahan dropdown Nama Akun dan auto-fill [OPC YYYYMMDD] - namaakun - pada Form New Campaign OPC
- Penghapusan field Target Spreadsheet ID dan penyesuaian default Nextcloud /MAKNA_Assets
- Penyelarasan opsi Visual Style modal impor 100% mengacu pada page.js (Cinematic, UGC, Macrophotography)

## V2.0.8 — Standarisasi Baku Penamaan Folder & File Cloud Nextcloud & Google Drive V2.0 (25/07/2026)
- Penambahan utilitas terpusat lib/cloud-naming-helper.js untuk pembentukan path folder dan nama file cloud baku (_final.mp4, _vo_final.mp3, _thumb.jpg, _c01)
- Pengujian modul scripts/test-cloud-naming.js
- Integrasi ke sync helpers Nextcloud dan Google Drive

## V2.0.7 — Standarisasi Baku Campaign ID & Video ID MAKNA Grid V2.0 (25/07/2026)
- Penambahan utilitas terpusat lib/id-generator.js untuk pembentukan Campaign ID dan Video ID baku
- Skrip sanitasi scripts/sanitize-and-standardize-ids.js untuk merapikan 142 baris data video_id lama di PostgreSQL Node 3 & SQLite
- Integrasi generateVideoId pada scanning contentflow-ingest.js

## V2.0.6 — Fix Next.js start bin path di deploy-cluster.js & Node 1 server restart (25/07/2026)
- Fix jalur eksekusi binary next start pada node_modules/.bin/next
- Verifikasi konektivitas HTTP 200 OK pada 100.65.62.63:3000

## V2.0.5 — Fix PostgreSQL SQL count query & Ingest Kampanye RE nutribake (25/07/2026)
- Fix PostgreSQL query countSql pada API /api/content-flow dan /api/v2/content-flow
- Verifikasi 25 item video nutribake ter-ingest sempurna

## V2.0.4 — Skrip Impor Kampanye RE 66b4d649 ke Akun Nutribake & ContentFlow (25/07/2026)
- Penambahan skrip scripts/import-re-campaign-to-nutribake.js untuk migrasi 25 item RE campaign
- Ingest otomatis 25 item video ke ContentFlow dengan account_name=nutribake dan unique video_id (nutribake_re_66b4d649_xxx)

## V2.0.3 — Fix Save Pencil Edit & Reaktifitas Tombol Modal + Panel Accordion DATA PRODUK & LINK (25/07/2026)
- Fix Next.js 16 params Promise pada API PATCH /api/content-flow/[id] agar simpan data ke PostgreSQL Node 3 & SQLite berhasil 100%
- Reaktifitas realtime state activeItem dan items array agar tombol atas modal (Copy Affiliate, Buka Link Produk) seketika aktif begitu data disimpan
- Pembaruan header teks menjadi DATA PRODUK & LINK disertai panel Expand/Collapse (Accordion UI)

## V2.0.2 — Fitur Inline Pencil Edit (✏️) untuk Data Produk di Modal Detail ContentFlow (25/07/2026)
- Penggantian form input statis produk menjadi tampilan clean metadata + Inline Pencil Editor (✏️)
- Simpan cepat data produk (Nama Produk, Link Produk, Link Affiliate) secara realtime ke PostgreSQL Node 3
- Proteksi hak akses (RBAC Permissions) tetap aktif pada masing-masing field inline editor

## V2.0.1 — Redesign Dashboard UI Proporsional & Responsive Glassmorphism (25/07/2026)
- Penyempurnaan layout Dashboard menjadi responsif 100% tanpa terpotong di kolom kanan
- Pembaruan visual Glassmorphism untuk Executive Metric Cards & Quick Action Launchpad
- Integrasi realtime statistik PostgreSQL Node 3 pada widget Konten Terbaru & Platform Progress

## V2.0.0 — Decoupled Architecture V2.0 & PostgreSQL Enterprise Database (25/07/2026)
- Pemasangan & migrasi data ke PostgreSQL 18.4 Enterprise Database Tier di Node 3 (100.78.186.123:5432)
- Pemisahan arsitektur ke Headless Backend API Engine V2.0 (apps/api/server.js) pada Port 4000
- Penyatuan Frontend UI dengan PostgreSQL Node 3 & Standalone Headless API Engine
- Penggantian arsitektur SQLite monolithic menjadi Enterprise Decoupled Multi-Node Cluster V2.0

## V1.1.59 — Integrasi Headless Backend API Engine V2.0 & Dual-Process Deployment (25/07/2026)
- Pembuatan standalone Headless Backend API Engine di apps/api/server.js (Port 4000)
- Integrasi REST API Endpoints V2.0 dengan PostgreSQL Node 3
- Pembaruan scripts/deploy-cluster.js untuk dual-process deployment di Node 1 (Frontend Port 3000 & API Engine Port 4000)

## V1.1.58 — Pemasangan PostgreSQL 18.4 Server di Node 3 & Script Migrasi Data Otomatis (25/07/2026)
- Pemasangan & konfigurasi PostgreSQL Server di Node 3 (100.78.186.123:5432)
- Penambahan script automasi migrasi scripts/migrate-sqlite-to-postgres.js (52 tabel, 100% data terintegrasi)
- Penambahan module connection pool lib/db-pg.js untuk query PostgreSQL dari Node 1

## V1.1.57 — Perbaikan Sinkronisasi & Visualisasi Data Produk ContentFlow (25/07/2026)
- Pencegahan overwrite data produk pengguna oleh COALESCE pada upsertContentFlowItem di lib/db.js
- Penambahan tombol visual 🔗 Link Produk dan 🛒 Affiliate Link langsung di permukaan Card ContentFlow Hub
- Pembaruan real-time activeItem pada detail modal tanpa perlu menutup modal

## V1.1.56 — Fix TypeError item.id.slice pada ContentFlow Sync (25/07/2026)
- Penanganan konversi String(item.id) sebelum pemanggilan .slice() pada lib/contentflow-ingest.js

## V1.1.55 — Integrasi Access Permissions & Edit Data Produk ContentFlow Hub (25/07/2026)
- Penambahan izin edit_link_product, edit_link_affiliate, dan edit_nama_product pada RBAC Access Permissions
- Pembaruan nama seksi Matriks Izin Menu menjadi Access Permission pada halaman User Management
- Integrasi form edit Nama Produk, Link Produk, dan Link Affiliate berbasis izin akses pada ContentFlow Hub

## V1.1.54 — Fix Syntax Error JSX Card ContentFlow Hub (25/07/2026)
- Perbaikan penutupan tag <a> pada IIFE tombol asset Card ContentFlow Hub

## V1.1.53 — Penyesuaian Tombol Nextcloud & Filter Status Error Kampanye RE eef644d9 (25/07/2026)
- Penyaringan item berstatus Failed/Error pada kampanye RE eef644d9 di ContentFlow Hub
- Penataan ulang URL Nextcloud dan tombol visual sky blue pada card ContentFlow

## V1.1.52 — Otomasi Git Tag & Sinkronisasi Release Script SOP (25/07/2026)
- Penambahan pemrosesan otomatis git tag dan git push --tags pada scripts/release.js
- Sinkronisasi status repositori ke remote GitHub https://github.com/sabeq83/makna-grid.git

## V1.1.51 — Ekstraksi Hook dari VO Klip 1 dan Caption dari IG Caption untuk Konten RE (25/07/2026)
- Penetapan Hook Konten RE dari Teks Voice-Over Klip 1 (VO Klip 1)
- Penetapan Box Caption Konten RE dari Teks  Hasil Analisis RE
- Pembaruan Data 24 Item Konten RE @siasatsehat di ContentFlow Hub

## V1.1.50 — Populasi Atribut Brand siasatsehat & Format Video ID RE-SS-001 s/d RE-SS-024 (25/07/2026)
- Penetapan Atribut Profil Brand  pada Kampanye RE eef644d9-d74c-4a5a-834f-38c230fd9b21
- Populasi Otomatis Format : RE-SS-001 s/d RE-SS-024 untuk 24 Item Konten RE di ContentFlow Hub
- Penambahan Theme Warna Brand  (Emerald/Teal Glow) dan Penetapan Hak Akses RBAC User

## V1.1.49 — Migrasi & Impor 100% Kampanye RE Legacy Node 1 eef644d9-d74c-4a5a-834f-38c230fd9b21 (25/07/2026)
- Penyalinan & Impor Otomatis Kampanye RE Legacy eef644d9-d74c-4a5a-834f-38c230fd9b21 dari Node 1 (100.65.62.63:3003)
- Pengunduhan 54 File Start Frame PNG & 54 File Voice-Over MP3 ke Repositori Lokal
- Ingest Database SQLite MAKNA Grid: 24/24 Item Kampanye RE & Entri ContentFlow Hub Ready

## V1.1.48 — Urutan Tombol Quick Action Launchpad Dashboard (25/07/2026)
- Penataan Ulang Urutan Tombol Quick Action Launchpad: 1. Content Flow, 2. Buat Content Plan, 3. Buat Kampanye RE, 4. Buat Kampanye OPC

## V1.1.47 — Redesain Dashboard Utama Menjadi Command Center Simpel & Realtime Stats (25/07/2026)
- Penyederhanaan Dashboard Utama ke Judul  dengan 4 Kartu Metric Real-time
- Quick Action Launchpad Akses 1-Klik ke Kampanye OPC, Import Sheet, ContentFlow Hub & Recipe Labs
- Integrasi List 5 Konten Siap Publish Terbaru & Bar Progress Publikasi Platform TikTok, FB, IG

## V1.1.46 — PemberSIhan Hint Admin & Penambahan Eye Toggle Password Halaman Login (25/07/2026)
- Pembersihan Hint Teks Default Admin pada Halaman Login Portal
- Penambahan Icon Eye/EyeOff Toggle untuk Melihat atau Menyembunyikan Karakter Password

## V1.1.45 — Header Akun Brand Kartu ContentFlow Hub dengan Warna Dinamis Per Brand (25/07/2026)
- Penataan Ulang Header Kartu Feed: Badge Akun Brand Ditaruh di Paling Atas Paling Pertama Sebelum Judul Hook
- Sistem Pewarnaan Dinamis Brand Badge:  (Biru),  (Merah), dan Fallback Brand Lain (Hijau Zamrud Sleek)

## V1.1.44 — Implementasi RBAC Brand Scope & Seeding 50 Data Dummy dummybrand01 dan dummybrand02 (25/07/2026)
- Penyedia 50 Data Dummy untuk  (Niche Beauty & Skincare) dan 50 Data Dummy untuk  (Niche Healthy Food & Kitchen)
- Integrasi Penyaringan RBAC Hak Akses Brand () pada API  dan
- Pembatasan Otomatis Tampilan Feed dan Dropdown Akun Brand Sesuai Hak Akses User

## V1.1.43 — Optimasi Tombol Cloud Asset & Regenerasi Sebaran Dummy Data ContentFlow (25/07/2026)
- Penyederhanaan Tombol Akses Asset di Bawah Video Thumbnail Menjadi 1 Tombol Prioritas (Tampil Google Drive atau Nextcloud sesuai ketersediaan)
- Regenerasi 52 Data Dummy dummybrand dengan Distribusi Tersebar di Google Drive (45%), Nextcloud (45%), dan Kosong (10%)

## V1.1.42 — Perbaikan Warna Icon Kalender Input Tanggal Modal ContentFlow Hub (25/07/2026)
- Penyetelan  Pada Seluruh Element Input Tanggal (Publish Date) Modal Detail & Status Konten
- Icon Picker Kalender Native Tampil Putih Terang Jelas (Pure White) di Mode Gelap UI MAKNA Grid

## V1.1.41 — Penyederhanaan Filter Panel & Pembersihan Pipeline Status ContentFlow Hub (25/07/2026)
- Hapus Filter Pipeline Status (Karena Seluruh Konten Terindeks Berstatus Completed/Siap Publish)
- Reorganisasi Filter Panel Menjadi 2 Baris 4-Kolom Simetris dengan Tombol Reset Filter Instan

## V1.1.40 — Redesain Layout 1-Kolom Vertikal Terpusat ContentFlow Hub (25/07/2026)
- Perombakan Layout Feed Menjadi 1 Kolom Vertikal Terpusat (1050px Centered Container) Setara OPC / RE
- Kartu Konten Horizontal Wide 3-Seksi: Thumbnail Box, Metadata & Monospace Caption, Stack Status Platform
- Dipertahankan 100% Seluruh Menu Filter Multi-Level & Universal Search Bar

## V1.1.39 — Indikator Visual Status Copied! pada Tombol Salin ContentFlow (25/07/2026)
- Ubah Teks & Warna Tombol Secara Sementara Menjadi ✓ Copied! Saat Pengguna Mengklik Copy Caption atau Copy Affiliate Link

## V1.1.38 — Penyempurnaan Layout Modal Detail & Status Publikasi ContentFlow Hub (25/07/2026)
- Redesain Modal Presisi Tangkapan Layar: Header Video ID Badge & Hook
- 4 Tombol Aksi Cepat: Copy Caption, Copy Affiliate, Buka Produk, Download Asset
- Penolong Instan Hari Ini untuk Publish Date TikTok, Facebook, dan Instagram

## V1.1.37 — Relokasi & Perbaikan Aksesibilitas Menu ContentFlow Hub (25/07/2026)
- Pindahkan Menu ContentFlow Hub ke Puncak Seksi WORKFLOW Sidebar
- Perbaikan Logika Hak Akses Menu Agar Selalu Bisa Diklik Seluruh User

## V1.1.36 — Fitur ContentFlow Publishing Tracker Hub (25/07/2026)
- Integrasi Halaman & API /content-flow untuk Melacak Status Tayang
- Mockup Card Presisi Mengacu Desain ContentFlow v2
- Support Auto Sync Retroaktif Seluruh Aset Kampanye Database

## V1.1.35 — Perbaikan Menu OPC: Save as Draft & Penyelarasan Tombol Modal (25/07/2026)
- Tambah tombol Save as Draft pada modal import Content Planner ke OPC
- Penyelarasan warna & hirarki 3 tombol modal (Batal, Save as Draft, Ingest & Launch)
- Perbaikan warna tombol Batal pada form pembuatan kampanye OPC manual non-impor

## V1.1.34 — Refined Dimmed Cyan & Emerald UI Theme (25/07/2026)
- Pembaruan sistem warna UI ke Refined Dimmed Cyan & Mint Emerald
- Pembaruan styling tombol, sidebar active state, dan form inputs

## V1.1.33 — Styling Brand Sidebar MAKNA GRID (25/07/2026)
- Tulisan MAKNA GRID berwarna putih font besar sejajar logo
- Subtitle Decoupled Multi-Node Cluster berwarna putih font kecil di bawah logo

## V1.1.32 — Logo Konsep 2 & Favicon MAKNA Grid (25/07/2026)
- Integrasi favicon SVG Neural Monogram Grid M
- Update logo MAKNA Grid pada Halaman Login dan Sidebar Menu

## V1.1.31 — Copy 100% VSO Engine dari Mass OPC ke ImportPlannerModal (24/07/2026)
- VSO Engine di ImportPlannerModal 100% identik dengan Mass OPC (app/pillar-campaigns/page.js)
- Termasuk 3D Mascot Universes, Wardrobe optgroups dinamis, & Custom Text Inputs
- Verifikasi build & deployment ke Node 1

## V1.1.30 — Penyelarasan 100% Modal Ingest OPC dengan Strategic Campaign (24/07/2026)
- Face Visibility (4 opsi SC) & Visual Mode (2 opsi SC) selaras SC
- Input number bebas untuk Jumlah Klip (N) dan Mulai Bridging Klip Ke
- Autofetch Foto Studio Produk dari Content Planner
- Custom Instruction & VSO Engine lengkap dari SC

## V1.1.29 — Revisi Modal Ingest OPC & Veo Omni Flash (24/07/2026)
- Auto-Detect Mode Narasi dari Content Planner
- Model Veo Omni Flash & Opsi Durasi 4s/6s/8s/10s
- Penyederhanaan UI Ingest OPC selaras Mass OPC

## V1.1.28 — Integrasi Content Planner ke Menu OPC (24/07/2026)
- Fitur Ingest Content Planner ke Organic Pillar (OPC)
- Modal UI Ingest berstruktur 4 Accordion SC dengan kontrol footer di bawah
- API endpoint /api/v2/pillar-campaigns/ingest-planner

## V1.1.27 — Migrate G-Labs Webhook Connection to Direct Tailscale IP (100.117.59.92:8765) (24/07/2026)
- Membuka port 8765 di Windows Firewall Node 2 dan mengarahkan seluruh komunikasi G-Labs Webhook secara langsung ke IP Tailscale 100.117.59.92:8765

## V1.1.26 — Upgrade Default Gemini Model Engine to gemini-3.5-flash (24/07/2026)
- Memperbarui seluruh pemanggilan model Gemini AI ke gemini-3.5-flash dengan fallback ke gemini-flash-latest

## V1.1.25 — Fix Permanent Background Service Persistence on Node 1 Gateway (24/07/2026)
- Memperbaiki penanganan proses latar belakang Next.js di Node 1 agar tetap berjalan permanen tanpa terputus koneksi SSH

## V1.1.24 — Integrate SSH Port Forwarding Tunnel for G-Labs Webhook Access across Cluster (24/07/2026)
- Menghubungkan 127.0.0.1:8765 pada Node 1 Gateway langsung ke G-Labs Webhook Node 2 via SSH Tunneling otomatis

## V1.1.23 — Fix Strategic Campaign Call 1 Execution and Webhook Routing (24/07/2026)
- Memisahkan T2I Start Frame dari Call 1 agar Gemini Ideation selesai instan dalam 3-5 detik
- Mengarahkan Webhook Client ke Node 2 secara otomatis pada Node 1 Gateway

## V1.1.22 — Fix Strategic Campaign Semi-Otomatis Background Execution on Gateway (24/07/2026)
- Memperbaiki eksekusi otomatis AI Single-Pass Engine pada Node 1 Gateway saat tombol Run Semi-Otomatis diaktifkan

## V1.1.21 — Remove Google Spreadsheet ID from Strategic Campaign Modal (24/07/2026)
- Menghapus input Google Spreadsheet ID pada modal pembuatan dan import Strategic Campaign

## V1.1.20 — Inherit Brand Profile ID from Content Planner to Strategic Campaign (24/07/2026)
- Menjamin brand_profile_id dan account_name dari Content Planner diwariskan 100% secara otomatis ke Strategic Campaign saat import

## V1.1.19 — Revisi Modal Generator Content Planner (24/07/2026)
- Menghapus input Nama Akun dan Sheet ID
- Menambahkan dropdown Brand Profile tepat di atas Judul Planner

## V1.1.18 — Strict Sidebar Menu Isolation & Dynamic Section Filtering (24/07/2026)
- Mengisolasi pemetaan rute sidebar secara ketat per menu key
- Menyembunyikan judul seksi (WORKFLOW, TOOLS, SYSTEM) jika seluruh menunya ditutup untuk user biasa

## V1.1.17 — Fix Network Host Binding 0.0.0.0 for Node 1 Gateway (24/07/2026)
- Mengonfigurasi Next.js production server agar melakukan binding ke HOSTNAME=0.0.0.0 agar dapat diakses dari IP jaringan 100.65.62.63

## V1.1.16 — Fix Next.js 16 Dynamic Route Params & Deployment Error Handling (24/07/2026)
- Menangani Next.js 16 dynamic route params Promise pada API reset-password dan merapikan penanganan error npm run build pada deploy script

## V1.1.15 — Fix Webpack Dynamic Require PDF Parse (24/07/2026)
- Menggunakan eval require agar Next.js Webpack build berjalan 100% mulus tanpa error paket opsional pdf-parse

## V1.1.14 — Fix Webpack PDF Parse Resolution in Brand Extract API (24/07/2026)
- Gunakan require safe resolution untuk modul pdf-parse opsional agar npm run build berjalan 100% mulus di seluruh Node

## V1.1.13 — Fix Next.js 16 Dynamic Route Params Resolution for Reset Password (24/07/2026)
- Menambahkan await Promise.resolve(params) pada route [userId] dan [userId]/reset-password untuk resolusi userId yang presisi

## V1.1.12 — Otomatisasi Production Build Node 1 UI Gateway (24/07/2026)
- Mengonfigurasi Node 1 UI Gateway agar otomatis memproses npm run build dan npm start (242ms ultra-fast production mode)

## V1.1.11 — Fix Hard Page Reload On Login Cookie Set (24/07/2026)
- Menggunakan window.location.href = '/' pasca login sukses agar cookie sesi dimuat penuh oleh browser

## V1.1.10 — Strict Auth Middleware Redirect to /login (24/07/2026)
- Menambahkan middleware.js untuk mengalihkan secara ketat pengguna unauthenticated ke /login
- Menghapus dev fallback pada lib/auth.js

## V1.1.9 — Gunakan Webpack Dev Mode untuk Stabilitas Server (24/07/2026)
- Menambahkan flag --webpack pada script dev agar Next.js dev server berjalan stabil pada seluruh Node

## V1.1.8 — Skrip Otomatisasi Deploy 3-Node Cluster (24/07/2026)
- Menambahkan skrip node scripts/deploy-cluster.js dan command npm run deploy:cluster untuk deployment otomatis ke Node 1, Node 2, dan Node 3

## V1.1.7 — Fix Password Modal Auto Close & Error Notification (24/07/2026)
- Menambahkan fungsi closePasswordModal() agar modal otomatis menutup dan mereset state saat sukses
- Menampilkan pesan kesalahan langsung di dalam modal jika gagal

## V1.1.6 — Fix Auth Fallback & Password Reset Hash Matching (24/07/2026)
- Memperbaiki fallback auth saat unauthenticated pada environment lokal
- Menambahkan auto trimming dan case-insensitive username matching

## V1.1.5 — Fitur Modal Khusus Ubah Password User (24/07/2026)
- Menambahkan tombol dan modal khusus 🔑 Ubah Password pada halaman User Management
- Membuat API endpoint /api/admin/users/[userId]/reset-password

## V1.1.4 — Fix Layout Margin & Alignment User Management Page (24/07/2026)
- Menggunakan class page-container standar MAKNA Grid agar tata letak halaman User Management rapi dan simetris di tengah

## V1.1.3 — Fix Layout Sidebar di User Management Page (24/07/2026)
- Menambahkan <Sidebar /> dan <div className='app-container'> pada halaman User Management /settings/users

## V1.1.2 — Fix Port 3005 Default Script (24/07/2026)
- Mengubah script npm run dev di package.json agar langsung menggunakan flag -p 3005 secara otomatis

## V1.1.1 — Konfigurasi Port Pengujian 3005 (24/07/2026)
- Mengubah default PORT di .env.local menjadi 3005 agar tidak bentrok dengan maknagen (Port 3000)
- Menambahkan script npm run dev:port
- Memperbarui SOP Pengujian Lokal di sot/global/SOP_MENJALANKAN_MAKNA_GRID.md

## V1.1.0 — Implementasi Multi-User, RBAC, dan Data Isolation (24/07/2026)
- Implementasi Database Schema Multi-User (users, sessions, user_menu_permissions, user_brands)
- Autentikasi Session Cookie HTTP-Only & Login Portal
- Halaman UI Admin User Management & Menu Privileges
- Multi-Brand Assignment Scoping & Menu Access Guard

## V1.0.1 — SOP Panduan Menjalankan MAKNA Grid (24/07/2026)
- Menambahkan SOP Panduan Menjalankan MAKNA Grid 3-Node Cluster di sot/global/SOP_MENJALANKAN_MAKNA_GRID.md

## [v1.0.0] — Initial Release: MAKNA Grid Distributed 3-Node Architecture (24/07/2026)
- **Node Role Isolation**: Implemented `lib/node-config.js` to decouple Node 1 UI Gateway (`100.65.62.63`), Node 2 Worker GPU (`100.117.59.92`), and Node 3 Central DB & Media Vault (`100.78.186.123`).
- **Central DB & Vault Adapters**: Added `lib/db-adapter.js` and `lib/storage-vault.js` targeting Central DB and ContentFlow API (`http://100.78.186.123:3001/api/v1/content/ingest`).
- **Role-Aware Queue Scheduler**: Queue worker polling automatically disabled on Gateway Node 1 and active on Compute Worker Node 2.
- **Cluster Health Verification Tool**: Created `scripts/test-cluster-health.js` for real-time multi-node cluster verification.

## V10.20.138 — Auto Reset Video Clips on Start Frame Regenerate and Align OPC Micro-Motion I2V Prompts (24/07/2026)
- Otomatisasi reset state video klip saat Start Frame T2I di-regenerasi
- Penyelarasan penuh Prompt Builder I2V dan filter sanitasi sanitizeI2vPrompt OPC
- Memastikan kesesuaian visual 100% antara Start Frame dan Video Klip

## V10.20.137 — Align Strategic Campaign FFmpeg Processor with OPC Standard (24/07/2026)
- Mengadopsi segmental muxing dan smart sync per adegan berbasis fluent-ffmpeg
- Menghilangkan error No input specified pada zsh shell
- Menyinkronkan upload vault aset lengkap dan poller log real-time

## V10.20.136 — Add Sync to Content Flow Button in Strategic Campaign Tab 4 with Single-Line Captions (24/07/2026)
- Added POST /api/v2/strategic-campaigns/items/[itemId]/sync-contentflow route handler
- Sanitized captions into single-line format before sending to ContentFlow API
- Shortened cloud sync button label to Sync Assets to Cloud
- Added green gradient Sync ke Content Flow button in Tab 4 Asset Vault

## V10.20.135 — Update Default ContentFlow Ingestion Endpoint URL to Tailscale IP (24/07/2026)
- Updated default ContentFlow URL to http://100.78.186.123:3001/api/v1/content/ingest in lib/contentflow-client.js
- Updated fallback URL in app/api/settings/route.js and app/settings/page.js
- Updated default setting record in local SQLite database

## V10.20.134 — Reposition Storyboard Call 1 and Start Frame T2I Buttons to Center with Dynamic Re-Generate Text (24/07/2026)
- Moved Call 1 Storyboard button to center of Workspace header card with dynamic Re-Generasi label
- Moved Start Frame T2I button to center of Start Frame Gallery header card with dynamic Re-Generate label
- Updated header card layouts to 3-column grid structure

## V10.20.133 — Fix Strategic Campaign Tab 4 and Tab 5 JSX Structure and Variable Scope (24/07/2026)
- Fixed ReferenceError by cleanly isolating Tab 4 Asset Vault and Tab 5 System Log JSX
- Corrected scene table columns in Tab 4
- Restored full rendering for Tab 5 technical audit, G-Labs task queue, and live log console

## V10.20.132 — Align Strategic Campaign Tab 5 System Log with OPC Standard (24/07/2026)
- Added pipeline technical audit table to Strategic Campaign Tab 5
- Added G-Labs video task queue table per scene to Tab 5
- Integrated live system log console streamer filtering for item ID

## V10.20.131 — Align Strategic Campaign Tab 3 Asset Vault with OPC Standard (24/07/2026)
- Created POST /api/v2/strategic-campaigns/items/[itemId]/sync-assets endpoint
- Wired Sync ALL Assets button and added Cloud Folder link in Strategic Campaign workbench
- Fixed scene asset status checking for local_clip_path and voice_over_audio_path

## V10.20.130 — Align Strategic Campaign G-Labs I2V Generation with OPC Standard (24/07/2026)
- Pass startFrameBase64 as single reference image for Strategic I2V generation
- Prioritize i2v_prompt over t2i_prompt in G-Labs video request
- Enforce image_to_video mode with Start Frame validation

## V10.20.129 — Fix ESM Import Extensions in Helper Modules (23/07/2026)
- Add explicit .js extensions to relative imports in minimax-tts, drive-uploader, drive-sync-helper, nextcloud-sync-helper, and video-downloader

## V10.20.128 — Fix Strategic FFmpeg Audio Voiceover Muxing (23/07/2026)
- Fix processStrategicFfmpeg to gather and concatenate scene TTS voiceover files
- Fix processVideoMuxing fallback for null or missing audio paths

## V10.20.127 — Fix Strategic Campaign Approve and Proceed Workflow (23/07/2026)
- Fix missing approve endpoint for Strategic Campaign items
- Connect Approve & Proceed button to backend endpoint
- Update row 2 status to production_processing

## V10.20.126 — Harmonize SC Scheduler Queue Progression (23/07/2026)
- Menyelaraskan syarat antrean Fase 1 Skeduler SC dengan Skeduler OPC
- Mengoptimalkan performa tick loop skeduler SC dengan menghapus query scene redundan

## V10.20.125 — Fix Content Flow Ingestion Pipeline Status Alignment (23/07/2026)
- Menyelaraskan status pipeline_status ke In Production sesuai spesifikasi KB Content Flow Dashboard feed

## V10.20.124 — Fix Settings Page ReferenceError (23/07/2026)
- Menambahkan deklarasi state editingContentflow pada halaman Settings

## V10.20.123 — Strategic Campaign Detail Page UI Improvement (23/07/2026)
- Menghilangkan pembukaan otomatis baris 1 saat halaman detail Strategic Campaign dibuka

## V10.20.122 — Content Flow Direct Ingestion API Integration (23/07/2026)
- Integrasi Content Flow Direct Ingestion API pada Content Planner & Strategic Campaign
- Status awal Pending Production pada Content Planner & Completed pada Strategic Campaign
- Konfigurasi terpusat API Key dan Base URL di Halaman Settings

## V10.20.121 — Strategic Product Placement Isolation Mandate & Pre-Bridging Sanitizer (23/07/2026)
- Injeksi instruksi ketat STRATEGIC PRODUCT PLACEMENT ISOLATION MANDATE pada Call 1
- Penyekatan 100% naskah VO, teks layar, dan prompt visual sebelum klip bridging
- Penambahan auto-sanitizer pasca-Call 1 (sanitizeProductLeaksBeforeBridging) sebagai double guard

## V10.20.121 — Enforce Strategic Product Placement Isolation Mandate & Pre-Bridging Sanitizer (23/07/2026)
- Injeksi instruksi ketat STRATEGIC PRODUCT PLACEMENT ISOLATION MANDATE pada prompt Call 1 (lib/strategic-campaign-engine.js)
- Penyekatan 100% naskah VO, teks layar, dan prompt visual pada klip sebelum bridging (Klip 1 s/d bridgeAt - 1) agar hanya mengeksekusi Context, VFO & Hook Content Planner tanpa memuat nama produk/merek
- Penambahan fungsi auto-sanitizer pasca-Call 1 (sanitizeProductLeaksBeforeBridging) sebagai perlindungan ganda (double guard)

## V10.20.120 — Strategic Campaign Account Name, Video ID & Account TAB Sheets Auto-Sync (23/07/2026)
- Penarikan & penguncian data Nama Akun, Google Sheet ID, dan Video ID dari Content Planner
- Penulisan otomatis ke TAB Nama Akun Google Sheet berdasarkan match Video ID
- Penulisan 5 kolom otomatis: URL Asset, Caption Single Line, Pipeline Status, Status, dan Production Date YYYYMMDD

## V10.20.120 — Strategic Campaign Account Name, Video ID & Account TAB Sheets Auto-Sync (23/07/2026)
- Penarikan & penguncian data Nama Akun, Google Sheet ID, dan Video ID saat mengimpor dari Content Planner
- Tampilan field terperinci dengan badge 🔒 Locked pada UI form pembuatan Strategic Campaign
- Penulisan otomatis hasil produksi video ke TAB Nama Akun Google Sheet berdasarkan match Video ID
- Penulisan 5 kolom otomatis: URL Asset, Caption (Single Line), Pipeline Status (Completed), Status (Produced), dan Production Date (YYYYMMDD)

## V10.20.119 — Strategic Campaign Single-Pass Engine SOT & AGENTS Rule Alignment (23/07/2026)
- Memperbarui SOT STRATEGIC_PILLAR_CAMPAIGN.md ke Single-Pass Engine
- Menambahkan aturan Single-Pass Engine di AGENTS.md
- Menambahkan annotation @deprecated pada executeCall2PublishingEngine

## V10.20.119 — Strategic Campaign Single-Pass Engine Architecture SOT & AGENTS Rule Alignment (23/07/2026)
- Memperbarui dokumen SOT STRATEGIC_PILLAR_CAMPAIGN.md untuk menyelaraskan arsitektur Single-Pass 1-Call Engine
- Menambahkan aturan proyek pada AGENTS.md mengenai Single-Pass Engine (1-Call) dan deprecation Call 2 terpisah
- Menandai annotation @deprecated pada fungsi executeCall2PublishingEngine di lib/strategic-campaign-engine.js

## V10.20.118 — Fix Content Planner Google Sheets Sync & Add Manual Sync Trigger (23/07/2026)
- Memperbaiki resolusi impor ESM db.js pada sheets-autopilot-worker untuk sinkronisasi Google Sheet
- Menambahkan endpoint API POST /api/content-planner/[id]/sync-sheets
- Menambahkan tombol manual 📊 Sync ke Google Sheet pada kartu dashboard dan workbench detail planner

## V10.20.117 — Fix Content Planner Auto-Pull Product URL from Database (23/07/2026)
- Penarikan otomatis URL Produk dari database produk saat produk dipilih pada form modal Content Planner
- Penyorotan kolom URL Affiliate agar pengguna tinggal memasukkan link affiliate kampanye

## V10.20.116 — Fix Content Planner Card JSX Syntax Error (23/07/2026)
- Memperbaiki tag JSX yang belum tertutup pada komponen kartu Content Planner di app/content-planner/page.js
- Memastikan build dan kompilasi Next.js 100% bersih tanpa error

## V10.20.115 — Content Planner Account Name, Video ID & Google Sheets Sync (23/07/2026)
- Penambahan field Nama Akun, Google Sheet ID, URL Produk, URL Affiliate, dan Foto Produk
- Pembuatan Video ID unik format [namaakun]-[12digitalfanumerik] per baris plan
- Penulisan otomatis ke Google Sheet ID pada TAB Nama Akun dengan kolom ID Video, Hook, Nama Produk, Link Affiliate, Link Produk

## V10.20.114 — Content Planner Historical Anti-Repetition Memory (HARM) (22/07/2026)
- Implementasi Compact History Digest untuk pengenceran riwayat produk lama (~300-500 token)
- Dynamic CEP & VFO Seed Offset berdasarkan total baris historis produk
- Dynamic Temperature Tuning 0.85 untuk pembuatan planner susulan pada produk yang sama

## V10.20.113 — Content Planner 2-Step Draft & Card Execution Workflow (22/07/2026)
- Alur baru simpan draft Content Planner instan tanpa eksekusi AI langsung
- Tombol eksekusi AI Pipeline terpisah pada kartu (card) Content Planner Dashboard
- Banner eksekusi AI pada detail workbench Content Planner

## V10.20.112 — Content Planner Product Search & Row Count Options (22/07/2026)
- Fitur pencarian nama produk database pada modal generator Content Planner
- Pilihan jumlah baris planner 6, 12, 18, 24, 30 sesuai kelipatan CEP Category

## V10.20.111 — Enforce Wardrobe Color Consistency Lock Across Clips of Single Campaign Row (22/07/2026)
- Menyertakan aturan mandatori 100% Wardrobe Consistency Lock pada prompt Call 1 di Strategic Campaigns
- Memastikan seluruh klip (1 s/d 5) pada 1 baris kampanye menggunakan warna dan motif pakaian yang 100% persis sama
- Memastikan resolusi preset warna wardrobe acak jika opsi random dipilih

## V10.20.110 — Fix SC Workflow Settings Voice Persona Dropdown to Show All MiniMax and Gemini Voices (22/07/2026)
- Melengkapi array konstanta GEMINI_VOICES (14 suara), MINIMAX_VOICES (7 suara), dan MINIMAX_ENGLISH_VOICES (10 suara) pada SC Workbench
- Menyelaraskan opsi dropdown Voice Persona pada Workflow Settings (Fase 2) SC 100% selaras dengan OPC

## V10.20.109 — Update SC Status Badge to Show Fase 2 Paused Ready for Review After Start Frames (22/07/2026)
- Menyelaraskan badge status item pada Strategic Campaigns SC dengan OPC
- Mengubah badge dari Fase 1 menjadi Fase 2 Paused (Ready for Review) otomatis setelah Start Frames selesai dirender

## V10.20.108 — Remove Redundant Bottom Live Terminal Log UI from SC Detail Page (22/07/2026)
- Menghapus komponen UI Live Terminal Log yang redundan di bagian bawah halaman detail SC Workbench
- Mengoptimalkan tata letak UI karena log aktivitas sudah terintegrasi pada card SYSTEM POLLER LOGGER di bagian atas

## V10.20.107 — Adopt OPC Workflow & Production Settings in SC With SFX and BGM Default 0 (22/07/2026)
- Mengadopsi form penuh Workflow & Production Settings (Fase 2) dari OPC ke menu Strategic Campaigns SC
- Menetapakan nilai default 0.0 (Muted) untuk slider SFX Volume dan BGM Volume di OPC dan SC
- Menyediakan kontrol penuh TTS Voice Provider, Persona, Speed, Volume, Sync Option, Zoom Scale, dan Volume Mixer

## V10.20.106 — Unify Captions to Call 1, Remove Call 2 & Add Single-Clip T2I Re-Gen Button (22/07/2026)
- Mengunifikasi 100% pembuatan Captions ke dalam Call 1 dan menghapus eksekusi Call 2 untuk menghemat 50% API quota
- Memperbaiki parser UI Tab 2 agar membaca captions dari publishing_package_json secara fleksibel
- Menambahkan API route dan tombol 🔄 Re-Gen per klip di Grid Preview T2I Start Frame Gallery SC

## V10.20.105 — Align SC Grid Preview T2I Gallery UI Dimensions With OPC Standard (22/07/2026)
- Menyelaraskan ukuran gambar dan kartu Grid Preview T2I Start Frame Gallery di Tab 2 SC agar 100% presisi dengan desain OPC (height 180px, auto-fill minmax 140px)
- Memastikan tampilan UI antar menu konsisten dan estetis

## V10.20.104 — Update SC Start Frame Gallery UI to Vertical 9:16 Aspect Ratio (22/07/2026)
- Mengubah kontainer preview gambar pada Grid Preview T2I Start Frame Gallery di Tab 2 SC ke aspek rasio vertikal 9:16 sinematik
- Menjamin tampilan galeri gambar Start Frame presisi menyerupai format video TikTok/Reels

## V10.20.103 — Isolate Regenerate Start Frame to Dedicated T2I Function Without Gemini AI (22/07/2026)
- Memisahkan fungsi Regenerate Start Frame ke fungsi terdedikasi processStrategicStartFrames
- Menjamin 100% bahwa klik tombol Regenerate Start Frame TIDAK AKAN PERNAH memicu pemanggilan Gemini AI Call 1 maupun mengubah/menimpa naskah storyboard
- Hanya mengirimkan prompt T2I adegan yang ada langsung ke Webhook G-Labs

## V10.20.102 — Fix Webhook Client DB Module Extension Resolution for SC T2I Generation (22/07/2026)
- Memperbaiki resolusi impor ekstensi file .js pada lib/webhook-client.js
- Memastikan eksekusi T2I Start Frame ke Webhook G-Labs berjalan 100% lancar tanpa exception

## V10.20.101 — Add Regenerate Start Frame Button to SC Storyboard Tab 2 Gallery (22/07/2026)
- Menambahkan tombol Regenerate Start Frame tepat di sebelah judul Grid Preview T2I (Start Frame Gallery) pada Tab 2 SC Workbench
- Memungkinkan pemicu ulang generasi seluruh gambar Start Frame T2I secara instan via API trigger route

## V10.20.100 — Clean SC Pipeline Progress Retry Buttons to Icon Only (22/07/2026)
- Menghapus teks Retry pada tombol aksi 5-Stage Pipeline Progress di halaman SC Workbench
- Menyisakan ikon saja untuk estetika UI yang ringkas dan modern

## V10.20.99 — Automate SC T2I Start Frame Generation and Independent Scheduler Control (22/07/2026)
- Menambahkan otomatisasi T2I Start Frame rendering di Fase 1 agar gambar Start Frame tersimpan dan Baris 2 otomatis mulai
- Memisahkan saklar Skeduler Global (Start/Stop) secara independen dari status individu kampanye (Run/Pause)
- Membersihkan UI Live Terminal Log redundan dan memindahkan Status Skeduler Card ke posisi paling atas di atas SYSTEM POLLER LOGGER

## V10.20.98 — Add SC Scheduler Status Card & Control Route 100% OPC Parity (22/07/2026)
- Menambahkan Status Skeduler Strategic Campaign Card dengan tombol Start/Stop Skeduler di atas SYSTEM POLLER LOGGER
- Membuat API route scheduler-control untuk mengontrol saklar aktif strategic_campaigns_scheduler_active
- Mewujudkan paritas penuh 100% antara UI OPC dan UI Strategic Campaigns

## V10.20.97 — Strictly Gate Row 2 Generation Until Row 1 Finish Start Frames (22/07/2026)
- Memperketat pengujian sekuensial antar baris pada skeduler SC di campaign-scheduler.js
- Menjamin bahwa Baris Kedua TIDAK AKAN PERNAH memulai eksekusi Fase 1 sebelum seluruh gambar Start Frame pada Baris Pertama selesai digenerasi dan tersimpan di database

## V10.20.96 — Add Double Guard for SC G-Labs I2V Execution Before Approval (22/07/2026)
- Menambahkan perlindungan ganda (double guard) pada skeduler SC dan fungsi processStrategicGlabs
- Menjamin secara fisik bahwa prompt I2V TIDAK AKAN PERNAH dikirim ke G-Labs jika workflow_status masih bernilai ready_for_review sebelum pengguna menekan tombol Approve/Proceed

## V10.20.95 — Fix SC Engine Call 1 Status to ready_for_review (22/07/2026)
- Memperbaiki penulisan status workflow di executeCall1CreativeEngine pada line 492 agar langsung diatur ke ready_for_review
- Menjamin titik jeda (pause point) skeduler SC 100% terkunci pada ready_for_review sehingga TTS MP3 tidak akan pernah terbuat di Fase 1

## V10.20.94 — Add 5-Stage Pipeline Bar & Granular G-Labs Retry for SC (22/07/2026)
- Menambahkan 5-Stage Pipeline Status Bar lengkap dengan tombol retry per tahap di Workspace SC
- Mengimplementasikan Selective Retry pada G-Labs Visuals sehingga hanya memproses ulang task_id yang error tanpa merusak adegan yang sudah berhasil
- Membuat API endpoint trigger retry per-step untuk Strategic Campaigns

## V10.20.93 — Adopt OPC 2-Phase Pause Point for SC Workflow Status (22/07/2026)
- Memastikan status workflow SC otomatis diatur ke ready_for_review setelah Call 1 & 2 selesai
- Memicu titik jeda (pause point) skeduler SC di ready_for_review untuk menunggu persetujuan/review manual pengguna sebelum TTS dan I2V berjalan

## V10.20.92 — Fix SC Scenes Column Migration for TTS Audio Path & Local Clip (22/07/2026)
- Menambahkan migrasi otomatis untuk kolom voice_over_audio_path dan local_clip_path pada tabel strategic_campaign_scenes
- Memperbaiki error 'no such column voice_over_audio_path' yang menyebabkan tahap TTS gagal dan menghambat eksekusi G-Labs
- Mereset status item cmp_e7a60fd4 agar dapat melanjutkan pipeline TTS ke G-Labs

## V10.20.91 — Fix SC G-Labs Bridging Image Filter & T2I Prompt Selection (22/07/2026)
- Memastikan pengiriman foto produk reference_images hanya dilakukan pada klip bridging (sesuai posisi bridge_at_clip & bridge_duration)
- Menggunakan sc.t2i_prompt sebagai prioritas utama prompt visual saat dispatch ke G-Labs Webhook

## V10.20.90 — Fix SC G-Labs Default Enabled & Update cmp_2b2c0b3f (22/07/2026)
- Mengubah default enable_glabs pada SC engine dari 0 menjadi 1 agar otomatis mengirim prompt visual T2I/I2V ke G-Labs webhook
- Memperbarui konfigurasi cmp_2b2c0b3f di database SQLite agar enable_glabs aktif

## V10.20.89 — Fix Empty State for Ungenerated SC Video DNA (22/07/2026)
- Menampilkan empty state badge informasi saat Video DNA belum diekstrak Gemini Call 1
- Mencegah teks placeholder palsu muncul sebelum storyboard dieksekusi

## V10.20.88 — Strategic Campaign Full Pipeline Scheduler Engine Integration (22/07/2026)
- Menyelaraskan alur skeduler Strategic Campaign dengan OPC untuk dukungan 5-fase lengkap
- Menambahkan Video DNA AI JSON generator dan bidang Google Sheet & Nextcloud pada form SC

## V10.20.87 — SC Video DNA AI Generation & UI Parity (22/07/2026)
- Menambahkan generasi dinamis 10 parameter Video DNA via Gemini AI Call 1 pada Strategic Campaigns
- Menyimpan video_dna_json ke database SQLite strategic_campaign_items
- Memperbarui Tab 3 Video DNA di UI SC agar membaca video_dna_json secara dinamis sesuai keselarasan OPC

## V10.20.86 — SC Cloud Storage & CAMPAIGN_SC Sheets Sync (22/07/2026)
- Menambahkan input Google Spreadsheet ID & Parent Folder Nextcloud di Basic Creative Strategy SC
- Mengunggah aset video, visual, start frame, dan audio ke Nextcloud/Google Drive dengan penamaan SC_
- Melakukan pencarian baris dan penulisan otomatis asset_url ke tab CAMPAIGN_SC di Google Sheets berdasarkan hook

## V10.20.85 — SC Engine OPC Scheduler Adoption (22/07/2026)
- Mengadopsi mesin eksekusi skeduler OPC ke Strategic Campaigns (SC)
- Menambahkan multi-stage tracking (Generation, TTS, Visuals G-Labs, FFmpeg, Social Post)
- Menerapkan Granular Clip-Level Retry pada tahap visual G-Labs

## V10.20.84 — Strategic Campaign System Poller Logger Routing Fix (22/07/2026)
- Menghubungkan routing log runStep strategic_ ke public/strategic_campaign_logs.txt agar tampil konsisten di konsol

## V10.20.83 — Integrate Strategic Campaigns into Campaign Scheduler Engine (22/07/2026)
- Menambahkan ticketing engine strategic_campaigns ke skeduler utama (lib/campaign-scheduler.js)
- Otomatisasi pemrosesan Fase 1 (AI Call 1 & Storyboard) dan Fase 2 saat kampanye berstatus running (▶ Run)

## V10.20.82 — Strategic Campaign System Poller Logger Component (OPC Parity) (22/07/2026)
- Menampilkan komponen System Poller Logger (indikator online hijau #00b894, judul SYSTEM POLLER LOGGER, [Refresh Log] button, konsol #07070a / #20c20e dengan auto-scroll) pada halaman utama dan detail SC persis OPC

## V10.20.81 — Fix Strategic Campaign Detail Container Vertical Scrollability (22/07/2026)
- Menambahkan className main-content dan height 100vh overflowY auto pada container halaman detail SC sehingga scroll vertikal aktif sempurna

## V10.20.80 — Strategic Campaign 5-Tab Detail Structure (OPC Parity & Full Planner Outputs) (22/07/2026)
- Implementasi 5 Tab Detail per item (Tab 1: Konsep Awal & Produk, Tab 2: Storyboard & Rencana Visual, Tab 3: Video DNA, Tab 4: Aset & Recovery, Tab 5: System Log)
- Menampilkan seluruh output Content Planner (Pilar, Hook, Strategic Angle, CEP, WS Matrix, Context, VFO, Visual Action, Spesifikasi Produk) pada Tab 1
- Menempatkan Social Captions Package & Workflow Settings Fase 2 di bagian paling bawah Tab 2
- Pengelolaan state per-item independen (itemActiveTabs)

## V10.20.79 — Redesign Strategic Campaign Detail 3-Column Table Layout (OPC-Parity) (22/07/2026)
- Mendesain ulang tampilan daftar item SC menjadi Tabel 3-Kolom horizontal (VIDEO ITEM / PILAR, FASE, ACTIONS) persis OPC
- Implementasi collapsible accordion row untuk area Workbench Detail item (Storyboard, Captions, Settings, Logs)

## V10.20.78 — Fix Strategic Campaign Detail 3-Column Layout Margin (22/07/2026)
- Memperbaiki margin-left container halaman detail SC agar sejajar di samping fixed Sidebar (menghindari tumpang tindih kolom 1)
- Optimalisasi proporsi 3 kolom (220px 220px 1fr) sehingga ketiga kolom tampil utuh dan rapi di semua resolusi

## V10.20.77 — Strategic Campaign Semi-Automation & 3-Column Layout Alignment (22/07/2026)
- Menghadirkan tombol RUN semi-otomatisasi (▶ Run / ⏸ Pause / ▶ Resume) pada card kampanye
- Desain UI 3-Kolom utuh halaman detail SC (Item List, Pure Status Icon Badge, Workbench Detail)
- Inline edit naskah, prompts, voiceover, dan captions dengan tombol Simpan Perubahan & Salin
- Fitur replace start frame image per klip dan panel Workflow Settings (Fase 2)

## V10.20.76 — Strategic Campaign Poller Logger System Alignment (22/07/2026)
- Mengimplementasikan sistem Live Poller Logger & Terminal Visual pada menu Strategic Campaign (100 persen selaras dengan OPC)
- Rotasi log otomatis berkas 200 KB dan 500 baris terbaru

## V10.20.75 — Fix Social Captions UI Renderer for Single-Pass Strategic Campaign Engine (22/07/2026)
- Memperbaiki UI renderer Social Captions agar mendukung skema 1-Call Single Pass (publishingPkg.caption dan creativePkg.social_media_package)

## V10.20.74 — Strategic Campaign 1-Call Single-Pass Architecture Unification (22/07/2026)
- Menyatukan eksekusi Call 1 dan Call 2 Strategic Campaign menjadi Single-Pass Engine (1x Call Gemini untuk Storyboard + Social Captions)
- Pemangkasan waktu tunggu hingga 50 persen (~35 detik)

## V10.20.73 — Parity VSO Preset Resolution for Syari Classic in Strategic Campaign (22/07/2026)
- Penyelarasan resolusi preset VSO syari_classic di Strategic Campaign agar menginjeksikan 65-kata deskripsi DNA Bahasa Inggris yang 100% selaras dengan OPC

## V10.20.72 — Mandatory 100 Percent English Language Constraint for Visual Prompts (22/07/2026)
- Menambahkan mandat 100% Bahasa Inggris (English Only) secara mutlak pada prompt t2i_prompt dan i2v_prompt di Call 1 Gemini AI

## V10.20.71 — OPC Prompt Standardization and Universal Multi-Row Configuration Propagation (22/07/2026)
- Menyelaraskan t2i_prompt dan i2v_prompt ke 1 paragraf teks polos berstruktur Layered OPC
- Penerapan universal seluruh konfigurasi 4 Accordion pada seluruh baris kampanye yang diimpor dari Content Planner

## V10.20.70 — Strategic Campaign Dynamic Bridging Clip N Prompt Rule (22/07/2026)
- Memperbaiki instruksi prompt Call 1 Gemini AI agar posisi klip bridging produk 100% mengikuti konfigurasi klip ke-X (bridge_at_clip) dan durasi klip (bridge_duration_clips) dari Accordion 3

## V10.20.69 — Strategic Campaign Full 4 Accordion Prompt Injection (22/07/2026)
- Penginjeksian eksplisit seluruh konfigurasi 4 Accordion (Audio Segmenting, SFX, Target Language, Words per Clip, Product Bridging, Declare Filename) ke prompt Call 1 Gemini AI
- Integrasi sfx_prompt dan voice_segments ke skema JSON output Call 1

## V10.20.68 — Strategic Campaign Smart Narrative Mode & Studio Photo Auto Resolution (22/07/2026)
- Smart Narrative Mode di Accordion 2 otomatis terikat ke baris Content Planner
- Resolusi otomatis Foto Studio (generated_photo_url) dari database produk tanpa perlu ketik manual Declare Filename

## V10.20.67 — Strategic Campaign Creation 4 Accordions Alignment (22/07/2026)
- Menyelaraskan modal pembuatan Strategic Campaign dengan 4 Accordion OPC (Basic Strategy, Aesthetics, Product Bridging, VSO Engine)
- Auto-fill data produk dari Content Planner ke Accordion 3 Product Bridging
- Integrasi TikTok Safe Audit ke Accordion 1 & backend workflow

## V10.20.66 — Revise Strategic Campaign header description text (22/07/2026)
- Memperbarui naskah deskripsi header Strategic Campaign Gateway menjadi 'Automated pipeline strategic campaign based on strategic content planner.'
- Menyelaraskan komunikasi fitur utama sistem

## V10.20.65 — Relocate Strategic Campaign creation button below description text (22/07/2026)
- Memindahkan posisi tombol 'Buat Strategic Campaign Baru' agar berada tepat di bawah naskah deskripsi header
- Meningkatkan kerapihan tata letak dan fleksibilitas akses pembuatan kampanye baru

## V10.20.64 — Render Strategic Campaign item workspace inline under card when opened (22/07/2026)
- Mengubah antarmuka workbench agar seluruh detail workspace (Tab 1, Tab 2, Storyboard, Captions) tampil langsung di bawah kartu baris kampanye yang dibuka
- Meningkatkan efisiensi kerja pengguna dengan model ekspansi inline akordeon

## V10.20.63 — Align Strategic Campaign buttons to OPC purple theme (22/07/2026)
- Mengganti seluruh warna tombol hijau pada Strategic Campaign Gateway dan Workbench dengan warna ungu aksen khas OPC (#6366f1 / #818cf8)
- Memastikan konsistensi penuh UI antarmuka tombol dan badge visual antar menu

## V10.20.62 — Stack Strategic Campaign dashboard cards in 1 vertical column (22/07/2026)
- Penyusunan daftar kartu kampanye pada menu Strategic Campaign utama menjadi 1 kolom vertikal rapi
- Tampilan kartu kampanye menyajikan judul, nama produk, jumlah item, tanggal, dan tombol navigasi Workbench secara presisi

## V10.20.61 — Align Strategic Planner UI color scheme 100% with OPC theme (22/07/2026)
- Penyelarasan skema warna tombol, badge status, teks naskah VO, dan elemen header pada Strategic Campaign Workbench 100% selaras dengan tema OPC (#10b981 / Emerald)
- Memastikan konsistensi pengalaman visual pengguna antar menu

## V10.20.60 — Stack Strategic Campaign Item list vertically in 1 column like OPC (22/07/2026)
- Penyusunan daftar tombol item kampanye (#1, #2, #3, dst.) dalam 1 kolom vertikal rapi
- Setiap kartu item menyajikan informasi Pilar, Hook, Category CEP, dan Badge Status secara utuh selaras dengan OPC

## V10.20.59 — Stack Tab 1 Locked Strategy items in 1 vertical column (22/07/2026)
- Penyusunan 6 elemen strategi terkunci pada Tab 1 menjadi 1 kolom vertikal rapi
- Penyelarasan antarmuka dengan standar visual baris kampanye OPC

## V10.20.58 — Stack Social Captions section in 1 vertical column in Tab 2 (22/07/2026)
- Penyusunan bagian Social Captions & Aset Penerbitan pada Tab 2 menjadi 1 kolom vertikal rapi
- Memastikan seluruh kartu caption (TikTok, Instagram Reels, Facebook, YouTube) tampil berurutan ke bawah

## V10.20.57 — Refactor Tab 2 to 1-Column Vertical Layout and Remove Redundant Tab 3 (22/07/2026)
- Menyusun seluruh bagian klip adegan pada Tab 2 dalam 1 kolom vertikal rapi
- Menghapus Tab 3 redundan sehingga navigasi bersih menjadi 4 Sub-Tab

## V10.20.56 — Enhance Strategic Campaign Workbench UI to OPC Layout (22/07/2026)
- Perbaikan UI Strategic Campaign Workbench Tab 2 mengadopsi standar visual OPC
- Penambahan Galeri Grid Preview T2I untuk seluruh adegan klip
- Pemisahan kartu klip adegan terstruktur (VO, Aksi Visual, Prompt T2I & I2V dengan tombol Salin)
- Integrasi langsung Social Captions multi-platform (TikTok, Reels, FB, YouTube) di Tab 2

## V10.20.55 — Fix Strategic Campaign Engine Reassignment (22/07/2026)
- Mengubah let result menjadi let creativePackage pada executeCall1CreativeEngine untuk memperbaiki syntax error reassign const variable

## V10.20.54 — Fix const variable reassignment build error in strategic-campaign-engine (22/07/2026)
- Memperbaiki kesalahan Reassignment Const Variable pada lib/strategic-campaign-engine.js
- Memastikan build Next.js beroperasi 100% sukses tanpa error kompilasi

## V10.20.53 — Add TikTok Compliance Gate Middleware (22/07/2026)
- Implementasi TikTok Compliance Gate Patch berbasis arsitektur PATCH IMPLEMENTATION — TIKTOK COMPLIANCE GATE.md
- Integrasi Hybrid Lexicon Scanner & Gemini Semantic Audit di antara Call 1 dan Call 2
- Penambahan tabel content_compliance_reviews, Safe Revision Rewriter otomatis, dan 3 Opsi Control Human Review di UI

## V10.20.52 — Add Strategic Campaign Feature (22/07/2026)
- Implementasi menu Strategic Campaign berbasis arsitektur STRATEGIC_PILLAR_CAMPAIGN.md
- Dukungan One-Click Ingestion dari Content Planner & Manual Entry
- Eksekusi 2-Call AI per Item (Call 1 Storyboard dinamis & Call 2 Captions multi-platform)
- Integrasi penuh VSO (Visual Swap Overrides) dan aturan sanitasi dari OPC

## V10.20.51 — Rename Content Planner SOT to content-planner.md (22/07/2026)
- Mengubah nama berkas SOT dari CONTENT_PLANNER_WEB_APP_ARCHITECTURE.md menjadi sot/menus/content-planner.md

## V10.20.50 — Add Content Planner Web App Feature (22/07/2026)
- Implementasi menu Konten Planner 9-kolom berbasis Strategic Frameworks & Decision Tree AI
- Dukungan Dual Input Mode (Direct Manual & Database Product Selection)
- Fitur penguncian sel (Lock/Unlock), regenerasi per-sel, dan ekspor multi-format (CSV, MD, JSON)

## V10.20.49 — Update SOT OPC UI Form Documentation (22/07/2026)
- Menambahkan dokumentasi Section 1-5 UI Form Konfigurasi pada sot/menus/pillar-campaigns.md

## V10.20.48 — Update SOT OPC Documentation to v10.20.47 (21/07/2026)
- Memperbarui dokumen SOT Organic Pillar Campaign (sot/menus/pillar-campaigns.md) selaras dengan fitur v10.20.47

## V10.20.47 — Fix VSO Human Demographic Preset Leakage (21/07/2026)
- Sanitasi visual_style_preset agar bernilai null pada demografi manusia di OPC, RE, dan Sheets Autopilot
- Menambahkan migrasi pembersihan data di lib/db.js untuk menghapus polusi preset 3D claymation

## V10.20.46 — Fix Syntax Error in RE Campaign Detail Page (21/07/2026)
- Memperbaiki missing closing brace pada updateSettingField di app/re-campaigns/[id]/page.js
- Memastikan next build sukses 100% tanpa error kompilasi

## V10.20.45 — Add SubTab Aset & Recovery and Manual Cloud Asset Sync (21/07/2026)
- Menambahkan SubTab Aset & Recovery pada halaman detail kampanye RE dan OPC
- Menyediakan layanan backend manual-asset-uploader untuk memindai dan mengunggah aset parsial ke Nextcloud/Drive

## V10.20.44 — Switch Caucasian Male VSO to Definition B Workspace Framing (20/07/2026)
- Memperbarui preset caucasian_male pada DEMOGRAPHIC_PRESETS ke Definisi B (product workspace framing & casual attire support)
- Menyinkronkan vso-engine.md dengan preset Definisi B

## V10.20.43 — Update Caucasian Male Demographic Preset (20/07/2026)
- Memperbarui preset caucasian_male dengan deskripsi macro shot tangan dan jam tangan

## V10.20.42 — Refine Caucasian Male VSO Faceless Prompt (20/07/2026)
- Memperbarui preset caucasian_male pada DEMOGRAPHIC_PRESETS untuk mencegah kebocoran wajah
- Menambahkan macro framing dan male hand visual anchors pada VSO Engine

## V10.20.41 — Sanitize Negative Prompt Audio Triggers in Prompts Engine (20/07/2026)
- Mengganti kata-kata pemantik audio filter Veo (mouth, eyes, creepy face, dsb) di customNegativePrompt dengan istilah visual netral

## V10.20.40 — Fix Auto-Retry Task Reset in OPC and IFC (20/07/2026)
- Menghapus penimpaan visual_tasks_json pada Auto-Retry handler OPC dan IFC agar tidak mereset ID task klip yang sudah sukses

## V10.20.39 — Fix G-Labs Retry Task Persistence & Prevent Duplicate Renders (20/07/2026)
- Persistensi real-time visual_tasks_json di setiap iterasi klip
- Memastikan task ID klip sukses tersimpan saat terjadi error pada OPC, RE, dan Instant Factory

## V10.20.38 — Refine Narrative Mode Contrast with Relative Beats (20/07/2026)
- Meningkatkan kualitas dan kontras Narrative Mode (Storytelling, Problem-Solution, Educational)
- Menggunakan model pemetaan klip secara relatif terhadap N untuk mendukung jumlah klip yang dinamis

## V10.20.37 — Narrative Mode Integration & Timeout Alignment (20/07/2026)
- Menambahkan Narrative Mode (Storytelling, Problem-Solution, Educational) pada RE Campaign & Autopilot
- Menyelaraskan timeout Gemini API di OPC & Autopilot menjadi 3 menit

## V10.20.36 — Align OPC and Autopilot Gemini Timeout with RE (20/07/2026)
- Menambah parameter timeoutMs pada executeContentGeneration
- Mengubah generator OPC di scheduler-processors menjadi 180 detik
- Merefaktor blok OPC & IFC di sheets-autopilot-worker menjadi 180 detik menggunakan generateContentFlexible

## V10.20.35 — Fix Product Bridging Campaign Reset State Cleaning (19/07/2026)
- Reset tts_status and ffmpeg_status to pending in item reset API route
- Clear local downloader download path caches during reset
- Prevent campaign items from getting stuck in rendering_tts phase after reset

## V10.20.35 — Fix Product Bridging Campaign Reset State Cleaning (19/07/2026)
- Reset tts_status and ffmpeg_status to pending in item reset API route
- Clear local downloader download path caches during reset
- Prevent campaign items from getting stuck in rendering_tts phase after reset

## V10.20.34 — Integrate Key Pool Rotation for All getGeminiModel Callers (19/07/2026)
- Wrap model.generateContent inside getGeminiModel with executeWithKeyPool rotation logic
- Automatically intercept 429 quota errors and rotate API keys in the key pool
- Prevent scheduler crashes when bulk generation requests hit rate limits

## V10.20.33 — Fix Nextcloud Bulk Downloader Video/Audio Matchers (19/07/2026)
- Restrict Nextcloud shared folder download matchers by file extensions
- Prevent audio files (e.g. audio_clip_X.mp3) from matching visual video clip queries (e.g. video_clip_X.mp4)
- Fix corrupt visual files which were causing FFmpeg ffprobe "No video stream found" crashes

## V10.20.32 — Move Render Configurations to Row Level & Add Video Zoom/BGM/SFX (19/07/2026)
- Attach generate TTS & FFmpeg Muxing settings to individual item rows (baris kampanye)
- Support zoom scale, sfx volume, bgm volume, and sync options per row
- Default FFmpeg Sync Option to Autopilot Smart Sync
- Clean up global render configurations card

## V10.20.31 — Add Nextcloud Folder Share Scanning, TTS & FFmpeg Muxing for Bridging Campaigns (19/07/2026)
- Support public Nextcloud shared folder scanning using WebDAV folder listing
- Automatically download original clips (*clip_1.mp4, *clip_2.mp4, *clip_3.mp4) and *audio_clip_1.mp3/wav from Nextcloud folder
- Add ⚙️ Konfigurasi Render card to bridging detail Workbench identical to RE Campaigns
- Implement processBridgeBulkTts for rendering voiceovers for clips 2, 3, 4 with Gemini/Minimax
- Implement processBridgeBulkFfmpeg to standardize videos (720x1280, 25fps) and mux/concat to bridging_video_final.mp4
- Upload final assets with `_baru` suffix to Nextcloud folder

## V10.20.30 — Add Custom Instruction for Bridging (19/07/2026)
- Store and parse custom instructions for single and bulk bridging campaigns
- Steer Gemini AI copywriter and visual prompts with user custom instructions

## V10.20.30 — Add Custom Instruction Support for Product Bridging Campaigns (19/07/2026)
- Add custom_instruction column to bridge_injector_campaigns and bridge_injector_items tables
- Implement textarea fields for Custom Instruction in Single and Bulk campaign creation forms
- Support parsing custom_instruction from CSV/Excel sheets for individual bulk items
- Pass custom_instruction into buildProductBridgingInjectorPrompt to steer Gemini AI generation
- Render campaign custom instructions callout box on Workbench detail view

## V10.20.29 — Fix Path Resolution Bug for fileToBase64 Image Reference (19/07/2026)
- Fix path resolution bug in fileToBase64 helper function across all campaign types (bridging scheduler, RE campaigns, and API routes)
- Ensure relative paths starting with a leading slash correctly resolve to process.cwd() public/ folder

## V10.20.28 — Add Reset Feature for Bulk Product Bridging Items (19/07/2026)
- Add POST /api/v2/bridge-injector/items/[itemId]/reset endpoint to clear state back to pending
- Implement reset UI handler and render "💥 Reset" button inside Actions column of items list

## V10.20.27 — Standardize Bridging Prompts with Micro-Pacing (19/07/2026)
- Modify buildProductBridgingInjectorPrompt to enforce structured layer format
- Standardize t2i and i2v prompts with 4-segment micro-pacing

## V10.20.27 — Standardize Bridging Injector Prompts with Micro-Pacing Layers (19/07/2026)
- Modify buildProductBridgingInjectorPrompt to generate structured layer format
- Enforce [LAYER 1: INPUT & TRUTH LOCK], 4-segment [LAYER 2: MICRO-PACING & ACTION], and [LAYER 3: SFX] layers for clip 2

## V10.20.26 — Fix Stale Closure Bug on Bridging Workbench (19/07/2026)
- Tambahkan selectedItemIdRef untuk melacak item aktif secara real-time
- Cegah polling interval menyebabkan reset ke baris pertama akibat stale closure

## V10.20.25 — Align Bridging Layout with RE Campaigns (19/07/2026)
- Align bulk product bridging details layout to RE Campaigns tabular format
- Implement ideas-table with expandable sub-row drawer

## V10.20.25 — Align Bridging Campaign Workbench to RE Campaign Layout (19/07/2026)
- Align bulk product bridging campaign details page layout to match RE Campaigns tabular style
- Replace direct collapsible cards with ideas-table layout containing expandable sub-row details drawer

## V10.20.24 — Update Bridging Layout to 1-Column (19/07/2026)
- Modify page layout from 2-column flex to single vertical column
- Structure bulk campaign items as an accordion list of collapsible cards

## V10.20.24 — Update Bridging Campaign Workbench to Single Vertical Column Layout (19/07/2026)
- Modify app/product-bridge-inject/[id]/page.js UI layout from 2-column flex to a single vertical column
- Structure bulk campaign items as an accordion list of collapsible cards, direct-rendering 4-tab workbenches in-place

## V10.20.23 — Auto-resolve Nextcloud Public Share URLs (19/07/2026)
- Auto-resolve Nextcloud public share link patterns to direct download URLs
- Append /download dynamically in processBridgeBulkDownload

## V10.20.23 — Auto-resolve Nextcloud Public Share URLs in Product Bridging (19/07/2026)
- Automatically parse and resolve Nextcloud public share link patterns to direct download URLs
- Append /download format dynamically in processBridgeBulkDownload to retrieve markdown raw contents

## V10.20.22 — Playwright CDP Fallback to Persistent Context (19/07/2026)
- Menambahkan helper getPersistentContext di playwright-scraper.js
- Menambahkan fallback otomatis ke persistent Chromium context jika koneksi CDP port 9222 gagal
- Mengabaikan folder data/playwright-profile di .gitignore

## V10.20.21 — Fix Google Drive Product Image Download in Bulk Import (19/07/2026)
- Download Google Drive product images locally to public uploads
- Convert downloaded reference images to Base64 data URLs before sending to G-Labs
- Reprocess 17 recently uploaded products to regenerate correct photos

## V10.20.20 — Add Bulk Product Bridging (19/07/2026)
- Create database schema for bulk bridge items
- Implement background queue scheduler in campaign-scheduler
- Create API endpoints for bulk items updates, approvals, T2I regen, and manual replace
- Update product bridging UI dashboard and details page

## V10.20.20 — Add bulk production feature to product bridging (19/07/2026)
- Create bridge_injector_items database schema and campaign_type column migration
- Implement background queue scheduler in campaign-scheduler.js for bulk campaign rows
- Create new API endpoints for bulk items updates, approvals, start frame regeneration, and manual image replacement
- Modify product-bridge-inject page to support CSV import and list bulk campaign progress
- Build detail workbench page app/product-bridge-inject/[id]/page.js with 4 tabs (Naskah Asli, Storyboard & Preview, DNA, System Logs)

## V10.20.19 — Update SOT architecture documentation (19/07/2026)
- Align re_campaigns, re_campaign_items, pillar_campaigns, and pillar_campaign_items schema tables with local database structure

## V10.20.18 — Fix RE details page alerts, retry pipeline, and prompts (19/07/2026)
- Strictly enforce generating both t2i_prompt and i2v_prompt in prompts.js for hybrid_lock mode
- Create POST trigger endpoint for manual stage control in RE campaign items
- Enable rendering pipeline status bar for all RE campaign items whether they have angle variants or not
- Migrate all blocking alert dialogs on RE details page to non-blocking toast notifications

## V10.20.17 — Fix OPC campaign details voice updates (17/07/2026)
- Fix missing voice configuration updates (provider, persona, speed, volume) in OPC campaign details PATCH API endpoint
- Align both RE and OPC API details endpoints to fully sync voice fields

## V10.20.16 — Fix campaign creation audio segment saving (17/07/2026)
- Fix campaign creation API routes to parse and save enable_audio_segment property during RE and OPC POST requests
- Migrate Test Kartun 08 database setting to enable audio segments
- Confirm correct generation of voice_segments and dynamic dialogue split during campaign deconstruction

## V10.20.15 — Fix prompt timeout and skip audio thumbnails (17/07/2026)
- Increase Gemini API request timeout dynamically to 180 seconds if a file payload is attached to handle upload and processing latency
- Set text-only timeout to 60 seconds to prevent premature failure
- Skip thumbnail generation for audio-only extensions to avoid FFmpeg errors

## V10.20.14 — Fix prompt timeout and skip audio thumbnails (17/07/2026)
- Prevent ffmpeg thumbnail extraction failures for audio formats (MP3/WAV/etc)
- Increase Gemini API request timeout dynamically to 90 seconds if a file payload is attached to handle upload latency

## V10.20.13 — Restore default Gemini 3.5 Flash and resilient fallback (17/07/2026)
- Restore default support for gemini-3.5-flash model in both RE and OPC campaigns
- Implement model-specific context caching to prevent compatibility errors
- Integrate a 25-second API request timeout wrapper with resilient fallback to gemini-2.5-flash to prevent socket hangs

## V10.20.12 — Support Gemini Structured JSON Prompts and Enforce MANDATE 94 v3.0 (17/07/2026)
- Enforce 2 characters dialoguing per clip (MANDATE 94 v3.0)
- Configure Stage 5 to output structured JSON prompts for Gemini TTS and silent prompts for Minimax
- Safely stringify prompt objects in scheduler processors and fix campaign naming collision in ProcessReAnalyzer
- Lock Voice Provider in details view and validate JSON syntax before campaign save/approval

## V10.20.11 — Fix yt-dlp Cookie Fallback Blocking (17/07/2026)
- Refactor downloadFromUrl in lib/video-downloader.js to sequentially fall back through static cookies, browser cookies, and no cookies attempts
- Prevent stale or invalid cookie configurations from immediately halting the download process

## V10.20.10 — Minimax Voice Persona Gender Indicators (17/07/2026)
- Tampilkan indikator pria (Male) dan wanita (Female) pada nama-nama Voice Persona Minimax di semua halaman panel kontrol (TTS Studio, Recipe Labs, Sheets Autopilot, Campaign Dashboards)

## V10.20.9 — Perfect Multi-Character Dialogue (17/07/2026)
- Refactor OTONOM and AKTIF dialogue mandates to enforce multi-character conversation and variation across clips
- Add voice_segments field explicitly to dynamicPlanFields inside lib/prompts.js
- Map gemini-3.5-flash to active gemini-2.5-flash model in executeContentGeneration to avoid API gateway socket hangs

## V10.20.8 — Align Sheets Autopilot Batch ID Naming Convention (17/07/2026)
- Menyelaraskan format penamaan Batch ID pada Sheets Autopilot agar konsisten dengan kampanye manual
- Mengadopsi pola [CampaignType]-[CampaignCode]-[DateStr]-[PaddedRowIndex] (misal: RE-SIAS-20260717-023)

## V10.20.8 — Align Sheets Autopilot Batch ID Naming Convention (17/07/2026)
- Menyelaraskan format penamaan Batch ID pada Sheets Autopilot agar konsisten dengan kampanye manual
- Mengadopsi pola [CampaignType]-[CampaignCode]-[DateStr]-[PaddedRowIndex] (misal: RE-SIAS-20260717-023)

## V10.20.7 — Integrate Browser Cookies for Autopilot Video Downloads (17/07/2026)
- Menambahkan opsi yt-dlp Cookie Source Browser di halaman Settings
- Mengintegrasikan parameter --cookies-from-browser di lib/video-downloader.js untuk bypass halaman login / perlindungan Facebook Reels secara otomatis

## V10.20.7 — Integrate Browser Cookies for Autopilot Video Downloads (17/07/2026)
- Menambahkan opsi "yt-dlp Cookie Source Browser" di halaman Settings (Chrome, Safari, Firefox, Edge, Opera)
- Mengintegrasikan parameter `--cookies-from-browser` di lib/video-downloader.js untuk bypass halaman login / perlindungan Facebook Reels secara otomatis

## V10.20.6 — Strict Video Download Enforcement in Sheets Autopilot (17/07/2026)
- Menolak eksekusi autopilot jika download video referensi RE gagal
- Memaksa pelemparan galat (hard error) saat download gagal untuk mencegah Gemini memproses naskah fiktif

## V10.20.6 — Strict Video Download Enforcement in Sheets Autopilot (17/07/2026)
- Menolak eksekusi otomatis Sheets Autopilot jika pengunduhan video referensi kampanye tipe RE gagal
- Memaksa pelemparan galat (hard error) saat download gagal untuk mencegah Gemini memproses naskah fiktif tanpa video referensi

## V10.20.5 — Unify Voice Cast Manager UI and Support Gemini Dialog TTS (16/07/2026)
- Menyatukan UI Voice Cast Manager ke area Generate TTS sidebar detail kampanye RE & OPC
- Menyembunyikan dropdown persona suara global secara otomatis apabila mode Audio Segment aktif
- Memperluas dukungan rendering dialog multi-voice dan penggabungan FFmpeg ke Google Gemini TTS
- Menyelaraskan registrasi JIT otonom agar memetakan karakter baru ke suara Gemini secara round-robin ketika provider Gemini aktif

## V10.20.5 — Unify Voice Cast Manager UI & Support Gemini Dialog TTS (16/07/2026)
- Menyatukan UI Voice Cast Manager ke dalam kotak pengaturan "Generate TTS" di sidebar kanan detail kampanye RE & OPC
- Menyembunyikan dropdown persona suara global secara otomatis apabila mode Audio Segment aktif
- Memperluas dukungan rendering segmen dialog multi-voice dan penggabungan FFmpeg ke Google Gemini TTS
- Menyelaraskan registrasi JIT otonom agar memetakan karakter baru ke suara Gemini secara round-robin ketika provider Gemini aktif

## V10.20.4 — Fix Audio Segment and Voice Cast Saving (16/07/2026)
- Memperbaiki penyimpanan enable_audio_segment dan voice_cast_json di DB saat bulk/PATCH
- Menyelaraskan parsing prompts di processReAnalyzer
- Memperkuat JSON placeholder agar Gemini tertib menghasilkan Audio Segment

## V10.20.4 — Fix Audio Segment & Voice Cast Saving and Prompts Integration (16/07/2026)
- Memperbaiki kegagalan penyimpanan enable_audio_segment dan voice_cast_json di database saat pembuatan bulk dan pembaruan PATCH kampanye RE/OPC
- Memperbaiki parameter pemanggilan buildReverseEngineeringPrompt agar meneruskan status audio segment dari kampanye ke prompt builder
- Memperbarui format JSON schema placeholder pada prompt T2V/I2V untuk mengunci dan memicu output tag (Audio Segment: "...") secara disiplin saat mode audio segment aktif

## V10.20.3 — Support On-The-Fly Mascot Creation (16/07/2026)
- Menambahkan instruksi dinamis agar Gemini dapat menciptakan karakter maskot baru secara on-the-fly
- Memungkinkan pembuatan karakter cuka apel, chia seed, dan junk food secara otonom dalam prompt T2I

## V10.20.3 — Support On-The-Fly Mascot Creation in VSO Prompts (16/07/2026)
- Menambahkan instruksi dinamis agar Gemini dapat menciptakan karakter maskot baru secara "on-the-fly" jika ada bahan/produk cerita yang belum terdaftar di preset semesta maskot
- Memungkinkan pembuatan karakter botol cuka apel, biji chia, dan makanan cepat saji secara otonom dalam naskah/visual prompt tanpa merusak gaya visual 3D claymation yang dikunci

## V10.20.2 — Fix Mascot Universe VSO parsing (16/07/2026)
- Memperbaiki subject_demographic parser di prompts.js untuk mode maskot
- Menyertakan detail DNA maskot dan larangan model manusia nyata ke Gemini
- Mencegah applyReplacements menimpa deskripsi maskot dengan Muslimah/gamis di RE, OPC, dan Autopilot

## V10.20.2 — Fix Mascot Universe VSO parsing in RE & OPC Prompts (16/07/2026)
- Memperbaiki kegagalan visual overrides untuk preset semesta maskot (seperti mascot_universe_herbal) agar tidak fallback ke "a graceful Muslimah"
- Menambahkan parser subject_demographic dinamis yang menginjeksi DNA daftar karakter maskot dan aturan larangan model manusia nyata ke Gemini
- Memperbarui applyReplacements di RE, OPC, dan Sheets Autopilot worker untuk melewati regex force-overwrite jilbab/gamis/Muslimah saat menggunakan mode maskot

## V10.20.1 — Fix RE Analyzer ReferenceError and Mime Type Resolution (16/07/2026)
- Memperbaiki ReferenceError tempCampaign is not defined di processReAnalyzer
- Menambahkan getMimeType dinamis untuk upload berkas audio/slideshow ke Gemini

## V10.20.1 — Hotfix RE Analyzer ReferenceError & Dynamic Mime Type (16/07/2026)
- Memperbaiki bug `ReferenceError: tempCampaign is not defined` pada scheduler `processReAnalyzer` dengan merujuk ke variabel `campaign` secara tepat
- Menambahkan dukungan resolusi Mime Type dinamis (`getMimeType`) untuk unggahan ke Gemini API pada file audio/slideshow hasil unduhan yt-dlp (mencegah error status `FAILED` saat memproses berkas `.mp3`)

## V10.20.0 — JIT Dynamic Voice Mapping & UI Simplification (16/07/2026)
- Menyembunyikan Voice Cast Manager dari form pembuatan kampanye
- JIT Voice Cast registration di worker dan analyzer
- Multi-voice segment rendering dengan ffmpeg concat di TTS scheduler
- Panel Voice Cast Manager di campaign detail pages untuk review

## V10.20.0 — JIT Dynamic Voice Mapping & Creation UI Simplification (16/07/2026)
- Menyembunyikan Voice Cast Manager dari form pembuatan kampanye (RE, OPC, Sheets Autopilot) untuk menyederhanakan workflow
- Implementasi dynamic JIT (Just-In-Time) Voice Cast registration di sheets-autopilot-worker.js, processReAnalyzer, dan processPillarGenerator untuk mendaftarkan karakter secara otonom
- Implementasi multi-voice segment rendering dengan concatAudioSegments() menggunakan ffmpeg di processReTts dan processPillarTts
- Menambahkan panel interaktif Voice Cast Manager di detail view kampanye (RE & OPC) agar user dapat mengevaluasi dan mengatur pilihan suara setelah naskah di-generate sebelum TTS diproduksi

## V10.19.0 — Multi-Maskot Dialog + Konsistensi Suara (16/07/2026)
- KB Mandate 94 v2.0 + SOT Arsitektur Multi-Voice Dialog
- DB migration voice_cast_json di re/pillar/sheets campaigns
- Prompt injection multi-character dialog per kampanye
- TTS pipeline multi-segment + concatAudioSegments()
- Voice Cast Manager UI di semua campaign pages

## V10.18.1 — Add Voice Cast Manager UI to Sheets Autopilot (16/07/2026)
- Insert UI Voice Cast Manager ke sheets-autopilot/page.js
- Conditional display saat enableAudioSegment aktif
- State dan payload sudah terhubung (voiceCast, voice_cast_json)

## V10.18.0 — Audio Segment Toggle + Mascot Voice DNA (v10.18.0) (16/07/2026)
- Tambah toggle Audio Segment (Enabled/Disabled) di Basic Creative Strategy pada RE, OPC, dan Sheets Autopilot
- Saat Enabled: prompt LAYER 2 menyertakan (Audio Segment: "...") inline per segmen 2 detik (Mandate 92)
- Saat Enabled dengan Mascot Universe: otomatis injeksi Mandate 93 — suara ekspresif karakter maskot + LIP SYNC ON
- Buat file KB baru: kb-seeds/AUDIO_SEGMENT_EXTENSION_v1.0.md dengan Mandate 92-94 (termasuk fondasi multi-voice Phase 2)
- Analisis: SOT belum mendukung multi-voice per klip — roadmap Phase 2 didokumentasikan di KB Extension
- Default state: Disabled (backward-compatible, tidak merusak kampanye existing)

## V10.17.0 — VSO Mascot Universe Engine V9.4 — 4 Semesta Kartun (16/07/2026)
- Tambah MASCOT_UNIVERSES: 4 semesta kartun (Herbal, Kitchen, Home Living, Pet) dengan ~82 karakter maskot di lib/prompts.js
- Tambah MASCOT_ART_STYLES: 3 gaya animasi (3D Claymation, Kawaii Flat Vector, Ghibli Watercolor)
- Upgrade buildVisualSwapOverridePrompt V8.4.1 → V9.4 dengan logika autonomous mascot selection (Mandate 97)
- UI RE Campaigns: dropdown Semesta Maskot Otonom + Gaya Animasi kondisional + hide Wardrobe saat maskot aktif
- UI OPC (Pillar Campaigns): dropdown Semesta Maskot Otonom + Gaya Animasi kondisional + hide Wardrobe saat maskot aktif
- UI Sheets Autopilot: dropdown Semesta Maskot Otonom + Gaya Animasi kondisional + hide Wardrobe saat maskot aktif
- Auto-switch characterConcept ke cartoon_face saat memilih semesta maskot di semua 3 modul
- Teruskan visual_style_preset ke payload overrides di semua 3 modul

## V10.16.37 — Add Cartoon Face Visibility Option (16/07/2026)
- Tambahkan opsi cartoon_face di getConceptInstruction pada lib/prompts.js
- Tambahkan opsi Cartoon Face (Kartun Ekspresif) di dropdown Face Visibility menu RE Campaigns
- Tambahkan opsi Cartoon Face (Kartun Ekspresif) di dropdown Face Visibility menu Pillar Campaigns
- Tambahkan opsi Cartoon Face (Kartun Ekspresif) di dropdown Face Visibility menu Sheets Autopilot
- Tambahkan opsi Cartoon Face (Kartun Ekspresif) di dropdown Konsep Karakter VSO menu RE Campaigns

## V10.16.36 — Sync global architecture and menu blueprint with recent product bridging updates (16/07/2026)
- Synchronize bridge_injector_campaigns and bridge_injector_outputs database schemas to global architecture
- Update workflow synopsis in blueprint menu SOT with JIT checks, Base64 reference images, and background ticking
- Add /product-bridge-inject route entry to global architecture map
- Add Product Bridging Injector to modern local scheduler campaigns catalog

## V10.16.35 — Lock product visual truth and packaging consistency on T2I prompt (15/07/2026)
- Map visual properties including key_visuals_extracted and clean_photo_t2i_prompt in resolveProductData
- Inject target visual properties into buildProductBridgingInjectorPrompt
- Enforce strict visual locking rules to prevent product packaging deformation in T2I renders

## V10.16.34 — Integrate real-time product search bar in bridging menu (15/07/2026)
- Add productSearchQuery state to bridge injector UI page
- Render text input field to search through product library
- Filter products array by brand and product names dynamically

## V10.16.33 — Contextualize visual prompts generated during product bridging (15/07/2026)
- Modify buildProductBridgingInjectorPrompt to instruct Gemini for dynamic prompts
- Enforce environment continuity with original script location and lighting
- Enforce product interaction (e.g. held by actor's hand) over static tabletop scenes

## V10.16.32 — Send product base64 image and use nano_banana_pro on T2I (15/07/2026)
- Convert database product image path to Base64 in generate-t2i API
- Attach base64 string to reference_images list for G-Labs
- Explicitly specify model as nano_banana_pro in webhook request body

## V10.16.31 — Fix bridge injector background polling and logs freezing (15/07/2026)
- Add background ticking loop for bridge campaigns to campaign scheduler
- Fetch status updates autonomously every 15 seconds
- Successfully download visuals and advance campaign workflow state

## V10.16.30 — Lookup product URL in database and add JIT warning popup (15/07/2026)
- Check local product database first before scraping URL input
- Show JIT scraping confirmation dialog if product is missing
- Support updating bridge_injector_campaigns table in resolveProductData backend

## V10.16.29 — Add script MD file uploader and prompt parsing (15/07/2026)
- Change textarea script input to MD file uploader
- Add client-side FileReader parse with preview
- Update buildProductBridgingInjectorPrompt to parse structured Voiceover Script sections

## V10.16.28 — Improve Product Bridging UI and Add Logger (15/07/2026)
- Redesign UI to single-column stacked vertical layout
- Add SYSTEM POLLER LOGGER terminal with 3s auto-polling
- Add bridge-injector-logger helper and integrate into all API routes
- Add local scheduler active/inactive toggle control

## V10.16.27 — Implement Product Bridging Injector V9.2 (15/07/2026)
- Database schema initialization for bridging campaigns
- Narrative Aligner prompt builder buildProductBridgingInjectorPrompt
- Backend API Routes for T2I, I2V and status polling
- Frontend Workbench UI at /product-bridge-inject and compilation of naskah_bridging.md
- Update blueprint to final Source of Truth

## V10.16.21 — Fix NC URL Replacement in Post FB (14/07/2026)
- Menerjemahkan link local IP Nextcloud ke public domain tunnel secara otomatis di manual route handler dan background scheduler saat memposting ke Facebook

## V10.16.20 — Revert FB Post Media URL to Nextcloud (14/07/2026)
- Mengembalikan basis URL media pengunggahan gambar ke FB menggunakan URL Nextcloud sesuai arahan user

## V10.16.19 — Fix FB Missing Image File with Local Path Tunnel (14/07/2026)
- Menggunakan direct URL local image grid via public tunnel (fb_server_url) saat memposting draf bergambar ke FB untuk mengatasi error invalid image file

## V10.16.18 — Fix FB Manual Post Photo Mode in Recipe Labs (14/07/2026)
- Mengubah tombol Post Manual ke FB di UI Recipe Labs agar mendeteksi tipe posting secara dinamis (photo jika G-Labs aktif dan link Nextcloud tersedia, jika tidak text_only)

## V10.16.17 — Direct FB Page Token Exchange (14/07/2026)
- Menukar token secara langsung menggunakan Page ID target saat testing untuk bypass list accounts kosong di dev mode

## V10.16.16 — Send Current Page ID to FB Test Connection (14/07/2026)
- Mengirimkan Page ID yang sedang diinput oleh user di form ke API test-facebook
- Bypass list accounts kosong di dev mode dengan langsung melakukan penukaran token direct via node endpoint

## V10.16.15 — Remove Category Field from FB API Call (14/07/2026)
- Menghapus field category dari query param fields pada endpoint Graph API Facebook untuk menghindari error #100 di Graph API v19+

## V10.16.14 — Fix FB Page Test Connection Auto-Resolve (14/07/2026)
- Memperbaiki tes koneksi FB Page dengan mendeteksi daftar halaman terotorisasi dari token secara dinamis sebelum verifikasi ID
- Auto-resolve ID ke halaman yang diotorisasi oleh token baru

## V10.16.13 — Auto Exchange FB User Token to Page Token (14/07/2026)
- Menukar User Access Token FB ke Page Access Token secara otomatis saat tes koneksi
- Mengupdate input field token di settings UI secara otomatis jika tes berhasil

## V10.16.12 — Fix Recipe Generator Model Fallback (14/07/2026)
- Menangani run-time generateContent error dari gemini-3.5-flash dengan fallback otomatis ke gemini-2.5-flash saat proses pembuatan resep

## V10.16.11 — Update Recipe Labs Deconstruct Reference UI (14/07/2026)
- Mengubah label referensi video dekonstruksi di Recipe Labs agar hanya menampilkan URL dan Tags

## V10.16.10 — Integrate Deconstruction Lab with Recipe Labs (14/07/2026)
- Menambahkan kolom source_deconstruct_asset_id ke recipe_campaigns
- Membuat API GET deconstructed-assets untuk dropdown form
- Menambahkan dropdown referensi video dekonstruksi di form Recipe Labs beserta auto-prefill
- Upgrade model scheduler resep ke gemini-3.5-flash dan menyisipkan context storyboard kompetitor ke prompt AI
- Menambahkan tombol cepat Generate Recipe di Deconstruct Lab detail card

## V10.16.9 — Update Recipe Labs SOT Document (14/07/2026)
- Sinkronisasi schema kolom database recipe_campaigns dan recipe_items pada sot/menus/recipe-labs.md dengan skema database riil

## V10.16.8 — Add Non-Interactive Release Option (14/07/2026)
- Menambahkan opsi CLI non-interaktif ke scripts/release.js
- Menambahkan script release-non-interactive ke package.json
- Memperbarui SOP AGENTS.md untuk mengutamakan rilis non-interaktif

## V10.16.7 — Sanitize T2I Prompt for Google Imagen Compatibility (14/07/2026)
- Menambahkan sanitizeImagePrompt() di webhook-client yang menghapus NEGATIVE PROMPT, sintaks Midjourney (--ar, --no), tag LAYER, frasa 'strictly', dan deskripsi body-part redundan sebelum mengirim ke Google Imagen.
- Memperbaiki error 400 INVALID_ARGUMENT dari Google Imagen pada Klip 3 dan 4 OPC yang disebabkan oleh konten NEGATIVE PROMPT (cleavage, bare skin, sensual) yang terbaca sebagai prompt positif oleh safety filter Google.
- Prompt dipangkas dari ~2100 ke ~850 karakter tanpa mengurangi kualitas visual gambar yang dihasilkan.

## V10.16.6 — Fix Image Model & Reference Image Path Resolution (14/07/2026)
- Mengganti setting DB webhook_image_model dari imagen4 (sudah mati) ke nano_banana_pro.
- Memperbaiki OPC generator yang membaca setting key salah (glabs_image_model) menjadi webhook_image_model.
- Menghapus hardcoded imagen4 di RE Glabs, mengganti dengan pembacaan setting dinamis.
- Menyederhanakan format reference_images di seluruh codebase menjadi raw base64 array sesuai dokumentasi G-Labs.
- Memperbaiki bug fileToBase64 pada API regenerate yang memperlakukan path /uploads/... sebagai path absolut filesystem.

## V10.16.5 — Fix OPC T2I Reference & Regen API Filters (14/07/2026)
- Memperbaiki pencarian reference image path di processPillarGenerator dengan merujuk ke tempCampaign.
- Membatasi parameter reference_images pada API regenerate-t2i (segmental) hanya untuk adegan bridging.
- Membatasi parameter reference_images pada API regenerate-start-frames (batch) hanya untuk adegan bridging.

## V10.16.4 — Fix Format T2I Reference & Parser OPC (14/07/2026)
- Memperbaiki format payload reference_images untuk model G-Labs Banana pada tahap pre-rendering T2I di processPillarGenerator.
- Memperbaiki pencarian absolute file path pada helper fileToBase64 di processPillarGenerator.
- Menambahkan ketangguhan parser baru untuk mendukung visual prompt dalam bentuk array string maupun array objek.

## V10.16.3 — Fix Bug Interpolasi Prompt OPC (14/07/2026)
- Memperbaiki bug kritis interpolasi string template pada buildOrganicPillarPrompt di lib/prompts.js (menghilangkan escape backslash pada variabel prompt sehingga data produk dan visual mode tereksekusi dengan benar).

## V10.16.2 — Integrasi Visual Foto & Isolasi Foto Produk di OPC & RE (14/07/2026)
- Memperbarui alur sourcing JIT (processRowProductSourcing) agar menyalin seluruh kemasan fisik (packaging_type, is_in_packaging, t2i_prompt, i2v_action_prompt) dari database ke creative payload.
- Menyinkronkan mapping metadata produk secara utuh di processPillarGenerator sebelum memanggil Gemini storyboard.
- Membatasi pengiriman reference image produk ke G-Labs hanya untuk adegan bridge (c === bridgeAtClip) baik di pre-rendering T2I maupun rendering video task di processPillarGlabs dan processReGlabs.

## V10.16.1 — Isolasi Pembahasan Produk di Menu OPC & RE (14/07/2026)
- Menambahkan instruksi ketat PRODUCT PLACEMENT ISOLATION MANDATE ke dalam system prompt generator RE (buildReverseEngineeringBridgePrompt) dan OPC (buildOrganicPillarPrompt) di lib/prompts.js.
- Memaksa Gemini hanya membahas dan menampilkan visual kemasan produk target pada klip ke-N (sesuai setelan bridgeAtClip) dan menjaga klip non-bridge lainnya bersih dari materi promosi produk.
- Mempertahankan logika Visual Mode Guard programatik di backend (sheets-autopilot-worker.js) agar semua klip tetap menghasilkan visual T2I & I2V jika menggunakan mode visual Hybrid pada Autopilot.

## V10.16.0 — Sinkronisasi Caption Single-Line di Menu RE & OPC (14/07/2026)
- Menambahkan fitur penulisan balik (write-back) caption Instagram dan TikTok dalam format single-line ke tab kampanye utama CAMPAIGN_RE (pada menu Reverse Engineering) dan CAMPAIGN_OPC (pada menu Organic Pillar Campaign) setelah analisis selesai.
- Mendukung pencocokan alias nama kolom dinamis serta pemetaan data sel dinamis (dynamic headers mapping) untuk mencegah sel bergeser akibat penambahan kolom manual oleh pengguna.

## V10.15.0 — Visual Mode Guard di Sheets Autopilot (14/07/2026)
- Mengimplementasikan Visual Mode Guard pada Sheets Autopilot untuk merestrukturisasi visual prompt secara programatik.
- Mencegah halusinasi LLM (Gemini) pada pembagian index array t2v_prompts, t2i_prompts, dan i2v_prompts berdasarkan visual mode dan rentang klip bridge secara dinamis.

## V10.14.1 — Sinkronisasi Caption Single-Line ke Tab Kampanye Utama (14/07/2026)
- Menambahkan fitur penulisan balik (write-back) caption Instagram dan TikTok dalam format single-line ke tab kampanye utama (seperti CAMPAIGN_OPC) setelah pemrosesan autopilot selesai.
- Mendukung deteksi kolom target dinamis berdasarkan aliases seperti tiktok_caption, ig_caption, dll.

## V10.14.0 — Impor Massal Produk via CSV & AI Enrichment (14/07/2026)
- Menambahkan fitur unggah massal produk via CSV/Excel mentah.
- Mengintegrasikan pengayaan detail produk (nama, kategori, USP, dll.) secara batch (maksimal 10 produk) menggunakan Gemini AI.
- Menerapkan remastering visual foto produk mentah ke versi studio bersih via G-Labs Webhook secara otomatis.
- Menyediakan visual status overlay glassmorphic (Enriching, Rendering, Failed, Completed) pada grid database produk.
- Menyediakan konsol log poller sistem real-time terintegrasi di halaman database produk untuk memudahkan pemantauan pengguna.

## V10.14.0 — Impor Massal Produk via CSV & AI Enrichment (14/07/2026)
- Menambahkan fitur unggah massal produk via CSV/Excel mentah.
- Mengintegrasikan pengayaan detail produk (nama, kategori, USP, dll.) secara batch (maksimal 10 produk) menggunakan Gemini AI.
- Menerapkan remastering visual foto produk mentah ke versi studio bersih via G-Labs Webhook secara otomatis.
- Menyediakan visual status overlay glassmorphic (Enriching, Rendering, Failed, Completed) pada grid database produk.
- Menyediakan konsol log poller sistem real-time terintegrasi di halaman database produk untuk memudahkan pemantauan pengguna.

## V10.13.2 — Simulasi Perilaku Manusia (Human Simulator) pada CDP Scraper (14/07/2026)
- Mengintegrasikan detektor anti-otolasi (mengaburkan navigator.webdriver) di tab CDP.
- Menambahkan simulasi mouse path acak sebelum memproses pembacaan halaman.
- Menerapkan scroll halus dinamis (human-like reading scroll) dengan jeda baca acak dan micro-backscroll.

## V10.13.1 — Perbaikan Handshake CDP Playwright & Setup Debug Profile Kustom (14/07/2026)
- Menambahkan parameter noDefaults: true pada Playwright connectOverCDP untuk menghindari Protocol error (Browser.setDownloadBehavior) pada browser Chrome luar.
- Melakukan dokumentasi walkthrough setup debugging Chrome menggunakan non-default data directory.

## V10.13.0 — Konsolidasi Koneksi CDP Chrome Asli & Penghapusan Sesi Tokopedia (13/07/2026)
- Mengonsolidasikan Playwright Scraper untuk selalu menggunakan Google Chrome Asli (Koneksi CDP) sebagai satu-satunya fungsi scraping e-commerce yang optimal dan bebas Captcha.
- Menghapus total opsi dan fungsionalitas Tokopedia Session dari UI pengaturan dan backend launcher.
- Menghapus opsi Shopee Session peramban manual persisten serta checkbox mode headless yang sudah tidak relevan.
- Menyederhanakan API route /api/scraper/session untuk menghapus kode launcher headful login yang usang.
- Memperbarui tata letak halaman Pengaturan untuk menyajikan konfigurasi profil Chrome debugging secara langsung dan terfokus.

## V10.12.2 — Perbaikan Error EISDIR Pengecekan Berkas Saat Upload ke Nextcloud (12/07/2026)
- Menyempurnakan pemeriksaan fs.existsSync untuk jalur gambar resep di lib/scheduler-processors.js dengan memvalidasi keberadaan string path itu sendiri, mencegah direktori /public ter-resolve dan diunggah secara tidak sengaja ke Nextcloud.

## V10.12.1 — Perbaikan Bug API 'body is not defined' pada Pembuatan Kampanye Recipe Labs (12/07/2026)
- Memperbaiki kesalahan parsing body request POST pada endpoint /api/recipe-labs/route.js dengan menambahkan pemanggilan await request.json().

## V10.12.0 — Preset Kolase Asimetris Otomatis 3-6 Gambar di Recipe Labs (12/07/2026)
- Menambahkan 10 preset layout kolase asimetris dinamis (Editorial Split, Modern Masonry, Pentagon, Step Cascade, Magazine Hexa-grid, Pinterest Style, dsb).
- Mengintegrasikan pilihan jumlah gambar T2I (3-6) dan preset kolase langsung pada Form Konfigurasi Kampanye Recipe Labs Statis.
- Melakukan migrasi database SQLite untuk mendukung parameter custom grid (gap, border radius, padding, background color) di recipe_campaigns dan recipe_items.
- Membuat lib/core/GridCoordinates.js sebagai registry koordinat grid 12x12 beresolusi 1080p.
- Mengupgrade engine sharp lib/recipe-grid-helper.js untuk memproses kolase asimetris dinamis dengan masking sudut melengkung.
- Memodifikasi background workers di lib/scheduler-processors.js untuk menghasilkan N gambar, mendownloadnya, dan merakit kolase sesuai preset secara otomatis.

## V10.11.9 — Panduan Operasional Interaktif di Menu Recipe Labs (12/07/2026)
- Menambahkan state showGuide dan tombol toggle interaktif Buka/Tutup Panduan pada app/recipe-labs/page.js.
- Menyusun visual card panduan operasional yang merinci alur kerja Kampanye Static dan Kampanye Video di Recipe Labs.

## V10.11.8 — Pencegahan Musik Latar (BGM) di Visual Prompts (12/07/2026)
- Mengganti semua contoh template yang berisi 'upbeat background music' dengan efek suara fisik seperti 'sizzling sound' pada prompts.js.
- Menambahkan aturan instruksi negatif tegas (Strict Negative Instruction) di tingkat pembuatan prompt agar LLM melarang kata music, background music, atau BGM pada segmen [LAYER 3: SFX] di menu RE, OPC, dan Sheets Autopilot.

## V10.11.7 — Penggabungan Estetika Tangan & Kepatuhan Busana Syar'i (VSO) (12/07/2026)
- Memperbarui preset syari_classic di dalam DEMOGRAPHIC_PRESETS pada prompts.js.
- Menggabungkan spesifikasi estetika tangan wanita Asia Tenggara (delicate female hands, Southeast Asian, slender fingers, natural neat fingernails) dengan aturan busana syar'i gamis longgar untuk konsistensi visual di Google Veo.
- Menyelaraskan dokumentasi vso-engine.md.

## V10.11.6 — Refaktorisasi Preset Wardrobe & Demografi Syar'i Classic (12/07/2026)
- Memperbarui preset syari_classic di dalam DEMOGRAPHIC_PRESETS pada prompts.js dan vso-engine.md.
- Memperbarui seluruh preset warna wardrobe wanita (amber_terracotta hingga cloud_dancer) agar menggunakan kata kunci "wearing a modest loose-fitting gamis dress with long flowing sleeves covering the arms completely down to the wrists", secara eksplisit melarang kaos (t-shirts) dan lengan baju yang digulung (rolled-up sleeves) guna menjamin ketepatan definisi pakaian Syar'i secara visual.

## V10.11.5 — Optimasi Konsistensi Estetika Tangan Wanita Syar'i (VSO) (12/07/2026)
- Memperbarui preset syari_classic di dalam DEMOGRAPHIC_PRESETS pada prompts.js.
- Menambahkan spesifikasi tangan wanita Asia Tenggara (delicate female hands, Southeast Asian, slender fingers, natural neat fingernails) untuk menjamin konsistensi visual di Google Veo.

## V10.11.4 — Implementasi Backend Fallback Regex VSO Terisolasi (11/07/2026)
- Menambahkan fallback regex pada applyReplacements di sheets-autopilot-worker.js untuk mendeteksi dan menimpa paksa deskripsi visual buatan LLM.
- Menambahkan fallback regex serupa pada scheduler-processors.js untuk menjaga keselarasan fungsionalitas di web app.
- Menghindari perubahan pada templat prompts.js untuk menjamin kestabilan kreativitas prompt buatan LLM.

## V10.11.3 — Perbaikan Visual Swap Overrides (VSO) Sheets Autopilot (11/07/2026)
- Menambahkan fungsi applyReplacements di runVisualStage pada sheets-autopilot-worker.js untuk memetakan visual overrides (demografi, pakaian, cahaya) sebelum dikirim ke G-Labs.
- Menambahkan penanganan placeholder [MANDATE 29 - 3-Point Character Lock] pada applyReplacements di scheduler-processors.js.
- Mendukung override wardrobe color dinamis berbasis baris Google Sheets pada autopilot worker.
- Menyelaraskan templat prompt visual T2V dan T2I agar 100% konsisten antara background scheduler web app dan autopilot.

## V10.11.2 — Integrasi TikTok Safe Voiceover Audit & Laporan Kepatuhan (11/07/2026)
- Menambahkan kolom enable_vo_audit pada campaigns, serta original_voiceover, tiktok_safe_voiceover, compliance_status, compliance_score, compliance_log_json, selected_vo_version pada tabel campaign_items di database SQLite.
- Membuat backend helper lib/tiktok-compliance-service.js untuk mengeksekusi model Gemini-2.5-Flash dengan system prompt aturan kebijakan medis/periklanan TikTok Shop.
- Menambahkan toggle audit patuh pada form pembuatan kampanye RE & OPC.
- Menghubungkan skeduler processReAnalyzer & processPillarGenerator untuk memicu audit patuh dan menunda pre-render T2I agar user dapat meninjau di Workbench.
- Memperbarui halaman Workbench RE & OPC untuk menampilkan ringkasan skor risiko, verdict, serta segment tab toggle naskah voiceover (Orisinal vs Audit).

## V10.11.1 — Penyelarasan UX RE Campaign Massal Tanpa Modal (11/07/2026)
- Menghapus tombol modal Buat RE Massal dari header halaman.
- Mengintegrasikan mode produksi massal sebagai tab switcher (Single/Mass) di dalam form utama.
- Memindahkan drag-and-drop file uploader dan preview tabel baris ke Accordion Section 1.
- Menyatukan submit handler form utama agar otomatis memicu handleMassSubmit jika mode massal aktif.
- Menghilangkan showMassModal yang menutupi konfigurasi agar pengguna bebas menyetel parameter global.

## V10.11.0 — RE Campaign Massal dengan JIT Product Bridging (11/07/2026)
- Menambahkan kolom product_url pada tabel re_campaign_items untuk product bridging dinamis per baris.
- Mendukung parameter array objek pada addReCampaignItems untuk menyimpan product_url dari file CSV.
- Menyelaraskan skeduler processReAnalyzer & processReGlabs agar melakukan lookup dan override data produk per baris secara dinamis.
- Membuat API bulk ingestion baru /api/v2/re-campaigns/bulk untuk menangani pembuatan RE Campaign massal.
- Menyediakan berkas template CSV re_mass_template.csv yang kompatibel dengan Sheets Autopilot.
- Menyediakan UI uploader drag-and-drop & dialog parsing CSV massal di halaman RE Campaigns.

## V10.10.10 — Penambahan Fitur Unduh Template CSV pada UI OPC Mass (11/07/2026)
- Menyediakan tautan unduhan langsung berkas template CSV minimalis (opc_mass_template.csv) pada kotak petunjuk bantuan halaman pembuatan kampanye massal Organic Pillar Campaign.
- Mengimplementasikan stopPropagation pada aksi klik tombol unduhan untuk menghindari pemanggilan dialog file uploader yang mengganggu kenyamanan pengguna.

## V10.10.9 — Penyediaan Panduan & Template CSV Minimalis OPC Mass (11/07/2026)
- Memperbarui teks petunjuk bantuan pengunggahan berkas pada UI pembuatan kampanye OPC Mass (app/pillar-campaigns/page.js) agar merekomendasikan format minimalis 4 kolom wajib.
- Membuat berkas template CSV contoh minimalis templates/opc_mass_template.csv yang berisi 4 kolom: Pilar Konten, Hook, Visual Action, dan link_product.
- Menyediakan dokumen panduan teknis sot/global/opc_mass_bridging_guide.md yang menjelaskan alur pengisian kolom dan pemanfaatan JIT Sourcing dengan database caching.

## V10.10.8 — Penyelarasan JIT Sourcing & Alias Kolom Produk OPC Mass (11/07/2026)
- Menambahkan pemeriksaan database cache product_extractions pada skeduler sourcing OPC Mass (processRowProductSourcing) sebelum melakukan Playwright scraping guna menghemat kuota API Gemini dan performa server.
- Memperluas daftar pencocokan alias nama kolom produk pada parser berkas matriks konten client-side OPC Mass agar 100% kompatibel dan selaras dengan Sheets Autopilot.

## V10.10.7 — Perbaikan Syntax Error Illegal Continue di campaign-scheduler.js (11/07/2026)
- Memperbaiki syntax error "Illegal continue statement: no surrounding iteration statement" di lib/campaign-scheduler.js dengan membuka kembali loop iterasi utama currentItem yang terputus akibat penutupan kurung kurawal.

## V10.10.6 — Penyelarasan Alur Kerja (Workflow Status) RE & OPC Campaign (11/07/2026)
- Menambahkan pembaruan otomatis workflow_status menjadi 'completed' pada database SQLite untuk item OPC Campaign yang telah selesai diproduksi.
- Membatasi status 'Queue for TTS' pada UI detail RE Campaign agar hanya muncul jika pengguna telah memberikan persetujuan produksi (workflow_status === 'production_processing').
- Menambahkan status jeda review '⏸️ Fase 2 : Paused (Ready for Review)' pada UI detail RE Campaign untuk menggantikan 'Queue for TTS' sebelum disetujui.
- Menyelaraskan teks status jeda review pada UI detail OPC Campaign dari 'Paused (Review)' menjadi 'Paused (Ready for Review)'.

## V10.10.5 — Perbaikan Syntax Error Redeclared Variable 'headers' pada RE Campaign (11/07/2026)
- Memperbaiki syntax error "Identifier 'headers' has already been declared" pada berkas lib/scheduler-processors.js yang menghentikan proses npm run build pada server produksi.
- Mengubah nama variabel destructuring pencarian baris menjadi sheetHeaders untuk menghindari konflik scope dengan variabel headers tingkat modul.

## V10.10.4 — Perbaikan Pengisian asset_url Share Folder pada RE & OPC (11/07/2026)
- Memperbaiki pengisian kolom asset_url pada Google Sheet agar menggunakan URL publik share folder (Nextcloud) atau URL folder (Google Drive) alih-alih direct URL file video.
- Menggunakan getOrCreatePublicShareLink untuk Nextcloud pada processReFfmpeg (RE) dan processPillarFfmpeg (OPC).
- Menyelaraskan driveUrl penyimpanan Google Drive pada OPC agar menggunakan format folder https://drive.google.com/drive/folders/... seperti RE.

## V10.10.3 — Perbaikan Deteksi & Inkrementasi Batch ID pada RE Campaign (11/07/2026)
- Memperbaiki bug pembentukan Batch ID duplikat (-001) di mana skeduler RE salah membaca data di Kolom B (url_source) pada tab CAMPAIGN_RE.
- Mengimplementasikan deteksi dinamis letak kolom batch_id berdasarkan pembacaan header baris pertama (CAMPAIGN_RE!1:1) sebelum melakukan pencarian Batch ID lama.
- Melakukan verifikasi keamanan logika Batch ID pada menu OPC (Ideation!A:B) dan memastikan bahwa OPC bebas dari bug ini.

## V10.10.2 — Perbaikan Scope Database Client pada Skeduler RE Campaign (11/07/2026)
- Menyelesaikan runtime error "db is not defined" pada fungsi processReAnalyzer dengan memindahkan inisialisasi database client db = getDb() ke luar cakupan blok if (itemId) agar dapat diakses dari scope utama fungsi.
- Memulihkan kesuksesan eksekusi parser visual_overrides_json untuk mode sekuensial pakaian (sequential wardrobe style) saat skeduler otomatis berjalan dari antrean background.

## V10.10.1 — Perbaikan Parameter Visual Mode pada Skeduler RE Campaign (11/07/2026)
- Memperbaiki bug pada skeduler processReAnalyzer di mana parameter visual_mode terlewat (tidak dikirimkan) pada pemanggilan buildReverseEngineeringPrompt untuk kampanye non-bridging.
- Memperbarui fallback default visual_mode menjadi "hybrid_lock" pada pemanggilan buildReverseEngineeringBridgePrompt untuk kampanye bridging di skeduler.
- Menjamin Gemini AI memproses instruksi Double-Pass (T2I + I2V) secara utuh untuk seluruh klip pada kampanye RE baru.

## V10.10.0 — Restrukturisasi Layout Visual Mode & Default Hybrid Mode (OPC & RE Campaign) (11/07/2026)
- Memindahkan input select Visual Mode dari Section 3 ke Section 2 (Aesthetics & Visual Settings) pada menu pembuatan kampanye RE dan OPC.
- Mengubah layout Section 2 OPC dari flexbox vertikal 1 kolom menjadi grid 2-kolom dan menyelaraskan urutan fields secara presisi dengan form RE Campaign.
- Menyelaraskan label penamaan input menjadi "Visual Mode" untuk kedua kampanye.
- Mengatur default state visualMode ke "hybrid_lock" pada RE Campaign di frontend form, reset modal, dan fallback backend API.
- Mempertahankan panel upload gambar referensi produk di Section 3 secara kondisional saat Visual Mode diaktifkan sebagai Hybrid Lock.

## V10.9.9 — Peningkatan Prompt Builder & Sanitizer untuk Pencegahan Filter G-Labs (10/07/2026)
- Menambahkan 4 Aturan Anti-Rejection (Zero Tolerance) ke system prompt kampanye OPC (buildOrganicPillarPrompt) untuk mencegah penolakan filter keamanan G-Labs (PUBLIC_ERROR_AUDIO_FILTERED).
- Mengintegrasikan pembentukan Negative Prompt anatomi dinamis berdasarkan gaya visual kampanye OPC (mencegah penambahan negative cgi/anime/cartoon jika gaya visual yang dipilih adalah Anime atau 3D Claymation).
- Meningkatkan fungsi pasca-proses sanitizer (sanitizeI2vPrompt) untuk menyaring kata-kata cairan sensitif tambahan dan membuang kata-kata audio sensitif secara otomatis dari prompt dan negative prompt.

## V10.9.8 — Implementasi Accordion Aset Klip di Detail Kampanye OPC & RE (10/07/2026)
- Menambahkan perilaku Accordion pada daftar Aset Klip di halaman detail kampanye OPC dan RE.
- Card Aset Klip #1 terbuka secara default, sedangkan klip-klip lainnya tertutup untuk menghemat ruang vertikal.
- Membuka salah satu card klip akan otomatis menutup card klip lain yang sedang terbuka.
- Menambahkan indikator chevron (▼/▶) dan visual hover cursor pointer pada header card.

## V10.9.7 — Perbaikan Inisialisasi API Google Sheets di OPC FFmpeg Stage (10/07/2026)
- Menyelesaikan ReferenceError: sheets is not defined pada fungsi processPillarFfmpeg dengan menginisialisasi client Google Sheets API secara benar menggunakan getAuthorizedClient().
- Memulihkan penulisan otomatis pipeline_status ke Completed, drive_link ke asset_url, dan processed_at ke sheet CAMPAIGN_OPC saat tahap FFmpeg selesai.

## V10.9.6 — Pemindahan Start Frame Cloud Upload & Resolusi Double Upload OPC/RE (10/07/2026)
- Memindahkan proses upload image start frame T2I dari tahap visual generation ke tahap akhir (FFmpeg/Upload Stage) di menu RE dan OPC.
- Menghapus kode upload cloud langsung dari fungsi downloadAndUploadPillarClip dan downloadAndUploadReClip untuk mencegah double upload klip individual.
- Menambahkan sinkronisasi upload klip individual dan image start frame ke Google Drive dan Nextcloud secara terpusat pada tahap akhir.
- Penyelarasan tata nama file start frame di cloud menjadi format [BatchID]_start_frame_[Index].png.

## V10.9.5 — Penyelarasan Aturan Penamaan File & Folder Cloud (10/07/2026)
- Menyelaraskan nama video final hasil muxing FFmpeg menjadi [BatchID]_video_final.mp4 di menu RE Campaign, OPC, dan Sheets Autopilot.
- Menyelaraskan nama video clip individual menjadi [BatchID]_video_clip_[Index].mp4.
- Menyelaraskan nama audio clip individual menjadi [BatchID]_audio_clip_[Index].mp3/wav.
- Menyelaraskan nama naskah markdown menjadi [BatchID]_naskah.md di menu OPC dan Sheets Autopilot.
- Menyelaraskan nama gambar produk menjadi [BatchID]_product_image.png di menu OPC.
- Menambahkan file cadangan naskah.md di Sheets Autopilot untuk mempertahankan backward compatibility.

## V10.9.4 — Fix JSX Fragment Syntax Error in Sheets Autopilot page (10/07/2026)
- Memperbaiki kesalahan sintaksis tag fragment JSX (<> / </>) pada dropdown sheets-autopilot/page.js akibat penghapusan Model Pakaian Pria Kaukasia

## V10.9.3 — Clean up Basic Non-Color Wardrobe Options for Caucasian Male VSO (10/07/2026)
- Menghapus pilihan model pakaian dasar tanpa warna (casual flannel, smart oxford, suit, knit, denim, hoodie, linen) dari dropdown UI untuk mencegah inkonsistensi warna
- Memastikan VSO Pria Kaukasia hanya menyajikan 10 preset warna maskulin premium secara penuh di seluruh antarmuka dropdown

## V10.9.2 — Add VSO Male Color Presets and Scheduler Random/Sequential Logic (10/07/2026)
- Menambahkan 10 preset warna pakaian maskulin baru khusus untuk subjek Pria Kaukasia (VSO) di prompts.js
- Menyesuaikan logika acak (random) dan berurutan (sequential) pada backend scheduler (scheduler-processors.js) agar menggunakan 10 preset warna baru
- Memperbarui antarmuka dropdown select wardrobe pada re-campaigns, pillar-campaigns, recipe-labs, multiplier-lab, dan sheets-autopilot

## V10.9.1 — Fix Sheets Autopilot Storyboard Resume Inheritance Logic (09/07/2026)
- Memperbaiki logika resume storyboard pada sheets-autopilot-worker.js agar tidak mewarisi array kosong "[]" dari pekerjaan gagal sebelumnya saat auto-retry dijalankan

## V10.9.0 — Fix Sheets Autopilot Storyboard Generation for RE Campaigns (09/07/2026)
- Menambahkan adapter kompatibilitas (compatibility mapper) di sheets-autopilot-worker.js untuk mengonversi format new_video_plan ke format storyboard/voiceover
- Memperbaiki kegagalan pemrosesan baris Sheets Autopilot yang menggunakan template RE campaign karena storyboard terdeteksi kosong

## V10.8.9 — Fix JSX Nesting Closure in OPC Detail Page (09/07/2026)
- Memperbaiki kesalahan penutupan tag div (nesting JSX) pada fungsi renderStoryboards di app/pillar-campaigns/[id]/page.js

## V10.8.8 — Fix OPC Detail Prompts UI & Visual Mode Fallback (09/07/2026)
- Memperbarui halaman detail OPC untuk menampilkan prompt T2I dan I2V pada seluruh klip jika visual_mode kampanye adalah hybrid_lock (tidak terbatas pada klip bridge saja)
- Menampilkan pratinjau start frame T2I dari array t2i_images_json secara dinamis untuk seluruh klip di halaman detail OPC
- Mengintegrasikan penyaringan kunci keluaran parser di scheduler-processors.js untuk membuang kunci prompt yang tidak sesuai secara otomatis berdasarkan visual_mode (menghilangkan redundansi data)

## V10.8.7 — Fix Remaining SWC Compilation Errors in prompts.js (09/07/2026)
- Menghapus seluruh sisa backslash eskapis pada placeholder template literal di buildReverseEngineeringPrompt dan buildReverseEngineeringBridgePrompt untuk mencegah error parsing lexer SWC (Unterminated string constant) secara menyeluruh

## V10.8.6 — Fix SWC Compilation Error in prompts.js (09/07/2026)
- Menghilangkan backslash eskapis pada placeholder template literal di buildOrganicPillarPrompt untuk mencegah error parsing lexer SWC (Unterminated string constant)

## V10.8.5 — Fix OPC Campaign Prompt Generator (Redundant T2V & SFX Issue) (09/07/2026)
- Mengintegrasikan opsi sfx_setting ke dalam generator prompt OPC buildOrganicPillarPrompt
- Dinamisasi segmen [LAYER 3: SFX] dan penambahan aturan peniadaan SFX secara ketat jika mode Without SFX diaktifkan pada OPC
- Menghilangkan redundansi keluaran t2v_prompts pada mode visual hybrid_lock dengan mematikan segmentasi rules dan format JSON output yang bersangkutan

## V10.8.4 — Implement SFX Setting Option (With/Without SFX) for OPC and RE Campaigns (09/07/2026)
- Menambahkan kolom sfx_setting pada tabel re_campaigns dan re_pillar_campaigns dengan nilai default 'without_sfx'
- Memperbarui parser route handler API v2 untuk OPC dan RE agar memproses dan menyimpan parameter sfx_setting
- Menambahkan dropdown select SFX Setting pada accordion Basic Creative Strategy di form pembuatan kampanye (halaman OPC dan RE)
- Menambahkan badge SFX (Tanpa SFX / Dengan SFX) pada panel detil halaman kampanye
- Mengintegrasikan parameter sfx_setting ke dalam scheduler processor dan prompts builder (buildReverseEngineeringPrompt & buildReverseEngineeringBridgePrompt)
- Dinamisasi instruksi prompt I2V dan T2V untuk meniadakan segmen LAYER 3: SFX serta menyertakan instruksi peniadaan bunyi/SFX jika opsi Tanpa SFX dipilih

## V10.8.3 — Fix Nextcloud target folder path resolution in scheduler and route handlers (09/07/2026)
- Menambahkan helper getCampaignNextcloudTargetFolder untuk mendeteksi campaign.nextcloud_parent_folder dan melakukan fallback ke global setting nextcloud_target_folder
- Memperbarui penentuan parentFolder pada 14 lokasi di scheduler-processors.js agar menghormati parent folder unik dari kampanye
- Memperbarui penentuan targetFolder pada route handler export-markdown untuk Organic Pillar Campaign (OPC) dan Reverse Engineering (RE)

## V10.8.2 — Implement dynamic prompts format and output schemas for OPC and RE campaigns based on visual_mode (09/07/2026)
- Dinamisasi skema JSON output dan instruksi buildOrganicPillarPrompt agar hanya menghasilkan field prompts visual yang relevan dengan visual_mode (hybrid_lock / pure_t2v)
- Dinamisasi skema new_video_plan dan visualModeInstructions pada buildReverseEngineeringPrompt & buildReverseEngineeringBridgePrompt untuk mencegah Gemini menghasilkan prompt t2v_prompts/t2v_prompt redundan saat mode hybrid_lock aktif

## V10.8.2 — Implement dynamic prompts format and output schemas for OPC and RE campaigns based on visual_mode (09/07/2026)
- Dinamisasi skema JSON output dan instruksi buildOrganicPillarPrompt agar hanya menghasilkan field prompts visual yang relevan dengan visual_mode (hybrid_lock / pure_t2v)
- Dinamisasi skema new_video_plan dan visualModeInstructions pada buildReverseEngineeringPrompt untuk mencegah Gemini menghasilkan prompt t2v_prompts/t2v_prompt redundan saat mode hybrid_lock aktif

## V10.8.1 — Fix export-markdown routes to use unique campaign folder structure and align UI to Sync to Cloud (09/07/2026)
- Memperbarui penentuan path folder cloud pada API export-markdown (OPC, RE, IFC) agar sesuai dengan struktur folder unik getCampaignParentFolderName
- Memperbaiki self-healing spreadsheet pada OPC agar membuat tab CAMPAIGN_OPC dengan kolom yang tepat, bukan RE Results
- Mengubah tombol Sync to Google Drive pada halaman detil kampanye menjadi Sync to Cloud untuk fleksibilitas multi-storage (Nextcloud & Drive)

## V10.8.0 — Redirect storyboard upload urls to asset_url and skip markdown_url (09/07/2026)
- Memindahkan penulisan tautan cloud storyboard dari kolom markdown_url ke kolom asset_url (link folder batch)
- Menghapus penulisan/pembaruan kolom markdown_url sepenuhnya pada skeduler RE, OPC, dan autopilot worker

## V10.7.9 — Unify and restructure campaign asset folders (OPC & RE) (09/07/2026)
- Menyatukan folder penyimpanan cloud (Google Drive & Nextcloud) di bawah folder induk unik {OPC/RE}_{CampaignName}_{paddedCampaignId}
- Mengelompokkan seluruh aset (.md naskah, .mp3 voiceover, .mp4 video) di bawah subfolder batch_id yang sesuai
- Mengunggah gambar start frame (T2I) ke folder batch yang bersangkutan saat generasi visual G-Labs

## V10.7.8 — Fix Campaign Variable Initialization in processPillarGlabs (09/07/2026)
- Menambahkan deklarasi dan inisialisasi variabel "campaign" pada Phase 1 processPillarGlabs
- Mengatasi runtime error "Cannot access 'b' before initialization" yang mematikan scheduler saat melakukan polling dan progresif upload klip video

## V10.7.7 — Align OPC Video Clip Filename Formats for Cloud Providers (09/07/2026)
- Menyelaraskan penamaan file video klip individual pada menu OPC (downloadAndUploadPillarClip) antara Google Drive dan Nextcloud agar konsisten menggunakan format "OPC-[CampaignName]-[PaddedIndex]-Clip-[ClipIndex].mp4"
- Memastikan keselarasan penuh sesuai spesifikasi Cloud Storage Configuration

## V10.7.6 — Fix OPC Storyboard Generation Cloud Storage Support (09/07/2026)
- Menyelaraskan proses unggah naskah markdown dan gambar produk di tahapan OPC Storyboard Generator (processPillarGenerator) agar sepenuhnya mendukung Cloud Storage Configuration (Nextcloud & Google Drive)
- Memastikan bahwa ketika pengguna memilih Nextcloud di menu settings, riset storyboard dan gambar produk diunggah langsung ke Nextcloud

## V10.7.5 — Progressive Cloud Uploads for OPC and RE Pipelines (09/07/2026)
- Memindahkan proses upload file audio (TTS) agar langsung diunggah ke Google Drive / Nextcloud sesaat setelah file audio selesai dibuat
- Merefaktor logika polling G-Labs agar mendownload dan mengunggah video klip secara progresif per klip yang selesai, tanpa harus menunggu seluruh klip selesai (mencegah kehilangan kemajuan jika salah satu klip gagal)
- Memastikan status visual_clip_paths di database terupdate secara bertahap saat setiap klip selesai didownload

## V10.7.4 — OPC Micropacing Template Standardization (09/07/2026)
- Menstandardisasi format micropacing pada OPC Prompt Builder agar terbagi rata menjadi 4 segmen berdurasi total 8 detik
- Mengubah templat instruksi i2v_prompt dan t2v_prompt serta contoh output strict JSON di lib/prompts.js untuk menyertakan durasi penuh dari 00:00 hingga 00:08
- Mencegah Gemini AI melakukan halusinasi/improvisasi durasi acak secara otomatis

## V10.7.3 — OPC & RE Clipboard Fallback & Failed Production Editability (09/07/2026)
- Menambahkan fungsi pembantu writeToClipboard dengan fallback document.execCommand untuk menjamin fungsi salin berjalan normal pada lingkungan HTTP / Tailscale di server produksi
- Mengubah logika isReadOnly agar membuka akses edit naskah/prompt dan menampilkan tombol Simpan Perubahan jika status kampanye sedang diproses tetapi terdapat sub-tahap yang failed
- Memperbarui tombol salin pada storyboard Tab 2 untuk menggunakan writeToClipboard fallback helper

## V10.7.2 — OPC & RE Storyboard Save Draft Button & Retry Workflow (09/07/2026)
- Menambahkan backend support parameter only_save di endpoint approve/route.js (OPC & RE) untuk menyimpan draft tanpa memicu antrean produksi secara otomatis
- Menampilkan tombol 💾 Simpan Perubahan (Save Draft) di samping tombol Approve pada halaman detail Workbench (OPC & RE)
- Memfasilitasi alur self-healing: User dapat edit prompt yang ditolak (failed) di textarea -> Save Draft -> Retry 🔄 pada Workbench

## V10.7.1 — OPC & RE Prompt Editing, Copy Buttons & Safety Builders (09/07/2026)
- Menampilkan dan memisahkan bidang teks prompt T2V dan I2V secara bebas pada Tab 2 halaman detail kampanye OPC
- Menyediakan tombol salin (📋 Salin) pada seluruh bidang input teks/naskah di Tab 2 detail kampanye OPC untuk kemudahan kelola manual
- Menambahkan pengesahan pengesetan teks kosong pada T2V RE campaign agar tetap boleh disunting jika kosong
- Menyuntikkan Critical Safety Rule di 5 tempat lib/prompts.js untuk melarang penggunaan suara vokal non-verbal manusia (sigh/gasp/moan) pada layer SFX guna menghindari filter Veo

## V10.7.0 — OPC & RE Campaign Voiceover Validation Guardrails (09/07/2026)
- Menambahkan pengesahan (validation check) naskah suara (VO) kosong pada halaman detail kampanye OPC dan RE sebelum diluluskan (approve)
- Menghentikan proses kelulusan dan memaparkan amaran popup jika terdapat klip yang tidak mempunyai naskah VO manakala fitur TTS aktif

## V10.6.9 — OPC Scheduler Logs Clean Up for Paused Items (08/07/2026)
- Menghapus log status paused review berulang pada loop skeduler OPC untuk menghindari polusi dan penumpukan file log sistem

## V10.6.8 — OPC Campaign Generator Migration to Gemini 3.5 Flash (08/07/2026)
- Migrasi proses penjanaan strategi kreatif kampanye OPC (processPillarGenerator) menggunakan model gemini-3.5-flash secara lalai
- Mengintegrasikan generateContentFlexible untuk menyediakan sokongan fallback automatik ke gemini-2.5-flash jika berlaku ralat/kesesakan pada model utama

## V10.6.7 — OPC Mass Configurations, Spreadsheet ID Sanitization & Status Fix (08/07/2026)
- Menyelesaikan gap konfigurasi pada pembuatan OPC Mass (Spreadsheet ID, Nextcloud Folder, dan Durasi Transisi) agar tersinkronisasi penuh
- Menambahkan utilitas extractSpreadsheetId untuk membersihkan tautan link Google Sheets menjadi ID murni (44 karakter) pada backend API
- Memperbaiki urutan prioritas pemetaan status Fase 2 di Workbench agar item dalam review tetap berstatus Paused (Review) meskipun upload_status completed

## V10.6.6 — VSO Consistency, Wardrobe Preset Expansion & Auto-Sheets OPC (08/07/2026)
- Menambahkan post-processing regex replacement di backend scheduler untuk memastikan placeholder VSO ([Wardrobe Lock], dll.) diganti 100% konsisten
- Menambahkan 3 preset kemeja kasual baru untuk subjek Pria Kaukasia (total menjadi 7 jenis pakaian, maks 1 formal)
- Menambahkan opsi VSO Sequential (urut per baris) pada seluruh dropdown wardrobe pakaian
- Menghapus syarat upload_spreadsheet pada kampanye OPC sehingga penulisan spreadsheet baru/lama selalu berjalan secara otomatis (default)

## V10.6.5 — OPC Campaigns Custom Instructions Override Fix (08/07/2026)
- Memperbaiki logika override custom_instruction pada OPC Massal agar tidak menimpa instruksi kustom global jika data baris CSV kosong

## V10.6.4 — OPC Campaigns T2I Failure Toleration (08/07/2026)
- Menghapus validasi kegagalan T2I (start frame) mutlak sehingga baris tetap masuk ke review kreatif meskipun ada gambar yang gagal generated

## V10.6.3 — OPC Campaigns Google Sheets Caption Tab Rename to Captions (08/07/2026)
- Menyelaraskan nama tab Google Sheets untuk caption pada kampanye OPC menjadi Captions (sebelumnya Caption)

## V10.6.2 — OPC Campaigns Strict Sequential Fase 1 and T2I Validation (08/07/2026)
- Menambahkan validasi kegagalan T2I (start frame) pada processPillarGenerator sehingga baris ditandai failed jika ada gambar gagal
- Memperketat pengecekan prevItemsInFase1 pada skeduler agar baris N hanya mulai jika seluruh baris sebelumnya berstatus completed

## V10.6.1 — OPC Campaign Items Action Buttons Cleanup (08/07/2026)
- Menghapus tombol aksi tambahan (Nextcloud, Video, GDrive, dan FB Draft) pada kolom Actions tabel item OPC
- Menyisakan hanya tombol Detail untuk memperluas baris detail workbench

## V10.6.0 — Asynchronous Row-by-Row Processing in OPC Campaigns Scheduler (08/07/2026)
- Memodifikasi loop skeduler OPC Campaign dari pencarian baris tunggal menjadi iterasi seluruh baris secara paralel/asinkron
- Menambahkan pengecekan keselarasan Fase 1 agar pembuatan naskah/storyboard tetap berjalan berurutan/sekuensial
- Mengizinkan baris berikutnya memproses Fase 1 segera setelah baris sebelumnya menyelesaikan Fase 1 (tidak perlu menunggu Fase 2 selesai)

## V10.5.9 — OPC Mass Production CSV Parser Alias Correction (08/07/2026)
- Menambahkan alias pilar_content dan pilar content ke parser kolom content_pillar

## V10.5.8 — OPC Mass Production CSV Parser and Preview Layout Fix (08/07/2026)
- Menjadikan pencocokan kolom/header pada parser CSV/xlsx bersifat case-insensitive dan mendukung berbagai alias
- Memperbaiki keterisian kolom Pilar Konten, Hook, dan kolom lainnya saat membaca file CSV
- Menambahkan pengecekan kondisional isBridgingActive pada kolom Produk/URL di tabel pratinjau

## V10.5.7 — OPC Campaign Hook-based Dynamic Row Resolution (08/07/2026)
- Menambahkan fungsi helper findOpcRowByHook untuk mencocokkan hook secara dinamis pada tab CAMPAIGN_OPC
- Mengintegrasikan pencarian baris berbasis hook pada Fase 1 dan Fase 2 scheduler OPC
- Menulis kolom batch_id, pipeline_status, markdown_url, asset_url, dan processed_at
- Menghubungkan public link folder aset Nextcloud/Drive secara otomatis ke kolom asset_url

## V10.5.6 — OPC Scheduler Visual Mode and Delay Alignment (08/07/2026)
- Menyelaraskan nama berkas start frame menggunakan awalan opc_start_frame_
- Mengubah isHybridLockClip agar mendeteksi hybrid_lock untuk seluruh klip pada pembuat video G-Labs
- Menambahkan jeda acak 10-20 detik di antara pengiriman tugas video ke webhook

## V10.5.5 — OPC & RE Campaign UI Alignments and OPC T2I Pre-rendering (08/07/2026)
- Menyelaraskan card kampanye OPC agar menampilkan info Jumlah Konten & Progress saja
- Mengganti kolom Pipeline Status OPC dengan informasi Fase tunggal (mirip RE)
- Mengubah field input Video DNA OPC dari select dropdown menjadi text input
- Mengatur tata letak Workflow Settings OPC menjadi 1 kolom vertikal dan hanya tampil di Tab Storyboard
- Menambahkan Tab 4 System Log pada halaman RE campaigns
- Mengupdate instruksi model prompts agar visual mode hybrid_lock OPC mengunci seluruh klip dengan T2I + I2V
- Mengimplementasikan pre-rendering T2I JIT pada Fase 1 OPC untuk pre-generating start-frames

## V10.5.4 — OPC Campaign Database Migration for Bridging Duration (08/07/2026)
- Menambahkan safe database migration untuk kolom bridge_duration_clips pada tabel pillar_campaigns di SQLite
- Menghindari error saat pembuatan campaign OPC ketika posisi bridging produk tidak diaktifkan

## V10.5.3 — Gemini Integration for Product Bridging Duration in OPC & RE (08/07/2026)
- Mengintegrasikan parameter bridge_duration_clips ke dalam prompt Gemini AI pada model dekonstruksi RE dan OPC
- Menyempurnakan logika productEndClip dan sandwichReturnText saat bridge_duration_clips bernilai 0 (sisa seluruh klip)
- Memastikan pemetaan database dan API terintegrasi penuh untuk Durasi Bridging Produk (Klip)

## V10.5.2 — Product Bridging Duration Settings in OPC & RE (08/07/2026)
- Menambahkan konfigurasi Durasi Bridging Produk (Klip) pada Section 3 OPC Campaign
- Mengatur nilai default Durasi Bridging Produk (Klip) menjadi 1 klip untuk OPC Campaign
- Mengubah nilai default Durasi Bridging Produk (Klip) menjadi 1 klip untuk RE Campaign
- Melakukan pemetaan kolom db bridge_duration_clips untuk create & update campaign

## V10.5.1 — OPC UI Layout Refinement for Visual Settings (08/07/2026)
- Memindahkan input Jumlah Klip Video (N) dari Section 3 ke Section 2 (Aesthetics & Visual Settings)
- Mengubah tata letak UI Section 2 (Aesthetics) menjadi 1 kolom vertikal agar selaras dengan RE Campaign
- Menghapus input Jumlah Klip Video dari Section 3 dan menyesuaikan form-group transisi promosi

## V10.5.0 — Refinements OPC Mass Campaign & Google Sheets Sync (08/07/2026)
- Menambahkan penanganan OPC Mass Campaign jika Product Bridging tidak aktif (bridging_mode = 0)
- Menyimpan target_spreadsheet_id, nextcloud_parent_folder, dan fb_draft_mode pada API bulk creation
- Standardisasi format batch ID OPC: OPC-[campaignCode]-[dateStr]-[paddedIndex]
- Standardisasi penamaan folder Nextcloud/Drive dan file output hasil render
- Integrasi Google Sheets uploader untuk OPC (tab CAMPAIGN_OPC, Storyboard, Voiceover, Prompt, Caption)

## V10.4.4 — OPC Campaign Custom Instructions & Read-Only display (08/07/2026)
- Menambahkan input field **Custom Instruction (Opsional)** pada panel pembuatan kampanye OPC di bawah Basic Creative Strategy.
- Menampilkan instruksi khusus yang dideklarasikan oleh pengguna pada Fase 1 tab **Konsep Awal & Product** di halaman detail kampanye jika data tersebut tersedia.

## V10.4.3 — OPC Campaign Visual Style Dropdown & Prompt Tuning (08/07/2026)
- Menyelaraskan opsi dropdown **Visual Style** pada pembuatan OPC Campaign dengan RE Campaign (Cinematic, UGC, Macrophotography).
- Memperbarui sistem prompt (`buildOrganicPillarPrompt` di `lib/prompts.js`) untuk menyuntikkan instruksi gaya visual khusus secara dinamis berdasarkan opsi terpilih agar ditaati oleh Gemini AI.

## V10.4.2 — OPC Campaign Basic Settings 1-Column Layout (08/07/2026)
- Merestrukturasi antarmuka bagian **Basic Creative Strategy** pada form pembuatan OPC Campaign dari layout kolom ganda (grid flex) menjadi 1 kolom vertikal lurus untuk keselarasan dengan RE Campaign.

## V10.4.1 — OPC Campaign Creation Settings Refinement (08/07/2026)
- Menambahkan input field Google Spreadsheet ID opsional ke bagian Basic Settings pada form pembuatan OPC Campaign untuk integrasi tracking spreadsheet otomatis.
- Menghapus Accordion Section 5 (Workflow & Audio Settings) dari form pembuatan OPC Campaign, memindahkan konfigurasi workflow produksi sepenuhnya ke Fase 2 detail Workbench.

## V10.4.0 — Refactoring OPC Campaign ke Premium V2 Workbench (08/07/2026)
- Mengimplementasikan alur kerja **2-Phase Workflow** untuk **Organic Pillar Campaign (OPC)** secara penuh selaras dengan alur kerja RE Campaign.
- **Fase 1 (Asset & T2I Generation)**: Sourcing, Gemini storyboard plan, Video DNA metadata extraction, dan T2I start frame generation. Scheduler otomatis melakukan jeda (pause) setelah Fase 1 selesai.
- **Fase 2 (Production & Rendering)**: Integrasi generator TTS (MiniMax & Gemini), video generator G-Labs (Veo & Kling), serta FFmpeg muxing.
- **Antarmuka Premium V2 Workbench**: Menyediakan halaman detail Workbench dengan 4 tab interaktif (Konsep Awal & Produk, Storyboard & Rencana Visual + Social Captions, Video DNA, System Log).
- Menerapkan tombol persetujuan interaktif ("Approve & Proceed to Production"), regenerasi T2I per klip dan batch (Fase 1 start frame), Re-FFMPEG, serta draft penerbitan Facebook Page.

## V10.3.7 — Fallback Otomatis T2I G-Labs (08/07/2026)
- Menerapkan mekanisme fallback otomatis ke model `nano_banana_2` jika model utama `nano_banana_pro` mengalami error kuota harian habis (`Daily image quota exhausted`).
- Mengimplementasikan penanganan secara transparan (Transparent Interceptor) di dalam `lib/webhook-client.js` yang mendeteksi kegagalan kuota baik di fase submission (POST) maupun polling status (GET).
- Menghubungkan pelacakan tugas asli ke tugas baru melalui pemetaan memori sehingga transparan sepenuhnya bagi caller (scheduler, API adegan, dan UI).

## V10.3.6 — Pilihan Konfigurasi Pola T2I Webhook (08/07/2026)
- Menambahkan konfigurasi global `Pola T2I (Start Frame)` (pilihan Threading vs Sequential) pada halaman Settings untuk mengatur metode pengiriman prompt ke G-Labs saat kampanye pertama kali dijalankan.
- Mengintegrasikan logika T2I Threading (kirim sekuensial dengan jeda, pantau serentak) dan Sequential (kirim, tunggu selesai, jeda, ulangi) ke pemrosesan awal kampanye RE di `processReAnalyzer`.
- Menyeragamkan jeda aman pengiriman prompt menjadi 10-20 detik di antara setiap adegan/klip untuk kedua pola guna menghindari rate limit webhook.

## V10.3.5 — Regenerasi Start Frame Per Baris Kampanye (08/07/2026)
- Menambahkan kolom `regenerate_start_frames_status` dan `regenerate_start_frames_progress` ke `re_campaign_items` untuk melacak status dan progres regenerasi start frame per baris.
- Membuat endpoint API `POST /api/v2/re-campaigns/items/[itemId]/regenerate-start-frames` untuk menjalankan proses regenerasi start frame secara asinkron di latar belakang.
- Menerapkan jeda aman acak 10-20 detik di antara pengiriman prompt klip ke webhook G-Labs untuk menghindari penumpukan dan rate limit.
- Menambahkan tombol "Regenerate All Start Frames" di panel workspace storyboard yang di-expand, sejajar secara horizontal dengan judul Grid Preview.
- Mengintegrasikan progres real-time hasil polling 8 detik pada tombol tersebut.

## V10.3.4 — Added Dynamic Routes for Start Frames & Recipes Uploads (07/07/2026)
- Menambahkan route dinamis `/uploads/start_frames/[filename]` dan `/uploads/recipes/[filename]` untuk menyajikan berkas unggahan baru secara real-time dari disk tanpa tertahan oleh cache aset statis Next.js di mode produksi.

## V10.3.3 — Increased T2I Polling Timeout (07/07/2026)
- Meningkatkan batas maksimal polling (timeout) saat regenerasi gambar T2I dari 60 detik menjadi 150 detik (2.5 menit) untuk mencegah kegagalan unduhan jika antrean/pemrosesan G-Labs memerlukan waktu lebih lama.

## V10.3.2 — Added WSL SQLite Query Option to SOP (07/07/2026)
- Memperbarui panduan SOP inspeksi database produksi pada berkas `AGENTS.md` dengan menyertakan Metode 2: pemeriksaan/modifikasi langsung via utilitas `sqlite3` di dalam WSL remote (`Ubuntu-24.04`) sebagai opsi alternatif yang lebih cepat dan ringan daripada penyalinan `scp`.

## V10.3.1 — Fixed T2I Regenerate Race Condition (07/07/2026)
- Mengatasi masalah *race condition* (tabrakan tulis database) saat melakukan regenerasi T2I secara paralel pada klip storyboard yang berbeda.
- Membungkus proses pembacaan JSON dan penulisan status baru ke dalam transaksi SQLite (`db.transaction()`) yang dijalankan sesaat sebelum update dilakukan, mencegah data saling menimpa.

## V10.3.0 — Production Database Checking SOP (07/07/2026)
- Menambahkan dokumentasi Standar Operasional Prosedur (SOP) untuk melakukan inspeksi database produksi secara aman via SSH/Tailscale ke dalam berkas `AGENTS.md`.
- Panduan ini memastikan AI asisten berikutnya dapat langsung mengetahui cara pengetesan koneksi, penyalinan database ke lokal secara aman (`scp`), query data kampanye/item yang terhenti, dan pembersihan file sementara.

## V10.2.9 — RE Campaign V2.18: Separated T2I Start Frames Grid from Prompts (07/07/2026)
- Merestrukturasi antarmuka tab Storyboard di halaman detail RE Campaign.
- Memisahkan preview gambar hasil T2I ke dalam panel grid CSS khusus di bagian atas.
- Mengatur seluruh field input teks (VO Script, Visual Action, T2V, T2I, I2V) agar tersusun secara horizontal penuh (Full Width) tanpa kolom gambar di sampingnya untuk kenyamanan editing.

## V10.2.8 — RE Campaign V2.17: Autopilot Google Sheets Alignment (07/07/2026)
- Menyelaraskan alur penulisan Google Sheet RE Campaign dengan struktur Sheet Autopilot.
- Menulis metadata dan log pemrosesan ke tab CAMPAIGN_RE, mencocokkan URL source dan memperbarui baris pencocokan paling baru (terbawah).
- Menulis salinan storyboard, voiceover, prompt (tab singular), dan captions ke tab-tab terpisah yang terformat Bold dan Frozen Row 1.
- Memperbarui status Completed dan asset_url pada akhir tahapan FFmpeg.

## V10.2.7 — RE Campaign V2.16: Auto Campaign Resume on Retry/Reset (07/07/2026)
- Menambahkan auto-resume pada kampanye saat tombol Retry atau Reset diklik dengan mengatur status kampanye kembali ke 'running'. Hal ini memastikan scheduler langsung memproses adegan tanpa hambatan status 'completed' pada kampanye.

## V10.2.6 — RE Campaign V2.15: Mitigasi Retry & Reset Item Gagal (07/07/2026)
- Menambahkan tombol aksi 🔄 Retry dan 💥 Reset pada baris adegan yang gagal (failed) di tabel Daftar URL RE Campaign.
- Membuat fungsi retryReCampaignItem dan resetReCampaignItem di lib/db.js.
- Membuat endpoint POST /api/v2/re-campaigns/items/[itemId]/retry dan POST /api/v2/re-campaigns/items/[itemId]/reset.

## V10.2.5 — RE Campaign V2.14: Campaign Code in Batch ID (07/07/2026)
- Memperbarui pola pembentukan Batch ID menggunakan format baru `RE-[CampaignCode]-YYYYMMDD-XXX` untuk menjamin keunikan global antar kampanye berbeda pada hari yang sama.
- Memperbarui fungsi generateREBatchId di lib/export-builder.js serta pemanggilannya di lib/scheduler-processors.js untuk menyertakan campaignName.

## V10.2.4 — RE Campaign V2.13: Dedicated Status Column & Custom Label Mapping (07/07/2026)
- Menambahkan kolom Status terdedikasi di antara kolom URL dan Actions pada tabel Daftar URL RE Campaign.
- Merubah representasi status menjadi badge vertikal bertingkat yang rapi (misal: "Fase 1 : Downloading", "Fase 1 : AI Analyze", "Fase 1 : Generate Start Frame T2I").
- Menambahkan state status analyze_status untuk 'processing' (AI Analyze) dan 'generating_t2i' (Generate Start Frame T2I) pada lib/scheduler-processors.js.

## V10.2.3 — RE Campaign V2.12: Vertical UI Layout & Spreadsheet ID (07/07/2026)
- Desain ulang formulir Basic Creative Strategy (Fase 1) dan panel Workflow & Production Settings (Fase 2) menjadi 1 kolom vertikal demi kerapian visual.
- Menambahkan field Google Spreadsheet ID opsional pada pembuatan kampanye RE agar pengguna dapat menargetkan spreadsheet yang sudah ada.

## V10.2.2 — RE Campaign V2.11: Nextcloud Asset Upload Workflow (06/07/2026)
- Menambahkan workflow otomatis setelah proses FFmpeg rendering selesai pada RE Campaign untuk mengunggah naskah.md, video per klip, audio per klip, dan video final ke Nextcloud.
- Mengatur default folder induk target Nextcloud ke /MAKNA_Assets/MAKNA_Production_Final jika nextcloud_parent_folder tidak dikonfigurasi.

## V10.2.1 — RE Campaign V2.10: Migration sync_mode Database Column (06/07/2026)
- Menambahkan kolom sync_mode ke skema tabel re_campaigns dan membuat fungsi migrasi aman migrateReCampaignsSyncModeV1021 untuk menambahkan kolom tersebut secara otomatis di database SQLite pengguna.

## V10.2.0 — RE Campaign V2.9: Fix Approve & Proceed Features (06/07/2026)
- Memperbaiki kegagalan fungsional tombol Approve & Proceed dengan menambahkan unwrapping parameter itemId secara asinkron di route API (/api/v2/re-campaigns/items/[itemId]/approve) dan mengganti pemanggilan showToast yang tidak terdefinisi dengan alert di sisi client.

## V10.1.9 — RE Campaign V2.8: Structured Layer Format for T2I Prompts (06/07/2026)
- Menambahkan aturan dan panduan format terstruktur bertingkat (structured layer) 4-layer untuk prompt T2I (start frame) pada buildReverseEngineeringPrompt dan buildReverseEngineeringBridgePrompt.

## V10.1.8 — RE Campaign V2.7: Face Visibility Parity & 4-Segment I2V Micro Pacing (06/07/2026)
- Menambahkan seksi REGULASI VISUAL (FACE VISIBILITY) pada buildReverseEngineeringPrompt sehingga parameter konfigurasi Faceless (siku ke bawah) dipatuhi oleh Gemini AI saat merancang adegan/visual baru.
- Mengatur format i2v_prompt pada new_video_plan agar menggunakan struktur bertingkat (structured layer) dengan pembagian tepat 4 segmen micro-pacing (2 detik per segmen).

## V10.1.7 — RE Campaign V2.6: Batch T2I Task Submission & Conditional T2V UI (06/07/2026)
- Mengubah alur generasi T2I adegan pada Phase 1 scheduler (processReAnalyzer) agar menggunakan Batch Submission dengan jeda aman 10-15 detik, diikuti polling serentak dan pengunduhan massal (menghindari antrean sekuensial yang lambat).
- Menyembunyikan input prompt T2V pada panel detail adegan dan workbench kampanye RE jika prompt tersebut kosong demi kerapian visual.

## V10.1.6 — RE Campaign V2.5: Hide Phase 1 Workflow Toggles & Fix Regenerate T2I (06/07/2026)
- Menghapus Accordion Section 5 (Workflow & Audio Settings) dari formulir pembuatan kampanye (Fase 1) karena pengaturan workflow sepenuhnya dipindahkan ke Fase 2 per-item.
- Memperbaiki kegagalan fungsional regenerasi prompt T2I dengan menambahkan unwrapping parameter itemId secara asinkron di route API dan mengganti showToast yang tidak terdefinisi dengan alert di sisi client.

## V10.1.5 — RE Campaign V2.4: Simplified Actions Column in Items Table (06/07/2026)
- Menyederhanakan kolom "Actions" pada tabel daftar item kampanye RE agar hanya menampilkan tombol "Detail" / "Tutup" / "Workspace Angle" untuk ekspansi baris workbench.

## V10.1.4 — Bug Fix: Correct getSetting Import Path in Regenerate T2I Route (06/07/2026)
- Memperbaiki error impor modul pada endpoint `regenerate-t2i` (`Module not found: Can't resolve '../../../../../../../lib/settings'`) dengan memindahkan impor fungsi `getSetting` langsung dari `lib/db`.

## V10.1.3 — RE Campaign V2.3: Double-Pass Workflow & Custom Production Settings (06/07/2026)
- Memaksa workflow Double-Pass (T2I + I2V) untuk seluruh adegan di RE Campaign demi konsistensi visual. Prompt T2V ditiadakan.
- Phase 1 (`re_analyzer`): Mengirimkan prompt T2I ke G-Labs untuk memproduksi visual start frame statis secara otomatis untuk seluruh klip, lalu mengunduhnya ke basis data lokal dan menampilkannya di workbench. Prompt I2V ditahan untuk ditinjau pengguna terlebih dahulu.
- Phase 2 (G-Labs Video Rendering): Memproses gambar start frame T2I lokal bersama dengan `i2v_prompt` ke G-Labs hanya setelah pengguna meninjau dan menyetujuinya.
- Menyediakan panel kustomisasi setelan produksi TTS (Voice provider, persona, speed, volume) dan FFmpeg (video scale, sfx, bgm, sync options) langsung di dalam workbench detail baris kampanye.
- Menambahkan tombol "Salin" (Copy) instan dengan feedback visual "Disalin!" di seluruh input teks prompt dan naskah voiceover pada detail adegan.
- Menampilkan tombol "🔄 Regenerate T2I" untuk seluruh adegan tanpa batasan visual mode kampanye.

## V10.1.2 — RE Campaign V2.2: Prompt Visibility & Table Layout Simplification (06/07/2026)
- Menampilkan seluruh kolom input prompt visual (T2V, T2I, dan I2V) secara serentak untuk setiap klip storyboard di panel detail workbench, terlepas dari konfigurasi visual mode kampanye.
- Menyederhanakan layout tabel daftar URL kampanye dengan menghapus kolom "Pipeline Status" agar tabel utama terlihat bersih.
- Memindahkan visualisasi status rendering pipa produksi (Scraped, Analyzed, TTS, dll) ke bagian paling atas panel detail baris kampanye yang di-expand.

## V10.1.1 — Gemini 3.5 Flash Model Integration & Fallbacks (06/07/2026)
- Mengintegrasikan pemrosesan model default `gemini-3.5-flash` dengan konfigurasi fallback dinamis ke `gemini-2.5-flash` (dan kemudian `gemini-flash-latest`) untuk mengantisipasi error/pengecualian model tidak ditemukan.
- Memperluas deteksi penanganan kesalahan model di `makeModelResilient` dan `executeContentGeneration` agar langsung memicu fallback saat ada error API apa pun (seperti model not found/404 atau 400).

## V10.1.0 — RE Campaign V2.1: Tabbed UI & Non-Blocking Item Discovery (06/07/2026)
- Merombak halaman detail kampanye RE menjadi antarmuka 3 tab vertikal penuh: Tab 1 Dekonstruksi Asli (tabel inline), Tab 2 Storyboard & Rencana Baru (1 kolom vertikal per klip dengan gambar & input teks), Tab 3 Video DNA (10 input teks murni, tanpa select dropdown).
- Menambahkan parameter `"visual_action"` di dalam prompt Gemini AI pada objek `new_video_plan` untuk menghasilkan representasi teks deskripsi aksi visual baru dalam Bahasa Indonesia.
- Mengubah looping scheduler kampanye RE (`tickCampaignScheduler`) menjadi *non-blocking* sehingga penangguhan status tinjauan (`ready_for_review`) pada item pertama tidak menghambat pemrosesan Discovery (scrape & analyze) pada item-item berikutnya dalam kampanye yang sama.
- Memperbarui API persetujuan (`/approve`) dan scheduler processors untuk memetakan `visual_action` ke visual description demi kompatibilitas format V1.

## V10.0.2 — RE Campaign detail view rendering fallback hotfix (06/07/2026)
- Menambahkan *guard check* pada kolom `new_video_plan_json` di halaman detail RE. Jika kosong (misalnya pada item V1 lama atau yang diproses scheduler in-memory lama), halaman secara otomatis jatuh (*fallback*) menampilkan data detail V1 (`renderOriginalDetails`) alih-alih menampilkan editor workbench kosong.
- Mengupdate dokumentasi SOT global architecture dan menu RE campaign.
- Menghapus berkas cetak biru usang.

## V10.0.0 — RE Campaign V2: Human-in-the-Loop & Video DNA (06/07/2026)
- Merombak total alur kerja Reverse Engineering (RE) Campaign menjadi 3 fase: Discovery (Otomatis) ➔ Review & Edit (Manusia) ➔ Production (Otomatis).
- Menambahkan kolom database baru pada `re_campaign_items` untuk `original_deconstruction_json`, `new_video_plan_json`, `video_dna_json`, `t2i_images_json`, dan `workflow_status`.
- Memperbarui prompt AI rekayasa di `lib/prompts.js` agar menghasilkan data terstruktur baru dengan naskah VO, prompt gambar T2I, prompt gerak I2V, dan metrik Video DNA (10 parameter penting).
- Menambahkan pengunduhan otomatis start-frame gambar T2I pada Fase 1 Discovery, menyimpannya secara lokal, dan mengabaikan render T2I di Fase 3 Production jika file lokal telah ada.
- Menambahkan jeda scheduler otomatis pada status `ready_for_review` sebelum masuk ke tahap TTS.
- Membuat dua API endpoint baru: `/api/v2/re-campaigns/items/[itemId]/approve` untuk persetujuan manual, dan `/api/v2/re-campaigns/items/[itemId]/regenerate-t2i` untuk regenerasi gambar per klip.
- Mengembangkan antarmuka Workbench Editor premium di halaman detail RE Campaign yang merinci Video DNA, modal popup dekonstruksi kompetitor asli, storyboard card grid interaktif dengan teks yang dapat diedit, regenerasi visual, dan toggle switch/slider untuk TTS, G-Labs, dan FFmpeg.
- Mematikan polling interval asinkron pada halaman detail saat item kampanye sedang dalam tahap review guna mencegah terjadinya timpaan teks saat pengguna mengetik.

## V9.7.25 — Fix Invalid Playwright browser.disconnect Call (05/07/2026)
- Menghapus pemanggilan `browser.disconnect()` pada Playwright CDP connection karena method tersebut tidak terdefinisi di Playwright (`Browser` hanya memiliki `close()`).
- Mencegah timbulnya error "browser.disconnect is not a function" saat melakukan test koneksi dan scraping produk.

## V9.7.24 — Cross-Platform Path Separator Normalization for Products & Campaigns (05/07/2026)
- Menormalisasi pemisah path file gambar/video produk dan kampanye menjadi forward slash `/` saat ekspor untuk menjamin kompatibilitas standar format ZIP.
- Memperbarui sistem impor produk dan kampanye agar mengekstrak seluruh aset dalam ZIP di bawah folder `assets/` secara slash-agnostic (mendukung `/` dan `\`) ke filesystem lokal.
- Menormalisasi semua path file yang diimpor ke format forward slash `/` sebelum disimpan ke database SQLite untuk menghindari broken links di browser Windows dan WSL 2.

## V9.7.23 — Auto-Probe Windows Host IP in WSL2 Bridged/NAT Mode (05/07/2026)
- Menambahkan sequential TCP socket probing (dengan timeout 250ms) pada candidates host (`127.0.0.1`, IP gateway default, dan semua IP Windows host yang ditarik via PowerShell interop).
- Mengatasi error ECONNREFUSED di lingkungan WSL2 mode bridged di mana gateway default merujuk ke router fisik (192.168.x.1) bukannya Windows Host (192.168.x.xxx).
- Memperbarui integrasi pemanggilan `getCDPEndpoint` menjadi asynchronous (`await`) pada modul scraper utama dan endpoint tes koneksi.

## V9.7.22 — Auto-Detect Windows Host IP in WSL2 for CDP Scraper (05/07/2026)
- Menambahkan deteksi otomatis lingkungan WSL2 di backend (`lib/cdp-helper.js`) yang secara dinamis mengambil IP gateway Windows Host jika dijalankan di dalam WSL2.
- Menambahkan petunjuk UI di menu Settings tentang cara mengkonfigurasi `netsh interface portproxy` pada Windows Command Prompt untuk mengaktifkan port forwarding WSL2.

## V9.7.21 — Fix Chrome Shutdown Bug on CDP Connection Test (05/07/2026)
- Memperbaiki bug kritis di mana pengujian koneksi CDP (`test-cdp`) memanggil `browser.close()` yang mengakibatkan browser Google Chrome asli pengguna ditutup secara paksa.
- Mengubah pemanggilan `browser.close()` menjadi `browser.disconnect()` pada modul uji koneksi dan scraper utama agar hanya memutus koneksi client tanpa mematikan browser Chrome asli.

## V9.7.20 — Multi-OS Debug Commands for CDP Scraper UI (05/07/2026)
- Menambahkan instruksi dan perintah debugging untuk multi-OS (macOS, Windows, Linux) pada menu Pengaturan CDP.
- Mempermudah penyiapan Chrome remote debugging port di server produksi Linux (Headless VPS) maupun mesin Windows.

## V9.7.19 — Dynamic Chrome Profile Configuration for Scraper (05/07/2026)
- Menambahkan input field konfigurasi baru "Nama Folder Profil Chrome" di UI Pengaturan yang disimpan ke database settings sebagai `scraper_chrome_profile`.
- Memungkinkan penyesuaian profil Chrome secara dinamis untuk memudahkan deployment di server produksi atau mesin tim lainnya yang menggunakan struktur nama profil berbeda (misal Default, Profile 1, Profile 22).
- Petunjuk instruksi perintah Terminal sekarang merujuk secara dinamis ke profil yang dikonfigurasi.

## V9.7.18 — UX Refinement for CDP Chrome Connection UI (05/07/2026)
- Menyembunyikan status kartu koneksi manual (Shopee/Tokopedia Session) ketika opsi CDP aktif.
- Mencegah pengguna dari kekeliruan menekan tombol "Hubungkan" manual yang meluncurkan peramban Playwright bersih (bukan Chrome asli).

## V9.7.17 — Google Chrome CDP Connection Scraper Integration (05/07/2026)
- Mengintegrasikan opsi koneksi CDP (Chrome DevTools Protocol) pada Playwright Scraper.
- Memungkinkan Maknagen terhubung langsung dan mengendalikan peramban Google Chrome asli pengguna (pada port remote debugging 9222 dengan profil Profile 22 / Qowiem29) untuk melewati deteksi bot Shopee/Tokopedia 100% tanpa Captcha.
- Menambahkan menu pengujian koneksi "Test Chrome Connection" dan instruksi lengkap terminal pada halaman Pengaturan Maknagen.

## V9.7.16 — Add Gemini Search Grounding Fallback to E-Commerce Scraper (05/07/2026)
- Menambahkan fallback AI otomatis menggunakan Google Search Grounding (Gemini 2.0 Flash) pada modul `lib/url-scraper.js`.
- Ketika peramban Playwright diblokir oleh Captcha / anti-bot marketplace (seperti shopee verify/captcha), sistem akan secara otomatis beralih mencari info produk, deskripsi, harga, dan gambar dari indeks pencarian Google secara instan tanpa menghentikan antrean scraping massal.

## V9.7.15 — Fix Scraper Session API URL Path Mismatch (05/07/2026)
- Memperbaiki URL pemanggilan API pada connectPlatform di halaman Pengaturan dari `/api/scraper/session/login` menjadi `/api/scraper/session` agar sesuai dengan rute backend Next.js.
- Menyelesaikan error "Unexpected token <" yang disebabkan oleh respons 404 HTML.

## V9.7.14 — Marketplace Scraper Persistent Session Integration (05/07/2026)
- Mengintegrasikan Persistent Browser Profile pada Playwright untuk scraper Shopee dan Tokopedia.
- Menambahkan menu pengaturan baru di UI ("Marketplace Scraper Settings") untuk mengoneksikan akun Shopee/Tokopedia secara manual hanya sekali saja.
- Menyimpan data sesi login secara lokal di folder data/playwright_profile agar scraping massal berikutnya dapat berjalan otomatis 100% di latar belakang (headless mode) tanpa terhambat Captcha.

## V9.7.13 — Bypass Anti-Bot / Login Wall Shopee Manual (05/07/2026)
- Menambahkan deteksi otomatis halaman blokir anti-bot (verify/traffic/error) dan login wall pada Playwright scraper.
- Mengaktifkan fitur polling penundaan (selama 90 detik) di mode headful peramban, membiarkan jendela peramban tetap terbuka agar pengguna lokal dapat menyelesaikan captcha atau login secara manual sebelum melanjutkan pengikisan data secara otomatis.
- Mencegah penutupan instan jendela peramban ketika terjadi pemblokiran lalu lintas di platform Shopee.

## V9.7.12 — Fitur Safety Delay Webhook G-Labs & Settings UI (05/07/2026)
- Menambahkan fitur safety delay (pacing prompt) secara acak pada webhook client sebelum dikirimkan ke G-Labs Automation guna mencegah rate limit Google Flow.
- Menyediakan opsi konfigurasi delay (Enabled, Min Delay, Max Delay) di database settings via API.
- Mengintegrasikan toggle safety delay dan input parameter durasi minimum/maksimum pada UI Settings.

## V9.7.11 — Optimasi Preset FFmpeg CapCut-like (05/07/2026)
- Meningkatkan kualitas encoding video di `lib/video-studio-processor.js` dengan opsi preset `slow`, `crf 18`, profile `high` level `4.1`, frame rate `30fps`, gop size `60`, audio bitrate `192k`, sample rate `48000Hz`, dan flags `faststart` (CapCut-like preset).
- Memindahkan dokumen referensi preset ke `sot/global/FFmpeg_Preset_Facebook_Reels_CapCut_Like.md`.

## V9.7.10 — Penyelarasan Global Aturan Visual Faceless (05/07/2026)
- Menyelaraskan batasan visual Faceless (siku ke bawah, forearm & hand close-up) secara global di seluruh menu dan tipe kampanye (OPC, RE, Recipe Labs, dan Sheets Autopilot).
- Memperbarui presets demografi, konsep karakter, dan prompt builders di `lib/prompts.js` dengan melarang leher, dada, bahu, dan kepala.
- Memperbarui visual scenario dan veo_prompt untuk Module C (Process) di `lib/culinary-sequence-engine.js` agar memperbolehkan interaksi tangan dengan batasan Faceless (siku ke bawah).
- Memperbarui resep statis di `lib/scheduler-processors.js` untuk mengganti guardrail NO HUMANS dengan batasan Faceless (siku ke bawah).
- Memperbarui worker autopilot di `lib/sheets-autopilot-worker.js`.
- Menyelaraskan spesifikasi VSO Blueprint di `sot/global/vso-engine.md` dan Food Styling KB di `kb-seeds/Food Styling & Photography KB.md`.

## V9.7.8 — Penyelarasan Alur Kerja & Opsi Sinkronisasi Video/Audio Recipe Labs (04/07/2026)
- Menambahkan opsi konfigurasi kustom dan "Auto-Pilot Smart Sync" pada opsi FFmpeg Smart Sync di formulir pembuatan video resep.
- Menambahkan parameter range slider untuk tingkat zoom visual (Video Scale), SFX Volume, dan BGM Volume yang tersimpan dalam `config_json` kampanye.
- Menata ulang urutan langkah alur kerja (workflow) pada Accordion Section 5 Recipe Labs agar selaras dengan menu OPC: TTS (Voiceover) ➔ G-Labs Video ➔ FFmpeg Smart Sync ➔ Facebook Draft.

## V9.7.7 — Pembaruan Dokumen SOT (Source of Truth) dengan Spesifikasi Skeduler Baru (04/07/2026)
- Memperbarui berkas spesifikasi `sot/menus/recipe-labs.md` untuk merekam arsitektur skeduler in-memory lokal baru, skema database SQLite (kolom `local_scheduler`), tombol status Start/Stop, dan panel terminal SYSTEM POLLER LOGGER.
- Memperbarui berkas arsitektur global `sot/global/architecture.md` untuk menyesuaikan pemisahan peran skeduler in-memory (RE, OPC, Sheets Autopilot, Recipe Labs) yang secara bawaan nonaktif (default inactive) dan menghapus pemetaan route halaman `/scheduler`.

## V9.7.6 — Desentralisasi Skeduler Lokal & Poller Logger Recipe Labs (04/07/2026)
- Memindahkan sistem pemrosesan kampanye Recipe Labs dari Global Queue Scheduler V4 ke Campaign Local Scheduler (`lib/campaign-scheduler.js`) in-memory.
- Menambahkan tombol global "START/STOP SKEDULER" dan panel console "SYSTEM POLLER LOGGER" di halaman Recipe Labs untuk memantau progress pemrosesan secara langsung.
- Mengatur seluruh tipe skeduler lokal (RE, OPC, Sheets Autopilot, Multiplier, dan Recipe Labs) agar secara bawaan tidak aktif (default: inactive/OFF) saat aplikasi booting, guna menghemat daya pemrosesan CPU dan membersihkan log latar belakang.
- Menghapus halaman menu dashboard Scheduler V4 (`/scheduler`) beserta navigasinya di Sidebar kiri dan tautan monitoring di halaman System Health.

## V9.7.5 — Pembersihan & Penonaktifan Auto-Scheduling Antrean Kampanye (04/07/2026)
- Menonaktifkan pembuatan otomatis pekerjaan latar belakang (auto-scheduling) pada Global Scheduler V4 untuk antrean `re_`, `pillar_` (OPC), dan `glabs_campaign` karena pemrosesan kampanye sudah ditangani secara lokal oleh `campaign-scheduler.js`.
- Memperbarui `DEFAULT_CONFIGS` di `lib/db.js` agar secara bawaan antrean kampanye dinonaktifkan (`is_enabled: 0`) dan diset ke mode `'manual'`.
- Menambahkan prosedur migrasi boot untuk mereset tabel `scheduler_config` ke manual, membersihkan puluhan ribu catatan pekerjaan historis kosong tanpa payload dari `scheduler_jobs` (mengurangi bloat ukuran file DB), serta menjalankan perintah `VACUUM` secara otomatis.

## V9.7.4 — Optimasi Dev File Watcher & Konfigurasi Next.js (04/07/2026)
- Menghapus opsi experimental yang tidak terpakai dan menambahkan blok konfig `turbopack` di `next.config.mjs` untuk kompatibilitas build Next.js 16.
- Menambahkan aturan `watchOptions.ignored` pada konfigurasi Webpack dev server untuk mengabaikan file log di `public/*.txt`/`public/*.log` dan SQLite di `data/` demi menghindari CPU watcher loop (100%+ CPU) akibat penulisan log latar belakang.

## V9.7.3 — Default Tanpa Brand Profile di UI Recipe Labs (04/07/2026)
- Menonaktifkan pemilihan otomatis Brand Profile saat pertama kali memuat list pada form pembuatan kampanye Recipe Labs.
- Menetapkan opsi default untuk Brand Profile DNA Kuliner ke "Tanpa Brand Profile" (Default).

## V9.7.2 — Penyelarasan UI Recipe Labs dengan Standar OPC (04/07/2026)
- Menyematkan field input Parent Folder Nextcloud di accordion Basic Creative Strategy.
- Mengadopsi desain & logika visual lengkap opsi Visual Swap Overrides (VSO) dari OPC.
- Mengubah penanganan Text-to-Speech (TTS Voice) agar dinamis menggunakan model selector MiniMax & Gemini, range slider untuk kecepatan & volume, serta opsi model quality.
- Mengintegrasikan draf postingan Facebook Page lengkap dengan domain server publik publik asinkron seperti pada konfigurasi OPC.

## V9.7.1 — Penyelarasan Kolom Vertikal UI Recipe Labs (04/07/2026)
- Menata ulang layout form input di seluruh 5 accordion konfigurasi video Reels menjadi satu kolom vertikal penuh agar lebih rapi dan scannable.
- Mengubah elemen flex-wrap baris ganda menjadi struktur flex-direction column tunggal.

## V9.7.0 — Revamp UI Recipe Labs & Google Sheets Exporter (04/07/2026)
- Desain ulang form pembuatan kampanye Recipe Labs mengadopsi selektor kartu dan 5 panel accordion konfigurasi OPC lengkap.
- Integrasi Google Sheets Multi-Tab asinkron untuk menyimpan storyboard, voiceover, prompts, captions, dan Video DNA.
- Penyempurnaan culinary prompt builder dengan penegakan aturan temporal klip video (Hook 4s model omni_flash, klip lainnya 8s model veo_31_lite).
- Penambahan kolom spreadsheet_id dan config_json ke skema database SQLite.

## V9.6.0 — Konfigurasi & Pintasan Folder Nextcloud RE/OPC (03/07/2026)
- Menambahkan kustomisasi input Parent Folder Nextcloud di accordion Basic Creative Strategy pada pembuatan & salin kampanye RE dan OPC.
- Menambahkan tombol pintas '☁️ NextCloud' bergaya glassmorphic biru di setiap baris tabel detail kampanye untuk langsung membuka folder aset kampanye di Nextcloud.
- Memperbarui scheduler processors agar otomatis mengunggah video, audio, dan markdown ke folder Nextcloud kustom per kampanye.

## V9.5.2 — Perbaikan FB Draft & Polling G-Labs (03/07/2026)
- Memperbaiki integrasi Facebook Page dan bug polling visual task G-Labs yang macet


## V9.5.1 — Perbaikan Error Koneksi Facebook Page (02/07/2026)
- Menghapus field 'category' dari query endpoint /me untuk mencegah error (#100) saat melakukan tes koneksi menggunakan User Access Token.
- Menambahkan fallback pembacaan manual fb_page_ids di Settings pada fungsi pengujian koneksi.

## V9.5.0 — Pemisahan Skeduler Lokal & Autopilot Penuh RE/OPC (02/07/2026)
- Mengisolasi keaktifan skeduler RE Campaigns dan Organic Pillar Campaigns (OPC) agar berdiri sendiri secara lokal menggunakan setting tersendiri, terpisah dari Skeduler Global.
- Menambahkan API endpoint kontrol lokal untuk RE dan OPC scheduler-control.
- Menghapus panel kontrol "Testing Mode (Local Scheduler)" dan dropdown "Pause Point" pada halaman detail kampanye RE dan OPC.
- Menghapus tombol resume/lanjutkan manual pada detail kampanye sehingga berjalan sepenuhnya autopilot.
- Mempercepat frekuensi polling log terminal dari 5 detik menjadi 3 detik untuk penyelarasan dengan Sheets Autopilot.

## V9.4.0 — Facebook Page Draft Integration & Manual Bypass (02/07/2026)
- Mengubah sakelar publish draft menjadi khusus Facebook Page Draft (Draft ke Facebook).
- Menghapus kewajiban input Facebook Page ID pada Pengaturan Global.
- Menambahkan input opsional 'Facebook Page IDs (Pisahkan dengan koma)' sebagai bypass aman jika Meta API /me/accounts mengembalikan data kosong pada App Development Mode.
- Memilih target Halaman Facebook langsung pada panel pembuatan/copy kampanye RE dan OPC secara dinamis.
- Mengirimkan draf dalam mode Caption-only secara otomatis jika TTS/G-Labs dinonaktifkan pada server pengembangan.
- Memperbaiki scheduler database monitor agar tetap menunggu langkah posting sosial selesai sebelum menandai kampanye rampung.

## V9.3.2 — Integrasi Dinamis KB Food Styling (01/07/2026)
- Mengimplementasikan fungsi helper isFoodOrDrink untuk mendeteksi kata kunci makanan/minuman pada produk dan campaign secara otomatis.
- Menyuntikkan Food Styling & Photography KB secara dinamis pada 8 modul pembangun prompt ketika konten kuliner terdeteksi.
- Menambahkan Food Styling & Photography KB.md ke urutan kompilasi cache master guna menjaga kecocokan caching context paid tier.

## V9.3.1 — Penyempurnaan UI VSO & Sinkronisasi Mandate 67 (01/07/2026)
- Mengimplementasikan logic auto-select Konsep Karakter (Framing) otomatis ke 3D Stylized Claymation ketika subjek 3D dipilih di seluruh halaman UI.
- Memperbarui batas sensor visual Mandate 67 SYARIAT di seluruh file KB seeds, worker backend, dan prompts dari bahu ke bawah menjadi dada/siku ke bawah.
- Mengintegrasikan helper getConceptInstruction di prompts engine untuk mentranslasikan opsi 3D menjadi instruksi visual claymation tanpa wajah yang utuh.

## V9.3.0 — Preset Karakter Kartun 3D Stylized & Harmoni Pakaian Duo (01/07/2026)
- Menambahkan demografi subjek kartun 3D Stylized (Muslimah, Pria, dan Duo dalam satu scene).
- Mengimplementasikan 5 tema harmoni pakaian terkoordinasi untuk subjek duo dan pakaian variasi pria.
- Mengintegrasikan filter pakaian dinamis di antarmuka UI RE Campaigns, Multiplier Lab, Organic Pillar, dan Sheets Autopilot.

## V9.2.2 — Peningkatan Preset VSO & Pria Kaukasia (01/07/2026)
- Menambahkan demografi subjek baru Pria Kaukasia dengan preset pakaian formal hingga kasual.
- Menyempurnakan preset Wanita Gamis Syar'iy untuk memperketat framing strictly faceless (potong wajah, fokus tangan).
- Mengimplementasikan pemfilteran wardrobe dinamis di UI berdasarkan jenis demografi subjek.

## V9.2.1 — Relokasi Cetak Biru Visual Swap Override (VSO) (01/07/2026)
- Memindahkan cetak biru Visual Swap Override (VSO) dari direktori brainstorming ke sot/global/vso-engine.md.
- Memverifikasi detail 7 preset estetika VSO agar selaras dengan file prompts.js.

## V9.2.0 — Kontroler Versi & Lini Masa Git (01/07/2026)
- Membangun kontroler versi terintegrasi langsung pada dasbor System Health.
- Menambahkan lini masa commit Git real-time yang dieksekusi secara dinamis di server.
- Menyediakan asisten rilis otomatis dengan perintah npm run release.

## V9.1.0 — Perapihan Folder SOT
- Merapikan berkas-berkas blueprint yang berserakan ke dalam struktur direktori `sot/`.
- Memperbaiki pemetaan skema database untuk semua tabel kampanye modern dalam cetak biru arsitektur utama.
- Menstandardisasi spesifikasi Facebook Graph API agar selaras dengan sistem posting draf berbasis pengaturan.

## V9.0.0 — Perilisan Modul Recipe Labs
- Mengintegrasikan alur pembuatan resep teks & gambar menggunakan Gemini dan G-Labs.
- Menambahkan pembuatan kolase gambar 2x2 menggunakan pustaka Sharp.
- Menambahkan integrasi ekspor dan pembuatan Nextcloud Public Share Link untuk akses eksternal media.
