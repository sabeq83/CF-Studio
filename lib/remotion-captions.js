/**
 * Remotion Auto-Caption Extractor (@remotion/captions + Whisper Word-Level Timestamps)
 * Extraction order:
 * 1. Local macOS/Linux Whisper CLI (`mlx_whisper`, `whisper-cli`, `whisper`) at zero cost
 * 2. OpenAI Whisper API (`whisper-1`, verbose_json word granularities) when OPENAI_API_KEY is present
 * 3. Deterministic fail-safe fallback proportional to character length against durationSec
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const WHISPER_LOCAL_BINARIES = ['mlx_whisper', 'whisper-cli', 'whisper'];

export function wordTimingsToCaptions(words = [], offsetSec = 0) {
  const list = Array.isArray(words) ? words : [];
  return list
    .map((w, idx) => {
      const cleanWord = String(w?.word ?? w?.text ?? '').trim();
      if (!cleanWord) return null;
      const startSec = Math.max(0, Number(w.startSec ?? w.start ?? 0) + offsetSec);
      const rawEnd = Number(w.endSec ?? w.end ?? startSec + 0.15) + offsetSec;
      const endSec = Math.max(startSec + 0.05, rawEnd);
      const startMs = Math.round(startSec * 1000);
      const endMs = Math.round(endSec * 1000);
      return {
        text: idx === 0 ? cleanWord : ` ${cleanWord}`,
        startMs,
        endMs,
        timestampMs: Math.round((startMs + endMs) / 2),
        confidence: Number.isFinite(Number(w.confidence)) ? Number(w.confidence) : 1
      };
    })
    .filter(Boolean);
}

export function buildDeterministicWordTimings(text = '', durationSec = 3.0) {
  const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const usable = Math.max(0.4, Number(durationSec) || 3.0 - 0.1);
  const weights = tokens.map((w) => Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length + 1));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || tokens.length;

  let cursor = 0;
  return tokens.map((word, idx) => {
    const share = (weights[idx] / totalWeight) * usable;
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number(Math.min(usable, cursor + share).toFixed(3));
    cursor += share;
    return {
      word,
      startSec,
      endSec: Math.max(Number((startSec + 0.06).toFixed(3)), endSec),
      confidence: 0.75
    };
  });
}

export function parseWhisperJsonOutput(jsonData, fallbackText = '', durationSec = 3.0) {
  if (!jsonData || typeof jsonData !== 'object') return [];

  const extracted = [];

  if (Array.isArray(jsonData.words) && jsonData.words.length > 0) {
    for (const w of jsonData.words) {
      const word = String(w?.word ?? w?.text ?? '').trim();
      const startSec = Number(w?.start ?? w?.startSec);
      const endSec = Number(w?.end ?? w?.endSec);
      if (word && Number.isFinite(startSec) && Number.isFinite(endSec)) {
        extracted.push({
          word,
          startSec: Number(Math.max(0, startSec).toFixed(3)),
          endSec: Number(Math.max(startSec + 0.05, endSec).toFixed(3)),
          confidence: Number.isFinite(Number(w?.probability ?? w?.confidence))
            ? Number(w.probability ?? w.confidence)
            : 0.95
        });
      }
    }
  } else if (Array.isArray(jsonData.segments) && jsonData.segments.length > 0) {
    for (const seg of jsonData.segments) {
      if (Array.isArray(seg?.words) && seg.words.length > 0) {
        for (const w of seg.words) {
          const word = String(w?.word ?? w?.text ?? '').trim();
          const startSec = Number(w?.start ?? w?.startSec);
          const endSec = Number(w?.end ?? w?.endSec);
          if (word && Number.isFinite(startSec) && Number.isFinite(endSec)) {
            extracted.push({
              word,
              startSec: Number(Math.max(0, startSec).toFixed(3)),
              endSec: Number(Math.max(startSec + 0.05, endSec).toFixed(3)),
              confidence: Number.isFinite(Number(w?.probability ?? w?.confidence))
                ? Number(w.probability ?? w.confidence)
                : 0.95
            });
          }
        }
      }
    }
  }

  if (extracted.length > 0) {
    return extracted;
  }

  const transcriptText = String(jsonData.text || fallbackText || '').trim();
  return transcriptText ? buildDeterministicWordTimings(transcriptText, durationSec) : [];
}

async function resolveWhisperBinary(deps = {}) {
  if (typeof deps.findBinaryFn === 'function') {
    return deps.findBinaryFn(WHISPER_LOCAL_BINARIES);
  }
  for (const bin of WHISPER_LOCAL_BINARIES) {
    try {
      const { stdout } = await execFileAsync('which', [bin], { timeout: 2500 });
      const resolved = String(stdout || '').trim();
      if (resolved) return { name: bin, path: resolved };
    } catch {
      // Binary not installed
    }
  }
  return null;
}

async function tryLocalWhisper({ audioPath, language = 'id', fallbackText = '', durationSec = 3.0, deps = {} }) {
  const binInfo = await resolveWhisperBinary(deps);
  if (!binInfo) return null;

  const execFn = deps.execFileFn || execFileAsync;
  const tmpOutDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-whisper-'));
  try {
    const shortLang = String(language || 'id').slice(0, 2).toLowerCase() || 'id';
    const args = [
      audioPath,
      '--word_timestamps', 'True',
      '--language', shortLang,
      '--output_format', 'json',
      '--output_dir', tmpOutDir
    ];
    await execFn(binInfo.path || binInfo.name, args, { timeout: 25000 });

    const files = await fsp.readdir(tmpOutDir);
    const jsonFile = files.find((f) => f.endsWith('.json'));
    if (!jsonFile) return null;

    const raw = await fsp.readFile(path.join(tmpOutDir, jsonFile), 'utf8');
    const parsed = JSON.parse(raw);
    const words = parseWhisperJsonOutput(parsed, fallbackText, durationSec);
    if (words.length === 0) return null;

    return { source: `local:${binInfo.name}`, words };
  } catch {
    return null;
  } finally {
    await fsp.rm(tmpOutDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function tryOpenAiWhisperApi({ audioPath, language = 'id', fallbackText = '', durationSec = 3.0, deps = {} }) {
  const apiKey = deps.openAiApiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey || process.env.REMOTION_WHISPER_API === '0') {
    return null;
  }

  const fetchFn = deps.fetchFn || fetch;
  try {
    const fileBuf = await fsp.readFile(audioPath);
    const ext = path.extname(audioPath).toLowerCase() || '.mp3';
    const mime = ext === '.wav' ? 'audio/wav' : 'audio/mpeg';
    const form = new FormData();
    form.append('file', new Blob([fileBuf], { type: mime }), `audio${ext}`);
    form.append('model', 'whisper-1');
    form.append('language', String(language || 'id').slice(0, 2).toLowerCase() || 'id');
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');

    const res = await fetchFn('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      body: form,
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) return null;
    const json = await res.json();
    const words = parseWhisperJsonOutput(json, fallbackText, durationSec);
    if (words.length === 0) return null;

    return { source: 'openai:whisper-1', words };
  } catch {
    return null;
  }
}

/**
 * Extracts word-level timestamps & official @remotion/captions Caption[] entries.
 * Never throws on Whisper failure — always falls back safely to deterministic proportional timings.
 */
export async function extractWordLevelCaptions({
  audioPath = null,
  fallbackText = '',
  durationSec = 3.0,
  language = 'id',
  deps = {}
} = {}) {
  const hasAudioFile = Boolean(audioPath && fs.existsSync(audioPath));

  if (hasAudioFile) {
    const localRes = await tryLocalWhisper({ audioPath, language, fallbackText, durationSec, deps });
    if (localRes) {
      return {
        source: localRes.source,
        words: localRes.words,
        captions: wordTimingsToCaptions(localRes.words, 0)
      };
    }

    const apiRes = await tryOpenAiWhisperApi({ audioPath, language, fallbackText, durationSec, deps });
    if (apiRes) {
      return {
        source: apiRes.source,
        words: apiRes.words,
        captions: wordTimingsToCaptions(apiRes.words, 0)
      };
    }
  }

  const fallbackWords = buildDeterministicWordTimings(fallbackText, durationSec);
  return {
    source: 'fallback:deterministic',
    words: fallbackWords,
    captions: wordTimingsToCaptions(fallbackWords, 0)
  };
}
