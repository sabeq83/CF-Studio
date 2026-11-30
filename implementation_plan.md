# Implementation Plan: Perbaikan Sidebar Bagian Publishing & Hapus Badge Brand di CF Reporting

**Tanggal:** 30 November 2026  
**Target Branch Dev:** `fitur/content-flow-analytics-v2` (dengan merge `fitur/analitik-performa` agar `/performance` aktif kembali di Dev `5020`)  
**Mode Antislop:** `during`  
**Catatan Rilis Staging:** Mengingat `fitur/analitik-performa` menambahkan tabel `account_metric_daily`, `post_metric_snapshots`, dan kolom `publishing_accounts.insights_*`, kelayakan naik ke Staging (`main`) tetap menunggu hasil uji Dev dan persetujuan pengguna.

---

## 1. Latar Belakang & Temuan

1. **Kenapa Menu Performance Hilang Setelah Deploy Dev?**
   - Deploy pertama hari ini (`5051cbb1`) memakai branch `fitur/analitik-performa` (berisi `/performance` dan menu sidebar `Performa Konten`).
   - Deploy kedua (`4e1dc1b4`) memakai branch `fitur/content-flow-analytics-v2` yang dibuat dari `main` (`v2.73.0`), sedangkan `fitur/analitik-performa` belum di-merge ke `main`. Akibatnya halaman `/performance` dan entri sidebar-nya belum ada di `fitur/content-flow-analytics-v2`.
   - **Solusi:** Merge `fitur/analitik-performa` ke branch kerja sebelum refactor sidebar & deploy ulang ke Dev (`5020`), sehingga keempat menu bagian **PUBLISHING** berjalan lengkap.
2. **Perbaikan Sidebar Bagian `PUBLISHING`:**
   - Hapus menu **ContentFlow Hub** (`/content-flow`) beserta sub-menu daftar brand di bawahnya pada `Sidebar.js`.
   - Ganti menjadi **4 menu terpisah** (plus `Recipe Exporter` yang tetap dipertahankan):
     1. **CF Library** → `/content-flow`
     2. **CF Scheduling** → `/content-flow?view=publishing`
     3. **CF Publishing** → `/content-flow?view=analytics`
     4. **CF Performance** → `/performance`
   - Perbaiki dua celah teknis:
     - `app/components/Sidebar.js` sebelumnya meng-hardcode daftar href `PUBLISHING` (`['/content-flow', '/recipe-exporter']`) dan hanya mencocokkan `pathname === item.href` (mengabaikan query `?view=publishing` / `?view=analytics`). Hal yang sama juga terjadi di `app/components/MobileNav.js`.
     - `app/content-flow/page.js` sebelumnya hanya membaca `requestedView` via `useState(initialView)` saat mount, sehingga berpindah antar menu sidebar (`/content-flow` ↔ `/content-flow?view=publishing` ↔ `/content-flow?view=analytics`) tidak memperbarui tab aktif tanpa `useEffect` penyinkron `requestedView`.
   - Hapus tombol **Schedule Controller (Admin)**, tombol **Sync Seluruh Aset Kampanye** (`Sync All Campaign Assets`), serta baris tab switcher **Content Library | Publishing Scheduler | Analytics & Reporting** (`div.contentflow-view-tabs` di `app/content-flow/page.js` baris 825–917) karena sudah tidak diperlukan setelah pemisahan 4 menu di sidebar (`CF Library`, `CF Scheduling`, `CF Publishing`, `CF Performance`).
3. **Hapus Badge Brand pada `ContentFlowAnalytics` (`CF Publishing`):**
   - Hapus baris pill/badge brand (`<nav className={styles.brandBar}>`) di atas card filter pada `app/content-flow/ContentFlowAnalytics.js` (pilihan brand tetap tersedia rapi di dropdown **Brand**).
   - Hilangkan styling chip/badge kotak pada nama brand (`styles.brandChip`) di tabel **Ringkasan per Brand**, **Ringkasan per Produk**, dan **Modal Detail Post** sehingga nama brand tampil bersih sebagai teks/tautan polos.

---

## 2. Execution Task List

