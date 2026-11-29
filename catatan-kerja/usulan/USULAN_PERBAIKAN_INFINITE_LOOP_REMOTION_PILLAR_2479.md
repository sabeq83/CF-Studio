# Analisa & Usulan Perbaikan Infinite Loop Render Remotion (`#2479`) di Staging

Tanggal: 29 November 2026  
Lingkungan: Staging (`100.95.245.55:5010/7010`, release `20261129T015854Z-30270e3bfae7`, schema PostgreSQL `staging`)  
Kampanye / Item Terdampak: `opc_261129_hsvlyq` / `pillar_campaign_items` `#2479` (`[Product Campaign] habitfolk - Sinda Panci Set Kukusan Granit 20 cm 4-in-1`)

---

## 1. Status Aktivitas Server Staging Saat Dicek (`15:30 WIB`)

1. **Infinite Loop Item `#2479` (`opc_261129_hsvlyq`, sejak `09:02 WIB` — >6,5 jam)**:
   - Setiap ~60 detik, `Campaign Scheduler` menjalankan siklus:
     `pillar_glabs` (Remotion Chromium render 900 frame / 30s) → `pillar_ffmpeg` (Pre-flight gagal menemukan file lokal) → reset `visual_status = 'processing'` → `pillar_glabs_poll` (reset `visual_status = 'pending'` karena task list kosong) → `pillar_glabs` lagi.
   - Dampak di disk Staging:
     - Folder `~/maknaflow-staging-atomic/releases/20261129T015854Z-30270e3bfae7/public/rendered/` sudah berisi **417 file MP4** (`pillar_explainer_2479_*.mp4`, masing-masing ~1,07 MB, total **425 MB**).
     - `~/maknaflow-staging-atomic/shared/logs/staging-ui.out.log` membengkak menjadi **~2,78 GB** dan `staging-ui.err.log` **~137 MB**.
2. **Item Pillar `#2488` (`cst_762e99c59bc0` — `[Custom Storyboard] [CFA] Bubuk Cokelat Menggumpal? Cek Cara Simpannya`)**:
   - Sedang berjalan normal pada jalur G-Labs (`omni_flash`, `hybrid_lock`), namun sempat mengalami error G-Labs `PUBLIC_ERROR_UNUSUAL_ACTIVITY` pada task `6b4210e6` (`15:29:09`).
3. **Auto Pipeline Scheduler & Multiplier**:
   - Pada `15:30:09`–`15:30:17`, scheduler mengeksekusi 2 jadwal jatuh tempo:
     - `apsched_1795831505509_e21d8e` (`Nutrifarm Organic Premium Matcha Powder`) → membuat task Multiplier `mul_261129_qvtwx7` (tahap `generating_t2i` / `remaking`).
     - `apsched_1795920577258_74e818` (`Texania Day 1 Malam - Multiplier Tumis Jamur Ayam 3 Klip`) → gagal (`Blueprint referensi tidak ditemukan. Pastikan blueprintId valid.`).
4. **Publishing Worker (Repliz)**:
   - Tick rutin tiap ~15 detik merekonsiliasi job terjadwal (termasuk `pub_1795907248386_5a1d227a` yang status Repliz-nya `process` dan belasan job `scheduled` untuk 29–30 Nov 2026).

---

## 2. Akar Masalah (5 Bug Berantai)

### Akar Masalah #1 (Pemicu Loop Utama): Remotion Menyimpan Absolute Path ke `visual_clip_paths`, lalu FFmpeg Menggabungkannya Ulang dengan `public/`
- Di `lib/scheduler-processors.js` baris **8108 & 8131** (dan jalur identik untuk RE Campaign di baris **3879 & 3902**):
  ```js
  const outputPath = path.join(process.cwd(), 'public', 'rendered', finalFilename);
  ...
  visual_clip_paths: JSON.stringify([outputPath]),
  ```
  Nilai yang tersimpan di DB adalah **absolute path**:
  `["/Users/masbenu/maknaflow-staging-atomic/releases/20261129T015854Z-30270e3bfae7/public/rendered/pillar_explainer_2479_....mp4"]`.
- Saat masuk `processPillarFfmpeg` (`lib/scheduler-processors.js` baris **8747**):
  ```js
  const clipRelPath = parsedClips[i];
  const fullClipPath = clipRelPath ? path.join(process.cwd(), 'public', clipRelPath) : null;
  ```
  `path.join(process.cwd(), 'public', clipRelPath)` menghasilkan path ganda:
  `.../public/Users/masbenu/.../public/rendered/pillar_explainer_2479_....mp4`.
