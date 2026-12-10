import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import http from 'http';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

const execFileAsync = promisify(execFile);

let cachedBundleLocation = null;

/**
 * Get or create cached webpack bundle for Remotion templates.
 */
export async function getRemotionBundle(forceRebuild = false) {
  if (!forceRebuild && cachedBundleLocation && fs.existsSync(cachedBundleLocation)) {
    return cachedBundleLocation;
  }

  const entryPoint = path.join(process.cwd(), 'remotion', 'index.js');
  if (!fs.existsSync(entryPoint)) {
    throw new Error(`Remotion entrypoint not found at: ${entryPoint}`);
  }

  console.log('[RemotionEngine] Bundling Remotion templates...');
  cachedBundleLocation = await bundle({
    entryPoint,
    webpackOverride: (config) => config
  });

  console.log(`[RemotionEngine] Bundle created at: ${cachedBundleLocation}`);
  return cachedBundleLocation;
}

/**
 * Get available Chromium executable path (prefers Playwright Chromium if available).
 */
export async function resolveChromiumExecutable() {
  try {
    const { chromium } = await import('playwright');
    const execPath = chromium.executablePath();
    if (execPath && fs.existsSync(execPath)) {
      return execPath;
    }
  } catch (err) {
    // Playwright chromium resolution fallback
  }
  const sysCandidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ].filter(Boolean);
  return sysCandidates.find(p => fs.existsSync(p)) || null;
}

/**
 * Legacy helper (100% backward-compatible with GarliBeeExplainer).
 */
export async function renderExplainerVideo({
  compositionId = 'GarliBeeExplainer',
  inputProps = {},
  outputPath,
  onProgress = null
}) {
  const finalOutputPath = outputPath || path.join(
    process.cwd(),
    'public',
    'rendered',
    `explainer_${Date.now()}_${Math.random().toString(36).substring(7)}.mp4`
  );

  const outputDir = path.dirname(finalOutputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const bundleLocation = await getRemotionBundle();

  console.log(`[RemotionEngine] Selecting composition "${compositionId}"...`);
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: compositionId,
    inputProps
  });

  const chromiumExecutable = await resolveChromiumExecutable();
  console.log(`[RemotionEngine] Using Chromium: ${chromiumExecutable || 'Default Remotion Browser'}`);

  console.log(`[RemotionEngine] Rendering ${composition.durationInFrames} frames (${composition.durationInFrames / composition.fps}s) at ${composition.fps}fps...`);

  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: 'h264',
    outputLocation: finalOutputPath,
    inputProps,
    chromiumOptions: chromiumExecutable ? {
      executablePath: chromiumExecutable
    } : {},
    onProgress: (prog) => {
      const percent = Math.round(prog.progress * 100);
      if (typeof onProgress === 'function') {
        onProgress(percent, prog);
      }
    }
  });

  console.log(`[RemotionEngine] Render completed successfully: ${finalOutputPath}`);
  return {
    success: true,
    outputPath: finalOutputPath,
    durationInFrames: composition.durationInFrames,
    fps: composition.fps,
    durationSeconds: composition.durationInFrames / composition.fps
  };
}

/**
 * Measures exact audio duration (in seconds) using ffprobe.
 */
export async function probeAudioDurationSec(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`Audio file not found for ffprobe: ${filePath}`);
  }
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath
  ]);
  const dur = Number.parseFloat(String(stdout || '').trim());
  if (!Number.isFinite(dur) || dur <= 0) {
    throw new Error(`ffprobe failed to read valid audio duration for ${filePath}: "${stdout}"`);
  }
  return Number(dur.toFixed(3));
}

/**
 * Spins up an ephemeral loopback HTTP server exposing public/ assets (MP4, images, audio)
 * so Remotion OffthreadVideo/Audio/Img can load local files reliably during renderMedia.
 */
async function startEphemeralPublicServer() {
  const publicRoot = path.resolve(process.cwd(), 'public');
  const mimeMap = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml'
  };

  const server = http.createServer((req, res) => {
    try {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const fullPath = path.resolve(publicRoot, reqPath);
      if (!fullPath.startsWith(publicRoot) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const stat = fs.statSync(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      const contentType = mimeMap[ext] || 'application/octet-stream';
      const range = req.headers.range;
      if (range) {
        const match = /bytes=(\d+)-(\d*)/.exec(range);
        if (match) {
          const start = Number(match[1]);
          const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': contentType
          });
          fs.createReadStream(fullPath, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes'
      });
      fs.createReadStream(fullPath).pipe(res);
    } catch {
      res.writeHead(500);
      res.end('Server error');
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () => new Promise((resolve) => server.close(() => resolve()))
  };
}

function rewriteLocalPublicUrls(node, baseUrl) {
  if (!baseUrl) return node;
  if (typeof node === 'string') {
    const trimmed = node.trim();
    if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) {
      return `${baseUrl}${trimmed}`;
    }
    return node;
  }
  if (Array.isArray(node)) {
    return node.map(item => rewriteLocalPublicUrls(item, baseUrl));
  }
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = rewriteLocalPublicUrls(v, baseUrl);
    }
    return out;
  }
  return node;
}

