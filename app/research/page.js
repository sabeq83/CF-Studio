'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../components/Sidebar';
import styles from './research.module.css';
import {
  buildExtensionStartBatchPayload,
  parseResearchCsvText,
  sendExtensionMessage,
  validateCopyDraftClient
} from '../../lib/research-client-helpers';
import { buildResearchReportRows } from '../../lib/research-report-csv';

const EXT_ID_STORAGE_KEY = 'cf_research_v2_extension_id';

function statusBadgeMeta(status) {
  switch (status) {
    case 'awaiting_pre_studio':
      return { label: 'Menunggu Pre-Studio', cls: styles.badgeWarning };
    case 'processing_studio':
      return { label: 'Proses G-Labs / Studio', cls: styles.badgeInfo };
    case 'ready_for_review':
      return { label: 'Siap Review Akhir', cls: styles.badgeSuccess };
    case 'published':
      return { label: 'Masuk Katalog', cls: styles.badgeSuccess };
    case 'failed':
      return { label: 'Gagal', cls: styles.badgeDanger };
    case 'scraping':
      return { label: 'Scraping', cls: styles.badgeInfo };
    default:
      return { label: status || 'Baru', cls: styles.badge };
  }
}

function resolveDisplayPhotoUrl(item, useClean = false) {
  if (!item) return null;
  if (useClean) {
    if (item.clean_photo_proxy_url) return item.clean_photo_proxy_url;
    if (item.clean_photo_url && /^https?:\/\//.test(item.clean_photo_url)) return item.clean_photo_url;
  }
  if (item.active_source_proxy_url) return item.active_source_proxy_url;
  if (item.uploaded_photo_proxy_url) return item.uploaded_photo_proxy_url;
  if (item.raw_photo_proxy_url) return item.raw_photo_proxy_url;
  const gallery = Array.isArray(item.gallery_urls) ? item.gallery_urls : [];
  if (item.selected_photo_source === 'gallery' && gallery[item.selected_photo_index]) {
    return gallery[item.selected_photo_index];
  }
  return item.raw_photo_url || gallery[0] || null;
}

export default function ProductResearchPage() {
  // 1. Extension connection state
  const [extensionId, setExtensionId] = useState('');
  const [extState, setExtState] = useState({
    connected: false,
    version: '',
    busy: false,
    activeBatchId: null,
    error: ''
  });
  const [showGuide, setShowGuide] = useState(false);
  const [showBridgeEditor, setShowBridgeEditor] = useState(false);
  const [createCollapsed, setCreateCollapsed] = useState(false);
  const [showIdleMonitor, setShowIdleMonitor] = useState(false);
  const [zoomModal, setZoomModal] = useState(null);
  const zoomTriggerRef = useRef(null);

  // 2. Tenant, Brand & Create Batch form state
  const [tenants, setTenants] = useState([]);
  const [activeTenantId, setActiveTenantId] = useState('');
  const [brands, setBrands] = useState([]);
  const [brandId, setBrandId] = useState('');
  const [executionMode, setExecutionMode] = useState('manual_review');
  const [inputMode, setInputMode] = useState('keywords');
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRows, setCsvRows] = useState([]);
  const [csvFilename, setCsvFilename] = useState('');
  const [column, setColumn] = useState('');
  const [labelColumn, setLabelColumn] = useState('');
  const [marketplace, setMarketplace] = useState('shopee');
  const [limit, setLimit] = useState(3);
  const [delaySeconds, setDelaySeconds] = useState(8);
  const [sort, setSort] = useState('terlaris');
  const [sellerType, setSellerType] = useState('all');
  const [extraCommission, setExtraCommission] = useState(true);
  const [createAffiliateLink, setCreateAffiliateLink] = useState(true);
  const [aiCopy, setAiCopy] = useState(true);
  const [tag1, setTag1] = useState('');
  const [batchName, setBatchName] = useState('');
  const [submittingBatch, setSubmittingBatch] = useState(false);

  // 3. Live extension monitor state
  const [extJob, setExtJob] = useState(null);

  // 4. Batches & Review state
  const [batches, setBatches] = useState([]);
  const [activeBatchId, setActiveBatchId] = useState('');
  const [activeBatch, setActiveBatch] = useState(null);
  const [items, setItems] = useState([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pageError, setPageError] = useState('');
  const [startingStudio, setStartingStudio] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [busyItemId, setBusyItemId] = useState('');
  const [reportScope, setReportScope] = useState('valid');
  const [downloadingCsv, setDownloadingCsv] = useState(false);

  // Regenerate Studio modal
  const [regenModalItem, setRegenModalItem] = useState(null);
  const [regenGalleryIdx, setRegenGalleryIdx] = useState(0);
  const [regenFile, setRegenFile] = useState(null);
  const [regenNote, setRegenNote] = useState('');
  const [regenBusy, setRegenBusy] = useState(false);

  // Inline edits buffer
  const [draftEdits, setDraftEdits] = useState({});
  const [noteEdits, setNoteEdits] = useState({});
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);

  const notify = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 4000);
  }, []);

  const openZoomModal = useCallback((title, frames, triggerEl = null) => {
    zoomTriggerRef.current = triggerEl;
    setZoomModal({ title, frames });
  }, []);

  const closeZoomModal = useCallback(() => {
    setZoomModal(null);
    if (zoomTriggerRef.current && typeof zoomTriggerRef.current.focus === 'function') {
      zoomTriggerRef.current.focus();
    }
    zoomTriggerRef.current = null;
  }, []);

  useEffect(() => {
    if (!zoomModal && !regenModalItem) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (zoomModal) closeZoomModal();
        else if (regenModalItem) setRegenModalItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomModal, regenModalItem, closeZoomModal]);

  // Load saved Extension ID
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(EXT_ID_STORAGE_KEY) || '';
    if (saved) setExtensionId(saved);
  }, []);

  const pingExtension = useCallback(async (idOverride = null, silent = false) => {
    const targetId = String(idOverride ?? extensionId).trim();
    if (!targetId) {
      setExtState({ connected: false, version: '', busy: false, activeBatchId: null, error: 'Extension ID belum diisi.' });
      return null;
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(EXT_ID_STORAGE_KEY, targetId);
    }
    try {
      const res = await sendExtensionMessage(targetId, { type: 'ping' });
      setExtState({
        connected: true,
        version: res.version || '2.0.0',
        busy: Boolean(res.busy),
        activeBatchId: res.activeBatchId || null,
        error: ''
      });
      setShowBridgeEditor(false);
      if (!silent) notify(`Terhubung ke CF_Extension_v2 v${res.version || '2.0.0'}.`);
      return res;
    } catch (err) {
      setExtState({
        connected: false,
        version: '',
        busy: false,
        activeBatchId: null,
        error: err.message
      });
      if (!silent) notify(`Gagal terhubung: ${err.message}`);
      return null;
    }
  }, [extensionId, notify]);

  const pollExtensionState = useCallback(async () => {
    const targetId = String(extensionId || '').trim();
    if (!targetId) return;
    try {
      const res = await sendExtensionMessage(targetId, { type: 'getState' });
      if (res?.job) setExtJob(res.job);
    } catch {
      // Ignore transient polling errors when extension tab is closed
    }
  }, [extensionId]);

  useEffect(() => {
    if (extensionId) {
      pingExtension(extensionId, true);
      pollExtensionState();
    }
  }, [extensionId, pingExtension, pollExtensionState]);

  const loadTenantsAndBrands = useCallback(async () => {
    try {
      const [tRes, bRes] = await Promise.all([
        fetch('/api/v2/tenants'),
        fetch('/api/v2/brand-profiles')
      ]);
      if (tRes.ok) {
        const tJson = await tRes.json();
        setTenants(tJson.tenants || []);
        setActiveTenantId(tJson.active_tenant_id || tJson.tenants?.[0]?.id || '');
      }
      if (bRes.ok) {
        const bJson = await bRes.json();
        const list = bJson.data || [];
        setBrands(list);
        if (list.length > 0 && !brandId) {
          const def = list.find(b => b.is_default) || list[0];
          if (def) setBrandId(def.id);
        }
      }
    } catch (err) {
      console.error('[Research] Gagal memuat tenant/brand:', err);
    }
  }, [brandId]);

  const loadBatches = useCallback(async (selectId = null, { silent = false } = {}) => {
    if (!silent) setLoadingBatches(true);
    setPageError('');
    try {
      const res = await fetch('/api/research/batches?limit=30');
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memuat daftar batch.');
      }
      const list = json.batches || [];
      setBatches(list);
      const nextId = selectId || activeBatchId || list[0]?.id || '';
      if (nextId) setActiveBatchId(nextId);
    } catch (err) {
      setPageError(err.message);
    } finally {
      if (!silent) setLoadingBatches(false);
    }
  }, [activeBatchId]);

  const loadBatchDetail = useCallback(async (batchId, { silent = false } = {}) => {
    if (!batchId) {
      setActiveBatch(null);
      setItems([]);
      return;
    }
    if (!silent) setLoadingDetail(true);
    setPageError('');
    try {
      const res = await fetch(`/api/research/batches/${encodeURIComponent(batchId)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memuat detail batch.');
      }
      setActiveBatch(json.batch);
      const fetchedItems = json.items || [];
      setItems(fetchedItems);

      setDraftEdits((prev) => {
        const next = silent ? { ...prev } : {};
        for (const it of fetchedItems) {
          if (it.copy_draft && (!silent || !next[it.id])) {
            next[it.id] = {
              nama_final: it.copy_draft.nama_final || '',
              usp: it.copy_draft.usp || '',
              deskripsi_final: it.copy_draft.deskripsi_final || ''
            };
          }
        }
        return next;
      });
      setNoteEdits((prev) => {
        const next = silent ? { ...prev } : {};
        for (const it of fetchedItems) {
          if (!silent || next[it.id] === undefined) {
            next[it.id] = it.studio_prompt_note || '';
          }
        }
        return next;
      });
    } catch (err) {
      setPageError(err.message);
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }, []);

  const applyUpdatedItem = useCallback((updatedItem) => {
    if (!updatedItem?.id) return;
    setItems(prev => prev.map(it => (it.id === updatedItem.id ? updatedItem : it)));
    if (updatedItem.studio_prompt_note !== undefined) {
      setNoteEdits(prev => ({ ...prev, [updatedItem.id]: updatedItem.studio_prompt_note || '' }));
    }
    if (updatedItem.copy_draft) {
      setDraftEdits(prev => ({
        ...prev,
        [updatedItem.id]: {
          nama_final: updatedItem.copy_draft.nama_final || '',
          usp: updatedItem.copy_draft.usp || '',
          deskripsi_final: updatedItem.copy_draft.deskripsi_final || ''
        }
      }));
    }
  }, []);

  useEffect(() => {
    loadTenantsAndBrands();
    loadBatches();
  }, [loadTenantsAndBrands, loadBatches]);

  useEffect(() => {
    if (activeBatchId) {
      loadBatchDetail(activeBatchId);
    }
  }, [activeBatchId, loadBatchDetail]);

  // Poll live extension state and server status while active
  useEffect(() => {
    const extRunning = extJob && ['running', 'paused', 'attention'].includes(extJob.status);
    const serverBusy = activeBatch && ['created', 'scraping', 'processing_studio'].includes(activeBatch.status);
    if (!extRunning && !serverBusy) return undefined;

    const timer = setInterval(() => {
      if (extRunning && extensionId) pollExtensionState();
      if (activeBatchId) loadBatchDetail(activeBatchId, { silent: true });
    }, 3500);
    return () => clearInterval(timer);
  }, [extJob, activeBatch, activeBatchId, extensionId, pollExtensionState, loadBatchDetail]);

  const handleCsvChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseResearchCsvText(String(reader.result || ''));
      setCsvHeaders(parsed.headers);
      setCsvRows(parsed.rows);
      setCsvFilename(file.name);
      if (parsed.suggestedColumn) setColumn(parsed.suggestedColumn);
      setLabelColumn(parsed.suggestedLabelColumn || '');
      notify(`CSV "${file.name}" terbaca: ${parsed.rows.length} baris.`);
    };
    reader.readAsText(file);
  };

  const handleStartBatch = async (e) => {
    e.preventDefault();
    if (!extState.connected) {
      notify('Ekstensi CF_Extension_v2 belum terhubung. Uji koneksi terlebih dahulu.');
      return;
    }
    if (!csvRows.length || !column) {
      notify('Unggah file CSV dan pilih kolom sumber terlebih dahulu.');
      return;
    }
    setSubmittingBatch(true);
    try {
      const apiBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
      const createRes = await fetch('/api/research/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_id: brandId || null,
          input_mode: inputMode,
          execution_mode: executionMode,
          marketplace,
          tag_1: tag1,
          name: batchName || csvFilename || 'Batch Riset',
          config: {
            column,
            labelColumn,
            limit: Number(limit) || 3,
            delaySeconds: Number(delaySeconds) || 4,
            sort,
            ai: aiCopy,
            shopee: {
              sort,
              extraCommission,
              sellerType,
              createAffiliateLink,
              tag1
            },
            recordCount: csvRows.length
          }
        })
      });
      const createJson = await createRes.json();
      if (!createRes.ok || !createJson.success) {
        throw new Error(createJson.error || 'Gagal membuat batch di CF Studio.');
      }

      const { batch, batchToken } = createJson;
      const startPayload = buildExtensionStartBatchPayload({
        inputMode,
        executionMode,
        records: csvRows,
        column,
        labelColumn,
        marketplace,
        limit,
        delaySeconds,
        sort,
        sellerType,
        extraCommission,
        createAffiliateLink,
        tag1,
        name: batch.name || batch.id,
        batch,
        apiBaseUrl,
        batchToken
      });
      const startRes = await sendExtensionMessage(extensionId, startPayload);

      if (startRes?.job) setExtJob(startRes.job);
      notify(`Batch ${batch.id} berhasil dimulai melalui ekstensi.`);
      await loadBatches(batch.id);
      await loadBatchDetail(batch.id);
    } catch (err) {
      notify(`Gagal memulai batch: ${err.message}`);
    } finally {
      setSubmittingBatch(false);
    }
  };

  const sendJobAction = async (type, extra = {}) => {
    try {
      const res = await sendExtensionMessage(extensionId, { type, ...extra });
      if (res?.job) setExtJob(res.job);
      notify(`Perintah ${type} berhasil dikirim.`);
    } catch (err) {
      notify(`Gagal mengirim ${type}: ${err.message}`);
    }
  };

  const handleUploadItemPhoto = async (itemId, file) => {
    if (!file || !activeBatchId) return;
    setBusyItemId(itemId);
    try {
      const fd = new FormData();
      fd.append('source', 'upload');
      fd.append('file', file);
      const res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/items/${encodeURIComponent(itemId)}/photo`, {
        method: 'POST',
        body: fd
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal mengunggah foto.');
      notify('Foto pengganti berhasil diunggah.');
      if (json.item) {
        applyUpdatedItem(json.item);
      } else {
        await loadBatchDetail(activeBatchId, { silent: true });
      }
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyItemId('');
    }
  };

  const handleUpdateItemPhotoMeta = async (itemId, payload) => {
    if (!activeBatchId) return;
    setBusyItemId(itemId);
    try {
      const res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/items/${encodeURIComponent(itemId)}/photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal memperbarui pengaturan foto.');
      if (json.item) {
        applyUpdatedItem(json.item);
      } else {
        await loadBatchDetail(activeBatchId, { silent: true });
      }
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyItemId('');
    }
  };

  const handleSaveInlineItem = async (itemId, updates) => {
    if (!activeBatchId) return;
    setBusyItemId(itemId);
    try {
      const res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/items/${encodeURIComponent(itemId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal menyimpan perubahan item.');
      notify('Perubahan item tersimpan.');
      if (json.item) {
        applyUpdatedItem(json.item);
      } else {
        await loadBatchDetail(activeBatchId, { silent: true });
      }
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyItemId('');
    }
  };

  const handleStartStudio = async (itemIdsOverride = null) => {
    if (!activeBatchId) return;
    setStartingStudio(true);
    try {
      const payload = Array.isArray(itemIdsOverride) && itemIdsOverride.length > 0
        ? { item_ids: itemIdsOverride }
        : {};
      const res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/start-studio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal mengirim antrean ke G-Labs / Studio.');
      notify('Antrean Studio dijalankan.');
      await loadBatches(activeBatchId, { silent: Boolean(activeBatch) });
      await loadBatchDetail(activeBatchId, { silent: Boolean(activeBatch) });
    } catch (err) {
      notify(err.message);
    } finally {
      setStartingStudio(false);
    }
  };

  const handleRetryItemStudio = async (itemId) => {
    if (!activeBatchId || !itemId) return;
    setBusyItemId(itemId);
    try {
      const res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/items/${encodeURIComponent(itemId)}/regenerate-studio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal mengulang Studio item.');
      notify('Retry Studio dikirim ke antrean.');
      if (json.item) {
        applyUpdatedItem(json.item);
      }
      await loadBatches(activeBatchId, { silent: true });
      await loadBatchDetail(activeBatchId, { silent: true });
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyItemId('');
    }
  };

  const handleConfirmRegen = async () => {
    if (!regenModalItem || !activeBatchId) return;
    setRegenBusy(true);
    try {
      let res;
      if (regenFile) {
        const fd = new FormData();
        fd.append('source', 'upload');
        fd.append('file', regenFile);
        fd.append('studio_prompt_note', regenNote);
        res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/items/${encodeURIComponent(regenModalItem.id)}/regenerate-studio`, {
          method: 'POST',
          body: fd
        });
      } else {
        res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/items/${encodeURIComponent(regenModalItem.id)}/regenerate-studio`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'gallery',
            gallery_index: regenGalleryIdx,
            studio_prompt_note: regenNote
          })
        });
      }
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal regenerate Studio.');
      setRegenModalItem(null);
      notify('Regenerate Studio dikirim.');
      await loadBatches(activeBatchId, { silent: Boolean(activeBatch) });
      await loadBatchDetail(activeBatchId, { silent: Boolean(activeBatch) });
    } catch (err) {
      notify(err.message);
    } finally {
      setRegenBusy(false);
    }
  };

  const handlePublishBatch = async () => {
    if (!activeBatchId) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/research/batches/${encodeURIComponent(activeBatchId)}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_id: activeBatch?.brand_id ?? (brandId || null)
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal publish ke katalog.');
      notify(`Berhasil menyimpan ${json.published?.length || 0} produk ke katalog.`);
      await loadBatches(activeBatchId, { silent: Boolean(activeBatch) });
      await loadBatchDetail(activeBatchId, { silent: Boolean(activeBatch) });
    } catch (err) {
      notify(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const includedItems = useMemo(() => items.filter(it => it.included), [items]);
  const cleanStudioCount = useMemo(
    () => includedItems.filter(it => it.studio_mode === 'clean').length,
    [includedItems]
  );
  const originalPhotoCount = useMemo(
    () => includedItems.filter(it => it.studio_mode === 'use_original').length,
    [includedItems]
  );
  const validReportCount = useMemo(
    () => buildResearchReportRows(items, { scope: 'valid' }).length,
    [items]
  );
  const publishedReportCount = useMemo(
    () => buildResearchReportRows(items, { scope: 'published' }).length,
    [items]
  );
  const showReportScopeSelector = activeBatch?.status === 'published' || publishedReportCount > 0;
  const effectiveReportScope = showReportScopeSelector ? reportScope : 'valid';
  const activeReportCount = effectiveReportScope === 'published' ? publishedReportCount : validReportCount;
  const canDownloadReport = Boolean(activeBatch && activeBatch.id === activeBatchId && validReportCount > 0 && activeReportCount > 0);

  useEffect(() => {
    if (!activeBatch) return;
    setReportScope(activeBatch.status === 'published' ? 'published' : 'valid');
  }, [activeBatch?.id, activeBatch?.status]);

  const handleDownloadReportCsv = async () => {
    if (!activeBatchId || !canDownloadReport || downloadingCsv) return;
    setDownloadingCsv(true);
    try {
      const url = `/api/research/batches/${encodeURIComponent(activeBatchId)}/report.csv?scope=${encodeURIComponent(effectiveReportScope)}`;
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || `Gagal mengunduh laporan CSV (${res.status}).`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const nameMatch = disposition.match(/filename="([^"]+)"/i);
      const filename = nameMatch ? nameMatch[1] : `laporan-riset-${activeBatchId}.csv`;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      notify(
        `Laporan CSV (${effectiveReportScope === 'published' ? 'Hanya yang dipublish' : 'Semua hasil valid'}) berhasil diunduh.`
      );
    } catch (err) {
      notify(err.message || 'Gagal mengunduh laporan CSV.');
    } finally {
      setDownloadingCsv(false);
    }
  };

  const jobCounts = useMemo(() => {
    const results = Array.isArray(extJob?.results) ? extJob.results : [];
    const total = Array.isArray(extJob?.queries) ? extJob.queries.length : 0;
    const products = extJob?.products ? Object.values(extJob.products) : [];
    return {
      total,
      complete: results.filter(r => r.status === 'complete').length,
      partial: results.filter(r => r.status === 'partial').length,
      failed: results.filter(r => r.status === 'failed').length,
      pendingSync: products.filter(p => p.studioSync === 'failed' || p.studioSync === 'pending').length
    };
  }, [extJob]);

  const progressPct = useMemo(() => {
    if (!jobCounts.total) return 0;
    const doneCount = jobCounts.complete + jobCounts.partial + jobCounts.failed;
    return Math.min(100, Math.round((doneCount / jobCounts.total) * 100));
  }, [jobCounts]);

  return (
    <div className={`app-layout ${styles.researchLayout}`}>
      <Sidebar />
      <main className={`main-content ${styles.researchMain}`}>
        <div className="page-container">
          <div className="page-header">
            <h2>Product Research</h2>
            <p>Orkestrasi batch riset Tokopedia dan Shopee lewat bridge ekstensi Chrome v2</p>
          </div>

          <nav className={styles.jumpNav} aria-label="Loncat ke seksi">
            <a className={styles.jumpLink} href="#sec-bridge">1. Koneksi Ekstensi</a>
            <a className={styles.jumpLink} href="#sec-create">2. Buat Batch</a>
            <a className={styles.jumpLink} href="#sec-monitor">3. Monitor Live</a>
            <a className={styles.jumpLink} href="#sec-review">4. Review Batch ({batches.length})</a>
          </nav>

          <div className={styles.stack}>
            {/* 1. Header Koneksi Ekstensi (ringkas otomatis saat sudah terhubung) */}
            <section id="sec-bridge" className={styles.card} aria-labelledby="bridgeHeading">
              <div className={styles.sectionHead}>
                <div>
                  <h3 id="bridgeHeading" className={styles.sectionTitle}>1. Koneksi Ekstensi CF_Extension_v2</h3>
                  <p className={styles.sectionDesc}>
                    {extState.connected
                      ? `Worker scraping memakai sesi login Tokopedia dan Shopee Anda (ID: ${extensionId ? `${extensionId.slice(0, 12)}...` : '-'}).`
                      : 'Tempel Extension ID Chrome dari chrome://extensions lalu klik Uji Koneksi (Ping).'}
                  </p>
                </div>
                <div className={styles.bridgeActions}>
                  <span className={`${styles.badge} ${extState.connected ? styles.badgeSuccess : styles.badgeDanger}`}>
                    <span className={styles.statusDot} aria-hidden="true" />
                    {extState.connected ? `Terhubung v${extState.version || '2.0.0'}` : 'Tidak terhubung'}
                  </span>
                  {extState.connected && (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      aria-expanded={showBridgeEditor}
                      onClick={() => setShowBridgeEditor(v => !v)}
                    >
                      {showBridgeEditor ? 'Tutup Ubah ID' : 'Ubah ID'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm}`}
                    aria-expanded={showGuide}
                    onClick={() => setShowGuide(v => !v)}
                  >
                    Panduan Load Unpacked
                  </button>
                </div>
              </div>

              {(!extState.connected || showBridgeEditor) && (
                <div className={styles.bridgeControls}>
                  <div className={styles.field}>
                    <label htmlFor="extIdInput" className={styles.fieldLabel}>Extension ID Chrome</label>
                    <input
                      id="extIdInput"
                      className={`${styles.input} ${styles.mono}`}
                      type="text"
                      value={extensionId}
                      onChange={(e) => setExtensionId(e.target.value)}
                      placeholder="Tempel Extension ID dari chrome://extensions"
                    />
                  </div>
                  <div className={styles.bridgeActions}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      onClick={() => pingExtension(extensionId, false)}
                    >
                      Uji Koneksi (Ping)
                    </button>
                    {extState.error && !extState.connected && (
                      <span className={styles.badge}>{extState.error}</span>
                    )}
                  </div>
                </div>
              )}

              {showGuide && (
                <div className={styles.bridgeGuide}>
                  <strong>Cara menghubungkan CF_Extension_v2 di Chrome:</strong>
                  <ol>
                    <li>Buka <span className={styles.mono}>chrome://extensions</span> dan aktifkan Developer mode.</li>
                    <li>Klik Load unpacked lalu pilih folder <span className={styles.mono}>CF_Extension_v2/extension</span>.</li>
                    <li>Salin Extension ID yang muncul dan simpan pada kolom Extension ID Chrome di atas.</li>
                    <li>Jika domain CF Studio berada di luar origin default ekstensi, tambahkan origin web tersebut di pengaturan Bridge ekstensi.</li>
                  </ol>
                </div>
              )}
            </section>

            {/* 2. Form Buat Batch */}
            <section id="sec-create" className={styles.card} aria-labelledby="createBatchHeading">
              <div className={styles.sectionHead}>
                <div>
                  <h3 id="createBatchHeading" className={styles.sectionTitle}>2. Buat Batch Riset</h3>
                  <p className={styles.sectionDesc}>Pilih brand tujuan, mode eksekusi, dan unggah file CSV.</p>
                </div>
                <div className={styles.bridgeActions}>
                  <span className={styles.badge}>Copy AI: Gemini Key Pool Tenant</span>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSm}`}
                    aria-expanded={!createCollapsed}
                    onClick={() => setCreateCollapsed(v => !v)}
                  >
                    {createCollapsed ? 'Tampilkan Form' : 'Ciutkan Form'}
                  </button>
                </div>
              </div>

              {!createCollapsed && (
              <form onSubmit={handleStartBatch} className={styles.formVertical}>
                <div className={styles.field}>
                  <label htmlFor="brandSelect" className={styles.fieldLabel}>Brand Tujuan (Opsional)</label>
                  <select
                    id="brandSelect"
                    className={styles.select}
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                  >
                    <option value="">- Tanpa brand (katalog umum)</option>
                    {brands.map(b => (
                      <option key={b.id} value={b.id}>{b.brand_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className={styles.fieldLabel} style={{ marginBottom: 8 }}>Mode Eksekusi</div>
                  <div className={styles.modeSelector} role="radiogroup" aria-label="Mode Eksekusi Batch">
                    <label
                      htmlFor="modeManualReview"
                      className={`${styles.modeOption} ${executionMode === 'manual_review' ? styles.modeOptionSelected : ''}`}
                    >
                      <input
                        id="modeManualReview"
                        type="radio"
                        name="executionMode"
                        checked={executionMode === 'manual_review'}
                        onChange={() => setExecutionMode('manual_review')}
                      />
                      <div>
                        <strong>Manual Review (Pre-Studio)</strong>
                        <span>Berhenti sebelum G-Labs agar Anda bisa cek, ganti foto galeri, atau upload foto pengganti dulu.</span>
                      </div>
                    </label>
                    <label
                      htmlFor="modeFullAuto"
                      className={`${styles.modeOption} ${executionMode === 'full_auto' ? styles.modeOptionSelected : ''}`}
                    >
                      <input
                        id="modeFullAuto"
                        type="radio"
                        name="executionMode"
                        checked={executionMode === 'full_auto'}
                        onChange={() => setExecutionMode('full_auto')}
                      />
                      <div>
                        <strong>Full Automatic</strong>
                        <span>Setelah scrape dan copy AI selesai, item valid non-duplikat langsung masuk antrean G-Labs.</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div>
                  <div className={styles.fieldLabel} style={{ marginBottom: 8 }}>Mode Sumber</div>
                  <div className={styles.segmentedTabs} role="tablist" aria-label="Mode Sumber">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'keywords'}
                      className={`${styles.segTab} ${inputMode === 'keywords' ? styles.segTabActive : ''}`}
                      onClick={() => {
                        setInputMode('keywords');
                        if (marketplace === 'auto') setMarketplace('shopee');
                      }}
                    >
                      Kata kunci (cari otomatis)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'urls'}
                      className={`${styles.segTab} ${inputMode === 'urls' ? styles.segTabActive : ''}`}
                      onClick={() => setInputMode('urls')}
                    >
                      Daftar URL marketplace
                    </button>
                  </div>
                </div>

                <div className={styles.csvDropzone}>
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.88rem' }}>Unggah File CSV</strong>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {csvFilename
                        ? `${csvFilename} (${csvRows.length} baris, ${csvHeaders.length} kolom terdeteksi)`
                        : 'Belum ada file CSV yang dipilih.'}
                    </span>
                  </div>
                  <div>
                    <label htmlFor="researchCsvInput" className={styles.btn}>Pilih CSV</label>
                    <input
                      id="researchCsvInput"
                      type="file"
                      accept=".csv,text/csv"
                      className={styles.srOnly}
                      onChange={handleCsvChange}
                    />
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor="mainColumnSelect" className={styles.fieldLabel}>
                    {inputMode === 'keywords' ? 'Kolom Kata Kunci' : 'Kolom URL Marketplace'}
                  </label>
                  <select
                    id="mainColumnSelect"
                    className={styles.select}
                    value={column}
                    onChange={(e) => setColumn(e.target.value)}
                  >
                    <option value="">-- Pilih kolom CSV --</option>
                    {csvHeaders.map(h => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div className={styles.field}>
                  <label htmlFor="labelColumnSelect" className={styles.fieldLabel}>Kolom Label / Kategori (Opsional)</label>
                  <select
                    id="labelColumnSelect"
                    className={styles.select}
                    value={labelColumn}
                    onChange={(e) => setLabelColumn(e.target.value)}
                  >
                    <option value="">- Tidak ada</option>
                    {csvHeaders.map(h => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div className={styles.field}>
                  <label htmlFor="marketplaceSelect" className={styles.fieldLabel}>Marketplace</label>
                  <select
                    id="marketplaceSelect"
                    className={styles.select}
                    value={marketplace}
                    onChange={(e) => setMarketplace(e.target.value)}
                  >
                    {inputMode === 'urls' && <option value="auto">Auto (Shopee &amp; Tokopedia)</option>}
                    <option value="shopee">Shopee</option>
                    <option value="tokopedia">Tokopedia</option>
                  </select>
                </div>

                <details className={styles.advancedBox}>
                  <summary className={styles.advancedSummary}>
                    <span>
                      Pengaturan Lanjutan Marketplace &amp; Shopee (Limit {limit}, Jeda {delaySeconds}d, Urutan {sort})
                    </span>
                  </summary>
                  <div className={styles.formVertical} style={{ marginTop: 12 }}>
                    <div className={styles.field}>
                      <label htmlFor="tenantSelect" className={styles.fieldLabel}>Tenant Aktif</label>
                      <select
                        id="tenantSelect"
                        className={styles.select}
                        value={activeTenantId}
                        onChange={(e) => setActiveTenantId(e.target.value)}
                        disabled
                      >
                        {tenants.length === 0 ? (
                          <option value="">Memuat tenant aktif...</option>
                        ) : (
                          tenants.map(t => (
                            <option key={t.id} value={t.id}>{t.name || t.id}</option>
                          ))
                        )}
                      </select>
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="limitInput" className={styles.fieldLabel}>Limit Produk per Kata Kunci</label>
                      <input
                        id="limitInput"
                        type="number"
                        min="1"
                        max="50"
                        className={styles.input}
                        value={limit}
                        onChange={(e) => setLimit(Number(e.target.value) || 1)}
                      />
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="delayInput" className={styles.fieldLabel}>Jeda Antar Halaman (5-120 detik)</label>
                      <input
                        id="delayInput"
                        type="number"
                        min="5"
                        max="120"
                        className={styles.input}
                        value={delaySeconds}
                        onChange={(e) => setDelaySeconds(Number(e.target.value) || 5)}
                      />
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="shopeeSortSelect" className={styles.fieldLabel}>Urutan Shopee</label>
                      <select
                        id="shopeeSortSelect"
                        className={styles.select}
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                      >
                        <option value="terlaris">Terlaris</option>
                        <option value="terkait">Terkait</option>
                        <option value="komisi">Komisi Tertinggi</option>
                      </select>
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="sellerTypeSelect" className={styles.fieldLabel}>Tipe Penjual Shopee</label>
                      <select
                        id="sellerTypeSelect"
                        className={styles.select}
                        value={sellerType}
                        onChange={(e) => setSellerType(e.target.value)}
                      >
                        <option value="all">Semua Penjual</option>
                        <option value="mall">Shopee Mall</option>
                        <option value="star_plus">Star+ &amp; Mall</option>
                        <option value="star">Star</option>
                        <option value="premium">Shopee Premium</option>
                      </select>
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="tag1Input" className={styles.fieldLabel}>Tag 1 Affiliate</label>
                      <input
                        id="tag1Input"
                        type="text"
                        className={styles.input}
                        value={tag1}
                        onChange={(e) => setTag1(e.target.value)}
                        placeholder="Contoh: NutriBake"
                      />
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="batchNameInput" className={styles.fieldLabel}>Nama Batch (Opsional)</label>
                      <input
                        id="batchNameInput"
                        type="text"
                        className={styles.input}
                        value={batchName}
                        onChange={(e) => setBatchName(e.target.value)}
                        placeholder="Contoh: Riset Peralatan Dapur"
                      />
                    </div>

                    <div className={styles.checkboxRow}>
                      <label htmlFor="extraCommCheck" className={styles.checkLabel}>
                        <input
                          id="extraCommCheck"
                          type="checkbox"
                          checked={extraCommission}
                          onChange={(e) => setExtraCommission(e.target.checked)}
                        />
                        <span>Komisi XTRA Shopee</span>
                      </label>
                      <label htmlFor="affiliateLinkCheck" className={styles.checkLabel}>
                        <input
                          id="affiliateLinkCheck"
                          type="checkbox"
                          checked={createAffiliateLink}
                          onChange={(e) => setCreateAffiliateLink(e.target.checked)}
                        />
                        <span>Buat link affiliate</span>
                      </label>
                      <label htmlFor="aiCopyCheck" className={styles.checkLabel}>
                        <input
                          id="aiCopyCheck"
                          type="checkbox"
                          checked={aiCopy}
                          onChange={(e) => setAiCopy(e.target.checked)}
                        />
                        <span>Pemilih AI &amp; Copywriter Gemini</span>
                      </label>
                    </div>
                  </div>
                </details>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={submittingBatch}
                  >
                    {submittingBatch ? 'Memulai Scrape...' : 'Mulai Scrape'}
                  </button>
                </div>
              </form>
              )}
            </section>

            {/* 3. Monitor Progres Live & Penanganan Captcha */}
            <section id="sec-monitor" className={styles.card} aria-labelledby="monitorHeading">
              <div className={styles.sectionHead}>
                <div>
                  <h3 id="monitorHeading" className={styles.sectionTitle}>3. Monitor Progres Live</h3>
                  <p className={styles.sectionDesc}>
                    {extJob
                      ? `Batch ekstensi: ${extJob.studio?.batchId || extJob.id} (${extJob.executionMode || 'manual_review'})`
                      : 'Belum ada job scrape aktif di ekstensi.'}
                  </p>
                </div>
                <div className={styles.bridgeActions}>
                  <span className={`${styles.badge} ${extJob?.status === 'attention' ? styles.badgeWarning : (extJob?.status === 'done' ? styles.badgeSuccess : styles.badgeInfo)}`}>
                    <span className={styles.statusDot} aria-hidden="true" />
                    {extJob?.status || 'idle'}
                  </span>
                  {!extJob && (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      aria-expanded={showIdleMonitor}
                      onClick={() => setShowIdleMonitor(v => !v)}
                    >
                      {showIdleMonitor ? 'Ringkaskan Monitor' : 'Tampilkan Panel Kontrol'}
                    </button>
                  )}
                </div>
              </div>

              {(extJob || showIdleMonitor) && (
                <>
                  {extJob?.status === 'attention' && (
                    <div className={styles.attentionBox} role="alert">
                      <h3>{extJob.attentionReason || 'Ekstensi memerlukan tindakan pengguna'}</h3>
                      <p>Selesaikan verifikasi captcha atau login pada tab kerja Chrome, lalu klik Lanjutkan.</p>
                      <div className={styles.bridgeActions}>
                        <button type="button" className={`${styles.btn} ${styles.btnWarning}`} onClick={() => sendJobAction('focusTab')}>
                          Buka Tab Kerja
                        </button>
                        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => sendJobAction('resume')}>
                          Lanjutkan
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                      <span>Fase: {extJob?.phase || '-'}</span>
                      <span className={styles.mono}>{progressPct}%</span>
                    </div>
                    <div className={styles.progressTrack} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPct}>
                      <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>

                  <div className={styles.monitorStats}>
                    <div className={styles.statCell}><span>Total</span><strong>{jobCounts.total}</strong></div>
                    <div className={styles.statCell}><span>Selesai</span><strong>{jobCounts.complete}</strong></div>
                    <div className={styles.statCell}><span>Parsial</span><strong>{jobCounts.partial}</strong></div>
                    <div className={styles.statCell}><span>Gagal</span><strong>{jobCounts.failed}</strong></div>
                    <div className={styles.statCell}><span>Pending Sync</span><strong>{jobCounts.pendingSync}</strong></div>
                  </div>

                  <div className={styles.bridgeActions}>
                    <button type="button" className={styles.btn} disabled={!extJob} onClick={() => sendJobAction('pause')}>
                      Jeda
                    </button>
                    <button type="button" className={styles.btn} disabled={!extJob} onClick={() => sendJobAction('resume')}>
                      Lanjutkan
                    </button>
                    <button type="button" className={styles.btn} disabled={!extJob} onClick={() => sendJobAction('retryPage')}>
                      Ulangi Halaman
                    </button>
                    <button type="button" className={styles.btn} disabled={!extJob} onClick={() => sendJobAction('skip', { reason: 'Dilewati dari CF Studio' })}>
                      Lewati
                    </button>
                    <button type="button" className={styles.btn} disabled={!extJob} onClick={() => sendJobAction('retrySync')}>
                      Sinkron Ulang
                    </button>
                  </div>

                  {Array.isArray(extJob?.logs) && extJob.logs.length > 0 && (
                    <div className={styles.logList} aria-label="Log worker ekstensi">
                      {extJob.logs.slice(-25).map((log, i) => (
                        <div key={i}>{typeof log === 'string' ? log : `[${log.time || ''}] ${log.text || JSON.stringify(log)}`}</div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* 4. Layar Review (Pre-Studio Gate & Review Akhir) */}
            <section id="sec-review" className={styles.card} aria-labelledby="reviewHeading">
              <div className={styles.sectionHead}>
                <div>
                  <h3 id="reviewHeading" className={styles.sectionTitle}>4. Layar Review Batch</h3>
                  <p className={styles.sectionDesc}>Pilih batch untuk meninjau Pre-Studio Gate atau Review Akhir sebelum masuk katalog.</p>
                </div>
                <button type="button" className={styles.btn} onClick={() => { loadBatches(null, { silent: Boolean(activeBatch) }); if (activeBatchId) loadBatchDetail(activeBatchId, { silent: Boolean(activeBatch) }); }}>
                  Muat Ulang
                </button>
              </div>

              {batches.length > 0 && (
                <div className={styles.batchTabs} role="tablist" aria-label="Daftar Batch Riset">
                  {batches.map((b) => {
                    const meta = statusBadgeMeta(b.status);
                    const isActive = b.id === activeBatchId;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`${styles.batchTab} ${isActive ? styles.batchTabActive : ''}`}
                        onClick={() => setActiveBatchId(b.id)}
                      >
                        <span>{b.name || b.id}</span>
                        <span className={`${styles.badge} ${meta.cls}`}>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {pageError && (
                <div className={styles.statePanel} role="alert">
                  <h3>Gagal memuat data riset</h3>
                  <p>{pageError}</p>
                  <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => loadBatches()}>
                    Coba Lagi
                  </button>
                </div>
              )}

              {!pageError && (loadingBatches || loadingDetail) && (!activeBatch || activeBatch.id !== activeBatchId) && (
                <div className={styles.statePanel} aria-live="polite">
                  <h3>Memuat batch riset</h3>
                  <p>Mengambil status item dan hasil foto dari server CF Studio...</p>
                </div>
              )}

              {!pageError && !loadingBatches && !loadingDetail && !activeBatch && (
                <div className={styles.statePanel}>
                  <h3>Belum ada batch riset</h3>
                  <p>Unggah CSV pada panel Buat Batch Riset lalu klik Mulai Scrape untuk memulai batch pertama Anda.</p>
                </div>
              )}

              {!pageError && activeBatch && activeBatch.id === activeBatchId && (
                <div className={styles.batchHeaderToolbar}>
                  <div className={styles.batchHeaderMeta}>
                    <div className={styles.batchHeaderTitleRow}>
                      <span className={styles.batchHeaderTitle}>{activeBatch.name || activeBatch.id}</span>
                      <span className={`${styles.badge} ${statusBadgeMeta(activeBatch.status).cls}`}>
                        {statusBadgeMeta(activeBatch.status).label}
                      </span>
                    </div>
                    <div className={styles.batchHeaderSub}>
                      {validReportCount} produk valid
                      {publishedReportCount > 0 ? ` · ${publishedReportCount} masuk katalog` : ''}
                      {activeBatch.brand_name ? ` · Brand: ${activeBatch.brand_name}` : ''}
                    </div>
                  </div>
                  <div className={styles.reportToolbarControls}>
                    {showReportScopeSelector && (
                      <div className={styles.reportScopeField}>
                        <label htmlFor="reportScopeSelect" className={styles.reportScopeLabel}>Cakupan CSV</label>
                        <select
                          id="reportScopeSelect"
                          className={styles.reportScopeSelect}
                          value={reportScope}
                          disabled={downloadingCsv}
                          onChange={(e) => setReportScope(e.target.value)}
                        >
                          <option value="published">Hanya yang dipublish ({publishedReportCount})</option>
                          <option value="valid">Semua hasil valid ({validReportCount})</option>
                        </select>
                      </div>
                    )}
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={!canDownloadReport || downloadingCsv}
                      onClick={handleDownloadReportCsv}
                    >
                      {downloadingCsv ? 'Mengunduh CSV...' : 'Unduh Laporan CSV'}
                    </button>
                  </div>
                </div>
              )}

              {!pageError && activeBatch && activeBatch.id === activeBatchId && activeBatch.status === 'processing_studio' && (
                <div className={styles.statePanel}>
                  <h3>Antrean G-Labs / Studio sedang berjalan</h3>
                  <p>Sistem sedang memproses foto katalog putih dan memeriksa status G-Labs secara berkala.</p>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => loadBatchDetail(activeBatchId, { silent: false })}
                    >
                      Cek Status Sekarang
                    </button>
                    {items.some(it => it.included && ['failed', 'processing'].includes(it.studio_status)) && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        disabled={startingStudio}
                        onClick={() => handleStartStudio(
                          items.filter(it => it.included && ['failed', 'processing'].includes(it.studio_status)).map(it => it.id)
                        )}
                      >
                        {startingStudio ? 'Mengulang...' : 'Retry Item Gagal / Macet'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Pre-Studio Gate (Manual Review) */}
              {!pageError && activeBatch && activeBatch.id === activeBatchId && activeBatch.status === 'awaiting_pre_studio' && (
                <>
                  <div className={styles.reviewToolbar}>
                    <div>
                      <strong>Gerbang Pre-Studio (Manual Review)</strong>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                        {includedItems.length} item dipilih: {cleanStudioCount} masuk G-Labs, {originalPhotoCount} memakai foto asli.
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      disabled={startingStudio || includedItems.length === 0}
                      onClick={handleStartStudio}
                    >
                      {startingStudio ? 'Mengirim ke Studio...' : `Proses G-Labs / Studio (${cleanStudioCount} produk)`}
                    </button>
                  </div>

                  <div className={styles.itemsList}>
                    {items.map((item) => {
                      const activePhoto = resolveDisplayPhotoUrl(item, false);
                      const gallery = Array.isArray(item.gallery_urls) ? item.gallery_urls : [];
                      const scores = Array.isArray(item.gallery_scores) ? item.gallery_scores : [];
                      const isBusy = busyItemId === item.id;
                      const title = item.copy_draft?.nama_final || item.raw_product?.name || item.item_key;

                      return (
                        <article key={item.id} className={`${styles.itemCard} ${!item.included ? styles.itemCardExcluded : ''}`}>
                          <div className={styles.photoDock}>
                            <div className={styles.photoStageSingle}>
                              <div className={styles.photoBox}>
                                <div className={styles.photoBoxLabel}>
                                  <span>Foto Sumber</span>
                                  <span className={styles.mono}>{item.selected_photo_source}</span>
                                </div>
                                {activePhoto ? (
                                  <button
                                    type="button"
                                    className={styles.photoZoomBtn}
                                    aria-label={`Perbesar foto sumber ${title}`}
                                    onClick={(e) => openZoomModal(title, [{ label: 'Foto Sumber Aktif', badge: item.selected_photo_source, src: activePhoto }], e.currentTarget)}
                                  >
                                    <div className={styles.photoFrame}>
                                      <img src={activePhoto} width={128} height={128} alt={title} />
                                    </div>
                                  </button>
                                ) : (
                                  <div className={styles.photoFrame}>
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Belum ada foto</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className={styles.photoMetaSide}>
                              {gallery.length > 0 && (
                                <div>
                                  <div className={styles.fieldLabel} style={{ marginBottom: 6 }}>Pilih dari Galeri Hasil Scrape</div>
                                  <div className={styles.galleryStrip}>
                                    {gallery.map((url, idx) => {
                                      const selected = !item.uploaded_photo_url && item.selected_photo_index === idx;
                                      return (
                                        <button
                                          key={idx}
                                          type="button"
                                          disabled={isBusy}
                                          className={`${styles.galleryThumb} ${selected ? styles.galleryThumbSelected : ''}`}
                                          aria-label={`Pilih foto galeri ${idx + 1}`}
                                          onClick={() => handleUpdateItemPhotoMeta(item.id, { source: 'gallery', gallery_index: idx })}
                                        >
                                          <img src={url} width={48} height={48} alt="" />
                                          <span className={styles.galleryScoreTag}>{scores[idx] ?? '-'}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <div className={styles.bridgeActions}>
                                {activePhoto && (
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnSm}`}
                                    onClick={(e) => openZoomModal(title, [{ label: 'Foto Sumber Aktif', badge: item.selected_photo_source, src: activePhoto }], e.currentTarget)}
                                  >
                                    Perbesar Foto
                                  </button>
                                )}
                                <label htmlFor={`upload_${item.id}`} className={`${styles.btn} ${styles.btnSm}`}>
                                  Upload / Replace Foto
                                </label>
                                <input
                                  id={`upload_${item.id}`}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className={styles.srOnly}
                                  disabled={isBusy}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleUploadItemPhoto(item.id, file);
                                  }}
                                />
                                {item.uploaded_photo_url && (
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnSm}`}
                                    disabled={isBusy}
                                    onClick={() => handleUpdateItemPhotoMeta(item.id, { source: 'scrape' })}
                                  >
                                    Reset ke Scrape
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                            <div>
                              <h4 style={{ margin: 0, fontSize: '1rem' }}>{title}</h4>
                              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                                {item.marketplace ? `${item.marketplace.toUpperCase()} · ` : ''}
                                {item.keyword_label ? `Kata kunci: ${item.keyword_label}` : ''}
                              </div>
                            </div>
                            <label htmlFor={`inc_${item.id}`} className={styles.checkLabel}>
                              <input
                                id={`inc_${item.id}`}
                                type="checkbox"
                                checked={Boolean(item.included)}
                                disabled={isBusy}
                                onChange={(e) => handleUpdateItemPhotoMeta(item.id, { included: e.target.checked })}
                              />
                              <span>Ikutkan item</span>
                            </label>
                          </div>

                          {item.duplicate_product_id && (
                            <div className={styles.warningBanner}>
                              Duplikat Katalog terdeteksi (ID produk: <span className={styles.mono}>{item.duplicate_product_id}</span>).
                            </div>
                          )}

                          <label htmlFor={`orig_${item.id}`} className={styles.checkLabel}>
                            <input
                              id={`orig_${item.id}`}
                              type="checkbox"
                              checked={item.studio_mode === 'use_original'}
                              disabled={isBusy}
                              onChange={(e) => handleUpdateItemPhotoMeta(item.id, {
                                studio_mode: e.target.checked ? 'use_original' : 'clean'
                              })}
                            />
                            <span>Pakai Foto Asli (Lewati G-Labs)</span>
                          </label>

                          <div className={styles.field}>
                            <label htmlFor={`note_${item.id}`} className={styles.fieldLabel}>Catatan Seleksi G-Labs (Opsional)</label>
                            <div className={styles.bridgeActions}>
                              <input
                                id={`note_${item.id}`}
                                type="text"
                                className={styles.input}
                                style={{ flex: 1, minWidth: 220 }}
                                value={noteEdits[item.id] ?? ''}
                                onChange={(e) => setNoteEdits(prev => ({ ...prev, [item.id]: e.target.value }))}
                                placeholder="Contoh: pertahankan botol utama, hapus stiker harga"
                              />
                              <button
                                type="button"
                                className={styles.btn}
                                disabled={isBusy}
                                onClick={() => handleUpdateItemPhotoMeta(item.id, { studio_prompt_note: noteEdits[item.id] ?? '' })}
                              >
                                Simpan Catatan
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Final Review (Ready for Review / Published) */}
              {!pageError && activeBatch && activeBatch.id === activeBatchId && ['ready_for_review', 'published'].includes(activeBatch.status) && (
                <>
                  <div className={styles.reviewToolbar}>
                    <div>
                      <strong>Review Akhir sebelum Masuk Katalog</strong>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                        {includedItems.length} item disetujui · Brand tujuan: {activeBatch.brand_name || 'Tanpa brand'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {includedItems.some(it => ['failed', 'processing'].includes(it.studio_status)) && (
                        <button
                          type="button"
                          className={styles.btn}
                          disabled={startingStudio}
                          onClick={() => handleStartStudio(
                            includedItems.filter(it => ['failed', 'processing'].includes(it.studio_status)).map(it => it.id)
                          )}
                        >
                          {startingStudio
                            ? 'Mengulang Studio...'
                            : `Retry Studio Gagal/Macet (${includedItems.filter(it => ['failed', 'processing'].includes(it.studio_status)).length})`}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        disabled={publishing || activeBatch.status === 'published' || includedItems.length === 0}
                        onClick={handlePublishBatch}
                      >
                        {activeBatch.status === 'published'
                          ? 'Sudah Masuk Katalog'
                          : (publishing ? 'Menyimpan ke Katalog...' : `Setujui & Masuk Katalog (${includedItems.length})`)}
                      </button>
                    </div>
                  </div>

                  <div className={styles.itemsList}>
                    {items.map((item) => {
                      const sourceUrl = resolveDisplayPhotoUrl(item, false);
                      const studioUrl = item.studio_mode === 'use_original'
                        ? sourceUrl
                        : resolveDisplayPhotoUrl(item, true);
                      const gallery = Array.isArray(item.gallery_urls) ? item.gallery_urls : [];
                      const scores = Array.isArray(item.gallery_scores) ? item.gallery_scores : [];
                      const edit = draftEdits[item.id] || {
                        nama_final: item.copy_draft?.nama_final || '',
                        usp: item.copy_draft?.usp || '',
                        deskripsi_final: item.copy_draft?.deskripsi_final || ''
                      };
                      const localErrors = validateCopyDraftClient(edit);
                      const warnings = Array.isArray(item.copy_warnings) ? item.copy_warnings : [];

                      return (
                        <article key={item.id} className={`${styles.itemCard} ${!item.included ? styles.itemCardExcluded : ''}`}>
                          <div className={styles.photoDock}>
                            <div className={styles.photoStage}>
                              <div className={styles.photoBox}>
                                <div className={styles.photoBoxLabel}>
                                  <span>Foto Studio</span>
                                  <span className={`${styles.badge} ${item.studio_status === 'failed' ? styles.badgeDanger : (item.studio_status === 'processing' ? styles.badgeWarning : '')}`}>
                                    {item.studio_mode === 'use_original'
                                      ? 'Asli'
                                      : (item.studio_status === 'failed'
                                        ? 'Gagal'
                                        : (item.studio_status === 'processing' ? 'Proses' : 'G-Labs'))}
                                  </span>
                                </div>
                                {studioUrl ? (
                                  <button
                                    type="button"
                                    className={styles.photoZoomBtn}
                                    aria-label={`Perbesar perbandingan foto ${edit.nama_final || 'produk'}`}
                                    onClick={(e) => openZoomModal(edit.nama_final || 'Perbesaran Foto Produk', [
                                      { label: 'Foto Studio', badge: item.studio_mode === 'use_original' ? 'Asli' : 'G-Labs', src: studioUrl },
                                      ...(sourceUrl ? [{ label: 'Foto Sumber', badge: item.selected_photo_source, src: sourceUrl }] : [])
                                    ], e.currentTarget)}
                                  >
                                    <div className={styles.photoFrame}>
                                      <img src={studioUrl} width={136} height={136} alt={edit.nama_final || 'Foto studio'} />
                                    </div>
                                  </button>
                                ) : (
                                  <div className={styles.photoFrame}>
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Belum ada foto</span>
                                  </div>
                                )}
                              </div>
                              <div className={styles.photoBox}>
                                <div className={styles.photoBoxLabel}>
                                  <span>Foto Sumber</span>
                                </div>
                                {sourceUrl ? (
                                  <button
                                    type="button"
                                    className={styles.photoZoomBtn}
                                    aria-label={`Perbesar perbandingan foto ${edit.nama_final || 'produk'}`}
                                    onClick={(e) => openZoomModal(edit.nama_final || 'Perbesaran Foto Produk', [
                                      ...(studioUrl ? [{ label: 'Foto Studio', badge: item.studio_mode === 'use_original' ? 'Asli' : 'G-Labs', src: studioUrl }] : []),
                                      { label: 'Foto Sumber', badge: item.selected_photo_source, src: sourceUrl }
                                    ], e.currentTarget)}
                                  >
                                    <div className={styles.photoFrame}>
                                      <img src={sourceUrl} width={136} height={136} alt={edit.nama_final || 'Foto sumber'} />
                                    </div>
                                  </button>
                                ) : (
                                  <div className={styles.photoFrame}>
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Belum ada foto</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className={styles.photoMetaSide}>
                              {gallery.length > 0 && (
                                <div>
                                  <div className={styles.fieldLabel} style={{ marginBottom: 6 }}>Galeri Cadangan</div>
                                  <div className={styles.galleryStrip}>
                                    {gallery.map((url, idx) => (
                                      <button
                                        key={idx}
                                        type="button"
                                        className={`${styles.galleryThumb} ${item.selected_photo_index === idx ? styles.galleryThumbSelected : ''}`}
                                        aria-label={`Pilih galeri ${idx + 1} untuk regenerate`}
                                        onClick={() => {
                                          setRegenModalItem(item);
                                          setRegenGalleryIdx(idx);
                                          setRegenFile(null);
                                          setRegenNote(item.studio_prompt_note || '');
                                        }}
                                      >
                                        <img src={url} width={48} height={48} alt="" />
                                        <span className={styles.galleryScoreTag}>{scores[idx] ?? '-'}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className={styles.bridgeActions}>
                                {(studioUrl || sourceUrl) && (
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnSm}`}
                                    onClick={(e) => openZoomModal(edit.nama_final || 'Perbesaran Foto Produk', [
                                      ...(studioUrl ? [{ label: 'Foto Studio', badge: item.studio_mode === 'use_original' ? 'Asli' : 'G-Labs', src: studioUrl }] : []),
                                      ...(sourceUrl ? [{ label: 'Foto Sumber', badge: item.selected_photo_source, src: sourceUrl }] : [])
                                    ], e.currentTarget)}
                                  >
                                    Bandingkan Besar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className={`${styles.btn} ${styles.btnSm}`}
                                  onClick={() => {
                                    setRegenModalItem(item);
                                    setRegenGalleryIdx(item.selected_photo_index || 0);
                                    setRegenFile(null);
                                    setRegenNote(item.studio_prompt_note || '');
                                  }}
                                >
                                  Ganti Foto &amp; Regenerate Studio
                                </button>
                                {['failed', 'processing'].includes(item.studio_status) && (
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnSm} ${styles.btnPrimary}`}
                                    disabled={busyItemId === item.id}
                                    onClick={() => handleRetryItemStudio(item.id)}
                                  >
                                    {busyItemId === item.id ? 'Mengulang...' : 'Retry Studio'}
                                  </button>
                                )}
                                <label htmlFor={`fin_inc_${item.id}`} className={styles.checkLabel}>
                                  <input
                                    id={`fin_inc_${item.id}`}
                                    type="checkbox"
                                    checked={Boolean(item.included)}
                                    onChange={(e) => handleSaveInlineItem(item.id, { included: e.target.checked })}
                                  />
                                  <span>Publish item</span>
                                </label>
                                {item.affiliate_link && (
                                  <span className={`${styles.badge} ${styles.badgeInfo}`}>
                                    Affiliate: {item.affiliate_link}
                                  </span>
                                )}
                                {item.published_product_id && (
                                  <span className={`${styles.badge} ${styles.badgeSuccess}`}>
                                    Katalog ID: {item.published_product_id}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {item.studio_status === 'failed' && item.studio_error && (
                            <div className={styles.dangerBanner}>
                              Foto Studio gagal ({item.studio_provider || 'glabs'}): {item.studio_error}
                            </div>
                          )}

                          {warnings.map((w, idx) => (
                            <div key={idx} className={styles.warningBanner}>{w}</div>
                          ))}

                          {localErrors.length > 0 && (
                            <div className={styles.dangerBanner} role="alert">
                              {localErrors.join(' ')}
                            </div>
                          )}

                          <div className={styles.field}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <label htmlFor={`nama_${item.id}`} className={styles.fieldLabel}>Nama Final (8-70 karakter)</label>
                              <span className={`${styles.charCounter} ${(edit.nama_final.length < 8 || edit.nama_final.length > 70) ? styles.charCounterInvalid : ''}`}>
                                {edit.nama_final.length}/70
                              </span>
                            </div>
                            <input
                              id={`nama_${item.id}`}
                              type="text"
                              className={styles.input}
                              value={edit.nama_final}
                              onChange={(e) => setDraftEdits(prev => ({
                                ...prev,
                                [item.id]: { ...edit, nama_final: e.target.value }
                              }))}
                            />
                          </div>

                          <div className={styles.field}>
                            <label htmlFor={`usp_${item.id}`} className={styles.fieldLabel}>USP (1-5 baris diawali &quot;- &quot;, maks 14 kata/baris)</label>
                            <textarea
                              id={`usp_${item.id}`}
                              className={styles.textarea}
                              value={edit.usp}
                              onChange={(e) => setDraftEdits(prev => ({
                                ...prev,
                                [item.id]: { ...edit, usp: e.target.value }
                              }))}
                            />
                          </div>

                          <div className={styles.field}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <label htmlFor={`desc_${item.id}`} className={styles.fieldLabel}>Deskripsi Final (80-900 karakter)</label>
                              <span className={`${styles.charCounter} ${(edit.deskripsi_final.length < 80 || edit.deskripsi_final.length > 900) ? styles.charCounterInvalid : ''}`}>
                                {edit.deskripsi_final.length}/900
                              </span>
                            </div>
                            <textarea
                              id={`desc_${item.id}`}
                              className={styles.textarea}
                              value={edit.deskripsi_final}
                              onChange={(e) => setDraftEdits(prev => ({
                                ...prev,
                                [item.id]: { ...edit, deskripsi_final: e.target.value }
                              }))}
                            />
                          </div>

                          <div>
                            <button
                              type="button"
                              className={styles.btn}
                              disabled={busyItemId === item.id}
                              onClick={() => handleSaveInlineItem(item.id, { copy_draft: edit })}
                            >
                              Simpan Perubahan Copy
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      </main>

      {zoomModal && (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="zoomModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeZoomModal();
          }}
        >
          <div className={styles.modalDialog} style={{ maxWidth: 720 }}>
            <div className={styles.modalHead}>
              <h3 id="zoomModalTitle">{zoomModal.title || 'Perbesaran Foto Produk'}</h3>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSm}`}
                autoFocus
                onClick={closeZoomModal}
              >
                Tutup
              </button>
            </div>
            <div className={styles.lightboxGrid}>
              {(zoomModal.frames || []).map((frame, i) => (
                <div key={i} className={styles.photoBox}>
                  <div className={styles.photoBoxLabel}>
                    <span>{frame.label}</span>
                    {frame.badge && <span className={styles.mono}>{frame.badge}</span>}
                  </div>
                  <div className={styles.photoFrame}>
                    <img src={frame.src} width={320} height={320} alt={frame.label} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {regenModalItem && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="regenModalTitle">
          <div className={styles.modalDialog}>
            <div className={styles.modalHead}>
              <h3 id="regenModalTitle">Ganti Foto Sumber dan Regenerate Studio</h3>
              <button type="button" className={styles.btn} onClick={() => setRegenModalItem(null)}>
                Tutup
              </button>
            </div>

            {Array.isArray(regenModalItem.gallery_urls) && regenModalItem.gallery_urls.length > 0 && (
              <div>
                <div className={styles.fieldLabel} style={{ marginBottom: 8 }}>Pilih dari Galeri Scrape</div>
                <div className={styles.galleryStrip}>
                  {regenModalItem.gallery_urls.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`${styles.galleryThumb} ${!regenFile && regenGalleryIdx === idx ? styles.galleryThumbSelected : ''}`}
                      onClick={() => {
                        setRegenGalleryIdx(idx);
                        setRegenFile(null);
                      }}
                    >
                      <img src={url} width={48} height={48} alt="" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="regenFileInput" className={styles.fieldLabel}>Atau Upload Foto Baru</label>
              <input
                id="regenFileInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className={styles.input}
                onChange={(e) => setRegenFile(e.target.files?.[0] || null)}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="regenNoteInput" className={styles.fieldLabel}>Catatan Seleksi G-Labs (Opsional)</label>
              <input
                id="regenNoteInput"
                type="text"
                className={styles.input}
                value={regenNote}
                onChange={(e) => setRegenNote(e.target.value)}
                placeholder="Contoh: pertahankan botol utama, hapus stiker promo"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className={styles.btn} onClick={() => setRegenModalItem(null)}>Batal</button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={regenBusy}
                onClick={handleConfirmRegen}
              >
                {regenBusy ? 'Memproses...' : 'Jalankan Ulang Studio'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className={styles.toastBar} role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
