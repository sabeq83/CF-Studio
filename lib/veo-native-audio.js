/**
 * Central Google Veo 3.1 Native Audio Director & Persona Catalog
 * File: lib/veo-native-audio.js
 *
 * Provides vocal direction compilation, persona catalog, and foley/ambience prompt builders
 * for Google Veo 3.1 Joint Audio-Visual Diffusion generation.
 */
import { VOICE_PERSONAS } from './voice-personas.js';

const DNA_MAP = Object.fromEntries(VOICE_PERSONAS.map(v => [v.id, v]));

const PERSONAS_LIST = [
  {
    id: 'Kore',
    name: 'Kore',
    gender: 'female',
    style: 'Tenang & Lembut',
    avatar: '👩',
    desc: 'Perempuan (Tenang & Lembut)',
    tone: 'warm, calm, articulate, gentle conversational cadence',
    descriptionEn: 'Warm, calm, articulate, and gentle feminine voice with natural conversational cadence',
    delivery: 'natural warm conversational cadence with soft studio acoustics',
    indonesianAccent: 'natural Indonesian accent'
  },
  {
    id: 'Charon',
    name: 'Charon',
    gender: 'male',
    style: 'Dalam & Berwibawa',
    avatar: '👨',
    desc: 'Laki-laki (Dalam & Berwibawa)',
    tone: 'deep gravelly chest-resonant timbre, low pitch, calm authoritative confidence',
    descriptionEn: 'Deep, mature, authoritative, grounded masculine voice with calm confidence',
    delivery: 'confident, steady, professional broadcasting tone with deep chest resonance',
    indonesianAccent: 'dramatic standard Indonesian accent'
  },
  {
    id: 'Aoede',
    name: 'Aoede',
    gender: 'female',
    style: 'Ramah & Ceria',
    avatar: '👩',
    desc: 'Perempuan (Ramah & Ceria)',
    tone: 'bright, cheerful, expressive timbre, high pitch, light quick energetic delivery',
    descriptionEn: 'Expressive, vibrant, cheerful, and engaging female voice',
    delivery: 'upbeat, warm, and highly engaging conversational delivery',
    indonesianAccent: 'mainstream Jakarta Indonesian accent'
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    gender: 'male',
    style: 'Berat & Berwibawa',
    avatar: '👨',
    desc: 'Laki-laki (Berat & Berwibawa)',
    tone: 'full resonant commanding timbre, low pitch, steady weighted cadence',
    descriptionEn: 'Commanding, intense, dramatic masculine voice with deep resonant presence',
    delivery: 'bold, resonant, and serious cinematic narration delivery',
    indonesianAccent: 'formal authoritative Indonesian accent'
  },
  {
    id: 'Puck',
    name: 'Puck',
    gender: 'male',
    style: 'Playful & Muda',
    avatar: '🎭',
    desc: 'Playful & Muda',
    tone: 'bright youthful energetic timbre, high pitch, casual modern storytelling pace',
    descriptionEn: 'Playful, youthful, energetic voice with casual modern storytelling pace',
    delivery: 'lively, spontaneous, casual modern storytelling pace',
    indonesianAccent: 'casual Jakarta youth Indonesian accent'
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    gender: 'male',
    style: 'Cepat & Berenergi',
    avatar: '👨',
    desc: 'Laki-laki (Cepat & Berenergi)',
    tone: 'swift, clear, dynamic, articulate timbre, mid-high pitch, crisp brisk cadence',
    descriptionEn: 'Swift, clear, dynamic, and articulate modern masculine voice',
    delivery: 'fast-paced, crisp, and informative explanatory cadence',
    indonesianAccent: 'modern conversational Indonesian accent'
  },
  {
    id: 'Orus',
    name: 'Orus',
    gender: 'male',
    style: 'Santai & Kasual',
    avatar: '👨',
    desc: 'Laki-laki (Santai & Kasual)',
    tone: 'relaxed slightly raspy timbre, mid-low pitch, laid-back conversational flow',
    descriptionEn: 'Relaxed, clear, and approachable masculine voice',
    delivery: 'structured, accessible conversational delivery',
    indonesianAccent: 'casual coffee-shop Indonesian accent'
  },
  {
    id: 'Despina',
    name: 'Despina',
    gender: 'female',
    style: 'Energik & Lugas',
    avatar: '👩',
    desc: 'Perempuan (Energik & Lugas)',
    tone: 'crisp, bright, airy timbre, high-mid pitch, brisk punchy delivery',
    descriptionEn: 'Bright, cheerful, crisp, and inviting feminine voice with energetic delivery',
    delivery: 'friendly, upbeat, and optimistic conversational cadence',
    indonesianAccent: 'urban Jakarta Indonesian accent'
  },
  {
    id: 'Callirrhoe',
    name: 'Callirrhoe',
    gender: 'female',
    style: 'Profesional & Jelas',
    avatar: '👩',
    desc: 'Perempuan (Profesional & Jelas)',
    tone: 'clear, precise, articulate timbre, mid pitch, controlled steady anchor cadence',
    descriptionEn: 'Smart, articulate, and precise professional female voice',
    delivery: 'clear, credible, and engaging explanation style',
    indonesianAccent: 'broadcast-standard Indonesian accent'
  },
  {
    id: 'Iapetus',
    name: 'Iapetus',
    gender: 'male',
    style: 'Serius & Edukatif',
    avatar: '👨',
    desc: 'Laki-laki (Serius & Edukatif)',
    tone: 'dry crystal-clear timbre, mid pitch, measured academic pacing',
    descriptionEn: 'Clear, measured, and credible academic masculine voice',
    delivery: 'steady, informative educational delivery',
    indonesianAccent: 'educated formal Indonesian accent'
  },
  {
    id: 'Leda',
    name: 'Leda',
    gender: 'female',
    style: 'Lembut & Keibuan',
    avatar: '👩',
    desc: 'Perempuan (Lembut & Keibuan)',
    tone: 'warm, round timbre, mid-low pitch, relaxed unhurried maternal cadence',
    descriptionEn: 'Warm, gentle, poised, and caring female voice',
    delivery: 'deliberate, gentle, and reassuring storytelling delivery',
    indonesianAccent: 'polite gentle Indonesian accent'
  },
  {
    id: 'Autonoe',
    name: 'Autonoe',
    gender: 'female',
    style: 'Hangat & Storyteller',
    avatar: '👩',
    desc: 'Perempuan (Hangat & Storyteller)',
    tone: 'resonant, flowing timbre, mid pitch, expressive storytelling pauses',
    descriptionEn: 'Warm, resonant, and articulate storytelling feminine voice',
    delivery: 'clear, measured, expressive narrative delivery',
    indonesianAccent: 'warm narrative Indonesian accent'
  },
  {
    id: 'Erinome',
    name: 'Erinome',
    gender: 'female',
    style: 'Halus & ASMR-adjacent',
    avatar: '👩',
    desc: 'Perempuan (Halus & Menenangkan)',
    tone: 'soft, delicate airy timbre, mid pitch, intimate close-mic gentle pacing',
    descriptionEn: 'Soft, delicate, calming, intimate close-mic feminine voice',
    delivery: 'gentle, soothing, intimate soft-spoken cadence',
    indonesianAccent: 'soft-spoken Indonesian accent'
  },
  {
    id: 'Laomedeia',
    name: 'Laomedeia',
    gender: 'female',
    style: 'Tegas & Dominan',
    avatar: '👩',
    desc: 'Perempuan (Tegas & Dominan)',
    tone: 'firm, crisp, assertive timbre, low-mid pitch, punchy authoritative cadence',
    descriptionEn: 'Firm, bold, and authoritative female voice',
    delivery: 'confident, crisp, and direct delivery',
    indonesianAccent: 'assertive standard Indonesian accent'
  },
  {
    id: 'Achernar',
    name: 'Achernar',
    gender: 'female',
    style: 'Anggun & Elegan',
    avatar: '👩',
    desc: 'Perempuan (Anggun & Elegan)',
    tone: 'velvet-smooth timbre, mid-low pitch, slow composed refined delivery',
    descriptionEn: 'Velvet-smooth, poised, and refined luxury female voice',
    delivery: 'unhurried, composed, and elegant cadence',
    indonesianAccent: 'sophisticated Indonesian accent'
  },
  {
    id: 'Algenib',
    name: 'Algenib',
    gender: 'male',
    style: 'High Energy Sales',
    avatar: '👨',
    desc: 'Laki-laki (High Energy Sales)',
    tone: 'projected high-energy timbre, high-mid pitch, fast upbeat promotional delivery',
    descriptionEn: 'High-energy, upbeat, commercial promotional male voice',
    delivery: 'energetic, projected, persuasive sales cadence',
    indonesianAccent: 'commercial Indonesian sales accent'
  },
  {
    id: 'Enceladus',
    name: 'Enceladus',
    gender: 'male',
    style: 'Narasi Sinematik',
    avatar: '👨',
    desc: 'Laki-laki (Narasi Sinematik)',
    tone: 'rich, deep, cinematic documentary timbre, low pitch, measured contemplative pacing',
    descriptionEn: 'Rich, deep, cinematic documentary narrator voice',
    delivery: 'rich, atmospheric, contemplative documentary tone',
    indonesianAccent: 'documentary standard Indonesian accent'
  },
  {
    id: 'Umbriel',
    name: 'Umbriel',
    gender: 'male',
    style: 'Misterius & Teduh',
    avatar: '👨',
    desc: 'Laki-laki (Misterius & Teduh)',
    tone: 'soft, intimate, low-register timbre, calm reflective close-mic delivery',
    descriptionEn: 'Soft, intimate, and low-register masculine voice',
    delivery: 'calm, reflective, intimate close-mic delivery',
    indonesianAccent: 'intimate calm Indonesian accent'
  }
].map(p => {
  const dna = DNA_MAP[p.id];
  return {
    ...p,
    alias: dna?.alias || p.name,
    biologicalAge: dna?.identity_layer?.biological_age || '28',
    acousticLayer: dna?.acoustic_layer || null,
    sociologicalLayer: dna?.sociological_layer || null
  };
});