- `fs.existsSync(fullClipPath)` selalu `false` → Pre-flight gagal self-healing (karena `visual_tasks_json` bernilai `null`, sedangkan baris 8132 malah mengisi `glabs_task_ids`) → mereset `visual_status = 'processing'` dan `ffmpeg_status = 'pending'`.
- Tick berikutnya, `processPillarGlabs` (`lib/scheduler-processors.js` baris **7871–7874**) melihat `visual_status = 'processing'` dengan `visual_tasks_json` kosong → mereset `visual_status = 'pending'` → Remotion merender ulang dari awal tanpa henti.
- Catatan tambahan: pola `path.join(process.cwd(), 'public', clipRelPath)` di baris **7899**, **8652**, **8914**, dan **4320** juga tidak aman untuk absolute path (berbeda dengan `resolveLocalPath()` di `lib/video-studio-processor.js` baris **36–55**).

### Akar Masalah #2: Perbandingan Ketat `=== 0` Gagal di PostgreSQL karena Kolom Flag `BIGINT` Dikembalikan sebagai String `"0"`
- Kampanye `opc_261129_hsvlyq` sebenarnya memiliki `enable_glabs = 0` dan `enable_ffmpeg = 0`.
- Di schema PostgreSQL `staging`, kolom `enable_glabs`, `enable_ffmpeg`, `enable_tts`, dan `enable_social_post` bertipe `bigint`. Karena `lib/db-pg.js` hanya mendaftarkan parser OID `1082` (DATE), `getPillarCampaign('opc_261129_hsvlyq')` mengembalikan:
  - `enable_glabs: "0"` (`string`)
  - `enable_ffmpeg: "0"` (`string`)
  - `enable_tts: "1"` (`string`)
  - `enable_social_post: "0"` (`string`)
- Di `lib/scheduler-processors.js`:
  - Baris **8061**: `if (campaign.enable_glabs === 0)` → `"0" === 0` bernilai `false`, sehingga `processPillarGlabs` **tidak pernah skip**.
  - Baris **8616 & 8625**: `if (campaign.enable_glabs === 0 || ...)` dan `if (campaign.enable_ffmpeg === 0)` → keduanya juga `false`, padahal helper `isDbFlagOn` / `isDbFlagOff` sudah didefinisikan di baris **39–40** dan dipakai di baris **8613**.
  - Pola serupa juga ada di jalur RE Campaign (baris **3829**, **4209**, **4218–4219**).

### Akar Masalah #3: Ketidaksesuaian Alur Preset `brand_explainer_remotion` vs Template `GarliBeeExplainer`
- Preset `brand_explainer_remotion` (`lib/operator-presets.js` baris **510–595**) menetapkan `visual_mode: 'code_remotion'`, `video_model: 'remotion_explainer_v1'`, `enable_tts: true`, `enable_glabs: false`, `enable_ffmpeg: false`.
- Dua kontradiksi desain:
  1. Secara logika, jika `enable_glabs = false` diperbaiki agar benar-benar skip, maka Remotion yang diletakkan di dalam `processPillarGlabs` (baris **8103**) justru ikut ter-skip. Jalur `code_remotion` / `remotion_explainer_v1` seharusnya diproses eksplisit sebelum/terpisah dari pengecekan `enable_glabs === 0`, dan setelah render Remotion selesai langsung menutup `ffmpeg_status = 'skipped'` apabila `enable_ffmpeg` nonaktif (atau meneruskan path relatif `/rendered/...` apabila ingin dimux TTS di `processPillarFfmpeg`).
  2. `processPillarGlabs` (baris **8115**) dan `processReGlabs` (baris **3886**) masih **hardcoded** memanggil `compositionId: 'GarliBeeExplainer'` dengan `packSize: 'Kemasan 300 Gram'` dan `disclaimer: 'Pangan olahan, bukan obat.'`, serta komponen `remotion/templates/GarliBeeExplainer.jsx` memuat teks hardcoded `"Sate • Gulai • Gorengan Favorit"` & `"Health Explainer"` — padahal kampanye `#2479` adalah produk alat masak (`habitfolk - Sinda Panci Set Kukusan Granit 20 cm 4-in-1`).

### Akar Masalah #4: Pemanggilan `async` DB Helper Tanpa `await`
- `updatePillarCampaignItem` (`lib/db.js:2735`) dan `getNextPendingPillarGlabsItem` (`lib/db.js:2898`) adalah fungsi `async`.
- Di `processPillarGlabs` (baris **8038**, **8062**, **8076**, **8095**, **8128**, **8137**) dan `processPillarFfmpeg` (baris **8617**, **8628**, **8636**, **8678**, **8717**, **8735**), pemanggilan tanpa `await` membuka race condition antara `Campaign Scheduler` (tick 15 detik) dan penulisan status ke PostgreSQL.