/**
 * Renders one modular Remotion composition (ExplainerModularV1, HybridClipOverlayV1, ProductQuickSpecV1)
 * for a given aspectRatio ('9:16' or '4:5') with concurrency=1 to protect host CPU.
 */
export async function renderModularRemotionVideo({
  compositionId = 'ExplainerModularV1',
  aspectRatio = '9:16',
  inputProps = {},
  outputPath,
  onProgress = null
}) {
  const dir = path.dirname(outputPath);
  await fsp.mkdir(dir, { recursive: true });

  const bundleLocation = await getRemotionBundle();
  const chromiumExecutable = await resolveChromiumExecutable();
  const localServer = await startEphemeralPublicServer();

  try {
    const defaultSfxAssets = {
      whoosh: '/assets/sfx/whoosh.wav',
      pop: '/assets/sfx/pop.wav',
      ding: '/assets/sfx/ding.wav',
      click: '/assets/sfx/click.wav'
    };
    const mergedProps = {
      ...inputProps,
      aspectRatio,
      sfxAssets: {
        ...defaultSfxAssets,
        ...(inputProps?.sfxAssets && typeof inputProps.sfxAssets === 'object' ? inputProps.sfxAssets : {})
      }
    };
    const scopedProps = rewriteLocalPublicUrls(
      mergedProps,
      localServer.baseUrl
    );

    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: compositionId,
      inputProps: scopedProps
    });

    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      codec: 'h264',
      outputLocation: outputPath,
      inputProps: scopedProps,
      concurrency: 1,
      chromiumOptions: chromiumExecutable ? { executablePath: chromiumExecutable } : {},
      onProgress: (prog) => {
        if (typeof onProgress === 'function') {
          onProgress(Math.round((prog.progress || 0) * 100), prog);
        }
      }
    });

    return {
      success: true,
      aspectRatio,
      width: composition.width,
      height: composition.height,
      outputPath,
      durationInFrames: composition.durationInFrames,
      fps: composition.fps,
      durationSeconds: Number((composition.durationInFrames / composition.fps).toFixed(2))
    };
  } finally {
    await localServer.close().catch(() => {});
  }
}

/**
 * Extracts 1 representative frame per scene from a rendered MP4 via ffmpeg
 * and tiles them cleanly into kontak-video.png using sharp.
 */
export async function generateVideoContactSheet({
  videoPath,
  timelineScenes = [],
  fps = 30,
  totalDurationSec = 15,
  outputPath
}) {
  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error(`Video MP4 not found for contact sheet: ${videoPath}`);
  }

  const timestamps = (Array.isArray(timelineScenes) && timelineScenes.length > 0)
    ? timelineScenes.map(sc => {
        const start = Number(sc.startFrame || 0) / fps;
        const dur = Number(sc.durationFrames || fps * 3) / fps;
        return Math.max(0.1, Math.min(Math.max(0.2, totalDurationSec - 0.15), start + dur * 0.48));
      })
    : [0.2, totalDurationSec * 0.35, totalDurationSec * 0.7, Math.max(0.2, totalDurationSec - 0.2)];

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-rem-cs-'));
  try {
    const frameBuffers = [];
    const { default: sharp } = await import('sharp');

    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i].toFixed(2);
      const frameFile = path.join(tmpDir, `frame_${i}.png`);
      await execFileAsync('ffmpeg', [
        '-y',
        '-ss', ts,
        '-i', videoPath,
        '-frames:v', '1',
        '-vf', 'scale=360:-2',
        frameFile
      ]);
      if (fs.existsSync(frameFile)) {
        frameBuffers.push(await fsp.readFile(frameFile));
      }
    }

    if (frameBuffers.length === 0) {
      throw new Error('Tidak ada frame yang berhasil diekstrak untuk kontak-video.png.');
    }

    const firstMeta = await sharp(frameBuffers[0]).metadata();
    const thumbW = firstMeta.width || 360;
    const thumbH = firstMeta.height || 640;
    const cols = Math.min(3, frameBuffers.length);
    const rows = Math.ceil(frameBuffers.length / cols);
    const pad = 18;
    const sheetW = cols * thumbW + (cols + 1) * pad;
    const sheetH = rows * thumbH + (rows + 1) * pad;

    const composites = frameBuffers.map((buf, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        input: buf,
        left: pad + col * (thumbW + pad),
        top: pad + row * (thumbH + pad)
      };
    });

    await fsp.mkdir(path.dirname(outputPath), { recursive: true });
    await sharp({
      create: {
        width: sheetW,
        height: sheetH,
        channels: 4,
        background: { r: 11, g: 18, b: 32, alpha: 1 }
      }
    })
      .composite(composites)
      .png()
      .toFile(outputPath);

    return { outputPath, frameCount: frameBuffers.length, width: sheetW, height: sheetH };
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
