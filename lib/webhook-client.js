import { getSetting, getDb, getGlabsTaskRoute, getGlabsTaskRouteSync } from './db.js';
import { sanitizeI2vPrompt } from './prompts.js';
import { addGlabsJob, getBullMqJobStatus } from './queue.js';
import { getActiveTenantId } from './tenant-context.js';
import { inspectBase64ImageReferences } from './base64-image-reference.js';
import http from 'http';
import https from 'https';

// Custom raw HTTP fetch drop-in wrapper to bypass Next.js monkeypatches and Undici Keep-Alive socket pool issues
async function rawFetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      const parsedUrl = new URL(url);
      const transport = parsedUrl.protocol === 'https:' ? https : http;
      
      const headers = { ...options.headers };
      let body = options.body;
      
      if (body) {
        if (typeof body === 'object') {
          body = JSON.stringify(body);
        }
        headers['Content-Length'] = Buffer.byteLength(body);
      }

      const req = transport.request(url, {
        method: (options.method || 'GET').toUpperCase(),
        headers,
        signal: options.signal
      }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            statusText: res.statusMessage,
            headers: {
              get(name) {
                return res.headers[name.toLowerCase()];
              },
              entries() {
                return Object.entries(res.headers);
              }
            },
            json: async () => JSON.parse(buffer.toString('utf8')),
            text: async () => buffer.toString('utf8'),
            arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
          });
        });
      });

      req.on('error', (err) => {
        reject(err);
      });

      if (body) {
        req.write(body);
      }
      req.end();
    } catch (e) {
      reject(e);
    }
  });
}

// Redirect all local fetch calls in this module to rawFetch
const fetch = rawFetch;

// In-memory maps for transparent fallback redirection and model tracking
const taskParamsMap = new Map();
const taskMapRedirects = new Map();
const taskFallbackInfoMap = new Map();

export function getTaskModelInfo(taskId) {
  if (!taskId) return null;
  if (taskFallbackInfoMap.has(taskId)) {
    return { ...taskFallbackInfoMap.get(taskId) };
  }
  const params = taskParamsMap.get(taskId);
  if (params) {
    return {
      requested_model: params.model,
      effective_model: params.model,
      fallback_from: null
    };
  }
  return null;
}

function isQuotaError(errorMessage) {
  if (!errorMessage) return false;
  const msg = errorMessage.toLowerCase();
  return msg.includes('quota') || msg.includes('limit') || msg.includes('exhausted') || msg.includes('429');
}

export function isGlabsRetiredModelError(errorMessage) {
  if (!errorMessage) return false;
  const msg = String(errorMessage).toLowerCase();
  return msg.includes('model_retired') || msg.includes('retired');
}

export function isGlabsPolicyOrRejectedError(errorMessage) {
  if (!errorMessage) return false;
  const msg = String(errorMessage).toLowerCase();
  return (
    msg.includes('unsafe') ||
    msg.includes('policy') ||
    msg.includes('rejected') ||
    msg.includes('unusual_activity') ||
    msg.includes('prohibited') ||
    msg.includes('not allowed')
  );
}

/**
 * Client for the local webhook API (Veo/Imagen generation)
 * Default: http://127.0.0.1:8765
 */

import { exec } from 'child_process';

/**
 * Safely resolves webhook endpoint coordinates from Settings (tenant_settings/env), with optional valid brand override.
 * Guaranteeing no 'Invalid URL' errors due to invalid host formatting or non-numeric port strings.
 */
