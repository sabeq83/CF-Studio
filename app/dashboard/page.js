'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Sidebar from '../components/Sidebar';
import { getWibDateString } from '@/lib/date-wib';

function formatPct(num) {
  return String(Number(num || 0).toFixed(1)).replace('.', ',') + '%';
}

function formatNumberId(num) {
  return Number(num || 0).toLocaleString('id-ID');
}

function getTagClass(item) {
  if (item.state === 'failed') return 'ps-tag ps-tag-danger';
  if (item.isStuck) return 'ps-tag ps-tag-info';
  return 'ps-tag ps-tag-warning';
}

export default function DashboardPage() {
  const todayWib = useMemo(() => getWibDateString(new Date()), []);
  const [range, setRange] = useState('14d');
  const [dateFrom, setDateFrom] = useState(todayWib);
  const [dateTo, setDateTo] = useState(todayWib);
  const [brand, setBrand] = useState('all');
  const [engine, setEngine] = useState('all');

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [chartMode, setChartMode] = useState('status'); // 'status' | 'engine'
  const [matrixTab, setMatrixTab] = useState('brand'); // 'brand' | 'engine'
  const [selectedDayIdx, setSelectedDayIdx] = useState(-1);
  const [inspectedItem, setInspectedItem] = useState(null);

  const buildQueryParams = useCallback(() => {
    const qs = new URLSearchParams();
    qs.set('range', range);
    qs.set('brand', brand);
    qs.set('engine', engine);
    if (range === 'custom') {
      qs.set('date_from', dateFrom);
      qs.set('date_to', dateTo);
    }
    return qs;
  }, [range, brand, engine, dateFrom, dateTo]);

  const fetchStats = useCallback(async (signal) => {
    try {
      setLoading(true);
      setError('');
      const qs = buildQueryParams();
      const res = await fetch(`/api/v2/dashboard/production-stats?${qs.toString()}`, {
        signal,
        cache: 'no-store'
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal memuat data statistik produksi.');
      }
      setReport(data);
      setSelectedDayIdx(Array.isArray(data.dailyTrend) && data.dailyTrend.length > 0 ? data.dailyTrend.length - 1 : -1);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Terjadi kesalahan saat menghubungi server.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    const controller = new AbortController();
    fetchStats(controller.signal);
    return () => controller.abort();
  }, [fetchStats]);

  useEffect(() => {
    if (!inspectedItem) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setInspectedItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedItem]);

  const handleExportCsv = () => {
    const qs = buildQueryParams();
    qs.set('format', 'csv');
    window.location.href = `/api/v2/dashboard/production-stats?${qs.toString()}`;
  };

  const handleResetFilters = () => {
    setRange('14d');
    setBrand('all');
    setEngine('all');
  };

  const kpis = report?.kpis || {
    total: 0,
    completed: 0,
    active: 0,
    review: 0,
    failed: 0,
    stuck: 0,
    successRatePct: 0,
    avgDurationLabel: '-',
    contentFlowSynced: 0,
    syncRatePct: 0,
    publishedOrScheduled: 0
  };

  const dailyTrend = report?.dailyTrend || [];
  const maxDayTotal = Math.max(
    1,
    ...dailyTrend.map(d => (chartMode === 'status'
      ? d.completed + d.active + d.failed
      : d.pillar + d.multiplier + d.autopipeline + d.recipe + d.re))
  );
  const activeDay = selectedDayIdx >= 0 && dailyTrend[selectedDayIdx] ? dailyTrend[selectedDayIdx] : null;
  const isEmptyData = !loading && !error && report && kpis.total === 0 && (report.attentionItems || []).length === 0;

  return (
    <div className="layout-with-sidebar">
      <Sidebar />

      <main className="main-content page-content-responsive" style={{ background: 'var(--canvas)', minHeight: '100vh', color: 'var(--text-primary)' }}>
        <div className="ps-container">
          <header className="ps-header">
            <div>
              <h1 className="ps-title">Statistik Produksi Konten</h1>
              <p className="ps-subtitle">
                Pantau hasil produksi harian (WIB), tingkat keberhasilan per engine, dan item gagal atau tertahan yang perlu tindakan.
              </p>
            </div>
            <div className="ps-header-actions">
              <button type="button" className="btn btn-secondary ps-btn" onClick={() => fetchStats()} disabled={loading}>
                {loading ? 'Memuat...' : 'Muat Ulang Data'}
              </button>
              <button type="button" className="btn btn-primary ps-btn" onClick={handleExportCsv} disabled={loading || !report}>
                Export CSV (WIB)
              </button>
            </div>
          </header>

          {/* Filter Bar */}
          <form className="ps-filter-bar" onSubmit={(e) => e.preventDefault()} aria-label="Filter statistik produksi">
            <div className="ps-field">
              <label className="ps-label" htmlFor="ps-range">Rentang Waktu (WIB)</label>
              <select id="ps-range" className="ps-control" value={range} onChange={(e) => setRange(e.target.value)}>
                <option value="today">Hari Ini (00:00 - sekarang WIB)</option>
                <option value="7d">7 Hari Terakhir</option>
                <option value="14d">14 Hari Terakhir</option>
                <option value="30d">30 Hari Terakhir</option>
                <option value="this_month">Bulan Ini</option>
                <option value="last_month">Bulan Lalu</option>
                <option value="custom">Pilih Tanggal Custom</option>
              </select>
            </div>

            {range === 'custom' && (
              <>
                <div className="ps-field">
                  <label className="ps-label" htmlFor="ps-date-from">Dari Tanggal (WIB)</label>
                  <input id="ps-date-from" type="date" className="ps-control" value={dateFrom} max={dateTo} onChange={(e) => setDateFrom(e.target.value)} />
                </div>
                <div className="ps-field">
                  <label className="ps-label" htmlFor="ps-date-to">Sampai Tanggal (WIB)</label>
                  <input id="ps-date-to" type="date" className="ps-control" value={dateTo} min={dateFrom} max={todayWib} onChange={(e) => setDateTo(e.target.value)} />
                </div>
              </>
            )}

            <div className="ps-field">
              <label className="ps-label" htmlFor="ps-brand">Brand Profile</label>
              <select id="ps-brand" className="ps-control" value={brand} onChange={(e) => setBrand(e.target.value)}>
                <option value="all">Semua Brand</option>
                {(report?.brandOptions || []).map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>

            <div className="ps-field">
              <label className="ps-label" htmlFor="ps-engine">Jalur Produksi (Engine)</label>
              <select id="ps-engine" className="ps-control" value={engine} onChange={(e) => setEngine(e.target.value)}>
                <option value="all">Semua Engine</option>
                <option value="pillar">Pillar</option>
                <option value="multiplier">Multiplier</option>
                <option value="autopipeline">Auto Pipeline</option>
                <option value="recipe">Recipe Labs</option>
                <option value="re">RE Campaign</option>
              </select>
            </div>

            <div className="ps-tz-meta">
              <span>Periode Aktif</span>
              <strong className="ps-mono">
                {report?.filters ? `${report.filters.dateFrom} s/d ${report.filters.dateTo} WIB` : 'Asia/Jakarta (WIB)'}
              </strong>
            </div>
          </form>

          {/* Loading State */}
          {loading && !report && (
            <div className="ps-state-panel" aria-busy="true">
              <h2>Memuat Statistik Produksi (WIB)...</h2>
              <p>Mengambil agregasi item Pillar, Multiplier, Auto Pipeline, Recipe Labs, dan RE Campaign dari PostgreSQL.</p>
            </div>
          )}

          {/* Error State */}
          {!loading && error && (
            <div className="ps-state-panel ps-state-error">
              <h2 style={{ color: 'var(--status-danger)' }}>Gagal Memuat Data Statistik Produksi</h2>
              <p>{error}</p>
              <button type="button" className="btn btn-primary ps-btn" onClick={() => fetchStats()}>
                Coba Muat Ulang
              </button>
            </div>
          )}

          {/* Empty State */}
          {isEmptyData && (
            <div className="ps-state-panel">
              <h2>Belum Ada Aktivitas Produksi pada Filter Ini</h2>
              <p>Tidak ada kampanye atau tugas produksi yang tercatat pada kombinasi rentang tanggal, brand, dan engine yang dipilih.</p>
              <button type="button" className="btn btn-primary ps-btn" onClick={handleResetFilters}>
                Reset Filter ke 14 Hari Terakhir
              </button>
            </div>
          )}

          {/* Main Dashboard Data */}
          {!error && report && !isEmptyData && (
            <>
              {/* 1. KPI Cards */}
              <section className="ps-kpi-grid" aria-label="Ringkasan KPI produksi">
                <article className="ps-kpi-card is-primary">
                  <span className="ps-kpi-label">Selesai &amp; Tingkat Keberhasilan</span>
                  <div className="ps-kpi-value is-success ps-tabular">
                    {formatNumberId(kpis.completed)} / {formatNumberId(kpis.total)} ({formatPct(kpis.successRatePct)})
                  </div>
                  <div className="ps-kpi-foot">Periode {report.filters.dateFrom} s/d {report.filters.dateTo} WIB</div>
                </article>

                <article className="ps-kpi-card">
                  <span className="ps-kpi-label">Total Produksi Dimulai</span>
                  <div className="ps-kpi-value ps-tabular">{formatNumberId(kpis.total)}</div>
                  <div className="ps-kpi-foot">Item &amp; task aktif non-cancelled</div>
                </article>

                <article className="ps-kpi-card">
                  <span className="ps-kpi-label">Proses &amp; Menunggu Review</span>
                  <div className="ps-kpi-value is-info ps-tabular">{formatNumberId(kpis.active + kpis.review)}</div>
                  <div className="ps-kpi-foot">{formatNumberId(kpis.active)} proses, {formatNumberId(kpis.review)} review</div>
                </article>

                <article className={`ps-kpi-card ${(kpis.failed + kpis.stuck) > 0 ? 'is-alert' : ''}`}>
                  <span className="ps-kpi-label">Gagal &amp; Macet (&ge; 60 menit)</span>
                  <div className="ps-kpi-value is-danger ps-tabular">{formatNumberId(kpis.failed + kpis.stuck)}</div>
                  <div className="ps-kpi-foot">{formatNumberId(kpis.failed)} gagal, {formatNumberId(kpis.stuck)} macet &ge; 60m</div>
                </article>

                <article className="ps-kpi-card">
                  <span className="ps-kpi-label">Durasi Rata-rata &amp; Sync</span>
                  <div className="ps-kpi-value ps-tabular">{kpis.avgDurationLabel}</div>
                  <div className="ps-kpi-foot">
                    {formatPct(kpis.syncRatePct)} masuk ContentFlow ({formatNumberId(kpis.publishedOrScheduled)} tayang/jadwal)
                  </div>
                </article>
              </section>

              {/* 2. Daily Trend + Bottlenecks */}
              <section className="ps-split-grid" aria-label="Tren harian dan diagnosa kendala">
                <div className="ps-panel">
                  <div className="ps-panel-head">
                    <div>
                      <h2 className="ps-panel-title">Volume Produksi Harian (WIB): Selesai, Proses, dan Gagal</h2>
                      <p className="ps-panel-sub">Klik salah satu batang tanggal untuk melihat rincian produksi pada hari tersebut (00:00 - 23:59 WIB).</p>
                    </div>
                    <div className="ps-segmented" role="group" aria-label="Mode tampilan grafik">
                      <button type="button" className="ps-seg-btn" aria-pressed={chartMode === 'status'} onClick={() => setChartMode('status')}>
                        Per Status
                      </button>
                      <button type="button" className="ps-seg-btn" aria-pressed={chartMode === 'engine'} onClick={() => setChartMode('engine')}>
                        Per Engine
                      </button>
                    </div>
                  </div>

                  <div className="ps-legend">
                    {chartMode === 'status' ? (
                      <>
                        <span className="ps-legend-item"><span className="ps-swatch seg-success" />Selesai</span>
                        <span className="ps-legend-item"><span className="ps-swatch seg-info" />Proses / Review</span>
                        <span className="ps-legend-item"><span className="ps-swatch seg-danger" />Gagal</span>
                      </>
                    ) : (
                      <>
                        <span className="ps-legend-item"><span className="ps-swatch seg-success" />Pillar</span>
                        <span className="ps-legend-item"><span className="ps-swatch seg-info" />Multiplier</span>
                        <span className="ps-legend-item"><span className="ps-swatch seg-teal" />Auto Pipeline</span>
                        <span className="ps-legend-item"><span className="ps-swatch seg-neutral" />Recipe Labs</span>
                        <span className="ps-legend-item"><span className="ps-swatch seg-warning" />RE Campaign</span>
                      </>
                    )}
                  </div>

                  <div className="ps-chart-scroll">
                    <div className="ps-chart-bars" style={{ gridTemplateColumns: `repeat(${Math.max(1, dailyTrend.length)}, minmax(28px, 1fr))` }}>
                      {dailyTrend.map((d, idx) => {
                        const dayTotal = chartMode === 'status'
                          ? d.completed + d.active + d.failed
                          : d.pillar + d.multiplier + d.autopipeline + d.recipe + d.re;
                        const h = (val) => val > 0 ? Math.max(4, Math.round((val / maxDayTotal) * 145)) : 0;

                        return (
                          <div className="ps-chart-col" key={d.dayWib}>
                            <button
                              type="button"
                              className="ps-chart-bar-btn"
                              aria-pressed={idx === selectedDayIdx}
                              aria-label={`Tanggal ${d.dayWib} WIB, total ${dayTotal} item`}
                              onClick={() => setSelectedDayIdx(idx)}
                            >
                              {chartMode === 'status' ? (
                                <>
                                  {d.failed > 0 && <div className="ps-bar-seg seg-danger" style={{ height: `${h(d.failed)}px` }} />}
                                  {d.active > 0 && <div className="ps-bar-seg seg-info" style={{ height: `${h(d.active)}px` }} />}
                                  {d.completed > 0 && <div className="ps-bar-seg seg-success" style={{ height: `${h(d.completed)}px` }} />}
                                </>
                              ) : (
                                <>
                                  {d.re > 0 && <div className="ps-bar-seg seg-warning" style={{ height: `${h(d.re)}px` }} />}
                                  {d.recipe > 0 && <div className="ps-bar-seg seg-neutral" style={{ height: `${h(d.recipe)}px` }} />}
                                  {d.autopipeline > 0 && <div className="ps-bar-seg seg-teal" style={{ height: `${h(d.autopipeline)}px` }} />}
                                  {d.multiplier > 0 && <div className="ps-bar-seg seg-info" style={{ height: `${h(d.multiplier)}px` }} />}
                                  {d.pillar > 0 && <div className="ps-bar-seg seg-success" style={{ height: `${h(d.pillar)}px` }} />}
                                </>
                              )}
                            </button>
                            <span className="ps-chart-date ps-tabular">{d.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="ps-chart-inspector">
                    {activeDay ? (
                      chartMode === 'status' ? (
                        <>
                          <strong>{activeDay.dayWib} (00:00 - 23:59 WIB)</strong>
                          <span className="ps-tabular">
                            Total: {activeDay.completed + activeDay.active + activeDay.failed} | Selesai: {activeDay.completed} | Proses/Review: {activeDay.active} | Gagal: {activeDay.failed}
                          </span>
                        </>
                      ) : (
                        <>
                          <strong>{activeDay.dayWib} (00:00 - 23:59 WIB)</strong>
                          <span className="ps-tabular">
                            Pillar: {activeDay.pillar} | Multiplier: {activeDay.multiplier} | Auto Pipeline: {activeDay.autopipeline} | Recipe Labs: {activeDay.recipe} | RE: {activeDay.re}
                          </span>
                        </>
                      )
                    ) : (
                      <span>Pilih tanggal pada grafik untuk inspeksi detail.</span>
                    )}
                  </div>
                </div>

                {/* Bottleneck & Render Health */}
                <div className="ps-panel">
                  <div className="ps-panel-head">
                    <div>
                      <h2 className="ps-panel-title">Tahap Paling Sering Gagal &amp; Mesin Render Visual</h2>
                      <p className="ps-panel-sub">Mengidentifikasi tahap bottleneck sebelum antrean menumpuk.</p>
                    </div>
                  </div>

                  {(report.bottlenecks || []).length === 0 ? (
                    <div className="ps-empty-mini">
                      Tidak ada kegagalan tahap produksi pada periode ini.
                    </div>
                  ) : (
                    <div className="ps-stage-list">
                      {report.bottlenecks.map((b, i) => {
                        const colors = ['var(--status-danger)', 'var(--status-warning)', 'var(--status-info)', 'var(--status-neutral)'];
                        return (
                          <div className="ps-stage-row" key={b.stageKey}>
                            <div className="ps-stage-head">
                              <span>{b.label}</span>
                              <strong className="ps-tabular">{b.count} ({b.pct}%)</strong>
                            </div>
                            <div className="ps-progress-track">
                              <div className="ps-progress-fill" style={{ width: `${b.pct}%`, background: colors[i % colors.length] }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="ps-render-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', fontWeight: 700 }}>
                      <span>Throughput Mesin Render Visual</span>
                      <span className="ps-tag ps-tag-success ps-tabular">{formatPct(report.renderHealth?.successRatePct)} Sukses</span>
                    </div>
                    <div className="ps-render-stats">
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block' }}>Completed</span>
                        <strong className="ps-tabular">{formatNumberId(report.renderHealth?.completed)}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block' }}>Failed</span>
                        <strong className="ps-tabular" style={{ color: 'var(--status-danger)' }}>{formatNumberId(report.renderHealth?.failed)}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block' }}>Processing</span>
                        <strong className="ps-tabular" style={{ color: 'var(--status-info)' }}>{formatNumberId(report.renderHealth?.processing)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. Brand Matrix & Engine Breakdown */}
              <section className="ps-panel ps-section-gap" aria-label="Matriks performa brand dan engine">
                <div className="ps-panel-head">
                  <div>
                    <h2 className="ps-panel-title">
                      {matrixTab === 'brand' ? 'Perbandingan Output Produksi per Brand' : 'Perbandingan Performa per Engine Produksi'}
                    </h2>
                    <p className="ps-panel-sub">Memantau rasio keberhasilan produksi hingga ketersediaan stok dan status tayang di ContentFlow.</p>
                  </div>
                  <div className="ps-segmented" role="group" aria-label="Pilih tab matriks">
                    <button type="button" className="ps-seg-btn" aria-pressed={matrixTab === 'brand'} onClick={() => setMatrixTab('brand')}>
                      Per Brand
                    </button>
                    <button type="button" className="ps-seg-btn" aria-pressed={matrixTab === 'engine'} onClick={() => setMatrixTab('engine')}>
                      Per Engine
                    </button>
                  </div>
                </div>

                <div className="ps-table-scroll">
                  <table className="ps-table">
                    {matrixTab === 'brand' ? (
                      <>
                        <thead>
                          <tr>
                            <th>Brand</th>
                            <th>Total Dimulai</th>
                            <th>Selesai</th>
                            <th>Review</th>
                            <th>Gagal</th>
                            <th>Macet (&ge;60m)</th>
                            <th>Rasio Sukses</th>
                            <th>Masuk ContentFlow</th>
                            <th>Terjadwal / Tayang</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(report.brandMatrix || []).map((r) => (
                            <tr key={r.brand}>
                              <td><strong>{r.brand}</strong></td>
                              <td className="ps-tabular">{formatNumberId(r.total)}</td>
                              <td className="ps-tabular" style={{ color: 'var(--status-success)', fontWeight: 700 }}>{formatNumberId(r.completed)}</td>
                              <td className="ps-tabular">{formatNumberId(r.review)}</td>
                              <td className="ps-tabular" style={{ color: r.failed > 0 ? 'var(--status-danger)' : 'inherit' }}>{formatNumberId(r.failed)}</td>
                              <td className="ps-tabular" style={{ color: r.stuck > 0 ? 'var(--status-warning)' : 'inherit' }}>{formatNumberId(r.stuck)}</td>
                              <td className="ps-tabular">{formatPct(r.successRatePct)}</td>
                              <td className="ps-tabular">{formatNumberId(r.contentFlowSynced)}</td>
                              <td className="ps-tabular">{formatNumberId(r.publishedOrScheduled)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </>
                    ) : (
                      <>
                        <thead>
                          <tr>
                            <th>Engine</th>
                            <th>Total Dimulai</th>
                            <th>Selesai</th>
                            <th>Proses / Review</th>
                            <th>Gagal</th>
                            <th>Rasio Sukses</th>
                            <th>Durasi Rata-rata</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(report.engineBreakdown || []).map((r) => (
                            <tr key={r.engine}>
                              <td><strong>{r.label}</strong></td>
                              <td className="ps-tabular">{formatNumberId(r.total)}</td>
                              <td className="ps-tabular" style={{ color: 'var(--status-success)', fontWeight: 700 }}>{formatNumberId(r.completed)}</td>
                              <td className="ps-tabular">{formatNumberId(r.active)}</td>
                              <td className="ps-tabular" style={{ color: r.failed > 0 ? 'var(--status-danger)' : 'inherit' }}>{formatNumberId(r.failed)}</td>
                              <td className="ps-tabular">{formatPct(r.successRatePct)}</td>
                              <td className="ps-tabular">{r.avgDurationLabel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </>
                    )}
                  </table>
                </div>
              </section>

              {/* 4. Attention Queue */}
              <section className="ps-panel" aria-label="Daftar item gagal, macet, dan menunggu review">
                <div className="ps-panel-head">
                  <div>
                    <h2 className="ps-panel-title">Item Gagal, Macet (&ge; 60 Menit), dan Menunggu Review</h2>
                    <p className="ps-panel-sub">Seluruh waktu sudah disesuaikan ke WIB (GMT+7). Klik Tinjau atau Buka untuk menindaklanjuti item.</p>
                  </div>
                </div>

                {(report.attentionItems || []).length === 0 ? (
                  <div className="ps-empty-mini">
                    Tidak ada item gagal, macet, atau menunggu review pada periode ini.
                  </div>
                ) : (
                  <div className="ps-table-scroll">
                    <table className="ps-table">
                      <thead>
                        <tr>
                          <th>Waktu (WIB)</th>
                          <th>ID / Batch</th>
                          <th>Brand</th>
                          <th>Engine</th>
                          <th>Status / Tahap</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.attentionItems.map((item, idx) => (
                          <tr key={`${item.engine}-${item.displayId}-${idx}`}>
                            <td className="ps-mono ps-tabular" style={{ whiteSpace: 'nowrap' }}>{item.timeWib}</td>
                            <td className="ps-mono">{item.displayId}</td>
                            <td>{item.brand}</td>
                            <td>{item.engineLabel}</td>
                            <td><span className={getTagClass(item)}>{item.stateLabel}</span></td>
                            <td>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <button type="button" className="btn btn-secondary ps-btn-compact" onClick={() => setInspectedItem(item)}>
                                  Tinjau
                                </button>
                                <Link href={item.targetUrl} className="btn btn-primary ps-btn-compact">
                                  Buka
                                </Link>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      {/* Detail Modal */}
      {inspectedItem && (
        <div
          className="ps-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ps-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedItem(null);
          }}
        >
          <div className="ps-modal-box">
            <div className="ps-modal-head">
              <h2 id="ps-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                {inspectedItem.engineLabel}: {inspectedItem.displayId}
              </h2>
              <button type="button" className="btn btn-secondary ps-btn-compact" onClick={() => setInspectedItem(null)}>
                Tutup
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <div><strong>Brand:</strong> {inspectedItem.brand}</div>
              <div><strong>Waktu Dibuat:</strong> <span className="ps-mono">{inspectedItem.timeWib}</span></div>
              <div><strong>Status:</strong> <span className={getTagClass(inspectedItem)}>{inspectedItem.stateLabel}</span></div>
              <div><strong>Diagnosa:</strong> {inspectedItem.detail}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn btn-secondary ps-btn-compact" onClick={() => setInspectedItem(null)}>
                Kembali
              </button>
              <Link href={inspectedItem.targetUrl} className="btn btn-primary ps-btn-compact">
                Buka Halaman Kampanye
              </Link>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .ps-container {
          max-width: 1380px;
          width: 100%;
          margin: 0 auto;
        }
        .ps-tabular { font-variant-numeric: tabular-nums; }
        .ps-mono { font-family: var(--font-mono); }

        .ps-header {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 18px;
        }
        .ps-title {
          margin: 0;
          font-size: clamp(1.35rem, 2.2vw, 1.85rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--text-primary);
        }
        .ps-subtitle {
          margin: 4px 0 0;
          font-size: 0.9rem;
          color: var(--text-secondary);
        }
        .ps-header-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: center;
        }
        .ps-btn {
          min-height: 44px;
          padding: 8px 14px;
          border-radius: var(--radius-sm);
          font-size: 0.84rem;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .ps-btn-compact {
          min-height: 36px;
          padding: 6px 12px;
          border-radius: var(--radius-xs);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .ps-filter-bar {
          background: var(--surface);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-md);
          padding: 14px 16px;
          margin-bottom: 20px;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 12px;
          align-items: end;
        }
        .ps-field {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }
        .ps-label {
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--text-secondary);
        }
        .ps-control {
          min-height: 44px;
          width: 100%;
          padding: 8px 10px;
          border-radius: var(--radius-sm);
          border: 1px solid var(--border-subtle);
          background: var(--input-bg);
          color: var(--text-primary);
          font-size: 0.85rem;
        }
        .ps-tz-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          min-height: 44px;
          padding: 8px 12px;
          border-radius: var(--radius-sm);
          background: var(--surface-raised);
          border: 1px solid var(--border-subtle);
          font-size: 0.78rem;
          color: var(--text-secondary);
        }

        .ps-state-panel {
          background: var(--surface);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-md);
          padding: 36px 24px;
          text-align: center;
          margin-bottom: 20px;
        }
        .ps-state-panel h2 { margin: 0 0 8px; font-size: 1.1rem; }
        .ps-state-panel p { margin: 0 auto 16px; max-width: 520px; color: var(--text-secondary); font-size: 0.88rem; }
        .ps-state-error { border-color: var(--status-danger); }

        .ps-kpi-grid {
          display: grid;
          grid-template-columns: 1.35fr 1fr 1fr 1.25fr 1fr;
          gap: 14px;
          margin-bottom: 20px;
        }
        .ps-kpi-card {
          background: var(--surface);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-md);
          padding: 16px 18px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
          min-width: 0;
        }
        .ps-kpi-card.is-primary {
          background: var(--surface-raised);
          border-color: var(--border-strong);
          box-shadow: var(--shadow-card);
        }
        .ps-kpi-card.is-alert {
          border-color: color-mix(in srgb, var(--status-danger) 55%, var(--border-subtle));
          background: color-mix(in srgb, var(--status-danger-soft) 35%, var(--surface));
        }
        .ps-kpi-label {
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--text-secondary);
        }
        .ps-kpi-value {
          font-size: clamp(1.35rem, 2.2vw, 1.9rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--text-primary);
          line-height: 1.15;
        }
        .ps-kpi-value.is-success { color: var(--status-success); }
        .ps-kpi-value.is-danger { color: var(--status-danger); }
        .ps-kpi-value.is-info { color: var(--status-info); }
        .ps-kpi-foot {
          font-size: 0.78rem;
          color: var(--text-muted);
        }

        .ps-split-grid {
          display: grid;
          grid-template-columns: 1.65fr 1fr;
          gap: 16px;
          margin-bottom: 20px;
          align-items: stretch;
        }
        .ps-section-gap { margin-bottom: 20px; }
        .ps-panel {
          background: var(--surface);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-md);
          padding: 18px 20px;
          min-width: 0;
        }
        .ps-panel-head {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }
        .ps-panel-title {
          margin: 0;
          font-size: 1rem;
          font-weight: 700;
          color: var(--text-primary);
        }
        .ps-panel-sub {
          margin: 3px 0 0;
          font-size: 0.8rem;
          color: var(--text-muted);
        }

        .ps-segmented {
          display: inline-flex;
          background: var(--surface-raised);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-sm);
          padding: 3px;
          gap: 3px;
        }
        .ps-seg-btn {
          min-height: 36px;
          padding: 5px 11px;
          border-radius: var(--radius-xs);
          border: 1px solid transparent;
          background: transparent;
          color: var(--text-secondary);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
        }
        .ps-seg-btn[aria-pressed='true'] {
          background: var(--surface-interactive);
          color: var(--text-primary);
          border-color: var(--border-strong);
        }

        .ps-legend {
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
          margin-bottom: 12px;
          font-size: 0.78rem;
          color: var(--text-secondary);
        }
        .ps-legend-item { display: inline-flex; align-items: center; gap: 6px; }
        .ps-swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
        .seg-success { background: var(--status-success); }
        .seg-info { background: var(--status-info); }
        .seg-danger { background: var(--status-danger); }
        .seg-neutral { background: var(--status-neutral); }
        .seg-warning { background: var(--status-warning); }
        .seg-teal { background: var(--action-primary); }

        .ps-chart-scroll {
          width: 100%;
          overflow-x: auto;
          padding-bottom: 4px;
        }
        .ps-chart-bars {
          display: grid;
          gap: 6px;
          align-items: end;
          height: 205px;
          padding-top: 10px;
          border-bottom: 1px solid var(--border-subtle);
        }
        .ps-chart-col {
          display: flex;
          flex-direction: column;
          align-items: center;
          height: 100%;
          justify-content: flex-end;
          gap: 6px;
        }
        .ps-chart-bar-btn {
          width: 100%;
          max-width: 28px;
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          gap: 2px;
          border: 1px solid transparent;
          border-radius: 4px;
          padding: 2px;
          background: transparent;
          cursor: pointer;
        }
        .ps-chart-bar-btn:hover,
        .ps-chart-bar-btn[aria-pressed='true'] {
          background: var(--surface-interactive);
          border-color: var(--border-strong);
        }
        .ps-bar-seg { width: 100%; border-radius: 2px; min-height: 2px; }
        .ps-chart-date { font-size: 0.68rem; color: var(--text-muted); white-space: nowrap; }

        .ps-chart-inspector {
          margin-top: 12px;
          padding: 10px 12px;
          border-radius: var(--radius-sm);
          background: var(--surface-raised);
          border: 1px solid var(--border-subtle);
          font-size: 0.82rem;
          color: var(--text-secondary);
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 8px;
        }

        .ps-stage-list { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
        .ps-stage-row { display: flex; flex-direction: column; gap: 5px; }
        .ps-stage-head { display: flex; justify-content: space-between; align-items: center; font-size: 0.82rem; }
        .ps-progress-track { height: 8px; border-radius: 4px; background: var(--surface-interactive); overflow: hidden; }
        .ps-progress-fill { height: 100%; border-radius: 4px; }
        .ps-empty-mini {
          padding: 14px;
          border-radius: var(--radius-sm);
          background: var(--surface-raised);
          border: 1px solid var(--border-subtle);
          font-size: 0.84rem;
          color: var(--text-secondary);
          margin-bottom: 14px;
        }

        .ps-render-box {
          padding: 12px;
          border-radius: var(--radius-sm);
          background: var(--surface-raised);
          border: 1px solid var(--border-subtle);
        }
        .ps-render-stats {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          margin-top: 8px;
          font-size: 0.8rem;
        }

        .ps-table-scroll {
          width: 100%;
          overflow-x: auto;
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-sm);
        }
        .ps-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.84rem;
          min-width: 680px;
        }
        .ps-table th {
          text-align: left;
          padding: 10px 12px;
          background: var(--surface-raised);
          color: var(--text-secondary);
          font-size: 0.76rem;
          font-weight: 700;
          border-bottom: 1px solid var(--border-subtle);
          white-space: nowrap;
        }
        .ps-table td {
          padding: 11px 12px;
          border-bottom: 1px solid var(--border-subtle);
          color: var(--text-primary);
          vertical-align: middle;
        }
        .ps-table tr:last-child td { border-bottom: none; }
        .ps-table tbody tr:hover { background: var(--surface-hover); }

        .ps-tag {
          display: inline-flex;
          align-items: center;
          padding: 3px 8px;
          border-radius: var(--radius-xs);
          font-size: 0.74rem;
          font-weight: 700;
          white-space: nowrap;
        }
        .ps-tag-danger { background: var(--status-danger-soft); color: var(--status-danger); }
        .ps-tag-warning { background: var(--status-warning-soft); color: var(--status-warning); }
        .ps-tag-info { background: var(--status-info-soft); color: var(--status-info); }
        .ps-tag-success { background: var(--status-success-soft); color: var(--status-success); }

        .ps-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 60;
          background: var(--overlay-backdrop);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }
        .ps-modal-box {
          width: 100%;
          max-width: 540px;
          background: var(--surface);
          border: 1px solid var(--border-strong);
          border-radius: var(--radius-md);
          box-shadow: var(--shadow-modal);
          padding: 20px;
        }
        .ps-modal-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding-bottom: 12px;
          border-bottom: 1px solid var(--border-subtle);
          margin-bottom: 14px;
        }

        @media (max-width: 1120px) {
          .ps-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .ps-split-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 640px) {
          .ps-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
          .ps-kpi-card.is-primary { grid-column: 1 / -1; }
          .ps-header-actions { width: 100%; }
          .ps-header-actions .ps-btn { flex: 1; }
        }
      `}</style>
    </div>
  );
}
