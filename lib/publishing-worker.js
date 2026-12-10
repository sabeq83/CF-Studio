/**
 * Publishing Scheduler Worker Module
 * Background worker responsible for claiming due jobs, executing Meta publishing requests,
 * handling transient retries, verifying ambiguous outcomes, and syncing status summaries to Content Flow.
 */

import {
  claimDuePublishingJob,
  appendPublishingAttempt,
  markPublishingResult,
  recoverStalePublishingJobs,
  getPublishingControl,
  getPublishingAccountById,
  recordReplizProviderState,
  recordPublishingAccountHealth
} from './publishing-repository.js';
import {
  classifyProviderFailure,
  classifyReplizFailure,
  calculateRetryDelay,
  sanitizeErrorMessage
} from './publishing-contract.js';
import {
  createFacebookDraft,
  publishFacebookLive,
  resolvePageAccessToken,
  startFacebookReelUpload,
  transferFacebookReel,
  getFacebookVideoStatus,
  finishFacebookReel,
  fetchFacebookReelDetails,
  createInstagramContainer,
  getInstagramContainerStatus,
  publishInstagramContainer
} from './meta-publisher.js';
import { decryptSecret } from './encrypted-secret.js';
import { isPublishingWorkerEnabled } from './node-config.js';
import { pgQuery } from './db-pg.js';
import crypto from 'crypto';
import { tenantContext } from './tenant-context.js';
import { getSetting, cachesLoaded } from './db.js';
import {
  createReplizSchedule,
  getReplizSchedule,
  retryReplizSchedule,
  extractReplizScheduleState,
  listReplizAccounts,
  getReplizContent,
  normalizeInstagramPermalink,
  ReplizApiError
} from './repliz-client.js';

import { uploadUrlToPublicDrive, verifyAnonymousDriveDownload, normalizeGoogleDriveDirectUrl } from './drive-uploader.js';
import { stageMediaForRepliz, isNextcloudMediaUrl } from './publishing-drive-staging.js';

import {
  startPublishingMediaCleanupWorker,
  stopPublishingMediaCleanupWorker
} from './publishing-media-cleanup-worker.js';
import {
  enqueueBrandErrorNotification,
  maybeEmitPublishedDigest,
  maybeEmitReplizReadyDigest
} from './brand-notification-service.js';


/**
 * Maps MAKNA media_type to Repliz schedule type, per platform.
 * Repliz docs: Reels → Facebook only. TikTok/YouTube/LinkedIn → video only.
 */
export function getReplizPostType(platform, mediaType) {
  if (mediaType === 'text_only') return 'text';
  if (mediaType === 'carousel') return 'album';
  if (mediaType === 'image') return 'image';
  // Video content: platform-specific mapping
  // NOTE: Instagram 'reel' type causes Repliz to use Instagram native scheduling yang
  // mengembalikan { type: 'schedule' } postId — tidak bisa di-resolve. Gunakan 'video' seperti TikTok.
  if (['tiktok', 'youtube', 'linkedin', 'threads', 'instagram'].includes(platform)) return 'video';
  if (platform === 'facebook') return mediaType === 'reels' ? 'reel' : 'video';
  return 'video';
}

function parseJsonArraySafe(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObjectSafe(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Fail-closed Google Drive staging for Repliz publishing:
 * 1. If media is already a Google Drive direct download URL, verifies anonymous probe.
 * 2. If media is from Nextcloud or other storage, uploads to Google Drive with idempotency metadata.
 * 3. Verifies anonymous download probe before returning.
 * 4. NEVER falls back to raw Nextcloud URL on failure.
 */
async function stagePublishingMediaFailClosed(job, { correlationId, attemptNumber, persistSnapshot = true } = {}) {
  let mediaUrl = job.media_url_snapshot;
  if (!mediaUrl) return mediaUrl;

  mediaUrl = normalizeGoogleDriveDirectUrl(mediaUrl);

  // If already a Google Drive direct download URL, verify anonymous probe
  if (mediaUrl.includes('drive.usercontent.google.com') || mediaUrl.includes('drive.google.com/uc?export=download') || mediaUrl.includes('drive.google.com/file/d/')) {
    try {
      await verifyAnonymousDriveDownload(mediaUrl);
      console.log(`[Publishing Worker] Existing Drive URL verified via anonymous probe for job ${job.id}: ${mediaUrl}`);
      return mediaUrl;
    } catch (probeErr) {
      console.warn(`[Publishing Worker] Existing Drive URL failed anonymous probe (${probeErr.message}), re-staging...`);
    }
  }


  console.log(`[Publishing Worker] Staging media for job ${job.id} to Google Drive...`);
  if (correlationId && attemptNumber) {
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'media_staging',
      outcome: 'processing',
      sanitizedMessage: 'Mengunggah media ke Google Drive staging...'
    });
  }

  const staged = await stageMediaForRepliz(job);

  if (persistSnapshot) {
    await markPublishingResult(job.tenant_id, job.id, {
      media_url_snapshot: staged.directDownloadUrl,
      provider_stage: 'media_staged'
    });
  }

  if (correlationId && attemptNumber) {
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'media_staging',
      outcome: 'success',
      sanitizedMessage: 'Media berhasil diunggah ke Google Drive dan lolos anonymous probe.'
    });
  }

  return staged.directDownloadUrl;
}

/**
 * Idempotent fail-closed staging for all 2-5 slide URLs in a carousel publishing job.
 * Persists staged URL mapping in provider_state_json so retries never re-upload already staged slides.
 */
