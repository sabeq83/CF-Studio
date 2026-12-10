# Rencana Implementasi — Paket A: Hardening Operator Presets, MCP & Kontrak G-Labs

Branch target: `fitur/harden-operator-presets-glabs` (dari `main` @ `v2.81.3`)  
Sumber acuan: [USULAN_AUDIT_OPERATOR_PRESETS_LINTAS_TENANT_20261210.md](file:///Users/sabeqmmursyid/_cfstudio/catatan-kerja/usulan/USULAN_AUDIT_OPERATOR_PRESETS_LINTAS_TENANT_20261210.md)

---

## Execution Task List

### Tahap 0 — Persiapan Branch
- [x] Pastikan berada di `main` terbaru dan buat branch `fitur/harden-operator-presets-glabs` (`git checkout -b fitur/harden-operator-presets-glabs`).

### Tahap 1 — Shared Normalizer Helper & Loader Preset
- [x] Tambahkan `mapRetiredVideoModelId()` dan `normalizePresetConfigVideoModels()` di `lib/words-per-clip-presets.js` serta gunakan pada `lib/operator-presets.js` (`hydrateOperatorPresetCache`, `getOperatorPresetConfig`, `listOperatorPresets`, `resolveOperatorPreset`) dan `lib/operator-content-contract.js` (termasuk dukungan alias `veo_31_fast_relaxed` → `veo_31_lite_relaxed`).

### Tahap 2 — Proteksi Write Path API & Skema MCP
- [x] Terapkan normalisasi `normalizePresetConfigVideoModels()` pada endpoint `POST /api/v2/operator-presets` (`app/api/v2/operator-presets/route.js`) dan `PUT /api/v2/operator-presets/[key]` (`app/api/v2/operator-presets/[key]/route.js`).
- [x] Perbarui `storyboardVideoDnaSchema.video_model` di `apps/mcp/tools.mjs` menjadi `['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12']`.

### Tahap 3 — Perapian Minor (`ImportPlannerModal` & Migrasi Query)
- [x] Perbarui `app/components/ImportPlannerModal.js` agar label durasi Omni Flash 1.2 / Veo 3.1 Lite membaca `clip_duration` preset alih-alih angka statis `4s`/`8s`.
- [x] Perketat filter query `re_multiplier_tasks` di `lib/schema/migrate-glabs-models.mjs` agar hanya memindai baris yang benar-benar memuat token pensiun (tidak memindai baris yang sudah `omni_flash_12`).

### Tahap 4 — Pengujian Unit, Build Lokal & Deploy ke Dev
- [x] Tambahkan & jalankan unit test untuk API `operator-presets`, `resolveOperatorPreset()`, `normalizeOpc('veo_31_fast_relaxed')`, dan validasi enum MCP (`apps/mcp/test/mcp.test.mjs`), serta jalankan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`.
- [x] Commit & push branch `fitur/harden-operator-presets-glabs` (tanpa `npm run release`), deploy ke **Dev** (`5020`/`7020`), dan verifikasi health check Dev.

---

## Rincian Perubahan Kode (Before & After)

### 1. `lib/words-per-clip-presets.js`

**Code Sebelum (Current/Before):**
```js
export function normalizeUiVideoModel(model) {
  const m = String(model || '').trim().toLowerCase();
  if (!m) return 'veo_31_lite';
  if (m === 'omni_flash') return 'omni_flash_12';
  if (m === 'veo_31_fast' || m === 'veo_31_quality') return 'veo_31_lite';
  if (m === 'veo_31_fast_relaxed') return 'veo_31_lite_relaxed';
  return model;
}
```

**Code Sesudah (Proposed/After):**
```js
const RETIRED_VIDEO_MODEL_MAP = {
  omni_flash: 'omni_flash_12',
  veo_31_fast: 'veo_31_lite',
  veo_31_quality: 'veo_31_lite',
  veo_31_fast_relaxed: 'veo_31_lite_relaxed'
};

export function mapRetiredVideoModelId(model) {
  if (typeof model !== 'string') return model;
  const trimmed = model.trim();
  if (!trimmed) return model;
  return RETIRED_VIDEO_MODEL_MAP[trimmed.toLowerCase()] || model;
}

export function normalizeUiVideoModel(model) {
  const m = String(model || '').trim().toLowerCase();
  if (!m) return 'veo_31_lite';
  return RETIRED_VIDEO_MODEL_MAP[m] || model;
}

export function normalizePresetConfigVideoModels(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
  let next = config;
  const topMapped = mapRetiredVideoModelId(config.video_model);
  if (topMapped !== config.video_model) {
    next = { ...next, video_model: topMapped };
  }
  if (config.visual_engine && typeof config.visual_engine === 'object') {
    const veMapped = mapRetiredVideoModelId(config.visual_engine.video_model);
    if (veMapped !== config.visual_engine.video_model) {
      next = {
        ...next,
        visual_engine: { ...config.visual_engine, video_model: veMapped }
      };
    }
  }
  return next;
}
```

---

### 2. `lib/operator-presets.js`

**Code Sebelum (Current/Before):**
```js
import { getActiveTenantId } from './tenant-context.js';
import { normalizeBridgePayload } from './bridging/bridge-plan.js';
```
dan pada cache/resolver:
```js
export function resolveOperatorPreset(presetKey, overrides = {}, tenantId = getActiveTenantId()) {
  if (!presetKey) return merge({}, overrides);
  const custom = readCustomPresets(tenantId);
  const aliasKey = PRESET_ALIASES[presetKey] || presetKey;
  const preset = custom[presetKey] || PRESETS[presetKey] || custom[aliasKey] || PRESETS[aliasKey];

  if (!preset) {
    const error = new Error(`Preset OPC tidak ditemukan: ${presetKey}`);
    error.code = 'OPERATOR_PRESET_NOT_FOUND';
    error.status = 400;
    throw error;
  }
  const merged = merge({}, preset, overrides);
  if (merged.product_bridging) {
    merged.product_bridging = normalizePresetProductBridging(merged.product_bridging, merged.visual_engine);
  }
  return merged;
}

export function hydrateOperatorPresetCache(tenantId, value) {
  const effectiveTenantId = tenantId || 'default_tenant';
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value || '{}') : value;
    CUSTOM_PRESET_CACHE[effectiveTenantId] = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    CUSTOM_PRESET_CACHE[effectiveTenantId] = {};
  }
  return CUSTOM_PRESET_CACHE[effectiveTenantId];
}
```

**Code Sesudah (Proposed/After):**
```js
import { getActiveTenantId } from './tenant-context.js';
import { normalizeBridgePayload } from './bridging/bridge-plan.js';
import { normalizePresetConfigVideoModels } from './words-per-clip-presets.js';
```
dan normalisasi di cache/resolver:
```js
function normalizePresetMapVideoModels(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  const normalized = {};
  for (const [key, entry] of Object.entries(map)) {
    normalized[key] = normalizePresetConfigVideoModels(entry);
  }
  return normalized;
}
```
- `getOperatorPresetConfig()` mengembalikan `normalizePresetConfigVideoModels(...)`.
- `listOperatorPresets()` memakai `normalizePresetConfigVideoModels(value)` pada `custom`.
- `resolveOperatorPreset()` memanggil `normalizePresetConfigVideoModels(merged)` sebelum return.
- `hydrateOperatorPresetCache()` menyimpan `normalizePresetMapVideoModels(parsed)`.

---

### 3. `lib/operator-content-contract.js`

**Code Sebelum (Current/Before):**
```js
const ENUMS = {
  narrative_mode: ['auto', 'Storytelling', 'Promo Hard Sell', 'Educational Review'],
  visual_style: ['Cinematic', 'UGC', 'Macrophotography'],
  visual_mode: ['hybrid_lock', 'pure_t2v'],
  video_model: ['veo_31_lite', 'veo_31_fast', 'veo_31_quality', 'veo_31_lite_relaxed', 'omni_flash_12', 'omni_flash'],
```
dan di `normalizeOpc`:
```js
  const normalizedVideoModel = visual.video_model === 'omni_flash'
    ? 'omni_flash_12'
    : (['veo_31_fast', 'veo_31_quality'].includes(visual.video_model) ? 'veo_31_lite' : visual.video_model);
```

**Code Sesudah (Proposed/After):**
```js
import { mapRetiredVideoModelId } from './words-per-clip-presets.js';
```
```js
const ENUMS = {
  narrative_mode: ['auto', 'Storytelling', 'Promo Hard Sell', 'Educational Review'],
  visual_style: ['Cinematic', 'UGC', 'Macrophotography'],
  visual_mode: ['hybrid_lock', 'pure_t2v'],
  video_model: ['veo_31_lite', 'veo_31_fast', 'veo_31_quality', 'veo_31_lite_relaxed', 'veo_31_fast_relaxed', 'omni_flash_12', 'omni_flash'],
```
dan di `normalizeOpc`:
```js
  const normalizedVideoModel = mapRetiredVideoModelId(visual.video_model);
```

---

### 4. `app/api/v2/operator-presets/route.js` & `app/api/v2/operator-presets/[key]/route.js`

**Code Sebelum (Current/Before) — `route.js`:**
```js
  if (config.product_bridging) {
    config.product_bridging = bridgingCheck.product_bridging;
  }
  return {
    ...config,
    campaign_kinds: normalizePresetCampaignKinds(config.campaign_kinds),
    schema_version: '2',
    label: String(body.label || config.label || key).trim(),
    revision: Number(current.revision || 0) + 1
  };
```

**Code Sesudah (Proposed/After) — `route.js`:**
```js
  if (config.product_bridging) {
    config.product_bridging = bridgingCheck.product_bridging;
  }
  const normalizedModelConfig = normalizePresetConfigVideoModels(config);
  return {
    ...normalizedModelConfig,
    campaign_kinds: normalizePresetCampaignKinds(normalizedModelConfig.campaign_kinds),
    schema_version: '2',
    label: String(body.label || normalizedModelConfig.label || key).trim(),
    revision: Number(current.revision || 0) + 1
  };
```

**Code Sebelum (Current/Before) — `[key]/route.js`:**
```js
  all[key] = {
    ...config,
    campaign_kinds: normalizePresetCampaignKinds(config.campaign_kinds),
    schema_version: '2',
    label: String(body.label || config.label || key).trim(),
    revision: Number(current.revision || 0) + 1
  };
```

**Code Sesudah (Proposed/After) — `[key]/route.js`:**
```js
  const normalizedModelConfig = normalizePresetConfigVideoModels(config);
  all[key] = {
    ...normalizedModelConfig,
    campaign_kinds: normalizePresetCampaignKinds(normalizedModelConfig.campaign_kinds),
    schema_version: '2',
    label: String(body.label || normalizedModelConfig.label || key).trim(),
    revision: Number(current.revision || 0) + 1
  };
```

---

### 5. `apps/mcp/tools.mjs`

**Code Sebelum (Current/Before):**
```js
    video_model: z.enum(['veo_31_lite', 'omni_flash']).optional(),
```

**Code Sesudah (Proposed/After):**
```js
    video_model: z.enum(['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12']).optional(),
```

---

### 6. `app/components/ImportPlannerModal.js`

**Code Sebelum (Current/Before):**
```jsx
{['omni_flash', 'omni_flash_12'].includes(pConfig.visual_engine?.video_model) ? 'Veo Omni Flash 1.2 (4s)' : 'Veo 3.1 Lite (8s)'} • {pConfig.visual_engine?.aspect_ratio || '9:16'}
```

**Code Sesudah (Proposed/After):**
```jsx
{['omni_flash', 'omni_flash_12'].includes(pConfig.visual_engine?.video_model)
  ? `Veo Omni Flash 1.2 (${pConfig.visual_engine?.clip_duration || 4}s)`
  : `Veo 3.1 Lite (${pConfig.visual_engine?.clip_duration || 8}s)`} • {pConfig.visual_engine?.aspect_ratio || '9:16'}
```

---

### 7. `lib/schema/migrate-glabs-models.mjs`

**Code Sebelum (Current/Before):**
```js
    const mulRes = await client.query(
      `SELECT id, vso_config_json FROM re_multiplier_tasks
       WHERE vso_config_json LIKE '%omni_flash%'
          OR vso_config_json LIKE '%veo_31_fast%'
          OR vso_config_json LIKE '%veo_31_quality%'`
    );
```

**Code Sesudah (Proposed/After):**
```js
    const mulRes = await client.query(
      `SELECT id, vso_config_json FROM re_multiplier_tasks
       WHERE vso_config_json ~ '"(omni_flash|veo_31_fast|veo_31_quality|veo_31_fast_relaxed)"'`
    );
```
