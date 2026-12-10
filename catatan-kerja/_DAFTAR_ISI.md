# Daftar Isi Dokumen Kerja (catatan-kerja)

Terakhir diperbarui: 10 Desember 2026

## USULAN

| Nama File | Ringkasan / Judul |
|---|---|
| [USULAN_AUDIT_OPERATOR_PRESETS_LINTAS_TENANT_20261210.md](usulan/USULAN_AUDIT_OPERATOR_PRESETS_LINTAS_TENANT_20261210.md) | Audit Operator Presets lintas semua tenant (`staging` 98 preset, `dev` 18 preset, `public`, 11 System Presets, 74 jadwal aktif) & temuan 6 celah kode (MCP `storyboardVideoDnaSchema`, write/read API & `operator-presets.js` belum menormalisasi model pensiun, `veo_31_fast_relaxed` di `operator-content-contract.js`, opsi `start_frame_model` per preset) |
| [USULAN_AUDIT_START_FRAME_MODEL_DAN_KB_GLABS.md](usulan/USULAN_AUDIT_START_FRAME_MODEL_DAN_KB_GLABS.md) | Audit model Start Frame (`nano_banana_pro` vs `nano_banana_2`), temuan retirement G-Labs (`nano_banana_pro` 22 Des 2026 & video `omni_flash`/`veo_31_fast`/`veo_31_quality` 9 Des 2026), serta usulan sinkronisasi KB `WEBHOOK_INTEGRATION.en.md` + aturan `AGENTS.md` |
| [USULAN_ELEVENLABS_DAN_MCP_TTS_STUDIO.md](usulan/USULAN_ELEVENLABS_DAN_MCP_TTS_STUDIO.md) | Usulan penyempurnaan `/tts-studio`: integrasi ElevenLabs (`ELEVENLABS_ID_VOICES`/`EN_VOICES`, model, stability/similarity, fix `.mp3` & isolasi tenant) serta 5 tool MCP (`cf_tts_*`) & API `/api/v2/tts-studio/*` |
| [USULAN_LABEL_AI_CONTENT_REPLIZ_FB_IG_YOUTUBE.md](usulan/USULAN_LABEL_AI_CONTENT_REPLIZ_FB_IG_YOUTUBE.md) | Analisa `api.repliz.com/public-json` (`isAiGenerated` hanya untuk TikTok `video`, YouTube `video`, Facebook `reel`, Pinterest, Threads — belum untuk IG/FB non-reel), akar masalah FB warning di CF Studio (`media_type: 'video'` vs `'reels'`, fallback `false` di MCP/contract), & usulan perbaikan bertahap |
| [USULAN_HOTFIX_START_FRAME_UNSAFE_GENERATION_NUTRIBAKE.md](usulan/USULAN_HOTFIX_START_FRAME_UNSAFE_GENERATION_NUTRIBAKE.md) | Analisa & usulan hotfix `opc_261203_relxk5` dan `opc_261203_x3sswp` di Staging (`PUBLIC_ERROR_UNSAFE_GENERATION` G-Labs `nano_banana_2` dipicu frasa `no rings, no bracelets, no watch` di VI `nutribake_modern_pastry_v5_uji` & `nutribake_everyday_multilatar_v2`, plus perbaikan regex `strictly` di `sanitizeImagePrompt` dan fail-fast worker) |
| [USULAN_PERBAIKAN_UI_CF_SCHEDULING_PUBLISHING.md](usulan/USULAN_PERBAIKAN_UI_CF_SCHEDULING_PUBLISHING.md) | Usulan perbaikan UI `/content-flow?view=publishing` (`CF Scheduling`): bar filter Hari (WIB), Brand, Produk, & Pencarian, strip metrik terikat filter (`Terjadwal`, `Published`, `Failed`, `Menunggu Retry`), kolom tabel `Brand & Produk`, mode `Ringkas per Produk`, serta kalender bulanan berbasis WIB |
| [USULAN_HOTFIX_METRICS_FILTER_BRAND_CONTENTFLOW_PUBLISHING.md](usulan/USULAN_HOTFIX_METRICS_FILTER_BRAND_CONTENTFLOW_PUBLISHING.md) | Analisa & usulan hotfix `/content-flow?view=publishing`: 4 card metrik (**Terjadwal**, **Published Hari Ini**, **Menunggu Retry**, **Perlu Tindakan**) dan tab `Antrean (N)` tidak berubah saat berganti brand karena `metricsQuery` di `lib/publishing-repository.js` mengabaikan filter, pencocokan token brand/JOIN `brand_profile_id`, timezone WIB, serta sinkronisasi dua arah dropdown vs tab brand atas |
| [USULAN_PERBAIKAN_CF_PERFORMANCE_TENANT_JADWAL_UI.md](usulan/USULAN_PERBAIKAN_CF_PERFORMANCE_TENANT_JADWAL_UI.md) | Audit & usulan perbaikan CF Performance (`/performance`): scoping pengambilan data per tenant/brand/RBAC, penjadwalan pagi hari (`00:30–01:30 WIB`) anti-lonjakan multi-tenant, dan redesain UI statistik per post, per platform, & per brand |
| [USULAN_HALAMAN_STATISTIK_PRODUKSI_DAN_FIX_TZ_WIB.md](usulan/USULAN_HALAMAN_STATISTIK_PRODUKSI_DAN_FIX_TZ_WIB.md) | Usulan Halaman Statistik Produksi (`/production-stats`) lintas engine & brand, serta analisis akar masalah + perbaikan timezone tanggal GMT+0 ke WIB (`GMT+7`) di Pillar & Multiplier (`pg` OID `1114` + `lib/date-wib.js`) |
| [USULAN_PERBAIKAN_INFINITE_LOOP_REMOTION_PILLAR_2479.md](usulan/USULAN_PERBAIKAN_INFINITE_LOOP_REMOTION_PILLAR_2479.md) | Analisa infinite loop Remotion item `#2479` di Staging (`417` file MP4 / `425 MB`), 5 akar masalah (absolute path vs `public/`, PostgreSQL BIGINT `"0" === 0`, preset/template hardcoded, missing `await`, symlink `public/rendered`), & usulan mitigasi + hotfix |
| [USULAN_PERBAIKAN_DETAIL_ACCORDION_DAN_PAGINASI_CAMPAIGN.md](usulan/USULAN_PERBAIKAN_DETAIL_ACCORDION_DAN_PAGINASI_CAMPAIGN.md) | Usulan penghapusan 4 accordion Info Konfigurasi di detail Multiplier, RE Campaign, dan Pillar Campaign, serta analisa penyebab lambat & paginasi Infinite Scroll (20 item/muat) di Multiplier & Pillar Campaign |
| [RENCANA_IMPLEMENTASI_HERO_DOMINAN_INFOGRAFIS.md](usulan/RENCANA_IMPLEMENTASI_HERO_DOMINAN_INFOGRAFIS.md) | Rencana implementasi revisi 9 template infografis resep menuju foto Hero dominan (Opsi A 40% & Opsi B 55%) serta penyelarasan rasio G-Labs |
| [USULAN_HOTFIX_HERO_PROMPT_PLACEHOLDER_DAN_ENGLISH_LOCK.md](usulan/USULAN_HOTFIX_HERO_PROMPT_PLACEHOLDER_DAN_ENGLISH_LOCK.md) | Audit `gor0a4`: foto Hero jadi mix berries akibat Gemini menyalin harfiah `"matching dish_visual_identity"` tanpa nama hidangan, `dish_visual_identity` Bahasa Indonesia, & guardrail duplikat, plus usulan hotfix |
| [USULAN_REDESAIN_9_LAYOUT_INFOGRAFIS_ANTI_VOID.md](usulan/USULAN_REDESAIN_9_LAYOUT_INFOGRAFIS_ANTI_VOID.md) | Analisa ruang kosong & kepadatan visual poster, riset referensi Pinterest Editorial + Bento Grid, dan usulan redesain menyeluruh untuk 9 template infografis |
| [USULAN_KONSISTENSI_VISUAL_HERO_DAN_STEPS_RECIPE.md](usulan/USULAN_KONSISTENSI_VISUAL_HERO_DAN_STEPS_RECIPE.md) | Analisa inkonsistensi Hero vs Step 6 (`Coffee Brownie Sourdough Bread`) & warna adonan Step 4-5, plus usulan `original_title` lock, state adonan kumulatif, & `reference_images` Hero untuk foto hasil akhir |
| [USULAN_JUDUL_RINGKAS_DAN_WATERMARK_POSTER.md](usulan/USULAN_JUDUL_RINGKAS_DAN_WATERMARK_POSTER.md) | Analisa terpotongnya watermark brand & judul panjang dari Recipe Library di poster `3:4`, plus usulan `shortenPosterTitle` 2-5 kata, font 2 baris, & watermark anti-clip di 9 template |
| [USULAN_PERBAIKAN_FOTOGRAFI_MAKRO_RECIPE_INFOGRAPHIC.md](usulan/USULAN_PERBAIKAN_FOTOGRAFI_MAKRO_RECIPE_INFOGRAPHIC.md) | Usulan perbaikan fotografi Poster Infografis Resep: opsi foto objek tanpa tangan vs crop pergelangan konsisten, lighting macro terang, default `Modern Minimalist Nordic Studio`, & margin watermark |
| [USULAN_9_TEMPLATE_LAYOUT_INFOGRAFIS_RESEP.md](usulan/USULAN_9_TEMPLATE_LAYOUT_INFOGRAFIS_RESEP.md) | Usulan 9 template layout berbeda untuk Poster Infografis Resep (termasuk hemat-kuota 1-2 foto vs multi-foto, wireframe mini di UI, & mode `auto_rotate`) |
| [RENCANA_COPY_CURATED_RECIPES_STAGING_DEV.md](usulan/RENCANA_COPY_CURATED_RECIPES_STAGING_DEV.md) | Rencana penyalinan 30 resep `curated_recipes` dari `tnt_sy-dodot_4ba27b` (`syd_admin`) ke `default_tenant` pada schema `staging` & `dev` secara transaksional & idempoten |
| [USULAN_RECIPE_LABS_INFOGRAFIS_DAN_SUMBER_RESEP.md](usulan/USULAN_RECIPE_LABS_INFOGRAFIS_DAN_SUMBER_RESEP.md) | Analisa 7 contoh infografis resep & usulan pengembangan Recipe Labs / Auto Pipeline (mode poster infografis + caption, pilihan Recipe Library vs AI, & perbaikan publish `media_type: image`) |
| [USULAN_HALAMAN_KATALOG_LINK_AFF_PUBLIK.md](usulan/USULAN_HALAMAN_KATALOG_LINK_AFF_PUBLIK.md) | Usulan halaman front-end publik tanpa login (mobile-first) untuk melihat daftar produk, thumbnail foto, filter Brand Profile, dan tombol Salin Link Aff |
| [USULAN_PENGHAPUSAN_OTOMATIS_FILE_GDRIVE_REPLIZ.md](usulan/USULAN_PENGHAPUSAN_OTOMATIS_FILE_GDRIVE_REPLIZ.md) | Analisa apakah file di folder Google Drive `REPLIZ Publishing` aman dihapus setelah penjadwalan & usulan mekanisme penghapusan otomatis berbasis status (grace period pasca-`published`/`cancelled`, `needs_review`, anti-orphan, multi-tenant fix) |
| [REKOMENDASI_PRODUK_84_BLUEPRINT_NUTRIBAKE.csv](usulan/REKOMENDASI_PRODUK_84_BLUEPRINT_NUTRIBAKE.csv) | Daftar CSV 496 rekomendasi produk `high_ticket` (244) & `low_ticket` (252) beserta estimasi harga dan kata kunci marketplace dari 84 blueprint jadwal NutriBake 14 hari |
| [USULAN_PENANGANAN_GAGAL_DAN_STUCK_VIA_MCP.md](usulan/USULAN_PENANGANAN_GAGAL_DAN_STUCK_VIA_MCP.md) | Analisa kemampuan MCP saat ini & usulan 4 perbaikan (approve `mul_*`, retry task macet/`force`, parameter `stage`, filter `needs_review` di `cf_list_publishing_jobs`, & fix `cf_get_cluster_health`) |
| [USULAN_PERBAIKAN_FACELESS_CAMERA_MULTIPLIER.md](usulan/USULAN_PERBAIKAN_FACELESS_CAMERA_MULTIPLIER.md) | Analisa & Usulan Perbaikan `mul_261125_78w443` (`syd_admin`): penampakan wajah akibat `camera.framing: forearms_and_hands` + `third_person` diterjemahkan `eye-level medium shot`, penghapusan negasi di `sanitizeImagePrompt`, & positive crop lock |
| [USULAN_PERBAIKAN_WARDROBE_LOCK_MULTIPLIER.md](usulan/USULAN_PERBAIKAN_WARDROBE_LOCK_MULTIPLIER.md) | Analisa & Usulan Hotfix `mul_261125_scjc0u` (`syd_admin`): penguncian 1 warna baju per baris di Multiplier, proteksi `combined_audio_path` & self-healing disk check agar audio VO dan Motion Text ter-render (`ffmpeg_muxing`), plus rencana render ulang |
| [USULAN_PERBAIKAN_ZOMBIE_GLABS_POLL_ITEM_293.md](usulan/USULAN_PERBAIKAN_ZOMBIE_GLABS_POLL_ITEM_293.md) | Analisa `[Pillar Glabs] Polling error: fetch failed` di Dev (zombie item `#293` / `opc_260922_hi2aiw` ke IP mati `100.82.154.57` vs status normal `opc_261124_tkv7cr`) dan rencana perbaikan anti-infinite-loop |
| [USULAN_PERBAIKAN_NAMA_2_VI_HOME_LIVING.md](usulan/USULAN_PERBAIKAN_NAMA_2_VI_HOME_LIVING.md) | Analisa penyebab 2 VI sistem Home & Living baru muncul tanpa nama di Dev (`name` vs `label`) serta usulan penamaan & fallback |
| [USULAN_AUDIT_RETRY_VIDEO_MULTIPLIER_RESUME_STAGE.md](usulan/USULAN_AUDIT_RETRY_VIDEO_MULTIPLIER_RESUME_STAGE.md) | Audit total jalur Retry video Multiplier (`re_multiplier_tasks` & UI/API/MCP) dan usulan Smart Resume agar kegagalan di FFmpeg/Cloud/Visuals tidak mengulang dari Gemini & start frame T2I |
| [USULAN_PERBAIKAN_CRASH_DETAIL_MULTIPLIER_LAB.md](usulan/USULAN_PERBAIKAN_CRASH_DETAIL_MULTIPLIER_LAB.md) | Analisa error halaman detail kampanye `mul_261124_4eeox4` (`This page couldn't load`): data berada di Dev `5020`, crash `TypeError: sfBridgePlan.getClipRole is not a function` pada `zoneOf`, serta pengaman `safeJsonParse` & empty-state |
| [USULAN_PERBAIKAN_MULTIPLIER_BRIDGING_FOTO_PRODUK.md](usulan/USULAN_PERBAIKAN_MULTIPLIER_BRIDGING_FOTO_PRODUK.md) | Analisa `mul_261124_swv95p` (preset `multiplier_deconstruct_remix_produk_nutribake`) & Usulan Perbaikan: Multiplier mengabaikan `active_photo`, belum memakai `[HIGHEST PRIORITY PRODUCT IDENTITY LOCK]` / reference wrapper seperti OPC, serta pratinjau foto referensi produk |
| [USULAN_SMART_MATCHER_DAN_KUOTA_2PLUS2_MULTIPLIER.md](usulan/USULAN_SMART_MATCHER_DAN_KUOTA_2PLUS2_MULTIPLIER.md) | Usulan Solusi 3 Lapisan: Blueprint–Product Smart Matcher (Alat Dapur vs Bahan Resep) dan Kuota Harian 2+2 Video Multiplier untuk `nutribake`, `dapurbotani`, dan `siasatsehat` |
| [DAFTAR_30_ALAT_DAPUR_BLUEPRINT_20K_500K.md](usulan/DAFTAR_30_ALAT_DAPUR_BLUEPRINT_20K_500K.md) | Daftar 30 Produk Alat Dapur & Alat Masak (Rp 20K–500K) berbasis audit 213 blueprint Deconstruction Lab & katalog untuk bridging `nutribake`, `dapurbotani`, dan `siasatsehat` |
| [DAFTAR_30_ALAT_DAPUR_MASUK_DB.csv](usulan/DAFTAR_30_ALAT_DAPUR_MASUK_DB.csv) | Tabel CSV 30 Produk Alat Dapur hasil Apify MCP yang sudah diperkaya & diinput ke Product Database `default_tenant` (`pe_...`, harga, rating, status enrichment & clean photo) |
| [USULAN_PERBAIKAN_VO_MULTIPLIER_TYPO_DAN_SIMPAN.md](usulan/USULAN_PERBAIKAN_VO_MULTIPLIER_TYPO_DAN_SIMPAN.md) | Analisa & Usulan Perbaikan: VO Klip 6 kosong akibat typo Gemini `narrating_transcript` dan tetap error MiniMax `2013` setelah disimpan karena `update-creative` & worker TTS tidak membaca `scene.narration` (`mul_261123_qrz4yq`) |
| [USULAN_PERBAIKAN_PRESET_MULTIPLIER_AUTOPIPELINE.md](usulan/USULAN_PERBAIKAN_PRESET_MULTIPLIER_AUTOPIPELINE.md) | Analisa & Usulan Perbaikan: Preset Video Multiplier di Auto Pipeline hanya muncul Multiplier Remix, opsi Campaign Multiplier & Recipe Labs hilang di checkbox Preset Manager, serta `campaign_kinds` Save as Preset di Multiplier Labs |
| [USULAN_OPSI_FOTO_PROFESIONAL_UNGGAH_PRODUK.md](usulan/USULAN_OPSI_FOTO_PROFESIONAL_UNGGAH_PRODUK.md) | Usulan & Mockup: Opsi Foto Profesional Siap Pakai pada Modal Ganti Foto Produk (Tab Unggah Sendiri) tanpa hapus latar paksa, antrean worker, dan AI regenerasi |
| [USULAN_PERBAIKAN_SINKRONISASI_KURASI_RADAR_PRODUK.md](usulan/USULAN_PERBAIKAN_SINKRONISASI_KURASI_RADAR_PRODUK.md) | Analisis & Usulan Perbaikan: Sinkronisasi Deskripsi dan USP Hasil Kurasi Radar Produk ke Database Produk (`product_extractions`), proteksi manual lock pada AI Enrichment, dan sinkronisasi re-edit |
| [USULAN_PERBAIKAN_PROMOSI_RADAR_PRODUK_NORMALIZE_URL.md](usulan/USULAN_PERBAIKAN_PROMOSI_RADAR_PRODUK_NORMALIZE_URL.md) | Analisis & Usulan Hotfix: ReferenceError `normalizeUrl is not defined` pada promosi kandidat Radar Produk ke Database Produk (kasus Vitameal & ecentio) |
| `USULAN_PERBAIKAN_RADAR_PRODUK_PROMOSI_GAGAL.md` | Pelengkap usulan normalizeUrl: dampak ke Database Produk biasa, kuota terbuang karena retry, test insert produk baru, dan analisis URL Listing Kurator yang hilang/tidak terpakai saat URL riset sudah ada |
| [USULAN_MCP_UNIVERSE_REFERENCE_MANAGER.md](usulan/USULAN_MCP_UNIVERSE_REFERENCE_MANAGER.md) | Usulan MCP Universe, upload/approval referensi karakter, link VI dan preflight Character Lock; kasus Arka PT GIM Sosmed |
| [REVIEW_USULAN_MCP_UNIVERSE_REFERENCE_MANAGER.md](usulan/REVIEW_USULAN_MCP_UNIVERSE_REFERENCE_MANAGER.md) | Review Claude atas usulan Codex MCP Universe: 5 temuan baru di kode (manifest salah tenant, fallback karakter diam-diam, spread body, tanpa scope), MVP 10 tool tanpa migrasi |
| `USULAN_RADAR_PRODUK_TELERADAR_CFSTUDIO.md` | Analisis kode TeleRadar di Mac Mini dan usulan Radar Produk: inbox riset terpisah, kurasi, lalu promosi ke Database Produk |
| `USULAN_KONSISTENSI_VI_MULTIPLIER_NUTRIBAKE.md` | Analisis tenant default: identitas tangan, pengaruh blueprint, dan usulan penguncian VI Multiplier NutriBake |
| `USULAN_VI_NUTRIBAKE_V5_BAKU_CFA.md` | Usulan VI NutriBake v5: membakukan tampilan video CFA (lengan panjang, palette warna, deskripsi tangan) ke Visual Identity |
| `ANALISA_TENANT_MCP_MACMINI.md` | Analisa: Preset "tidak ditemukan" saat CF Autopipeline dijalankan dari Mac Mini |
| `USULAN_ANALITIK_MINGGUAN_CFA.md` | Usulan: Analitik & Laporan Mingguan + Rencana Konten Pekan Depan |
| `USULAN_AUDIT_TEMPLATE_FINISHING_GENERAL.md` | Usulan: Template Finishing Lebih General, Lebih Bersih |
| `USULAN_AUTOPIPELINE_VERSI_CLAUDE.md` | Usulan: Auto Pipeline + Scheduler Versi Claude (6 Agent) |
| `USULAN_FINISHING_VIDEO_CFSTUDIO.md` | Usulan Pengembangan: Finishing Video CF Studio (Motion Text & Animasi) |
| `USULAN_JADWAL_CLAUDE_DESKTOP_MACMINI.md` | Usulan: Menyusun Jadwal CF Autopipeline Sendiri lewat Claude Desktop di Mac Mini |
| `USULAN_JALUR_FLEKSIBEL_CFA.md` | Usulan: Jalur Konten Fleksibel untuk CF Autopipeline (CFA) |
| `USULAN_LINK_AFFILIATE_KOMENTAR_YOUTUBE.md` | Usulan: Link Affiliate Shopee di Komentar Pertama YouTube |
| `USULAN_NOTIFIKASI_TELEGRAM_TAYANG_CFA.md` | Usulan: Notifikasi Telegram CFA — "Video Siap Ditonton" dan "Sudah Tayang + Link Post" |
| `USULAN_PERBAIKAN_NARASI_VO_CFSTUDIO.md` | Usulan Perbaikan Narasi VO (Gemini) — Kampanye Pilar & Multiplier |
| `USULAN_PERBAIKAN_PRESET_BRIDGING_AUTOPIPELINE.md` | Analisa & Usulan Perbaikan: Ketidaksesuaian Preset Bridging pada Kampanye `opc_261115_w7tsy0` |
| `USULAN_PERBAIKAN_SCRAPER_FOTO_PRODUK.md` | Usulan: Perbaikan Scraper Foto Produk (pilih foto produk saja) |
| `USULAN_RENDER_FINISHING_VIDEO_STUDIO.md` | Usulan (Revisi 2): Render Penuh dengan Finishing Template di Video Studio |
| `USULAN_RISET_PRODUK_MINGGUAN_CFA.md` | Usulan: Skill Riset Produk Mingguan (7–10 Produk Baru per Pekan) |
| `USULAN_SOP_KARTU_KONTEKS_MENU.md` | USULAN — SOP Kartu Konteks Menu CF Studio (Hemat Token) |
| `USULAN_SUMBER_VIDEO_VIDEO_STUDIO.md` | Usulan: Sumber Video di Video Studio Disambungkan ke Kampanye Aktif |
| `USULAN_TEMPLATE_FINISHING_TAMBAHAN.md` | Usulan 5 Template Finishing Tambahan (total 7) |
| `DRAF_BRAND_PROFILE_PTGIM_W2.md` | Draf isian brand profile baru Solusi Thermal ID & Ruang Akustik ID (Tahap 1 Week 2 CFA) |
| `USULAN_VI_MULTI_LATAR_PTGIM.md` | Usulan: Visual Identity Multi-Latar untuk Solusi Thermal ID & Ruang Akustik ID (PT GIM) |
| `ANALISA_NUTRIBAKE_18NOV_TIDAK_TAYANG.md` | Analisa & usulan (rev. 2): NutriBake 18 Nov tidak tayang — produksi bertahap 5–10 menit, pemulihan otomatis CFA, notifikasi 🚨 URGENT per video |
| `USULAN_JAM_TENANG_TELEGRAM_CFA.md` | Usulan: jam tenang Telegram CFA 22.00–04.00 WIB — pesan ditunda, dicek ulang, dikirim sebagai Ringkasan Malam + URGENT yang masih berlaku pukul 04.00 |
| `USULAN_PERBAIKAN_KARTU_PRODUK_ENRICH_FOTO_TRUTH.md` | Usulan: tombol Enrich di kartu produk, tampilan & banding foto G-Labs, Product/Geometric Truth berbahasa Inggris |
| `REVIEW_USULAN_GPT_IMAGE2_FOTO_PRODUK.md` | Review & penyempurnaan usulan Codex: GPT Image 2 (G-Labs) untuk foto studio produk |
| `audit_produk_db_usulan.md` | Audit Forensik & Usulan Solusi Isolasi Database Produk MAKNA Flow |
| `USULAN_LAYOUT_MOBILE_CFSTUDIO.md` | Usulan perbaikan layout mobile CF Studio (menu HP, titik patah, grid, modal, urutan halaman) berbasis antislop-layoutmobile |
| [USULAN_LAYOUT_MOBILE_TAHAP2.md](usulan/USULAN_LAYOUT_MOBILE_TAHAP2.md) | Usulan pemolesan layout mobile Tahap 2: Dashboard, Auto Pipeline, ContentFlow Hub, Radar Produk, dan Product Database |
| [USULAN_LAYOUT_MOBILE_TAHAP3.md](usulan/USULAN_LAYOUT_MOBILE_TAHAP3.md) | Usulan pemolesan layout mobile Tahap 3: Finalisasi seluruh 16 menu tersisa (Planning, Workflow, Tools, System) |
| `USULAN_PERBAIKAN_SCRAPER_LAMBAT_GEMINI_WATERFALL.md` | Analisa & Usulan Perbaikan: Scrape Produk di Dev Terlihat Diam >3 Menit (Macet di Waterfall Gemini 180 Detik) |
| [USULAN_GAYA_VISUAL_VIDEO_RESEP_DAPUR_HANGAT.md](usulan/USULAN_GAYA_VISUAL_VIDEO_RESEP_DAPUR_HANGAT.md) | Usulan (rev. 2) gaya Video Resep "Dapur Hangat — Dekat & Runut (ASMR)": kamera super dekat, adegan runut, Omni 4 dtk, tanpa VO (cuplikan di `usulan/gaya-resep-referensi/`) |
| [USULAN_PERBAIKAN_BLENDER_UTUH_DENGAN_MESIN.md](usulan/USULAN_PERBAIKAN_BLENDER_UTUH_DENGAN_MESIN.md) | Analisa & usulan perbaikan `opc_261201_1bz03h`: blender selalu muncul tanpa mesin karena `getCookwareKit` menulis `transparent blender jar` + framing makro memotong alas motor & tutup |
| `USULAN_PERBAIKAN_ENRICH_VISION_KEMASAN_PRODUK.md` | Analisa & Usulan Perbaikan: Enrich AI & Scraper Salah Menebak Kemasan Produk (Buta Foto / Multimodal Vision Enrich) |

