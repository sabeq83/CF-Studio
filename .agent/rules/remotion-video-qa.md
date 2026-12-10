# Aturan Permanen Kualitas & Visual QA Remotion CF Studio (`Remotion Pro Polish v1`)

Dokumen ini menjadi pedoman wajib setiap perubahan pada template Remotion (`remotion/`), engine render (`lib/remotion-engine.js`), guard (`lib/remotion-guard.js`), dan pekerja render (`lib/remotion-worker.js`).

## 1. Standar Resolusi, FPS, & Dual-Ratio
- **9:16 (Reels / Shorts / TikTok):** `1080 x 1920`, `30fps`
- **4:5 (Meta Feed Portrait):** `1080 x 1350`, `30fps`
- Setiap komposisi modular (`ExplainerModularV1`, `HybridClipOverlayV1`, `ProductQuickSpecV1`) wajib mendukung kedua rasio di atas secara responsif.

## 2. Safe-Zone Meta Reels, Feed & TikTok
- **`9:16` (`meta_default`):** `top >= 108px`, `bottom >= 225px`, `side >= 64px` (`strict_reels`: `top >= 140px`, `bottom >= 270px`).
- **`4:5`:** `top >= 52px`, `bottom >= 120px`, `side >= 60px`.
- `SubtitlePill` wajib ditempatkan di dalam area safe-zone bawah dan tidak boleh menabrak tombol/kartu CTA akhir maupun viewport `phone_frame`.
- `top_chip` pada mode `phone_frame` ditempatkan di atas bezel (`top: 180` pada `9:16`, `top: 112` pada `4:5`) tanpa menutup status bar bezel ataupun `BrandHeaderBar`.

## 3. Aturan Font, Animasi, & Aksesibilitas
- **Font Loading Guardrail:** Wajib memuat font Google resmi (`Plus Jakarta Sans` + `Inter`) lewat `@remotion/google-fonts` dengan mekanisme `waitUntilDone()` agar frame `0` tidak jatuh ke Arial / Times New Roman.
- **Dilarang Keras:** `Math.random()`, `setTimeout`, `setInterval`, CSS `transition`, `@keyframes`, atau charting berbasis timer. Seluruh animasi wajib deterministik memakai `useCurrentFrame()`, `spring()`, dan `interpolate(..., { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })`.
- **Anti-Linear UI Motion:** Gunakan `spring()` untuk entrance kartu/teks/CTA; hindari animasi linear kaku tanpa kurva easing.
- **Kompatibilitas `phone_frame`:** Pada adegan `media_mode === 'phone_frame'`, kamera otomatis `'static'` (tidak zoom/pan agar layar UI HP tajam) dan `overlay_type` default `'none'` jika tidak ditentukan eksplisit.
- **Keseimbangan Audio:** Volume SFX (`whoosh`, `pop`, `ding`, `click`) dijaga pada kisaran `0.22 - 0.28` agar tidak menenggelamkan narasi VO.

## 4. Daftar Cek Visual QA Wajib Sebelum Rilis
1. **Inspeksi `kontak-video.png`:** Pastikan tiap adegan representatif tampil proporsional di `9:16` dan `4:5`, tanpa teks terpotong atau bertumpuk (`0 overflow`).
2. **Validasi Subtitle & Safe-Zone:** Pastikan `SubtitlePill` terbaca kontras terhadap backdrop, tidak menutupi konten `phone_frame` maupun tombol CTA akhir.
3. **Verifikasi Font & Ikon:** Pastikan judul memakai `Plus Jakarta Sans`, isi memakai `Inter`, dan ikon vektor (`lucide-react` / `@remotion/paths`) tampil tajam.
4. **Verifikasi Audio (VO + SFX):** Uji render MP4 dan cek dengan `ffprobe`/dengar langsung bahwa narasi VO jernih, SFX muncul tepat di transisi/CTA tanpa clipping, dan durasi visual sinkron dengan segmen audio.
5. **Claim Guard & Backward-Compatibility:** Jalankan `validateRemotionStoryboard` (`no_price_in_ads`, `0 em-dash`, `forbidden_phrases`, `REMOTION_MEDIA_MODE_INVALID`) dan pastikan payload lama serta `GarliBeeExplainer` tetap lulus penuh.
