'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Sidebar from '../components/Sidebar';
import { validatePaletteWcagAA } from '../../lib/carousel-guard';
import { DEFAULT_CAROUSEL_PALETTE } from '../../lib/carousel-defaults';
import styles from './CarouselStudio.module.css';

const PALETTE_FIELDS = [
  { key: 'dark_bg', label: 'Dark BG (Cover/Header)' },
  { key: 'dark_surface', label: 'Dark Surface (Kartu Gelap)' },
  { key: 'dark_accent', label: 'Dark Accent (CTA/Kicker)' },
  { key: 'dark_accent_ink', label: 'Dark Accent Ink (Teks CTA)' },
  { key: 'paper_bg', label: 'Paper BG (Slide Terang)' },
  { key: 'ink', label: 'Ink (Judul Terang)' },
  { key: 'muted', label: 'Muted Ink (Isi Terang)' },
  { key: 'light_accent', label: 'Light Accent (Kicker Terang)' }
];

function getStatusBadge(status) {
  if (status === 'approved') return { cls: styles.badgeApproved, label: 'Disetujui' };
  if (status === 'rejected') return { cls: styles.badgeRejected, label: 'Ditolak' };
  return { cls: styles.badgePending, label: 'Menunggu Approval' };
}

function buildEmptyIdentityForm(defaultBrandId = '') {
  return {
    id: null,
    brand_id: defaultBrandId,
    identity_key: '',
    label: '',
    logo_url: '',
    default_layout_key: 'architectural_editorial_v1',
    tagline: '',
    entity: '',
    location: '',
    default_cta_title: 'Konsultasi Gratis via WA di Bio',
    default_cta_sub: '',
    palette: { ...DEFAULT_CAROUSEL_PALETTE },
    forbidden_phrases: ['dijamin', '100%']
  };
}

function identityToForm(idObj) {
  const cfg = idObj?.config_json || {};
  return {
    id: idObj?.id || null,
    brand_id: idObj?.brand_id || '',
    identity_key: idObj?.identity_key || '',
    label: idObj?.label || '',
    logo_url: idObj?.logo_url || '',
    default_layout_key: idObj?.default_layout_key || 'architectural_editorial_v1',
    tagline: cfg.tagline || '',
    entity: cfg.entity || '',
    location: cfg.location || '',
    default_cta_title: cfg.default_cta_title || 'Konsultasi Gratis via WA di Bio',
    default_cta_sub: cfg.default_cta_sub || '',
    palette: {
      ...DEFAULT_CAROUSEL_PALETTE,
      ...(cfg.palette && typeof cfg.palette === 'object' ? cfg.palette : {})
    },
    forbidden_phrases: Array.isArray(cfg.forbidden_phrases) ? [...cfg.forbidden_phrases] : []
  };
}

