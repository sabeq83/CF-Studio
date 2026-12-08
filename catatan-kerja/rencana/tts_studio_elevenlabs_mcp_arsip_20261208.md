# Implementation Plan: TTS Studio ElevenLabs & Akses MCP CF Studio

Branch: `fitur/tts-studio-elevenlabs-mcp`  
Referensi Usulan: [catatan-kerja/usulan/USULAN_ELEVENLABS_DAN_MCP_TTS_STUDIO.md](file:///Users/sabeqmmursyid/_cfstudio/catatan-kerja/usulan/USULAN_ELEVENLABS_DAN_MCP_TTS_STUDIO.md)  
Mode Antislop: `DURING`

---

## Execution Task List

- [x] **Tahap 0 — Persiapan Branch**: Buat dan aktifkan branch `fitur/tts-studio-elevenlabs-mcp` dari `main`.
- [x] **Tahap 1 — Mockup HTML Interaktif (Wajib Review Pengguna Sebelum Edit Backend & UI)**: Buat `public/mockup_tts_studio_elevenlabs.html` dengan semantic CSS tokens Light/Dark Mode dari `app/theme.css`, tampilkan pada `http://127.0.0.1:4199/mockup_tts_studio_elevenlabs.html`, dan minta persetujuan pengguna.
- [x] **Tahap 2 — Migrasi Database & Perbaikan Isolasi Tenant**:
  - [x] Tambah auto-migration `migrateTtsStudioElevenLabsMultiTenant` di `lib/db-pg.js` (`tenant_id`, `language`, `elevenlabs_stability`, `elevenlabs_similarity_boost` + index).
  - [x] Tambah `tts_studio_batches` ke `isolatedTables` dan perbaiki `createTtsBatch` / `getCompletedTtsBatches` di `lib/db.js`.
  - [x] Perbaiki fallback query `tenant_settings` di `lib/elevenlabs-tts.js` dan `lib/minimax-tts.js` agar memfilter `tenant_id`.
- [x] **Tahap 3 — Service Inti & API Backend (`/api/tts-studio/*` & `/api/v2/tts-studio/*`)**:
  - [x] Buat `lib/tts-studio-service.js` (penyedia `minimax`, `gemini`, `elevenlabs`, sanitasi `prepareTtsSpeechText`, simpan ke `public/uploads/tts-studio/`, simpan word timings via `saveClipWordTimings`, helper katalog suara & kesiapan API key tenant).
  - [x] Perbarui `app/api/tts-studio/route.js`, `campaign-data/route.js`, dan `completed-batches/route.js` menggunakan `withTenantContext` dan `lib/tts-studio-service.js` (termasuk perbaikan bug Path A & ekstensi `.mp3`).
  - [x] Buat endpoint operator `/api/v2/tts-studio/voices`, `/api/v2/tts-studio/batches`, `/api/v2/tts-studio/batches/[batchId]`, `/api/v2/tts-studio/batches/[batchId]/regenerate`, dan `/api/v2/tts-studio/batches/[batchId]/clips/[clipIndex]/audio`.
- [x] **Tahap 4 — UI TTS Studio (`/tts-studio`)**:
  - [x] Perbarui `app/tts-studio/page.js` dan `app/tts-studio/studio.css` (tambahkan ElevenLabs, bahasa ID/EN, model, 14+14 voice persona, Custom VoiceLab ID, slider Speed `0.7–1.2`, Stability, Similarity Boost, sembunyikan Volume untuk ElevenLabs, fix ekstensi unduhan `.mp3`, serta migrasi warna/gaya ke token `app/theme.css`).
- [x] **Tahap 5 — Integrasi MCP CF Studio & Katalog Akses**:
  - [x] Tambah dukungan `CF_STUDIO_PUBLIC_BASE_URL` di `apps/mcp/tools.mjs` (`toAbsolutePreviewUrl`) dan daftarkan 5 tool baru: `cf_tts_list_voices`, `cf_tts_generate`, `cf_tts_list_batches`, `cf_tts_get_batch`, `cf_tts_regenerate_clip`.
  - [x] Tambahkan 5 tool `cf_tts_*` ke `MCP_TOOL_CATALOG_PREVIEW` di `lib/operator-credentials-admin.js`.
- [x] **Tahap 6 — Pengujian, Kartu Menu, Push & Deploy ke Dev (`5020/7020`)**:
  - [x] Buat & jalankan unit/integration tests (`PG_SEARCH_PATH=dev node --test ...`) serta `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`.
  - [x] Perbarui `sot/menus/kartu/tts-studio.md` dan `sot/menus/kartu/mcp-access.md`.
  - [x] Commit & push branch `fitur/tts-studio-elevenlabs-mcp`, deploy ke Dev (`npm run deploy:dev:atomic -- --ref <full-git-sha> --apply --confirm-dev`), dan laporkan hasil uji ke pengguna.

---

## Rincian Perubahan & Potongan Kode Sebelum / Sesudah

### 1. `lib/db-pg.js` (Auto-Migration `tts_studio_batches`)

**Code Sebelum (Current/Before):**
```js
    const contentPerfMigrationPromise = migrateContentPerformanceAnalytics();
    const researchV2MigrationPromise = migrateResearchV2Bridge();
    pendingSchemaMigrationsPromise = pendingSchemaMigrationsPromise
      ? Promise.all([pendingSchemaMigrationsPromise, contentPerfMigrationPromise, researchV2MigrationPromise])
      : Promise.all([contentPerfMigrationPromise, researchV2MigrationPromise]);
```

**Code Sesudah (Proposed/After):**
```js
    const migrateTtsStudioElevenLabsMultiTenant = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_tts_studio_elevenlabs_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS tts_studio_batches (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            source_type TEXT NOT NULL,
            source_ref_id TEXT,
            provider_active TEXT NOT NULL,
            voice_persona TEXT NOT NULL,
            config_speed REAL DEFAULT 1.0,
            config_volume REAL DEFAULT 1.0,
            tts_model_quality TEXT DEFAULT 'speech-2.8-turbo',
            language TEXT DEFAULT 'id-ID',
            elevenlabs_stability DOUBLE PRECISION,
            elevenlabs_similarity_boost DOUBLE PRECISION,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );
          ALTER TABLE tts_studio_batches
            ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'id-ID',
            ADD COLUMN IF NOT EXISTS elevenlabs_stability DOUBLE PRECISION,
            ADD COLUMN IF NOT EXISTS elevenlabs_similarity_boost DOUBLE PRECISION;
          CREATE INDEX IF NOT EXISTS idx_tts_studio_batches_tenant_created
            ON tts_studio_batches (tenant_id, created_at DESC);
          CREATE TABLE IF NOT EXISTS tts_studio_clips (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL REFERENCES tts_studio_batches(id) ON DELETE CASCADE,
            clip_index INTEGER NOT NULL,
            source_text TEXT NOT NULL,
            audio_path TEXT,
            status TEXT DEFAULT 'pending',
            word_timings_json TEXT,
            word_timings_source TEXT,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );
        `);
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] TTS Studio ElevenLabs/Tenant:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_tts_studio_elevenlabs_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const contentPerfMigrationPromise = migrateContentPerformanceAnalytics();
    const researchV2MigrationPromise = migrateResearchV2Bridge();
    const ttsStudioMigrationPromise = migrateTtsStudioElevenLabsMultiTenant();
    pendingSchemaMigrationsPromise = pendingSchemaMigrationsPromise
      ? Promise.all([pendingSchemaMigrationsPromise, contentPerfMigrationPromise, researchV2MigrationPromise, ttsStudioMigrationPromise])
      : Promise.all([contentPerfMigrationPromise, researchV2MigrationPromise, ttsStudioMigrationPromise]);