export async function stageCarouselMediaFailClosed(
  job,
  {
    correlationId,
    attemptNumber,
    stageSingleFn = null,
    persistStateFn = null
  } = {}
) {
  const sourceUrls = parseJsonArraySafe(job.media_urls_json)
    .map(u => String(u || '').trim())
    .filter(Boolean);

  if (sourceUrls.length < 2 || sourceUrls.length > 5) {
    throw new Error(`Carousel job ${job.id} membutuhkan 2-5 slide media_urls_json (ditemukan: ${sourceUrls.length}).`);
  }

  const currentProviderState = parseJsonObjectSafe(job.provider_state_json);
  const existingMap = parseJsonObjectSafe(currentProviderState.staged_carousel_media_urls);
  const stagedMap = { ...existingMap };
  const stagedUrls = [];

  for (let idx = 0; idx < sourceUrls.length; idx++) {
    const rawUrl = sourceUrls[idx];
    if (stagedMap[rawUrl]) {
      stagedUrls.push(normalizeGoogleDriveDirectUrl(stagedMap[rawUrl]));
      continue;
    }

    const slideJob = {
      ...job,
      id: `${job.id}_slide_${idx + 1}`,
      media_type: 'image',
      media_url_snapshot: rawUrl
    };

    const stagedUrl = stageSingleFn
      ? await stageSingleFn(slideJob, { correlationId, attemptNumber, slideIndex: idx })
      : await stagePublishingMediaFailClosed(slideJob, {
          correlationId: null,
          attemptNumber: null,
          persistSnapshot: false
        });

    const normalizedStaged = normalizeGoogleDriveDirectUrl(stagedUrl);
    stagedMap[rawUrl] = normalizedStaged;
    stagedUrls.push(normalizedStaged);

    const updatedProviderState = {
      ...currentProviderState,
      staged_carousel_media_urls: { ...stagedMap }
    };

    if (persistStateFn) {
      await persistStateFn(updatedProviderState, stagedUrls[0]);
    } else {
      await markPublishingResult(job.tenant_id, job.id, {
        media_url_snapshot: stagedUrls[0],
        provider_stage: `media_staged_${idx + 1}_of_${sourceUrls.length}`,
        providerState: updatedProviderState
      });
    }
  }

  return stagedUrls;
}



/**
 * Konstruksi permalink post dari postId + info platform yang dikembalikan Repliz.
 * Repliz TIDAK mengembalikan permalink — MAKNA mengkonstruksinya sendiri.
 */
function buildPlatformPermalink(platform, postId, username, pageId, mediaType = '') {
  if (!postId) return null;
  switch (platform) {
    case 'tiktok':    return `https://www.tiktok.com/@${username}/video/${postId}`;
    case 'instagram': return mediaType === 'carousel'
      ? `https://www.instagram.com/p/${postId}/`
      : `https://www.instagram.com/reel/${postId}/`;
    case 'facebook':  return `https://www.facebook.com/${pageId || username}/posts/${postId}`;
    case 'youtube':   return `https://www.youtube.com/watch?v=${postId}`;
    case 'threads':   return `https://www.threads.net/@${username}/post/${postId}`;
    case 'linkedin':  return `https://www.linkedin.com/feed/update/${postId}`;
    default:          return null;
  }
}

/**
 * Instagram: postId dari Repliz adalah ID media angka (Graph API) yang TIDAK bisa dibuka sebagai link.
 * Link resmi (shortcode) diambil dari Repliz Get One Content. Gagal/tidak valid -> null (pakai link lama).
 */
async function resolveInstagramPermalink(credentials, postId, replizAccountId) {
  if (!postId || !replizAccountId) return null;
  try {
    const content = await getReplizContent(credentials, postId, replizAccountId);
    return normalizeInstagramPermalink(content?.url);
  } catch (err) {
    console.warn(`[Publishing Worker] Gagal mengambil link Instagram dari Repliz (postId=${postId}): ${err.message}`);
    return null;
  }
}

let workerIntervalHandle = null;
let isProcessingTick = false;
let lastTickAt = null;
let lastTickStats = { processed: 0, errors: 0 };

const WORKER_ID = `pub_worker_${process.pid}_${crypto.randomBytes(3).toString('hex')}`;
const DEFAULT_INTERVAL_MS = parseInt(process.env.PUBLISHING_WORKER_INTERVAL_MS || '15000', 10);
const MAX_BATCH_PER_TICK = parseInt(process.env.PUBLISHING_WORKER_MAX_BATCH || '3', 10);
const MEDIA_POLL_DELAY_MS = parseInt(process.env.PUBLISHING_MEDIA_POLL_DELAY_MS || '30000', 10);

/**
 * Sinkronisasi ringkasan hasil publikasi ke Content Flow items.
 */
async function syncContentFlowSummary(job, outcome, permalink = null) {
  try {
    const { tenant_id, content_id, platform } = job;
    const nowIso = new Date().toISOString();

    // Peta kolom DB per platform — generik untuk semua platform
    const platformColumnMap = {
      facebook:  { status: 'facebook_status',  date: 'facebook_publish_date',  permalink: 'permalink_facebook' },
      instagram: { status: 'instagram_status', date: 'instagram_publish_date', permalink: 'permalink_instagram' },
      tiktok:    { status: 'tiktok_status',    date: 'tiktok_publish_date',    permalink: 'permalink_tiktok' },
      youtube:   { status: 'youtube_status',   date: 'youtube_publish_date',   permalink: 'permalink_youtube' },
      threads:   { status: 'threads_status',   date: 'threads_publish_date',   permalink: 'permalink_threads' },
      linkedin:  { status: 'linkedin_status',  date: 'linkedin_publish_date',  permalink: 'permalink_linkedin' }
    };

    const cols = platformColumnMap[platform];
    if (!cols) {
      console.warn(`[Publishing Worker] syncContentFlowSummary: platform '${platform}' tidak dikenal, skip.`);
      return;
    }

    // Hanya 3 status yang dikenal di ContentFlow
    const statusMap = {
      published:    'Published',
      processing:   'Scheduled',
      verifying:    'Scheduled',
      draft_created: 'Scheduled',
      needs_review:  'Not Published',
      failed:       'Not Published',
      cancelled:    'Not Published'
    };
    const statusText = statusMap[outcome] || 'Not Published';

    await pgQuery(`
      UPDATE content_flow_items
      SET
        ${cols.status} = $1,
        ${cols.date} = CASE WHEN $1 = 'Published' THEN $2 ELSE ${cols.date} END,
        ${cols.permalink} = COALESCE($3, ${cols.permalink}),
        updated_at = CURRENT_TIMESTAMP
      WHERE (video_id = $4 OR id = $4) AND tenant_id = $5
    `, [statusText, nowIso, permalink, content_id, tenant_id]);
  } catch (err) {
    console.warn('[Publishing Worker] Gagal menyinkronkan ringkasan ke Content Flow:', err.message);
  }
}

function facebookStatusHasError(status) {
  return status.videoStatus === 'error' ||
    status.videoStatus === 'expired' ||
    status.videoStatus === 'upload_failed' ||
    status.uploadingStatus === 'error' ||
    status.processingStatus === 'error' ||
    status.publishingStatus === 'error';
}

