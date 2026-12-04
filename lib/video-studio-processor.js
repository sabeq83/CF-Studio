import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { resolveFfprobePath } from './ffprobe-path.js';

const execFileAsync = promisify(execFile);
const FFMPEG_BIN = process.env.FFMPEG_PATH || (fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg');

/**
 * Compute safe ASMR per-clip gain (dB): lifts quiet physical foley peaks toward -6 dB
 * while capping continuous background floor at -34 dB mean and max boost at +15 dB.
 */
export function computeAsmrClipGainDb({ meanDb, maxDb } = {}) {
  if (!Number.isFinite(meanDb) || !Number.isFinite(maxDb)) return 0;
  if (maxDb <= -45) return 0;
  const gainByPeak = -6 - maxDb;
  const gainByNoiseFloor = -34 - meanDb;
  const clamped = Math.max(-3, Math.min(15, gainByPeak, gainByNoiseFloor));
  return Math.round(clamped * 10) / 10;
}

async function measureAsmrAudioLevels(filePath) {
  try {
    const res = await execFileAsync(FFMPEG_BIN, [
      '-v', 'info',
      '-i', filePath,
      '-af', 'highpass=f=70,afftdn=nr=10:nf=-48,volumedetect',
      '-f', 'null',
      '-',
    ], { timeout: 10_000, maxBuffer: 1024 * 1024 });
    const out = `${res.stdout || ''}\n${res.stderr || ''}`;
    const meanMatch = out.match(/mean_volume:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*dB/);
    const maxMatch = out.match(/max_volume:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*dB/);
    return {
      meanDb: meanMatch ? Number(meanMatch[1]) : null,
      maxDb: maxMatch ? Number(maxMatch[1]) : null,
    };
  } catch (err) {
    const out = `${err?.stdout || ''}\n${err?.stderr || ''}`;
    const meanMatch = out.match(/mean_volume:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*dB/);
    const maxMatch = out.match(/max_volume:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*dB/);
    return {
      meanDb: meanMatch ? Number(meanMatch[1]) : null,
      maxDb: maxMatch ? Number(maxMatch[1]) : null,
    };
  }
}
import { getNarrationProfile } from './youtube-studio-narration-profiles.js';
import { stripTtsMarkupTags } from './tts-text-sanitizer.js';
import { sortClipsByClipIndex, verifyClipPairIntegrity } from './clip-pair-guard.js';
import { isRichFinishingTemplate, hasStrictTemplateCompliance } from './finishing-template-registry.js';
import {
  getPendingFfmpegStudioJob,
  updateFfmpegStudioJob,
  getAllFfmpegStudioJobs
} from './db.js';
import { isProductionActive, getNextScheduledProductionAt, RenderYieldError } from './render-slot.js';

ffmpeg.setFfprobePath(resolveFfprobePath());

// Ensure ffmpeg path is also set correctly if environment variable or Homebrew path exists
if (process.env.FFMPEG_PATH) {
  ffmpeg.setFfmpegPath(process.env.FFMPEG_PATH);
} else if (fs.existsSync('/opt/homebrew/bin/ffmpeg')) {
  ffmpeg.setFfmpegPath('/opt/homebrew/bin/ffmpeg');
}

/**
 * Render Explainer Video using Remotion Engine.
 */
export async function processRemotionExplainer(config = {}) {
  const { renderExplainerVideo } = await import('./remotion-engine.js');
  return await renderExplainerVideo(config);
}

/**
 * Resolve relative path relative to process.cwd() if not absolute.
 */
export function resolveLocalPath(filePath) {
  if (!filePath) return '';
  
  // Normalize paths to ensure leading slash for relative segment checks
  const normalizedPath = filePath.startsWith('/') ? filePath : '/' + filePath;

  if (normalizedPath.startsWith('/temp/')) {
    return path.join(process.cwd(), 'public', normalizedPath);
  }
  if (normalizedPath.startsWith('/rendered/')) {
    return path.join(process.cwd(), 'public', normalizedPath);
  }
  if (normalizedPath.startsWith('/uploads/')) {
    return path.join(process.cwd(), 'public', normalizedPath);
  }
  if (path.isAbsolute(filePath)) {
    return filePath;
  }
  return path.join(process.cwd(), filePath);
}

/**
 * Precisely get duration of a media file (Video/Audio) using ffprobe.
 */
export function getMediaDuration(filePath) {
  const resolved = resolveLocalPath(filePath);
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(resolved, (err, metadata) => {
      if (err) return reject(err);
      resolve(metadata.format.duration);
    });
  });
}

/**
 * Get video dimensions (width and height) of a video file.
 */
export function getVideoDimensions(filePath) {
  const resolved = resolveLocalPath(filePath);
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(resolved, (err, metadata) => {
      if (err) return reject(err);
      const stream = metadata.streams.find(s => s.codec_type === 'video');
      if (!stream) return reject(new Error('No video stream found'));
      resolve({ width: stream.width, height: stream.height });
    });
  });
}

function parseFfprobeRate(rateStr) {
  if (!rateStr || typeof rateStr !== 'string') return 30;
  const parts = rateStr.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den) && num / den > 0) {
      return Math.max(15, Math.min(60, Math.round(num / den)));
    }
  }
  const n = Number(rateStr);
  return Number.isFinite(n) && n > 0 ? Math.max(15, Math.min(60, Math.round(n))) : 30;
}

/**
 * Probes width, height, rounded fps, and duration for a video file.
 */
export function getVideoMetadata(filePath) {
  const resolved = resolveLocalPath(filePath);
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(resolved, (err, metadata) => {
      if (err) return reject(err);
      const stream = metadata.streams.find(s => s.codec_type === 'video');
      if (!stream) return reject(new Error('No video stream found'));
      const fps = parseFfprobeRate(stream.avg_frame_rate || stream.r_frame_rate);
      const formatDur = Number(metadata.format?.duration) || 0;
      const streamDur = Number(stream.duration) || formatDur;
      resolve({
        width: stream.width || 720,
        height: stream.height || 1280,
        fps,
        duration: formatDur,
        videoDuration: streamDur
      });
    });
  });
}

/**
 * Check if a media file has an audio stream.
 */
export function hasAudioStream(filePath) {
  const resolved = resolveLocalPath(filePath);
  return new Promise((resolve) => {
    ffmpeg.ffprobe(resolved, (err, metadata) => {
      if (err) return resolve(false);
      const audioStream = metadata.streams.find(s => s.codec_type === 'audio');
      resolve(!!audioStream);
    });
  });
}

/**
 * Mix Video & Audio using FFmpeg with specific sync strategy and optional BGM/SFX.
 * Supports multiple video clips concatenation sequentially.
 */