export function resolveWebhookEndpoint(webhookOverride = null) {
  const cleanEndpointHost = (input) => {
    let h = String(input || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
    let extractedPort = null;
    if (h.includes(':')) {
      const parts = h.split(':');
      h = parts[0].trim();
      extractedPort = parts[1]?.trim();
    }
    return { host: h, extractedPort };
  };

  const globalCleaned = cleanEndpointHost(getSetting('webhook_host') || process.env.WEBHOOK_HOST);
  const globalPortRaw = parseInt(getSetting('webhook_port') || process.env.WEBHOOK_PORT || globalCleaned.extractedPort || '8765', 10);
  const globalPort = (!isNaN(globalPortRaw) && globalPortRaw > 0 && globalPortRaw <= 65535) ? String(globalPortRaw) : '8765';
  const globalApiKey = (getSetting('webhook_api_key') || '').trim();

  const overrideRawHost = webhookOverride?.webhook_host || webhookOverride?.host || '';
  const overrideCleaned = cleanEndpointHost(overrideRawHost);
  const overridePortRaw = parseInt(webhookOverride?.webhook_port || webhookOverride?.port || overrideCleaned.extractedPort, 10);
  const hasValidOverrideHost = overrideCleaned.host.length > 0;

  let effectiveHost = globalCleaned.host || '127.0.0.1';
  let effectivePort = globalPort;
  let effectiveApiKey = globalApiKey;

  if (hasValidOverrideHost) {
    effectiveHost = overrideCleaned.host;
    if (!isNaN(overridePortRaw) && overridePortRaw > 0 && overridePortRaw <= 65535) {
      effectivePort = String(overridePortRaw);
    }
    const overrideKey = (webhookOverride?.webhook_api_key || webhookOverride?.api_key || '').trim();
    if (overrideKey) effectiveApiKey = overrideKey;
  }

  return {
    host: effectiveHost,
    port: effectivePort,
    apiKey: effectiveApiKey,
    baseUrl: `http://${effectiveHost}:${effectivePort}`
  };
}

export function getBaseUrl(taskId = null) {
  if (taskId) {
    try {
      const route = getGlabsTaskRouteSync(taskId);
      if (route && route.host) {
        const resolved = resolveWebhookEndpoint({ webhook_host: route.host, webhook_port: route.port, webhook_api_key: route.api_key });
        return resolved.baseUrl;
      }
    } catch (_) {}
  }
  return resolveWebhookEndpoint().baseUrl;
}

export function getApiKey(taskId = null) {
  if (taskId) {
    try {
      const route = getGlabsTaskRouteSync(taskId);
      if (route && route.api_key) return route.api_key;
    } catch (_) {}
  }
  return resolveWebhookEndpoint().apiKey;
}

export function getHeaders(taskId = null) {
  return {
    'Content-Type': 'application/json',
    'X-API-Key': getApiKey(taskId),
  };
}

/**
 * Calculate delay range based on mediaType (image vs video)
 */
export function resolveWebhookDelayRange(mediaType = 'image') {
  const isVideo = mediaType === 'video';
  const minKey = isVideo ? 'webhook_video_delay_min' : 'webhook_image_delay_min';
  const maxKey = isVideo ? 'webhook_video_delay_max' : 'webhook_image_delay_max';

  const defaultMin = isVideo ? 10 : 3;
  const defaultMax = isVideo ? 20 : 7;

  const minSetting = getSetting(minKey) ?? getSetting('webhook_delay_min');
  const maxSetting = getSetting(maxKey) ?? getSetting('webhook_delay_max');

  const min = minSetting !== null && minSetting !== undefined ? parseInt(minSetting, 10) : defaultMin;
  const max = maxSetting !== null && maxSetting !== undefined ? parseInt(maxSetting, 10) : defaultMax;

  return {
    min: isNaN(min) || min < 0 ? defaultMin : min,
    max: isNaN(max) || max < min ? defaultMax : max
  };
}

/**
 * Apply random safety delay before sending requests to G-Labs to prevent Google Flow rate limits.
 */
export async function applyRandomDelay(mediaType = 'image') {
  const delayEnabled = getSetting('webhook_delay_enabled') !== null
    ? Number(getSetting('webhook_delay_enabled')) === 1
    : true; // Default to true if not set yet
  
  if (!delayEnabled) return 0;

  const { min, max } = resolveWebhookDelayRange(mediaType);
  if (max === 0) return 0;

  const seconds = Math.floor(Math.random() * (max - min + 1)) + min;
  if (seconds > 0) {
    console.info(`[Webhook Client] Safety delay active (${mediaType}). Waiting ${seconds}s before submitting request to G-Labs...`);
    await new Promise(resolve => setTimeout(resolve, seconds * 1000));
  }
  return seconds;
}

/**
 * Check webhook server health
 */
export async function webhookHealth(hostOverride, portOverride) {
  const endpoint = resolveWebhookEndpoint({ webhook_host: hostOverride, webhook_port: portOverride });
  const targetUrl = `${endpoint.baseUrl}/api/health`;
  const res = await fetch(targetUrl, { signal: AbortSignal.timeout(5000) });
  return res.json();
}

/**
 * Sanitize T2I prompt for Google Imagen/Flow compatibility.
 */
export function sanitizeImagePrompt(prompt) {
  if (!prompt) return prompt;
  let cleaned = prompt;

  // 0. Conflict Guard: Strip container terms
  cleaned = cleaned.replace(/,\s*(?:clean\s+)?cardboard\s+box\s+packaging/gi, '');
  cleaned = cleaned.replace(/,\s*(?:clean\s+)?cardboard\s+box/gi, '');

  // 1. Strip NEGATIVE PROMPT section
  cleaned = cleaned.replace(/\s*NEGATIVE PROMPT:.*$/i, '');

  // 2. Strip Midjourney syntax (aspect ratio & negative clauses up to layer tags or brackets)
  cleaned = cleaned.replace(/--ar\s+\d+:\d+/gi, '');
  cleaned = cleaned.replace(/--no\s+[^\[\(\n]+/gi, '');

  // 3. Strip LAYER tags
  cleaned = cleaned.replace(/\[LAYER\s+\d+:\s*[^\]]*\]/gi, '');

  // 4. Strip VERTICAL prefix
  cleaned = cleaned.replace(/\(VERTICAL\s+\d+:\d+\)/gi, '');

  // 5. Strip Constraint tags
  cleaned = cleaned.replace(/\(Constraint:\s*[^)]*\)/gi, '');

  // 6. Strip parenthesized label prefixes
  cleaned = cleaned.replace(/\((Anchor|Wardrobe|Product Truth|Environment|Lighting|Frozen Action|Micro-Expression|Texture|Shot on):\s*/gi, '(');

  // 7. Strip strictly directives cleanly without mangling adjacent positive clauses
  cleaned = cleaned.replace(/\(Geometric Truth:\s*strictly\s+no\s+[^)]*\)/gi, '');
  cleaned = cleaned.replace(/,?\s*strictly\s+no\s+[^).]+/gi, '');
  cleaned = cleaned.replace(/\bstrictly\b\s*/gi, '');

  // 7.1 Normalize accessory-negation phrasing that triggers Google Flow PUBLIC_ERROR_UNSAFE_GENERATION
  cleaned = cleaned.replace(
    /\bno\s+(?:rings?|bracelets?|watch(?:es)?)(?:\s*,\s*no\s+(?:rings?|bracelets?|watch(?:es)?|jewelry))+/gi,
    'zero rings/watch/bracelets'
  );

  // 8. Strip safety exclusion phrases
  cleaned = cleaned.replace(/,?\s*cropped from the elbow down to show only the forearms and hands/gi, '');
  cleaned = cleaned.replace(/,?\s*omitting the face,?\s*head,?\s*neck,?\s*chest,?\s*and shoulders/gi, '');
  cleaned = cleaned.replace(/,?\s*showcasing precise hand actions and movements/gi, '');

  // 9. Strip duplicate wardrobe description
  const gamisPattern = /wearing a modest loose-fitting gamis dress with long flowing sleeves covering the arms completely down to the wrists/gi;
  let gamisCount = 0;
  cleaned = cleaned.replace(gamisPattern, (match) => {
    gamisCount++;
    return gamisCount === 1 ? 'wearing a modest gamis dress with long sleeves' : '';
  });

  // 10. Clean up extra punctuation/whitespace
  cleaned = cleaned.replace(/\(\s*\)/g, '');
  cleaned = cleaned.replace(/,\s*,/g, ',');
  cleaned = cleaned.replace(/,\s*\)/g, ')');
  cleaned = cleaned.replace(/\(\s*,/g, '(');
  cleaned = cleaned.replace(/\s{2,}/g, ' ');
  cleaned = cleaned.trim();

  return cleaned;
}

