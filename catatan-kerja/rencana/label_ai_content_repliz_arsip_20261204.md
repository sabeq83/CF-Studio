# Rencana Implementasi: Pelabelan AI Content (`isAiGenerated`) Repliz untuk Facebook, YouTube, & Pengingat Instagram

Branch: `fitur/label-ai-content-repliz` (dari `main` v2.78.1)  
Usulan rujukan: [catatan-kerja/usulan/USULAN_LABEL_AI_CONTENT_REPLIZ_FB_IG_YOUTUBE.md](file:///Users/sabeqmmursyid/_cfstudio/catatan-kerja/usulan/USULAN_LABEL_AI_CONTENT_REPLIZ_FB_IG_YOUTUBE.md)

---

## Ringkasan Persetujuan Pengguna

1. **Video pendek vertikal ke Facebook via Repliz** dari Auto Pipeline, Content Studio, Agent Publishing, dan MCP default memakai `media_type: 'reels'` agar `getReplizPostType('facebook', 'reels')` mengirim `type: 'reel'` (syarat resmi `isAiGenerated` Facebook di `https://api.repliz.com/public-json`). Video panjang/landscape yang secara eksplisit memakai `media_type: 'video'` tetap dikirim sebagai `'video'`.
2. **Default global `is_ai_generated: true`** pada `validateScheduleRequest`, jalur MCP (`cf_create_publishing_job`, `cf_publish_storyboard`), dan `processReplizJob` (`job.is_ai_generated !== false`), dengan opsi opt-out eksplisit `false` bila konten bukan buatan AI.
3. **Opsi C untuk Instagram & Facebook non-Reel (`image`/`video`):** menambahkan pengingat manual *"AI info"* di UI penjadwalan (`PublishingScheduler.js`) serta pada payload notifikasi Telegram (`buildReplizReadyDigestPayload` & `buildPublishedDigestPayload` di `lib/brand-notification-service.js`), karena Repliz OpenAPI belum mendukung `isAiGenerated` untuk Instagram maupun Facebook selain `reel`.

---

## Execution Task List

- [x] **Tahap 0:** Persiapan branch `fitur/label-ai-content-repliz` dari `main` terbaru
- [x] **Tahap 1:** Buat & sajikan mockup HTML standalone (`public/mockup_label_ai_content_repliz.html`) pada `http://127.0.0.1:4199/mockup_label_ai_content_repliz.html` untuk review dan persetujuan pengguna sebelum mengedit backend maupun komponen React
- [x] **Tahap 2:** Perbaiki default `media_type: 'reels'` (video vertikal) dan default `is_ai_generated: true` di jalur backend & MCP (`lib/publishing-contract.js`, `lib/publishing-worker.js`, `lib/auto-pipeline-scheduler-runner.js`, `lib/contentflow-studio-publishing.js`, `lib/agent-publishing-service.js`, `apps/mcp/tools.mjs`)
- [x] **Tahap 3:** Tambahkan pengingat label AI manual Opsi C untuk Instagram & Facebook non-Reel di `lib/brand-notification-service.js`
- [x] **Tahap 4:** Perbarui UI `app/content-flow/PublishingScheduler.js` (dukungan AIGC lintas platform, status per platform, dan banner peringatan Instagram / Facebook non-Reel dengan semantic CSS tokens)
- [x] **Tahap 5:** Tambahkan & jalankan unit test lokal (`PG_SEARCH_PATH=dev`), `npm run test:mcp`, `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`, serta perbarui kartu menu `sot/menus/kartu/content-flow.md` & `sot/menus/kartu/auto-pipeline.md`

---

## Detail Perubahan Kode (Sebelum & Sesudah)

### 1. `lib/publishing-contract.js`

**Code Sebelum (Current/Before):**
```js
  const isAiGen = is_ai_generated !== undefined
    ? !!is_ai_generated
    : (platform === 'tiktok' ? true : false);
```

**Code Sesudah (Proposed/After):**
```js
  const isAiGen = is_ai_generated !== undefined
    ? !!is_ai_generated
    : true;
```

---

### 2. `lib/publishing-worker.js`

**Code Sebelum (Current/Before):**
```js
function getReplizPostType(platform, mediaType) {
  if (mediaType === 'text_only') return 'text';
  if (mediaType === 'image') return 'image';
  // Video content: platform-specific mapping
  // NOTE: Instagram 'reel' type causes Repliz to use Instagram native scheduling yang
  // mengembalikan { type: 'schedule' } postId — tidak bisa di-resolve. Gunakan 'video' seperti TikTok.
  if (['tiktok', 'youtube', 'linkedin', 'threads', 'instagram'].includes(platform)) return 'video';
  if (platform === 'facebook') return mediaType === 'reels' ? 'reel' : 'video';
  return 'video';
}
```
dan pada `processReplizJob`:
```js
      const isAiGeneratedContent = job.platform === 'tiktok'
        ? (job.is_ai_generated !== false)
        : !!job.is_ai_generated;
```

**Code Sesudah (Proposed/After):**
```js
export function getReplizPostType(platform, mediaType) {
  if (mediaType === 'text_only') return 'text';
  if (mediaType === 'image') return 'image';
  // Video content: platform-specific mapping
  // NOTE: Instagram 'reel' type causes Repliz to use Instagram native scheduling yang
  // mengembalikan { type: 'schedule' } postId — tidak bisa di-resolve. Gunakan 'video' seperti TikTok.
  if (['tiktok', 'youtube', 'linkedin', 'threads', 'instagram'].includes(platform)) return 'video';
  if (platform === 'facebook') return mediaType === 'reels' ? 'reel' : 'video';
  return 'video';
}
```
dan pada `processReplizJob` (serta helper `buildReplizSchedulePayload` agar bisa diuji unit test):
```js
      const isAiGeneratedContent = job.is_ai_generated !== false;
```

---

### 3. `lib/auto-pipeline-scheduler-runner.js`

**Code Sebelum (Current/Before):**
```js
      const isStaticImageItem = (row.pipeline_type === 'recipe_labs' || cfItem.source_type === 'recipe')
        && !String(mediaUrl || '').toLowerCase().endsWith('.mp4');
      const resolvedMediaType = isStaticImageItem ? 'image' : 'video';
```

**Code Sesudah (Proposed/After):**
```js
      const isStaticImageItem = (row.pipeline_type === 'recipe_labs' || cfItem.source_type === 'recipe')
        && !String(mediaUrl || '').toLowerCase().endsWith('.mp4');
      const resolvedMediaType = isStaticImageItem ? 'image' : 'reels';
```

---

### 4. `lib/contentflow-studio-publishing.js`

**Code Sebelum (Current/Before):**
```js
    const result = await tenantContext.run(tenantId, () => schedulePublishingJobs({tenantId,userId:t.approved_by,rawBody:{content_id:t.contentflow_id,account_ids:[t.account_id],publish_mode:'live',media_type:t.output_media_type==='image'?'image':'video',title:t.title,caption:t.final_caption,media_url:t.final_media_url,scheduled_at:new Date(t.scheduled_at).toISOString(),timezone:t.timezone,is_ai_generated:true}}));
```

**Code Sesudah (Proposed/After):**
```js
    const result = await tenantContext.run(tenantId, () => schedulePublishingJobs({tenantId,userId:t.approved_by,rawBody:{content_id:t.contentflow_id,account_ids:[t.account_id],publish_mode:'live',media_type:t.output_media_type==='image'?'image':'reels',title:t.title,caption:t.final_caption,media_url:t.final_media_url,scheduled_at:new Date(t.scheduled_at).toISOString(),timezone:t.timezone,is_ai_generated:true}}));
```

---

### 5. `lib/agent-publishing-service.js`

**Code Sebelum (Current/Before):**
```js
  const targets = [{
    accountId: intent.account_id,
    platform: intent.platform,
    publishMode: 'live',
    mediaType: cfItem.media_type || 'video',
    caption: cfItem.catatan || cfItem.hook || '',
```

**Code Sesudah (Proposed/After):**
```js
  const resolvedMediaType = cfItem.media_type === 'image'
    ? 'image'
    : (cfItem.media_type === 'text_only' ? 'text_only' : (cfItem.media_type || 'reels'));
  const targets = [{
    accountId: intent.account_id,
    platform: intent.platform,
    publishMode: 'live',
    mediaType: resolvedMediaType,
    caption: cfItem.catatan || cfItem.hook || '',
```

---

### 6. `apps/mcp/tools.mjs`

**Code Sebelum (Current/Before):**
```js
  const mediaType = args.media_type || 'video';
  ...
  return request('/api/v2/publishing/jobs', {
    body: {
      content_id: contentId,
      account_ids: accountIds,
      media_type: mediaType,
      ...(mediaUrl ? { media_url: mediaUrl } : {}),
      publish_mode: args.publish_mode || 'live',
      scheduled_at: args.scheduled_at || args.scheduled_time || new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      timezone: args.timezone || 'Asia/Jakarta',
      ...(fallbackTitle ? { title: fallbackTitle } : {}),
      ...
    }
  });
```
dan skema `cf_create_publishing_job` / `cf_publish_storyboard`:
```js
      media_type: z.enum(['video', 'reels', 'image', 'text_only']).default('video'),
      ...
      trigger_sync_if_missing: z.boolean().default(true)
```

**Code Sesudah (Proposed/After):**
```js
  const mediaType = args.media_type || 'reels';
  ...
  return request('/api/v2/publishing/jobs', {
    body: {
      content_id: contentId,
      account_ids: accountIds,
      media_type: mediaType,
      is_ai_generated: args.is_ai_generated !== false,
      ...(mediaUrl ? { media_url: mediaUrl } : {}),
      publish_mode: args.publish_mode || 'live',
      scheduled_at: args.scheduled_at || args.scheduled_time || new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      timezone: args.timezone || 'Asia/Jakarta',
      ...(fallbackTitle ? { title: fallbackTitle } : {}),
      ...
    }
  });
```
dan skema `cf_create_publishing_job` / `cf_publish_storyboard`:
```js
      media_type: z.enum(['video', 'reels', 'image', 'text_only']).default('reels'),
      is_ai_generated: z.boolean().default(true),
      ...
      trigger_sync_if_missing: z.boolean().default(true)
```
*(untuk `cf_publish_storyboard`: `media_type: z.enum(['video', 'reels', 'image']).default('reels')` dan `is_ai_generated: z.boolean().default(true)`).*

---

### 7. `lib/brand-notification-service.js`

**Code Sebelum (Current/Before):**
```js
  const lines = [
    `• Konten: ${titleText}`,
    campaignId ? `• Campaign: ${campaignId}` : null,
    `• Tayang: ${formatScheduleTime(scheduledAt, timezone)}`,
    `• Channel: ${channelSummary}`,
    `• Link Afiliasi: ${hasAffiliate ? 'Aktif' : 'Tidak ada'}`
  ].filter(Boolean);
```
dan pada `buildPublishedDigestPayload`:
```js
  const lines = [
    `• Konten: ${titleText}`,
    `• Jadwal Asli: ${formatShortTime(scheduledAt, timezone)}`,
    ...platformLines
  ];
```

**Code Sesudah (Proposed/After):**
```js
function getManualAiLabelTargets(jobs = []) {
  const labels = [];
  const seen = new Set();
  for (const job of jobs) {
    if (!job || job.status === 'cancelled') continue;
    if (job.is_ai_generated === false) continue;
    if (job.provider && job.provider !== 'repliz') continue;
    const platform = String(job.platform || '').toLowerCase();
    if (platform === 'instagram' && !seen.has('instagram')) {
      seen.add('instagram');
      labels.push('Instagram');
    } else if (platform === 'facebook' && job.media_type !== 'reels' && !seen.has('facebook_non_reel')) {
      seen.add('facebook_non_reel');
      labels.push(`Facebook (${job.media_type === 'image' ? 'Image' : 'Video non-Reel'})`);
    }
  }
  return labels;
}
```
dan menyisipkan baris pengingat ketika `manualAiTargets.length > 0`:
- Pada `buildReplizReadyDigestPayload`:
  `• Label AI Manual: ${manualAiTargets.join(', ')} belum mendukung flag AI via Repliz; tandai "AI info" secara manual setelah tayang.`
- Pada `buildPublishedDigestPayload`:
  `• Pengingat Label AI: ${manualAiTargets.join(', ')} belum mendukung flag AI via Repliz. Aktifkan "AI info" manual di aplikasi jika konten fotorealistis.`

---

### 8. `app/content-flow/PublishingScheduler.js`

**Code Sebelum (Current/Before):**
```jsx
              {/* Option: AI Generated Content (AIGC) - Repliz */}
              {(scheduleForm.activeTabProvider || 'meta') === 'repliz' && (
                <div style={{
                  marginBottom: 12, padding: '10px 12px', background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--surface-interactive)', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 10
                }}>
                  <input
                    type="checkbox"
                    id="is_ai_generated"
                    checked={!!scheduleForm.is_ai_generated}
                    onChange={(e) => setScheduleForm(prev => ({ ...prev, is_ai_generated: e.target.checked }))}
                    style={{ cursor: 'pointer', width: 15, height: 15 }}
                  />
                  <label htmlFor="is_ai_generated" style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer', display: 'flex', flexDirection: 'column' }}>
                    <span>Label AI-Generated Content (AIGC)</span>
                    <span style={{ fontSize: 9, color: 'var(--text-muted)', fontWeight: 400, marginTop: 2 }}>Wajib dicentang jika mempublikasikan konten hasil buatan AI ke TikTok.</span>
                  </label>
                </div>
              )}
```

**Code Sesudah (Proposed/After):**
- Memakai `var(--surface-raised)` dan `var(--border-subtle)` (100% semantic tokens, kompatibel Light & Dark Mode).
- Menjelaskan cakupan resmi Repliz: `TikTok Video, YouTube Video/Shorts, Facebook Reel, Threads, dan Pinterest`.
- Menampilkan ringkasan status dukungan label AI per platform terpilih (FB Reel = Otomatis via Repliz, YouTube = Otomatis via Repliz, Instagram / FB non-Reel = Manual "AI info"), serta banner peringatan `var(--status-warning-soft)` bila akun target berisi **Instagram** atau **Facebook non-Reel** (`image`/`video`) saat `is_ai_generated` aktif.
- Di handler pemilihan akun (baris `3460-3469`), tidak lagi hanya menautkan logika ke TikTok secara keliru; mempertahankan pilihan `scheduleForm.is_ai_generated` (default `true`) dan memaksa `true` jika ada akun TikTok yang baru ditambahkan.