export async function processVideoMuxing(jobConfig) {
  const { videoPath, audioPath, syncOption, bgmPath, bgmVolume = 0.15, sfxVolume = 0.0, videoScale = 1.0, outputPath } = jobConfig;

  // Parse video paths (could be single string or JSON array of strings)
  let videoPaths = [];
  try {
    const parsed = JSON.parse(videoPath);
    videoPaths = Array.isArray(parsed) ? parsed : [videoPath];
  } catch {
    videoPaths = [videoPath];
  }

  const resolvedVideos = videoPaths.map(resolveLocalPath);
  const resolvedOutput = resolveLocalPath(outputPath);

  // 1. Get durations & audio info
  const videoDurations = [];
  const videoAudioStatus = [];
  let totalVideoDuration = 0;

  for (const vp of resolvedVideos) {
    const dur = await getMediaDuration(vp);
    const hasAudio = await hasAudioStream(vp);
    videoDurations.push(dur);
    videoAudioStatus.push(hasAudio);
    totalVideoDuration += dur;
  }

  let resolvedAudio = resolveLocalPath(audioPath);
  const hasAudioFile = Boolean(resolvedAudio && fs.existsSync(resolvedAudio));
  const anyVideoHasAudio = videoAudioStatus.some(Boolean);
  const isNoVoMode = jobConfig.audioEngineMode === 'no_vo';
  const noVoAudioBed = jobConfig.noVoAudioBed || 'native_sfx_ambience';
  const isNativeVeoAudio = isNoVoMode
    ? ['native_sfx_ambience', 'native_sfx_plus_bgm'].includes(noVoAudioBed) && anyVideoHasAudio
    : Boolean(jobConfig.audioEngineMode === 'native_veo' || jobConfig.isNativeVeo || (!hasAudioFile && anyVideoHasAudio));

  if (!isNativeVeoAudio && (!hasAudioFile)) {
    const tempDir = path.join(process.cwd(), 'public', 'temp');
    fs.mkdirSync(tempDir, { recursive: true });
    resolvedAudio = path.join(tempDir, `silent_${Date.now()}_${Math.random().toString(36).substring(7)}.wav`);
    const { execSync } = require('child_process');
    execSync(`ffmpeg -y -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 -t ${Math.ceil(totalVideoDuration || 5)} "${resolvedAudio}"`);
  }

  const audioDuration = isNativeVeoAudio ? totalVideoDuration : await getMediaDuration(resolvedAudio);

  // Get first video's dimensions to standardize all clips
  const firstVideoDims = await getVideoDimensions(resolvedVideos[0]);
  const stdWidth = firstVideoDims.width;
  const stdHeight = firstVideoDims.height;

  const command = ffmpeg();

  // 2. Add all video inputs
  for (const vp of resolvedVideos) {
    command.input(vp);
  }

  // 3. Add audio voiceover input (Only for Mode 1 external TTS or fallback)
  if (!isNativeVeoAudio) {
    command.input(resolvedAudio);
  }

  // 4. Add BGM input if provided and file exists
  const hasBgm = bgmPath && fs.existsSync(resolveLocalPath(bgmPath));
  if (hasBgm) {
    command.input(resolveLocalPath(bgmPath));
  }

  // 5. Build filter complex graph
  const filterGraph = [];

  // Step A: Standardize visual and audio of all clips
  for (let i = 0; i < resolvedVideos.length; i++) {
    // Standardize video dimensions & sample aspect ratio (apply center zoom if videoScale > 1.0)
    if (videoScale > 1.0) {
      filterGraph.push({
        filter: 'scale',
        options: `${Math.round(stdWidth * videoScale)}:${Math.round(stdHeight * videoScale)}`,
        inputs: `${i}:v`,
        outputs: `v_scale_${i}`
      });
      filterGraph.push({
        filter: 'crop',
        options: `${stdWidth}:${stdHeight}`,
        inputs: `v_scale_${i}`,
        outputs: `v_crop_${i}`
      });
      filterGraph.push({
        filter: 'setsar',
        options: '1',
        inputs: `v_crop_${i}`,
        outputs: `v_std_${i}`
      });
    } else {
      filterGraph.push({
        filter: 'scale',
        options: `${stdWidth}:${stdHeight}`,
        inputs: `${i}:v`,
        outputs: `v_scale_${i}`
      });
      filterGraph.push({
        filter: 'setsar',
        options: '1',
        inputs: `v_scale_${i}`,
        outputs: `v_std_${i}`
      });
    }

    // Standardize audio stream (generate silence if missing) - if native Veo audio or sfxVolume > 0
    if (isNativeVeoAudio || sfxVolume > 0) {
      if (videoAudioStatus[i]) {
        if (isNoVoMode && isNativeVeoAudio) {
          const { meanDb, maxDb } = await measureAsmrAudioLevels(resolvedVideos[i]);
          const gainDb = computeAsmrClipGainDb({ meanDb, maxDb });
          filterGraph.push({
            filter: 'highpass',
            options: 'f=70',
            inputs: `${i}:a`,
            outputs: `a_hp_${i}`
          });
          filterGraph.push({
            filter: 'afftdn',
            options: 'nr=10:nf=-48',
            inputs: `a_hp_${i}`,
            outputs: `a_dn_${i}`
          });
          let prevOut = `a_dn_${i}`;
          if (Math.abs(gainDb) >= 0.2) {
            filterGraph.push({
              filter: 'volume',
              options: `${gainDb}dB`,
              inputs: prevOut,
              outputs: `a_vol_${i}`
            });
            prevOut = `a_vol_${i}`;
          }
          filterGraph.push({
            filter: 'alimiter',
            options: 'limit=0.89:level=disabled',
            inputs: prevOut,
            outputs: `a_lim_${i}`
          });
          filterGraph.push({
            filter: 'aformat',
            options: 'sample_rates=44100:channel_layouts=stereo',
            inputs: `a_lim_${i}`,
            outputs: `a_std_${i}`
          });
        } else {
          filterGraph.push({
            filter: 'aformat',
            options: 'sample_rates=44100:channel_layouts=stereo',
            inputs: `${i}:a`,
            outputs: `a_std_${i}`
          });
        }
      } else {
        filterGraph.push({
          filter: 'aevalsrc',
          options: `0:d=${videoDurations[i]}`,
          outputs: `a_std_${i}`
        });
      }
    }
  }

  // Step B: Determine loop count if syncOption is 'loop' and video is shorter than audio
  let loopCount = 1;
  if (syncOption === 'loop') {
    loopCount = Math.ceil(audioDuration / totalVideoDuration);
    if (loopCount < 1) loopCount = 1;
  }

  // Step C: Concat visual streams with Boomerang (Ping-Pong) effect if loopCount > 1
  const onePassVideoLabel = resolvedVideos.length === 1 ? 'v_std_0' : 'v_one_pass';
  if (resolvedVideos.length > 1) {
    const videoConcatInputs = [];
    for (let i = 0; i < resolvedVideos.length; i++) {
      videoConcatInputs.push(`v_std_${i}`);
    }
    filterGraph.push({
      filter: 'concat',
      options: {
        n: resolvedVideos.length,
        v: 1,
        a: 0
      },
      inputs: videoConcatInputs,
      outputs: 'v_one_pass'
    });
  }

  if (syncOption === 'loop' && loopCount > 1) {
    const splitOutputs = [];
    for (let l = 0; l < loopCount; l++) {
      splitOutputs.push(`v_pass_${l}`);
    }
    filterGraph.push({
      filter: 'split',
      options: String(loopCount),
      inputs: onePassVideoLabel,
      outputs: splitOutputs
    });

    const concatInputs = [];
    for (let l = 0; l < loopCount; l++) {
      const isOdd = l % 2 === 1;
      const outLabel = `v_pass_proc_${l}`;
      if (isOdd) {
        filterGraph.push({
          filter: 'reverse',
          inputs: `v_pass_${l}`,
          outputs: `v_pass_rev_${l}`
        });
        filterGraph.push({
          filter: 'setpts',
          options: 'PTS-STARTPTS',
          inputs: `v_pass_rev_${l}`,
          outputs: outLabel
        });
      } else {
        filterGraph.push({
          filter: 'setpts',
          options: 'PTS-STARTPTS',
          inputs: `v_pass_${l}`,
          outputs: outLabel
        });
      }
      concatInputs.push(outLabel);
    }

    filterGraph.push({
      filter: 'concat',
      options: {
        n: loopCount,
        v: 1,
        a: 0
      },
      inputs: concatInputs,
      outputs: 'v_joined'
    });
  } else {
    // Standard playback (single pass or loopCount = 1)
    filterGraph.push({
      filter: 'setpts',
      options: 'PTS-STARTPTS',
      inputs: onePassVideoLabel,
      outputs: 'v_joined'
    });
  }

  // Step D: Concat audio SFX streams (only when NOT in native Veo audio mode and sfxVolume > 0)
  // Notice in isNativeVeoAudio mode, `a_std_*` is already consumed directly in Step F (`nativeAudioInput`).
  if (!isNativeVeoAudio && sfxVolume > 0) {
    if (loopCount > 1) {
      for (let i = 0; i < resolvedVideos.length; i++) {
        const splitAudioOutputs = [];
        for (let l = 0; l < loopCount; l++) {
          splitAudioOutputs.push(`a_std_${i}_split_${l}`);
        }
        filterGraph.push({
          filter: 'asplit',
          options: String(loopCount),
          inputs: `a_std_${i}`,
          outputs: splitAudioOutputs
        });
      }
    }

    const audioConcatInputs = [];
    for (let l = 0; l < loopCount; l++) {
      for (let i = 0; i < resolvedVideos.length; i++) {
        if (loopCount > 1) {
          audioConcatInputs.push(`a_std_${i}_split_${l}`);
        } else {
          audioConcatInputs.push(`a_std_${i}`);
        }
      }
    }
    filterGraph.push({
      filter: 'concat',
      options: {
        n: resolvedVideos.length * loopCount,
        v: 0,
        a: 1
      },
      inputs: audioConcatInputs,
      outputs: 'a_sfx_joined'
    });
  }

  // Step E: Apply visual sync on joined stream
  let videoOutLabel = 'v_joined';
  if (syncOption === 'stretch') {
    const factor = audioDuration / totalVideoDuration;
    filterGraph.push({
      filter: 'setpts',
      options: `${factor}*PTS`,
      inputs: 'v_joined',
      outputs: 'v_sync'
    });
    videoOutLabel = 'v_sync';
  } else if (syncOption === 'freeze') {
    const padDuration = Math.max(0, audioDuration - totalVideoDuration);
    filterGraph.push({
      filter: 'tpad',
      options: {
        stop_mode: 'clone',
        stop_duration: padDuration
      },
      inputs: 'v_joined',
      outputs: 'v_sync'
    });
    videoOutLabel = 'v_sync';
  }

  // Step F: Mixing audio streams
  const mixInputs = [];

  if (isNativeVeoAudio) {
    // Mode 2: Preservasi track audio native Veo dari masing-masing klip video
    const nativeAudioInput = resolvedVideos.length === 1 ? 'a_std_0' : 'a_native_joined';
    if (resolvedVideos.length > 1) {
      filterGraph.push({
        filter: 'concat',
        options: {
          n: resolvedVideos.length,
          v: 0,
          a: 1
        },
        inputs: resolvedVideos.map((_, i) => `a_std_${i}`),
        outputs: 'a_native_joined'
      });
    }

    filterGraph.push({
      filter: 'volume',
      options: '1.0',
      inputs: nativeAudioInput,
      outputs: 'vo_vol'
    });
    mixInputs.push('vo_vol');

    // BGM stream saat Mode 2 (input index: resolvedVideos.length)
    if (hasBgm) {
      const bgmInputIdx = resolvedVideos.length;
      filterGraph.push({
        filter: 'volume',
        options: String(bgmVolume),
        inputs: `${bgmInputIdx}:a`,
        outputs: 'bgm_vol'
      });
      mixInputs.push('bgm_vol');
    }
  } else {
    // Mode 1: External TTS voiceover input
    const voiceoverInputIdx = resolvedVideos.length;
    const bgmInputIdx = resolvedVideos.length + 1;

    // Voiceover stream
    filterGraph.push({
      filter: 'volume',
      options: '1.0',
      inputs: `${voiceoverInputIdx}:a`,
      outputs: 'vo_vol'
    });
    mixInputs.push('vo_vol');

    // SFX stream
    if (sfxVolume > 0) {
      filterGraph.push({
        filter: 'volume',
        options: String(sfxVolume),
        inputs: 'a_sfx_joined',
        outputs: 'sfx_vol'
      });
      mixInputs.push('sfx_vol');
    }

    // BGM stream
    if (hasBgm) {
      filterGraph.push({
        filter: 'volume',
        options: String(bgmVolume),
        inputs: `${bgmInputIdx}:a`,
        outputs: 'bgm_vol'
      });
      mixInputs.push('bgm_vol');
    }
  }

  // Mix active audio
  let audioOutLabel = 'vo_vol';
  if (mixInputs.length > 1) {
    filterGraph.push({
      filter: 'amix',
      options: {
        inputs: mixInputs.length,
        duration: 'first',
        dropout_transition: 2
      },
      inputs: mixInputs,
      outputs: 'a_mixed'
    });
    audioOutLabel = 'a_mixed';
  }

  command.complexFilter(filterGraph);

  const mapVideo = videoOutLabel.includes('_') ? `[${videoOutLabel}]` : videoOutLabel;
  const mapAudio = audioOutLabel.includes('_') ? `[${audioOutLabel}]` : audioOutLabel;

  command.outputOptions([
    `-map ${mapVideo}`,
    `-map ${mapAudio}`,
    '-c:v libx264',
    '-preset slow',
    '-crf 18',
    '-profile:v high',
    '-level 4.1',
    '-pix_fmt yuv420p',
    '-r 30',
    '-g 60',
    '-keyint_min 60',
    '-sc_threshold 0',
    '-movflags +faststart',
    '-c:a aac',
    '-b:a 192k',
    '-ar 48000',
    '-ac 2',
    '-shortest'
  ]);

  // Make sure output folder exists
  const outputDir = path.dirname(resolvedOutput);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  return new Promise((resolve, reject) => {
    command
      .save(resolvedOutput)
      .on('start', () => {
        // Human-Readable log (Hide raw FFmpeg CLI command)
        console.log(`⚡ [Rendering Video] Memproses penggabungan klip video & audio TTS...`);
      })
      .on('end', () => {
        console.log(`✨ [Rendering Selesai] Klip berhasil diproses: ${path.basename(resolvedOutput)}`);
        resolve(resolvedOutput);
      })
      .on('error', (err) => {
        console.error('❌ [Rendering Error] Gagal memproses klip video:', err.message);
        reject(err);
      });
  });
}

