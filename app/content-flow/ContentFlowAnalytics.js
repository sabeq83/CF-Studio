'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import styles from './ContentFlowAnalytics.module.css';

const PLATFORMS = [
  { key: 'tiktok', label: 'TikTok', color: 'var(--action-primary)' },
  { key: 'facebook', label: 'Facebook', color: 'var(--platform-facebook)' },
  { key: 'instagram', label: 'Instagram', color: 'var(--status-rose)' },
  { key: 'youtube', label: 'YouTube', color: 'var(--platform-youtube)' },
  { key: 'threads', label: 'Threads', color: 'var(--text-secondary)' },
  { key: 'linkedin', label: 'LinkedIn', color: 'var(--status-info)' }
];

const DownloadIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

const FilterIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
  </svg>
);

const RefreshIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

const SearchIcon = ({ className }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
);

const AlertTriangleIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
  </svg>
);

function getTodayWibString() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function getDaysAgoWibString(daysAgo) {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(dt);
}

function downloadCsvFile(filename, headers, rows) {
  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getCoverageBadgeClass(percent) {
  if (percent > 70) return styles.coverageBadgeHigh;
  if (percent > 40) return styles.coverageBadgeMid;
  return styles.coverageBadgeLow;
}

export default function ContentFlowAnalytics({ accountQuery = 'all', onAccountChange }) {
  const [draftFilters, setDraftFilters] = useState({
    range: 'today',
    dateDimension: 'publish',
    dateFrom: getDaysAgoWibString(6),
    dateTo: getTodayWibString(),
    account: accountQuery || 'all',
    platform: 'all',
    product: 'all',
    pipelineStatus: 'all'
  });

  const [activeFilters, setActiveFilters] = useState({
    range: 'today',
    dateDimension: 'publish',
    dateFrom: getDaysAgoWibString(6),
    dateTo: getTodayWibString(),
    account: accountQuery || 'all',
    platform: 'all',
    product: 'all',
    pipelineStatus: 'all'
  });

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [validationError, setValidationError] = useState(null);

  const [productSearch, setProductSearch] = useState('');
  const [productSort, setProductSort] = useState({ col: 'total_posts', asc: false });
  const [modalContext, setModalContext] = useState(null);

  // Sinkronkan ketika query ?account=... pada URL atau tab atas berubah
  useEffect(() => {
    const incoming = accountQuery || 'all';
    setDraftFilters(prev => (prev.account === incoming ? prev : { ...prev, account: incoming, product: 'all' }));
    setActiveFilters(prev => (prev.account === incoming ? prev : { ...prev, account: incoming, product: 'all' }));
  }, [accountQuery]);

  // Tutup modal dengan tombol Escape
  useEffect(() => {
    if (!modalContext) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModalContext(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalContext]);

  const loadReport = useCallback(async (filtersToUse, signal) => {
    try {
      setLoading(true);
      setError(null);

      const queryParams = new URLSearchParams();
      queryParams.set('range', filtersToUse.range);
      queryParams.set('date_dimension', filtersToUse.dateDimension);
      queryParams.set('account', filtersToUse.account || 'all');
      queryParams.set('platform', filtersToUse.platform || 'all');
      queryParams.set('product', filtersToUse.product || 'all');
      queryParams.set('pipeline_status', filtersToUse.pipelineStatus || 'all');

      if (filtersToUse.range === 'custom') {
        queryParams.set('date_from', filtersToUse.dateFrom);
        queryParams.set('date_to', filtersToUse.dateTo);
      }

      const res = await fetch(`/api/content-flow/reporting?${queryParams.toString()}`, { signal });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal memuat data publishing stats.');
      }

      setReport(data);
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('[ContentFlowAnalytics Error]', err);
      setError(err.message || 'Terjadi kesalahan saat menghubungi server reporting.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadReport(activeFilters, controller.signal);
    return () => controller.abort();
  }, [activeFilters, loadReport]);

  const applyFiltersValidated = useCallback((nextFilters) => {
    if (nextFilters.range === 'custom') {
      if (!nextFilters.dateFrom || !nextFilters.dateTo) {
        setValidationError('Untuk Custom Tanggal, isi Dari Tanggal dan Sampai Tanggal.');
        return;
      }
      if (nextFilters.dateFrom > nextFilters.dateTo) {
        setValidationError(`Rentang tanggal tidak valid: Dari Tanggal (${nextFilters.dateFrom}) lebih besar dari Sampai Tanggal (${nextFilters.dateTo}).`);
        return;
      }
    }
    setValidationError(null);
    setActiveFilters({ ...nextFilters });
  }, []);

  const handleApplySubmit = (e) => {
    if (e) e.preventDefault();
    applyFiltersValidated(draftFilters);
  };

  const handleRangeChange = (nextRange) => {
    const next = { ...draftFilters, range: nextRange };
    setDraftFilters(next);
    if (nextRange !== 'custom') {
      applyFiltersValidated(next);
    } else {
      setValidationError(null);
    }
  };

  const handleBrandChange = (nextBrand) => {
    const next = { ...draftFilters, account: nextBrand, product: 'all' };
    setDraftFilters(next);
    if (onAccountChange) {
      onAccountChange(nextBrand);
    }
    applyFiltersValidated(next);
  };

  const handlePlatformChange = (nextPlatform) => {
    const next = { ...draftFilters, platform: nextPlatform };
    setDraftFilters(next);
    applyFiltersValidated(next);
  };

  const handleDimensionChange = (nextDim) => {
    const next = { ...draftFilters, dateDimension: nextDim };
    setDraftFilters(next);
    applyFiltersValidated(next);
  };

  const handleProductChange = (nextProd) => {
    const next = { ...draftFilters, product: nextProd };
    setDraftFilters(next);
    applyFiltersValidated(next);
  };

  const exportCSV = useCallback((mode = 'daily') => {
    if (!report) return;
    const suffix = `${activeFilters.account || 'all'}_${activeFilters.range}`;

    if (mode === 'daily' && Array.isArray(report.daily_matrix)) {
      downloadCsvFile(
        `publishing_stats_daily_${suffix}.csv`,
        ['Tanggal_WIB', 'Total_Post', 'Video_Unik', 'TikTok', 'Facebook', 'Instagram', 'YouTube', 'Threads', 'LinkedIn'],
        report.daily_matrix.map(r => [
          r.date, r.total_posts, r.unique_videos, r.tiktok, r.facebook, r.instagram, r.youtube, r.threads, r.linkedin
        ])
      );
      return;
    }

    if (mode === 'brands' && Array.isArray(report.brands)) {
      downloadCsvFile(
        `publishing_stats_brands_${suffix}.csv`,
        ['Brand', 'Total_Post', 'Video_Unik', 'TikTok', 'Facebook', 'Instagram', 'YouTube', 'Threads', 'LinkedIn', 'Total_Aset', 'Coverage_Persen'],
        report.brands.map(b => [
          `"${(b.brand || '').replace(/"/g, '""')}"`,
          b.total_posts, b.unique_published_videos,
          b.tiktok, b.facebook, b.instagram, b.youtube, b.threads, b.linkedin,
          b.total_assets, b.coverage_percent
        ])
      );
      return;
    }

    if (mode === 'products' && Array.isArray(report.products)) {
      downloadCsvFile(
        `publishing_stats_products_${suffix}.csv`,
        ['Nama_Produk', 'Brand', 'Total_Post', 'TikTok', 'Facebook', 'Instagram', 'YouTube', 'Threads', 'LinkedIn', 'Total_Aset', 'Coverage_Persen'],
        report.products.map(p => [
          `"${(p.name || '').replace(/"/g, '""')}"`,
          `"@${(p.brand || '').replace(/"/g, '""')}"`,
          p.total_posts,
          p.tiktok, p.facebook, p.instagram, p.youtube, p.threads, p.linkedin,
          p.total_assets, p.coverage_percent
        ])
      );
    }
  }, [report, activeFilters]);

  const processedProducts = useMemo(() => {
    if (!report || !Array.isArray(report.products)) return [];
    const q = productSearch.toLowerCase().trim();
    const list = q
      ? report.products.filter(p =>
          (p.name && p.name.toLowerCase().includes(q)) ||
          (p.brand && p.brand.toLowerCase().includes(q))
        )
      : [...report.products];

    list.sort((a, b) => {
      const key = productSort.col;
      const valA = a[key] ?? 0;
      const valB = b[key] ?? 0;
      if (typeof valA === 'string') {
        return productSort.asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return productSort.asc ? valA - valB : valB - valA;
    });
    return list;
  }, [report, productSearch, productSort]);

  const handleSort = (colKey) => {
    setProductSort(prev => (prev.col === colKey ? { col: colKey, asc: !prev.asc } : { col: colKey, asc: false }));
  };

  const openPostsModal = ({ title, date = null, platform = 'all', brand = 'all', product = null }) => {
    const allPosts = report?.published_posts || [];
    const filtered = allPosts.filter(p => {
      if (date && p.published_date_wib !== date) return false;
      if (platform !== 'all' && p.platform !== platform) return false;
      if (brand !== 'all' && p.brand !== brand) return false;
      if (product && p.product_name !== product) return false;
      return true;
    });
    setModalContext({ title, posts: filtered });
  };

  const accountsList = report?.available_accounts || [];
  const connected = report?.connected_platforms || {};
  const isSpecificBrand = (activeFilters.account || 'all') !== 'all';

  return (
    <div className={styles.root}>
      {/* Section Header */}
      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.title}>ContentFlow Hub — Publishing Stats</h2>
          <p className={styles.subtitle}>
            Pantau total postingan ter-publish per tanggal WIB, per brand, dan per platform.
          </p>
        </div>
      </div>

      {/* Synchronized Brand Quick-Switch Pills */}
      <nav className={styles.brandBar} aria-label="Pilih Brand">
        <button
          type="button"
          className={`${styles.brandPill} ${(draftFilters.account || 'all') === 'all' ? styles.brandPillActive : ''}`}
          onClick={() => handleBrandChange('all')}
        >
          Semua Brand
        </button>
        {accountsList.map((acc) => (
          <button
            key={acc}
            type="button"
            className={`${styles.brandPill} ${(draftFilters.account || '').toLowerCase() === acc.toLowerCase() ? styles.brandPillActive : ''}`}
            onClick={() => handleBrandChange(acc)}
          >
            @{acc}
          </button>
        ))}
      </nav>

      {/* Filter Card: Dropdown Rentang Waktu + Calendar + Brand + Platform + Dimensi */}
      <form onSubmit={handleApplySubmit} aria-label="Filter Publishing Stats" className={styles.filterCard}>
        <div className={styles.filterTopRow}>
          <h3 className={styles.filterTitle}>
            <FilterIcon style={{ width: 16, height: 16, color: 'var(--action-primary)' }} />
            <span>Filter Publishing Stats</span>
          </h3>
          <div className={styles.filterActions}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => exportCSV('daily')}
              disabled={loading || !report}
            >
              <DownloadIcon style={{ width: 14, height: 14 }} />
              <span>Export CSV Harian</span>
            </button>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => exportCSV('brands')}
              disabled={loading || !report}
            >
              <DownloadIcon style={{ width: 14, height: 14 }} />
              <span>Export CSV Brand</span>
            </button>
            <button
              type="submit"
              className={styles.btnPrimary}
              disabled={loading}
            >
              <RefreshIcon style={{ width: 14, height: 14 }} />
              <span>Terapkan Filter</span>
            </button>
          </div>
        </div>

        <div className={styles.filterGrid}>
          <div>
            <label className={styles.fieldLabel} htmlFor="cf-filter-range">Rentang Waktu</label>
            <select
              id="cf-filter-range"
              className={styles.fieldControl}
              value={draftFilters.range}
              onChange={(e) => handleRangeChange(e.target.value)}
            >
              <option value="today">Hari Ini (WIB)</option>
              <option value="yesterday">Kemarin (WIB)</option>
              <option value="7d">7 Hari Terakhir</option>
              <option value="30d">30 Hari Terakhir</option>
              <option value="this_month">Bulan Ini</option>
              <option value="last_month">Bulan Lalu</option>
              <option value="all">Semua Waktu</option>
              <option value="custom">Custom Tanggal (Pilih Kalender)</option>
            </select>
          </div>

          {draftFilters.range === 'custom' && (
            <>
              <div>
                <label className={styles.fieldLabel} htmlFor="cf-filter-date-from">Dari Tanggal (WIB)</label>
                <input
                  id="cf-filter-date-from"
                  type="date"
                  className={styles.fieldControl}
                  value={draftFilters.dateFrom}
                  onChange={(e) => setDraftFilters(prev => ({ ...prev, dateFrom: e.target.value }))}
                />
              </div>
              <div>
                <label className={styles.fieldLabel} htmlFor="cf-filter-date-to">Sampai Tanggal (WIB)</label>
                <input
                  id="cf-filter-date-to"
                  type="date"
                  className={styles.fieldControl}
                  value={draftFilters.dateTo}
                  onChange={(e) => setDraftFilters(prev => ({ ...prev, dateTo: e.target.value }))}
                />
              </div>
            </>
          )}

          <div>
            <label className={styles.fieldLabel} htmlFor="cf-filter-brand">Brand</label>
            <select
              id="cf-filter-brand"
              className={styles.fieldControl}
              value={draftFilters.account}
              onChange={(e) => handleBrandChange(e.target.value)}
            >
              <option value="all">Semua Brand</option>
              {accountsList.map(acc => (
                <option key={acc} value={acc}>@{acc}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={styles.fieldLabel} htmlFor="cf-filter-platform">Platform</label>
            <select
              id="cf-filter-platform"
              className={styles.fieldControl}
              value={draftFilters.platform}
              onChange={(e) => handlePlatformChange(e.target.value)}
            >
              <option value="all">Semua Platform (6 Kanal)</option>
              {PLATFORMS.map(pl => (
                <option key={pl.key} value={pl.key}>{pl.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={styles.fieldLabel} htmlFor="cf-filter-dimension">Berdasarkan Tanggal</label>
            <select
              id="cf-filter-dimension"
              className={styles.fieldControl}
              value={draftFilters.dateDimension}
              onChange={(e) => handleDimensionChange(e.target.value)}
            >
              <option value="publish">Tanggal Publish (Default · WIB)</option>
              <option value="production">Tanggal Produksi (Created)</option>
            </select>
          </div>

          <div>
            <label className={styles.fieldLabel} htmlFor="cf-filter-product">Pilih Produk</label>
            <select
              id="cf-filter-product"
              className={styles.fieldControl}
              value={draftFilters.product}
              onChange={(e) => handleProductChange(e.target.value)}
            >
              <option value="all">Semua Produk</option>
              {(report?.available_products || []).map(prod => (
                <option key={prod} value={prod}>{prod}</option>
              ))}
            </select>
          </div>
        </div>
      </form>

      {/* Validation or Fetch Error Banner */}
      {(validationError || error) && (
        <div className={styles.alertDanger} role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangleIcon style={{ width: 18, height: 18, flexShrink: 0 }} />
            <span>{validationError || error}</span>
          </div>
          {error && (
            <button type="button" className={styles.btnSecondary} onClick={() => applyFiltersValidated(draftFilters)}>
              Coba Lagi
            </button>
          )}
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {loading && !report && (
        <div className={styles.heroStats}>
          {[1, 2, 3].map(i => <div key={i} className={styles.skeletonCard} />)}
        </div>
      )}

      {/* Main Stats View */}
      {report && (
        <>
          {/* 3 Hero KPI Cards (tanpa blok deskripsi panjang) */}
          <section className={styles.heroStats} aria-label="Ringkasan Total Publish">
            <div className={styles.heroStatCard}>
              <div className={styles.heroStatLabel}>Total Post Published</div>
              <div className={styles.heroStatVal}>{report.summary.total_posts_published ?? 0}</div>
              <div className={styles.heroStatSub}>Akumulasi lintas platform</div>
            </div>
            <div className={styles.heroStatCard}>
              <div className={styles.heroStatLabel}>Video Unik Tayang</div>
              <div className={styles.heroStatVal}>{report.summary.unique_published_videos ?? 0}</div>
              <div className={styles.heroStatSub}>Aset video berbeda</div>
            </div>
            <div className={styles.heroStatCard}>
              <div className={styles.heroStatLabel}>Platform Aktif Terisi</div>
              <div className={styles.heroStatVal}>{report.summary.active_platforms_count ?? 0} / 6</div>
              <div className={styles.heroStatSub}>Kanal yang punya post</div>
            </div>
          </section>

          {/* 6 Platform Cards */}
          <section className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>Total Post Published per Platform</h3>
              <span className={styles.sectionSub}>Klik kartu platform untuk memfilter fokus kanal</span>
            </div>
            <div className={styles.platformGrid}>
              {PLATFORMS.map(pl => {
                const count = report.platforms?.[pl.key] ?? 0;
                const isSelected = activeFilters.platform === pl.key;
                const isConn = Boolean(connected[pl.key]);
                const statusText = isSpecificBrand
                  ? (isConn ? (count > 0 ? 'Akun terhubung' : 'Terhubung · 0 post') : 'Belum ada akun')
                  : (count > 0 ? 'Ada publikasi' : '0 post pada filter ini');
                return (
                  <button
                    key={pl.key}
                    type="button"
                    className={`${styles.platCard} ${isSelected ? styles.platCardSelected : ''}`}
                    onClick={() => handlePlatformChange(isSelected ? 'all' : pl.key)}
                  >
                    <span className={styles.platName}>
                      <span className={styles.platDot} style={{ background: pl.color }} />
                      <span>{pl.label}</span>
                    </span>
                    <span className={styles.platCount}>{count}</span>
                    <span className={isConn && count > 0 ? styles.platFootConnected : styles.platFootUnlinked}>
                      {statusText}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Matriks Publish Harian (Tanggal WIB x Platform) */}
          <section className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div>
                <h3 className={styles.sectionTitle}>Matriks Publish Harian (Tanggal WIB &times; Platform)</h3>
                <span className={styles.sectionSub}>
                  Klik angka pada sel atau tombol Lihat Post untuk detail konten yang publish
                </span>
              </div>
              <span className={styles.sectionSub}>
                {(report.daily_matrix || []).length} hari tercatat
              </span>
            </div>

            {(!report.daily_matrix || report.daily_matrix.length === 0) ? (
              <div className={styles.emptyBox}>
                <p className={styles.emptyTitle}>Belum ada post yang ter-publish pada filter ini</p>
                <p className={styles.emptyDesc}>
                  Coba pilih rentang waktu lain (mis. 7 Hari Terakhir) atau pilih Semua Brand.
                </p>
                <button type="button" className={styles.btnSecondary} onClick={() => handleRangeChange('7d')}>
                  Lihat 7 Hari Terakhir
                </button>
              </div>
            ) : (
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Tanggal (WIB)</th>
                      <th scope="col" className={styles.num}>Total Post</th>
                      {PLATFORMS.map(pl => (
                        <th key={pl.key} scope="col" className={styles.num}>{pl.label}</th>
                      ))}
                      <th scope="col" style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.daily_matrix.map(row => (
                      <tr key={row.date}>
                        <td><strong>{row.date}</strong></td>
                        <td className={styles.num}><strong>{row.total_posts}</strong></td>
                        {PLATFORMS.map(pl => {
                          const cnt = row[pl.key] ?? 0;
                          return (
                            <td key={pl.key} className={styles.num}>
                              {cnt > 0 ? (
                                <button
                                  type="button"
                                  className={styles.cellBtn}
                                  onClick={() => openPostsModal({
                                    title: `Post Published · ${row.date} · ${pl.label}`,
                                    date: row.date === 'Tanpa Tanggal' ? null : row.date,
                                    platform: pl.key
                                  })}
                                >
                                  {cnt}
                                </button>
                              ) : (
                                <span className={styles.cellZero}>0</span>
                              )}
                            </td>
                          );
                        })}
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            style={{ padding: '4px 10px', minHeight: '32px', fontSize: '12px' }}
                            onClick={() => openPostsModal({
                              title: `Semua Post Published · ${row.date}`,
                              date: row.date === 'Tanpa Tanggal' ? null : row.date
                            })}
                          >
                            Lihat {row.total_posts} Post
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 1-Column Vertical Stack: Ringkasan per Brand & Ringkasan per Produk */}
          <div className={styles.verticalStack}>
            {/* Ringkasan per Brand */}
            <section className={styles.sectionCard}>
              <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>Ringkasan per Brand</h3>
                <span className={styles.sectionSub}>{(report.brands || []).length} brand dalam scope</span>
              </div>
              {(!report.brands || report.brands.length === 0) ? (
                <div className={styles.emptyBox}>
                  <p className={styles.emptyDesc} style={{ margin: 0 }}>Tidak ada data brand pada filter ini.</p>
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">Brand</th>
                        <th scope="col" className={styles.num}>Total Post</th>
                        <th scope="col" className={styles.num}>Video Unik</th>
                        {PLATFORMS.map(pl => (
                          <th key={pl.key} scope="col" className={styles.num}>{pl.label}</th>
                        ))}
                        <th scope="col" className={styles.num}>Total Aset</th>
                        <th scope="col" className={styles.num}>Coverage %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.brands.map(b => (
                        <tr key={b.brand}>
                          <td>
                            <button
                              type="button"
                              className={styles.brandChip}
                              style={{ cursor: 'pointer' }}
                              onClick={() => handleBrandChange(b.brand)}
                            >
                              @{b.brand}
                            </button>
                          </td>
                          <td className={styles.num}><strong>{b.total_posts ?? 0}</strong></td>
                          <td className={styles.num}>{b.unique_published_videos ?? b.published_any_assets}</td>
                          <td className={styles.num}>{b.tiktok}</td>
                          <td className={styles.num}>{b.facebook}</td>
                          <td className={styles.num}>{b.instagram}</td>
                          <td className={styles.num}>{b.youtube}</td>
                          <td className={styles.num}>{b.threads ?? 0}</td>
                          <td className={styles.num}>{b.linkedin ?? 0}</td>
                          <td className={styles.num}>{b.total_assets}</td>
                          <td className={styles.num}>
                            <span className={getCoverageBadgeClass(b.coverage_percent)}>
                              {b.coverage_percent}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Ringkasan per Produk */}
            <section className={styles.sectionCard}>
              <div className={styles.sectionHead}>
                <div>
                  <h3 className={styles.sectionTitle}>Ringkasan per Produk</h3>
                  <span className={styles.sectionSub}>Menampilkan {processedProducts.length} produk</span>
                </div>
                <div className={styles.searchWrap}>
                  <SearchIcon className={styles.searchIcon} />
                  <input
                    type="text"
                    className={styles.searchInput}
                    placeholder="Cari nama produk / brand..."
                    aria-label="Cari produk"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                  />
                </div>
              </div>

              {processedProducts.length === 0 ? (
                <div className={styles.emptyBox}>
                  <p className={styles.emptyDesc} style={{ margin: 0 }}>Tidak ada data produk pada filter ini.</p>
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col" onClick={() => handleSort('name')} style={{ cursor: 'pointer' }}>
                          Nama Produk {productSort.col === 'name' ? (productSort.asc ? '▲' : '▼') : '⇕'}
                        </th>
                        <th scope="col" onClick={() => handleSort('brand')} style={{ cursor: 'pointer' }}>
                          Brand {productSort.col === 'brand' ? (productSort.asc ? '▲' : '▼') : '⇕'}
                        </th>
                        <th scope="col" className={styles.num} onClick={() => handleSort('total_posts')} style={{ cursor: 'pointer' }}>
                          Total Post {productSort.col === 'total_posts' ? (productSort.asc ? '▲' : '▼') : '⇕'}
                        </th>
                        <th scope="col" className={styles.num} onClick={() => handleSort('total_assets')} style={{ cursor: 'pointer' }}>
                          Total Aset {productSort.col === 'total_assets' ? (productSort.asc ? '▲' : '▼') : '⇕'}
                        </th>
                        <th scope="col" className={styles.num}>TikTok</th>
                        <th scope="col" className={styles.num}>Facebook</th>
                        <th scope="col" className={styles.num}>Instagram</th>
                        <th scope="col" className={styles.num}>YouTube</th>
                        <th scope="col" className={styles.num}>Threads</th>
                        <th scope="col" className={styles.num}>LinkedIn</th>
                        <th scope="col" className={styles.num} onClick={() => handleSort('coverage_percent')} style={{ cursor: 'pointer' }}>
                          Coverage % {productSort.col === 'coverage_percent' ? (productSort.asc ? '▲' : '▼') : '⇕'}
                        </th>
                        <th scope="col" style={{ textAlign: 'right' }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {processedProducts.map(p => (
                        <tr key={`${p.brand}_${p.name}`}>
                          <td><strong>{p.name}</strong></td>
                          <td><span className={styles.brandChip}>@{p.brand}</span></td>
                          <td className={styles.num}><strong>{p.total_posts ?? 0}</strong></td>
                          <td className={styles.num}>{p.total_assets}</td>
                          <td className={styles.num}>{p.tiktok}</td>
                          <td className={styles.num}>{p.facebook}</td>
                          <td className={styles.num}>{p.instagram}</td>
                          <td className={styles.num}>{p.youtube}</td>
                          <td className={styles.num}>{p.threads ?? 0}</td>
                          <td className={styles.num}>{p.linkedin ?? 0}</td>
                          <td className={styles.num}>
                            <span className={getCoverageBadgeClass(p.coverage_percent)}>
                              {p.coverage_percent}%
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              style={{ padding: '4px 10px', minHeight: '32px', fontSize: '12px' }}
                              onClick={() => openPostsModal({
                                title: `Post Published · ${p.name}`,
                                brand: p.brand,
                                product: p.name
                              })}
                            >
                              Detail Post
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* Modal Daftar Post Ter-publish */}
      {modalContext && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cf-analytics-modal-title"
          onClick={() => setModalContext(null)}
        >
          <div className={styles.modalPanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHead}>
              <div>
                <h3 id="cf-analytics-modal-title" style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {modalContext.title}
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {modalContext.posts.length} publikasi ditemukan
                </span>
              </div>
              <button type="button" className={styles.btnSecondary} onClick={() => setModalContext(null)}>
                Tutup
              </button>
            </div>
            <div className={styles.modalBody}>
              {modalContext.posts.length === 0 ? (
                <div className={styles.emptyBox}>
                  <p className={styles.emptyDesc} style={{ margin: 0 }}>
                    Tidak ada detail post published untuk kombinasi ini.
                  </p>
                </div>
              ) : (
                modalContext.posts.map(item => (
                  <div key={`${item.id}_${item.platform}`} className={styles.postRow}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                        <code style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--action-primary)', fontWeight: 700 }}>
                          {item.video_id}
                        </code>
                        <span className={styles.brandChip}>@{item.brand}</span>
                        <span className={styles.badgePublished}>{String(item.platform || '').toUpperCase()} &bull; Published</span>
                        <span className={styles.badgeSource}>{item.source}</span>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Produk: {item.product_name} &bull; Tayang: {item.published_date_wib || '-'} {item.published_time_wib || ''}
                      </div>
                    </div>
                    {item.permalink && (
                      <a
                        href={item.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.btnSecondary}
                        style={{ textDecoration: 'none' }}
                      >
                        Buka Link
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