```

---

### 2. `lib/db.js` (Isolasi `tts_studio_batches` & Update `createTtsBatch`)

**Code Sebelum (Current/Before):**
```js
    'recipe_campaigns',
    'recipe_items',
    'account_metric_daily',
    'post_metric_snapshots'
  ];
```
dan
```js
export async function createTtsBatch(batch) {
  const db = getDb();
  const payload = {
    tts_model_quality: 'speech-2.8-turbo',
    ...batch
  };
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO tts_studio_batches (id, source_type, source_ref_id, provider_active, voice_persona, config_speed, config_volume, tts_model_quality)
    VALUES (@id, @source_type, @source_ref_id, @provider_active, @voice_persona, @config_speed, @config_volume, @tts_model_quality)
  `);
  return await stmt.run([payload]);
}
```

**Code Sesudah (Proposed/After):**
```js
    'recipe_campaigns',
    'recipe_items',
    'account_metric_daily',
    'post_metric_snapshots',
    'tts_studio_batches'
  ];
```
dan
```js
export async function createTtsBatch(batch) {
  const db = getDb();
  const activeTenant = getActiveTenantId();
  const tenantId = batch.tenant_id || (activeTenant && activeTenant !== '__none__' ? activeTenant : 'default_tenant');
  const payload = {
    tts_model_quality: 'speech-2.8-turbo',
    language: 'id-ID',
    elevenlabs_stability: null,
    elevenlabs_similarity_boost: null,
    ...batch,
    tenant_id: tenantId
  };
  const stmt = db.prepare(`
    INSERT INTO tts_studio_batches (
      id, tenant_id, source_type, source_ref_id, provider_active, voice_persona,
      config_speed, config_volume, tts_model_quality, language, elevenlabs_stability, elevenlabs_similarity_boost
    )
    VALUES (
      @id, @tenant_id, @source_type, @source_ref_id, @provider_active, @voice_persona,
      @config_speed, @config_volume, @tts_model_quality, @language, @elevenlabs_stability, @elevenlabs_similarity_boost
    )
    ON CONFLICT (id) DO UPDATE SET
      provider_active = EXCLUDED.provider_active,
      voice_persona = EXCLUDED.voice_persona,
      config_speed = EXCLUDED.config_speed,
      config_volume = EXCLUDED.config_volume,
      tts_model_quality = EXCLUDED.tts_model_quality,
      language = EXCLUDED.language,
      elevenlabs_stability = EXCLUDED.elevenlabs_stability,
      elevenlabs_similarity_boost = EXCLUDED.elevenlabs_similarity_boost
  `);
  return await stmt.run([payload]);
}
```

---

### 3. `lib/elevenlabs-tts.js` & `lib/minimax-tts.js` (Perbaikan Fallback `tenant_settings`)

**Code Sebelum (Current/Before) — `lib/elevenlabs-tts.js`:**
```js
  if (!apiKey) {
    try {
      const { getDb } = await import('./db.js');
      const db = getDb();
      const row = await db.prepare("SELECT setting_value FROM tenant_settings WHERE setting_key = 'elevenlabs_api_key'").get();
      apiKey = row?.setting_value;
    } catch (_) {}
  }
```

**Code Sesudah (Proposed/After) — `lib/elevenlabs-tts.js`:**
```js
  if (!apiKey) {
    try {
      const { getDb } = await import('./db.js');
      const { getActiveTenantId } = await import('./tenant-context.js');
      const db = getDb();
      const tenantId = getActiveTenantId();
      if (tenantId && tenantId !== '__none__') {
        const row = await db.prepare("SELECT setting_value FROM tenant_settings WHERE setting_key = 'elevenlabs_api_key' AND tenant_id = ?").get(tenantId);
        apiKey = row?.setting_value;
      }
    } catch (_) {}
  }
```
*(Pola yang sama diterapkan di `lib/minimax-tts.js` untuk `minimax_api_key` dengan filter `AND tenant_id = ?`.)*

---

### 4. `lib/tts-studio-service.js` *(File Baru)*

Menyediakan fungsi bersama yang terisolasi per tenant:
- `getTtsVoiceCatalog({ provider, language, tenantId })`: mengembalikan katalog provider (`minimax`, `gemini`, `elevenlabs`), model, daftar persona dari `lib/voice-constants.js`, rentang parameter valid, dan status boolean kesiapan key tenant (`has_elevenlabs_key`, `has_minimax_key`, `has_gemini_key`).
- `synthesizeTtsBatch(input)`: validasi parameter per provider (clamp speed `0.7–1.2` untuk ElevenLabs, `0.5–2.0` untuk MiniMax), sanitasi naskah via `prepareTtsSpeechText`, simpan audio ke `public/uploads/tts-studio/tts_studio_<batchId>_clip_<i>.<ext>` (`mp3` untuk MiniMax & ElevenLabs, `wav` untuk Gemini), simpan record batch + klip, dan simpan *word timings* via `saveClipWordTimings` saat ElevenLabs mengembalikan alignment.
- `regenerateTtsBatchClip({ batchId, clipIndex, ...overrides })`: muat batch milik tenant aktif, render ulang 1 klip, perbarui teks/parameter jika diubah, dan perbarui status klip.
- `getTtsBatchDetailForApi({ batchId, includeWordTimings, clipIndex, includeAudioBase64 })` & `listTtsBatchesForApi({ provider, limit, includeClips })`.
- `resolveTtsClipFilePath(audioPath)`: mendukung pembacaan file baru di `public/uploads/tts-studio/` maupun file lama di `public/temp/` dengan proteksi path traversal.

---

### 5. `app/api/tts-studio/route.js`, `campaign-data/route.js`, `completed-batches/route.js`

**Code Sebelum (Current/Before) — `app/api/tts-studio/route.js`:**
```js
export async function POST(req) {
  try {
    const { source_type, source_ref_id, provider_active, voice_persona, speed, volume, clips, batch_id, regenerate_clip_index, gemini_8s, tts_model_quality } = await req.json();
    const tempDir = path.join(process.cwd(), 'public', 'temp');
    ...
      const ext = provider_active === 'minimax' ? 'mp3' : 'wav';
      ...
        await db.prepare('UPDATE tts_studio_clips SET status = "processing", audio_path = ? WHERE id = ?').run(publicPath, finalClipId);
        ...
          batch_id: batchId,
```

**Code Sesudah (Proposed/After) — `app/api/tts-studio/route.js`:**
```js
import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { synthesizeTtsBatch, regenerateTtsBatchClip } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const POST = withTenantContext(async (req, _ctx, user) => {
  try {
    const body = await req.json();
    if (body.batch_id && body.regenerate_clip_index !== undefined) {
      const result = await regenerateTtsBatchClip({
        batchId: body.batch_id,
        clipIndex: Number(body.regenerate_clip_index),
        text: Array.isArray(body.clips) ? body.clips[0] : body.text,
        provider: body.provider_active,
        language: body.language || body.target_language,
        voicePersona: body.voice_persona,
        model: body.tts_model_quality || body.elevenlabs_model,
        speed: body.speed,
        volume: body.volume,
        stability: body.elevenlabs_stability,
        similarityBoost: body.elevenlabs_similarity_boost,
        gemini8s: body.gemini_8s
      });
      return NextResponse.json({ success: true, clip: result.clip });
    }

    const result = await synthesizeTtsBatch({
      tenantId: user.tenantId,
      sourceType: body.source_type || 'manual',
      sourceRefId: body.source_ref_id || null,
      provider: body.provider_active || 'minimax',
      language: body.language || body.target_language || 'id-ID',
      voicePersona: body.voice_persona,
      model: body.tts_model_quality || body.elevenlabs_model,
      speed: body.speed,
      volume: body.volume,
      stability: body.elevenlabs_stability,
      similarityBoost: body.elevenlabs_similarity_boost,
      gemini8s: body.gemini_8s,
      clips: body.clips
    });
    return NextResponse.json({
      success: true,
      batchId: result.batch.id,
      clips: result.clips
    });
  } catch (error) {
    const status = error.status || 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
});
```
*(Demikian pula `campaign-data/route.js` dan `completed-batches/route.js` dibungkus `withTenantContext`.)*

---

### 6. Endpoint Baru `/api/v2/tts-studio/*`

- `app/api/v2/tts-studio/voices/route.js` (`GET` — `content:read`)
- `app/api/v2/tts-studio/batches/route.js` (`GET` — `content:read`, `POST` — `content:create`)
- `app/api/v2/tts-studio/batches/[batchId]/route.js` (`GET` — `content:read`)
- `app/api/v2/tts-studio/batches/[batchId]/regenerate/route.js` (`POST` — `content:create`)
- `app/api/v2/tts-studio/batches/[batchId]/clips/[clipIndex]/audio/route.js` (`GET` — `content:read`, stream biner MP3/WAV)

---

### 7. `app/tts-studio/page.js` & `app/tts-studio/studio.css`

**Code Sebelum (Current/Before) — `app/tts-studio/page.js`:**
```jsx
import { GEMINI_VOICES, MINIMAX_VOICES, MINIMAX_ENGLISH_VOICES } from '@/lib/voice-constants';
...
                <select
                  id="api-provider-select"
                  value={apiProvider}
                  onChange={e => setApiProvider(e.target.value)}
                >
                  <option value="minimax">MiniMax AI (Premium MP3)</option>
                  <option value="gemini">Gemini TTS Engine (WAV)</option>
                </select>
...
                      {clip.status === 'completed' && clip.audio_path && (
                        <a
                          className="action-btn download-btn"
                          href={clip.audio_path}
                          download={`tts_clip_${currentBatchId}_${idx + 1}.${apiProvider === 'minimax' ? 'mp3' : 'wav'}`}
                        >
                          📥 Unduh
                        </a>
                      )}
```

**Code Sesudah (Proposed/After) — `app/tts-studio/page.js`:**
```jsx
import {
  GEMINI_VOICES,
  MINIMAX_VOICES,
  MINIMAX_ENGLISH_VOICES,
  ELEVENLABS_ID_VOICES,
  ELEVENLABS_EN_VOICES,
  ELEVENLABS_MODELS,
  getDefaultVoicePersona
} from '@/lib/voice-constants';
...
// State tambahan: elevenlabsModel ('eleven_multilingual_v2'), elevenlabsStability (0.5),
// elevenlabsSimilarityBoost (0.75), elevenlabsCustomVoiceId ('')
...
                <select
                  id="api-provider-select"
                  value={apiProvider}
                  onChange={e => handleProviderChange(e.target.value)}
                >
                  <option value="minimax">MiniMax AI (Premium MP3)</option>
                  <option value="elevenlabs">ElevenLabs TTS Engine (Ultra-Realistic MP3)</option>
                  <option value="gemini">Gemini TTS Engine (WAV)</option>
                </select>
...
// Kontrol Target Bahasa (id-ID / en-US) aktif untuk minimax & elevenlabs;
// Model ElevenLabs + Custom VoiceLab ID + Stability + Similarity Boost tampil saat elevenlabs aktif;
// Slider Speed (0.7–1.2 untuk elevenlabs, 0.5–2.0 untuk minimax/gemini);
// Slider Volume disembunyikan saat apiProvider === 'elevenlabs';
// Ekstensi unduhan mengikuti ekstensi file aktual (mp3 untuk minimax/elevenlabs, wav untuk gemini).
```

---

### 8. `apps/mcp/tools.mjs` & `lib/operator-credentials-admin.js`

**Code Sebelum (Current/Before) — `apps/mcp/tools.mjs`:**
```js
  const toAbsolutePreviewUrl = (publicPath) => {
    if (!publicPath || typeof publicPath !== 'string') return null;
    if (/^https?:\/\//i.test(publicPath)) return publicPath;
    const origin = rawRequest?.baseUrl || process.env.CF_STUDIO_OPERATOR_BASE_URL || process.env.MAKNA_OPERATOR_BASE_URL || 'http://127.0.0.1:5010';
    try {
      return new URL(publicPath, origin).toString();
    } catch {
      return publicPath;
    }
  };
```

**Code Sesudah (Proposed/After) — `apps/mcp/tools.mjs`:**
```js
  const toAbsolutePreviewUrl = (publicPath) => {
    if (!publicPath || typeof publicPath !== 'string') return null;
    if (/^https?:\/\//i.test(publicPath)) return publicPath;
    const origin = process.env.CF_STUDIO_PUBLIC_BASE_URL || rawRequest?.baseUrl || process.env.CF_STUDIO_OPERATOR_BASE_URL || process.env.MAKNA_OPERATOR_BASE_URL || 'http://127.0.0.1:5010';
    try {
      return new URL(publicPath, origin).toString();
    } catch {
      return publicPath;
    }
  };
```
Ditambah registrasi 5 tool baru (`cf_tts_list_voices`, `cf_tts_generate`, `cf_tts_list_batches`, `cf_tts_get_batch`, `cf_tts_regenerate_clip`) dan penambahan kelima tool ke `MCP_TOOL_CATALOG_PREVIEW` di `lib/operator-credentials-admin.js`.