export const GOOGLE_VOICE_PERSONAS = Object.assign(
  [...PERSONAS_LIST],
  Object.fromEntries(PERSONAS_LIST.map(p => [p.id, p]))
);

/**
 * Validasi apakah persona Google Voice valid
 * @param {string} personaId 
 * @returns {boolean}
 */
export function isValidGoogleVoicePersona(personaId) {
  return Boolean(personaId && GOOGLE_VOICE_PERSONAS[personaId]);
}

/**
 * Mendapatkan persona Google Voice default berdasarkan bahasa target
 * @param {string} language 
 * @returns {string} ID persona
 */
export function getDefaultGoogleVoicePersona(language = 'id-ID') {
  const isEn = String(language || '').toLowerCase().startsWith('en');
  return isEn ? 'Puck' : 'Kore';
}

/**
 * Kompilasi arahan audio terintegrasi ke dalam prompt visual Veo 3.1
 * @param {object} params
 * @param {string} params.basePrompt - Prompt visual murni
 * @param {string} [params.narrationText] - Naskah percakapan / narasi untuk adegan ini
 * @param {string} [params.persona] - Persona Google Voice terpilih (e.g. 'Kore', 'Charon')
 * @param {string} [params.language] - Target bahasa naskah ('id-ID' | 'en-US')
 * @param {boolean} [params.withSfx=true] - Apakah menyertakan foley/SFX fisik produk
 * @param {boolean} [params.withAmbience=true] - Apakah menyertakan room tone/suasana latar
 * @param {boolean} [params.antiMusic=true] - Apakah menyertakan guardrail anti-musik acak
 * @returns {string} Prompt Veo lengkap dengan blok Audio direction:
 */
