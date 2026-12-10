'use client';

import CampaignConfigurationWizard from './CampaignConfigurationWizard';
import { captureCanonicalFormData } from '@/lib/campaign-configuration/capture';

import { useState, useEffect } from 'react';
import { resolvePlannerInstructions } from '@/lib/prompt-instructions';
import { VIDEO_MODELS, getWordsPerClipOptions, getDefaultWordsPerClip, isOmniFlashModel, normalizeUiVideoModel } from '@/lib/words-per-clip-presets';
import VisualIdentitySelector from '../VisualIdentitySelector';
import BridgeSegmentsEditor from './BridgeSegmentsEditor';
import { normalizeBridgePayload } from '@/lib/bridging/bridge-plan';
import { GEMINI_VOICES, MINIMAX_VOICES, MINIMAX_ENGLISH_VOICES, getDefaultVoicePersona } from '@/lib/voice-constants';
import { getDemographicOptions } from '@/lib/demographic-constants';

export default function PillarConfigurationForm({
  isOpen,
  onClose,
  initialPlannerId = '',
  onSuccess,
  onConfigurationSubmit = null,
  layout = 'modal'
}) {
  const captureMode = layout === 'wizard';
  const [studioStep,setStudioStep] = useState(0);
  const [planners, setPlanners] = useState([]);
  const [selectedPlannerId, setSelectedPlannerId] = useState(initialPlannerId);
  const [planner, setPlanner] = useState(null);
  const [rows, setRows] = useState([]);
  const [selectedRowIds, setSelectedRowIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatusTarget, setSubmitStatusTarget] = useState('running');
  const [activeAccordion, setActiveAccordion] = useState(0);

  // Form State Aligning with Mass OPC & SC
  const [campaignName, setCampaignName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [brandProfiles, setBrandProfiles] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [nextcloudParentFolder, setNextcloudParentFolder] = useState('/MAKNA_Assets');
  const [customInstruction, setCustomInstruction] = useState('');
  const [aiDirective, setAiDirective] = useState('Konten edukasi brand; jangan mengarang atau membahas produk tertentu.');
  const [mandatoryOutroLine, setMandatoryOutroLine] = useState('jangan lupa follow dan komen mau ya!');

  // Accordion 1: Strategy & Compliance
  const [narrativeMode, setNarrativeMode] = useState('auto'); // 'auto' | 'Storytelling' | 'Promo Hard Sell' | 'Educational Review'
  const [sfxSetting, setSfxSetting] = useState('without_sfx');
  const [enableVoAudit, setEnableVoAudit] = useState(1);
  const [enableAudioSegment, setEnableAudioSegment] = useState(false);
  const [targetLanguage, setTargetLanguage] = useState('id-ID');
  const [voiceProvider, setVoiceProvider] = useState('minimax');

  // Product Data from Planner
  const [productName, setProductName] = useState('');
  const [productDesc, setProductDesc] = useState('');
  const [productUsp, setProductUsp] = useState('');
  const [productRefImage, setProductRefImage] = useState('');

  // Accordion 2: Aesthetics & Veo Engine Settings
  const [visualStyle, setVisualStyle] = useState('Cinematic');
  const [targetAi, setTargetAi] = useState('Google Veo (8s)');
  const [videoModel, setVideoModel] = useState('veo_31_lite');
  const [clipDuration, setClipDuration] = useState(8); // 4, 6, 8, 10
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [targetDemographic, setTargetDemographic] = useState('genz_casual');
  const [targetDemographicCustom, setTargetDemographicCustom] = useState('');
  const [faceVisibility, setFaceVisibility] = useState('Faceless'); // 'Faceless' | 'POV' | 'Silhouette' | 'cartoon_face'
  const [targetClipsCount, setTargetClipsCount] = useState(3); // Isian bebas number
  const [wordsPerClip, setWordsPerClip] = useState('20-22 kata');
  const [visualMode, setVisualMode] = useState('pure_t2v'); // 'hybrid_lock' | 'pure_t2v'
  const [executionMode, setExecutionMode] = useState('full_autopilot');
  const [audioEngineMode, setAudioEngineMode] = useState('minimax_tts');
  const [noVoAudioBed, setNoVoAudioBed] = useState('native_sfx_ambience');
  const [onScreenTextMode, setOnScreenTextMode] = useState('short_caption_overlay');
  const [enableTts, setEnableTts] = useState(true);
  const [enableGlabs, setEnableGlabs] = useState(true);
  const [enableFfmpeg, setEnableFfmpeg] = useState(true);
  const [enableSocialPost, setEnableSocialPost] = useState(false);
  const [voicePersona, setVoicePersona] = useState('Indonesian_casual_reporter_vv2');
  const [voiceSpeed, setVoiceSpeed] = useState(1.0);
  const [voiceVolume, setVoiceVolume] = useState(1.0);
  const [syncMode, setSyncMode] = useState('auto');
  const [ffmpegSyncOption, setFfmpegSyncOption] = useState('smart_sync');
  const [ffmpegVideoScale, setFfmpegVideoScale] = useState(1.0);

  // Accordion 3: Product Bridging Settings
  const [isBridgingActive, setIsBridgingActive] = useState(true);
  const [bridgeAtClip, setBridgeAtClip] = useState(2); // Isian bebas number
  const [bridgeDurationClips, setBridgeDurationClips] = useState(1);
  const [bridgeSegments, setBridgeSegments] = useState([{ at_clip: 2, duration_clips: 1, role: 'intro' }]);
  const [bridgingMode, setBridgingMode] = useState('manual_input'); // 'manual_input' | 'select_existing' | 'url_extract'

  const applyBridgeSegmentsChange = (nextSegments) => {
    const clean = Array.isArray(nextSegments) && nextSegments.length > 0
      ? nextSegments
      : [{ at_clip: 2, duration_clips: 1, role: 'intro' }];
    setBridgeSegments(clean);
    setBridgeAtClip(Number(clean[0].at_clip ?? 2));
    setBridgeDurationClips(Number(clean[0].duration_clips ?? 1));
  };

  // Accordion 4: Visual Identity
  const [isVsoActive, setIsVsoActive] = useState(false);
  const [visualIdentity, setVisualIdentity] = useState({
    preset_id: 'hands_only_muslimah_sage_kitchen',
    inline_config: null,
    visual_overrides_json: null
  });

  // Campaign Presets States
  const [presets, setPresets] = useState([]);
  const [selectedPresetKey, setSelectedPresetKey] = useState('');
  const [showPresetSaveModal, setShowPresetSaveModal] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [newPresetKey, setNewPresetKey] = useState('');
  const [user, setUser] = useState(null);

  // States for Character Reference Lock (Tahap 2.5)
  const [manifest, setManifest] = useState(null);
  const [characterStatuses, setCharacterStatuses] = useState({});

  const getUsedCharacters = () => {
    if (!planner || !rows || rows.length === 0) return [];
    const selectedRows = rows.filter(r => selectedRowIds.includes(r.id));
    const targetRows = selectedRows.length > 0 ? selectedRows : rows;
    const used = new Set();
    targetRows.forEach(r => {
      if (r.main_character) {
        const clean = r.main_character.trim().toLowerCase().replace(/[\s\.]+/g, '_');
        if (clean) used.add(clean);
      }
      if (r.supporting_characters) {
        r.supporting_characters.split(',').forEach(c => {
          const clean = c.trim().toLowerCase().replace(/[\s\.]+/g, '_');
          if (clean) used.add(clean);
        });
      }
    });
    return Array.from(used);
  };

  useEffect(() => {
    if (planner && planner.content_world === 'cartoon_universe') {
      let profile = planner.universe_profile || 'pawville';
      const used = getUsedCharacters();
      if (used.includes('kio') || used.includes('bimo')) {
        profile = 'kio-wonders';
      } else if (used.includes('luna') || used.includes('miko')) {
        profile = 'wonderquest-kids';
      }
      fetch(`/api/v2/cartoon-universe/manifest?profile=${profile}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && data.manifest) {
            setManifest(data.manifest);
            const statuses = {};
            Object.keys(data.manifest.characters || {}).forEach(key => {
              const char = data.manifest.characters[key];
              const hasRef = Boolean(char.available || (char.identity_reference_path && !char.identity_reference_path.includes('identity-anchor.png')) || (char.reference_image_path && !char.reference_image_path.includes('identity-anchor.png')) || char.available === true);
              statuses[key] = {
                available: hasRef,
                previewUrl: char.identity_reference_path || char.reference_image_path,
                version: char.version
              };
            });
            setCharacterStatuses(statuses);

            // Force visual_mode to hybrid_lock
            setVisualMode('hybrid_lock');
          }
        })
        .catch(err => console.error('[ImportPlannerModal] Fetch manifest error:', err));
    } else {
      setManifest(null);
      setCharacterStatuses({});
    }
  }, [planner, rows, selectedRowIds]);

  const handleUploadCharacterRef = async (charKey, file) => {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('universe_profile', planner.universe_profile || 'pawville');
    formData.append('character_id', charKey);

    try {
      const res = await fetch('/api/v2/cartoon-universe/manifest', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setCharacterStatuses(prev => ({
          ...prev,
          [charKey]: {
            ...prev[charKey],
            available: true,
            previewUrl: data.path
          }
        }));
      } else {
        alert('Gagal mengunggah gambar referensi: ' + data.error);
      }
    } catch (err) {
      alert('Error: ' + err.message);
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

    // Accordion 1: Strategy & Compliance
    if (config.basic_strategy) {
      setNarrativeMode(config.basic_strategy.narrative_mode || 'auto');
      setVoiceProvider(config.basic_strategy.voice_provider || 'minimax');
      if (typeof setVoicePersona === 'function') {
        setVoicePersona(config.basic_strategy.voice_persona || (config.basic_strategy.voice_provider === 'gemini' ? 'Kore' : 'Indonesian_casual_reporter_vv2'));
      }
      if (typeof setVoiceSpeed === 'function') {
        setVoiceSpeed(Number(config.basic_strategy.voice_speed ?? 1.0));
      }
      if (typeof setVoiceVolume === 'function') {
        setVoiceVolume(Number(config.basic_strategy.voice_volume ?? 1.0));
      }
      if (typeof setTtsModelQuality === 'function') {
        setTtsModelQuality(config.basic_strategy.tts_model_quality || 'speech-2.8-turbo');
      }
      setTargetLanguage(config.basic_strategy.target_language || 'id-ID');
      setTargetDemographic(config.basic_strategy.target_demographic || 'genz_casual');
      setTargetDemographicCustom(config.basic_strategy.target_demographic_custom || '');
      setCustomInstruction(config.basic_strategy.custom_instruction || '');
      setAiDirective(config.basic_strategy.ai_directive || '');
      setMandatoryOutroLine(config.basic_strategy.mandatory_outro_line || '');
      setSfxSetting(config.basic_strategy.sfx_setting || 'without_sfx');
      setEnableAudioSegment(Boolean(config.basic_strategy.enable_audio_segment));
      setEnableVoAudit(config.basic_strategy.enable_vo_audit ?? 1);
      setNextcloudParentFolder(config.basic_strategy.nextcloud_parent_folder || '/MAKNA_Assets');
    }

    // Accordion 2: Aesthetics & Veo Engine Settings
    if (config.visual_engine) {
      setVisualStyle(config.visual_engine.visual_style || 'Cinematic');
      setVisualMode(config.visual_engine.visual_mode || 'hybrid_lock');
      const mod = normalizeUiVideoModel(config.visual_engine.video_model || 'veo_31_lite');
      setVideoModel(mod);
      const dur = Number(config.visual_engine.clip_duration ?? (isOmniFlashModel(mod) ? 4 : 8));
      setClipDuration(dur);
      setFaceVisibility(config.visual_engine.face_visibility || 'Faceless');
      setTargetClipsCount(Number(config.visual_engine.target_clips_count ?? 4));
      setWordsPerClip(config.visual_engine.words_per_clip || getDefaultWordsPerClip(dur));
      setAspectRatio(config.visual_engine.aspect_ratio || '9:16');
      if (isOmniFlashModel(mod)) {
        setTargetAi('Google Veo Omni Flash');
      } else if (mod === 'veo_31_lite') {
        setTargetAi('Google Veo (8s)');
      } else {
        setTargetAi('Google Veo (5s)');
      }
    }

    // Accordion 3: Product Bridging Settings
    if (config.product_bridging) {
      setIsBridgingActive(Boolean(config.product_bridging.is_bridging_active));
      if (typeof setBridgingMode === 'function') {
        setBridgingMode(config.product_bridging.bridging_mode || 'select_existing');
      }
      const norm = normalizeBridgePayload(config.product_bridging, config.visual_engine, {
        targetClips: config.visual_engine?.target_clips_count || 4,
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

    // Accordion 4: Visual Identity
    if (config.visual_identity_preset_id || config.visual_overrides_json) {
      setIsVsoActive(true);
      setVisualIdentity({
        preset_id: config.visual_identity_preset_id || 'custom',
        inline_config: config.visual_identity_inline_config || null,
        visual_overrides_json: config.visual_overrides_json || null
      });
    } else if (config.visual_swap && config.visual_swap.is_vso_active) {
      setIsVsoActive(true);
      setVisualIdentity({
        preset_id: config.visual_swap.visual_identity_preset_id || 'custom',
        inline_config: config.visual_swap.visual_identity_inline_config || null,
        visual_overrides_json: config.visual_swap.visual_overrides_json || {
          character_concept: config.visual_swap.character_concept || 'faceless',
          subject_demographic: config.visual_swap.subject_demographic || 'syari_classic',
          wardrobe_style: config.visual_swap.wardrobe_style || 'amber_terracotta',
          wardrobe_style_custom: config.visual_swap.wardrobe_style_custom || '',
          lighting_style: config.visual_swap.lighting_style || 'window_daylight',
          lighting_style_custom: config.visual_swap.lighting_style_custom || '',
          visual_style_preset: config.visual_swap.visual_style_preset || '3d_claymation_cozy'
        }
      });
    } else {
      setIsVsoActive(false);
    }

    // Accordion 5: Workflow Defaults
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
      if (wf.ffmpeg_sync_option) setFfmpegSyncOption(wf.ffmpeg_sync_option);
      if (wf.ffmpeg_video_scale !== undefined) setFfmpegVideoScale(Number(wf.ffmpeg_video_scale));
    }
  };

  const handleSaveAsPreset = async (e) => {
    e.preventDefault();
    if (!newPresetLabel.trim() || !newPresetKey.trim()) {
      alert('Label dan Key preset wajib diisi.');
      return;
    }

    const presetConfig = {
      schema_version: '2',
      label: newPresetLabel.trim(),
      campaign_kinds: isBridgingActive ? ['product_campaign'] : ['brand_editorial'],
      basic_strategy: {
        narrative_mode: narrativeMode,
        voice_provider: voiceProvider,
        voice_persona: typeof voicePersona !== 'undefined' ? voicePersona : 'Indonesian_casual_reporter_vv2',
        voice_speed: typeof voiceSpeed !== 'undefined' ? Number(voiceSpeed) : 1.0,
        voice_volume: typeof voiceVolume !== 'undefined' ? Number(voiceVolume) : 1.0,
        tts_model_quality: typeof ttsModelQuality !== 'undefined' ? ttsModelQuality : 'speech-2.8-turbo',
        target_language: targetLanguage,
        target_demographic: targetDemographic,
        target_demographic_custom: targetDemographicCustom || '',
        custom_instruction: customInstruction || '',
        ai_directive: aiDirective || '',
        mandatory_outro_line: mandatoryOutroLine || '',
        sfx_setting: sfxSetting,
        enable_audio_segment: Boolean(enableAudioSegment),
        enable_vo_audit: enableVoAudit ? 1 : 0,
        nextcloud_parent_folder: nextcloudParentFolder || '/MAKNA_Assets',
        promotion_style: 'Softselling'
      },
      visual_engine: {
        visual_style: visualStyle,
        visual_mode: visualMode,
        video_model: videoModel,
        face_visibility: faceVisibility,
        target_clips_count: Number(targetClipsCount ?? 4),
        words_per_clip: wordsPerClip,
        aspect_ratio: aspectRatio,
        clip_duration: Number(clipDuration || 8)
      },
      product_bridging: {
        is_bridging_active: Boolean(isBridgingActive),
        bridging_mode: typeof bridgingMode !== 'undefined' ? bridgingMode : 'select_existing',
        bridge_at_clip: Number(bridgeSegments[0]?.at_clip ?? bridgeAtClip ?? 3),
        bridge_duration_clips: Number(bridgeSegments[0]?.duration_clips ?? bridgeDurationClips ?? 1),
        bridge_segments: bridgeSegments
      },
      visual_identity_preset_id: isVsoActive ? visualIdentity?.preset_id : null,
      visual_overrides_json: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json : null,
      visual_swap: {
        is_vso_active: Boolean(isVsoActive),
        character_concept: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.character_concept : 'faceless',
        subject_demographic: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.subject_demographic : 'syari_classic',
        wardrobe_style: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.wardrobe_style : 'amber_terracotta',
        wardrobe_style_custom: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.wardrobe_style_custom : '',
        lighting_style: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.lighting_style : 'window_daylight',
        lighting_style_custom: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.lighting_style_custom : '',
        visual_style_preset: isVsoActive && visualIdentity?.preset_id === 'custom' ? visualIdentity.visual_overrides_json?.visual_style_preset : '3d_claymation_cozy',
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
        enable_glabs: true,
        enable_ffmpeg: true,
        enable_social_post: false,
        upload_markdown: true,
        upload_spreadsheet: true,
        ffmpeg_sync_option: 'smart_sync',
        ffmpeg_video_scale: 1.0,
        ffmpeg_sfx_volume: 0.0,
        ffmpeg_bgm_volume: 0.0,
        facebook_page_id: '',
        facebook_server_url: '',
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

      alert(`Preset "${newPresetLabel}" berhasil disimpan.`);
      setShowPresetSaveModal(false);
      setNewPresetLabel('');
      setNewPresetKey('');
      fetchPresets();
    } catch (err) {
      alert(err.message);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (!captureMode) fetchPlanners();
      fetchBrandProfiles();
      fetchPresets();

      fetch('/api/auth/me')
        .then(r => r.json())
        .then(u => {
          if (u.authenticated) setUser(u.user);
        })
        .catch(() => {});

      if (initialPlannerId) {
        setSelectedPlannerId(initialPlannerId);
        loadPlannerDetail(initialPlannerId);
      }
    }
  }, [isOpen, initialPlannerId]);

  async function fetchPlanners() {
    try {
      const res = await fetch('/api/content-planner?exclude_consumed=true');
      const data = await res.json();
      if (data.success) {
        setPlanners(data.planners || []);
      }
    } catch (e) {
      console.error('[ImportPlannerModal] Fetch planners error:', e);
    }
  }

  async function fetchBrandProfiles() {
    try {
      const res = await fetch('/api/v2/brand-profiles');
      if (res.ok) {
        const data = await res.json();
        setBrandProfiles(data.data || []);
      }
    } catch (_) {}
  }

  useEffect(() => {
    if (!planner || brandProfiles.length === 0) return;
    const match = planner.brand_id
      ? brandProfiles.find(profile => profile.id === planner.brand_id)
      : brandProfiles.find(profile => profile.brand_name?.trim().toLowerCase() === planner.account_name?.trim().toLowerCase());
    if (match) {
      setSelectedBrandId(match.id);
      setAccountName(match.brand_name);
      if (match.nextcloud_target_folder) {
        setNextcloudParentFolder(match.nextcloud_target_folder);
      }
    }
  }, [planner, brandProfiles]);

  async function loadPlannerDetail(id) {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/content-planner/${id}`);
      const data = await res.json();
      if (data.success && data.planner) {
        const p = data.planner;
        setPlanner(p);
        const rList = p.rows || [];
        setRows(rList);
        setSelectedRowIds(rList.map(r => r.id));
        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`;
        const acc = p.account_name || 'Umum';
        const isRecipe = p.planner_focus === 'recipe_campaign';
        const prefix = isRecipe ? '[ Recipe OPC' : '[ OPC';
        setCampaignName(`${prefix} ${dateStr} ] - ${acc} - ${p.title || p.product_name || ''}`);
        setAccountName(acc);
        setProductName(p.product_name || '');
        setProductDesc(p.product_description || '');
        setProductUsp(p.product_usp || '');
        setProductRefImage(p.product_ref_image || p.product_photo_url || '');
        if (p.planner_focus === 'brand_editorial' || isRecipe) {
          setIsBridgingActive(false);
        } else {
          setIsBridgingActive(true);
        }
        if (isRecipe) {
          setVisualStyle('photorealistic_culinary');
          setNarrativeMode('Storytelling');
        } else if (p.visual_style || p.metadata_json?.visual_style) {
          setVisualStyle(p.visual_style || p.metadata_json.visual_style);
        }
        setCustomInstruction('');
        setAiDirective(isRecipe ? 'Konten edukasi resep & kreasi kuliner autentik.' : 'Konten edukasi brand; jangan mengarang atau membahas produk tertentu.');
        const instructions = resolvePlannerInstructions(p);
        setMandatoryOutroLine(instructions.mandatoryOutroLine || 'jangan lupa follow dan komen mau ya!');
        if (p.target_audience) {
          setTargetDemographic(p.target_audience);
        }

        if (p.brand_id) setSelectedBrandId(p.brand_id);
      }
    } catch (e) {
      console.error('[ImportPlannerModal] Load planner detail error:', e);
    } finally {
      setLoading(false);
    }
  }

  function handleSelectPlanner(id) {
    setSelectedPlannerId(id);
    if (id) loadPlannerDetail(id);
    else {
      setPlanner(null);
      setRows([]);
      setSelectedRowIds([]);
      setAccountName('');
      setProductName('');
      setProductDesc('');
      setProductUsp('');
      setProductRefImage('');
      setCustomInstruction('');
      setAiDirective('');
      setMandatoryOutroLine('');
    }
  }

  function toggleRowSelection(rowId) {
    setSelectedRowIds(prev =>
      prev.includes(rowId) ? prev.filter(id => id !== rowId) : [...prev, rowId]
    );
  }

  function toggleAllRows() {
    if (selectedRowIds.length === rows.length) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(rows.map(r => r.id));
    }
  }

  async function handleSubmit(e, targetStatus = 'running') {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedPlannerId) {
      alert('Pilih Content Planner terlebih dahulu');
      return;
    }
    if (selectedRowIds.length === 0) {
      alert('Pilih setidaknya 1 baris strategi konten untuk di-ingest');
      return;
    }

    let effectiveProfile = planner?.universe_profile || 'pawville';
    if (planner && planner.content_world === 'cartoon_universe') {
      const usedChars = getUsedCharacters();
      if (usedChars.includes('kio') || usedChars.includes('bimo')) {
        effectiveProfile = 'kio-wonders';
      } else if (usedChars.includes('luna') || usedChars.includes('miko')) {
        effectiveProfile = 'wonderquest-kids';
      }
      const missing = usedChars.filter(charKey => {
        const status = characterStatuses[charKey];
        if (status && status.available) return false;
        const charInManifest = manifest?.characters?.[charKey];
        if (charInManifest && (charInManifest.available || (charInManifest.identity_reference_path && !charInManifest.identity_reference_path.includes('identity-anchor.png')) || (charInManifest.reference_image_path && !charInManifest.reference_image_path.includes('identity-anchor.png')))) {
          return false;
        }
        return true;
      });
      if (missing.length > 0) {
        alert(`Produksi diblokir: Karakter wajib berikut belum memiliki reference image kanonis: ${missing.map(m => m.toUpperCase()).join(', ')}.`);
        return;
      }
    }

    try {
      setSubmitting(true);
      setSubmitStatusTarget(targetStatus);
      const payload = {
        planner_id: selectedPlannerId,
        selected_row_ids: selectedRowIds,
        campaign_name: campaignName,
        global_settings: {
          status: targetStatus,
          execution_mode: executionMode,
          universe_profile: effectiveProfile,
          brand_profile_id: selectedBrandId || null,
          account_name: accountName || null,
          custom_instruction: customInstruction,
          ai_directive: aiDirective,
          mandatory_outro_line: mandatoryOutroLine,
          narrative_mode: narrativeMode,
          visual_style: visualStyle,
          target_ai: isOmniFlashModel(videoModel) ? 'Google Veo Omni Flash' : targetAi,
          video_model: videoModel,
          clip_duration: Number(clipDuration),
          aspect_ratio: aspectRatio,
          face_visibility: faceVisibility,
          target_clips_count: Number(targetClipsCount),
          words_per_clip: wordsPerClip,
          visual_mode: planner?.content_world === 'cartoon_universe' ? 'hybrid_lock' : (executionMode === 'full_autopilot' ? 'pure_t2v' : visualMode),
          scheduler_pause_at: executionMode === 'full_autopilot' ? null : 'tts',
          is_bridging_active: isBridgingActive ? 1 : 0,
          bridge_at_clip: Number(bridgeAtClip),
          bridge_duration_clips: Number(bridgeDurationClips),
          bridge_segments: isBridgingActive ? bridgeSegments : [],
          bridging_mode: bridgingMode,
          product_ref_image_path: productRefImage || null,
          enable_vo_audit: enableVoAudit,
          enable_audio_segment: enableAudioSegment ? 1 : 0,
          sfx_setting: sfxSetting,
          voice_provider: voiceProvider,
          target_language: targetLanguage,
          target_demographic: targetDemographic,
          target_demographic_custom: targetDemographicCustom,
          nextcloud_parent_folder: nextcloudParentFolder.trim(),
          audio_engine_mode: audioEngineMode,
          no_vo_audio_bed: noVoAudioBed,
          on_screen_text_mode: onScreenTextMode,
          enable_tts: audioEngineMode === 'minimax_tts' && enableTts ? 1 : 0,
          enable_glabs: enableGlabs ? 1 : 0,
          enable_ffmpeg: enableFfmpeg ? 1 : 0,
          enable_social_post: enableSocialPost ? 1 : 0,
          voice_persona: voicePersona,
          voice_speed: voiceSpeed,
          voice_volume: voiceVolume,
          ffmpeg_sync_option: ffmpegSyncOption,
          ffmpeg_video_scale: Number(ffmpegVideoScale),
          ffmpeg_sfx_volume: 0.0,
          ffmpeg_bgm_volume: 0.0,
          target_spreadsheet_id: '',
          visual_identity_preset_id: isVsoActive ? visualIdentity.preset_id : null,
          visual_overrides_json: isVsoActive && visualIdentity.preset_id === 'custom' ? visualIdentity.visual_overrides_json : null
        }
      };

      if (onConfigurationSubmit) {
        await onConfigurationSubmit(payload);
        return;
      }

      const res = await fetch('/api/v2/pillar-campaigns/ingest-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data.success) {
        if (onSuccess) onSuccess({ ...data, status: targetStatus });
        onClose();
      } else {
        alert('Gagal mengimpor planner: ' + (data.error || 'Terjadi kesalahan'));
      }
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;


  function validateStudioStep(step) {
    if (step===0 && (!selectedPlannerId || !selectedRowIds.length)) { alert('Pilih minimal satu baris Content Planner untuk batch ini.'); return false; }
    return true;
  }

const canonicalConfigurationForm0 = (<form onSubmit={handleSubmit}>
          {/* Top Mode Header Banner */}
          {(!captureMode || studioStep === 0) && (<div style={{
            padding: '12px 16px', background: planner?.planner_focus === 'recipe_campaign' ? "var(--status-warning-soft)" : 'var(--status-neutral-soft)',
            border: `1px solid ${planner?.planner_focus === 'recipe_campaign' ? "var(--status-warning)" : 'var(--status-neutral-soft)'}`,
            borderRadius: '10px', marginBottom: '16px', color: planner?.planner_focus === 'recipe_campaign' ? "var(--status-warning)" : 'var(--status-neutral)',
            fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px'
          }}>
            <span>{planner?.planner_focus === 'recipe_campaign' ? '🍳 Mode Impor Recipe Campaign ke Engine Produksi Autopilot OPC' : '📊 Mode Impor Content Planner Master ke Engine Produksi Autopilot OPC'}</span>
          </div>)}

          {/* EXECUTION MODE SWITCHER (Full Auto Pilot vs Manual Review) */}
          {(!captureMode || studioStep === 0) && (<div style={{ padding: '16px 20px', border: '1px solid var(--border-subtle)', borderRadius: '10px', background: 'var(--surface-interactive)', marginBottom: '20px' }}>
            <label style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: 700 }}>
              <span>🚀 Mode Eksekusi Pipeline:</span>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
              <div
                onClick={() => {
                  setExecutionMode('full_autopilot');
                  setVisualMode('pure_t2v');
                }}
                style={{
                  border: `1px solid ${executionMode === 'full_autopilot' ? 'var(--status-success)' : 'var(--surface)'}`,
                  background: executionMode === 'full_autopilot' ? 'var(--status-success-soft)' : 'var(--surface)',
                  borderRadius: 8,
                  padding: '12px 16px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: executionMode === 'full_autopilot' ? 'var(--status-success)' : 'var(--text-primary)' }}>
                    🤖 Mode Full Auto Pilot
                  </span>
                  {executionMode === 'full_autopilot' && <span style={{ fontSize: '0.75rem', background: 'var(--status-success)', color: 'var(--text-primary)', padding: '2px 8px', borderRadius: 12, fontWeight: 700 }}>Aktif</span>}
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                  Otomatis jalan penuh dari Storyboard ➔ TTS ➔ G-Labs Video ➔ FFmpeg tanpa jeda review. Visual mode dikunci ke Pure Text-to-Video.
                </p>
              </div>

              <div
                onClick={() => setExecutionMode('manual_review')}
                style={{
                  border: `1px solid ${executionMode === 'manual_review' ? 'var(--status-warning)' : 'var(--surface)'}`,
                  background: executionMode === 'manual_review' ? 'var(--status-warning-soft)' : 'var(--surface)',
                  borderRadius: 8,
                  padding: '12px 16px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: executionMode === 'manual_review' ? 'var(--status-warning)' : 'var(--text-primary)' }}>
                    👁️ Mode Manual Review (Fase 1 & 2)
                  </span>
                  {executionMode === 'manual_review' && <span style={{ fontSize: '0.75rem', background: 'var(--status-warning)', color: "var(--text-primary)", padding: '2px 8px', borderRadius: 12 }}>Aktif</span>}
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                  Fase 1 Discovery berhenti untuk review storyboard & naskah. Fase 2 produksi dijalankan manual setelah persetujuan.
                </p>
              </div>
            </div>
          </div>)}

          {/* PRESET SELECTOR */}
          {(!captureMode || studioStep === 0) && (<div style={{ padding: '16px 24px', background: 'var(--status-neutral-soft)', border: '1px solid var(--status-neutral-soft)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: '20px' }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--status-neutral)' }}>📋 Gunakan Preset:</span>
              <select
                value={selectedPresetKey}
                onChange={(e) => {
                  const key = e.target.value;
                  setSelectedPresetKey(key);
                  const preset = presets.find(p => p.key === key);
                  if (preset) applyPresetToForm(preset);
                }}
                style={{ maxWidth: 300, background: 'var(--surface)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '8px 12px', fontSize: '13px', outline: 'none', cursor: 'pointer' }}
              >
                <option value="">-- Buat dari Awal (Tanpa Preset) --</option>
                {presets.map(p => (
                  <option key={p.key} value={p.key}>{p.label}{p.is_system ? ' (System)' : ''}</option>
                ))}
              </select>
            </div>
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setNewPresetLabel('');
                  setNewPresetKey('');
                  setShowPresetSaveModal(true);
                }}
                style={{ padding: '8px 12px', fontSize: '12px', background: 'var(--surface-interactive)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}
              >
                💾 Simpan Form sebagai Preset
              </button>
            )}
          </div>)}

          {/* Structured 4 Accordions Stack */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>

            {/* ACCORDION 1: Basic Creative Strategy & Planner Master */}
            {(!captureMode || studioStep === 0) && (<div style={{ background: 'var(--surface)', borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
              {!captureMode && (<div
                onClick={() => setActiveAccordion(0)}
                style={{
                  padding: '14px 18px', background: activeAccordion === 0 ? 'var(--status-neutral-soft)' : 'var(--surface)',
                  color: activeAccordion === 0 ? 'var(--status-neutral)' : 'var(--text-primary)', fontWeight: 700, fontSize: '14px',
                  cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <span>1. Basic Creative Strategy & Planner Master</span>
                <span>{activeAccordion === 0 ? '▲' : '▼'}</span>
              </div>)}

              {activeAccordion === 0 && (
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {!initialPlannerId && (
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--status-neutral)', display: 'block', marginBottom: '6px' }}>
                        📊 Pilih Content Planner Master:
                      </label>
                      <select
                        value={selectedPlannerId}
                        disabled={Boolean(onConfigurationSubmit && initialPlannerId)}
                        onChange={(e) => handleSelectPlanner(e.target.value)}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                      >
                        <option value="">-- Pilih Content Planner --</option>
                        {planners.map(p => (
                          <option key={p.id} value={p.id}>{p.title || p.planner_name} ({p.planner_focus === 'brand_editorial' ? 'Brand Editorial' : p.product_name})</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {loading ? (
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center', padding: '12px' }}>Memuat detail planner...</div>
                  ) : planner && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {/* Product Visual Verification Card */}
                      <div style={{
                        padding: '12px 14px', borderRadius: '10px',
                        background: "var(--surface-interactive)", border: '1px solid var(--status-success-soft)',
                        display: 'flex', gap: '12px', alignItems: 'center'
                      }}>
                        <div style={{
                          width: '72px', height: '72px', borderRadius: '8px', overflow: 'hidden', flexShrink: 0,
                          background: 'var(--surface)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {productRefImage ? (
                            <img
                              src={productRefImage.startsWith('http') || productRefImage.startsWith('/api/') ? productRefImage : `/api/v2/products/image?path=${encodeURIComponent(productRefImage)}`}
                              alt={productName || 'Product'}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              onError={(e) => { e.target.style.display = 'none'; }}
                            />
                          ) : (
                            <span style={{ fontSize: '24px' }}>📦</span>
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                            <span style={{
                              fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px',
                              background: 'var(--status-success-soft)', color: 'var(--status-success)', border: '1px solid var(--status-success-soft)'
                            }}>
                              ✓ Verified Clean Photo
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {productRefImage ? productRefImage.split('/').pop() : 'Tanpa foto clean'}
                            </span>
                          </div>
                          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {planner.planner_focus === 'brand_editorial' ? 'Brand Editorial — produk tidak wajib' : (productName || planner.product_name || 'Tanpa Nama Produk')}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {productUsp || productDesc || planner.product_description || 'Visual produk terverifikasi untuk proses pembuatan kampanye.'}
                          </div>
                        </div>
                      </div>

                      {/* Selected Planner Rows List */}
                      <div style={{ background: 'var(--status-neutral-soft)', padding: '14px', borderRadius: '8px', border: '1px solid var(--status-neutral-soft)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                            📋 Baris Planner ({selectedRowIds.length} dari {rows.length} terpilih) | Platform: {planner.platform?.toUpperCase()}
                          </span>
                          <button
                            type="button"
                            onClick={toggleAllRows}
                            style={{ background: 'var(--surface-interactive)', border: 'none', color: 'var(--link)', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', fontWeight: 600 }}
                          >
                            {selectedRowIds.length === rows.length ? 'Batal Pilih Semua' : 'Pilih Semua Row'}
                          </button>
                        </div>

                        <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', background: 'var(--surface)', padding: '8px', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                          {rows.map(r => {
                            const isRecipe = planner?.planner_focus === 'recipe_campaign';
                            let recipeIdea = {};
                            if (isRecipe && r.recipe_idea_json) {
                              try {
                                recipeIdea = typeof r.recipe_idea_json === 'string' ? JSON.parse(r.recipe_idea_json) : r.recipe_idea_json;
                              } catch (_) {}
                            }
                            const displayTitle = recipeIdea.title || r.title;
                            const displayHook = recipeIdea.hook || r.hook;
                            const displayPillar = isRecipe ? (recipeIdea.category || r.pillar || 'Resep') : r.pillar;

                            return (
                              <label key={r.id} style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', padding: '4px 6px', borderRadius: '4px' }}>
                                <input
                                  type="checkbox"
                                  checked={selectedRowIds.includes(r.id)}
                                  onChange={() => toggleRowSelection(r.id)}
                                />
                                <span style={{ fontWeight: 600, color: isRecipe ? "var(--status-warning)" : 'var(--status-neutral)', whiteSpace: 'nowrap' }}>
                                  #{r.sequence} [{displayPillar}]
                                </span>
                                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, color: 'var(--text-primary)' }}>
                                  {displayTitle ? <strong style={{ color: 'var(--text-primary)' }}>{displayTitle} — </strong> : null}
                                  <span style={{ color: 'var(--text-muted)' }}>{displayHook}</span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Character Reference Lock Section */}
                      {manifest && (
                        <div style={{ background: 'var(--status-warning-soft)', padding: '16px', borderRadius: '10px', border: '1px solid var(--status-warning-soft)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--status-warning)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>🔒</span> Character Reference Lock (v{manifest.version})
                            </span>
                            <span style={{ fontSize: '10px', background: 'var(--status-warning-soft)', color: 'var(--status-warning)', padding: '2px 8px', borderRadius: '12px', fontWeight: 700 }}>
                              Wajib Aktif
                            </span>
                          </div>

                          <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                            Reference karakter digunakan untuk membuat start frame setiap klip. Reference ini bukan start frame final.
                          </p>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                            {getUsedCharacters().map(charKey => {
                              const char = manifest.characters[charKey];
                              if (!char) return null;
                              const status = characterStatuses[charKey];
                              const isAvailable = status?.available;
                              const previewUrl = status?.previewUrl;

                              return (
                                <div key={charKey} style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'var(--surface)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                                  <div style={{ width: '48px', height: '48px', borderRadius: '6px', overflow: 'hidden', background: 'var(--surface)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    {isAvailable && previewUrl ? (
                                      <img src={previewUrl.startsWith('http') || previewUrl.startsWith('/universe-assets/') ? previewUrl : `/universe-assets/${previewUrl}`} alt={char.display_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    ) : (
                                      <span style={{ fontSize: '20px' }}>❓</span>
                                    )}
                                  </div>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>{char.display_name}</span>
                                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>v{char.version}</span>
                                      <span style={{
                                        fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px',
                                        background: isAvailable ? 'var(--status-success-soft)' : 'var(--status-danger-soft)',
                                        color: isAvailable ? 'var(--status-success)' : 'var(--status-danger)',
                                        border: isAvailable ? '1px solid var(--status-success-soft)' : '1px solid var(--status-danger-soft)'
                                      }}>
                                        {isAvailable ? 'Tersedia kanonis ✅' : 'Belum Tersedia ⚠️'}
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {char.canonical_description}
                                    </div>
                                  </div>
                                  <div>
                                    <label style={{ display: 'inline-block', background: 'var(--surface)', color: 'var(--text-primary)', fontSize: '11px', fontWeight: 600, padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', border: '1px solid var(--border-strong)' }}>
                                      📤 {isAvailable ? 'Ganti Foto' : 'Unggah Foto'}
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handleUploadCharacterRef(charKey, e.target.files[0])}
                                        style={{ display: 'none' }}
                                      />
                                    </label>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span>🏷️ Nama Akun (Brand Account):</span>
                      <span style={{ fontSize: '11px', color: 'var(--status-neutral)', fontWeight: 600 }}>💡 Terisi Otomatis dari Planner</span>
                    </label>
                    <select
                      value={selectedBrandId}
                      onChange={e => {
                        const profile = brandProfiles.find(item => item.id === e.target.value);
                        const newAcc = profile?.brand_name || '';
                        setSelectedBrandId(profile?.id || '');
                        setAccountName(newAcc);
                        const now = new Date();
                        const dateStr = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`;
                        setCampaignName(`[ OPC ${dateStr} ] - ${newAcc ? newAcc + ' - ' : ''}`);
                      }}
                      style={{
                        width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)', borderRadius: '8px'
                      }}
                    >
                      <option value="">-- Pilih Nama Akun Brand --</option>
                      {brandProfiles.map(bp => (
                        <option key={bp.id} value={bp.id}>
                          {bp.brand_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Nama Kampanye OPC:</label>
                    <input
                      type="text"
                      value={campaignName}
                      onChange={e => setCampaignName(e.target.value)}
                      placeholder="cth: [OPC Planner] Kampanye Produk"
                      style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Mode Narasi:</label>
                    <select
                      value={narrativeMode}
                      onChange={e => setNarrativeMode(e.target.value)}
                      style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                    >
                      <option value="auto">✨ Auto-Detect dari Content Planner (Rekomendasi)</option>
                      <option value="Storytelling">Storytelling (Bercerita / Vlog)</option>
                      <option value="Promo Hard Sell">Promo Hard Sell (Langsung Penawaran)</option>
                      <option value="Educational Review">Educational Review (Edukasi & Ulasan)</option>
                      <option value="Direct_Showcase">Direct Showcase (Shopee 2 Klip — Produk di Klip 1)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>AI Directive / Guardrail (Staging Override):</label>
                    <textarea
                      value={aiDirective}
                      onChange={e => setAiDirective(e.target.value)}
                      rows={2}
                      placeholder="Instruksi kontrol AI internal..."
                      style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', resize: 'vertical' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Mandatory Outro Line (Staging Override):</label>
                    <input
                      type="text"
                      value={mandatoryOutroLine}
                      onChange={e => setMandatoryOutroLine(e.target.value)}
                      placeholder="Kalimat wajib di akhir klip voiceover..."
                      style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Custom Instruction (Instruksi Tambahan AI):</label>
                    <textarea
                      value={customInstruction}
                      onChange={e => setCustomInstruction(e.target.value)}
                      rows={3}
                      placeholder="Instruksi tambahan untuk prompt generator AI..."
                      style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', resize: 'vertical' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>TTS Voice Provider:</label>
                      <select
                        value={voiceProvider}
                        onChange={e => setVoiceProvider(e.target.value)}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value="minimax">MiniMax AI Voice (Indonesian)</option>
                        <option value="gemini">Gemini Live TTS</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Bahasa Naskah Voiceover:</label>
                      <select
                        value={targetLanguage}
                        onChange={e => {
                          const newLang = e.target.value;
                          setTargetLanguage(newLang);
                          setVoicePersona(getDefaultVoicePersona(voiceProvider, newLang));
                        }}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value="id-ID">Bahasa Indonesia (id-ID)</option>
                        <option value="en-US">English (en-US)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--status-neutral)', fontWeight: 700, display: 'block', marginBottom: '6px' }}>🎯 Target Demografi & Tone Bahasa:</label>
                      <select
                        value={targetDemographic}
                        onChange={e => setTargetDemographic(e.target.value)}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        {getDemographicOptions(targetLanguage).map(d => (
                          <option key={d.id} value={d.id}>{d.label}</option>
                        ))}
                      </select>
                      {targetDemographic === 'custom' && (
                        <input
                          type="text"
                          placeholder={targetLanguage === 'en-US' ? 'Example: Busy college athletes on a budget' : 'Contoh: Mahasiswa Rantau yang Hemat'}
                          value={targetDemographicCustom}
                          onChange={e => setTargetDemographicCustom(e.target.value)}
                          style={{ width: '100%', marginTop: '6px', padding: '8px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px' }}
                        />
                      )}
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Audio Segmenting:</label>
                      <select
                        value={enableAudioSegment ? 'enabled' : 'disabled'}
                        onChange={e => setEnableAudioSegment(e.target.value === 'enabled')}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value="disabled">Disabled (Single VO File)</option>
                        <option value="enabled">Enabled (Segment Per Clip)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>SFX Setting:</label>
                      <select
                        value={sfxSetting}
                        onChange={e => setSfxSetting(e.target.value)}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value="without_sfx">🔇 Without SFX (Default)</option>
                        <option value="with_sfx">🔊 With SFX</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Audit Kepatuhan TikTok Safe:</label>
                      <select
                        value={enableVoAudit}
                        onChange={e => setEnableVoAudit(Number(e.target.value))}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value={1}>✅ Yes (Audit Compliance & Render 2 Versi VO)</option>
                        <option value={0}>❌ No (Tanpa Audit Compliance)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>📁 Parent Folder Nextcloud:</label>
                      <input
                        type="text"
                        value={nextcloudParentFolder}
                        onChange={e => setNextcloudParentFolder(e.target.value)}
                        placeholder="cth: /MAKNA_Assets"
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      />
                    </div>
                  </div>

                  {brandProfiles.length > 0 && (
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>🧬 Brand Profile (Opsional):</label>
                      <select
                        value={selectedBrandId}
                        onChange={e => {
                          const profile = brandProfiles.find(item => item.id === e.target.value);
                          setSelectedBrandId(profile?.id || '');
                          setAccountName(profile?.brand_name || '');
                          if (profile?.nextcloud_target_folder) {
                            setNextcloudParentFolder(profile.nextcloud_target_folder);
                          }
                        }}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value="">-- Tanpa Brand (Generik) --</option>
                        {brandProfiles.map(bp => (
                          <option key={bp.id} value={bp.id}>{bp.brand_name} ({bp.tone_of_voice})</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>)}

            {/* ACCORDION 2: Aesthetics & Visual Engine Settings */}
            {(!captureMode || studioStep === 1) && (<div style={{ background: 'var(--surface)', borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
              {!captureMode && (<div
                onClick={() => setActiveAccordion(1)}
                style={{
                  padding: '14px 18px', background: activeAccordion === 1 ? 'var(--status-neutral-soft)' : 'var(--surface)',
                  color: activeAccordion === 1 ? 'var(--status-neutral)' : 'var(--text-primary)', fontWeight: 700, fontSize: '14px',
                  cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <span>2. Aesthetics & Visual Engine Settings</span>
                <span>{activeAccordion === 1 ? '▲' : '▼'}</span>
              </div>)}

              {activeAccordion === 1 && (
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Visual Style (Gaya Visual):</label>
                      <select value={visualStyle} onChange={e => setVisualStyle(e.target.value)} style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}>
                        <option value="Cinematic">Cinematic</option>
                        <option value="metaphoric_faceless">🎭 Metafora Objek Faceless (Sinematik)</option>
                        <option value="investigative_faceless">🔍 Investigasi Fakta Faceless (Whistleblower &amp; Cold Case)</option>
                        <option value="UGC">UGC</option>
                        <option value="Macrophotography">Macrophotography</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span>Visual Mode (Metode Generasi):</span>
                        {planner?.content_world === 'cartoon_universe' ? (
                          <span style={{ fontSize: '11px', color: 'var(--status-warning)', fontWeight: 700 }}>
                            🔒 Terkunci Hybrid Lock (Wajib Cartoon)
                          </span>
                        ) : executionMode === 'full_autopilot' && (
                          <span style={{ fontSize: '11px', color: 'var(--status-success)', fontWeight: 700 }}>
                            🔒 Terkunci Pure T2V
                          </span>
                        )}
                      </label>
                      <select
                        value={planner?.content_world === 'cartoon_universe' ? 'hybrid_lock' : (executionMode === 'full_autopilot' ? 'pure_t2v' : visualMode)}
                        onChange={e => setVisualMode(e.target.value)}
                        disabled={executionMode === 'full_autopilot' || planner?.content_world === 'cartoon_universe'}
                        style={{
                          width: '100%',
                          padding: '10px',
                          background: 'var(--surface)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: '8px',
                          opacity: executionMode === 'full_autopilot' ? 0.7 : 1,
                          cursor: executionMode === 'full_autopilot' ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <option value="hybrid_lock">Double-Pass Pixel Lock (T2I ➜ I2V) — Presisi Tinggi (Rekomendasi Resep & Produk)</option>
                        <option value="pure_t2v">Pure Text-To-Video (T2V Langsung) — Cepat & Hemat Antrean (1-Pass)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Model Video Veo:</label>
                      <select
                        value={videoModel}
                        onChange={e => {
                          const mod = e.target.value;
                          setVideoModel(mod);
                          if (!isOmniFlashModel(mod) && clipDuration === 10) {
                            setClipDuration(8);
                            setWordsPerClip(getDefaultWordsPerClip(8));
                          }
                        }}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        {VIDEO_MODELS.map(m => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Durasi per Klip Video:</label>
                      <select
                        value={clipDuration}
                        onChange={e => {
                          const dur = Number(e.target.value);
                          setClipDuration(dur);
                          setWordsPerClip(getDefaultWordsPerClip(dur));
                        }}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                      >
                        <option value={4}>4s per klip</option>
                        <option value={6}>6s per klip</option>
                        <option value={8}>8s per klip (Default)</option>
                        {isOmniFlashModel(videoModel) && (
                          <option value={10}>10s per klip (Khusus Omni Flash 1.2)</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Face Visibility:</label>
                      <select value={faceVisibility} onChange={e => setFaceVisibility(e.target.value)} style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}>
                        <option value="Faceless">Faceless (Tanpa Wajah - Fokus Aksi Tangan)</option>
                        <option value="POV">POV (Sudut Pandang Utama)</option>
                        <option value="Silhouette">Silhouette (Siluet Estetik)</option>
                        <option value="cartoon_face">Cartoon Face (Kartun Ekspresif)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Jumlah Klip Video (N):</label>
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={targetClipsCount}
                        onChange={e => setTargetClipsCount(Number(e.target.value))}
                        style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}
                        required
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Batasan Kata ({clipDuration}s):</label>
                      <select value={wordsPerClip} onChange={e => setWordsPerClip(e.target.value)} style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}>
                        {getWordsPerClipOptions(clipDuration).map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Aspect Ratio:</label>
                      <select value={aspectRatio} onChange={e => setAspectRatio(e.target.value)} style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}>
                        <option value="9:16">9:16 (Vertical TikTok/Reels)</option>
                        <option value="16:9">16:9 (Horizontal YouTube)</option>
                        <option value="1:1">1:1 (Square Feed)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>)}

            {/* ACCORDION 3: Product Bridging Settings */}
            {(!captureMode || studioStep === 2) && (<div style={{ background: 'var(--surface)', borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
              {!captureMode && (<div
                onClick={() => setActiveAccordion(2)}
                style={{
                  padding: '14px 18px', background: activeAccordion === 2 ? 'var(--status-neutral-soft)' : 'var(--surface)',
                  color: activeAccordion === 2 ? 'var(--status-neutral)' : 'var(--text-primary)', fontWeight: 700, fontSize: '14px',
                  cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <span>3. Product Bridging Settings</span>
                <span>{activeAccordion === 2 ? '▲' : '▼'}</span>
              </div>)}

              {activeAccordion === 2 && (
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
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
                      id="modalIngestAffiliateCheck"
                      checked={isBridgingActive}
                      onChange={e => setIsBridgingActive(e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: 'var(--action-primary)', cursor: 'pointer', marginTop: '2px' }}
                    />
                    <div>
                      <label htmlFor="modalIngestAffiliateCheck" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', cursor: 'pointer', display: 'block' }}>
                        🛒 Sertakan Rekomendasi Produk & Affiliate (Shopee FB & Link di Bio)
                      </label>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4, display: 'block', marginTop: '2px' }}>
                        Saat aktif, baris Content Planner yang di-ingest akan memuat rekomendasi produk dengan link aktif Shopee untuk Facebook dan arahan Link di Bio untuk Instagram, TikTok, Shorts &amp; Threads. Uncheck untuk kampanye pilar murni edukasi tanpa jualan.
                      </span>
                    </div>
                  </div>

                  {isBridgingActive && (
                    <>
                      <BridgeSegmentsEditor
                        segments={bridgeSegments}
                        onChange={applyBridgeSegmentsChange}
                        targetClips={Number(targetClipsCount || 4)}
                        fallbackAtClip={bridgeAtClip}
                        fallbackDurationClips={bridgeDurationClips}
                        singleZoneOnly={visualStyle === 'investigative_faceless'}
                      />

                      <div>
                        <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Metode Penyertaan Produk:</label>
                        <select value={bridgingMode} onChange={e => setBridgingMode(e.target.value)} style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px' }}>
                          <option value="manual_input">📸 Autofetch dari Content Planner Master</option>
                          <option value="select_existing">📦 Pilih Produk Terdaftar</option>
                          <option value="url_extract">🔗 Extract dari URL Marketplace</option>
                        </select>
                      </div>

                      {/* Autofetch Visual Status Badge */}
                      <div style={{ padding: '12px 14px', background: 'var(--status-success-soft)', border: '1px solid var(--status-success-soft)', borderRadius: '8px', color: 'var(--status-success)', fontSize: '12px' }}>
                        <div style={{ fontWeight: 700, marginBottom: '2px' }}>✓ Data & Foto Studio Produk Terhubung ke Content Planner:</div>
                        <div>• Produk: <b>{productName || 'Mengikuti Planner'}</b></div>
                        <div>• Foto Ref: <b>{productRefImage || 'Tersedia di Planner Master'}</b></div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>)}

            {/* ACCORDION 4: Visual Swap Overrides (100% Copy Persis dari Mass OPC app/pillar-campaigns/page.js) */}
            {(!captureMode || studioStep === 3) && (<div style={{ background: 'var(--surface)', borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
              {!captureMode && (<div
                onClick={() => setActiveAccordion(3)}
                style={{
                  padding: '14px 18px', background: activeAccordion === 3 ? 'var(--status-neutral-soft)' : 'var(--surface)',
                  color: activeAccordion === 3 ? 'var(--status-neutral)' : 'var(--text-primary)', fontWeight: 700, fontSize: '14px',
                  cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <span>4. Visual Identity</span>
                <span>{activeAccordion === 3 ? '▲' : '▼'}</span>
              </div>)}

              {activeAccordion === 3 && (
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <label className="switch">
                      <input
                        type="checkbox"
                        id="vsoToggleModal"
                        checked={isVsoActive}
                        onChange={e => setIsVsoActive(e.target.checked)}
                      />
                      <span className="slider"></span>
                    </label>
                    <label htmlFor="vsoToggleModal" style={{ cursor: 'pointer', fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      🎭 Aktifkan Visual Identity
                    </label>
                  </div>

                  {isVsoActive && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <VisualIdentitySelector
                        value={visualIdentity}
                        onChange={setVisualIdentity}
                        allowLegacyCustom={true}
                        campaignKind="pillar_campaign"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>)}

            {/* ACCORDION 5: Workflow & Video Studio Settings */}
            {(!captureMode || studioStep === 4) && (<div style={{ background: 'var(--surface)', borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
              {!captureMode && (<div
                onClick={() => setActiveAccordion(4)}
                style={{
                  padding: '14px 18px', background: activeAccordion === 4 ? 'var(--status-neutral-soft)' : 'var(--surface)',
                  color: activeAccordion === 4 ? 'var(--status-neutral)' : 'var(--text-primary)', fontWeight: 700, fontSize: '14px',
                  cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <span>5. Alur Kerja Produksi & Post-Processing (Workflow Settings)</span>
                <span>{activeAccordion === 4 ? '▲' : '▼'}</span>
              </div>)}

              {activeAccordion === 4 && (
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>

                  {/* Active Stages Checklist */}
                  <div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }}>Tahapan Workflow Aktif:</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--surface)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 600 }}>Mode Audio / VO</span>
                        <select
                          value={audioEngineMode}
                          onChange={e => {
                            const nextMode = e.target.value;
                            setAudioEngineMode(nextMode);
                            setEnableTts(nextMode === 'minimax_tts');
                          }}
                          style={{ padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '6px', fontSize: '12px' }}
                        >
                          <option value="minimax_tts">🎙️ TTS Voiceover (MiniMax/Gemini)</option>
                          <option value="native_veo">🔊 Native Veo 3.1 Audio</option>
                          <option value="no_vo">🔇 Tanpa VO (ASMR / Visual)</option>
                        </select>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 500 }}>Enable G-Labs (AI Video)</span>
                        <input type="checkbox" checked={enableGlabs} onChange={e => setEnableGlabs(e.target.checked)} style={{ width: 16, height: 16, cursor: 'pointer' }} />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 500 }}>Enable FFmpeg Muxing</span>
                        <input type="checkbox" checked={enableFfmpeg} onChange={e => setEnableFfmpeg(e.target.checked)} style={{ width: 16, height: 16, cursor: 'pointer' }} />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 500 }}>Enable Social Draft Post</span>
                        <input type="checkbox" checked={enableSocialPost} onChange={e => setEnableSocialPost(e.target.checked)} style={{ width: 16, height: 16, cursor: 'pointer' }} />
                      </div>

                    </div>
                  </div>

                  {/* Mode Tanpa VO Sub-Options */}
                  {audioEngineMode === 'no_vo' && (
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div>
                        <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Bed Audio Non-VO:</label>
                        <select
                          style={{ width: '100%', padding: '10px', background: 'var(--input-bg)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                          value={noVoAudioBed}
                          onChange={e => setNoVoAudioBed(e.target.value)}
                        >
                          <option value="native_sfx_ambience">SFX &amp; Ambience Ruangan Alami</option>
                          <option value="bgm_only">Musik BGM Instrumental Saja</option>
                          <option value="native_sfx_plus_bgm">SFX Ruangan + BGM Campur</option>
                          <option value="silent">Senyap Total (Silent)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Teks Layar Pengganti Cerita:</label>
                        <select
                          style={{ width: '100%', padding: '10px', background: 'var(--input-bg)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                          value={onScreenTextMode}
                          onChange={e => setOnScreenTextMode(e.target.value)}
                        >
                          <option value="short_caption_overlay">Aktif — Teks Singkat 3-6 Kata</option>
                          <option value="off">Nonaktif — Visual Murni</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Audio settings */}
                  {audioEngineMode === 'minimax_tts' && enableTts && (
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
                      <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--status-neutral)', display: 'block', marginBottom: '8px' }}>🔊 TTS Audio Engine Settings</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Voice Provider:</label>
                          <select
                            style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                            value={voiceProvider}
                            onChange={e => setVoiceProvider(e.target.value)}
                          >
                            <option value="minimax">MiniMax VO Engine</option>
                            <option value="gemini">Gemini TTS Engine</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Voice Persona:</label>
                          <select
                            style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                            value={voicePersona}
                            onChange={e => setVoicePersona(e.target.value)}
                          >
                            {voiceProvider === 'gemini'
                              ? GEMINI_VOICES.map(v => <option key={v.id} value={v.id}>{v.name} - {v.desc}</option>)
                              : (targetLanguage === 'en-US' ? MINIMAX_ENGLISH_VOICES : MINIMAX_VOICES).map(v => <option key={v.id} value={v.id}>{v.name} - {v.desc}</option>)
                            }
                          </select>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
                        <div>
                          <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Speed ({voiceSpeed}x):</label>
                          <input type="range" min="0.5" max="2.0" step="0.1" value={voiceSpeed} onChange={e => setVoiceSpeed(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--status-neutral)' }} />
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Volume ({voiceVolume}x):</label>
                          <input type="range" min="0.0" max="1.0" step="0.1" value={voiceVolume} onChange={e => setVoiceVolume(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--status-neutral)' }} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* FFmpeg Video Studio Settings */}
                  {enableFfmpeg && (
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--status-neutral)' }}>🎬 FFmpeg Video Studio Settings</label>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Mode Sinkronisasi Audio-Video:</label>
                        <div style={{ display: 'flex', gap: '20px', marginTop: '2px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-primary)' }}>
                            <input
                              type="radio"
                              name="syncModePlanner"
                              value="auto"
                              checked={syncMode === 'auto'}
                              onChange={() => {
                                setSyncMode('auto');
                                setFfmpegSyncOption('smart_sync');
                              }}
                              style={{ width: 14, height: 14, cursor: 'pointer' }}
                            />
                            <span><b>Auto-Pilot Smart Sync</b></span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-primary)' }}>
                            <input
                              type="radio"
                              name="syncModePlanner"
                              value="manual"
                              checked={syncMode === 'manual'}
                              onChange={() => {
                                setSyncMode('manual');
                                setFfmpegSyncOption('shortest');
                              }}
                              style={{ width: 14, height: 14, cursor: 'pointer' }}
                            />
                            <span>Kustom Manual</span>
                          </label>
                        </div>

                        {syncMode === 'manual' && (
                          <div style={{ marginTop: '6px' }}>
                            <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Metode Manual:</label>
                            <select
                              style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                              value={ffmpegSyncOption}
                              onChange={e => setFfmpegSyncOption(e.target.value)}
                            >
                              <option value="shortest">shortest (Potong video - Default)</option>
                              <option value="loop">loop (Ulang video)</option>
                              <option value="stretch">stretch (Ubah kecepatan)</option>
                              <option value="freeze">freeze (Tahan frame terakhir)</option>
                            </select>
                          </div>
                        )}
                      </div>

                      <div>
                        <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                          <span>Video Scale:</span>
                          <span style={{ color: 'var(--status-neutral)', fontWeight: 'bold' }}>{Math.round(ffmpegVideoScale * 100)}%</span>
                        </label>
                        <input
                          type="range"
                          min="1.0"
                          max="2.0"
                          step="0.05"
                          value={ffmpegVideoScale}
                          onChange={e => setFfmpegVideoScale(parseFloat(e.target.value))}
                          style={{ width: '100%', accentColor: 'var(--status-neutral)' }}
                        />
                      </div>
                    </div>
                  )}

                </div>
              )}
            </div>)}

          </div>

          {/* Bottom Action Footer Bar (Controls at the bottom, matching SC & OPC) */}
          {(!captureMode || studioStep === -999) && (<div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '10px 18px',
                background: 'var(--surface)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-strong)',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              Batal
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={(e) => handleSubmit(e, 'draft')}
              style={{
                padding: '10px 20px',
                background: 'var(--status-neutral-soft)',
                color: 'var(--status-neutral)',
                border: '1px solid var(--status-neutral-soft)',
                borderRadius: '10px',
                fontWeight: 700,
                cursor: submitting ? 'not-allowed' : 'pointer'
              }}
            >
              {submitting && submitStatusTarget === 'draft' ? 'Menyimpan Draf...' : '💾 Save as Draft'}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={(e) => handleSubmit(e, 'running')}
              style={{
                padding: '12px 24px',
                backgroundImage: 'linear-gradient(135deg, var(--status-neutral) 0%, var(--status-neutral) 100%)',
                color: 'var(--text-primary)',
                border: 'none',
                borderRadius: '10px',
                fontWeight: 700,
                cursor: submitting ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 14px var(--status-neutral-soft)'
              }}
            >
              {submitting && submitStatusTarget === 'running' ? 'Memproses Ingest...' : '✨ Ingest & Launch OPC Campaign'}
            </button>
          </div>)}
        </form>);
const canonicalConfigurationDialog0 = (<>{showPresetSaveModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'var(--overlay-backdrop)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
            <form onSubmit={handleSaveAsPreset} style={{ background: 'var(--surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', width: '100%', maxWidth: '400px', padding: '24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>💾 Simpan sebagai Preset</h3>
                <button type="button" onClick={() => setShowPresetSaveModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' }}>×</button>
              </div>
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 0 }}>
                <label style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Nama Preset (Label)</label>
                <input
                  type="text"
                  value={newPresetLabel}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewPresetLabel(val);
                    setNewPresetKey(val.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''));
                  }}
                  placeholder="Contoh: Wardah Brightening v1"
                  style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                  required
                />
              </div>
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 0 }}>
                <label style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Key Preset (Unique ID)</label>
                <input
                  type="text"
                  value={newPresetKey}
                  onChange={(e) => setNewPresetKey(e.target.value.toLowerCase().replace(/[^a-z0-9_-]+/g, ''))}
                  placeholder="Contoh: wardah_brightening_v1"
                  style={{ width: '100%', padding: '10px', background: 'var(--surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '13px' }}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 8 }}>
                <button type="button" onClick={() => setShowPresetSaveModal(false)} style={{ background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border-strong)', borderRadius: '6px', padding: '8px 16px', fontWeight: 600, cursor: 'pointer' }}>Batal</button>
                <button type="submit" style={{ background: 'var(--status-neutral)', color: 'var(--text-primary)', border: 'none', borderRadius: '6px', padding: '8px 16px', fontWeight: 600, cursor: 'pointer' }}>Simpan Preset</button>
              </div>
            </form>
          </div>
        )}</>);
if (captureMode) return <><CampaignConfigurationWizard validateStep={validateStudioStep} steps={["Planner, Preset & Strategi","Aesthetics & Visual Settings","Product Bridging Settings","Visual Identity","Workflow & Audio Settings"]} step={studioStep} onStepChange={next => { setStudioStep(next); setActiveAccordion(next ); }} busy={submitting || loading} error={null} onCancel={onClose} label="PILLAR">{canonicalConfigurationForm0}</CampaignConfigurationWizard>{canonicalConfigurationDialog0}</>;
return (
    <div style={{
      position: 'fixed', inset: 0, background: 'var(--overlay-backdrop)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999
    }}>
      <div style={{
        background: 'var(--surface)', border: '1px solid var(--border-subtle)', borderRadius: '16px',
        width: '100%', maxWidth: '820px', maxHeight: '92vh', overflowY: 'auto', padding: '28px',
        boxShadow: '0 20px 50px var(--overlay-backdrop)', color: 'var(--text-primary)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🌱</span> Impor Content Planner ke Organic Pillar (OPC)
            {planner?.planner_focus === 'recipe_campaign' && (
              <span style={{ fontSize: '11px', background: "var(--status-warning-soft)", color: "var(--status-warning)", border: "1px solid var(--status-warning)", padding: '2px 8px', borderRadius: '6px', fontWeight: 700, textTransform: 'uppercase' }}>
                🍳 Recipe Campaign
              </span>
            )}
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '20px', cursor: 'pointer' }}>✕</button>
        </div>

        {canonicalConfigurationForm0}

        {canonicalConfigurationDialog0}
      </div>
    </div>
  );
}