export async function processFacebookReelJob(job, plainToken, context = {}) {
  const correlationId = context.correlationId || `corr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const attemptNumber = context.attemptNumber || job.attempt_count || 1;
  const pageToken = await resolvePageAccessToken(job.facebook_page_id, plainToken);
  let videoId = job.external_container_id || job.external_post_id || null;
  let providerState = job.provider_state_json || {};

  if (!videoId) {
    const started = await startFacebookReelUpload({
      facebookPageId: job.facebook_page_id,
      token: pageToken
    });
    videoId = started.videoId;
    providerState = { uploadUrl: started.uploadUrl, transferred: false, finished: false };
    await markPublishingResult(job.tenant_id, job.id, {
      status: 'uploading_media',
      externalContainerId: videoId,
      externalPostId: videoId,
      externalObjectType: 'REEL',
      providerStage: 'uploading_media',
      providerState,
      nextAttemptAt: new Date().toISOString()
    });
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'reel_initialize',
      outcome: 'success',
      externalContainerId: videoId,
      externalPostId: videoId
    });
  }

  if (!providerState.transferred) {
    if (!providerState.uploadUrl) throw new Error('State upload URL Facebook Reel tidak tersedia.');
    await transferFacebookReel({
      uploadUrl: providerState.uploadUrl,
      token: pageToken,
      mediaUrl: job.media_url_snapshot
    });
    providerState = { ...providerState, transferred: true };
    await markPublishingResult(job.tenant_id, job.id, {
      status: 'waiting_media',
      externalContainerId: videoId,
      externalPostId: videoId,
      externalMediaStatus: 'processing',
      externalObjectType: 'REEL',
      providerStage: 'waiting_media',
      providerState,
      nextAttemptAt: new Date(Date.now() + MEDIA_POLL_DELAY_MS).toISOString()
    });
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'reel_upload',
      outcome: 'success',
      externalContainerId: videoId,
      externalPostId: videoId
    });
    await syncContentFlowSummary(job, 'processing');
    return;
  }

  if (!providerState.finished) {
    if (providerState.finishAttempted) {
      const ambiguousDetails = await fetchFacebookReelDetails({ videoId, token: pageToken });
      const expectedPublished = job.publish_mode === 'draft'
        ? ambiguousDetails.publishStatus === 'draft'
        : ambiguousDetails.isPublished;
      if (!expectedPublished) {
        await markPublishingResult(job.tenant_id, job.id, {
          status: 'verifying',
          externalContainerId: videoId,
          externalPostId: ambiguousDetails.postId,
          externalPermalink: ambiguousDetails.permalink,
          externalMediaStatus: ambiguousDetails.videoStatus,
          externalObjectType: 'REEL',
          providerStage: 'verifying',
          providerState,
          nextAttemptAt: new Date(Date.now() + MEDIA_POLL_DELAY_MS).toISOString()
        });
        return;
      }
      providerState = { ...providerState, finished: true };
    }

    if (providerState.finished) {
      // Lanjut ke verifikasi terminal di bawah tanpa mengulang finish.
    } else {
    const mediaStatus = await getFacebookVideoStatus({ videoId, token: pageToken });
    if (facebookStatusHasError(mediaStatus)) {
      throw new Error(mediaStatus.error || `Facebook Reel media status '${mediaStatus.videoStatus}'.`);
    }
    if (mediaStatus.videoStatus !== 'ready') {
      await markPublishingResult(job.tenant_id, job.id, {
        status: 'waiting_media',
        externalContainerId: videoId,
        externalPostId: videoId,
        externalMediaStatus: mediaStatus.videoStatus,
        externalObjectType: 'REEL',
        providerStage: 'waiting_media',
        providerState,
        nextAttemptAt: new Date(Date.now() + MEDIA_POLL_DELAY_MS).toISOString()
      });
      return;
    }

    providerState = { ...providerState, finishAttempted: true };
    await markPublishingResult(job.tenant_id, job.id, {
      status: 'publishing',
      externalContainerId: videoId,
      externalPostId: videoId,
      externalMediaStatus: 'ready',
      externalObjectType: 'REEL',
      providerStage: 'publishing',
      providerState,
      nextAttemptAt: new Date(Date.now() + MEDIA_POLL_DELAY_MS).toISOString()
    });
    await finishFacebookReel({
      facebookPageId: job.facebook_page_id,
      videoId,
      token: pageToken,
      caption: job.caption_snapshot,
      publishMode: job.publish_mode
    });
    providerState = { ...providerState, finished: true };
    await markPublishingResult(job.tenant_id, job.id, {
      status: 'verifying',
      externalContainerId: videoId,
      externalPostId: videoId,
      externalMediaStatus: 'ready',
      externalObjectType: 'REEL',
      providerStage: 'verifying',
      providerState,
      nextAttemptAt: new Date(Date.now() + MEDIA_POLL_DELAY_MS).toISOString()
    });
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'reel_finish',
      outcome: 'success',
      externalContainerId: videoId,
      externalPostId: videoId
    });
    return;
    }
  }

  const details = await fetchFacebookReelDetails({ videoId, token: pageToken });
  const isDraft = job.publish_mode === 'draft';
  const verified = isDraft ? details.publishStatus === 'draft' : details.isPublished;
  if (!verified) {
    await markPublishingResult(job.tenant_id, job.id, {
      status: 'verifying',
      externalContainerId: videoId,
      externalPostId: details.postId,
      externalPermalink: details.permalink,
      externalMediaStatus: details.videoStatus,
      externalObjectType: details.objectType,
      providerStage: 'verifying',
      providerState,
      nextAttemptAt: new Date(Date.now() + MEDIA_POLL_DELAY_MS).toISOString()
    });
    return;
  }

  const terminalStatus = isDraft ? 'draft_created' : 'published';
  const verifiedAt = new Date().toISOString();
  await markPublishingResult(job.tenant_id, job.id, {
    status: terminalStatus,
    externalContainerId: videoId,
    externalPostId: details.postId,
    externalPermalink: details.permalink,
    externalMediaStatus: details.videoStatus,
    externalObjectType: details.objectType,
    providerStage: terminalStatus,
    providerState,
    verifiedAt,
    publishedAt: isDraft ? null : verifiedAt
  });
  await syncContentFlowSummary(job, terminalStatus, details.permalink);
  await maybeEmitPublishedDigest(job.tenant_id, job.content_id);
}

/**
 * Proses eksekusi satu publishing job yang telah diklaim atomik.
 */
export async function processPublishingJob(job) {
  const correlationId = `corr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const attemptNumber = job.attempt_count;
  const startedAt = new Date().toISOString();

  if (job.provider === 'repliz') {
    try {
      const url = await getSetting('repliz_api_url') || 'https://api.repliz.com';
      const accessKey = await getSetting('repliz_access_key');
      const secretKey = await getSetting('repliz_secret_key');
      if (!accessKey || !secretKey) {
        throw new Error('Kredensial Repliz belum dikonfigurasi di Settings.');
      }
      const credentials = { apiUrl: url, accessKey, secretKey };
      await processReplizJob(job, credentials, { correlationId, attemptNumber, startedAt });
      return;
    } catch (replizErr) {
      const sanitized = sanitizeErrorMessage(replizErr);
      await markPublishingResult(job.tenant_id, job.id, {
        status: 'needs_review',
        lastErrorCode: 'REPLIZ_CONFIG_ERROR',
        lastErrorMessage: sanitized
      });
      await appendPublishingAttempt({
        tenantId: job.tenant_id,
        jobId: job.id,
        attemptNumber,
        correlationId,
        stage: 'repliz_init',
        outcome: 'failed',
        sanitizedMessage: sanitized
      });
      await enqueueBrandErrorNotification(job, 'needs_review', sanitized);
      return;
    }
  }

  let plainToken = null;
  try {
    if (job.token_ciphertext) {
      plainToken = decryptSecret(job.token_ciphertext);
    }
  } catch (decErr) {
    console.error(`[Publishing Worker] Failed to decrypt token for job ${job.id}:`, decErr.message);
    await markPublishingResult(job.tenant_id, job.id, {
      status: 'needs_review',
      lastErrorCode: 'TOKEN_DECRYPT_FAILED',
      lastErrorMessage: 'Format enkripsi token akun tidak valid atau kunci enkripsi berubah.'
    });
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'token_decrypt',
      outcome: 'failed',
      sanitizedMessage: 'Gagal mendekripsi token akun Meta.'
    });
    await enqueueBrandErrorNotification(job, 'needs_review', 'Format enkripsi token akun tidak valid atau kunci enkripsi berubah.');
    return;
  }

  // 1. Eksekusi Facebook
  if (job.platform === 'facebook') {
    try {
      if (job.media_type === 'reels') {
        await processFacebookReelJob(job, plainToken, { correlationId, attemptNumber });
        return;
      }
      let result;
      if (job.publish_mode === 'draft') {
        result = await createFacebookDraft({
          facebookPageId: job.facebook_page_id,
          token: plainToken,
          caption: job.caption_snapshot,
          mediaUrl: job.media_url_snapshot,
          mediaType: job.media_type
        });
      } else {
        console.log(`[Publishing Worker] Executing Live Facebook publication for page ${job.facebook_page_id}...`);
        result = await publishFacebookLive({
          facebookPageId: job.facebook_page_id,
          token: plainToken,
          caption: job.caption_snapshot,
          mediaUrl: job.media_url_snapshot,
          mediaType: job.media_type
        });
      }

      await appendPublishingAttempt({
        tenantId: job.tenant_id,
        jobId: job.id,
        attemptNumber,
        correlationId,
        stage: 'publishing',
        outcome: 'success',
        httpStatus: 200,
        externalPostId: result.postId,
        startedAt,
        finishedAt: new Date().toISOString()
      });

      const terminalStatus = job.publish_mode === 'draft' ? 'draft_created' : 'published';
      await markPublishingResult(job.tenant_id, job.id, {
        status: terminalStatus,
        externalPostId: result.postId,
        externalPermalink: result.permalink,
        publishedAt: job.publish_mode === 'draft' ? null : new Date().toISOString(),
        verifiedAt: new Date().toISOString()
      });

      await syncContentFlowSummary(job, terminalStatus, result.permalink);
      await maybeEmitPublishedDigest(job.tenant_id, job.content_id);
      console.log(`[Publishing Worker] Job ${job.id} Facebook ${job.publish_mode} published successfully (#${result.postId})`);
    } catch (err) {
      const classified = classifyProviderFailure(err, err.httpStatus || 0, 'publishing');
      const sanitized = sanitizeErrorMessage(err);

      await appendPublishingAttempt({
        tenantId: job.tenant_id,
        jobId: job.id,
        attemptNumber,
        correlationId,
        stage: 'publishing',
        outcome: classified.targetStatus,
        httpStatus: err.httpStatus || 0,
        providerErrorCode: String(err.code || ''),
        sanitizedMessage: sanitized,
        startedAt,
        finishedAt: new Date().toISOString()
      });

      if (classified.targetStatus === 'retry_wait' && attemptNumber < (job.max_attempts || 8)) {
        const retryDelayMs = calculateRetryDelay(attemptNumber);
        const nextAttempt = new Date(Date.now() + retryDelayMs).toISOString();

        await markPublishingResult(job.tenant_id, job.id, {
          status: 'retry_wait',
          lastErrorCode: String(err.code || 'TRANSIENT_ERROR'),
          lastErrorMessage: sanitized,
          nextAttemptAt: nextAttempt
        });
        console.warn(`[Publishing Worker] Job ${job.id} transient error. Scheduled for retry at ${nextAttempt}`);
      } else {
        const finalStatus = classified.targetStatus === 'verifying' ? 'verifying' : (classified.targetStatus === 'needs_review' ? 'needs_review' : 'failed');
        await markPublishingResult(job.tenant_id, job.id, {
          status: finalStatus,
          lastErrorCode: String(err.code || 'PUBLISH_FAILED'),
          lastErrorMessage: sanitized
        });
        await syncContentFlowSummary(job, finalStatus);
        if (finalStatus !== 'verifying') {
          await enqueueBrandErrorNotification(job, finalStatus, sanitized);
        }
        console.error(`[Publishing Worker] Job ${job.id} failed permanently or entered ${finalStatus}:`, sanitized);
      }
    }
  }

  // 2. Eksekusi Instagram Container Workflow
  else if (job.platform === 'instagram') {
    try {
      // Step A: Create Container if not created yet
      let containerId = job.external_container_id;
      if (!containerId) {
        const containerRes = await createInstagramContainer({
          instagramUserId: job.instagram_user_id,
          token: plainToken,
          caption: job.caption_snapshot,
          mediaUrl: job.media_url_snapshot,
          mediaType: job.media_type
        });
        containerId = containerRes.containerId;

        await markPublishingResult(job.tenant_id, job.id, {
          status: 'creating_container',
          externalContainerId: containerId
        });

        await appendPublishingAttempt({
          tenantId: job.tenant_id,
          jobId: job.id,
          attemptNumber,
          correlationId,
          stage: 'create_container',
          outcome: 'success',
          externalContainerId: containerId,
          startedAt,
          finishedAt: new Date().toISOString()
        });
      }

      // Step B: Check Readiness Status
      const statusRes = await getInstagramContainerStatus(containerId, plainToken);
      if (statusRes.statusCode !== 'FINISHED') {
        if (statusRes.statusCode === 'ERROR' || statusRes.statusCode === 'EXPIRED') {
          throw new Error(`Instagram container status '${statusRes.statusCode}'. Media gagal diproses oleh Meta.`);
        }
        // Container masih diproses Meta (misal transcoding Reels), beri jeda 30 detik untuk polling berikutnya
        await markPublishingResult(job.tenant_id, job.id, {
          status: 'waiting_media',
          externalContainerId: containerId,
          nextAttemptAt: new Date(Date.now() + 30000).toISOString()
        });
        console.log(`[Publishing Worker] Instagram container ${containerId} still in progress (${statusRes.statusCode}). Retrying readiness in 30s.`);
        return;
      }

      // Step C: Publish Container
      const publishRes = await publishInstagramContainer(job.instagram_user_id, containerId, plainToken);

      await appendPublishingAttempt({
        tenantId: job.tenant_id,
        jobId: job.id,
        attemptNumber,
        correlationId,
        stage: 'publish_container',
        outcome: 'success',
        httpStatus: 200,
        externalContainerId: containerId,
        externalPostId: publishRes.postId,
        startedAt,
        finishedAt: new Date().toISOString()
      });

      await markPublishingResult(job.tenant_id, job.id, {
        status: 'published',
        externalContainerId: containerId,
        externalPostId: publishRes.postId,
        externalPermalink: publishRes.permalink,
        publishedAt: new Date().toISOString()
      });

      await syncContentFlowSummary(job, 'published', publishRes.permalink);
      await maybeEmitPublishedDigest(job.tenant_id, job.content_id);
      console.log(`[Publishing Worker] Job ${job.id} Instagram published successfully (#${publishRes.postId})`);
    } catch (err) {
      const classified = classifyProviderFailure(err, err.httpStatus || 0, 'publishing');
      const sanitized = sanitizeErrorMessage(err);

      await appendPublishingAttempt({
        tenantId: job.tenant_id,
        jobId: job.id,
        attemptNumber,
        correlationId,
        stage: 'publishing',
        outcome: classified.targetStatus,
        httpStatus: err.httpStatus || 0,
        providerErrorCode: String(err.code || ''),
        sanitizedMessage: sanitized,
        startedAt,
        finishedAt: new Date().toISOString()
      });

      if (classified.targetStatus === 'retry_wait' && attemptNumber < (job.max_attempts || 8)) {
        const retryDelayMs = calculateRetryDelay(attemptNumber);
        const nextAttempt = new Date(Date.now() + retryDelayMs).toISOString();

        await markPublishingResult(job.tenant_id, job.id, {
          status: 'retry_wait',
          lastErrorCode: String(err.code || 'TRANSIENT_ERROR'),
          lastErrorMessage: sanitized,
          nextAttemptAt: nextAttempt
        });
      } else {
        const finalStatus = classified.targetStatus === 'verifying' ? 'verifying' : (classified.targetStatus === 'needs_review' ? 'needs_review' : 'failed');
        await markPublishingResult(job.tenant_id, job.id, {
          status: finalStatus,
          lastErrorCode: String(err.code || 'PUBLISH_FAILED'),
          lastErrorMessage: sanitized
        });
        await syncContentFlowSummary(job, finalStatus);
        if (finalStatus !== 'verifying') {
          await enqueueBrandErrorNotification(job, finalStatus, sanitized);
        }
      }
    }
  }
}

