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

const NUTRIBAKE_SAMPLE_SLIDES = [
  {
    type: 'cover',
    kicker: 'SARAPAN PRAKTIS',
    judul: 'Oatmeal Panggang Pisang Tanpa Gula Tambahan',
    sub: 'Siap dalam 25 menit dari bahan dapur harian, cocok untuk bekal kerja atau sarapan keluarga.',
    catatan: 'Simpan 5 slide panduan takaran, langkah panggang, dan tips tekstur lembut.'
  },
  {
    type: 'compare',
    kicker: 'PILIHAN BAHAN',
    judul: 'Beda Tekstur Tepung Terigu vs Oat Halus',
    blok: [
      { status: 'warn', label: 'Tepung Terigu Putih', judul: 'Serat Lebih Rendah & Cepat Menggumpal', isi: 'Membuat adonan cepat padat jika dipanggang ulang untuk stok beberapa hari.' },
      { status: 'ok', label: 'Rolled Oat Diblender', judul: 'Tekstur Lembut & Mengenyangkan Lebih Lama', isi: 'Menjaga kelembapan alami saat dipadukan dengan pisang matang dan telur.' }
    ],
    catatan: 'Gunakan pisang ambon atau cavendish berbintik cokelat sebagai pemanis alami.'
  },
  {
    type: 'produk',
    kicker: 'PANDUAN TAKARAN NUTRIBAKE',
    kategori: 'RESEP RUMAHAN SEHAT',
    nama_produk: 'Baked Banana Oat (4 Porsi)',
    spesifikasi: ['100g Rolled Oat', '2 Pisang Matang', '2 Butir Telur', '180°C · 22 Menit'],
    poin: [
      { label: 'PERSIAPAN SINGKAT', isi: 'Cukup haluskan pisang, aduk rata dengan telur, oat, dan sejumput kayu manis.' },
      { label: 'PENYIMPANAN MEAL PREP', isi: 'Tahan hingga 3 hari di wadah tertutup dalam kulkas dan siap dihangatkan sebentar.' }
    ],
    sumber: 'Catatan dapur NutriBake · Peralatan: loyang ukuran 20x10 cm'
  },
  {
    type: 'langkah',
    kicker: 'LANGKAH PANGGANG',
    judul: '3 Langkah Agar Bagian Tengah Tetap Lembap',
    langkah: [
      { judul: 'Panaskan Oven di 180°C Terlebih Dahulu', isi: 'Suhu stabil sejak awal membantu permukaan kecokelatan tanpa mengeringkan bagian dalam.' },
      { judul: 'Diamkan Adonan 5 Menit Sebelum Dipanggang', isi: 'Beri waktu agar serat oat menyerap cairan dari pisang dan susu.' },
      { judul: 'Lapisi Loyang dengan Kertas Baking', isi: 'Memudahkan potongan rapi tanpa perlu banyak olesan minyak tambahan.' }
    ]
  },
  {
    type: 'penutup',
    kicker: 'MEAL PREP HARIAN',
    judul: 'Siap Coba Menu Sarapan Minggu Ini?',
    ringkas: 'Simpan panduan ini agar lebih mudah menyiapkan camilan dan sarapan sehat di rumah.',
    cta_judul: 'Simpan Resep & Cek Peralatan Dapur di Bio',
    cta_sub: 'Temukan rekomendasi loyang, timbangan dapur, dan variasi menu sehat lainnya dari NutriBake.',
    kirim_data: 'Tulis di komentar: bahan sarapan favorit Anda untuk edisi resep berikutnya.'
  }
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
    forbidden_phrases: ['dijamin', '100%'],
    no_price_in_ads: false,
    safe_zone_profile: 'meta_default',
    default_vo: {}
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
    forbidden_phrases: Array.isArray(cfg.forbidden_phrases) ? [...cfg.forbidden_phrases] : [],
    no_price_in_ads: Boolean(cfg.no_price_in_ads),
    safe_zone_profile: cfg.safe_zone_profile || 'meta_default',
    default_vo: cfg.default_vo && typeof cfg.default_vo === 'object' ? cfg.default_vo : {}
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
  const [staticProjects, setStaticProjects] = useState([]);
  const [selectedStaticId, setSelectedStaticId] = useState(null);
  const [remotionProjects, setRemotionProjects] = useState([]);
  const [selectedRemotionId, setSelectedRemotionId] = useState(null);
  const [remotionPreviewRatio, setRemotionPreviewRatio] = useState('9:16');
  const [rejectTargetType, setRejectTargetType] = useState('carousel'); // 'carousel' | 'static' | 'remotion'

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

  // Create carousel modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creatingCarousel, setCreatingCarousel] = useState(false);
  const [createBrandId, setCreateBrandId] = useState('');
  const [createIdentityId, setCreateIdentityId] = useState('');
  const [createLayoutKey, setCreateLayoutKey] = useState('architectural_editorial_v1');
  const [createTitle, setCreateTitle] = useState('');
  const [createCaptionIg, setCreateCaptionIg] = useState('');
  const [createSlidesJson, setCreateSlidesJson] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3800);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [brandsRes, tplRes, idRes, projRes, staticRes, remotionRes] = await Promise.all([
        fetch('/api/v2/brand-profiles').then((r) => r.json()),
        fetch('/api/v2/carousels/templates').then((r) => r.json()),
        fetch('/api/v2/carousels/identities').then((r) => r.json()),
        fetch('/api/v2/carousels?limit=50').then((r) => r.json()),
        fetch('/api/v2/static-images?limit=50').then((r) => r.json()).catch(() => ({ success: true, items: [] })),
        fetch('/api/v2/remotion/videos?limit=50').then((r) => r.json()).catch(() => ({ success: true, items: [] }))
      ]);

      const loadedBrands = brandsRes?.brands || brandsRes?.data || [];
      const loadedTemplates = tplRes?.templates || [];
      const loadedIdentities = idRes?.identities || [];
      const loadedProjects = projRes?.items || [];
      const loadedStatics = staticRes?.items || [];
      const loadedRemotions = remotionRes?.items || [];

      if (idRes?.success === false) throw new Error(idRes.error || 'Gagal memuat Carousel Identities.');
      if (projRes?.success === false) throw new Error(projRes.error || 'Gagal memuat antrean carousel.');

      setBrands(loadedBrands);
      setTemplates(loadedTemplates);
      setIdentities(loadedIdentities);
      setProjects(loadedProjects);
      setStaticProjects(loadedStatics);
      setRemotionProjects(loadedRemotions);

      if (loadedProjects.length > 0 && !selectedProjectId) {
        setSelectedProjectId(loadedProjects[0].id);
      }
      if (loadedStatics.length > 0 && !selectedStaticId) {
        setSelectedStaticId(loadedStatics[0].id);
      }
      if (loadedRemotions.length > 0 && !selectedRemotionId) {
        setSelectedRemotionId(loadedRemotions[0].id);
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
  }, [selectedIdentityId, selectedProjectId, selectedStaticId, selectedRemotionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setRejectModalOpen(false);
        setLightboxIdx(null);
        setCreateModalOpen(false);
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

  const filteredStatics = useMemo(() => {
    return staticProjects.filter((p) => {
      if (filterBrand !== 'all' && p.brand_id !== filterBrand) return false;
      if (filterStatus !== 'all' && p.approval_status !== filterStatus) return false;
      return true;
    });
  }, [staticProjects, filterBrand, filterStatus]);

  const currentStatic = useMemo(() => {
    return filteredStatics.find((p) => p.id === selectedStaticId) || filteredStatics[0] || null;
  }, [filteredStatics, selectedStaticId]);

  const pendingStaticCount = useMemo(
    () => staticProjects.filter((p) => p.approval_status === 'pending_approval').length,
    [staticProjects]
  );

  const filteredRemotions = useMemo(() => {
    return remotionProjects.filter((p) => {
      if (filterBrand !== 'all' && p.brand_id !== filterBrand) return false;
      if (filterStatus !== 'all' && p.approval_status !== filterStatus) return false;
      return true;
    });
  }, [remotionProjects, filterBrand, filterStatus]);

  const currentRemotion = useMemo(() => {
    return filteredRemotions.find((p) => p.id === selectedRemotionId) || filteredRemotions[0] || null;
  }, [filteredRemotions, selectedRemotionId]);

  const pendingRemotionCount = useMemo(
    () => remotionProjects.filter((p) => p.approval_status === 'pending_approval').length,
    [remotionProjects]
  );

  const pendingCount = useMemo(
    () => projects.filter((p) => p.approval_status === 'pending_approval').length,
    [projects]
  );

  const wcagAudit = useMemo(() => validatePaletteWcagAA(identityForm.palette), [identityForm.palette]);

  const openCreateModal = () => {
    const preferredIdentity = identities.find((x) => x.identity_key === 'nutribake_id_v1') || identities[0] || null;
    const defaultBrand = preferredIdentity?.brand_id || brands[0]?.id || '';
    setCreateBrandId(defaultBrand);
    setCreateIdentityId(preferredIdentity?.id || '');
    setCreateLayoutKey(preferredIdentity?.default_layout_key || 'architectural_editorial_v1');
    setCreateTitle('Oatmeal Panggang Pisang Tanpa Gula Tambahan');
    setCreateCaptionIg(
      'Sarapan praktis dari bahan dapur harian. Geser 5 slide untuk takaran lengkap, perbandingan tepung vs oat, dan tips memanggang agar tetap lembap.\n\nSimpan resep ini untuk meal prep minggu depan.'
    );
    setCreateSlidesJson(JSON.stringify(NUTRIBAKE_SAMPLE_SLIDES, null, 2));
    setCreateModalOpen(true);
  };

  const handleCreateCarouselSubmit = async (e) => {
    e.preventDefault();
    let parsedSlides;
    try {
      parsedSlides = JSON.parse(createSlidesJson);
      if (!Array.isArray(parsedSlides)) throw new Error('Slides harus berupa JSON array.');
    } catch (parseErr) {
      showToast(`Format JSON slides tidak valid: ${parseErr.message}`);
      return;
    }
    setCreatingCarousel(true);
    try {
      const res = await fetch('/api/v2/carousels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_id: createBrandId,
          carousel_identity_id: createIdentityId || undefined,
          layout_template_key: createLayoutKey,
          title: createTitle.trim(),
          slides: parsedSlides,
          captions: {
            default: createCaptionIg.trim(),
            instagram: createCaptionIg.trim()
          }
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal merender carousel.');
      }
      await loadData();
      if (json.carousel_id) setSelectedProjectId(json.carousel_id);
      setActiveTab('approval');
      setCreateModalOpen(false);
      showToast(`Render selesai: ${json.media_urls?.length || 0} slide PNG + kontak.png siap ditinjau.`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setCreatingCarousel(false);
    }
  };

  const handleApproveOrRejectRemotion = async (action, reason = '') => {
    if (!currentRemotion) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/v2/remotion/videos/${encodeURIComponent(currentRemotion.id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(reason ? { reason } : {}) })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memperbarui status approval video Remotion.');
      }
      setRemotionProjects((prev) =>
        prev.map((item) => (item.id === currentRemotion.id ? { ...item, ...json.remotion_project } : item))
      );
      setRejectModalOpen(false);
      setRejectReason('');
      showToast(
        action === 'approve'
          ? 'Video Remotion disetujui. Siap untuk publikasi live atau ekspor Ad Creative Pack.'
          : 'Draf video Remotion ditolak beserta catatan revisi.'
      );
    } catch (err) {
      showToast(err.message);
    } finally {
      setApproving(false);
    }
  };

  const handleApproveOrRejectStatic = async (action, reason = '') => {
    if (!currentStatic) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/v2/static-images/${encodeURIComponent(currentStatic.id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(reason ? { reason } : {}) })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memperbarui status approval gambar statis.');
      }
      setStaticProjects((prev) =>
        prev.map((item) => (item.id === currentStatic.id ? { ...item, ...json.static_image } : item))
      );
      setRejectModalOpen(false);
      setRejectReason('');
      showToast(
        action === 'approve'
          ? 'Gambar statis disetujui. Siap untuk publikasi atau ekspor Ad Creative Pack.'
          : 'Draf gambar statis ditolak beserta catatan revisi.'
      );
    } catch (err) {
      showToast(err.message);
    } finally {
      setApproving(false);
    }
  };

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
          forbidden_phrases: identityForm.forbidden_phrases,
          no_price_in_ads: Boolean(identityForm.no_price_in_ads),
          safe_zone_profile: identityForm.safe_zone_profile || 'meta_default',
          ...(identityForm.default_vo && Object.keys(identityForm.default_vo).length > 0 ? { default_vo: identityForm.default_vo } : {})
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
  const createBrandIdentities = useMemo(
    () => identities.filter((i) => !createBrandId || i.brand_id === createBrandId),
    [identities, createBrandId]
  );

  const previewPalette = identityForm.palette || DEFAULT_CAROUSEL_PALETTE;
  const stripe1 = previewPalette.stripe_1 || previewPalette.dark_accent;
  const stripe2 = previewPalette.stripe_2 || previewPalette.dark_accent_2 || previewPalette.dark_bg;
  const stripe3 = previewPalette.stripe_3 || previewPalette.dark_bg;

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content page-content-responsive">
        <div className="page-container" style={{ maxWidth: '1120px' }}>
          <div className={`page-header ${styles.headerRow}`}>
            <div>
              <h2>Carousel Studio</h2>
              <p>
                Tinjau contact sheet hasil render sebelum publikasi Repliz album berjalan, dan kelola identitas warna serta pagar klaim per brand.
              </p>
            </div>
            <div className={styles.headerActions}>
              <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
                {loading ? 'Memuat...' : 'Muat Ulang'}
              </button>
              <button type="button" className="btn btn-primary" onClick={openCreateModal} disabled={loading}>
                + Buat &amp; Render Carousel
              </button>
            </div>
          </div>

          <div className={styles.tabBar} role="tablist" aria-label="Tab Carousel Studio">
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
              aria-selected={activeTab === 'static_approval'}
              className={`${styles.tabBtn} ${activeTab === 'static_approval' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('static_approval')}
            >
              <span>Gambar Statis &amp; Iklan</span>
              <span className={styles.tabCount}>{pendingStaticCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'remotion_approval'}
              className={`${styles.tabBtn} ${activeTab === 'remotion_approval' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('remotion_approval')}
            >
              <span>Video Remotion</span>
              <span className={styles.tabCount}>{pendingRemotionCount}</span>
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
              <button type="button" className="btn btn-primary" onClick={loadData}>
                Coba Lagi
              </button>
            </div>
          )}

          {!loading && !error && activeTab === 'approval' && (
            <section aria-label="Antrean Approval Carousel" className={styles.verticalStack}>
              <div className={styles.filterBar}>
                <div className={`${styles.field} ${styles.filterField}`}>
                  <label htmlFor="filterCarouselBrand">Brand</label>
                  <select
                    id="filterCarouselBrand"
                    className="form-select"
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
                    className="form-select"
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
                    Buat carousel baru lewat tombol <strong>+ Buat &amp; Render Carousel</strong> atau agen MCP (<code>cf_create_carousel</code>).
                  </p>
                  <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                    + Buat &amp; Render Carousel
                  </button>
                </div>
              ) : (
                <div className={styles.verticalStack}>
                  {/* BLOK 1: DAFTAR DRAF VERTIKAL */}
                  <section className={styles.panel} aria-label="Daftar draf carousel">
                    <div className={styles.panelHead}>
                      <h3>1. Pilih Draf Carousel</h3>
                      <span className={`${styles.badge} ${styles.badgeInfo}`}>{filteredProjects.length} draf</span>
                    </div>
                    <div className={styles.queueListVertical}>
                      {filteredProjects.map((proj) => {
                        const st = getStatusBadge(proj.approval_status);
                        const isActive = currentProject?.id === proj.id;
                        const slideCount = Array.isArray(proj.media_urls_json) ? proj.media_urls_json.length : 0;
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            aria-pressed={isActive}
                            className={`${styles.queueRowCard} ${isActive ? styles.queueRowCardActive : ''}`}
                            onClick={() => setSelectedProjectId(proj.id)}
                          >
                            <span className={styles.queueRowLeft}>
                              {proj.identity_logo_url && (
                                <span className={styles.logoTileMd}>
                                  <img
                                    src={proj.identity_logo_url}
                                    width={32}
                                    height={32}
                                    alt={`Logo ${proj.identity_label || proj.brand_name || 'Brand'}`}
                                  />
                                </span>
                              )}
                              <span className={styles.queueRowText}>
                                <span className={styles.queueRowBrand}>
                                  {proj.identity_label || proj.brand_name || proj.brand_id}
                                </span>
                                <span className={styles.queueRowTitle}>{proj.title}</span>
                              </span>
                            </span>
                            <span className={styles.queueRowRight}>
                              <span>{slideCount} slide</span>
                              <span>{proj.layout_template_key}</span>
                              <span className={`${styles.badge} ${st.cls}`}>{st.label}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* BLOK 2: PREVIEW & KEPUTUSAN PUBLIKASI */}
                  {currentProject && (
                    <article className={`${styles.panel} ${styles.panelElevated}`}>
                      <div className={styles.panelHead}>
                        <h3>2. Preview Contact Sheet &amp; Keputusan Publikasi</h3>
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
                            className={`btn ${styles.btnReject}`}
                            disabled={approving}
                            onClick={() => {
                              setRejectTargetType('carousel');
                              setRejectModalOpen(true);
                            }}
                          >
                            Tolak dengan Catatan
                          </button>
                          <button
                            type="button"
                            className={`btn ${styles.btnApprove}`}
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

          {!loading && !error && activeTab === 'static_approval' && (
            <section aria-label="Antrean Approval Gambar Statis" className={styles.verticalStack}>
              <div className={styles.filterBar}>
                <div className={`${styles.field} ${styles.filterField}`}>
                  <label htmlFor="filterStaticBrand">Brand</label>
                  <select
                    id="filterStaticBrand"
                    className="form-select"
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
                  <label htmlFor="filterStaticStatus">Status Approval</label>
                  <select
                    id="filterStaticStatus"
                    className="form-select"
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

              {filteredStatics.length === 0 ? (
                <div className={styles.stateCard}>
                  <h2>Belum ada draf gambar statis untuk filter ini</h2>
                  <p>
                    Render gambar iklan atau post tunggal melalui MCP (<code>cf_create_static_image</code>) untuk ditinjau di sini sebelum diekspor atau dipublikasikan.
                  </p>
                </div>
              ) : (
                <div className={styles.verticalStack}>
                  <section className={styles.panel} aria-label="Daftar antrean gambar statis">
                    <div className={styles.panelHead}>
                      <h2>1. Daftar Draf Gambar Statis ({filteredStatics.length})</h2>
                    </div>
                    <div className={styles.queueListVertical}>
                      {filteredStatics.map((item) => {
                        const badge = getStatusBadge(item.approval_status);
                        const selected = currentStatic?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedStaticId(item.id)}
                            className={`${styles.queueRowCard} ${selected ? styles.queueRowCardActive : ''}`}
                          >
                            <span className={styles.queueRowMain}>
                              <span className={styles.queueRowTitle}>{item.title}</span>
                              <span className={styles.queueRowBrand}>
                                {item.brand_name || item.brand_id} · {item.layout_template_key} · {item.aspect_ratio} · {item.purpose}
                              </span>
                            </span>
                            <span className={styles.queueRowRight}>
                              {item.angle_tag && <span>{item.angle_tag}</span>}
                              <span className={`${styles.badge} ${badge.cls}`}>{badge.label}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {currentStatic && (
                    <article className={`${styles.panel} ${styles.panelElevated}`} aria-label="Detail preview dan approval gambar statis">
                      <div className={styles.panelHead}>
                        <div>
                          <h2>2. {currentStatic.title}</h2>
                          <div className={styles.metaText}>
                            {currentStatic.id} · {currentStatic.layout_template_key} · {currentStatic.aspect_ratio} · {currentStatic.purpose}
                            {currentStatic.product_name ? ` · Produk: ${currentStatic.product_name}` : ''}
                          </div>
                        </div>
                        <span className={`${styles.badge} ${getStatusBadge(currentStatic.approval_status).cls}`}>
                          {getStatusBadge(currentStatic.approval_status).label}
                        </span>
                      </div>

                      <div className={styles.previewBody}>
                        {currentStatic.media_url ? (
                          <div style={{ display: 'flex', justifyContent: 'center' }}>
                            <img
                              src={currentStatic.media_url}
                              alt={`Preview ${currentStatic.title}`}
                              style={{
                                maxWidth: '100%',
                                maxHeight: '640px',
                                width: 'auto',
                                height: 'auto',
                                borderRadius: 'var(--radius-sm, 8px)',
                                border: '1px solid var(--border-subtle)',
                                objectFit: 'contain'
                              }}
                            />
                          </div>
                        ) : (
                          <div className={styles.stateCard}>
                            <p>File gambar belum tersedia untuk item ini.</p>
                          </div>
                        )}

                        {currentStatic.caption && (
                          <div className={styles.captionBox}>
                            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{currentStatic.caption}</p>
                          </div>
                        )}

                        {currentStatic.rejection_reason && currentStatic.approval_status === 'rejected' && (
                          <div className={styles.stateCard} role="alert">
                            <strong>Alasan Penolakan:</strong> {currentStatic.rejection_reason}
                          </div>
                        )}
                      </div>

                      <div className={styles.actionBar}>
                        <span className={styles.gateNote}>
                          Wajib berstatus Disetujui sebelum publikasi live atau ekspor Ad Creative Pack (`cf_export_ad_pack`).
                        </span>
                        <div className={styles.actionButtons}>
                          <button
                            type="button"
                            className={`btn ${styles.btnReject}`}
                            disabled={approving}
                            onClick={() => {
                              setRejectTargetType('static');
                              setRejectModalOpen(true);
                            }}
                          >
                            Tolak
                          </button>
                          <button
                            type="button"
                            className={`btn ${styles.btnApprove}`}
                            disabled={approving || currentStatic.approval_status === 'approved'}
                            onClick={() => handleApproveOrRejectStatic('approve')}
                          >
                            {currentStatic.approval_status === 'approved' ? 'Sudah Disetujui' : 'Setujui'}
                          </button>
                        </div>
                      </div>
                    </article>
                  )}
                </div>
              )}
            </section>
          )}

          {!loading && !error && activeTab === 'remotion_approval' && (
            <section aria-label="Antrean Approval Video Remotion" className={styles.verticalStack}>
              <div className={styles.filterBar}>
                <div className={`${styles.field} ${styles.filterField}`}>
                  <label htmlFor="filterRemotionBrand">Brand</label>
                  <select
                    id="filterRemotionBrand"
                    className="form-select"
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
                  <label htmlFor="filterRemotionStatus">Status Approval</label>
                  <select
                    id="filterRemotionStatus"
                    className="form-select"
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

              {filteredRemotions.length === 0 ? (
                <div className={styles.stateCard}>
                  <h2>Belum ada proyek video Remotion untuk filter ini</h2>
                  <p>
                    Antrekan render video melalui MCP (<code>cf_create_remotion_video</code>) untuk melihat progres FIFO, contact sheet <code>kontak-video.png</code>, preview MP4 9:16 &amp; 4:5, dan approval di sini.
                  </p>
                </div>
              ) : (
                <div className={styles.verticalStack}>
                  <section className={styles.panel} aria-label="Daftar antrean video Remotion">
                    <div className={styles.panelHead}>
                      <h2>1. Antrean Render &amp; Approval Remotion ({filteredRemotions.length})</h2>
                    </div>
                    <div className={styles.queueListVertical}>
                      {filteredRemotions.map((item) => {
                        const badge = getStatusBadge(item.approval_status);
                        const selected = currentRemotion?.id === item.id;
                        const ratios = Array.isArray(item.aspect_ratios_json) ? item.aspect_ratios_json.join(' + ') : '9:16';
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedRemotionId(item.id);
                              const firstRatio = Array.isArray(item.aspect_ratios_json) && item.aspect_ratios_json[0]
                                ? item.aspect_ratios_json[0]
                                : '9:16';
                              setRemotionPreviewRatio(firstRatio);
                            }}
                            className={`${styles.queueRowCard} ${selected ? styles.queueRowCardActive : ''}`}
                          >
                            <span className={styles.queueRowMain}>
                              <span className={styles.queueRowTitle}>{item.title}</span>
                              <span className={styles.queueRowBrand}>
                                {item.brand_name || item.brand_id} · {item.composition_key} · {ratios} · vo:{item.vo_mode}
                              </span>
                            </span>
                            <span className={styles.queueRowRight}>
                              <span className={styles.badge}>
                                {item.render_status === 'rendering'
                                  ? `Rendering ${item.render_progress_pct || 0}%`
                                  : item.render_status}
                              </span>
                              <span className={`${styles.badge} ${badge.cls}`}>{badge.label}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {currentRemotion && (() => {
                    const outUrls = currentRemotion.output_urls_json && typeof currentRemotion.output_urls_json === 'object'
                      ? currentRemotion.output_urls_json
                      : {};
                    const availableRatios = Object.keys(outUrls);
                    const activeRatio = availableRatios.includes(remotionPreviewRatio)
                      ? remotionPreviewRatio
                      : (availableRatios[0] || '9:16');
                    const activeVideoUrl = outUrls[activeRatio] || '';

                    return (
                      <article className={`${styles.panel} ${styles.panelElevated}`} aria-label="Detail preview dan approval video Remotion">
                        <div className={styles.panelHead}>
                          <div>
                            <h2>2. {currentRemotion.title}</h2>
                            <div className={styles.metaText}>
                              {currentRemotion.id} · {currentRemotion.composition_key} · render: {currentRemotion.render_status} ({currentRemotion.render_progress_pct || 0}%)
                              {currentRemotion.product_name ? ` · Produk: ${currentRemotion.product_name}` : ''}
                            </div>
                          </div>
                          <span className={`${styles.badge} ${getStatusBadge(currentRemotion.approval_status).cls}`}>
                            {getStatusBadge(currentRemotion.approval_status).label}
                          </span>
                        </div>

                        <div className={styles.previewBody}>
                          {currentRemotion.render_status === 'failed' && currentRemotion.render_error && (
                            <div className={styles.stateCard} role="alert">
                              <strong>Render Gagal:</strong> {currentRemotion.render_error}
                            </div>
                          )}

                          {availableRatios.length > 0 ? (
                            <>
                              <div className={styles.tabBar} style={{ marginBottom: 14 }}>
                                {availableRatios.map((rKey) => (
                                  <button
                                    key={rKey}
                                    type="button"
                                    className={`${styles.tabBtn} ${activeRatio === rKey ? styles.tabBtnActive : ''}`}
                                    onClick={() => setRemotionPreviewRatio(rKey)}
                                  >
                                    Rasio {rKey}
                                  </button>
                                ))}
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'center' }}>
                                <video
                                  key={activeVideoUrl}
                                  src={activeVideoUrl}
                                  controls
                                  playsInline
                                  style={{
                                    maxWidth: '100%',
                                    maxHeight: '580px',
                                    borderRadius: 'var(--radius-sm, 8px)',
                                    border: '1px solid var(--border-subtle)',
                                    background: 'var(--surface-raised)'
                                  }}
                                />
                              </div>
                            </>
                          ) : (
                            <div className={styles.stateCard}>
                              <p>
                                {currentRemotion.render_status === 'rendered'
                                  ? 'File MP4 belum tersedia.'
                                  : `Status antrean FIFO: ${currentRemotion.render_status} (${currentRemotion.render_progress_pct || 0}%). Klik Muat Ulang untuk memantau progres.`}
                              </p>
                            </div>
                          )}

                          {currentRemotion.contact_sheet_url && (
                            <div style={{ marginTop: 18 }}>
                              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                                Contact Sheet Adegan (kontak-video.png)
                              </div>
                              <img
                                src={currentRemotion.contact_sheet_url}
                                alt={`Contact sheet ${currentRemotion.title}`}
                                style={{
                                  maxWidth: '100%',
                                  height: 'auto',
                                  borderRadius: 'var(--radius-sm, 8px)',
                                  border: '1px solid var(--border-subtle)'
                                }}
                              />
                            </div>
                          )}

                          {currentRemotion.rejection_reason && currentRemotion.approval_status === 'rejected' && (
                            <div className={styles.stateCard} role="alert" style={{ marginTop: 14 }}>
                              <strong>Alasan Penolakan:</strong> {currentRemotion.rejection_reason}
                            </div>
                          )}
                        </div>

                        <div className={styles.actionBar}>
                          <span className={styles.gateNote}>
                            Wajib berstatus Disetujui sebelum publikasi live atau ekspor Ad Creative Pack (`cf_export_ad_pack`).
                          </span>
                          <div className={styles.actionButtons}>
                            <button
                              type="button"
                              className={`btn ${styles.btnReject}`}
                              disabled={approving}
                              onClick={() => {
                                setRejectTargetType('remotion');
                                setRejectModalOpen(true);
                              }}
                            >
                              Tolak
                            </button>
                            <button
                              type="button"
                              className={`btn ${styles.btnApprove}`}
                              disabled={approving || currentRemotion.render_status !== 'rendered' || currentRemotion.approval_status === 'approved'}
                              onClick={() => handleApproveOrRejectRemotion('approve')}
                            >
                              {currentRemotion.approval_status === 'approved' ? 'Sudah Disetujui' : 'Setujui'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })()}
                </div>
              )}
            </section>
          )}

          {!loading && !error && activeTab === 'identities' && (
            <section aria-label="Kelola Carousel Identities" className={styles.verticalStack}>
              {/* BLOK 1: PILIH IDENTITAS BRAND */}
              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h3>1. Pilih Identitas Brand</h3>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setSelectedIdentityId(null);
                      setIdentityForm(buildEmptyIdentityForm(brands[0]?.id || ''));
                    }}
                  >
                    + Tambah Identitas Baru
                  </button>
                </div>
                <div className={styles.queueListVertical}>
                  {identities.length === 0 ? (
                    <p style={{ padding: 12, margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      Belum ada Carousel Identity di tenant ini.
                    </p>
                  ) : (
                    identities.map((idObj) => {
                      const isSelected = selectedIdentityId === idObj.id;
                      const pass = idObj.wcag_audit?.passed !== false;
                      const phraseCount = Array.isArray(idObj.config_json?.forbidden_phrases)
                        ? idObj.config_json.forbidden_phrases.length
                        : 0;
                      return (
                        <button
                          key={idObj.id}
                          type="button"
                          aria-pressed={isSelected}
                          className={`${styles.queueRowCard} ${isSelected ? styles.queueRowCardActive : ''}`}
                          onClick={() => {
                            setSelectedIdentityId(idObj.id);
                            setIdentityForm(identityToForm(idObj));
                          }}
                        >
                          <span className={styles.queueRowLeft}>
                            {idObj.logo_url && (
                              <span className={styles.logoTileMd}>
                                <img src={idObj.logo_url} width={32} height={32} alt={`Logo ${idObj.label}`} />
                              </span>
                            )}
                            <span className={styles.queueRowText}>
                              <span className={styles.queueRowBrand}>{idObj.identity_key}</span>
                              <span className={styles.queueRowTitle}>
                                {idObj.label}
                                {idObj.config_json?.tagline ? ` · ${idObj.config_json.tagline}` : ''}
                              </span>
                            </span>
                          </span>
                          <span className={styles.queueRowRight}>
                            <span>{phraseCount} frasa terlarang</span>
                            <span>v{idObj.version || 1}</span>
                            <span className={`${styles.badge} ${pass ? styles.badgeApproved : styles.badgeRejected}`}>
                              {pass ? 'AA Lulus' : 'Cek Kontras'}
                            </span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>

              {/* BLOK 2: FORM PENGATURAN CAROUSEL IDENTITY */}
              <form className={`${styles.panel} ${styles.panelElevated}`} onSubmit={handleSaveIdentity}>
                <div className={styles.panelHead}>
                  <h3>2. {identityForm.id ? 'Pengaturan Logo, Palet & Pagar Klaim' : 'Buat Carousel Identity Baru'}</h3>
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
                        className="form-input"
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
                        className="form-input"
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
                        className={`form-input ${styles.hexInput}`}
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
                        className="form-select"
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
                        className="form-select"
                        value={identityForm.default_layout_key}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, default_layout_key: e.target.value }))}
                      >
                        {(templates.length > 0 ? templates : [{ key: 'architectural_editorial_v1', aspect_ratio: '4:5' }]).map((t) => (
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
                        className="form-input"
                        value={identityForm.tagline}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, tagline: e.target.value }))}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="idEntityInput">Entitas Footer</label>
                      <input
                        id="idEntityInput"
                        type="text"
                        className="form-input"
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
                                className={`form-input ${styles.hexInput}`}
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
                        className="form-input"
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
                      <button type="button" className="btn btn-secondary" onClick={handleAddPhrase}>
                        Tambah
                      </button>
                    </div>
                  </div>

                  <div className={styles.formGrid2}>
                    <div className={styles.field}>
                      <label htmlFor="idSafeZoneSelect">Profil Safe-Zone (9:16 &amp; Ads)</label>
                      <select
                        id="idSafeZoneSelect"
                        className="form-select"
                        value={identityForm.safe_zone_profile || 'meta_default'}
                        onChange={(e) => setIdentityForm((prev) => ({ ...prev, safe_zone_profile: e.target.value }))}
                      >
                        <option value="meta_default">Meta Default Safe Zone</option>
                        <option value="strict_reels">Strict Reels / Story Safe Zone</option>
                      </select>
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="idNoPriceCheckbox">Aturan Iklan Berbayar</label>
                      <label
                        htmlFor="idNoPriceCheckbox"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          minHeight: '44px',
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-sm, 8px)',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--surface-raised)',
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          id="idNoPriceCheckbox"
                          type="checkbox"
                          checked={Boolean(identityForm.no_price_in_ads)}
                          onChange={(e) => setIdentityForm((prev) => ({ ...prev, no_price_in_ads: e.target.checked }))}
                        />
                        <span>Larang nominal harga di gambar iklan (`no_price_in_ads`)</span>
                      </label>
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
                    className="btn btn-primary"
                    disabled={savingIdentity || !wcagAudit.passed}
                  >
                    {savingIdentity ? 'Menyimpan...' : 'Simpan Identitas'}
                  </button>
                </div>
              </form>

              {/* BLOK 3: AUDIT KONTRAS WCAG AA & PREVIEW SLIDE */}
              <section className={styles.panel} aria-label="Audit kontras WCAG AA dan preview slide">
                <div className={styles.panelHead}>
                  <h3>3. Audit Kontras WCAG AA (&gt;= 4.5:1) &amp; Preview Slide</h3>
                </div>
                <div className={styles.formSection}>
                  <div className={styles.wcagGrid}>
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

                  <div className={styles.field}>
                    <label>Preview Langsung (Cover Gelap &amp; Edukasi Terang)</label>
                    <div className={styles.livePreviewRow}>
                      <div
                        className={styles.miniSlide}
                        style={{ background: previewPalette.dark_bg, color: '#FFFFFF' }}
                      >
                        <div className={styles.miniRibbon}>
                          <span style={{ background: stripe1 }} />
                          <span style={{ background: stripe2 }} />
                          <span style={{ background: stripe3 }} />
                        </div>
                        <div className={styles.miniTop}>
                          <div className={styles.miniBrandRow}>
                            {identityForm.logo_url && (
                              <span className={styles.miniLogoTile}>
                                <img src={identityForm.logo_url} width={18} height={18} alt="Logo preview gelap" />
                              </span>
                            )}
                            <span className={styles.miniWordmark}>{identityForm.label || 'BRAND'}</span>
                          </div>
                          <span style={{ fontSize: '0.54rem', color: previewPalette.dark_accent, fontWeight: 700 }}>
                            01 / 05
                          </span>
                        </div>
                        <div className={styles.miniContent}>
                          <div className={styles.miniKicker} style={{ color: previewPalette.dark_accent }}>
                            COVER
                          </div>
                          <div className={styles.miniTitle}>{identityForm.tagline || 'Judul Utama Carousel'}</div>
                          <div
                            className={styles.miniCta}
                            style={{ background: previewPalette.dark_accent, color: previewPalette.dark_accent_ink }}
                          >
                            {identityForm.default_cta_title || 'Simpan & Cek Bio'}
                          </div>
                        </div>
                        <div className={styles.miniFoot} style={{ color: previewPalette.dark_accent }}>
                          <span>4:5</span>
                          <span>Geser &rarr;</span>
                        </div>
                      </div>

                      <div
                        className={styles.miniSlide}
                        style={{ background: previewPalette.paper_bg, color: previewPalette.ink }}
                      >
                        <div className={styles.miniRibbon}>
                          <span style={{ background: stripe1 }} />
                          <span style={{ background: stripe2 }} />
                          <span style={{ background: stripe3 }} />
                        </div>
                        <div className={styles.miniTop}>
                          <div className={styles.miniBrandRow}>
                            {identityForm.logo_url && (
                              <span className={styles.miniLogoTile}>
                                <img src={identityForm.logo_url} width={18} height={18} alt="Logo preview terang" />
                              </span>
                            )}
                            <span className={styles.miniWordmark}>{identityForm.label || 'BRAND'}</span>
                          </div>
                          <span style={{ fontSize: '0.54rem', color: previewPalette.muted, fontWeight: 700 }}>
                            02 / 05
                          </span>
                        </div>
                        <div className={styles.miniContent}>
                          <div className={styles.miniKicker} style={{ color: previewPalette.light_accent }}>
                            EDUKASI
                          </div>
                          <div className={styles.miniTitle}>Perbandingan &amp; Langkah</div>
                          <div
                            className={styles.miniCard}
                            style={{
                              border: `1px solid ${previewPalette.line || '#CBD5E1'}`,
                              color: previewPalette.muted
                            }}
                          >
                            Kontras teks dan latar diuji otomatis memenuhi WCAG AA (&gt;= 4.5:1).
                          </div>
                        </div>
                        <div className={styles.miniFoot} style={{ color: previewPalette.muted }}>
                          <span>4:5</span>
                          <span>Geser &rarr;</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </section>
          )}
        </div>
      </main>

      {createModalOpen && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="createCarouselTitle">
          <div className={styles.modalDialog}>
            <div className={styles.modalHead}>
              <h2 id="createCarouselTitle">Buat &amp; Render Carousel</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateModalOpen(false)}>
                Tutup
              </button>
            </div>
            <form onSubmit={handleCreateCarouselSubmit}>
              <div className={styles.modalBody}>
                <div className={styles.formGrid2}>
                  <div className={styles.field}>
                    <label htmlFor="createBrandSelect">Brand</label>
                    <select
                      id="createBrandSelect"
                      required
                      className="form-select"
                      value={createBrandId}
                      onChange={(e) => {
                        const nextBrand = e.target.value;
                        setCreateBrandId(nextBrand);
                        const match = identities.find((i) => i.brand_id === nextBrand);
                        setCreateIdentityId(match?.id || '');
                        if (match?.default_layout_key) setCreateLayoutKey(match.default_layout_key);
                      }}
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
                    <label htmlFor="createIdentitySelect">Carousel Identity</label>
                    <select
                      id="createIdentitySelect"
                      className="form-select"
                      value={createIdentityId}
                      onChange={(e) => setCreateIdentityId(e.target.value)}
                    >
                      <option value="">Otomatis (Default Brand)</option>
                      {createBrandIdentities.map((idObj) => (
                        <option key={idObj.id} value={idObj.id}>
                          {idObj.label} ({idObj.identity_key})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={styles.formGrid2}>
                  <div className={styles.field}>
                    <label htmlFor="createTitleInput">Judul Carousel</label>
                    <input
                      id="createTitleInput"
                      type="text"
                      required
                      className="form-input"
                      value={createTitle}
                      onChange={(e) => setCreateTitle(e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="createLayoutSelect">Layout Template</label>
                    <select
                      id="createLayoutSelect"
                      className="form-select"
                      value={createLayoutKey}
                      onChange={(e) => setCreateLayoutKey(e.target.value)}
                    >
                      {(templates.length > 0 ? templates : [{ key: 'architectural_editorial_v1' }]).map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.key}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor="createCaptionInput">Caption Instagram / Default</label>
                  <textarea
                    id="createCaptionInput"
                    className="form-textarea"
                    value={createCaptionIg}
                    onChange={(e) => setCreateCaptionIg(e.target.value)}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="createSlidesTextarea">Naskah Slides JSON (2 sampai 5 slide)</label>
                  <textarea
                    id="createSlidesTextarea"
                    required
                    className={`form-textarea ${styles.codeTextarea}`}
                    value={createSlidesJson}
                    onChange={(e) => setCreateSlidesJson(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.modalFoot}>
                <button type="button" className="btn btn-secondary" onClick={() => setCreateModalOpen(false)}>
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={creatingCarousel}>
                  {creatingCarousel ? 'Merender PNG...' : 'Render Carousel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rejectModalOpen && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="rejectDialogTitle">
          <div className={styles.modalDialog}>
            <div className={styles.modalHead}>
              <h2 id="rejectDialogTitle">
                {rejectTargetType === 'static'
                  ? 'Tolak Draf Gambar Statis'
                  : (rejectTargetType === 'remotion' ? 'Tolak Video Remotion' : 'Tolak Draf Carousel')}
              </h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejectModalOpen(false)}>
                Tutup
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (rejectReason.trim()) {
                  if (rejectTargetType === 'static') {
                    handleApproveOrRejectStatic('reject', rejectReason.trim());
                  } else if (rejectTargetType === 'remotion') {
                    handleApproveOrRejectRemotion('reject', rejectReason.trim());
                  } else {
                    handleApproveOrReject('reject', rejectReason.trim());
                  }
                }
              }}
            >
              <div className={styles.modalBody}>
                <div className={styles.field}>
                  <label htmlFor="rejectReasonTextarea">Catatan revisi</label>
                  <textarea
                    id="rejectReasonTextarea"
                    className="form-textarea"
                    required
                    value={rejectReason}
                    placeholder="Jelaskan slide atau klaim yang perlu diperbaiki..."
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.modalFoot}>
                <button type="button" className="btn btn-secondary" onClick={() => setRejectModalOpen(false)}>
                  Batal
                </button>
                <button type="submit" className={`btn ${styles.btnReject}`} disabled={approving}>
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
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLightboxIdx(null)}>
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
                className="btn btn-secondary"
                disabled={lightboxIdx === 0}
                onClick={() => setLightboxIdx((i) => Math.max(0, i - 1))}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className="btn btn-secondary"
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
