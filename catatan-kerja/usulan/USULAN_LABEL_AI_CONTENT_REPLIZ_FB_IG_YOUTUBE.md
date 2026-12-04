# Usulan Penanganan Label AI Content (Repliz API: Facebook, Instagram, YouTube)

Tanggal: 4 Desember 2026  
Konteks: Pengguna menerima **warning dari Facebook** karena konten AI yang dipublikasikan belum terlabeli sebagai **AI Content**, serta meminta pengecekan dukungan label AI pada spesifikasi resmi Repliz (`https://api.repliz.com/public-json`) untuk **Facebook (FB), Instagram (IG), dan YouTube**.

---

## 1. Jawaban dari Spesifikasi Resmi Repliz (`https://api.repliz.com/public-json`)

Pada skema `ScheduleAdditionalInfo` (digunakan oleh `POST /public/schedule` dan `PUT /public/schedule/{scheduleId}`), Repliz menyediakan field boolean `additionalInfo.isAiGenerated` dengan deskripsi resmi sebagai berikut:

> **isAiGenerated** (`boolean`, default `false`):  
> *"TikTok `video`, YouTube `video`, Facebook `reel`, Pinterest, and Threads. Declares that the post was made or changed with AI, with each platform own label. On Threads it labels the post and every reply of the thread. Default `false`."*

Berikut status dukungannya untuk tiga platform yang ditanyakan:

| Platform | Bisa Dilabeli AI via Repliz? | Tipe Postingan yang Didukung `isAiGenerated` | Catatan Penting |
|---|---|---|---|
| **Facebook (`facebook`)** | **YA (Terbatas)** | **Hanya `type: "reel"` (Facebook Reel)** | Tidak berlaku untuk Facebook `video` (feed video biasa), `image`, `album`, `link`, `text`, maupun `story`. |
| **YouTube (`youtube`)** | **YA** | **`type: "video"`** (termasuk YouTube Shorts) | YouTube di Repliz hanya memakai `type: "video"` (Shorts otomatis dikenali YouTube dari rasio vertikal & durasi). |
| **Instagram (`instagram`)** | **BELUM BISA** | *Tidak terdaftar di `isAiGenerated`* | Instagram tidak termasuk dalam daftar platform yang didukung `additionalInfo.isAiGenerated` di Repliz OpenAPI (bahkan tipe `Reels` di Repliz saat ini hanya terdaftar untuk Facebook, sedangkan IG memakai `video`/`image`/`album`/`story`). |

*Catatan tambahan:* Meskipun **Meta Graph API resmi untuk Instagram** (`POST /{ig-user-id}/media`) sebenarnya sudah memiliki parameter `is_ai_generated=true`, **Repliz API belum meneruskan/mendokumentasikan parameter tersebut untuk Instagram**.

---

## 2. Temuan Akar Masalah di CF Studio Saat Ini (Mengapa FB Memberi Warning)

Setelah menelusuri alur penjadwalan dan worker publikasi di codebase CF Studio, ditemukan **4 celah** yang menyebabkan postingan Facebook (dan sebagian YouTube) terkirim tanpa label AI:

### Celah 1 (Kritis): Video ke Facebook Dikirim sebagai `type: "video"`, Bukan `type: "reel"`
Di [lib/publishing-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/publishing-worker.js#L71-L80), fungsi `getReplizPostType(platform, mediaType)` memetakan Facebook sebagai berikut:
- Jika `media_type === 'reels'` → mengirim `type: 'reel'` ke Repliz.
- Jika `media_type === 'video'` → mengirim `type: 'video'` ke Repliz.

Namun, beberapa jalur utama di CF Studio **mengirim `media_type: 'video'`** (bukan `'reels'`):
1. **Auto Pipeline Scheduler** ([lib/auto-pipeline-scheduler-runner.js](file:///Users/sabeqmmursyid/_cfstudio/lib/auto-pipeline-scheduler-runner.js#L721-L723)):
   `const resolvedMediaType = isStaticImageItem ? 'image' : 'video';`
2. **Content Studio Approval Dispatch** ([lib/contentflow-studio-publishing.js](file:///Users/sabeqmmursyid/_cfstudio/lib/contentflow-studio-publishing.js#L13)):
   `media_type: t.output_media_type==='image'?'image':'video'`
3. **MCP Tools (`cf_create_publishing_job` & `cf_publish_storyboard`)** ([apps/mcp/tools.mjs](file:///Users/sabeqmmursyid/_cfstudio/apps/mcp/tools.mjs#L451)):
   Default `media_type` adalah `'video'`.
4. **Agent Publishing Service** ([lib/agent-publishing-service.js](file:///Users/sabeqmmursyid/_cfstudio/lib/agent-publishing-service.js#L67)):
   Memakai `cfItem.media_type || 'video'`.

**Dampak:** Walaupun `is_ai_generated: true` sudah terisi (misalnya di Auto Pipeline Scheduler), karena `type` yang dikirim ke Repliz untuk Facebook adalah `'video'` dan bukan `'reel'`, **Repliz / Facebook tidak menerapkan label `isAiGenerated`**.

### Celah 2 (Kritis): Jalur MCP Tidak Mengirim `is_ai_generated` → Fallback `false` untuk FB & YouTube
1. Di [apps/mcp/tools.mjs](file:///Users/sabeqmmursyid/_cfstudio/apps/mcp/tools.mjs#L459-L477), `dispatchPublishingWithLookup` (`cf_create_publishing_job` & `cf_publish_storyboard`) tidak memiliki argumen dan tidak meneruskan `is_ai_generated` ke `/api/v2/publishing/jobs`.
2. Di [lib/publishing-contract.js](file:///Users/sabeqmmursyid/_cfstudio/lib/publishing-contract.js#L195-L197), jika `is_ai_generated === undefined`:
   ```js
   const isAiGen = is_ai_generated !== undefined
     ? !!is_ai_generated
     : (platform === 'tiktok' ? true : false);
   ```
   Karena `platform` di body request sering kosong (memakai `account_ids`), hasilnya jatuh ke **`false`** untuk semua akun.
3. Di [lib/publishing-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/publishing-worker.js#L824-L826), worker hanya memaksa `true` untuk TikTok (`job.platform === 'tiktok' ? (job.is_ai_generated !== false) : !!job.is_ai_generated`). Akibatnya **Facebook, YouTube, dan Threads dari jalur MCP terkirim `isAiGenerated: false`**.

### Celah 3: UI `PublishingScheduler` Menganggap Label AI Khusus TikTok
Di [app/content-flow/PublishingScheduler.js](file:///Users/sabeqmmursyid/_cfstudio/app/content-flow/PublishingScheduler.js#L3713-L3729):
- Keterangan checkbox berbunyi: *"Wajib dicentang jika mempublikasikan konten hasil buatan AI ke TikTok."*
- Auto-check di baris `3460-3463` hanya memaksa centang untuk `tiktok`, tanpa memberi tahu operator bahwa **YouTube Video, Facebook Reel, Threads, dan Pinterest** juga memakai flag ini, serta tanpa peringatan bahwa **Instagram** dan **Facebook non-Reel (`image`/`video`)** belum didukung `isAiGenerated` oleh Repliz.

### Celah 4: Konten Gambar (Poster Resep / Foto AI) & Instagram Tidak Membawa Metadata AI
- Konten hasil render ulang CF Studio (FFmpeg, Remotion, Playwright/HTML-to-Image) menghasilkan file baru tanpa metadata provenance **C2PA** maupun **IPTC `DigitalSourceType = trainedAlgorithmicMedia`**.
- Ketika dikirim ke **Instagram** atau **Facebook `image`**, Meta tidak menemukan flag API dari Repliz maupun metadata AI di file, sehingga konten fotorealistis AI berisiko dianggap tidak dilabeli dan memicu warning Meta.

---

## 3. Usulan Solusi Bertahap

### Tahap 1 — Perbaikan Inti Jalur Repliz (Untuk Facebook Reel & YouTube)

1. **Pastikan Video Pendek/Vertikal ke Facebook Dikirim sebagai `type: "reel"` (`media_type: "reels"`):**
   - Ubah default pengiriman video di [lib/auto-pipeline-scheduler-runner.js](file:///Users/sabeqmmursyid/_cfstudio/lib/auto-pipeline-scheduler-runner.js#L723), [lib/contentflow-studio-publishing.js](file:///Users/sabeqmmursyid/_cfstudio/lib/contentflow-studio-publishing.js#L13), dan default schema di [apps/mcp/tools.mjs](file:///Users/sabeqmmursyid/_cfstudio/apps/mcp/tools.mjs#L2253) agar memakai `'reels'` untuk output video pendek vertikal (yang mana di `getReplizPostType` otomatis tetap dikirim sebagai `'video'` untuk TikTok/YT/IG/Threads, dan menjadi `'reel'` untuk Facebook).
   - Tambahkan pengaman di `getReplizPostType('facebook', mediaType)`: hanya kirim `'reel'` jika memang memenuhi syarat Reels (misal bila ada metadata/durasi atau pilihan tipe `video` eksplisit untuk video panjang/landscape 16:9 yang bukan Reels, tetap pakai `'video'` dengan peringatan).

2. **Jadikan `is_ai_generated: true` Sebagai Default Global Pipeline AI CF Studio:**
   - Di [lib/publishing-contract.js](file:///Users/sabeqmmursyid/_cfstudio/lib/publishing-contract.js#L195-L197): ubah fallback ketika `is_ai_generated === undefined` menjadi `true` (kecuali pengguna secara eksplisit mengirim `is_ai_generated: false` untuk konten non-AI). *(Catatan: akan menyesuaikan assertion unit test di [tests/repliz-client.test.js](file:///Users/sabeqmmursyid/_cfstudio/tests/repliz-client.test.js#L236-L244)).*
   - Di [apps/mcp/tools.mjs](file:///Users/sabeqmmursyid/_cfstudio/apps/mcp/tools.mjs): tambahkan parameter opsional `is_ai_generated` (default `true`) pada `cf_create_publishing_job` dan `cf_publish_storyboard`, lalu teruskan ke `/api/v2/publishing/jobs`.
   - Di [lib/publishing-worker.js](file:///Users/sabeqmmursyid/_cfstudio/lib/publishing-worker.js#L824-L826): seragamkan pembacaan `job.is_ai_generated !== false` (atau langsung `Boolean(job.is_ai_generated)` setelah default di DB/contract dipastikan `true`).

3. **Perbarui UI & Peringatan di `PublishingScheduler.js`:**
   - Perbarui keterangan checkbox *Label AI-Generated Content (AIGC)* agar menyebutkan dukungan resmi Repliz: **TikTok Video, YouTube Video/Shorts, Facebook Reel, Threads, dan Pinterest**.
   - Tampilkan **banner peringatan non-blokir** apabila pengguna memilih akun **Instagram** atau memilih **Facebook non-Reel** (`image` atau `video` non-reel) saat `is_ai_generated` dicentang, dengan penjelasan bahwa Repliz belum meneruskan label AI untuk format tersebut sehingga perlu penandaan *"AI info"* manual di Meta/IG (atau opsi mitigasi Tahap 2).

---

### Tahap 2 — Opsi Penanganan Khusus Instagram & Facebook Gambar/Non-Reel

Karena Repliz `/public-json` belum mendukung `isAiGenerated` untuk **Instagram** dan **Facebook `image`/`video`**, ada 3 opsi yang dapat dipilih (bisa dikombinasikan):

1. **Opsi A — Eksperimen Penyematan Metadata IPTC/XMP (`trainedAlgorithmicMedia`) Sebelum Upload:**
   - Sebelum file diunggah ke Google Drive / R2 staging, suntikkan metadata standar industri yang dibaca Meta (`IPTC DigitalSourceType = http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia`) pada file JPEG/PNG/MP4.
   - **Risiko/Syarat Uji:** Repliz atau CDN perantara berpotensi menghapus metadata file saat memproses media. Perlu 1–2 kali uji tayang langsung ke IG/FB via Repliz untuk memastikan label *"AI info"* muncul otomatis di Meta.

2. **Opsi B — Jalur Meta Direct (`lib/meta-publisher.js`) Khusus Instagram:**
   - CF Studio sudah memiliki integrasi langsung ke Meta Graph API di [lib/meta-publisher.js](file:///Users/sabeqmmursyid/_cfstudio/lib/meta-publisher.js#L395-L438) (`createInstagramContainer`).
   - Meta Graph API resmi (`POST /{ig-user-id}/media`) mendukung parameter `is_ai_generated: true`.
   - Jika akun Instagram dihubungkan via provider `meta` (bukan `repliz`), CF Studio dapat langsung mengirim `is_ai_generated: true` ke Instagram saat membuat container media.
   - *Trade-off:* Akun IG harus terhubung langsung lewat Meta App / token di CF Studio (tidak memakai koneksi Repliz).

3. **Opsi C — Pengingat Telegram / SOP Operator + Request Fitur ke Tim Repliz:**
   - Mengirimkan penanda di notifikasi Telegram *"Sudah Tayang"* untuk postingan IG / FB `image` agar operator menandai *"Add AI info"* secara manual di aplikasi Instagram / Meta Business Suite bila konten bersifat fotorealistis.
   - Sekaligus menghubungi tim support Repliz untuk meminta dukungan `additionalInfo.isAiGenerated` pada Instagram (karena Instagram Graph API sudah mendukung parameter `is_ai_generated`).

---

## 4. Ringkasan Poin Persetujuan yang Dibutuhkan

Sebelum masuk ke tahap mockup/implementasi, mohon konfirmasi beberapa keputusan berikut:

1. **Perilaku Default Facebook Video di Auto Pipeline, Content Studio, & MCP:**  
   Apakah disetujui seluruh video pendek vertikal yang dikirim ke **Facebook via Repliz** otomatis memakai `type: "reel"` (`media_type: "reels"`) agar `isAiGenerated: true` aktif di Facebook? *(Video 16:9 / >90 detik tetap memakai `video` dengan peringatan).*
2. **Default Global `is_ai_generated: true`:**  
   Apakah disetujui default `is_ai_generated` diubah menjadi `true` untuk semua platform di `validateScheduleRequest` & MCP `cf_create_publishing_job` / `cf_publish_storyboard` (dengan opsi mematikan secara eksplisit `false` jika konten bukan AI)?
3. **Strategi untuk Instagram & Facebook Gambar (`image`):**  
   Dari Opsi A (uji metadata IPTC `trainedAlgorithmicMedia`), Opsi B (parameter `is_ai_generated` di Meta Direct `meta-publisher.js` untuk akun IG non-Repliz), dan Opsi C (pengingat manual di notif tayang / request ke Repliz), mana saja yang ingin dijalankan?