// Global active lock in Node memory
const globalRef = global;
if (!globalRef.ffmpegStudioQueueActive) {
  globalRef.ffmpegStudioQueueActive = false;
}

/**
 * Sequential Queue processor loop.
 * Guarantees that only ONE ffmpeg job runs on the server at any given time.
 */
export async function triggerFfmpegStudioQueue() {
  if (globalRef.ffmpegStudioQueueActive) {
    console.log('[Video Studio Queue] Sequential queue processor is already processing a job.');
    return;
  }

  globalRef.ffmpegStudioQueueActive = true;
  console.log('[Video Studio Queue] Starting queue processing loop.');

  try {
    while (true) {
      // === YIELD CHECK: jangan mulai jika produksi aktif ===
      if (isProductionActive()) {
        console.log('[Video Studio Queue] Produksi aktif. Job ditunda 60 dtk.');
        globalRef.ffmpegStudioQueueActive = false;
        setTimeout(() => triggerFfmpegStudioQueue(), 60_000);
        return;
      }
      // === YIELD CHECK: jangan mulai jika produksi dijadwalkan segera ===
      const nextProdAt = await getNextScheduledProductionAt();
      if (nextProdAt) {
        const msUntilProd = nextProdAt - Date.now();
        const estMs = 40_000;
        if (msUntilProd > 0 && msUntilProd < estMs) {
          console.log(`[Video Studio Queue] Produksi dijadwalkan dalam ${Math.round(msUntilProd / 1000)}s. Ditunda.`);
          globalRef.ffmpegStudioQueueActive = false;
          setTimeout(() => triggerFfmpegStudioQueue(), Math.min(msUntilProd + 5_000, 60_000));
          return;
        }
      }

      const job = await getPendingFfmpegStudioJob();
      if (!job) {
        console.log('[Video Studio Queue] No pending rendering jobs found in queue.');
        break;
      }

      console.log(`[Video Studio Queue] Processing job ${job.id}...`);
      await updateFfmpegStudioJob(job.id, { status: 'processing' });

      try {
        const bgmVolume = job.bgm_volume !== null && job.bgm_volume !== undefined ? job.bgm_volume : 0.15;
        const sfxVolume = job.sfx_volume !== null && job.sfx_volume !== undefined ? job.sfx_volume : 0.0;
        const videoScale = job.video_scale !== null && job.video_scale !== undefined ? job.video_scale : 1.0;
        const outputPath = `public/rendered/${job.id}.mp4`;

        const finishingTemplate = job.finishing_template || 'none';
        const isFinishingActive = finishingTemplate !== 'none';
        const isTtsBatch = job.audio_source_type === 'tts_studio';

        if (isTtsBatch || isFinishingActive) {
          let fc = {};
          try {
            fc = job.finishing_config ? JSON.parse(job.finishing_config) : {};
          } catch (_) {
            fc = {};
          }

          await updateFfmpegStudioJob(job.id, { progress_stage: 'sync_clips' });

          let effectiveVideoPath = job.video_path;
          let effectiveBatchId = job.audio_path;
          let effectiveBatchDataOverride = fc.batchDataOverride || null;
          let effectiveCustomClipOffsets = null;
          let effectiveCaptionMode = fc.captionMode ?? 'full';

          if (!isTtsBatch) {
            let videoPaths = [];
            try {
              const parsedV = JSON.parse(job.video_path);
              videoPaths = Array.isArray(parsedV) ? parsedV : [job.video_path];
            } catch {
              videoPaths = [job.video_path];
            }

            const voList = Array.isArray(fc.voiceoverTexts) ? fc.voiceoverTexts : [];
            const { resolveWhisperCliConfig } = await import('./word-alignment-engine.js');
            const whisperCfg = resolveWhisperCliConfig();
            const hasWhisper = Boolean(whisperCfg.bin && whisperCfg.modelPath);

            if (job.audio_mode === 'per_clip') {
              let audioPaths = [];
              try {
                const parsedA = JSON.parse(job.audio_path);
                audioPaths = Array.isArray(parsedA) ? parsedA : [job.audio_path];
              } catch {
                audioPaths = [job.audio_path];
              }

              effectiveBatchId = `upload_per_clip_${job.id}`;
              effectiveBatchDataOverride = {
                id: effectiveBatchId,
                clips: audioPaths.map((aPath, idx) => ({
                  id: `clip_${job.id}_${idx + 1}`,
                  clip_index: idx + 1,
                  audio_path: aPath,
                  source_text: voList[idx] || '',
                  status: 'completed'
                }))
              };

              const hasAnyVo = voList.some(t => t && t.trim().length > 0);
              if (!hasAnyVo && !hasWhisper) {
                effectiveCaptionMode = 'none';
              }
            } else {
              // Mode A: single audio, N video clips
              let singleAudioPath = job.audio_path;
              try {
                const parsedA = JSON.parse(job.audio_path);
                singleAudioPath = Array.isArray(parsedA) ? parsedA[0] : parsedA;
              } catch {}

              const tempDir = path.join(process.cwd(), 'public', 'temp');
              if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

              let tempJoinedVideo = videoPaths[0];
              const rawDurations = await Promise.all(
                videoPaths.map(p => getMediaDuration(resolveLocalPath(p)))
              );

              if (videoPaths.length > 1) {
                tempJoinedVideo = path.join('public', 'temp', `temp_joined_${job.id}.mp4`);
                await concatRawVideoOnlyClips({
                  videoPaths,
                  outputPath: tempJoinedVideo,
                  videoScale,
                  videoTransition: fc.videoTransition ?? 'cut',
                  transitionDuration: fc.transitionDuration ?? 0.5
                });
              }

              let cursor = 0;
              effectiveCustomClipOffsets = rawDurations.map((dur, i) => {
                const off = { clipIndex: i, start: cursor, duration: dur };
                cursor += dur;
                return off;
              });

              effectiveVideoPath = JSON.stringify([tempJoinedVideo]);
              effectiveBatchId = `upload_single_${job.id}`;

              const combinedVo = voList.filter(Boolean).join(' ') || (fc.captionText || '');
              effectiveBatchDataOverride = {
                id: effectiveBatchId,
                clips: [{
                  id: `clip_${job.id}_1`,
                  clip_index: 1,
                  audio_path: singleAudioPath,
                  source_text: combinedVo,
                  status: 'completed'
                }]
              };

              if (!combinedVo.trim() && !hasWhisper) {
                effectiveCaptionMode = 'none';
              }
            }
          }

          const muxResult = await processTtsStudioMuxing({
            id: job.id,
            videoPath: effectiveVideoPath,
            batchId: effectiveBatchId,
            syncOption: job.sync_option,
            bgmPath: job.bgm_path,
            bgmVolume: bgmVolume,
            sfxVolume: sfxVolume,
            videoScale: videoScale,
            outputPath: outputPath,
            finishingTemplate,
            finishingPlan: fc.finishingPlan ?? null,
            captionMode: effectiveCaptionMode,
            brand: fc.brand ?? null,
            brandPatch: fc.brandPatch ?? null,
            brandName: fc.brandName ?? '',
            hookTitle: fc.hookTitle ?? '',
            captionText: fc.captionText ?? '',
            videoTransition: fc.videoTransition ?? 'cut',
            transitionDuration: fc.transitionDuration ?? 0.5,
            enableCameraMotion: fc.enableCameraMotion ?? null,
            platform: fc.platform ?? 'tiktok',
            loudnessTarget: fc.loudnessTarget ?? -14,
            recipeData: fc.recipeData ?? null,
            productData: fc.productData ?? null,
            isHerbalProduct: fc.isHerbalProduct ?? true,
            targetLanguage: fc.targetLanguage ?? 'id-ID',
            voiceoverTexts: fc.voiceoverTexts ?? null,
            batchDataOverride: effectiveBatchDataOverride,
            customClipOffsets: effectiveCustomClipOffsets,
            shouldYield: () => isProductionActive(),
            onProgress: async (stage) => {
              await updateFfmpegStudioJob(job.id, { progress_stage: stage }).catch(() => {});
            }
          });

          const finishingStatus = muxResult?.finishingApplied
            ? 'applied'
            : (finishingTemplate !== 'none' ? 'skipped' : null);

          const updates = {
            status: 'completed',
            output_path: `/rendered/${job.id}.mp4`,
            progress_stage: 'done',
            finishing_status: finishingStatus
          };
          if (finishingStatus === 'skipped' && muxResult?.finishingSkippedReason) {
            updates.error_log = `Finishing dilewati: ${muxResult.finishingSkippedReason}`;
          }

          await updateFfmpegStudioJob(job.id, updates);
        } else {
          await processVideoMuxing({
            videoPath: job.video_path,
            audioPath: job.audio_path,
            syncOption: job.sync_option,
            bgmPath: job.bgm_path,
            bgmVolume: bgmVolume,
            sfxVolume: sfxVolume,
            videoScale: videoScale,
            outputPath: outputPath
          });

          await updateFfmpegStudioJob(job.id, {
            status: 'completed',
            output_path: `/rendered/${job.id}.mp4`,
            progress_stage: 'done',
            finishing_status: null
          });
        }

        console.log(`[Video Studio Queue] Job ${job.id} completed successfully.`);
        scheduleTempFileGC(job.video_path, job.audio_path, job.video_source_type, job.audio_source_type);

      } catch (err) {
        if (err?.name === 'RenderYieldError') {
          console.warn(`[Video Studio Queue] Job ${job.id} dijeda (yield #${(job.yield_count || 0) + 1}).`);
          await updateFfmpegStudioJob(job.id, {
            status: 'pending',
            progress_stage: 'yielded',
            yield_count: (job.yield_count || 0) + 1
          });
          globalRef.ffmpegStudioQueueActive = false;
          setTimeout(() => triggerFfmpegStudioQueue(), 60_000);
          return;
        }

        console.error(`[Video Studio Queue] Job ${job.id} processing failed:`, err);
        await updateFfmpegStudioJob(job.id, {
          status: 'failed',
          error_log: err.message || String(err)
        });

        scheduleTempFileGC(job.video_path, job.audio_path, job.video_source_type, job.audio_source_type);
      }
    }
  } finally {
    globalRef.ffmpegStudioQueueActive = false;
    console.log('[Video Studio Queue] Queue processing loop terminated.');
  }
}