## INSTRUKSI-AGENT

| Nama File | Ringkasan / Judul |
|---|---|
| [RENCANA_IMPLEMENTASI_GAYA_RESEP_DAPUR_HANGAT.md](instruksi-agent/RENCANA_IMPLEMENTASI_GAYA_RESEP_DAPUR_HANGAT.md) | Rencana implementasi gaya Video Resep "Dapur Hangat — Dekat & Runut (ASMR)": audit kode, perbaikan alur preset→kampanye resep, mode tanpa VO, preset Omni 4 dtk, task list |
| `antigravity_radar_hotfix_scraper_dan_url_kurator_instructions.md` | Instruksi Antigravity — A: hotfix scraper `normalizeUrl` (produk baru gagal disimpan, test jalur insert, pemulihan 3 kandidat); B: tombol Simpan & Tandai Terverifikasi menolak saat kolom kosong walau URL riset ada (mockup dulu) |
| [antigravity_layout_mobile_tahap1_instructions.md](instruksi-agent/antigravity_layout_mobile_tahap1_instructions.md) | Instruksi Antigravity — Layout Mobile Tahap 1 (fondasi bersama): mockup dulu, MobileNav di dalam Sidebar, tiga titik patah, aturan pelindung global, uji di Dev, desktop tidak boleh berubah |
| [antigravity_layout_mobile_tahap2_instructions.md](instruksi-agent/antigravity_layout_mobile_tahap2_instructions.md) | Instruksi Antigravity — Layout Mobile Tahap 2 (Prioritas 1 & 2): pemolesan 5 halaman utama (Dashboard, Auto Pipeline, ContentFlow Hub, Radar Produk, Product Database), mockup dulu, uji di Dev |
| [antigravity_layout_mobile_tahap3_instructions.md](instruksi-agent/antigravity_layout_mobile_tahap3_instructions.md) | Instruksi Antigravity — Layout Mobile Tahap 3 (Finalisasi): pemolesan seluruh 16 menu tersisa (Planning, Workflow, Tools, System), mockup dulu, uji di Dev |
| [antigravity_mcp_universe_reference_manager_instructions.md](instruksi-agent/antigravity_mcp_universe_reference_manager_instructions.md) | Instruksi Antigravity — MCP Universe & Character Lock (kasus Arka): Bagian H hotfix isolasi tenant (B2+B3, naik Staging duluan) lalu Bagian F fitur: B1/B4/B5, 3 route baru, 10 tool MCP, mode strict, uji di Dev |
| [antigravity_kunci_usp_disetujui_instructions.md](instruksi-agent/antigravity_kunci_usp_disetujui_instructions.md) | Instruksi Antigravity — USP yang sudah disetujui tidak diperkaya ulang: parameter MCP `usp_approved`, verifikasi di skill setor CF Tools, dan hotfix kunci USP/kategori di server |
| `antigravity_radar_produk_teleradar_instructions.md` | Instruksi Antigravity — Menu Radar Produk: hasil TeleRadar masuk tabel riset terpisah, kurasi, lalu promosi ke Database Produk (mockup dulu, 6 tahap dengan pintu berhenti) |
| `antigravity_aktifkan_batch_scraper_instructions.md` | Instruksi Antigravity — Aktifkan kembali tombol Batch Scraper (mockup dulu) + pengaman kuota/afiliasi + S3/S5/S6 (disetujui); S1/S2/S4/S7 menunggu keputusan |
| `antigravity_gpt_regenerate_scraper_square_instructions.md` | Instruksi Antigravity — Tombol GPT Image 2 manual di jendela banding (mockup dulu) & foto scraper square Nano Banana 2 |
| `antigravity_character_lock_custom_storyboard_instructions.md` | Instruksi Antigravity — Character Lock untuk Custom Storyboard (jalur CFA, wajah Reno/Maya konsisten) |
| `HANDOFF_ANTIGRAVITY_4_CELAH_MCP_PUBLISH.md` | Handoff Antigravity: 4 Celah CF Studio untuk CF Autopipeline (CFA) |
| `HANDOFF_ANTIGRAVITY_FIX_TOPICCOMPLIANCE_CUSTOM_STORYBOARD.md` | Handoff Antigravity: Custom Storyboard `gemini_engineer` Selalu Gagal |
| `HANDOFF_ANTIGRAVITY_MULTIPLIER_LOKASI_PER_KLIP.md` | Handoff Antigravity: Multiplier Selalu di "Meja Kayu", Lokasi per Klip Tidak Jalan |
| `INSTRUKSI_PERBAIKAN_JADWAL_CFA_MACMINI.md` | Instruksi untuk Agent Claude di Mac Mini: Perbaiki Jadwal CF Autopipeline |
| `INSTRUKSI_JADWAL_CEK_PRODUKSI_MACMINI.md` | Instruksi untuk Agent Claude di Mac Mini: pasang tugas CFA · Cek Produksi (tiap jam menit ke-05) & pindah Laporan token ke 21.30 |
| `INSTRUKSI_ANTIGRAVITY_SINKRON_MAIN_SCRAPER_R02.md` | INSTRUKSI ANTIGRAVITY — sinkron `main` (v2.54.1) ke `fitur/scraper-foto-galeri-r02`, selesaikan bentrok `products/[id]/route.js`, rencana & daftar isi |
| `PETUNJUK_CFA_JADWAL_TELEGRAM_HEMAT_TOKEN.md` | Petunjuk CF Autopipeline: Jadwal per Brand, Notifikasi Telegram, dan Hemat Token |
| `antigravity_agent_instructions.md` | Instruksi Agent AI Antigravity — Implementasi Deconstruct URL Library |
| `antigravity_scraper_foto_produk_instructions.md` | Instruksi Antigravity — Perbaikan Scraper Foto Produk (pilih foto produk saja, tanpa orang) |
| `antigravity_scraper_foto_produk_revisi_01.md` | Revisi 01 Scraper Foto Produk — 4 celah backend, kualitas crop, tombol Setujui & Ganti Foto |
| `antigravity_hapus_instant_factory_sheets_autopilot_instructions.md` | Instruksi Antigravity — Hapus fitur Instant Factory & Sheets Autopilot (tabel DB dibiarkan, sambungan fitur aktif dibersihkan) |
| `antigravity_mcp_tenant_default_instructions.md` | Instruksi Antigravity — MCP selalu kembali ke tenant default (switch tenant sementara, cf_reset_tenant, tenant terlihat di jawaban) |
| `antigravity_ai_terpusat_TERPADU.md` | **Instruksi terpadu (pakai ini)** — Model AI terpusat di Settings, ringkas, langsung dikerjakan di atas branch hapus Instant/Sheets |
| `antigravity_kartu_produk_enrich_foto_truth_instructions.md` | Instruksi: Truth produk wajib Bahasa Inggris (+ skrip terjemah data lama), tombol Enrich di kartu, tampilan & jendela banding foto G-Labs |
| `antigravity_model_ai_terpusat_instructions.md` | Referensi detail untuk instruksi terpadu AI terpusat (bukti, nomor baris) |
| `antigravity_scraper_foto_produk_revisi_02.md` | Revisi 02 Scraper Foto Produk — bug fatal foto clean, deteksi 404, tenant MCP, galeri lengkap, rubrik picker |
| `antigravity_analitik_mingguan_instructions.md` | Instruksi Antigravity: Analitik Performa Konten via Repliz |
| `antigravity_finishing_pass_cek_ulang.md` | Instruksi Antigravity: Cek Ulang Plan Finishing Pass (setelah Revisi 01) |
| `antigravity_finishing_pass_instructions.md` | Instruksi Antigravity: Finishing Pass Video (Motion Text, Keyword Punch, Template) |
| `antigravity_finishing_pass_revisi_01.md` | Revisi 01: Finishing Pass (berlaku sebelum Fase 0 dikerjakan) |
| `antigravity_finishing_pass_revisi_02.md` | Revisi 02: Finishing Pass (berlaku setelah rilis Fase 2 v2.44.6) |
| `antigravity_finishing_pass_revisi_03.md` | Revisi 03: Caption 2–3 Kata, Font Besar, Satu Sumber (berlaku setelah v2.44.19) |
| `antigravity_finishing_satu_fokus_instructions.md` | Instruksi Antigravity: Finishing "Satu Fokus", Skin General & Babak Natural |
| `antigravity_kartu_menu_dan_rapikan_folder_instructions.md` | INSTRUKSI ANTIGRAVITY — Lengkapi Kartu Menu & Rapikan Folder Proyek |
| `antigravity_multiplier_instructions.md` | Instruksi Antigravity — Multiplier Blueprint × Product |
| `antigravity_planner_metafor_kb_instructions.md` | Instruksi Agent: Metafora Planner, Sinkron Visual Style, Penyederhanaan KB & Pembersihan Fitur |
| `antigravity_scraper_foto_produk_instructions.md` | Instruksi Antigravity: Perbaikan Scraper Foto Produk (pilih foto produk saja, tanpa orang) |
| `antigravity_scraper_foto_produk_revisi_01.md` | Revisi 01: Scraper Foto Produk (setelah v2.49.1) + Tinjau & Ganti Foto di UI |
| `antigravity_uji_insight_2_halaman.md` | Instruksi Antigravity: Uji Insight Facebook 2 Halaman (Hanya Membaca) |
| `antigravity_uji_insight_instagram.md` | Instruksi Antigravity: Uji Insight Instagram 2 Akun via Meta Graph & Repliz (Hanya Membaca) |
| `antigravity_video_studio_finishing_render_instructions.md` | Instruksi Antigravity: Render Penuh dengan Finishing Template di Video Studio |
| `antigravity_video_studio_sumber_kampanye_instructions.md` | Instruksi Antigravity: Sumber Video dari Kampanye Aktif di Video Studio |
| `antigravity_vo_narasi_instructions.md` | Instruksi Agent: Perbaikan Narasi VO (Kampanye Pilar & Multiplier) |
| `antigravity_vo_narasi_koreksi_v2451.md` | Instruksi Koreksi v2.45.1: Perbaikan Narasi VO |
| `antigravity_youtube_studio_blueprint_script_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Fase 2: AI Blueprint & Script Approval |
| `antigravity_youtube_studio_duration_generation_profile_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Fase 2.5: Duration & Generation Profiles |
| `antigravity_youtube_studio_editorial_ui_refinement_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio One-Column UI Refinement |
| `antigravity_youtube_studio_editorial_workflow_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Fase 1: Editorial Workflow |
| `antigravity_youtube_studio_hybrid_api_smoke_instructions.md` | Instruksi Agent AI Antigravity — Hybrid Prompt API & Dev Smoke Test YouTube Studio |
| `antigravity_youtube_studio_hybrid_production_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Hybrid Production |
| `antigravity_youtube_studio_information_architecture_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Information Architecture & UI Refactor |
| `antigravity_youtube_studio_instructions.md` | Instruksi Agent AI Antigravity — Implementasi YouTube Studio MVP |
| `antigravity_youtube_studio_kb_foundation_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio KB Foundation |
| `antigravity_youtube_studio_multi_speaker_narrative_instructions.md` | Instruksi Tunggal AI Agent Antigravity — Execute YouTube Studio Multi-Speaker Narrative Stage A–E |
| `antigravity_youtube_studio_production_factory_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Fase 3: Production Factory |
| `antigravity_youtube_studio_production_orchestration_instructions.md` | Instruksi Agent AI Antigravity — YouTube Studio Production Orchestration |
| `instruksi_kartun.md` | Implementasi Cartoon Universe MAKNA Flow |
| `kartun_tahap1.md` | Kerjakan hanya Tahap 1: World-Aware Content Planner PawVille MVP. |

