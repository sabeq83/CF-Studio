/**
 * Remotion Modular v2 Service & FIFO Background Worker (concurrency: 1)
 * Orchestrates validation, TTS Studio final VO generation + ffprobe sync,
 * dual-ratio 9:16 + 4:5 MP4 rendering, kontak-video.png contact sheets,
 * R2/local persistence, and ContentFlow Hub sync.
 */

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';

import {
  getCarouselIdentity,
  getDefaultCarouselIdentityForBrand
} from './carousel-repository.js';
import { resolveLogoDataUri } from './carousel-render-service.js';
import {
  claimNextQueuedRemotionProject,
  createRemotionProject,
  markRemotionFailed,
  markRemotionRendered,
  updateRemotionProgress
} from './remotion-repository.js';
import {
  computeRemotionTimeline,
  normalizeCaptionMode,
  normalizeRemotionAspectRatios,
  validateRemotionStoryboard
} from './remotion-guard.js';
import {
  generateVideoContactSheet,
  probeAudioDurationSec,
  renderModularRemotionVideo
} from './remotion-engine.js';
import { extractWordLevelCaptions } from './remotion-captions.js';
import { resolveTtsClipFilePath, synthesizeTtsBatch } from './tts-studio-service.js';
import { getR2Config, uploadVideoBufferToR2 } from './cloudflare-r2-client.js';
import { upsertContentFlowItem } from './contentflow-repository.js';
import { pgQuery } from './db-pg.js';

let workerTimer = null;
let isTickRunning = false;
let lastWorkerRunAt = null;
let lastWorkerError = null;

