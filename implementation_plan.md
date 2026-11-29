# Rencana Implementasi: Pembersihan Accordion Detail Kampanye & Infinite Scroll Multiplier / Pillar Campaign

**Branch:** `fitur/detail-clean-infinite-campaign`  
**Basis Usulan:** [USULAN_PERBAIKAN_DETAIL_ACCORDION_DAN_PAGINASI_CAMPAIGN.md](catatan-kerja/usulan/USULAN_PERBAIKAN_DETAIL_ACCORDION_DAN_PAGINASI_CAMPAIGN.md)

## Execution Task List

- [x] **Tahap 1 — Mockup HTML Interaktif (`public/mockup_detail_clean_infinite_campaign.html`)**: Buat mockup standalone dengan token semantik Light/Dark Mode untuk review pengguna (tampilan detail bersih tanpa 4 accordion + simulasi infinite scroll 20 item/muat) sebelum mengedit backend atau komponen React.
- [x] **Tahap 2 — Hapus Accordion Konfigurasi & Finishing Pass Override di Halaman Detail (`app/multiplier-lab/[id]/page.js`, `app/re-campaigns/[id]/page.js`, `app/pillar-campaigns/[id]/page.js`)**: Hapus 4 blok `<details>` read-only (`Basic Creative Strategy`, `Aesthetics & Visual Settings`, `Product Bridging Settings`, `Visual Identity`) pada ketiga halaman detail, serta hapus juga `Accordion E: Finishing Pass Override & Live Preview` di Pillar Campaign agar selaras dengan Multiplier.
- [x] **Tahap 3 — Query Ringkas & Paginasi API (`lib/db.js`, `app/api/v2/multiplier/route.js`, `app/api/v2/pillar-campaigns/route.js`)**: Tambah `listMultiplierCampaignSummaries` (agregasi SQL per batch tanpa N+1 `glabs_tasks` & tanpa scan disk) dan `listPillarCampaignsPaginated` + batch query `pillar_campaign_items` dengan parameter `limit`, `offset`, `brandId`, `status` (`all`/`completed`/`failed`/`running`/`paused`), dan `q` (pencarian nama/ID kampanye), sambil mempertahankan backward compatibility.
- [x] **Tahap 4 — Infinite Scroll, Filter Status & Pencarian di Frontend (`app/components/campaign-forms/MultiplierConfigurationForm.js`, `app/pillar-campaigns/page.js`)**: Muat 20 kampanye per halaman dengan `IntersectionObserver` sentinel + tombol fallback *"Muat lebih banyak"*, tambah box pencarian kampanye (`q` debounced) & filter status (`Semua Status`, `Completed`, `Failed`, `Running`, `Paused`) + `brandId` yang dikirim ke server, serta tunda fetch `/api/product-agent` di Pillar Campaign sampai bridging dipakai.
- [x] **Tahap 5 — Unit Test, Build Lokal & Deploy ke Server Dev**: Tambah/jalankan unit test paginasi & detail cleanup (`PG_SEARCH_PATH=dev`), jalankan `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`, push branch `fitur/detail-clean-infinite-campaign`, lalu deploy ke Mac Mini Dev (`5020`).

---

## Ringkasan Perubahan (Before & After)

### 1. `app/multiplier-lab/[id]/page.js` (Hapus 4 Accordion Info Konfigurasi)

**Code Sebelum (Current/Before):**
```jsx
        {/* 4. Accordion Info Konfigurasi (Selaras Pillar Campaign, 1 Kolom Penuh) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 28, width: '100%' }}>
          {/* Accordion A: Info Konfigurasi Basic Creative Strategy */}
          <details open ...>...</details>
          {/* Accordion B: Info Konfigurasi Aesthetics & Visual Settings */}
          <details ...>...</details>
          {/* Accordion C: Info Konfigurasi Product Bridging Settings */}
          <details ...>...</details>
          {/* Accordion D: Info Konfigurasi Visual Identity */}
          <details ...>...</details>
        </div>

        {/* CAMPAIGN ITEMS GENERATION DETAIL SECTION */}
```

**Code Sesudah (Proposed/After):**
```jsx
        {/* CAMPAIGN ITEMS GENERATION DETAIL SECTION (Selaras Pillar Campaign) */}
```

---

### 2. `app/re-campaigns/[id]/page.js` (Hapus 4 Accordion Info Konfigurasi)

**Code Sebelum (Current/Before):**
```jsx
            {/* 4. Accordion Info Konfigurasi */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px', width: '100%' }}>
              {/* Accordion 1: Info Konfigurasi Basic Creative Strategy */}
              <details open ...>...</details>
              {/* Accordion 2: Info Konfigurasi Aesthetics & Visual Settings */}
              <details ...>...</details>
              {/* Accordion 3: Info Konfigurasi Product Bridging Settings */}
              <details ...>...</details>
              {/* Accordion 4: Info Konfigurasi Visual Identity */}
              <details ...>...</details>
            </div>
          </div>
```

**Code Sesudah (Proposed/After):**
```jsx
          </div>
```

---

### 3. `app/pillar-campaigns/[id]/page.js` (Hapus Accordion A–D, Pertahankan Accordion E)