## RENCANA

| Nama File | Ringkasan / Judul |
|---|---|
| [paket_a_hardening_operator_presets_plan_arsip_20261210.md](rencana/paket_a_hardening_operator_presets_plan_arsip_20261210.md) | Arsip Implementation Plan: Paket A Hardening Operator Presets, MCP & Kontrak G-Labs (`fitur/harden-operator-presets-glabs`) |
| [glabs_model_alignment_kb_plan_arsip_20261210.md](rencana/glabs_model_alignment_kb_plan_arsip_20261210.md) | Arsip Implementation Plan: Audit & Penyelarasan Model G-Labs Studio (`nano_banana_2`, `nano_banana_3`, `veo_31_lite`, `omni_flash_12`) + KB Sync |
| [sidebar_publishing_dan_badge_brand_arsip_20261130.md](rencana/sidebar_publishing_dan_badge_brand_arsip_20261130.md) | Arsip Implementation Plan: Perbaikan Sidebar Publishing (`CF Library`, `CF Scheduling`, `CF Publishing`, `CF Performance`) & Hapus Badge Brand |
| `analitik_mingguan_implementation_plan.md` | Implementation Plan: Analitik Performa Konten via Repliz (Paket Gold) |
| `kartu_menu_dan_perapian_folder_implementation_plan.md` | Implementation Plan: Kartu Menu & Perapian Folder (v2.50.1, selesai) |
| `deconstruct_lab_implementation_plan.md` | Implementation Plan — Rekonstruksi Deconstruct Lab |
| `finishing_pass_implementation_plan.md` | Finishing Pass Implementation Plan & Execution Tracker (`v2.45.x`) — `(Revisi 03)` |
| `finishing_satu_fokus_implementation_plan.md` | Implementation Plan: Finishing "Satu Fokus", Skin General & Babak Natural |
| `implementation_plan_video_studio_finishing.md` | Implementation Plan — Video Studio Finishing Template (Fase 2–4) |
| `multiplier_lab_implementation_plan.md` | Implementation Plan — Multiplier Lab Blueprint × Product |
| `rencana_penjadwalan_cocoa.md` | Rencana Penjadwalan Auto Pipeline — NutriBake (Premix Cocoa Powder Premium) |
| `rencana_penjadwalan_rolled_oat.md` | Rencana Penjadwalan Auto Pipeline — NutriBake (Rolled Oat Premium Sahabat) |
| `scraper_foto_produk_implementation_plan.md` | Implementation Plan: Perbaikan Scraper Foto Produk (Pilih Foto Produk Saja) |
| `scraper_foto_produk_revisi_01_plan.md` | Implementation Plan: Revisi 01 Scraper Foto Produk & Tinjau/Ganti Foto UI |
| `scraper_foto_produk_revisi_02_bagian_a_plan.md` | Implementation Plan: Hotfix Scraper Foto Produk Revisi 02 Bagian A (v2.50.4, selesai) |
| `scraper_foto_galeri_r02_implementation_plan.md` | Arsip Implementation Plan: Scraper Foto Galeri & Rubrik E-Commerce Revisi 02 Bagian B S5–S9 (v2.55.0) |
| `enrich_vision_kemasan_implementation_plan.md` | Arsip Implementation Plan: Enrich AI Multimodal Vision & Deteksi Kemasan Akurat (v2.55.0) |
| `vo_narasi_implementation_plan.md` | Rencana Implementasi Perbaikan Narasi VO End-to-End (Fase V0–V5) |
| `gpt_regenerate_scraper_square_implementation_plan_arsip_20261118.md` | Arsip Implementation Plan: Tombol GPT Image 2 di Jendela Banding & Foto Scraper Square (v2.53.0) |
| `aktifkan_batch_scraper_implementation_plan_arsip_20261118.md` | Arsip Implementation Plan: Aktifkan Tombol Batch Scraper + Pengaman Kuota & Tahap 1B S3/S5/S6 (v2.54.0) |

