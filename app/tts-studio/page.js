'use client';

import Sidebar from '../components/Sidebar';
import { useEffect, useState } from 'react';
import './studio.css';

import {
  ELEVENLABS_EN_VOICES,
  ELEVENLABS_ID_VOICES,
  ELEVENLABS_MODELS,
  GEMINI_VOICES,
  MINIMAX_ENGLISH_VOICES,
  MINIMAX_VOICES,
  getDefaultVoicePersona
} from '@/lib/voice-constants';

function getClipDownloadExt(clip, fallbackProvider) {
  if (clip?.audio_path && clip.audio_path.toLowerCase().endsWith('.wav')) return 'wav';
  if (clip?.audio_path && clip.audio_path.toLowerCase().endsWith('.mp3')) return 'mp3';
  return fallbackProvider === 'minimax' || fallbackProvider === 'elevenlabs' ? 'mp3' : 'wav';
}

export default function TTSStudioPage() {
  const [sourceType, setSourceType] = useState('manual');
  const [manualText, setManualText] = useState('');

  const [campaignData, setCampaignData] = useState({ autopilot: [] });
  const [selectedAutopilotCamp, setSelectedAutopilotCamp] = useState('');
  const [selectedAutopilotItem, setSelectedAutopilotItem] = useState('');

  const [apiProvider, setApiProvider] = useState('minimax');
  const [targetLanguage, setTargetLanguage] = useState('id-ID');
  const [voicePersona, setVoicePersona] = useState('Indonesian_casual_reporter_vv2');
  const [ttsModelQuality, setTtsModelQuality] = useState('speech-2.8-turbo');
  const [elevenlabsModel, setElevenlabsModel] = useState('eleven_multilingual_v2');
  const [elevenlabsStability, setElevenlabsStability] = useState(0.5);
  const [elevenlabsSimilarityBoost, setElevenlabsSimilarityBoost] = useState(0.75);
  const [elevenlabsCustomVoiceId, setElevenlabsCustomVoiceId] = useState('');
  const [genderFilter, setGenderFilter] = useState('all');

  const [speed, setSpeed] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [gemini8sControl, setGemini8sControl] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [currentBatchId, setCurrentBatchId] = useState('');
  const [batchError, setBatchError] = useState('');
  const [generatedClips, setGeneratedClips] = useState([]);

  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    fetchCampaignData();
  }, []);

  function handleProviderChange(nextProvider) {
    setApiProvider(nextProvider);
    setGenderFilter('all');
    setVoicePersona(getDefaultVoicePersona(nextProvider, targetLanguage));
    if (nextProvider === 'elevenlabs') {
      setSpeed(prev => Math.min(1.2, Math.max(0.7, Number(prev) || 1.0)));
    }
  }

  function handleLanguageChange(nextLang) {
    setTargetLanguage(nextLang);
    setVoicePersona(getDefaultVoicePersona(apiProvider, nextLang));
  }

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }

  async function fetchCampaignData() {
    setLoadingCampaigns(true);
    try {
      const res = await fetch('/api/tts-studio/campaign-data');
      const data = await res.json();
      if (data.success) {
        setCampaignData(data.data);
      } else {
        showToast(data.error || 'Gagal memuat data kampanye', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Koneksi bermasalah saat memuat kampanye', 'error');
    } finally {
      setLoadingCampaigns(false);
    }
  }

  function getActiveClips() {
    if (sourceType === 'manual') {
      return manualText.split('\n\n').map(t => t.trim()).filter(Boolean);
    }
    if (sourceType === 'autopilot') {
      const camp = campaignData.autopilot.find(c => c.campaign_id === selectedAutopilotCamp);
      const item = camp?.items.find(i => i.item_id === Number(selectedAutopilotItem));
      return item ? item.clips : [];
    }
    return [];
  }

  function getSourceRefId() {
    if (sourceType === 'autopilot') return selectedAutopilotItem;
    return null;
  }

  function getVoicesForCurrentState() {
    if (apiProvider === 'gemini') return GEMINI_VOICES;
    if (apiProvider === 'elevenlabs') {
      return targetLanguage === 'en-US' ? ELEVENLABS_EN_VOICES : ELEVENLABS_ID_VOICES;
    }
    return targetLanguage === 'en-US' ? MINIMAX_ENGLISH_VOICES : MINIMAX_VOICES;
  }

  async function handleSynthesisSubmit(e) {
    e.preventDefault();
    const clips = getActiveClips();
    if (clips.length === 0) {
      showToast('Naskah kosong! Silakan tulis naskah atau pilih kampanye.', 'error');
      return;
    }

    setIsGenerating(true);
    setBatchError('');
    setCurrentBatchId('');
    setGeneratedClips(
      clips.map((text, idx) => ({
        clip_index: idx,
        source_text: text,
        audio_path: '',
        status: 'processing'
      }))
    );

    try {
      const res = await fetch('/api/tts-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_type: sourceType,
          source_ref_id: getSourceRefId(),
          provider_active: apiProvider,
          language: targetLanguage,
          voice_persona: voicePersona,
          speed,
          volume,
          clips,
          gemini_8s: gemini8sControl,
          tts_model_quality: apiProvider === 'elevenlabs' ? elevenlabsModel : ttsModelQuality,
          elevenlabs_model: elevenlabsModel,
          elevenlabs_stability: elevenlabsStability,
          elevenlabs_similarity_boost: elevenlabsSimilarityBoost,
          elevenlabs_custom_voice_id: elevenlabsCustomVoiceId.trim() || undefined
        })
      });

      const data = await res.json();
      if (data.success) {
        const failedCount = (data.clips || []).filter(c => c.status === 'failed').length;
        setCurrentBatchId(data.batchId);
        setGeneratedClips(data.clips || []);
        if (failedCount > 0) {
          showToast(`Sintesis selesai dengan ${failedCount} klip gagal.`, 'error');
        } else {
          showToast('Sintesis batch suara selesai!');
        }
      } else {
        const msg = data.error || 'Gagal merender audio batch.';
        setBatchError(msg);
        showToast(msg, 'error');
        setGeneratedClips([]);
      }
    } catch (err) {
      console.error(err);
      setBatchError(err.message || 'Gagal merender audio batch.');
      showToast('Gagal merender audio batch.', 'error');
      setGeneratedClips([]);
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleRegenerateClip(idx) {
    const targetClip = generatedClips[idx];
    if (!targetClip || !currentBatchId) return;

    const updatedClips = [...generatedClips];
    updatedClips[idx] = { ...targetClip, status: 'processing', error: undefined };
    setGeneratedClips(updatedClips);

    try {
      const res = await fetch('/api/tts-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: currentBatchId,
          regenerate_clip_index: idx,
          provider_active: apiProvider,
          language: targetLanguage,
          voice_persona: voicePersona,
          speed,
          volume,
          clips: [targetClip.source_text],
          gemini_8s: gemini8sControl,
          tts_model_quality: apiProvider === 'elevenlabs' ? elevenlabsModel : ttsModelQuality,
          elevenlabs_model: elevenlabsModel,
          elevenlabs_stability: elevenlabsStability,
          elevenlabs_similarity_boost: elevenlabsSimilarityBoost,
          elevenlabs_custom_voice_id: elevenlabsCustomVoiceId.trim() || undefined
        })
      });

      const data = await res.json();
      if (data.success && data.clip) {
        showToast(`Klip ${idx + 1} berhasil dirender ulang!`);
        const finalClips = [...generatedClips];
        finalClips[idx] = {
          ...data.clip,
          audio_path: `${data.clip.audio_path}?v=${Date.now()}`
        };
        setGeneratedClips(finalClips);
      } else {
        const errMsg = data.error || 'Gagal merender ulang klip.';
        showToast(errMsg, 'error');
        const finalClips = [...generatedClips];
        finalClips[idx] = { ...targetClip, status: 'failed', error: errMsg };
        setGeneratedClips(finalClips);
      }
    } catch (err) {
      console.error(err);
      showToast('Gagal merender ulang klip.', 'error');
      const finalClips = [...generatedClips];
      finalClips[idx] = { ...targetClip, status: 'failed', error: err.message };
      setGeneratedClips(finalClips);
    }
  }

  const activeClipsPreview = getActiveClips();
  const allVoices = getVoicesForCurrentState();
  const visibleVoices = genderFilter === 'all'
    ? allVoices
    : allVoices.filter(v => String(v.gender || '').toLowerCase() === genderFilter.toLowerCase());

  const showGenderFilter = apiProvider === 'elevenlabs' || (apiProvider === 'minimax' && targetLanguage === 'en-US');

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content page-content-responsive">
        <div className="tts-studio-container">

          {/* PANEL KIRI: SELECTOR SUMBER DAN KONFIGURASI */}
          <div className="tts-control-panel">
            <h2>TTS Standalone Studio</h2>

            <form onSubmit={handleSynthesisSubmit}>

              {/* 1. Pemilihan Sumber Teks */}
              <div className="tts-section">
                <h3>1. Sumber Naskah Voiceover</h3>

                <div className="source-tabs" role="tablist" aria-label="Sumber naskah">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sourceType === 'manual'}
                    className={`tab-btn ${sourceType === 'manual' ? 'active' : ''}`}
                    onClick={() => setSourceType('manual')}
                  >
                    Input Tulis Manual
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sourceType === 'autopilot'}
                    className={`tab-btn ${sourceType === 'autopilot' ? 'active' : ''}`}
                    onClick={() => setSourceType('autopilot')}
                  >
                    Ambil dari Autopilot
                  </button>
                </div>

                {sourceType === 'manual' && (
                  <div className="source-content" id="source-manual-input">
                    <label htmlFor="manual-script-textarea">
                      Ketik Naskah (pisahkan paragraf per klip menggunakan baris kosong):
                    </label>
                    <textarea
                      id="manual-script-textarea"
                      placeholder="Paragraf klip ke-1...&#10;&#10;Paragraf klip ke-2..."
                      value={manualText}
                      onChange={e => setManualText(e.target.value)}
                    ></textarea>
                    <p className="tts-field-hint">
                      Terdeteksi <strong>{activeClipsPreview.length}</strong> klip siap sintesis.
                    </p>
                  </div>
                )}

                {sourceType === 'autopilot' && (
                  <div className="source-content" id="source-db-select">
                    <label htmlFor="db-campaign-dropdown">Pilih Kampanye Autopilot:</label>
                    {loadingCampaigns ? (
                      <p className="tts-field-hint">Memuat daftar kampanye...</p>
                    ) : (
                      <select
                        id="db-campaign-dropdown"
                        value={selectedAutopilotCamp}
                        onChange={e => {
                          setSelectedAutopilotCamp(e.target.value);
                          setSelectedAutopilotItem('');
                        }}
                      >
                        <option value="">-- Pilih Kampanye --</option>
                        {campaignData.autopilot.map(camp => (
                          <option key={camp.campaign_id} value={camp.campaign_id}>
                            {camp.campaign_name}
                          </option>
                        ))}
                      </select>
                    )}

                    {selectedAutopilotCamp && (
                      <>
                        <label htmlFor="db-item-dropdown">Pilih Item Draft Video:</label>
                        <select
                          id="db-item-dropdown"
                          value={selectedAutopilotItem}
                          onChange={e => setSelectedAutopilotItem(e.target.value)}
                        >
                          <option value="">-- Pilih Draft Item --</option>
                          {campaignData.autopilot
                            .find(c => c.campaign_id === selectedAutopilotCamp)
                            ?.items.map(item => (
                              <option key={item.item_id} value={item.item_id}>
                                ID: {item.item_id} - {item.source_url.split('/').pop() || 'Video Link'}
                              </option>
                            ))}
                        </select>
                      </>
                    )}

                    {activeClipsPreview.length > 0 && (
                      <div className="clips-preview-box">
                        {activeClipsPreview.map((clipText, idx) => (
                          <div key={idx} className="clip-preview-item">
                            <strong>Klip {idx + 1}:</strong> {clipText}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Pemilihan API Provider & Persona */}
              <div className="tts-section">
                <h3>2. Mesin TTS &amp; Karakter Suara</h3>

                <label htmlFor="api-provider-select" className="tts-field-label">
                  Pilih Penyedia API:
                </label>
                <select
                  id="api-provider-select"
                  className="tts-field-control"
                  value={apiProvider}
                  onChange={e => handleProviderChange(e.target.value)}
                >
                  <option value="minimax">MiniMax AI (Premium MP3)</option>
                  <option value="elevenlabs">ElevenLabs TTS Engine (Ultra-Realistic MP3)</option>
                  <option value="gemini">Gemini TTS Engine (WAV)</option>
                </select>

                {apiProvider === 'minimax' && (
                  <div>
                    <div className="tts-field-grid-2">
                      <div>
                        <label htmlFor="minimax-lang-select" className="tts-field-label">Target Bahasa:</label>
                        <select
                          id="minimax-lang-select"
                          className="tts-field-control"
                          value={targetLanguage}
                          onChange={e => handleLanguageChange(e.target.value)}
                        >
                          <option value="id-ID">Bahasa Indonesia (id-ID)</option>
                          <option value="en-US">English (en-US)</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="tts-model-quality-select" className="tts-field-label">Kualitas Model:</label>
                        <select
                          id="tts-model-quality-select"
                          className="tts-field-control"
                          value={ttsModelQuality}
                          onChange={e => setTtsModelQuality(e.target.value)}
                        >
                          <option value="speech-2.8-turbo">Turbo (speech-2.8-turbo)</option>
                          <option value="speech-2.8-hd">HD (speech-2.8-hd) - Micro-Acting</option>
                        </select>
                      </div>
                    </div>

                    {ttsModelQuality === 'speech-2.8-hd' && (
                      <div className="info-box-acting">
                        <b>HD Model Micro-Acting Aktif:</b> Anda dapat menyisipkan tag jeda/ekspresi seperti{' '}
                        <code>(breath)</code>, <code>(sighs)</code>, <code>(laughs)</code>, atau <code>&lt;#1.5#&gt;</code>.
                      </div>
                    )}
                  </div>
                )}

                {apiProvider === 'elevenlabs' && (
                  <div>
                    <div className="tts-field-grid-2">
                      <div>
                        <label htmlFor="elevenlabs-lang-select" className="tts-field-label">Target Bahasa:</label>
                        <select
                          id="elevenlabs-lang-select"
                          className="tts-field-control"
                          value={targetLanguage}
                          onChange={e => handleLanguageChange(e.target.value)}
                        >
                          <option value="id-ID">Bahasa Indonesia (id-ID)</option>
                          <option value="en-US">English (en-US)</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="elevenlabs-model-select" className="tts-field-label">Model ElevenLabs:</label>
                        <select
                          id="elevenlabs-model-select"
                          className="tts-field-control"
                          value={elevenlabsModel}
                          onChange={e => setElevenlabsModel(e.target.value)}
                        >
                          {ELEVENLABS_MODELS.map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ marginTop: 12 }}>
                      <label htmlFor="elevenlabs-custom-voice-input" className="tts-field-label">
                        Custom Voice ID (VoiceLab, Opsional):
                      </label>
                      <input
                        id="elevenlabs-custom-voice-input"
                        type="text"
                        className="tts-field-control"
                        placeholder="Opsional: isi ID suara kloningan VoiceLab"
                        value={elevenlabsCustomVoiceId}
                        onChange={e => setElevenlabsCustomVoiceId(e.target.value)}
                      />
                      <p className="tts-field-hint">
                        Jika kosong, sistem memakai kartu persona suara yang dipilih di bawah.
                      </p>
                    </div>
                  </div>
                )}

                <div className="persona-header-row">
                  <span className="tts-field-label" style={{ margin: 0 }}>
                    Pilih Persona Suara ({visibleVoices.length} tersedia):
                  </span>
                  {showGenderFilter && (
                    <div className="persona-filter-group">
                      {[
                        { key: 'all', label: 'Semua' },
                        { key: 'Male', label: 'Pria' },
                        { key: 'Female', label: 'Wanita' }
                      ].map(opt => (
                        <button
                          key={opt.key}
                          type="button"
                          className="filter-chip"
                          aria-pressed={genderFilter === opt.key}
                          onClick={() => setGenderFilter(opt.key)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="voice-persona-grid" id="persona-selector-container" role="group" aria-label="Daftar persona suara">
                  {visibleVoices.map(voice => {
                    const isActive = !(apiProvider === 'elevenlabs' && elevenlabsCustomVoiceId.trim())
                      && voicePersona === voice.id;
                    return (
                      <button
                        key={voice.id}
                        type="button"
                        aria-pressed={isActive}
                        className={`persona-card ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          setVoicePersona(voice.id);
                          if (apiProvider === 'elevenlabs' && elevenlabsCustomVoiceId) {
                            setElevenlabsCustomVoiceId('');
                          }
                        }}
                        title={voice.desc}
                      >
                        <div className="persona-card-top">
                          <strong>{voice.name}</strong>
                          {(voice.gender || voice.category) && (
                            <span className="persona-tag">
                              {voice.gender === 'Male' ? 'Pria' : voice.gender === 'Female' ? 'Wanita' : ''}
                              {voice.gender && voice.category ? ' · ' : ''}
                              {voice.category || ''}
                            </span>
                          )}
                        </div>
                        <span className="persona-desc">{voice.desc}</span>
                        <span className="persona-id">
                          {voice.id.replace('Indonesian_', '').replace('English_', '')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Konfigurasi Kontrol Audio-Physics */}
              <div className="tts-section">
                <h3>3. Penyelarasan Dinamika Suara</h3>

                <div className="range-control">
                  <label htmlFor="tts-speed-range">
                    Kecepatan Pembacaan (Speed):{' '}
                    <span>{apiProvider === 'elevenlabs' ? `${speed.toFixed(2)}x` : `${speed.toFixed(1)}x`}</span>
                  </label>
                  <input
                    id="tts-speed-range"
                    type="range"
                    min={apiProvider === 'elevenlabs' ? '0.7' : '0.5'}
                    max={apiProvider === 'elevenlabs' ? '1.2' : '2.0'}
                    step={apiProvider === 'elevenlabs' ? '0.05' : '0.1'}
                    value={speed}
                    onChange={e => setSpeed(parseFloat(e.target.value))}
                  />
                  {apiProvider === 'elevenlabs' && (
                    <p className="tts-field-hint">Rentang resmi ElevenLabs API: 0.70x hingga 1.20x.</p>
                  )}
                </div>

                {apiProvider !== 'elevenlabs' && (
                  <div className="range-control">
                    <label htmlFor="tts-volume-range">
                      Volume: <span>{volume.toFixed(1)}x</span>
                    </label>
                    <input
                      id="tts-volume-range"
                      type="range"
                      min="0.5"
                      max="1.5"
                      step="0.1"
                      value={volume}
                      onChange={e => setVolume(parseFloat(e.target.value))}
                    />
                  </div>
                )}

                {apiProvider === 'elevenlabs' && (
                  <>
                    <div className="range-control">
                      <label htmlFor="el-stability-range">
                        Voice Stability: <span>{elevenlabsStability.toFixed(2)}</span>
                      </label>
                      <input
                        id="el-stability-range"
                        type="range"
                        min="0.0"
                        max="1.0"
                        step="0.05"
                        value={elevenlabsStability}
                        onChange={e => setElevenlabsStability(parseFloat(e.target.value))}
                      />
                      <p className="tts-field-hint">
                        Nilai rendah lebih ekspresif; nilai tinggi lebih konsisten antar kalimat.
                      </p>
                    </div>

                    <div className="range-control">
                      <label htmlFor="el-similarity-range">
                        Similarity Boost: <span>{elevenlabsSimilarityBoost.toFixed(2)}</span>
                      </label>
                      <input
                        id="el-similarity-range"
                        type="range"
                        min="0.0"
                        max="1.0"
                        step="0.05"
                        value={elevenlabsSimilarityBoost}
                        onChange={e => setElevenlabsSimilarityBoost(parseFloat(e.target.value))}
                      />
                    </div>
                  </>
                )}

                {apiProvider === 'gemini' && (
                  <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={gemini8sControl}
                        onChange={e => setGemini8sControl(e.target.checked)}
                        style={{ width: 16, height: 16, cursor: 'pointer' }}
                      />
                      <span><b>Native 8s Duration Control</b></span>
                    </label>
                    <span className="tts-field-hint" style={{ marginLeft: 24 }}>
                      Mengatur pacing secara kognitif agar pas berdurasi 8.0 detik secara alami.
                    </span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="glowing-btn-tts"
                disabled={isGenerating || activeClipsPreview.length === 0}
              >
                {isGenerating ? 'Sedang Sintesis Batch...' : 'Mulai Sintesis Batch Suara'}
              </button>

            </form>
          </div>

          {/* PANEL KANAN: TRACK DECK PLAYER & ACTIONS */}
          <div className="tts-track-panel">
            <h2>Audio Deck Controller</h2>

            <div className="batch-summary-info">
              <span>Batch ID: <strong>{currentBatchId || '-'}</strong></span>
              <span>Penyedia: <strong>{apiProvider}</strong></span>
              <span>Persona: <strong>{apiProvider === 'elevenlabs' && elevenlabsCustomVoiceId.trim() ? elevenlabsCustomVoiceId.trim() : voicePersona}</strong></span>
              <span>Klip Terdeteksi: <strong>{generatedClips.length}</strong></span>
            </div>

            {batchError && (
              <div className="deck-error-box" role="alert" style={{ marginBottom: 16 }}>
                <strong>Gagal memproses batch TTS:</strong> {batchError}
              </div>
            )}

            <div className="track-list" id="track-list-container">
              {generatedClips.length > 0 ? (
                generatedClips.map((clip, idx) => {
                  const ext = getClipDownloadExt(clip, apiProvider);
                  return (
                    <div
                      key={clip.clip_index}
                      className={`track-item ${
                        clip.status === 'completed'
                          ? 'completed'
                          : clip.status === 'processing' || clip.status === 'pending'
                          ? 'processing'
                          : 'failed'
                      }`}
                    >
                      <div className="track-top">
                        <span className="track-num">Klip {Number(clip.clip_index) + 1}</span>
                        <span className={`track-status-badge ${clip.status}`}>
                          {clip.status === 'completed'
                            ? `Selesai (.${ext})`
                            : clip.status === 'processing' || clip.status === 'pending'
                            ? 'Memproses...'
                            : 'Gagal'}
                        </span>
                      </div>

                      <div className="track-text">"{clip.source_text}"</div>

                      {clip.status === 'completed' && clip.audio_path && (
                        <>
                          <div className="track-meta">
                            {clip.word_timings_count > 0
                              ? `Word Timings: ${clip.word_timings_count} kata (${clip.word_timings_source || 'aligned'})`
                              : `Format: ${ext.toUpperCase()}`}
                          </div>
                          <div className="track-player">
                            <audio key={clip.audio_path} controls src={clip.audio_path}></audio>
                          </div>
                        </>
                      )}

                      {clip.status === 'processing' && (
                        <div className="track-meta">Sedang merender audio klip...</div>
                      )}

                      {clip.status === 'failed' && (
                        <div className="track-meta" style={{ color: 'var(--status-danger)' }}>
                          Gagal merender: {clip.error || 'Unknown error'}
                        </div>
                      )}

                      <div className="track-actions">
                        <button
                          type="button"
                          className="action-btn re-gen-btn"
                          onClick={() => handleRegenerateClip(idx)}
                          disabled={isGenerating || clip.status === 'processing' || !currentBatchId}
                        >
                          Render Ulang
                        </button>

                        {clip.status === 'completed' && clip.audio_path && (
                          <a
                            className="action-btn download-btn"
                            href={clip.audio_path}
                            download={`tts_clip_${currentBatchId}_${idx + 1}.${ext}`}
                          >
                            Unduh .{ext.toUpperCase()}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="deck-empty">
                  <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>
                    Belum ada audio batch yang dirender.
                  </p>
                  <p style={{ margin: 0 }}>
                    Pilih penyedia API &amp; persona di panel kiri, lalu klik &quot;Mulai Sintesis Batch Suara&quot;.
                  </p>
                </div>
              )}
            </div>

          </div>

        </div>
      </main>

      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}