function parseJsonSafe(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

async function resolveBrandIdentityOrThrow(tenantId, brandId, carouselIdentityId = null) {
  if (carouselIdentityId) {
    const idObj = await getCarouselIdentity(tenantId, carouselIdentityId);
    if (!idObj) {
      const err = new Error(`Carousel identity "${carouselIdentityId}" tidak ditemukan di tenant ini.`);
      err.code = 'CAROUSEL_IDENTITY_NOT_FOUND';
      err.status = 404;
      throw err;
    }
    if (idObj.brand_id !== brandId) {
      const err = new Error(`Carousel identity "${carouselIdentityId}" bukan milik brand "${brandId}".`);
      err.code = 'CAROUSEL_IDENTITY_BRAND_MISMATCH';
      err.status = 400;
      throw err;
    }
    return idObj;
  }

  const fallback = await getDefaultCarouselIdentityForBrand(tenantId, brandId);
  if (!fallback) {
    const err = new Error(
      `Belum ada Brand Creative Identity aktif untuk brand "${brandId}". Buat terlebih dahulu via cf_upsert_carousel_identity.`
    );
    err.code = 'CAROUSEL_IDENTITY_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  return fallback;
}

async function resolveProductContextForRemotion(tenantId, productId) {
  if (!productId) {
    return { product: null, productMeta: {}, assetKit: {}, defaultMockupUrl: null, demoClips: [] };
  }
  const res = await pgQuery(
    `SELECT id, product_name, product_type, product_meta_json, asset_kit_json,
            clean_photo_url, cleaned_photo_url, photo_url, raw_photo_url
     FROM product_extractions
     WHERE tenant_id = $1 AND id = $2
     LIMIT 1`,
    [tenantId, String(productId).trim()]
  );
  const product = res.rows[0] || null;
  if (!product) {
    const err = new Error(`Produk "${productId}" tidak ditemukan di tenant ini.`);
    err.code = 'REMOTION_PRODUCT_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  const productMeta = parseJsonSafe(product.product_meta_json, {});
  const assetKit = parseJsonSafe(product.asset_kit_json, {});
  const mockups = Array.isArray(assetKit.mockups) ? assetKit.mockups : [];
  const defaultMockupUrl = mockups
    .map(m => (typeof m === 'string' ? m : (m?.url || m?.path || '')))
    .find(Boolean) || product.clean_photo_url || product.cleaned_photo_url || product.photo_url || product.raw_photo_url || null;
  const demoClips = Array.isArray(assetKit.demo_clips) ? assetKit.demo_clips : [];

  return { product, productMeta, assetKit, defaultMockupUrl, demoClips };
}

export function enrichStoryboardWithProductAssets(storyboard = {}, { compositionKey, productCtx, purpose }) {
  const sb = storyboard && typeof storyboard === 'object' ? { ...storyboard } : {};
  const rawScenes = Array.isArray(sb.scenes) && sb.scenes.length > 0
    ? sb.scenes
    : (Array.isArray(sb.clips) ? sb.clips : []);

  const demoClips = productCtx?.demoClips || [];
  let clipCursor = 0;

  const enrichedScenes = rawScenes.map((sc) => {
    const next = { ...sc };
    const overlayKey = String(next.overlay_type ?? next.overlayType ?? next.type ?? next.block_type ?? '').trim().toLowerCase();
    const hasExplicitBackdrop = Boolean(String(next.backdrop_variant ?? next.backdropVariant ?? '').trim());
    const skipAutoFill = ['counter_card', 'brand_cta', 'outro_cta'].includes(overlayKey) || hasExplicitBackdrop;

    if (compositionKey === 'HybridClipOverlayV1' && !skipAutoFill && !next.clip_url && !next.clipUrl && demoClips.length > 0) {
      const candidate = demoClips[clipCursor % demoClips.length];
      clipCursor += 1;
      const url = typeof candidate === 'string' ? candidate : (candidate?.url || candidate?.clip_url || candidate?.path);
      if (url) next.clip_url = url;
    }
    if ((next.type === 'asset_showcase' || next.block_type === 'asset_showcase') && !next.mockupUrl && !next.mockup_url && !next.image_url && productCtx?.defaultMockupUrl) {
      next.mockupUrl = productCtx.defaultMockupUrl;
    }
    return next;
  });

  return {
    ...sb,
    captionMode: normalizeCaptionMode(sb.captionMode || sb.caption_mode, purpose),
    scenes: enrichedScenes,
    ...(Array.isArray(sb.clips) ? { clips: enrichedScenes } : {})
  };
}

async function persistFileToStorage({ tenantId, remotionId, filename, localFilePath, contentType, uploadToR2 = true }) {
  const safeTenant = String(tenantId || 'default_tenant').replace(/[^a-zA-Z0-9_-]/g, '_');
  const localUrl = `/uploads/remotion/${safeTenant}/${remotionId}/${filename}`;
  if (uploadToR2) {
    try {
      const r2 = await getR2Config(tenantId);
      if (r2?.isConfigured) {
        const buffer = await fsp.readFile(localFilePath);
        const key = `remotion/${safeTenant}/${remotionId}/${filename}`;
        const uploaded = await uploadVideoBufferToR2({ buffer, key, contentType, tenantId });
        if (uploaded?.publicUrl) {
          return { url: uploaded.publicUrl, localUrl };
        }
      }
    } catch (r2Err) {
      console.warn(`[Remotion Worker] Upload R2 dilewati untuk ${filename}, pakai file lokal:`, r2Err.message);
    }
  }
  return { url: localUrl, localUrl };
}

/**
 * Validates storyboard + Claim Guard + enqueues a FIFO remotion_projects job.
 */
export async function enqueueRemotionVideoJob({
  tenantId,
  brandId,
  productId = null,
  carouselIdentityId = null,
  compositionKey = 'ExplainerModularV1',
  aspectRatios = ['9:16', '4:5'],
  angleTag = null,
  purpose = 'paid_ad',
  title,
  storyboard = {},
  voMode = 'draft',
  voConfig = {},
  noPriceInAds = undefined,
  createdBy = 'operator',
  kickWorker = true
}) {
  const cleanBrandId = String(brandId || '').trim();
  const cleanTitle = String(title || '').trim();
  const cleanPurpose = ['paid_ad', 'organic_post'].includes(String(purpose || 'paid_ad').trim())
    ? String(purpose || 'paid_ad').trim()
    : 'paid_ad';
  const cleanVoMode = String(voMode || 'draft').trim().toLowerCase() === 'final' ? 'final' : 'draft';

  if (!cleanBrandId) {
    const err = new Error('brand_id wajib diisi.');
    err.code = 'REMOTION_BRAND_REQUIRED';
    err.status = 400;
    throw err;
  }
  if (!cleanTitle) {
    const err = new Error('title wajib diisi.');
    err.code = 'REMOTION_TITLE_REQUIRED';
    err.status = 400;
    throw err;
  }

  const identity = await resolveBrandIdentityOrThrow(tenantId, cleanBrandId, carouselIdentityId);
  const productCtx = await resolveProductContextForRemotion(tenantId, productId);
  const enrichedStoryboard = enrichStoryboardWithProductAssets(storyboard, {
    compositionKey,
    productCtx,
    purpose: cleanPurpose
  });

  const normalizedRatios = normalizeRemotionAspectRatios(aspectRatios);
  const validation = validateRemotionStoryboard({
    title: cleanTitle,
    compositionKey,
    aspectRatios: normalizedRatios,
    storyboard: enrichedStoryboard,
    identity,
    productMeta: productCtx.productMeta,
    purpose: cleanPurpose,
    noPriceInAds
  });

  if (!validation.passed) {
    const err = new Error(
      `Storyboard Remotion gagal validasi (${validation.issues.length} temuan): ${validation.issues.map(i => `${i.path}: ${i.reason}`).join('; ')}`
    );
    err.code = 'REMOTION_VALIDATION_FAILED';
    err.status = 422;
    err.issues = validation.issues;
    throw err;
  }

  const remotionId = `rem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const expectedFlowIds = {};
  for (const ar of normalizedRatios) {
    expectedFlowIds[ar] = `cf_${remotionId}_${ar.replace(':', 'x')}`;
  }

  const project = await createRemotionProject(tenantId, {
    id: remotionId,
    brand_id: cleanBrandId,
    product_id: productCtx.product?.id || productId || null,
    carousel_identity_id: identity.id,
    composition_key: compositionKey,
    aspect_ratios_json: normalizedRatios,
    angle_tag: angleTag || null,
    purpose: cleanPurpose,
    title: cleanTitle,
    storyboard_json: enrichedStoryboard,
    vo_mode: cleanVoMode,
    vo_config_json: voConfig && typeof voConfig === 'object' ? voConfig : {},
    output_urls_json: {},
    contact_sheet_url: null,
    content_flow_ids_json: expectedFlowIds,
    render_status: 'queued',
    render_progress_pct: 0,
    approval_status: 'pending_approval',
    created_by: createdBy
  });

  if (kickWorker) {
    setImmediate(() => {
      void runRemotionWorkerTick().catch((err) => {
        console.warn('[Remotion Worker] Background kick warning:', err.message);
      });
    });
  }

  return {
    remotion_id: project.id,
    brand_id: project.brand_id,
    composition_key: project.composition_key,
    aspect_ratios: normalizedRatios,
    vo_mode: project.vo_mode,
    render_status: project.render_status,
    approval_status: project.approval_status,
    content_flow_ids: expectedFlowIds,
    project
  };
}

/**
 * Executes a single claimed remotion_projects job end-to-end (TTS if final,
 * dual-ratio MP4 render, kontak-video.png, storage persistence, ContentFlow sync).
 */
export async function processRemotionProjectJob(project, deps = {}) {
  const synthesizeTtsFn = deps.synthesizeTtsFn || synthesizeTtsBatch;
  const probeAudioFn = deps.probeAudioFn || probeAudioDurationSec;
  const extractCaptionsFn = deps.extractCaptionsFn || extractWordLevelCaptions;
  const renderVideoFn = deps.renderVideoFn || renderModularRemotionVideo;
  const buildContactSheetFn = deps.buildContactSheetFn || generateVideoContactSheet;
  const upsertContentFlowFn = deps.upsertContentFlowFn || upsertContentFlowItem;
  const uploadToR2 = deps.uploadToR2 !== undefined ? deps.uploadToR2 : true;

  const tenantId = project.tenant_id || 'default_tenant';
  const safeTenant = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const assetDir = path.join(process.cwd(), 'public', 'uploads', 'remotion', safeTenant, project.id);
  await fsp.mkdir(assetDir, { recursive: true });

  const identity = await resolveBrandIdentityOrThrow(tenantId, project.brand_id, project.carousel_identity_id);
  const productCtx = await resolveProductContextForRemotion(tenantId, project.product_id);
  const brandName = identity?.config_json?.brand_name || identity?.label || 'BRAND';
  const logoDataUri = await resolveLogoDataUri(identity?.logo_url, brandName);

  const storyboard = parseJsonSafe(project.storyboard_json, {});
  const scenes = Array.isArray(storyboard.scenes) && storyboard.scenes.length > 0
    ? storyboard.scenes
    : (Array.isArray(storyboard.clips) ? storyboard.clips : []);

  const ratios = normalizeRemotionAspectRatios(parseJsonSafe(project.aspect_ratios_json, ['9:16', '4:5']));

  // 1. Optional TTS Studio VO synthesis when vo_mode === 'final'
  const measuredSegments = [];
  if (project.vo_mode === 'final') {
    await updateRemotionProgress(project.id, 12);
    const defaultVo = identity?.config_json?.default_vo && typeof identity.config_json.default_vo === 'object'
      ? identity.config_json.default_vo
      : {};
    const overrideVo = parseJsonSafe(project.vo_config_json, {});
    const ttsConfig = {
      provider: overrideVo.provider || defaultVo.provider || 'minimax',
      voicePersona: overrideVo.voicePersona || overrideVo.voice_persona || defaultVo.voicePersona || defaultVo.voice_persona || 'Indonesian_professional_anchor_vv2',
      language: overrideVo.language || defaultVo.language || 'id-ID',
      model: overrideVo.model || defaultVo.model,
      speed: overrideVo.speed ?? defaultVo.speed ?? 1.0,
      volume: overrideVo.volume ?? defaultVo.volume ?? 1.0,
      tenantId,
      sourceType: 'remotion',
      sourceRefId: project.id,
      includeWordTimings: true,
      clips: scenes.map(s => String(s.voText ?? s.vo_text ?? s.subtitle_text ?? '').trim() || ' ')
    };

    const ttsRes = await synthesizeTtsFn(ttsConfig);
    const clips = Array.isArray(ttsRes?.clips) ? ttsRes.clips : [];

    for (let i = 0; i < scenes.length; i++) {
      const clip = clips[i];
      if (!clip || clip.status !== 'completed') {
        throw new Error(`TTS Studio gagal membuat segmen audio ke-${i + 1}: ${clip?.error || 'unknown error'}`);
      }
      const localAudioPath = resolveTtsClipFilePath(clip.audio_path) || path.join(process.cwd(), 'public', String(clip.audio_path || '').replace(/^\/+/, ''));
      const durationSec = await probeAudioFn(localAudioPath);
      const audioBuf = await fsp.readFile(localAudioPath);
      const mime = String(clip.mime_type || '').includes('wav') ? 'audio/wav' : 'audio/mpeg';
      const audioDataUri = `data:${mime};base64,${audioBuf.toString('base64')}`;

      const sceneText = String(scenes[i]?.voText ?? scenes[i]?.vo_text ?? scenes[i]?.subtitle_text ?? '').trim();
      let wordTimings = Array.isArray(clip.word_timings) ? clip.word_timings : [];
      let captionSource = 'tts_studio';
      if (wordTimings.length === 0) {
        const capRes = await extractCaptionsFn({
          audioPath: localAudioPath,
          fallbackText: sceneText,
          durationSec,
          language: ttsConfig.language || 'id'
        });
        wordTimings = capRes?.words || [];
        captionSource = capRes?.source || 'fallback:deterministic';
      }

      measuredSegments.push({
        durationSec,
        padSec: 0.25,
        audioUrl: audioDataUri,
        publicAudioPath: clip.audio_path,
        wordTimings,
        captionSource
      });
    }
  }

  // 2. Build synchronized frame timeline
  const timeline = computeRemotionTimeline({
    scenes,
    voMode: project.vo_mode,
    measuredSegments
  });

  await updateRemotionProgress(project.id, 25);

  const brandIdentityForComp = {
    ...identity,
    logoDataUri
  };

  let resolvedProfileName = brandName;
  try {
    const bpRes = await pgQuery(
      `SELECT brand_name FROM brand_profiles WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [project.brand_id, tenantId]
    );
    if (bpRes.rows[0]?.brand_name) resolvedProfileName = bpRes.rows[0].brand_name;
  } catch (_) {}

  const outputUrls = {};
  const localVideoPaths = {};
  const contentFlowIds = {};
  const perRatioShare = Math.floor(65 / Math.max(1, ratios.length));

  // 3. Render sequentially per aspect ratio (9:16, 4:5)
  for (let rIdx = 0; rIdx < ratios.length; rIdx++) {
    const ar = ratios[rIdx];
    const slug = ar.replace(':', 'x');
    const filename = `video-${slug}.mp4`;
    const localVideoPath = path.join(assetDir, filename);

    await renderVideoFn({
      compositionId: project.composition_key,
      aspectRatio: ar,
      outputPath: localVideoPath,
      inputProps: {
        brandIdentity: brandIdentityForComp,
        aspectRatio: ar,
        fps: timeline.fps,
        totalFrames: timeline.totalFrames,
        captionMode: storyboard.captionMode || normalizeCaptionMode(storyboard.caption_mode, project.purpose),
        scenes: timeline.timelineScenes,
        clips: timeline.timelineScenes,
        defaultMockupUrl: productCtx.defaultMockupUrl || null
      },
      onProgress: (pct) => {
        const mapped = 25 + rIdx * perRatioShare + Math.round((pct / 100) * perRatioShare);
        void updateRemotionProgress(project.id, mapped);
      }
    });

    const saved = await persistFileToStorage({
      tenantId,
      remotionId: project.id,
      filename,
      localFilePath: localVideoPath,
      contentType: 'video/mp4',
      uploadToR2
    });
    outputUrls[ar] = saved.url;
    localVideoPaths[ar] = localVideoPath;

    const flowId = `cf_${project.id}_${slug}`;
    contentFlowIds[ar] = flowId;

    try {
      await upsertContentFlowFn({
        id: flowId,
        source_type: 'remotion',
        source_campaign_id: project.id,
        source_item_id: `${project.id}_${slug}`,
        account_name: String(resolvedProfileName || 'umum').toLowerCase(),
        brand_profile_id: project.brand_id,
        video_id: `${project.id}_${slug}`,
        campaign_title: `${project.title} (${ar})`,
        hook: timeline.timelineScenes[0]?.headline || timeline.timelineScenes[0]?.title || project.title,
        caption: storyboard.caption || '',
        production_date: new Date().toISOString().slice(0, 10),
        url_asset: saved.url,
        pipeline_status: 'Pending Approval',
        content_kind: 'remotion',
        social_media_package_json: JSON.stringify({
          media_type: ar === '9:16' ? 'reels' : 'video',
          remotion_id: project.id,
          aspect_ratio: ar,
          composition_key: project.composition_key,
          angle_tag: project.angle_tag || null,
          purpose: project.purpose,
          title: project.title,
          caption: storyboard.caption || '',
          media_url: saved.url,
          approval_status: 'pending_approval'
        })
      });
    } catch (cfErr) {
      console.warn(`[Remotion Worker] Warning ContentFlow sync (${ar}):`, cfErr.message);
    }
  }

  // 4. Generate Contact Sheet (kontak-video.png) from primary ratio MP4
  await updateRemotionProgress(project.id, 92);
  const primaryRatio = ratios.includes('9:16') ? '9:16' : ratios[0];
  const primaryLocalVideo = localVideoPaths[primaryRatio];
  let contactSheetUrl = null;
  if (primaryLocalVideo && fs.existsSync(primaryLocalVideo)) {
    const contactFilename = `kontak-video-${project.id}.png`;
    const localContactPath = path.join(assetDir, contactFilename);
    await buildContactSheetFn({
      videoPath: primaryLocalVideo,
      timelineScenes: timeline.timelineScenes,
      fps: timeline.fps,
      totalDurationSec: timeline.totalDurationSec,
      outputPath: localContactPath
    });
    const savedContact = await persistFileToStorage({
      tenantId,
      remotionId: project.id,
      filename: contactFilename,
      localFilePath: localContactPath,
      contentType: 'image/png',
      uploadToR2
    });
    contactSheetUrl = savedContact.url;

    for (const flowId of Object.values(contentFlowIds)) {
      await pgQuery(
        `UPDATE content_flow_items SET nextcloud_url = $1 WHERE tenant_id = $2 AND id = $3`,
        [contactSheetUrl, tenantId, flowId]
      ).catch(() => {});
    }
  }

  return markRemotionRendered(project.id, {
    outputUrls,
    contactSheetUrl,
    contentFlowIds
  });
}

/**
 * Single-concurrency FIFO tick. Safe to call repeatedly; concurrent calls skip immediately.
 */
export async function runRemotionWorkerTick(deps = {}) {
  if (isTickRunning) {
    return { skipped: true, reason: 'worker_busy' };
  }
  isTickRunning = true;
  lastWorkerRunAt = new Date().toISOString();

  try {
    const claimed = await (deps.claimFn || claimNextQueuedRemotionProject)({
      workerId: `rem_worker_${process.pid}`
    });
    if (!claimed) {
      return { processed: false, idle: true };
    }

    try {
      const rendered = await (deps.processFn || processRemotionProjectJob)(claimed, deps);
      lastWorkerError = null;
      return { processed: true, project: rendered };
    } catch (jobErr) {
      lastWorkerError = jobErr.message;
      console.error(`[Remotion Worker] Job ${claimed.id} failed:`, jobErr);
      await (deps.markFailedFn || markRemotionFailed)(claimed.id, jobErr.message);
      return { processed: false, failedId: claimed.id, error: jobErr.message };
    }
  } finally {
    isTickRunning = false;
  }
}

export function startRemotionWorker() {
  if (workerTimer) return;
  const intervalMs = Math.max(2000, Number(process.env.REMOTION_WORKER_INTERVAL_MS || 5000));
  workerTimer = setInterval(() => {
    void runRemotionWorkerTick().catch((err) => {
      lastWorkerError = err.message;
      console.error('[Remotion Worker] Tick error:', err.message);
    });
  }, intervalMs);
  if (typeof workerTimer.unref === 'function') {
    workerTimer.unref();
  }
  console.log(`🎬 Remotion Modular FIFO Worker started (concurrency=1, interval=${intervalMs}ms).`);
}

export function stopRemotionWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}

export function getRemotionWorkerStatus() {
  return {
    running: Boolean(workerTimer),
    busy: isTickRunning,
    concurrency: 1,
    lastRunAt: lastWorkerRunAt,
    lastError: lastWorkerError
  };
}