function resolveVeoLanguageDescriptor(language = 'id-ID') {
  const norm = String(language || '').trim().toLowerCase();
  if (norm.startsWith('en')) return { lang: 'English', accent: 'natural American English accent' };
  if (norm.startsWith('ms')) return { lang: 'Malay', accent: 'natural Malay accent' };
  return { lang: 'Indonesian', accent: 'natural Indonesian accent' };
}

/**
 * Bangun deskripsi akustik bahasa alami untuk Google Flow / Veo 3.1 tanpa menyebut ID TTS mentah.
 */
export function buildVeoSpeakerDescriptor({ persona = 'Kore', language = 'id-ID', isFaceless = true } = {}) {
  const profile = GOOGLE_VOICE_PERSONAS[persona] || GOOGLE_VOICE_PERSONAS.Kore;
  const { lang, accent } = resolveVeoLanguageDescriptor(language);
  const roleLabel = isFaceless ? 'Off-screen voiceover narrator' : 'On-camera speaker';
  const age = profile.biologicalAge || '28';
  const voiceGenderLabel = profile.gender === 'female' ? `${lang} feminine voice` : `${lang} masculine voice`;
  const accentCue = lang === 'Indonesian' && profile.indonesianAccent ? profile.indonesianAccent : accent;
  return `${roleLabel} (${age}-year-old ${voiceGenderLabel}, ${profile.tone}, ${accentCue})`;
}

