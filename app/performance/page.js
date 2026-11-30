'use client';

import Sidebar from '../components/Sidebar';
import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import styles from './performance.module.css';

const PLATFORM_LABELS = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  threads: 'Threads',
  linkedin: 'LinkedIn'
};

const SCHEDULE_PRESETS = [
  { label: '00:15 WIB (Segera setelah tengah malam)', hour: 0, minute: 15 },
  { label: '00:30 WIB (Direkomendasikan: data D-1 Meta & Repliz stabil)', hour: 0, minute: 30 },
  { label: '01:00 WIB (Pagi dini hari)', hour: 1, minute: 0 },
  { label: '01:30 WIB (Dini hari gelombang akhir)', hour: 1, minute: 30 },
  { label: '02:00 WIB (Cadangan larut)', hour: 2, minute: 0 }
];

function formatNumber(n) {
  return new Intl.NumberFormat('id-ID').format(Math.round(Number(n || 0)));
}

function formatWibDateTime(iso) {
  if (!iso) return 'Belum pernah dijalankan';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return String(iso);
    return dt.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' WIB';
  } catch {
    return String(iso);
  }
}

function getPlatformDotClass(platform) {
  const p = String(platform || '').toLowerCase();
  if (p === 'facebook') return styles.platFacebook;
  if (p === 'instagram') return styles.platInstagram;
  if (p === 'tiktok') return styles.platTiktok;
  if (p === 'youtube') return styles.platYoutube;
  if (p === 'threads') return styles.platThreads;
  return styles.platDefault;
}

function getBrandInitials(name) {
  const words = String(name || 'BR').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return String(name || 'BR').slice(0, 2).toUpperCase();
}

function getPostStatusMeta(post) {
  if (post.ageHours != null && post.ageHours < 72) {
    return { key: 'immature', label: 'Belum Matang <72j', cls: styles.statusImmature };
  }
  if (post.engagementScore >= 1000) {
    return { key: 'menang', label: 'Menang', cls: styles.statusMenang };
  }
  if (post.engagementScore < 100 && post.ageHours >= 72) {
    return { key: 'lemah', label: 'Lemah', cls: styles.statusLemah };
  }
  return { key: 'standar', label: 'Standar', cls: styles.statusStandar };
}