- [x] **Tahap 0 — Persiapan Branch & Gabung `/performance`**: Pada branch `fitur/content-flow-analytics-v2`, merge `fitur/analitik-performa` agar halaman `/performance` + API `/api/v2/analytics/*` kembali tersedia, lalu cek tidak ada konflik sidebar.
- [x] **Tahap 1 — Mockup HTML (`public/mockup_sidebar_publishing_cf.html`)**: Buat mockup mandiri (100% semantic CSS tokens Light/Dark Mode, responsif desktop & mobile drawer) yang menampilkan sidebar bagian **PUBLISHING** baru (`CF Library`, `CF Publishing`, `CF Reporting`, `CF Performance`, `Recipe Exporter` — tanpa `ContentFlow Hub`) serta preview halaman **CF Reporting** tanpa badge/pill brand; sajikan di `http://127.0.0.1:4199/mockup_sidebar_publishing_cf.html` untuk review & persetujuan pengguna sebelum edit React.
- [x] **Tahap 2 — Update Navigasi Sidebar & Sinkronisasi View (`lib/sidebar-nav.js`, `app/components/Sidebar.js`, `app/components/MobileNav.js`, `app/content-flow/page.js`)**: Ganti menu `ContentFlow Hub` dengan `CF Library`, `CF Scheduling`, `CF Publishing`, `CF Performance`; perbaiki deteksi active-state berbasis `pathname + ?view=...` pada desktop & mobile; sinkronkan `mainView` terhadap perubahan `searchParams.get('view')`; serta **hapus tombol `Schedule Controller (Admin)`, `Sync Seluruh Aset Kampanye`, dan baris tab switcher `div.contentflow-view-tabs`** di `app/content-flow/page.js`.
- [x] **Tahap 3 — Hapus Badge Brand di CF Publishing (`app/content-flow/ContentFlowAnalytics.js`, `app/content-flow/ContentFlowAnalytics.module.css`)**: Hapus baris badge pill brand di atas filter dan hilangkan styling `brandChip` pada tabel/modal.
- [x] **Tahap 4 — Verifikasi, Kartu Menu & Deploy Dev (`5020`)**: Jalankan unit test (`PG_SEARCH_PATH=dev`), `DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`, perbarui [content-flow.md](sot/menus/kartu/content-flow.md) & [sot/menus/_PETA_MENU.md](sot/menus/_PETA_MENU.md), commit, push, dan deploy ke Dev (`5020`).

---

## 3. Potongan Kode Sebelum & Sesudah (Before & After)

### 3.1 `lib/sidebar-nav.js`

**Code Sebelum (Current/Before)** (baris 1–6 & 66–69):
```js
export const menuKeyMap = {
  '/auto-pipeline': 'auto_pipeline',
  '/threads-labs': 'threads_labs',
  '/content-flow': 'content_flow',
...
  { section: 'PUBLISHING' },
  { label: 'ContentFlow Hub', href: '/content-flow', icon: '📊' },
  { label: 'Recipe Exporter', href: '/recipe-exporter', icon: '📱' },
```

**Code Sesudah (Proposed/After):**
```js
export const menuKeyMap = {
  '/auto-pipeline': 'auto_pipeline',
  '/threads-labs': 'threads_labs',
  '/content-flow': 'content_flow',
  '/content-flow?view=publishing': 'content_flow',
  '/content-flow?view=analytics': 'content_flow',
  '/performance': 'content_flow',
...
export const PUBLISHING_SECTION_HREFS = [
  '/content-flow',
  '/content-flow?view=publishing',
  '/content-flow?view=analytics',
  '/performance',
  '/recipe-exporter'
];
...
  { section: 'PUBLISHING' },
  { label: 'CF Library', href: '/content-flow', icon: '📚' },
  { label: 'CF Scheduling', href: '/content-flow?view=publishing', icon: '⏱️' },
  { label: 'CF Publishing', href: '/content-flow?view=analytics', icon: '📊' },
  { label: 'CF Performance', href: '/performance', icon: '📈' },
  { label: 'Recipe Exporter', href: '/recipe-exporter', icon: '📱' },
```

---

### 3.2 `app/components/Sidebar.js`

**Code Sebelum (Current/Before)** (baris 9, 11–19, 49–55, 97, 218–240):
```js
import { menuKeyMap, navItems, PLANNING_SECTION_HREFS } from '../../lib/sidebar-nav';

function getSectionForPath(pathname, sections) {
  if (!pathname || pathname === '/' || pathname === '/dashboard') return null;
  for (const sec of sections) {
    if (sec.items.some(item => pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href)))) {
      return sec.name;
    }
  }
  return null;
}
...
  const isMenuAllowed = (item) => {
    if (item.href === '/' || item.href === '/dashboard' || item.href === '/content-flow') return true;
...
      { name: 'PUBLISHING', items: navItems.filter(i => i.href && ['/content-flow', '/recipe-exporter'].includes(i.href)) },
...
                  const isActive = pathname === item.href;
                  const isContentFlow = item.href === '/content-flow';
...
                      {/* Sub-menu Brand Accounts for ContentFlow Hub */}
                      {isContentFlow && (pathname.startsWith('/content-flow')) && ( ... )}
```

