# Kartu Menu: Preset Manager

Terakhir dicek: 10 Desember 2026 · Versi aplikasi: v2.81.4
Alamat: `/settings/presets` · Kelompok: PLANNING · Kunci izin menu: `operator_presets`

## Fungsi
Perpustakaan preset strategi produksi yang bisa dipilih saat menjalankan kampanye. Preset menyimpan konfigurasi default: jumlah klip, durasi per klip, gaya narasi, kapasitas batch, platform target, serta daftar `campaign_kinds` (`brand_editorial`, `product_campaign`, `recipe_campaign`, `multiplier_campaign`, `recipe_labs`). Memilih preset yang tepat menentukan gaya dan ritme video yang dihasilkan.

## Alur pakai
1. Buat atau edit preset; isi parameter jumlah klip, durasi, narasi, platform.
2. Simpan; preset langsung tersedia di dropdown saat membuat kampanye baru.
3. Kloning preset yang sudah ada untuk variasi cepat.

## Terhubung dengan
- Dipakai oleh: Auto Pipeline, RE Campaign, Pillar Campaign, Multiplier Labs, Video Studio.
- Perintah MCP: `cf_list_presets`, `cf_get_preset_detail`, `cf_create_preset`, `cf_clone_preset`, `cf_update_preset`.

## Lokasi (untuk agent)
- Halaman: `app/settings/presets/page.js`
- API: tidak ditemukan folder API terpisah — preset diakses via MCP atau inline.
- Tabel data: `operator_presets_json` (key-value JSON di `tenant_settings`)

## Aturan penting & jebakan
1. Kunci izin sama dengan Visual Identity (`operator_presets`) — keduanya di-gate bersama.
2. Preset tidak memuat data brand; brand dipilih terpisah saat membuat kampanye.
3. Menghapus preset yang sedang dipakai jadwal aktif tidak memblokir jadwal (jadwal menyimpan konfigurasi sendiri).
4. Form edit/clone menyediakan seluruh 5 opsi `Digunakan untuk Campaign` (`brand_editorial`, `product_campaign`, `recipe_campaign`, `multiplier_campaign`, `recipe_labs`) dan mendukung multi-centang agar satu preset bisa dipakai di lebih dari satu jenis pipeline.
5. `lib/operator-presets.js` mendukung konfigurasi audio `audio_engine_mode`, `no_vo_audio_bed`, dan `on_screen_text_mode` sehingga mode Tanpa VO (`no_vo`) dapat disimpan di preset.
6. Tersedia 2 preset sistem Shopee 2 Klip (`shopee_2clip_showcase_vo` & `shopee_2clip_showcase_no_vo`, model `omni_flash_12`, `2 × 4 dtk`, `bridge_at_clip: 1`, `bridge_duration_clips: 2`, `narrative_mode: 'Direct_Showcase'`), serta opsi dropdown `Direct_Showcase` pada form editor Preset Manager.
7. Bagian `product_bridging` mendukung `bridging_mode: 'visual_only_placement'` (otomatis `bridge_at_clip: 1`, `bridge_duration_clips: 0`, dan `vo_product_mention: 'none'` kecuali `'cta_only'`) serta dropdown `VO Product Mention` (`full`, `cta_only`, `none`).
8. **Gaya Visual Resep/Dapur (`visual_engine.recipe_visual_style`) & Preset Dapur Hangat (v2.76.0–v2.77.0):** Untuk preset `recipe_campaign` maupun `multiplier_campaign`, form Preset Manager menyediakan dropdown `Gaya Visual Resep / Dapur` (`default` vs `warm_home_close_sequential` / *Dapur Hangat: Dekat & Runut*) serta badge `🍳 Dapur Hangat` di kartu preset; tersedia dua preset sistem (`recipe_warm_home_asmr_omni4` dan `multiplier_warm_home_asmr_omni4` — `omni_flash_12`, `8 × 4 dtk`, `no_vo` + `native_sfx_ambience`, `motion_text_style: 'minimal_white'`, `motion_text_position: 'top'`, `loudness_target: -21`) yang kompatibel pula dengan mode VO aktif jika diubah ke `minimax_tts` / `native_veo`.
9. **Normalisasi Model Video G-Labs Otomatis (v2.81.4):** API `POST`/`PUT /api/v2/operator-presets` dan loader `lib/operator-presets.js` otomatis memetakan ID model pensiun (`omni_flash`, `veo_31_fast`, `veo_31_quality`, `veo_31_fast_relaxed`) ke ID aktif (`omni_flash_12`, `veo_31_lite`, `veo_31_lite_relaxed`) saat simpan maupun baca preset.

## Belum ada / batasan
- Belum ada versioning preset; perubahan preset langsung overwrite.

## Dokumen lengkap
Tidak ada dokumen terpisah. Gunakan `cf_get_preset_detail` untuk melihat struktur preset aktif.