export default function PerformanceAnalyticsPage() {
  const [period, setPeriod] = useState('7d');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [snapshotTag, setSnapshotTag] = useState('latest');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState('engagement_score');
  const [summaryMode, setSummaryMode] = useState('by_brand');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [collecting, setCollecting] = useState(false);
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState(0);

  const [feedback, setFeedback] = useState(null); // { kind, text }
  const [accountsData, setAccountsData] = useState(null);
  const [postsData, setPostsData] = useState([]);
  const [postsTotal, setPostsTotal] = useState(0);
  const [matrixStats, setMatrixStats] = useState([]);
  const [healthData, setHealthData] = useState(null);

  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [selectedPostDetail, setSelectedPostDetail] = useState(null);

  const [schedActiveDraft, setSchedActiveDraft] = useState(true);
  const [schedHourDraft, setSchedHourDraft] = useState(0);
  const [schedMinuteDraft, setSchedMinuteDraft] = useState(30);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Debounce pencarian teks post
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Countdown cooldown tombol Ambil Data
  useEffect(() => {
    if (!cooldownUntilMs || cooldownUntilMs <= Date.now()) {
      setCooldownSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntilMs - Date.now()) / 1000));
      setCooldownSecondsLeft(rem);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [cooldownUntilMs]);

  // Escape key menutup modal yang terbuka
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCollectModalOpen(false);
        setScheduleModalOpen(false);
        setSelectedPostDetail(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const accParams = new URLSearchParams({ period });
      if (selectedBrand !== 'all') accParams.set('brandId', selectedBrand);
      if (selectedPlatform !== 'all') accParams.set('platform', selectedPlatform);

      const postParams = new URLSearchParams({
        tag: snapshotTag,
        period,
        sortBy,
        limit: '100'
      });
      if (selectedBrand !== 'all') postParams.set('brandId', selectedBrand);
      if (selectedPlatform !== 'all') postParams.set('platform', selectedPlatform);
      if (debouncedSearch) postParams.set('q', debouncedSearch);

      const [accRes, postRes, healthRes] = await Promise.all([
        fetch(`/api/v2/analytics/accounts?${accParams.toString()}`).then(r => r.json()),
        fetch(`/api/v2/analytics/posts?${postParams.toString()}`).then(r => r.json()),
        fetch('/api/v2/analytics/health').then(r => r.json())
      ]);

      if (!accRes.success) throw new Error(accRes.error || 'Gagal memuat metrik akun brand.');
      if (!postRes.success) throw new Error(postRes.error || 'Gagal memuat statistik post.');
      if (!healthRes.success) throw new Error(healthRes.error || 'Gagal memuat status kesehatan analitik.');

      setAccountsData(accRes.data);
      setPostsData(postRes.data?.posts || []);
      setPostsTotal(Number(postRes.data?.pagination?.total || 0));
      setMatrixStats(postRes.data?.matrixStats || []);
      setHealthData(healthRes.data);
    } catch (err) {
      console.error('Failed to load performance analytics:', err);
      setLoadError(err.message || 'Gagal terhubung ke server analitik.');
    } finally {
      setLoading(false);
    }
  }, [period, selectedBrand, selectedPlatform, snapshotTag, sortBy, debouncedSearch]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const brands = useMemo(() => {
    return accountsData?.brands || healthData?.brands || [];
  }, [accountsData, healthData]);

  // Gabungkan matrixStats (post-level) dengan brandBreakdown (account-level)
  const postMatrixMap = useMemo(() => {
    const map = new Map();
    for (const item of matrixStats) {
      map.set(`${item.brandId}::${item.platform}`, item);
    }
    return map;
  }, [matrixStats]);

  const brandBreakdown = useMemo(() => {
    return (accountsData?.brandBreakdown || []).map(b => ({
      ...b,
      platforms: (b.platforms || []).map(p => {
        const pStats = postMatrixMap.get(`${b.brandId}::${p.platform}`);
        return {
          ...p,
          postCount: pStats?.postCount || 0,
          postViews: pStats?.views || 0,
          postInteractions: pStats?.interactions || 0
        };
      })
    }));
  }, [accountsData, postMatrixMap]);

  // Agregasi lintas brand per platform untuk tab Per Platform
  const platformSummaryList = useMemo(() => {
    const buckets = new Map();
    for (const b of brandBreakdown) {
      for (const p of b.platforms) {
        if (!buckets.has(p.platform)) {
          buckets.set(p.platform, {
            platform: p.platform,
            accountCount: 0,
            postCount: 0,
            views: 0,
            reach: 0,
            engagement: 0,
            netFollows: 0
          });
        }
        const agg = buckets.get(p.platform);
        agg.accountCount += p.accountCount;
        agg.postCount += p.postCount;
        agg.views += p.views;
        agg.reach += p.reach;
        agg.engagement += p.engagement;
        agg.netFollows += p.netFollows;
      }
    }
    return Array.from(buckets.values());
  }, [brandBreakdown]);

  // Target akun saat user membuka modal Ambil Data
  const collectTargetAccounts = useMemo(() => {
    const list = healthData?.accounts?.list || [];
    if (selectedBrand === 'all') return list;
    return list.filter(a => a.brandId === selectedBrand);
  }, [healthData, selectedBrand]);

  const handleOpenCollectModal = () => {
    setCollectModalOpen(true);
  };

  const handleConfirmCollect = async () => {
    setCollecting(true);
    try {
      const res = await fetch('/api/v2/analytics/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun: false,
          brandId: selectedBrand
        })
      });
      const json = await res.json();
      setCollectModalOpen(false);

      if (res.status === 429 && json.retryAfterSec) {
        setCooldownUntilMs(Date.now() + json.retryAfterSec * 1000);
        setFeedback({ kind: 'warning', text: json.error });
        return;
      }

      if (!json.success) {
        setFeedback({ kind: 'danger', text: json.error || 'Gagal menjalankan pengambilan data.' });
        return;
      }

      if (json.cooldownSeconds) {
        setCooldownUntilMs(Date.now() + json.cooldownSeconds * 1000);
      }

      setFeedback({
        kind: 'success',
        text: json.message || 'Pengambilan data performa selesai.'
      });
      await loadAnalytics();
    } catch (err) {
      setCollectModalOpen(false);
      setFeedback({ kind: 'danger', text: `Gagal menghubungi endpoint pengambilan data: ${err.message}` });
    } finally {
      setCollecting(false);
    }
  };

  const handleOpenScheduleModal = () => {
    const sched = healthData?.scheduler || {};
    setSchedActiveDraft(sched.active !== false);
    setSchedHourDraft(sched.targetHourWib ?? 0);
    setSchedMinuteDraft(sched.targetMinuteWib ?? 30);
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const res = await fetch('/api/v2/analytics/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          active: schedActiveDraft,
          targetHourWib: schedHourDraft,
          targetMinuteWib: schedMinuteDraft
        })
      });
      const json = await res.json();
      setScheduleModalOpen(false);
      if (!json.success) {
        setFeedback({ kind: 'danger', text: json.error || 'Gagal menyimpan pengaturan jadwal.' });
        return;
      }
      setFeedback({ kind: 'info', text: json.message || 'Pengaturan jadwal tersimpan.' });
      await loadAnalytics();
    } catch (err) {
      setScheduleModalOpen(false);
      setFeedback({ kind: 'danger', text: `Gagal menyimpan jadwal: ${err.message}` });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedBrand('all');
    setSelectedPlatform('all');
    setSearchInput('');
    setDebouncedSearch('');
  };

  const summary = accountsData?.summary || {
    views: 0, reach: 0, engagement: 0, netFollows: 0,
    viewsGrowth: 0, reachGrowth: 0, engagementGrowth: 0, netFollowsGrowth: 0
  };

  const scheduler = healthData?.scheduler || {
    active: true,
    targetHourWib: 0,
    targetMinuteWib: 30,
    scheduleTimeWib: '00:30 WIB',
    lastRunAt: null
  };

  const selectedBrandName = useMemo(() => {
    if (selectedBrand === 'all') return null;
    return brands.find(b => b.id === selectedBrand)?.brandName || selectedBrand;
  }, [brands, selectedBrand]);

  const activeFiltersList = [];
  if (selectedBrandName) activeFiltersList.push(`Brand: ${selectedBrandName}`);
  if (selectedPlatform !== 'all') activeFiltersList.push(`Platform: ${PLATFORM_LABELS[selectedPlatform] || selectedPlatform}`);
  if (debouncedSearch) activeFiltersList.push(`Cari: "${debouncedSearch}"`);

  const hasTenantBrands = brands.length > 0;
  const periodLabelDays = period === '30d' ? 30 : (period === '14d' ? 14 : 7);

  const collectButtonText = collecting
    ? 'Mengambil Data...'
    : cooldownSecondsLeft > 0
      ? `Jeda Cooldown (${cooldownSecondsLeft}d)`
      : !hasTenantBrands
        ? 'Belum Ada Brand Tenant'
        : selectedBrandName
          ? `Ambil Data: ${selectedBrandName}`
          : `Ambil Data Semua Brand (${brands.length})`;

  return (
    <div className="layout-with-sidebar">
      <Sidebar />

      <main className={`main-content page-content-responsive ${styles.mainContainer}`}>
        <div className={styles.innerShell}>
          {/* Header */}
          <header className={styles.pageHeader}>
            <div className={styles.headerCopy}>
              <h1>CF Performance</h1>
              <p>
                Statistik performa konten per brand, per platform, dan per postingan khusus brand milik tenant aktif.
              </p>
            </div>
            <div className={styles.headerActions}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleOpenScheduleModal}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="9"></circle>
                  <polyline points="12 7 12 12 15 14"></polyline>
                </svg>
                <span>
                  Jadwal Pagi: <strong>{scheduler.active ? scheduler.scheduleTimeWib : 'Nonaktif'}</strong>
                </span>
              </button>

              <button
                type="button"
                className={styles.btnPrimary}
                disabled={collecting || cooldownSecondsLeft > 0 || !hasTenantBrands}
                onClick={handleOpenCollectModal}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <polyline points="23 4 23 10 17 10"></polyline>
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                </svg>
                <span>{collectButtonText}</span>
              </button>
            </div>
          </header>

          {/* Strip Status Penjadwalan Pagi */}
          <section className={styles.syncStrip} aria-label="Status Pengambilan Data Otomatis">
            <div className={styles.syncMeta}>
              <span className={styles.statusIndicator}>
                <span
                  className={`${styles.statusDot} ${
                    loadError ? styles.statusDotError : (scheduler.active ? styles.statusDotOk : styles.statusDotPaused)
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {scheduler.active
                    ? `Jadwal Otomatis Aktif (${scheduler.scheduleTimeWib})`
                    : 'Jadwal Otomatis Dijeda'}
                </span>
              </span>
              <span>Antrean bertahap antar-tenant untuk mencegah lonjakan server dan batas API.</span>
              <span>
                Sync terakhir tenant ini: <strong>{formatWibDateTime(scheduler.lastRunAt)}</strong>
              </span>
            </div>
            <span className={styles.syncScopeNote}>
              {selectedBrandName
                ? `Lingkup aktif: brand ${selectedBrandName}`
                : `Lingkup aktif: ${brands.length} brand pada tenant`}
            </span>
          </section>

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`${styles.feedbackBanner} ${
                feedback.kind === 'success'
                  ? styles.feedbackSuccess
                  : feedback.kind === 'warning'
                    ? styles.feedbackWarning
                    : feedback.kind === 'danger'
                      ? styles.feedbackDanger
                      : styles.feedbackInfo
              }`}
              role="status"
              aria-live="polite"
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                className={styles.btnCompact}
                onClick={() => setFeedback(null)}
              >
                Tutup
              </button>
            </div>
          )}

          {/* Peringatan Facebook Tanpa Page Token Meta */}
          {healthData && healthData.accounts?.permissionMissing > 0 && (
            <div className={`${styles.feedbackBanner} ${styles.feedbackWarning}`}>
              <div>
                <strong>{healthData.accounts.permissionMissing} halaman Facebook belum ditautkan ke App Meta.</strong>{' '}
                Metrik Reels dan jangkauan organik Facebook membutuhkan izin Page Access Token di{' '}
                <Link href="/settings" style={{ textDecoration: 'underline', fontWeight: 700 }}>
                  Settings Meta Publishing Accounts
                </Link>.
              </div>
            </div>
          )}

          {/* Filter Bar */}
          <section className={styles.filterPanel} aria-label="Filter Analitik Konten">
            <div className={styles.filterField}>
              <label htmlFor="cfPerfBrand">Brand Tenant</label>
              <select
                id="cfPerfBrand"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
              >
                <option value="all">Semua Brand Tenant ({brands.length})</option>
                {brands.map(b => (
                  <option key={b.id} value={b.id}>{b.brandName}</option>
                ))}
              </select>
            </div>

            <div className={styles.filterField}>
              <label htmlFor="cfPerfPlatform">Platform</label>
              <select
                id="cfPerfPlatform"
                value={selectedPlatform}
                onChange={(e) => setSelectedPlatform(e.target.value)}
              >
                <option value="all">Semua Platform</option>
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube</option>
                <option value="threads">Threads</option>
              </select>
            </div>

            <div className={styles.filterField}>
              <label htmlFor="cfPerfPeriod">Rentang Waktu</label>
              <select
                id="cfPerfPeriod"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="7d">7 Hari Terakhir</option>
                <option value="14d">14 Hari Terakhir</option>
                <option value="30d">30 Hari Terakhir</option>
              </select>
            </div>

            <div className={styles.filterField}>
              <label htmlFor="cfPerfSnapshot">Umur Snapshot Post</label>
              <select
                id="cfPerfSnapshot"
                value={snapshotTag}
                onChange={(e) => setSnapshotTag(e.target.value)}
              >
                <option value="latest">Terbaru (Latest)</option>
                <option value="h24">Snapshot 24 Jam</option>
                <option value="h72">Snapshot 72 Jam</option>
                <option value="d7">Snapshot 7 Hari</option>
              </select>
            </div>

            <div className={styles.filterField}>
              <label htmlFor="cfPerfSearch">Cari Judul Post</label>
              <input
                id="cfPerfSearch"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Ketik kata kunci konten..."
              />
            </div>
          </section>

          {/* Loading State */}
          {loading && !accountsData && (
            <section className={styles.statePanel} aria-live="polite">
              <h3>Memuat statistik performa tenant...</h3>
              <p>Mengambil agregat harian per brand, rincian platform, dan snapshot performa post terbaru.</p>
              <div className={styles.loadingBars} aria-hidden="true">
                <div className={styles.loadingBar} />
                <div className={styles.loadingBar} style={{ width: '82%' }} />
                <div className={styles.loadingBar} style={{ width: '65%' }} />
              </div>
            </section>
          )}

          {/* Error State */}
          {!loading && loadError && (
            <section className={styles.statePanel} aria-live="assertive">
              <h3>Gagal memuat data dari server analitik</h3>
              <p>{loadError}</p>
              <div style={{ display: 'inline-flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button type="button" className={styles.btnPrimary} onClick={loadAnalytics}>
                  Coba Muat Ulang
                </button>
                <button type="button" className={styles.btnSecondary} onClick={handleResetFilters}>
                  Reset Filter
                </button>
              </div>
            </section>
          )}

          {/* Empty State jika tenant belum punya brand sama sekali */}
          {!loading && !loadError && !hasTenantBrands && (
            <section className={styles.statePanel} aria-live="polite">
              <h3>Tenant belum memiliki brand terdaftar</h3>
              <p>
                Tambahkan profil brand di menu Brand Settings serta tautkan akun media sosialnya di Publishing Accounts
                agar metrik performa dapat ditarik dan dikelompokkan per brand.
              </p>
              <Link href="/settings" className={styles.btnPrimary} style={{ textDecoration: 'none' }}>
                Buka Settings Brand &amp; Akun
              </Link>
            </section>
          )}

          {/* Konten Utama */}
          {!loadError && hasTenantBrands && accountsData && (
            <>
              {/* 1. Executive KPIs */}
              <section className={styles.kpiGrid} aria-label="Ringkasan Metrik Utama">
                <article className={`${styles.kpiCard} ${styles.kpiFeatured}`}>
                  <div className={styles.kpiLabel}>
                    <span>Total Views</span>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      {selectedBrandName || 'Semua Brand Tenant'}
                    </span>
                  </div>
                  <div className={styles.kpiValue}>{formatNumber(summary.views)}</div>
                  <div className={styles.kpiDeltaRow}>
                    <span className={`${styles.deltaBadge} ${summary.viewsGrowth >= 0 ? styles.deltaUp : styles.deltaDown}`}>
                      {summary.viewsGrowth >= 0 ? `+${summary.viewsGrowth}%` : `${summary.viewsGrowth}%`}
                    </span>
                    <span>vs {periodLabelDays} hari sebelumnya</span>
                  </div>
                </article>

                <article className={styles.kpiCard}>
                  <div className={styles.kpiLabel}><span>Total Reach</span></div>
                  <div className={styles.kpiValue}>{formatNumber(summary.reach)}</div>
                  <div className={styles.kpiDeltaRow}>
                    <span className={`${styles.deltaBadge} ${summary.reachGrowth >= 0 ? styles.deltaUp : styles.deltaDown}`}>
                      {summary.reachGrowth >= 0 ? `+${summary.reachGrowth}%` : `${summary.reachGrowth}%`}
                    </span>
                    <span>jangkauan unik gabungan</span>
                  </div>
                </article>

                <article className={styles.kpiCard}>
                  <div className={styles.kpiLabel}><span>Total Interaksi</span></div>
                  <div className={styles.kpiValue}>{formatNumber(summary.engagement)}</div>
                  <div className={styles.kpiDeltaRow}>
                    <span className={`${styles.deltaBadge} ${summary.engagementGrowth >= 0 ? styles.deltaUp : styles.deltaDown}`}>
                      {summary.engagementGrowth >= 0 ? `+${summary.engagementGrowth}%` : `${summary.engagementGrowth}%`}
                    </span>
                    <span>like, komentar, share, simpan</span>
                  </div>
                </article>

                <article className={styles.kpiCard}>
                  <div className={styles.kpiLabel}><span>Pertumbuhan Followers</span></div>
                  <div className={styles.kpiValue}>
                    {summary.netFollows >= 0 ? `+${formatNumber(summary.netFollows)}` : formatNumber(summary.netFollows)}
                  </div>
                  <div className={styles.kpiDeltaRow}>
                    <span className={`${styles.deltaBadge} ${styles.deltaFlat}`}>
                      {postsTotal} post
                    </span>
                    <span>akumulasi akun brand aktif</span>
                  </div>
                </article>
              </section>

              {/* 2. Ringkasan Per Brand & Per Platform */}
              <section className={styles.sectionBlock} aria-labelledby="matrixHeading">
                <div className={styles.sectionHead}>
                  <div className={styles.sectionTitleWrap}>
                    <h2 id="matrixHeading">Ringkasan Per Brand dan Per Platform</h2>
                    <p>Klik salah satu sel platform pada brand untuk memfilter statistik tiap post di bawah.</p>
                  </div>
                  <div className={styles.segmentedTabs} role="tablist" aria-label="Mode Tampilan Ringkasan">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={summaryMode === 'by_brand'}
                      className={`${styles.segmentedTab} ${summaryMode === 'by_brand' ? styles.segmentedTabActive : ''}`}
                      onClick={() => setSummaryMode('by_brand')}
                    >
                      Per Brand (Rincian Platform)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={summaryMode === 'by_platform'}
                      className={`${styles.segmentedTab} ${summaryMode === 'by_platform' ? styles.segmentedTabActive : ''}`}
                      onClick={() => setSummaryMode('by_platform')}
                    >
                      Per Platform (Lintas Brand)
                    </button>
                  </div>
                </div>

                {summaryMode === 'by_brand' ? (
                  <div className={styles.brandList}>
                    {brandBreakdown.map(brand => {
                      const isBrandFocused = selectedBrand === brand.brandId;
                      return (
                        <article
                          key={brand.brandId}
                          className={`${styles.brandCard} ${isBrandFocused ? styles.brandCardSelected : ''}`}
                        >
                          <div className={styles.brandCardTop}>
                            <div className={styles.brandIdentity}>
                              <span className={styles.brandInitial} aria-hidden="true">
                                {getBrandInitials(brand.brandName)}
                              </span>
                              <div className={styles.brandNameCol}>
                                <h3>{brand.brandName}</h3>
                                <span>{brand.accountCount} akun terhubung pada tenant ini</span>
                              </div>
                            </div>
                            <div className={styles.brandTotals}>
                              <div className={styles.brandTotalItem}>
                                <span className={styles.label}>Views</span>
                                <span className={styles.val}>{formatNumber(brand.views)}</span>
                              </div>
                              <div className={styles.brandTotalItem}>
                                <span className={styles.label}>Reach</span>
                                <span className={styles.val}>{formatNumber(brand.reach)}</span>
                              </div>
                              <div className={styles.brandTotalItem}>
                                <span className={styles.label}>Interaksi</span>
                                <span className={styles.val}>{formatNumber(brand.engagement)}</span>
                              </div>
                              <button
                                type="button"
                                className={styles.btnCompact}
                                onClick={() => {
                                  if (isBrandFocused) {
                                    setSelectedBrand('all');
                                    setSelectedPlatform('all');
                                  } else {
                                    setSelectedBrand(brand.brandId);
                                  }
                                }}
                              >
                                {isBrandFocused ? 'Lihat Semua Brand' : 'Fokus Brand Ini'}
                              </button>
                            </div>
                          </div>

                          {brand.platforms.length === 0 ? (
                            <div style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--text-muted)' }}>
                              Belum ada akun media sosial aktif yang cocok dengan nama brand {brand.brandName}.
                            </div>
                          ) : (
                            <div className={styles.platformGrid}>
                              {brand.platforms.map(plat => {
                                const isCellActive = selectedBrand === brand.brandId && selectedPlatform === plat.platform;
                                const isAvailable = plat.insightsStatus === 'available' || plat.insightsStatus === 'ok';
                                return (
                                  <button
                                    key={`${brand.brandId}-${plat.platform}`}
                                    type="button"
                                    className={`${styles.platformCell} ${isCellActive ? styles.platformCellActive : ''}`}
                                    onClick={() => {
                                      if (isCellActive) {
                                        setSelectedBrand('all');
                                        setSelectedPlatform('all');
                                      } else {
                                        setSelectedBrand(brand.brandId);
                                        setSelectedPlatform(plat.platform);
                                      }
                                    }}
                                  >
                                    <div className={styles.platformCellHead}>
                                      <span className={styles.platformName}>
                                        <span className={`${styles.platDot} ${getPlatformDotClass(plat.platform)}`} aria-hidden="true" />
                                        {PLATFORM_LABELS[plat.platform] || plat.platform}
                                      </span>
                                      <span className={`${styles.connPill} ${isAvailable ? styles.connOk : styles.connWarn}`}>
                                        {isAvailable ? 'Aktif' : 'Perlu Tautkan'}
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                      {plat.handles.join(', ')}
                                    </div>
                                    <div className={styles.platformMetricsMini}>
                                      <div className={styles.miniStat}>
                                        <span className={styles.k}>Views Akun</span>
                                        <span className={styles.v}>{formatNumber(plat.views)}</span>
                                      </div>
                                      <div className={styles.miniStat}>
                                        <span className={styles.k}>Interaksi</span>
                                        <span className={styles.v}>{formatNumber(plat.engagement)}</span>
                                      </div>
                                      <div className={styles.miniStat}>
                                        <span className={styles.k}>Post Diukur</span>
                                        <span className={styles.v}>{formatNumber(plat.postCount)}</span>
                                      </div>
                                      <div className={styles.miniStat}>
                                        <span className={styles.k}>Followers</span>
                                        <span className={styles.v}>
                                          {plat.netFollows >= 0 ? `+${formatNumber(plat.netFollows)}` : formatNumber(plat.netFollows)}
                                        </span>
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className={styles.platformSummaryGrid}>
                    {platformSummaryList.length === 0 ? (
                      <div className={styles.statePanel} style={{ gridColumn: '1 / -1', margin: 0 }}>
                        <h3>Belum ada akun platform aktif</h3>
                        <p>Tambahkan akun sosial untuk brand tenant ini melalui menu Settings.</p>
                      </div>
                    ) : (
                      platformSummaryList.map(ps => {
                        const isPlatSelected = selectedPlatform === ps.platform;
                        return (
                          <article key={ps.platform} className={styles.platformSummaryCard}>
                            <div className={styles.platformCellHead}>
                              <span className={styles.platformName} style={{ fontSize: '15px' }}>
                                <span className={`${styles.platDot} ${getPlatformDotClass(ps.platform)}`} aria-hidden="true" />
                                {PLATFORM_LABELS[ps.platform] || ps.platform}
                              </span>
                              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                {ps.accountCount} akun · {ps.postCount} post
                              </span>
                            </div>
                            <div className={styles.platformMetricsMini}>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Total Views</span>
                                <span className={styles.v}>{formatNumber(ps.views)}</span>
                              </div>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Total Reach</span>
                                <span className={styles.v}>{formatNumber(ps.reach)}</span>
                              </div>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Total Interaksi</span>
                                <span className={styles.v}>{formatNumber(ps.engagement)}</span>
                              </div>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Followers Net</span>
                                <span className={styles.v}>
                                  {ps.netFollows >= 0 ? `+${formatNumber(ps.netFollows)}` : formatNumber(ps.netFollows)}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className={styles.btnCompact}
                              style={{ justifyContent: 'center' }}
                              onClick={() => setSelectedPlatform(isPlatSelected ? 'all' : ps.platform)}
                            >
                              {isPlatSelected
                                ? 'Tampilkan Semua Platform'
                                : `Filter Post ${PLATFORM_LABELS[ps.platform] || ps.platform}`}
                            </button>
                          </article>
                        );
                      })
                    )}
                  </div>
                )}
              </section>

              {/* 3. Statistik Tiap Post */}
              <section className={styles.sectionBlock} aria-labelledby="postsHeading">
                <div className={styles.sectionHead}>
                  <div className={styles.sectionTitleWrap}>
                    <h2 id="postsHeading">Statistik Tiap Post</h2>
                    <p>Menampilkan performa konten beserta rincian klik, interaksi, durasi tonton, skor, dan status.</p>
                  </div>
                  <div className={styles.filterField} style={{ minWidth: '210px' }}>
                    <label htmlFor="cfPerfSort">Urutkan Post</label>
                    <select
                      id="cfPerfSort"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                    >
                      <option value="engagement_score">Skor Tertinggi</option>
                      <option value="views">Views Terbanyak</option>
                      <option value="reach">Reach Terbanyak</option>
                      <option value="interactions">Interaksi Terbanyak</option>
                      <option value="post_created_at">Terbaru Dipublish</option>
                    </select>
                  </div>
                </div>

                <div className={styles.tableCard}>
                  <div className={styles.tableToolbar}>
                    <div className={styles.activeScopeNote}>
                      <span>
                        Menampilkan <strong>{postsData.length}</strong> dari <strong>{postsTotal}</strong> post
                        ({periodLabelDays} hari, snapshot {snapshotTag})
                      </span>
                      {activeFiltersList.map(chip => (
                        <span key={chip} className={styles.activeFilterChip}>{chip}</span>
                      ))}
                    </div>
                    {activeFiltersList.length > 0 && (
                      <button
                        type="button"
                        className={styles.btnCompact}
                        onClick={handleResetFilters}
                      >
                        Reset Filter
                      </button>
                    )}
                  </div>

                  {/* Desktop Table */}
                  <div className={styles.tableScroll}>
                    <table className={styles.postsTable}>
                      <thead>
                        <tr>
                          <th scope="col">Post / Konten</th>
                          <th scope="col">Brand</th>
                          <th scope="col">Platform</th>
                          <th scope="col" className="num">Views</th>
                          <th scope="col" className="num">Reach</th>
                          <th scope="col" className="num">Klik</th>
                          <th scope="col" className="num">Interaksi (L/K/S/Sv)</th>
                          <th scope="col" className="num">Avg Watch</th>
                          <th scope="col" className="num">Skor</th>
                          <th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {postsData.length === 0 ? (
                          <tr>
                            <td colSpan={10} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                              {loading
                                ? 'Memuat statistik postingan...'
                                : 'Belum ada data snapshot post yang cocok dengan filter aktif. Klik Ambil Data untuk menarik metrik terbaru.'}
                            </td>
                          </tr>
                        ) : (
                          postsData.map(post => {
                            const statusMeta = getPostStatusMeta(post);
                            const watchText = post.avgWatchSec != null && post.avgWatchSec > 0
                              ? `${post.avgWatchSec.toFixed(1)}d${post.viewPct != null ? ` (${post.viewPct}%)` : ''}`
                              : '-';

                            return (
                              <tr key={post.id}>
                                <td>
                                  <button
                                    type="button"
                                    className={styles.postTitleBtn}
                                    onClick={() => setSelectedPostDetail(post)}
                                  >
                                    {post.title}
                                  </button>
                                  <div className={styles.postSubmeta}>
                                    <span>{formatWibDateTime(post.postCreatedAt)}</span>
                                    {post.ageHours != null && <span>Umur {Math.round(post.ageHours)}j</span>}
                                    {post.permalink && (
                                      <a href={post.permalink} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>
                                        Buka Post
                                      </a>
                                    )}
                                  </div>
                                </td>
                                <td><strong>{post.brandName}</strong></td>
                                <td>
                                  <span className={styles.platformName}>
                                    <span className={`${styles.platDot} ${getPlatformDotClass(post.platform)}`} aria-hidden="true" />
                                    {PLATFORM_LABELS[post.platform] || post.platform}
                                  </span>
                                </td>
                                <td className="num"><strong>{post.views != null ? formatNumber(post.views) : '-'}</strong></td>
                                <td className="num">{post.reach != null ? formatNumber(post.reach) : '-'}</td>
                                <td className="num">{post.clicks != null ? formatNumber(post.clicks) : '-'}</td>
                                <td className="num">
                                  <strong>{formatNumber(post.interactions)}</strong>
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                    {formatNumber(post.likes)} / {formatNumber(post.comments)} / {formatNumber(post.shares)} / {formatNumber(post.saves)}
                                  </div>
                                </td>
                                <td className="num">{watchText}</td>
                                <td className="num">
                                  <span className={styles.scorePill}>{formatNumber(post.engagementScore)}</span>
                                </td>
                                <td>
                                  <span className={`${styles.badgeStatus} ${statusMeta.cls}`}>
                                    {statusMeta.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <div className={styles.mobilePostList}>
                    {postsData.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '13.5px' }}>
                        {loading ? 'Memuat statistik post...' : 'Belum ada data post yang cocok dengan filter ini.'}
                      </div>
                    ) : (
                      postsData.map(post => {
                        const statusMeta = getPostStatusMeta(post);
                        return (
                          <article key={post.id} className={styles.mobilePostCard}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                              <span className={styles.platformName} style={{ fontSize: '12.5px' }}>
                                <span className={`${styles.platDot} ${getPlatformDotClass(post.platform)}`} aria-hidden="true" />
                                {post.brandName} · {PLATFORM_LABELS[post.platform] || post.platform}
                              </span>
                              <span className={`${styles.badgeStatus} ${statusMeta.cls}`}>
                                {statusMeta.label}
                              </span>
                            </div>
                            <button
                              type="button"
                              className={styles.postTitleBtn}
                              onClick={() => setSelectedPostDetail(post)}
                            >
                              {post.title}
                            </button>
                            <div className={styles.postSubmeta}>
                              <span>{formatWibDateTime(post.postCreatedAt)}</span>
                            </div>
                            <div className={styles.mobilePostStats}>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Views</span>
                                <span className={styles.v}>{post.views != null ? formatNumber(post.views) : '-'}</span>
                              </div>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Reach</span>
                                <span className={styles.v}>{post.reach != null ? formatNumber(post.reach) : '-'}</span>
                              </div>
                              <div className={styles.miniStat}>
                                <span className={styles.k}>Skor</span>
                                <span className={styles.v}>{formatNumber(post.engagementScore)}</span>
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>

              {/* 4. Status Akun Terhubung Pada Tenant */}
              {healthData?.accounts?.list && (
                <section className={styles.sectionBlock} aria-labelledby="accountsHeading">
                  <div className={styles.sectionHead}>
                    <div className={styles.sectionTitleWrap}>
                      <h2 id="accountsHeading">Status Akun Terhubung di Tenant Ini</h2>
                      <p>
                        Hanya akun yang terpetakan ke brand milik tenant aktif yang ditarik oleh collector.
                        {healthData.accounts.unmappedCount > 0
                          ? ` Terdapat ${healthData.accounts.unmappedCount} akun aktif tanpa kecocokan nama brand (dilewati).`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className={styles.accountsGrid}>
                    {healthData.accounts.list.map(acc => {
                      const isAvailable = acc.insightsStatus === 'available' || acc.insightsStatus === 'ok';
                      const isMissingPerm = acc.insightsStatus === 'permission_missing' || acc.insightsStatus === 'unavailable';
                      return (
                        <article key={acc.id} className={styles.accountCard}>
                          <div className={styles.accountCardHead}>
                            <div>
                              <div className={styles.accountHandle}>{acc.displayName}</div>
                              <div className={styles.accountSub}>
                                {acc.brandName} · {PLATFORM_LABELS[acc.platform] || acc.platform} ·{' '}
                                {acc.provider === 'meta' ? 'Meta Graph API' : 'Repliz API'}
                              </div>
                            </div>
                            <span className={`${styles.connPill} ${isAvailable ? styles.connOk : (isMissingPerm ? styles.connWarn : styles.connNeutral)}`}>
                              {isAvailable ? 'Insights Aktif' : (isMissingPerm ? 'Perlu Ditautkan' : acc.insightsStatus)}
                            </span>
                          </div>
                          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                            Pemeriksaan terakhir: {formatWibDateTime(acc.insightsCheckedAt)}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      {/* Modal Konfirmasi Ambil Data (Tersaring Brand Tenant) */}
      {collectModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="collectModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCollectModalOpen(false);
          }}
        >
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <div>
                <h2 id="collectModalTitle">Ambil Data Performa</h2>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {selectedBrandName
                    ? `Khusus brand ${selectedBrandName} pada tenant aktif`
                    : `Semua brand milik tenant aktif (${brands.length} brand)`}
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setCollectModalOpen(false)}
                aria-label="Tutup dialog ambil data"
              >
                X
              </button>
            </div>

            <p style={{ margin: '0 0 8px', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
              Daftar akun brand yang akan ditarik pada eksekusi ini (akun milik tenant lain atau akun non-brand dilewati):
            </p>

            {collectTargetAccounts.length === 0 ? (
              <div className={styles.detailBox} style={{ marginBottom: '18px' }}>
                <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>
                  Tidak ada akun aktif yang cocok dengan filter brand saat ini.
                </div>
              </div>
            ) : (
              <ul className={styles.scopeAccountList}>
                {collectTargetAccounts.map(acc => {
                  const isMissing = acc.insightsStatus === 'permission_missing';
                  return (
                    <li key={acc.id} className={styles.scopeAccountItem}>
                      <div>
                        <strong>{acc.displayName}</strong>{' '}
                        <span style={{ color: 'var(--text-muted)' }}>
                          ({acc.brandName} · {PLATFORM_LABELS[acc.platform] || acc.platform})
                        </span>
                      </div>
                      <span className={`${styles.connPill} ${isMissing ? styles.connWarn : styles.connOk}`}>
                        {isMissing ? 'Cek Izin Meta' : 'Akan Ditarik'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setCollectModalOpen(false)}
                disabled={collecting}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={collecting || collectTargetAccounts.length === 0}
                onClick={handleConfirmCollect}
              >
                {collecting ? 'Sedang Menarik Data...' : 'Jalankan Ambil Data Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Jadwal Pagi */}
      {scheduleModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="scheduleModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setScheduleModalOpen(false);
          }}
        >
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <div>
                <h2 id="scheduleModalTitle">Jadwal Pengambilan Data Otomatis</h2>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  Menarik data harian seluruh brand tenant pada dini hari agar tidak membentrok jam operasional.
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setScheduleModalOpen(false)}
                aria-label="Tutup dialog jadwal"
              >
                X
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '18px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={schedActiveDraft}
                  onChange={(e) => setSchedActiveDraft(e.target.checked)}
                  style={{ width: '18px', height: '18px' }}
                />
                Aktifkan pengambilan otomatis harian untuk tenant ini
              </label>

              <div className={styles.filterField}>
                <label htmlFor="cfSchedPreset">Jam Mulai Eksekusi (WIB)</label>
                <select
                  id="cfSchedPreset"
                  value={`${schedHourDraft}:${schedMinuteDraft}`}
                  onChange={(e) => {
                    const [h, m] = e.target.value.split(':').map(v => parseInt(v, 10));
                    setSchedHourDraft(h);
                    setSchedMinuteDraft(m);
                  }}
                >
                  {SCHEDULE_PRESETS.map(p => (
                    <option key={`${p.hour}:${p.minute}`} value={`${p.hour}:${p.minute}`}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.detailBox}>
                <div className={styles.k}>Mekanisme Anti-Lonjakan Multi-Tenant</div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Scheduler mengeksekusi maksimal 1 tenant aktif per siklus tick dengan jeda antar-panggilan API
                  300 ms dan catatan idempoten harian per tenant.
                </div>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setScheduleModalOpen(false)}
                disabled={savingSchedule}
              >
                Tutup
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={savingSchedule}
                onClick={handleSaveSchedule}
              >
                {savingSchedule ? 'Menyimpan...' : 'Simpan Pengaturan Jadwal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Statistik Post */}
      {selectedPostDetail && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="postDetailModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPostDetail(null);
          }}
        >
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <div>
                <h2 id="postDetailModalTitle">{selectedPostDetail.title}</h2>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {selectedPostDetail.brandName} · {PLATFORM_LABELS[selectedPostDetail.platform] || selectedPostDetail.platform} · Dipublish{' '}
                  {formatWibDateTime(selectedPostDetail.postCreatedAt)}
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setSelectedPostDetail(null)}
                aria-label="Tutup detail post"
              >
                X
              </button>
            </div>

            {(() => {
              const statusMeta = getPostStatusMeta(selectedPostDetail);
              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span className={`${styles.badgeStatus} ${statusMeta.cls}`}>{statusMeta.label}</span>
                    <span className={styles.scorePill}>Skor {formatNumber(selectedPostDetail.engagementScore)}</span>
                    <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                      Snapshot: {selectedPostDetail.snapshotTag} ({selectedPostDetail.source})
                    </span>
                  </div>

                  <div className={styles.detailList}>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Views</div>
                      <div className={styles.v}>{selectedPostDetail.views != null ? formatNumber(selectedPostDetail.views) : '-'}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Reach</div>
                      <div className={styles.v}>{selectedPostDetail.reach != null ? formatNumber(selectedPostDetail.reach) : '-'}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Likes</div>
                      <div className={styles.v}>{formatNumber(selectedPostDetail.likes)}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Komentar</div>
                      <div className={styles.v}>{formatNumber(selectedPostDetail.comments)}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Share</div>
                      <div className={styles.v}>{formatNumber(selectedPostDetail.shares)}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Simpan (Save)</div>
                      <div className={styles.v}>{formatNumber(selectedPostDetail.saves)}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Klik Tautan</div>
                      <div className={styles.v}>{selectedPostDetail.clicks != null ? formatNumber(selectedPostDetail.clicks) : '-'}</div>
                    </div>
                    <div className={styles.detailBox}>
                      <div className={styles.k}>Durasi Tonton Rata-rata</div>
                      <div className={styles.v}>
                        {selectedPostDetail.avgWatchSec != null && selectedPostDetail.avgWatchSec > 0
                          ? `${selectedPostDetail.avgWatchSec.toFixed(1)} detik${selectedPostDetail.viewPct != null ? ` (${selectedPostDetail.viewPct}%)` : ''}`
                          : '-'}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}

            <div className={styles.modalFooter}>
              {selectedPostDetail.permalink && (
                <a
                  href={selectedPostDetail.permalink}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.btnPrimary}
                  style={{ textDecoration: 'none' }}
                >
                  Buka Postingan Asli
                </a>
              )}
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setSelectedPostDetail(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