export function compileVeoNativeAudioPrompt({
  basePrompt,
  narrationText = '',
  persona = 'Kore',
  language = 'id-ID',
  isFaceless = true,
  withSfx = true,
  withAmbience = true,
  antiMusic = true
}) {
  if (!basePrompt) return '';
  // Bersihkan blok Audio direction yang sudah ada sebelumnya jika ada
  const cleanBase = basePrompt.replace(/\s*Audio direction:[\s\S]*$/i, '').trim();

  const audioDirectives = [];
  if (narrationText && narrationText.trim()) {
    const cleanText = narrationText.replace(/["\n\r]/g, ' ').trim();
    const speakerDesc = buildVeoSpeakerDescriptor({ persona, language, isFaceless });
    audioDirectives.push(`[SPEECH / DIALOGUE] ${speakerDesc}, saying: "${cleanText}"`);
  }

  if (withSfx) {
    audioDirectives.push(`[SFX] Sound event: crisp natural physical interaction, product foley, and tactile sound effects corresponding to visible movements; intensity natural; centered.`);
  }

  if (withAmbience) {
    audioDirectives.push(`[AMBIENCE] Ambience: quiet bright indoor studio room tone with subtle organic atmosphere.`);
  }

  if (antiMusic) {
    audioDirectives.push(`Do not add background music, singing, or instrumental melody. Speech must remain clear, clean, and sync naturally with on-screen action.`);
  }

  if (audioDirectives.length === 0) {
    return cleanBase;
  }

  return `${cleanBase}\n\nAudio direction:\n${audioDirectives.join('\n')}`;
}

/**
 * Compile pure room-ambience and physical object foley prompt for Google Veo 3.1
 * when running in No-VO (`audio_engine_mode === 'no_vo'`) — strictly zero spoken words or narration.
 */
export function sanitizeAsmrSfxCue(sfxCue = '') {
  return String(sfxCue || '')
    .replace(/\b(room\s*tone|background\s*(?:noise|ambience|hum|music)|white\s*noise|electrical\s*hum|electric\s*drone)\b/gi, '')
    .replace(/\b(hum|humming|drone|droning|buzz|buzzing|ambience|ambient|static|hiss|hissing)\b/gi, '')
    .replace(/\s+(and|with)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .trim();
}

export function compileVeoAmbientOnlyPrompt({
  basePrompt,
  sfxCue = '',
  withSfx = true,
  withAmbience = true,
  antiMusic = true
}) {
  if (!basePrompt) return '';
  const cleanBase = basePrompt.replace(/\s*Audio direction:[\s\S]*$/i, '').trim();
  const cueText = withAmbience ? String(sfxCue || '').trim() : sanitizeAsmrSfxCue(sfxCue);
  const directives = withAmbience
    ? [
        `AUDIO DIRECTION: Pure natural room ambience and tactile object foley only${cueText ? ` (${cueText})` : ''}. STRICTLY ZERO spoken words, ZERO voiceover, ZERO narration, ZERO human speech${antiMusic ? ', ZERO background music' : ''}.`
      ]
    : [
        `AUDIO DIRECTION: Dry, crisp, close-mic physical object foley ONLY${cueText ? ` (${cueText})` : ''}. Clean silence between tactile contact sounds; ZERO continuous background hum, ZERO room tone, ZERO electric drone, ZERO spoken words, ZERO voiceover, ZERO human speech${antiMusic ? ', ZERO background music' : ''}.`
      ];
  if (withSfx && cueText) {
    directives.push(`[SFX] Crisp physical object foley sound matching visible movement: ${cueText}.`);
  }
  if (withAmbience) {
    directives.push('[AMBIENCE] Quiet bright natural residential interior room tone without human speech.');
  }
  return `${cleanBase}\n\nAudio direction:\n${directives.join('\n')}`;
}

/**
 * Compile atau bersihkan blok Audio direction pada prompt visual (I2V / T2V)
 * sesuai audio_engine_mode aktif. Aman dipanggil berulang (idempoten).
 */
export function applyVeoAudioDirectionToPrompt({
  basePrompt,
  audioEngineMode = 'minimax_tts',
  noVoAudioBed = 'native_sfx_ambience',
  narrationText = '',
  sfxCue = '',
  persona = 'Kore',
  language = 'id-ID',
  isFaceless = true,
  withSfx = true,
  withAmbience = true,
  antiMusic = true
} = {}) {
  if (!basePrompt || typeof basePrompt !== 'string') return basePrompt || '';
  const cleanBase = basePrompt.replace(/\s*Audio direction:[\s\S]*$/i, '').trim();
  const mode = String(audioEngineMode || 'minimax_tts').trim().toLowerCase();

  if (mode === 'native_veo') {
    const cleanNarration = String(narrationText || '').trim();
    if (!cleanNarration) return cleanBase;
    return compileVeoNativeAudioPrompt({
      basePrompt: cleanBase,
      narrationText: cleanNarration,
      persona,
      language,
      isFaceless,
      withSfx,
      withAmbience,
      antiMusic
    });
  }

  if (mode === 'no_vo' && ['native_sfx_ambience', 'native_sfx_plus_bgm'].includes(noVoAudioBed)) {
    return compileVeoAmbientOnlyPrompt({
      basePrompt: cleanBase,
      sfxCue,
      withSfx,
      withAmbience,
      antiMusic
    });
  }

  return cleanBase;
}