**Code Sesudah (Proposed/After):**
```js
import { menuKeyMap, navItems, PLANNING_SECTION_HREFS, PUBLISHING_SECTION_HREFS } from '../../lib/sidebar-nav';

function isNavItemActive(itemHref, pathname, searchParams) {
  if (!pathname || !itemHref) return false;
  const [targetPath, targetQuery] = itemHref.split('?');
  if (!targetQuery) {
    if (targetPath === '/content-flow') {
      const view = searchParams?.get('view');
      return pathname === '/content-flow' && (!view || view === 'library');
    }
    return pathname === targetPath || (targetPath !== '/' && pathname.startsWith(`${targetPath}/`));
  }
  const targetView = new URLSearchParams(targetQuery).get('view');
  return pathname === targetPath && searchParams?.get('view') === targetView;
}
...
  const isMenuAllowed = (item) => {
    if (item.href === '/' || item.href === '/dashboard' || item.href.startsWith('/content-flow')) return true;
...
      { name: 'PUBLISHING', items: navItems.filter(i => i.href && PUBLISHING_SECTION_HREFS.includes(i.href)) },
...
                  const isActive = isNavItemActive(item.href, pathname, searchParams);
                  // Hapus sub-menu brand ContentFlow Hub agar daftar PUBLISHING ringkas (4 menu CF + Recipe Exporter).
```

---

### 3.3 `app/components/MobileNav.js`

**Code Sebelum (Current/Before)** (baris 75–85 & 196–205):
```js
  const isMenuAllowed = (href) => {
    if (href === '/' || href === '/dashboard' || href === '/content-flow') return true;
...
                    {sec.items.map((item) => {
                      const isActive = pathname === item.href;
```

**Code Sesudah (Proposed/After):**
```js
  const isMenuAllowed = (href) => {
    if (href === '/' || href === '/dashboard' || href.startsWith('/content-flow')) return true;
...
                    {sec.items.map((item) => {
                      const isActive = isNavItemActive(item.href, pathname, searchParams);
```

---

### 3.4 `app/content-flow/page.js`

**Code Sebelum (Current/Before)** (baris 107–115 & 825–917):
```js
  const requestedView = searchParams.get('view');
  const initialView = ['library', 'publishing', 'analytics'].includes(requestedView)
    ? requestedView
    : 'library';

  const [mainView, setMainView] = useState(initialView);
...
            <div style={{ display: 'flex', gap: '10px' }}>
              {(!currentUser || currentUser.role === 'admin') && (
                <button onClick={openAdminScheduleModal} ...>📅 Skedul Controller (Admin)</button>
              )}
              <button onClick={handleTriggerRetroSync} ...>🔄 Sync Seluruh Aset Kampanye</button>
            </div>
          </div>

          {/* Primary View Switcher: Content Library vs Publishing Scheduler vs Analytics */}
          <div className="contentflow-view-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '20px', paddingBottom: '14px' }}>
            <button onClick={() => { handleSwitchView('library'); setSchedulePreloadItem(null); }} ...>▣ Content Library</button>
            <button onClick={() => handleSwitchView('publishing')} ...>⏱️ Publishing Scheduler</button>
            <button onClick={() => handleSwitchView('analytics')} ...>⌁ Analytics & Reporting</button>
          </div>
```

**Code Sesudah (Proposed/After):**
```js
  const requestedView = searchParams.get('view');
  const resolvedView = ['library', 'publishing', 'analytics'].includes(requestedView)
    ? requestedView
    : 'library';

  const [mainView, setMainView] = useState(resolvedView);

  useEffect(() => {
    setMainView(resolvedView);
  }, [resolvedView]);
...
          {/* Tombol Skedul Controller, Sync Seluruh Aset Kampanye, dan baris contentflow-view-tabs dihapus */}
```

---

### 3.5 `app/content-flow/ContentFlowAnalytics.js` & `ContentFlowAnalytics.module.css`

**Code Sebelum (Current/Before)** (baris 318–340 & 533, 608, 667):
```jsx
      {/* Synchronized Brand Quick-Switch Pills */}
      <nav className={styles.brandBar} aria-label="Pilih Brand">
        <button type="button" className={`${styles.brandPill} ...`}>Semua Brand</button>
        {accountsList.map((acc) => (
          <button key={acc} type="button" className={`${styles.brandPill} ...`}>@{acc}</button>
        ))}
      </nav>
...
      <button type="button" className={styles.brandChip} ...>@{b.brand}</button>
...
      <span className={styles.brandChip}>@{p.brand}</span>
...
      <span className={styles.brandChip}>@{item.brand}</span>
```

**Code Sesudah (Proposed/After):**
```jsx
      {/* Bar badge brand dihapus; pilihan brand tetap tersedia di dropdown Filter */}
...
      <button type="button" className={styles.brandLink} onClick={() => handleBrandChange(b.brand)}>
        @{b.brand}
      </button>
...
      <span className={styles.brandText}>@{p.brand}</span>
...
      <span className={styles.brandText}>@{item.brand}</span>
```