export async function concatRawVideoOnlyClips({
  videoPaths = [],
  outputPath,
  videoScale = 1.0,
  videoTransition = 'cut',
  transitionDuration = 0.5
}) {
  const resolvedOutput = resolveLocalPath(outputPath);
  const outDir = path.dirname(resolvedOutput);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const resolvedPaths = videoPaths.map(p => resolveLocalPath(p));
  if (resolvedPaths.length === 0) {
    throw new Error('Daftar video untuk concat kosong.');
  }

  return new Promise((resolve, reject) => {
    const cmd = ffmpeg();
    for (const p of resolvedPaths) {
      cmd.input(p);
    }

    const n = resolvedPaths.length;
    let filterGraph = [];
    let mapOut = '[v_out]';

    if (n === 1) {
      filterGraph = [
        `[0:v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v_out]`
      ];
    } else {
      const inputs = [];
      for (let i = 0; i < n; i++) {
        filterGraph.push(
          `[${i}:v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v_std_${i}]`
        );
        inputs.push(`[v_std_${i}]`);
      }
      filterGraph.push(
        `${inputs.join('')}concat=n=${n}:v=1:a=0[v_out]`
      );
    }

    cmd
      .complexFilter(filterGraph)
      .outputOptions([
        `-map ${mapOut}`,
        '-c:v libx264',
        '-preset fast',
        '-crf 16',
        '-pix_fmt yuv420p',
        '-an'
      ])
      .save(resolvedOutput)
      .on('end', () => resolve(resolvedOutput))
      .on('error', (err) => reject(err));
  });
}

function runConcatStage({
  tempClipPaths,
  bgmPath,
  bgmVolume,
  videoTransition,
  transitionDuration,
  buildXfadeFilterGraph,
  segmentDurations,
  tempBasePath
}) {
  const concatCommand = ffmpeg();
  for (const p of tempClipPaths) {
    concatCommand.input(resolveLocalPath(p));
  }

  const hasBgm = bgmPath && fs.existsSync(resolveLocalPath(bgmPath));
  if (hasBgm) {
    concatCommand.input(resolveLocalPath(bgmPath));
  }

  let filterGraph = [];
  let mapVideo = '[v_joined]';
  let finalAudioLabel = 'a_joined';
  let xfadeOverlapSec = 0;

  if (videoTransition && videoTransition !== 'cut' && tempClipPaths.length > 1) {
    try {
      const xfadeConfig = buildXfadeFilterGraph(segmentDurations, videoTransition, transitionDuration);
      if (xfadeConfig && xfadeConfig.filterGraph.length > 0) {
        filterGraph = xfadeConfig.filterGraph;
        mapVideo = xfadeConfig.mapVideo;
        finalAudioLabel = 'a_joined';
        xfadeOverlapSec = xfadeConfig.transitionDuration || 0;
        console.log(`✂️ [FFmpeg XFade] Menggunakan transisi '${videoTransition}' (${transitionDuration}s) untuk ${tempClipPaths.length} klip.`);
      }
    } catch (xfadeErr) {
      console.warn(`⚠️ [FFmpeg XFade Warning] Gagal inisialisasi XFade, fallback ke standard concat:`, xfadeErr.message);
      xfadeOverlapSec = 0;
    }
  }

  if (xfadeOverlapSec === 0) {
    const filterInputs = [];
    for (let i = 0; i < tempClipPaths.length; i++) {
      filterInputs.push(`${i}:v`, `${i}:a`);
    }
    filterGraph = [{
      filter: 'concat',
      options: { n: tempClipPaths.length, v: 1, a: 1 },
      inputs: filterInputs,
      outputs: ['v_joined', 'a_joined']
    }];
    mapVideo = '[v_joined]';
    finalAudioLabel = 'a_joined';
  }

  if (hasBgm) {
    const bgmInputIdx = tempClipPaths.length;
    filterGraph.push(
      { filter: 'volume', options: '1.0', inputs: finalAudioLabel, outputs: 'vo_joined_vol' },
      { filter: 'volume', options: String(bgmVolume), inputs: `${bgmInputIdx}:a`, outputs: 'bgm_vol' },
      { filter: 'amix', options: { inputs: 2, duration: 'first', dropout_transition: 2 }, inputs: ['vo_joined_vol', 'bgm_vol'], outputs: 'a_mixed' }
    );
    finalAudioLabel = 'a_mixed';
  }

  concatCommand.complexFilter(filterGraph);
  const mapAudio = finalAudioLabel.includes('_') ? `[${finalAudioLabel}]` : finalAudioLabel;
  concatCommand.outputOptions([
    `-map ${mapVideo}`,
    `-map ${mapAudio}`,
    '-c:v libx264',
    '-preset fast',
    '-crf 16',
    '-pix_fmt yuv420p',
    '-c:a aac',
    '-b:a 192k'
  ]);

  return new Promise((resolve, reject) => {
    concatCommand
      .save(tempBasePath)
      .on('end', () => resolve({ tempBasePath, xfadeOverlapSec }))
      .on('error', reject);
  });
}