## LAPORAN

| Nama File | Ringkasan / Judul |
|---|---|
| [LAPORAN_AUDIT_RESEARCH_PRODUK_DAN_MCP_20261209.md](laporan/LAPORAN_AUDIT_RESEARCH_PRODUK_DAN_MCP_20261209.md) | Laporan Audit Tahap 1: Pemetaan Research Produk (`/research`), Radar Produk (`/product-radar`), scraper marketplace, mode foto `auto`/`manual`, serta scope & isolasi MCP Operator |
| [LAPORAN_UJI_INSIGHT_FACEBOOK_2_HALAMAN.md](laporan/LAPORAN_UJI_INSIGHT_FACEBOOK_2_HALAMAN.md) | Laporan Uji Insight Facebook 2 Halaman (Hanya Membaca): Dapur Botani & NutriBake ID via App Meta (Graph API v25.0) vs Repliz API |
| [LAPORAN_UJI_INSIGHT_INSTAGRAM.md](laporan/LAPORAN_UJI_INSIGHT_INSTAGRAM.md) | Laporan Uji Insight Instagram 2 Akun (Hanya Membaca): @dapur_botani & @nutribake_id via App Meta (Graph API v25.0) vs Repliz API |
| [LAPORAN_UJI_INSIGHT_TIKTOK_YOUTUBE_THREADS.md](laporan/LAPORAN_UJI_INSIGHT_TIKTOK_YOUTUBE_THREADS.md) | Laporan Uji Insight TikTok, YouTube, dan Threads via Repliz API (Hanya Membaca) |
| `LAPORAN_UJI_CFA_PTGIM.md` | Laporan Uji CFA PT GIM Week 2 — 4 video (Reno/Maya), temuan & rekomendasi go-live (+ lembar kontak `uji_cfa_ptgim_*_20261117.jpg`, termasuk uji ulang Maya) |
| `LAPORAN_CHARACTER_LOCK_CUSTOM_STORYBOARD.md` | Laporan: Character Lock untuk Custom Storyboard (CFA) v2.50.2 — terbukti di Staging |
| `LAPORAN_KARTU_MENU_DAN_PERAPIAN_FOLDER.md` | Laporan Pelaksanaan: Kartu Menu & Perapian Folder Proyek |
| `LAPORAN_PERBAIKAN_SCRAPER_FOTO_PRODUK.md` | Laporan Resmi: Perbaikan Scraper Foto Produk E-Commerce (Pilih Foto Bersih) |
| `LAPORAN_RILIS_DAN_DEPLOY_SCRAPER_FOTO_PRODUK.md` | Laporan Resmi Rilis, Deployment, & Verifikasi End-to-End Scraper Foto Produk |
| `LAPORAN_SCRAPER_FOTO_PRODUK_REVISI_02.md` | Laporan Pelaksanaan: Scraper Foto Produk E-Commerce (Revisi 02) — Staging v2.50.4 & Fitur Dev |
| `LAPORAN_HAPUS_INSTANT_FACTORY_SHEETS_AUTOPILOT.md` | Laporan Pelaksanaan: Penghapusan Fitur Instant Factory & Sheets Autopilot (Dev 5020) |
| `LAPORAN_MODEL_AI_TERPUSAT_DAN_RILIS_V2510.md` | Laporan Pelaksanaan: Model AI Terpusat di Settings & Rilis v2.51.0 (Staging 5010) |
| `LAPORAN_TRUTH_INGGRIS_DAN_MOCKUP_KARTU_PRODUK.md` | Laporan Pelaksanaan: Truth Berbahasa Inggris (Bagian A di Dev 5020) & Mockup Kartu Produk (Bagian B0) |
| `LAPORAN_BAGIAN_B_KARTU_PRODUK_FOTO_ENRICH.md` | Laporan Pelaksanaan Bagian B: Perbaikan Kartu Produk, Jendela Banding & Penyimpanan Foto Sebelumnya (B1–B6 di Dev 5020) |
| `LAPORAN_GPT_REGENERATE_DAN_SCRAPER_SQUARE_DEV.md` | Laporan Pelaksanaan: Foto Scraper Square (Bagian A) & Tombol GPT Image 2 Manual di Jendela Banding (Bagian B, Dev 5020) |
| [LAPORAN_AUDIT_STAGING_KONTEN_20261125.md](laporan/LAPORAN_AUDIT_STAGING_KONTEN_20261125.md) | Audit Server Staging atas laporan pembuatan konten 2026-11-25 (perbandingan 18:08 vs 19:21 WIB, status 3 task gagal, 2 proses/macet, & 3 publishing_jobs `needs_review`) |
| `RISET_KATA_KUNCI_PTGIM_W2.md` | Riset Kata Kunci Week 2 Solusi Thermal ID & Ruang Akustik ID (43 + 43, per kelompok latar) |
| `maknagrid_published_facebook_videos.md` | Maknagrid Published Facebook Video IDs |