export const GLABS_IMAGE_MODEL = 'nano_banana_2';
export const GLABS_PRODUCT_PHOTO_MODEL = 'nano_banana_2';
export const GLABS_VIDEO_MODEL = 'veo_31_lite';
export const GLABS_IMAGE_POLL_INTERVAL_MS = 4000;

export function normalizeGlabsImageModel(model) {
  const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (normalized === 'nano_banana') return 'nano_banana_2';
  const valid = ['nano_banana_pro', 'nano_banana_2', 'nano_banana_2_lite', 'nano_banana_3'];
  if (valid.includes(normalized)) {
    return normalized;
  }
  return GLABS_IMAGE_MODEL;
}

export function normalizeGlabsVideoModel(model) {
  const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (!normalized) return GLABS_VIDEO_MODEL;
  if (normalized === 'omni_flash') return 'omni_flash_12';
  if (normalized === 'veo_31_fast' || normalized === 'veo_31_quality') return 'veo_31_lite';
  if (normalized === 'veo_31_fast_relaxed') return 'veo_31_lite_relaxed';
  const valid = ['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12', 'omni_vids', 'meta_muse', 'dreamina'];
  if (valid.includes(normalized)) {
    return normalized;
  }
  return GLABS_VIDEO_MODEL;
}

/**
 * Submit image generation request
 */
