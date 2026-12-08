# Kartu Menu: TTS Studio

Terakhir dicek: 8 Desember 2026 · Versi aplikasi: v2.79.0+ (branch `fitur/tts-studio-elevenlabs-mcp`)
Alamat: `/tts-studio` · Kelompok: TOOLS · Kunci izin menu: `tts_studio`

## Fungsi
Studio pembuatan suara pengisi (voice-over) otomatis berbasis AI. Menghasilkan audio klip per adegan dari naskah teks bebas maupun draf kampanye menggunakan penyedia suara MiniMax AI, **ElevenLabs**, atau Gemini TTS API, tersimpan persisten per-tenant di database untuk dipakai video editor maupun diakses oleh AI Agent melalui MCP CF Studio.

## Alur pakai
1. Pilih sumber teks: tulis manual (multi-adegan) atau impor dari kampanye RE Autopilot.
2. Pilih penyedia AI (`minimax`, `elevenlabs`, atau `gemini`), target bahasa (`id-ID` / `en-US` untuk MiniMax & ElevenLabs), model, dan persona suara (atau Custom VoiceLab ID untuk ElevenLabs).
3. Atur dinamika audio (kecepatan `0.70x–1.20x`, Stability & Similarity Boost untuk ElevenLabs; kecepatan & volume untuk MiniMax/Gemini).
4. Klik buat suara; dengarkan pratinjau tiap klip, render ulang per klip jika perlu, dan unduh (`.mp3` untuk MiniMax/ElevenLabs, `.wav` untuk Gemini) atau pakai batch di Video Studio.

## Terhubung dengan
- Menyuplai audio ke: Video Studio (`/video-studio` via batch TTS).
- Menerima naskah dari: RE Campaign dan naskah manual (tab Instant Factory sudah dihapus).
- Perintah MCP: `cf_tts_list_voices`, `cf_tts_generate`, `cf_tts_list_batches`, `cf_tts_get_batch`, `cf_tts_regenerate_clip` (melalui `/api/v2/tts-studio/*`).

## Lokasi (untuk agent)
- Halaman: `app/tts-studio/page.js`, stylesheet `app/tts-studio/studio.css`
- Service & API: `lib/tts-studio-service.js`, `app/api/tts-studio/*`, `app/api/v2/tts-studio/*`
- Sanitasi teks & katalog suara: `lib/tts-text-sanitizer.js`, `lib/voice-constants.js`, `lib/elevenlabs-tts.js`
- Operasi DB: `lib/db.js` (`createTtsBatch`, `createTtsClip`, `getTtsBatchWithClips`, `isolatedTables`)
- Penyimpanan file audio: `public/uploads/tts-studio/` (batch baru) & `public/temp/` (batch lama)
- Tabel data: `tts_studio_batches`, `tts_studio_clips`

## Aturan penting & jebakan
1. Dokumen `sot/menus/tts-studio.md` masih menyebut basis data **SQLite** — sudah dimigrasi ke PostgreSQL multi-tenant (`tenant_id` pada `tts_studio_batches`).
2. Setiap klip suara memiliki indeks adegan (`clip_index`) yang harus selaras dengan urutan klip video di Video Studio.
3. Kunci API MiniMax, ElevenLabs, atau Gemini dibaca terisolasi per tenant aktif (`withTenantContext`).
4. ElevenLabs API tidak menyediakan parameter `volume` native sehingga kontrol Volume disembunyikan pada mode ElevenLabs, dan kecepatan dibatasi `0.70x–1.20x`.

## Belum ada / batasan
- Belum ada fitur perekaman suara manual langsung lewat mikrofon browser.

## Dokumen lengkap
`sot/menus/tts-studio.md` — ⚠️ sebagian usang (menyebut SQLite); gunakan untuk memahami konsep parameter audio dan struktur batch.