## KONTEN

| Nama File | Ringkasan / Judul |
|---|---|
| `naskah.md` | RE-DAPU-20260708-001 |
| `resep-multiplier.md` | Usulan & Analisa: Ekstraksi Resep Lengkap pada Caption Video Multiplier dengan Kontrol ON/OFF (`resep-multiplier`) |

## ARSIP-KELUARAN

| Nama File | Ringkasan / Judul |
|---|---|
| `backup_vi_v3_ptgim_20261117.json` | Cadangan VI v3 Reno & Maya sebelum disambungkan ke Universe (17 Nov 2026) |
| `backup_brand_profile_ptgim_20261117.json` | Cadangan brand profile Solusi Thermal ID & Ruang Akustik ID sebelum perubahan 17 Nov 2026 |
| `diff.txt` | ��diff --git a/lib/sheets-autopilot-worker.js b/lib |
| `diff_wsl.txt` | ��diff --git a/lib/sheets-autopilot-worker.js b/lib |
| `diff_wsl_utf8.txt` | diff --git a/lib/sheets-autopilot-worker.js b/lib/sheets-autopilot-worker.js |
| `inspect_output.txt` | [PostgreSQL] Connection Pool initialized to 100.78.186.123:5432/maknaflow_db (schema: public) |
| `prompt_output.txt` | Kamu adalah seorang Creative Director & Senior Copywriter di MAKNA Engine. |


