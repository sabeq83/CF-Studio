import { getActiveTenantId } from './tenant-context.js';
import {
  createPublishingJobs,
  getPublishingAccountById,
  recordPublishingAccountHealth
} from './publishing-repository.js';
import { validateScheduleRequest } from './publishing-contract.js';
import { getSetting } from './db.js';
import { getReplizAccount } from './repliz-client.js';
import { verifyPublishingStagingReady } from './publishing-drive-staging.js';
import { pgQuery } from './db-pg.js';
import {
  sanitizeAndFormatTikTokCaption,
  resolveBrandTikTokCtaPolicy
} from './tiktok-caption-sanitizer.js';
import { resolveAffiliateLinkPlaceholder } from './smart-affiliate-package-builder.js';

function parseJsonValue(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

/**
 * Hard Approval Gate for Carousel Publishing:
 * Rejects live publishing of carousel projects unless approval_status === 'approved'.
 */
export function enforceCarouselApprovalGate({ carouselProject, publishMode = 'live' } = {}) {
  const mode = String(publishMode || 'live').trim().toLowerCase();
  if (mode === 'draft') {
    return { allowed: true, mode };
  }
  if (!carouselProject || carouselProject.approval_status !== 'approved') {
    const statusLabel = carouselProject?.approval_status || 'not_found';
    const err = new Error(
      `Carousel belum disetujui (status: ${statusLabel}). Setujui draf carousel terlebih dahulu sebelum menjadwalkan publikasi live.`
    );
    err.code = 'CAROUSEL_NOT_APPROVED';
    err.status = 409;
    throw err;
  }
  return { allowed: true, mode };
}

/**
 * Hard Approval Gate for Static Image Publishing:
 * Rejects live publishing of static_projects unless approval_status === 'approved'.
 */
export function enforceStaticApprovalGate({ staticProject, publishMode = 'live' } = {}) {
  const mode = String(publishMode || 'live').trim().toLowerCase();
  if (mode === 'draft') {
    return { allowed: true, mode };
  }
  if (!staticProject || staticProject.approval_status !== 'approved') {
    const statusLabel = staticProject?.approval_status || 'not_found';
    const err = new Error(
      `Gambar statis belum disetujui (status: ${statusLabel}). Setujui draf gambar statis terlebih dahulu sebelum menjadwalkan publikasi live.`
    );
    err.code = 'STATIC_NOT_APPROVED';
    err.status = 409;
    throw err;
  }
  return { allowed: true, mode };
}

/**
 * Auto-resolves media_url, caption, and enforces Hard Approval Gate when scheduling a static_project.
 */
export async function resolveStaticPayloadForSchedule({ tenantId, rawBody, queryFn = pgQuery } = {}) {
  if (!rawBody || typeof rawBody !== 'object') return rawBody;
  const contentId = String(rawBody.content_id || '').trim();
  if (!contentId) return rawBody;

  const isExplicitStaticId = contentId.startsWith('stc_') || contentId.startsWith('cf_stc_');
  const res = await queryFn(
    `SELECT id, tenant_id, brand_id, title, caption, media_url, approval_status, content_flow_id
     FROM static_projects
     WHERE tenant_id = $1 AND (id = $2 OR content_flow_id = $2)
     LIMIT 1`,
    [tenantId, contentId]
  );
  const project = res?.rows?.[0] || null;

  if (!project && !isExplicitStaticId) {
    return rawBody;
  }

  enforceStaticApprovalGate({
    staticProject: project,
    publishMode: rawBody.publish_mode || 'live'
  });

  if (!project) {
    return rawBody;
  }

  return {
    ...rawBody,
    media_type: rawBody.media_type && rawBody.media_type !== 'reels' ? rawBody.media_type : 'image',
    media_url: rawBody.media_url || project.media_url || '',
    title: rawBody.title || project.title || '',
    caption: rawBody.caption || project.caption || '',
    brand_profile_id: rawBody.brand_profile_id || project.brand_id || null,
    is_ai_generated: rawBody.is_ai_generated !== undefined ? rawBody.is_ai_generated : false
  };
}

/**
 * Hard Approval Gate for Remotion Video Publishing:
 * Rejects live publishing of remotion_projects unless approval_status === 'approved'.
 */
export function enforceRemotionApprovalGate({ remotionProject, publishMode = 'live' } = {}) {
  const mode = String(publishMode || 'live').trim().toLowerCase();
  if (mode === 'draft') {
    return { allowed: true, mode };
  }
  if (!remotionProject || remotionProject.approval_status !== 'approved') {
    const statusLabel = remotionProject?.approval_status || 'not_found';
    const err = new Error(
      `Video Remotion belum disetujui (status: ${statusLabel}). Setujui hasil render Remotion terlebih dahulu sebelum menjadwalkan publikasi live.`
    );
    err.code = 'REMOTION_NOT_APPROVED';
    err.status = 409;
    throw err;
  }
  return { allowed: true, mode };
}

/**
 * Auto-resolves ratio video URL, caption, and enforces Hard Approval Gate when scheduling a remotion_project.
 */
export async function resolveRemotionPayloadForSchedule({ tenantId, rawBody, queryFn = pgQuery } = {}) {
  if (!rawBody || typeof rawBody !== 'object') return rawBody;
  const contentId = String(rawBody.content_id || '').trim();
  if (!contentId) return rawBody;

  const isExplicitRemotionId = contentId.startsWith('rem_') || contentId.startsWith('cf_rem_');
  const res = await queryFn(
    `SELECT id, tenant_id, brand_id, title, storyboard_json, output_urls_json,
            content_flow_ids_json, approval_status, render_status
     FROM remotion_projects
     WHERE tenant_id = $1 AND (
       id = $2
       OR EXISTS (
         SELECT 1 FROM jsonb_each_text(COALESCE(content_flow_ids_json, '{}'::jsonb)) kv
         WHERE kv.value = $2
       )
     )
     LIMIT 1`,
    [tenantId, contentId]
  );
  const project = res?.rows?.[0] || null;

  if (!project && !isExplicitRemotionId) {
    return rawBody;
  }

  enforceRemotionApprovalGate({
    remotionProject: project,
    publishMode: rawBody.publish_mode || 'live'
  });

  if (!project) {
    return rawBody;
  }

  const outputUrls = parseJsonValue(project.output_urls_json, {});
  const flowIds = parseJsonValue(project.content_flow_ids_json, {});
  const storyboard = parseJsonValue(project.storyboard_json, {});

  let selectedRatio = rawBody.aspect_ratio || null;
  if (!selectedRatio) {
    for (const [ratioKey, cfId] of Object.entries(flowIds)) {
      if (cfId === contentId) {
        selectedRatio = ratioKey;
        break;
      }
    }
  }
  if (!selectedRatio) {
    selectedRatio = rawBody.media_type === 'video' && outputUrls['4:5']
      ? '4:5'
      : (outputUrls['9:16'] ? '9:16' : Object.keys(outputUrls)[0] || '9:16');
  }

  const resolvedUrl = rawBody.media_url || outputUrls[selectedRatio] || outputUrls['9:16'] || outputUrls['4:5'] || '';
  const defaultMediaType = selectedRatio === '4:5' ? 'video' : 'reels';

  return {
    ...rawBody,
    media_type: rawBody.media_type || defaultMediaType,
    media_url: resolvedUrl,
    title: rawBody.title || project.title || '',
    caption: rawBody.caption || storyboard?.caption || '',
    brand_profile_id: rawBody.brand_profile_id || project.brand_id || null,
    is_ai_generated: rawBody.is_ai_generated !== undefined ? rawBody.is_ai_generated : false
  };
}

/**
 * Auto-resolves media_urls, captions, and enforces the Hard Approval Gate when scheduling a carousel.
 */
export async function resolveCarouselPayloadForSchedule({ tenantId, rawBody, queryFn = pgQuery } = {}) {
  if (!rawBody || typeof rawBody !== 'object') return rawBody;
  const mediaType = String(rawBody.media_type || '').trim().toLowerCase();
  const contentId = String(rawBody.content_id || '').trim();
  const isCarouselRequest = mediaType === 'carousel';
  if (!isCarouselRequest && !contentId.startsWith('car_') && !contentId.startsWith('cf_car_')) {
    return rawBody;
  }

  let project = null;
  if (contentId) {
    const res = await queryFn(
      `SELECT id, tenant_id, brand_id, title, captions_json, media_urls_json, approval_status, content_flow_id
       FROM carousel_projects
       WHERE tenant_id = $1 AND (id = $2 OR content_flow_id = $2)
       LIMIT 1`,
      [tenantId, contentId]
    );
    project = res?.rows?.[0] || null;
  }

  if (isCarouselRequest) {
    enforceCarouselApprovalGate({
      carouselProject: project,
      publishMode: rawBody.publish_mode || 'live'
    });
  } else if (project) {
    enforceCarouselApprovalGate({
      carouselProject: project,
      publishMode: rawBody.publish_mode || 'live'
    });
  }

  if (!project) {
    return rawBody;
  }

  const projectMediaUrls = parseJsonValue(project.media_urls_json, []);
  const projectCaptions = parseJsonValue(project.captions_json, {});
  const suppliedUrls = Array.isArray(rawBody.media_urls) && rawBody.media_urls.length > 0
    ? rawBody.media_urls
    : (Array.isArray(rawBody.media_urls_json) && rawBody.media_urls_json.length > 0 ? rawBody.media_urls_json : null);
  const resolvedMediaUrls = suppliedUrls || (Array.isArray(projectMediaUrls) ? projectMediaUrls : []);

  const mergedPlatformCaptions = {
    ...(projectCaptions && typeof projectCaptions === 'object' ? projectCaptions : {}),
    ...(rawBody.platform_captions && typeof rawBody.platform_captions === 'object' ? rawBody.platform_captions : {})
  };

  return {
    ...rawBody,
    media_type: isCarouselRequest ? 'carousel' : (rawBody.media_type || 'carousel'),
    media_urls: resolvedMediaUrls,
    media_url: rawBody.media_url || resolvedMediaUrls[0] || '',
    title: rawBody.title || project.title || '',
    caption: rawBody.caption || projectCaptions?.default || projectCaptions?.instagram || '',
    platform_captions: Object.keys(mergedPlatformCaptions).length > 0 ? mergedPlatformCaptions : rawBody.platform_captions,
    brand_profile_id: rawBody.brand_profile_id || project.brand_id || null,
    is_ai_generated: rawBody.is_ai_generated !== undefined ? rawBody.is_ai_generated : false
  };
}

/**
 * Shared service to validate, auto-reconnect, stage, and enqueue publishing jobs.
 * Used identically by `/api/v2/publishing/jobs` and ContentFlow Studio approval dispatch.
 *
 * @param {Object} params
 * @param {string} params.tenantId
 * @param {string} [params.userId]
 * @param {Object} params.rawBody
 * @returns {Promise<{ success: boolean, message: string, data: Array }>}
 */
export async function schedulePublishingJobs({ tenantId, userId = null, rawBody }) {
  if (!tenantId) {
    tenantId = getActiveTenantId() || 'default_tenant';
  }

  const afterCarousel = await resolveCarouselPayloadForSchedule({ tenantId, rawBody });
  const afterStatic = await resolveStaticPayloadForSchedule({ tenantId, rawBody: afterCarousel });
  const enrichedBody = await resolveRemotionPayloadForSchedule({ tenantId, rawBody: afterStatic });
  const validated = validateScheduleRequest(enrichedBody);

  const accountsMap = {};
  for (const accId of validated.account_ids) {
    const acc = await getPublishingAccountById(tenantId, accId);
    if (acc) accountsMap[accId] = acc;
  }

  const hasTikTokTarget = validated.account_ids.some(accId => (accountsMap[accId]?.platform || '').toLowerCase() === 'tiktok');
  const brandPolicy = hasTikTokTarget
    ? await resolveBrandTikTokCtaPolicy({
        tenantId,
        brandProfileId: validated.brand_profile_id || null,
        contentId: validated.content_id
      })
    : null;

  const hasPlaceholderAnywhere = [
    validated.caption,
    validated.caption_facebook,
    validated.caption_bio,
    validated.caption_tiktok,
    validated.platform_captions?.facebook,
    validated.platform_captions?.tiktok
  ].some(text => typeof text === 'string' && /\{\{AFFILIATE_LINK\}\}/i.test(text));

  let resolvedContentAffiliateLink = null;
  if (hasPlaceholderAnywhere && validated.content_id) {
    try {
      const cfRes = await pgQuery(
        `SELECT link_affiliate FROM content_flow_items WHERE (id = $1 OR video_id = $1) AND tenant_id = $2 LIMIT 1`,
        [validated.content_id, tenantId]
      );
      resolvedContentAffiliateLink = cfRes.rows?.[0]?.link_affiliate || null;
    } catch (_) {}
  }

  const targets = validated.account_ids.map(accId => {
    const acc = accountsMap[accId];
    const platform = (acc?.platform || '').toLowerCase();

    // Platform-Adaptive Caption: Facebook gets clickable Shopee link, TikTok never gets bio/URLs, IG/Shorts/Threads use caption_bio
    let selectedCaption = validated.caption;
    if (platform === 'tiktok') {
      const rawTiktokCaption = validated.platform_captions?.tiktok
        || validated.caption_tiktok
        || validated.caption
        || validated.caption_bio
        || '';
      const sanitizedTiktok = sanitizeAndFormatTikTokCaption({
        caption: rawTiktokCaption,
        defaultCtaTiktok: brandPolicy?.default_cta_tiktok || '',
        tiktokCtaMode: validated.tiktok_cta_mode || brandPolicy?.tiktok_cta_mode || null,
        brandProfile: brandPolicy
      });
      selectedCaption = sanitizedTiktok.caption;
    } else if (validated.platform_captions && validated.platform_captions[platform]) {
      selectedCaption = validated.platform_captions[platform];
    } else if (platform === 'facebook' && validated.caption_facebook) {
      selectedCaption = validated.caption_facebook;
    } else if (platform && platform !== 'facebook' && validated.caption_bio) {
      selectedCaption = validated.caption_bio;
    }

    if (typeof selectedCaption === 'string' && /\{\{AFFILIATE_LINK\}\}/i.test(selectedCaption)) {
      selectedCaption = resolveAffiliateLinkPlaceholder(
        selectedCaption,
        platform === 'facebook' ? resolvedContentAffiliateLink : null
      );
    }

    const selectedTitle = validated.platform_titles?.[platform] || validated.title;

    return {
      accountId: accId,
      publishMode: validated.publish_mode,
      mediaType: validated.media_type,
      title: selectedTitle,
      caption: selectedCaption,
      mediaUrl: validated.media_url,
      mediaUrls: validated.media_urls || [],
      mediaAlts: validated.media_alts || [],
      scheduledAt: validated.schedules?.[accId] || validated.scheduled_at,
      approvalStatus: 'not_required',
      isAiGenerated: !!validated.is_ai_generated,
      defaultCtaTiktok: brandPolicy?.default_cta_tiktok || '',
      tiktokCtaMode: validated.tiktok_cta_mode || brandPolicy?.tiktok_cta_mode || null
    };
  });

  let requiresReplizStaging = false;
  for (const accId of validated.account_ids) {
    let acc = accountsMap[accId];
    if (!acc) continue;

    if (acc.provider === 'repliz') {
      if (validated.media_type !== 'text_only') {
        requiresReplizStaging = true;
      }

      // Live Auto-Reconnect & Health Probe jika akun lokal tercatat disconnected
      if (acc.status === 'disconnected') {
        try {
          const url = (await getSetting('repliz_api_url')) || 'https://api.repliz.com';
          const accessKey = await getSetting('repliz_access_key');
          const secretKey = await getSetting('repliz_secret_key');
          if (accessKey && secretKey) {
            const remoteAcc = await getReplizAccount({ apiUrl: url, accessKey, secretKey }, acc.provider_account_id);
            const isConnected = remoteAcc && remoteAcc.isConnected !== false && remoteAcc.status !== 'disconnected';
            if (isConnected) {
              acc = await recordPublishingAccountHealth(tenantId, acc.id, {
                isConnected: true,
                lastErrorCode: null,
                lastErrorMessage: null
              });
              console.log(`[Publishing Service] Auto-reconnected Repliz account ${acc.display_name} (${acc.id})`);
            } else {
              const err = new Error(`Akun ${acc.display_name} (${acc.platform.toUpperCase()}) terputus di Repliz. Silakan hubungkan ulang (reconnect) akun Anda di Repliz, lalu coba kembali.`);
              err.code = 'REPLIZ_ACCOUNT_DISCONNECTED';
              err.status = 409;
              err.reconnectUrl = 'https://repliz.com/user/account';
              throw err;
            }
          }
        } catch (probeErr) {
          if (probeErr.code === 'REPLIZ_ACCOUNT_DISCONNECTED') throw probeErr;
          console.warn('[Publishing Service] Gagal live probe Repliz account:', probeErr.message);
          const err = new Error(`Akun ${acc.display_name} (${acc.platform.toUpperCase()}) terputus di Repliz. Silakan hubungkan ulang akun Anda di Repliz.`);
          err.code = 'REPLIZ_ACCOUNT_DISCONNECTED';
          err.status = 409;
          err.reconnectUrl = 'https://repliz.com/user/account';
          throw err;
        }
      }
    }
  }

  if (requiresReplizStaging) {
    await verifyPublishingStagingReady({ bypassCache: true, tenantId });
  }

  const createdJobs = await createPublishingJobs({
    tenantId,
    userId,
    contentId: validated.content_id,
    targets
  });

  // AUTO-SYNC ContentFlow: tandai 'Scheduled' segera setelah job dibuat
  if (validated.content_id && createdJobs.length > 0) {
    try {
      const platforms = [...new Set(createdJobs.map(j => j.platform).filter(Boolean))];
      const platformColumnMap = {
        facebook:  'facebook_status',
        instagram: 'instagram_status',
        tiktok:    'tiktok_status',
        youtube:   'youtube_status',
        threads:   'threads_status',
        linkedin:  'linkedin_status'
      };
      for (const platform of platforms) {
        const col = platformColumnMap[platform];
        if (!col) continue;
        await pgQuery(
          `UPDATE content_flow_items
           SET ${col} = 'Scheduled', updated_at = CURRENT_TIMESTAMP
           WHERE video_id = $1 AND tenant_id = $2`,
          [validated.content_id, tenantId]
        );
      }
      console.log(`[Publishing Service] Auto-synced ContentFlow to Scheduled for ${validated.content_id} (${platforms.join(', ')})`);
    } catch (syncErr) {
      console.warn('[Publishing Service] Gagal auto-sync ContentFlow status:', syncErr.message);
    }
  }

  return {
    success: true,
    message: `Berhasil menjadwalkan ${createdJobs.length} posting publikasi.`,
    data: createdJobs
  };
}
