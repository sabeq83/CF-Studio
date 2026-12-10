'use client';

import CampaignConfigurationWizard from './CampaignConfigurationWizard';
import { captureCanonicalFormData } from '@/lib/campaign-configuration/capture';

import Sidebar from '../Sidebar';
import VisualIdentitySelector from '../VisualIdentitySelector';
import BridgeSegmentsEditor from './BridgeSegmentsEditor';
import BridgingProductReferenceCard from '../BridgingProductReferenceCard';
import { normalizeBridgePayload } from '@/lib/bridging/bridge-plan';
import { resolveCampaignProductPhotoPath } from '@/lib/product-photo-policy';
import { useEffect, useState, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { getWordsPerClipOptions, getDefaultWordsPerClip, VIDEO_MODELS, isOmniFlashModel, normalizeUiVideoModel } from '@/lib/words-per-clip-presets';
import { GEMINI_VOICES, MINIMAX_VOICES, MINIMAX_ENGLISH_VOICES, getDefaultVoicePersona } from '@/lib/voice-constants';
import { getDemographicOptions } from '@/lib/demographic-constants';
import { formatWibDateTime } from '@/lib/date-wib';

function MultiplierLabPageContent({ mode = 'direct', onCapture, onSuccess, onCancel } = {}) {
  const captureMode = mode === 'capture';
  const [studioStep,setStudioStep] = useState(0);
  const searchParams = useSearchParams();
  const router = useRouter();
  const preSelectedAssetId = searchParams.get('asset_id');

  const [assets, setAssets] = useState([]);
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [assetSearchQuery, setAssetSearchQuery] = useState('');
  const [workflowMode, setWorkflowMode] = useState('multi_blueprint_one_product'); // 'multi_blueprint_one_product' | 'one_blueprint_multi_product'
  const [selectedBlueprintIds, setSelectedBlueprintIds] = useState([]);
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [combinationRows, setCombinationRows] = useState([]);
  const [nicheFilter, setNicheFilter] = useState('');
  const [bpMatchBrandFilter, setBpMatchBrandFilter] = useState('');
  const [bpMatchRoleFilter, setBpMatchRoleFilter] = useState('');
  const [blueprintRecommendations, setBlueprintRecommendations] = useState({ alat_dapur: [], bahan_resep: [], loading: false });
  const [niches, setNiches] = useState([]);
  const [selectedBlueprintForModal, setSelectedBlueprintForModal] = useState(null);
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [selectedProductForModal, setSelectedProductForModal] = useState(null);
  const [presets, setPresets] = useState([]);
  const [selectedPresetKey, setSelectedPresetKey] = useState('');
  const [showPresetSaveModal, setShowPresetSaveModal] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [newPresetKey, setNewPresetKey] = useState('');
  const [visualStylePreset, setVisualStylePreset] = useState('3d_claymation_cozy');

  const [loadingTasks, setLoadingTasks] = useState(true);
  const [loadingMoreCampaigns, setLoadingMoreCampaigns] = useState(false);
  const [campaigns, setCampaigns] = useState([]);
  const [totalCampaigns, setTotalCampaigns] = useState(0);
  const [hasMoreCampaigns, setHasMoreCampaigns] = useState(false);

  const [productionMode, setProductionMode] = useState('single');
  const [activeAccordion, setActiveAccordion] = useState(captureMode ? -1 : 0);
  const [submitting, setSubmitting] = useState(false);
  const [submitMode, setSubmitMode] = useState('running'); // 'draft' | 'running'
  const [toast, setToast] = useState(null);
  const pollingRef = useRef(null);
  const terminalRef = useRef(null);
  const campaignSentinelRef = useRef(null);
  const campaignsRef = useRef([]);
  const loadingMoreRef = useRef(false);
  const requestSeqRef = useRef(0);

  const [showConfigForm, setShowConfigForm] = useState(false);
  const [isSchedulerActive, setIsSchedulerActive] = useState(true);
  const [terminalLogs, setTerminalLogs] = useState('');

  const [productUrl, setProductUrl] = useState('');
  const [affiliateUrl, setAffiliateUrl] = useState('');
  const [massUrlsText, setMassUrlsText] = useState('');

  const [brandProfiles, setBrandProfiles] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [filterBrandId, setFilterBrandId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [campaignSearchQuery, setCampaignSearchQuery] = useState('');
  const [debouncedCampaignSearch, setDebouncedCampaignSearch] = useState('');
  const filtersRef = useRef({ brandId: 'all', status: 'all', q: '' });
  const [products, setProducts] = useState([]);
  const [campaignName, setCampaignName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [enableAudioSegment, setEnableAudioSegment] = useState(false);
  const [sfxSetting, setSfxSetting] = useState('without_sfx');
  const [generateRecipe, setGenerateRecipe] = useState(false);
  const [targetProductId, setTargetProductId] = useState('');

  const [narrativeMode, setNarrativeMode] = useState('Storytelling');
  const [visualStyle, setVisualStyle] = useState('Cinematic');
  const [recipeVisualStyle, setRecipeVisualStyle] = useState('default');
  const [targetAi, setTargetAi] = useState('Google Veo (8s)');
  const [videoModel, setVideoModel] = useState('veo_31_lite');
  const [clipDuration, setClipDuration] = useState(8);
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [faceVisibility, setFaceVisibility] = useState('Faceless');
  const [wordsPerClip, setWordsPerClip] = useState('17-19 kata');

  const [isVsoActive, setIsVsoActive] = useState(false);
  const [visualIdentity, setVisualIdentity] = useState({
    preset_id: 'hands_only_muslimah_sage_kitchen',
    inline_config: null,
    visual_overrides_json: null
  });
  const [characterConcept, setCharacterConcept] = useState('faceless');
  const [subjectDemographic, setSubjectDemographic] = useState('syari_classic');
  const [wardrobeStyle, setWardrobeStyle] = useState('random');
  const [wardrobeStyleCustom, setWardrobeStyleCustom] = useState('');
  const [lightingStyle, setLightingStyle] = useState('random');
  const [lightingStyleCustom, setLightingStyleCustom] = useState('');

  const [campaignType, setCampaignType] = useState('editorial'); // 'editorial' | 'product'
  const [editorialTopic, setEditorialTopic] = useState('');
  const [editorialOutro, setEditorialOutro] = useState('');

  // Dynamic Angle Generator & Non-Product Multiplier States
  const [selectedNicheKb, setSelectedNicheKb] = useState('HERBAL_CONTENT_KB.md');
  const [availableNicheKBs, setAvailableNicheKBs] = useState([]);
  const [angleCount, setAngleCount] = useState(5);
  const [customAngleTheme, setCustomAngleTheme] = useState('');
  const [generatedAngles, setGeneratedAngles] = useState([]);
  const [selectedAngleIds, setSelectedAngleIds] = useState(new Set());
  const [generatingAngles, setGeneratingAngles] = useState(false);
  const [excludedHistory, setExcludedHistory] = useState([]);
  const [showExcludedModal, setShowExcludedModal] = useState(false);

  const [isBridgingActive, setIsBridgingActive] = useState(true);
  const [targetClipsCount, setTargetClipsCount] = useState(4);
  const [bridgeAtClip, setBridgeAtClip] = useState(2);
  const [bridgeDurationClips, setBridgeDurationClips] = useState(1);
  const [bridgeSegments, setBridgeSegments] = useState([{ at_clip: 2, duration_clips: 1, role: 'intro' }]);

  const applyBridgeSegmentsChange = (nextSegments) => {
    const clean = Array.isArray(nextSegments) && nextSegments.length > 0
      ? nextSegments
      : [{ at_clip: 2, duration_clips: 1, role: 'intro' }];
    setBridgeSegments(clean);
    setBridgeAtClip(Number(clean[0].at_clip ?? 2));
    setBridgeDurationClips(Number(clean[0].duration_clips ?? 1));
  };
  const [promotionStyle, setPromotionStyle] = useState('Softselling');
  const [bridgingMode, setBridgingMode] = useState('url_extract');
  const [voProductMention, setVoProductMention] = useState('full');
  const [manualProductName, setManualProductName] = useState('');
  const [manualProductDesc, setManualProductDesc] = useState('');
  const [manualProductUsp, setManualProductUsp] = useState('');
  const [productRefImage, setProductRefImage] = useState(null);
  const [productFilenameDeclare, setProductFilenameDeclare] = useState('');
  const [visualMode, setVisualMode] = useState('hybrid_lock');

  const [audioEngineMode, setAudioEngineMode] = useState('minimax_tts');
  const [noVoAudioBed, setNoVoAudioBed] = useState('native_sfx_ambience');
  const [onScreenTextMode, setOnScreenTextMode] = useState('short_caption_overlay');
  const [enableTts, setEnableTts] = useState(true);
  const [voiceProvider, setVoiceProvider] = useState('minimax');
  const [voicePersona, setVoicePersona] = useState('Indonesian_casual_reporter_vv2');
  const [voiceSpeed, setVoiceSpeed] = useState(1.0);
  const [voiceVolume, setVoiceVolume] = useState(1.0);
  const [ttsModelQuality, setTtsModelQuality] = useState('speech-2.8-turbo');
  const [enableGlabs, setEnableGlabs] = useState(true);
  const [enableFfmpeg, setEnableFfmpeg] = useState(true);
  const [targetLanguage, setTargetLanguage] = useState('id-ID');
  const [ffmpegSyncOption, setFfmpegSyncOption] = useState('smart_sync');
  const [syncMode, setSyncMode] = useState('auto');
  const [ffmpegVideoScale, setFfmpegVideoScale] = useState(1.1);
  const [ffmpegSfxVolume, setFfmpegSfxVolume] = useState(0.0);
  const [ffmpegBgmVolume, setFfmpegBgmVolume] = useState(0.0);
  const [enableSocialPost, setEnableSocialPost] = useState(false);
  const [enableVoAudit, setEnableVoAudit] = useState(1);

  const [nextcloudParentFolder, setNextcloudParentFolder] = useState('/MAKNA_Assets');
  const [targetDemographic, setTargetDemographic] = useState('genz_casual');
  const [targetDemographicCustom, setTargetDemographicCustom] = useState('');
  const [aiDirective, setAiDirective] = useState('');
  const [mandatoryOutroLine, setMandatoryOutroLine] = useState('');
  const [customInstruction, setCustomInstruction] = useState('');

  const handleLanguageChange = (newLang) => {
    setTargetLanguage(newLang);
    const nextPersona = getDefaultVoicePersona(voiceProvider, newLang);
    setVoicePersona(nextPersona);
  };

  const fetchProducts = async (search = '') => {
    try {
      const res = await fetch(`/api/v2/products?search=${encodeURIComponent(search)}`);
      const data = await res.json();
      if (data.success) {
        setProducts(data.data || []);
      }
    } catch (err) {
      console.error('Fetch products error:', err);
    }
  };

  const fetchPresets = () => {
    fetch('/api/v2/operator-presets')
      .then(r => r.json())
      .then(d => {
        if (d.success) setPresets(d.presets || []);
      })
      .catch(() => {});
  };

  const applyPresetToForm = (preset) => {
    if (!preset || !preset.config) return;
    const config = preset.config;

    // Accordion 1: Basic Creative Strategy
    if (config.basic_strategy) {
      setNarrativeMode(config.basic_strategy.narrative_mode || 'Storytelling');
      setVoiceProvider(config.basic_strategy.voice_provider || 'minimax');
      setVoicePersona(config.basic_strategy.voice_persona || (config.basic_strategy.voice_provider === 'gemini' ? 'Kore' : 'Indonesian_casual_reporter_vv2'));
      setVoiceSpeed(Number(config.basic_strategy.voice_speed ?? 1.0));
      setVoiceVolume(Number(config.basic_strategy.voice_volume ?? 1.0));
      setTtsModelQuality(config.basic_strategy.tts_model_quality || 'speech-2.8-turbo');
      setTargetLanguage(config.basic_strategy.target_language || 'id-ID');
      setTargetDemographic(config.basic_strategy.target_demographic || 'genz_casual');
      setTargetDemographicCustom(config.basic_strategy.target_demographic_custom || '');
      setCustomInstruction(config.basic_strategy.custom_instruction || '');
      setAiDirective(config.basic_strategy.ai_directive || '');
      setMandatoryOutroLine(config.basic_strategy.mandatory_outro_line || '');
      setSfxSetting(config.basic_strategy.sfx_setting || 'without_sfx');
      setEnableAudioSegment(Boolean(config.basic_strategy.enable_audio_segment));
      setEnableVoAudit(config.basic_strategy.enable_vo_audit ?? 1);
      setGenerateRecipe(Boolean(config.basic_strategy.generate_recipe));
      setNextcloudParentFolder(config.basic_strategy.nextcloud_parent_folder || '/MAKNA_Assets');
      setPromotionStyle(config.basic_strategy.promotion_style || 'Softselling');
    }

    // Accordion 2: Aesthetics & Visual Settings
    if (config.visual_engine) {
      setVisualStyle(config.visual_engine.visual_style || 'Cinematic');
      setRecipeVisualStyle(config.visual_engine.recipe_visual_style || 'default');
      setVisualMode(config.visual_engine.visual_mode || 'hybrid_lock');
      setVideoModel(normalizeUiVideoModel(config.visual_engine.video_model || 'veo_31_lite'));
      const dur = Number(config.visual_engine.clip_duration ?? 8);
      setClipDuration(dur);
      setFaceVisibility(config.visual_engine.face_visibility || 'Faceless');
      setTargetClipsCount(Number(config.visual_engine.target_clips_count ?? 4));
      setWordsPerClip(config.visual_engine.words_per_clip || getDefaultWordsPerClip(dur));
      setAspectRatio(config.visual_engine.aspect_ratio || '9:16');
      if (config.visual_engine.video_model === 'veo_31_lite') {
        setTargetAi('Google Veo (8s)');
      } else {
        setTargetAi('Google Veo (5s)');
      }
    }

    // Accordion 3: Product Bridging Settings
    if (config.product_bridging) {
      setIsBridgingActive(Boolean(config.product_bridging.is_bridging_active));
      const nextBridgingMode = config.product_bridging.bridging_mode || 'select_existing';
      if (typeof setBridgingMode === 'function') {
        setBridgingMode(nextBridgingMode);
      }
      setVoProductMention(config.product_bridging.vo_product_mention || (nextBridgingMode === 'visual_only_placement' ? 'none' : 'full'));
      const norm = normalizeBridgePayload(config.product_bridging, config.visual_engine, {
        targetClips: config.visual_engine?.target_clips_count || null,
        defaultActive: true
      });
      if (norm.segments.length > 0) {
        applyBridgeSegmentsChange(norm.segments);
      } else {
        const fbAt = Number(config.product_bridging.bridge_at_clip ?? (config.visual_engine?.target_clips_count === 4 ? 3 : 2));
        const fbDur = Number(config.product_bridging.bridge_duration_clips ?? 1);
        applyBridgeSegmentsChange([{ at_clip: fbAt, duration_clips: fbDur, role: 'intro' }]);
      }
    }

    // Accordion 4: Visual Swap Overrides (VSO)
    if (config.visual_swap) {
      setIsVsoActive(Boolean(config.visual_swap.is_vso_active));
      setVisualIdentity({
        preset_id: config.visual_swap.visual_identity_preset_id || 'hands_only_muslimah_sage_kitchen',
        inline_config: config.visual_swap.visual_identity_inline_config || null,
        visual_overrides_json: config.visual_swap.visual_overrides_json || null
      });
      setCharacterConcept(config.visual_swap.character_concept || 'faceless');
      setSubjectDemographic(config.visual_swap.subject_demographic || 'syari_classic');
      setWardrobeStyle(config.visual_swap.wardrobe_style || 'amber_terracotta');
      setWardrobeStyleCustom(config.visual_swap.wardrobe_style_custom || '');
      setLightingStyle(config.visual_swap.lighting_style || 'window_daylight');
      setLightingStyleCustom(config.visual_swap.lighting_style_custom || '');
      setVisualStylePreset(config.visual_swap.visual_style_preset || '3d_claymation_cozy');
    }

    // Workflow Settings
    if (config.workflow || config.basic_strategy) {
      const wf = config.workflow || {};
      const bs = config.basic_strategy || {};
      const nextAudioMode = wf.audio_engine_mode || bs.audio_engine_mode || (wf.enable_tts === false ? 'native_veo' : 'minimax_tts');
      setAudioEngineMode(nextAudioMode);
      setNoVoAudioBed(wf.no_vo_audio_bed || bs.no_vo_audio_bed || 'native_sfx_ambience');
      setOnScreenTextMode(wf.on_screen_text_mode || bs.on_screen_text_mode || 'short_caption_overlay');
      setEnableTts(nextAudioMode === 'minimax_tts' && (wf.enable_tts !== undefined ? Boolean(wf.enable_tts) : true));
      if (wf.enable_glabs !== undefined) setEnableGlabs(Boolean(wf.enable_glabs));
      if (wf.enable_ffmpeg !== undefined) setEnableFfmpeg(Boolean(wf.enable_ffmpeg));
      if (wf.enable_social_post !== undefined) setEnableSocialPost(Boolean(wf.enable_social_post));
      setFfmpegSyncOption(wf.ffmpeg_sync_option || 'smart_sync');
      setFfmpegVideoScale(Number(wf.ffmpeg_video_scale ?? 1.0));
      setFfmpegSfxVolume(Number(wf.ffmpeg_sfx_volume ?? 0.0));
      setFfmpegBgmVolume(Number(wf.ffmpeg_bgm_volume ?? 0.0));
    }
  };

  const handleSaveAsPreset = async (e) => {
    e.preventDefault();
    if (!newPresetLabel.trim() || !newPresetKey.trim()) {
      showToast('Label dan Key preset wajib diisi.', 'error');
      return;
    }

    const presetConfig = {
      schema_version: '2',
      label: newPresetLabel.trim(),
      campaign_kinds: isBridgingActive ? ['multiplier_campaign', 'product_campaign'] : ['multiplier_campaign'],
      basic_strategy: {
        narrative_mode: narrativeMode,
        voice_provider: voiceProvider,
        voice_persona: voicePersona,
        voice_speed: Number(voiceSpeed),
        voice_volume: Number(voiceVolume),
        tts_model_quality: ttsModelQuality,
        target_language: targetLanguage,
        target_demographic: targetDemographic,
        target_demographic_custom: targetDemographicCustom || '',
        custom_instruction: customInstruction || '',
        ai_directive: aiDirective || '',
        mandatory_outro_line: mandatoryOutroLine || '',
        sfx_setting: sfxSetting,
        enable_audio_segment: Boolean(enableAudioSegment),
        enable_vo_audit: enableVoAudit ? 1 : 0,
        generate_recipe: Boolean(generateRecipe),
        nextcloud_parent_folder: nextcloudParentFolder || '/MAKNA_Assets',
        promotion_style: promotionStyle || 'Softselling'
      },
      visual_engine: {
        visual_style: visualStyle,
        recipe_visual_style: recipeVisualStyle,
        visual_mode: visualMode,
        video_model: videoModel,
        face_visibility: faceVisibility,
        target_clips_count: Number(targetClipsCount ?? 4),
        words_per_clip: wordsPerClip,
        aspect_ratio: aspectRatio,
        clip_duration: Number(clipDuration)
      },
      product_bridging: {
        is_bridging_active: Boolean(isBridgingActive),
        bridging_mode: typeof bridgingMode !== 'undefined' ? bridgingMode : 'select_existing',
        vo_product_mention: voProductMention || (bridgingMode === 'visual_only_placement' ? 'none' : 'full'),
        bridge_at_clip: Number(bridgeSegments[0]?.at_clip ?? bridgeAtClip ?? 3),
        bridge_duration_clips: Number(bridgeSegments[0]?.duration_clips ?? bridgeDurationClips ?? 1),
        bridge_segments: bridgeSegments
      },
      visual_swap: {
        is_vso_active: Boolean(isVsoActive),
        character_concept: characterConcept,
        subject_demographic: subjectDemographic,
        wardrobe_style: wardrobeStyle,
        wardrobe_style_custom: wardrobeStyleCustom || '',
        lighting_style: lightingStyle,
        lighting_style_custom: lightingStyleCustom || '',
        visual_style_preset: visualStylePreset,
        visual_identity_preset_id: isVsoActive ? visualIdentity?.preset_id : null,
        visual_identity_inline_config: isVsoActive && visualIdentity?.preset_id === 'inline' ? visualIdentity.inline_config : null,
        visual_overrides_json: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json : null
      },
      workflow: {
        approval_mode: 'storyboard',
        audio_engine_mode: audioEngineMode,
        no_vo_audio_bed: noVoAudioBed,
        on_screen_text_mode: onScreenTextMode,
        enable_tts: audioEngineMode === 'minimax_tts' && Boolean(enableTts),
        enable_glabs: Boolean(enableGlabs),
        enable_ffmpeg: Boolean(enableFfmpeg),
        enable_social_post: Boolean(enableSocialPost),
        upload_markdown: true,
        upload_spreadsheet: false,
        ffmpeg_sync_option: ffmpegSyncOption || 'smart_sync',
        ffmpeg_video_scale: Number(ffmpegVideoScale ?? 1.0),
        ffmpeg_sfx_volume: Number(ffmpegSfxVolume ?? 0.0),
        ffmpeg_bgm_volume: Number(ffmpegBgmVolume ?? 0.0),
        auto_sync_contentflow: true
      }
    };

    try {
      const res = await fetch('/api/v2/operator-presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: newPresetKey.trim().toLowerCase(),
          label: newPresetLabel.trim(),
          config: presetConfig
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast(`Preset "${newPresetLabel}" berhasil disimpan.`);
      setShowPresetSaveModal(false);
      setNewPresetLabel('');
      setNewPresetKey('');
      fetchPresets();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    fetchAssets('', '');
    if (!captureMode) pollLogs();
    fetchNicheKBs();
    fetch('/api/v2/brand-profiles').then(r => r.json()).then(d => { if (d.success) setBrandProfiles(d.data || []); }).catch(() => {});
    fetch('/api/v2/deconstruct?limit=1').then(r => r.json()).then(d => { if (d.success) setNiches(d.niches || []); }).catch(() => {});
    fetchProducts('');
    fetchPresets();

    pollingRef.current = captureMode ? null : setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (loadingMoreRef.current) return;
      fetchTasks(true);
    }, 8000);

    const logInterval = captureMode ? null : setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      pollLogs();
    }, 3000);

    return () => {
      clearInterval(pollingRef.current);
      clearInterval(logInterval);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCampaignSearch(campaignSearchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [campaignSearchQuery]);

  useEffect(() => {
    filtersRef.current = {
      brandId: filterBrandId,
      status: filterStatus,
      q: debouncedCampaignSearch
    };
    if (!captureMode) {
      fetchTasks(false, false);
    }
  }, [filterBrandId, filterStatus, debouncedCampaignSearch]);

  useEffect(() => {
    if (captureMode || !hasMoreCampaigns) return;
    const sentinel = campaignSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting) && !loadingMoreRef.current && !loadingTasks) {
          fetchTasks(false, true);
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreCampaigns, loadingTasks, campaigns.length]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [terminalLogs]);

  useEffect(() => {
    if (assets.length > 0 && preSelectedAssetId) {
      setSelectedAssetId(preSelectedAssetId);
      fetchExcludedHistory(preSelectedAssetId);
    }
  }, [assets, preSelectedAssetId]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchNicheKBs = async () => {
    try {
      const res = await fetch('/api/v2/multiplier/generate-angles');
      const data = await res.json();
      if (data.success && data.niche_kbs) {
        setAvailableNicheKBs(data.niche_kbs);
        if (data.niche_kbs.length > 0 && !selectedNicheKb) {
          setSelectedNicheKb(data.niche_kbs[0].file);
        }
      }
    } catch (_) {}
  };

  const fetchExcludedHistory = async (bpId) => {
    if (!bpId) {
      setExcludedHistory([]);
      return;
    }
    try {
      const res = await fetch(`/api/v2/multiplier/generate-angles?blueprintId=${bpId}`);
      const data = await res.json();
      if (data.success) {
        setExcludedHistory(data.excluded_history || []);
      }
    } catch (_) {}
  };

  const handleGenerateAngles = async (isMore = false) => {
    const bpId = workflowMode === 'multi_blueprint_one_angle' ? (selectedBlueprintIds[0] || selectedAssetId) : selectedAssetId;
    if (!bpId && workflowMode !== 'multi_blueprint_one_angle') {
      showToast('Pilih satu blueprint video terlebih dahulu!', 'error');
      return;
    }
    if (workflowMode === 'multi_blueprint_one_angle' && selectedBlueprintIds.length === 0) {
      showToast('Pilih setidaknya satu blueprint video terlebih dahulu!', 'error');
      return;
    }

    setGeneratingAngles(true);
    try {
      const res = await fetch('/api/v2/multiplier/generate-angles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blueprint_id: bpId,
          blueprint_ids: selectedBlueprintIds,
          mode: workflowMode === 'multi_blueprint_one_angle' ? 'multi_to_1' : '1_to_multi',
          niche_kb_name: selectedNicheKb,
          angle_count: isMore ? 3 : angleCount,
          custom_theme: customAngleTheme || editorialTopic,
          target_language: targetLanguage
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Gagal menghasilkan angles dari Gemini AI');

      const newAngles = data.angles || [];
      if (isMore) {
        setGeneratedAngles(prev => [...prev, ...newAngles]);
        setSelectedAngleIds(prev => {
          const next = new Set(prev);
          newAngles.forEach(a => next.add(a.angle_id));
          return next;
        });
        showToast(`Berhasil menambahkan ${newAngles.length} sudut pandang baru!`);
      } else {
        setGeneratedAngles(newAngles);
        const allIds = new Set(newAngles.map(a => a.angle_id));
        setSelectedAngleIds(allIds);
        showToast(`Berhasil menghasilkan ${newAngles.length} sudut pandang unik dengan Gemini AI!`);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setGeneratingAngles(false);
    }
  };

  const fetchAssets = async (query = '', niche = '', brandId = bpMatchBrandFilter, promoRole = bpMatchRoleFilter) => {
    setLoadingAssets(true);
    try {
      const qs = new URLSearchParams({
        assets: 'true',
        q: query,
        niche,
        limit: '40',
        ...(brandId ? { brand_id: brandId } : {}),
        ...(promoRole ? { promo_role: promoRole } : {}),
      });
      const res = await fetch(`/api/v2/deconstruct?${qs.toString()}`);
      const data = await res.json();
      if (data.success) {
        setAssets(data.assets || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAssets(false);
    }
  };

  useEffect(() => {
    const bpId = selectedAssetId || selectedBlueprintIds[0] || '';
    if (!bpId) {
      setBlueprintRecommendations({ alat_dapur: [], bahan_resep: [], loading: false });
      return;
    }
    let cancelled = false;
    setBlueprintRecommendations(prev => ({ ...prev, loading: true }));
    const brandParam = selectedBrandId || bpMatchBrandFilter || '';
    fetch(`/api/v2/deconstruct/matches?blueprint_id=${encodeURIComponent(bpId)}&brand_id=${encodeURIComponent(brandParam)}`)
      .then(r => r.json())
      .then(d => {
        if (cancelled) return;
        if (d.success && d.grouped) {
          setBlueprintRecommendations({
            alat_dapur: d.grouped.alat_dapur || [],
            bahan_resep: d.grouped.bahan_resep || [],
            loading: false,
          });
        } else {
          setBlueprintRecommendations({ alat_dapur: [], bahan_resep: [], loading: false });
        }
      })
      .catch(() => {
        if (!cancelled) setBlueprintRecommendations({ alat_dapur: [], bahan_resep: [], loading: false });
      });
    return () => { cancelled = true; };
  }, [selectedAssetId, selectedBlueprintIds, selectedBrandId, bpMatchBrandFilter]);

  const generateCombinationRows = () => {
    let rows = [];

    // Mode: 1 Blueprint -> Multi Angle (Non-Product Dynamic AI Generator)
    if (workflowMode === 'one_blueprint_multi_angle' || (campaignType === 'editorial' && generatedAngles.length > 0)) {
      const bp = assets.find(a => a.id === selectedAssetId);
      if (!bp) {
        showToast('Pilih satu blueprint video terlebih dahulu!', 'error');
        return;
      }
      const activeAngles = generatedAngles.filter(a => selectedAngleIds.has(a.angle_id));
      if (activeAngles.length === 0) {
        showToast('Pilih setidaknya satu sudut pandang (angle) yang dicentang!', 'error');
        return;
      }

      for (const ang of activeAngles) {
        rows.push({
          deconstruct_asset_id: bp.id,
          deconstruct_asset_url: bp.source_url,
          deconstruct_asset_title: bp.niche || bp.original_caption || bp.id,
          target_product_id: null,
          target_product_name: `🌟 ${ang.title}`,
          target_product_url: '',
          affiliate_url: '',
          campaign_type: 'pure_storytelling',
          editorial_topic: ang.title,
          editorial_outro: ang.cta_type || editorialOutro.trim(),
          angle_title: ang.title,
          hook_type: ang.hook_type || ang.strategic_archetype || '',
          hook_text: ang.hook_text || '',
          target_persona: ang.target_persona || '',
          emotional_trigger: ang.emotional_trigger || '',
          cta_type: ang.cta_type || '',
          category_cep: ang.category_cep || '',
          ws_matrix: ang.ws_matrix || '',
          strategic_archetype: ang.strategic_archetype || '',
          core_problem: ang.core_problem || bp.core_problem || '',
          niche_kb_name: selectedNicheKb
        });
      }

      setCombinationRows(rows);
      showToast(`Tabel tinjauan kampanye multi-angle berhasil dibuat (${rows.length} baris)!`);
      return;
    }

    // Mode: Multi Blueprint -> 1 Angle (Non-Product Cross-Formula Synthesis)
    if (workflowMode === 'multi_blueprint_one_angle') {
      const selectedBlueprints = assets.filter(a => selectedBlueprintIds.includes(a.id));
      if (selectedBlueprints.length === 0) {
        showToast('Pilih setidaknya satu blueprint video terlebih dahulu!', 'error');
        return;
      }
      const masterAngle = editorialTopic.trim() || (generatedAngles[0]?.title) || 'Organic Viral Video';

      for (const bp of selectedBlueprints) {
        rows.push({
          deconstruct_asset_id: bp.id,
          deconstruct_asset_url: bp.source_url,
          deconstruct_asset_title: bp.niche || bp.original_caption || bp.id,
          target_product_id: null,
          target_product_name: `🌟 ${masterAngle}`,
          target_product_url: '',
          affiliate_url: '',
          campaign_type: 'pure_storytelling',
          editorial_topic: masterAngle,
          editorial_outro: editorialOutro.trim(),
          angle_title: masterAngle,
          niche_kb_name: selectedNicheKb
        });
      }

      setCombinationRows(rows);
      showToast(`Tabel tinjauan kampanye cross-blueprint berhasil dibuat (${rows.length} baris)!`);
      return;
    }

    const selectedBlueprints = workflowMode === 'multi_blueprint_one_product'
      ? assets.filter(a => selectedBlueprintIds.includes(a.id))
      : (selectedAssetId ? assets.filter(a => a.id === selectedAssetId) : []);

    if (campaignType === 'editorial') {
      if (selectedBlueprints.length === 0) {
        showToast('Pilih setidaknya satu blueprint video terlebih dahulu', 'error');
        return;
      }
      const labelTopic = editorialTopic.trim()
        ? `Tanpa Produk (${editorialTopic.trim().length > 35 ? editorialTopic.trim().substring(0, 35) + '...' : editorialTopic.trim()})`
        : 'Tanpa Produk (Pure Storytelling)';

      for (const bp of selectedBlueprints) {
        rows.push({
          deconstruct_asset_id: bp.id,
          deconstruct_asset_url: bp.source_url,
          deconstruct_asset_title: bp.niche || bp.original_caption || bp.id,
          target_product_id: null,
          target_product_name: labelTopic,
          target_product_url: '',
          affiliate_url: '',
          campaign_type: 'pure_storytelling',
          editorial_topic: editorialTopic.trim(),
          editorial_outro: editorialOutro.trim()
        });
      }

      setCombinationRows(rows);
      showToast(`Tabel tinjauan kampanye storytelling berhasil dibuat (${rows.length} baris)!`);
      return;
    }

    if (workflowMode === 'multi_blueprint_one_product') {
      if (selectedBlueprintIds.length === 0) {
        showToast('Pilih setidaknya satu blueprint video', 'error');
        return;
      }

      let singleProduct = {};
      if (bridgingMode === 'select_existing' || bridgingMode === 'visual_only_placement') {
        const prod = products.find(p => p.id === targetProductId);
        if (!prod) {
          showToast('Pilih produk dari pustaka terlebih dahulu', 'error');
          return;
        }
        singleProduct = {
          target_product_id: targetProductId,
          product_name: prod.product_name,
          target_product_url: prod.source_url || '',
          affiliate_url: affiliateUrl || ''
        };
      } else if (bridgingMode === 'url_extract') {
        if (!productUrl) {
          showToast('Masukkan URL produk terlebih dahulu', 'error');
          return;
        }
        singleProduct = {
          target_product_id: null,
          product_name: 'URL Extract Product',
          target_product_url: productUrl,
          affiliate_url: affiliateUrl || ''
        };
      } else {
        if (!manualProductName) {
          showToast('Masukkan nama produk terlebih dahulu', 'error');
          return;
        }
        singleProduct = {
          target_product_id: null,
          product_name: manualProductName,
          target_product_url: '',
          affiliate_url: affiliateUrl || ''
        };
      }

      for (const bp of selectedBlueprints) {
        rows.push({
          deconstruct_asset_id: bp.id,
          deconstruct_asset_url: bp.source_url,
          deconstruct_asset_title: bp.niche || bp.original_caption || bp.id,
          target_product_id: singleProduct.target_product_id,
          target_product_name: singleProduct.product_name,
          target_product_url: singleProduct.target_product_url,
          affiliate_url: singleProduct.affiliate_url
        });
      }
    } else {
      if (!selectedAssetId) {
        showToast('Pilih satu blueprint video terlebih dahulu', 'error');
        return;
      }
      const singleBp = assets.find(a => a.id === selectedAssetId);
      if (!singleBp) return;

      const libProducts = products.filter(p => selectedProductIds.includes(p.id)).map(p => ({
        target_product_id: p.id,
        product_name: p.product_name,
        target_product_url: p.source_url || '',
        affiliate_url: ''
      }));

      const textareaUrls = massUrlsText
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0)
        .map(url => {
          let cleanUrl = url;
          let cleanAff = '';
          if (url.includes('|')) {
            const parts = url.split('|');
            cleanUrl = parts[0].trim();
            cleanAff = parts[1].trim();
          }
          return {
            target_product_id: null,
            product_name: 'URL: ' + (cleanUrl.length > 30 ? cleanUrl.substring(0, 30) + '...' : cleanUrl),
            target_product_url: cleanUrl,
            affiliate_url: cleanAff
          };
        });

      const allProducts = [...libProducts, ...textareaUrls];
      if (allProducts.length === 0) {
        showToast('Pilih setidaknya satu produk dari pustaka atau masukkan URL produk massal', 'error');
        return;
      }

      for (const prod of allProducts) {
        rows.push({
          deconstruct_asset_id: singleBp.id,
          deconstruct_asset_url: singleBp.source_url,
          deconstruct_asset_title: singleBp.niche || singleBp.original_caption || singleBp.id,
          target_product_id: prod.target_product_id,
          target_product_name: prod.product_name,
          target_product_url: prod.target_product_url,
          affiliate_url: prod.affiliate_url
        });
      }
    }

    setCombinationRows(rows);
    showToast('Tabel review kombinasi berhasil dibuat!');
  };

  const CAMPAIGN_PAGE_SIZE = 20;

  const fetchTasks = async (isPoll = false, append = false) => {
    if (append && loadingMoreRef.current) return;
    const seq = append ? requestSeqRef.current : ++requestSeqRef.current;
    if (append) {
      loadingMoreRef.current = true;
      setLoadingMoreCampaigns(true);
    } else if (!isPoll) {
      setLoadingTasks(true);
    }

    try {
      const activeFilters = filtersRef.current;
      const offset = append ? campaignsRef.current.length : 0;
      const limit = isPoll ? Math.max(campaignsRef.current.length, CAMPAIGN_PAGE_SIZE) : CAMPAIGN_PAGE_SIZE;
      const qs = new URLSearchParams({
        mode: 'summary',
        limit: String(limit),
        offset: String(offset),
        brandId: activeFilters.brandId || 'all',
        status: activeFilters.status || 'all',
        ...(activeFilters.q ? { q: activeFilters.q } : {})
      });
      const res = await fetch(`/api/v2/multiplier?${qs.toString()}`);
      const data = await res.json();
      if (seq !== requestSeqRef.current) return;
      if (data.success) {
        const incoming = data.campaigns || [];
        let nextCampaigns = incoming;
        if (append) {
          const seen = new Set(campaignsRef.current.map(c => c.id));
          nextCampaigns = [...campaignsRef.current, ...incoming.filter(c => !seen.has(c.id))];
        }
        campaignsRef.current = nextCampaigns;
        setCampaigns(nextCampaigns);
        setTotalCampaigns(Number(data.pagination?.total ?? nextCampaigns.length));
        setHasMoreCampaigns(Boolean(data.pagination?.hasMore));
        setIsSchedulerActive(data.isSchedulerActive);
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (append) {
        loadingMoreRef.current = false;
        setLoadingMoreCampaigns(false);
      } else if (!isPoll) {
        setLoadingTasks(false);
      }
    }
  };

  const pollLogs = async () => {
    try {
      const res = await fetch(`/api/system-logs?type=multiplier&t=${Date.now()}`);
      const text = await res.text();
      setTerminalLogs(text);
    } catch (_) {}
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSubmitting(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/v2/contentflow-studio/assets', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.success) {
        setProductRefImage(data.filePath);
        setProductFilenameDeclare(data.fileName);
        showToast('Foto produk berhasil diunggah.');
      } else {
        showToast(data.error || 'Gagal mengunggah foto.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (combinationRows.length === 0) {
      showToast('Tabel tinjauan kombinasi kosong. Silakan buat tinjauan kombinasi terlebih dahulu.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const isPureStory = campaignType === 'editorial' ||
                          workflowMode === 'one_blueprint_multi_angle' ||
                          workflowMode === 'multi_blueprint_one_angle' ||
                          (combinationRows.length > 0 && combinationRows.every(r => r.campaign_type === 'pure_storytelling'));

      const dbProduct = targetProductId ? products.find(p => p.id === targetProductId) : null;
      const dbPhotoUrl = dbProduct ? resolveCampaignProductPhotoPath(dbProduct) : null;

      const cleanCampaignName = campaignName.trim() || `[ MULTIPLIER ] - ${accountName ? accountName + ' - ' : ''}${editorialTopic.trim() || 'Kampanye Multiplier'}`;
      const targetInitialStatus = submitMode === 'draft' ? 'draft' : 'pending_resolution';

      const payload = {
        mode: workflowMode,
        campaign_name: cleanCampaignName,
        brand_profile_id: selectedBrandId || null,
        account_name: accountName || null,
        initial_status: targetInitialStatus,
        status: targetInitialStatus,
        rows: combinationRows.map(row => ({
          deconstruct_asset_id: row.deconstruct_asset_id,
          target_product_id: row.target_product_id,
          target_product_url: row.target_product_url,
          affiliate_url: row.affiliate_url,
          campaign_name: cleanCampaignName,
          brand_profile_id: selectedBrandId || null,
          account_name: accountName || null,
          campaign_type: row.campaign_type || (isPureStory ? 'pure_storytelling' : 'product_campaign'),
          status: targetInitialStatus,
          editorial_topic: row.editorial_topic || editorialTopic.trim(),
          editorial_outro: row.editorial_outro || editorialOutro.trim(),
          angle_title: row.angle_title || row.editorial_topic || '',
          hook_type: row.hook_type || '',
          hook_text: row.hook_text || '',
          target_persona: row.target_persona || '',
          emotional_trigger: row.emotional_trigger || '',
          cta_type: row.cta_type || '',
          category_cep: row.category_cep || '',
          ws_matrix: row.ws_matrix || '',
          strategic_archetype: row.strategic_archetype || '',
          core_problem: row.core_problem || '',
          niche_kb_name: row.niche_kb_name || selectedNicheKb || ''
        })),
        vso_config_json: JSON.stringify({
          narrativeMode, visualStyle, recipe_visual_style: recipeVisualStyle, targetAi, videoModel, clipDuration, aspectRatio, faceVisibility, wordsPerClip,
          isVsoActive,
          characterConcept: isVsoActive && visualIdentity?.preset_id === 'custom' ? (visualIdentity.visual_overrides_json?.character_concept || characterConcept) : characterConcept,
          subjectDemographic: (isVsoActive && visualIdentity?.preset_id && visualIdentity.preset_id !== 'custom' && visualIdentity.preset_id !== 'inline') ? 'preset_bound' : (isVsoActive && visualIdentity?.preset_id === 'custom' ? (visualIdentity.visual_overrides_json?.subject_demographic || subjectDemographic) : subjectDemographic),
          wardrobeStyle: (isVsoActive && visualIdentity?.preset_id && visualIdentity.preset_id !== 'custom' && visualIdentity.preset_id !== 'inline') ? 'preset_bound' : (isVsoActive && visualIdentity?.preset_id === 'custom' ? (visualIdentity.visual_overrides_json?.wardrobe_style || wardrobeStyle) : wardrobeStyle),
          wardrobeStyleCustom: isVsoActive && visualIdentity?.preset_id === 'custom' ? (visualIdentity.visual_overrides_json?.wardrobe_style_custom || wardrobeStyleCustom) : wardrobeStyleCustom,
          lightingStyle: (isVsoActive && visualIdentity?.preset_id && visualIdentity.preset_id !== 'custom' && visualIdentity.preset_id !== 'inline') ? 'preset_bound' : (isVsoActive && visualIdentity?.preset_id === 'custom' ? (visualIdentity.visual_overrides_json?.lighting_style || lightingStyle) : lightingStyle),
          lightingStyleCustom: isVsoActive && visualIdentity?.preset_id === 'custom' ? (visualIdentity.visual_overrides_json?.lighting_style_custom || lightingStyleCustom) : lightingStyleCustom,
          visualIdentity,
          visual_identity_preset_id: isVsoActive ? visualIdentity?.preset_id : null,
          visual_identity_inline_config: isVsoActive && visualIdentity?.preset_id === 'inline' ? visualIdentity.inline_config : null,
          visual_overrides_json: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json : null
        }),
        bridging_config_json: JSON.stringify({
          campaign_name: cleanCampaignName,
          account_name: accountName || null,
          brandName: accountName || null,
          brand_profile_id: selectedBrandId || null,
          campaign_type: isPureStory ? 'pure_storytelling' : 'product_campaign',
          isBridgingActive: isPureStory ? false : isBridgingActive,
          targetClipsCount, bridgeAtClip, bridgeDurationClips,
          bridge_segments: isPureStory ? [] : bridgeSegments,
          promotionStyle, bridgingMode, bridging_mode: bridgingMode, voProductMention,
          vo_product_mention: voProductMention,
          manualProductName: isPureStory ? '' : manualProductName,
          manualProductDesc: isPureStory ? '' : manualProductDesc,
          manualProductUsp: isPureStory ? '' : manualProductUsp,
          productUrl: isPureStory ? '' : productUrl,
          visualMode,
          editorialTopic: editorialTopic.trim(),
          editorialOutro: editorialOutro.trim(),
          generate_recipe: generateRecipe ? 1 : 0
        }),
        audio_config_json: JSON.stringify({
          campaignName: cleanCampaignName,
          accountName: accountName || null,
          brandProfileId: selectedBrandId || null,
          audioEngineMode, noVoAudioBed, onScreenTextMode,
          enableTts: audioEngineMode === 'minimax_tts' && Boolean(enableTts), voiceProvider, voicePersona, voiceSpeed, voiceVolume, ttsModelQuality,
          enableGlabs, enableFfmpeg, targetLanguage, ffmpegSyncOption, syncMode,
          ffmpegVideoScale, ffmpegSfxVolume, ffmpegBgmVolume, enableSocialPost,
          nextcloudParentFolder, targetDemographic, targetDemographicCustom, aiDirective,
          mandatoryOutroLine: editorialOutro.trim() || mandatoryOutroLine, customInstruction,
          enableAudioSegment, sfxSetting
        }),
        enable_vo_audit: enableVoAudit ? 1 : 0,
        generate_recipe: generateRecipe ? 1 : 0,
        product_ref_image_path: isPureStory ? null : (dbPhotoUrl || productRefImage)
      };

      if (captureMode) { await onCapture(payload); return; }
      const res = await fetch('/api/v2/multiplier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || (submitMode === 'draft' ? 'Kampanye Multiplier berhasil disimpan sebagai Draft!' : 'Kampanye Multiplier baru berhasil didaftarkan!'));
        setShowConfigForm(false);
        setProductUrl('');
        setAffiliateUrl('');
        setMassUrlsText('');
        setProductRefImage(null);
        setSelectedBlueprintIds([]);
        setSelectedProductIds([]);
        setCombinationRows([]);
        if (!captureMode) fetchTasks();
      } else {
        showToast(data.error || 'Gagal mendaftarkan kampanye.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleGlobalScheduler = async () => {
    try {
      const res = await fetch('/api/v2/multiplier', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_scheduler' })
      });
      const data = await res.json();
      if (data.success) {
        setIsSchedulerActive(data.isActive);
        showToast(`Status Scheduler berhasil diubah menjadi: ${data.isActive ? 'AKTIF' : 'NONAKTIF'}`);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleStatus = async (campaign) => {
    let action = 'resume';
    if (campaign.status === 'running') {
      action = 'pause';
    } else if (campaign.status === 'failed') {
      action = 'retry_failed';
    }

    try {
      const res = await fetch('/api/v2/multiplier', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, batchId: campaign.id })
      });
      const data = await res.json();
      if (data.success) {
        const msg = action === 'pause'
          ? 'Berhasil menjeda kampanye'
          : (action === 'retry_failed' ? 'Berhasil memicu ulang tugas yang gagal' : 'Berhasil melanjutkan kampanye');
        showToast(msg);
        if (!captureMode) fetchTasks();
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleStartCampaign = async (batchId) => {
    try {
      const res = await fetch('/api/v2/multiplier', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start_campaign', batchId })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Kampanye berhasil dijalankan secara sekuensial!');
        if (!captureMode) fetchTasks();
      } else {
        showToast(data.error || 'Gagal menjalankan kampanye.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteCampaign = async (batchId) => {
    if (!confirm('Apakah Anda yakin ingin menghapus seluruh kampanye beserta tugas di dalamnya?')) return;
    try {
      const res = await fetch(`/api/v2/multiplier?batchId=${batchId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Kampanye berhasil dihapus.');
        if (!captureMode) fetchTasks();
      } else {
        showToast(data.error || 'Gagal menghapus kampanye.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filteredCampaigns = campaigns;


  function validateStudioStep(step) {
    if (step===0 && !combinationRows.length) { showToast('Buat tinjauan kombinasi terlebih dahulu sebelum melanjutkan.','error'); return false; }
    if (step===0 && combinationRows.length>20) { showToast('Maksimum 20 kombinasi per submit sesuai menu Multiplier.','error'); return false; }
    return true;
  }

const canonicalConfigurationForm0 = (<form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column' }}>{captureMode && studioStep === 0 && (<div style={{ display: 'flex', gap: 6, background: 'var(--overlay-subtle)', padding: 3, borderRadius: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('one_blueprint_multi_angle');
                      setCampaignType('editorial');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'one_blueprint_multi_angle' ? "var(--action-primary)" : 'transparent',
                      color: workflowMode === 'one_blueprint_multi_angle' ? "var(--text-primary)" : 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 700, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    🎯 1 BP → Multi Angle (Non-Produk)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('multi_blueprint_one_angle');
                      setCampaignType('editorial');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'multi_blueprint_one_angle' ? "var(--action-primary)" : 'transparent',
                      color: workflowMode === 'multi_blueprint_one_angle' ? "var(--text-primary)" : 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 700, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    🔄 Multi BP → 1 Angle (Non-Produk)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('multi_blueprint_one_product');
                      setCampaignType('product');
                      setProductionMode('single');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'multi_blueprint_one_product' ? 'var(--accent)' : 'transparent',
                      color: 'var(--text-primary)', fontSize: '0.72rem', fontWeight: 600, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    🛍️ Multi BP → 1 Produk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('one_blueprint_multi_product');
                      setCampaignType('product');
                      setProductionMode('mass');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'one_blueprint_multi_product' ? 'var(--accent)' : 'transparent',
                      color: 'var(--text-primary)', fontSize: '0.72rem', fontWeight: 600, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    📦 1 BP → Multi Produk
                  </button>
                </div>)}

              {/* 1. Blueprint Card Picker with Search */}
              {(!captureMode || studioStep === 0) && (<div style={{ padding: 24, borderBottom: '1px solid var(--border)' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                    📹 Pilih Blueprint Video Target ({workflowMode === 'multi_blueprint_one_product' || workflowMode === 'multi_blueprint_one_angle' ? 'Bisa Pilih Banyak' : 'Pilih Satu'})
                  </label>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12, marginTop: 8 }}>
                    <input
                      type="text"
                      className="form-input"
                      style={{ fontSize: '0.8rem', flex: '2 1 220px' }}
                      placeholder="🔍 Cari blueprint berdasarkan URL, niche, tags, resume..."
                      value={assetSearchQuery}
                      onChange={e => setAssetSearchQuery(e.target.value)}
                    />
                    <select
                      className="form-input"
                      style={{ fontSize: '0.8rem', flex: '1 1 130px' }}
                      value={nicheFilter}
                      onChange={e => setNicheFilter(e.target.value)}
                    >
                      <option value="">-- Semua Niche --</option>
                      {niches.map(n => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter Brand Fit Blueprint"
                      className="form-input"
                      style={{ fontSize: '0.8rem', flex: '1 1 130px' }}
                      value={bpMatchBrandFilter}
                      onChange={e => {
                        const val = e.target.value;
                        setBpMatchBrandFilter(val);
                        fetchAssets(assetSearchQuery, nicheFilter, val, bpMatchRoleFilter);
                      }}
                    >
                      <option value="">-- Brand Fit --</option>
                      {brandProfiles.map(b => (
                        <option key={b.id} value={b.id}>{b.brand_name}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter Jenis Bridging Blueprint"
                      className="form-input"
                      style={{ fontSize: '0.8rem', flex: '1 1 130px' }}
                      value={bpMatchRoleFilter}
                      onChange={e => {
                        const val = e.target.value;
                        setBpMatchRoleFilter(val);
                        fetchAssets(assetSearchQuery, nicheFilter, bpMatchBrandFilter, val);
                      }}
                    >
                      <option value="">-- Semua Bridging --</option>
                      <option value="alat_dapur">Alat Dapur</option>
                      <option value="bahan_resep">Bahan Resep</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => fetchAssets(assetSearchQuery, nicheFilter, bpMatchBrandFilter, bpMatchRoleFilter)}
                      className="btn btn-secondary"
                      style={{ fontSize: '0.8rem', padding: '6px 14px' }}
                    >
                      Cari
                    </button>
                  </div>

                  {loadingAssets ? (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                      <div className="spinner" style={{ width: 24, height: 24, margin: '0 auto 8px' }}></div>
                      Memuat blueprint...
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, maxHeight: '350px', overflowY: 'auto', padding: 8, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface-interactive)' }}>
                      {assets.map(a => {
                        const isMultiBp = workflowMode === 'multi_blueprint_one_product' || workflowMode === 'multi_blueprint_one_angle';
                        const isSelected = isMultiBp
                          ? selectedBlueprintIds.includes(a.id)
                          : selectedAssetId === a.id;

                        const handleToggle = () => {
                          if (isMultiBp) {
                            setSelectedBlueprintIds(prev =>
                              prev.includes(a.id) ? prev.filter(id => id !== a.id) : [...prev, a.id]
                            );
                          } else {
                            setSelectedAssetId(a.id);
                            fetchExcludedHistory(a.id);
                          }
                        };

                        const shortUrl = a.source_url ? (a.source_url.length > 25 ? a.source_url.replace(/https?:\/\/(www\.)?/, '').substring(0, 22) + '...' : a.source_url.replace(/https?:\/\/(www\.)?/, '')) : 'Source URL';

                        return (
                          <div
                            key={a.id}
                            onClick={handleToggle}
                            style={{
                              background: isSelected ? 'var(--status-info-soft)' : 'var(--bg-card)',
                              border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`,
                              borderRadius: 8,
                              padding: 14,
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: 10,
                              transition: 'all 0.2s ease',
                              boxShadow: isSelected ? "0 0 10px var(--surface-interactive)" : 'none'
                            }}
                          >
                            <div style={{ display: 'flex', justify: 'space-between', alignItems: 'flex-start', gap: 6, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                                <span style={{ fontSize: '0.62rem', background: "var(--surface-interactive)", padding: '2px 6px', borderRadius: 4, textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>
                                  niche: {a.niche || 'General'}
                                </span>
                                {a.is_food_safe === false && (
                                  <span style={{ fontSize: '0.62rem', background: 'var(--status-danger-soft)', color: 'var(--status-danger)', padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                                    Non-Pangan
                                  </span>
                                )}
                                {a.match_summary && Object.keys(a.match_summary).length > 0 && (() => {
                                  const firstEntry = Object.entries(a.match_summary)[0];
                                  return firstEntry ? (
                                    <span style={{ fontSize: '0.62rem', background: 'var(--status-info-soft)', color: 'var(--status-info)', padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                                      {firstEntry[0]}: {firstEntry[1].alat_dapur || 0} Alat · {firstEntry[1].bahan_resep || 0} Bahan
                                    </span>
                                  ) : null;
                                })()}
                              </div>
                              <div style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid var(--border)', background: isSelected ? 'var(--accent)' : 'transparent', display: 'flex', alignItems: 'center', justify: 'center', fontSize: '0.6rem', color: "var(--text-primary)", fontWeight: 'bold' }}>
                                {isSelected && '✓'}
                              </div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                {a.original_caption || 'Blueprint s/d ' + a.id}
                              </div>
                              {a.source_url && (
                                <a
                                  href={a.source_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={e => e.stopPropagation()}
                                  style={{ fontSize: '0.72rem', color: 'var(--accent-light)', textDecoration: 'underline', marginTop: 4, display: 'inline-block' }}
                                >
                                  {shortUrl} ➔
                                </a>
                              )}
                              {a.viral_pattern_summary && (
                                <div
                                  title={a.viral_pattern_summary}
                                  style={{
                                    fontSize: '0.74rem',
                                    color: 'var(--text-secondary)',
                                    background: "var(--surface-interactive)",
                                    padding: '6px 8px',
                                    borderRadius: 4,
                                    borderLeft: '3px solid var(--accent)',
                                    marginTop: 8,
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    lineHeight: '1.4',
                                    cursor: 'help'
                                  }}
                                >
                                  🧠 Insights: {a.viral_pattern_summary}
                                </div>
                              )}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.68rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)', paddingTop: 8, marginTop: 4 }}>
                              <span>📋 {a.original_storyboard_json ? JSON.parse(a.original_storyboard_json).length : 0} adegan | ⏱️ {a.duration_seconds || '0'}s</span>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setSelectedBlueprintForModal(a);
                                }}
                                style={{ background: 'transparent', border: 'none', color: 'var(--accent-light)', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                              >
                                🔍 Detail Blueprint
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>)}

              {/* 2. Campaign Type & Target Content */}
              {(!captureMode || studioStep === 0) && (<div style={{ padding: 24, borderBottom: '1px solid var(--border)' }}>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem', display: 'block', marginBottom: 12 }}>
                  🎯 2. Tipe Kampanye & Target Konten
                </label>

                {/* Campaign Mode Switcher */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  <div
                    onClick={() => setCampaignType('editorial')}
                    style={{
                      background: campaignType === 'editorial' ? 'var(--status-neutral-soft)' : 'var(--surface-raised)',
                      border: `2px solid ${campaignType === 'editorial' ? 'var(--status-neutral)' : 'var(--border-subtle)'}`,
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 14px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <input
                      type="radio"
                      name="campaignTypeChoice"
                      checked={campaignType === 'editorial'}
                      onChange={() => setCampaignType('editorial')}
                      style={{ marginTop: 3, accentColor: 'var(--status-neutral)', cursor: 'pointer' }}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>✨ Tanpa Produk (Pure Storytelling)</strong>
                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', background: 'var(--status-neutral-soft)', color: 'var(--status-neutral)', borderRadius: 4, fontWeight: 700 }}>RE Formula</span>
                      </div>
                      <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.35 }}>
                        Remake narasi, edukasi, atau kisah reflektif tanpa jualan produk. Memakai formula viral RE Campaign.
                      </p>
                    </div>
                  </div>

                  <div
                    onClick={() => setCampaignType('product')}
                    style={{
                      background: campaignType === 'product' ? 'var(--status-info-soft)' : 'var(--surface-raised)',
                      border: `2px solid ${campaignType === 'product' ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 14px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <input
                      type="radio"
                      name="campaignTypeChoice"
                      checked={campaignType === 'product'}
                      onChange={() => setCampaignType('product')}
                      style={{ marginTop: 3, accentColor: 'var(--action-primary)', cursor: 'pointer' }}
                    />
                    <div>
                      <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)', display: 'block', marginBottom: 2 }}>📦 Promosi Produk (Product Bridging)</strong>
                      <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.35 }}>
                        Menyisipkan produk jualan (Shopee/Tokopedia/Affiliate) pada klip pivot dengan Sandwich Protocol.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Editorial / Non-Product Dynamic AI Angle Generator Panel */}
                {campaignType === 'editorial' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 16, background: 'var(--surface-interactive)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>

                    {/* Header Info */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: '1.1rem' }}>🌟</span>
                        <div>
                          <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                            {workflowMode === 'multi_blueprint_one_angle' ? 'Cross-Blueprint Formula Synthesis (Multi BP → 1 Angle)' : 'Dynamic AI Angle Generator (1 BP → Multi Angle)'}
                          </strong>
                          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0 }}>
                            Monetisasi Organik FB Reels / In-Stream Ads dengan variasi sudut pandang unik tanpa jualan produk fisik.
                          </p>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.7rem', padding: '3px 8px', background: 'var(--status-success-soft)', color: 'var(--status-success)', borderRadius: 4, fontWeight: 700, border: '1px solid var(--status-success)' }}>
                        🛡️ Anti-Duplication Active
                      </span>
                    </div>

                    {/* Controls: Niche KB & Angle Count */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.76rem', fontWeight: 600 }}>📚 Knowledge Base Konteks Niche:</label>
                        <select
                          className="form-input"
                          value={selectedNicheKb}
                          onChange={e => setSelectedNicheKb(e.target.value)}
                          style={{ fontSize: '0.78rem', background: 'var(--input-bg)' }}
                        >
                          {availableNicheKBs.length > 0 ? (
                            availableNicheKBs.map(kb => (
                              <option key={kb.file} value={kb.file}>{kb.label}</option>
                            ))
                          ) : (
                            <>
                              <option value="HERBAL_CONTENT_KB.md">🌿 Resep Herbal & Jamu Tradisional</option>
                              <option value="Food Styling & Photography KB.md">🍳 Food Styling & Kuliner</option>
                              <option value="KITCHEN_CONTENT_KB.md">🔪 Dapur & Rumah Tangga</option>
                              <option value="HOME_IMPROVEMENT_KB.md">🏠 Perbaikan Rumah & DIY</option>
                              <option value="ISLAMIC_HISTORY_CONTENT_KB.md">🕌 Kisah Sejarah Islam</option>
                              <option value="HISTORY_CONTENT_KB.md">📜 Sejarah Umum</option>
                              <option value="PET_CONTENT_KB.md">🐾 Hewan Peliharaan</option>
                            </>
                          )}
                        </select>
                      </div>

                      {workflowMode !== 'multi_blueprint_one_angle' && (
                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.76rem', fontWeight: 600 }}>🔢 Jumlah Angle Dinamis (3 – 20):</label>
                          <select
                            className="form-input"
                            value={angleCount}
                            onChange={e => setAngleCount(Number(e.target.value))}
                            style={{ fontSize: '0.78rem', background: 'var(--input-bg)' }}
                          >
                            <option value={3}>3 Sudut Pandang (Quick Test)</option>
                            <option value={5}>5 Sudut Pandang (Standard Viral Pack)</option>
                            <option value={7}>7 Sudut Pandang (Deep Matrix)</option>
                            <option value={10}>10 Sudut Pandang (Full Saturation)</option>
                            <option value={12}>12 Sudut Pandang (Content Planner 12-Pack)</option>
                            <option value={15}>15 Sudut Pandang (Mega Campaign Pack)</option>
                            <option value={20}>20 Sudut Pandang (Ultra Matrix Pack)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Core Problem Anchor Banner */}
                    {selectedAssetId && (() => {
                      const bp = assets.find(a => a.id === selectedAssetId);
                      const coreProb = bp?.core_problem || (bp?.viral_pattern_summary ? (bp.viral_pattern_summary.match(/(?:terkait|membahas|solusi|masalah|fokus)\s+([^,.]+)/i)?.[1] || bp.viral_pattern_summary.split('.')[0]) : null);
                      return coreProb ? (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          background: "var(--surface-interactive)",
                          border: '1px solid var(--action-primary)',
                          borderRadius: 6,
                          padding: '10px 14px'
                        }}>
                          <span style={{ fontSize: '1.2rem' }}>🎯</span>
                          <div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--action-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                              Masalah Utama Blueprint (Strict Problem Anchor)
                            </div>
                            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>
                              {coreProb}
                            </div>
                          </div>
                        </div>
                      ) : null;
                    })()}

                    {/* Custom Topic Direction / Theme */}
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.76rem', fontWeight: 600 }}>
                        🎯 Arah Tema Khusus / Topik Panduan (Opsional - Biarkan Kosong Agar AI Eksplorasi Penuh):
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        value={customAngleTheme}
                        onChange={e => {
                          setCustomAngleTheme(e.target.value);
                          setEditorialTopic(e.target.value);
                        }}
                        placeholder="Contoh: Fokus pada detoks badan capek, penenang tidur malam, atau penangkal flu musim hujan..."
                        style={{ fontSize: '0.78rem' }}
                      />
                    </div>

                    {/* Anti-Duplication Info Bar */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: 'var(--surface-raised)',
                      padding: '10px 14px',
                      borderRadius: 6,
                      border: '1px solid var(--border-subtle)',
                      flexWrap: 'wrap',
                      gap: 8
                    }}>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>🛡️</span>
                        <span>
                          <strong>Zero-Repetition Active:</strong> Memblokir {excludedHistory.length} sudut pandang riwayat sebelumnya agar konten selalu unik.
                        </span>
                      </div>
                      {excludedHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowExcludedModal(true)}
                          style={{
                            background: 'transparent',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--action-primary)',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: 4,
                            cursor: 'pointer'
                          }}
                        >
                          👁️ Lihat {excludedHistory.length} Riwayat
                        </button>
                      )}
                    </div>

                    {/* Generate Button */}
                    <button
                      type="button"
                      onClick={() => handleGenerateAngles(false)}
                      disabled={generatingAngles}
                      style={{
                        background: "linear-gradient(135deg, var(--action-primary), var(--surface-interactive))",
                        color: "var(--text-primary)",
                        border: 'none',
                        padding: '12px 20px',
                        borderRadius: 6,
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        cursor: generatingAngles ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        boxShadow: "0 4px 12px var(--surface-interactive)",
                        opacity: generatingAngles ? 0.7 : 1
                      }}
                    >
                      {generatingAngles ? (
                        <>
                          <div className="spinner" style={{ width: 16, height: 16 }}></div>
                          <span>Sedang Menganalisis Knowledge Base & Menghasilkan {workflowMode === 'multi_blueprint_one_angle' ? 'Topik' : `${angleCount} Angles`} dengan Gemini AI...</span>
                        </>
                      ) : (
                        <>
                          <span>⚡</span>
                          <span>{generatedAngles.length > 0 ? 'Regenerate Angles Baru dengan Gemini AI' : `Generate ${workflowMode === 'multi_blueprint_one_angle' ? 'Rekomendasi Topik' : `${angleCount} Angles Unik`} dengan Gemini AI`}</span>
                        </>
                      )}
                    </button>

                    {/* Generated Angles List */}
                    {generatedAngles.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, background: 'var(--surface-raised)', padding: '10px 14px', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            📋 Hasil Angles Terpilih ({selectedAngleIds.size} dari {generatedAngles.length}):
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => setSelectedAngleIds(new Set(generatedAngles.map(a => a.angle_id)))}
                              style={{ background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.7rem', padding: '3px 8px', borderRadius: 4, cursor: 'pointer' }}
                            >
                              ✅ Pilih Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedAngleIds(new Set())}
                              style={{ background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.7rem', padding: '3px 8px', borderRadius: 4, cursor: 'pointer' }}
                            >
                              ❌ Hapus Semua
                            </button>
                            {workflowMode !== 'multi_blueprint_one_angle' && (
                              <button
                                type="button"
                                onClick={() => handleGenerateAngles(true)}
                                disabled={generatingAngles}
                                style={{ background: 'var(--surface)', border: '1px solid var(--action-primary)', color: 'var(--action-primary)', fontSize: '0.7rem', fontWeight: 600, padding: '3px 8px', borderRadius: 4, cursor: 'pointer' }}
                              >
                                ➕ Tambah 3 Angle Lagi
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Angle Cards Grid */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {generatedAngles.map((ang, aIdx) => {
                            const isChecked = selectedAngleIds.has(ang.angle_id);
                            return (
                              <div
                                key={ang.angle_id || aIdx}
                                style={{
                                  background: isChecked ? "var(--status-info-soft)" : 'var(--surface-raised)',
                                  border: `1px solid ${isChecked ? "var(--action-primary)" : 'var(--border-subtle)'}`,
                                  borderRadius: 8,
                                  padding: 14,
                                  display: 'flex',
                                  gap: 12,
                                  alignItems: 'flex-start',
                                  transition: 'all 0.2s'
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setSelectedAngleIds(prev => {
                                      const next = new Set(prev);
                                      if (next.has(ang.angle_id)) next.delete(ang.angle_id);
                                      else next.add(ang.angle_id);
                                      return next;
                                    });
                                  }}
                                  style={{ marginTop: 3, width: 16, height: 16, accentColor: "var(--action-primary)", cursor: 'pointer' }}
                                />
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                      {aIdx + 1}. {ang.title}
                                    </span>
                                    <span style={{ fontSize: '0.68rem', padding: '2px 6px', background: 'var(--action-primary)', color: "var(--text-primary)", borderRadius: 4, fontWeight: 600 }}>
                                      {ang.estimated_retention || 'High Retention'}
                                    </span>
                                  </div>

                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: '0.7rem' }}>
                                    <span style={{ padding: '2px 6px', background: 'var(--accent)', color: "var(--on-accent)", borderRadius: 4, fontWeight: 600 }}>
                                      🎯 Hook: {ang.hook_type}
                                    </span>
                                    <span style={{ padding: '2px 6px', background: 'var(--status-info-soft)', color: 'var(--status-info)', borderRadius: 4, fontWeight: 600 }}>
                                      👤 Target: {ang.target_persona}
                                    </span>
                                    <span style={{ padding: '2px 6px', background: 'var(--status-warning-soft)', color: 'var(--status-warning)', borderRadius: 4, fontWeight: 600 }}>
                                      🗣️ {ang.recommended_voice}
                                    </span>
                                  </div>

                                  <div style={{ background: 'var(--surface)', padding: 10, borderRadius: 6, border: '1px solid var(--border-subtle)', fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    <div>
                                      <strong style={{ color: 'var(--accent)' }}>🎙️ Hook 0-3s:</strong>
                                      <span style={{ color: 'var(--text-primary)', marginLeft: 6 }}>"{ang.hook_text}"</span>
                                    </div>
                                    {ang.vo_preview && (
                                      <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.72rem' }}>
                                        Lanjutan: "{ang.vo_preview}"
                                      </div>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, paddingTop: 4, borderTop: '1px solid var(--border-subtle)', fontSize: '0.7rem' }}>
                                      <span><strong>Emosi:</strong> {ang.emotional_trigger}</span>
                                      <span style={{ color: 'var(--status-success)', fontWeight: 600 }}>CTA: {ang.cta_type}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Button to Apply to Combinations Table */}
                        <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={generateCombinationRows}
                            className="btn btn-primary"
                            style={{ fontSize: '0.82rem', padding: '8px 18px', fontWeight: 700 }}
                          >
                            ➕ Terapkan {selectedAngleIds.size} Angle Terpilih ke Tabel Tinjauan
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Manual Fallback Inputs */}
                    <div style={{ marginTop: 4, paddingTop: 10, borderTop: '1px dashed var(--border-subtle)' }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                          ✍️ Atau Tulis Manual Pesan Moral / Closing Outro (Opsional):
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          value={editorialOutro}
                          onChange={e => setEditorialOutro(e.target.value)}
                          placeholder="Contoh: Semoga harimu lebih tenang. Komen MAU dan share ke temanmu ya!"
                          style={{ fontSize: '0.78rem' }}
                        />
                      </div>
                    </div>

                  </div>
                )}

                {/* Product Selection Panel */}
                {campaignType === 'product' && (
                  <div style={{ marginTop: 12 }}>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8rem', display: 'block', marginBottom: 8 }}>
                      Pilih Produk ({workflowMode === 'multi_blueprint_one_product' ? 'Pilih Satu' : 'Bisa Pilih Banyak'})
                    </label>

                {workflowMode === 'multi_blueprint_one_product' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.8rem' }}>
                        <input type="radio" name="bridgingModeM" value="select_existing" checked={bridgingMode === 'select_existing' || bridgingMode === 'visual_only_placement'} onChange={e => setBridgingMode(e.target.value)} />
                        Pilih dari Pustaka
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.8rem' }}>
                        <input type="radio" name="bridgingModeM" value="manual_input" checked={bridgingMode === 'manual_input'} onChange={e => setBridgingMode(e.target.value)} />
                        Tulis Manual
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.8rem' }}>
                        <input type="radio" name="bridgingModeM" value="url_extract" checked={bridgingMode === 'url_extract'} onChange={e => setBridgingMode(e.target.value)} />
                        Ekstrak dari URL
                      </label>
                    </div>

                    {(bridgingMode === 'select_existing' || bridgingMode === 'visual_only_placement') && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(blueprintRecommendations.loading || blueprintRecommendations.alat_dapur.length > 0 || blueprintRecommendations.bahan_resep.length > 0) && (
                          <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--surface-raised)', border: '1px solid var(--border-strong)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              Direkomendasikan untuk Blueprint Ini
                            </div>
                            {blueprintRecommendations.loading ? (
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Memuat rekomendasi produk cocok...</div>
                            ) : (
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                                {[
                                  { key: 'alat_dapur', label: 'Alat Dapur Cocok', items: blueprintRecommendations.alat_dapur, badgeBg: 'var(--status-info-soft)', badgeColor: 'var(--status-info)' },
                                  { key: 'bahan_resep', label: 'Bahan Resep Cocok', items: blueprintRecommendations.bahan_resep, badgeBg: 'var(--status-success-soft)', badgeColor: 'var(--status-success)' }
                                ].map(group => (
                                  <div key={group.key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: group.badgeColor }}>{group.label} ({group.items.length})</span>
                                    {group.items.slice(0, 3).map(rec => {
                                      const activeRec = targetProductId === rec.product_id;
                                      return (
                                        <button
                                          key={rec.id}
                                          type="button"
                                          onClick={() => setTargetProductId(rec.product_id)}
                                          style={{
                                            textAlign: 'left',
                                            padding: '6px 8px',
                                            borderRadius: 'var(--radius-xs)',
                                            background: activeRec ? 'var(--surface-interactive)' : 'var(--surface)',
                                            border: `1px solid ${activeRec ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 6
                                          }}
                                        >
                                          <span style={{ minWidth: 0 }}>
                                            <span style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rec.product_name}</span>
                                            <span style={{ display: 'block', fontSize: '0.67rem', color: 'var(--text-muted)' }}>{rec.match_reason}</span>
                                          </span>
                                          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 6px', borderRadius: 'var(--radius-xs)', background: group.badgeBg, color: group.badgeColor, flexShrink: 0 }}>
                                            {rec.match_score}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 12 }}>
                          <input
                            type="text"
                            placeholder="🔍 Cari produk..."
                            value={productSearchQuery}
                            onChange={e => setProductSearchQuery(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                fetchProducts(productSearchQuery);
                              }
                            }}
                            className="form-input"
                            style={{ fontSize: '0.8rem', flex: 2 }}
                          />
                          <button
                            type="button"
                            onClick={() => fetchProducts(productSearchQuery)}
                            className="btn btn-secondary"
                            style={{ fontSize: '0.8rem', padding: '6px 14px' }}
                          >
                            Cari
                          </button>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, maxHeight: 150, overflowY: 'auto', padding: 10, background: 'var(--surface-interactive)', borderRadius: 6, border: '1px solid var(--border)' }}>
                          {products.map(p => {
                            const isSelected = targetProductId === p.id;
                            const selectProduct = () => {
                              setTargetProductId(isSelected ? '' : p.id);
                            };
                            return (
                              <div key={p.id} onClick={selectProduct} style={{ padding: 8, background: isSelected ? 'var(--status-info-soft)' : 'var(--bg-card)', border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 4, cursor: 'pointer', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
                                  <input type="radio" checked={isSelected} readOnly style={{ pointerEvents: 'none' }} />
                                  <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{p.product_name}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setSelectedProductForModal(p);
                                  }}
                                  style={{ background: 'transparent', border: 'none', color: 'var(--accent-light)', fontSize: '0.72rem', cursor: 'pointer', padding: 0, flexShrink: 0 }}
                                  title="Detail Produk"
                                >
                                  🔍 Detail
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {bridgingMode === 'url_extract' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                        <div className="form-group">
                          <label className="form-label">URL Detail Produk Tokopedia/Shopee</label>
                          <input type="url" value={productUrl} onChange={e => setProductUrl(e.target.value)} placeholder="https://shopee.co.id/product-name" className="form-input" />
                        </div>
                        <div className="form-group">
                          <label className="form-label">URL Affiliate Rekomendasi (Opsional)</label>
                          <input type="url" value={affiliateUrl} onChange={e => setAffiliateUrl(e.target.value)} placeholder="https://shope.ee/xxxxx" className="form-input" />
                        </div>
                      </div>
                    )}

                    {bridgingMode === 'manual_input' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div className="form-group">
                          <label className="form-label">Nama Produk</label>
                          <input type="text" value={manualProductName} onChange={e => setManualProductName(e.target.value)} placeholder="Nama produk jualan" className="form-input" />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                          <div className="form-group">
                            <label className="form-label">Deskripsi USP Produk</label>
                            <textarea value={manualProductDesc} onChange={e => setManualProductDesc(e.target.value)} placeholder="Keunggulan produk jualan Anda" className="form-input" rows={2} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">Keywords / Hashtags Produk</label>
                            <input type="text" value={manualProductUsp} onChange={e => setManualProductUsp(e.target.value)} placeholder="Contoh: cokelat, sehat, organik" className="form-input" />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.8rem' }}>
                        <input type="radio" name="massProductMode" value="select_existing" checked={bridgingMode === 'select_existing' || bridgingMode === 'visual_only_placement'} onChange={e => setBridgingMode(e.target.value)} />
                        Pilih Banyak dari Pustaka
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.8rem' }}>
                        <input type="radio" name="massProductMode" value="url_extract" checked={bridgingMode === 'url_extract'} onChange={e => setBridgingMode(e.target.value)} />
                        Daftar URL Produk Massal
                      </label>
                    </div>

                    {(bridgingMode === 'select_existing' || bridgingMode === 'visual_only_placement') && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(blueprintRecommendations.loading || blueprintRecommendations.alat_dapur.length > 0 || blueprintRecommendations.bahan_resep.length > 0) && (
                          <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--surface-raised)', border: '1px solid var(--border-strong)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              Direkomendasikan untuk Blueprint Ini
                            </div>
                            {blueprintRecommendations.loading ? (
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Memuat rekomendasi produk cocok...</div>
                            ) : (
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                                {[
                                  { key: 'alat_dapur', label: 'Alat Dapur Cocok', items: blueprintRecommendations.alat_dapur, badgeBg: 'var(--status-info-soft)', badgeColor: 'var(--status-info)' },
                                  { key: 'bahan_resep', label: 'Bahan Resep Cocok', items: blueprintRecommendations.bahan_resep, badgeBg: 'var(--status-success-soft)', badgeColor: 'var(--status-success)' }
                                ].map(group => (
                                  <div key={group.key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: group.badgeColor }}>{group.label} ({group.items.length})</span>
                                    {group.items.slice(0, 3).map(rec => {
                                      const activeRec = targetProductId === rec.product_id;
                                      return (
                                        <button
                                          key={rec.id}
                                          type="button"
                                          onClick={() => setTargetProductId(rec.product_id)}
                                          style={{
                                            textAlign: 'left',
                                            padding: '6px 8px',
                                            borderRadius: 'var(--radius-xs)',
                                            background: activeRec ? 'var(--surface-interactive)' : 'var(--surface)',
                                            border: `1px solid ${activeRec ? 'var(--action-primary)' : 'var(--border-subtle)'}`,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 6
                                          }}
                                        >
                                          <span style={{ minWidth: 0 }}>
                                            <span style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rec.product_name}</span>
                                            <span style={{ display: 'block', fontSize: '0.67rem', color: 'var(--text-muted)' }}>{rec.match_reason}</span>
                                          </span>
                                          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 6px', borderRadius: 'var(--radius-xs)', background: group.badgeBg, color: group.badgeColor, flexShrink: 0 }}>
                                            {rec.match_score}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 12 }}>
                          <input
                            type="text"
                            placeholder="🔍 Cari produk..."
                            value={productSearchQuery}
                            onChange={e => setProductSearchQuery(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                fetchProducts(productSearchQuery);
                              }
                            }}
                            className="form-input"
                            style={{ fontSize: '0.8rem', flex: 2 }}
                          />
                          <button
                            type="button"
                            onClick={() => fetchProducts(productSearchQuery)}
                            className="btn btn-secondary"
                            style={{ fontSize: '0.8rem', padding: '6px 14px' }}
                          >
                            Cari
                          </button>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, maxHeight: 150, overflowY: 'auto', padding: 10, background: 'var(--surface-interactive)', borderRadius: 6, border: '1px solid var(--border)' }}>
                          {products.map(p => {
                            const isSelected = selectedProductIds.includes(p.id);
                            const toggleProduct = () => {
                              setSelectedProductIds(prev =>
                                prev.includes(p.id) ? prev.filter(id => id !== p.id) : [...prev, p.id]
                              );
                            };
                            return (
                              <div key={p.id} onClick={toggleProduct} style={{ padding: 8, background: isSelected ? 'var(--status-info-soft)' : 'var(--bg-card)', border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 4, cursor: 'pointer', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
                                  <input type="checkbox" checked={isSelected} readOnly style={{ pointerEvents: 'none' }} />
                                  <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{p.product_name}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setSelectedProductForModal(p);
                                  }}
                                  style={{ background: 'transparent', border: 'none', color: 'var(--accent-light)', fontSize: '0.72rem', cursor: 'pointer', padding: 0, flexShrink: 0 }}
                                  title="Detail Produk"
                                >
                                  🔍 Detail
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {bridgingMode === 'url_extract' && (
                      <div className="form-group">
                        <label className="form-label">Daftar URL Produk Massal (Satu URL per Baris, Format: `url_produk|url_affiliate_opsional`)</label>
                        <textarea
                          className="form-input"
                          rows={4}
                          value={massUrlsText}
                          onChange={e => setMassUrlsText(e.target.value)}
                          placeholder="https://tokopedia.com/product-a|https://tokopedia.link/aff-a&#10;https://shopee.co.id/product-b"
                          style={{ fontFamily: 'monospace' }}
                        />
                      </div>
                    )}
                  </div>
                )}
                </div>
              )}

                <div style={{ marginTop: 16 }}>
                  <button type="button" onClick={generateCombinationRows} className="btn btn-secondary" style={{ width: '100%', padding: '10px 14px', fontWeight: 700 }}>
                    ⚡ Buat Tabel Tinjauan Kombinasi (Review Table)
                  </button>
                </div>
              </div>)}

              {/* 3. Combination Review Table */}
              {(!captureMode || studioStep === 0) && (combinationRows.length > 0 && (
                <div style={{ padding: 24, borderBottom: '1px solid var(--border)' }}>
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem', display: 'block', marginBottom: 8 }}>
                    📋 Tinjauan Kombinasi Kampanye Yang Akan Dibuat ({combinationRows.length} Baris)
                  </label>
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
                    <table className="ideas-table" style={{ width: '100%', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--overlay-subtle)', borderBottom: '1px solid var(--border)' }}>
                          <th style={{ padding: 8 }}>Blueprint</th>
                          <th style={{ padding: 8 }}>Produk</th>
                          <th style={{ padding: 8 }}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {combinationRows.map((row, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: 8 }}>{row.deconstruct_asset_title}</td>
                            <td style={{ padding: 8 }}>{row.target_product_name}</td>
                            <td style={{ padding: 8 }}>
                              <button
                                type="button"
                                onClick={() => setCombinationRows(prev => prev.filter((_, i) => i !== idx))}
                                style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontWeight: 'bold' }}
                              >
                                Hapus
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              {/* 4. Accordion Configs (OPC Aligned) */}
              <div style={{ display: 'flex', flexDirection: 'column' }}>

                {/* PRESET SELECTOR */}
                {(!captureMode || studioStep === 0) && (<div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', background: "var(--surface-interactive)", display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--accent)' }}>📋 Gunakan Preset:</span>
                    <select
                      value={selectedPresetKey}
                      onChange={(e) => {
                        const key = e.target.value;
                        setSelectedPresetKey(key);
                        const preset = presets.find(p => p.key === key);
                        if (preset) applyPresetToForm(preset);
                      }}
                      className="form-input"
                      style={{ maxWidth: 300, background: 'var(--surface-interactive)', color: 'var(--text-color)', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 12px', outline: 'none' }}
                    >
                      <option value="">-- Buat dari Awal (Tanpa Preset) --</option>
                      {presets.map(p => (
                        <option key={p.key} value={p.key}>{p.label}{p.is_system ? ' (System)' : ''}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPresetLabel('');
                      setNewPresetKey('');
                      setShowPresetSaveModal(true);
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '6px 12px', fontSize: '13px', background: 'var(--surface-interactive)', color: 'var(--text-color)', border: '1px solid var(--border)', borderRadius: '6px', cursor: 'pointer' }}
                  >
                    💾 Simpan Form sebagai Preset
                  </button>
                </div>)}

                {/* Accordion 1: Basic Creative Strategy */}
                {(!captureMode || studioStep === 1) && (<div style={{ borderBottom: '1px solid var(--border)' }}>
                  {!captureMode && (<div
                    onClick={() => setActiveAccordion(activeAccordion === 0 ? -1 : 0)}
                    style={{ padding: '16px 24px', background: activeAccordion === 0 ? 'var(--status-info-soft)' : 'transparent', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>📋 1. Basic Creative Strategy</span>
                    <span>{activeAccordion === 0 ? '▲' : '▼'}</span>
                  </div>)}
                  {activeAccordion === 0 && (
                    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div className="form-group">
                        <label className="form-label">🏷️ Nama Akun (Brand Account)</label>
                        <select
                          className="form-input"
                          value={selectedBrandId}
                          onChange={e => {
                            const matchingProfile = brandProfiles.find(bp => bp.id === e.target.value);
                            const newAcc = matchingProfile?.brand_name || '';
                            setSelectedBrandId(matchingProfile?.id || '');
                            setAccountName(newAcc);
                            const now = new Date();
                            const dateStr = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`;
                            setCampaignName(`[ MULTIPLIER ${dateStr} ] - ${newAcc ? newAcc + ' - ' : ''}`);
                          }}
                        >
                          <option value="">-- Pilih Nama Akun Brand --</option>
                          {brandProfiles.map(bp => (
                            <option key={bp.id} value={bp.id}>{bp.brand_name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Nama Kampanye</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Nama kampanye"
                          value={campaignName}
                          onChange={e => setCampaignName(e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Parent Folder Nextcloud</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="/MAKNA_Assets"
                          value={nextcloudParentFolder}
                          onChange={e => setNextcloudParentFolder(e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Bahasa Naskah Voiceover (Script Language)</label>
                        <select className="form-input" value={targetLanguage} onChange={e => handleLanguageChange(e.target.value)}>
                          <option value="id-ID">🇮🇩 Bahasa Indonesia (Lokal)</option>
                          <option value="en-US">🇺🇸 English (Global / US Market)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">🎯 Target Demografi & Tone Bahasa</label>
                        <select className="form-input" value={targetDemographic} onChange={e => setTargetDemographic(e.target.value)}>
                          {getDemographicOptions(targetLanguage).map(d => (
                            <option key={d.id} value={d.id}>{d.label}</option>
                          ))}
                        </select>
                        {targetDemographic === 'custom' && (
                          <input
                            type="text"
                            className="form-input"
                            style={{ marginTop: 8 }}
                            placeholder={targetLanguage === 'en-US' ? 'Example: Busy college athletes on a budget' : 'Contoh: Mahasiswa Rantau yang Hemat'}
                            value={targetDemographicCustom}
                            onChange={e => setTargetDemographicCustom(e.target.value)}
                          />
                        )}
                      </div>

                      {/* Konfigurasi Audio & Voiceover */}
                      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 14, marginTop: 10, marginBottom: 14 }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--action-primary)', display: 'block', marginBottom: 10 }}>
                          🎙️ Mode Audio &amp; Voiceover
                        </label>
                        <div className="form-group" style={{ marginBottom: 12 }}>
                          <select
                            className="form-input"
                            value={audioEngineMode}
                            onChange={e => {
                              const nextMode = e.target.value;
                              setAudioEngineMode(nextMode);
                              setEnableTts(nextMode === 'minimax_tts');
                            }}
                          >
                            <option value="minimax_tts">🎙️ Mode 1: TTS Voiceover (MiniMax / Gemini)</option>
                            <option value="native_veo">🔊 Mode 2: Native Veo 3.1 Audio</option>
                            <option value="no_vo">🔇 Mode 3: Tanpa VO (ASMR / Visual / Teks Layar)</option>
                          </select>
                        </div>

                        {audioEngineMode === 'no_vo' && (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12, padding: 12, borderRadius: 8, background: 'var(--status-warning-soft)', border: '1px solid var(--status-warning)' }}>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label">Bed Audio Non-VO</label>
                              <select className="form-input" value={noVoAudioBed} onChange={e => setNoVoAudioBed(e.target.value)}>
                                <option value="native_sfx_ambience">SFX &amp; Ambience Ruangan Alami</option>
                                <option value="bgm_only">Musik BGM Saja</option>
                                <option value="native_sfx_plus_bgm">SFX Ruangan + BGM</option>
                                <option value="silent">Senyap Total (Silent)</option>
                              </select>
                            </div>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label">Teks Layar Cerita</label>
                              <select className="form-input" value={onScreenTextMode} onChange={e => setOnScreenTextMode(e.target.value)}>
                                <option value="short_caption_overlay">Aktif — Teks Singkat 3-6 Kata</option>
                                <option value="off">Nonaktif — Visual Murni</option>
                              </select>
                            </div>
                          </div>
                        )}

                        {audioEngineMode === 'minimax_tts' && (
                          <>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                          <div className="form-group">
                            <label className="form-label">Voice Provider</label>
                            <select
                              className="form-input"
                              value={voiceProvider}
                              onChange={e => {
                                setVoiceProvider(e.target.value);
                                setVoicePersona(getDefaultVoicePersona(e.target.value, targetLanguage));
                              }}
                            >
                              <option value="minimax">MiniMax VO Engine (Direkomendasikan)</option>
                              <option value="gemini">Gemini TTS Engine</option>
                            </select>
                          </div>
                          <div className="form-group">
                            <label className="form-label">Voice Persona</label>
                            <select
                              className="form-input"
                              value={voicePersona}
                              onChange={e => setVoicePersona(e.target.value)}
                            >
                              {voiceProvider === 'gemini'
                                ? GEMINI_VOICES.map(v => <option key={v.id} value={v.id}>{v.name} - {v.desc}</option>)
                                : (targetLanguage === 'en-US' ? MINIMAX_ENGLISH_VOICES : MINIMAX_VOICES).map(v => (
                                    <option key={v.id} value={v.id}>{v.name} - {v.desc}</option>
                                  ))
                              }
                            </select>
                          </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 8 }}>
                          <div className="form-group">
                            <label className="form-label">Voice Speed ({voiceSpeed}x)</label>
                            <input
                              type="range"
                              min="0.5"
                              max="2.0"
                              step="0.1"
                              value={voiceSpeed}
                              onChange={e => setVoiceSpeed(parseFloat(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--action-primary)' }}
                            />
                          </div>
                            <div className="form-group">
                              <label className="form-label">Voice Volume ({voiceVolume}x)</label>
                              <input
                                type="range"
                                min="0.0"
                                max="2.0"
                                step="0.1"
                                value={voiceVolume}
                                onChange={e => setVoiceVolume(parseFloat(e.target.value))}
                                style={{ width: '100%', accentColor: 'var(--action-primary)' }}
                              />
                            </div>
                          </div>
                          </>
                        )}
                      </div>

                      <div className="form-group">
                        <label className="form-label">🎙 Audio Segment (per Klip)</label>
                        <select className="form-input" value={enableAudioSegment ? 'enabled' : 'disabled'} onChange={e => setEnableAudioSegment(e.target.value === 'enabled')}>
                          <option value="disabled">❌ Disabled (Default)</option>
                          <option value="enabled">✅ Enabled — Embed Audio Segment per Beat</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">SFX Setting</label>
                        <select className="form-input" value={sfxSetting} onChange={e => setSfxSetting(e.target.value)}>
                          <option value="without_sfx">🔇 Without SFX (Default)</option>
                          <option value="with_sfx">🔊 With SFX</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Audit Kepatuhan Voiceover (TikTok Safe)</label>
                        <select className="form-input" value={enableVoAudit} onChange={e => setEnableVoAudit(Number(e.target.value))}>
                          <option value={0}>❌ No (Tanpa Audit Kepatuhan)</option>
                          <option value={1}>✅ Yes (Audit Kepatuhan & Tampilkan Dua Versi VO)</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 12 }}>
                        <label className="form-label">🍳 Ekstraksi Resep / Racikan (Herbal, Rempah, Kuliner)</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--surface-interactive)', borderRadius: 8, border: '1px solid var(--border-color)' }}>
                          <label className="switch">
                            <input
                              type="checkbox"
                              checked={generateRecipe}
                              onChange={e => setGenerateRecipe(e.target.checked)}
                            />
                            <span className="slider"></span>
                          </label>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-color)' }}>
                            <b>Hasilkan Teks Resep/Racikan Lengkap di Caption Tiap Varian Angle</b>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              AI Gemini akan mengekstrak bahan & takaran, khasiat/manfaat, langkah pembuatan, dan tips dari video, lalu menyajikannya di caption seluruh variasi angle yang digandakan.
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="form-group">
                        <label className="form-label">AI Directive / Guardrail (Staging Override)</label>
                        <textarea
                          className="form-input"
                          style={{ minHeight: 60 }}
                          placeholder="Instruksi kontrol AI internal..."
                          value={aiDirective}
                          onChange={e => setAiDirective(e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Mandatory Outro Line (Staging Override)</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Kalimat wajib di akhir klip voiceover..."
                          value={mandatoryOutroLine}
                          onChange={e => setMandatoryOutroLine(e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Custom Instruction (Opsional)</label>
                        <textarea
                          className="form-input"
                          style={{ minHeight: 80 }}
                          placeholder="Instruksi tambahan untuk Gemini AI..."
                          value={customInstruction}
                          onChange={e => setCustomInstruction(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>)}

                {/* Accordion 2: Aesthetics & Visual Settings */}
                {(!captureMode || studioStep === 2) && (<div style={{ borderBottom: '1px solid var(--border)' }}>
                  {!captureMode && (<div
                    onClick={() => setActiveAccordion(activeAccordion === 1 ? -1 : 1)}
                    style={{ padding: '16px 24px', background: activeAccordion === 1 ? 'var(--status-info-soft)' : 'transparent', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>🎨 2. Aesthetics & Visual Settings</span>
                    <span>{activeAccordion === 1 ? '▲' : '▼'}</span>
                  </div>)}
                  {activeAccordion === 1 && (
                    <div style={{ padding: 24, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                      <div className="form-group">
                        <label className="form-label">Narrative Mode</label>
                        <select className="form-input" value={narrativeMode} onChange={e => setNarrativeMode(e.target.value)}>
                          <option value="Storytelling">Storytelling (Bercerita / Daily-life)</option>
                          <option value="Problem-Solution">Problem-Solution (Masalah & Solusi)</option>
                          <option value="Educational">Educational (Tutorial / Penjelasan Ilmiah)</option>
                          <option value="Direct_Showcase">Direct Showcase (Shopee 2 Klip — Produk di Klip 1)</option>
                          <option value="Pet-Story-Arc">🐾 Pet Story Arc (7-Beat Cartoon Universe)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Aspect Ratio</label>
                        <select className="form-input" value={aspectRatio} onChange={e => setAspectRatio(e.target.value)}>
                          <option value="9:16">9:16 (Vertical TikTok/Reels)</option>
                          <option value="16:9">16:9 (Horizontal YouTube)</option>
                          <option value="1:1">1:1 (Square)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Target AI</label>
                        <select className="form-input" value={targetAi} onChange={e => setTargetAi(e.target.value)}>
                          <option value="Google Veo (8s)">Google Veo (8s)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Video Model</label>
                        <select
                          className="form-input"
                          value={videoModel}
                          onChange={e => {
                            const mod = e.target.value;
                            setVideoModel(mod);
                            if (!isOmniFlashModel(mod) && clipDuration === 10) {
                              setClipDuration(8);
                              setWordsPerClip(getDefaultWordsPerClip(8));
                            }
                          }}
                        >
                          {VIDEO_MODELS.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Durasi per Klip</label>
                        <select
                          className="form-input"
                          value={clipDuration}
                          onChange={e => {
                            const dur = Number(e.target.value);
                            setClipDuration(dur);
                            setWordsPerClip(getDefaultWordsPerClip(dur));
                          }}
                        >
                          <option value={4}>4s per klip</option>
                          <option value={6}>6s per klip</option>
                          <option value={8}>8s per klip (Default)</option>
                          {isOmniFlashModel(videoModel) && (
                            <option value={10}>10s per klip (Khusus Omni Flash 1.2)</option>
                          )}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Face Visibility</label>
                        <select className="form-input" value={faceVisibility} onChange={e => setFaceVisibility(e.target.value)}>
                          <option value="Faceless">Faceless (Tanpa Wajah - Fokus Aksi Tangan)</option>
                          <option value="POV">POV (Sudut Pandang Kamera Utama)</option>
                          <option value="Silhouette">Silhouette (Estetik Siluet)</option>
                          <option value="cartoon_face">Cartoon Face (Kartun Ekspresif)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Jumlah Klip Video (N)</label>
                        <input
                          type="number"
                          className="form-input"
                          min="3"
                          max="10"
                          value={targetClipsCount}
                          onChange={e => setTargetClipsCount(Number(e.target.value))}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Jumlah Kata Per Klip ({clipDuration}s)</label>
                        <select className="form-input" value={wordsPerClip} onChange={e => setWordsPerClip(e.target.value)}>
                          {getWordsPerClipOptions(clipDuration).map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Visual Style</label>
                        <select className="form-input" value={visualStyle} onChange={e => setVisualStyle(e.target.value)}>
                          <option value="Cinematic">Cinematic</option>
                          <option value="UGC">UGC</option>
                          <option value="Macrophotography">Macrophotography</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label" htmlFor="multiplier-recipe-visual-style">Gaya Visual Dapur / Memasak</label>
                        <select
                          id="multiplier-recipe-visual-style"
                          className="form-input"
                          value={recipeVisualStyle}
                          onChange={e => setRecipeVisualStyle(e.target.value)}
                        >
                          <option value="default">Bawaan Multiplier (Standard Framing)</option>
                          <option value="warm_home_close_sequential">Dapur Hangat: Dekat &amp; Runut (ASMR)</option>
                        </select>
                      </div>

                      {recipeVisualStyle === 'warm_home_close_sequential' && (
                        <div
                          className="form-group"
                          style={{
                            gridColumn: 'span 2',
                            padding: '12px 14px',
                            borderRadius: 'var(--radius-sm, 8px)',
                            border: '1px solid var(--action-primary)',
                            background: 'var(--status-success-soft)',
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem',
                            lineHeight: 1.5
                          }}
                        >
                          <strong>Gaya Dapur Hangat Aktif:</strong> Kamera memakai bidikan super dekat Shot A–E (tanpa bidikan lebar), 1 gerakan fisik per klip berurutan, dan unit blender lengkap beserta dudukan mesin &amp; tutup; mendukung baik Voice Over (VO) maupun mode Tanpa VO (ASMR anti-dengung).
                        </div>
                      )}

                      <div className="form-group" style={{ gridColumn: 'span 2' }}>
                        <label className="form-label">Visual Mode</label>
                        <select className="form-input" value={visualMode} onChange={e => setVisualMode(e.target.value)}>
                          <option value="hybrid_lock">Double-Pass Pixel Lock (T2I ➜ I2V) — Presisi Tinggi (Rekomendasi Resep & Produk)</option>
                          <option value="pure_t2v">Pure Text-To-Video (T2V Langsung) — Cepat & Hemat Antrean (1-Pass)</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>)}

                {/* Accordion 3: Product Bridging Settings */}
                {(!captureMode || studioStep === 3) && (<div style={{ borderBottom: '1px solid var(--border)' }}>
                  {!captureMode && (<div
                    onClick={() => setActiveAccordion(activeAccordion === 2 ? -1 : 2)}
                    style={{ padding: '16px 24px', background: activeAccordion === 2 ? 'var(--status-info-soft)' : 'transparent', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>🔌 3. Product Bridging Settings</span>
                    <span>{activeAccordion === 2 ? '▲' : '▼'}</span>
                  </div>)}
                  {activeAccordion === 2 && (
                    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '0.65rem',
                        background: 'var(--surface-raised)',
                        padding: '0.75rem 1rem',
                        borderRadius: 'var(--radius-sm, 8px)',
                        border: '1px solid var(--border-subtle)'
                      }}>
                        <input
                          type="checkbox"
                          id="multiplierAffiliateCheck"
                          checked={isBridgingActive}
                          onChange={e => setIsBridgingActive(e.target.checked)}
                          style={{ width: '18px', height: '18px', accentColor: 'var(--action-primary)', cursor: 'pointer', marginTop: '2px' }}
                        />
                        <div>
                          <label htmlFor="multiplierAffiliateCheck" style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', cursor: 'pointer', display: 'block' }}>
                            🛒 Sertakan Rekomendasi Produk & Affiliate (Shopee FB & Link di Bio)
                          </label>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4, display: 'block', marginTop: '2px' }}>
                            Saat aktif, naskah memuat transisi produk dengan link aktif Shopee untuk Facebook dan arahan Link di Bio untuk Instagram, TikTok, Shorts &amp; Threads. Uncheck untuk konten viral murni edukasi tanpa jualan.
                          </span>
                        </div>
                      </div>

                      {isBridgingActive && (() => {
                        const selectedAsset = assets.find(a => selectedBlueprintIds.includes(a.id) || a.id === selectedAssetId);
                        let blueprintClips = 0;
                        try {
                          if (selectedAsset?.original_storyboard_json) {
                            const parsedSb = JSON.parse(selectedAsset.original_storyboard_json);
                            if (Array.isArray(parsedSb)) blueprintClips = parsedSb.length;
                          }
                        } catch (_) {}
                        const previewTargetClips = Math.max(blueprintClips || Number(targetClipsCount || 4), 4);
                        return (
                        <>
                          <div className="form-group">
                            <BridgeSegmentsEditor
                              segments={bridgeSegments}
                              onChange={applyBridgeSegmentsChange}
                              targetClips={previewTargetClips}
                              fallbackAtClip={bridgeAtClip}
                              fallbackDurationClips={bridgeDurationClips}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="multiplier-bridging-mode">Mode Penempatan & VO (Bridging Mode)</label>
                            <select
                              id="multiplier-bridging-mode"
                              className="form-input"
                              style={{ cursor: 'pointer', minHeight: 44 }}
                              value={bridgingMode}
                              onChange={e => {
                                const nextMode = e.target.value;
                                setBridgingMode(nextMode);
                                if (nextMode === 'visual_only_placement') {
                                  if (voProductMention === 'full') {
                                    setVoProductMention('none');
                                  }
                                  setBridgeAtClip(1);
                                  setBridgeDurationClips(0);
                                  setBridgeSegments([{ at_clip: 1, duration_clips: 0, role: 'intro' }]);
                                }
                              }}
                            >
                              <option value="select_existing">Standard Bridging (Pustaka Produk)</option>
                              <option value="visual_only_placement">Visual Only Placement (Produk tampil terus, VO tidak menjual)</option>
                              <option value="manual_input">Manual Prompt</option>
                              <option value="url_extract">URL Extract</option>
                            </select>
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor="multiplier-vo-product-mention">VO Product Mention</label>
                            <select
                              id="multiplier-vo-product-mention"
                              className="form-input"
                              style={{ cursor: 'pointer', minHeight: 44 }}
                              value={voProductMention}
                              onChange={e => setVoProductMention(e.target.value)}
                            >
                              <option value="full">Full (Produk & USP disebut aktif di VO)</option>
                              <option value="cta_only">CTA Only (Hanya pointer netral di klip akhir)</option>
                              <option value="none">None (Pure Story/Resep, VO tidak menyebut produk)</option>
                            </select>
                          </div>

                          <div className="form-group">
                            <label className="form-label">Gaya Promosi</label>
                            <select className="form-input" value={promotionStyle} onChange={e => setPromotionStyle(e.target.value)}>
                              <option value="Softselling">Softselling (Halus, Menyatu dengan Konten)</option>
                              <option value="Hardsell">Hardsell (Jelas, Langsung Promosi USP)</option>
                              <option value="Education">Education (Review Kinerja Produk Secara Logis)</option>
                            </select>
                          </div>

                          {visualMode === 'hybrid_lock' && (() => {
                            const dbProduct = targetProductId ? products.find(p => p.id === targetProductId) : null;
                            const dbPhotoUrl = dbProduct ? resolveCampaignProductPhotoPath(dbProduct) : null;

                            return (
                              <div style={{ background: 'var(--overlay-subtle)', padding: 16, borderRadius: 8, border: '1px solid var(--border)' }}>
                                <h4 style={{ margin: '0 0 10px', fontSize: '0.85rem', fontWeight: 700 }}>📸 Foto Acuan Produk (Optional)</h4>
                                {dbProduct ? (
                                  <BridgingProductReferenceCard
                                    product={dbProduct}
                                    fallbackPath={dbPhotoUrl}
                                    bridgeSegments={bridgeSegments}
                                    isBridgingActive={isBridgingActive}
                                  />
                                ) : (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                                    <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} id="product-ref-upload-acc" />
                                    <button type="button" className="btn btn-secondary" onClick={() => document.getElementById('product-ref-upload-acc').click()} style={{ fontSize: '0.8rem' }}>
                                      📤 Pilih Foto Produk
                                    </button>
                                    {productFilenameDeclare && (
                                      <span style={{ fontSize: '0.75rem', color: 'var(--success)' }}>
                                        ✓ Terunggah: {productFilenameDeclare}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </>
                        );
                      })()}
                    </div>
                  )}
                </div>)}

                {/* Accordion 4: Visual Swap Overrides (VSO) */}
                {(!captureMode || studioStep === 4) && (<div style={{ borderBottom: '1px solid var(--border)' }}>
                  {!captureMode && (<div
                    onClick={() => setActiveAccordion(activeAccordion === 3 ? -1 : 3)}
                    style={{ padding: '16px 24px', background: activeAccordion === 3 ? 'var(--status-info-soft)' : 'transparent', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>🎭 4. Visual Identity</span>
                    <span>{activeAccordion === 3 ? '▲' : '▼'}</span>
                  </div>)}
                  {activeAccordion === 3 && (
                    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={isVsoActive}
                            onChange={e => setIsVsoActive(e.target.checked)}
                          />
                          <span className="slider"></span>
                        </label>
                        <strong style={{ fontSize: '14px', color: 'var(--text-primary)', cursor: 'pointer' }} onClick={() => setIsVsoActive(!isVsoActive)}>
                          🎭 Aktifkan Visual Identity
                        </strong>
                      </div>

                      {isVsoActive && (
                        <VisualIdentitySelector
                          value={visualIdentity}
                          onChange={setVisualIdentity}
                          allowLegacyCustom={true}
                          campaignKind="multiplier_campaign"
                        />
                      )}
                    </div>
                  )}
                </div>)}

              </div>

              {/* Action Form Footer */}
              {(!captureMode || studioStep === -999) && (<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, borderTop: '1px solid var(--border)', padding: 24, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowConfigForm(false)}>Batal</button>
                <button
                  type="submit"
                  className="btn btn-secondary"
                  style={{ background: 'var(--surface-interactive)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
                  disabled={submitting}
                  onClick={() => setSubmitMode('draft')}
                >
                  {submitting && submitMode === 'draft' ? '⏳ Menyimpan Draft...' : '💾 Simpan sebagai Draft'}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={() => setSubmitMode('running')}
                >
                  {submitting && submitMode === 'running' ? '⏳ Mendaftarkan...' : '🚀 Buat & Jalankan Kampanye'}
                </button>
              </div>)}

            </form>);
const canonicalConfigurationDialog0 = (<>{showPresetSaveModal && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              background: "var(--surface-interactive)",
              zIndex: 10000,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(4px)'
            }}
          >
            <form
              onSubmit={handleSaveAsPreset}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                width: '100%',
                maxWidth: '400px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
                borderRadius: 12,
                boxShadow: "0 20px 25px -5px var(--surface-interactive)"
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>💾 Simpan sebagai Preset</h3>
                <button
                  type="button"
                  onClick={() => setShowPresetSaveModal(false)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' }}
                >
                  &times;
                </button>
              </div>

              <div className="form-group">
                <label className="form-label">Nama / Label Preset</label>
                <input
                  type="text"
                  placeholder="Contoh: Hijab Softsell Veo"
                  value={newPresetLabel}
                  onChange={e => {
                    setNewPresetLabel(e.target.value);
                    const k = e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '_')
                      .replace(/(^_+|_+$)/g, '');
                    setNewPresetKey(k);
                  }}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Key Preset (Unique ID)</label>
                <input
                  type="text"
                  placeholder="contoh_hijab_softsell"
                  value={newPresetKey}
                  onChange={e => setNewPresetKey(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowPresetSaveModal(false)}
                  className="btn btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  Simpan Preset
                </button>
              </div>
            </form>
          </div>
        )}</>);
const canonicalConfigurationDialog1 = (<>{showExcludedModal && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "var(--surface-interactive)",
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)',
              padding: 20
            }}
            onClick={() => setShowExcludedModal(false)}
          >
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border-strong, var(--border))',
                width: '100%',
                maxWidth: '620px',
                borderRadius: 12,
                boxShadow: 'var(--shadow-modal)',
                overflow: 'hidden'
              }}
              onClick={e => e.stopPropagation()}
            >
              <div
                style={{
                  padding: '16px 20px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface-raised)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '1.2rem' }}>🛡️</span>
                  <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    Riwayat Sudut Pandang yang Diblokir (Anti-Duplikasi)
                  </strong>
                </div>
                <button
                  type="button"
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '1.4rem', cursor: 'pointer' }}
                  onClick={() => setShowExcludedModal(false)}
                >
                  &times;
                </button>
              </div>

              <div style={{ padding: 20 }}>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.4 }}>
                  Daftar topik / hook berikut sudah pernah dibuat untuk blueprint ini dan <strong>secara ketat dilarang</strong> untuk diulang oleh Gemini AI agar konten yang dihasilkan selalu unik:
                </p>

                <div style={{ maxHeight: 280, overflowY: 'auto', background: 'var(--surface-raised)', padding: 14, borderRadius: 8, border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}>
                  {excludedHistory.length > 0 ? (
                    <ol style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 8, color: 'var(--text-secondary)' }}>
                      {excludedHistory.map((topic, tIdx) => (
                        <li key={tIdx}>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{topic}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 12 }}>
                      Belum ada riwayat sudut pandang sebelumnya untuk blueprint ini.
                    </div>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', background: 'var(--surface-raised)' }}>
                <button
                  type="button"
                  onClick={() => setShowExcludedModal(false)}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.8rem', padding: '6px 16px' }}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}</>);
if (captureMode) return <><CampaignConfigurationWizard validateStep={validateStudioStep} steps={["Workflow, Blueprint & Kombinasi","Basic Creative Strategy","Aesthetics & Visual Settings","Product Bridging Settings","Visual Identity"]} step={studioStep} onStepChange={next => { setStudioStep(next); setActiveAccordion(next - 1); }} busy={submitting} error={toast?.type === 'error' ? toast.msg : null} onCancel={onCancel} label="MULTIPLIER">{canonicalConfigurationForm0}</CampaignConfigurationWizard>{canonicalConfigurationDialog0}{canonicalConfigurationDialog1}</>;
return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content page-content-responsive">
        <div className="page-container" style={{ maxWidth: '1200px', margin: '0 auto' }}>

        {/* Header Section */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 800, margin: 0, background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-light) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              🧬 Multiplier Lab & Remake Engine
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 4 }}>
              Duplikasi & rekonstruksi massal video konten performa tinggi untuk katalog produk Anda.
            </p>
          </div>
          <button
            onClick={() => setShowConfigForm(!showConfigForm)}
            className="btn btn-primary"
            style={{ fontWeight: 600, padding: '10px 20px', borderRadius: 8, fontSize: '0.88rem' }}
          >
            {showConfigForm ? '📂 Tutup Form Kreasi' : '⚡ Buat Kampanye Baru'}
          </button>
        </div>

        {toast && (
          <div style={{
            position: 'fixed', top: 20, right: 20, zIndex: 9999,
            padding: '12px 24px', borderRadius: 8, fontSize: '0.85rem', fontWeight: 600,
            background: toast.type === 'error' ? 'var(--status-danger-soft)' : 'var(--status-success-soft)',
            border: `1px solid ${toast.type === 'error' ? 'var(--danger)' : 'var(--success)'}`,
            color: 'var(--text-primary)', boxShadow: "0 4px 12px var(--surface-interactive)"
          }}>
            {toast.message}
          </div>
        )}

        {/* Creation Config Form */}
        {showConfigForm && (
          <div className="card" style={{ marginBottom: 28, border: '1px solid var(--border)', background: 'var(--bg-card)', padding: 0 }}>

            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>⚙️ Konfigurasi Kampanye Multiplier Baru</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, background: 'var(--overlay-subtle)', padding: 3, borderRadius: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('one_blueprint_multi_angle');
                      setCampaignType('editorial');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'one_blueprint_multi_angle' ? "var(--action-primary)" : 'transparent',
                      color: workflowMode === 'one_blueprint_multi_angle' ? "var(--text-primary)" : 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 700, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    🎯 1 BP → Multi Angle (Non-Produk)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('multi_blueprint_one_angle');
                      setCampaignType('editorial');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'multi_blueprint_one_angle' ? "var(--action-primary)" : 'transparent',
                      color: workflowMode === 'multi_blueprint_one_angle' ? "var(--text-primary)" : 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 700, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    🔄 Multi BP → 1 Angle (Non-Produk)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('multi_blueprint_one_product');
                      setCampaignType('product');
                      setProductionMode('single');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'multi_blueprint_one_product' ? 'var(--accent)' : 'transparent',
                      color: 'var(--text-primary)', fontSize: '0.72rem', fontWeight: 600, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    🛍️ Multi BP → 1 Produk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowMode('one_blueprint_multi_product');
                      setCampaignType('product');
                      setProductionMode('mass');
                      setSelectedBlueprintIds([]);
                      setSelectedProductIds([]);
                      setCombinationRows([]);
                    }}
                    style={{
                      border: 'none', background: workflowMode === 'one_blueprint_multi_product' ? 'var(--accent)' : 'transparent',
                      color: 'var(--text-primary)', fontSize: '0.72rem', fontWeight: 600, padding: '5px 10px', borderRadius: 4, cursor: 'pointer'
                    }}
                  >
                    📦 1 BP → Multi Produk
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfigForm(false)}
                  style={{
                    border: 'none',
                    background: 'var(--surface-interactive)',
                    color: 'var(--text-muted)',
                    fontSize: '0.75rem',
                    padding: '5px 10px',
                    borderRadius: 4,
                    cursor: 'pointer',
                    border: '1px solid var(--border)'
                  }}
                >
                  ❌ Tutup Form
                </button>
              </div>
            </div>

            {canonicalConfigurationForm0}
          </div>
        )}

        {/* Global Scheduler Controller */}
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          padding: 16, marginBottom: 20,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
        }}>
          <div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>⚙️ Status Skeduler Multiplier Lab</h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>Mengontrol jalannya rendering video kampanye remake secara terpusat.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{
              fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', padding: '4px 10px', borderRadius: 12,
              background: isSchedulerActive ? 'var(--status-success-soft)' : 'var(--status-danger-soft)',
              color: isSchedulerActive ? 'var(--success)' : 'var(--danger)',
              border: `1px solid ${isSchedulerActive ? 'var(--status-success-soft)' : 'var(--status-danger-soft)'}`
            }}>
              {isSchedulerActive ? '🟢 SKEDULER AKTIF' : '🔴 SKEDULER MATI'}
            </span>
            <button
              type="button"
              onClick={toggleGlobalScheduler}
              className={`btn ${isSchedulerActive ? 'btn-danger' : 'btn-success'}`}
              style={{
                fontSize: '0.8rem', padding: '6px 16px', fontWeight: 600,
                boxShadow: isSchedulerActive ? '0 0 15px var(--status-danger-soft)' : '0 0 15px var(--status-success-soft)',
                border: isSchedulerActive ? '1px solid var(--status-danger-soft)' : '1px solid var(--status-success-soft)'
              }}
            >
              {isSchedulerActive ? '🛑 STOP SKEDULER' : '▶️ START SKEDULER'}
            </button>
          </div>
        </div>

        {/* System Logs */}
        <div className="card" style={{ padding: '0', background: 'var(--surface)', border: '1px solid var(--border)', marginBottom: '24px' }}>
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--status-success)', display: 'inline-block', boxShadow: '0 0 8px var(--status-success)' }}></span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)' }}>SYSTEM POLLER LOGGER (MULTIPLIER)</span>
            </div>
            <button onClick={pollLogs} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer', fontFamily: 'var(--font-mono)' }}>[Refresh Log]</button>
          </div>
          <pre ref={terminalRef} style={{ margin: 0, padding: '20px', background: 'var(--surface)', color: "var(--text-primary)", fontFamily: 'var(--font-mono)', fontSize: '0.82rem', maxHeight: '180px', overflowY: 'auto', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>
            {terminalLogs}
          </pre>
        </div>

        {/* Brand filter and campaigns header */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
          padding: '12px 20px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12
        }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
            🎬 Daftar Kampanye Multiplier ({filteredCampaigns.length}{totalCampaigns > filteredCampaigns.length ? ` / ${totalCampaigns}` : ''})
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 auto', justifyContent: 'flex-end' }}>
            <input
              type="search"
              aria-label="Cari kampanye Multiplier"
              placeholder="Cari nama atau ID kampanye..."
              value={campaignSearchQuery}
              onChange={e => setCampaignSearchQuery(e.target.value)}
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                minWidth: '210px',
                flex: '1 1 210px',
                maxWidth: '300px'
              }}
            />
            <select
              aria-label="Filter Status Kampanye Multiplier"
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              style={{
                background: 'var(--surface-interactive)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '6px 12px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 600
              }}
            >
              <option value="all">Semua Status</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed (Ada Error)</option>
              <option value="running">Running</option>
              <option value="paused">Paused</option>
            </select>
            <select
              aria-label="Filter Brand Kampanye Multiplier"
              value={filterBrandId}
              onChange={e => setFilterBrandId(e.target.value)}
              style={{
                background: 'var(--surface-interactive)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '6px 12px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 600
              }}
            >
              <option value="all">Semua Brand</option>
              {brandProfiles.map(bp => (
                <option key={bp.id} value={bp.id}>{bp.brand_name}</option>
              ))}
            </select>
            {(filterBrandId !== 'all' || filterStatus !== 'all' || campaignSearchQuery) && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setFilterBrandId('all');
                  setFilterStatus('all');
                  setCampaignSearchQuery('');
                }}
                style={{ fontSize: '0.75rem', padding: '6px 10px' }}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Campaigns rendering cards */}
        {loadingTasks ? (
          <div style={{ color: 'var(--text-muted)', padding: 32, textAlign: 'center' }}>Memuat kampanye...</div>
        ) : filteredCampaigns.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>🎬</div>
            <p style={{ color: 'var(--text-muted)' }}>
              {filterBrandId !== 'all' || filterStatus !== 'all' || debouncedCampaignSearch
                ? 'Tidak ada kampanye yang cocok dengan pencarian atau filter saat ini.'
                : 'Belum ada kampanye Multiplier.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {filteredCampaigns.map(c => {
              const pct = Math.round((c.stats.completed / c.stats.total) * 100) || 0;
              let statusColor = 'var(--text-muted)';
              let statusBg = 'var(--surface-interactive)';
              let statusBorder = 'var(--border-subtle)';
              if (c.status === 'completed') { statusColor = 'var(--status-success)'; statusBg = 'var(--status-success-soft)'; statusBorder = 'var(--status-success-soft)'; }
              else if (c.status === 'running') { statusColor = 'var(--status-info)'; statusBg = 'var(--status-info-soft)'; statusBorder = 'var(--status-info-soft)'; }
              else if (c.status === 'paused') { statusColor = 'var(--status-warning)'; statusBg = 'var(--status-warning-soft)'; statusBorder = 'var(--status-warning-soft)'; }
              else if (c.status === 'failed') { statusColor = 'var(--status-danger)'; statusBg = 'var(--status-danger-soft)'; statusBorder = 'var(--status-danger-soft)'; }

              return (
                <div key={c.id} className="card" style={{ border: '1px solid var(--border-color)', background: 'var(--surface-raised)', padding: '20px', borderRadius: 'var(--radius-sm)' }}>
                  {/* Card Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'var(--surface-interactive)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--action-primary)',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px'
                        }}>
                          🏷️ Brand: {c.brand_name || 'Tidak Ditentukan'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '1.1rem' }}>🎬</span>
                        <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>{c.campaign_name}</strong>
                        <span style={{
                          fontSize: '0.65rem',
                          background: 'var(--action-primary)',
                          color: 'var(--on-action-primary)',
                          padding: '2px 6px',
                          borderRadius: 4,
                          fontWeight: 700
                        }}>
                          🧬 1 BLUEPRINT TO {c.stats?.total || 0} MULTI-ANGLES
                        </span>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', padding: '3px 8px', borderRadius: 8, background: statusBg, color: statusColor, border: `1px solid ${statusBorder}` }}>
                          {c.status}
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {formatWibDateTime(c.created_at)}
                    </div>
                  </div>

                  {/* Stats */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                    <div><strong>Total Sudut Pandang:</strong> <span style={{ color: 'var(--text-primary)' }}>{c.stats.total} Angles</span></div>
                    <div><strong>Visual Selesai:</strong> <span style={{ color: 'var(--status-success)' }}>{c.stats.visuals_done || c.stats.completed}</span></div>
                    <div><strong>Gagal:</strong> <span style={{ color: 'var(--status-danger)' }}>{c.stats.failed}</span></div>
                    <div><strong>Dalam Antrean:</strong> <span style={{ color: 'var(--status-info)' }}>{c.stats.processing}</span></div>
                  </div>

                  {/* Pipeline Status Chips - 100% Dinamis untuk Storyboard, TTS, dan Visual */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {/* Storyboard Chip */}
                    <span style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600,
                      background: c.stats.storyboard_done === c.stats.total && c.stats.total > 0
                        ? 'var(--status-success-soft)' : (c.stats.storyboard_done > 0 ? 'var(--status-info-soft)' : 'var(--surface-interactive)'),
                      color: c.stats.storyboard_done === c.stats.total && c.stats.total > 0
                        ? 'var(--status-success)' : (c.stats.storyboard_done > 0 ? 'var(--status-info)' : 'var(--text-muted)'),
                      border: `1px solid ${c.stats.storyboard_done === c.stats.total && c.stats.total > 0 ? 'var(--status-success-soft)' : 'var(--border-subtle)'}`
                    }}>
                      {c.stats.storyboard_done === c.stats.total && c.stats.total > 0 ? '✓' : '⏳'} Storyboard ({c.stats.storyboard_done || 0}/{c.stats.total})
                    </span>

                    {/* TTS Audio Chip - TIDAK MENAMPILKAN 100% JIKA BELUM DIEKSEKUSI */}
                    <span style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600,
                      background: c.stats.tts_done === c.stats.total && c.stats.total > 0
                        ? 'var(--status-success-soft)' : (c.stats.tts_done > 0 ? 'var(--status-info-soft)' : 'var(--surface-interactive)'),
                      color: c.stats.tts_done === c.stats.total && c.stats.total > 0
                        ? 'var(--status-success)' : (c.stats.tts_done > 0 ? 'var(--status-info)' : 'var(--text-muted)'),
                      border: `1px solid ${c.stats.tts_done === c.stats.total && c.stats.total > 0 ? 'var(--status-success-soft)' : 'var(--border-subtle)'}`
                    }}>
                      {c.stats.tts_done === c.stats.total && c.stats.total > 0 ? '✓' : '⏳'} TTS Audio ({c.stats.tts_done || 0}/{c.stats.total})
                    </span>

                    {/* Visual Chip (Menggantikan Video Render) */}
                    <span style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600,
                      background: c.stats.visuals_done === c.stats.total && c.stats.total > 0
                        ? 'var(--status-success-soft)' : (c.stats.visuals_done > 0 ? 'var(--status-info-soft)' : 'var(--surface-interactive)'),
                      color: c.stats.visuals_done === c.stats.total && c.stats.total > 0
                        ? 'var(--status-success)' : (c.stats.visuals_done > 0 ? 'var(--status-info)' : 'var(--text-muted)'),
                      border: `1px solid ${c.stats.visuals_done === c.stats.total && c.stats.total > 0 ? 'var(--status-success-soft)' : 'var(--border-subtle)'}`
                    }}>
                      {c.stats.visuals_done === c.stats.total && c.stats.total > 0 ? '✓' : '⏳'} Visual ({c.stats.visuals_done || 0}/{c.stats.total})
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ background: 'var(--surface-interactive)', borderRadius: 4, height: 6, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--action-primary)', transition: 'width 0.4s' }} />
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>{pct}% complete</div>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', paddingTop: 12, flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => router.push(`/multiplier-lab/${c.id}`)} style={{ fontSize: '0.75rem', padding: '6px 12px' }}>
                        🔍 Detail Kampanye
                      </button>

                      {c.status !== 'completed' && (
                        <button
                          type="button"
                          className={`btn btn-sm ${c.status === 'running' ? 'btn-danger' : (c.status === 'failed' ? 'btn-warning' : (c.status === 'draft' ? 'btn-primary' : 'btn-success'))}`}
                          onClick={() => {
                            if (c.status === 'draft') {
                              handleStartCampaign(c.id);
                            } else {
                              toggleStatus(c);
                            }
                          }}
                          style={{ fontSize: '0.75rem', padding: '6px 12px' }}
                        >
                          {c.status === 'draft' ? '▶ Jalankan' : (c.status === 'running' ? '⏸ Pause' : (c.status === 'failed' ? '🔄 Retry Failed' : '▶ Resume'))}
                        </button>
                      )}

                      <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteCampaign(c.id)} style={{ fontSize: '0.75rem', padding: '6px 12px' }}>
                        🗑 Hapus
                      </button>
                    </div>

                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)', background: 'var(--surface-interactive)', padding: '2px 8px', borderRadius: '4px' }}>
                      🔑 ID: {c.id}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={campaignSentinelRef} style={{ textAlign: 'center', padding: '16px 8px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              {hasMoreCampaigns ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={loadingMoreCampaigns}
                  onClick={() => fetchTasks(false, true)}
                  style={{ padding: '8px 16px', fontSize: '0.8rem' }}
                >
                  {loadingMoreCampaigns
                    ? 'Memuat 20 kampanye berikutnya...'
                    : `Muat 20 kampanye lagi (menampilkan ${filteredCampaigns.length} dari ${totalCampaigns})`}
                </button>
              ) : (
                <span>Menampilkan seluruh {filteredCampaigns.length} kampanye.</span>
              )}
            </div>
          </div>
        )}

        {selectedBlueprintForModal && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              background: "var(--surface-interactive)",
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)'
            }}
            onClick={() => setSelectedBlueprintForModal(null)}
          >
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                width: '90%',
                maxWidth: '850px',
                maxHeight: '85vh',
                borderRadius: 12,
                display: 'flex',
                flexDirection: 'column',
                boxShadow: "0 25px 50px var(--surface-interactive)"
              }}
              onClick={e => e.stopPropagation()}
            >
              <div
                style={{
                  padding: '20px 24px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: "var(--surface-interactive)"
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      background: "var(--surface-interactive)",
                      color: 'var(--accent)',
                      padding: '2px 6px',
                      borderRadius: 4,
                      marginBottom: 4,
                      display: 'inline-block'
                    }}
                  >
                    Niche: {selectedBlueprintForModal.niche || 'General'}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                    📄 Detail Blueprint: {selectedBlueprintForModal.original_caption?.slice(0, 60) || ('Blueprint #' + selectedBlueprintForModal.id)}
                  </h3>
                </div>
                <button
                  type="button"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    fontSize: '1.5rem',
                    cursor: 'pointer'
                  }}
                  onClick={() => setSelectedBlueprintForModal(null)}
                >
                  &times;
                </button>
              </div>

              <div style={{ padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
                {/* 1. AI Insights block */}
                {selectedBlueprintForModal.viral_pattern_summary && (
                  <div
                    style={{
                      background: "linear-gradient(135deg, var(--surface-interactive) 0%, var(--surface-interactive) 100%)",
                      border: "1px solid var(--border-subtle)",
                      borderLeft: '4px solid var(--accent)',
                      padding: '16px 20px',
                      borderRadius: 8
                    }}
                  >
                    <h4 style={{ margin: '0 0 8px 0', fontSize: '0.88rem', color: 'var(--accent-light)' }}>
                      🧠 AI Viral Pattern & Insights
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      {selectedBlueprintForModal.viral_pattern_summary}
                    </p>
                  </div>
                )}

                {/* 2. Detailed Storyboard Table */}
                {(() => {
                  let storyboard = [];
                  try {
                    storyboard = JSON.parse(selectedBlueprintForModal.original_storyboard_json || '[]');
                  } catch (_) {}

                  if (storyboard.length === 0) return null;

                  return (
                    <div>
                      <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                        📋 Detailed Storyboard ({storyboard.length} Scenes)
                      </h4>
                      <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                        <table className="ideas-table" style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: 'var(--overlay-subtle)' }}>
                              <th style={{ padding: 10, textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Scene</th>
                              <th style={{ padding: 10, textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Visual Description</th>
                              <th style={{ padding: 10, textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Emotional Hook</th>
                              <th style={{ padding: 10, textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Camera Technique</th>
                            </tr>
                          </thead>
                          <tbody>
                            {storyboard.map((scene, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                                <td style={{ padding: 10, fontWeight: 700, borderBottom: '1px solid var(--border-subtle)' }}>{scene.scene || idx + 1}</td>
                                <td style={{ padding: 10, borderBottom: '1px solid var(--border-subtle)' }}>{scene.visual_description}</td>
                                <td style={{ padding: 10, borderBottom: '1px solid var(--border-subtle)' }}>
                                  {scene.emotional_hook ? scene.emotional_hook.split(',').map((hook, hi) => (
                                    <span
                                      key={hi}
                                      style={{
                                        fontSize: '0.65rem',
                                        padding: '2px 6px',
                                        borderRadius: 4,
                                        background: "var(--surface-interactive)",
                                        color: 'var(--warning)',
                                        border: "1px solid var(--border-subtle)",
                                        marginRight: 4,
                                        display: 'inline-block',
                                        marginTop: 2
                                      }}
                                    >
                                      {hook.trim()}
                                    </span>
                                  )) : '—'}
                                </td>
                                <td style={{ padding: 10, borderBottom: '1px solid var(--border-subtle)' }}>{scene.camera_technique || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}

                {/* 3. Voice Narration Audio Transcript */}
                {(() => {
                  let storyboard = [];
                  try {
                    storyboard = JSON.parse(selectedBlueprintForModal.original_storyboard_json || '[]');
                  } catch (_) {}

                  const narrationScenes = storyboard.filter(s => s.narration_transcript || s.voiceover || s.narration);
                  if (narrationScenes.length === 0) return null;

                  return (
                    <div style={{ padding: '16px 20px', background: 'var(--surface-interactive)', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 12 }}>
                        🎙️ Voice Narration Audio Transcript
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {narrationScenes.map((s, si) => (
                          <div key={si} style={{ fontSize: '0.82rem', lineHeight: 1.5, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.7rem',
                                color: 'var(--accent-light)',
                                background: 'var(--overlay-subtle)',
                                padding: '2px 6px',
                                borderRadius: 3,
                                flexShrink: 0
                              }}
                            >
                              Scene {s.scene || si + 1}
                            </span>
                            <span style={{ color: 'var(--text-primary)', fontStyle: 'italic' }}>
                              "{s.narration_transcript || s.voiceover || s.narration}"
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* 4. E-commerce Concepts */}
                {(() => {
                  let lowTicket = [];
                  let highTicket = [];
                  try {
                    const parsedIdeas = JSON.parse(selectedBlueprintForModal.product_ideas_json || '{}');
                    lowTicket = parsedIdeas.low_ticket || [];
                    highTicket = parsedIdeas.high_ticket || [];
                  } catch (_) {}

                  if (lowTicket.length === 0 && highTicket.length === 0) return null;

                  return (
                    <div>
                      <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                        💡 E-commerce Product Concept Recommendations
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
                        {lowTicket.length > 0 && (
                          <div style={{ background: "var(--surface-interactive)", border: '1px solid var(--status-success-soft)', padding: 16, borderRadius: 8 }}>
                            <strong style={{ color: 'var(--success)', fontSize: '0.8rem', display: 'block', marginBottom: 10 }}>
                              💚 Low Ticket Concepts
                            </strong>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {lowTicket.map((prod, idx) => (
                                <div key={idx} style={{ fontSize: '0.78rem', borderBottom: idx < lowTicket.length - 1 ? '1px solid var(--border-subtle)' : 'none', paddingBottom: idx < lowTicket.length - 1 ? 8 : 0 }}>
                                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{prod.product_name}</div>
                                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', margin: '2px 0 4px' }}>
                                    Category: {prod.category} | Search Query: <code style={{ color: 'var(--accent)' }}>{prod.marketplace_search_query}</code>
                                  </div>
                                  <div style={{ color: 'var(--text-secondary)' }}>{prod.reason}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {highTicket.length > 0 && (
                          <div style={{ background: "var(--surface-interactive)", border: '1px solid var(--status-warning-soft)', padding: 16, borderRadius: 8 }}>
                            <strong style={{ color: 'var(--warning)', fontSize: '0.8rem', display: 'block', marginBottom: 10 }}>
                              🔥 High Ticket Concepts
                            </strong>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {highTicket.map((prod, idx) => (
                                <div key={idx} style={{ fontSize: '0.78rem', borderBottom: idx < highTicket.length - 1 ? '1px solid var(--border-subtle)' : 'none', paddingBottom: idx < highTicket.length - 1 ? 8 : 0 }}>
                                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{prod.product_name}</div>
                                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', margin: '2px 0 4px' }}>
                                    Category: {prod.category} | Search Query: <code style={{ color: 'var(--accent)' }}>{prod.marketplace_search_query}</code>
                                  </div>
                                  <div style={{ color: 'var(--text-secondary)' }}>{prod.reason}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
        {selectedProductForModal && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              background: "var(--surface-interactive)",
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)'
            }}
            onClick={() => setSelectedProductForModal(null)}
          >
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                width: '90%',
                maxWidth: '760px',
                maxHeight: '85vh',
                borderRadius: 12,
                display: 'flex',
                flexDirection: 'column',
                boxShadow: "0 25px 50px var(--surface-interactive)"
              }}
              onClick={e => e.stopPropagation()}
            >
              <div
                style={{
                  padding: '20px 24px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: "var(--surface-interactive)"
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      background: "var(--surface-interactive)",
                      color: "var(--text-primary)",
                      padding: '2px 6px',
                      borderRadius: 4,
                      marginBottom: 4,
                      display: 'inline-block'
                    }}
                  >
                    Kategori: {selectedProductForModal.category || 'General'}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                    🍫 Detail Produk: {selectedProductForModal.product_name}
                  </h3>
                </div>
                <button
                  type="button"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    fontSize: '1.5rem',
                    cursor: 'pointer'
                  }}
                  onClick={() => setSelectedProductForModal(null)}
                >
                  &times;
                </button>
              </div>

              <div style={{ padding: 24, overflowY: 'auto' }}>
                {(() => {
                  const displayPhotoUrl = resolveCampaignProductPhotoPath(selectedProductForModal);

                  let uspPoints = [];
                  if (selectedProductForModal.usp_points_json) {
                    try {
                      uspPoints = JSON.parse(selectedProductForModal.usp_points_json);
                    } catch (_) {}
                  } else if (selectedProductForModal.raw_usp) {
                    try {
                      uspPoints = JSON.parse(selectedProductForModal.raw_usp);
                    } catch (_) {
                      uspPoints = [selectedProductForModal.raw_usp];
                    }
                  }

                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24 }}>

                      {/* Left: Image preview & chemical metadata */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ width: '100%', height: 240, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--overlay-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {displayPhotoUrl ? (
                            <img src={displayPhotoUrl} alt="Product Ref" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>Belum ada foto produk</div>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', background: 'var(--overlay-subtle)', padding: 8, borderRadius: 4 }}>
                          Wadah: <strong>{selectedProductForModal.packaging_type || 'Tanpa Wadah'}</strong> | Terbuka: <strong>{selectedProductForModal.is_in_packaging ? 'Di dalam Wadah' : 'Terbuka'}</strong>
                        </div>
                      </div>

                      {/* Right: Description & features */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div>
                          <strong style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Deskripsi Produk</strong>
                          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                            {selectedProductForModal.product_description || selectedProductForModal.raw_description || 'Tidak ada deskripsi produk.'}
                          </p>
                        </div>

                        {selectedProductForModal.product_truth && (
                          <div style={{ background: "var(--surface-interactive)", border: '1px solid var(--status-warning-soft)', padding: '12px 16px', borderRadius: 6, borderLeft: '4px solid var(--status-warning)' }}>
                            <strong style={{ fontSize: '0.78rem', color: 'var(--status-warning)', display: 'block', marginBottom: 4 }}>🛡️ Fakta Produk (Product Truth)</strong>
                            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                              {selectedProductForModal.product_truth}
                            </p>
                          </div>
                        )}

                        {uspPoints.length > 0 && (
                          <div>
                            <strong style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 6 }}>Keunggulan Utama (USP Points)</strong>
                            <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                              {uspPoints.map((pt, idx) => (
                                <li key={idx}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {selectedProductForModal.source_url && (
                            <div style={{ display: 'flex', alignItems: 'center', justify: 'space-between', background: 'var(--overlay-subtle)', padding: '8px 12px', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>🛒 Toko Sumber</span>
                              <a href={selectedProductForModal.source_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.75rem', color: 'var(--accent-light)' }}>Buka Store ➔</a>
                            </div>
                          )}
                          {selectedProductForModal.affiliate_link && (
                            <div style={{ display: 'flex', alignItems: 'center', justify: 'space-between', background: 'var(--overlay-subtle)', padding: '8px 12px', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>🔗 Affiliate Link</span>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <code style={{ fontSize: '0.7rem', color: 'var(--status-warning)' }}>{selectedProductForModal.affiliate_link}</code>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(selectedProductForModal.affiliate_link);
                                    alert('Affiliate link berhasil disalin!');
                                  }}
                                  style={{ background: 'var(--surface-interactive)', border: '1px solid var(--border-strong)', color: 'var(--text-primary)', fontSize: '0.65rem', cursor: 'pointer', padding: '2px 6px', borderRadius: 3 }}
                                >
                                  Salin
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
        {canonicalConfigurationDialog0}

        {/* Excluded History Modal (Anti-Duplication Inspector) */}
        {canonicalConfigurationDialog1}

        </div>
      </main>
    </div>
  );
}

export default function MultiplierLabPage(props) {
  return (
    <Suspense fallback={<div style={{ color: 'var(--text-muted)', padding: 40, textAlign: 'center' }}>Memuat Halaman...</div>}>
      <MultiplierLabPageContent {...props} />
    </Suspense>
  );
}
