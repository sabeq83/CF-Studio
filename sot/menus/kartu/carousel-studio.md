# Kartu Menu: Carousel, Static Ads & Remotion Studio

Terakhir dicek: 10 Desember 2026 · Versi aplikasi: v2.82.1 (main)
Alamat: `/carousel-studio` · Kelompok: WORKFLOW · Kunci izin menu: `carousel_studio`

## Fungsi
Pusat produksi aset kreatif 2-lapis berbasis **Global Layout/Composition Template x Per-Brand Creative Identity** untuk tiga format:
1. **Carousel Editorial (`architectural_editorial_v1`)**: render PNG `2-5` slide (`1080x1350`) + `kontak.png` untuk publikasi Repliz `album` (`instagram`, `facebook`, `tiktok`).
2. **Gambar Statis & Iklan (`4:5`, `1:1`, `9:16`)**: 5 layout global (`ad_hook_mockup_hp_v1`, `ad_before_after_split_v1`, `ad_hidden_cost_card_v1`, `ad_product_spec_hero_v1`, `post_editorial_single_v1`) dengan auto-pull `asset_kit_json.mockups` & `product_meta_json.ad_rules`.
3. **Video Remotion Modular v2 (`9:16` & `4:5`)**: 3 komposisi (`ExplainerModularV1`, `HybridClipOverlayV1` termasuk `media_mode: 'fullscreen' | 'phone_frame'` + `backdrop_clip_url` + `top_chip` + `counter_card`, dan `ProductQuickSpecV1`) lengkap dengan `Remotion Pro Polish v1` (`PlusJakartaSans` + `Inter` `@remotion/google-fonts`, `CameraRig`, `KineticText`, `VectorIcon` + `@remotion/paths`, `AnimatedCounter`, SFX otomatis + `AudioReactiveBars`, auto-caption `@remotion/captions` + Whisper), antrean worker FIFO (`concurrency: 1`), mode VO `draft`/`final`, serta `kontak-video.png`.

## Alur pakai
1. Atur **Carousel Identities** per brand (logo tile putih, palet tervalidasi WCAG AA >= `4.5:1`, pita 3 warna, `forbidden_phrases`, `no_price_in_ads`, `default_vo`, `safe_zone_profile`).
2. Render aset lewat UI atau MCP (`cf_create_carousel`, `cf_create_static_image`, `cf_create_remotion_video`).
3. Tinjau preview slide/gambar/MP4 dan contact sheet di `/carousel-studio`, lalu klik **Setujui** atau **Tolak**.
4. Aset berstatus `approved` siap dipublikasikan lewat Repliz/ContentFlow (`cf_create_publishing_job`) atau diekspor ke Google Drive (`cf_export_ad_pack`).

## Terhubung dengan
- **Product Database** (`/products`): sumber `asset_kit_json` (`mockups`, `demo_clips`) dan `product_meta_json` (`ad_rules`, `funnel.lp_url`).
- **TTS Studio** (`/tts-studio`): sintesis segmen VO saat `vo_mode: 'final'` di Remotion Modular v2.
- **ContentFlow Hub & Publishing** (`/content-flow`): sinkronisasi item (`source_type`: `carousel`, `static_ad`, `remotion`) dan Hard Approval Gate.
- **Perintah MCP**:
  - Carousel: `cf_list_carousel_templates`, `cf_list_carousel_identities`, `cf_upsert_carousel_identity`, `cf_create_carousel`, `cf_approve_carousel`
  - Gambar Statis & Ad Pack: `cf_list_static_templates`, `cf_create_static_image`, `cf_approve_static_image`, `cf_export_ad_pack`
  - Remotion Modular v2: `cf_list_remotion_templates`, `cf_create_remotion_video`, `cf_get_remotion_job_status`, `cf_approve_remotion_video`

## Lokasi (untuk agent)
- Halaman UI: `app/carousel-studio/page.js`, `app/carousel-studio/CarouselStudio.module.css`
- API Web v2: `app/api/v2/carousels/`, `app/api/v2/static-images/`, `app/api/v2/ad-packs/`, `app/api/v2/remotion/videos/`
- API Operator v2: `app/api/operator/v2/carousels/`, `app/api/operator/v2/static-templates/`, `app/api/operator/v2/static-images/`, `app/api/operator/v2/ad-packs/`, `app/api/operator/v2/remotion/`
- Service & Worker: `lib/carousel-*`, `lib/static-*`, `lib/ad-pack-service.js`, `lib/remotion-guard.js`, `lib/remotion-repository.js`, `lib/remotion-engine.js`, `lib/remotion-worker.js`
- Remotion Templates: `remotion/Root.jsx`, `remotion/templates/`
- Tabel PostgreSQL: `carousel_identities`, `carousel_projects`, `static_projects`, `ad_creative_packs`, `remotion_projects`

## Aturan penting & jebakan
1. **Hard Approval Gate (`409`):** Publikasi mode `live` sebelum `approval_status === 'approved'` ditolak dengan `CAROUSEL_NOT_APPROVED`, `STATIC_NOT_APPROVED`, atau `REMOTION_NOT_APPROVED`; `cf_export_ad_pack` juga mewajibkan semua item `approved`.
2. **Ad Compliance & Claim Guard:** Menolak karakter em-dash, frasa terlarang brand/`ad_rules.forbidden_claims`, nominal harga saat `purpose === 'paid_ad'` & `no_price_in_ads = true`, serta deteksi `OVERFLOW`.
3. **FIFO Render Guard:** `lib/remotion-worker.js` berjalan dengan `concurrency: 1` (lease lock PostgreSQL + mutex in-process) agar CPU server tidak mengganggu Next.js, MCP `:7030`, dan Repliz worker.
