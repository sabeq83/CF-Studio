# Implementation Plan: Pemisahan Model Foto Produk G-Labs (`nano_banana_2`), Ekspos `studio_error`, & Retry `/research`

**Branch:** `fitur/fix-glabs-product-photo-model`  
**Mode antislop:** `during` (session override)

## Hasil Audit Singkat

1. **Server G-Labs (`http://100.64.70.61:8765/api/models`)** mendukung model Flow: `nano_banana_2_lite` (*Nano Banana 2 Lite*), `nano_banana_2` (*Nano Banana 2.1*), `nano_banana_pro` (*Nano Banana Pro*), dan `nano_banana_3` (*Nano Banana 3*). Tidak ada ID model `nano_banana` polos di `/api/models`.
2. **Akar masalah batch `rb_0769f5e3bd82423b`:** di `tenant_settings` (`default_tenant`), `product_photo_glabs_model` belum diisi dan `webhook_image_model = 'nano_banana_pro'`. Karena `lib/product-photo-providers/glabs.js` fallback ke `webhook_image_model`, 4 item di batch tersebut dikirim ke `nano_banana_pro` dan seluruhnya gagal (2 `PUBLIC_ERROR_UNUSUAL_ACTIVITY`, 2 `Timeout: no result generated`).
3. **Verifikasi langsung sampel foto `rb_0769f5e3bd82423b` (`ri_7a9aefe079b9427f_raw_5d288ecc1a2d.jpg`)** memakai `buildCleanProductPrompt` + `nano_banana_2` ke G-Labs berhasil selesai (`completed`, `1 files`, `task_id: beadb7eb`), membuktikan prompt dan foto referensi aman.
4. **Celah Settings:** `app/api/settings/route.js` men-destructure `product_photo_glabs_model` di `POST` namun tidak memanggil `setSetting`, dan `app/settings/page.js` belum menampilkan dropdown `product_photo_glabs_model`.
5. **Celah Research MCP & UI:** `serializeOperatorResearchCandidate` belum mengekspos `studio_error` dan `studio_provider`, dan `/research` belum menampilkan banner `studio_error` beserta tombol retry cepat untuk item `failed`/`processing` macet.

## Execution Task List

- [x] Audit G-Labs `/api/models`, batch `rb_0769f5e3bd82423b`, dan uji 1 sampel foto dengan `nano_banana_2`.
- [x] **Tahap 1 (Mockup HTML):** Buat `public/mockup_settings_product_photo_model.html` dengan semantic tokens Light/Dark Mode.
- [x] **Tahap 2A (G-Labs Model Resolution & Settings):** Perbarui `lib/webhook-client.js`, `lib/product-photo-providers/glabs.js`, `app/api/settings/route.js`, dan `app/settings/page.js`.
- [x] **Tahap 2B (Research `studio_error` & Retry):** Perbarui `lib/research-operator-service.js`, `lib/research-studio-service.js`, dan `app/research/page.js` serta kartu menu `sot/menus/kartu/settings.md` & `sot/menus/kartu/research.md`.
- [ ] **Tahap 3 (Verifikasi):** Tambah unit test, jalankan unit test + integration test + build, dan uji ulang Studio non-Pro dengan 1 item nyata / terverifikasi.

---

## Before & After Code Snippets

### 1. `lib/product-photo-providers/glabs.js`

**Code Sebelum (Current/Before):**
```js
  let model = null;
  try {
    model = await getSetting('product_photo_glabs_model');
    if (!model) model = await getSetting('webhook_image_model');
  } catch (e) {}
```

**Code Sesudah (Proposed/After):**
```js
  let rawModel = null;
  try {
    rawModel = await getSetting('product_photo_glabs_model');
  } catch (e) {}
  const model = resolveProductPhotoGlabsModel(rawModel); // default 'nano_banana_2', tidak pernah fallback ke webhook_image_model
```

### 2. `lib/webhook-client.js`

**Code Sebelum (Current/Before):**
```js
export function normalizeGlabsImageModel(model) {
  const valid = ['nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite'];
  if (typeof model === 'string' && valid.includes(model.trim().toLowerCase())) {
    return model.trim().toLowerCase();
  }
  return GLABS_IMAGE_MODEL;
}
```

**Code Sesudah (Proposed/After):**
```js
export function normalizeGlabsImageModel(model) {
  const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (normalized === 'nano_banana') return 'nano_banana_2';
  const valid = ['nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite', 'nano_banana_3'];
  if (valid.includes(normalized)) {
    return normalized;
  }
  return GLABS_IMAGE_MODEL;
}
```

### 3. `lib/research-operator-service.js`

**Code Sebelum (Current/Before):**
```js
    studio_mode: item.studio_mode || 'clean',
    clean_photo_status: item.studio_status || 'pending',
    clean_photo_url: item.clean_photo_url || null,
    ...
    error: item.error || null,
```

**Code Sesudah (Proposed/After):**
```js
    studio_mode: item.studio_mode || 'clean',
    clean_photo_status: item.studio_status || 'pending',
    clean_photo_url: item.clean_photo_url || null,
    studio_provider: item.studio_provider || null,
    studio_error: item.studio_error || null,
    ...
    error: item.error || (item.studio_status === 'failed' ? item.studio_error : null) || null,
```