async function runFinalMasterPass({ baseVideoPath, overlayRes = null, loudnessTarget = -14, resolvedOutput, isNoVoMode = false, finishingTemplate = 'none' }) {
  const safeLoudness = Number.isFinite(Number(loudnessTarget)) ? Number(loudnessTarget) : -14;
  const effectiveLoudness = (isNoVoMode && safeLoudness > -18) ? -21 : safeLoudness;
  const masterAudioFilter = isNoVoMode
    ? 'alimiter=limit=0.89:level=disabled'
    : `loudnorm=I=${effectiveLoudness}:TP=-1.0:LRA=11`;
  const compositeStartMs = Date.now();

  let playwrightMix = null;
  if (overlayRes && overlayRes.success && overlayRes.mode === 'playwright' && overlayRes.imagePattern) {
    const { buildPlaywrightAudioMix } = await import('./finishing-overlay-renderer.js');
    playwrightMix = buildPlaywrightAudioMix({
      sfxCues: (isNoVoMode && String(finishingTemplate || 'none').toLowerCase() === 'none') ? [] : (overlayRes.sfx || []),
      totalDuration: overlayRes.totalDuration || 0,
      loudnessTarget: effectiveLoudness,
      isNoVoMode
    });
  }

  return new Promise((resolve, reject) => {
    const cmd = ffmpeg().input(baseVideoPath);

    if (overlayRes && overlayRes.success && overlayRes.mode === 'playwright' && overlayRes.imagePattern && playwrightMix) {
      cmd
        .input(overlayRes.imagePattern)
        .inputOptions(['-framerate', String(overlayRes.fps || 30)]);
      for (const sfxPath of playwrightMix.extraAudioInputs) {
        cmd.input(sfxPath);
      }
      const padSec = Math.max(0, (Number(overlayRes.totalDuration) || 0) - (Number(overlayRes.videoStreamDuration) || Number(overlayRes.totalDuration) || 0));
      const hasPad = padSec > 0.05;
      const padFilter = hasPad ? `[0:v]tpad=stop_mode=clone:stop_duration=${(padSec + 0.1).toFixed(3)}[vpadded]` : '';
      const camFilter = overlayRes.cameraMotionFilter
        ? (hasPad ? overlayRes.cameraMotionFilter.replace(/^\[0:v\]/, '[vpadded]') : overlayRes.cameraMotionFilter)
        : null;
      const videoFilters = camFilter
        ? [
            ...(padFilter ? [padFilter] : []),
            camFilter,
            `[1:v]format=rgba[ov]`,
            `[cam][ov]overlay=0:0:eof_action=pass:format=auto,format=yuv420p[vout]`
          ]
        : [
            ...(padFilter ? [padFilter] : []),
            `[1:v]format=rgba[ov]`,
            `[${hasPad ? 'vpadded' : '0:v'}][ov]overlay=0:0:shortest=1[vout]`
          ];
      cmd
        .complexFilter([
          ...videoFilters,
          playwrightMix.audioFilterComplex
        ])
        .outputOptions([
          '-map [vout]',
          `-map ${playwrightMix.audioOutLabel}`,
          '-c:v libx264',
          '-preset fast',
          '-crf 18',
          '-pix_fmt yuv420p',
          '-c:a aac',
          '-b:a 192k',
          '-ar 48000',
          '-ac 2',
          '-movflags +faststart'
        ]);
    } else if (overlayRes && overlayRes.success && overlayRes.ffconcatPath) {
      cmd
        .input(overlayRes.ffconcatPath)
        .inputOptions(['-f concat', '-safe 0'])
        .complexFilter([
          `[1:v]fps=${overlayRes.fps},format=rgba[ov]`,
          `[0:v][ov]overlay=0:0:shortest=1[vout]`,
          `[0:a]${masterAudioFilter}[aout]`
        ])
        .outputOptions([
          '-map [vout]',
          '-map [aout]',
          '-c:v libx264',
          '-preset fast',
          '-crf 18',
          '-pix_fmt yuv420p',
          '-c:a aac',
          '-b:a 192k',
          '-ar 48000',
          '-ac 2',
          '-movflags +faststart'
        ]);
    } else {
      cmd
        .audioFilters(masterAudioFilter)
        .outputOptions([
          '-c:v copy',
          '-c:a aac',
          '-b:a 192k',
          '-ar 48000',
          '-ac 2',
          '-movflags +faststart'
        ]);
    }

    cmd
      .save(resolvedOutput)
      .on('start', () => console.log(`⚡ [FFmpeg Finishing] Rendering master video akhir (${masterAudioFilter}, mode=${overlayRes?.mode || 'audio_only'})...`))
      .on('end', () => {
        const ffmpegCompositeMs = Date.now() - compositeStartMs;
        console.log(`🎉 [Rendering Selesai] Video final berhasil diproduksi: ${path.basename(resolvedOutput)} (ffmpegCompositeMs=${ffmpegCompositeMs}ms)`);
        resolve(resolvedOutput);
      })
      .on('error', (err) => {
        console.error('❌ [FFmpeg Error] Gagal merender master video akhir:', err.message);
        reject(err);
      });
  });
}

/**
 * Muxes a list of video clips sequentially with respective clips from a TTS batch.
 * Applies sync option, scaling, BGM, global-timeline overlays, and EBU R128 loudness normalization.
 */