**Code Sebelum (Current/Before):**
```jsx
          {/* 4. Accordion Info Konfigurasi */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '24px', marginBottom: '24px' }}>
            {/* Accordion A: Info Konfigurasi Basic Creative Strategy */}
            <details open ...>...</details>
            {/* Accordion B: Info Konfigurasi Aesthetics & Visual Settings */}
            <details ...>...</details>
            {/* Accordion C: Info Konfigurasi Product Bridging Settings */}
            <details ...>...</details>
            {/* Accordion D: Info Konfigurasi Visual Identity */}
            <details ...>...</details>

            {/* Accordion E: Finishing Pass Override & Live Preview (F3-T2 + R19) */}
            {(() => { ... })()}
          </div>
```

**Code Sesudah (Proposed/After):**
```jsx
          {/* Finishing Pass Override & Live Preview (F3-T2 + R19) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '24px', marginBottom: '24px' }}>
            {/* Accordion E: Finishing Pass Override & Live Preview (F3-T2 + R19) */}
            {(() => { ... })()}
          </div>
```

---

### 4. `lib/db.js` & `app/api/v2/multiplier/route.js` (Query Summary Terpaginasi Multiplier)

**Code Sebelum (Current/Before):**
```js
// app/api/v2/multiplier/route.js
if (batchId) {
  tasks = await getMultiplierTasksByBatchId(batchId);
} else {
  tasks = await getMultiplierTasks(); // semua baris + original_storyboard_json
}
// lalu loop for (const task of tasks):
// 343x SELECT * FROM glabs_tasks WHERE campaign_id = ?
// + 343x inspectMultiplierTaskArtifacts(task, glabsTasks) (fs.existsSync)
```

**Code Sesudah (Proposed/After):**
```js
// app/api/v2/multiplier/route.js
if (searchParams.get('mode') === 'summary') {
  const limit = Math.min(Math.max(Number(searchParams.get('limit') || 20), 1), 100);
  const offset = Math.max(Number(searchParams.get('offset') || 0), 0);
  const brandId = searchParams.get('brandId') || 'all';
  const { campaigns, total, hasMore } = await listMultiplierCampaignSummaries({ limit, offset, brandId });
  const isSchedulerActive = await getSetting('multiplier_scheduler_active') !== 'false';
  return NextResponse.json({
    success: true,
    campaigns,
    pagination: { total, limit, offset, hasMore },
    isSchedulerActive
  });
}
```

---

### 5. `lib/db.js` & `app/api/v2/pillar-campaigns/route.js` (Paginasi & Batch Stats Pillar)

**Code Sebelum (Current/Before):**
```js
// app/api/v2/pillar-campaigns/route.js
const campaigns = await listPillarCampaigns(); // SELECT c.* semua baris
const withStats = await Promise.all(campaigns.map(async c => {
  const stats = await db.prepare(`SELECT COUNT(*) ... FROM pillar_campaign_items WHERE campaign_id = ?`).get(c.id);
  return { ...c, stats };
}));
```

**Code Sesudah (Proposed/After):**
```js
// app/api/v2/pillar-campaigns/route.js
const hasPaging = searchParams.has('limit') || searchParams.has('offset') || searchParams.has('brandId');
const limit = hasPaging ? Math.min(Math.max(Number(searchParams.get('limit') || 20), 1), 100) : null;
const offset = hasPaging ? Math.max(Number(searchParams.get('offset') || 0), 0) : 0;
const brandId = searchParams.get('brandId') || 'all';

const { campaigns, total, hasMore } = await listPillarCampaignsPaginated({ limit, offset, brandId });
const statsMap = await getPillarCampaignStatsMap(campaigns.map(c => c.id)); // 1 query ANY($1)
const withStats = campaigns.map(c => ({ ...c, stats: statsMap[c.id] || emptyStats }));
return NextResponse.json({
  campaigns: withStats,
  pagination: { total, limit: limit ?? withStats.length, offset, hasMore },
  isSchedulerActive
});
```

---

### 6. `app/components/campaign-forms/MultiplierConfigurationForm.js` & `app/pillar-campaigns/page.js` (Infinite Scroll)

**Code Sebelum (Current/Before):**
```jsx
// Muat semua data sekaligus & filter di client:
const res = await fetch('/api/v2/multiplier');
const filteredCampaigns = campaigns.filter(c => filterBrandId === 'all' || c.brand_profile_id === filterBrandId);
{filteredCampaigns.map(c => <CampaignCard ... />)}
```

**Code Sesudah (Proposed/After):**
```jsx
// Muat awal 20 kampanye (mode=summary / limit=20&offset=0&brandId=...)
// Saat IntersectionObserver pada sentinelRef terlihat & hasMore && !loadingMore:
// fetch halaman berikutnya (offset = campaigns.length) lalu gabungkan tanpa duplikat ID.
// Polling berkala menyegarkan loadedCount kampanye teratas hanya saat tab aktif.
<div ref={sentinelRef} />
{hasMore && (
  <button type="button" onClick={loadMoreCampaigns} disabled={loadingMore}>
    {loadingMore ? 'Memuat kampanye berikutnya...' : 'Muat 20 kampanye lagi'}
  </button>
)}
```
