'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import styles from './PublishingScheduler.module.css';

const SearchIcon = ({ className }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="8" strokeWidth="2" />
    <path strokeLinecap="round" strokeWidth="2" d="M21 21l-4.35-4.35" />
  </svg>
);

const getWibDateStr = (isoOrDate) => {
  if (!isoOrDate) return '';
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(dt);
};

const getWibDateOffset = (daysDelta = 0) => {
  const todayWib = getWibDateStr(new Date());
  if (!daysDelta) return todayWib;
  const base = new Date(`${todayWib}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + daysDelta);
  return base.toISOString().slice(0, 10);
};

const getWibTimeStr = (isoString) => {
  if (!isoString) return '-';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta'
  }).format(dt);
};

const formatIndoDateLabel = (dateStr) => {
  if (!dateStr) return 'Semua Hari';
  const dt = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  });
};

const formatShortWibDate = (isoOrDateStr) => {
  if (!isoOrDateStr) return '';
  const dt = /^\d{4}-\d{2}-\d{2}$/.test(String(isoOrDateStr))
    ? new Date(`${isoOrDateStr}T00:00:00+07:00`)
    : new Date(isoOrDateStr);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Jakarta'
  });
};

const PLATFORM_LABELS = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  threads: 'Threads',
  linkedin: 'LinkedIn'
};

const PLATFORMS = [
  { key: 'tiktok', label: 'TikTok', color: 'var(--action-primary)' },
  { key: 'facebook', label: 'Facebook', color: 'var(--platform-facebook)' },
  { key: 'instagram', label: 'Instagram', color: 'var(--status-rose)' },
  { key: 'youtube', label: 'YouTube', color: 'var(--platform-youtube)' },
  { key: 'threads', label: 'Threads', color: 'var(--text-secondary)' },
  { key: 'linkedin', label: 'LinkedIn', color: 'var(--status-info)' }
];

const FilterIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
  </svg>
);

const ClockIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const CheckCircleIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const AlertCircleIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10" strokeWidth="2" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01" />
  </svg>
);

const RefreshCwIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

const CalendarIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <rect x="3" y="4" width="18" height="18" rx="2" strokeWidth="2" />
    <line x1="16" y1="2" x2="16" y2="6" strokeWidth="2" />
    <line x1="8" y1="2" x2="8" y2="6" strokeWidth="2" />
    <line x1="3" y1="10" x2="21" y2="10" strokeWidth="2" />
  </svg>
);

const XIcon = ({ style }) => (
  <svg style={style} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const YoutubeIcon = ({ style }) => (
  <svg style={style} viewBox="0 0 24 24" fill="currentColor">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
  </svg>
);

function extractHighCtrTitle(item) {
  if (!item) return '';
  let title = '';
  if (item.social_media_package_json) {
    try {
      const pkg = typeof item.social_media_package_json === 'string'
        ? JSON.parse(item.social_media_package_json)
        : item.social_media_package_json;
      title = pkg?.title || '';
    } catch (_) {}
  }
  if (!title) {
    title = item.title || item.hook || item.campaign_title || '';
  }
  return String(title || '').trim().replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 100);
}

export default function PublishingScheduler({
  initialPreloadItem = null,
  initialPreloadItems = null, // Prop baru untuk mode bulk scheduling
  onBackToLibrary = null,
  modalOnly = false,
  controlledBrandProfileId = null,
  onBrandChange = null,
  controlledAccountName = null,
  controlledContentRunIds = null,
  controlledProgramId = null
}) {
  const [activeTab, setActiveTab] = useState('list'); // 'list', 'calendar'
  const [jobs, setJobs] = useState([]);
  const [metrics, setMetrics] = useState({ scheduled: 0, publishedToday: 0, retryWait: 0, needsAction: 0, publishedTotal: 0 });
  const [summary, setSummary] = useState({ platforms: {}, brands: [], products: [] });
  const [productTableSearch, setProductTableSearch] = useState('');
  const listSectionRef = useRef(null);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [selectedJobDetail, setSelectedJobDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [deletingJobId, setDeletingJobId] = useState(null);
  const [clearingFailed, setClearingFailed] = useState(false);

  // Filters
  const [datePreset, setDatePreset] = useState('today'); // 'today' | 'tomorrow' | 'yesterday' | 'all' | 'custom'
  const [selectedDate, setSelectedDate] = useState(() => getWibDateOffset(0));
  const [filterBrandProfile, setFilterBrandProfile] = useState(controlledBrandProfileId || 'all');
  const [filterPlatform, setFilterPlatform] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [availableBrands, setAvailableBrands] = useState([]);

  const resolvedDateStr = useMemo(() => {
    if (datePreset === 'today') return getWibDateOffset(0);
    if (datePreset === 'tomorrow') return getWibDateOffset(1);
    if (datePreset === 'yesterday') return getWibDateOffset(-1);
    if (datePreset === 'custom') return selectedDate || getWibDateOffset(0);
    return null;
  }, [datePreset, selectedDate]);

  useEffect(() => {
    if (controlledBrandProfileId) {
      setFilterBrandProfile(controlledBrandProfileId);
    } else {
      setFilterBrandProfile('all');
    }
  }, [controlledBrandProfileId]);

  // Monthly Calendar Navigation State
  const [calendarDate, setCalendarDate] = useState(new Date());

  // Day Detail Modal State (Opsi B)
  const [showDayDetailModal, setShowDayDetailModal] = useState(false);
  const [selectedDayData, setSelectedDayData] = useState(null);

  // Modal Brand Filter State (Auto-synced with Calendar Filter on '+')
  const [modalBrandFilter, setModalBrandFilter] = useState('all');

  // Pause Control State
  const [isPaused, setIsPaused] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);

  // Helper Waktu Tayang Default: +10 Menit dari Sekarang (Zona WIB / Asia/Jakarta)
  const getWibNowPlusMinutes = (minutes = 10) => {
    const targetDate = new Date(Date.now() + minutes * 60 * 1000);
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const parts = formatter.formatToParts(targetDate);
    const get = (type) => parts.find(p => p.type === type)?.value;
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  };

  // Bulk Scheduling State & Unified Modal Setup
  const initialItemsList = useMemo(() => {
    if (Array.isArray(initialPreloadItems) && initialPreloadItems.length > 0) return initialPreloadItems;
    if (initialPreloadItem) return [initialPreloadItem];
    return [];
  }, [initialPreloadItems, initialPreloadItem]);

  const [bulkItems, setBulkItems] = useState(initialItemsList);
  const [isBulkMode, setIsBulkMode] = useState(initialItemsList.length > 1);
  const [bulkStrategy, setBulkStrategy] = useState('interval'); // 'interval', 'simultaneous', 'daily'
  const [bulkIntervalMinutes, setBulkIntervalMinutes] = useState(120);
  const [bulkDailyStep, setBulkDailyStep] = useState(1);
  const [bulkCaptionMode, setBulkCaptionMode] = useState('original'); // 'original' | 'custom'
  const [bulkExtraHashtags, setBulkExtraHashtags] = useState('');

  // Schedule Modal State
  const defaultScheduleTime = getWibNowPlusMinutes(10);
  const [showScheduleModal, setShowScheduleModal] = useState(Boolean(initialPreloadItem || (Array.isArray(initialPreloadItems) && initialPreloadItems.length > 0)));
  const [scheduleForm, setScheduleForm] = useState({
    content_id: initialItemsList[0]?.video_id || initialItemsList[0]?.id || '',
    account_ids: [],
    platform: 'facebook',
    publish_mode: 'live',
    media_type: 'reels',
    title: extractHighCtrTitle(initialItemsList[0]),
    caption: initialItemsList[0]?.caption || '',
    media_url: initialItemsList[0]?.url_asset || initialItemsList[0]?.nextcloud_url || '',
    scheduled_at: defaultScheduleTime,
    account_schedules: {},
    timezone: 'Asia/Jakarta',
    activeTabProvider: 'repliz',  // Default Repliz Cloud
    is_ai_generated: true
  });
  const [submittingSchedule, setSubmittingSchedule] = useState(false);
  const [preflightResult, setPreflightResult] = useState(null);
  const [runningPreflight, setRunningPreflight] = useState(false);
  const [reconnectDialog, setReconnectDialog] = useState({ open: false, reconnectUrl: '', message: '' });

  // Sync Props perubahan initialPreloadItem / initialPreloadItems
  useEffect(() => {
    if (Array.isArray(initialPreloadItems) && initialPreloadItems.length > 0) {
      setBulkItems(initialPreloadItems);
      setIsBulkMode(true);
      setShowScheduleModal(true);
      const first = initialPreloadItems[0];
      setScheduleForm(prev => ({
        ...prev,
        content_id: first.video_id || first.id || '',
        title: extractHighCtrTitle(first),
        caption: first.caption || '',
        media_url: first.url_asset || first.nextcloud_url || ''
      }));
    } else if (initialPreloadItem) {
      setBulkItems([initialPreloadItem]);
      setIsBulkMode(false);
      setShowScheduleModal(true);
      setScheduleForm(prev => ({
        ...prev,
        content_id: initialPreloadItem.video_id || '',
        title: extractHighCtrTitle(initialPreloadItem),
        caption: initialPreloadItem.caption || '',
        media_url: initialPreloadItem.url_asset || initialPreloadItem.nextcloud_url || ''
      }));
      setVideoSearchQuery(initialPreloadItem.video_id || '');
    }
  }, [initialPreloadItem, initialPreloadItems]);

  // Kalkulasi Jadwal Massal Terdistribusi (Memoized)
  const calculatedBulkSchedules = useMemo(() => {
    if (!bulkItems || bulkItems.length === 0) return [];

    let baseDate = new Date();
    try {
      if (scheduleForm.scheduled_at) {
        baseDate = new Date(scheduleForm.scheduled_at);
        if (isNaN(baseDate.getTime())) baseDate = new Date();
      }
    } catch (_) {
      baseDate = new Date();
    }

    return bulkItems.map((item, idx) => {
      const itemDate = new Date(baseDate.getTime());
      if (bulkStrategy === 'interval') {
        itemDate.setMinutes(itemDate.getMinutes() + (idx * bulkIntervalMinutes));
      } else if (bulkStrategy === 'daily') {
        itemDate.setDate(itemDate.getDate() + (idx * bulkDailyStep));
      }

      let finalCaption = item.caption || item.hook || '';
      if (bulkCaptionMode === 'custom' && scheduleForm.caption) {
        finalCaption = scheduleForm.caption;
      }
      if (bulkExtraHashtags && bulkExtraHashtags.trim()) {
        finalCaption = `${finalCaption.trim()} ${bulkExtraHashtags.trim()}`;
      }

      return {
        item,
        content_id: item.video_id || item.id,
        title: extractHighCtrTitle(item),
        scheduled_at: itemDate.toISOString(),
        displayTime: itemDate.toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: scheduleForm.timezone || 'Asia/Jakarta'
        }),
        caption: finalCaption,
        media_url: item.url_asset || item.nextcloud_url || ''
      };
    });
  }, [bulkItems, scheduleForm.scheduled_at, scheduleForm.timezone, scheduleForm.caption, bulkStrategy, bulkIntervalMinutes, bulkDailyStep, bulkCaptionMode, bulkExtraHashtags]);

  // Video Autocomplete & Settings State
  const [cloudBaseUrl, setCloudBaseUrl] = useState('');
  const [videoSearchQuery, setVideoSearchQuery] = useState(initialPreloadItem?.video_id || '');
  const [videoSearchResults, setVideoSearchResults] = useState([]);
  const [searchingVideos, setSearchingVideos] = useState(false);
  const [showVideoDropdown, setShowVideoDropdown] = useState(false);
  const [syncingAccounts, setSyncingAccounts] = useState(false);
  const searchTimeoutRef = useRef(null);

  // Cloud Folder Media Files State
  const [folderMediaFiles, setFolderMediaFiles] = useState([]);
  const [loadingMediaFiles, setLoadingMediaFiles] = useState(false);
  const [selectedMediaFileName, setSelectedMediaFileName] = useState('');
  const [showVideoPreview, setShowVideoPreview] = useState(false);

  // Reschedule & Account Connection Modal State
  const [rescheduleModalJob, setRescheduleModalJob] = useState(null);
  const [newScheduleTime, setNewScheduleTime] = useState('');
  const [submittingReschedule, setSubmittingReschedule] = useState(false);
  const [syncingJobId, setSyncingJobId] = useState(null);
  const [checkingHealthId, setCheckingHealthId] = useState(null);
  const [checkingAllHealth, setCheckingAllHealth] = useState(false);
  const [accountHealthMap, setAccountHealthMap] = useState({});
  const [showAccountsModal, setShowAccountsModal] = useState(false);
  const [allModalAccounts, setAllModalAccounts] = useState([]);
  const [showArchivedAccounts, setShowArchivedAccounts] = useState(false);
  const [archivingAccountId, setArchivingAccountId] = useState(null);
  const [deleteAccountConfirm, setDeleteAccountConfirm] = useState(null);
  const [accountFilterPlatform, setAccountFilterPlatform] = useState('all');
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [confirmedReconnect, setConfirmedReconnect] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState('');
  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Fetch available brand profiles
  useEffect(() => {
    fetch('/api/brand-profiles')
      .then(r => r.json())
      .then(data => {
        if (data.success && Array.isArray(data.brands)) {
          setAvailableBrands(data.brands);
        }
      })
      .catch(() => {});
  }, []);

  const normalizeBrandToken = useCallback((val) => {
    return String(val || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }, []);

  // Combined Brand Options (Strictly scoped to active tenant brand profiles & active tenant jobs)
  const allBrandOptions = useMemo(() => {
    const byToken = new Map();
    const addOption = (rawName) => {
      const name = String(rawName || '').trim();
      if (!name || name === 'all') return;
      const token = normalizeBrandToken(name);
      const key = token || name.toLowerCase();
      if (!byToken.has(key)) {
        byToken.set(key, { brand_name: name, token });
      }
    };
    // 1. Profil brand resmi milik tenant aktif
    availableBrands.forEach(b => addOption(b.brand_name));
    // 2. Brand yang terdapat pada item publishing aktif di tenant ini
    jobs.forEach(j => addOption(j.brand_profile));
    // 3. Brand terpilih dari tab atas ContentFlow jika belum masuk daftar
    if (controlledBrandProfileId && controlledBrandProfileId !== 'all') {
      addOption(controlledBrandProfileId);
    }
    return Array.from(byToken.values()).sort((a, b) => a.brand_name.localeCompare(b.brand_name));
  }, [availableBrands, jobs, controlledBrandProfileId, normalizeBrandToken]);

  const selectedBrandOptionValue = useMemo(() => {
    if (!filterBrandProfile || filterBrandProfile === 'all') return 'all';
    const targetToken = normalizeBrandToken(filterBrandProfile);
    const matched = allBrandOptions.find(opt =>
      opt.brand_name.toLowerCase() === filterBrandProfile.toLowerCase() ||
      (targetToken && opt.token === targetToken)
    );
    return matched ? matched.brand_name : filterBrandProfile;
  }, [filterBrandProfile, allBrandOptions, normalizeBrandToken]);

  const handleBrandSelectChange = (nextBrand) => {
    const val = nextBrand || 'all';
    setFilterBrandProfile(val);
    if (typeof onBrandChange === 'function') {
      onBrandChange(val);
    }
  };

  // Load Settings for Cloud Base Domain & Check Google OAuth Return Draft
  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data.success && data.data) {
          const sUrl = data.data.fb_server_url || data.data.nextcloud_url || '';
          setCloudBaseUrl(sUrl);
        }
      })
      .catch(() => {});

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const googleConnected = url.searchParams.get('google_connected');
        const googleError = url.searchParams.get('google_error');

        if (googleConnected === 'true') {
          const savedDraft = sessionStorage.getItem('makna_publishing_draft');
          if (savedDraft) {
            try {
              const parsed = JSON.parse(savedDraft);
              setScheduleForm(parsed);
              setShowScheduleModal(true);
              showToast('Koneksi Google berhasil diperbarui! 🎉 Melanjutkan jadwal posting...');
            } catch (_) {}
          }
          url.searchParams.delete('google_connected');
          url.searchParams.delete('google_email');
          window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : ''));
        } else if (googleError) {
          showToast(`Gagal menghubungkan Google: ${googleError} ❌`);
          url.searchParams.delete('google_error');
          window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : ''));
        }
      } catch (_) {}
    }
  }, []);

  // 1. Fetch Accounts
  const fetchAccounts = useCallback(async (isManualSync = false) => {
    if (isManualSync) setSyncingAccounts(true);
    try {
      const dedupeAccounts = (list) => {
        const seenKeys = new Set();
        return list.filter(acc => {
          const key = `${acc.platform}_${acc.facebook_page_id || ''}_${acc.instagram_user_id || ''}_${acc.provider || ''}_${acc.provider_account_id || ''}`;
          if (seenKeys.has(key)) return false;
          seenKeys.add(key);
          return true;
        });
      };

      if (isManualSync) {
        // Sync Meta and Repliz accounts in parallel
        const [resMeta, resRepliz] = await Promise.all([
          fetch('/api/v2/publishing/accounts?sync=1&provider=meta&includeArchived=1').then(r => r.json().catch(() => ({ success: false }))),
          fetch('/api/v2/publishing/accounts?sync=1&provider=repliz&includeArchived=1').then(r => r.json().catch(() => ({ success: false })))
        ]);

        const mergedData = [
          ...(Array.isArray(resMeta?.data) ? resMeta.data : []),
          ...(Array.isArray(resRepliz?.data) ? resRepliz.data : [])
        ];

        const unique = dedupeAccounts(mergedData);
        const activeOnly = unique.filter(a => a.status !== 'archived');
        setAllModalAccounts(unique);
        setAccounts(activeOnly);
        showToast(`Berhasil menyinkronkan ${activeOnly.length} akun aktif Meta & Repliz.`);
      } else {
        const res = await fetch('/api/v2/publishing/accounts?includeArchived=1');
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          const unique = dedupeAccounts(json.data);
          setAllModalAccounts(unique);
          setAccounts(unique.filter(a => a.status !== 'archived'));
        }
      }
    } catch (err) {
      console.error('Error fetching publishing accounts:', err);
      if (isManualSync) showToast('Gagal terhubung ke server');
    } finally {
      if (isManualSync) setSyncingAccounts(false);
    }
  }, []);

  const handleArchiveOrRestoreAccount = async (acc, nextStatus) => {
    setArchivingAccountId(acc.id);
    try {
      const res = await fetch(`/api/v2/publishing/accounts/${acc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memperbarui status akun.');
      }
      await fetchAccounts(false);
      showToast(
        nextStatus === 'archived'
          ? `Akun ${acc.display_name} diarsipkan. Riwayat posting & metrik tetap aman.`
          : `Akun ${acc.display_name} dipulihkan ke daftar akun aktif.`
      );
    } catch (err) {
      showToast(`Gagal mengubah status akun: ${err.message}`);
    } finally {
      setArchivingAccountId(null);
    }
  };

  const handleOpenDeleteAccountDialog = async (acc) => {
    setDeleteAccountConfirm({
      account: acc,
      impact: null,
      loadingImpact: true,
      deleting: false,
      error: null
    });
    try {
      const res = await fetch(`/api/v2/publishing/accounts/${acc.id}?impact=1`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memeriksa data akun.');
      }
      setDeleteAccountConfirm(prev => prev && prev.account.id === acc.id
        ? { ...prev, impact: json.impact || { activeJobs: 0, publishedJobs: 0, totalJobs: 0, metricRows: 0 }, loadingImpact: false }
        : prev
      );
    } catch (err) {
      setDeleteAccountConfirm(prev => prev && prev.account.id === acc.id
        ? { ...prev, loadingImpact: false, error: err.message }
        : prev
      );
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deleteAccountConfirm?.account) return;
    const targetAcc = deleteAccountConfirm.account;
    setDeleteAccountConfirm(prev => prev ? { ...prev, deleting: true, error: null } : prev);
    try {
      const res = await fetch(`/api/v2/publishing/accounts/${targetAcc.id}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.impact) {
          setDeleteAccountConfirm(prev => prev ? { ...prev, deleting: false, impact: json.impact, error: json.error } : prev);
          return;
        }
        throw new Error(json.error || 'Gagal menghapus akun.');
      }
      setDeleteAccountConfirm(null);
      await fetchAccounts(false);
      fetchJobs();
      showToast(`Akun ${targetAcc.display_name} berhasil dihapus permanen.`);
    } catch (err) {
      setDeleteAccountConfirm(prev => prev ? { ...prev, deleting: false, error: err.message } : prev);
    }
  };

  // Debounced Video Search in Content Flow
  const handleSearchVideos = (query, brandOverride = null) => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    const activeBrand = brandOverride !== null ? brandOverride : modalBrandFilter;
    setSearchingVideos(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const qParam = query && query.trim() ? `q=${encodeURIComponent(query.trim())}` : '';
        const brandParam = activeBrand && activeBrand !== 'all' ? `account=${encodeURIComponent(activeBrand)}` : '';
        const qStr = [qParam, brandParam, 'limit=15'].filter(Boolean).join('&');
        const res = await fetch(`/api/content-flow?${qStr}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.items)) {
          setVideoSearchResults(json.items);
          setShowVideoDropdown(true);
        }
      } catch (e) {
        console.warn('Video search error:', e);
      } finally {
        setSearchingVideos(false);
      }
    }, 200);
  };

  // Scan Folder Media Files (Auto-Detect *_video_final.mp4)
  const fetchMediaFiles = async (videoId, customUrl = null) => {
    if (!videoId && !customUrl) return;
    setLoadingMediaFiles(true);
    try {
      const q = `videoId=${encodeURIComponent(videoId || '')}&folderUrl=${encodeURIComponent(customUrl || '')}`;
      const res = await fetch(`/api/content-flow/media-files?${q}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.files) && json.files.length > 0) {
        setFolderMediaFiles(json.files);
        const best = json.defaultFile || json.files[0];
        if (best) {
          setSelectedMediaFileName(best.name);
          setScheduleForm(prev => ({
            ...prev,
            media_url: best.directUrl,
            media_type: (best.mediaType || 'video') === 'video' ? 'reels' : best.mediaType
          }));
        }
      } else {
        setFolderMediaFiles([]);
      }
    } catch (e) {
      console.warn('Failed to scan folder media files:', e);
    } finally {
      setLoadingMediaFiles(false);
    }
  };

  const handleSelectMediaFile = (fileName) => {
    setSelectedMediaFileName(fileName);
    const found = folderMediaFiles.find(f => f.name === fileName);
    if (found) {
      setScheduleForm(prev => ({
        ...prev,
        media_url: found.directUrl,
        media_type: (found.mediaType || 'video') === 'video' ? 'reels' : found.mediaType
      }));
    }
  };

  // Autoload Selected Video Data into Schedule Form
  const selectVideoItem = (item) => {
    // 1. Resolve media type
    const rawAsset = item.url_asset || item.nextcloud_url || '';
    const isImage = /\.(png|jpg|jpeg|webp)$/i.test(rawAsset);
    const mediaType = isImage ? 'image' : 'reels';

    // 2. Resolve public URL
    let resolvedMediaUrl = '';
    if (item.nextcloud_url && item.nextcloud_url.startsWith('http')) {
      resolvedMediaUrl = item.nextcloud_url;
    } else if (item.url_asset && item.url_asset.startsWith('http')) {
      resolvedMediaUrl = item.url_asset;
    } else if (rawAsset) {
      if (cloudBaseUrl) {
        resolvedMediaUrl = `${cloudBaseUrl.replace(/\/$/, '')}/${rawAsset.replace(/^\//, '')}`;
      } else {
        resolvedMediaUrl = rawAsset;
      }
    }

    // 3. Resolve caption & hashtags
    let autoCaption = item.caption || '';
    if (!autoCaption && (item.campaign_title || item.hook)) {
      const topic = item.campaign_title || item.hook || 'Resep Spesial';
      autoCaption = `✨ ${topic.toUpperCase()} ✨\n\n${item.hook || ''}\n\n${item.nama_produk ? `Produk: ${item.nama_produk}\n` : ''}#${(item.account_name || 'resep').replace(/\s+/g, '')} #kuliner #viral #fyp`;
    }

    const autoTitle = extractHighCtrTitle(item);

    setScheduleForm(prev => ({
      ...prev,
      content_id: item.video_id,
      media_url: resolvedMediaUrl,
      media_type: mediaType,
      caption: autoCaption,
      title: autoTitle
    }));
    setVideoSearchQuery(`${item.video_id} - ${item.campaign_title || item.hook || item.nama_produk || ''}`);
    setShowVideoDropdown(false);

    // Auto-scan folder for *_video_final.mp4 and set direct download URL
    fetchMediaFiles(item.video_id, item.nextcloud_url);
  };

  // 2. Fetch Jobs and Metrics
  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      params.set('view', 'all');

      if (activeTab === 'calendar') {
        const year = calendarDate.getFullYear();
        const month = calendarDate.getMonth();
        const monthStart = new Date(Date.UTC(year, month, 1));
        monthStart.setUTCDate(monthStart.getUTCDate() - 7);
        const monthEnd = new Date(Date.UTC(year, month + 1, 0));
        monthEnd.setUTCDate(monthEnd.getUTCDate() + 7);
        params.set('startDate', monthStart.toISOString());
        params.set('endDate', monthEnd.toISOString());
        params.set('limit', '500');
      } else {
        if (resolvedDateStr) params.set('date', resolvedDateStr);
        params.set('limit', '200');
        params.set('includeSummary', '1');
      }

      if (filterBrandProfile !== 'all') params.set('brand', filterBrandProfile);
      if (filterPlatform !== 'all') params.set('platform', filterPlatform);
      if (filterStatus !== 'all') params.set('status', filterStatus);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());

      const res = await fetch(`/api/v2/publishing/jobs?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memuat jadwal publikasi.');
      }
      setJobs(json.data || []);
      if (json.metrics) {
        setMetrics({
          ...json.metrics,
          publishedTotal: typeof json.publishedTotal === 'number' ? json.publishedTotal : (json.metrics.publishedToday || 0)
        });
      }
      if (json.summary) {
        setSummary({
          platforms: json.summary.platforms || {},
          brands: Array.isArray(json.summary.brands) ? json.summary.brands : [],
          products: Array.isArray(json.summary.products) ? json.summary.products : []
        });
      }
    } catch (err) {
      console.error('Error fetching publishing jobs:', err);
      setFetchError(err.message || 'Gagal menghubungi server jadwal publikasi.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, calendarDate, resolvedDateStr, filterBrandProfile, filterPlatform, filterStatus, searchTerm]);

  // 3. Fetch Control Status (Global Pause)
  const fetchControl = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/publishing/control');
      const json = await res.json();
      if (json.success && json.data) {
        setIsPaused(Boolean(json.data.is_paused));
      }
    } catch (err) {
      console.error('Error fetching control:', err);
    }
  }, []);

  // Close drawer / modals on Escape
  useEffect(() => {
    if (!selectedJobId && !showDayDetailModal && !showAccountsModal && !deleteAccountConfirm) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (deleteAccountConfirm && !deleteAccountConfirm.deleting) {
          setDeleteAccountConfirm(null);
        } else if (showAccountsModal) {
          setShowAccountsModal(false);
        } else if (selectedJobId) {
          setSelectedJobId(null);
          setSelectedJobDetail(null);
        } else if (showDayDetailModal) {
          setShowDayDetailModal(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedJobId, showDayDetailModal, showAccountsModal, deleteAccountConfirm]);

  // 4. Fetch Selected Job Detail
  useEffect(() => {
    if (!selectedJobId) {
      setSelectedJobDetail(null);
      return;
    }
    let isCurrent = true;
    setLoadingDetail(true);
    fetch(`/api/v2/publishing/jobs/${selectedJobId}`)
      .then(res => res.json())
      .then(json => {
        if (isCurrent && json.success) {
          setSelectedJobDetail(json.data);
        }
      })
      .catch(err => console.error('Error fetching job detail:', err))
      .finally(() => {
        if (isCurrent) setLoadingDetail(false);
      });

    return () => { isCurrent = false; };
  }, [selectedJobId]);

  useEffect(() => {
    fetchAccounts();
    fetchControl();
  }, [fetchAccounts, fetchControl]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Scan media files on modal open if video content is loaded
  useEffect(() => {
    if (showScheduleModal && scheduleForm.content_id) {
      fetchMediaFiles(scheduleForm.content_id, scheduleForm.media_url);
    }
  }, [showScheduleModal, scheduleForm.content_id]);

  // Preflight Runner
  const runPreflight = async () => {
    if (!scheduleForm.account_ids.length && !scheduleForm.media_url && !scheduleForm.caption) return;
    setRunningPreflight(true);
    try {
      const res = await fetch('/api/v2/publishing/preflight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaUrl: scheduleForm.media_url,
          mediaType: scheduleForm.media_type,
          caption: scheduleForm.caption,
          accountIds: scheduleForm.account_ids
        })
      });
      const json = await res.json();
      setPreflightResult(json);
    } catch (err) {
      console.warn('Preflight error:', err);
    } finally {
      setRunningPreflight(false);
    }
  };

  // Toggle Global Pause
  const handleTogglePause = async () => {
    setTogglingPause(true);
    try {
      const nextState = !isPaused;
      const res = await fetch('/api/v2/publishing/control', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPaused: nextState })
      });
      const json = await res.json();
      if (json.success) {
        setIsPaused(nextState);
        showToast(nextState ? 'Worker publishing berhasil dijeda ⏸️' : 'Worker publishing dilanjutkan ▶️');
      } else {
        showToast(`Gagal mengubah status: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    } finally {
      setTogglingPause(false);
    }
  };

  // Cancel Job
  const handleCancelJob = async (jobId) => {
    if (!confirm('Apakah Anda yakin ingin membatalkan jadwal publikasi ini?')) return;
    try {
      const res = await fetch(`/api/v2/publishing/jobs/${jobId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' })
      });
      const json = await res.json();
      if (json.success) {
        showToast('Jadwal publikasi berhasil dibatalkan 🚫');
        fetchJobs();
        setSelectedDayData(prev => {
          if (!prev) return null;
          return {
            ...prev,
            jobs: prev.jobs.map(j => j.id === jobId ? { ...j, status: 'cancelled' } : j)
          };
        });
      } else {
        showToast(`Gagal membatalkan: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    }
  };

  // Manual Retry Job
  const handleRetryJob = async (jobId, opts = {}) => {
    try {
      const res = await fetch(`/api/v2/publishing/jobs/${jobId}/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmedReconnect: opts.confirmedReconnect === true })
      });
      const json = await res.json();
      if (json.success) {
        showToast('Job berhasil dijadwalkan ulang untuk dicoba kembali 🔄');
        fetchJobs();
        if (selectedJobId === jobId) {
          fetch(`/api/v2/publishing/jobs/${jobId}`)
            .then(r => r.json())
            .then(d => { if (d.success) setSelectedJobDetail(d.data); });
        }
      } else if (json.code === 'RECONNECT_CONFIRMATION_REQUIRED') {
        showToast('⚠️ Hubungkan ulang akun di Repliz terlebih dahulu dan centang konfirmasi sebelum mencoba lagi.');
      } else {
        showToast(`Gagal retry: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    }
  };

  // Delete Single Job
  const handleDeleteJob = async (jobId) => {
    if (!window.confirm(`Hapus jadwal publikasi #${jobId} dari antrean?`)) return;
    setDeletingJobId(jobId);
    try {
      const res = await fetch(`/api/v2/publishing/jobs/${jobId}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message || 'Jadwal berhasil dihapus ✨');
        if (selectedJobId === jobId) {
          setSelectedJobId(null);
          setSelectedJobDetail(null);
        }
        fetchJobs();
      } else {
        showToast(`Gagal menghapus: ${json.error || 'Terjadi kesalahan'} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    } finally {
      setDeletingJobId(null);
    }
  };

  // Clear All Failed Jobs
  const handleClearFailedJobs = async () => {
    if (typeof window !== 'undefined' && !window.confirm('Bersihkan semua jadwal publikasi yang gagal/perlu tindakan?')) return;
    setClearingFailed(true);
    try {
      const res = await fetch('/api/v2/publishing/jobs?action=clear-failed', {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message || 'Antrean gagal berhasil dibersihkan ✨');
        if (selectedJobDetail?.status === 'failed' || selectedJobDetail?.status === 'needs_review') {
          setSelectedJobId(null);
          setSelectedJobDetail(null);
        }
        fetchJobs();
      } else {
        showToast(`Gagal membersihkan: ${json.error || 'Terjadi kesalahan'} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    } finally {
      setClearingFailed(false);
    }
  };

  // Check Account Health (Single)
  const handleCheckAccountHealth = async (accountId) => {
    setCheckingHealthId(accountId);
    try {
      const res = await fetch(`/api/v2/publishing/accounts/${accountId}/health`, { method: 'POST' });
      const json = await res.json();
      if (json.success && json.data) {
        setAccountHealthMap(prev => ({
          ...prev,
          [accountId]: {
            checked: true,
            isConnected: json.data.isConnected,
            status: json.data.status,
            lastErrorCode: json.data.lastErrorCode,
            lastErrorMessage: json.data.lastErrorMessage,
            lastVerifiedAt: json.data.lastVerifiedAt
          }
        }));
        showToast(json.data.isConnected ? `Koneksi akun ${json.data.displayName} aktif & valid! 🟢` : `⚠️ ${json.data.lastErrorMessage || 'Akun terdeteksi terputus'}`);
        fetchAccounts();
      } else {
        showToast(`Gagal periksa akun: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    } finally {
      setCheckingHealthId(null);
    }
  };

  // Check All Accounts Health Batch
  const handleCheckAllAccountsHealth = async () => {
    if (!accounts || accounts.length === 0) {
      showToast('Tidak ada akun terhubung untuk diperiksa');
      return;
    }
    setCheckingAllHealth(true);
    let successCount = 0;
    let failCount = 0;

    try {
      for (const acc of accounts) {
        try {
          const res = await fetch(`/api/v2/publishing/accounts/${acc.id}/health`, { method: 'POST' });
          const json = await res.json();
          if (json.success && json.data) {
            setAccountHealthMap(prev => ({
              ...prev,
              [acc.id]: {
                checked: true,
                isConnected: json.data.isConnected,
                status: json.data.status,
                lastErrorCode: json.data.lastErrorCode,
                lastErrorMessage: json.data.lastErrorMessage,
                lastVerifiedAt: json.data.lastVerifiedAt
              }
            }));
            if (json.data.isConnected) successCount++;
            else failCount++;
          } else {
            failCount++;
          }
        } catch (_) {
          failCount++;
        }
      }
      await fetchAccounts();
      showToast(`Pemeriksaan selesai: ${successCount} aktif 🟢, ${failCount} bermasalah ⚠️`);
    } catch (err) {
      showToast(`Gagal memeriksa akun: ${err.message} ❌`);
    } finally {
      setCheckingAllHealth(false);
    }
  };

  // Sync Status & Canonical URL from Meta Graph API
  const handleSyncMetaPost = async (jobId) => {
    setSyncingJobId(jobId);
    try {
      const res = await fetch(`/api/v2/publishing/jobs/${jobId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync-meta' })
      });
      const json = await res.json();
      if (json.success) {
        showToast('Status & URL postingan berhasil disinkronkan dari Meta! 🟢');
        fetchJobs();
        if (selectedJobId === jobId) {
          fetch(`/api/v2/publishing/jobs/${jobId}`)
            .then(r => r.json())
            .then(d => { if (d.success) setSelectedJobDetail(d.data); });
        }
      } else {
        showToast(`Gagal sinkronisasi Meta: ${json.error || 'Terjadi kesalahan'} ❌`);
      }
    } catch (err) {
      showToast('Gagal terhubung ke server saat sinkronisasi Meta ❌');
    } finally {
      setSyncingJobId(null);
    }
  };

  // Approve Job
  const handleApproveJob = async (jobId) => {
    if (!confirm('Apakah Anda yakin ingin menyetujui (Approve) jadwal postingan ini untuk dipublikasikan langsung?')) return;
    try {
      const res = await fetch(`/api/v2/publishing/jobs/${jobId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve' })
      });
      const json = await res.json();
      if (json.success) {
        showToast('Jadwal publikasi berhasil disetujui! 🟢');
        fetchJobs();
        if (selectedJobId === jobId) {
          fetch(`/api/v2/publishing/jobs/${jobId}`)
            .then(r => r.json())
            .then(d => { if (d.success) setSelectedJobDetail(d.data); });
        }
      } else {
        showToast(`Gagal menyetujui: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    }
  };

  // Submit Reschedule
  const handleExecuteReschedule = async () => {
    if (!rescheduleModalJob || !newScheduleTime) return;
    setSubmittingReschedule(true);
    try {
      const res = await fetch(`/api/v2/publishing/jobs/${rescheduleModalJob.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reschedule',
          scheduledAt: new Date(newScheduleTime).toISOString()
        })
      });
      const json = await res.json();
      if (json.success) {
        showToast('Jadwal baru berhasil disimpan 📅');
        setRescheduleModalJob(null);
        fetchJobs();
      } else {
        showToast(`Gagal ubah jadwal: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    } finally {
      setSubmittingReschedule(false);
    }
  };

  // Submit New Schedule Form (Unified Single & Bulk Mode)
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (isBulkMode) {
      if (!bulkItems.length || !scheduleForm.account_ids.length) {
        showToast('Pilih minimal satu akun dan pastikan daftar konten bulk tidak kosong ⚠️');
        return;
      }
    } else {
      if (!scheduleForm.content_id || !scheduleForm.account_ids.length) {
        showToast('Pilih minimal satu akun dan ID konten ⚠️');
        return;
      }
    }

    const selectedAccounts = accounts.filter(account => scheduleForm.account_ids.includes(account.id));
    if (scheduleForm.publish_mode === 'draft' && selectedAccounts.some(account => account.platform === 'instagram')) {
      showToast('Instagram tidak mendukung draft pada scheduler ini. Pilih mode Live. ⚠️');
      return;
    }
    setSubmittingSchedule(true);
    try {
      let res;
      if (isBulkMode) {
        const bulkPayload = {
          items: calculatedBulkSchedules.map(bs => ({
            content_id: bs.content_id,
            title: bs.title || (scheduleForm.title ? scheduleForm.title.slice(0, 100) : ''),
            caption: bs.caption,
            media_url: bs.media_url,
            scheduled_at: bs.scheduled_at
          })),
          account_ids: scheduleForm.account_ids,
          publish_mode: scheduleForm.publish_mode,
          media_type: scheduleForm.media_type,
          timezone: scheduleForm.timezone,
          is_ai_generated: !!scheduleForm.is_ai_generated
        };

        res = await fetch('/api/v2/publishing/bulk-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bulkPayload)
        });
      } else {
        const schedulesIso = {};
        for (const accId of scheduleForm.account_ids) {
          const timeVal = scheduleForm.account_schedules?.[accId] || scheduleForm.scheduled_at;
          if (timeVal) {
            schedulesIso[accId] = new Date(timeVal).toISOString();
          }
        }

        const payload = {
          content_id: scheduleForm.content_id,
          account_ids: scheduleForm.account_ids,
          publish_mode: scheduleForm.publish_mode,
          media_type: scheduleForm.media_type,
          title: (scheduleForm.title || '').trim().replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 100),
          caption: scheduleForm.caption,
          media_url: scheduleForm.media_url,
          scheduled_at: new Date(scheduleForm.scheduled_at).toISOString(),
          schedules: schedulesIso,
          timezone: scheduleForm.timezone,
          is_ai_generated: !!scheduleForm.is_ai_generated
        };

        res = await fetch('/api/v2/publishing/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      const json = await res.json();

      if (json.success) {
        showToast(isBulkMode
          ? `Berhasil menjadwalkan ${calculatedBulkSchedules.length} konten massal! 🎉`
          : `Berhasil menjadwalkan konten! 🎉`
        );
        try { sessionStorage.removeItem('makna_publishing_draft'); } catch (_) {}
        setShowScheduleModal(false);
        if (onBackToLibrary) onBackToLibrary();
        fetchJobs();
      } else if (json.code === 'REPLIZ_ACCOUNT_DISCONNECTED' || json.code === 'REPLIZ_FACEBOOK_PERMISSION_REQUIRED') {
        try { sessionStorage.setItem('makna_publishing_draft', JSON.stringify(scheduleForm)); } catch (_) {}
        setReconnectDialog({
          open: true,
          isRepliz: true,
          reconnectUrl: json.reconnectUrl || 'https://repliz.com/user/account',
          message: json.error || 'Akun media sosial terputus di Repliz. Silakan hubungkan ulang (reconnect) akun Anda di Repliz, lalu coba kembali.'
        });
      } else if (json.code === 'GOOGLE_REAUTH_REQUIRED') {
        try { sessionStorage.setItem('makna_publishing_draft', JSON.stringify(scheduleForm)); } catch (_) {}
        setReconnectDialog({
          open: true,
          isRepliz: false,
          reconnectUrl: json.reconnectUrl || '/api/google/auth?returnTo=%2Fcontent-flow%3Fview%3Dpublishing',
          message: json.error || 'Koneksi Google Drive perlu dihubungkan ulang sebelum menjadwalkan konten.'
        });
      } else if (json.code === 'GOOGLE_DRIVE_FOLDER_MISSING') {
        showToast(`⚠️ Folder Google Drive belum dikonfigurasi. Atur di Settings.`);
      } else {
        showToast(`Gagal menjadwalkan: ${json.error} ❌`);
      }
    } catch (err) {
      showToast(`Error: ${err.message} ❌`);
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const formatScheduleTime = (isoString, tz = 'Asia/Jakarta') => {
    if (!isoString) return '-';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    return date.toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: tz
    }) + ` (${tz === 'Asia/Jakarta' ? 'WIB' : tz})`;
  };

  const getStatusBadge = (status, approvalStatus) => {
    if (status === 'scheduled' && approvalStatus === 'pending_approval') {
      return <span style={{ background: 'var(--status-warning-soft)', color: 'var(--status-warning)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-warning)' }}></span>PENDING APPROVAL</span>;
    }
    switch (status) {
      case 'published':
        return <span style={{ background: 'var(--status-success-soft)', color: 'var(--status-success)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-success)' }}></span>PUBLISHED</span>;
      case 'draft_created':
        return <span style={{ background: 'var(--status-info-soft)', color: 'var(--status-info)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-info)' }}></span>DRAFT CREATED</span>;
      case 'scheduled':
        return <span style={{ background: 'var(--status-info-soft)', color: 'var(--status-info)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-info)' }}></span>SCHEDULED</span>;
      case 'processing':
      case 'publishing':
      case 'creating_container':
      case 'uploading_media':
      case 'waiting_media':
        return <span style={{ background: 'var(--status-neutral-soft)', color: 'var(--status-neutral)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-neutral)' }}></span>PROCESSING</span>;
      case 'verifying':
        return <span style={{ background: 'var(--status-warning-soft)', color: 'var(--status-warning)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-warning)' }}></span>VERIFYING</span>;
      case 'retry_wait':
        return <span style={{ background: 'var(--status-warning-soft)', color: 'var(--status-warning)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-warning)' }}></span>RETRY WAIT</span>;
      case 'needs_review':
        return <span style={{ background: 'var(--status-warning-soft)', color: 'var(--status-warning)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-warning)' }}></span>NEEDS REVIEW</span>;
      case 'failed':
        return <span style={{ background: 'var(--status-danger-soft)', color: 'var(--status-danger)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-danger)' }}></span>FAILED</span>;
      case 'cancelled':
        return <span style={{ background: 'var(--surface)', color: 'var(--text-muted)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--text-muted)' }}></span>CANCELLED</span>;
      default:
        return <span style={{ background: 'var(--surface)', color: 'var(--text-muted)', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800 }}>{status}</span>;
    }
  };

  // Monthly Calendar generator (WIB timezone, consistent with published_at vs scheduled_at)
  const calendarMonthData = useMemo(() => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const todayStr = getWibDateOffset(0);

    const jobsByWibDate = new Map();
    for (const j of jobs) {
      const dateKey = j.status === 'published'
        ? getWibDateStr(j.published_at || j.verified_at || j.updated_at || j.scheduled_at)
        : getWibDateStr(j.scheduled_at);
      if (!dateKey) continue;
      if (!jobsByWibDate.has(dateKey)) jobsByWibDate.set(dateKey, []);
      jobsByWibDate.get(dateKey).push(j);
    }

    // 0 = Senin, 6 = Minggu
    let startDayOfWeek = firstDay.getDay() - 1;
    if (startDayOfWeek === -1) startDayOfWeek = 6;

    const days = [];
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dateNum = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, dateNum);
      const dateStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}-${String(dateNum).padStart(2, '0')}`;
      days.push({
        dateNum,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        jobs: jobsByWibDate.get(dateStr) || []
      });
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({
        dateNum: d,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        jobs: jobsByWibDate.get(dateStr) || []
      });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let t = 1; t <= remaining; t++) {
      const nextDate = new Date(year, month + 1, t);
      const dateStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
      days.push({
        dateNum: t,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        jobs: jobsByWibDate.get(dateStr) || []
      });
    }

    return days;
  }, [calendarDate, jobs]);

  const handleJumpToDate = (dateStr) => {
    if (!dateStr) return;
    const todayStr = getWibDateOffset(0);
    const tomorrowStr = getWibDateOffset(1);
    const yesterdayStr = getWibDateOffset(-1);
    setSelectedDate(dateStr);
    if (dateStr === todayStr) setDatePreset('today');
    else if (dateStr === tomorrowStr) setDatePreset('tomorrow');
    else if (dateStr === yesterdayStr) setDatePreset('yesterday');
    else setDatePreset('custom');
    setActiveTab('list');
  };

  const handleResetFilters = () => {
    setDatePreset('today');
    setSelectedDate(getWibDateOffset(0));
    handleBrandSelectChange('all');
    setFilterPlatform('all');
    setFilterStatus('all');
    setSearchTerm('');
    setProductTableSearch('');
  };

  const handleToggleMetricStatus = (targetStatus) => {
    setFilterStatus(prev => (prev === targetStatus ? 'all' : targetStatus));
    setActiveTab('list');
  };

  const processedSummaryProducts = useMemo(() => {
    const list = Array.isArray(summary.products) ? summary.products : [];
    const q = productTableSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(p =>
      (p.product_name && p.product_name.toLowerCase().includes(q)) ||
      (p.brand && p.brand.toLowerCase().includes(q))
    );
  }, [summary.products, productTableSearch]);

  const renderPillCount = (val, toneClass) => {
    if (!val) return <span className={styles.pillZero}>0</span>;
    return <span className={`${styles.pillNum} ${toneClass}`}>{val}</span>;
  };

  // Calendar Month Navigation
  const handlePrevMonth = () => {
    setCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleCurrentMonth = () => {
    setCalendarDate(new Date());
  };

  // Open Schedule Modal with specific date & pre-selected brand filter
  const handleOpenScheduleForDate = (targetDateStr) => {
    const timeVal = `${targetDateStr}T10:00`;
    setScheduleForm(prev => ({
      ...prev,
      scheduled_at: timeVal
    }));
    const brandToSelect = filterBrandProfile !== 'all' ? filterBrandProfile : 'all';
    setModalBrandFilter(brandToSelect);
    handleSearchVideos('', brandToSelect);
    setShowScheduleModal(true);
  };

  const handleOpenScheduleModal = () => {
    const brandToSelect = filterBrandProfile !== 'all' ? filterBrandProfile : 'all';
    setModalBrandFilter(brandToSelect);
    handleSearchVideos(videoSearchQuery, brandToSelect);
    setShowScheduleModal(true);
  };

  const handleCloseModal = () => {
    setShowScheduleModal(false);
    if (onBackToLibrary) onBackToLibrary();
  };

  if (modalOnly && !showScheduleModal) {
    return null;
  }

  return (
    <div style={{ color: 'var(--text-primary)', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <style>{`
        @keyframes cfDrawerSlideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        @keyframes cfFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .cf-drawer-panel {
          animation: cfDrawerSlideIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .cf-drawer-backdrop {
          animation: cfFadeIn 0.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
      `}</style>
      {/* Toast */}
      {toastMsg && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 9999,
          background: 'var(--surface)', border: '1px solid var(--status-info)', color: '#93c5fd',
          padding: '12px 20px', borderRadius: 10, fontSize: 13, fontWeight: 700,
          boxShadow: '0 10px 25px rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', gap: 8
        }}>
          <CheckCircleIcon style={{ width: 18, height: 18 }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {!modalOnly && (
        <div className={styles.root}>
          {/* Top Headline & Actions */}
          <div className={styles.headerRow}>
            <div>
              <h2 className={styles.headerTitle}>Antrean &amp; Jadwal Publikasi</h2>
              <p className={styles.headerSubtitle}>
                Pantau jadwal tayang, status published aktual, dan antrean gagal per hari (WIB) serta brand.
              </p>
            </div>
            <div className={styles.headerActions}>
              {onBackToLibrary && (
                <button type="button" onClick={onBackToLibrary} className={styles.btn}>
                  Kembali ke Library
                </button>
              )}
              <button
                type="button"
                onClick={handleTogglePause}
                disabled={togglingPause}
                aria-pressed={isPaused}
                className={`${styles.btn} ${isPaused ? styles.btnDangerSoft : ''}`}
              >
                <span>{isPaused ? 'Lanjutkan Worker' : 'Pause Worker'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAccountsModal(true)}
                className={styles.btn}
                title="Kelola koneksi akun sosial media dan periksa kesehatan sesi"
              >
                <span>Status Akun</span>
                <span className={`${styles.accountCountBadge} ${accounts.length === 0 ? styles.accountCountEmpty : ''}`}>
                  {accounts.length}
                </span>
              </button>
              <button
                type="button"
                onClick={handleOpenScheduleModal}
                className={`${styles.btn} ${styles.btnPrimary}`}
              >
                <span>+ Jadwalkan Konten</span>
              </button>
            </div>
          </div>

          {/* Filter Card (Gaya ContentFlowAnalytics) */}
          <section className={styles.filterCard} aria-label="Filter Jadwal Publikasi">
            <div className={styles.filterTopRow}>
              <h2 className={styles.filterTitle}>
                <FilterIcon style={{ width: 16, height: 16, color: 'var(--action-primary)' }} />
                <span>Filter CF Scheduling</span>
                <span className={styles.sectionSub}>
                  {[
                    resolvedDateStr ? `${formatIndoDateLabel(resolvedDateStr)} (WIB)` : 'Semua Hari (WIB)',
                    selectedBrandOptionValue === 'all' ? 'Semua Brand' : `@${selectedBrandOptionValue}`,
                    filterPlatform !== 'all' ? (PLATFORM_LABELS[filterPlatform] || filterPlatform) : null
                  ].filter(Boolean).join(' · ')}
                </span>
              </h2>
              <div className={styles.filterActions}>
                <button type="button" onClick={handleResetFilters} className={styles.btn}>
                  Reset Filter
                </button>
                <button type="button" onClick={fetchJobs} className={`${styles.btn} ${styles.btnPrimary}`} disabled={loading}>
                  Muat Ulang
                </button>
              </div>
            </div>

            <div className={styles.filterGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="pub-filter-time">Waktu (WIB)</label>
                <select
                  id="pub-filter-time"
                  className={styles.fieldControl}
                  value={datePreset}
                  onChange={(e) => {
                    const nextPreset = e.target.value;
                    setDatePreset(nextPreset);
                    if (nextPreset === 'today') setSelectedDate(getWibDateOffset(0));
                    else if (nextPreset === 'tomorrow') setSelectedDate(getWibDateOffset(1));
                    else if (nextPreset === 'yesterday') setSelectedDate(getWibDateOffset(-1));
                    else if (nextPreset === 'custom' && !selectedDate) setSelectedDate(getWibDateOffset(0));
                  }}
                >
                  <option value="today">Hari Ini</option>
                  <option value="tomorrow">Besok</option>
                  <option value="yesterday">Kemarin</option>
                  <option value="all">Semua Hari</option>
                  <option value="custom">Pilih Tanggal (Kalender)</option>
                </select>
              </div>

              {datePreset === 'custom' && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="pub-filter-date">Tanggal (WIB)</label>
                  <input
                    id="pub-filter-date"
                    type="date"
                    className={styles.fieldControl}
                    value={selectedDate || getWibDateOffset(0)}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                  />
                </div>
              )}

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="pub-filter-brand">Brand</label>
                <select
                  id="pub-filter-brand"
                  className={styles.fieldControl}
                  value={selectedBrandOptionValue}
                  onChange={(e) => handleBrandSelectChange(e.target.value)}
                  title="Filter berdasarkan Brand Profile"
                >
                  <option value="all">Semua Brand</option>
                  {allBrandOptions.map(b => (
                    <option key={b.brand_name} value={b.brand_name}>@{b.brand_name}</option>
                  ))}
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="pub-filter-platform">Platform</label>
                <select
                  id="pub-filter-platform"
                  className={styles.fieldControl}
                  value={filterPlatform}
                  onChange={(e) => setFilterPlatform(e.target.value)}
                >
                  <option value="all">Semua Platform (6 Kanal)</option>
                  {PLATFORMS.map(pl => (
                    <option key={pl.key} value={pl.key}>{pl.label}</option>
                  ))}
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="pub-filter-status">Status</label>
                <select
                  id="pub-filter-status"
                  className={styles.fieldControl}
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                >
                  <option value="all">Semua Status</option>
                  <option value="scheduled_active">Terjadwal (Aktif)</option>
                  <option value="published">Published</option>
                  <option value="failed">Failed / Needs Review</option>
                  <option value="retry_wait">Menunggu Retry</option>
                  <option value="draft_created">Draft Created</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="pub-filter-search">Cari Konten / Produk / Akun</label>
                <div className={styles.searchWrap}>
                  <SearchIcon className={styles.searchIcon} />
                  <input
                    id="pub-filter-search"
                    type="search"
                    className={`${styles.fieldControl} ${styles.searchInput}`}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Judul, ID, produk, akun..."
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Disconnected Accounts Global Alert Banner */}
          {accounts.some(a => a.status === 'disconnected') && (
            <div className={styles.alertBanner}>
              <span>
                <strong>Perhatian:</strong> Ditemukan akun media sosial yang terputus (disconnected). Jadwal untuk akun tersebut dapat tertunda hingga akun terhubung ulang.
              </span>
              <button
                type="button"
                onClick={() => setShowAccountsModal(true)}
                className={`${styles.btn} ${styles.btnSm} ${styles.btnDangerSoft}`}
              >
                Buka Status Akun
              </button>
            </div>
          )}

          {/* 4 Hero KPI Cards (Terjadwal, Published, Failed, Menunggu Retry) */}
          <section className={styles.heroStats} aria-label="Ringkasan Status Penjadwalan">
            <button
              type="button"
              className={`${styles.heroStatBtn} ${filterStatus === 'scheduled_active' ? styles.metricBtnActiveInfo : ''}`}
              aria-pressed={filterStatus === 'scheduled_active'}
              onClick={() => handleToggleMetricStatus('scheduled_active')}
            >
              <div className={styles.metricTop}>
                <span className={styles.metricTitle}>Terjadwal</span>
                <span className={styles.metricDot} style={{ background: 'var(--status-info)' }} />
              </div>
              <div className={styles.metricValue} style={{ color: 'var(--status-info)' }}>
                {loading ? '...' : metrics.scheduled}
              </div>
              <div className={styles.metricSub}>
                {resolvedDateStr ? `Jadwal pada ${formatShortWibDate(resolvedDateStr)}` : 'Antrean aktif semua hari'}
              </div>
            </button>

            <button
              type="button"
              className={`${styles.heroStatBtn} ${filterStatus === 'published' ? styles.metricBtnActiveSuccess : ''}`}
              aria-pressed={filterStatus === 'published'}
              onClick={() => handleToggleMetricStatus('published')}
            >
              <div className={styles.metricTop}>
                <span className={styles.metricTitle}>Published</span>
                <span className={styles.metricDot} style={{ background: 'var(--status-success)' }} />
              </div>
              <div className={styles.metricValue} style={{ color: 'var(--status-success)' }}>
                {loading ? '...' : (datePreset === 'all' ? (metrics.publishedTotal ?? metrics.publishedToday) : metrics.publishedToday)}
              </div>
              <div className={styles.metricSub}>
                {resolvedDateStr ? `Terbit aktual pada ${formatShortWibDate(resolvedDateStr)}` : 'Total berhasil tayang'}
              </div>
            </button>

            <button
              type="button"
              className={`${styles.heroStatBtn} ${filterStatus === 'failed' ? styles.metricBtnActiveDanger : ''}`}
              aria-pressed={filterStatus === 'failed'}
              onClick={() => handleToggleMetricStatus('failed')}
            >
              <div className={styles.metricTop}>
                <span className={styles.metricTitle}>Failed</span>
                <span className={styles.metricDot} style={{ background: 'var(--status-danger)' }} />
              </div>
              <div className={styles.metricValue} style={{ color: metrics.needsAction > 0 ? 'var(--status-danger)' : 'var(--text-muted)' }}>
                {loading ? '...' : metrics.needsAction}
              </div>
              <div className={styles.metricSub}>Gagal atau butuh tindakan</div>
            </button>

            <button
              type="button"
              className={`${styles.heroStatBtn} ${filterStatus === 'retry_wait' ? styles.metricBtnActiveWarning : ''}`}
              aria-pressed={filterStatus === 'retry_wait'}
              onClick={() => handleToggleMetricStatus('retry_wait')}
            >
              <div className={styles.metricTop}>
                <span className={styles.metricTitle}>Menunggu Retry</span>
                <span className={styles.metricDot} style={{ background: 'var(--status-warning)' }} />
              </div>
              <div className={styles.metricValue} style={{ color: 'var(--status-warning)' }}>
                {loading ? '...' : metrics.retryWait}
              </div>
              <div className={styles.metricSub}>Percobaan ulang otomatis</div>
            </button>
          </section>

          {/* 6 Platform Cards */}
          <section className={styles.sectionCard} aria-label="Distribusi per Platform">
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>Distribusi Jadwal &amp; Tayang per Platform</h3>
              <span className={styles.sectionSub}>Klik kartu platform untuk memfilter fokus kanal</span>
            </div>
            <div className={styles.platformGrid}>
              {PLATFORMS.map((pl) => {
                const stat = summary.platforms?.[pl.key] || { total: 0, scheduled: 0, published: 0, failed: 0, retry_wait: 0 };
                const isSelected = filterPlatform === pl.key;
                const schedTotal = (stat.scheduled || 0) + (stat.retry_wait || 0);
                const foot = stat.total > 0
                  ? `${schedTotal} Terjadwal · ${stat.published || 0} Pub · ${stat.failed || 0} Fail`
                  : '0 item pada filter ini';
                return (
                  <button
                    key={pl.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFilterPlatform(isSelected ? 'all' : pl.key)}
                    className={`${styles.platCard} ${isSelected ? styles.platCardSelected : ''}`}
                  >
                    <span className={styles.platName}>
                      <span className={styles.platDot} style={{ background: pl.color }} />
                      <span>{pl.label}</span>
                    </span>
                    <span className={styles.platCount}>{loading ? '...' : stat.total}</span>
                    <span className={styles.platFoot}>{foot}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Ringkasan per Brand */}
          <section className={styles.sectionCard} aria-label="Ringkasan per Brand">
            <div className={styles.sectionHead}>
              <div>
                <h3 className={styles.sectionTitle}>Ringkasan per Brand</h3>
                <span className={styles.sectionSub}>Klik nama brand untuk memfilter seluruh halaman ke brand tersebut</span>
              </div>
              <span className={styles.sectionSub}>{summary.brands.length} brand dalam scope</span>
            </div>

            {summary.brands.length === 0 ? (
              <div className={styles.stateBox} style={{ padding: '24px 16px' }}>
                <p className={styles.stateDesc} style={{ margin: 0 }}>
                  {loading ? 'Memuat ringkasan brand...' : 'Tidak ada data brand pada filter ini.'}
                </p>
              </div>
            ) : (
              <div className={styles.tableScroll}>
                <table className={styles.summaryTable}>
                  <thead>
                    <tr>
                      <th scope="col">Brand</th>
                      <th scope="col" className={styles.num}>Total</th>
                      <th scope="col" className={styles.num}>Terjadwal</th>
                      <th scope="col" className={styles.num}>Published</th>
                      <th scope="col" className={styles.num}>Failed</th>
                      <th scope="col" className={styles.num}>Retry</th>
                      {PLATFORMS.map(pl => (
                        <th key={pl.key} scope="col" className={styles.num}>{pl.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {summary.brands.map((b) => (
                      <tr key={b.brand}>
                        <td>
                          {b.brand === 'Umum' ? (
                            <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Umum</span>
                          ) : (
                            <button
                              type="button"
                              className={styles.brandLink}
                              onClick={() => handleBrandSelectChange(
                                selectedBrandOptionValue.toLowerCase() === String(b.brand).toLowerCase() ? 'all' : b.brand
                              )}
                            >
                              @{b.brand}
                            </button>
                          )}
                        </td>
                        <td className={styles.num}><strong>{b.total ?? 0}</strong></td>
                        <td className={styles.num}>{renderPillCount(b.scheduled, styles.pillInfo)}</td>
                        <td className={styles.num}>{renderPillCount(b.published, styles.pillSuccess)}</td>
                        <td className={styles.num}>{renderPillCount(b.failed, styles.pillDanger)}</td>
                        <td className={styles.num}>{renderPillCount(b.retry_wait, styles.pillWarning)}</td>
                        {PLATFORMS.map(pl => (
                          <td key={pl.key} className={styles.num}>
                            {b[pl.key] > 0 ? b[pl.key] : <span className={styles.pillZero}>0</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Ringkasan per Produk */}
          <section className={styles.sectionCard} aria-label="Ringkasan per Produk">
            <div className={styles.sectionHead}>
              <div>
                <h3 className={styles.sectionTitle}>Ringkasan per Produk</h3>
                <span className={styles.sectionSub}>Menampilkan {processedSummaryProducts.length} produk dalam scope</span>
              </div>
              <div className={styles.searchWrap} style={{ minWidth: 240 }}>
                <SearchIcon className={styles.searchIcon} />
                <input
                  type="search"
                  className={`${styles.fieldControl} ${styles.searchInput}`}
                  value={productTableSearch}
                  onChange={(e) => setProductTableSearch(e.target.value)}
                  placeholder="Cari produk di tabel ini..."
                  aria-label="Cari produk di tabel ringkasan"
                  style={{ minHeight: 36 }}
                />
              </div>
            </div>

            {processedSummaryProducts.length === 0 ? (
              <div className={styles.stateBox} style={{ padding: '24px 16px' }}>
                <p className={styles.stateDesc} style={{ margin: 0 }}>
                  {loading ? 'Memuat ringkasan produk...' : 'Tidak ada data produk pada filter ini.'}
                </p>
              </div>
            ) : (
              <div className={styles.tableScroll}>
                <table className={styles.summaryTable}>
                  <thead>
                    <tr>
                      <th scope="col">Nama Produk</th>
                      <th scope="col">Brand</th>
                      <th scope="col" className={styles.num}>Total</th>
                      <th scope="col" className={styles.num}>Terjadwal</th>
                      <th scope="col" className={styles.num}>Published</th>
                      <th scope="col" className={styles.num}>Failed</th>
                      {PLATFORMS.map(pl => (
                        <th key={pl.key} scope="col" className={styles.num}>{pl.label}</th>
                      ))}
                      <th scope="col" style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {processedSummaryProducts.map((p) => (
                      <tr key={`${p.brand}_${p.product_name}`}>
                        <td><strong>{p.product_name}</strong></td>
                        <td><span style={{ color: 'var(--link)', fontWeight: 700 }}>{p.brand === 'Umum' ? 'Umum' : `@${p.brand}`}</span></td>
                        <td className={styles.num}><strong>{p.total ?? 0}</strong></td>
                        <td className={styles.num}>{renderPillCount(p.scheduled, styles.pillInfo)}</td>
                        <td className={styles.num}>{renderPillCount(p.published, styles.pillSuccess)}</td>
                        <td className={styles.num}>{renderPillCount(p.failed, styles.pillDanger)}</td>
                        {PLATFORMS.map(pl => (
                          <td key={pl.key} className={styles.num}>
                            {p[pl.key] > 0 ? p[pl.key] : <span className={styles.pillZero}>0</span>}
                          </td>
                        ))}
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSm}`}
                            onClick={() => {
                              setSearchTerm(p.product_name === 'Non-produk / Umum' ? '' : p.product_name);
                              setActiveTab('list');
                              listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                          >
                            Sorot di Daftar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Daftar Jadwal & Kalender Bulanan */}
          <section className={styles.sectionCard} ref={listSectionRef} aria-label="Daftar Jadwal dan Kalender">
            <div className={styles.tabsBar}>
              <div className={styles.tabList} role="tablist" aria-label="Tampilan penjadwalan">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'list'}
                  onClick={() => setActiveTab('list')}
                  className={`${styles.tabBtn} ${activeTab === 'list' ? styles.tabBtnActive : ''}`}
                >
                  Daftar Jadwal ({activeTab === 'list' ? jobs.length : metrics.scheduled + metrics.retryWait})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'calendar'}
                  onClick={() => setActiveTab('calendar')}
                  className={`${styles.tabBtn} ${activeTab === 'calendar' ? styles.tabBtnActive : ''}`}
                >
                  Kalender Bulanan
                </button>
              </div>
              <div className={styles.tabsRight}>
                {(metrics.needsAction > 0 || jobs.some(j => j.status === 'failed' || j.status === 'needs_review')) && (
                  <button
                    type="button"
                    onClick={handleClearFailedJobs}
                    disabled={clearingFailed}
                    title="Hapus semua antrean publikasi yang berstatus gagal / perlu tindakan"
                    className={`${styles.btn} ${styles.btnSm} ${styles.btnDangerSoft}`}
                  >
                    {clearingFailed ? 'Membersihkan...' : `Bersihkan Gagal (${metrics.needsAction})`}
                  </button>
                )}
              </div>
            </div>

            {activeTab === 'list' && (
              <div>
                <div className={styles.sectionHead} style={{ marginBottom: 10 }}>
                  <span className={styles.sectionTitle} style={{ fontSize: 14 }}>
                    {resolvedDateStr ? `Daftar Jadwal ${formatIndoDateLabel(resolvedDateStr)}` : 'Daftar Jadwal Semua Hari'} ({jobs.length} item)
                  </span>
                  <span className={styles.sectionSub}>Urutan waktu WIB</span>
                </div>

              {loading ? (
                <div className={styles.stateBox}>
                  <div className={styles.spinner} aria-hidden="true" />
                  <p className={styles.stateTitle}>Memuat jadwal publikasi...</p>
                  <p className={styles.stateDesc}>Mengambil data antrean dan status tayang WIB dari server.</p>
                </div>
              ) : fetchError ? (
                <div className={styles.stateBox}>
                  <p className={styles.stateTitle}>Gagal memuat data jadwal</p>
                  <p className={styles.stateDesc}>{fetchError}</p>
                  <div className={styles.stateActions}>
                    <button type="button" onClick={fetchJobs} className={`${styles.btn} ${styles.btnPrimary}`}>
                      Coba Muat Ulang
                    </button>
                  </div>
                </div>
              ) : jobs.length === 0 ? (
                <div className={styles.stateBox}>
                  <p className={styles.stateTitle}>Tidak ada jadwal pada scope ini</p>
                  <p className={styles.stateDesc}>
                    {resolvedDateStr
                      ? `Tidak ada jadwal maupun posting terbit untuk filter aktif pada ${formatIndoDateLabel(resolvedDateStr)}.`
                      : 'Belum ada jadwal publikasi yang cocok dengan filter aktif saat ini.'}
                  </p>
                  <div className={styles.stateActions}>
                    <button type="button" onClick={handleResetFilters} className={styles.btn}>
                      Reset Filter
                    </button>
                    <button
                      type="button"
                      onClick={() => (resolvedDateStr ? handleOpenScheduleForDate(resolvedDateStr) : handleOpenScheduleModal())}
                      className={`${styles.btn} ${styles.btnPrimary}`}
                    >
                      {resolvedDateStr ? 'Jadwalkan di Tanggal Ini' : '+ Jadwalkan Konten'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.jobsTable}>
                    <thead>
                      <tr>
                        <th>Waktu (WIB)</th>
                        <th>Brand &amp; Produk</th>
                        <th>Konten &amp; Platform</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobs.map((job) => {
                        const isSelected = selectedJobId === job.id;
                        const isPublished = job.status === 'published';
                        const effectivePublishAt = job.published_at || job.verified_at || job.updated_at || job.scheduled_at;
                        const mainTime = isPublished
                          ? `${getWibTimeStr(effectivePublishAt)} WIB`
                          : `${getWibTimeStr(job.scheduled_at)} WIB`;
                        const schedDateShort = formatShortWibDate(job.scheduled_at);
                        const pubDateShort = formatShortWibDate(effectivePublishAt);

                        return (
                          <tr
                            key={job.id}
                            onClick={() => setSelectedJobId(job.id)}
                            className={isSelected ? styles.rowSelected : ''}
                          >
                            <td>
                              <div className={styles.timeMain}>{mainTime}</div>
                              {isPublished ? (
                                <div className={`${styles.timeSub} ${styles.timeSubPublished}`}>
                                  {schedDateShort && pubDateShort && schedDateShort !== pubDateShort
                                    ? `Terbit aktual (Jadwal ${schedDateShort} ${getWibTimeStr(job.scheduled_at)})`
                                    : `Terbit aktual (Jadwal ${getWibTimeStr(job.scheduled_at)})`}
                                </div>
                              ) : (
                                <div className={styles.timeSub}>{schedDateShort || '-'}</div>
                              )}
                            </td>

                            <td>
                              <div className={styles.brandTag}>
                                {job.brand_profile ? `@${job.brand_profile}` : 'Brand Umum'}
                              </div>
                              {job.product_name ? (
                                <div className={styles.productName}>{job.product_name}</div>
                              ) : (
                                <div className={styles.productEmpty}>Non-produk / Umum</div>
                              )}
                            </td>

                            <td>
                              <div className={styles.contentTitle} title={job.content_title || job.content_id}>
                                {job.content_title || job.content_id}
                              </div>
                              <div className={styles.contentMeta}>
                                <span className={styles.platBadge}>
                                  {PLATFORM_LABELS[job.platform] || String(job.platform || '').toUpperCase()}
                                </span>
                                <span>{job.account_name || 'Akun'}</span>
                                <span className={styles.monoId}>{job.content_id}</span>
                              </div>
                            </td>

                            <td>
                              {getStatusBadge(job.status, job.approval_status)}
                              {(job.status === 'failed' || job.status === 'needs_review') && job.last_error_message && (
                                <div className={styles.errorSnippet} title={job.last_error_message}>
                                  {job.last_error_message}
                                </div>
                              )}
                              {job.next_attempt_at && job.status === 'retry_wait' && (
                                <div className={styles.retrySnippet}>
                                  Coba ulang: {getWibTimeStr(job.next_attempt_at)} WIB
                                </div>
                              )}
                            </td>

                            <td onClick={(e) => e.stopPropagation()}>
                              <div className={styles.rowActions}>
                                {job.approval_status === 'pending_approval' && (
                                  <button
                                    type="button"
                                    onClick={() => handleApproveJob(job.id)}
                                    className={`${styles.btn} ${styles.btnSm}`}
                                    style={{ borderColor: 'var(--status-success)', color: 'var(--status-success)', background: 'var(--status-success-soft)' }}
                                  >
                                    Approve
                                  </button>
                                )}
                                {job.status === 'scheduled' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => { setRescheduleModalJob(job); setNewScheduleTime(job.scheduled_at.slice(0, 16)); }}
                                      className={`${styles.btn} ${styles.btnSm}`}
                                    >
                                      Ubah
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCancelJob(job.id)}
                                      className={`${styles.btn} ${styles.btnSm} ${styles.btnDangerSoft}`}
                                    >
                                      Batal
                                    </button>
                                  </>
                                )}
                                {(job.status === 'failed' || job.status === 'cancelled' || job.status === 'needs_review') && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleRetryJob(job.id)}
                                      className={`${styles.btn} ${styles.btnSm}`}
                                      style={{ borderColor: 'var(--status-info)', color: 'var(--status-info)', background: 'var(--status-info-soft)' }}
                                    >
                                      Retry
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteJob(job.id)}
                                      disabled={deletingJobId === job.id}
                                      title="Hapus jadwal publikasi ini dari antrean"
                                      className={`${styles.btn} ${styles.btnSm} ${styles.btnDangerSoft}`}
                                    >
                                      {deletingJobId === job.id ? '...' : 'Hapus'}
                                    </button>
                                  </>
                                )}
                                {(job.external_post_id || job.status === 'published' || job.status === 'draft_created') && (
                                  <button
                                    type="button"
                                    disabled={syncingJobId === job.id}
                                    onClick={() => handleSyncMetaPost(job.id)}
                                    title="Sinkronkan status dan URL postingan"
                                    className={`${styles.btn} ${styles.btnSm}`}
                                  >
                                    {syncingJobId === job.id ? '...' : 'Sync'}
                                  </button>
                                )}
                                {job.external_permalink && (
                                  <a
                                    href={job.external_permalink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Buka postingan"
                                    className={`${styles.btn} ${styles.btnSm}`}
                                  >
                                    Buka Post
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSelectedJobId(job.id)}
                                  title="Lihat detail lengkap jadwal ini"
                                  className={`${styles.btn} ${styles.btnSm}`}
                                >
                                  Detail
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              </div>
            )}

      {/* Tab 2: Monthly Calendar Grid */}
      {activeTab === 'calendar' && (
        <div>
          <div className={styles.calHeader}>
            <div className={styles.calNavGroup}>
              <button type="button" onClick={handlePrevMonth} className={`${styles.btn} ${styles.btnSm}`} title="Bulan sebelumnya">
                Sebelumnya
              </button>
              <button type="button" onClick={handleCurrentMonth} className={`${styles.btn} ${styles.btnSm}`} title="Kembali ke bulan saat ini">
                Bulan Ini
              </button>
              <button type="button" onClick={handleNextMonth} className={`${styles.btn} ${styles.btnSm}`} title="Bulan selanjutnya">
                Selanjutnya
              </button>
              <span className={styles.calMonthTitle}>
                {calendarDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
              </span>
            </div>
            <span className={styles.sectionSub}>
              T: Terjadwal | P: Published aktual | F: Failed (Total {calendarMonthData.reduce((acc, d) => acc + (d.isCurrentMonth ? d.jobs.length : 0), 0)} item bulan ini)
            </span>
          </div>

          <div className={styles.calWeekdays} style={{ marginTop: 12 }}>
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((dName) => (
              <div key={dName} className={styles.calWeekday}>{dName}</div>
            ))}
          </div>

          <div className={styles.calGrid}>
            {calendarMonthData.map((day, idx) => {
              const cntT = day.jobs.filter(j => ['scheduled', 'processing', 'creating_container', 'uploading_media', 'waiting_media', 'publishing', 'verifying', 'retry_wait'].includes(j.status)).length;
              const cntP = day.jobs.filter(j => j.status === 'published').length;
              const cntF = day.jobs.filter(j => j.status === 'failed' || j.status === 'needs_review').length;

              return (
                <div
                  key={`${day.dateStr}_${idx}`}
                  className={`${styles.calCell} ${!day.isCurrentMonth && !day.isToday ? styles.calCellMuted : ''} ${day.isToday ? styles.calCellToday : ''}`}
                >
                  <div className={styles.calCellTop}>
                    <button
                      type="button"
                      className={styles.calDayBtn}
                      onClick={() => handleJumpToDate(day.dateStr)}
                      title={`Buka daftar jadwal ${day.dateStr}`}
                    >
                      <span>{day.dateNum}</span>
                      {day.isToday && <span className={styles.todayTag}>HARI INI</span>}
                    </button>

                    <button
                      type="button"
                      className={styles.calAddBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenScheduleForDate(day.dateStr);
                      }}
                      aria-label={`Jadwalkan konten pada ${day.dateStr}`}
                      title={`Jadwalkan konten pada ${day.dateStr}`}
                    >
                      +
                    </button>
                  </div>

                  <div className={styles.calCounts}>
                    {cntT > 0 && <span className={`${styles.calMiniPill} ${styles.calMiniT}`}>T:{cntT}</span>}
                    {cntP > 0 && <span className={`${styles.calMiniPill} ${styles.calMiniP}`}>P:{cntP}</span>}
                    {cntF > 0 && <span className={`${styles.calMiniPill} ${styles.calMiniF}`}>F:{cntF}</span>}
                  </div>

                  {day.jobs.slice(0, 2).map((j) => (
                    <div key={j.id} className={styles.calPreviewItem} title={`${j.product_name || j.content_title || j.content_id}`}>
                      {j.product_name || j.content_title || j.content_id}
                    </div>
                  ))}

                  {day.jobs.length > 0 && (
                    <button
                      type="button"
                      className={styles.calOpenBtn}
                      onClick={() => handleJumpToDate(day.dateStr)}
                    >
                      Lihat {day.jobs.length} item
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
          </section>

          {/* Slide-Over Sheet Drawer with Backdrop Overlay */}
          {selectedJobId && (
            <>
              <div
                className="cf-drawer-backdrop"
                onClick={() => {
                  setSelectedJobId(null);
                  setSelectedJobDetail(null);
                }}
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'var(--overlay-backdrop)',
                  zIndex: 1000,
                  backdropFilter: 'blur(4px)'
                }}
              />
              <aside
                className="cf-drawer-panel"
                style={{
                  position: 'fixed',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  width: 440,
                  maxWidth: '90vw',
                  background: 'var(--surface)',
                  borderLeft: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--shadow-modal)',
                  zIndex: 1001,
                  display: 'flex',
                  flexDirection: 'column',
                  overflowY: 'auto'
                }}
              >
                {/* Drawer Header */}
                <div style={{
                  padding: '18px 20px',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface-raised)'
                }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, color: 'var(--text-primary)', fontWeight: 800 }}>Detail Publikasi</h3>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>ID #{selectedJobId}</span>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedJobId(null);
                      setSelectedJobDetail(null);
                    }}
                    style={{
                      background: 'var(--surface-interactive)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      borderRadius: 6,
                      width: 28,
                      height: 28,
                      display: 'grid',
                      placeItems: 'center'
                    }}
                    title="Tutup detail (Esc / Click luar)"
                  >
                    <XIcon style={{ width: 16, height: 16 }} />
                  </button>
                </div>

                {/* Drawer Body */}
                <div style={{ padding: '20px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {loadingDetail || !selectedJobDetail ? (
                    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Memuat detail jadwal...</div>
                  ) : (
                    <>
                      {/* Konten Section */}
                      <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Konten &amp; Produk</div>
                        <div style={{ color: 'var(--text-primary)', fontWeight: 750, fontSize: 14, marginTop: 4 }}>{selectedJobDetail.content_title || selectedJobDetail.content_id}</div>
                        <div style={{ color: 'var(--link)', fontSize: 11.5, fontWeight: 700, marginTop: 4 }}>
                          {selectedJobDetail.brand_profile ? `@${selectedJobDetail.brand_profile}` : 'Brand Umum'} · {selectedJobDetail.product_name || 'Non-produk / Umum'}
                        </div>
                        <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>ID: {selectedJobDetail.content_id}</div>
                      </div>

                      {/* Akun & Platform */}
                      <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tujuan Publikasi</div>
                        <div style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13, marginTop: 4 }}>
                          {selectedJobDetail.account_name || 'Akun'} ({selectedJobDetail.platform.toUpperCase()})
                        </div>
                        <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>
                          Mode: <strong>{selectedJobDetail.publish_mode.toUpperCase()}</strong> · Tipe: {selectedJobDetail.media_type}
                        </div>
                      </div>

                      {/* Status & Jadwal */}
                      <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status & Waktu Tayang</div>
                        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                          {getStatusBadge(selectedJobDetail.status, selectedJobDetail.approval_status)}
                        </div>
                        {selectedJobDetail.approval_status === 'pending_approval' && (
                          <div style={{ marginTop: 10 }}>
                            <button
                              onClick={() => handleApproveJob(selectedJobDetail.id)}
                              style={{
                                width: '100%',
                                background: 'var(--status-success-soft)',
                                border: '1px solid var(--status-success)',
                                color: 'var(--status-success)',
                                padding: '8px 12px',
                                borderRadius: 6,
                                fontSize: 12,
                                cursor: 'pointer',
                                fontWeight: 750,
                                textAlign: 'center'
                              }}
                            >
                              ✅ Approve & Posting Sekarang
                            </button>
                          </div>
                        )}
                        <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>📅</span>
                          <span>{formatScheduleTime(selectedJobDetail.scheduled_at, selectedJobDetail.account_timezone)}</span>
                        </div>
                      </div>

                      {/* External Post link / status */}
                      {selectedJobDetail.external_post_id && (
                        <div style={{ padding: 12, background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>External Meta / Repliz Post</div>
                            <button
                              type="button"
                              disabled={syncingJobId === selectedJobDetail.id}
                              onClick={() => handleSyncMetaPost(selectedJobDetail.id)}
                              style={{
                                background: 'var(--status-info-soft)', border: '1px solid var(--status-info)', color: 'var(--status-info)',
                                fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 4, cursor: 'pointer'
                              }}
                            >
                              {syncingJobId === selectedJobDetail.id ? '⏳ Sinkronkan...' : '🔄 Sinkronkan URL'}
                            </button>
                          </div>
                          <div style={{ color: 'var(--link)', fontSize: 11, wordBreak: 'break-all', marginTop: 4 }}>
                            ID: #{selectedJobDetail.external_post_id}
                          </div>
                          {selectedJobDetail.external_permalink ? (
                            <a
                              href={selectedJobDetail.external_permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 8,
                                background: 'var(--action-primary)',
                                color: 'var(--on-action-primary)', fontSize: 11, fontWeight: 700, padding: '6px 12px', borderRadius: 6, textDecoration: 'none'
                              }}
                            >
                              <span>↗️ Buka di {
                                selectedJobDetail.platform === 'instagram' ? 'Instagram' : 
                                selectedJobDetail.platform === 'tiktok' ? 'TikTok' : 
                                selectedJobDetail.platform === 'threads' ? 'Threads' : 
                                selectedJobDetail.platform === 'linkedin' ? 'LinkedIn' : 'Facebook'
                              }</span>
                            </a>
                          ) : (
                            <div style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 4 }}>
                              Klik "Sinkronkan URL" untuk memuat link kanonikal postingan.
                            </div>
                          )}
                        </div>
                      )}

                      {/* Actionable Error Card */}
                      {(selectedJobDetail.last_error_message || selectedJobDetail.status === 'needs_review' || selectedJobDetail.status === 'failed' || selectedJobDetail.status === 'retry_wait') && (
                        <div style={{
                          padding: 14,
                          background: selectedJobDetail.status === 'retry_wait' ? 'var(--status-info-soft)' : 'var(--status-danger-soft)',
                          border: `1px solid ${selectedJobDetail.status === 'retry_wait' ? 'var(--status-info)' : 'var(--status-danger)'}`,
                          borderRadius: 10
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{
                              fontSize: 10,
                              color: selectedJobDetail.status === 'retry_wait' ? 'var(--status-info)' : 'var(--status-danger)',
                              fontWeight: 800,
                              textTransform: 'uppercase'
                            }}>
                              {selectedJobDetail.status === 'retry_wait' ? '⏳ Menunggu Percobaan Ulang Otomatis' : '⚠️ Diagnosis Kegagalan Provider'}
                            </span>
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              Percobaan: <strong>{selectedJobDetail.attempt_count || 0} / {selectedJobDetail.max_attempts || 3}</strong>
                            </span>
                          </div>

                          <div style={{
                            color: 'var(--text-primary)',
                            fontSize: 11,
                            lineHeight: 1.4,
                            marginBottom: 10
                          }}>
                            {selectedJobDetail.last_error_message || 'Terjadi gangguan saat eksekusi provider.'}
                          </div>

                          {selectedJobDetail.external_schedule_id && (
                            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>Schedule ID Repliz:</span>
                              <code style={{ background: 'var(--surface)', padding: '2px 6px', borderRadius: 4, color: 'var(--link)', border: '1px solid var(--border-subtle)' }}>
                                {selectedJobDetail.external_schedule_id}
                              </code>
                            </div>
                          )}

                          {/* Tindakan Reconnect untuk Error Permission Facebook */}
                          {selectedJobDetail.last_error_code === 'REPLIZ_FACEBOOK_PERMISSION_REQUIRED' && (
                            <div style={{ marginTop: 8, padding: 8, background: 'var(--surface)', borderRadius: 6, border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                              <div style={{ fontSize: 10, color: 'var(--status-warning)' }}>
                                💡 <strong>Langkah Perbaikan:</strong> Buka akun Anda di dashboard Repliz, perbarui izin akses / sambungkan ulang akun Facebook Page, lalu centang konfirmasi di bawah.
                              </div>
                              <a
                                href="https://repliz.com/user/account"
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 6,
                                  background: 'var(--status-info-soft)',
                                  border: '1px solid var(--status-info)',
                                  color: 'var(--status-info)',
                                  padding: '5px 10px',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  textDecoration: 'none'
                                }}
                              >
                                <span>↗️ Kelola & Reconnect Akun di Repliz</span>
                              </a>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={confirmedReconnect}
                                  onChange={(e) => setConfirmedReconnect(e.target.checked)}
                                />
                                <span>Saya sudah melakukan Reconnect akun di Repliz</span>
                              </label>
                            </div>
                          )}

                          {/* Tombol Aksi Manual Retry, Health Check & Hapus */}
                          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                            <button
                              type="button"
                              disabled={checkingHealthId === selectedJobDetail.account_id}
                              onClick={() => handleCheckAccountHealth(selectedJobDetail.account_id)}
                              style={{
                                flex: 1,
                                background: 'var(--surface)',
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-secondary)',
                                padding: '6px 10px',
                                borderRadius: 6,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {checkingHealthId === selectedJobDetail.account_id ? '⏳ Memeriksa...' : '🔍 Periksa Koneksi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRetryJob(selectedJobDetail.id, { confirmedReconnect })}
                              style={{
                                flex: 1,
                                background: 'var(--status-info-soft)',
                                border: '1px solid var(--status-info)',
                                color: 'var(--status-info)',
                                padding: '6px 10px',
                                borderRadius: 6,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              🔄 Retry
                            </button>
                            <button
                              type="button"
                              disabled={deletingJobId === selectedJobDetail.id}
                              onClick={() => handleDeleteJob(selectedJobDetail.id)}
                              style={{
                                background: 'var(--status-danger-soft)',
                                border: '1px solid var(--status-danger)',
                                color: 'var(--status-danger)',
                                padding: '6px 10px',
                                borderRadius: 6,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                              title="Hapus jadwal publikasi ini dari antrean"
                            >
                              {deletingJobId === selectedJobDetail.id ? '⏳' : '🗑️ Hapus'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Caption Snapshot */}
                      <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: 6 }}>Caption Snapshot</div>
                        <div style={{
                          background: 'var(--surface)', border: '1px solid var(--border-subtle)', padding: 10, borderRadius: 8,
                          color: 'var(--text-secondary)', fontSize: 11, maxHeight: 120, overflowY: 'auto', whiteSpace: 'pre-wrap'
                        }}>
                          {selectedJobDetail.caption_snapshot || '(Tanpa caption)'}
                        </div>
                      </div>

                      {/* Timeline attempts */}
                      <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: 8 }}>Log Percobaan</div>
                        {selectedJobDetail.attempts && selectedJobDetail.attempts.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {selectedJobDetail.attempts.map((att, idx) => (
                              <div key={att.id || idx} style={{ background: 'var(--surface)', border: '1px solid var(--border-subtle)', padding: 8, borderRadius: 6, fontSize: 10 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontWeight: 700 }}>
                                  <span>Percobaan #{att.attempt_number} · {att.stage}</span>
                                  <span style={{
                                    color: (att.outcome || '').toLowerCase() === 'success' ? 'var(--status-success)' :
                                           (att.outcome || '').toLowerCase() === 'failed' ? 'var(--status-danger)' : 'var(--status-warning)',
                                    fontWeight: 800
                                  }}>
                                    {att.outcome.toUpperCase()}
                                  </span>
                                </div>
                                {att.sanitized_message && (
                                  <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{att.sanitized_message}</div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Belum ada riwayat percobaan.</div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </aside>
            </>
          )}

      {/* Modal: Daily Content Schedule Detail (Semantic CSS Option B) */}
      {showDayDetailModal && selectedDayData && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--overlay-backdrop)',
          display: 'grid', placeItems: 'center', zIndex: 9998, padding: 16
        }}>
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 16,
            width: '100%', maxWidth: 700, padding: 22, color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-modal)',
            display: 'flex', flexDirection: 'column', maxHeight: '88vh'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: 14, borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                    📅 Detail Jadwal: {new Date(selectedDayData.dateStr + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  </h3>
                  {selectedDayData.isToday && (
                    <span style={{ background: 'var(--link)', color: '#fff', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4 }}>
                      HARI INI
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Total <strong style={{ color: 'var(--text-primary)' }}>{selectedDayData.jobs.length}</strong> konten dijadwalkan pada tanggal ini.
                  {filterBrandProfile !== 'all' && (
                    <span style={{ marginLeft: 8, color: 'var(--link)' }}>🏷️ Filter Brand: @{filterBrandProfile}</span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowDayDetailModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
                title="Tutup Modal"
              >
                <XIcon style={{ width: 18, height: 18 }} />
              </button>
            </div>

            {/* Modal Body: Scroller Container */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              maxHeight: '58vh',
              paddingRight: 6,
              margin: '14px 0',
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}>
              {selectedDayData.jobs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted)' }}>
                  <div style={{ fontSize: 28, marginBottom: 8 }}>📭</div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>Belum ada jadwal publikasi di tanggal ini</div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>Klik tombol "Jadwalkan Konten di Tanggal Ini" di bawah untuk menambahkan jadwal baru.</div>
                </div>
              ) : (
                selectedDayData.jobs.map((job) => {
                  const timeStr = job.scheduled_at ? new Date(job.scheduled_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '—';
                  const isCancellable = ['scheduled', 'queued', 'pending_approval', 'retry_wait', 'needs_review'].includes(job.status);
                  const isFailed = job.status === 'failed' || job.status === 'needs_review';
                  const isPublished = job.status === 'published';

                  const tagBg = job.platform === 'instagram' ? 'rgba(236, 72, 153, 0.15)' :
                                job.platform === 'facebook' ? 'rgba(59, 130, 246, 0.15)' :
                                job.platform === 'tiktok' ? 'rgba(6, 182, 212, 0.15)' :
                                job.platform === 'youtube' ? 'rgba(239, 68, 68, 0.15)' :
                                'var(--surface-interactive)';
                  const tagColor = job.platform === 'instagram' ? '#ec4899' :
                                   job.platform === 'facebook' ? '#3b82f6' :
                                   job.platform === 'tiktok' ? '#06b6d4' :
                                   job.platform === 'youtube' ? '#ef4444' :
                                   'var(--text-secondary)';
                  const tagBorder = job.platform === 'instagram' ? '#ec4899' :
                                    job.platform === 'facebook' ? '#3b82f6' :
                                    job.platform === 'tiktok' ? '#06b6d4' :
                                    job.platform === 'youtube' ? '#ef4444' :
                                    'var(--border-strong)';

                  return (
                    <div
                      key={job.id}
                      style={{
                        background: 'var(--surface-raised)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 10,
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        transition: 'border-color 0.15s ease'
                      }}
                    >
                      {/* Top: Platform + Time + Status Badge */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 800,
                            background: tagBg,
                            color: tagColor,
                            border: `1px solid ${tagBorder}`,
                            textTransform: 'uppercase'
                          }}>
                            {job.platform}
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 750, color: 'var(--text-primary)' }}>
                            ⏰ {timeStr} WIB
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            · {job.account_name || 'Akun'}
                          </span>
                        </div>
                        <div>
                          {getStatusBadge(job.status, job.approval_status)}
                        </div>
                      </div>

                      {/* Content Info: Product & Video ID & Title */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: 13, color: 'var(--text-primary)' }}>
                            🏷️ {job.product_name || job.content_title || 'Produk'}
                          </span>
                          {job.content_id && (
                            <span style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: 'var(--link)',
                              background: 'var(--status-info-soft)',
                              border: '1px solid var(--status-info)',
                              padding: '1px 6px',
                              borderRadius: 4
                            }}>
                              ID: {job.content_id}
                            </span>
                          )}
                          {job.brand_profile && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              (@{job.brand_profile})
                            </span>
                          )}
                        </div>
                        {job.content_title && job.content_title !== job.product_name && (
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3, fontWeight: 600 }}>
                            {job.content_title}
                          </div>
                        )}
                        {job.caption && (
                          <div style={{
                            fontSize: 11,
                            color: 'var(--text-secondary)',
                            marginTop: 6,
                            background: 'var(--surface-interactive)',
                            border: '1px solid var(--border-subtle)',
                            padding: '8px 10px',
                            borderRadius: 6,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical'
                          }}>
                            {job.caption}
                          </div>
                        )}
                      </div>

                      {/* Error message if failed */}
                      {job.last_error_message && (
                        <div style={{
                          fontSize: 11,
                          color: 'var(--status-danger)',
                          background: 'var(--status-danger-soft)',
                          border: '1px solid var(--status-danger)',
                          padding: '6px 8px',
                          borderRadius: 6
                        }}>
                          ⚠️ {job.last_error_message}
                        </div>
                      )}

                      {/* Option B Action Buttons (Cancel Schedule, View in Queue, External Link, Retry) */}
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: 8,
                        borderTop: '1px solid var(--border-subtle)',
                        flexWrap: 'wrap',
                        gap: 8
                      }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {/* Cancel Schedule Button */}
                          {isCancellable && (
                            <button
                              type="button"
                              onClick={() => handleCancelJob(job.id)}
                              style={{
                                background: 'var(--status-danger-soft)',
                                border: '1px solid var(--status-danger)',
                                color: 'var(--status-danger)',
                                padding: '4px 10px',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 750,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4
                              }}
                              title="Batalkan jadwal publikasi ini"
                            >
                              🚫 Batalkan Jadwal
                            </button>
                          )}

                          {/* Retry Button */}
                          {isFailed && (
                            <button
                              type="button"
                              onClick={() => handleRetryJob(job.id)}
                              style={{
                                background: 'var(--status-warning-soft)',
                                border: '1px solid var(--status-warning)',
                                color: 'var(--status-warning)',
                                padding: '4px 10px',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 750,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4
                              }}
                            >
                              🔄 Coba Lagi (Retry)
                            </button>
                          )}

                          {/* External Link */}
                          {isPublished && job.external_permalink && (
                            <a
                              href={job.external_permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                background: 'var(--status-success-soft)',
                                border: '1px solid var(--status-success)',
                                color: 'var(--status-success)',
                                padding: '4px 10px',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 750,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4
                              }}
                            >
                              ↗️ Buka Postingan
                            </a>
                          )}
                        </div>

                        {/* View in Queue Details Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedJobId(job.id);
                            setActiveTab('queue');
                            setShowDayDetailModal(false);
                          }}
                          style={{
                            background: 'var(--surface)',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text-secondary)',
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
                          onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}
                        >
                          👁️ Lihat di Antrean
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => {
                  handleOpenScheduleForDate(selectedDayData.dateStr);
                  setShowDayDetailModal(false);
                }}
                style={{
                  background: 'var(--action-primary)',
                  border: 'none',
                  color: 'var(--on-action-primary)',
                  padding: '8px 16px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ＋ Jadwalkan Konten di Tanggal Ini
              </button>

              <button
                type="button"
                onClick={() => setShowDayDetailModal(false)}
                style={{
                  background: 'var(--surface-interactive)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-secondary)',
                  padding: '8px 16px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      )}

      {/* Modal: Schedule Content Dialog */}
      {showScheduleModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--overlay-backdrop)',
          display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16
        }}>
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 16,
            width: '100%', maxWidth: 840, padding: 24, color: 'var(--text-primary)', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.7)',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                    {isBulkMode ? `Jadwalkan Publikasi Konten (Bulk Mode - ${bulkItems.length} Konten)` : 'Jadwalkan Publikasi Konten (Single Mode)'}
                  </h3>
                  {/* Mode Switcher Pills */}
                  <div style={{ display: 'inline-flex', background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 20, padding: 2 }}>
                    <button
                      type="button"
                      onClick={() => setIsBulkMode(false)}
                      style={{
                        background: !isBulkMode ? 'var(--action-primary)' : 'transparent',
                        color: !isBulkMode ? 'var(--on-action-primary)' : 'var(--text-muted)',
                        border: 'none', borderRadius: 18, padding: '3px 10px', fontSize: 10, fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      🎬 Single
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsBulkMode(true)}
                      style={{
                        background: isBulkMode ? 'var(--action-primary)' : 'transparent',
                        color: isBulkMode ? 'var(--on-action-primary)' : 'var(--text-muted)',
                        border: 'none', borderRadius: 18, padding: '3px 10px', fontSize: 10, fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      📦 Bulk ({bulkItems.length})
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  {isBulkMode
                    ? `Mode Bulk aktif — Preview media dinonaktifkan untuk menghemat memori & performa browser.`
                    : `Mode Single aktif — Pratinjau video player beroperasi normal.`}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
              >
                <XIcon style={{ width: 18, height: 18 }} />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit}>
              {/* 0. Filter Brand Profile di Modal */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>
                    Filter Brand Profile <span style={{ color: 'var(--link)', fontWeight: 400 }}>(Menyaring video & akun)</span>
                  </label>
                  {modalBrandFilter !== 'all' && (
                    <span style={{ fontSize: 10, color: 'var(--link)', fontWeight: 700 }}>
                      ✓ Terkunci ke @{modalBrandFilter}
                    </span>
                  )}
                </div>
                <select
                  value={modalBrandFilter}
                  onChange={(e) => {
                    const newBrand = e.target.value;
                    setModalBrandFilter(newBrand);
                    handleSearchVideos(videoSearchQuery, newBrand);
                  }}
                  style={{
                    width: '100%',
                    background: 'var(--surface)',
                    border: modalBrandFilter !== 'all' ? '1px solid var(--link)' : '1px solid var(--surface-interactive)',
                    padding: '8px 10px',
                    borderRadius: 6,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                    fontWeight: modalBrandFilter !== 'all' ? 700 : 500
                  }}
                >
                  <option value="all">Semua Brand Profile</option>
                  {allBrandOptions.map(b => (
                    <option key={b.brand_name} value={b.brand_name}>@{b.brand_name}</option>
                  ))}
                </select>
              </div>

              {/* 1. Selector Konten (Bulk Chips vs Single Searchable Video ID Combobox) */}
              {isBulkMode ? (
                <div style={{ marginBottom: 12, background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-primary)' }}>
                      📦 Daftar Konten Terpilih ({bulkItems.length} Konten)
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      Urutan konten menentukan waktu tayang bertahap
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6 }}>
                    {bulkItems.map((item, idx) => (
                      <div
                        key={item.id || item.video_id || idx}
                        style={{
                          position: 'relative', background: 'var(--surface)', border: '1px solid var(--border-subtle)',
                          borderRadius: 8, padding: '8px 26px 8px 10px', minWidth: 160, maxWidth: 220, flexShrink: 0
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const updated = bulkItems.filter((_, i) => i !== idx);
                            setBulkItems(updated);
                            if (updated.length <= 1) {
                              setIsBulkMode(false);
                              if (updated.length === 1) {
                                setScheduleForm(prev => ({
                                  ...prev,
                                  content_id: updated[0].video_id || updated[0].id || '',
                                  caption: updated[0].caption || '',
                                  media_url: updated[0].url_asset || updated[0].nextcloud_url || ''
                                }));
                              }
                            }
                          }}
                          title="Hapus dari antrean bulk"
                          style={{
                            position: 'absolute', top: 4, right: 4, background: 'var(--status-danger-soft)',
                            color: 'var(--status-danger)', border: 'none', width: 18, height: 18,
                            borderRadius: 4, fontSize: 10, cursor: 'pointer', display: 'grid', placeItems: 'center'
                          }}
                        >
                          ✕
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 800 }}>#{idx + 1}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 800, color: 'var(--link)' }}>
                            {item.video_id || item.id}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 3 }}>
                          {item.hook || item.caption || item.title || 'Video Konten'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ marginBottom: 12, position: 'relative', width: '100%' }}>
                <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                  <span>ID Konten / Video ID <span style={{ color: 'var(--status-danger)' }}>*</span></span>
                  <span style={{ color: 'var(--link)', fontWeight: 400, fontSize: 10 }}>Ketik untuk mencari di Video Library</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    value={videoSearchQuery || scheduleForm.content_id}
                    onChange={(e) => {
                      setVideoSearchQuery(e.target.value);
                      setScheduleForm({ ...scheduleForm, content_id: e.target.value });
                      handleSearchVideos(e.target.value);
                    }}
                    onFocus={() => { if (videoSearchResults.length > 0) setShowVideoDropdown(true); }}
                    placeholder="🔍 Cari Video ID, Judul Resep, atau Nama Produk..."
                    required
                    style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
                  />
                  {searchingVideos && (
                    <span style={{ position: 'absolute', right: 10, top: 8, fontSize: 11, color: 'var(--link)' }}>⏳</span>
                  )}
                </div>

                {/* Dropdown Hasil Pencarian Video dengan Multi-Platform Publish Badges (Opsi B) */}
                {showVideoDropdown && videoSearchResults.length > 0 && (
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
                    background: 'var(--surface)', border: '1px solid var(--status-info)', borderRadius: 8,
                    marginTop: 4, maxHeight: 260, overflowY: 'auto', boxShadow: 'var(--shadow-modal)'
                  }}>
                    {videoSearchResults.map(item => {
                      const isIgPub = String(item.instagram_status || '').toLowerCase() === 'published';
                      const isFbPub = String(item.facebook_status || '').toLowerCase() === 'published';
                      const isTkPub = String(item.tiktok_status || '').toLowerCase() === 'published';
                      const isYtPub = String(item.youtube_status || '').toLowerCase() === 'published';
                      const hasAnyPublished = isIgPub || isFbPub || isTkPub || isYtPub;

                      return (
                        <div
                          key={item.id || item.video_id}
                          onClick={() => selectVideoItem(item)}
                          style={{
                            padding: '10px 12px', borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer',
                            display: 'flex', flexDirection: 'column', gap: 4, transition: 'background 0.15s'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--surface-hover)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontWeight: 800, fontSize: 12, color: 'var(--link)' }}>🎬 {item.video_id}</span>
                              <span style={{ fontSize: 10, color: 'var(--text-muted)', background: 'var(--surface-interactive)', padding: '1px 6px', borderRadius: 4 }}>
                                @{item.account_name || 'umum'}
                              </span>
                            </div>

                            {/* Multi-Platform Publish Badges (Opsi B) */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                              {!hasAnyPublished ? (
                                <span style={{
                                  fontSize: 9.5, fontWeight: 750,
                                  background: 'var(--status-warning-soft)', color: 'var(--status-warning)',
                                  border: '1px solid var(--status-warning)', padding: '1px 6px', borderRadius: 4
                                }}>
                                  ⏳ Belum Terpublikasi
                                </span>
                              ) : (
                                <>
                                  {isIgPub && (
                                    <span style={{ fontSize: 9.5, fontWeight: 800, background: 'rgba(236,72,153,0.15)', color: '#ec4899', border: '1px solid #ec4899', padding: '1px 5px', borderRadius: 4 }} title="Sudah terpublikasi di Instagram">
                                      ✓ IG
                                    </span>
                                  )}
                                  {isTkPub && (
                                    <span style={{ fontSize: 9.5, fontWeight: 800, background: 'rgba(6,182,212,0.15)', color: '#06b6d4', border: '1px solid #06b6d4', padding: '1px 5px', borderRadius: 4 }} title="Sudah terpublikasi di TikTok">
                                      ✓ TK
                                    </span>
                                  )}
                                  {isFbPub && (
                                    <span style={{ fontSize: 9.5, fontWeight: 800, background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: '1px solid #3b82f6', padding: '1px 5px', borderRadius: 4 }} title="Sudah terpublikasi di Facebook">
                                      ✓ FB
                                    </span>
                                  )}
                                  {isYtPub && (
                                    <span style={{ fontSize: 9.5, fontWeight: 800, background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid #ef4444', padding: '1px 5px', borderRadius: 4 }} title="Sudah terpublikasi di YouTube">
                                      ✓ YT
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <div style={{ fontSize: 11.5, color: 'var(--text-primary)', fontWeight: 650 }}>
                            {item.campaign_title || item.hook || item.nama_produk || 'Konten Video'}
                          </div>
                          {item.nama_produk && (
                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>🏷️ Produk: {item.nama_produk}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 2. Pilih Akun Publikasi */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>
                    Pilih Akun Publikasi <span style={{ color: 'var(--status-danger)' }}>*</span>
                  </label>

                  {/* Segmented Tab Provider Selector */}
                  <div style={{ display: 'flex', background: 'var(--surface-interactive)', padding: 2, borderRadius: 6, gap: 2 }}>
                    <button
                      type="button"
                      onClick={() => setScheduleForm(prev => ({ ...prev, activeTabProvider: 'meta' }))}
                      style={{
                        background: (scheduleForm.activeTabProvider || 'meta') === 'meta' ? 'var(--surface)' : 'transparent',
                        border: 'none', borderRadius: 4, padding: '2px 8px', fontSize: 10,
                        color: (scheduleForm.activeTabProvider || 'meta') === 'meta' ? 'var(--text-primary)' : 'var(--text-muted)',
                        cursor: 'pointer', fontWeight: (scheduleForm.activeTabProvider || 'meta') === 'meta' ? 800 : 500,
                        transition: 'background 0.15s'
                      }}
                    >
                      Meta Direct
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleForm(prev => ({ ...prev, activeTabProvider: 'repliz' }))}
                      style={{
                        background: (scheduleForm.activeTabProvider || 'meta') === 'repliz' ? 'var(--surface)' : 'transparent',
                        border: 'none', borderRadius: 4, padding: '2px 8px', fontSize: 10,
                        color: (scheduleForm.activeTabProvider || 'meta') === 'repliz' ? 'var(--text-primary)' : 'var(--text-muted)',
                        cursor: 'pointer', fontWeight: (scheduleForm.activeTabProvider || 'meta') === 'repliz' ? 800 : 500,
                        transition: 'background 0.15s'
                      }}
                    >
                      Repliz Cloud
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const prov = scheduleForm.activeTabProvider || 'meta';
                      setSyncingAccounts(true);
                      try {
                        const res = await fetch(`/api/v2/publishing/accounts?sync=1&provider=${prov}`);
                        const json = await res.json();
                        if (json.success && Array.isArray(json.data)) {
                          // Merge synced accounts with other provider's existing accounts
                          const otherProv = prov === 'meta' ? 'repliz' : 'meta';
                          const otherAccs = accounts.filter(acc => (acc.provider || 'meta') === otherProv);
                          const merged = [...otherAccs, ...json.data];
                          
                          const seenKeys = new Set();
                          const unique = merged.filter(acc => {
                            const key = `${acc.platform}_${acc.facebook_page_id || ''}_${acc.instagram_user_id || ''}_${acc.provider || ''}_${acc.provider_account_id || ''}`;
                            if (seenKeys.has(key)) return false;
                            seenKeys.add(key);
                            return true;
                          });
                          setAccounts(unique);
                          showToast(`Berhasil sinkronisasi akun ${prov === 'meta' ? 'Meta' : 'Repliz'}! 🟢`);
                        }
                      } catch (err) {
                        showToast('Gagal sinkronisasi');
                      } finally {
                        setSyncingAccounts(false);
                      }
                    }}
                    disabled={syncingAccounts}
                    style={{
                      background: 'transparent', border: 'none', color: 'var(--link)',
                      fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: 0
                    }}
                  >
                    <span>{syncingAccounts ? '⏳' : '🔄'}</span>
                    <span>{syncingAccounts ? 'Menyinkronkan...' : 'Sinkronkan'}</span>
                  </button>
                </div>

                {/* Input Pencarian Akun */}
                <div style={{ marginBottom: 6, position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span style={{ position: 'absolute', left: 8, fontSize: 11, color: 'var(--text-muted)', pointerEvents: 'none' }}>🔍</span>
                  <input
                    type="text"
                    value={accountSearchQuery}
                    onChange={(e) => setAccountSearchQuery(e.target.value)}
                    placeholder="Cari nama akun, platform (tiktok, ig, fb, youtube), atau ID..."
                    style={{
                      width: '100%',
                      background: 'var(--surface)',
                      border: '1px solid var(--surface-interactive)',
                      borderRadius: 6,
                      padding: '6px 28px 6px 26px',
                      fontSize: 11,
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />
                  {accountSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setAccountSearchQuery('')}
                      style={{
                        position: 'absolute', right: 6, background: 'transparent', border: 'none',
                        color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', padding: '2px 4px'
                      }}
                      title="Hapus pencarian"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Counter status hasil filter */}
                {(() => {
                  const providerAccounts = accounts.filter(acc => (acc.provider || 'meta') === (scheduleForm.activeTabProvider || 'meta'));
                  let displayedAccounts = providerAccounts.filter(acc => {
                    if (!accountSearchQuery.trim()) return true;
                    const q = accountSearchQuery.toLowerCase().trim();
                    const nameMatch = (acc.display_name || '').toLowerCase().includes(q);
                    const platformMatch = (acc.platform || '').toLowerCase().includes(q);
                    const idMatch = String(acc.provider_account_id || acc.facebook_page_id || acc.instagram_user_id || acc.id || '').toLowerCase().includes(q);
                    return nameMatch || platformMatch || idMatch;
                  });

                  // Prioritaskan akun yang namanya cocok dengan modalBrandFilter
                  if (modalBrandFilter !== 'all') {
                    const bLower = modalBrandFilter.toLowerCase();
                    displayedAccounts.sort((a, b) => {
                      const aMatch = (a.display_name || '').toLowerCase().includes(bLower);
                      const bMatch = (b.display_name || '').toLowerCase().includes(bLower);
                      if (aMatch && !bMatch) return -1;
                      if (!aMatch && bMatch) return 1;
                      return 0;
                    });
                  }

                  return (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, padding: '0 2px' }}>
                        <span>
                          Menampilkan {displayedAccounts.length} dari {providerAccounts.length} akun
                        </span>
                        {scheduleForm.account_ids.length > 0 && (
                          <span style={{ color: 'var(--link)', fontWeight: 700 }}>
                            ✓ {scheduleForm.account_ids.length} akun dipilih
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto', background: 'var(--surface)', padding: 8, borderRadius: 6, border: '1px solid var(--surface-interactive)' }}>
                        {providerAccounts.length === 0 ? (
                          <div style={{ color: 'var(--text-muted)', fontSize: 11, padding: 6, textAlign: 'center' }}>
                            Belum ada akun {(scheduleForm.activeTabProvider || 'meta') === 'meta' ? 'Meta' : 'Repliz'} terdeteksi. Silakan klik tombol <strong>"Sinkronkan"</strong> di atas.
                          </div>
                        ) : displayedAccounts.length === 0 ? (
                          <div style={{ color: 'var(--text-muted)', fontSize: 11, padding: 8, textAlign: 'center' }}>
                            Tidak ada akun yang cocok dengan <em>"{accountSearchQuery}"</em>.{' '}
                            <button
                              type="button"
                              onClick={() => setAccountSearchQuery('')}
                              style={{ background: 'transparent', border: 'none', color: 'var(--link)', cursor: 'pointer', fontSize: 11, textDecoration: 'underline' }}
                            >
                              Reset pencarian
                            </button>
                          </div>
                        ) : (
                          displayedAccounts.map(acc => (
                            <label key={acc.id} style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              padding: '4px 8px', borderRadius: 4, background: scheduleForm.account_ids.includes(acc.id) ? 'var(--status-info-soft)' : 'transparent',
                              fontSize: 12, cursor: 'pointer'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <input
                                  type="checkbox"
                                  checked={scheduleForm.account_ids.includes(acc.id)}
                                  onChange={(e) => {
                                    const isChecked = e.target.checked;
                                    const next = isChecked
                                      ? [...scheduleForm.account_ids, acc.id]
                                      : scheduleForm.account_ids.filter(id => id !== acc.id);
                                    const nextSchedules = { ...(scheduleForm.account_schedules || {}) };
                                    if (isChecked && !nextSchedules[acc.id]) {
                                      nextSchedules[acc.id] = scheduleForm.scheduled_at || defaultScheduleTime;
                                    } else if (!isChecked) {
                                      delete nextSchedules[acc.id];
                                    }
                                    // Auto-check is_ai_generated jika ada akun TikTok yang dipilih
                                    const selectedAccs = accounts.filter(a => next.includes(a.id));
                                    const hasTikTok = selectedAccs.some(a => a.platform === 'tiktok');
                                    const nextAiGenerated = hasTikTok ? true : scheduleForm.is_ai_generated;

                                    setScheduleForm(previous => ({
                                      ...previous,
                                      account_ids: next,
                                      account_schedules: nextSchedules,
                                      is_ai_generated: nextAiGenerated
                                    }));
                                  }}
                                />
                                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{acc.display_name}</span>
                              </div>
                              <span style={{
                                fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 10,
                                background: acc.platform === 'instagram' ? 'rgba(236, 72, 153, 0.2)' : 
                                            acc.platform === 'facebook' ? 'rgba(59, 130, 246, 0.2)' :
                                            acc.platform === 'threads' ? 'rgba(255, 255, 255, 0.1)' :
                                            acc.platform === 'tiktok' ? 'rgba(0, 242, 254, 0.2)' :
                                            acc.platform === 'linkedin' ? 'rgba(10, 102, 194, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                                color: acc.platform === 'instagram' ? '#f472b6' : 
                                       acc.platform === 'facebook' ? '#60a5fa' :
                                       acc.platform === 'threads' ? '#ffffff' :
                                       acc.platform === 'tiktok' ? '#00F2FE' :
                                       acc.platform === 'linkedin' ? '#0a66c2' : '#f87171',
                                border: `1px solid ${
                                  acc.platform === 'instagram' ? '#ec4899' : 
                                  acc.platform === 'facebook' ? '#3b82f6' :
                                  acc.platform === 'threads' ? '#ffffff' :
                                  acc.platform === 'tiktok' ? '#00F2FE' :
                                  acc.platform === 'linkedin' ? '#0a66c2' : '#ef4444'
                                }`
                              }}>
                                {acc.platform ? acc.platform.toUpperCase() : ''}
                              </span>
                            </label>
                          ))
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* 3. Mode Publikasi & Tipe Media (Locked) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10, marginBottom: 12 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>Mode Publikasi</label>
                    <span style={{
                      fontSize: 10, fontWeight: 800, padding: '1px 6px', borderRadius: 4,
                      background: scheduleForm.publish_mode === 'draft' ? 'var(--status-warning-soft)' : 'var(--status-success-soft)',
                      color: scheduleForm.publish_mode === 'draft' ? 'var(--status-warning)' : 'var(--status-success)'
                    }}>
                      {scheduleForm.publish_mode === 'draft' ? '📝 DRAFT' : '🟢 LIVE'}
                    </span>
                  </div>
                  <select
                    value={scheduleForm.publish_mode}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, publish_mode: e.target.value })}
                    style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
                  >
                    <option value="live">Live (Langsung publish otomatis sesuai jadwal — Tanpa Approval)</option>
                    <option value="draft">Draft (Tersimpan sebagai draft platform)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                    Tipe Media <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>🔒 (Terkunci)</span>
                  </label>
                  <div style={{
                    width: '100%', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--surface-interactive)',
                    padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12, fontWeight: 700,
                    display: 'flex', alignItems: 'center', gap: 6, height: 38, boxSizing: 'border-box'
                  }}>
                    <span>{scheduleForm.media_type === 'image' ? '🖼️ Gambar / Foto (Auto-detected)' : '📱 Reel Vertikal (TikTok / IG / FB)'}</span>
                  </div>
                </div>
              </div>

              {/* Banner Info jika Mode Draft Dipilih */}
              {scheduleForm.publish_mode === 'draft' && (
                <div style={{
                  marginBottom: 12, padding: '10px 14px', background: 'var(--status-warning-soft)',
                  border: '1px solid var(--status-warning)', borderRadius: 8, fontSize: 11, color: 'var(--text-primary)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: 'var(--status-warning)', marginBottom: 2 }}>
                    <span>📝 Mode Draft Dipilih:</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    Konten akan dijadwalkan dan diunggah sebagai <strong>Draft</strong> ke platform target tanpa langsung ditayangkan ke feed publik pengikut.
                  </div>
                </div>
              )}

              {/* 4. Preview Media Konten: DISABLED saat Bulk Mode, AKTIF saat Single Mode */}
              {isBulkMode ? (
                <div style={{
                  marginBottom: 12, padding: '14px 16px', background: 'var(--surface-raised)',
                  border: '1px dashed var(--border-strong)', borderRadius: 10, display: 'flex',
                  alignItems: 'center', gap: 12
                }}>
                  <span style={{ fontSize: 24, color: 'var(--text-muted)' }}>🔒</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                      Preview Media Dinonaktifkan (Mode Bulk Scheduling)
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.4 }}>
                      Pemutar video dinonaktifkan otomatis untuk {bulkItems.length} konten terpilih guna mengoptimalkan performa browser dan mencegah beban memori tinggi saat memuat banyak video.
                    </div>
                  </div>
                </div>
              ) : (
                scheduleForm.media_url && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>▶️</span>
                        <span>Preview Media Konten</span>
                        {selectedMediaFileName && (
                          <span style={{ fontSize: 10, color: 'var(--link)', fontWeight: 600 }}>({selectedMediaFileName})</span>
                        )}
                      </label>
                    </div>
                    <div style={{
                      background: 'var(--canvas)', borderRadius: 10, border: '1px solid var(--border-subtle)',
                      overflow: 'hidden', textAlign: 'center', display: 'flex', justifyContent: 'center', alignItems: 'center',
                      maxHeight: 380, padding: 4
                    }}>
                      {scheduleForm.media_type === 'image' ? (
                        <img
                          src={scheduleForm.media_url}
                          alt="Preview Media"
                          style={{ maxHeight: 370, maxWidth: '100%', objectFit: 'contain', borderRadius: 6 }}
                        />
                      ) : (
                        <video
                          src={scheduleForm.media_url}
                          controls
                          playsInline
                          style={{ maxHeight: 370, maxWidth: '100%', width: 'auto', background: '#000', borderRadius: 6 }}
                        />
                      )}
                    </div>
                  </div>
                )
              )}

              {/* Field: Judul Video YouTube (High-CTR) - Ditampilkan jika akun YouTube dipilih */}
              {accounts.some(a => scheduleForm.account_ids.includes(a.id) && a.platform === 'youtube') && (
                <div style={{
                  marginBottom: 12,
                  padding: '10px 12px',
                  background: 'rgba(239, 68, 68, 0.04)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 8
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{
                      fontSize: 11,
                      color: '#ef4444',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      <YoutubeIcon style={{ width: 14, height: 14 }} />
                      JUDUL VIDEO YOUTUBE (HIGH-CTR)
                      <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-muted)' }}>(Autoload dari Generator)</span>
                    </label>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: (scheduleForm.title || '').length > 100 ? 'var(--status-danger)' : ((scheduleForm.title || '').length >= 50 && (scheduleForm.title || '').length <= 85 ? 'var(--status-success)' : 'var(--text-muted)')
                    }}>
                      {(scheduleForm.title || '').length} / 100 Karakter {(scheduleForm.title || '').length >= 50 && (scheduleForm.title || '').length <= 85 ? '✅' : ''}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    value={scheduleForm.title || ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
                    placeholder="Judul menarik YouTube Shorts (contoh: Panas Atap Rusak Kargo Gudang? Lindungi Area Loading Dock! #Shorts)"
                    style={{
                      width: '100%',
                      background: 'var(--surface)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      padding: '8px 10px',
                      borderRadius: 6,
                      color: 'var(--text-primary)',
                      fontSize: 12,
                      fontWeight: 600
                    }}
                  />
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                    💡 <b>Pemberitahuan:</b> Judul ini langsung dikirim ke YouTube melalui Repliz menggantikan nama file mentah (slug).
                  </div>
                </div>
              )}

              {/* 5. Caption & Tag */}
              {isBulkMode ? (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                    <span>Penanganan Caption untuk {bulkItems.length} Konten</span>
                    <span style={{ color: 'var(--action-primary)', fontSize: 10, fontWeight: 700 }}>Bulk Caption Strategy</span>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
                    <select
                      value={bulkCaptionMode}
                      onChange={(e) => setBulkCaptionMode(e.target.value)}
                      style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
                    >
                      <option value="original">Gunakan Caption Asli Masing-Masing Video</option>
                      <option value="custom">Gunakan Caption Seragam untuk Semua Konten</option>
                    </select>
                    <input
                      type="text"
                      value={bulkExtraHashtags}
                      onChange={(e) => setBulkExtraHashtags(e.target.value)}
                      placeholder="#tagarbersama #fyp (Opsional Tagar)"
                      style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
                    />
                  </div>
                  {bulkCaptionMode === 'custom' && (
                    <textarea
                      rows={3}
                      value={scheduleForm.caption}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, caption: e.target.value })}
                      placeholder="Tulis caption seragam untuk semua konten..."
                      style={{ width: '100%', marginTop: 8, background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12, resize: 'vertical' }}
                    />
                  )}
                </div>
              ) : (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                    Caption & Tag <span style={{ color: 'var(--link)', fontWeight: 400 }}>(Autoload dari Video)</span>
                  </label>
                  <textarea
                    rows={4}
                    value={scheduleForm.caption}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, caption: e.target.value })}
                    placeholder="Tulis caption lengkap beserta hashtag..."
                    style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12, resize: 'vertical' }}
                  />
                </div>
              )}

              {/* Option: AI Generated Content (AIGC) - Repliz */}
              {(scheduleForm.activeTabProvider || 'meta') === 'repliz' && (() => {
                const selectedReplizAccounts = accounts.filter(a => scheduleForm.account_ids.includes(a.id));
                const selectedPlatforms = Array.from(new Set(selectedReplizAccounts.map(a => String(a.platform || '').toLowerCase()).filter(Boolean)));
                const mediaType = scheduleForm.media_type || 'reels';
                const manualTargets = [];
                const platformStatuses = selectedPlatforms.map((plat) => {
                  const postType = mediaType === 'image'
                    ? 'image'
                    : (plat === 'facebook' ? (mediaType === 'reels' ? 'reel' : 'video') : 'video');
                  if (!scheduleForm.is_ai_generated) {
                    return { plat, postType, mode: 'off', label: 'Non-AI (false)' };
                  }
                  if (plat === 'instagram') {
                    manualTargets.push('Instagram');
                    return { plat, postType, mode: 'manual', label: 'Manual "AI info"' };
                  }
                  if (plat === 'facebook' && postType !== 'reel') {
                    manualTargets.push(`Facebook (${mediaType === 'image' ? 'Image' : 'Video non-Reel'})`);
                    return { plat, postType, mode: 'manual', label: 'Manual "AI info"' };
                  }
                  return { plat, postType, mode: 'auto', label: plat === 'facebook' ? 'Otomatis (FB Reel)' : 'Otomatis via Repliz' };
                });

                return (
                  <div style={{
                    marginBottom: 12,
                    padding: '12px 14px',
                    background: 'var(--surface-raised)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <input
                        type="checkbox"
                        id="is_ai_generated"
                        checked={!!scheduleForm.is_ai_generated}
                        onChange={(e) => setScheduleForm(prev => ({ ...prev, is_ai_generated: e.target.checked }))}
                        style={{ cursor: 'pointer', width: 16, height: 16, marginTop: 2, flexShrink: 0 }}
                      />
                      <label htmlFor="is_ai_generated" style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 700, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span>Label AI-Generated Content (AIGC)</span>
                        <span style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 400, lineHeight: 1.45 }}>
                          Aktif bawaan untuk konten CF Studio. Repliz meneruskan <code>isAiGenerated: true</code> untuk TikTok Video, YouTube Video/Shorts, Facebook Reel, Threads, dan Pinterest.
                        </span>
                      </label>
                    </div>

                    {platformStatuses.length > 0 && (
                      <div style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}>
                        {platformStatuses.map(({ plat, postType, mode, label }) => (
                          <div key={plat} style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            padding: '5px 8px',
                            borderRadius: 6,
                            background: 'var(--surface)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 11
                          }}>
                            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                              {plat.toUpperCase()} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(type: {postType})</span>
                            </span>
                            <span style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 5,
                              background: mode === 'auto' ? 'var(--status-success-soft)' : (mode === 'manual' ? 'var(--status-warning-soft)' : 'var(--surface-interactive)'),
                              color: mode === 'auto' ? 'var(--status-success)' : (mode === 'manual' ? 'var(--status-warning)' : 'var(--text-muted)'),
                              border: `1px solid ${mode === 'auto' ? 'var(--status-success)' : (mode === 'manual' ? 'var(--status-warning)' : 'var(--border-strong)')}`
                            }}>
                              {label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {scheduleForm.is_ai_generated && manualTargets.length > 0 && (
                      <div role="alert" style={{
                        marginTop: 10,
                        padding: '8px 10px',
                        borderRadius: 6,
                        background: 'var(--status-warning-soft)',
                        border: '1px solid var(--status-warning)',
                        fontSize: 11,
                        color: 'var(--text-primary)',
                        lineHeight: 1.45
                      }}>
                        <strong style={{ color: 'var(--status-warning)' }}>Perlu Penandaan Manual:</strong>{' '}
                        Repliz API belum mendukung <code>isAiGenerated</code> untuk {manualTargets.join(', ')}. Setelah tayang, notifikasi Telegram akan mengingatkan Anda untuk mengaktifkan label <strong>"AI info"</strong> secara manual di aplikasi jika konten fotorealistis.
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 6. Waktu Tayang & Strategi Penjadwalan */}
              {isBulkMode ? (
                <div style={{ marginBottom: 16 }}>
                  {/* Base Datetime & Timezone */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                        Waktu Mulai Tayang (Konten Pertama)
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduleForm.scheduled_at}
                        onChange={(e) => setScheduleForm(prev => ({ ...prev, scheduled_at: e.target.value }))}
                        required
                        style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>Zona Waktu</label>
                      <input
                        type="text"
                        value={scheduleForm.timezone}
                        readOnly
                        style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-muted)', fontSize: 12 }}
                      />
                    </div>
                  </div>

                  {/* Strategy Selector Pills */}
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 6 }}>
                    Mode Distribusi Waktu Tayang Antar Konten:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
                    <div
                      onClick={() => setBulkStrategy('interval')}
                      style={{
                        background: bulkStrategy === 'interval' ? 'var(--surface-interactive)' : 'var(--surface)',
                        border: bulkStrategy === 'interval' ? '1px solid var(--action-primary)' : '1px solid var(--border-subtle)',
                        borderRadius: 8, padding: '8px 10px', cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-primary)' }}>⏱️ Jeda Interval</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                        Jeda {Math.floor(bulkIntervalMinutes / 60) > 0 ? `${Math.floor(bulkIntervalMinutes / 60)} Jam` : `${bulkIntervalMinutes} Mnt`} antar video
                      </div>
                    </div>
                    <div
                      onClick={() => setBulkStrategy('simultaneous')}
                      style={{
                        background: bulkStrategy === 'simultaneous' ? 'var(--surface-interactive)' : 'var(--surface)',
                        border: bulkStrategy === 'simultaneous' ? '1px solid var(--action-primary)' : '1px solid var(--border-subtle)',
                        borderRadius: 8, padding: '8px 10px', cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-primary)' }}>⚡ Serentak</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Semua video tayang di jam sama</div>
                    </div>
                    <div
                      onClick={() => setBulkStrategy('daily')}
                      style={{
                        background: bulkStrategy === 'daily' ? 'var(--surface-interactive)' : 'var(--surface)',
                        border: bulkStrategy === 'daily' ? '1px solid var(--action-primary)' : '1px solid var(--border-subtle)',
                        borderRadius: 8, padding: '8px 10px', cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-primary)' }}>📅 1 Konten/Hari</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Tiap {bulkDailyStep} hari berturut-turut</div>
                    </div>
                  </div>

                  {/* Interval Configuration Panel (Muncul jika interval aktif) */}
                  {bulkStrategy === 'interval' && (
                    <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '10px 12px', marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>⏱️ Pilihan Durasi Jeda Antar Konten:</span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--action-primary)' }}>
                          {bulkIntervalMinutes >= 60 ? `${Math.floor(bulkIntervalMinutes / 60)} Jam (${bulkIntervalMinutes} Menit)` : `${bulkIntervalMinutes} Menit`}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        {[30, 60, 120, 180, 240, 360].map(mins => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setBulkIntervalMinutes(mins)}
                            style={{
                              background: bulkIntervalMinutes === mins ? 'var(--surface-interactive)' : 'var(--surface)',
                              border: bulkIntervalMinutes === mins ? '1px solid var(--action-primary)' : '1px solid var(--border-subtle)',
                              color: bulkIntervalMinutes === mins ? 'var(--action-primary)' : 'var(--text-secondary)',
                              borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: bulkIntervalMinutes === mins ? 800 : 600, cursor: 'pointer'
                            }}
                          >
                            {mins === 30 ? '30 Menit' : mins === 120 ? '2 Jam (Rekomendasi)' : `${mins / 60} Jam`}
                          </button>
                        ))}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Kustom:</span>
                          <input
                            type="number"
                            min={5}
                            max={1440}
                            step={5}
                            value={bulkIntervalMinutes}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (!isNaN(val) && val >= 5) setBulkIntervalMinutes(val);
                            }}
                            style={{ width: 54, background: 'var(--surface)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '4px 6px', color: 'var(--text-primary)', fontSize: 11, fontWeight: 700, textAlign: 'center' }}
                          />
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Mnt</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Daily Step Panel (Muncul jika daily aktif) */}
                  {bulkStrategy === 'daily' && (
                    <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '10px 12px', marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>📅 Pola Distribusi Harian:</span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--action-primary)' }}>Setiap {bulkDailyStep} Hari</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {[
                          { step: 1, label: 'Setiap 1 Hari (Harian)' },
                          { step: 2, label: 'Setiap 2 Hari (Selingan)' },
                          { step: 3, label: 'Setiap 3 Hari' }
                        ].map(d => (
                          <button
                            key={d.step}
                            type="button"
                            onClick={() => setBulkDailyStep(d.step)}
                            style={{
                              background: bulkDailyStep === d.step ? 'var(--surface-interactive)' : 'var(--surface)',
                              border: bulkDailyStep === d.step ? '1px solid var(--action-primary)' : '1px solid var(--border-subtle)',
                              color: bulkDailyStep === d.step ? 'var(--action-primary)' : 'var(--text-secondary)',
                              borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: bulkDailyStep === d.step ? 800 : 600, cursor: 'pointer'
                            }}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Live Simulation Table */}
                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                      <span>📋 Pratinjau Jadwal Tayang ({calculatedBulkSchedules.length} Konten):</span>
                      <span style={{ color: 'var(--action-primary)' }}>Kalkulasi Otomatis</span>
                    </div>
                    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, overflow: 'hidden', maxHeight: 160, overflowY: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                        <thead>
                          <tr style={{ background: 'var(--surface-interactive)', textAlign: 'left', color: 'var(--text-muted)' }}>
                            <th style={{ padding: '6px 10px', width: 40 }}>Urutan</th>
                            <th style={{ padding: '6px 10px' }}>Video ID</th>
                            <th style={{ padding: '6px 10px' }}>Jadwal Tayang Terhitung (WIB)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {calculatedBulkSchedules.map((bs, idx) => (
                            <tr key={bs.content_id || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '6px 10px', fontWeight: 800, color: 'var(--text-muted)' }}>#{idx + 1}</td>
                              <td style={{ padding: '6px 10px', fontFamily: 'var(--font-mono)', color: 'var(--link)', fontWeight: 800 }}>{bs.content_id}</td>
                              <td style={{ padding: '6px 10px' }}>
                                <span style={{ background: 'var(--surface-interactive)', color: 'var(--text-primary)', padding: '2px 8px', borderRadius: 4, fontWeight: 600 }}>
                                  📅 {bs.displayTime}
                                </span>
                                <span style={{
                                  marginLeft: 6, fontSize: 10, fontWeight: 800, padding: '1px 6px', borderRadius: 4,
                                  background: scheduleForm.publish_mode === 'draft' ? 'var(--status-warning-soft)' : 'var(--status-success-soft)',
                                  color: scheduleForm.publish_mode === 'draft' ? 'var(--status-warning)' : 'var(--status-success)'
                                }}>
                                  {scheduleForm.publish_mode === 'draft' ? '📝 DRAFT' : '🟢 LIVE'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                (() => {
                  const selectedModalAccounts = accounts.filter(acc => scheduleForm.account_ids.includes(acc.id));
                  const isMulti = selectedModalAccounts.length > 1;

                  const handleSyncAllSchedules = (masterTime) => {
                    const targetTime = masterTime || scheduleForm.scheduled_at;
                    const updated = {};
                    for (const acc of selectedModalAccounts) {
                      updated[acc.id] = targetTime;
                    }
                    setScheduleForm(prev => ({
                      ...prev,
                      scheduled_at: targetTime,
                      account_schedules: updated
                    }));
                  };

                  if (!isMulti) {
                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                            Waktu Tayang {selectedModalAccounts.length === 1 ? `(${selectedModalAccounts[0].display_name})` : ''}
                          </label>
                          <input
                            type="datetime-local"
                            value={
                              (selectedModalAccounts.length === 1 && scheduleForm.account_schedules?.[selectedModalAccounts[0].id])
                                ? scheduleForm.account_schedules[selectedModalAccounts[0].id]
                                : scheduleForm.scheduled_at
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              const nextSchedules = { ...(scheduleForm.account_schedules || {}) };
                              if (selectedModalAccounts.length === 1) {
                                nextSchedules[selectedModalAccounts[0].id] = val;
                              }
                              setScheduleForm(prev => ({
                                ...prev,
                                scheduled_at: val,
                                account_schedules: nextSchedules
                              }));
                            }}
                            required
                            style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>Zona Waktu</label>
                          <input
                            type="text"
                            value={scheduleForm.timezone}
                            readOnly
                            style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-muted)', fontSize: 12 }}
                          />
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div style={{
                      marginBottom: 16,
                      padding: '12px',
                      background: 'rgba(255,255,255,0.02)',
                      borderRadius: 8,
                      border: '1px solid var(--surface-interactive)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <label style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>⏱️ Waktu Tayang Tiap Platform ({selectedModalAccounts.length} Akun Terpilih)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSyncAllSchedules(scheduleForm.scheduled_at)}
                          style={{
                            background: 'var(--status-info-soft)',
                            border: '1px solid var(--status-info)',
                            color: 'var(--link)',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 4,
                            cursor: 'pointer'
                          }}
                        >
                          ⚡ Samakan Semua Waktu
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {selectedModalAccounts.map(acc => {
                          const accTime = scheduleForm.account_schedules?.[acc.id] || scheduleForm.scheduled_at;
                          return (
                            <div key={acc.id} style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                              padding: '6px 10px',
                              background: 'var(--surface)',
                              border: '1px solid var(--surface-interactive)',
                              borderRadius: 6
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                                <span style={{
                                  fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 10, flexShrink: 0,
                                  background: acc.platform === 'instagram' ? 'rgba(236, 72, 153, 0.2)' : 
                                              acc.platform === 'facebook' ? 'rgba(59, 130, 246, 0.2)' :
                                              acc.platform === 'threads' ? 'rgba(255, 255, 255, 0.1)' :
                                              acc.platform === 'tiktok' ? 'rgba(0, 242, 254, 0.2)' :
                                              acc.platform === 'linkedin' ? 'rgba(10, 102, 194, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                                  color: acc.platform === 'instagram' ? '#f472b6' : 
                                         acc.platform === 'facebook' ? '#60a5fa' :
                                         acc.platform === 'threads' ? '#ffffff' :
                                         acc.platform === 'tiktok' ? '#00F2FE' :
                                         acc.platform === 'linkedin' ? '#0a66c2' : '#f87171',
                                  border: `1px solid ${
                                    acc.platform === 'instagram' ? '#ec4899' : 
                                    acc.platform === 'facebook' ? '#3b82f6' :
                                    acc.platform === 'threads' ? '#ffffff' :
                                    acc.platform === 'tiktok' ? '#00F2FE' :
                                    acc.platform === 'linkedin' ? '#0a66c2' : '#ef4444'
                                  }`
                                }}>
                                  {acc.platform ? acc.platform.toUpperCase() : ''}
                                </span>
                                <span style={{
                                  fontSize: 12,
                                  fontWeight: 600,
                                  color: 'var(--text-primary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {acc.display_name}
                                </span>
                              </div>

                              <input
                                type="datetime-local"
                                value={accTime}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setScheduleForm(prev => ({
                                    ...prev,
                                    account_schedules: {
                                      ...(prev.account_schedules || {}),
                                      [acc.id]: val
                                    }
                                  }));
                                }}
                                required
                                style={{
                                  width: 175,
                                  background: 'var(--surface-interactive)',
                                  border: '1px solid var(--border)',
                                  padding: '6px 8px',
                                  borderRadius: 4,
                                  color: 'var(--text-primary)',
                                  fontSize: 11
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--text-muted)' }}>
                        <span>Zona Waktu: <strong>{scheduleForm.timezone} (WIB)</strong></span>
                      </div>
                    </div>
                  );
                })()
              )}

              {/* Preflight warning summary */}
              {preflightResult && (
                <div style={{ marginBottom: 14, padding: 10, background: preflightResult.isValid ? '#0f291e' : '#27171d', border: `1px solid ${preflightResult.isValid ? 'var(--status-success)' : 'var(--status-danger)'}`, borderRadius: 6, fontSize: 11 }}>
                  {preflightResult.warnings.map((w, i) => <div key={i} style={{ color: '#fcd34d' }}>⚠️ {w}</div>)}
                  {preflightResult.errors.map((err, i) => <div key={i} style={{ color: '#fca5a5' }}>❌ {err}</div>)}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {isBulkMode ? (
                    <span>
                      Ringkasan: <strong>{bulkItems.length} Konten</strong> × <strong>{scheduleForm.account_ids.length} Akun</strong> = <strong style={{ color: 'var(--action-primary)' }}>{bulkItems.length * scheduleForm.account_ids.length} Antrean Publikasi</strong>
                    </span>
                  ) : (
                    <span>
                      Target: <strong>{scheduleForm.content_id || '1 Konten'}</strong> × <strong>{scheduleForm.account_ids.length} Akun</strong>
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    onClick={runPreflight}
                    disabled={runningPreflight}
                    style={{ padding: '9px 14px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', borderRadius: 6, fontSize: 12, cursor: 'pointer', fontWeight: 700 }}
                  >
                    {runningPreflight ? 'Memeriksa...' : '🔍 Preflight Check'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    style={{ padding: '9px 14px', background: 'transparent', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingSchedule}
                    style={{
                      padding: '9px 18px',
                      background: 'var(--action-primary)',
                      border: '1px solid var(--action-primary)',
                      color: 'var(--on-action-primary)',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    {submittingSchedule
                      ? 'Menyimpan...'
                      : isBulkMode
                        ? (scheduleForm.publish_mode === 'draft'
                            ? `Simpan Sebagai Draft Massal (${bulkItems.length * scheduleForm.account_ids.length})`
                            : `Konfirmasi & Jadwalkan Massal (${bulkItems.length * scheduleForm.account_ids.length})`
                          )
                        : (scheduleForm.publish_mode === 'draft'
                            ? `Simpan Sebagai Draft (${scheduleForm.account_ids.length || 1})`
                            : `Jadwalkan Publikasi (${scheduleForm.account_ids.length || 1})`
                          )
                    }
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reschedule Dialog */}
      {rescheduleModalJob && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--overlay-backdrop)',
          display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16
        }}>
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--surface-interactive)', borderRadius: 14,
            width: '100%', maxWidth: 400, padding: 20, color: 'var(--text-primary)'
          }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800 }}>Ubah Jadwal Publikasi</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 14px' }}>
              Pilih tanggal dan jam baru untuk job #{rescheduleModalJob.id}:
            </p>
            <input
              type="datetime-local"
              value={newScheduleTime}
              onChange={(e) => setNewScheduleTime(e.target.value)}
              style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--surface-interactive)', padding: '8px 10px', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12, marginBottom: 16 }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setRescheduleModalJob(null)}
                style={{ padding: '8px 14px', background: 'transparent', border: '1px solid #334155', color: 'var(--text-muted)', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteReschedule}
                disabled={submittingReschedule}
                style={{ padding: '8px 16px', background: 'var(--status-neutral)', border: '1px solid var(--status-neutral)', color: 'var(--text-primary)', borderRadius: 6, fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
              >
                {submittingReschedule ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Reconnect Dialog (Google or Repliz) */}
      {reconnectDialog.open && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20
        }}>
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)', maxWidth: 500, width: '100%',
            padding: 24, boxShadow: '0 20px 40px rgba(0,0,0,0.5)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <span style={{ fontSize: '1.8rem' }}>⚠️</span>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {reconnectDialog.isRepliz ? 'Koneksi Akun Repliz Diperlukan' : 'Koneksi Google Drive Diperlukan'}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {reconnectDialog.isRepliz
                    ? 'Otorisasi Akun Media Sosial di Repliz Terputus / Kedaluwarsa'
                    : 'Otorisasi Google OAuth Terputus atau Kedaluwarsa'}
                </p>
              </div>
            </div>

            <p style={{ fontSize: '0.85rem', lineHeight: 1.6, color: 'var(--text-secondary)', marginBottom: 20 }}>
              {reconnectDialog.message || (reconnectDialog.isRepliz
                ? 'Akun media sosial terputus di Repliz. Silakan hubungkan ulang (reconnect) akun Anda di web Repliz, lalu klik tombol sinkronkan.'
                : 'Untuk menjadwalkan postingan ke platform Repliz (TikTok, Facebook, dsb.), MAKNA perlu mengunggah video ke Google Drive staging. Sesi Google Anda perlu dihubungkan ulang.')}
            </p>

            <div style={{ background: 'var(--bg-glass)', padding: 12, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 20 }}>
              💡 <strong>Draft form Anda tersimpan otomatis.</strong> {reconnectDialog.isRepliz
                ? 'Setelah melakukan reconnect di Repliz, klik tombol Sinkronkan Akun di bawah untuk melanjutkan.'
                : 'Setelah login Google berhasil, Anda akan langsung dikembalikan ke form ini.'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setReconnectDialog({ open: false, reconnectUrl: '', message: '' });
                }}
              >
                Tutup
              </button>
              {reconnectDialog.isRepliz ? (
                <>
                  <a
                    href={reconnectDialog.reconnectUrl || 'https://repliz.com/user/account'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    Buka Repliz Account ↗️
                  </a>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      setReconnectDialog({ open: false, reconnectUrl: '', message: '' });
                      await fetchAccounts(true);
                      showToast('Sinkronisasi akun selesai! Silakan coba jadwalkan kembali.');
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    🔄 Sinkronkan Akun Sekarang
                  </button>
                </>
              ) : (
                <a
                  href={reconnectDialog.reconnectUrl || '/api/google/auth?returnTo=%2Fcontent-flow%3Fview%3Dpublishing'}
                  className="btn btn-primary"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  🔗 Hubungkan Ulang Google
                </a>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Modal: Accounts Connection & Health Hub */}
      {showAccountsModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--overlay-backdrop)',
          backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16
        }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="accounts-modal-title"
            style={{
              background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 16,
              width: '100%', maxWidth: 860, maxHeight: '90vh', display: 'flex', flexDirection: 'column',
              boxShadow: 'var(--shadow-modal)', overflow: 'hidden', color: 'var(--text-primary)'
            }}
          >
            {/* Modal Header */}
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'var(--surface-raised)'
            }}>
              <div>
                <h3 id="accounts-modal-title" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                  Status &amp; Koneksi Akun Sosial Media
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  Kelola akun terhubung (Meta &amp; Repliz), periksa sesi, arsipkan akun lama, atau hapus permanen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAccountsModal(false)}
                aria-label="Tutup modal akun"
                style={{
                  background: 'var(--surface-interactive)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)',
                  fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: '6px 12px', borderRadius: 8
                }}
              >
                Tutup
              </button>
            </div>

            {/* Top Hub Banner: Repliz Account Link & Global Actions */}
            <div style={{
              padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--surface)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12
            }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span>Integrasi Akun Repliz &amp; Meta</span>
                  <span style={{
                    fontSize: 10.5, background: 'var(--status-info-soft)', color: 'var(--status-info)',
                    padding: '1px 7px', borderRadius: 6, fontWeight: 700
                  }}>
                    TikTok · FB · IG · Threads · YouTube · LinkedIn
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Akun yang diarsipkan tetap menjaga riwayat posting &amp; metrik performa, serta tidak aktif kembali saat sinkronisasi.
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <a
                  href="https://repliz.com/user/account"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    background: 'var(--status-info-soft)', border: '1px solid var(--status-info)',
                    color: 'var(--status-info)', padding: '7px 12px', borderRadius: 8, fontSize: 11.5, fontWeight: 750, textDecoration: 'none'
                  }}
                >
                  Kelola di Repliz
                </a>
                <button
                  type="button"
                  onClick={() => fetchAccounts(true)}
                  disabled={syncingAccounts}
                  style={{
                    padding: '7px 12px', background: 'var(--surface-interactive)', border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)', borderRadius: 8, fontSize: 11.5, fontWeight: 750, cursor: 'pointer'
                  }}
                >
                  {syncingAccounts ? 'Menyinkronkan...' : 'Sinkronkan Akun'}
                </button>
                <button
                  type="button"
                  onClick={handleCheckAllAccountsHealth}
                  disabled={checkingAllHealth || accounts.length === 0}
                  style={{
                    padding: '7px 12px', background: 'var(--action-primary)', border: '1px solid var(--action-primary)',
                    color: 'var(--on-action-primary)', borderRadius: 8, fontSize: 11.5, fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  {checkingAllHealth ? 'Memeriksa...' : 'Periksa Semua'}
                </button>
              </div>
            </div>

            {/* Platform Filter Tabs + Toggle Akun Diarsipkan */}
            {(() => {
              const modalSourceList = allModalAccounts.length > 0 ? allModalAccounts : accounts;
              const archivedCount = modalSourceList.filter(a => a.status === 'archived').length;
              const visibleBase = showArchivedAccounts
                ? modalSourceList
                : modalSourceList.filter(a => a.status !== 'archived');

              return (
                <>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 20px',
                    borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap', background: 'var(--surface-raised)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {[
                        { key: 'all', label: 'Semua Akun', count: visibleBase.length },
                        { key: 'tiktok', label: 'TikTok', count: visibleBase.filter(a => a.platform === 'tiktok').length },
                        { key: 'instagram', label: 'Instagram', count: visibleBase.filter(a => a.platform === 'instagram').length },
                        { key: 'facebook', label: 'Facebook', count: visibleBase.filter(a => a.platform === 'facebook').length },
                        { key: 'youtube', label: 'YouTube', count: visibleBase.filter(a => a.platform === 'youtube').length },
                        { key: 'threads', label: 'Threads', count: visibleBase.filter(a => a.platform === 'threads').length },
                        { key: 'linkedin', label: 'LinkedIn', count: visibleBase.filter(a => a.platform === 'linkedin').length }
                      ].filter(tab => tab.key === 'all' || tab.count > 0).map(tab => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setAccountFilterPlatform(tab.key)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                            padding: '5px 11px', borderRadius: 999, fontSize: 11.5, fontWeight: 750,
                            cursor: 'pointer', border: '1px solid',
                            background: accountFilterPlatform === tab.key ? 'var(--action-primary)' : 'var(--surface)',
                            borderColor: accountFilterPlatform === tab.key ? 'var(--action-primary)' : 'var(--border-subtle)',
                            color: accountFilterPlatform === tab.key ? 'var(--on-action-primary)' : 'var(--text-secondary)'
                          }}
                        >
                          <span>{tab.label}</span>
                          <span style={{ fontSize: 10.5, opacity: 0.85 }}>({tab.count})</span>
                        </button>
                      ))}
                    </div>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={showArchivedAccounts}
                        onChange={(e) => setShowArchivedAccounts(e.target.checked)}
                      />
                      <span>Tampilkan Akun Diarsipkan ({archivedCount})</span>
                    </label>
                  </div>

                  {/* Accounts Scrollable List */}
                  <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(() => {
                      const filtered = visibleBase.filter(a => accountFilterPlatform === 'all' ? true : a.platform === accountFilterPlatform);
                      if (filtered.length === 0) {
                        return (
                          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                            <div style={{ fontSize: 13.5, fontWeight: 750, color: 'var(--text-secondary)' }}>
                              {showArchivedAccounts ? 'Tidak ada akun di filter ini' : 'Belum ada akun sosial media aktif'}
                            </div>
                            <div style={{ fontSize: 12, marginTop: 4 }}>
                              Hubungkan akun di Repliz lalu klik "Sinkronkan Akun", atau aktifkan "Tampilkan Akun Diarsipkan".
                            </div>
                          </div>
                        );
                      }

                      return filtered.map((acc) => {
                        const isArchived = acc.status === 'archived';
                        const health = accountHealthMap[acc.id];
                        const isChecking = checkingHealthId === acc.id || checkingAllHealth;
                        const isArchiving = archivingAccountId === acc.id;
                        const isConnected = !isArchived && (health ? health.isConnected : (acc.status !== 'disconnected' && acc.status !== 'inactive'));
                        const errorMsg = health?.lastErrorMessage || acc.last_error_message;
                        const platCode = acc.platform === 'tiktok' ? 'TK' :
                                         acc.platform === 'instagram' ? 'IG' :
                                         acc.platform === 'facebook' ? 'FB' :
                                         acc.platform === 'youtube' ? 'YT' :
                                         acc.platform === 'threads' ? 'TH' :
                                         acc.platform === 'linkedin' ? 'LN' : 'ACC';

                        return (
                          <div
                            key={acc.id}
                            style={{
                              background: 'var(--surface-raised)',
                              border: `1px solid ${isArchived ? 'var(--border-subtle)' : isConnected ? 'var(--border-subtle)' : 'var(--status-danger)'}`,
                              borderStyle: isArchived ? 'dashed' : 'solid',
                              opacity: isArchived ? 0.8 : 1,
                              borderRadius: 10, padding: 14, display: 'flex', flexDirection: 'column', gap: 10
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{
                                  width: 38, height: 38, borderRadius: 8,
                                  background: 'var(--surface-interactive)',
                                  border: '1px solid var(--border-subtle)',
                                  display: 'grid', placeItems: 'center', fontSize: 11.5, fontWeight: 800, color: 'var(--text-primary)'
                                }}>
                                  {platCode}
                                </div>
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text-primary)' }}>
                                      {acc.display_name}
                                    </span>
                                    <span style={{
                                      fontSize: 10.5, padding: '1px 7px', borderRadius: 4, fontWeight: 700,
                                      background: 'var(--status-info-soft)', color: 'var(--status-info)'
                                    }}>
                                      {acc.provider === 'repliz' ? 'Repliz API' : 'Meta Direct API'}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span>Platform: <strong style={{ color: 'var(--text-secondary)' }}>{acc.platform.toUpperCase()}</strong></span>
                                    <span>ID: <code style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{acc.provider_account_id || acc.facebook_page_id || acc.id}</code></span>
                                  </div>
                                </div>
                              </div>

                              {/* Status Badge & Action Buttons */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                {isChecking ? (
                                  <span style={{
                                    background: 'var(--status-warning-soft)', color: 'var(--status-warning)',
                                    padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800
                                  }}>
                                    Memeriksa...
                                  </span>
                                ) : isArchived ? (
                                  <span style={{
                                    background: 'var(--surface-interactive)', color: 'var(--text-muted)',
                                    padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800
                                  }}>
                                    Diarsipkan
                                  </span>
                                ) : isConnected ? (
                                  <span style={{
                                    background: 'var(--status-success-soft)', color: 'var(--status-success)',
                                    padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800
                                  }}>
                                    Aktif &amp; Valid
                                  </span>
                                ) : (
                                  <span style={{
                                    background: 'var(--status-danger-soft)', color: 'var(--status-danger)',
                                    padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800
                                  }}>
                                    Perlu Reconnect
                                  </span>
                                )}

                                {!isArchived ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isChecking}
                                      onClick={() => handleCheckAccountHealth(acc.id)}
                                      style={{
                                        padding: '5px 10px', background: 'var(--surface)', border: '1px solid var(--border-strong)',
                                        color: 'var(--text-primary)', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer'
                                      }}
                                    >
                                      {isChecking ? '...' : 'Periksa Status'}
                                    </button>
                                    {!isConnected && acc.provider === 'repliz' && (
                                      <a
                                        href="https://repliz.com/user/account"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                          padding: '5px 10px', background: 'var(--status-info-soft)', border: '1px solid var(--status-info)',
                                          color: 'var(--status-info)', borderRadius: 6, fontSize: 11, fontWeight: 700, textDecoration: 'none'
                                        }}
                                      >
                                        Reconnect
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isArchiving}
                                      onClick={() => handleArchiveOrRestoreAccount(acc, 'archived')}
                                      title="Sembunyikan akun dari daftar aktif tanpa menghapus riwayat posting dan metrik"
                                      style={{
                                        padding: '5px 10px', background: 'var(--status-warning-soft)', border: '1px solid var(--status-warning)',
                                        color: 'var(--status-warning)', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer'
                                      }}
                                    >
                                      {isArchiving ? '...' : 'Arsipkan'}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isArchiving}
                                    onClick={() => handleArchiveOrRestoreAccount(acc, 'active')}
                                    style={{
                                      padding: '5px 10px', background: 'var(--status-info-soft)', border: '1px solid var(--status-info)',
                                      color: 'var(--status-info)', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer'
                                    }}
                                  >
                                    {isArchiving ? '...' : 'Pulihkan'}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenDeleteAccountDialog(acc)}
                                  style={{
                                    padding: '5px 10px', background: 'var(--status-danger-soft)', border: '1px solid var(--status-danger)',
                                    color: 'var(--status-danger)', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer'
                                  }}
                                >
                                  Hapus Permanen
                                </button>
                              </div>
                            </div>

                            {!isArchived && !isConnected && errorMsg && (
                              <div style={{
                                background: 'var(--status-danger-soft)', border: '1px solid var(--status-danger)',
                                borderRadius: 6, padding: '8px 12px', fontSize: 11.5, color: 'var(--status-danger)',
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'
                              }}>
                                <span>{errorMsg}</span>
                                {acc.provider === 'repliz' && (
                                  <a
                                    href="https://repliz.com/user/account"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ color: 'var(--status-info)', fontWeight: 700, textDecoration: 'underline', fontSize: 11.5 }}
                                  >
                                    Buka Repliz Account
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>

                  {/* Modal Footer */}
                  <div style={{
                    padding: '12px 20px', borderTop: '1px solid var(--border-subtle)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
                    background: 'var(--surface-raised)'
                  }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Tips: Pilih &quot;Arsipkan&quot; untuk akun yang sudah pernah dipakai posting agar riwayat laporan tidak hilang.
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>
                      {accounts.length} akun aktif · {archivedCount} diarsipkan
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Hapus Permanen Akun Sosial Media */}
      {deleteAccountConfirm && (
        <div
          onClick={() => { if (!deleteAccountConfirm.deleting) setDeleteAccountConfirm(null); }}
          style={{
            position: 'fixed', inset: 0, background: 'var(--overlay-backdrop)',
            display: 'grid', placeItems: 'center', zIndex: 10020, padding: 16
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-dialog-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 16,
              width: '100%', maxWidth: 500, padding: 20, boxShadow: 'var(--shadow-modal)',
              color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: 14
            }}
          >
            <h3 id="delete-account-dialog-title" style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
              Hapus Akun Permanen?
            </h3>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Anda akan menghapus akun <strong style={{ color: 'var(--text-primary)' }}>{deleteAccountConfirm.account.display_name}</strong> ({String(deleteAccountConfirm.account.platform || '').toUpperCase()}) dari database CF Studio.
            </div>

            {deleteAccountConfirm.loadingImpact ? (
              <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)', background: 'var(--surface-raised)', borderRadius: 8 }}>
                Memeriksa riwayat jadwal &amp; metrik akun...
              </div>
            ) : deleteAccountConfirm.impact ? (
              <>
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8,
                  padding: 12, background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)',
                  borderRadius: 8, textAlign: 'center'
                }}>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{deleteAccountConfirm.impact.activeJobs}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Jadwal Aktif</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{deleteAccountConfirm.impact.totalJobs}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Riwayat Job</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{deleteAccountConfirm.impact.metricRows}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Baris Metrik</div>
                  </div>
                </div>

                {deleteAccountConfirm.impact.activeJobs > 0 ? (
                  <div style={{
                    background: 'var(--status-danger-soft)', border: '1px solid var(--status-danger)',
                    color: 'var(--status-danger)', borderRadius: 8, padding: '10px 12px', fontSize: 12
                  }}>
                    <strong>Tidak bisa langsung dihapus:</strong> Akun ini masih memiliki <strong>{deleteAccountConfirm.impact.activeJobs}</strong> jadwal aktif. Batalkan jadwalnya terlebih dahulu atau pilih <strong>Arsipkan Saja</strong>.
                  </div>
                ) : (deleteAccountConfirm.impact.totalJobs > 0 || deleteAccountConfirm.impact.metricRows > 0) ? (
                  <div style={{
                    background: 'var(--status-warning-soft)', border: '1px solid var(--status-warning)',
                    color: 'var(--status-warning)', borderRadius: 8, padding: '10px 12px', fontSize: 12
                  }}>
                    <strong>Peringatan data riwayat:</strong> Menghapus permanen akan ikut menghapus <strong>{deleteAccountConfirm.impact.totalJobs} riwayat jadwal/post</strong> dan <strong>{deleteAccountConfirm.impact.metricRows} data metrik performa</strong> (karena relasi CASCADE). Disarankan pilih <strong>Arsipkan Saja</strong> agar laporan tetap utuh.
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Akun ini belum memiliki jadwal maupun metrik performa, sehingga aman untuk dihapus permanen.
                  </div>
                )}
              </>
            ) : null}

            {deleteAccountConfirm.account.provider === 'repliz' && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Catatan: Jika akun masih terhubung di dashboard Repliz, putuskan juga di Repliz agar tidak masuk ulang saat menekan Sinkronkan Akun.
              </div>
            )}

            {deleteAccountConfirm.error && (
              <div style={{
                background: 'var(--status-danger-soft)', border: '1px solid var(--status-danger)',
                color: 'var(--status-danger)', borderRadius: 8, padding: '8px 12px', fontSize: 12
              }}>
                {deleteAccountConfirm.error}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={deleteAccountConfirm.deleting}
                onClick={() => setDeleteAccountConfirm(null)}
                style={{
                  padding: '8px 14px', background: 'var(--surface-interactive)', border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer'
                }}
              >
                Batal
              </button>
              {deleteAccountConfirm.account.status !== 'archived' && (
                <button
                  type="button"
                  disabled={deleteAccountConfirm.deleting}
                  onClick={async () => {
                    const acc = deleteAccountConfirm.account;
                    setDeleteAccountConfirm(null);
                    await handleArchiveOrRestoreAccount(acc, 'archived');
                  }}
                  style={{
                    padding: '8px 14px', background: 'var(--status-warning-soft)', border: '1px solid var(--status-warning)',
                    color: 'var(--status-warning)', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  Arsipkan Saja (Aman)
                </button>
              )}
              <button
                type="button"
                disabled={
                  deleteAccountConfirm.deleting ||
                  deleteAccountConfirm.loadingImpact ||
                  Boolean(deleteAccountConfirm.impact && deleteAccountConfirm.impact.activeJobs > 0)
                }
                onClick={handleConfirmDeleteAccount}
                style={{
                  padding: '8px 14px', background: 'var(--status-danger)', border: '1px solid var(--status-danger)',
                  color: '#ffffff', borderRadius: 8, fontSize: 12, fontWeight: 800,
                  cursor: (deleteAccountConfirm.deleting || deleteAccountConfirm.loadingImpact || (deleteAccountConfirm.impact && deleteAccountConfirm.impact.activeJobs > 0)) ? 'not-allowed' : 'pointer',
                  opacity: (deleteAccountConfirm.deleting || deleteAccountConfirm.loadingImpact || (deleteAccountConfirm.impact && deleteAccountConfirm.impact.activeJobs > 0)) ? 0.55 : 1
                }}
              >
                {deleteAccountConfirm.deleting ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