export async function generateImage({ prompt, model, aspect_ratio, reference_images, expected_reference_sha256s, upscale, webhookOverride, skipDelay = false, fallbackOnReject = false }) {
  if (!skipDelay) {
    await applyRandomDelay('image');
  }
  const primaryModel = normalizeGlabsImageModel(model || getSetting('webhook_image_model') || GLABS_IMAGE_MODEL);
  const sanitizedPrompt = sanitizeImagePrompt(prompt);
  const referenceMetadata = inspectBase64ImageReferences(reference_images || []);
  const payloadReferenceSha256s = referenceMetadata.map(metadata => metadata.sha256);
  if (expected_reference_sha256s && JSON.stringify(payloadReferenceSha256s) !== JSON.stringify(expected_reference_sha256s)) {
    const error = new Error('SHA reference image berubah sebelum dikirim ke provider.');
    error.code = 'IMAGE_REFERENCE_SHA_MISMATCH';
    throw error;
  }
  if (referenceMetadata.length) {
    console.info('[Webhook Client] Safe image reference metadata:', {
      reference_count:referenceMetadata.length,
      reference_sha256s:payloadReferenceSha256s,
      reference_mime_types:referenceMetadata.map(metadata => metadata.mimeType),
      reference_byte_lengths:referenceMetadata.map(metadata => metadata.byteLength)
    });
  }

  const useQueue = process.env.ENABLE_REDIS_QUEUE === 'true' || getSetting('enable_redis_queue') === '1';
  if (useQueue) {
    try {
      const tenantId = getActiveTenantId();
      const job = await addGlabsJob('image', {
        prompt: sanitizedPrompt,
        model: primaryModel,
        aspect_ratio: aspect_ratio || '9:16',
        reference_images,
        upscale,
        webhookOverride
      }, tenantId);
      
      console.log(`[Webhook Client] Enqueued image generation job to BullMQ. Job ID: ${job.id}`);
      return {
        task_id: 'bullmq_' + job.id,
        status: 'pending',
        message: 'Image task queued in BullMQ',
        poll_url: `/api/status/bullmq_${job.id}`
      };
    } catch (err) {
      console.warn(`[Webhook Client] Failed to enqueue image job to BullMQ, falling back to direct HTTP: ${err.message}`);
    }
  }
  const body = {
    prompt: sanitizedPrompt,
    model: primaryModel,
    aspect_ratio: aspect_ratio || '9:16',
  };
  if (reference_images) body.reference_images = reference_images;
  if (upscale) body.upscale = Array.isArray(upscale) ? upscale : [upscale];

  // Resolve webhook endpoint coordinates
  const endpoint = resolveWebhookEndpoint(webhookOverride);
  const submitBaseUrl = endpoint.baseUrl;
  const submitHeaders = {
    'Content-Type': 'application/json',
    'X-API-Key': endpoint.apiKey,
  };

  let resData;
  try {
    const res = await fetch(`${submitBaseUrl}/api/image/generate`, {
      method: 'POST',
      headers: submitHeaders,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const errorMsg = err.error || err.message || `HTTP ${res.status}`;
      
      // Check for retired model, quota, or policy rejection fallback
      const canFallbackToNb2 = primaryModel === 'nano_banana_pro' || primaryModel === 'nano_banana_3';
      const shouldFallback = canFallbackToNb2 && (
        isGlabsRetiredModelError(errorMsg) ||
        isQuotaError(errorMsg) ||
        (fallbackOnReject && isGlabsPolicyOrRejectedError(errorMsg))
      );
      if (shouldFallback) {
        console.warn(`[Webhook Client] Submission of ${primaryModel} failed: ${errorMsg}. Fallback to nano_banana_2...`);
        const fallbackRes = await generateImage({ prompt, model: 'nano_banana_2', aspect_ratio, reference_images, expected_reference_sha256s, upscale, webhookOverride, skipDelay, fallbackOnReject: false });
        return {
          ...fallbackRes,
          requested_model: primaryModel,
          effective_model: fallbackRes?.effective_model || 'nano_banana_2',
          fallback_from: primaryModel,
          fallback_reason: errorMsg
        };
      }
      throw new Error(errorMsg);
    }
    resData = await res.json();
  } catch (error) {
    const canFallbackToNb2 = primaryModel === 'nano_banana_pro' || primaryModel === 'nano_banana_3';
    const shouldFallback = canFallbackToNb2 && (
      isGlabsRetiredModelError(error.message) ||
      isQuotaError(error.message) ||
      (fallbackOnReject && isGlabsPolicyOrRejectedError(error.message))
    );
    if (shouldFallback) {
      console.warn(`[Webhook Client] Submission of ${primaryModel} failed: ${error.message}. Fallback to nano_banana_2...`);
      const fallbackRes = await generateImage({ prompt, model: 'nano_banana_2', aspect_ratio, reference_images, expected_reference_sha256s, upscale, webhookOverride, skipDelay, fallbackOnReject: false });
      return {
        ...fallbackRes,
        requested_model: primaryModel,
        effective_model: fallbackRes?.effective_model || 'nano_banana_2',
        fallback_from: primaryModel,
        fallback_reason: error.message
      };
    }
    throw error;
  }

  // Persist the G-Labs task route destination for transparent status querying
  if (resData?.task_id) {
    taskParamsMap.set(resData.task_id, { prompt, model: primaryModel, aspect_ratio, reference_images, expected_reference_sha256s, upscale, webhookOverride });
    if (!resData.requested_model) resData.requested_model = primaryModel;
    if (!resData.effective_model) resData.effective_model = primaryModel;
    try {
      const { saveGlabsTaskRoute } = await import('./db.js');
      saveGlabsTaskRoute(resData.task_id, endpoint.host, endpoint.port, endpoint.apiKey);
    } catch (e) {
      console.error('[Webhook Client] Failed to persist task routing:', e.message);
    }
  }
  return resData;
}

/**
 * Submit product photo generation request to OpenAI GPT Image 2 endpoint in G-Labs.
 * Direct HTTP only (no BullMQ, no sanitizeImagePrompt, no Nano Banana fallback).
 */
export async function generateProductPhotoWithOpenAI({ referenceImage, prompt }) {
  if (!referenceImage) throw new Error('Foto referensi produk wajib tersedia');
  await applyRandomDelay('image');
  const endpoint = resolveWebhookEndpoint();
  const body = {
    prompt,
    aspect_ratio: '1:1',
    quality: 'high',
    prompt_mode: 'direct',
    reasoning: 'none',
    web_search: false,
    reference_images: [referenceImage]
  };

  const res = await fetch(`${endpoint.baseUrl}/api/openai/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': endpoint.apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    const errorMsg = errBody?.error_detail || errBody?.error || errBody?.message || `HTTP ${res.status}`;
    throw new Error(errorMsg);
  }

  const resData = await res.json();
  if (resData?.task_id) {
    try {
      const { saveGlabsTaskRoute } = await import('./db.js');
      saveGlabsTaskRoute(resData.task_id, endpoint.host, endpoint.port, endpoint.apiKey);
    } catch (e) {
      console.error('[Webhook Client] Failed to persist OpenAI task routing:', e.message);
    }
  }
  return resData;
}

/**
 * Submit video generation request
 */
export async function generateVideo({ prompt, model, aspect_ratio, mode, resolution, video_length, duration, reference_images, webhookOverride, noSoundOverride }) {
  await applyRandomDelay('video');
  const finalPrompt = sanitizeI2vPrompt(prompt);

  let sanitizedRefImages = undefined;
  if (Array.isArray(reference_images) && reference_images.length > 0) {
    sanitizedRefImages = [];
    for (const ref of reference_images) {
      if (!ref || typeof ref !== 'string') continue;
      if (ref.startsWith('data:image/')) {
        sanitizedRefImages.push(ref);
      } else if (ref.startsWith('http://') || ref.startsWith('https://')) {
        try {
          const res = await fetch(ref);
          if (res.ok) {
            const buf = Buffer.from(await res.arrayBuffer());
            let mime = 'image/png';
            if (ref.endsWith('.jpg') || ref.endsWith('.jpeg')) mime = 'image/jpeg';
            else if (ref.endsWith('.webp')) mime = 'image/webp';
            sanitizedRefImages.push(`data:${mime};base64,${buf.toString('base64')}`);
          }
        } catch (e) {
          console.warn('[generateVideo] Failed to fetch HTTP reference image:', e.message);
        }
      } else {
        try {
          const fs = await import('fs');
          const path = await import('path');
          const absPath = (!path.isAbsolute(ref) || !fs.existsSync(ref))
            ? path.join(process.cwd(), 'public', ref.startsWith('/') ? ref.slice(1) : ref)
            : ref;

          if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
            const buf = fs.readFileSync(absPath);
            let mime = 'image/png';
            if (absPath.endsWith('.jpg') || absPath.endsWith('.jpeg')) mime = 'image/jpeg';
            else if (absPath.endsWith('.webp')) mime = 'image/webp';
            sanitizedRefImages.push(`data:${mime};base64,${buf.toString('base64')}`);
          } else {
            sanitizedRefImages.push(`data:image/png;base64,${ref}`);
          }
        } catch (e) {
          sanitizedRefImages.push(`data:image/png;base64,${ref}`);
        }
      }
    }
  }

  let videoMode = mode || (sanitizedRefImages && sanitizedRefImages.length > 0 ? 'start_image' : 'text_to_video');
  if (sanitizedRefImages && sanitizedRefImages.length > 0 && (videoMode === 'image_to_video' || videoMode === 't2v')) {
    videoMode = 'start_image';
  }

  const rawLength = Number(video_length || duration);
  const finalVideoLength = (!isNaN(rawLength) && rawLength > 0) ? rawLength : null;

  const silentPrompt = noSoundOverride ? finalPrompt : `silent video, mute, no sound: ${finalPrompt}`;
  const resolvedVideoModel = normalizeGlabsVideoModel(model || getSetting('webhook_video_model') || GLABS_VIDEO_MODEL);
  const body = {
    prompt: silentPrompt,
    model: resolvedVideoModel,
    aspect_ratio: aspect_ratio || '9:16',
    mode: videoMode,
  };
  if (finalVideoLength) {
    body.video_length = finalVideoLength;
    body.duration = finalVideoLength;
  }
  if (resolution) body.resolution = Array.isArray(resolution) ? resolution : [resolution];
  if (sanitizedRefImages && sanitizedRefImages.length > 0) body.reference_images = sanitizedRefImages;

  const useQueue = process.env.ENABLE_REDIS_QUEUE === 'true' || getSetting('enable_redis_queue') === '1';
  if (useQueue) {
    try {
      const tenantId = getActiveTenantId();
      const job = await addGlabsJob('video', {
        prompt: silentPrompt,
        model: resolvedVideoModel,
        aspect_ratio: aspect_ratio || '9:16',
        mode: videoMode,
        video_length: finalVideoLength || undefined,
        duration: finalVideoLength || undefined,
        resolution: resolution || undefined,
        reference_images: sanitizedRefImages || undefined,
        webhookOverride
      }, tenantId);
      
      console.log(`[Webhook Client] Enqueued video generation job to BullMQ. Job ID: ${job.id}`);
      return {
        task_id: 'bullmq_' + job.id,
        status: 'pending',
        message: 'Video task queued in BullMQ',
        poll_url: `/api/status/bullmq_${job.id}`
      };
    } catch (err) {
      console.warn(`[Webhook Client] Failed to enqueue video job to BullMQ, falling back to direct HTTP: ${err.message}`);
    }
  }

  // Resolve webhook endpoint coordinates
  const endpoint = resolveWebhookEndpoint(webhookOverride);
  const submitBaseUrl = endpoint.baseUrl;
  const submitHeaders = {
    'Content-Type': 'application/json',
    'X-API-Key': endpoint.apiKey,
  };

  const res = await fetch(`${submitBaseUrl}/api/video/generate`, {
    method: 'POST',
    headers: submitHeaders,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  
  const resData = await res.json();
  if (resData?.task_id) {
    try {
      const { saveGlabsTaskRoute } = await import('./db.js');
      saveGlabsTaskRoute(resData.task_id, endpoint.host, endpoint.port, endpoint.apiKey);
    } catch (e) {
      console.error('[Webhook Client] Failed to persist task routing:', e.message);
    }
  }
  return resData;
}

/**
 * Check task status
 */
export async function getTaskStatus(taskId) {
  if (process.env.NODE_ENV === 'test') {
    return { status: 'succeeded' };
  }

  if (taskId && taskId.startsWith('bullmq_')) {
    const jobId = taskId.replace('bullmq_', '');
    return await getBullMqJobStatus(jobId);
  }

  // Check if this task is redirected to a fallback task
  if (taskMapRedirects.has(taskId)) {
    const realTaskId = taskMapRedirects.get(taskId);
    console.log(`[Webhook Client] Redirecting getTaskStatus for ${taskId} to fallback task ${realTaskId}`);
    const realStatus = await getTaskStatus(realTaskId);
    const fbInfo = taskFallbackInfoMap.get(taskId);
    if (realStatus) {
      realStatus.task_id = taskId;
      if (fbInfo) {
        realStatus.requested_model = fbInfo.requested_model;
        realStatus.effective_model = fbInfo.effective_model;
        realStatus.fallback_from = fbInfo.fallback_from;
        realStatus.fallback_task_id = fbInfo.fallback_task_id;
        realStatus.fallback_reason = fbInfo.fallback_reason;
      }
    }
    return realStatus;
  }

  const res = await fetch(`${getBaseUrl(taskId)}/api/status/${taskId}`, {
    headers: getHeaders(taskId),
  });
  const data = await res.json();

  if (res.status === 404 || (!data?.status && typeof data?.error === 'string' && /not found/i.test(data.error))) {
    return {
      ...data,
      task_id: taskId,
      status: 'failed',
      error_code: 'TASK_NOT_FOUND',
      error: data?.error || `Task ${taskId} not found on G-Labs worker (HTTP 404)`
    };
  }

  // If task status is failed, check for daily quota or retired model fallback
  if (data?.status === 'failed') {
    const errorMsg = data.error || data.error_detail || data.message || '';
    if (isQuotaError(errorMsg) || isGlabsRetiredModelError(errorMsg)) {
      const params = taskParamsMap.get(taskId);
      if (params && (params.model === 'nano_banana_pro' || params.model === 'nano_banana_3')) {
        console.warn(`[Webhook Client] Task ${taskId} (${params.model}) failed: ${errorMsg}. Retrying with fallback model nano_banana_2...`);
        taskParamsMap.delete(taskId);

        try {
          const retryResult = await generateImage({
            prompt: params.prompt,
            model: 'nano_banana_2',
            aspect_ratio: params.aspect_ratio,
            reference_images: params.reference_images,
            expected_reference_sha256s: params.expected_reference_sha256s,
            upscale: params.upscale,
            webhookOverride: params.webhookOverride
          });

          if (retryResult?.task_id) {
            const newTaskId = retryResult.task_id;
            console.info(`[Webhook Client] Fallback task ${newTaskId} submitted for failed task ${taskId}.`);
            const fbInfo = {
              requested_model: params.model,
              effective_model: retryResult.effective_model || 'nano_banana_2',
              fallback_from: params.model,
              fallback_task_id: newTaskId,
              fallback_reason: errorMsg
            };
            taskMapRedirects.set(taskId, newTaskId);
            taskFallbackInfoMap.set(taskId, fbInfo);

            return {
              task_id: taskId,
              status: 'pending',
              message: 'Retrying with fallback model nano_banana_2',
              ...fbInfo
            };
          }
        } catch (retryErr) {
          console.error(`[Webhook Client] Failed to submit fallback task for ${taskId}:`, retryErr.message);
        }
      }
    }
  }

  const trackedParams = taskParamsMap.get(taskId);
  if (trackedParams && data && typeof data === 'object' && !data.effective_model) {
    data.requested_model = trackedParams.model;
    data.effective_model = trackedParams.model;
  }

  return data;
}

/**
 * Get task result with file URLs
 */
export async function getTaskResult(taskId) {
  if (process.env.NODE_ENV === 'test') {
    return { results: ['templates/placeholder_16_9.mp4'] };
  }

  if (taskId && taskId.startsWith('bullmq_')) {
    const jobId = taskId.replace('bullmq_', '');
    return await getBullMqJobStatus(jobId);
  }
  const res = await fetch(`${getBaseUrl(taskId)}/api/result/${taskId}`, {
    headers: getHeaders(taskId),
  });
  return res.json();
}

/**
 * Get file download URL (no auth needed)
 */
export function getFileUrl(filename, taskId = null) {
  let host = '';
  let port = '';
  if (taskId) {
    try {
      const route = getGlabsTaskRouteSync(taskId);
      if (route) {
        host = route.host;
        port = route.port;
      }
    } catch (_) {}
  }
  if (!host && filename) {
    try {
      const { getGlabsTaskRouteByFilenameSync } = require('./db');
      const route = getGlabsTaskRouteByFilenameSync(filename);
      if (route) {
        host = route.host;
        port = route.port;
      }
    } catch (_) {}
  }

  if (host) {
    const endpoint = resolveWebhookEndpoint({ webhook_host: host, webhook_port: port });
    return `${endpoint.baseUrl}/api/files/${filename}`;
  }
  return `${getBaseUrl()}/api/files/${filename}`;
}

/**
 * List all tasks
 */
export async function listTasks() {
  const res = await fetch(`${getBaseUrl()}/api/tasks`, {
    headers: getHeaders(),
  });
  return res.json();
}