export async function processTtsStudioMuxing(config) {
  const {
    id,
    videoPath,
    batchId,
    syncOption,
    bgmPath,
    bgmVolume = 0.15,
    sfxVolume = 0.0,
    videoScale = 1.0,
    outputPath,
    bridgeAtClip = 3,
    enableMotionText = 1,
    motionTextStyle = 'floating_white_yellow',
    motionTextPosition = 'bottom',
    videoTransition = 'cut',
    transitionDuration = 0.5,
    brandName = '',
    hookTitle = '',
    isHerbalProduct = true,
    finishingPlan = null,
    finishingTemplate = 'none',
    captionMode = 'full',
    loudnessTarget = -14,
    recipeData = null,
    productData = null,
    captionText = '',
    platform = 'tiktok',
    enableCameraMotion = null,
    enablePlaywrightOverlay = true,
    voiceoverTexts = null,
    batchDataOverride = null,
    customClipOffsets = null,
    brand = null,
    targetLanguage = 'id-ID',
    brandPatch = null,
    audioEngineMode = 'minimax_tts',
    noVoAudioBed = 'native_sfx_ambience',
    onScreenTextMode = 'short_caption_overlay',
    onScreenTexts = null,
    onProgress = null,
    shouldYield = null
  } = config;

  const checkYield = () => {
    if (typeof shouldYield === 'function' && shouldYield()) {
      const err = new Error('Render job dihentikan karena render produksi aktif.');
      err.name = 'RenderYieldError';
      throw err;
    }
  };

  let videoPaths = [];
  try {
    const parsed = typeof videoPath === 'string' ? JSON.parse(videoPath) : videoPath;
    videoPaths = Array.isArray(parsed) ? parsed.filter(Boolean) : (videoPath ? [videoPath] : []);
  } catch {
    videoPaths = videoPath ? [videoPath] : [];
  }

  if (videoPaths.length === 0) {
    throw new Error(`Daftar path klip video kosong atau tidak valid untuk batch '${batchId}'.`);
  }

  const isNoVoMode = audioEngineMode === 'no_vo';
  const isTtsOptionalMode = isNoVoMode || audioEngineMode === 'native_veo' || batchId === 'skipped';
  const effectiveEnableMotionText = (isNoVoMode && onScreenTextMode === 'off') ? 0 : Number(enableMotionText);

  let completedClips = [];
  let pairCount = videoPaths.length;
  let finishingSkippedReason = '';
  const alignedClips = [];

  if (isTtsOptionalMode) {
    completedClips = videoPaths.map((_, idx) => ({
      clip_index: idx,
      audio_path: null,
      source_text: (Array.isArray(onScreenTexts) ? onScreenTexts[idx] : '')
        || (Array.isArray(voiceoverTexts) ? voiceoverTexts[idx] : '')
        || ''
    }));
  } else {
    const { getTtsBatchWithClips, saveClipWordTimings } = await import('./db.js');
    const batchData = batchDataOverride || await getTtsBatchWithClips(batchId);
    if (!batchData || !batchData.clips || batchData.clips.length === 0) {
      throw new Error(`Batch TTS Studio '${batchId}' tidak ditemukan atau tidak memiliki klip.`);
    }

    completedClips = sortClipsByClipIndex(batchData.clips.filter(c => c.status === 'completed'));
    if (completedClips.length === 0) {
      throw new Error(`Batch TTS Studio '${batchId}' tidak memiliki klip berstatus 'completed'.`);
    }

    pairCount = Math.min(videoPaths.length, completedClips.length);
    const probedAudioDurations = await Promise.all(
      completedClips.slice(0, pairCount).map(async (c) => {
        try {
          const p = resolveLocalPath(c?.audio_path || '');
          if (p && fs.existsSync(p)) {
            return await getMediaDuration(p);
          }
        } catch (_) {}
        return null;
      })
    );

    const pairCheck = verifyClipPairIntegrity({
      videoPaths,
      completedClips,
      voiceoverTexts,
      probedAudioDurations,
      durationToleranceSec: 0.3,
      strictFilenameNumbering: !batchDataOverride
    });

    finishingSkippedReason = !pairCheck.ok ? pairCheck.reason : '';
    if (finishingSkippedReason) {
      console.warn(`⚠️ [Clip Pair Guard] Ketidakcocokan pasangan klip untuk batch '${batchId}' (job '${id}'); Finishing Pass dilewati dan video dirender bersih tanpa finishing: ${finishingSkippedReason}`);
    }
  }
  console.log(`🎬 [Video Studio] Memulai rendering ${pairCount} adegan klip video & audio${isNoVoMode ? ` [NO-VO: ${noVoAudioBed}]` : ''}...`);

  const tempClipPaths = [];
  const segmentDurations = [];
  const tempDir = path.join(process.cwd(), 'public', 'temp');
  const tempBasePath = path.join(tempDir, `temp_base_${id}.mp4`);
  const overlayDir = path.join(tempDir, `global_overlay_${id}`);
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const { saveClipWordTimings } = await import('./db.js');
  const { resolveClipWordTimings, buildGlobalTimelineWords } = await import('./word-alignment-engine.js');
  const { buildXfadeFilterGraph, fitHookCard, renderGlobalTimelineOverlay } = await import('./motion-text-engine.js');

  try {
    // 1. Mux each segment without burning text (prevents xfade ghosting) and resolve Tier 1-3 word timings
    for (let i = 0; i < pairCount; i++) {
      checkYield();
      if (typeof onProgress === 'function') {
        await onProgress(`sync_clip_${i + 1}_${pairCount}`).catch(() => {});
      }
      const tempClipPath = path.join(tempDir, `temp_muxed_${id}_clip_${i}.mp4`);
      console.log(`🎬 [Penyelarasan Klip ${i + 1}/${pairCount}] Menggabungkan video ${isNoVoMode ? `(${noVoAudioBed})` : 'dengan audio'}...`);

      const clipAudioPath = completedClips[i]?.audio_path || null;
      let resolvedSyncOption = (isTtsOptionalMode || !clipAudioPath) ? 'shortest' : syncOption;
      if (!isTtsOptionalMode && clipAudioPath && syncOption === 'smart_sync') {
        const { determineSmartSyncOption } = await import('./smart-sync-engine.js');
        resolvedSyncOption = await determineSmartSyncOption({
          videoPath: videoPaths[i],
          audioPath: clipAudioPath,
          currentClipIndex: i + 1,
          bridgeAtClip
        });
      }

      const useNativeSegmentAudio = isNoVoMode
        ? ['native_sfx_ambience', 'native_sfx_plus_bgm'].includes(noVoAudioBed)
        : (audioEngineMode === 'native_veo');

      await processVideoMuxing({
        videoPath: JSON.stringify([videoPaths[i]]),
        audioPath: completedClips[i].audio_path,
        syncOption: resolvedSyncOption,
        bgmPath: null,
        bgmVolume: 0,
        sfxVolume: useNativeSegmentAudio ? Math.max(Number(sfxVolume) || 0, 1.0) : sfxVolume,
        videoScale,
        audioEngineMode,
        noVoAudioBed,
        isNativeVeo: useNativeSegmentAudio,
        outputPath: tempClipPath
      });

      const segDuration = await getMediaDuration(tempClipPath);
      tempClipPaths.push(tempClipPath);
      segmentDurations.push(segDuration);

      if (effectiveEnableMotionText === 1 && !finishingSkippedReason) {
        const rawText = completedClips[i]?.source_text || '';
        const resolvedAudioPath = resolveLocalPath(completedClips[i]?.audio_path || '');
        const aligned = await resolveClipWordTimings({
          clip: completedClips[i],
          audioPath: resolvedAudioPath,
          text: rawText,
          duration: segDuration,
          persistFn: isTtsOptionalMode ? null : saveClipWordTimings
        });
        alignedClips.push({ duration: segDuration, words: aligned.words, source: aligned.source });
      }
    }

    // 2. Concatenate or XFade all clean segments into base video
    checkYield();
    if (typeof onProgress === 'function') {
      await onProgress('concat').catch(() => {});
    }
    console.log(`🎞️ [Penggabungan Dasar] Menyatukan ${tempClipPaths.length} adegan ke base video...`);
    const { xfadeOverlapSec } = await runConcatStage({
      tempClipPaths,
      bgmPath,
      bgmVolume,
      videoTransition,
      transitionDuration,
      buildXfadeFilterGraph,
      segmentDurations,
      tempBasePath
    });

    // 3. Global timeline overlay (Playwright HTML Fase 1 + automatic fallback to Sharp/SVG Fase 0) + SFX + loudnorm
    const resolvedOutput = resolveLocalPath(outputPath);
    const outputDir = path.dirname(resolvedOutput);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    let overlayRes = null;
    if (effectiveEnableMotionText === 1 && !finishingSkippedReason) {
      try {
        const baseMeta = await getVideoMetadata(tempBasePath);
        const globalTimeline = buildGlobalTimelineWords({ clips: alignedClips, xfadeOverlapSec });
        if (Array.isArray(customClipOffsets) && customClipOffsets.length > 0) {
          globalTimeline.clipOffsets = customClipOffsets;
        }

        const hookCard = hookTitle
          ? fitHookCard(hookTitle, {
              isHerbalProduct: isHerbalProduct !== false,
              strictClaims: hasStrictTemplateCompliance(finishingTemplate),
              width: baseMeta.width,
              height: baseMeta.height
            })
          : null;

        const isRichTpl = isRichFinishingTemplate(finishingTemplate);
        if (globalTimeline.wordEvents.length > 0 || hookCard || (finishingPlan && finishingPlan.hook) || isRichTpl) {
          checkYield();
          if (typeof onProgress === 'function') {
            await onProgress('overlay_capture').catch(() => {});
          }
          const pwStartMs = Date.now();
          try {
            if (!enablePlaywrightOverlay) {
              throw new Error('Playwright overlay disabled via config');
            }
            const { buildPhase1Timeline, renderPlaywrightOverlay } = await import('./finishing-overlay-renderer.js');
            const cleanVoiceoverClips = completedClips.map((c) => c?.source_text || '');
            const totalDur = baseMeta.duration || globalTimeline.totalDuration;
            const resolvedTemplate = String(finishingTemplate || 'none').trim().toLowerCase();
            const isRichTemplate = isRichFinishingTemplate(resolvedTemplate);

            let extractedRecipe = null;
            let extractedProduct = null;
            let extractedCta = null;
            let extractedSavePrompt = null;

            if (isRichTemplate) {
              const {
                extractRecipeOverlayData,
                extractProductCardData,
                resolveCtaAndSavePrompt
              } = await import('./finishing-data-extractor.js');
              extractedRecipe = extractRecipeOverlayData({
                task: captionText ? { new_caption: captionText } : null,
                recipeData,
                clipOffsets: globalTimeline.clipOffsets,
                wordEvents: globalTimeline.wordEvents,
                totalDuration: totalDur,
                targetLanguage
              });
              extractedProduct = extractProductCardData({
                product: productData,
                isHerbalProduct: isHerbalProduct !== false,
                hasRecipe: extractedRecipe.hasRecipe,
                finishingPlan,
                wordEvents: globalTimeline.wordEvents,
                clipOffsets: globalTimeline.clipOffsets,
                bridgeAtClip,
                totalDuration: totalDur,
                targetLanguage
              });
              const ctaAndSave = resolveCtaAndSavePrompt({
                cleanVoiceoverClips,
                wordEvents: globalTimeline.wordEvents,
                clipOffsets: globalTimeline.clipOffsets,
                hasRecipe: extractedRecipe.hasRecipe,
                platform,
                totalDuration: totalDur,
                customCtaText: brand?.defaultCta || brand?.default_cta || brand?.default_cta_tiktok || '',
                targetLanguage
              });
              extractedCta = ctaAndSave.cta;
              extractedSavePrompt = ctaAndSave.savePrompt;
            }

            const normalizedBrandInput = brand && typeof brand === 'object'
              ? {
                  ...brand,
                  name: brand.name || brand.brandName || brand.brand_name || brandName || ''
                }
              : (brandName ? { name: brandName } : null);

            const timeline = buildPhase1Timeline({
              wordEvents: globalTimeline.wordEvents,
              hookCard,
              hookDuration: 1.75,
              finishingPlan,
              finishingTemplate: resolvedTemplate,
              cleanVoiceoverClips,
              isHerbalProduct: isHerbalProduct !== false,
              clipOffsets: globalTimeline.clipOffsets,
              captionMode,
              style: motionTextStyle,
              position: motionTextPosition,
              width: baseMeta.width,
              height: baseMeta.height,
              fps: baseMeta.fps,
              totalDuration: totalDur,
              recipe: extractedRecipe,
              productCard: extractedProduct,
              productData,
              savePrompt: extractedSavePrompt,
              cta: extractedCta,
              brand: normalizedBrandInput,
              targetLanguage,
              brandPatch
            });
            const alignSources = Array.from(new Set(alignedClips.map((c) => c.source).filter(Boolean))).join(',');
            console.log(`✨ [Playwright Finishing:${resolvedTemplate}] Merender ${timeline.words.length} kata, ${timeline.punches.length} punch (${timeline.config.captionMode}) @ ${baseMeta.fps}fps [${alignSources || 'tier3'}] [${brandName || 'Brand'}]...`);
            overlayRes = await renderPlaywrightOverlay({
              outputDir: overlayDir,
              timeline
            });
            overlayRes.videoStreamDuration = baseMeta.videoDuration || baseMeta.duration || totalDur;
            const shouldApplyCameraMotion = typeof enableCameraMotion === 'boolean' ? enableCameraMotion : isRichTemplate;
            if (shouldApplyCameraMotion) {
              const { buildCameraMotionFilterChain } = await import('./camera-motion-engine.js');
              const camRes = buildCameraMotionFilterChain({
                width: baseMeta.width,
                height: baseMeta.height,
                fps: baseMeta.fps,
                upscaleFactor: 3,
                clipOffsets: globalTimeline.clipOffsets,
                punchTimestamps: timeline.punches.map((p) => p.s),
                totalDuration: totalDur
              });
              overlayRes.cameraMotionFilter = camRes.filter;
            }
            console.log(`⏱️ [Finishing Metrics] template=${resolvedTemplate}, cameraZoom=${Boolean(overlayRes.cameraMotionFilter)}, playwrightCaptureMs=${Date.now() - pwStartMs}ms, sfxCues=${overlayRes.sfx?.length || 0}`);
          } catch (pwErr) {
            console.warn(`⚠️ [Playwright Fallback] Gagal render Playwright (${pwErr.message}); beralih ke Sharp/SVG Fase 0...`);
            let fallbackProtectedPhrases = [];
            try {
              const { collectProtectedSubtitlePhrases } = await import('./subtitle-chunker.js');
              const { extractRecipeOverlayData } = await import('./finishing-data-extractor.js');
              const { validateFinishingPlan } = await import('./finishing-plan-validator.js');
              const cleanVoiceoverClips = completedClips.map((c) => c?.source_text || '');
              const fbTotalDur = baseMeta.duration || globalTimeline.totalDuration;
              const fbTemplate = String(finishingTemplate || 'none').trim().toLowerCase();
              const fbRecipe = extractRecipeOverlayData({
                task: captionText ? { new_caption: captionText } : null,
                recipeData,
                clipOffsets: globalTimeline.clipOffsets,
                wordEvents: globalTimeline.wordEvents,
                totalDuration: fbTotalDur,
                targetLanguage
              });
              const fbPlanCheck = finishingPlan
                ? validateFinishingPlan(finishingPlan, {
                    cleanVoiceoverClips,
                    words: globalTimeline.wordEvents,
                    isHerbalProduct: isHerbalProduct !== false,
                    finishingTemplate: fbTemplate,
                    productData,
                    targetLanguage,
                    width: baseMeta.width,
                    height: baseMeta.height
                  })
                : null;
              const fbBrand = brand && typeof brand === 'object'
                ? { ...brand, name: brand.name || brand.brandName || brand.brand_name || brandName || '' }
                : (brandName ? { name: brandName } : null);
              fallbackProtectedPhrases = collectProtectedSubtitlePhrases({
                brand: fbBrand,
                productData,
                planCheck: fbPlanCheck,
                finishingPlan,
                recipe: fbRecipe
              });
            } catch {
              // keep best-effort protectedPhrases
            }
            overlayRes = await renderGlobalTimelineOverlay({
              outputDir: overlayDir,
              wordEvents: globalTimeline.wordEvents,
              hookCard,
              hookDuration: 1.75,
              style: motionTextStyle,
              position: motionTextPosition,
              width: baseMeta.width,
              height: baseMeta.height,
              fps: baseMeta.fps,
              totalDuration: baseMeta.duration || globalTimeline.totalDuration,
              protectedPhrases: fallbackProtectedPhrases,
              activeWordColor: '#ffd23f'
            });
          }
        }
      } catch (overlayErr) {
        console.warn(`⚠️ [Global Overlay Error] Melanjutkan render tanpa overlay teks:`, overlayErr.message);
        overlayRes = null;
      }
    }

    checkYield();
    if (typeof onProgress === 'function') {
      await onProgress('master_pass').catch(() => {});
    }

    const outputFilePath = await runFinalMasterPass({
      baseVideoPath: tempBasePath,
      overlayRes,
      loudnessTarget,
      resolvedOutput,
      isNoVoMode,
      finishingTemplate
    });

    const finishingApplied = Boolean(overlayRes && finishingTemplate !== 'none');
    return {
      outputFilePath,
      finishingApplied,
      finishingSkippedReason: finishingSkippedReason || (finishingTemplate !== 'none' && !overlayRes ? 'Overlay render tidak menghasilkan output' : null)
    };
  } finally {
    console.log('[FFmpeg Video Studio] Cleaning up segment temporary files...');
    for (const p of [...tempClipPaths, tempBasePath]) {
      try {
        if (p && fs.existsSync(p)) fs.unlinkSync(p);
      } catch (err) {
        console.error(`[FFmpeg Video Studio] Failed to delete temp file ${p}:`, err);
      }
    }
    try {
      if (fs.existsSync(overlayDir)) fs.rmSync(overlayDir, { recursive: true, force: true });
    } catch (_) {}
  }
}