/**
 * Memeriksa apakah kandidat judul merupakan slug/file ID internal (bukan judul presentasional).
 */
function isInternalFileSlug(val, contentId) {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  if (contentId && trimmed.toLowerCase() === contentId.toLowerCase()) return true;
  // Pola slug: mengandung underscore/garis bawah, diawali format ID internal, atau format ekstensi file
  if (/^(opc_|video_|clip_|solusithermalid_|ptgim_)/i.test(trimmed)) return true;
  if (/^[a-zA-Z0-9_\-\.]+\.(mp4|mov|avi|mkv)$/i.test(trimmed)) return true;
  // Slug tipikal (hanya alfanumerik dan underscore, tanpa spasi dan tanda baca alami)
  if (/^[a-zA-Z0-9_-]+$/.test(trimmed) && trimmed.includes('_')) return true;
  return false;
}

/**
 * Resolusi judul YouTube berorientasi High-CTR:
 * 1. Snapshot judul job (jika bukan slug)
 * 2. Join content_title dari Content Flow (jika bukan slug)
 * 3. Fallback langsung ke content_flow_items (social_media_package_json.title -> hook -> campaign_title)
 * 4. Sanitasi panjang max 100 karakter dan pembersihan tanda petik terbungkus
 */
async function resolveYoutubeTitleForJob(job) {
  if (job.platform !== 'youtube') return '';

  let candidate = job.title_snapshot || job.content_title || '';
  if (candidate) {
    candidate = String(candidate).trim().replace(/^["'\s]+|["'\s]+$/g, '');
  }

  // Periksa apakah candidate kosong, merupakan slug internal, atau berupa nama kampanye internal (e.g. [Keyword Editorial]... atau Brand - Product: ...)
  const isLikelyCampaignSlug = Boolean(
    candidate && (
      /^\[(?:keyword editorial|editorial|product|resep|recipe)[^\]]*\]/i.test(candidate) ||
      candidate.includes(' - Product: ')
    )
  );

  // Jika kosong, terdeteksi merupakan slug file internal, atau nama kampanye internal, coba query database langsung
  if (!candidate || isInternalFileSlug(candidate, job.content_id) || isLikelyCampaignSlug) {
    try {
      const cfRes = await pgQuery(`
        SELECT social_media_package_json, hook, campaign_title
        FROM content_flow_items
        WHERE (video_id = $1 OR id::text = $1) AND tenant_id = $2
        LIMIT 1
      `, [job.content_id, job.tenant_id]);

      if (cfRes.rowCount > 0) {
        const row = cfRes.rows[0];
        let pkgTitle = '';
        if (row.social_media_package_json) {
          try {
            const pkg = typeof row.social_media_package_json === 'string'
              ? JSON.parse(row.social_media_package_json)
              : row.social_media_package_json;
            pkgTitle = pkg?.title || '';
          } catch (_) {}
        }

        const isExactCampaignTitle = candidate && row.campaign_title && (
          candidate.toLowerCase() === String(row.campaign_title).trim().toLowerCase()
        );

        // Jika candidate merupakan nama kampanye atau slug, utamakan pkgTitle atau hook
        const fallback = pkgTitle || row.hook || (!isLikelyCampaignSlug && !isExactCampaignTitle ? row.campaign_title : '') || candidate || '';
        if (fallback && !isInternalFileSlug(fallback, job.content_id)) {
          candidate = String(fallback).trim().replace(/^["'\s]+|["'\s]+$/g, '');
        }
      }
    } catch (lookupErr) {
      console.warn(`[Worker] Gagal fallback lookup YouTube title untuk job ${job.id}:`, lookupErr.message);
    }
  }

  // Jika tetap kosong setelah semua lookup, fallback darurat ke content_id
  if (!candidate) {
    candidate = job.content_id || '';
  }

  // YouTube title maksimal 100 karakter
  return candidate.slice(0, 100);
}

export function buildReplizSchedulePayload(job, resolvedMediaUrl, resolvedYoutubeTitle = '') {
  const isCarousel = job.media_type === 'carousel';
  const isAiGeneratedContent = isCarousel
    ? job.is_ai_generated === true
    : job.is_ai_generated !== false;

  let medias = [];
  if (isCarousel || Array.isArray(resolvedMediaUrl)) {
    const urls = (Array.isArray(resolvedMediaUrl)
      ? resolvedMediaUrl
      : parseJsonArraySafe(job.media_urls_json)
    ).map(u => String(u || '').trim()).filter(Boolean);
    const alts = parseJsonArraySafe(job.media_alts_json);
    medias = urls.map((url, idx) => ({
      alt: String(alts[idx] || ''),
      customThumbnail: false,
      type: 'image',
      thumbnail: '',
      url
    }));
  } else if (resolvedMediaUrl) {
    medias = [
      {
        alt: '',
        customThumbnail: false,
        type: job.media_type === 'image' ? 'image' : 'video',
        thumbnail: '',
        url: resolvedMediaUrl
      }
    ];
  }

  return {
    accountId: job.provider_account_id,
    scheduleAt: job.scheduled_at,
    type: getReplizPostType(job.platform, job.media_type),
    title: job.platform === 'youtube' ? resolvedYoutubeTitle : '',
    description: job.caption_snapshot || '',
    topic: '',
    medias,

    meta: {
      title: '',
      description: '',
      url: ''
    },
    additionalInfo: {
      isAiGenerated: isAiGeneratedContent,
      isDraft: job.publish_mode === 'draft',
      isAutoAddMusic: false,
      collaborators: [],
      music: {
        id: '',
        artist: '',
        name: '',
        thumbnail: ''
      },
      products: [],
      tags: [],
      mentions: [],
      link: '',
      targetCountries: []
    },
    replies: []
  };
}

export async function processReplizJob(job, credentials, { correlationId, attemptNumber, startedAt }) {
  try {
    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'repliz_request',
      outcome: 'processing',
      sanitizedMessage: 'Mengirimkan request ke Repliz API.'
    });

    if (!job.external_schedule_id) {
      // Step 1: Create schedule with fail-closed Google Drive / R2 staging
      let resolvedMediaInput = job.media_url_snapshot;
      if (job.media_type === 'carousel') {
        resolvedMediaInput = await stageCarouselMediaFailClosed(job, { correlationId, attemptNumber });
      } else {
        if (job.media_type !== 'text_only' && resolvedMediaInput) {
          resolvedMediaInput = await stagePublishingMediaFailClosed(job, { correlationId, attemptNumber });
        }
        if (resolvedMediaInput) {
          resolvedMediaInput = normalizeGoogleDriveDirectUrl(resolvedMediaInput);
        }
      }

      const resolvedYoutubeTitle = await resolveYoutubeTitleForJob(job);
      const payload = buildReplizSchedulePayload(job, resolvedMediaInput, resolvedYoutubeTitle);


      console.log(`[Publishing Worker] Creating schedule on Repliz for job ${job.id}...`);
      const res = await createReplizSchedule(credentials, payload);
      const scheduleState = extractReplizScheduleState(res);
      const externalScheduleId = scheduleState.id || String(res?.id || res?._id || res?.scheduleId);

      const isFutureSchedule = new Date(job.scheduled_at).getTime() > Date.now();

      if (isFutureSchedule) {
        // Delegated Early Scheduling: Jadwal sudah aman di Repliz Cloud
        // Polling rekonsiliasi dijadwalkan 60 detik setelah waktu tayang tiba
        const reconcileAt = new Date(new Date(job.scheduled_at).getTime() + 60000).toISOString();
        await markPublishingResult(job.tenant_id, job.id, {
          external_schedule_id: externalScheduleId,
          status: 'scheduled',
          provider_stage: 'delegated_to_repliz',
          nextAttemptAt: reconcileAt
        });
        await recordReplizProviderState(job.tenant_id, job.id, scheduleState);
        await maybeEmitReplizReadyDigest(job.tenant_id, job.content_id);
        console.log(`[Publishing Worker] ✅ Delegated job ${job.id} to Repliz cloud schedule for ${job.scheduled_at}. Next reconciliation at ${reconcileAt}`);
      } else {
        // Immediate/Live schedule: Polling status dalam 10s
        await markPublishingResult(job.tenant_id, job.id, {
          external_schedule_id: externalScheduleId,
          status: 'processing',
          provider_stage: scheduleState.status || 'scheduled',
          nextAttemptAt: new Date(Date.now() + 10000).toISOString()
        });
        await recordReplizProviderState(job.tenant_id, job.id, scheduleState);
        await syncContentFlowSummary(job, 'processing');
        await maybeEmitReplizReadyDigest(job.tenant_id, job.content_id);
      }
    } else if (job.status === 'retry_wait') {
      // Step 2: Retrying a failed Repliz schedule
      console.log(`[Publishing Worker] Retrying Repliz schedule ${job.external_schedule_id} for job ${job.id}...`);
      const res = await retryReplizSchedule(credentials, job.external_schedule_id);
      const scheduleState = extractReplizScheduleState(res);

      await markPublishingResult(job.tenant_id, job.id, {
        status: 'processing',
        provider_stage: 'retrying'
      });
      await recordReplizProviderState(job.tenant_id, job.id, scheduleState);

      const nextAttempt = new Date(Date.now() + 10000).toISOString();
      await markPublishingResult(job.tenant_id, job.id, {
        nextAttemptAt: nextAttempt
      });
    } else {
      // Step 3: Polling / reconciling status
      console.log(`[Publishing Worker] Reconciling Repliz schedule ${job.external_schedule_id} for job ${job.id}...`);
      const res = await getReplizSchedule(credentials, job.external_schedule_id);
      const scheduleState = extractReplizScheduleState(res);
      const replizStatus = scheduleState.status;

      await recordReplizProviderState(job.tenant_id, job.id, scheduleState);

      if (['completed', 'success', 'published'].includes(replizStatus)) {
        let postId = scheduleState.postId;

        if (!postId && res?.postId && typeof res.postId === 'object' && res.postId.type === 'schedule') {
          console.log(`[Publishing Worker] Job ${job.id} postId masih bertipe 'schedule' (belum publish). Lanjutkan polling...`);
          const nextAttempt = new Date(Date.now() + 20000).toISOString();
          await markPublishingResult(job.tenant_id, job.id, {
            status: 'processing',
            provider_stage: 'pending_publish',
            nextAttemptAt: nextAttempt
          });
          return;
        }

        const username = scheduleState.account?.username || '';
        const pageId = scheduleState.account?.generatedId || '';
        let permalink = scheduleState.permalink || buildPlatformPermalink(job.platform, postId, username, pageId, job.media_type);
        if (job.platform === 'instagram') {
          const igLink = await resolveInstagramPermalink(credentials, postId, scheduleState.account?.id || job.provider_account_id);
          if (igLink) permalink = igLink;
        }

        console.log(`[Publishing Worker] Repliz success: postId=${postId}, permalink=${permalink}`);

        await markPublishingResult(job.tenant_id, job.id, {
          status: 'published',
          external_post_id: postId,
          externalPermalink: permalink,
          verified_at: new Date().toISOString()
        });

        await recordPublishingAccountHealth(job.tenant_id, job.account_id, {
          isConnected: true,
          lastErrorCode: null,
          lastErrorMessage: null
        });

        await appendPublishingAttempt({
          tenantId: job.tenant_id,
          jobId: job.id,
          attemptNumber,
          correlationId,
          stage: 'repliz_complete',
          outcome: 'published',
          sanitizedMessage: 'Postingan berhasil dipublikasikan via Repliz.',
          startedAt,
          finishedAt: new Date().toISOString()
        });

        await syncContentFlowSummary(job, 'published', permalink);
        await maybeEmitPublishedDigest(job.tenant_id, job.content_id);
        console.log(`[Publishing Worker] Job ${job.id} published successfully via Repliz`);
      } else if (['failed', 'error'].includes(replizStatus)) {
        throw new ReplizApiError(scheduleState.errorMessage || 'Repliz schedule execution failed', {
          status: 422,
          code: scheduleState.errorCode,
          logId: scheduleState.providerLogId
        });
      } else if (replizStatus === 'cancelled') {
        await markPublishingResult(job.tenant_id, job.id, {
          status: 'cancelled',
          lastErrorMessage: 'Schedule dibatalkan oleh pengguna atau sistem di Repliz.'
        });
        await appendPublishingAttempt({
          tenantId: job.tenant_id,
          jobId: job.id,
          attemptNumber,
          correlationId,
          stage: 'repliz_cancel',
          outcome: 'failed',
          sanitizedMessage: 'Schedule dibatalkan di Repliz.'
        });
        await syncContentFlowSummary(job, 'cancelled');
      } else {
        // Still processing/scheduled in Repliz, schedule next poll in 30s
        const nextAttempt = new Date(Date.now() + 30000).toISOString();
        await markPublishingResult(job.tenant_id, job.id, {
          status: 'processing',
          provider_stage: replizStatus,
          nextAttemptAt: nextAttempt
        });
        console.log(`[Publishing Worker] Job ${job.id} still in progress in Repliz (status: ${replizStatus})`);
      }
    }
  } catch (err) {
    const failure = classifyReplizFailure({
      platform: job.platform,
      status: 'failed',
      errorMessage: err.message,
      errorCode: err.code || null,
      httpStatus: err.status || 0
    });

    await recordReplizProviderState(job.tenant_id, job.id, {
      status: 'failed',
      errorCode: failure.code,
      errorMessage: failure.message,
      action: failure.action,
      providerLogId: err.logId || null
    });

    await appendPublishingAttempt({
      tenantId: job.tenant_id,
      jobId: job.id,
      attemptNumber,
      correlationId,
      stage: 'repliz_execution',
      outcome: failure.targetStatus,
      httpStatus: err.status || 0,
      providerErrorCode: failure.code,
      sanitizedMessage: failure.message,
      startedAt,
      finishedAt: new Date().toISOString()
    });

    if (failure.code === 'REPLIZ_FACEBOOK_PERMISSION_REQUIRED') {
      await recordPublishingAccountHealth(job.tenant_id, job.account_id, {
        isConnected: false,
        lastErrorCode: failure.code,
        lastErrorMessage: failure.message
      });
      await markPublishingResult(job.tenant_id, job.id, {
        status: 'needs_review',
        lastErrorCode: failure.code,
        lastErrorMessage: failure.message
      });
      await syncContentFlowSummary(job, 'needs_review');
      await enqueueBrandErrorNotification(job, 'needs_review', failure.message);
    } else if (failure.class === 'provider_transient' && attemptNumber < (job.max_attempts || 3)) {
      const retryDelayMs = calculateRetryDelay(attemptNumber);
      const nextAttempt = new Date(Date.now() + retryDelayMs).toISOString();

      await markPublishingResult(job.tenant_id, job.id, {
        status: 'retry_wait',
        lastErrorCode: failure.code,
        lastErrorMessage: failure.message,
        nextAttemptAt: nextAttempt
      });
    } else if (failure.class === 'provider_transient' && attemptNumber >= (job.max_attempts || 3)) {
      const exhaustMessage = `${failure.message} Batas percobaan otomatis (${job.max_attempts || 3}) telah habis.`;
      await markPublishingResult(job.tenant_id, job.id, {
        status: 'needs_review',
        lastErrorCode: failure.code,
        lastErrorMessage: exhaustMessage
      });
      await syncContentFlowSummary(job, 'needs_review');
      await enqueueBrandErrorNotification(job, 'needs_review', exhaustMessage);
    } else if (failure.class === 'media_invalid') {
      await markPublishingResult(job.tenant_id, job.id, {
        status: 'needs_review',
        lastErrorCode: failure.code,
        lastErrorMessage: failure.message
      });
      await syncContentFlowSummary(job, 'needs_review');
      await enqueueBrandErrorNotification(job, 'needs_review', failure.message);
    } else if (failure.class === 'request_invalid') {
      await markPublishingResult(job.tenant_id, job.id, {
        status: 'failed',
        lastErrorCode: failure.code,
        lastErrorMessage: failure.message
      });
      await syncContentFlowSummary(job, 'failed');
      await enqueueBrandErrorNotification(job, 'failed', failure.message);
    } else {
      const targetStatus = failure.targetStatus || 'needs_review';
      await markPublishingResult(job.tenant_id, job.id, {
        status: targetStatus,
        lastErrorCode: failure.code,
        lastErrorMessage: failure.message
      });
      await syncContentFlowSummary(job, targetStatus);
      await enqueueBrandErrorNotification(job, targetStatus, failure.message);
    }
  }
}

let lastReplizHealthSyncAt = 0;
const REPLIZ_HEALTH_SYNC_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Sinkronisasi status kesehatan akun Repliz secara berkala di background.
 */
async function runPeriodicReplizHealthSync() {
  const now = Date.now();
  if (now - lastReplizHealthSyncAt < REPLIZ_HEALTH_SYNC_INTERVAL_MS) {
    return;
  }
  lastReplizHealthSyncAt = now;

  try {
    const url = await getSetting('repliz_api_url') || 'https://api.repliz.com';
    const accessKey = await getSetting('repliz_access_key');
    const secretKey = await getSetting('repliz_secret_key');
    if (!accessKey || !secretKey) return;

    const credentials = { apiUrl: url, accessKey, secretKey };
    const remoteAccounts = await listReplizAccounts(credentials);
    if (!Array.isArray(remoteAccounts) || remoteAccounts.length === 0) return;

    for (const remote of remoteAccounts) {
      const providerAccountId = String(remote.id || remote._id);
      const isConnected = remote.isConnected !== false && remote.status !== 'disconnected';
      const newStatus = isConnected ? 'active' : 'disconnected';

      // Update status lokal jika sebelumnya disconnected dan sekarang sudah active
      await pgQuery(`
        UPDATE publishing_accounts
        SET
          status = $1,
          last_error_code = CASE WHEN $1 = 'active' THEN NULL ELSE last_error_code END,
          last_error_message = CASE WHEN $1 = 'active' THEN NULL ELSE last_error_message END,
          last_verified_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE provider = 'repliz' AND provider_account_id = $2 AND status != $1
      `, [newStatus, providerAccountId]);
    }
    console.log('[Publishing Worker] Periodic Repliz accounts health sync completed.');
  } catch (err) {
    console.warn('[Publishing Worker] Periodic Repliz health sync error:', err.message);
  }
}

/**
 * Single tick loop untuk worker.
 */
export async function runPublishingTick() {
  if (isProcessingTick) return;
  isProcessingTick = true;

  if (!cachesLoaded) {
    console.log('[Publishing Worker] Delaying tick because DB caches are not yet loaded...');
    isProcessingTick = false;
    return;
  }

  console.log(`[Publishing Worker] Tick running...`);
  lastTickAt = new Date().toISOString();
  let processed = 0;
  let errors = 0;

  try {
    // 1. Recover stale locked jobs
    await recoverStalePublishingJobs(5);

    // 2. Periodic background sync status akun Repliz (setiap 30 menit)
    await runPeriodicReplizHealthSync();

    // 3. Claim due jobs up to MAX_BATCH_PER_TICK
    for (let i = 0; i < MAX_BATCH_PER_TICK; i++) {
      const job = await claimDuePublishingJob(WORKER_ID);
      if (!job) break; // Tidak ada job lagi yang jatuh tempo

      // Non-Silent Handling: Jika akun terputus / tidak aktif, tandai needs_review dan catat log error eksplisit
      if (job.account_status && job.account_status !== 'active') {
        const errMsg = `Postingan tertunda: Akun '${job.account_display_name || job.account_id}' sedang berstatus '${job.account_status}'. Memerlukan otorisasi ulang atau koneksi kembali.`;
        console.warn(`[Publishing Worker] Job ${job.id} skipped due to non-active account status: ${job.account_status}`);
        
        await markPublishingResult(job.tenant_id, job.id, {
          status: 'needs_review',
          lastErrorCode: 'ACCOUNT_DISCONNECTED',
          lastErrorMessage: errMsg
        });

        await appendPublishingAttempt({
          tenantId: job.tenant_id,
          jobId: job.id,
          attemptNumber: job.attempt_count || 1,
          correlationId: `corr_${Date.now()}`,
          stage: 'account_health_check',
          outcome: 'needs_review',
          sanitizedMessage: errMsg
        });

        await syncContentFlowSummary(job, 'needs_review');
        await enqueueBrandErrorNotification(job, 'needs_review', errMsg);
        continue;
      }

      processed++;
      try {
        await tenantContext.run(job.tenant_id, async () => {
          await processPublishingJob(job);
        });
      } catch (jobErr) {
        errors++;
        console.error(`[Publishing Worker] Unhandled error processing job ${job.id}:`, jobErr);
      }
    }
  } catch (tickErr) {
    errors++;
    console.error('[Publishing Worker Tick Error]:', tickErr.message);
  } finally {
    lastTickStats = { processed, errors };
    isProcessingTick = false;
  }
}

/**
 * Start background timer scheduler.
 */
export function startPublishingWorker(intervalMs = DEFAULT_INTERVAL_MS) {
  if (!isPublishingWorkerEnabled()) {
    console.log('ℹ️  Publishing Worker disabled by environment configuration (ENABLE_PUBLISHING_WORKER!=true).');
    return null;
  }

  if (workerIntervalHandle) {
    console.log('ℹ️  Publishing Worker is already running.');
    return workerIntervalHandle;
  }

  console.log(`🚀 Starting MAKNA Publishing Worker (ID: ${WORKER_ID}, interval: ${intervalMs}ms)...`);
  runPublishingTick().catch(err => console.error('[Publishing Worker Initial Tick Error]:', err));

  workerIntervalHandle = setInterval(runPublishingTick, intervalMs);

  // Start periodic staging media cleanup worker (default 30 menit)
  try {
    const cleanupIntervalMs = parseInt(process.env.PUBLISHING_MEDIA_CLEANUP_INTERVAL_MS || '1800000', 10);
    startPublishingMediaCleanupWorker(cleanupIntervalMs);
  } catch (cleanErr) {
    console.warn('[Publishing Worker] Failed to start media cleanup worker:', cleanErr.message);
  }

  return workerIntervalHandle;
}

export function stopPublishingWorker() {
  if (workerIntervalHandle) {
    clearInterval(workerIntervalHandle);
    workerIntervalHandle = null;
    console.log('🛑 MAKNA Publishing Worker stopped.');
  }
  try {
    stopPublishingMediaCleanupWorker();
  } catch (_) {}
}

export function getPublishingWorkerStatus() {
  return {
    workerId: WORKER_ID,
    isRunning: Boolean(workerIntervalHandle),
    isEnabled: isPublishingWorkerEnabled(),
    intervalMs: DEFAULT_INTERVAL_MS,
    maxBatch: MAX_BATCH_PER_TICK,
    lastTickAt,
    lastTickStats,
    isProcessingTick
  };
}

