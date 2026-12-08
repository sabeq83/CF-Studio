# Usulan Penyempurnaan TTS Studio: Dukungan ElevenLabs & Integrasi MCP CF Studio

Tanggal: 8 Desember 2026  
Menu Terkait: **TTS Studio** (`/tts-studio`) & **Akses MCP & Operator** (`/settings/mcp-access`)  
Status: **Usulan (Menunggu Persetujuan Pengguna)**

---

## 1. Ringkasan Tujuan

Menyempurnakan modul **TTS Studio** (`/tts-studio`) agar:
1. Mendukung **ElevenLabs TTS Engine** sebagai pilihan penyedia API beserta seluruh katalog **voice persona** (Indonesia & Inggris), pilihan model, dan parameter suaranya.
2. Menyediakan **endpoint API terotentikasi & tool MCP (`cf_tts_*`)** sehingga AI Agent (Claude Desktop, Antigravity, Cursor, dll.) dapat memproses TTS, memantau hasil, me-render ulang klip, dan mengambil file audio langsung melalui **CF Studio MCP**.

---

## 2. Audit Kondisi Kode Saat Ini

Berdasarkan penelusuran kode aktual di repositori:

### A. Yang Sudah Tersedia di Codebase
- **Kredensial ElevenLabs per Tenant**: [app/settings/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/page.js) sudah menyimpan `elevenlabs_api_key` ke `tenant_settings` dan menyediakan tombol uji (`/api/settings/test-elevenlabs`).
- **Katalog Voice & Model ElevenLabs**: [lib/voice-constants.js](file:///Users/sabeqmmursyid/_cfstudio/lib/voice-constants.js) sudah mendefinisikan:
  - `ELEVENLABS_MODELS` (3 model): `eleven_multilingual_v2`, `eleven_turbo_v2_5`, `eleven_flash_v2_5`.
  - `ELEVENLABS_ID_VOICES` (14 persona Bahasa Indonesia: 7 Pria — `Zan`, `Andi`, `Pratama`, `Bram`, `Dakocan`, `Ahmad`, `Mizan`; 7 Wanita — `Putri Maharani`, `Maya`, `Naya`, `Arunika`, `Citra`, `Ratih`, `Dila`).
  - `ELEVENLABS_EN_VOICES` (14 persona Bahasa Inggris: 7 Pria — `Mark`, `Grandpa Spuds`, `Adam (Brooding)`, `JM`, `Adam (Classic)`, `Alex`, `Jackson`; 7 Wanita — `Jessica`, `Hope`, `Cassidy`, `Brittney`, `Arabella`, `Jessica Anne Bogart`, `Lauren B`).
  - Helper `getAvailableVoices(provider, language)` dan `getDefaultVoicePersona(provider, language)`.
- **Engine Eksekusi ElevenLabs**: [lib/elevenlabs-tts.js](file:///Users/sabeqmmursyid/_cfstudio/lib/elevenlabs-tts.js) sudah memiliki `generateElevenLabsVOWithTimestamps` (menghasilkan MP3 + word-level timestamps sidecar `.timings.json`, dengan fallback otomatis ke endpoint standar) dan `resolveElevenLabsVoice` (mendukung ID katalog, nama ramah case-insensitive, maupun Custom VoiceLab ID `>= 10` karakter).
- **Sanitasi Teks Multi-Provider**: [lib/tts-text-sanitizer.js](file:///Users/sabeqmmursyid/_cfstudio/lib/tts-text-sanitizer.js) sudah menyediakan `prepareTtsSpeechText` untuk membersihkan tag micro-acting MiniMax (`<#1.5#>`, `(laughs)`) agar tidak dibacakan literal oleh ElevenLabs/Gemini.
- **Penyimpanan Word Timings di DB**: [lib/db.js](file:///Users/sabeqmmursyid/_cfstudio/lib/db.js) sudah memiliki `saveClipWordTimings(clipId, words, source)`.

### B. Celah & Bug yang Ditemukan di TTS Studio Saat Ini
1. **UI `/tts-studio` ([app/tts-studio/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/tts-studio/page.js))**:
   - Dropdown `Pilih Penyedia API` (`#api-provider-select`) hanya memuat `minimax` dan `gemini`.
   - Pemilih `Target Bahasa` (`id-ID` / `en-US`) hanya muncul saat `apiProvider === 'minimax'`.
   - Ekstensi file unduhan pada baris 486 masih hardcoded `apiProvider === 'minimax' ? 'mp3' : 'wav'` (akan keliru menjadi `.wav` untuk ElevenLabs).
   - Styling di [app/tts-studio/studio.css](file:///Users/sabeqmmursyid/_cfstudio/app/tts-studio/studio.css) dan `page.js` masih memakai sebagian token lama (`--bg-card`, `--border`, `--accent-light`, `#0984e3`), belum sepenuhnya mengikuti token semantik `app/theme.css`.
2. **Backend `/api/tts-studio` ([app/api/tts-studio/route.js](file:///Users/sabeqmmursyid/_cfstudio/app/api/tts-studio/route.js))**:
   - Belum ada cabang eksekusi untuk `provider_active === 'elevenlabs'`.
   - Ekstensi file output di Path A (baris 24) dan Path B (baris 132) masih `provider_active === 'minimax' ? 'mp3' : 'wav'`. ElevenLabs menghasilkan **MP3**, sehingga harus diperlakukan sebagai `.mp3`.
   - Belum memanggil `prepareTtsSpeechText` sebelum sintesis.
   - **Bug existing pada Path A (Regenerasi Klip)**:
     - Baris 41: `SET status = "processing"` memakai tanda kutip ganda (tidak valid sebagai string literal di PostgreSQL).
     - Baris 45: `batch_id: batchId` memicu `ReferenceError` karena variabel parameter bernama `batch_id`.
3. **Isolasi Multi-Tenant & Kebocoran Fallback API Key (Temuan Kritis)**:
   - Ketiga route `app/api/tts-studio/route.js`, `campaign-data/route.js`, dan `completed-batches/route.js` belum dibungkus `withTenantContext(...)`. Akibatnya, `getActiveTenantId()` jatuh ke `default_tenant`, sehingga tenant lain tidak memakai API key milik tenant-nya sendiri.
   - Tabel `tts_studio_batches` belum terdaftar di `isolatedTables` dalam [lib/db.js](file:///Users/sabeqmmursyid/_cfstudio/lib/db.js) (dan perlu migrasi kolom `tenant_id` di PostgreSQL).
   - Fallback query di [lib/elevenlabs-tts.js](file:///Users/sabeqmmursyid/_cfstudio/lib/elevenlabs-tts.js#L117) dan [lib/minimax-tts.js](file:///Users/sabeqmmursyid/_cfstudio/lib/minimax-tts.js#L145) melakukan `SELECT setting_value FROM tenant_settings WHERE setting_key = '...'` tanpa `WHERE tenant_id = ?`, yang berisiko membaca kunci milik tenant lain apabila tenant aktif belum mengisi API key.
4. **MCP Server ([apps/mcp/tools.mjs](file:///Users/sabeqmmursyid/_cfstudio/apps/mcp/tools.mjs))**:
   - Belum ada tool MCP untuk TTS Studio maupun endpoint `/api/v2/tts-studio/*` untuk operator.

---

## 3. Usulan 1: Penambahan ElevenLabs & Voice Persona di TTS Studio (`/tts-studio`)

### 3.1. Antarmuka Pengguna (UI)
*(Sesuai SOP, tahap implementasi UI akan diawali dengan pembuatan Mockup HTML di `public/mockup_tts_studio_elevenlabs.html` untuk disetujui terlebih dahulu.)*

1. **Pilihan Penyedia API**:
   - Tambahkan `<option value="elevenlabs">ElevenLabs TTS Engine (Ultra-Realistic MP3)</option>` pada dropdown `#api-provider-select`.
2. **Konfigurasi Khusus Saat `elevenlabs` Dipilih**:
   - **Target Bahasa**: `Bahasa Indonesia (id-ID)` atau `English (en-US)` — otomatis mengganti daftar kartu persona antara `ELEVENLABS_ID_VOICES` (14 suara) dan `ELEVENLABS_EN_VOICES` (14 suara) serta menyetel persona default via `getDefaultVoicePersona('elevenlabs', targetLanguage)`.
   - **Model ElevenLabs** (`ELEVENLABS_MODELS`):
     - `eleven_multilingual_v2` — Multilingual v2 (Rekomendasi ID/EN)
     - `eleven_turbo_v2_5` — Turbo v2.5 (Ultra-Fast 300ms)
     - `eleven_flash_v2_5` — Flash v2.5 (Super Ringan)
   - **Pemilihan Voice Persona**:
     - Grid kartu persona menampilkan avatar, nama persona, label gender & kategori (mis. `Male • Conversational`, `Female • Marketing`), deskripsi karakter suara, dan ringkasan Voice ID.
   - **Custom Voice ID (VoiceLab, Opsional)**:
     - Input teks opsional `elevenlabs_custom_voice_id` seperti di Preset Manager ([app/settings/presets/page.js](file:///Users/sabeqmmursyid/_cfstudio/app/settings/presets/page.js#L1586-L1595)). Jika diisi, ID kloningan ini menjadi prioritas di atas kartu persona yang dipilih.
   - **Dinamika Suara yang Akurat Terhadap API ElevenLabs**:
     - **Speed**: Slider disesuaikan ke rentang resmi ElevenLabs `0.7x` s/d `1.2x` (step `0.05`, default `1.0x`), sementara MiniMax tetap `0.5x` s/d `2.0x`.
     - **Voice Stability**: Slider `0.00` – `1.00` (step `0.05`, default `0.50`).
     - **Similarity Boost**: Slider `0.00` – `1.00` (step `0.05`, default `0.75`).
     - **Volume**: ElevenLabs API tidak mendukung parameter `volume` secara native. Di UI, slider Volume disembunyikan/dinonaktifkan dengan catatan singkat saat mode ElevenLabs aktif agar tidak memberi kesan kontrol palsu (kecuali pengguna menginginkan post-processing volume lewat FFmpeg).
3. **Tombol Unduh & Pratinjau**:
   - Ekstensi unduhan otomatis mengikuti format asli klip (`.mp3` untuk MiniMax & ElevenLabs, `.wav` untuk Gemini).
4. **Kepatuhan Semantic CSS Tokens**:
   - Seluruh panel baru dan pembaruan styling pada `app/tts-studio/page.js` & `app/tts-studio/studio.css` diselaraskan ke token `app/theme.css` (`var(--surface-raised)`, `var(--border-subtle)`, `var(--text-primary)`, `var(--action-primary)`, dll.) agar nyaman di Light Mode maupun Dark Mode.

### 3.2. Backend & Database
1. **Service Terpusat (`lib/tts-studio-service.js`)**:
   - Menyatukan logika sintesis batch, regenerasi 1 klip, sanitasi teks (`prepareTtsSpeechText`), resolusi persona (`resolveElevenLabsVoice`), validasi parameter, dan pencatatan ke `tts_studio_batches` & `tts_studio_clips` agar tidak ada duplikasi antara `/api/tts-studio` dan `/api/v2/tts-studio`.
2. **Dukungan ElevenLabs di Sintesis**:
   - Output file menggunakan ekstensi `.mp3`.
   - Memanggil `generateElevenLabsVOWithTimestamps(cleanText, resolvedVoiceId, localPath, { language, model, speed, stability, similarity_boost })`.
   - Menyimpan hasil `wordTimings` ke DB lewat `saveClipWordTimings(clipId, wordTimings, source)` sehingga langsung siap dipakai fitur subtitle/motion text bila batch digunakan di Video Studio.
3. **Migrasi Skema `tts_studio_batches` (PostgreSQL)**:
   - Menambahkan kolom secara aman (`ADD COLUMN IF NOT EXISTS`):
     - `tenant_id TEXT NOT NULL DEFAULT 'default_tenant'` + index `(tenant_id, created_at DESC)`
     - `language TEXT DEFAULT 'id-ID'`
     - `elevenlabs_stability DOUBLE PRECISION`
     - `elevenlabs_similarity_boost DOUBLE PRECISION`
   - Mendaftarkan `tts_studio_batches` ke `isolatedTables` di `lib/db.js` dan membungkus semua endpoint `/api/tts-studio/*` dengan `withTenantContext`.
4. **Perbaikan Bug Existing**:
   - Memperbaiki Path A (`batch_id` & `'processing'`) di `app/api/tts-studio/route.js`.
   - Memperbaiki fallback query `tenant_settings` di `lib/elevenlabs-tts.js` dan `lib/minimax-tts.js` agar wajib menyaring `AND tenant_id = ?` (berdasarkan `getActiveTenantId()`), sehingga tidak pernah bocor antar tenant.

---

## 4. Usulan 2: Akses TTS Studio Melalui MCP CF Studio

### 4.1. Endpoint Operator `/api/v2/tts-studio/*`
Seluruh endpoint menggunakan `withTenantContext` sehingga otomatis mendukung autentikasi sesi web maupun token Remote/Stdio MCP (`Authorization: Bearer`, `X-Tenant-Override`, pengecekan scope di `lib/operator-auth.js`, dan `allowed_tools` di `operator_credentials`):

| Method & Path | Scope Operator | Fungsi |
|---|---|---|
| `GET /api/v2/tts-studio/voices` | `content:read` | Daftar provider (`minimax`, `gemini`, `elevenlabs`), model, daftar persona (ID/EN), rentang parameter, serta status kesiapan API key tenant (`has_minimax_key`, `has_gemini_key`, `has_elevenlabs_key` — boolean, tanpa mengekspos kunci). |
| `GET /api/v2/tts-studio/batches` | `content:read` | Daftar batch TTS di tenant aktif (filter opsional `provider`, `limit`, `include_clips`). |
| `POST /api/v2/tts-studio/batches` | `content:create` | Membuat batch TTS baru (1 atau multi-klip, hingga maks. 30 klip per panggilan) dan mengembalikan `batch_id` + daftar klip & URL audio. |
| `GET /api/v2/tts-studio/batches/[batchId]` | `content:read` | Detail satu batch lengkap dengan seluruh klip, `audio_url`, `word_timings` (opsional), dan `audio_base64` (opsional per `clip_index`). |
| `POST /api/v2/tts-studio/batches/[batchId]/regenerate` | `content:create` | Render ulang 1 klip tertentu (`clip_index`) pada batch yang sudah ada (bisa ubah teks atau parameter suara). |
| `GET /api/v2/tts-studio/batches/[batchId]/clips/[clipIndex]/audio` | `content:read` | Unduh/stream biner MP3/WAV secara langsung via Bearer token (berguna bila jalur file statis `/temp/...` tidak dapat diakses langsung oleh klien). |

### 4.2. Daftar Tool MCP Baru (`apps/mcp/tools.mjs`)

Mengikuti konvensi `cf_*` terbaru (tanpa duplikat `makna_*` sesuai parity test):

1. **`cf_tts_list_voices`** *(Read-Only · Scope: `content:read`)*
   - Parameter opsional: `provider` (`minimax` | `gemini` | `elevenlabs`), `language` (`id-ID` | `en-US`).
   - Output: katalog model, daftar persona suara (ID, nama, gender, kategori, deskripsi), rentang validasi parameter tiap provider, dan status boolean ketersediaan API key pada tenant aktif.
2. **`cf_tts_generate`** *(Write · Scope: `content:create`)*
   - Parameter:
     - `clips`: `string[]` (wajib, 1–30 klip naskah)
     - `provider`: `'minimax' | 'gemini' | 'elevenlabs'` (default `'elevenlabs'` atau `'minimax'`)
     - `language`: `'id-ID' | 'en-US'` (default `'id-ID'`)
     - `voice_persona`: string opsional (ID persona, nama persona ramah, atau Custom VoiceLab ID; otomatis memilih default sesuai `provider` + `language` jika kosong)
     - `model`: string opsional (mis. `'eleven_multilingual_v2'`, `'eleven_turbo_v2_5'`, `'eleven_flash_v2_5'`, `'speech-2.8-turbo'`, `'speech-2.8-hd'`)
     - `speed`: number opsional
     - `volume`: number opsional (MiniMax/Gemini)
     - `stability`: number opsional (`0.0–1.0`, khusus ElevenLabs)
     - `similarity_boost`: number opsional (`0.0–1.0`, khusus ElevenLabs)
     - `gemini_8s`: boolean opsional (khusus Gemini)
     - `include_word_timings`: boolean opsional (default `false` agar payload ringkas)
     - `include_audio_base64`: boolean opsional (default `false`; jika `true`, hanya diizinkan untuk batch 1 klip atau ukuran total kecil agar respons MCP tidak meluap)
     - `expected_tenant_id`: string opsional (guard tenant aktif sebelum eksekusi)
   - Output: `batch_id`, `tenant_id`, `provider`, `voice_persona`, `model`, ringkasan status, dan daftar klip (`clip_index`, `status`, `audio_path`, `audio_url`, `mime_type`, `file_size_bytes`, `word_timings_count`).
3. **`cf_tts_list_batches`** *(Read-Only · Scope: `content:read`)*
   - Parameter opsional: `provider`, `limit` (default `20`, maks `50`).
   - Output: daftar riwayat batch TTS di tenant aktif beserta jumlah klip selesai/gagal (siap dipakai ulang `batch_id`-nya di Video Studio).
4. **`cf_tts_get_batch`** *(Read-Only · Scope: `content:read`)*
   - Parameter: `batch_id` (wajib), `include_word_timings` (opsional), `clip_index` & `include_audio_base64` (opsional, untuk mengambil audio biner base64 dari 1 klip tertentu, dibatasi mis. maks 5 MB).
5. **`cf_tts_regenerate_clip`** *(Write · Scope: `content:create`)*
   - Parameter: `batch_id` (wajib), `clip_index` (wajib), opsional `text`, `provider`, `language`, `voice_persona`, `model`, `speed`, `volume`, `stability`, `similarity_boost`, `gemini_8s`, `expected_tenant_id`.

### 4.3. Tantangan Teknis & Mitigasinya

1. **Akses Audio dari AI Agent Jarak Jauh (Remote MCP)**:
   - Pada `apps/mcp/server.mjs`, `CF_STUDIO_OPERATOR_BASE_URL` di server Mac Mini sering bernilai `http://127.0.0.1:5010`. Jika AI Agent berada di komputer lain (mengakses `/mcp` lewat Tailscale `100.95.245.55:7030`), maka `audio_url` yang memakai `127.0.0.1` tidak bisa diunduh oleh PC klien.
   - **Solusi**:
     - Tambahkan dukungan env `CF_STUDIO_PUBLIC_BASE_URL` (mis. `http://100.95.245.55:5010`) pada `toAbsolutePreviewUrl` di `apps/mcp/tools.mjs` (dengan fallback ke `CF_STUDIO_OPERATOR_BASE_URL`).
     - Sediakan parameter `include_audio_base64` pada `cf_tts_get_batch` (dan `cf_tts_generate` saat 1 klip) serta endpoint stream `/api/v2/tts-studio/batches/[batchId]/clips/[clipIndex]/audio`, sehingga AI Agent di PC mana pun tetap dapat memperoleh audio MP3/WAV secara langsung tanpa bergantung pada konfigurasi jaringan statis.
2. **Lokasi Penyimpanan File Audio (`public/temp` vs Folder Persisten)**:
   - Saat ini TTS Studio menyimpan file ke `public/temp/tts_studio_*.mp3|wav`. Karena folder `temp` berpotensi dibersihkan berkala, direkomendasikan menyimpan hasil TTS Studio baru ke `public/uploads/tts-studio/` (yang termasuk dalam `shared/` pada Atomic Deployment Mac Mini) sambil tetap kompatibel membaca file lama di `public/temp/`.
3. **Kontrol Akses Per-PC (`/settings/mcp-access`)**:
   - Menambahkan 5 tool `cf_tts_*` ke `MCP_TOOL_CATALOG_PREVIEW` di [lib/operator-credentials-admin.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-credentials-admin.js) agar Superadmin dapat memilih atau membatasi akses TTS Studio per token PC operator.
4. **Scope Default `operator-auth.js`**:
   - Karena `resolveRequiredOperatorScopeForRequest` di [lib/operator-auth.js](file:///Users/sabeqmmursyid/_cfstudio/lib/operator-auth.js#L138-L153) otomatis memetakan `GET` ke `content:read` dan `POST` ke `content:create`, seluruh preset operator mulai dari `Content Operator` ke atas sudah dapat memakai `cf_tts_generate`, sementara `Viewer / Auditor` hanya bisa memanggil `cf_tts_list_voices`, `cf_tts_list_batches`, dan `cf_tts_get_batch`.

---

## 5. Rencana Tahapan Implementasi (Jika Usulan Disetujui)

1. **Persiapan Branch**: Buat branch `fitur/tts-studio-elevenlabs-mcp` dari `main` terbaru.
2. **Tahap 1 (SOP Wajib UI): Mockup HTML**: Buat `public/mockup_tts_studio_elevenlabs.html` (Light/Dark Mode, semantic tokens) dan sajikan di `http://127.0.0.1:4199/mockup_tts_studio_elevenlabs.html` untuk review tampilan kontrol ElevenLabs + persona suara.
3. **Tahap 2: Database & Service Inti**:
   - Migrasi kolom `tenant_id`, `language`, `elevenlabs_stability`, `elevenlabs_similarity_boost` di `tts_studio_batches` + daftarkan ke `isolatedTables`.
   - Perbaikan isolasi `tenant_settings` di `lib/elevenlabs-tts.js` & `lib/minimax-tts.js`.
   - Pembuatan `lib/tts-studio-service.js` + pembaruan `app/api/tts-studio/*` & pembuatan `app/api/v2/tts-studio/*`.
4. **Tahap 3: UI TTS Studio**: Pembaruan `app/tts-studio/page.js` dan `app/tts-studio/studio.css`.
5. **Tahap 4: MCP Tools & Parity Test**: Penambahan `cf_tts_*` di `apps/mcp/tools.mjs`, pembaruan `MCP_TOOL_CATALOG_PREVIEW`, dan unit/integration test di `tests/`.
6. **Tahap 5: Verifikasi & Deploy ke Dev (`5020/7020`)**: Pengujian lokal (`PG_SEARCH_PATH=dev`), pembaruan kartu menu `sot/menus/kartu/tts-studio.md` & `mcp-access.md`, lalu deploy ke server Dev untuk uji pengguna.

---

## 6. Poin Keputusan untuk Pengguna

Sebelum masuk ke penyusunan `implementation_plan.md` dan pembuatan mockup, mohon konfirmasi beberapa detail berikut:
1. **Lokasi penyimpanan file audio baru**: Apakah setuju file hasil TTS Studio disimpan ke folder persisten `public/uploads/tts-studio/` (masuk `shared/` atomic deploy, agar tidak terhapus pembersihan `/temp`) sambil tetap mendukung pembacaan batch lama di `public/temp/`?
2. **Kontrol Volume pada ElevenLabs**: Karena API ElevenLabs tidak memiliki parameter `volume` native, apakah saat memilih ElevenLabs kontrol Volume disembunyikan saja (disarankan, ringkas), atau ingin diproses tambahan via FFmpeg?
3. **Penghapusan Batch via MCP**: Apakah AI Agent perlu diberi tool hapus batch (`cf_tts_delete_batch`), atau cukup 5 tool non-destruktif (`cf_tts_list_voices`, `cf_tts_generate`, `cf_tts_list_batches`, `cf_tts_get_batch`, `cf_tts_regenerate_clip`)?
4. **Perubahan DB**: Perlu diketahui bahwa rencana ini mengusulkan penambahan kolom `tenant_id`, `language`, `elevenlabs_stability`, dan `elevenlabs_similarity_boost` pada tabel `tts_studio_batches` (aman dan bersifat additive dengan default `'default_tenant'`).