export default function CarouselStudioPage() {
  const [activeTab, setActiveTab] = useState('approval');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [brands, setBrands] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [identities, setIdentities] = useState([]);
  const [projects, setProjects] = useState([]);

  // Approval tab states
  const [filterBrand, setFilterBrand] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [captionPlatform, setCaptionPlatform] = useState('instagram');
  const [approving, setApproving] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState(null);

  // Identities tab states
  const [selectedIdentityId, setSelectedIdentityId] = useState(null);
  const [identityForm, setIdentityForm] = useState(buildEmptyIdentityForm(''));
  const [newPhrase, setNewPhrase] = useState('');
  const [savingIdentity, setSavingIdentity] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3600);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [brandsRes, tplRes, idRes, projRes] = await Promise.all([
        fetch('/api/v2/brand-profiles').then((r) => r.json()),
        fetch('/api/v2/carousels/templates').then((r) => r.json()),
        fetch('/api/v2/carousels/identities').then((r) => r.json()),
        fetch('/api/v2/carousels?limit=50').then((r) => r.json())
      ]);

      const loadedBrands = brandsRes?.brands || brandsRes?.data || [];
      const loadedTemplates = tplRes?.templates || [];
      const loadedIdentities = idRes?.identities || [];
      const loadedProjects = projRes?.items || [];

      if (idRes?.success === false) throw new Error(idRes.error || 'Gagal memuat Carousel Identities.');
      if (projRes?.success === false) throw new Error(projRes.error || 'Gagal memuat antrean carousel.');

      setBrands(loadedBrands);
      setTemplates(loadedTemplates);
      setIdentities(loadedIdentities);
      setProjects(loadedProjects);

      if (loadedProjects.length > 0 && !selectedProjectId) {
        setSelectedProjectId(loadedProjects[0].id);
      }
      if (loadedIdentities.length > 0 && !selectedIdentityId) {
        setSelectedIdentityId(loadedIdentities[0].id);
        setIdentityForm(identityToForm(loadedIdentities[0]));
      } else if (loadedIdentities.length === 0) {
        setIdentityForm(buildEmptyIdentityForm(loadedBrands[0]?.id || ''));
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat data Carousel Studio.');
    } finally {
      setLoading(false);
    }
  }, [selectedIdentityId, selectedProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setRejectModalOpen(false);
        setLightboxIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filterBrand !== 'all' && p.brand_id !== filterBrand) return false;
      if (filterStatus !== 'all' && p.approval_status !== filterStatus) return false;
      return true;
    });
  }, [projects, filterBrand, filterStatus]);

  const currentProject = useMemo(() => {
    return filteredProjects.find((p) => p.id === selectedProjectId) || filteredProjects[0] || null;
  }, [filteredProjects, selectedProjectId]);

  const pendingCount = useMemo(
    () => projects.filter((p) => p.approval_status === 'pending_approval').length,
    [projects]
  );

  const wcagAudit = useMemo(() => validatePaletteWcagAA(identityForm.palette), [identityForm.palette]);

  const handleApproveOrReject = async (action, reason = '') => {
    if (!currentProject) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/v2/carousels/${encodeURIComponent(currentProject.id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(reason ? { reason } : {}) })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memperbarui status approval.');
      }
      setProjects((prev) =>
        prev.map((item) => (item.id === currentProject.id ? { ...item, ...json.carousel } : item))
      );
      setRejectModalOpen(false);
      setRejectReason('');
      showToast(
        action === 'approve'
          ? 'Carousel disetujui. Mode live Repliz album kini terbuka.'
          : 'Draf carousel ditolak beserta catatan revisi.'
      );
    } catch (err) {
      showToast(err.message);
    } finally {
      setApproving(false);
    }
  };

  const handleSaveIdentity = async (e) => {
    e.preventDefault();
    if (!wcagAudit.passed) {
      showToast('Perbaiki warna yang gagal WCAG AA (< 4.5:1) sebelum menyimpan.');
      return;
    }
    setSavingIdentity(true);
    try {
      const res = await fetch('/api/v2/carousels/identities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_id: identityForm.brand_id,
          identity_key: identityForm.identity_key,
          label: identityForm.label,
          logo_url: identityForm.logo_url,
          default_layout_key: identityForm.default_layout_key,
          tagline: identityForm.tagline,
          entity: identityForm.entity,
          location: identityForm.location,
          default_cta_title: identityForm.default_cta_title,
          default_cta_sub: identityForm.default_cta_sub,
          palette: identityForm.palette,
          forbidden_phrases: identityForm.forbidden_phrases
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan Carousel Identity.');
      }
      const saved = json.identity;
      setIdentities((prev) => {
        const exists = prev.some((x) => x.id === saved.id || x.identity_key === saved.identity_key);
        return exists
          ? prev.map((x) => (x.id === saved.id || x.identity_key === saved.identity_key ? saved : x))
          : [saved, ...prev];
      });
      setSelectedIdentityId(saved.id);
      setIdentityForm(identityToForm(saved));
      showToast(`Carousel Identity "${saved.identity_key}" tersimpan (v${saved.version}).`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleColorChange = (key, rawVal) => {
    const val = String(rawVal || '').trim().toUpperCase();
    setIdentityForm((prev) => {
      const nextPalette = { ...prev.palette, [key]: val };
      if (key === 'dark_accent') nextPalette.stripe_1 = val;
      if (key === 'dark_bg') nextPalette.stripe_3 = val;
      return { ...prev, palette: nextPalette };
    });
  };

  const handleAddPhrase = () => {
    const clean = newPhrase.trim();
    if (!clean) return;
    setIdentityForm((prev) => ({
      ...prev,
      forbidden_phrases: prev.forbidden_phrases.includes(clean)
        ? prev.forbidden_phrases
        : [...prev.forbidden_phrases, clean]
    }));
    setNewPhrase('');
  };

  const handleRemovePhrase = (idx) => {
    setIdentityForm((prev) => ({
      ...prev,
      forbidden_phrases: prev.forbidden_phrases.filter((_, i) => i !== idx)
    }));
  };

  const currentCaptions = currentProject?.captions_json || {};
  const currentMediaUrls = Array.isArray(currentProject?.media_urls_json) ? currentProject.media_urls_json : [];

  return (
    <div className={styles.layout}>
      <Sidebar />
      <main className={styles.main}>
        <header className={styles.header}>
          <div>
            <h1>Carousel Studio</h1>
            <p className={styles.subtitle}>
              Tinjau contact sheet hasil render sebelum publikasi Repliz album berjalan, dan kelola identitas warna serta pagar klaim per brand.
            </p>
          </div>
          <button type="button" className={styles.btn} onClick={loadData} disabled={loading}>
            {loading ? 'Memuat...' : 'Muat Ulang'}
          </button>
        </header>

        <nav className={styles.navRow} aria-label="Tab Carousel Studio">
          <div className={styles.tabGroup} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'approval'}
              className={`${styles.tabBtn} ${activeTab === 'approval' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('approval')}
            >
              <span>Antrean Approval</span>
              <span className={styles.tabCount}>{pendingCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'identities'}
              className={`${styles.tabBtn} ${activeTab === 'identities' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('identities')}
            >
              <span>Carousel Identities</span>
              <span className={styles.tabCount}>{identities.length}</span>
            </button>
          </div>
        </nav>

        {loading && (
          <div className={styles.stateCard} role="status">
            <h2>Memuat data Carousel Studio...</h2>
            <p>Mengambil daftar draf carousel dan identitas brand untuk tenant aktif.</p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.stateCard} role="alert">
            <h2>Gagal memuat Carousel Studio</h2>
            <p>{error}</p>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={loadData}>
              Coba Lagi
            </button>
          </div>
        )}

        {!loading && !error && activeTab === 'approval' && (
          <section aria-label="Antrean Approval Carousel">
            <div className={styles.filterBar}>
              <div className={`${styles.field} ${styles.filterField}`}>
                <label htmlFor="filterCarouselBrand">Brand</label>
                <select
                  id="filterCarouselBrand"
                  className={styles.select}
                  value={filterBrand}
                  onChange={(e) => setFilterBrand(e.target.value)}
                >
                  <option value="all">Semua Brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.brand_name || b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className={`${styles.field} ${styles.filterField}`}>
                <label htmlFor="filterCarouselStatus">Status Approval</label>
                <select
                  id="filterCarouselStatus"
                  className={styles.select}
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                >
                  <option value="all">Semua Status</option>
                  <option value="pending_approval">Menunggu Approval</option>
                  <option value="approved">Disetujui</option>
                  <option value="rejected">Ditolak</option>
                </select>
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className={styles.stateCard}>
                <h2>Belum ada draf carousel untuk filter ini</h2>
                <p>
                  Buat carousel baru melalui agen MCP (cf_create_carousel) atau ubah filter Brand dan Status Approval.
                </p>
              </div>
            ) : (
              <div className={styles.approvalGrid}>
                <aside className={styles.panel} aria-label="Daftar draf carousel">
                  <div className={styles.panelHead}>
                    <h2>Daftar Draf</h2>
                    <span className={`${styles.badge} ${styles.badgeInfo}`}>{filteredProjects.length} draf</span>
                  </div>
                  <div className={styles.queueList}>
                    {filteredProjects.map((proj) => {
                      const st = getStatusBadge(proj.approval_status);
                      const isActive = currentProject?.id === proj.id;
                      const slideCount = Array.isArray(proj.media_urls_json) ? proj.media_urls_json.length : 0;
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          aria-pressed={isActive}
                          className={`${styles.queueCard} ${isActive ? styles.queueCardActive : ''}`}
                          onClick={() => setSelectedProjectId(proj.id)}
                        >
                          <div className={styles.queueTop}>
                            <span className={styles.brandMini}>
                              {proj.identity_logo_url && (
                                <span className={styles.logoTileSm}>
                                  <img
                                    src={proj.identity_logo_url}
                                    width={24}
                                    height={24}
                                    alt={`Logo ${proj.identity_label || proj.brand_name || 'Brand'}`}
                                  />
                                </span>
                              )}
                              <span className={styles.brandMiniName}>
                                {proj.identity_label || proj.brand_name || proj.brand_id}
                              </span>
                            </span>
                            <span className={`${styles.badge} ${st.cls}`}>{st.label}</span>
                          </div>
                          <div className={styles.queueTitle}>{proj.title}</div>
                          <div className={styles.queueMeta}>
                            <span>{slideCount} slide</span>
                            <span>{proj.layout_template_key}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </aside>

                {currentProject && (
                  <article className={`${styles.panel} ${styles.panelElevated}`}>
                    <div className={styles.panelHead}>
                      <h2>Preview &amp; Keputusan Publikasi</h2>
                      <span className={`${styles.badge} ${getStatusBadge(currentProject.approval_status).cls}`}>
                        {getStatusBadge(currentProject.approval_status).label}
                      </span>
                    </div>

                    <div className={styles.reviewBody}>
                      <div>
                        <h3 className={styles.reviewTitle}>{currentProject.title}</h3>
                        <div className={styles.metaStrip}>
                          <span className={styles.metaPill}>ID: {currentProject.id}</span>
                          <span className={styles.metaPill}>Template: {currentProject.layout_template_key}</span>
                          {currentProject.content_flow_id && (
                            <span className={styles.metaPill}>ContentFlow: {currentProject.content_flow_id}</span>
                          )}
                        </div>
                      </div>

                      {currentProject.approval_status === 'rejected' && currentProject.rejection_reason && (
                        <div className={styles.rejectionBanner}>
                          Alasan penolakan: {currentProject.rejection_reason}
                        </div>
                      )}

                      <div className={styles.contactBox}>
                        <div className={styles.contactBar}>
                          <span>Contact Sheet ({currentMediaUrls.length} slide · 1080x1350)</span>
                          <span>Klik thumbnail di bawah untuk perbesar</span>
                        </div>
                        {currentProject.contact_sheet_url && (
                          <img
                            src={currentProject.contact_sheet_url}
                            width={1200}
                            height={420}
                            alt={`Contact sheet ${currentProject.title}`}
                            className={styles.contactImg}
                          />
                        )}
                        {currentMediaUrls.length > 0 && (
                          <div className={styles.slideGrid}>
                            {currentMediaUrls.map((url, idx) => (
                              <button
                                key={url + idx}
                                type="button"
                                className={styles.slideThumbBtn}
                                onClick={() => setLightboxIdx(idx)}
                                aria-label={`Perbesar Slide ${idx + 1}`}
                              >
                                <img
                                  src={url}
                                  width={216}
                                  height={270}
                                  alt={`Slide ${idx + 1} dari ${currentProject.title}`}
                                  className={styles.slideThumbImg}
                                />
                                <span className={styles.slideThumbLabel}>
                                  <span>Slide 0{idx + 1}</span>
                                  <span>{currentProject.slides_json?.[idx]?.type || ''}</span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className={styles.captionBox}>
                        <div className={styles.captionTabs} role="tablist" aria-label="Caption platform">
                          {['instagram', 'facebook', 'tiktok', 'default'].map((plat) => (
                            <button
                              key={plat}
                              type="button"
                              role="tab"
                              aria-selected={captionPlatform === plat}
                              className={`${styles.captionTabBtn} ${captionPlatform === plat ? styles.captionTabBtnActive : ''}`}
                              onClick={() => setCaptionPlatform(plat)}
                            >
                              {plat.charAt(0).toUpperCase() + plat.slice(1)}
                            </button>
                          ))}
                        </div>
                        <p className={styles.captionText}>
                          {currentCaptions[captionPlatform] ||
                            currentCaptions.default ||
                            currentCaptions.instagram ||
                            'Belum ada caption untuk platform ini.'}
                        </p>
                      </div>
                    </div>

                    <div className={`${styles.actionBar} ${styles.stickyMobileBar}`}>
                      <span className={styles.gateNote}>
                        {currentProject.approval_status === 'approved'
                          ? 'Hard Gate terbuka: carousel siap dijadwalkan ke Repliz album.'
                          : 'Hard Gate aktif: mode live Repliz album ditolak sebelum Disetujui.'}
                      </span>
                      <div className={styles.actionButtons}>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnReject}`}
                          disabled={approving}
                          onClick={() => setRejectModalOpen(true)}
                        >
                          Tolak dengan Catatan
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnApprove}`}
                          disabled={approving || currentProject.approval_status === 'approved'}
                          onClick={() => handleApproveOrReject('approve')}
                        >
                          {currentProject.approval_status === 'approved' ? 'Sudah Disetujui' : 'Setujui Carousel'}
                        </button>
                      </div>
                    </div>
                  </article>
                )}
              </div>
            )}
          </section>
        )}

        {!loading && !error && activeTab === 'identities' && (
          <section aria-label="Kelola Carousel Identities" className={styles.identitiesLayout}>
            <aside className={styles.panel}>
              <div className={styles.panelHead}>
                <h2>Identitas Brand</h2>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={() => {
                    setSelectedIdentityId(null);
                    setIdentityForm(buildEmptyIdentityForm(brands[0]?.id || ''));
                  }}
                >
                  + Baru
                </button>
              </div>
              <div className={styles.queueList}>
                {identities.length === 0 ? (
                  <p className={styles.subtitle}>Belum ada Carousel Identity di tenant ini.</p>
                ) : (
                  identities.map((idObj) => {
                    const isSelected = selectedIdentityId === idObj.id;
                    const pass = idObj.wcag_audit?.passed !== false;
                    return (
                      <button
                        key={idObj.id}
                        type="button"
                        aria-pressed={isSelected}
                        className={`${styles.queueCard} ${isSelected ? styles.queueCardActive : ''}`}
                        onClick={() => {
                          setSelectedIdentityId(idObj.id);
                          setIdentityForm(identityToForm(idObj));
                        }}
                      >
                        <div className={styles.queueTop}>
                          <span className={styles.brandMini}>
                            {idObj.logo_url && (
                              <span className={styles.logoTileSm}>
                                <img src={idObj.logo_url} width={24} height={24} alt={`Logo ${idObj.label}`} />
                              </span>
                            )}
                            <span className={styles.brandMiniName}>{idObj.label}</span>
                          </span>
                          <span className={`${styles.badge} ${pass ? styles.badgeApproved : styles.badgeRejected}`}>
                            {pass ? 'AA Lulus' : 'Cek Kontras'}
                          </span>
                        </div>
                        <div className={styles.queueMeta}>
                          <span>{idObj.identity_key}</span>
                          <span>v{idObj.version || 1}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            <div className={styles.identityWorkspace}>
              <form className={`${styles.panel} ${styles.panelElevated}`} onSubmit={handleSaveIdentity}>
                <div className={styles.panelHead}>
                  <h2>{identityForm.id ? 'Sunting Carousel Identity' : 'Buat Carousel Identity Baru'}</h2>
                  <span className={`${styles.badge} ${wcagAudit.passed ? styles.badgeApproved : styles.badgeRejected}`}>
                    {wcagAudit.passed ? 'WCAG AA Lulus' : 'WCAG AA Gagal'}
                  </span>
                </div>

                <div className={styles.formSection}>
                  <div className={styles.logoPreviewBox}>
                    <div className={styles.logoTileLg}>
                      {identityForm.logo_url ? (
                        <img src={identityForm.logo_url} width={48} height={48} alt="Preview logo dalam emblem tile putih" />
                      ) : (
                        <span style={{ color: '#0F2F56', fontWeight: 800, fontSize: '0.78rem' }}>LOGO</span>
                      )}
                    </div>
                    <div className={styles.field} style={{ flex: 1 }}>
                      <label htmlFor="idLogoUrlInput">URL Logo Resmi (emblem tile putih otomatis)</label>
                      <input
                        id="idLogoUrlInput"
                        type="text"
                        className={styles.input}
                        value={identityForm.logo_url}
                        placeholder="/assets/carousel-logos/logo-brand.png"
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, logo_url: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className={styles.formGrid2}>
                    <div className={styles.field}>
                      <label htmlFor="idLabelInput">Nama Tampilan Brand</label>
                      <input
                        id="idLabelInput"
                        type="text"
                        required
                        className={styles.input}
                        value={identityForm.label}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, label: e.target.value }))}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="idKeyInput">Identity Key (unik per tenant)</label>
                      <input
                        id="idKeyInput"
                        type="text"
                        required
                        className={`${styles.input} ${styles.hexInput}`}
                        value={identityForm.identity_key}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, identity_key: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className={styles.formGrid2}>
                    <div className={styles.field}>
                      <label htmlFor="idBrandSelect">Brand</label>
                      <select
                        id="idBrandSelect"
                        required
                        className={styles.select}
                        value={identityForm.brand_id}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, brand_id: e.target.value }))}
                      >
                        <option value="">Pilih Brand</option>
                        {brands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.brand_name || b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="idLayoutSelect">Default Layout Template</label>
                      <select
                        id="idLayoutSelect"
                        className={styles.select}
                        value={identityForm.default_layout_key}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, default_layout_key: e.target.value }))}
                      >
                        {(templates.length > 0 ? templates : [{ key: 'architectural_editorial_v1', name: 'Architectural Editorial v1' }]).map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.key} ({t.aspect_ratio || '4:5'})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className={styles.formGrid2}>
                    <div className={styles.field}>
                      <label htmlFor="idTaglineInput">Tagline Header</label>
                      <input
                        id="idTaglineInput"
                        type="text"
                        className={styles.input}
                        value={identityForm.tagline}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, tagline: e.target.value }))}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="idEntityInput">Entitas Footer</label>
                      <input
                        id="idEntityInput"
                        type="text"
                        className={styles.input}
                        value={identityForm.entity}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, entity: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label>Palet Warna (Validasi WCAG AA &gt;= 4.5:1)</label>
                    <div className={styles.formGrid2}>
                      {PALETTE_FIELDS.map((pf) => {
                        const val = identityForm.palette[pf.key] || '#000000';
                        const validHex = /^#[0-9A-Fa-f]{6}$/.test(val) ? val : '#000000';
                        return (
                          <div key={pf.key} className={styles.field}>
                            <label htmlFor={`color_${pf.key}`}>{pf.label}</label>
                            <div className={styles.colorRow}>
                              <input
                                type="color"
                                className={styles.colorPicker}
                                value={validHex}
                                aria-label={`Pilih warna ${pf.label}`}
                                onChange={(e) => handleColorChange(pf.key, e.target.value)}
                              />
                              <input
                                id={`color_${pf.key}`}
                                type="text"
                                maxLength={7}
                                className={`${styles.input} ${styles.hexInput}`}
                                value={val}
                                onChange={(e) => handleColorChange(pf.key, e.target.value)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="newPhraseField">Frasa Terlarang (Claim Guard Server-Side)</label>
                    <div className={styles.phraseList}>
                      {identityForm.forbidden_phrases.map((phrase, idx) => (
                        <span key={phrase + idx} className={styles.phraseChip}>
                          <span>{phrase}</span>
                          <button
                            type="button"
                            className={styles.phraseRemove}
                            aria-label={`Hapus frasa ${phrase}`}
                            onClick={() => handleRemovePhrase(idx)}
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className={styles.phraseAddRow}>
                      <input
                        id="newPhraseField"
                        type="text"
                        className={styles.input}
                        value={newPhrase}
                        placeholder="Tambah frasa terlarang baru..."
                        onChange={(e) => setNewPhrase(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddPhrase();
                          }
                        }}
                      />
                      <button type="button" className={styles.btn} onClick={handleAddPhrase}>
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>

                <div className={styles.actionBar}>
                  <span className={styles.gateNote}>
                    {wcagAudit.passed
                      ? 'Semua 6 pasangan warna lulus WCAG AA (>= 4.5:1).'
                      : 'Simpan dikunci karena ada pasangan warna di bawah 4.5:1.'}
                  </span>
                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={savingIdentity || !wcagAudit.passed}
                  >
                    {savingIdentity ? 'Menyimpan...' : 'Simpan Identitas'}
                  </button>
                </div>
              </form>

              <div className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2>Audit Kontras WCAG AA</h2>
                </div>
                <div className={styles.formSection}>
                  <div className={styles.wcagList}>
                    {wcagAudit.checks.map((chk) => (
                      <div key={chk.key} className={styles.wcagRow}>
                        <div className={styles.wcagPair}>
                          <span className={styles.wcagSwatch} style={{ color: chk.fg, background: chk.bg }}>
                            Aa
                          </span>
                          <span>{chk.label}</span>
                        </div>
                        <span className={`${styles.wcagRatio} ${chk.passed ? styles.wcagPass : styles.wcagFail}`}>
                          {chk.ratio.toFixed(2)}:1 {chk.passed ? 'LULUS' : 'GAGAL'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {rejectModalOpen && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="rejectDialogTitle">
          <div className={styles.modalDialog}>
            <div className={styles.modalHead}>
              <h2 id="rejectDialogTitle">Tolak Draf Carousel</h2>
              <button type="button" className={styles.btn} onClick={() => setRejectModalOpen(false)}>
                Tutup
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (rejectReason.trim()) handleApproveOrReject('reject', rejectReason.trim());
              }}
            >
              <div className={styles.modalBody}>
                <div className={styles.field}>
                  <label htmlFor="rejectReasonTextarea">Catatan revisi</label>
                  <textarea
                    id="rejectReasonTextarea"
                    className={styles.textarea}
                    required
                    value={rejectReason}
                    placeholder="Jelaskan slide atau klaim yang perlu diperbaiki..."
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.modalFoot}>
                <button type="button" className={styles.btn} onClick={() => setRejectModalOpen(false)}>
                  Batal
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnReject}`} disabled={approving}>
                  Konfirmasi Tolak
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightboxIdx !== null && currentMediaUrls[lightboxIdx] && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="lightboxDialogTitle">
          <div className={styles.modalDialog}>
            <div className={styles.modalHead}>
              <h2 id="lightboxDialogTitle">
                Slide 0{lightboxIdx + 1} / 0{currentMediaUrls.length}
              </h2>
              <button type="button" className={styles.btn} onClick={() => setLightboxIdx(null)}>
                Tutup
              </button>
            </div>
            <div className={styles.modalBody}>
              <img
                src={currentMediaUrls[lightboxIdx]}
                width={540}
                height={675}
                alt={`Slide ${lightboxIdx + 1}`}
                className={styles.lightboxImg}
              />
            </div>
            <div className={styles.modalFoot} style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className={styles.btn}
                disabled={lightboxIdx === 0}
                onClick={() => setLightboxIdx((i) => Math.max(0, i - 1))}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={lightboxIdx >= currentMediaUrls.length - 1}
                onClick={() => setLightboxIdx((i) => Math.min(currentMediaUrls.length - 1, i + 1))}
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