## RENCANA AKTIF & ARSIP TERBARU

| File | Ringkasan |
|---|---|
| [fix_glabs_product_photo_model_arsip_20261209.md](rencana/fix_glabs_product_photo_model_arsip_20261209.md) | Arsip Implementation Plan: Pemisahan Model Foto Produk G-Labs (`nano_banana_2` default), Simpan `product_photo_glabs_model` di `/settings`, Ekspos `studio_error` & Retry `/research` (`fitur/fix-glabs-product-photo-model`, 9 Des 2026) |
| [mcp_product_research_arsip_20261209.md](rencana/mcp_product_research_arsip_20261209.md) | Arsip Implementation Plan: Otomasi Research Produk Tokopedia via MCP (`cf_start_product_research`, `cf_get_product_research_status`, `cf_list_product_research_candidates`, `cf_promote_product_research_candidates`) & Isolasi Brand (`allowed_brand_ids_json`) pada `operator_credentials` (`fitur/mcp-product-research`, 9 Des 2026) |
| [tts_studio_elevenlabs_mcp_arsip_20261208.md](rencana/tts_studio_elevenlabs_mcp_arsip_20261208.md) | Arsip Implementation Plan: TTS Studio ElevenLabs (`ELEVENLABS_ID_VOICES`/`EN_VOICES`, isolasi tenant, `public/uploads/tts-studio/`) & 5 tool MCP `cf_tts_*` (`fitur/tts-studio-elevenlabs-mcp`, dirilis v2.80.0, 8 Des 2026) |
| [RENCANA_MULTIPLIER_GAYA_DAPUR_HANGAT.md](rencana/RENCANA_MULTIPLIER_GAYA_DAPUR_HANGAT.md) | Rencana implementasi gaya "Dapur Hangat — Dekat & Runut (ASMR)" untuk kampanye Multiplier (`multiplier_campaign`, preset `multiplier_warm_home_asmr_omni4`, prompt, T2I, worker, UI + mockup) |
| [label_ai_content_repliz_arsip_20261204.md](rencana/label_ai_content_repliz_arsip_20261204.md) | Arsip Implementation Plan: Pelabelan AI Content (`isAiGenerated`) Repliz untuk Facebook Reel, YouTube, & Pengingat Instagram (`fitur/label-ai-content-repliz`, 4 Des 2026) |
| [implementation_plan.md](../implementation_plan.md) | Rencana aktif |
| [cf_scheduling_dan_arsip_akun_arsip_20261203.md](rencana/cf_scheduling_dan_arsip_akun_arsip_20261203.md) | Arsip Implementation Plan: Perbaikan UI & Filter CF Scheduling gaya CF Publishing serta Arsip/Hapus Akun Sosial Media (`fitur/cf-scheduling-filter-ui`, dirilis v2.78.0, 3 Des 2026) |
| [multiplier_dapur_hangat_arsip_20261202.md](rencana/multiplier_dapur_hangat_arsip_20261202.md) | Arsip Implementation Plan: Gaya Dapur Hangat untuk Multiplier (`multiplier_campaign`, `multiplier_warm_home_asmr_omni4`, dan kompatibilitas VO + ASMR, dirilis v2.77.0, 2 Des 2026) |
| [gaya_resep_dapur_hangat_arsip_20261201.md](rencana/gaya_resep_dapur_hangat_arsip_20261201.md) | Arsip Implementation Plan: Gaya Video Resep "Dapur Hangat — Dekat & Runut (ASMR)" (`fitur/gaya-resep-dapur-hangat`, dirilis v2.76.0, 1 Des 2026) |
| [opc_generation_validation_arsip_20261201.md](rencana/opc_generation_validation_arsip_20261201.md) | Arsip Implementation Plan: Gerbang Validasi Output Generate (`VO`, `T2I`, `I2V`, `T2V`, `Caption`) & Smart Resume (`fitur/opc-generation-validation-smart-resume`, dirilis v2.75.0, 1 Des 2026) |
| [content_flow_performance_v2_arsip_20261130.md](rencana/content_flow_performance_v2_arsip_20261130.md) | Arsip Implementation Plan: Perbaikan & Redesign CF Performance (`/performance`, `fitur/content-flow-analytics-v2`, 30 Nov 2026) |
| [public_affiliate_catalog_arsip_20261126.md](rencana/public_affiliate_catalog_arsip_20261126.md) | Arsip Implementation Plan: Halaman Publik Katalog Link Affiliate `/aff` tanpa login (`fitur/public-affiliate-catalog`, dirilis v2.66.0, 26 Nov 2026) |
| [repliz_drive_cleanup_arsip_20261126.md](rencana/repliz_drive_cleanup_arsip_20261126.md) | Arsip Implementation Plan: Pembersihan Otomatis Berbasis Status & Deduplikasi File Staging Google Drive `REPLIZ Publishing` `fitur/repliz-drive-cleanup` (dirilis v2.65.0, 26 Nov 2026) |
| [brand_telegram_notifications_arsip_20261125.md](rencana/brand_telegram_notifications_arsip_20261125.md) | Arsip Implementation Plan: Notifikasi Telegram Per Brand `fitur/brand-telegram-notifications` (dirilis v2.64.0, 25 Nov 2026) |
| [mcp_multi_pc_tenant_terbatas_arsip_20261125.md](rencana/mcp_multi_pc_tenant_terbatas_arsip_20261125.md) | Arsip Implementation Plan: Distribusi CF Studio MCP ke PC Lain dengan Privilege Tenant Terbatas (dirilis v2.63.0, 25 Nov 2026) |
| [multiplier_faceless_camera_framing_arsip_20261125.md](rencana/multiplier_faceless_camera_framing_arsip_20261125.md) | Arsip Implementation Plan (Hotfix): Perbaikan framing kamera VI & positive faceless chest-down lock Multiplier (dirilis v2.62.2, 25 Nov 2026) |
| [multiplier_wardrobe_audio_hotfix_arsip_20261125.md](rencana/multiplier_wardrobe_audio_hotfix_arsip_20261125.md) | Arsip Implementation Plan: Hotfix Wardrobe Lock Multiplier & Proteksi Audio `combined_audio_path` (dirilis v2.62.1, 25 Nov 2026) |
| [auto_pipeline_pisah_jadwal_arsip_20261125.md](rencana/auto_pipeline_pisah_jadwal_arsip_20261125.md) | Arsip Implementation Plan: Pemisahan Jadwal Produksi dan Publishing pada Auto Pipeline (dirilis v2.62.0, 25 Nov 2026) |
| [home_living_no_human_no_vo_arsip_20261124.md](rencana/home_living_no_human_no_vo_arsip_20261124.md) | Arsip Implementation Plan: Visual Identity Tanpa Manusia (`environment_object_only`) & Mode Video Tanpa VO (`no_vo`) (dirilis v2.60.0) |
| [multiplier_vo_auto_repair_arsip_20261123.md](rencana/multiplier_vo_auto_repair_arsip_20261123.md) | Arsip Implementation Plan: Pengaman Auto-Repair VO Kosong & Fallback Key Dinamis Multiplier (dirilis v2.57.13) |
| [enrich_vision_kemasan_implementation_plan.md](rencana/enrich_vision_kemasan_implementation_plan.md) | Arsip Implementation Plan: Enrich AI Multimodal Vision & Deteksi Kemasan Akurat (dirilis v2.55.0) |
| [scraper_foto_galeri_r02_implementation_plan.md](rencana/scraper_foto_galeri_r02_implementation_plan.md) | Arsip Implementation Plan: Scraper Foto Galeri & Rubrik E-Commerce Revisi 02 Bagian B S5–S9 (dirilis v2.55.0) |
| [aktifkan_batch_scraper_implementation_plan_arsip_20261118.md](rencana/aktifkan_batch_scraper_implementation_plan_arsip_20261118.md) | Arsip Implementation Plan: Batch Scraper Aktif Kembali & Tahap 1B (v2.54.0, 18 Nov 2026) |
| [gpt_foto_produk_usulan_codex_arsip_20261118.md](rencana/gpt_foto_produk_usulan_codex_arsip_20261118.md) | Arsip usulan Codex: GPT Image 2 via Settings (digantikan rencana v2.53.0) |
| [truth_inggris_kartu_produk_implementation_plan_arsip_20261118.md](rencana/truth_inggris_kartu_produk_implementation_plan_arsip_20261118.md) | Arsip rencana sebelumnya: Truth Inggris dan kartu/jendela banding produk |