/**
 * Deletes uploaded temporary files after exactly 30 minutes.
 */
export function scheduleTempFileGC(videoPath, audioPath, videoSourceType, audioSourceType) {
  setTimeout(() => {
    console.log(`[Video Studio GC] Triggering cleanup for job files: ${videoPath}, ${audioPath}`);
    
    // Parse video path (could be a JSON array)
    let videoPaths = [];
    try {
      const parsed = JSON.parse(videoPath);
      videoPaths = Array.isArray(parsed) ? parsed : [videoPath];
    } catch {
      videoPaths = [videoPath];
    }

    if (videoSourceType === 'upload') {
      for (const vp of videoPaths) {
        try {
          const resolved = resolveLocalPath(vp);
          if (fs.existsSync(resolved)) {
            fs.unlinkSync(resolved);
            console.log(`[Video Studio GC] Successfully deleted temp video file: ${vp}`);
          }
        } catch (err) {
          console.error(`[Video Studio GC] Failed to delete temp video file ${vp}:`, err);
        }
      }
    }

    if (audioSourceType === 'upload') {
      try {
        const resolved = resolveLocalPath(audioPath);
        if (fs.existsSync(resolved)) {
          fs.unlinkSync(resolved);
          console.log(`[Video Studio GC] Successfully deleted temp audio file: ${audioPath}`);
        }
      } catch (err) {
        console.error(`[Video Studio GC] Failed to delete temp audio file ${audioPath}:`, err);
      }
    }
  }, 30 * 60 * 1000); // 30 minutes
}

/**
 * Scans and cleans up stale temporary files left from previous server runs.
 */
export async function runStartupGC() {
  console.log('[Video Studio GC] Running startup garbage collection sweep.');
  try {
    const jobs = await getAllFfmpegStudioJobs();
    const now = Date.now();
    const thirtyMinutesMs = 30 * 60 * 1000;

    const oldJobs = jobs.filter(job => {
      const isEnded = job.status === 'completed' || job.status === 'failed';
      const createdTime = new Date(job.created_at).getTime();
      return isEnded && (now - createdTime > thirtyMinutesMs);
    });

    console.log(`[Video Studio GC] Found ${oldJobs.length} ended jobs that are older than 30 minutes.`);

    for (const job of oldJobs) {
      // Parse video path (could be a JSON array)
      let videoPaths = [];
      try {
        const parsed = JSON.parse(job.video_path);
        videoPaths = Array.isArray(parsed) ? parsed : [job.video_path];
      } catch {
        videoPaths = [job.video_path];
      }

      if (job.video_source_type === 'upload') {
        for (const vp of videoPaths) {
          const resolved = resolveLocalPath(vp);
          if (fs.existsSync(resolved)) {
            fs.unlinkSync(resolved);
            console.log(`[Video Studio GC] Cleaned up stale temp video file: ${vp}`);
          }
        }
      }
      if (job.audio_source_type === 'upload') {
        const resolved = resolveLocalPath(job.audio_path);
        if (fs.existsSync(resolved)) {
          fs.unlinkSync(resolved);
          console.log(`[Video Studio GC] Cleaned up stale temp audio file: ${job.audio_path}`);
        }
      }
    }
  } catch (err) {
    console.error('[Video Studio GC] Error during startup GC sweep:', err);
  }
}

