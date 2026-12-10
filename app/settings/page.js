'use client';

import Sidebar from '../components/Sidebar';
import { useEffect, useState, useRef } from 'react';
import ExperimentSettingsPanel from './components/ExperimentSettingsPanel';

export default function SettingsPage() {
  const [kbs, setKbs] = useState([]);
  const [apiKey, setApiKey] = useState('');
  const [maskedKey, setMaskedKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [editing, setEditing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState(null);

  // Google OAuth Status
  const [googleStatus, setGoogleStatus] = useState({
    state: 'not_configured',
    credentialsSet: false,
    connected: false,
    email: null,
    grantedScopes: [],
    driveFileScopeGranted: false,
    publishingDrive: null,
    message: null
  });
  const [repairingFolder, setRepairingFolder] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [savingGoogle, setSavingGoogle] = useState(false);

  // Webhook / G-Labs Settings
  const [webhookApiKey, setWebhookApiKey] = useState('');
  const [maskedWebhookKey, setMaskedWebhookKey] = useState('');
  const [hasWebhookKey, setHasWebhookKey] = useState(false);
  const [editingWebhookKey, setEditingWebhookKey] = useState(false);
  const [webhookHost, setWebhookHost] = useState('100.117.59.92');
  const [webhookPort, setWebhookPort] = useState('8765');
  const [webhookImageModel, setWebhookImageModel] = useState('nano_banana_2');
  const [productPhotoGlabsModel, setProductPhotoGlabsModel] = useState('nano_banana_2');
  const [webhookVideoModel, setWebhookVideoModel] = useState('veo_31_lite_relaxed');
  const [webhookDelayEnabled, setWebhookDelayEnabled] = useState(true);
  const [webhookDelayMin, setWebhookDelayMin] = useState(10);
  const [webhookDelayMax, setWebhookDelayMax] = useState(20);
  const [webhookT2iPattern, setWebhookT2iPattern] = useState('threading');
  const [webhookProductRefLaneMode, setWebhookProductRefLaneMode] = useState('exclusive');
  const [webhookProductRefStaggerSec, setWebhookProductRefStaggerSec] = useState(12);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState(null);
  const [testingWebhook, setTestingWebhook] = useState(false);

  // MiniMax AI Config
  const [minimaxApiKey, setMinimaxApiKey] = useState('');
  const [maskedMinimaxKey, setMaskedMinimaxKey] = useState('');
  const [hasMinimaxKey, setHasMinimaxKey] = useState(false);
  const [editingMinimax, setEditingMinimax] = useState(false);
  const [savingMinimax, setSavingMinimax] = useState(false);

  // ElevenLabs TTS Config
  const [elevenlabsApiKey, setElevenlabsApiKey] = useState('');
  const [maskedElevenlabsKey, setMaskedElevenlabsKey] = useState('');
  const [hasElevenlabsKey, setHasElevenlabsKey] = useState(false);
  const [editingElevenlabs, setEditingElevenlabs] = useState(false);
  const [savingElevenlabs, setSavingElevenlabs] = useState(false);
  const [testingElevenlabs, setTestingElevenlabs] = useState(false);
  const [elevenlabsTestResult, setElevenlabsTestResult] = useState(null);

  // Gemini API Tier, Model Selection & Caching
  const [geminiApiTier, setGeminiApiTier] = useState('paid');
  const [geminiContextCaching, setGeminiContextCaching] = useState('on');
  const [geminiSmartRouting, setGeminiSmartRouting] = useState('on');
  const [geminiModelPrimary, setGeminiModelPrimary] = useState('gemini-3.6-flash');
  const [geminiModelFallback, setGeminiModelFallback] = useState('gemini-3.6-flash');
  const [geminiModelLight, setGeminiModelLight] = useState('');
  const [geminiCustomModel, setGeminiCustomModel] = useState('');
  const [savingGeminiConfig, setSavingGeminiConfig] = useState(false);

  // Gemini API Pool Manager
  const [poolKeys, setPoolKeys] = useState([]);
  const [poolSummary, setPoolSummary] = useState({ total_keys: 0, active_keys: 0, total_capacity: 0, total_used: 0, remaining: 0 });
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [newKeyLimit, setNewKeyLimit] = useState(20);
  const [addingKey, setAddingKey] = useState(false);
  const [poolAddMode, setPoolAddMode] = useState('bulk');
  const [bulkKeysText, setBulkKeysText] = useState('');
  const [bulkDefaultLimit, setBulkDefaultLimit] = useState(20);
  const [bulkAliasPrefix, setBulkAliasPrefix] = useState('AISKey');
  const [validateLive, setValidateLive] = useState(true);
  const [testingHealth, setTestingHealth] = useState(false);
  const [cleaningDead, setCleaningDead] = useState(false);

  // Cloud Storage Setup
  const [storageProvider, setStorageProvider] = useState('gdrive');
  const [nextcloudUrl, setNextcloudUrl] = useState('');
  const [nextcloudUsername, setNextcloudUsername] = useState('');
  const [nextcloudAppPassword, setNextcloudAppPassword] = useState('');
  const [nextcloudTargetFolder, setNextcloudTargetFolder] = useState('/MAKNA_Video_Generations');
  const [driveTargetFolder, setDriveTargetFolder] = useState('/MAKNA_Video_Generations');
  const [testingNextcloud, setTestingNextcloud] = useState(false);
  const [savingStorageConfig, setSavingStorageConfig] = useState(false);
  const [appOrigin, setAppOrigin] = useState('http://localhost:3000');

  // Cloudflare R2 Setup (Video Delivery & CDN)
  const [r2AccountId, setR2AccountId] = useState('');
  const [r2AccessKeyId, setR2AccessKeyId] = useState('');
  const [r2SecretAccessKey, setR2SecretAccessKey] = useState('');
  const [r2BucketName, setR2BucketName] = useState('makna-recipe-videos');
  const [r2PublicDomain, setR2PublicDomain] = useState('');
  const [hasR2Config, setHasR2Config] = useState(false);
  const [testingR2, setTestingR2] = useState(false);
  const [savingR2, setSavingR2] = useState(false);

  // Facebook Page Credentials
  const [fbPageId, setFbPageId] = useState('');
  const [fbPageIds, setFbPageIds] = useState('');
  const [fbPageToken, setFbPageToken] = useState('');
  const [maskedFbToken, setMaskedFbToken] = useState('');
  const [fbServerUrl, setFbServerUrl] = useState('');
  const [hasFbToken, setHasFbToken] = useState(false);
  const [editingFb, setEditingFb] = useState(false);
  const [savingFb, setSavingFb] = useState(false);
  const [testingFb, setTestingFb] = useState(false);
  const [fbTestResult, setFbTestResult] = useState(null);
  const [discoveredPages, setDiscoveredPages] = useState([]);
  const [selectedPageIds, setSelectedPageIds] = useState([]);
  const [discoveringPages, setDiscoveringPages] = useState(false);
  const [manualInputPageId, setManualInputPageId] = useState('');
  const [addingManualPage, setAddingManualPage] = useState(false);

  // Repliz API Settings
  const [replizApiUrl, setReplizApiUrl] = useState('https://api.repliz.com');
  const [replizAccessKey, setReplizAccessKey] = useState('');
  const [replizSecretKey, setReplizSecretKey] = useState('');
  const [replizMediaStagingProvider, setReplizMediaStagingProvider] = useState('cloudflare_r2');
  const [replizDriveFolderId, setReplizDriveFolderId] = useState('');
  const [hasReplizCredentials, setHasReplizCredentials] = useState(false);
  const [testingRepliz, setTestingRepliz] = useState(false);
  const [testReplizResult, setTestReplizResult] = useState(null);
  const [savingReplizConfig, setSavingReplizConfig] = useState(false);
  const [editingRepliz, setEditingRepliz] = useState(false);

  // Marketplace Scraper Settings
  const [scraperUseCdp, setScraperUseCdp] = useState(true);
  const [testingCdp, setTestingCdp] = useState(false);
  const [scraperChromeProfile, setScraperChromeProfile] = useState('Default');
  const [ytdlpCookiesFromBrowser, setYtdlpCookiesFromBrowser] = useState('none');
  const [savingScraperConfig, setSavingScraperConfig] = useState(false);

  // Category Tabs & Collapsible Cards State
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'ai' | 'experiments' | 'storage' | 'automation'
  const [collapsedCards, setCollapsedCards] = useState({});
  const [currentTenantId, setCurrentTenantId] = useState('default_tenant');

  const fileRef = useRef(null);

  useEffect(() => {
    fetchKBs();
    fetchSettings();
    fetchR2Config();
    fetchGoogleStatus();
    fetchScraperSessionStatus();
    fetchPool();
    if (typeof window !== 'undefined') {
      setAppOrigin(window.location.origin);
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        if (['all', 'ai', 'experiments', 'storage', 'automation'].includes(tabParam)) {
          setActiveTab(tabParam);
        }
      } catch (e) {}
      try {
        const saved = localStorage.getItem('makna_settings_collapsed_cards');
        if (saved) setCollapsedCards(JSON.parse(saved));
      } catch (e) {}
    }
    const interval = setInterval(() => {
      fetchPool();
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const toastTimerRef = useRef(null);

  function showToast(msg, type = 'success') {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    const duration = type === 'error' ? 15000 : 3500;
    toastTimerRef.current = setTimeout(() => setToast(null), duration);
  }

  function toggleCardCollapse(cardKey) {
    setCollapsedCards(prev => {
      const next = { ...prev, [cardKey]: !prev[cardKey] };
      if (typeof window !== 'undefined') {
        localStorage.setItem('makna_settings_collapsed_cards', JSON.stringify(next));
      }
      return next;
    });
  }

  function expandAllCards() {
    setCollapsedCards({});
    if (typeof window !== 'undefined') {
      localStorage.setItem('makna_settings_collapsed_cards', JSON.stringify({}));
    }
  }

  function collapseAllCards() {
    const allKeys = ['gemini_config', 'pool_manager', 'minimax', 'elevenlabs', 'cloud_storage', 'cloudflare_r2', 'google_workspace', 'kb', 'glabs_webhook', 'marketplace_scraper', 'facebook_page', 'repliz_config'];
    const next = {};
    allKeys.forEach(k => next[k] = true);
    setCollapsedCards(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('makna_settings_collapsed_cards', JSON.stringify(next));
    }
  }

  async function fetchKBs() {
    const res = await fetch('/api/kb');
    const data = await res.json();
    if (data.success) setKbs(data.data);
  }

  async function fetchR2Config() {
    try {
      const res = await fetch('/api/settings/r2');
      const data = await res.json();
      if (data.success && data.config) {
        setR2AccountId(data.config.accountId || '');
        setR2AccessKeyId(data.config.accessKeyId || '');
        setR2SecretAccessKey(data.config.secretAccessKey || '');
        setR2BucketName(data.config.bucketName || 'makna-recipe-videos');
        setR2PublicDomain(data.config.publicDomain || '');
        setHasR2Config(data.config.isConfigured);
      }
    } catch (_) {}
  }

  async function handleSaveR2() {
    setSavingR2(true);
    try {
      const res = await fetch('/api/settings/r2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          config: {
            accountId: r2AccountId,
            accessKeyId: r2AccessKeyId,
            secretAccessKey: r2SecretAccessKey,
            bucketName: r2BucketName,
            publicDomain: r2PublicDomain
          }
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Konfigurasi R2 berhasil disimpan!', 'success');
        fetchR2Config();
      } else {
        showToast(`Gagal: ${data.error}`, 'error');
      }
    } catch (e) {
      showToast(`Gagal: ${e.message}`, 'error');
    }
    setSavingR2(false);
  }

  async function handleTestR2Connection() {
    setTestingR2(true);
    try {
      const res = await fetch('/api/settings/r2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test' })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`🟢 ${data.message}`, 'success');
      } else {
        showToast(`🔴 Gagal: ${data.error}`, 'error');
      }
    } catch (e) {
      showToast(`🔴 Gagal: ${e.message}`, 'error');
    }
    setTestingR2(false);
  }

  async function fetchSettings() {
    const res = await fetch('/api/settings');
    const data = await res.json();
    if (data.success) {
      if (data.tenant_id) setCurrentTenantId(data.tenant_id);
      setMaskedKey(data.data.gemini_api_key || '');
      setHasKey(data.data.has_api_key);
      setMaskedMinimaxKey(data.data.minimax_api_key || '');
      setHasMinimaxKey(data.data.has_minimax_key);
      setMaskedElevenlabsKey(data.data.elevenlabs_api_key || '');
      setHasElevenlabsKey(data.data.has_elevenlabs_key);
      setMaskedWebhookKey(data.data.webhook_api_key || '');
      setHasWebhookKey(data.data.has_webhook_key);
      setWebhookHost(data.data.webhook_host || '100.117.59.92');
      setWebhookPort(data.data.webhook_port || '8765');
      setWebhookImageModel(data.data.webhook_image_model || 'nano_banana_2');
      setProductPhotoGlabsModel(data.data.product_photo_glabs_model || 'nano_banana_2');
      setWebhookVideoModel(data.data.webhook_video_model || 'veo_31_lite_relaxed');
      setWebhookDelayEnabled(data.data.webhook_delay_enabled === 1);
      setWebhookDelayMin(data.data.webhook_delay_min !== undefined ? data.data.webhook_delay_min : 10);
      setWebhookDelayMax(data.data.webhook_delay_max !== undefined ? data.data.webhook_delay_max : 20);
      setWebhookT2iPattern(data.data.webhook_t2i_pattern || 'threading');
      setWebhookProductRefLaneMode(data.data.webhook_product_ref_lane_mode || 'exclusive');
      setWebhookProductRefStaggerSec(data.data.webhook_product_ref_stagger_sec ?? 12);
      setStorageProvider(data.data.storage_provider || 'gdrive');
      setNextcloudUrl(data.data.nextcloud_url || '');
      setNextcloudUsername(data.data.nextcloud_username || '');
      setNextcloudAppPassword(data.data.nextcloud_app_password || '');
      setNextcloudTargetFolder(data.data.nextcloud_target_folder || '/MAKNA_Video_Generations');
      setDriveTargetFolder(data.data.drive_target_folder || '/MAKNA_Video_Generations');
      setGeminiApiTier(data.data.gemini_api_tier || 'paid');
      setGeminiContextCaching(data.data.gemini_context_caching || 'on');
      setGeminiSmartRouting(data.data.gemini_smart_routing || 'on');

      const primary = data.data.gemini_model_primary || 'gemini-3.6-flash';
      const knownModels = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest'];
      if (knownModels.includes(primary)) {
        setGeminiModelPrimary(primary);
        setGeminiCustomModel('');
      } else {
        setGeminiModelPrimary('custom');
        setGeminiCustomModel(primary);
      }
      setGeminiModelFallback(data.data.gemini_model_fallback || 'gemini-3.6-flash');
      setGeminiModelLight(data.data.gemini_model_light || '');

      setFbPageId(data.data.fb_page_id || '');
      setFbPageIds(data.data.fb_page_ids || '');
      setMaskedFbToken(data.data.fb_page_token || '');
      setHasFbToken(data.data.has_fb_token);
      setFbServerUrl(data.data.fb_server_url || '');

      const initialSelected = (data.data.fb_page_ids || data.data.fb_page_id || '')
        .split(',')
        .map(id => id.trim())
        .filter(Boolean);
      setSelectedPageIds(initialSelected);

      if (data.data.has_fb_token) {
        fetch('/api/settings/facebook-pages')
          .then(r => r.json())
          .then(res => {
            if (res.success && Array.isArray(res.pages)) {
              setDiscoveredPages(res.pages);
              if (initialSelected.length === 0 && res.pages.length > 0) {
                setSelectedPageIds(res.pages.map(p => p.id));
              }
            }
          })
          .catch(() => {});
      }
      setScraperUseCdp(true);
      setScraperChromeProfile(data.data.scraper_chrome_profile || 'Default');
      setYtdlpCookiesFromBrowser(data.data.ytdlp_cookies_from_browser || 'none');

      setReplizApiUrl(data.data.repliz_api_url || 'https://api.repliz.com');
      setReplizAccessKey(data.data.repliz_access_key || '');
      setReplizSecretKey(data.data.repliz_secret_key || '');
      setReplizMediaStagingProvider(data.data.repliz_media_staging_provider || 'cloudflare_r2');
      setReplizDriveFolderId(data.data.repliz_drive_folder_id || '');
      setHasReplizCredentials(data.data.has_repliz_credentials || false);
    }
  }

  async function fetchGoogleStatus() {
    try {
      const res = await fetch('/api/google/status');
      const data = await res.json();
      if (data.success && data.data) {
        setGoogleStatus({
          state: data.data.state || (data.data.connected ? 'connected' : 'not_connected'),
          credentialsSet: Boolean(data.data.credentialsSet),
          connected: Boolean(data.data.connected),
          email: data.data.email || data.data.userEmail || null,
          grantedScopes: data.data.grantedScopes || [],
          driveFileScopeGranted: Boolean(data.data.driveFileScopeGranted),
          publishingDrive: data.data.publishingDrive || null,
          message: data.data.message || null
        });
        if (data.data.clientId) setGoogleClientId(data.data.clientId);
      }
    } catch (e) {
      console.warn('Gagal memuat status Google:', e);
    }
  }

  async function createOrRepairPublishingFolder() {
    setRepairingFolder(true);
    try {
      const res = await fetch('/api/google/publishing-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data.success && data.data) {
        setReplizDriveFolderId(data.data.id);
        showToast(`Folder "${data.data.name}" berhasil disiapkan! 🎉`);
        await fetchGoogleStatus();
        await fetchSettings();
      } else {
        alert('Gagal menyiapkan folder: ' + (data.error || 'Terjadi kesalahan.'));
      }
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setRepairingFolder(false);
    }
  }

  async function fetchScraperSessionStatus() {
    try {
      const res = await fetch('/api/scraper/session');
      const data = await res.json();
      if (data.success) {
        setScraperUseCdp(true);
        if (data.data.chromeProfile) setScraperChromeProfile(data.data.chromeProfile);
      }
    } catch (e) {}
  }

  async function saveReplizConfig() {
    setSavingReplizConfig(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repliz_api_url: replizApiUrl,
          repliz_access_key: replizAccessKey,
          repliz_secret_key: replizSecretKey,
          repliz_media_staging_provider: replizMediaStagingProvider,
          repliz_drive_folder_id: replizDriveFolderId
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast('Pengaturan Repliz berhasil disimpan!');
        setEditingRepliz(false);
        setReplizAccessKey('');
        setReplizSecretKey('');
        fetchSettings();
      } else {
        alert('Gagal menyimpan pengaturan: ' + data.error);
      }
    } catch (err) {
      alert('Gagal menyimpan: ' + err.message);
    } finally {
      setSavingReplizConfig(false);
    }
  }

  async function testReplizConnection() {
    setTestingRepliz(true);
    setTestReplizResult(null);
    try {
      const res = await fetch('/api/settings/test-repliz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repliz_api_url: replizApiUrl,
          repliz_access_key: replizAccessKey,
          repliz_secret_key: replizSecretKey
        })
      });
      const data = await res.json();
      setTestReplizResult(data);
    } catch (err) {
      setTestReplizResult({ success: false, error: err.message });
    } finally {
      setTestingRepliz(false);
    }
  }

  async function saveApiKey() {
    if (!apiKey.trim()) return;
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gemini_api_key: apiKey }),
    });
    const data = await res.json();
    if (data.success) {
      showToast('API Key berhasil disimpan');
      setApiKey('');
      setEditing(false);
      setTestResult(null);
      fetchSettings();
    }
  }

  async function discoverFacebookPages(overrideToken = null) {
    setDiscoveringPages(true);
    try {
      const tokenToUse = overrideToken || fbPageToken;
      const res = await fetch('/api/settings/facebook-pages', {
        method: tokenToUse ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        ...(tokenToUse ? { body: JSON.stringify({ token: tokenToUse }) } : {})
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.pages) && data.pages.length > 0) {
        setDiscoveredPages(data.pages);
        if (selectedPageIds.length === 0) {
          setSelectedPageIds(data.pages.map(p => p.id));
        }
        showToast(`Berhasil menemukan ${data.pages.length} Halaman Facebook / IG!`, 'success');
      } else {
        showToast(data.error || 'Tidak ada Halaman Facebook yang ditemukan untuk token ini.', 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setDiscoveringPages(false);
  }

  async function handleAddManualPage() {
    if (!manualInputPageId.trim()) return;
    setAddingManualPage(true);
    try {
      const tokenToUse = fbPageToken || undefined;
      const inputIds = manualInputPageId.split(',').map(s => s.trim()).filter(Boolean);
      const allKnownIds = Array.from(new Set([...selectedPageIds, ...discoveredPages.map(p => p.id), ...inputIds]));

      const res = await fetch('/api/settings/facebook-pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tokenToUse,
          manualPageIds: allKnownIds
        })
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.pages)) {
        setDiscoveredPages(data.pages);
        const newSelected = Array.from(new Set([...selectedPageIds, ...inputIds]));
        setSelectedPageIds(newSelected);
        setManualInputPageId('');
        showToast(`Berhasil menambahkan dan memverifikasi ${data.pages.length} Halaman Meta! 🟢`, 'success');
      } else {
        showToast(data.error || 'Gagal memverifikasi Page ID ke Meta', 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setAddingManualPage(false);
  }

  async function saveFbSettings() {
    setSavingFb(true);
    try {
      const activeIds = selectedPageIds.filter(Boolean);
      const body = {
        fb_page_id: activeIds.length > 0 ? activeIds[0] : '',
        fb_page_ids: activeIds.join(','),
        fb_server_url: fbServerUrl.trim()
      };
      if (fbPageToken) body.fb_page_token = fbPageToken;

      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) {
        // Sync selected pages to publishing_accounts
        if (discoveredPages.length > 0) {
          const selectedPagesToSave = discoveredPages.filter(p => selectedPageIds.includes(p.id));
          await fetch('/api/v2/publishing/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: fbPageToken || undefined,
              pages: selectedPagesToSave
            })
          }).catch(err => console.warn('[Publishing Accounts Batch Save Warning]', err));
        }

        showToast('Konfigurasi Meta & Halaman Publikasi berhasil disimpan!');
        setFbPageToken('');
        setEditingFb(false);
        fetchSettings();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSavingFb(false);
  }

  async function testFbSettings() {
    setTestingFb(true);
    setFbTestResult(null);
    try {
      const activeIds = selectedPageIds.filter(Boolean);
      const body = {
        fb_page_id: activeIds.length > 0 ? activeIds[0] : '',
        fb_page_ids: activeIds.join(',')
      };
      if (fbPageToken) body.fb_page_token = fbPageToken;

      const res = await fetch('/api/settings/test-facebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) {
        setFbTestResult({ type: 'success', message: data.message || 'Koneksi ke Facebook Page Berhasil!' });
        showToast('🟢 Koneksi Facebook Berhasil!', 'success');
      } else {
        setFbTestResult({ type: 'error', message: data.error || 'Gagal terhubung ke Facebook Page' });
        showToast('🔴 Gagal Koneksi Facebook', 'error');
      }
    } catch (e) {
      setFbTestResult({ type: 'error', message: e.message });
      showToast('🔴 Error testing Facebook', 'error');
    }
    setTestingFb(false);
  }

  async function saveScraperSettings() {
    setSavingScraperConfig(true);
    try {
      const body = {
        scraper_use_cdp: 1,
        scraper_chrome_profile: scraperChromeProfile.trim(),
        ytdlp_cookies_from_browser: ytdlpCookiesFromBrowser
      };
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      showToast(data.success ? 'Marketplace scraper settings saved!' : data.error, data.success ? 'success' : 'error');
      fetchSettings();
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSavingScraperConfig(false);
  }

  async function testCdpConnection() {
    setTestingCdp(true);
    try {
      const res = await fetch('/api/scraper/session/test-cdp', { method: 'POST' });
      const data = await res.json();
      showToast(data.success ? '🔌 Google Chrome CDP Connected!' : `🔴 Gagal: ${data.error}`, data.success ? 'success' : 'error');
    } catch (e) {
      showToast(`🔴 Error testing CDP: ${e.message}`, 'error');
    }
    setTestingCdp(false);
  }

  async function saveMinimaxSettings() {
    if (!minimaxApiKey.trim()) return;
    setSavingMinimax(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ minimax_api_key: minimaxApiKey }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('MiniMax API Key berhasil disimpan');
        setMinimaxApiKey('');
        setEditingMinimax(false);
        fetchSettings();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSavingMinimax(false);
  }

  async function saveElevenlabsSettings() {
    if (!elevenlabsApiKey.trim()) return;
    setSavingElevenlabs(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elevenlabs_api_key: elevenlabsApiKey }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('ElevenLabs API Key berhasil disimpan untuk tenant ini');
        setElevenlabsApiKey('');
        setEditingElevenlabs(false);
        fetchSettings();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSavingElevenlabs(false);
  }

  async function testElevenlabsConnection() {
    setTestingElevenlabs(true);
    setElevenlabsTestResult(null);
    try {
      const res = await fetch('/api/settings/test-elevenlabs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: elevenlabsApiKey.trim() || undefined,
          use_stored: !elevenlabsApiKey.trim()
        })
      });
      const data = await res.json();
      if (data.success) {
        setElevenlabsTestResult(data);
        showToast('Koneksi ElevenLabs berhasil!');
      } else {
        showToast(data.error || 'Gagal menguji ElevenLabs API', 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setTestingElevenlabs(false);
  }

  async function saveGeminiSettings() {
    setSavingGeminiConfig(true);
    try {
      const activePrimaryModel = geminiModelPrimary === 'custom' ? geminiCustomModel.trim() : geminiModelPrimary;
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gemini_api_tier: geminiApiTier,
          gemini_context_caching: geminiContextCaching,
          gemini_smart_routing: geminiSmartRouting,
          gemini_model_primary: activePrimaryModel,
          gemini_model_fallback: geminiModelFallback,
          gemini_model_light: geminiModelLight,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Pengaturan Model, Tier & Caching Gemini berhasil disimpan');
        fetchSettings();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSavingGeminiConfig(false);
  }

  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const keyToTest = editing ? apiKey : maskedKey;
      const activeModel = geminiModelPrimary === 'custom' ? geminiCustomModel.trim() : geminiModelPrimary;
      const res = await fetch('/api/settings/test-gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: keyToTest, model: activeModel }),
      });
      const data = await res.json();
      setTestResult(data);
    } catch (e) {
      setTestResult({ success: false, message: e.message });
    }
    setTesting(false);
  }

  async function saveGoogleCredentials() {
    if (!googleClientId.trim() || !googleClientSecret.trim()) return;
    setSavingGoogle(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          google_client_id: googleClientId.trim(),
          google_client_secret: googleClientSecret.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Google credentials berhasil disimpan');
        fetchGoogleStatus();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSavingGoogle(false);
  }

  async function disconnectGoogle() {
    if (!confirm('Disconnect Google Account?')) return;
    await fetch('/api/google/status', { method: 'DELETE' });
    showToast('Google account disconnected');
    fetchGoogleStatus();
  }

  async function fetchPool() {
    try {
      const res = await fetch('/api/keys');
      const data = await res.json();
      if (data.success) {
        setPoolKeys(data.data.keys);
        setPoolSummary(data.data.pool);
      }
    } catch (e) {
      console.error('Pool fetch error:', e);
    }
  }

  async function addPoolKey() {
    if (!newKeyName.trim() || !newKeyValue.trim()) return;
    setAddingKey(true);
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key_name: newKeyName, api_key: newKeyValue, daily_limit: newKeyLimit }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('API Key successfully added to pool');
        setNewKeyName('');
        setNewKeyValue('');
        setNewKeyLimit(20);
        fetchPool();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setAddingKey(false);
  }

  async function addPoolKeysBulk() {
    if (!bulkKeysText.trim()) return;

    const lines = bulkKeysText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) return;

    setAddingKey(true);
    try {
      const formattedKeys = lines.map((line, idx) => {
        let name = '';
        let key = line;

        if (line.includes(':')) {
          const parts = line.split(':');
          name = parts[0].trim();
          key = parts.slice(1).join(':').trim();
        } else if (line.includes(',')) {
          const parts = line.split(',');
          name = parts[0].trim();
          key = parts.slice(1).join(',').trim();
        }

        if (!name) {
          const num = String(idx + 1).padStart(2, '0');
          name = `${bulkAliasPrefix || 'AISKey'}_${num}`;
        }

        return {
          key_name: name,
          api_key: key,
          daily_limit: Number(bulkDefaultLimit) || 20,
          tier: 'FREE'
        };
      });

      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bulk_keys: formattedKeys, validate_live: validateLive }),
      });

      const data = await res.json();
      if (data.success) {
        const s = data.summary || {};
        showToast(`${s.added || 0} ditambahkan · ${s.duplicates || 0} duplikat · ${s.rejected || 0} ditolak · ${s.failed || 0} gagal`);
        setBulkKeysText('');
        await fetchPool();
      } else {
        const s = data.summary || {};
        showToast(data.error || `${s.failed || 0} key gagal disimpan. Tidak ada key baru yang masuk.`, 'error');
        await fetchPool();
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setAddingKey(false);
  }

  async function healthCheckAllPoolKeys() {
    setTestingHealth(true);
    showToast('⏳ Memulai pengujian keaktifan seluruh API Key di pool...');
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'health-check-all' }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message);
        fetchPool();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setTestingHealth(false);
  }

  async function cleanDeadPoolKeys() {
    if (!confirm('Hapus semua API Key yang mati/invalid dari pool?')) return;
    setCleaningDead(true);
    try {
      const res = await fetch('/api/keys?action=clean-dead', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast(data.message);
        fetchPool();
      } else {
        showToast(data.error, 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
    setCleaningDead(false);
  }

  async function togglePoolKey(id, currentActive) {
    try {
      const res = await fetch('/api/keys', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_active: currentActive ? 0 : 1 }),
      });
      const data = await res.json();
      if (data.success) {
        fetchPool();
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  async function removePoolKey(id) {
    if (!confirm('Remove this API Key from pool?')) return;
    try {
      const res = await fetch(`/api/keys?id=${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('API Key removed from pool');
        fetchPool();
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  async function uploadFile(file) {
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/kb', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();

    if (data.success) {
      showToast(`Knowledge Base ${file.name} uploaded!`);
      fetchKBs();
    } else {
      showToast(data.error, 'error');
    }
    setUploading(false);
  }

  async function deleteKB(id, name) {
    if (!confirm(`Hapus KB "${name}"?`)) return;
    const res = await fetch(`/api/kb?id=${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast(`KB ${name} dihapus`);
      fetchKBs();
    }
  }

  async function seedKBs() {
    setSeeding(true);
    const res = await fetch('/api/kb/seed', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast(data.message);
      fetchKBs();
    } else {
      showToast(data.error, 'error');
    }
    setSeeding(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
    const files = Array.from(e.dataTransfer.files);
    files.forEach(uploadFile);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // Collapsible Card Renderer Component
  function renderCollapsibleCard(key, category, title, icon, content) {
    if (activeTab !== 'all' && activeTab !== category) {
      return null;
    }
    const isCollapsed = !!collapsedCards[key];

    return (
      <div key={key} className="card" style={{ marginBottom: '20px', transition: 'all 0.2s ease' }}>
        <div
          className="card-title"
          onClick={() => toggleCardCollapse(key)}
          style={{
            justifyContent: 'space-between',
            cursor: 'pointer',
            userSelect: 'none',
            borderBottom: isCollapsed ? 'none' : '1px solid var(--border)',
            paddingBottom: isCollapsed ? '0' : '12px',
            marginBottom: isCollapsed ? '0' : '16px',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="icon">{icon}</span>
            <span style={{ fontWeight: 600 }}>{title}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              style={{ fontSize: '0.72rem', padding: '3px 10px', borderRadius: '4px' }}
            >
              {isCollapsed ? '🔽 Buka' : '🔼 Lipat'}
            </button>
          </div>
        </div>

        {!isCollapsed && content}
      </div>
    );
  }

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content page-content-responsive">
        <div className="page-container">
          <div className="page-header" style={{ marginBottom: '20px' }}>
            <h2>⚙ Settings</h2>
            <p>Pusat Konfigurasi Engine AI, Storage, & Integrasi CF Studio</p>
          </div>

          {/* Toast Notification */}
          {toast && (
            <div
              className={`toast toast-${toast.type}`}
              style={{
                position: 'fixed',
                bottom: '28px',
                right: '28px',
                maxWidth: '420px',
                width: 'calc(100vw - 56px)',
                zIndex: 9999,
                background: toast.type === 'error' ? 'rgba(225, 29, 72, 0.96)' : 'rgba(16, 185, 129, 0.95)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                borderRadius: '12px',
                padding: '14px 18px',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
                color: 'var(--text-primary)',
                animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <span style={{ fontSize: '1.2rem', lineHeight: 1 }}>{toast.type === 'error' ? '🔴' : '✅'}</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', letterSpacing: '0.01em' }}>
                      {toast.type === 'error' ? 'Error / Peringatan' : 'Berhasil'}
                    </div>
                    <div style={{ fontSize: '0.8rem', lineHeight: 1.4, marginTop: '2px', opacity: 0.95, wordBreak: 'break-word', userSelect: 'text' }}>
                      {toast.msg}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setToast(null)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(255, 255, 255, 0.8)',
                    cursor: 'pointer',
                    fontSize: '1rem',
                    lineHeight: 1,
                    padding: '2px 4px'
                  }}
                >
                  ✕
                </button>
              </div>

              {toast.type === 'error' && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '6px', borderTop: '1px solid rgba(255, 255, 255, 0.2)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator?.clipboard) {
                        navigator.clipboard.writeText(toast.msg);
                      }
                      showToast('📋 Pesan error berhasil disalin ke clipboard!', 'success');
                    }}
                    style={{
                      background: 'rgba(255, 255, 255, 0.2)',
                      border: 'none',
                      borderRadius: '4px',
                      color: 'var(--text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '4px 10px',
                      cursor: 'pointer'
                    }}
                  >
                    📋 Copy Error Message
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Dedicated Tenant Credentials Banner */}
          <div style={{
            background: 'var(--surface-raised, var(--bg-card))',
            border: '1px solid var(--border-subtle, var(--border))',
            borderLeft: '4px solid var(--action-primary, #6366f1)',
            borderRadius: 'var(--radius-sm)',
            padding: '14px 18px',
            marginBottom: '20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'var(--status-info-soft, rgba(99,102,241,0.1))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem'
              }}>
                🏢
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Dedicated Workspace Settings
                  </span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    background: 'var(--action-primary, #6366f1)',
                    color: 'var(--on-action-primary, #ffffff)'
                  }}>
                    {currentTenantId}
                  </span>
                </div>
                <p style={{ margin: '3px 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  🔒 Seluruh API Key & Kredensial di bawah ini diisolasi penuh per tenant tanpa pembagian kuota antar akun.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: 'var(--status-success, #10b981)', fontWeight: 600 }}>
              <span>🛡️ Zero-Leakage Active</span>
            </div>
          </div>

          {/* Category Tabs & Card Toggle Bar */}
          <div style={{
            display: 'flex',
            justify: 'space-between',
            alignItems: 'center',
            marginBottom: '24px',
            flexWrap: 'wrap',
            gap: '12px',
            background: 'var(--bg-card)',
            padding: '14px 18px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)'
          }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: '🌐 Semua Pengaturan' },
                { id: 'ai', label: '🤖 Engine & AI Services' },
                { id: 'experiments', label: '🧪 Fitur Eksperimen' },
                { id: 'storage', label: '☁️ Storage & Cloud' },
                { id: 'automation', label: '⚙️ Otomasi & Integrasi' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`btn btn-sm ${activeTab === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: '0.78rem', padding: '6px 14px' }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab !== 'experiments' && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={expandAllCards}
                  className="btn btn-sm btn-secondary"
                  style={{ fontSize: '0.75rem', padding: '5px 10px' }}
                >
                  📂 Buka Semua
                </button>
                <button
                  type="button"
                  onClick={collapseAllCards}
                  className="btn btn-sm btn-secondary"
                  style={{ fontSize: '0.75rem', padding: '5px 10px' }}
                >
                  📁 Lipat Semua
                </button>
              </div>
            )}
          </div>

          {activeTab === 'experiments' && (
            <ExperimentSettingsPanel onToast={showToast} onQuotaRefresh={fetchPool} />
          )}

          {/* 1. CARD: Gemini API Configuration */}
          {renderCollapsibleCard('gemini_config', 'ai', 'Gemini API Configuration', '🔑', (
            <div>
              <div className="form-group">
                <label className="form-label">API Key Utama (Fallback)</label>
                {hasKey && !editing ? (
                  <div>
                    <div className="api-key-group">
                      <div className="form-input" style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', cursor: 'default' }}>
                        {maskedKey}
                      </div>
                      <button className="btn btn-secondary" onClick={() => { setEditing(true); setApiKey(''); setTestResult(null); }}>✏️ Ganti</button>
                      <button className="btn btn-primary" onClick={testConnection} disabled={testing}>
                        {testing ? '⏳' : '🔌'} Test
                      </button>
                    </div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--success)', marginTop: '6px' }}>✓ API Key aktif tersimpan</p>
                  </div>
                ) : (
                  <div>
                    <div className="api-key-group">
                      <input
                        type="password"
                        className="form-input"
                        placeholder="Masukkan Gemini API Key dari Google AI Studio"
                        value={apiKey}
                        onChange={e => setApiKey(e.target.value)}
                        autoFocus
                      />
                      <button className="btn btn-primary" onClick={saveApiKey} disabled={!apiKey.trim()}>💾 Save</button>
                      {hasKey && <button className="btn btn-secondary" onClick={() => { setEditing(false); setApiKey(''); setTestResult(null); }}>Batal</button>}
                      <button className="btn btn-secondary" onClick={testConnection} disabled={testing || !apiKey.trim()}>
                        {testing ? '⏳' : '🔌'} Test
                      </button>
                    </div>
                    {hasKey && <p style={{ fontSize: '0.75rem', color: 'var(--warning)', marginTop: '6px' }}>⚠ Masukkan key baru untuk mengganti yang lama</p>}
                  </div>
                )}

                {testResult && (
                  <p style={{ fontSize: '0.8rem', marginTop: '8px', color: testResult.success ? 'var(--success)' : 'var(--danger)' }}>
                    {testResult.success ? '✓ ' : '✗ '}{testResult.message}
                  </p>
                )}
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '20px', paddingTop: '20px' }}>
                <h4 style={{ margin: '0 0 12px 0', fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)' }}>🤖 Konfigurasi Model AI & Mode Operasional (Dual-Tier)</h4>

                {/* 1. TIER SELECTOR */}
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label className="form-label">Mode Operasional API</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '6px' }}>
                    <div
                      onClick={() => {
                        setGeminiApiTier('paid');
                        setGeminiContextCaching('on');
                      }}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        background: geminiApiTier === 'paid' ? 'var(--surface-raised)' : 'var(--input-bg)',
                        border: `1px solid ${geminiApiTier === 'paid' ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                        boxShadow: geminiApiTier === 'paid' ? 'var(--shadow-card)' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>💳 Paid Tier (Dedicated)</span>
                        <span style={{ fontSize: '10px', background: 'var(--status-success-soft)', color: 'var(--status-success)', border: '1px solid var(--status-success)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          Rekomendasi
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        API Key berbayar milik tenant, Context Caching aktif (Diskon 75%), dan rantai cadangan lintas model aktif.
                      </div>
                    </div>

                    <div
                      onClick={() => {
                        setGeminiApiTier('free');
                        setGeminiContextCaching('off');
                      }}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        background: geminiApiTier === 'free' ? 'var(--surface-raised)' : 'var(--input-bg)',
                        border: `1px solid ${geminiApiTier === 'free' ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                        boxShadow: geminiApiTier === 'free' ? 'var(--shadow-card)' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>🔄 Free Tier (Rotasi Pool)</span>
                        <span style={{ fontSize: '10px', background: 'var(--status-info-soft)', color: 'var(--status-info)', border: '1px solid var(--status-info)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          Standard
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Rotasi multi-key gratis dengan pencatatan kuota per model aktual yang dipanggil, tanpa Context Caching.
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. PRIMARY, FALLBACK & LIGHT MODEL SELECTION */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px', marginBottom: '16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label className="form-label" style={{ margin: 0 }}>Pilihan Model AI Utama (Starting Primary)</label>
                        <span style={{ fontSize: '10px', background: geminiApiTier === 'paid' ? 'var(--status-neutral-soft)' : 'var(--status-success-soft)', color: geminiApiTier === 'paid' ? 'var(--status-neutral)' : 'var(--status-success)', border: `1px solid ${geminiApiTier === 'paid' ? 'var(--status-neutral)' : 'var(--status-success)'}`, padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          {geminiApiTier === 'paid' ? '💳 Paid Tier Catalog' : '✓ Free Tier Pool'}
                        </span>
                      </div>
                      <select
                        className="form-input"
                        value={geminiModelPrimary}
                        onChange={e => setGeminiModelPrimary(e.target.value)}
                        style={{ background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                      >
                        <option value="gemini-3.6-flash">gemini-3.6-flash (Utama Seimbang — Rekomendasi)</option>
                        <option value="gemini-3.8-flash">gemini-3.8-flash (Generasi Terbaru)</option>
                        <option value="gemini-3.7-flash">gemini-3.7-flash (Hybrid Reasoning / Thinking)</option>
                        <option value="gemini-3.5-flash">gemini-3.5-flash (Generasi Stabil)</option>
                        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Hemat &amp; Cepat)</option>
                        <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Next-Gen Ultra Cepat)</option>
                        <option value="gemini-2.5-flash">gemini-2.5-flash (Strict JSON &amp; Stabil)</option>
                        <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Ringan &amp; Stabil)</option>
                        <option value="gemini-flash-latest">gemini-flash-latest (Auto Latest Endpoint)</option>
                        <option value="custom">✏️ Custom Model ID...</option>
                      </select>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Dipakai untuk semua tugas kreatif (storyboard, naskah, OPC, RE, Multiplier, Recipe, Threads, YouTube Studio, Builder).
                      </p>
                    </div>

                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label className="form-label" style={{ margin: 0 }}>Model Cadangan Utama</label>
                        <span style={{ fontSize: '10px', background: 'var(--status-info-soft)', color: 'var(--status-info)', border: '1px solid var(--status-info)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          Auto Fallback
                        </span>
                      </div>
                      <select
                        className="form-input"
                        value={geminiModelFallback}
                        onChange={e => setGeminiModelFallback(e.target.value)}
                        style={{ background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                      >
                        <option value="gemini-3.6-flash">gemini-3.6-flash (Cadangan Stabil — Rekomendasi)</option>
                        <option value="gemini-3.5-flash">gemini-3.5-flash (Safety Net)</option>
                        <option value="gemini-3.7-flash">gemini-3.7-flash (Hybrid Reasoning)</option>
                        <option value="gemini-3.8-flash">gemini-3.8-flash (Generasi Terbaru)</option>
                        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Hemat &amp; Cepat)</option>
                        <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Ultra Cepat)</option>
                        <option value="gemini-2.5-flash">gemini-2.5-flash (Strict JSON)</option>
                        <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Ringan)</option>
                        <option value="gemini-flash-latest">gemini-flash-latest (Auto Latest)</option>
                      </select>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Dipakai otomatis saat model pertama sibuk (503) atau tidak tersedia sebelum melanjutkan rantai cadangan.
                      </p>
                    </div>
                  </div>

                  {/* Dropdown Model Ringan (Tugas Kecil) */}
                  <div className="form-group" style={{ background: 'color-mix(in srgb, var(--action-primary) 7%, var(--surface-subtle))', border: '1px dashed var(--action-primary)', borderRadius: '10px', padding: '12px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label className="form-label" style={{ margin: 0 }}>Model ringan (tugas kecil)</label>
                      <span style={{ fontSize: '10px', background: 'var(--status-neutral-soft)', color: 'var(--status-neutral)', border: '1px solid var(--status-neutral)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                        Smart Routing
                      </span>
                    </div>
                    <select
                      className="form-input"
                      value={geminiModelLight}
                      onChange={e => setGeminiModelLight(e.target.value)}
                      style={{ background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                    >
                      <option value="">Sama dengan model utama</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Hemat &amp; Cepat)</option>
                      <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Ultra Cepat)</option>
                      <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Ringan &amp; Stabil)</option>
                      <option value="gemini-2.5-flash">gemini-2.5-flash (Strict JSON &amp; Stabil)</option>
                      <option value="gemini-3.6-flash">gemini-3.6-flash (Workhorse Seimbang)</option>
                      <option value="gemini-flash-latest">gemini-flash-latest (Auto Latest)</option>
                    </select>
                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', marginBottom: 0 }}>
                      Dipakai oleh scraper produk, enrichment produk, OCR, compliance audit, deconstruct, dan ekstraksi brand profile saat Smart Routing aktif. Jika dikosongkan, mengikuti Model AI Utama.
                    </p>
                  </div>

                  {geminiModelPrimary === 'custom' && (
                    <div className="form-group">
                      <label className="form-label">Custom Gemini Model ID</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Masukkan model ID (contoh: gemini-3.8-flash-preview-092026)"
                        value={geminiCustomModel}
                        onChange={e => setGeminiCustomModel(e.target.value)}
                        style={{ background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                      />
                    </div>
                  )}

                  {/* Redirect callout to dedicated Fitur Eksperimen tab (single source of truth) */}
                  <div
                    style={{
                      background: 'var(--surface-raised)',
                      border: '1px solid var(--border-subtle)',
                      borderLeft: '4px solid var(--action-primary)',
                      borderRadius: '10px',
                      padding: '14px 16px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px'
                    }}
                  >
                    <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                        🧪 Pemeriksa Gambar Otomatis, Rem Kuota &amp; Fitur Eksperimen
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        Pengaturan Sutradara Adegan, Mesin Metafora, Model &amp; Mode Pemeriksa Gambar, serta Rem Kuota Harian sekarang dipusatkan di tab khusus agar lebih mudah dibaca per akun.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setActiveTab('experiments')}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      Atur di 🧪 Fitur Eksperimen →
                    </button>
                  </div>

                  {/* 3. SMART ROUTING PANEL */}
                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '14px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>🎯 Smart Routing per Jenis Tugas</span>
                        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                          Aktif: tugas kecil memakai Model ringan. Mati: semua memakai Model utama.
                        </p>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', cursor: 'pointer', color: 'var(--action-primary)', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={geminiSmartRouting === 'on'}
                          onChange={e => setGeminiSmartRouting(e.target.checked ? 'on' : 'off')}
                        />
                        {geminiSmartRouting === 'on' ? 'Smart Routing: Aktif' : 'Smart Routing: Mati'}
                      </label>
                    </div>

                    {(() => {
                      const activePrimaryDisplay = geminiModelPrimary === 'custom' ? (geminiCustomModel.trim() || 'custom-model') : geminiModelPrimary;
                      const activeLightDisplay = (geminiSmartRouting === 'on' && geminiModelLight) ? geminiModelLight : activePrimaryDisplay;
                      const lightSourceNote = geminiSmartRouting !== 'on'
                        ? 'Smart Routing mati → ikut Model Utama'
                        : (geminiModelLight ? 'Dari dropdown Model ringan' : 'Kosong → ikut Model Utama');
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.76rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'color-mix(in srgb, var(--action-primary) 8%, var(--surface-raised))', borderRadius: '6px', border: '1px solid var(--action-primary)' }}>
                            <div>
                              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>🎬 Tugas Kreatif (Peran Utama)</span>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Storyboard, Naskah VO, OPC, RE, Multiplier, Recipe, Threads, YouTube Studio, Builder</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--action-primary)' }}>{activePrimaryDisplay}</span>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Mengikuti Model AI Utama</div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'var(--surface-raised)', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                            <div>
                              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>⚡ Tugas Kecil (Peran Ringan)</span>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Scraper, Enrichment Produk, OCR, Compliance Audit, Deconstruct, Ekstraksi Brand</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--status-success)' }}>{activeLightDisplay}</span>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{lightSourceNote}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* 4. EXPANDED WATERFALL SEQUENTIAL VISUALIZER */}
                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>🌊 Rantai Eksekusi Berjenjang (Waterfall Fallback)</span>
                      <span style={{ fontSize: '10px', background: 'var(--status-success-soft)', color: 'var(--status-success)', border: '1px solid var(--status-success)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                        🛡️ Auto-Fallback Aktif
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {(() => {
                        const paidCascade = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.7-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash', 'gemini-flash-latest'];
                        const freeCascade = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.7-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-flash-latest'];
                        const standardList = geminiApiTier === 'paid' ? paidCascade : freeCascade;
                        const activePrimary = geminiModelPrimary === 'custom' ? (geminiCustomModel.trim() || 'custom-model') : geminiModelPrimary;
                        const activeFallback = geminiModelFallback && geminiModelFallback.trim() ? geminiModelFallback.trim() : null;

                        const chain = [activePrimary];
                        if (activeFallback && !chain.includes(activeFallback)) {
                          chain.push(activeFallback);
                        }
                        for (const m of standardList) {
                          if (!chain.includes(m)) {
                            chain.push(m);
                          }
                        }
                        return chain.map((modelName, idx, arr) => (
                          <div key={modelName}>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '6px 10px',
                              background: idx === 0 ? 'color-mix(in srgb, var(--action-primary) 10%, var(--surface-raised))' : 'var(--surface-raised)',
                              border: `1px solid ${idx === 0 ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                              borderRadius: '6px',
                              fontSize: '0.78rem'
                            }}>
                              <span style={{ width: '18px', height: '18px', borderRadius: '50%', background: idx === 0 ? 'var(--action-primary)' : 'var(--surface-interactive)', color: idx === 0 ? 'var(--on-action-primary)' : 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 800 }}>{idx + 1}</span>
                              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: idx === 0 ? 700 : 500 }}>{modelName}</span>
                              <span style={{ marginLeft: 'auto', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                {idx === 0 ? '⭐ Model Utama (Trial 1 + Quick Retry)' : (idx === arr.length - 1 ? '🛡️ Safety Net Terakhir' : `⬇️ Fallback Step ${idx}`)}
                              </span>
                            </div>
                            {idx < arr.length - 1 && (
                              <div style={{ textAlign: 'center', fontSize: '10px', color: 'var(--text-muted)', margin: '2px 0' }}>
                                ⬇️ Jika 503 (High Demand) / 404 (Unavailable)
                              </div>
                            )}
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </div>

                {/* 5. STATUS CONTEXT CACHING */}
                <div className="form-group" style={{ marginBottom: '20px', marginTop: '16px' }}>
                  <label className="form-label">Status Google Context Caching (Master KB ~81k Token)</label>
                  {geminiApiTier === 'paid' ? (
                    <div style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
                        <input type="radio" name="geminiContextCaching" value="on" checked={geminiContextCaching === 'on'} onChange={() => setGeminiContextCaching('on')} />
                        <span style={{ color: 'var(--status-success)', fontWeight: 600 }}>Aktif (Diskon Biaya ~75% & Latensi Cepat)</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
                        <input type="radio" name="geminiContextCaching" value="off" checked={geminiContextCaching === 'off'} onChange={() => setGeminiContextCaching('off')} />
                        Nonaktif
                      </label>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'not-allowed', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        <input type="radio" name="geminiContextCaching" value="on" checked={false} disabled />
                        Aktif (Hanya untuk Paid Tier)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'default', fontSize: '0.85rem' }}>
                        <input type="radio" name="geminiContextCaching" value="off" checked={true} readOnly />
                        Nonaktif (Otomatis Off pada Free Tier)
                      </label>
                    </div>
                  )}
                </div>

                <button className="btn btn-primary" onClick={saveGeminiSettings} disabled={savingGeminiConfig}>
                  {savingGeminiConfig ? '⏳ Menyimpan...' : '💾 Simpan Konfigurasi Gemini AI'}
                </button>
              </div>
            </div>
          ))}

          {/* 2. CARD: Gemini API Pool Manager */}
          {renderCollapsibleCard('pool_manager', 'ai', 'Gemini API Pool Manager', '🏊', (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  📊 Total pool load: {poolSummary.total_used || 0} / {poolSummary.total_capacity || 0} queries today
                </span>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    className="btn btn-sm btn-secondary"
                    onClick={healthCheckAllPoolKeys}
                    disabled={testingHealth}
                    style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                  >
                    {testingHealth ? '⏳ Testing Keys...' : '🔍 Audit & Test All Keys'}
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={cleanDeadPoolKeys}
                    disabled={cleaningDead}
                    style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                  >
                    {cleaningDead ? '⏳ Cleaning...' : '🗑️ Clean Dead Keys'}
                  </button>
                </div>
              </div>

              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '20px', lineHeight: 1.6 }}>
                Stack multiple Free tier API Keys to maximize limits. Engine intelligently round-robins queries & auto failovers 429 errors.
              </p>

              {poolSummary.total_capacity > 0 && (
                <div style={{ marginBottom: '24px', background: 'var(--overlay-subtle)', padding: '16px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.75rem', fontWeight: 600 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Daily Key-Pool Quota Utilization</span>
                    <span style={{ color: poolSummary.remaining > 0 ? 'var(--status-success)' : 'var(--status-warning)' }}>
                      {poolSummary.remaining || 0} calls left
                    </span>
                  </div>
                  <div style={{ height: '10px', borderRadius: '5px', background: 'var(--surface-interactive)', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', borderRadius: '5px',
                      width: `${Math.min(100, ((poolSummary.total_used || 0) / poolSummary.total_capacity) * 100)}%`,
                      background: poolSummary.remaining > 0
                        ? 'linear-gradient(90deg, var(--status-success), #00cec9)'
                        : 'linear-gradient(90deg, var(--status-warning), var(--status-danger))',
                      transition: 'width 0.5s ease',
                    }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', fontSize: '0.72rem', color: 'var(--text-muted)', flexWrap: 'wrap', gap: '6px' }}>
                    <span>🔑 {poolSummary.active_keys || 0} active keys ({poolSummary.model_name || 'gemini-3.6-flash'}) · Hari kuota PT: {poolSummary.quota_date_pt || '-'} (Reset: {poolSummary.reset_wib || '15:00 WIB'})</span>
                    <span>Total Pool capacity: {poolSummary.total_capacity || 0} queries/day (termasuk retry)</span>
                  </div>
                  {poolSummary.by_model && Object.keys(poolSummary.by_model).length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                      {Object.values(poolSummary.by_model).map((mStat) => {
                        const isLow = mStat.total_capacity > 0 && (mStat.remaining / mStat.total_capacity) < 0.15;
                        return (
                          <div
                            key={mStat.model_name}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '6px',
                              fontSize: '0.7rem',
                              fontFamily: 'var(--font-mono)',
                              background: isLow ? 'var(--status-danger-soft)' : 'var(--surface-raised)',
                              color: isLow ? 'var(--status-danger)' : 'var(--text-secondary)',
                              border: '1px solid var(--border-subtle)'
                            }}
                          >
                            {mStat.model_name}: {mStat.total_used}/{mStat.total_capacity} ({Math.round((mStat.remaining_ratio ?? 1) * 100)}% left){isLow ? ' ⚠️ Brake <15%' : ''}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Key List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {poolKeys.length > 0 ? poolKeys.map(k => (
                  <div key={k.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 18px', borderRadius: 'var(--radius-sm)',
                    background: k.is_active ? 'var(--bg-glass)' : 'var(--surface-interactive)',
                    border: '1px solid var(--border)',
                    opacity: k.is_active ? 1 : 0.45,
                    transition: 'all 0.2s ease',
                  }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>{k.key_name}</span>
                        <span style={{
                          fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px',
                          background: 'var(--border-subtle)', color: 'var(--text-muted)'
                        }}>{k.tier}</span>

                        {k.status === 'INVALID' || k.is_active === 0 ? (
                          <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(225,112,85,0.2)', color: 'var(--status-warning)', fontWeight: 600 }}>
                            🔴 DEAD / INVALID
                          </span>
                        ) : (k.used_today || 0) >= k.daily_limit ? (
                          <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(253,203,110,0.2)', color: '#ffeaa7', fontWeight: 600 }}>
                            ⏸️ COOLDOWN
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(0,184,148,0.2)', color: 'var(--status-success)', fontWeight: 600 }}>
                            🟢 LIVE
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {k.api_key} · Daily Cap: {k.daily_limit} calls
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span style={{
                          fontSize: '0.75rem', padding: '2px 8px', borderRadius: '12px',
                          background: (k.used_today || 0) >= k.daily_limit ? 'rgba(225,112,85,0.15)' : 'rgba(0,184,148,0.15)',
                          color: (k.used_today || 0) >= k.daily_limit ? 'var(--status-warning)' : 'var(--status-success)',
                          fontWeight: 600
                        }}>
                          {k.used_today || 0} / {k.daily_limit} used
                        </span>
                      </div>

                      <button
                        className="btn btn-sm"
                        onClick={() => togglePoolKey(k.id, k.is_active)}
                        style={{
                          fontSize: '0.75rem',
                          padding: '4px 12px',
                          fontWeight: 600,
                          background: k.is_active ? 'rgba(253, 203, 110, 0.18)' : 'rgba(0, 184, 148, 0.22)',
                          color: k.is_active ? '#ffeaa7' : 'var(--status-success)',
                          border: `1px solid ${k.is_active ? 'rgba(253, 203, 110, 0.4)' : 'rgba(0, 184, 148, 0.4)'}`,
                          cursor: 'pointer',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {k.is_active ? '⏸ Pause' : '▶ Enable'}
                      </button>

                      <button className="btn btn-sm btn-danger" onClick={() => removePoolKey(k.id)}
                        style={{ fontSize: '0.75rem', padding: '4px 10px' }}>✕ Delete</button>
                    </div>
                  </div>
                )) : (
                  <div className="empty-state" style={{ padding: '30px' }}>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>No API Keys in pool. Add keys below to start automation.</p>
                  </div>
                )}
              </div>

              {/* Add Key Form */}
              <div style={{
                marginTop: '20px', padding: '16px', background: 'var(--surface-interactive)',
                borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                  <h5 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    + Tambah Gemini API Key ke Pool
                  </h5>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setPoolAddMode('bulk')}
                      className={`btn btn-sm ${poolAddMode === 'bulk' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.75rem', padding: '4px 12px' }}
                    >
                      📋 Bulk Add (Paste Multi-line)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoolAddMode('single')}
                      className={`btn btn-sm ${poolAddMode === 'single' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.75rem', padding: '4px 12px' }}
                    >
                      ➕ Single Input
                    </button>
                  </div>
                </div>

                {poolAddMode === 'bulk' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Prefix Alias:</span>
                        <input
                          className="form-input"
                          placeholder="e.g. AISKey"
                          value={bulkAliasPrefix}
                          onChange={e => setBulkAliasPrefix(e.target.value)}
                          style={{ width: '110px', fontSize: '0.8rem', padding: '6px 10px' }}
                        />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Default Daily Cap:</span>
                        <input
                          className="form-input"
                          type="number"
                          placeholder="20"
                          min="1"
                          max="1500"
                          value={bulkDefaultLimit}
                          onChange={e => setBulkDefaultLimit(Number(e.target.value))}
                          style={{ width: '80px', fontSize: '0.8rem', padding: '6px 10px', textAlign: 'center' }}
                        />
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={validateLive}
                          onChange={e => setValidateLive(e.target.checked)}
                        />
                        🔍 Ping Test sebelum simpan (Filter key mati/invalid)
                      </label>

                      {(() => {
                        const linesCount = bulkKeysText.split('\n').map(l => l.trim()).filter(l => l.length > 0).length;
                        return (
                          <span style={{ fontSize: '0.75rem', color: linesCount > 0 ? 'var(--status-success)' : 'var(--text-muted)', fontWeight: 600 }}>
                            🔑 Terdeteksi {linesCount} API Key {linesCount > 0 ? `(${bulkAliasPrefix}_01 s/d ${bulkAliasPrefix}_${String(linesCount).padStart(2, '0')})` : ''}
                          </span>
                        );
                      })()}
                    </div>

                    <textarea
                      className="form-input"
                      rows="6"
                      placeholder="Tempelkan daftar Gemini API Keys di sini (1 baris per API Key)&#10;Contoh:&#10;API_KEY_SAMPLE_A123456789...&#10;API_KEY_SAMPLE_B987654321...&#10;&#10;Atau format custom:&#10;Akun_Kerja_1 : API_KEY_SAMPLE_A123456789..."
                      value={bulkKeysText}
                      onChange={e => setBulkKeysText(e.target.value)}
                      style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', lineHeight: '1.5' }}
                    />

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        className="btn btn-primary"
                        onClick={addPoolKeysBulk}
                        disabled={addingKey || !bulkKeysText.trim()}
                        style={{ fontSize: '0.82rem', padding: '8px 20px' }}
                      >
                        {addingKey ? '⏳ Importing Keys...' : '⚡ Bulk Import API Keys'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <input className="form-input" placeholder="Alias Name (e.g. WorkKey1)"
                      value={newKeyName} onChange={e => setNewKeyName(e.target.value)}
                      style={{ flex: '1 1 150px', fontSize: '0.82rem', padding: '8px 12px' }} />

                    <input className="form-input" type="password" placeholder="Gemini API Key"
                      value={newKeyValue} onChange={e => setNewKeyValue(e.target.value)}
                      style={{ flex: '2 1 250px', fontSize: '0.82rem', padding: '8px 12px' }} />

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Daily Cap:</span>
                      <input className="form-input" type="number" placeholder="Cap" min="1" max="1500"
                        value={newKeyLimit} onChange={e => setNewKeyLimit(Number(e.target.value))}
                        style={{ width: '80px', fontSize: '0.82rem', padding: '8px 12px', textAlign: 'center' }} />
                    </div>

                    <button className="btn btn-primary" onClick={addPoolKey}
                      disabled={addingKey || !newKeyName.trim() || !newKeyValue.trim()}
                      style={{ fontSize: '0.82rem', padding: '8px 16px' }}>
                      {addingKey ? '⏳ Adding...' : 'Add Key'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* 3. CARD: MiniMax AI Configuration */}
          {renderCollapsibleCard('minimax', 'ai', 'MiniMax AI Configuration', '🎙️', (
            <div>
              <div className="form-group">
                <label className="form-label">MiniMax API Key</label>
                {hasMinimaxKey && !editingMinimax ? (
                  <div>
                    <div className="api-key-group">
                      <div className="form-input" style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', cursor: 'default' }}>
                        {maskedMinimaxKey}
                      </div>
                      <button className="btn btn-secondary" onClick={() => { setEditingMinimax(true); setMinimaxApiKey(''); }}>✏️ Ganti</button>
                    </div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--success)', marginTop: '6px' }}>✓ MiniMax API Key aktif tersimpan</p>
                  </div>
                ) : (
                  <div>
                    <div className="api-key-group">
                      <input
                        type="password"
                        className="form-input"
                        placeholder="Masukkan MiniMax API Key"
                        value={minimaxApiKey}
                        onChange={e => setMinimaxApiKey(e.target.value)}
                        autoFocus={editingMinimax}
                      />
                      {hasMinimaxKey && <button className="btn btn-secondary" onClick={() => { setEditingMinimax(false); setMinimaxApiKey(''); }}>Batal</button>}
                    </div>
                    {hasMinimaxKey && <p style={{ fontSize: '0.75rem', color: 'var(--warning)', marginTop: '6px' }}>⚠ Masukkan key baru untuk mengganti yang lama</p>}
                  </div>
                )}
              </div>

              <div style={{ marginTop: '16px' }}>
                <button
                  className="btn btn-primary"
                  onClick={saveMinimaxSettings}
                  disabled={savingMinimax || !minimaxApiKey.trim()}
                >
                  {savingMinimax ? '⏳ Saving...' : '💾 Save MiniMax Config'}
                </button>
              </div>
            </div>
          ))}

          {/* 3B. CARD: ElevenLabs TTS AI Configuration */}
          {renderCollapsibleCard('elevenlabs', 'ai', 'ElevenLabs TTS AI Configuration', '🔊', (
            <div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
                Setiap tenant menginput API Key ElevenLabs masing-masing. Terisolasi ketat pada <code>tenant_settings</code> (Zero Data Leakage).
              </p>
              <div className="form-group">
                <label className="form-label">ElevenLabs API Key</label>
                {hasElevenlabsKey && !editingElevenlabs ? (
                  <div>
                    <div className="api-key-group">
                      <div className="form-input" style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', cursor: 'default' }}>
                        {maskedElevenlabsKey}
                      </div>
                      <button className="btn btn-secondary" onClick={() => { setEditingElevenlabs(true); setElevenlabsApiKey(''); }}>✏️ Ganti</button>
                    </div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--status-success)', marginTop: '6px' }}>✓ ElevenLabs API Key aktif tersimpan untuk tenant ini</p>
                  </div>
                ) : (
                  <div>
                    <div className="api-key-group">
                      <input
                        type="password"
                        className="form-input"
                        placeholder="Masukkan ElevenLabs API Key (sk_...)"
                        value={elevenlabsApiKey}
                        onChange={e => setElevenlabsApiKey(e.target.value)}
                        autoFocus={editingElevenlabs}
                      />
                      {hasElevenlabsKey && <button className="btn btn-secondary" onClick={() => { setEditingElevenlabs(false); setElevenlabsApiKey(''); }}>Batal</button>}
                    </div>
                    {hasElevenlabsKey && <p style={{ fontSize: '0.75rem', color: 'var(--status-warning)', marginTop: '6px' }}>⚠ Masukkan key baru untuk mengganti yang lama</p>}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '16px' }}>
                <button
                  className="btn btn-primary"
                  onClick={saveElevenlabsSettings}
                  disabled={savingElevenlabs || !elevenlabsApiKey.trim()}
                >
                  {savingElevenlabs ? '⏳ Saving...' : '💾 Save ElevenLabs Config'}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={testElevenlabsConnection}
                  disabled={testingElevenlabs || (!hasElevenlabsKey && !elevenlabsApiKey.trim())}
                >
                  {testingElevenlabs ? '⏳ Menguji...' : '⚡ Uji Koneksi API'}
                </button>
              </div>

              {elevenlabsTestResult && (
                <div style={{ marginTop: '14px', background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm, 8px)', padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>📊 Status Kuota ElevenLabs</span>
                    <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: 4, background: 'var(--status-info-soft)', color: 'var(--status-info)', fontWeight: 700 }}>
                      Tier: {elevenlabsTestResult.tier}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: '0.78rem' }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Karakter Terpakai: </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{elevenlabsTestResult.character_count?.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Batas Karakter: </span>
                      <strong style={{ color: 'var(--status-success)' }}>{elevenlabsTestResult.character_limit?.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* 4. CARD: Cloud Storage Configuration (Nextcloud & Google Drive Setup) */}
          {renderCollapsibleCard('cloud_storage', 'storage', 'Cloud Storage Configuration', '☁️', (
            <div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Pilih penyedia penyimpanan utama untuk menyimpan hasil video, dokumen markdown, dan aset media.
              </p>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Active Storage Provider</label>
                <div style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                    <input type="radio" name="storageProvider" value="gdrive" checked={storageProvider === 'gdrive'} onChange={() => setStorageProvider('gdrive')} />
                    Google Drive
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                    <input type="radio" name="storageProvider" value="nextcloud" checked={storageProvider === 'nextcloud'} onChange={() => setStorageProvider('nextcloud')} />
                    Nextcloud Server
                  </label>
                </div>
              </div>

              {/* Nextcloud Setup */}
              {storageProvider === 'nextcloud' && (
                <div style={{ padding: '16px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', marginBottom: '16px' }}>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: 'var(--accent-light)' }}>{'>'} Nextcloud Connection Setup</h4>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">Server URL</label>
                    <input className="form-input" placeholder="http://192.168.10.50/nextcloud" value={nextcloudUrl} onChange={e => setNextcloudUrl(e.target.value)} />
                  </div>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">Username</label>
                    <input className="form-input" placeholder="admin_makna" value={nextcloudUsername} onChange={e => setNextcloudUsername(e.target.value)} />
                  </div>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">App Password</label>
                    <input type="password" className="form-input" placeholder="********************" value={nextcloudAppPassword} onChange={e => setNextcloudAppPassword(e.target.value)} />
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>Disarankan generate dari Nextcloud Security Settings.</div>
                  </div>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">Default Target Folder Nextcloud</label>
                    <input className="form-input" placeholder="/MAKNA_Video_Generations" value={nextcloudTargetFolder} onChange={e => setNextcloudTargetFolder(e.target.value)} />
                  </div>

                  <button className="btn btn-sm btn-secondary" onClick={async () => {
                    if (!nextcloudUrl || !nextcloudUsername || !nextcloudAppPassword) {
                      showToast('URL, Username, dan Password wajib diisi untuk test.', 'error'); return;
                    }
                    setTestingNextcloud(true);
                    try {
                      const res = await fetch('/api/settings/test-nextcloud', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: nextcloudUrl, username: nextcloudUsername, password: nextcloudAppPassword })
                      });
                      const data = await res.json();
                      showToast(data.success ? '🟢 Nextcloud Connected!' : `🔴 Gagal: ${data.message}`, data.success ? 'success' : 'error');
                    } catch (e) {
                      showToast(`🔴 Gagal: ${e.message}`, 'error');
                    }
                    setTestingNextcloud(false);
                  }} disabled={testingNextcloud}>
                    {testingNextcloud ? '⏳ Testing...' : '🔌 Test Connection'}
                  </button>
                </div>
              )}

              {/* Google Drive Setup (Unified Single Target Folder) */}
              {storageProvider === 'gdrive' && (
                <div style={{ padding: '16px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', marginBottom: '16px' }}>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: 'var(--accent-light)' }}>{'>'} Google Drive Connection Setup</h4>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">Default Target Folder Google Drive</label>
                    <input
                      className="form-input"
                      placeholder="/MAKNA_Video_Generations"
                      value={driveTargetFolder}
                      onChange={e => setDriveTargetFolder(e.target.value)}
                    />
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: 1.5 }}>
                      Folder utama penyimpanan Google Drive. Sub-folder (<code>/RE Videos</code>, <code>/RE Markdown Export</code>, <code>/Master RE Sheet</code>, <code>/_fotoproduk</code>) akan dibuat otomatis oleh backend.
                    </div>
                  </div>
                </div>
              )}

              <button
                className="btn btn-primary"
                onClick={async () => {
                  setSavingStorageConfig(true);
                  try {
                    const body = {
                      storage_provider: storageProvider,
                      nextcloud_url: nextcloudUrl,
                      nextcloud_username: nextcloudUsername,
                      nextcloud_app_password: nextcloudAppPassword,
                      nextcloud_target_folder: nextcloudTargetFolder,
                      drive_target_folder: driveTargetFolder.trim()
                    };
                    const res = await fetch('/api/settings', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    });
                    const data = await res.json();
                    showToast(data.success ? '🔗 Storage config saved!' : data.error, data.success ? 'success' : 'error');
                    fetchSettings();
                  } catch (e) { showToast(e.message, 'error'); }
                  setSavingStorageConfig(false);
                }}
                disabled={savingStorageConfig}
              >
                {savingStorageConfig ? '⏳' : '💾'} Save Storage Config
              </button>
            </div>
          ))}

          {/* 4B. CARD: Cloudflare R2 Storage & CDN Setup */}
          {renderCollapsibleCard('cloudflare_r2', 'storage', 'Cloudflare R2 Storage & CDN Setup (Video Delivery)', '☁️', (
            <div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '16px', lineHeight: 1.5 }}>
                Penyimpanan objek S3-compatible berkecepatan tinggi tanpa biaya egress bandwidth untuk menyajikan video ter-mute ke aplikasi mobile.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', padding: '10px 14px', background: 'var(--input-bg)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.85rem' }}>{hasR2Config ? '🟢' : '🟡'}</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Status: {hasR2Config ? 'Terkonfigurasi (Siap Distribusi Video)' : 'Belum Dikonfigurasi (Fallback .env aktif jika ada)'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={handleTestR2Connection}
                  disabled={testingR2}
                  style={{ fontSize: '0.72rem', padding: '4px 10px' }}
                >
                  {testingR2 ? '⏳ Testing R2...' : '🔌 Test Connection R2'}
                </button>
              </div>

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">Cloudflare Account ID</label>
                <input
                  className="form-input"
                  placeholder="e.g. 1a2b3c4d5e6f7g8h9i0..."
                  value={r2AccountId}
                  onChange={e => setR2AccountId(e.target.value)}
                />
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Dapat disalin dari Cloudflare Dashboard Overview di menu R2.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div className="form-group">
                  <label className="form-label">R2 Access Key ID</label>
                  <input
                    className="form-input"
                    placeholder="SAMPLE_R2_ACCESS_KEY..."
                    value={r2AccessKeyId}
                    onChange={e => setR2AccessKeyId(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">R2 Secret Access Key</label>
                  <input
                    type="password"
                    className="form-input"
                    placeholder="SAMPLE_R2_SECRET_KEY..."
                    value={r2SecretAccessKey}
                    onChange={e => setR2SecretAccessKey(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '12px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label className="form-label">R2 Bucket Name</label>
                  <input
                    className="form-input"
                    placeholder="makna-recipe-videos"
                    value={r2BucketName}
                    onChange={e => setR2BucketName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Public CDN Domain / Base URL</label>
                  <input
                    className="form-input"
                    placeholder="https://pub-r2.maknaflow.com"
                    value={r2PublicDomain}
                    onChange={e => setR2PublicDomain(e.target.value)}
                  />
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Custom Domain atau r2.dev subdomain yang diaktifkan publik.
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveR2}
                disabled={savingR2}
              >
                {savingR2 ? '⏳ Menyimpan...' : '💾 Simpan Konfigurasi R2'}
              </button>
            </div>
          ))}

          {/* 5. CARD: Google Workspace Integration (OAuth) */}
          {renderCollapsibleCard('google_workspace', 'storage', 'Google Workspace Integration', '🔗', (
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: '16px', lineHeight: 1.6 }}>
                Hubungkan Google Account untuk ekspor otomatis ke Google Sheets dan Google Docs.
              </p>

              <div style={{
                padding: '14px 18px', marginBottom: '18px', borderRadius: 'var(--radius-sm)',
                background: googleStatus.connected 
                  ? 'var(--success-glow)' 
                  : (googleStatus.state === 'reauth_required' ? 'rgba(245,158,11,0.15)' : 'var(--bg-glass)'),
                border: `1px solid ${
                  googleStatus.connected 
                    ? 'rgba(0,184,148,0.3)' 
                    : (googleStatus.state === 'reauth_required' ? 'rgba(245,158,11,0.4)' : 'var(--border)')
                }`,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.2rem' }}>
                    {googleStatus.connected ? '✅' : (googleStatus.state === 'reauth_required' ? '⚠️' : '⚪')}
                  </span>
                  <div>
                    <div style={{ 
                      fontWeight: 600, 
                      fontSize: '0.88rem',
                      color: googleStatus.state === 'reauth_required' ? 'var(--warning)' : 'inherit'
                    }}>
                      {googleStatus.connected 
                        ? 'Connected' 
                        : (googleStatus.state === 'reauth_required' ? 'Reconnect Required (Token Revoked/Expired)' : 'Not Connected')}
                    </div>
                    {googleStatus.email && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {googleStatus.email}
                      </div>
                    )}
                    {googleStatus.publishingDrive && (
                      <div style={{ 
                        fontSize: '0.72rem', 
                        marginTop: '4px',
                        color: googleStatus.publishingDrive.connected ? 'var(--success)' : 'var(--text-muted)' 
                      }}>
                        {googleStatus.publishingDrive.connected 
                          ? `📁 Repliz Drive Folder: ${googleStatus.publishingDrive.folderName}`
                          : (googleStatus.publishingDrive.error ? `⚠️ Repliz Drive Folder: ${googleStatus.publishingDrive.error}` : '')}
                        
                        {!googleStatus.publishingDrive.connected && googleStatus.connected && (
                          <div style={{ marginTop: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={createOrRepairPublishingFolder}
                              disabled={repairingFolder}
                              style={{ fontSize: '0.72rem', padding: '3px 10px' }}
                            >
                              {repairingFolder ? '⏳ Menyiapkan...' : '⚡ Buat/Perbaiki Folder REPLIZ Publishing'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {googleStatus.credentialsSet && (
                    <a href="/api/google/auth?returnTo=/settings" className="btn btn-sm btn-secondary" style={{ textDecoration: 'none' }}>
                      {googleStatus.connected ? '🔄 Reconnect' : '🔗 Connect'}
                    </a>
                  )}
                  {googleStatus.connected && (
                    <button className="btn btn-sm btn-danger" onClick={disconnectGoogle}>Disconnect</button>
                  )}
                </div>
              </div>

              {!googleStatus.connected && (
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '14px', lineHeight: 1.7, padding: '12px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                    <strong>Setup Google Workspace OAuth:</strong><br />
                    1. Buka <a href="https://console.cloud.google.com" target="_blank" rel="noopener" style={{ color: 'var(--accent-light)' }}>Google Cloud Console</a> → Buat Project.<br />
                    2. Enable API: <strong>Google Sheets API</strong>, <strong>Google Docs API</strong>, <strong>Google Drive API</strong>.<br />
                    3. Credentials → Create OAuth Client ID (Web Application).<br />
                    4. Authorized redirect URI: <code style={{ fontSize: '0.72rem', background: 'var(--bg-card)', padding: '2px 6px', borderRadius: '4px' }}>{appOrigin}/api/google/callback</code><br />
                    <span style={{ color: 'var(--warning)', display: 'inline-block', marginTop: '4px' }}>
                      💡 <em>Tips:</em> Di menu <strong>OAuth consent screen</strong>, ubah status ke <strong>&quot;In Production&quot;</strong> agar Refresh Token bersifat permanen (mode &quot;Testing&quot; otomatis kedaluwarsa setelah 7 hari oleh kebijakan Google).
                    </span>
                  </div>

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">OAuth Client ID</label>
                    <input
                      className="form-input"
                      placeholder="xxxx.apps.googleusercontent.com"
                      value={googleClientId}
                      onChange={e => setGoogleClientId(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '16px' }}>
                    <label className="form-label">OAuth Client Secret</label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="GOCSPX-xxxx..."
                      value={googleClientSecret}
                      onChange={e => setGoogleClientSecret(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      className="btn btn-primary"
                      onClick={saveGoogleCredentials}
                      disabled={savingGoogle || !googleClientId.trim() || !googleClientSecret.trim()}
                    >
                      {savingGoogle ? '⏳' : '💾'} Save Credentials
                    </button>
                    {googleStatus.credentialsSet && (
                      <a href="/api/google/auth?returnTo=/settings" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
                        🔗 Connect Google Account
                      </a>
                    )}
                  </div>

                  {googleStatus.credentialsSet && !googleStatus.connected && (
                    <p style={{ fontSize: '0.75rem', color: 'var(--warning)', marginTop: '10px' }}>
                      ⚠ {googleStatus.state === 'reauth_required' 
                        ? 'Token Google revoked atau kedaluwarsa. Klik "Connect Google Account" untuk memperbarui.'
                        : 'Credentials tersimpan. Klik "Connect Google Account" untuk menyelesaikan setup.'}
                    </p>
                  )}
                </div>
              )}

            </div>
          ))}

          {/* 6. CARD: Knowledge Base Management */}
          {renderCollapsibleCard('kb', 'storage', 'Knowledge Base Management', '📚', (
            <div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
                <button className="btn btn-sm btn-primary" onClick={seedKBs} disabled={seeding}>
                  {seeding ? '⏳' : '📥'} Load dari kb/
                </button>
              </div>

              <div
                className="upload-area"
                onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('dragover'); }}
                onDragLeave={e => e.currentTarget.classList.remove('dragover')}
                onDrop={handleDrop}
                onClick={() => fileRef.current?.click()}
              >
                <div className="upload-icon">📄</div>
                <p>{uploading ? 'Uploading...' : 'Drop file di sini atau klik untuk upload'}</p>
                <p className="upload-hint">Format: .md, .txt, .json</p>
              </div>
              <input ref={fileRef} type="file" accept=".md,.txt,.json" multiple hidden
                onChange={e => Array.from(e.target.files).forEach(uploadFile)} />

              {kbs.length > 0 ? (
                <div className="kb-list" style={{ marginTop: '20px' }}>
                  {kbs.map(kb => (
                    <div key={kb.id} className="kb-item">
                      <div className="kb-item-info">
                        <span className="kb-item-icon">{kb.file_type === 'json' ? '📋' : '📝'}</span>
                        <div>
                          <div className="kb-item-name">{kb.name}</div>
                          <div className="kb-item-meta">{kb.file_type.toUpperCase()} • {formatSize(kb.file_size)} • {new Date(kb.created_at).toLocaleDateString('id-ID')}</div>
                        </div>
                      </div>
                      <div className="kb-item-actions">
                        <button className="btn btn-sm btn-danger" onClick={() => deleteKB(kb.id, kb.name)}>✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '30px' }}>
                  <p>Belum ada Knowledge Base. Upload file atau load dari kb/.</p>
                </div>
              )}
            </div>
          ))}

          {/* 7. CARD: G Labs Webhook */}
          {renderCollapsibleCard('glabs_webhook', 'automation', 'G Labs Webhook', '🎬', (
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: '16px', lineHeight: 1.6 }}>
                Koneksi ke local webhook server G-Labs untuk generate visual animasi image & video.
              </p>

              <div style={{
                padding: '14px 18px', marginBottom: '18px', borderRadius: 'var(--radius-sm)',
                background: webhookStatus?.success ? 'var(--success-glow)' : 'var(--bg-glass)',
                border: `1px solid ${webhookStatus?.success ? 'rgba(0,184,148,0.3)' : 'var(--border)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.2rem' }}>{webhookStatus?.success ? '🟢' : '⚪'}</span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                      {webhookStatus?.success ? 'Online' : webhookStatus ? 'Offline' : 'Belum ditest'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      http://{webhookHost}:{webhookPort}
                    </div>
                  </div>
                </div>
                <button className="btn btn-sm btn-secondary" onClick={async () => {
                  setTestingWebhook(true); setWebhookStatus(null);
                  try {
                    const res = await fetch(`/api/webhook/generate?host=${encodeURIComponent(webhookHost.trim())}&port=${encodeURIComponent(webhookPort.trim())}`);
                    const data = await res.json();
                    setWebhookStatus(data);
                    showToast(data.success ? '🟢 Webhook online!' : '🔴 Webhook offline', data.success ? 'success' : 'error');
                  } catch (e) { setWebhookStatus({ success: false, error: e.message }); showToast('🔴 Webhook offline', 'error'); }
                  setTestingWebhook(false);
                }} disabled={testingWebhook}>
                  {testingWebhook ? '⏳ Testing...' : '🔌 Test Connection'}
                </button>
              </div>

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">🌐 Host / IP Address Webhook G Labs</label>
                <input
                  className="form-input"
                  placeholder="100.117.59.92 atau 127.0.0.1"
                  value={webhookHost}
                  onChange={e => setWebhookHost(e.target.value)}
                />
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  IP server G-Labs Automation. Gunakan <code>100.117.59.92</code> (Node 2 Worker) atau IP LAN/Tailscale tempat G-Labs berjalan.
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">Port</label>
                <input
                  className="form-input"
                  placeholder="8765"
                  value={webhookPort}
                  onChange={e => setWebhookPort(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">API Key Webhook G Labs</label>
                {hasWebhookKey && !editingWebhookKey ? (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <div className="form-input" style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', cursor: 'default', flex: 1 }}>
                      {maskedWebhookKey}
                    </div>
                    <button type="button" className="btn btn-secondary" onClick={() => { setEditingWebhookKey(true); setWebhookApiKey(''); }}>✏️ Ganti</button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="Masukkan API Key Webhook G-Labs..."
                      value={webhookApiKey}
                      onChange={e => setWebhookApiKey(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    {hasWebhookKey && (
                      <button type="button" className="btn btn-secondary" onClick={() => { setEditingWebhookKey(false); setWebhookApiKey(''); }}>Batal</button>
                    )}
                  </div>
                )}
              </div>
              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label" htmlFor="webhook-image-model">Image Model (Video / Campaign Start Frame)</label>
                <select id="webhook-image-model" className="form-input" value={webhookImageModel} onChange={e => setWebhookImageModel(e.target.value)}>
                  <option value="nano_banana_2">Nano Banana 2 (Default)</option>
                  <option value="nano_banana_3">Nano Banana 3 (Native 2K / Pengganti Pro)</option>
                  <option value="nano_banana_2_lite">Nano Banana 2 Lite</option>
                  <option value="nano_banana_pro">Nano Banana Pro (Pensiun 22 Des 2026)</option>
                </select>
                {webhookImageModel === 'nano_banana_pro' && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--status-warning)', marginTop: '4px' }}>
                    Google memensiunkan Nano Banana Pro pada 22 Des 2026; permintaan akan otomatis fallback ke Nano Banana 2 bila ditolak.
                  </div>
                )}
              </div>
              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label" htmlFor="product-photo-glabs-model">Model Foto Produk G-Labs (Bersih Latar Putih)</label>
                <select
                  id="product-photo-glabs-model"
                  className="form-input"
                  style={{ cursor: 'pointer', minHeight: '44px' }}
                  value={productPhotoGlabsModel}
                  onChange={e => setProductPhotoGlabsModel(e.target.value)}
                >
                  <option value="nano_banana_2">Nano Banana 2 (Disarankan untuk Foto Produk)</option>
                  <option value="nano_banana_2_lite">Nano Banana 2 Lite (Cepat)</option>
                  <option value="nano_banana_3">Nano Banana 3</option>
                  <option value="nano_banana_pro">Nano Banana Pro (Pensiun 22 Des 2026)</option>
                </select>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Terpisah dari Image Model video/campaign agar edit foto produk Research &amp; Katalog tetap stabil di model non-Pro.
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Video Model</label>
                <select className="form-input" value={webhookVideoModel} onChange={e => setWebhookVideoModel(e.target.value)}>
                  <option value="veo_31_lite">Veo 3.1 Lite</option>
                  <option value="veo_31_lite_relaxed">Veo 3.1 Lite Relaxed (Ultra)</option>
                  <option value="omni_flash_12">⚡ Veo Omni Flash 1.2 (Support 3s-15s)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={webhookDelayEnabled}
                    onChange={e => setWebhookDelayEnabled(e.target.checked)}
                    style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                  />
                  <span>Aktifkan Safety Delay (Jeda Pengiriman Prompt)</span>
                </label>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Memberikan jeda waktu acak sebelum mengirim prompt ke G-Labs untuk mencegah rate limit Google Flow.
                </div>
              </div>

              {webhookDelayEnabled && (
                <div style={{ display: 'flex', gap: '15px', marginBottom: '16px' }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Jeda Minimum (Detik)</label>
                    <input
                      type="number"
                      className="form-input"
                      min="0"
                      placeholder="10"
                      value={webhookDelayMin}
                      onChange={e => setWebhookDelayMin(Math.max(0, parseInt(e.target.value) || 0))}
                    />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Jeda Maksimum (Detik)</label>
                    <input
                      type="number"
                      className="form-input"
                      min="0"
                      placeholder="20"
                      value={webhookDelayMax}
                      onChange={e => setWebhookDelayMax(Math.max(0, parseInt(e.target.value) || 0))}
                    />
                  </div>
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label" htmlFor="webhook-t2i-pattern">Pola T2I (Start Frame)</label>
                <select
                  id="webhook-t2i-pattern"
                  className="form-input"
                  style={{ cursor: 'pointer', minHeight: '44px' }}
                  value={webhookT2iPattern}
                  onChange={e => setWebhookT2iPattern(e.target.value)}
                >
                  <option value="threading">Threading (Kirim berurutan dengan jeda 10-20s, pantau bersama - paralel)</option>
                  <option value="sequential">Sequential (Kirim, tunggu selesai, jeda 10-20s, ulangi - sekuensial)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label" htmlFor="webhook-product-ref-lane-mode">Jalur Foto Produk (Start Frame)</label>
                <select
                  id="webhook-product-ref-lane-mode"
                  className="form-input"
                  style={{ cursor: 'pointer', minHeight: '44px' }}
                  value={webhookProductRefLaneMode}
                  onChange={e => setWebhookProductRefLaneMode(e.target.value)}
                >
                  <option value="exclusive">Eksklusif: 1 per 1 tunggu selesai (paling aman anti reference bleed)</option>
                  <option value="shared_staggered">Paralel Terjeda (Shared Staggered): kirim berjarak detik ke G-Labs Shared Worker</option>
                </select>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: 1.5 }}>
                  Mengatur apakah klip Start Frame dengan foto referensi produk menunggu giliran eksklusif hingga selesai atau dikirim terjeda ke G-Labs Shared Worker.
                </div>
              </div>

              {webhookProductRefLaneMode === 'shared_staggered' && (
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label className="form-label" htmlFor="webhook-product-ref-stagger-sec">Jeda Antar-Submit Foto Produk (Detik)</label>
                  <input
                    id="webhook-product-ref-stagger-sec"
                    type="number"
                    className="form-input"
                    style={{ minHeight: '44px', maxWidth: '220px' }}
                    min={5}
                    max={60}
                    step={1}
                    placeholder="12"
                    value={webhookProductRefStaggerSec}
                    onChange={e => setWebhookProductRefStaggerSec(e.target.value)}
                    onBlur={() => setWebhookProductRefStaggerSec(prev => Math.min(60, Math.max(5, parseInt(prev, 10) || 12)))}
                  />
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: 1.5 }}>
                    Rentang 5 sampai 60 detik (default 12 detik). Mencegah proses upload foto produk bertumpuk di detik yang sama.
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    setSavingWebhook(true);
                    const clampedStagger = Math.min(60, Math.max(5, parseInt(webhookProductRefStaggerSec, 10) || 12));
                    setWebhookProductRefStaggerSec(clampedStagger);
                    try {
                      const res = await fetch('/api/settings', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          webhook_api_key: webhookApiKey,
                          webhook_host: webhookHost.trim(),
                          webhook_port: webhookPort,
                          webhook_image_model: webhookImageModel,
                          product_photo_glabs_model: productPhotoGlabsModel,
                          webhook_video_model: webhookVideoModel,
                          webhook_delay_enabled: webhookDelayEnabled ? 1 : 0,
                          webhook_delay_min: webhookDelayMin,
                          webhook_delay_max: webhookDelayMax,
                          webhook_t2i_pattern: webhookT2iPattern,
                          webhook_product_ref_lane_mode: webhookProductRefLaneMode,
                          webhook_product_ref_stagger_sec: clampedStagger
                        }),
                      });
                      const data = await res.json();
                      showToast(data.success ? 'G Labs Webhook settings saved!' : data.error, data.success ? 'success' : 'error');
                    } catch (e) { showToast(e.message, 'error'); }
                    setSavingWebhook(false);
                  }}
                  disabled={savingWebhook}
                >
                  {savingWebhook ? '⏳' : '💾'} Save Webhook Settings
                </button>
              </div>
            </div>
          ))}

          {/* 8. CARD: Marketplace Scraper Settings */}
          {renderCollapsibleCard('marketplace_scraper', 'automation', 'Marketplace Scraper Settings', '🛍️', (
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: '16px', lineHeight: 1.6 }}>
                Koneksi peramban Google Chrome asli Anda untuk mengambil detail produk secara otomatis dari Shopee skala besar tanpa hambatan Captcha.
              </p>

              <div style={{
                padding: '14px 18px', marginBottom: '18px', borderRadius: 'var(--radius-sm)',
                background: 'rgba(0, 184, 148, 0.08)', border: '1px solid rgba(0, 184, 148, 0.3)',
                display: 'flex', alignItems: 'center', gap: '12px'
              }}>
                <span style={{ fontSize: '1.5rem' }}>🔌</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>Koneksi CDP Google Chrome Asli</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    Maknagen akan mengendalikan Google Chrome asli Anda secara langsung untuk melewati blokir bot dan sistem Captcha Shopee.
                  </div>
                </div>
              </div>

              <div style={{
                padding: '14px', borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-glass)', border: '1px dashed var(--border-subtle)',
                marginBottom: '16px'
              }}>
                <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--text-primary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  💡 Langkah-langkah Menghubungkan Google Chrome:
                </div>

                <div style={{ marginBottom: '12px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: '500' }}>
                    Nama Folder Profil Chrome (Profile Folder Name):
                  </label>
                  <input
                    type="text"
                    value={scraperChromeProfile}
                    onChange={e => setScraperChromeProfile(e.target.value)}
                    placeholder="misal: Default, Profile 1, Profile 22"
                    style={{
                      padding: '6px 10px', fontSize: '0.8rem', background: 'var(--overlay-subtle)',
                      border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)',
                      color: 'var(--text-primary)', width: '100%', maxWidth: '240px'
                    }}
                  />
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Masukkan nama folder profil fisik Chrome Anda di Macbook/Server.
                  </div>
                </div>

                <ol style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', paddingLeft: '16px', margin: '0 0 10px 0', lineHeight: '1.5' }}>
                  <li>Tutup Google Chrome secara keseluruhan terlebih dahulu (<kbd>Command + Q</kbd> / <kbd>Alt + F4</kbd>).</li>
                  <li>Jalankan Chrome dalam mode debugging di terminal/command prompt sesuai OS Anda:</li>
                </ol>

                <div style={{ fontSize: '0.74rem', fontWeight: 'bold', color: 'var(--text-primary)', marginBottom: '4px' }}>💻 macOS:</div>
                <pre style={{
                  padding: '8px 12px', background: 'var(--overlay-subtle)', color: '#00FFCC',
                  borderRadius: '4px', fontSize: '0.72rem', overflowX: 'auto', border: '1px solid var(--border)',
                  margin: '4px 0 8px 0', fontFamily: 'monospace'
                }}>
                  {`/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222 --profile-directory="${scraperChromeProfile}"`}
                </pre>

                <div style={{ fontSize: '0.74rem', fontWeight: 'bold', color: 'var(--text-primary)', marginBottom: '4px', marginTop: '6px' }}>🪟 Windows:</div>
                <pre style={{
                  padding: '8px 12px', background: 'var(--overlay-subtle)', color: '#00FFCC',
                  borderRadius: '4px', fontSize: '0.72rem', overflowX: 'auto', border: '1px solid var(--border)',
                  margin: '4px 0 8px 0', fontFamily: 'monospace'
                }}>
                  {`"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222 --profile-directory="${scraperChromeProfile}"`}
                </pre>

                <button
                  className="btn btn-sm btn-secondary"
                  onClick={testCdpConnection}
                  disabled={testingCdp}
                  style={{ fontSize: '0.72rem', padding: '5px 10px' }}
                >
                  {testingCdp ? '⏳ Menghubungkan...' : '🔌 Test Chrome Connection'}
                </button>
              </div>

              <div style={{ marginTop: '16px', marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  🍪 yt-dlp Cookie Source Browser (Untuk Autopilot FB/YT Reels)
                </label>
                <select
                  value={ytdlpCookiesFromBrowser}
                  onChange={e => setYtdlpCookiesFromBrowser(e.target.value)}
                  style={{
                    padding: '8px 12px', fontSize: '0.82rem', background: 'var(--overlay-subtle)',
                    border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)',
                    color: 'var(--text-primary)', width: '100%', maxWidth: '240px'
                  }}
                >
                  <option value="none">None / Static File Only</option>
                  <option value="chrome">Google Chrome</option>
                  <option value="safari">Safari (Memerlukan Full Disk Access)</option>
                  <option value="firefox">Mozilla Firefox</option>
                  <option value="edge">Microsoft Edge</option>
                  <option value="opera">Opera</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  className="btn btn-primary"
                  onClick={saveScraperSettings}
                  disabled={savingScraperConfig}
                >
                  {savingScraperConfig ? '⏳ Saving...' : '💾 Save Scraper Settings'}
                </button>
              </div>
            </div>
          ))}

          {/* 9. CARD: Meta Publishing Accounts Integration */}
          {renderCollapsibleCard('facebook_page', 'automation', 'Meta Publishing Accounts Integration (Facebook & Instagram)', '📘', (
            <div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Konfigurasi Access Token Meta Graph API untuk menjadwalkan dan mempublikasikan konten ke Facebook Page dan Instagram Professional melalui Publishing Scheduler.
              </p>

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">Global Server URL (Public Domain)</label>
                <input
                  className="form-input"
                  placeholder="Misal: https://domain-publik-anda.com"
                  value={fbServerUrl}
                  onChange={e => setFbServerUrl(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Page Access Token (Facebook & Instagram Connected)</label>
                {hasFbToken && !editingFb ? (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input className="form-input" value={maskedFbToken} disabled style={{ background: 'var(--bg-glass)', opacity: 0.8 }} />
                    <button className="btn btn-sm btn-secondary" onClick={() => setEditingFb(true)}>Ubah Token</button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="Masukkan Page Access Token Facebook..."
                      value={fbPageToken}
                      onChange={e => setFbPageToken(e.target.value)}
                    />
                    {hasFbToken && (
                      <button className="btn btn-sm btn-secondary" onClick={() => { setEditingFb(false); setFbPageToken(''); }}>Batal</button>
                    )}
                  </div>
                )}
              </div>

              {/* Auto-Discovery Section & Daftar Halaman Interaktif dengan Toggle Slide */}
              <div style={{
                marginTop: '16px', marginBottom: '16px', padding: '14px',
                background: 'rgba(0,0,0,0.25)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                      📑 Daftar Halaman Terhubung (Auto-Discovery)
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Pindai otomatis semua Facebook Page dan akun Instagram Bisnis yang dikelola oleh token Anda.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => discoverFacebookPages()}
                    disabled={discoveringPages || (!hasFbToken && !fbPageToken)}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    {discoveringPages ? '⏳ Memindai...' : '🔍 Pindai & Muat Halaman'}
                  </button>
                </div>

                {discoveredPages.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {discoveredPages.map(page => {
                      const isSelected = selectedPageIds.includes(page.id);
                      return (
                        <div
                          key={page.id}
                          style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '10px 14px',
                            background: isSelected ? 'var(--status-info-soft)' : 'var(--bg-glass)',
                            borderRadius: 'var(--radius-xs)',
                            border: `1px solid ${isSelected ? 'var(--accent, var(--status-info))' : 'var(--border)'}`,
                            transition: 'all 0.2s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <span style={{ fontSize: '1.3rem' }}>📘</span>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                                {page.name}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                ID: <code style={{ color: '#93c5fd' }}>{page.id}</code> · {page.category || 'Facebook Page'}
                                {page.instagram && (
                                  <span style={{ marginLeft: 8, color: '#f472b6', fontWeight: 600 }}>
                                    📸 @{page.instagram.username || page.instagram.id}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Toggle Slide ON/OFF Switch */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: isSelected ? 'var(--status-success)' : 'var(--text-muted)' }}>
                              {isSelected ? 'ON' : 'OFF'}
                            </span>
                            <div
                              onClick={() => {
                                if (isSelected) setSelectedPageIds(selectedPageIds.filter(id => id !== page.id));
                                else setSelectedPageIds([...selectedPageIds, page.id]);
                              }}
                              style={{
                                position: 'relative', width: '46px', height: '24px', borderRadius: '12px',
                                backgroundColor: isSelected ? 'var(--accent, var(--status-info))' : '#334155',
                                cursor: 'pointer', transition: 'background-color 0.25s ease'
                              }}
                            >
                              <div style={{
                                position: 'absolute', top: '2px',
                                left: isSelected ? '24px' : '2px',
                                width: '20px', height: '20px', borderRadius: '50%',
                                backgroundColor: 'var(--text-primary)', transition: 'left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                                boxShadow: '0 2px 4px var(--overlay-subtle)'
                              }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', padding: '12px' }}>
                    {hasFbToken ? (
                      <span>Halaman belum dimuat. Klik tombol <strong>"🔍 Pindai & Muat Halaman"</strong> di atas atau masukkan Page ID di bawah.</span>
                    ) : (
                      <span>Masukkan Access Token di atas lalu klik tombol <strong>"🔍 Pindai & Muat Halaman"</strong>.</span>
                    )}
                  </div>
                )}

                {/* Form Quick Add Manual Page ID */}
                <div style={{
                  marginTop: '14px', paddingTop: '14px', borderTop: '1px dashed var(--border-subtle)',
                  display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'
                }}>
                  <div style={{ flex: 1, minWidth: '220px' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Masukkan Page ID tambahan (misal: 1030799026791337)..."
                      value={manualInputPageId}
                      onChange={e => setManualInputPageId(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddManualPage(); } }}
                      style={{ fontSize: '0.8rem', padding: '6px 10px' }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={handleAddManualPage}
                    disabled={addingManualPage || !manualInputPageId.trim() || (!hasFbToken && !fbPageToken)}
                    style={{ whiteSpace: 'nowrap', fontSize: '0.78rem' }}
                  >
                    {addingManualPage ? '⏳ Memverifikasi...' : '➕ Tambah & Verifikasi Page ID'}
                  </button>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  💡 Gunakan ini jika halaman Anda dikelola di Meta Business Suite atau Meta App masih dalam Development Mode.
                </div>
              </div>

              {fbTestResult && (
                <div style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  marginBottom: '16px',
                  fontSize: '0.8rem',
                  background: fbTestResult.type === 'success' ? 'var(--status-success-soft)' : 'var(--status-danger-soft)',
                  border: `1px solid ${fbTestResult.type === 'success' ? 'var(--status-success-soft)' : 'var(--status-danger-soft)'}`,
                  color: fbTestResult.type === 'success' ? 'var(--status-success)' : 'var(--status-danger)'
                }}>
                  {fbTestResult.message}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button className="btn btn-secondary" onClick={testFbSettings} disabled={testingFb || (!hasFbToken && !fbPageToken)}>
                  {testingFb ? '⏳ Testing...' : '🟢 Test Koneksi Meta Graph API'}
                </button>
                <button className="btn btn-primary" onClick={saveFbSettings} disabled={savingFb}>
                  {savingFb ? '⏳ Menyimpan...' : '💾 Simpan Konfigurasi Meta'}
                </button>
              </div>
            </div>
          ))}

          {/* 10. CARD: Repliz Publishing Integration */}
          {renderCollapsibleCard('repliz_config', 'automation', 'Repliz Publishing Integration', '🚀', (
            <div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Konfigurasi Access Key dan Secret Key Repliz API untuk mempublikasikan konten secara terjadwal lintas platform (TikTok, YouTube, Threads, LinkedIn, Facebook, Instagram).
              </p>
              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">Repliz API URL</label>
                <input
                  className="form-input"
                  value={replizApiUrl}
                  onChange={e => setReplizApiUrl(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Metode Media Staging untuk Repliz</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px', marginTop: '6px' }}>
                  <div 
                    onClick={() => setReplizMediaStagingProvider('cloudflare_r2')}
                    style={{
                      border: `1.5px solid ${replizMediaStagingProvider === 'cloudflare_r2' ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      background: replizMediaStagingProvider === 'cloudflare_r2' ? 'var(--surface-interactive)' : 'var(--surface-raised)',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <input 
                        type="radio" 
                        name="repliz_staging_provider" 
                        checked={replizMediaStagingProvider === 'cloudflare_r2'} 
                        onChange={() => setReplizMediaStagingProvider('cloudflare_r2')}
                        style={{ cursor: 'pointer' }}
                      />
                      <strong style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>☁️ Cloudflare R2 (Rekomendasi)</strong>
                    </div>
                    <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', margin: 0, paddingLeft: '24px', lineHeight: 1.4 }}>
                      Menggunakan Custom Domain CDN. Tidak memerlukan Google OAuth / Client ID & Secret yang sering kedaluwarsa.
                    </p>
                  </div>

                  <div 
                    onClick={() => setReplizMediaStagingProvider('google_drive')}
                    style={{
                      border: `1.5px solid ${replizMediaStagingProvider === 'google_drive' ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      background: replizMediaStagingProvider === 'google_drive' ? 'var(--surface-interactive)' : 'var(--surface-raised)',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <input 
                        type="radio" 
                        name="repliz_staging_provider" 
                        checked={replizMediaStagingProvider === 'google_drive'} 
                        onChange={() => setReplizMediaStagingProvider('google_drive')}
                        style={{ cursor: 'pointer' }}
                      />
                      <strong style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>📁 Google Drive (Legacy)</strong>
                    </div>
                    <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', margin: 0, paddingLeft: '24px', lineHeight: 1.4 }}>
                      Mengunggah media ke folder Google Drive publik melalui izin akun Google yang terhubung.
                    </p>
                  </div>
                </div>
              </div>

              {replizMediaStagingProvider === 'cloudflare_r2' ? (
                <div style={{
                  marginBottom: '16px',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.78rem',
                  lineHeight: 1.5,
                  background: 'var(--surface-raised)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <span style={{ fontSize: '1.1rem', marginTop: '-2px' }}>☁️</span>
                    <div>
                      <strong style={{ color: 'var(--text-primary)' }}>Cloudflare R2 Custom Domain Staging Aktif</strong>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                        Media video akan otomatis di-stage ke bucket Cloudflare R2 dan diunduh oleh Repliz melalui URL CDN publik. Pastikan kredensial R2 dan Custom Domain sudah diatur di kartu <strong>Cloudflare R2 Storage</strong> di atas.
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Google Drive Folder ID (Repliz Staging)</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={createOrRepairPublishingFolder}
                      disabled={!googleStatus.connected || repairingFolder}
                      style={{ fontSize: '0.72rem', padding: '3px 10px' }}
                    >
                      {repairingFolder ? '⏳ Menyiapkan Folder...' : '⚡ Buat/Perbaiki Folder REPLIZ Publishing'}
                    </button>
                  </label>
                  <input
                    className="form-input"
                    placeholder="Tempel URL atau Folder ID Google Drive..."
                    value={replizDriveFolderId}
                    onChange={e => setReplizDriveFolderId(e.target.value)}
                  />
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Folder Google Drive tempat media di-stage sebelum Repliz mengunduhnya. Masukkan Folder ID atau URL Google Drive lengkap.
                  </div>

                  {googleStatus.publishingDrive && (
                    <div style={{
                      marginTop: '10px',
                      padding: '10px 14px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.78rem',
                      lineHeight: 1.5,
                      background: googleStatus.publishingDrive.connected
                        ? 'rgba(16,185,129,0.1)'
                        : (googleStatus.publishingDrive.code === 'GOOGLE_DRIVE_FOLDER_NOT_VISIBLE_TO_APP' ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.1)'),
                      border: `1px solid ${
                        googleStatus.publishingDrive.connected
                          ? 'rgba(16,185,129,0.3)'
                          : (googleStatus.publishingDrive.code === 'GOOGLE_DRIVE_FOLDER_NOT_VISIBLE_TO_APP' ? 'rgba(245,158,11,0.35)' : 'rgba(239,68,68,0.3)')
                      }`,
                      color: googleStatus.publishingDrive.connected
                        ? 'var(--success)'
                        : (googleStatus.publishingDrive.code === 'GOOGLE_DRIVE_FOLDER_NOT_VISIBLE_TO_APP' ? 'var(--warning)' : 'var(--danger)')
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                        <span style={{ fontSize: '1rem', marginTop: '-2px' }}>
                          {googleStatus.publishingDrive.connected ? '✅' : (googleStatus.publishingDrive.code === 'GOOGLE_DRIVE_FOLDER_NOT_VISIBLE_TO_APP' ? '⚠️' : '❌')}
                        </span>
                        <div style={{ flex: 1 }}>
                          {googleStatus.publishingDrive.connected ? (
                            <div>
                              <strong>Folder Google Drive Terverifikasi:</strong> "{googleStatus.publishingDrive.folderName}"
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                                ID: {googleStatus.publishingDrive.folderId} • Hak Akses Tulis: Aktif (canAddChildren)
                              </div>
                            </div>
                          ) : (
                            <div>
                              <strong>Status Folder Staging:</strong> {googleStatus.publishingDrive.error || 'Perlu verifikasi/perbaikan.'}
                              {googleStatus.publishingDrive.code === 'GOOGLE_DRIVE_FOLDER_NOT_VISIBLE_TO_APP' && (
                                <div style={{ marginTop: '6px' }}>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-primary"
                                    onClick={createOrRepairPublishingFolder}
                                    disabled={repairingFolder}
                                    style={{ fontSize: '0.72rem', padding: '3px 10px' }}
                                  >
                                    {repairingFolder ? '⏳ Menyiapkan...' : '⚡ Buat/Perbaiki Folder Otomatis'}
                                  </button>
                                </div>
                              )}
                              {googleStatus.publishingDrive.code === 'GOOGLE_REAUTH_REQUIRED' && (
                                <div style={{ marginTop: '6px' }}>
                                  <a href="/api/google/auth?returnTo=/settings" className="btn btn-sm btn-warning" style={{ textDecoration: 'none', fontSize: '0.72rem', padding: '3px 10px' }}>
                                    🔄 Reconnect Akun Google
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">Access Key</label>
                {hasReplizCredentials && !editingRepliz ? (
                  <input className="form-input" value={replizAccessKey} disabled style={{ background: 'var(--bg-glass)', opacity: 0.8 }} />
                ) : (
                  <input
                    type="password"
                    className="form-input"
                    placeholder="Masukkan Repliz Access Key..."
                    value={replizAccessKey}
                    onChange={e => setReplizAccessKey(e.target.value)}
                  />
                )}
              </div>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Secret Key</label>
                {hasReplizCredentials && !editingRepliz ? (
                  <input className="form-input" value={replizSecretKey} disabled style={{ background: 'var(--bg-glass)', opacity: 0.8 }} />
                ) : (
                  <input
                    type="password"
                    className="form-input"
                    placeholder="Masukkan Repliz Secret Key..."
                    value={replizSecretKey}
                    onChange={e => setReplizSecretKey(e.target.value)}
                  />
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px' }}>
                <button className="btn btn-primary" onClick={saveReplizConfig} disabled={savingReplizConfig}>
                  {savingReplizConfig ? 'Saving...' : 'Save Settings'}
                </button>
                {hasReplizCredentials && !editingRepliz && (
                  <button className="btn btn-secondary" onClick={() => setEditingRepliz(true)}>Ganti Key</button>
                )}
                {hasReplizCredentials && editingRepliz && (
                  <button className="btn btn-secondary" onClick={() => { setEditingRepliz(false); fetchSettings(); }}>Batal</button>
                )}
                <button className="btn btn-secondary" onClick={testReplizConnection} disabled={testingRepliz}>
                  {testingRepliz ? 'Testing...' : 'Test Connection'}
                </button>
              </div>
              {testReplizResult && (
                <div style={{
                  padding: '10px',
                  borderRadius: '6px',
                  background: testReplizResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                  border: `1px solid ${testReplizResult.success ? '#10b981' : '#ef4444'}`,
                  color: testReplizResult.success ? '#10b981' : '#ef4444',
                  fontSize: '0.8rem'
                }}>
                  {testReplizResult.success 
                    ? `✓ Koneksi sukses! Ditemukan ${testReplizResult.accountCount || 0} akun.` 
                    : `✗ Koneksi gagal: ${testReplizResult.error}`}
                </div>
              )}
            </div>
          ))}

        </div>
      </main>
    </div>
  );
}