### Akar Masalah #5: `public/rendered` Belum Di-Symlink ke `shared/` pada Atomic Deployment
- Di Staging (`~/maknaflow-staging-atomic/current/public/`), folder `uploads`, `temp`, dan runtime log sudah di-symlink ke `shared/`, tetapi `public/rendered` masih berada di dalam folder `releases/<sha>/public/rendered/`. Setiap rilis atomic baru akan memutus akses ke file render sebelumnya.

---

## 3. Usulan Tindakan

### A. Mitigasi Segera di Staging (Hentikan Kebocoran Disk & CPU)
1. Hentikan loop item `#2479` dengan menjeda atau membatalkan/menandai gagal item `#2479` (`opc_261129_hsvlyq`) di schema `staging` (karena template `GarliBeeExplainer` memang tidak cocok untuk produk panci Habitfolk).
2. Bersihkan 417 file duplikat `pillar_explainer_2479_*.mp4` di `~/maknaflow-staging-atomic/releases/20261129T015854Z-30270e3bfae7/public/rendered/` (bebaskan ~425 MB) dan lakukan rotasi/truncate log `staging-ui.out.log` (`2,78 GB`) bila diperlukan.

### B. Perbaikan Kode (Branch `hotfix/remotion-loop-and-pg-flags` → Uji Dev → Staging)
1. **Normalisasi Path Media (`lib/scheduler-processors.js`)**:
   - Pada blok Remotion (`3879–3904` dan `8107–8133`), simpan path relatif publik `/rendered/${finalFilename}` (bukan absolute path `process.cwd()/public/...`) ke `visual_clip_paths` dan `ffmpeg_output_path`.
   - Buat/pakai helper aman (seperti `resolvePublicAssetPath` yang mengenali path absolut `path.isAbsolute(...)` maupun relatif `/rendered/`, `/uploads/`, `/temp/`) di seluruh pengecekan `processPillarGlabs`, `processPillarFfmpeg`, dan `processReFfmpeg` (menggantikan `path.join(process.cwd(), 'public', clipRelPath)`).
   - Isi `visual_tasks_json: JSON.stringify(['remotion_native_render'])` (bukan hanya `glabs_task_ids`) atau tambahkan guard agar item Remotion tidak masuk fallback self-healing G-Labs.
2. **Perbaikan Flag PostgreSQL `BIGINT` (`lib/scheduler-processors.js` & `lib/campaign-scheduler.js`)**:
   - Gunakan `isDbFlagOff(...)` dan `isDbFlagOn(...)` secara konsisten di seluruh `processPillarGlabs`, `processPillarFfmpeg`, `processReGlabs`, `processReFfmpeg`, dan `lib/campaign-scheduler.js` (menggantikan `=== 0`, `!== 0`, `=== 1`).
3. **Pemisahan Alur `code_remotion` vs `enable_glabs` & `enable_ffmpeg`**:
   - Evaluasi kondisi `isCodeRemotion = videoModel === 'remotion_explainer_v1' || visualMode === 'code_remotion'` **sebelum** guard `isDbFlagOff(campaign.enable_glabs)`.
   - Jika `isCodeRemotion` selesai dan `isDbFlagOff(campaign.enable_ffmpeg)`, langsung set `ffmpeg_status: 'skipped'` dan `ffmpeg_output_path: `/rendered/${finalFilename}`` agar tidak memicu pre-flight FFmpeg. Jika `enable_ffmpeg` aktif, FFmpeg tetap bisa memux TTS dengan path relatif `/rendered/${finalFilename}` yang valid.
   - Evaluasi juga apakah preset `brand_explainer_remotion` perlu dibatasi hanya untuk `brand_editorial` (atau produk tertentu) agar tidak terpakai pada `product_campaign` umum dengan template `GarliBeeExplainer` yang masih hardcoded.
4. **Tambahkan `await` yang Terlewat**:
   - Pastikan seluruh pemanggilan `updatePillarCampaignItem(...)`, `updateReCampaignItem(...)`, dan `getNextPendingPillarGlabsItem()` memakai `await`.
5. **Atomic Symlink `public/rendered` (`scripts/deploy-macmini-atomic.mjs` / bootstrap)**:
   - Tambahkan `public/rendered` ke daftar shared paths pada atomic deployment Dev dan Staging agar hasil render bertahan lintas rilis.