// Automatically trigger startup sweep when module is loaded, unless this
// environment explicitly disables background services (local staging).
if (process.env.ENABLE_BACKGROUND_SERVICES !== 'false') {
  runStartupGC();
}

export async function processYouTubeTimelineMux(config) {
  const { videoPaths, audioPath, plannedDurationSeconds, durationPolicy, outputPath, narrationProfileKey } = config;

  const resolvedVideos = videoPaths.map(resolveLocalPath);
  const resolvedOutput = resolveLocalPath(outputPath);
  let resolvedAudio = resolveLocalPath(audioPath);

  const profile = getNarrationProfile(narrationProfileKey || 'general_id');

  // Measure audio duration
  let audioDuration = 0;
  if (resolvedAudio && fs.existsSync(resolvedAudio)) {
    audioDuration = await getMediaDuration(resolvedAudio);
  }

  // Calculate pacing profile ratio
  const ratio = plannedDurationSeconds > 0 ? (audioDuration / plannedDurationSeconds) : 1.0;
  let useAtempo = false;
  let speedFactor = 1.0;

  const maxLimit = profile.tempoCorrection?.max || 1.08;
  const minLimit = profile.tempoCorrection?.min || 0.92;

  if (ratio > maxLimit) {
    throw new Error(`DurationMismatchError: Audio duration (${audioDuration.toFixed(1)}s) is too long for the planned timeline (${plannedDurationSeconds}s). revision_required.`);
  } else if (ratio >= minLimit && ratio <= maxLimit) {
    useAtempo = true;
    speedFactor = ratio; // speed up/down within limits
  }

  // Set up silent audio if missing or extremely short
  if (!resolvedAudio || !fs.existsSync(resolvedAudio)) {
    const tempDir = path.join(process.cwd(), 'public', 'temp');
    fs.mkdirSync(tempDir, { recursive: true });
    resolvedAudio = path.join(tempDir, `silent_${Date.now()}_${Math.random().toString(36).substring(7)}.wav`);
    const { execSync } = require('child_process');
    execSync(`ffmpeg -y -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 -t ${Math.ceil(plannedDurationSeconds || 5)} "${resolvedAudio}"`);
  }

  const command = ffmpeg();
  for (const vp of resolvedVideos) {
    command.input(vp);
  }
  command.input(resolvedAudio);

  const filterGraph = [];
  const firstVideoDims = await getVideoDimensions(resolvedVideos[0]);
  const stdWidth = firstVideoDims.width;
  const stdHeight = firstVideoDims.height;

  // Standardize videos & generate or format audio tracks
  for (let i = 0; i < resolvedVideos.length; i++) {
    const vp = resolvedVideos[i];
    filterGraph.push({
      filter: 'scale',
      options: `${stdWidth}:${stdHeight}`,
      inputs: `${i}:v`,
      outputs: `v_scale_${i}`
    });
    filterGraph.push({
      filter: 'setsar',
      options: '1',
      inputs: `v_scale_${i}`,
      outputs: `v_std_${i}`
    });

    // Audio check & fallback for video clips
    let hasAudio = false;
    try {
      hasAudio = await new Promise((resolve) => {
        ffmpeg.ffprobe(vp, (err, metadata) => {
          if (err || !metadata || !metadata.streams) return resolve(false);
          resolve(metadata.streams.some(s => s.codec_type === 'audio'));
        });
      });
    } catch (_) {}

    if (hasAudio) {
      filterGraph.push({
        filter: 'aresample',
        options: '48000',
        inputs: `${i}:a`,
        outputs: `v_std_a_${i}`
      });
    } else {
      const duration = await getMediaDuration(vp);
      filterGraph.push({
        filter: 'anullsrc',
        options: 'cl=stereo:r=48000',
        outputs: `v_silent_src_${i}`
      });
      filterGraph.push({
        filter: 'atrim',
        options: { duration: duration },
        inputs: `v_silent_src_${i}`,
        outputs: `v_std_a_${i}`
      });
    }
  }

  // Concat videos & audios
  const onePassVideoLabel = resolvedVideos.length === 1 ? 'v_std_0' : 'v_one_pass';
  const onePassAudioLabel = resolvedVideos.length === 1 ? 'v_std_a_0' : 'a_sfx_unsplit';

  if (resolvedVideos.length > 1) {
    const concatInputs = [];
    for (let i = 0; i < resolvedVideos.length; i++) {
      concatInputs.push(`v_std_${i}`);
      concatInputs.push(`v_std_a_${i}`);
    }
    filterGraph.push({
      filter: 'concat',
      options: { n: resolvedVideos.length, v: 1, a: 1 },
      inputs: concatInputs,
      outputs: ['v_one_pass', 'a_sfx_unsplit']
    });
  }

  // Measure total input video duration
  let totalVideoIn = 0;
  for (const vp of resolvedVideos) {
    totalVideoIn += await getMediaDuration(vp);
  }

  let sfxAudioOut = 'a_sfx_sync';

  if (totalVideoIn < plannedDurationSeconds) {
    const pad = plannedDurationSeconds - totalVideoIn;
    filterGraph.push({
      filter: 'tpad',
      options: { stop_mode: 'clone', stop_duration: pad },
      inputs: onePassVideoLabel,
      outputs: 'v_sync'
    });
    filterGraph.push({
      filter: 'apad',
      options: { whole_dur: plannedDurationSeconds },
      inputs: onePassAudioLabel,
      outputs: 'a_sfx_sync'
    });
  } else {
    filterGraph.push({
      filter: 'trim',
      options: { duration: plannedDurationSeconds },
      inputs: onePassVideoLabel,
      outputs: 'v_sync'
    });
    filterGraph.push({
      filter: 'atrim',
      options: { duration: plannedDurationSeconds },
      inputs: onePassAudioLabel,
      outputs: 'a_sfx_sync'
    });
  }

  // Audio filter: apply speed factor and pad with silence to fit planned duration
  const audioInputIdx = resolvedVideos.length;
  let audioOut = `${audioInputIdx}:a`;

  if (useAtempo && Math.abs(speedFactor - 1.0) > 0.001) {
    const tempoVal = Number((1 / speedFactor).toFixed(3));
    if (tempoVal >= 0.5 && tempoVal <= 2.0) {
      filterGraph.push({
        filter: 'atempo',
        options: String(tempoVal),
        inputs: `${audioInputIdx}:a`,
        outputs: 'a_tempo'
      });
      audioOut = 'a_tempo';
    }
  }

  // Always pad silence to make VO audio match planned duration
  filterGraph.push({
    filter: 'apad',
    options: { whole_dur: plannedDurationSeconds },
    inputs: audioOut,
    outputs: 'a_vo_padded_raw'
  });

  // Split the VO stream so it can be consumed by both sidechain compressor and amix
  filterGraph.push({
    filter: 'asplit',
    options: '2',
    inputs: 'a_vo_padded_raw',
    outputs: ['a_vo_padded_1', 'a_vo_padded_2']
  });

  // Audio Ducking sidechain compressor: compress SFX when VO is loud
  filterGraph.push({
    filter: 'sidechaincompress',
    options: {
      threshold: '0.12',
      ratio: '5.0',
      attack: '50',
      release: '350'
    },
    inputs: [sfxAudioOut, 'a_vo_padded_1'],
    outputs: 'a_sfx_ducked'
  });

  // Mix ducked SFX and VO
  filterGraph.push({
    filter: 'amix',
    options: { inputs: 2, weights: '1 1' },
    inputs: ['a_sfx_ducked', 'a_vo_padded_2'],
    outputs: 'a_final_mixed'
  });
  command.complexFilter(filterGraph);

  command.outputOptions([
    '-map [v_sync]',
    '-map [a_final_mixed]',
    '-c:v libx264',
    '-preset slow',
    '-crf 18',
    '-pix_fmt yuv420p',
    '-r 30',
    '-movflags +faststart',
    '-c:a aac',
    '-b:a 192k',
    '-ar 48000',
    '-ac 2',
    `-t ${plannedDurationSeconds}`
  ]);

  const outputDir = path.dirname(resolvedOutput);
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  return new Promise((resolve, reject) => {
    command
      .on('start', (cmdLine) => console.log('Spawned FFmpeg command:', cmdLine))
      .save(resolvedOutput)
      .on('end', () => resolve(resolvedOutput))
      .on('error', (err) => reject(err));
  });
}

