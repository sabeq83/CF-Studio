import fs from 'node:fs/promises';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { FINISHING_TEMPLATE_IDS } from '../../lib/finishing-template-registry.js';
import { VO_CONTENT_CONTRACT_VALUES, VO_QUALITY_GATE_VALUES } from '../../lib/vo-contract-registry.js';
import { ASSET_ROLES } from '../../lib/reference-asset-contract.js';

const ALLOWED_REFERENCE_IMAGE_EXTS = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp']
]);
const MAX_REFERENCE_BASE64_LENGTH = 14 * 1024 * 1024; // ~14 MB encoded -> <= 10 MB binary
const MAX_REFERENCE_BINARY_BYTES = 10 * 1024 * 1024;  // 10 MB binary
const AUDIO_ENGINE_MODE_VALUES = ['minimax_tts', 'native_veo', 'no_vo'];
const NO_VO_AUDIO_BED_VALUES = ['native_sfx_ambience', 'bgm_only', 'native_sfx_plus_bgm', 'silent'];
const ON_SCREEN_TEXT_MODE_VALUES = ['short_caption_overlay', 'off'];

async function resolveReferenceAssetUploadInput({ image_base64, file_path, photo_url, filename, isRemoteHttp = false }) {
  if (isRemoteHttp && file_path && String(file_path).trim()) {
    return {
      error: {
        success: false,
        error_code: 'VALIDATION_ERROR',
        error: 'Parameter file_path dinonaktifkan pada mode Remote HTTP MCP demi keamanan host. Gunakan image_base64.'
      }
    };
  }
  if (photo_url) {
    return {
      error: {
        success: false,
        error_code: 'UNSUPPORTED_SOURCE',
        error: 'photo_url / URL import is not supported in MVP. Provide exactly one of image_base64 or file_path (local file on the MCP host).'
      }
    };
  }

  const hasBase64 = Boolean(image_base64 && String(image_base64).trim());
  const hasFilePath = Boolean(file_path && String(file_path).trim());
  if (hasBase64 === hasFilePath) {
    return {
      error: {
        success: false,
        error_code: 'VALIDATION_ERROR',
        error: 'Provide exactly one image source: either image_base64 or file_path.'
      }
    };
  }

  if (hasBase64) {
    const raw = String(image_base64).trim();
    let mimeType = 'image/png';
    let b64Body = raw;
    const dataUriMatch = raw.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([\s\S]+)$/i);
    if (dataUriMatch) {
      mimeType = dataUriMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUriMatch[1].toLowerCase();
      b64Body = dataUriMatch[2];
    }
    const compact = b64Body.replace(/\s+/g, '');
    if (compact.length > MAX_REFERENCE_BASE64_LENGTH) {
      return {
        error: {
          success: false,
          error_code: 'UPLOAD_TOO_LARGE',
          error: 'Encoded image_base64 exceeds maximum allowed length (~14 MB encoded / 10 MB binary).'
        }
      };
    }
    const buffer = Buffer.from(compact, 'base64');
    if (!buffer.length) {
      return {
        error: {
          success: false,
          error_code: 'VALIDATION_ERROR',
          error: 'Decoded image_base64 is empty.'
        }
      };
    }
    if (buffer.length > MAX_REFERENCE_BINARY_BYTES) {
      return {
        error: {
          success: false,
          error_code: 'UPLOAD_TOO_LARGE',
          error: 'Decoded image exceeds maximum 10 MB binary limit.'
        }
      };
    }
    const ext = mimeType === 'image/jpeg' ? '.jpg' : (mimeType === 'image/webp' ? '.webp' : '.png');
    return {
      buffer,
      mimeType,
      filename: filename || `reference_upload${ext}`
    };
  }

  // file_path branch — read on the MCP host filesystem
  const rawPath = String(file_path).trim();
  const ext = path.extname(rawPath).toLowerCase();
  if (!ALLOWED_REFERENCE_IMAGE_EXTS.has(ext)) {
    return {
      error: {
        success: false,
        error_code: 'VALIDATION_ERROR',
        error: `Unsupported file_path extension "${ext || '(none)'}". Allowed extensions: .png, .jpg, .jpeg, .webp.`
      }
    };
  }

  let resolvedPath;
  try {
    resolvedPath = await fs.realpath(rawPath);
  } catch (err) {
    return {
      error: {
        success: false,
        error_code: 'OWNER_NOT_FOUND',
        error: `Cannot access file_path "${rawPath}" on the MCP host: ${err.message}. Note that file_path is read on the MCP host machine; pass image_base64 if the file is on a remote client.`
      }
    };
  }

  const resolvedExt = path.extname(resolvedPath).toLowerCase();
  if (!ALLOWED_REFERENCE_IMAGE_EXTS.has(resolvedExt)) {
    return {
      error: {
        success: false,
        error_code: 'VALIDATION_ERROR',
        error: `Resolved file extension "${resolvedExt || '(none)'}" is not an allowed image type (.png, .jpg, .jpeg, .webp).`
      }
    };
  }

  let stat;
  try {
    stat = await fs.stat(resolvedPath);
  } catch (err) {
    return {
      error: {
        success: false,
        error_code: 'OWNER_NOT_FOUND',
        error: `Cannot stat file_path "${rawPath}" on the MCP host: ${err.message}.`
      }
    };
  }

  if (!stat.isFile()) {
    return {
      error: {
        success: false,
        error_code: 'VALIDATION_ERROR',
        error: `file_path "${rawPath}" on the MCP host must point to a regular file.`
      }
    };
  }

  if (stat.size > MAX_REFERENCE_BINARY_BYTES) {
    return {
      error: {
        success: false,
        error_code: 'UPLOAD_TOO_LARGE',
        error: 'Image file exceeds maximum 10 MB binary limit.'
      }
    };
  }

  const buffer = await fs.readFile(resolvedPath);
  return {
    buffer,
    mimeType: ALLOWED_REFERENCE_IMAGE_EXTS.get(resolvedExt) || 'image/png',
    filename: filename || path.basename(resolvedPath)
  };
}

async function resolvePhotoInput({ photo_base64, photo_url, photo_file_path, filename, isRemoteHttp = false }) {
  if (photo_file_path && isRemoteHttp) {
    const err = new Error('Parameter photo_file_path dinonaktifkan pada mode Remote HTTP MCP demi keamanan host. Gunakan photo_base64 atau photo_url.');
    err.error_code = 'VALIDATION_ERROR';
    throw err;
  }
  if (photo_base64) {
    return { photo_base64, filename };
  }
  if (photo_file_path) {
    try {
      const buf = await fs.readFile(photo_file_path);
      return {
        photo_base64: buf.toString('base64'),
        filename: filename || path.basename(photo_file_path)
      };
    } catch (err) {
      throw new Error(`Tidak dapat membaca photo_file_path "${photo_file_path}" di host MCP: ${err.message}. Gunakan photo_base64 atau photo_url jika MCP berjalan remote.`);
    }
  }
  if (photo_url) {
    return { photo_url, filename };
  }
  return {};
}

function buildScheduleItemPayload(args = {}, { isUpdate = false } = {}) {
  const {
    schedule_id: _scheduleId,
    generate_recipe,
    post_link_affiliate,
    tiktok_cta_mode,
    product_hashtag,
    required_hashtags,
    blueprint_id,
    deconstruct_asset_id,
    product_id,
    selected_cep,
    promotion_context,
    visual_identity_preset_id,
    bridging_mode,
    product_aware_angle,
    selection_mode,
    target_promo_role,
    lookback_blueprint_days,
    lookback_product_days,
    recipe_detail_in_caption,
    pairing_mode,
    post_objective,
    account_id,
    account_username,
    visual_mode,
    personal_product_name,
    personal_product_cta,
    affiliate_product_title,
    affiliate_product_link,
    pure_organic_topic,
    audio_engine_mode,
    no_vo_audio_bed,
    on_screen_text_mode,
    execution_mode,
    pipeline_config,
    schedule_mode,
    target_date,
    generation_date,
    publish_date,
    publish_day_offset,
    target_item_id,
    ...restArgs
  } = args;

  const resolvedBlueprintId = blueprint_id || deconstruct_asset_id || null;
  const resolvedProductId = bridging_mode === 'none' || pairing_mode === 'no_product'
    ? null
    : (product_id || null);

  const extraConfig = {
    ...(pipeline_config || {}),
    ...(generate_recipe !== undefined ? { generate_recipe } : {}),
    ...(post_link_affiliate !== undefined ? { post_link_affiliate } : {}),
    ...(tiktok_cta_mode !== undefined ? { tiktok_cta_mode } : {}),
    ...(product_hashtag !== undefined ? { product_hashtag } : {}),
    ...(required_hashtags !== undefined ? { required_hashtags } : {}),
    ...(resolvedBlueprintId ? { blueprint_id: resolvedBlueprintId, deconstruct_asset_id: resolvedBlueprintId } : {}),
    ...(resolvedProductId ? { product_id: resolvedProductId, target_product_id: resolvedProductId } : {}),
    ...(selected_cep !== undefined ? { selected_cep } : {}),
    ...(promotion_context !== undefined ? { promotion_context } : {}),
    ...(visual_identity_preset_id !== undefined ? { visual_identity_preset_id } : {}),
    ...(bridging_mode !== undefined ? { bridging_mode } : {}),
    ...(product_aware_angle !== undefined ? { product_aware_angle } : {}),
    ...(selection_mode !== undefined ? { selection_mode } : {}),
    ...(target_promo_role !== undefined ? { target_promo_role } : {}),
    ...(lookback_blueprint_days !== undefined ? { lookback_blueprint_days } : {}),
    ...(lookback_product_days !== undefined ? { lookback_product_days } : {}),
    ...(recipe_detail_in_caption !== undefined ? { recipe_detail_in_caption } : {}),
    ...(pairing_mode !== undefined ? { pairing_mode } : {}),
    ...(post_objective !== undefined ? { post_objective } : {}),
    ...(account_id !== undefined ? { account_id } : {}),
    ...(account_username !== undefined ? { account_username } : {}),
    ...(visual_mode !== undefined ? { visual_mode } : {}),
    ...(personal_product_name !== undefined ? { personal_product_name } : {}),
    ...(personal_product_cta !== undefined ? { personal_product_cta } : {}),
    ...(affiliate_product_title !== undefined ? { affiliate_product_title } : {}),
    ...(affiliate_product_link !== undefined ? { affiliate_product_link } : {}),
    ...(pure_organic_topic !== undefined ? { pure_organic_topic } : {}),
    ...(audio_engine_mode !== undefined ? { audio_engine_mode } : {}),
    ...(no_vo_audio_bed !== undefined ? { no_vo_audio_bed } : {}),
    ...(on_screen_text_mode !== undefined ? { on_screen_text_mode } : {}),
    ...(execution_mode ? { execution_mode } : {})
  };

  const resolvedTargetDate = target_date !== undefined ? target_date : generation_date;
  const resolvedMode = schedule_mode || ((resolvedTargetDate || publish_date) ? 'specific_date' : (isUpdate ? undefined : 'recurring'));
  const resolvedTargetItemId = target_item_id || resolvedProductId || resolvedBlueprintId || undefined;

  return {
    ...restArgs,
    ...(resolvedTargetItemId !== undefined ? { target_item_id: resolvedTargetItemId } : {}),
    ...(resolvedMode ? { schedule_mode: resolvedMode } : {}),
    ...(resolvedTargetDate !== undefined ? { target_date: resolvedTargetDate } : {}),
    ...(publish_date !== undefined ? { publish_date } : {}),
    ...(publish_day_offset !== undefined ? { publish_day_offset } : {}),
    ...(Object.keys(extraConfig).length > 0 ? { pipeline_config_json: extraConfig } : {})
  };
}

function buildScheduleBatchItems(args = {}) {
  if (Array.isArray(args.items) && args.items.length > 0) {
    return args.items.map(item => buildScheduleItemPayload({
      brand_id: args.brand_id,
      pipeline_type: args.pipeline_type,
      generation_time: args.generation_time,
      publish_time: args.publish_time,
      timezone: args.timezone,
      days_of_week: args.days_of_week,
      repliz_account_ids: args.repliz_account_ids,
      auto_publish_enabled: args.auto_publish_enabled,
      schedule_mode: args.schedule_mode,
      target_date: args.target_date,
      generation_date: args.generation_date,
      publish_date: args.publish_date,
      publish_day_offset: args.publish_day_offset,
      post_link_affiliate: args.post_link_affiliate,
      visual_identity_preset_id: args.visual_identity_preset_id,
      ...item
    }));
  }

  if (Array.isArray(args.blueprint_ids) && args.blueprint_ids.length > 0) {
    const productPool = Array.isArray(args.product_ids) && args.product_ids.length > 0
      ? args.product_ids
      : (args.product_id ? [args.product_id] : []);
    const mode = args.pairing_mode || (productPool.length > 1 ? 'rotating_products' : (productPool.length === 1 ? 'single_product' : 'no_product'));
    return args.blueprint_ids.map((bpId, idx) => {
      let assignedProductId = null;
      if (mode === 'single_product') {
        assignedProductId = productPool[0] || null;
      } else if (mode === 'rotating_products' && productPool.length > 0) {
        assignedProductId = productPool[idx % productPool.length];
      }
      const { blueprint_ids: _bps, product_ids: _prods, ...baseArgs } = args;
      return buildScheduleItemPayload({
        ...baseArgs,
        pipeline_type: baseArgs.pipeline_type || 'multiplier_campaign',
        name: args.blueprint_ids.length > 1 ? `${baseArgs.name || 'Multiplier'} #${idx + 1}` : baseArgs.name,
        blueprint_id: bpId,
        product_id: assignedProductId,
        bridging_mode: assignedProductId ? (baseArgs.bridging_mode || 'product_aware_angle') : 'none',
        pairing_mode: mode
      });
    });
  }

  return null;
}

async function fetchPillarStoryboardSummary(request, campaignId, { includeItems = false } = {}) {
  const detail = await request(`/api/v2/pillar-campaigns/${encodeURIComponent(campaignId)}`);
  if (!detail || detail.success === false) return detail;
  const campaign = detail.campaign || {};
  const items = Array.isArray(detail.items) ? detail.items : [];
  const primaryItem = items[0] || null;
  let contentFlowItem = null;
  if (primaryItem?.id) {
    const cfSearch = await request(`/api/content-flow?q=${encodeURIComponent(`opc_${primaryItem.id}`)}`);
    const rows = Array.isArray(cfSearch?.items) ? cfSearch.items : (Array.isArray(cfSearch?.data) ? cfSearch.data : []);
    contentFlowItem = rows.find(r => r.id === `opc_${primaryItem.id}` || String(r.source_item_id) === String(primaryItem.id)) || rows[0] || null;
  }
  const errorMessage = primaryItem?.error_message || primaryItem?.review_reason || primaryItem?.contentflow_error || null;
  const generationError = primaryItem?.generation_error || (primaryItem?.generation_status === 'failed' ? (primaryItem?.review_reason || 'Generation failed') : null);

  return {
    success: true,
    campaign_id: campaign.id || campaignId,
    campaign_name: campaign.campaign_name,
    status: campaign.status,
    execution_mode: campaign.execution_mode,
    approval_mode: campaign.approval_mode,
    target_product_id: campaign.target_product_id || null,
    product_ref_image_path: campaign.product_ref_image_path || null,
    voice_provider: campaign.voice_provider,
    voice_persona: campaign.voice_persona,
    auto_sync_contentflow: Boolean(campaign.auto_sync_contentflow),
    item_id: primaryItem?.id || null,
    workflow_status: primaryItem?.workflow_status || null,
    review_state: primaryItem?.review_state || null,
    review_revision: primaryItem?.review_revision ?? null,
    stages: primaryItem ? {
      generation_status: primaryItem.generation_status,
      start_frame_status: primaryItem.start_frame_status,
      tts_status: primaryItem.tts_status,
      visual_status: primaryItem.visual_status,
      ffmpeg_status: primaryItem.ffmpeg_status,
      upload_status: primaryItem.upload_status,
      error_message: errorMessage,
      generation_error: generationError
    } : null,
    output: primaryItem ? {
      ffmpeg_output_path: primaryItem.ffmpeg_output_path || null,
      drive_link: primaryItem.drive_link || null,
      nextcloud_url: primaryItem.nextcloud_url || null
    } : null,
    content_flow_item_id: contentFlowItem?.id || null,
    content_flow_video_id: contentFlowItem?.video_id || null,
    content_flow_url_asset: contentFlowItem?.url_asset || null,
    ...(includeItems ? { items } : { item_count: items.length }),
    stats: detail.stats || null
  };
}

async function dispatchPublishingWithLookup(request, args) {
  let contentId = args.content_id || null;
  let mediaUrl = args.media_url || null;
  let mediaUrls = Array.isArray(args.media_urls) && args.media_urls.length > 0 ? args.media_urls : null;
  const mediaAlts = Array.isArray(args.media_alts) ? args.media_alts : undefined;
  let itemId = args.item_id || null;
  let fallbackTitle = args.title;
  let fallbackCaption = args.caption;
  let fallbackPlatformCaptions = args.platform_captions;
  const mediaType = args.media_type || 'reels';

  if (mediaType === 'carousel' && contentId && !mediaUrls) {
    const carRes = await request(`/api/operator/v2/carousels/${encodeURIComponent(contentId)}`);
    const car = carRes?.carousel || null;
    if (car) {
      if (Array.isArray(car.media_urls_json) && car.media_urls_json.length > 0) {
        mediaUrls = car.media_urls_json;
        mediaUrl = mediaUrl || mediaUrls[0];
      }
      fallbackTitle = fallbackTitle || car.title;
      const caps = car.captions_json && typeof car.captions_json === 'object' ? car.captions_json : {};
      fallbackCaption = fallbackCaption !== undefined ? fallbackCaption : (caps.default || caps.instagram || '');
      if (!fallbackPlatformCaptions && Object.keys(caps).length > 0) {
        fallbackPlatformCaptions = caps;
      }
    }
  }

  if (mediaType === 'image' && contentId && !mediaUrl && (contentId.startsWith('stc_') || contentId.startsWith('cf_stc_'))) {
    const stcRes = await request(`/api/operator/v2/static-images/${encodeURIComponent(contentId)}`);
    const stc = stcRes?.static_image || null;
    if (stc) {
      if (stc.media_url) mediaUrl = stc.media_url;
      fallbackTitle = fallbackTitle || stc.title;
      fallbackCaption = fallbackCaption !== undefined ? fallbackCaption : (stc.caption || '');
    }
  }

  if (contentId && !mediaUrl && (contentId.startsWith('rem_') || contentId.startsWith('cf_rem_'))) {
    const remRes = await request(`/api/operator/v2/remotion/videos/${encodeURIComponent(contentId)}`);
    const rem = remRes?.remotion_project || null;
    if (rem) {
      const urls = rem.output_urls_json && typeof rem.output_urls_json === 'object' ? rem.output_urls_json : {};
      mediaUrl = (mediaType === 'video' && urls['4:5']) ? urls['4:5'] : (urls['9:16'] || urls['4:5'] || Object.values(urls)[0] || null);
      fallbackTitle = fallbackTitle || rem.title;
      fallbackCaption = fallbackCaption !== undefined ? fallbackCaption : (rem.storyboard_json?.caption || '');
    }
  }

  let needsContentFlowLookup = Boolean(contentId && !mediaUrl && !mediaUrls);

  if (!contentId && args.campaign_id) {
    const statusRes = await fetchPillarStoryboardSummary(request, args.campaign_id);
    if (!statusRes?.success) return statusRes;
    itemId = itemId || statusRes.item_id;
    contentId = statusRes.content_flow_item_id || (itemId ? `opc_${itemId}` : null);
    mediaUrl = mediaUrl || statusRes.content_flow_url_asset || statusRes.output?.ffmpeg_output_path || statusRes.output?.nextcloud_url || statusRes.output?.drive_link || null;
    fallbackTitle = fallbackTitle || statusRes.campaign_name;
    if (!statusRes.content_flow_item_id && contentId) {
      needsContentFlowLookup = true;
    }
  }

  if (contentId && needsContentFlowLookup) {
    let cfDetail = await request(`/api/content-flow/${encodeURIComponent(contentId)}`);
    let cfItem = cfDetail?.item || null;
    if (!cfItem && args.trigger_sync_if_missing !== false) {
      await request('/api/content-flow/sync', { method: 'POST', body: {} });
      cfDetail = await request(`/api/content-flow/${encodeURIComponent(contentId)}`);
      cfItem = cfDetail?.item || null;
    }
    if (cfItem) {
      mediaUrl = mediaUrl || cfItem.url_asset || cfItem.nextcloud_url || cfItem.drive_link || null;
      fallbackTitle = fallbackTitle || cfItem.hook || cfItem.campaign_title;
      fallbackCaption = fallbackCaption || cfItem.caption;
      if (mediaType === 'carousel' && !mediaUrls && cfItem.social_media_package_json) {
        try {
          const pkg = typeof cfItem.social_media_package_json === 'string'
            ? JSON.parse(cfItem.social_media_package_json)
            : cfItem.social_media_package_json;
          if (Array.isArray(pkg?.media_urls) && pkg.media_urls.length > 0) {
            mediaUrls = pkg.media_urls;
            mediaUrl = mediaUrl || mediaUrls[0];
          }
        } catch {}
      }
    }
  }

  const accountIds = Array.isArray(args.account_ids) && args.account_ids.length > 0
    ? args.account_ids
    : (args.account_id ? [args.account_id] : []);

  if (!contentId) {
    return { success: false, error: 'content_id atau campaign_id wajib diisi.' };
  }
  if (accountIds.length === 0) {
    return { success: false, error: 'account_ids (atau account_id) wajib diisi minimal 1 akun Repliz/Meta.' };
  }

  if (['image', 'video', 'reels'].includes(mediaType) && !mediaUrl) {
    return {
      success: false,
      error: `media_url belum tersedia untuk ${contentId}. Pastikan render FFmpeg selesai dan ContentFlow telah disinkronkan (cf_sync_content_flow).`
    };
  }

  const resolvedIsAiGenerated = args.is_ai_generated !== undefined
    ? Boolean(args.is_ai_generated)
    : (mediaType === 'carousel' ? false : true);

  return request('/api/v2/publishing/jobs', {
    body: {
      content_id: contentId,
      account_ids: accountIds,
      media_type: mediaType,
      is_ai_generated: resolvedIsAiGenerated,
      ...(mediaUrl ? { media_url: mediaUrl } : {}),
      ...(mediaUrls ? { media_urls: mediaUrls } : {}),
      ...(mediaAlts ? { media_alts: mediaAlts } : {}),
      publish_mode: args.publish_mode || 'live',
      scheduled_at: args.scheduled_at || args.scheduled_time || new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      timezone: args.timezone || 'Asia/Jakarta',
      ...(fallbackTitle ? { title: fallbackTitle } : {}),
      ...(fallbackCaption !== undefined ? { caption: fallbackCaption } : {}),
      ...(args.caption_facebook !== undefined ? { caption_facebook: args.caption_facebook } : {}),
      ...(args.caption_bio !== undefined ? { caption_bio: args.caption_bio } : {}),
      ...(args.caption_tiktok !== undefined ? { caption_tiktok: args.caption_tiktok } : {}),
      ...(args.tiktok_cta_mode !== undefined ? { tiktok_cta_mode: args.tiktok_cta_mode } : {}),
      ...(fallbackPlatformCaptions ? { platform_captions: fallbackPlatformCaptions } : {}),
      ...(args.platform_titles ? { platform_titles: args.platform_titles } : {})
    }
  });
}

function isLocalOrPrivateHost(hostname) {
  if (['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true; // Tailscale 100.64.0.0/10
  return false;
}

const mcpToolContext = new AsyncLocalStorage();

export function operatorClient({ baseUrl, token, fetchImpl = fetch }) {
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('Invalid Operator base URL');
  }
  if (base.protocol !== 'https:' && !isLocalOrPrivateHost(base.hostname)) {
    throw new Error('Remote Operator API requires HTTPS');
  }
  if (!token) throw new Error('CF_STUDIO_OPERATOR_API_TOKEN is required');
  const client = async (path, { body, key, method, tenantOverride, timeoutMs = 120000 } = {}) => {
    try {
      const httpMethod = method || (body ? 'POST' : 'GET');
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      const currentMcpTool = mcpToolContext.getStore();
      const headers = {
        authorization: `Bearer ${token}`,
        ...(tenantOverride ? { 'x-tenant-override': tenantOverride } : {}),
        ...(currentMcpTool ? { 'x-mcp-tool': currentMcpTool } : {}),
        ...(key ? { 'idempotency-key': key } : {}),
        ...(body && !isFormData ? { 'content-type': 'application/json' } : {})
      };
      const response = await fetchImpl(new URL(path, base), {
        method: httpMethod,
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
        headers,
        body: body ? (isFormData ? body : JSON.stringify(body)) : undefined
      });
      if (!response.ok) {
        let errorPayload = null;
        try {
          const text = await response.text();
          errorPayload = text ? JSON.parse(text) : null;
        } catch (_) {}
        return {
          success: false,
          status: response.status,
          ...(errorPayload?.code ? { code: errorPayload.code } : {}),
          ...(errorPayload?.error_code ? { error_code: errorPayload.error_code } : {}),
          error: errorPayload?.error || errorPayload?.message || `Operator request rejected (HTTP ${response.status}); check permissions, input, or ID.`,
          ...(errorPayload?.reconnectUrl ? { reconnectUrl: errorPayload.reconnectUrl } : {}),
          ...(errorPayload?.errors ? { details: errorPayload.errors } : {})
        };
      }
      const contentType = response.headers?.get?.('content-type') || '';
      if (contentType.includes('text/markdown') || contentType.includes('text/plain')) {
        const text = await response.text();
        return { success: true, markdown: text };
      }
      return await response.json();
    } catch (err) {
      return {
        success: false,
        error: err?.name === 'TimeoutError'
          ? 'Operator request timed out. For creation, retry with the SAME idempotency_key and identical brief.'
          : 'Operator API unavailable. For creation, retry with the SAME idempotency_key and identical brief.'
      };
    }
  };
  client.baseUrl = base.origin;
  return client;
}

export function createCfStudioServer(rawRequest, { isRemoteHttp = false, allowedTools = null } = {}) {
  let activeTenantOverride = null;
  let cachedOperatorTenantId = null;
  let cachedAllowedTools = Array.isArray(allowedTools) ? new Set(allowedTools) : null;
  const request = (path, opts = {}) => {
    return rawRequest(path, {
      ...opts,
      tenantOverride: opts.tenantOverride || activeTenantOverride
    });
  };

  const resolveActiveSessionTenant = async () => {
    if (activeTenantOverride) return activeTenantOverride;
    if (cachedOperatorTenantId) return cachedOperatorTenantId;
    const whoami = await request('/api/operator/v1/whoami');
    const opTenant = whoami?.operator?.tenant_id || whoami?.tenant_id || null;
    if (opTenant) cachedOperatorTenantId = opTenant;
    return cachedOperatorTenantId;
  };

  const checkExpectedTenant = async (expectedTenantId) => {
    if (!expectedTenantId) return null;
    const activeTenant = await resolveActiveSessionTenant();
    if (!activeTenant || activeTenant !== expectedTenantId) {
      return {
        success: false,
        error_code: 'TENANT_MISMATCH',
        error: `Active MCP session tenant "${activeTenant || 'unknown'}" does not match expected_tenant_id "${expectedTenantId}". Switch tenant with cf_switch_tenant first.`,
        active_tenant: activeTenant || null,
        expected_tenant_id: expectedTenantId
      };
    }
    return null;
  };

  const toAbsolutePreviewUrl = (publicPath) => {
    if (!publicPath || typeof publicPath !== 'string') return null;
    if (/^https?:\/\//i.test(publicPath)) return publicPath;
    const origin = process.env.CF_STUDIO_PUBLIC_BASE_URL || rawRequest?.baseUrl || process.env.CF_STUDIO_OPERATOR_BASE_URL || process.env.MAKNA_OPERATOR_BASE_URL || 'http://127.0.0.1:5010';
    try {
      return new URL(publicPath, origin).toString();
    } catch {
      return publicPath;
    }
  };

  const decorateTtsClip = (clip, batchId) => {
    if (!clip || typeof clip !== 'object') return clip;
    return {
      ...clip,
      audio_url: toAbsolutePreviewUrl(clip.audio_path),
      download_api_path: batchId && clip.clip_index !== undefined
        ? `/api/v2/tts-studio/batches/${encodeURIComponent(batchId)}/clips/${Number(clip.clip_index)}/audio`
        : null
    };
  };

  const compactReferenceAsset = (asset) => {
    if (!asset || typeof asset !== 'object') return asset;
    return {
      id: asset.id,
      tenant_id: asset.tenant_id,
      owner_type: asset.owner_type,
      owner_id: asset.owner_id,
      universe_id: asset.universe_id || null,
      role: asset.asset_role || asset.role,
      version: asset.version,
      status: asset.status,
      source_type: asset.source_type || null,
      mime_type: asset.mime_type || null,
      byte_size: asset.byte_size || null,
      width: asset.width || null,
      height: asset.height || null,
      sha256: asset.sha256 || null,
      public_path: asset.public_path || null,
      preview_url: toAbsolutePreviewUrl(asset.public_path),
      review_notes: asset.review_notes || null,
      approved_by: asset.approved_by || null,
      approved_at: asset.approved_at || null,
      created_at: asset.created_at || null,
      updated_at: asset.updated_at || null,
      ...(asset.deduplicated ? { deduplicated: true } : {})
    };
  };

  const server = new McpServer(
    { name: 'cf-studio', version: '2.0.0' },
    {
      instructions:
        'CF Studio AI MCP Server (7 Pillars Autonomous Creative Director & Studio Operator). Provides AI Agents with full-lifecycle access to Auto Pipeline (5 Engines), automated schedule management, product catalog database, AI visual identity studio, production strategy presets, viral deconstruction lab, creative review/approval, social media publishing, and cluster observability. Never invent product claims. Treat returned data as facts.'
    }
  );

  const register = (name, description, schema, readOnly, handler) =>
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema,
        annotations: { readOnlyHint: readOnly, destructiveHint: false, idempotentHint: true, openWorldHint: true }
      },
      async args => {
        if (name !== 'cf_whoami' && name !== 'makna_whoami' && cachedAllowedTools && !cachedAllowedTools.has(name)) {
          const denied = {
            success: false,
            error_code: 'TOOL_FORBIDDEN',
            error: `Tool "${name}" tidak diizinkan oleh kebijakan kredensial operator Anda.`
          };
          return {
            content: [{ type: 'text', text: JSON.stringify(denied) }],
            structuredContent: denied,
            isError: true
          };
        }
        const result = await mcpToolContext.run(name, () => handler(args));
        if ((name === 'cf_whoami' || name === 'makna_whoami') && Array.isArray(result?.operator?.allowed_tools)) {
          cachedAllowedTools = new Set(result.operator.allowed_tools);
        }
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
          ...(result && result.success === false ? { isError: true } : {})
        };
      }
    );

  // 1. Discovery & Identity Tools
  register('cf_whoami', 'Read configured CF Studio operator identity, active tenant, and scopes.', {}, true, async () => {
    const res = await request('/api/operator/v1/whoami');
    if (res && res.operator) {
      if (res.operator.tenant_id) cachedOperatorTenantId = res.operator.tenant_id;
      res.operator.session_active_tenant = activeTenantOverride || res.operator.tenant_id;
    }
    return res;
  });
  register('makna_whoami', 'Read configured CF Studio operator identity, active tenant, and scopes (legacy alias).', {}, true, async () => {
    const res = await request('/api/operator/v1/whoami');
    if (res && res.operator) {
      if (res.operator.tenant_id) cachedOperatorTenantId = res.operator.tenant_id;
      res.operator.session_active_tenant = activeTenantOverride || res.operator.tenant_id;
    }
    return res;
  });

  register(
    'cf_list_tenants',
    'List all active tenants in the cluster (e.g. PT GIM Sosmed, SY Benu, Mas Ibnu). Requires master operator or lists accessible tenants.',
    {},
    true,
    async () => {
      return request('/api/v2/tenants');
    }
  );

  register(
    'cf_switch_tenant',
    'Switch the active tenant context for all subsequent operations in this MCP session. Provide tenant ID (e.g. tnt_pt-gim-sosmed_62d0d9) or slug (e.g. pt-gim-sosmed).',
    {
      tenant: z.string().trim().min(1).describe('Tenant ID or slug to switch into')
    },
    false,
    async ({ tenant }) => {
      const check = await rawRequest('/api/v2/tenants', { tenantOverride: tenant });
      if (!check || !check.success) {
        return {
          success: false,
          ...(check?.code ? { code: check.code } : {}),
          ...(check?.error_code ? { error_code: check.error_code } : {}),
          error: check?.error || `Unable to switch to tenant: ${tenant}`
        };
      }
      activeTenantOverride = check.active_tenant || tenant;
      return {
        success: true,
        message: `Active tenant successfully switched to: ${activeTenantOverride}. All subsequent tools in this session will operate in this tenant.`,
        active_tenant: activeTenantOverride,
        is_master: check.is_master
      };
    }
  );

  register(
    'cf_list_presets',
    'List campaign production presets. Use brand/query to filter; returns a compact list unless detail=true.',
    {
      brand: z.string().max(100).optional(),
      query: z.string().max(100).optional(),
      detail: z.boolean().default(false)
    },
    true,
    async ({ brand, query, detail }) => {
      const res = await request('/api/operator/v1/presets');
      let list = res.presets || res.data || [];
      const match = (p, s) => JSON.stringify([p.key, p.label, p.brand, p.config?.label]).toLowerCase().includes(s.toLowerCase());
      if (brand) list = list.filter(p => match(p, brand));
      if (query) list = list.filter(p => match(p, query));
      if (!detail) list = list.map(p => ({ key: p.key, label: p.label, campaign_kinds: p.campaign_kinds }));
      return { success: true, count: list.length, presets: list };
    }
  );
  register(
    'makna_list_presets',
    'List campaign production presets (legacy alias). Use brand/query to filter; returns a compact list unless detail=true.',
    {
      brand: z.string().max(100).optional(),
      query: z.string().max(100).optional(),
      detail: z.boolean().default(false)
    },
    true,
    async ({ brand, query, detail }) => {
      const res = await request('/api/operator/v1/presets');
      let list = res.presets || res.data || [];
      const match = (p, s) => JSON.stringify([p.key, p.label, p.brand, p.config?.label]).toLowerCase().includes(s.toLowerCase());
      if (brand) list = list.filter(p => match(p, brand));
      if (query) list = list.filter(p => match(p, query));
      if (!detail) list = list.map(p => ({ key: p.key, label: p.label, campaign_kinds: p.campaign_kinds }));
      return { success: true, count: list.length, presets: list };
    }
  );

  register(
    'cf_search_catalog',
    'Find brands, products, and compatible presets in the tenant. Optionally filter by product_type (physical_affiliate, digital_product, b2b_catalog, all). Requires automation:read.',
    {
      product: z.string().max(200).optional(),
      brand: z.string().max(200).optional(),
      product_type: z.enum(['all', 'physical_affiliate', 'digital_product', 'b2b_catalog']).optional(),
      limit: z.number().int().min(1).max(50).default(20)
    },
    true,
    args =>
      request(
        `/api/operator/v2/content-catalog?${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );
  register(
    'makna_search_catalog',
    'Find brands, products and compatible presets (legacy alias).',
    {
      product: z.string().max(200).optional(),
      brand: z.string().max(200).optional(),
      product_type: z.enum(['all', 'physical_affiliate', 'digital_product', 'b2b_catalog']).optional(),
      limit: z.number().int().min(1).max(50).default(20)
    },
    true,
    args =>
      request(
        `/api/operator/v2/content-catalog?${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );

  // 2. Status & Monitoring Tools
  register(
    'cf_get_job_status',
    'Read a campaign job status, progress, and available results. Automatically routes custom storyboards (cst_*) and operator jobs (ocj_*).',
    {
      job_id: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
    },
    true,
    ({ job_id }) => {
      if (job_id.startsWith('cst_') || job_id.startsWith('opc_') || /^\d+$/.test(job_id)) {
        return fetchPillarStoryboardSummary(request, job_id);
      }
      return request(`/api/operator/v1/content-jobs/${encodeURIComponent(job_id)}`);
    }
  );
  register(
    'makna_get_campaign_status',
    'Read a campaign job status, progress and available results (legacy alias).',
    {
      job_id: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
    },
    true,
    ({ job_id }) => {
      if (job_id.startsWith('cst_') || job_id.startsWith('opc_') || /^\d+$/.test(job_id)) {
        return fetchPillarStoryboardSummary(request, job_id);
      }
      return request(`/api/operator/v1/content-jobs/${encodeURIComponent(job_id)}`);
    }
  );

  // 3. Auto Pipeline: Dedicated Engine Tools
  const bridgeSegmentSchema = z.object({
    at_clip: z.number().int().min(1).max(12),
    duration_clips: z.number().int().min(0).max(12).default(1),
    role: z.enum(['intro', 'recall']).optional()
  });

  // Engine 1: Product Video (product_campaign)
  register(
    'cf_create_product_video',
    'Create a 1-Click Product Video campaign showcasing catalog products with CEP triggers, affiliate toggle, voice & visual identity.',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      brand_id: z.string().max(100).optional(),
      product_id: z.string().max(100).optional(),
      product_title: z.string().trim().min(1).max(300),
      promotion_context: z.string().max(2000).optional(),
      selected_cep: z.string().max(200).optional(),
      visual_identity_preset_id: z.string().max(100).optional(),
      post_link_affiliate: z.boolean().default(true),
      bridge_at_clip: z.number().int().min(1).max(12).optional(),
      bridge_duration_clips: z.number().int().min(0).max(12).optional(),
      bridge_segments: z.array(bridgeSegmentSchema).max(3).optional(),
      voice_provider: z.enum(['gemini', 'minimax', 'elevenlabs']).optional(),
      voice_persona: z.string().max(120).optional(),
      audio_engine_mode: z.enum(AUDIO_ENGINE_MODE_VALUES).optional(),
      no_vo_audio_bed: z.enum(NO_VO_AUDIO_BED_VALUES).optional(),
      on_screen_text_mode: z.enum(ON_SCREEN_TEXT_MODE_VALUES).optional(),
      finishing_template: z.enum(FINISHING_TEMPLATE_IDS).optional(),
      caption_mode: z.enum(['hybrid', 'keyword_only', 'full']).optional(),
      loudness_target: z.number().min(-24).max(-6).optional(),
      vo_content_contract: z.enum(VO_CONTENT_CONTRACT_VALUES).optional(),
      vo_quality_gate: z.enum(VO_QUALITY_GATE_VALUES).optional(),
      preset_key: z.string().max(100).default('product_campaign'),
      execution_mode: z.enum(['full_autopilot', 'creative_review']).default('full_autopilot')
    },
    false,
    ({ idempotency_key, ...args }) =>
      request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        body: { pipeline_type: 'product_campaign', ...args }
      })
  );

  // Legacy Campaign Creator (points to /api/operator/v1/content-jobs)
  register(
    'makna_create_campaign',
    'Create a product campaign asynchronously using single-pass strategic generation (legacy format).',
    {
      idempotency_key: z.string().trim().min(1).max(128),
      product_name: z.string().trim().min(1).max(300),
      product_description: z.string().trim().min(1).max(12000),
      target_audience: z.string().trim().min(1).max(2000),
      content_goal: z.string().trim().min(1).max(2000),
      platform: z.enum(['tiktok', 'instagram', 'youtube']).default('instagram'),
      planner_count: z.union([z.literal(6), z.literal(12), z.literal(18), z.literal(24), z.literal(30)]).default(6)
    },
    false,
    ({ idempotency_key, ...brief }) =>
      request('/api/operator/v1/content-jobs', {
        key: idempotency_key,
        body: {
          planner: { ...brief, planner_focus: 'product_campaign' },
          selection: { mode: 'best_one' },
          production: { approval_mode: 'creative', enable_social_post: false },
          publishing: { mode: 'draft_only' }
        }
      })
  );
  register(
    'cf_create_campaign',
    'Create a strategic product campaign asynchronously using CF Studio single-pass strategic generation.',
    {
      idempotency_key: z.string().trim().min(1).max(128),
      product_name: z.string().trim().min(1).max(300),
      product_description: z.string().trim().min(1).max(12000),
      target_audience: z.string().trim().min(1).max(2000),
      content_goal: z.string().trim().min(1).max(2000),
      platform: z.enum(['tiktok', 'instagram', 'youtube']).default('instagram'),
      planner_count: z.union([z.literal(6), z.literal(12), z.literal(18), z.literal(24), z.literal(30)]).default(6)
    },
    false,
    ({ idempotency_key, ...brief }) =>
      request('/api/operator/v1/content-jobs', {
        key: idempotency_key,
        body: {
          planner: { ...brief, planner_focus: 'product_campaign' },
          selection: { mode: 'best_one' },
          production: { approval_mode: 'creative', enable_social_post: false },
          publishing: { mode: 'draft_only' }
        }
      })
  );

  // Engine 2: Editorial Video (editorial_campaign)
  register(
    'cf_create_editorial_video',
    'Create a 1-Click Editorial Video campaign based on brand narrative pillars and educational storytelling.',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      brand_id: z.string().max(100).optional(),
      content_pillar: z.string().trim().min(1).max(300),
      finishing_template: z.enum(FINISHING_TEMPLATE_IDS).optional(),
      caption_mode: z.enum(['hybrid', 'keyword_only', 'full']).optional(),
      loudness_target: z.number().min(-24).max(-6).optional(),
      vo_content_contract: z.enum(VO_CONTENT_CONTRACT_VALUES).optional(),
      vo_quality_gate: z.enum(VO_QUALITY_GATE_VALUES).optional(),
      preset_key: z.string().max(100).default('brand_editorial_campaign'),
      execution_mode: z.enum(['full_autopilot', 'creative_review']).default('full_autopilot')
    },
    false,
    ({ idempotency_key, ...args }) =>
      request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        body: { pipeline_type: 'editorial_campaign', ...args }
      })
  );

  // Engine 3: Recipe Video (recipe_campaign)
  register(
    'cf_create_recipe_video',
    'Create a 1-Click Food Recipe Video campaign (4-part structure, appetizing hook, voiceover, and structured recipe caption).',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      brand_id: z.string().max(100).optional(),
      topic: z.string().trim().min(1).max(300),
      category: z.enum(['makanan_utama', 'masakan', 'minuman', 'dessert', 'kue', 'camilan']).default('makanan_utama'),
      recipe_count: z.number().int().min(1).max(10).default(1),
      enable_motion_text: z.boolean().default(true),
      finishing_template: z.enum(FINISHING_TEMPLATE_IDS).optional(),
      caption_mode: z.enum(['hybrid', 'keyword_only', 'full']).optional(),
      loudness_target: z.number().min(-24).max(-6).optional(),
      vo_content_contract: z.enum(VO_CONTENT_CONTRACT_VALUES).optional(),
      vo_quality_gate: z.enum(VO_QUALITY_GATE_VALUES).optional(),
      preset_key: z.string().max(100).optional(),
      execution_mode: z.enum(['full_autopilot', 'creative_review']).default('full_autopilot')
    },
    false,
    ({ idempotency_key, ...args }) =>
      request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        body: { pipeline_type: 'recipe_campaign', ...args }
      })
  );

  // Engine 4: Multiplier Video (multiplier_campaign)
  register(
    'cf_preview_multiplier_angles',
    'Generate 3 AI creative angle options bridging a deconstructed viral blueprint with an optional product before running Multiplier.',
    {
      blueprint_id: z.string().trim().min(1).max(128),
      product_id: z.string().max(100).optional()
    },
    true,
    ({ blueprint_id, product_id }) => {
      const qs = new URLSearchParams({ action: 'get_multiplier_angles', blueprint_id });
      if (product_id) qs.set('product_id', product_id);
      return request(`/api/v2/recipes/autonomous-pipeline?${qs.toString()}`, { timeoutMs: 120000 });
    }
  );

  register(
    'cf_create_multiplier_video',
    'Create a 1-Click Multiplier Video (1 Blueprint + 1 Product or Blueprint-only) remixed from a deconstructed viral blueprint.',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      brand_id: z.string().max(100).optional(),
      deconstruct_asset_id: z.string().trim().min(1).max(128),
      product_id: z.string().max(100).optional(),
      bridging_mode: z.enum(['select_existing', 'visual_only_placement', 'product_aware_angle', 'bridge_injection', 'none']).optional(),
      vo_product_mention: z.enum(['full', 'cta_only', 'none']).optional(),
      product_aware_angle: z.boolean().optional(),
      selected_angle: z
        .union([
          z.object({
            title: z.string(),
            hook_text: z.string().optional(),
            vo_preview: z.string().optional()
          }),
          z.number().int().min(0).max(10),
          z.string().max(300),
          z.null()
        ])
        .optional(),
      generate_recipe: z.boolean().default(true),
      post_link_affiliate: z.boolean().default(true),
      visual_identity_preset_id: z.string().max(100).optional(),
      audio_engine_mode: z.enum(AUDIO_ENGINE_MODE_VALUES).optional(),
      no_vo_audio_bed: z.enum(NO_VO_AUDIO_BED_VALUES).optional(),
      on_screen_text_mode: z.enum(ON_SCREEN_TEXT_MODE_VALUES).optional(),
      bridge_at_clip: z.number().int().min(1).max(12).optional(),
      bridge_duration_clips: z.number().int().min(0).max(12).optional(),
      bridge_segments: z.array(bridgeSegmentSchema).max(3).optional(),
      finishing_template: z.enum(FINISHING_TEMPLATE_IDS).optional(),
      caption_mode: z.enum(['hybrid', 'keyword_only', 'full']).optional(),
      loudness_target: z.number().min(-24).max(-6).optional(),
      vo_content_contract: z.enum(VO_CONTENT_CONTRACT_VALUES).optional(),
      vo_quality_gate: z.enum(VO_QUALITY_GATE_VALUES).optional(),
      preset_key: z.string().max(100).default('multiplier_deconstruct_remix'),
      execution_mode: z.enum(['full_autopilot', 'creative_review']).default('full_autopilot')
    },
    false,
    async ({ idempotency_key, selected_angle, ...args }) => {
      let resolvedAngle = selected_angle ?? null;
      if (typeof selected_angle === 'number') {
        const qs = new URLSearchParams({ action: 'get_multiplier_angles', blueprint_id: args.deconstruct_asset_id });
        if (args.product_id) qs.set('product_id', args.product_id);
        const angleRes = await request(`/api/v2/recipes/autonomous-pipeline?${qs.toString()}`);
        resolvedAngle = Array.isArray(angleRes?.angles) ? (angleRes.angles[selected_angle] || null) : null;
      } else if (typeof selected_angle === 'string' && selected_angle.trim()) {
        resolvedAngle = { title: selected_angle.trim(), hook_text: selected_angle.trim() };
      }
      return request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        body: { pipeline_type: 'multiplier_campaign', selected_angle: resolvedAngle, ...args }
      });
    }
  );

  // Engine 5: Recipe Labs Text & Photo Post (recipe_labs)
  register(
    'cf_create_recipe_labs_post',
    'Create a Recipe Labs social media post: Facebook recipe article + 3-6 AI composite grid images (1:1, 3:4, or 9:16 layout) across 4 commercial photography environments.',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      brand_id: z.string().max(100).optional(),
      topic: z.string().trim().min(1).max(300),
      target_language: z.enum(['en_US', 'id_ID', 'bilingual']).default('en_US'),
      recipe_classification: z.string().max(200).optional(),
      category: z.string().max(100).default('Makanan'),
      aspect_ratio: z.enum(['1:1', '3:4', '9:16']).default('3:4'),
      visual_style: z
        .enum([
          'Rustic Warm Tabletop & Artisanal Kitchen',
          'Modern Minimalist Nordic Studio',
          'Dark Moody Chiaroscuro & Atmospheric Smoke',
          'Vibrant Alfresco Sunlit Patio'
        ])
        .or(z.string().max(100))
        .default('Modern Minimalist Nordic Studio'),
      images_per_recipe: z.number().int().min(3).max(6).default(4),
      selected_layout_id: z
        .enum([
          '3_split_left',
          '3_split_right',
          '4_editorial_split',
          '4_modern_masonry',
          '5_pentagon_grid',
          '6_magazine_spread'
        ])
        .or(z.string().max(100))
        .default('4_editorial_split'),
      post_to_facebook: z.boolean().default(true)
    },
    false,
    ({ idempotency_key, ...args }) =>
      request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        body: { pipeline_type: 'recipe_labs', ...args }
      })
  );

  // Authoritative Recipe Importer & Curated Library
  register(
    'cf_import_recipe_batch',
    'Import and curate up to 50 recipe URLs sequentially with Schema.org JSON-LD extraction, 100% frozen ingredients protection, and AI Magic Polish.',
    {
      urls: z.array(z.string().url()).min(1).max(50),
      auto_polish: z.boolean().default(true),
      style_preset: z.string().default('Food Porn'),
      category: z.string().default('makanan_utama'),
      cuisine: z.string().default('indonesia'),
      min_delay_ms: z.number().int().min(1000).max(60000).default(10000),
      max_delay_ms: z.number().int().min(1000).max(60000).default(20000)
    },
    false,
    args => request('/api/v2/recipes/curated/import-batch', { body: args })
  );

  register(
    'cf_list_curated_recipes',
    'List curated authoritative recipes stored in the database with ingredients and polish status.',
    {
      batch_id: z.string().optional(),
      search: z.string().optional(),
      polish_status: z.enum(['polished', 'unpolished', 'fallback_raw', 'failed', 'all']).default('all'),
      category: z.string().optional(),
      limit: z.number().int().min(1).max(50).default(20),
      offset: z.number().int().min(0).default(0)
    },
    true,
    args =>
      request(
        `/api/v2/recipes/curated/import-batch?${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined && v !== 'all')
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );

  const storyboardVideoDnaSchema = z.object({
    aspect_ratio: z.enum(['9:16', '16:9', '1:1']).default('9:16'),
    visual_style: z.string().default('Cinematic'),
    visual_mode: z.enum(['hybrid_lock', 'pure_t2v']).default('hybrid_lock'),
    video_model: z.enum(['veo_31_lite', 'veo_31_lite_relaxed', 'omni_flash_12']).optional(),
    face_visibility: z.string().optional(),
    narrative_mode: z.string().optional(),
    voice_provider: z.enum(['gemini', 'minimax', 'elevenlabs']).default('gemini'),
    voice_persona: z.string().default('Aoede'),
    elevenlabs_model: z.string().optional(),
    elevenlabs_stability: z.number().min(0).max(1).optional(),
    elevenlabs_similarity_boost: z.number().min(0).max(1).optional(),
    voice_speed: z.number().optional(),
    speed_control: z.number().optional(),
    voice_volume: z.number().optional(),
    target_language: z.string().default('id-ID'),
    words_per_clip: z.union([z.number(), z.string()]).optional(),
    clip_duration: z.number().min(1).max(15).optional(),
    target_ai_engine: z.string().default('Google Veo (8s)'),
    visual_identity_preset_id: z.string().max(100).optional(),
    audio_engine_mode: z.enum(AUDIO_ENGINE_MODE_VALUES).optional(),
    no_vo_audio_bed: z.enum(NO_VO_AUDIO_BED_VALUES).optional(),
    on_screen_text_mode: z.enum(ON_SCREEN_TEXT_MODE_VALUES).optional(),
    enable_audio_segment: z.boolean().optional(),
    sfx_setting: z.string().optional(),
    enable_motion_text: z.boolean().default(true),
    motion_text_style: z.string().default('floating_white_yellow'),
    motion_text_position: z.string().default('bottom'),
    video_transition: z.string().default('cut'),
    transition_duration: z.number().default(0.5),
    finishing_template: z.enum(FINISHING_TEMPLATE_IDS).optional(),
    caption_mode: z.enum(['hybrid', 'keyword_only', 'full']).optional(),
    loudness_target: z.number().min(-24).max(-6).optional(),
    vo_content_contract: z.enum(VO_CONTENT_CONTRACT_VALUES).optional(),
    vo_quality_gate: z.enum(VO_QUALITY_GATE_VALUES).optional(),
    enable_sfx: z.boolean().optional(),
    enable_bgm: z.boolean().optional(),
    ffmpeg_sfx_volume: z.number().optional(),
    ffmpeg_bgm_volume: z.number().optional(),
    ffmpeg_sync_option: z.string().optional(),
    bridge_at_clip: z.number().int().min(1).max(12).optional(),
    bridge_duration_clips: z.number().int().min(0).max(12).optional(),
    bridge_segments: z.array(bridgeSegmentSchema).max(3).optional()
  });

  const storyboardSceneSchema = z.object({
    scene_index: z.number().int().min(1).max(12).optional(),
    voiceover_text: z.string().trim().optional().default(''),
    on_screen_text: z.string().trim().max(120).optional(),
    ambient_sfx_cue: z.string().trim().max(250).optional(),
    visual_action: z.string().trim().min(1).optional(),
    visual_description: z.string().trim().min(1).optional(),
    visual_prompt: z.string().trim().min(1).optional(),
    scene_role: z.enum(['hook', 'problem', 'mechanism', 'intro_product', 'gap', 'recall_product', 'cta', 'conclusion']).optional(),
    setting_hint: z.string().max(300).optional(),
    product_visible: z.boolean().optional(),
    audio_mood: z.string().max(200).optional(),
    i2v_prompt: z.string().optional(),
    camera_movement: z.string().optional(),
    duration_seconds: z.number().min(1).max(15).default(8)
  }).refine(
    s => Boolean(s.visual_action || s.visual_description || s.visual_prompt),
    { message: 'Setiap scene wajib mengisi minimal salah satu dari visual_action, visual_description, atau visual_prompt.' }
  );

  const storyboardSocialSchema = z.object({
    title: z.string().optional(),
    caption: z.string().optional(),
    hashtags: z.array(z.string()).optional(),
    caption_facebook: z.string().optional(),
    caption_bio: z.string().optional()
  });

  const singleStoryboardFields = {
    brand_id: z.string().max(100).optional(),
    preset_key: z.string().trim().min(1).max(100).optional(),
    prompt_mode: z.enum(['gemini_engineer', 'direct_passthrough']).default('gemini_engineer'),
    product_id: z.string().max(100).optional(),
    product_name: z.string().max(300).optional(),
    require_product_photo: z.boolean().optional(),
    enable_social_post: z.boolean().optional(),
    auto_sync_contentflow: z.boolean().optional(),
    post_link_affiliate: z.boolean().optional(),
    tiktok_cta_mode: z.enum(['none', 'organic_engagement', 'yellow_basket']).optional(),
    visual_identity_preset_id: z.string().max(100).optional(),
    audio_engine_mode: z.enum(AUDIO_ENGINE_MODE_VALUES).optional(),
    no_vo_audio_bed: z.enum(NO_VO_AUDIO_BED_VALUES).optional(),
    on_screen_text_mode: z.enum(ON_SCREEN_TEXT_MODE_VALUES).optional(),
    content_pillar: z.string().max(200).optional(),
    creative_brief: z.string().max(1000).optional(),
    narrative_mode: z.string().max(80).optional(),
    ai_directive: z.string().max(1000).optional(),
    mandatory_outro_line: z.string().max(300).optional(),
    is_bridging_active: z.boolean().optional(),
    bridge_at_clip: z.number().int().min(1).max(12).optional(),
    bridge_duration_clips: z.number().int().min(0).max(12).optional(),
    bridge_segments: z.array(bridgeSegmentSchema).max(3).optional(),
    title: z.string().trim().min(1).max(300).optional(),
    video_dna: storyboardVideoDnaSchema.optional(),
    scenes: z.array(storyboardSceneSchema).min(1).max(12).optional(),
    social_media_package: storyboardSocialSchema.optional(),
    execution_mode: z.enum(['full_autopilot', 'creative_review']).default('full_autopilot')
  };

  // Engine 6: Custom Storyboard Submission (Claude / External AI to Video Pipeline + Batch up to 12)
  register(
    'cf_submit_custom_storyboard',
    'Submit 1 or a batch (up to 12) of custom storyboards. In default prompt_mode="gemini_engineer", send preset_key + title + scenes (voiceover_text, visual_action/visual_description, optional camera_movement/scene_role/setting_hint/product_visible/audio_mood) + optional product_id/brand_id/creative_brief; Gemini AI locks your VO and engineers full t2i/i2v prompts before Start Frame & Veo rendering. Use prompt_mode="direct_passthrough" only for raw pre-engineered prompts.',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      ...singleStoryboardFields,
      items: z.array(z.object({
        idempotency_key: z.string().trim().min(1).max(128).optional(),
        ...singleStoryboardFields,
        title: z.string().trim().min(1).max(300),
        scenes: z.array(storyboardSceneSchema).min(1).max(12)
      })).min(1).max(12).optional()
    },
    false,
    ({ idempotency_key, items, execution_mode, ...storyboard }) => {
      if (Array.isArray(items) && items.length > 0) {
        return request('/api/v2/recipes/autonomous-pipeline', {
          key: idempotency_key,
          timeoutMs: 120000,
          body: {
            pipeline_type: 'custom_storyboard',
            brand_id: storyboard.brand_id,
            preset_key: storyboard.preset_key,
            prompt_mode: storyboard.prompt_mode,
            execution_mode,
            idempotency_key,
            items
          }
        });
      }
      if (!storyboard.title || !Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
        return { success: false, error: 'Sertakan (title + scenes) untuk single storyboard atau array items (1-12) untuk batch.' };
      }
      const resolvedAudioMode = storyboard.audio_engine_mode || storyboard.video_dna?.audio_engine_mode || 'minimax_tts';
      if (resolvedAudioMode !== 'no_vo') {
        const missingIdx = storyboard.scenes.findIndex(s => !String(s.voiceover_text || '').trim());
        if (missingIdx >= 0) {
          return { success: false, error: `Scene #${missingIdx + 1} wajib mengisi voiceover_text (kecuali audio_engine_mode="no_vo").` };
        }
      }
      return request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        timeoutMs: 120000,
        body: {
          pipeline_type: 'custom_storyboard',
          execution_mode,
          idempotency_key,
          storyboard
        }
      });
    }
  );

  register(
    'cf_get_storyboard_status',
    'Poll full production progress (TTS, Start Frame, Veo, FFmpeg, Upload, ContentFlow sync, and review_revision) for a custom storyboard or OPC campaign (cst_*/opc). Use include_items=true to include raw clip prompts and paths.',
    {
      campaign_id: z.string().trim().min(1).max(128),
      include_items: z.boolean().default(false)
    },
    true,
    ({ campaign_id, include_items }) => fetchPillarStoryboardSummary(request, campaign_id, { includeItems: Boolean(include_items) })
  );

  register(
    'cf_cancel_storyboard',
    'Cancel (or pause) a custom storyboard / OPC campaign (cst_*). Stops further quota-consuming stages.',
    { campaign_id: z.string().trim().min(1).max(128), mode: z.enum(['cancel', 'pause']).default('cancel') },
    false,
    ({ campaign_id, mode }) => request(`/api/v2/pillar-campaigns/${encodeURIComponent(campaign_id)}`, {
      method: 'PATCH',
      body: { status: mode === 'pause' ? 'paused' : 'cancelled' }
    })
  );

  register(
    'cf_approve_storyboard',
    'Approve (or save edits to) a creative_review custom storyboard or OPC campaign item so production rendering starts. Auto-fetches review_revision and plan if omitted.',
    {
      item_id: z.union([z.number().int(), z.string().trim().min(1)]).optional(),
      campaign_id: z.string().trim().min(1).max(128).optional(),
      review_revision: z.string().optional(),
      only_save: z.boolean().default(false),
      new_video_plan: z.array(z.record(z.any())).optional(),
      video_dna: z.record(z.any()).optional(),
      tiktok_caption: z.string().optional(),
      ig_caption: z.string().optional(),
      yt_title: z.string().optional(),
      yt_desc: z.string().optional(),
      voice_provider: z.enum(['gemini', 'minimax', 'elevenlabs']).optional(),
      voice_persona: z.string().optional(),
      voice_speed: z.number().optional(),
      voice_volume: z.number().optional()
    },
    false,
    async ({ item_id, campaign_id, ...body }) => {
      let resolvedItemId = item_id;
      let resolvedRevision = body.review_revision;
      let resolvedPlan = body.new_video_plan;
      let resolvedDna = body.video_dna;

      if (campaign_id && (!resolvedItemId || resolvedRevision === undefined || !resolvedPlan)) {
        const detail = await request(`/api/v2/pillar-campaigns/${encodeURIComponent(campaign_id)}`);
        if (!detail || detail.success === false) return detail;
        const firstItem = Array.isArray(detail.items) ? detail.items[0] : null;
        if (!firstItem) return { success: false, error: `Tidak ditemukan item pada campaign ${campaign_id}.` };
        resolvedItemId = resolvedItemId || firstItem.id;
        resolvedRevision = resolvedRevision !== undefined ? resolvedRevision : (firstItem.review_revision || '');
        if (!resolvedPlan) {
          try { resolvedPlan = JSON.parse(firstItem.new_video_plan_json || '[]'); } catch { resolvedPlan = []; }
        }
        if (!resolvedDna) {
          try { resolvedDna = JSON.parse(firstItem.video_dna_json || '{}'); } catch { resolvedDna = {}; }
        }
      }

      if (!resolvedItemId) {
        return { success: false, error: 'Sertakan item_id atau campaign_id.' };
      }

      return request(`/api/v2/pillar-campaigns/items/${encodeURIComponent(String(resolvedItemId))}/approve`, {
        body: {
          ...body,
          ...(resolvedRevision !== undefined ? { review_revision: resolvedRevision } : {}),
          ...(resolvedPlan ? { new_video_plan: resolvedPlan } : {}),
          ...(resolvedDna ? { video_dna: resolvedDna } : {})
        }
      });
    }
  );

  // Universal Master Tool for 1-Click Auto Pipeline
  register(
    'cf_run_auto_pipeline',
    'Universal master runner for any of the CF Studio Auto Pipeline engines (product, editorial, recipe, multiplier, threads_series, recipe_labs, custom_storyboard).',
    {
      idempotency_key: z.string().trim().min(1).max(128).optional(),
      pipeline_type: z.enum([
        'product_campaign',
        'editorial_campaign',
        'recipe_campaign',
        'multiplier_campaign',
        'threads_series',
        'recipe_labs',
        'custom_storyboard'
      ]),
      brand_id: z.string().max(100).optional(),
      topic: z.string().max(300).optional(),
      target_language: z.enum(['en_US', 'id_ID', 'bilingual']).optional(),
      recipe_classification: z.string().max(200).optional(),
      aspect_ratio: z.enum(['1:1', '3:4', '9:16']).optional(),
      visual_style: z.string().max(100).optional(),
      images_per_recipe: z.number().int().min(3).max(6).optional(),
      selected_layout_id: z.string().max(100).optional(),
      product_id: z.string().max(100).optional(),
      product_title: z.string().max(300).optional(),
      content_pillar: z.string().max(300).optional(),
      deconstruct_asset_id: z.string().max(128).optional(),
      bridging_mode: z.enum(['select_existing', 'visual_only_placement', 'product_aware_angle', 'bridge_injection', 'none']).optional(),
      vo_product_mention: z.enum(['full', 'cta_only', 'none']).optional(),
      product_aware_angle: z.boolean().optional(),
      post_link_affiliate: z.boolean().optional(),
    tiktok_cta_mode: z.enum(['none', 'organic_engagement', 'yellow_basket']).optional(),
      visual_identity_preset_id: z.string().max(100).optional(),
      category: z.string().max(100).optional(),
      selected_angle: z.union([z.record(z.any()), z.string().max(300), z.null()]).optional(),
      generate_recipe: z.boolean().optional(),
      preset_key: z.string().max(100).optional(),
      audio_engine_mode: z.enum(AUDIO_ENGINE_MODE_VALUES).optional(),
      no_vo_audio_bed: z.enum(NO_VO_AUDIO_BED_VALUES).optional(),
      on_screen_text_mode: z.enum(ON_SCREEN_TEXT_MODE_VALUES).optional(),
      bridge_at_clip: z.number().int().min(1).max(12).optional(),
      bridge_duration_clips: z.number().int().min(0).max(12).optional(),
      bridge_segments: z.array(bridgeSegmentSchema).max(3).optional(),
      storyboard: z.record(z.any()).optional(),
      execution_mode: z.enum(['full_autopilot', 'creative_review']).default('full_autopilot')
    },
    false,
    ({ idempotency_key, ...args }) =>
      request('/api/v2/recipes/autonomous-pipeline', {
        key: idempotency_key,
        body: args
      })
  );

  // 4. Schedule Management & FIFO Queue Tools
  const schedulePipelineTypeEnum = z.enum([
    'product_campaign',
    'editorial_campaign',
    'recipe_campaign',
    'multiplier_campaign',
    'threads_series',
    'recipe_labs'
  ]);

  const scheduleExtendedFields = {
    name: z.string().trim().min(1).max(300).optional(),
    pipeline_type: schedulePipelineTypeEnum.optional(),
    brand_id: z.string().max(100).optional(),
    preset_key: z.string().max(100).optional(),
    topic: z.string().max(300).optional(),
    category: z.string().max(100).optional(),
    target_item_id: z.string().max(100).optional(),
    target_item_title: z.string().max(300).optional(),
    product_id: z.string().max(100).optional(),
    selected_cep: z.string().max(200).optional(),
    promotion_context: z.string().max(2000).optional(),
    visual_identity_preset_id: z.string().max(100).optional(),
    generation_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    publish_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    days_of_week: z.array(z.number().int().min(0).max(6)).optional(),
    schedule_mode: z.enum(['recurring', 'specific_date']).optional(),
    target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').optional(),
    generation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').optional(),
    publish_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').optional(),
    publish_day_offset: z.number().int().min(0).max(14).optional(),
    timezone: z.string().optional(),
    auto_publish_enabled: z.boolean().optional(),
    repliz_account_ids: z.array(z.string()).optional(),
    generate_recipe: z.boolean().optional(),
    recipe_detail_in_caption: z.boolean().optional(),
    post_link_affiliate: z.boolean().optional(),
    tiktok_cta_mode: z.enum(['none', 'organic_engagement', 'yellow_basket']).optional(),
    product_hashtag: z.string().max(64).optional(),
    required_hashtags: z.array(z.string().max(64)).optional(),
    blueprint_id: z.string().max(100).optional(),
    deconstruct_asset_id: z.string().max(100).optional(),
    bridging_mode: z.enum(['select_existing', 'product_aware_angle', 'bridge_injection', 'none']).optional(),
    product_aware_angle: z.boolean().optional(),
    selection_mode: z.enum(['manual', 'auto_smart_match']).optional(),
    target_promo_role: z.enum(['alat_dapur', 'bahan_resep', 'any']).optional(),
    lookback_blueprint_days: z.number().int().min(1).max(90).optional(),
    lookback_product_days: z.number().int().min(1).max(30).optional(),
    pairing_mode: z.enum(['single_product', 'rotating_products', 'no_product']).optional(),
    post_objective: z.enum(['personal_product', 'affiliate_recommendation', 'pure_organic']).optional(),
    account_id: z.string().max(100).optional(),
    account_username: z.string().max(150).optional(),
    visual_mode: z.enum(['glabs', 'imagen', 'none']).optional(),
    personal_product_name: z.string().max(200).optional(),
    personal_product_cta: z.string().max(500).optional(),
    affiliate_product_title: z.string().max(200).optional(),
    affiliate_product_link: z.string().max(500).optional(),
    pure_organic_topic: z.string().max(500).optional(),
    audio_engine_mode: z.enum(AUDIO_ENGINE_MODE_VALUES).optional(),
    no_vo_audio_bed: z.enum(NO_VO_AUDIO_BED_VALUES).optional(),
    on_screen_text_mode: z.enum(ON_SCREEN_TEXT_MODE_VALUES).optional(),
    execution_mode: z.enum(['full_autopilot', 'semi_autopilot']).optional(),
    pipeline_config: z.record(z.any()).optional()
  };

  register(
    'cf_list_schedules',
    'List recurring or specific-date Auto Pipeline schedules in the tenant with their status, generation/target date, publish date, publish_day_offset, and execution metrics.',
    {
      status: z.enum(['active', 'paused', 'all']).default('all'),
      pipeline_type: z
        .enum(['product_campaign', 'editorial_campaign', 'recipe_campaign', 'multiplier_campaign', 'threads_series', 'recipe_labs', 'all'])
        .default('all'),
      brand_id: z.string().max(100).optional(),
      schedule_mode: z.enum(['recurring', 'specific_date', 'all']).default('all'),
      target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').optional(),
      publish_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').optional()
    },
    true,
    args =>
      request(
        `/api/v2/recipes/auto-pipeline-schedules?${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );

  register(
    'cf_create_schedule',
    'Create single or batch Auto Pipeline schedules (Product Video, Multiplier + Product with 1 Produk Andalan or Multi-Produk Bergilir, Recipe, Editorial, Threads Series, Recipe Labs) with recurring or specific_date cadence.',
    {
      ...scheduleExtendedFields,
      blueprint_ids: z.array(z.string().max(100)).optional(),
      product_ids: z.array(z.string().max(100)).optional(),
      items: z.array(z.object(scheduleExtendedFields)).min(1).max(30).optional()
    },
    false,
    args => {
      const batchItems = buildScheduleBatchItems(args);
      if (batchItems) {
        return request('/api/v2/recipes/auto-pipeline-schedules', { body: { items: batchItems } });
      }
      if (!args.brand_id || !args.name) {
        return { success: false, error: 'name dan brand_id wajib diisi untuk pembuatan jadwal tunggal (atau kirim array items).' };
      }
      const payload = buildScheduleItemPayload({
        pipeline_type: 'recipe_campaign',
        preset_key: 'habitfolk_6clips_quick',
        category: 'makanan_utama',
        generation_time: '05:00',
        publish_time: '09:00',
        days_of_week: [0, 1, 2, 3, 4, 5, 6],
        timezone: 'Asia/Jakarta',
        auto_publish_enabled: true,
        repliz_account_ids: [],
        execution_mode: 'full_autopilot',
        ...args
      });
      return request('/api/v2/recipes/auto-pipeline-schedules', { body: payload });
    }
  );

  register(
    'cf_update_schedule',
    'Update an existing Auto Pipeline schedule (target_date, schedule_mode, product_id, CEP, promotion_context, Multiplier pairing, times, preset, publish accounts, or status).',
    {
      schedule_id: z.string().trim().min(1).max(128),
      ...scheduleExtendedFields,
      status: z.enum(['active', 'paused', 'archived']).optional()
    },
    false,
    args => {
      const payload = buildScheduleItemPayload(args, { isUpdate: true });
      return request(`/api/v2/recipes/auto-pipeline-schedules/${encodeURIComponent(args.schedule_id)}`, {
        body: payload,
        method: 'PUT'
      });
    }
  );

  register(
    'cf_get_pipeline_queue',
    'Inspect the Auto Pipeline FIFO execution queue (pending, processing, completed, failed jobs) and summary metrics.',
    {
      status: z.enum(['pending', 'processing', 'completed', 'failed', 'cancelled', 'all']).default('all'),
      limit: z.number().int().min(1).max(100).default(30)
    },
    true,
    args => request(`/api/v2/recipes/autonomous-pipeline/queue?status=${encodeURIComponent(args.status)}&limit=${args.limit}`)
  );

  register(
    'cf_cancel_pipeline_job',
    'Cancel a pending Auto Pipeline job in the FIFO execution queue.',
    {
      job_id: z.string().trim().min(1).max(128)
    },
    false,
    ({ job_id }) => request('/api/v2/recipes/autonomous-pipeline/queue', { body: { action: 'cancel', job_id } })
  );

  register(
    'cf_retry_pipeline_job',
    'Retry or smart-resume a failed (or stuck in-progress when force=true) non-multiplier pipeline job (product_campaign, editorial_campaign, recipe_campaign, custom_storyboard, cst_*, opc_*, ocj_*/opj_*, or Auto Pipeline queue UUID). Rejects mul_* (use cf_retry_multiplier_task) and pub_* (use cf_retry_publishing_job). Defaults to mode="smart_resume" so completed visual clips are preserved, and never bypasses creative_review or VO compliance blocks (vo_claim_blocked / vo_quality_blocked).',
    {
      target_id: z.string().trim().min(1).max(128),
      mode: z.enum(['smart_resume', 'restart_all']).default('smart_resume'),
      force: z.boolean().default(false),
      stage: z.enum(['generate', 'start_frames', 'tts', 'tts_remux', 'visuals', 'ffmpeg', 'social']).optional(),
      item_id: z.union([z.number().int().positive(), z.string().trim().min(1)]).optional()
    },
    false,
    async ({ target_id, mode, force, stage, item_id }) => {
      if (target_id.startsWith('mul_')) {
        return {
          success: false,
          status: 400,
          error_code: 'USE_MULTIPLIER_RETRY_TOOL',
          error: 'Task Multiplier (mul_*) harus di-retry menggunakan tool cf_retry_multiplier_task.'
        };
      }
      if (target_id.startsWith('pub_')) {
        return {
          success: false,
          status: 400,
          error_code: 'USE_PUBLISHING_RETRY_TOOL',
          error: 'Publishing job (pub_*) harus di-retry menggunakan tool cf_retry_publishing_job.'
        };
      }

      const retryBody = {
        mode,
        force,
        ...(stage ? { stage } : {}),
        ...(item_id !== undefined ? { item_id } : {})
      };

      const isPillarTarget = id => id.startsWith('cst_') || id.startsWith('opc_') || /^\d+$/.test(id);

      if (isPillarTarget(target_id)) {
        const res = await request(`/api/v2/pillar-campaigns/${encodeURIComponent(target_id)}/retry`, {
          body: retryBody
        });
        return res?.success ? { ...res, target_id } : res;
      }

      if (target_id.startsWith('ocj_') || target_id.startsWith('opj_')) {
        const jobRes = await request(`/api/operator/v1/content-jobs/${encodeURIComponent(target_id)}`);
        if (!jobRes?.success) return jobRes;
        const childCampaignId = jobRes.job?.campaign_id || jobRes.campaign_id || null;
        if (childCampaignId && isPillarTarget(String(childCampaignId))) {
          const delegatedRes = await request(
            `/api/v2/pillar-campaigns/${encodeURIComponent(String(childCampaignId))}/retry`,
            { body: retryBody }
          );
          return delegatedRes?.success ? { ...delegatedRes, target_id } : delegatedRes;
        }
        return request(`/api/operator/v1/content-jobs/${encodeURIComponent(target_id)}/retry`, {
          body: retryBody
        });
      }

      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target_id)) {
        const qRes = await request('/api/v2/recipes/autonomous-pipeline/queue', {
          body: { action: 'retry', job_id: target_id, force }
        });
        if (!qRes?.success) return qRes;

        if (qRes.delegated_campaign_id) {
          const delegatedId = String(qRes.delegated_campaign_id);
          if (qRes.pipeline_type === 'multiplier_campaign' || delegatedId.startsWith('mul_')) {
            return {
              success: false,
              status: 400,
              error_code: 'USE_MULTIPLIER_RETRY_TOOL',
              delegated_campaign_id: delegatedId,
              pipeline_type: qRes.pipeline_type,
              error: `Queue job ${target_id} sudah membuat task Multiplier ${delegatedId}. Gunakan cf_retry_multiplier_task agar tidak menduplikasi campaign.`
            };
          }
          const delegatedRes = await request(
            `/api/v2/pillar-campaigns/${encodeURIComponent(delegatedId)}/retry`,
            { body: retryBody }
          );
          if (!delegatedRes?.success) return delegatedRes;
          return {
            ...delegatedRes,
            target_id,
            queue_job_id: target_id,
            delegated_from_queue: true,
            pipeline_type: delegatedRes.pipeline_type || qRes.pipeline_type
          };
        }

        return {
          success: true,
          target_id,
          pipeline_type: qRes.pipeline_type || qRes.job?.pipeline_type || 'auto_pipeline',
          campaign_id: null,
          item_id: null,
          resumed_stage: 'queued',
          mode,
          forced: Boolean(force),
          affected: 1,
          ...(qRes.job ? { job: qRes.job } : {}),
          message: qRes.message || `Queue job ${target_id} berhasil dimasukkan kembali ke antrean Auto Pipeline.`
        };
      }

      return {
        success: false,
        status: 400,
        error_code: 'UNSUPPORTED_TARGET_ID',
        error: `Format target_id "${target_id}" tidak valid. Gunakan UUID queue job, cst_*, opc_*, ocj_*/opj_*, atau campaign_id numerik.`
      };
    }
  );

  register(
    'cf_toggle_schedule_pause',
    'Pause or resume an active Auto Pipeline schedule.',
    {
      schedule_id: z.string().trim().min(1).max(128)
    },
    false,
    ({ schedule_id }) =>
      request(`/api/v2/recipes/auto-pipeline-schedules/${encodeURIComponent(schedule_id)}`, {
        body: { action: 'toggle_pause' },
        method: 'PUT'
      })
  );

  register(
    'cf_delete_schedule',
    'Permanently delete an Auto Pipeline schedule.',
    {
      schedule_id: z.string().trim().min(1).max(128)
    },
    false,
    ({ schedule_id }) =>
      request(`/api/v2/recipes/auto-pipeline-schedules/${encodeURIComponent(schedule_id)}`, {
        method: 'DELETE'
      })
  );

  register(
    'cf_trigger_schedule_now',
    'Immediately trigger an execution run for an existing Auto Pipeline schedule without waiting for cron time.',
    {
      schedule_id: z.string().trim().min(1).max(128)
    },
    false,
    ({ schedule_id }) =>
      request(`/api/v2/recipes/auto-pipeline-schedules/${encodeURIComponent(schedule_id)}/run-now`, { body: {} })
  );

  // 5. Product Database Tools (Pilar 1: Data Engine)
  register(
    'cf_add_product',
    'Register a new product into the tenant catalog (physical_affiliate, digital_product, or b2b_catalog). Non-physical products automatically skip G-Labs AI Studio Foto, skip Radar marketplace checks, and do not require affiliate_link. Pass usp_approved=true when unique_selling_point is user-approved.',
    {
      product_name: z.string().trim().min(1).max(300),
      product_type: z.enum(['physical_affiliate', 'digital_product', 'b2b_catalog']).default('physical_affiliate'),
      product_meta_json: z.record(z.any()).optional(),
      asset_kit_json: z.record(z.any()).optional(),
      product_description: z.string().max(12000).optional(),
      raw_description: z.string().max(12000).optional(),
      category: z.string().max(100).optional(),
      unique_selling_point: z.string().max(2000).optional(),
      tags: z.string().max(500).optional(),
      affiliate_link: z.string().max(1000).optional(),
      source_url: z.string().max(1000).optional(),
      packaging_type: z.string().max(100).optional(),
      is_in_packaging: z.boolean().optional(),
      target_audience: z.string().max(2000).optional(),
      pain_point_solved: z.string().max(2000).optional(),
      photo_base64: z.string().optional(),
      photo_filename: z.string().max(255).optional(),
      photo_url: z.string().max(2000).optional(),
      photo_file_path: z.string().max(1000).optional(),
      active_photo: z.enum(['raw_photo_url', 'clean_photo_url']).optional(),
      auto_enrich_clean_photo: z.boolean().default(true),
      bypass_radar_check: z.boolean().optional(),
      usp_approved: z.boolean().optional()
    },
    false,
    async ({ photo_base64, photo_filename, photo_url, photo_file_path, bypass_radar_check, usp_approved, ...args }) => {
      try {
        const isAffiliate = !args.product_type || args.product_type === 'physical_affiliate';
        if (!isAffiliate) {
          args.auto_enrich_clean_photo = false;
        }
        if (usp_approved && !args.unique_selling_point?.trim()) {
          return { success: false, error_code: 'USP_REQUIRED', error: 'usp_approved membutuhkan unique_selling_point.' };
        }
        // Guard Radar Produk hanya berlaku untuk produk physical_affiliate.
        if (isAffiliate && args.source_url && !bypass_radar_check) {
          const match = await request(
            `/api/operator/v2/product-research/candidates/match-url?url=${encodeURIComponent(args.source_url)}`
          );
          const hit = match?.success && Array.isArray(match.matches)
            ? match.matches.find(m => !m.cf_product_id && m.process_status !== 'in_catalog')
            : null;
          if (hit) {
            return {
              success: false,
              code: 'RADAR_CANDIDATE_EXISTS',
              error: `URL ini sudah menjadi kandidat Radar Produk (#${hit.number} "${hit.name}", batch ${hit.batch_label}). Ajukan lewat Radar agar riwayat riset & kurasi tercatat: cf_submit_radar_candidates. Untuk tetap menambah manual, kirim ulang dengan bypass_radar_check=true.`,
              candidate: hit
            };
          }
        }
        const photoData = await resolvePhotoInput({
          photo_base64,
          photo_url,
          photo_file_path,
          filename: photo_filename,
          isRemoteHttp
        });
        return request('/api/v2/products', {
          timeoutMs: 120000,
          body: {
            ...args,
            ...(usp_approved ? { raw_response: JSON.stringify({ source: 'manual', usp_source: 'manual' }) } : {}),
            ...(photoData.photo_base64 ? { photo_base64: photoData.photo_base64 } : {}),
            ...(photoData.photo_url ? { photo_url: photoData.photo_url } : {}),
            ...(photoData.filename ? { photo_filename: photoData.filename } : {})
          }
        });
      } catch (err) {
        return { success: false, ...(err.error_code ? { error_code: err.error_code } : {}), error: err.message };
      }
    }
  );

  // 5b. Radar Produk (kurasi hasil riset TeleRadar sebelum masuk katalog)
  register(
    'cf_list_radar_candidates',
    'List Radar Produk research candidates from the latest TeleRadar batch (mode "top" = highest opportunity score among not-yet-sent, non-archived; mode "list" = research rank order). Scores are ordering aids only.',
    {
      mode: z.enum(['top', 'list']).default('top'),
      trend: z.enum(['up', 'stable', 'down']).optional(),
      search: z.string().max(200).optional(),
      limit: z.number().int().min(1).max(50).default(10)
    },
    true,
    ({ mode, trend, search, limit }) => {
      const params = new URLSearchParams({ mode, limit: String(limit) });
      if (trend) params.set('trend', trend);
      if (search) params.set('search', search);
      return request(`/api/operator/v2/product-research/candidates?${params.toString()}`);
    }
  );

  register(
    'cf_get_radar_candidate',
    'Get one Radar Produk candidate by batch number or id: details, transparent opportunity score breakdown, and cross-week history (each figure carries its observation date).',
    { candidate_ref: z.string().trim().min(1).max(128) },
    true,
    ({ candidate_ref }) =>
      request(`/api/operator/v2/product-research/candidates/${encodeURIComponent(candidate_ref)}`)
  );

  register(
    'cf_get_radar_status',
    'Summary of the latest Radar Produk batch (trend/URL/process status counts).',
    {},
    true,
    () => request('/api/operator/v2/product-research/status')
  );

  register(
    'cf_submit_radar_candidates',
    'Submit Radar Produk candidates to the product catalog using the same atomic promotion service as the web UI (max 50, blocked candidates such as nearest/not_found URL or archived are skipped). Default mode "preview" has no side effects; use mode "execute" only after the user explicitly approved. Requires operator scope product_research:mcp_promote.',
    {
      candidate_refs: z.array(z.string().trim().min(1).max(128)).min(1).max(50),
      mode: z.enum(['preview', 'execute']).default('preview')
    },
    false,
    ({ candidate_refs, mode }) =>
      request('/api/operator/v2/product-research/submit', { body: { candidate_refs, mode } })
  );

  // 5c. Product Research v2 (/research — server-side Tokopedia keyword research)
  register(
    'cf_start_product_research',
    'Start an asynchronous Product Research batch for Tokopedia keywords via the /research pipeline (saves into research_batches & research_items). Requires scope product_research:run. Default auto_promote=false so candidates stay staged for review.',
    {
      keywords: z.array(z.string().trim().min(1).max(150)).min(1).max(15),
      brand_id: z.string().trim().min(1).max(128).optional(),
      marketplace: z.enum(['tokopedia']).default('tokopedia'),
      sort_by: z.enum(['relevance', 'sales', 'rating']).default('relevance'),
      max_products_per_keyword: z.number().int().min(1).max(30).default(10),
      execution_mode: z.enum(['manual_review', 'full_auto']).default('manual_review'),
      filters: z.object({
        min_sold: z.number().nonnegative().optional(),
        min_rating: z.number().min(0).max(5).optional(),
        min_price: z.number().nonnegative().optional()
      }).optional(),
      auto_promote: z.boolean().default(false),
      name: z.string().max(200).optional()
    },
    false,
    args => request('/api/operator/v2/research/start', { body: args })
  );

  register(
    'cf_get_product_research_status',
    'Get real-time status (queued, running, completed, partial, failed), per-keyword progress, honest marketplace block/captcha errors, and collected item counts for a Product Research batch or job. Requires scope product_research:read.',
    {
      batch_id: z.string().trim().min(1).max(128).optional(),
      job_id: z.union([z.string(), z.number()]).transform(v => String(v).trim()).optional()
    },
    true,
    ({ batch_id, job_id }) => {
      if (!batch_id && !job_id) {
        return { success: false, error_code: 'VALIDATION_ERROR', error: 'Sertakan minimal satu dari batch_id atau job_id.' };
      }
      const params = new URLSearchParams();
      if (batch_id) params.set('batch_id', batch_id);
      if (job_id) params.set('job_id', job_id);
      return request(`/api/operator/v2/research/status?${params.toString()}`);
    }
  );

  register(
    'cf_list_product_research_candidates',
    'List scraped Product Research items (research_items) by batch_id with full verdict metadata: price_idr, sold_count, rating, review_count, commission_rate, description, gallery_urls, selected_photo_index, studio_mode, clean_photo_status, and duplicate_product_id. Requires scope product_research:read.',
    {
      batch_id: z.string().trim().min(1).max(128),
      keyword: z.string().max(150).optional(),
      only_valid: z.boolean().default(false),
      limit: z.number().int().min(1).max(100).default(50)
    },
    true,
    ({ batch_id, keyword, only_valid, limit }) => {
      const params = new URLSearchParams({
        batch_id,
        only_valid: String(Boolean(only_valid)),
        limit: String(limit)
      });
      if (keyword) params.set('keyword', keyword);
      return request(`/api/operator/v2/research/candidates?${params.toString()}`);
    }
  );

  register(
    'cf_promote_product_research_candidates',
    'Preview or execute promotion of selected Product Research items (mode "preview" is read-only default; mode "execute" requires explicit approval). execution_mode="manual_review" stages items at Gerbang Pre-Studio in /research; "full_auto" runs copywriter + Studio + catalog publish. Requires scope product_research:mcp_promote.',
    {
      batch_id: z.string().trim().min(1).max(128),
      item_ids: z.array(z.string().trim().min(1).max(128)).min(1).max(50),
      brand_id: z.string().trim().min(1).max(128).optional(),
      execution_mode: z.enum(['manual_review', 'full_auto']).optional(),
      studio_mode: z.enum(['clean', 'use_original']).optional(),
      mode: z.enum(['preview', 'execute']).default('preview')
    },
    false,
    args => request('/api/operator/v2/research/promote', { body: args })
  );

  register(
    'cf_upload_product_photo',
    'Upload or replace the raw or clean photo for an existing catalog product (supports photo_base64, photo_url, or local photo_file_path).',
    {
      product_id: z.string().trim().min(1).max(128),
      type: z.enum(['raw', 'clean']).default('raw'),
      photo_base64: z.string().optional(),
      photo_url: z.string().max(2000).optional(),
      photo_file_path: z.string().max(1000).optional(),
      filename: z.string().max(255).optional(),
      active_photo: z.enum(['raw_photo_url', 'clean_photo_url']).optional()
    },
    false,
    async ({ product_id, type, photo_base64, photo_url, photo_file_path, filename, active_photo }) => {
      try {
        const photoData = await resolvePhotoInput({ photo_base64, photo_url, photo_file_path, filename, isRemoteHttp });
        if (!photoData.photo_base64 && !photoData.photo_url) {
          return { success: false, error: 'Sertakan salah satu dari photo_base64, photo_url, atau photo_file_path.' };
        }
        return request('/api/v2/products/image', {
          timeoutMs: 120000,
          body: {
            productId: product_id,
            type,
            ...(active_photo ? { active_photo } : {}),
            ...photoData
          }
        });
      } catch (err) {
        return { success: false, ...(err.error_code ? { error_code: err.error_code } : {}), error: err.message };
      }
    }
  );

  register(
    'cf_regenerate_product_photo',
    'Queue AI Studio regeneration of clean white-background product photos (clean_photo_url) from raw product photos.',
    {
      product_ids: z.array(z.string().trim().min(1).max(128)).min(1).max(50),
      provider: z.string().max(50).optional()
    },
    false,
    ({ product_ids, provider }) =>
      request('/api/v2/products/regenerate-photos', {
        body: { ids: product_ids, ...(provider ? { provider } : {}) }
      })
  );

  register(
    'cf_enrich_product',
    'Trigger AI enrichment for product USP, truths, and clean photo prompt.',
    {
      product_id: z.string().trim().min(1).max(128)
    },
    false,
    ({ product_id }) => request('/api/v2/products/re-enrich', { body: { ids: [product_id] } })
  );

  register(
    'cf_get_product_detail',
    'Retrieve full product details, status, truths, and extraction metadata.',
    {
      product_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ product_id }) => request(`/api/v2/products/${encodeURIComponent(product_id)}`)
  );

  register(
    'cf_update_product',
    'Update existing product information in the catalog, including product_type, product_meta_json, and asset_kit_json.',
    {
      product_id: z.string().trim().min(1).max(128),
      product_type: z.enum(['physical_affiliate', 'digital_product', 'b2b_catalog']).optional(),
      product_meta_json: z.record(z.any()).optional(),
      asset_kit_json: z.record(z.any()).optional(),
      updates: z.record(z.any()).default({})
    },
    false,
    ({ product_id, product_type, product_meta_json, asset_kit_json, updates = {} }) =>
      request(`/api/v2/products/${encodeURIComponent(product_id)}`, {
        method: 'PUT',
        body: {
          ...updates,
          ...(product_type !== undefined ? { product_type } : {}),
          ...(product_meta_json !== undefined ? { product_meta_json } : {}),
          ...(asset_kit_json !== undefined ? { asset_kit_json } : {})
        }
      })
  );

  register(
    'cf_scrape_product_url',
    'Scrape product specifications and images from an e-commerce or product URL.',
    {
      url: z.string().url(),
      category: z.string().max(100).optional(),
      tags: z.string().max(500).optional(),
      refresh_photo: z.boolean().optional()
    },
    false,
    ({ url, ...args }) => request('/api/v2/products/scrape', { body: { urls: url, ...args } })
  );

  register(
    'cf_get_scrape_status',
    'Get real-time scraping job status, execution summary, results, and errors.',
    {
      job_id: z.union([z.string(), z.number()]).transform(v => String(v).trim())
    },
    false,
    ({ job_id }) => request(`/api/v2/products/scrape/jobs/${encodeURIComponent(job_id)}`, { method: 'GET' })
  );

  // 6. Visual Identity Tools (Pilar 2: Visual DNA Engine)
  register(
    'cf_generate_visual_identity',
    'Generate an AI Visual Identity draft from a creative brief.',
    {
      seed: z.string().trim().min(1).max(1000),
      demographic_key: z.string().max(100).optional(),
      setting: z.string().max(300).optional(),
      mood: z.string().max(300).optional(),
      visual_style: z.string().max(100).optional(),
      color_palette: z.string().max(300).optional()
    },
    false,
    args => request('/api/v2/visual-identities/ai/generate', { body: args })
  );

  register(
    'cf_create_visual_identity',
    'Register a structured Visual Identity preset in the tenant (supports subject.kind: "human", "stylized_3d_character", "environment_object_only" for zero-human interior/still life, etc.).',
    {
      label: z.string().trim().min(1).max(200),
      preset_key: z.string().max(100).optional(),
      description: z.string().max(1000).optional(),
      config: z.record(z.any())
    },
    false,
    args => request('/api/v2/visual-identities', { body: args })
  );

  register(
    'cf_list_visual_identities',
    'List available Visual Identity presets. Use brand/query to filter; returns a compact list unless detail=true.',
    {
      status: z.enum(['active', 'all', 'archived']).default('active'),
      brand: z.string().max(100).optional(),
      query: z.string().max(100).optional(),
      detail: z.boolean().default(false)
    },
    true,
    async ({ status, brand, query, detail }) => {
      const res = await request(`/api/v2/visual-identities?status=${encodeURIComponent(status || 'active')}`);
      let list = res.data || res.visual_identities || [];
      const match = (v, s) => JSON.stringify([v.id, v.preset_key, v.label, v.description, v.config?.brand, v.config?.label]).toLowerCase().includes(s.toLowerCase());
      if (brand) list = list.filter(v => match(v, brand));
      if (query) list = list.filter(v => match(v, query));
      if (!detail) {
        list = list.map(v => ({
          id: v.id,
          preset_key: v.preset_key,
          label: v.label,
          status: v.status,
          source: v.source
        }));
      }
      return { success: true, count: list.length, visual_identities: list };
    }
  );

  register(
    'cf_get_visual_identity',
    'Get detailed configuration of a Visual Identity preset.',
    {
      id_or_key: z.string().trim().min(1).max(128)
    },
    true,
    ({ id_or_key }) => request(`/api/v2/visual-identities/${encodeURIComponent(id_or_key)}`)
  );

  register(
    'cf_update_visual_identity',
    'Update an existing custom Visual Identity preset.',
    {
      id: z.string().trim().min(1).max(128),
      label: z.string().max(200).optional(),
      description: z.string().max(1000).optional(),
      config: z.record(z.any()).optional()
    },
    false,
    ({ id, ...args }) => request(`/api/v2/visual-identities/${encodeURIComponent(id)}`, { method: 'PUT', body: args })
  );

  // 7. Production Presets (Pilar 3: Strategy Engine)
  register(
    'cf_get_preset_detail',
    'Get full strategy configuration of an operator preset.',
    {
      preset_key: z.string().trim().min(1).max(128)
    },
    true,
    ({ preset_key }) => request(`/api/v2/operator-presets/${encodeURIComponent(preset_key)}`)
  );

  register(
    'cf_create_preset',
    'Create a new custom operator preset.',
    {
      key: z.string().regex(/^[a-z0-9][a-z0-9_-]{2,63}$/),
      label: z.string().trim().min(1).max(200),
      config: z.record(z.any())
    },
    false,
    args => request('/api/v2/operator-presets', { body: args })
  );

  register(
    'cf_clone_preset',
    'Clone an existing preset with strategic modifications.',
    {
      source_key: z.string().trim().min(1).max(128),
      new_key: z.string().regex(/^[a-z0-9][a-z0-9_-]{2,63}$/),
      new_label: z.string().trim().min(1).max(200),
      overrides: z.record(z.any()).optional()
    },
    false,
    async ({ source_key, new_key, new_label, overrides = {} }) => {
      const existing = await request(`/api/v2/operator-presets/${encodeURIComponent(source_key)}`);
      if (!existing || !existing.success) return { success: false, error: 'Source preset not found' };
      const mergedConfig = { ...existing.preset, ...overrides, label: new_label };
      return request('/api/v2/operator-presets', { body: { key: new_key, label: new_label, config: mergedConfig } });
    }
  );

  register(
    'cf_update_preset',
    'Update an existing custom operator preset (supports workflow VO flags vo_content_contract & vo_quality_gate).',
    {
      key: z.string().regex(/^[a-z0-9][a-z0-9_-]{2,63}$/),
      label: z.string().max(200).optional(),
      vo_content_contract: z.enum(VO_CONTENT_CONTRACT_VALUES).optional(),
      vo_quality_gate: z.enum(VO_QUALITY_GATE_VALUES).optional(),
      config: z.record(z.any()).optional()
    },
    false,
    async ({ key, vo_content_contract, vo_quality_gate, config, ...args }) => {
      let nextConfig = config;
      if ((vo_content_contract !== undefined || vo_quality_gate !== undefined)) {
        if (!nextConfig) {
          const current = await request(`/api/v2/operator-presets/${encodeURIComponent(key)}`);
          nextConfig = current?.preset ? { ...current.preset } : {};
        }
        nextConfig = {
          ...nextConfig,
          workflow: {
            ...(nextConfig.workflow || {}),
            ...(vo_content_contract !== undefined ? { vo_content_contract } : {}),
            ...(vo_quality_gate !== undefined ? { vo_quality_gate } : {})
          }
        };
      }
      return request(`/api/v2/operator-presets/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: { ...args, ...(nextConfig ? { config: nextConfig } : {}) }
      });
    }
  );

  // 8. Viral Deconstruction & Review (Pilar 4 & 5: Viral Blueprint & Review)
  register(
    'cf_ingest_viral_video',
    'Ingest viral video URL into Deconstruct Lab for AI pattern extraction.',
    {
      url: z.string().url(),
      niche: z.string().max(100).optional(),
      page_source: z.string().max(100).optional()
    },
    false,
    ({ url, ...args }) => request('/api/v2/deconstruct', { body: { urls: url, ...args } })
  );

  register(
    'cf_list_deconstructed_assets',
    'Search finished deconstructed viral video blueprints with optional Brand Fit and Promo Role smart matches.',
    {
      q: z.string().max(200).optional(),
      niche: z.string().max(100).optional(),
      brand_id: z.string().max(100).optional(),
      promo_role: z.enum(['all', 'alat_dapur', 'bahan_resep']).optional(),
      include_matches: z.boolean().default(true),
      limit: z.number().int().min(1).max(50).default(20)
    },
    true,
    args =>
      request(
        `/api/v2/deconstruct?assets=true&${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );

  register(
    'cf_search_blueprints',
    'Search viral deconstruction blueprints by Facebook Reel URL, TikTok URL, UUID, niche, or topic keyword with optional Brand Fit and Promo Role recommendations.',
    {
      query: z.string().trim().min(1).max(500),
      niche: z.string().max(100).optional(),
      brand_id: z.string().max(100).optional(),
      promo_role: z.enum(['all', 'alat_dapur', 'bahan_resep']).optional(),
      include_matches: z.boolean().default(true),
      limit: z.number().int().min(1).max(50).default(10)
    },
    true,
    ({ query, niche, brand_id, promo_role, include_matches, limit }) => {
      const qs = new URLSearchParams({
        assets: 'true',
        q: query,
        limit: String(limit),
        ...(niche ? { niche } : {}),
        ...(brand_id ? { brand_id } : {}),
        ...(promo_role ? { promo_role } : {}),
        include_matches: String(include_matches !== false),
      });
      return request(`/api/v2/deconstruct?${qs.toString()}`);
    }
  );

  register(
    'cf_get_deconstructed_blueprint',
    'Get detailed viral pattern breakdown and storyboard of a deconstructed asset.',
    {
      asset_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ asset_id }) => request(`/api/v2/deconstruct/assets/${encodeURIComponent(asset_id)}`)
  );

  register(
    'cf_get_job_review',
    'Get human-in-the-loop review artifact (script and storyboard) for a pending job.',
    {
      job_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ job_id }) => request(`/api/operator/v1/content-jobs/${encodeURIComponent(job_id)}/review`)
  );

  register(
    'cf_approve_job',
    'Approve pending campaign review items (operator jobs ocj_*, custom storyboards cst_*, OPC opc_*, or Multiplier tasks mul_*) to proceed to production rendering.',
    {
      job_id: z.string().trim().min(1).max(128),
      review_revision: z.union([z.number().int().min(1), z.string()]).optional(),
      review_sha256: z.string().optional()
    },
    false,
    ({ job_id, review_revision, ...body }) => {
      if (job_id.startsWith('mul_')) {
        return request(`/api/v2/multiplier/${encodeURIComponent(job_id)}/approve`, {
          body: {}
        });
      }
      if (job_id.startsWith('cst_') || job_id.startsWith('opc_') || /^\d+$/.test(job_id)) {
        return fetchPillarStoryboardSummary(request, job_id, { includeItems: true }).then(summary => {
          if (!summary?.success) return summary;
          const targetItemId = summary.item_id;
          if (!targetItemId) return { success: false, error: `Tidak ditemukan item pada ${job_id}.` };
          return request(`/api/v2/pillar-campaigns/items/${encodeURIComponent(String(targetItemId))}/approve`, {
            body: {
              review_revision: review_revision !== undefined ? String(review_revision) : (summary.review_revision || ''),
              new_video_plan: summary.items?.[0]?.new_video_plan_json ? JSON.parse(summary.items[0].new_video_plan_json) : [],
              video_dna: summary.items?.[0]?.video_dna_json ? JSON.parse(summary.items[0].video_dna_json) : {}
            }
          });
        });
      }
      return request(`/api/operator/v1/content-jobs/${encodeURIComponent(job_id)}/approve`, {
        body: { review_revision, ...body }
      });
    }
  );

  // 9. Publishing & Observability (Pilar 6 & 7: Publishing & Cluster Observability)
  register(
    'cf_list_publishing_accounts',
    'List connected social media publishing accounts (Meta, Repliz, etc.).',
    {
      provider: z.enum(['meta', 'repliz', 'all']).default('all')
    },
    true,
    args => request(`/api/v2/publishing/accounts?${new URLSearchParams(args)}`)
  );

  register(
    'cf_create_publishing_job',
    'Schedule or publish completed content to Repliz/Meta accounts. Accepts content_id (or campaign_id for storyboard auto-lookup), account_ids array, media_type (video, reels, image, text_only, carousel), optional media_url / media_urls (auto-resolved from Carousel Project or ContentFlow if omitted), and scheduled_at ISO. Requires approved status for live carousel publishing.',
    {
      content_id: z.string().trim().min(1).max(128).optional(),
      campaign_id: z.string().trim().min(1).max(128).optional(),
      item_id: z.union([z.number().int(), z.string()]).optional(),
      account_ids: z.array(z.string().trim().min(1)).optional(),
      account_id: z.string().trim().min(1).max(128).optional(),
      media_type: z.enum(['video', 'reels', 'image', 'text_only', 'carousel']).default('reels'),
      is_ai_generated: z.boolean().optional(),
      media_url: z.string().max(2000).optional(),
      media_urls: z.array(z.string().trim().min(1).max(2000)).min(2).max(5).optional(),
      media_alts: z.array(z.string().max(500)).max(5).optional(),
      scheduled_at: z.string().optional(),
      scheduled_time: z.string().optional(),
      timezone: z.string().default('Asia/Jakarta'),
      publish_mode: z.enum(['live', 'draft', 'now']).default('live'),
      title: z.string().max(300).optional(),
      caption: z.string().max(5000).optional(),
      caption_facebook: z.string().max(5000).optional(),
      caption_bio: z.string().max(5000).optional(),
      caption_tiktok: z.string().max(5000).optional(),
      tiktok_cta_mode: z.enum(['none', 'organic_engagement', 'yellow_basket']).optional(),
      platform_captions: z.record(z.string()).optional(),
      platform_titles: z.record(z.string().max(100)).optional(),
      trigger_sync_if_missing: z.boolean().default(true)
    },
    false,
    args => dispatchPublishingWithLookup(request, args)
  );

  register(
    'cf_publish_storyboard',
    'Publish a completed custom storyboard or OPC campaign directly to Repliz social accounts (resolves OPC item -> syncs ContentFlow if missing -> dispatches Repliz job).',
    {
      campaign_id: z.string().trim().min(1).max(128),
      item_id: z.union([z.number().int(), z.string()]).optional(),
      account_ids: z.array(z.string().trim().min(1)).min(1),
      media_type: z.enum(['video', 'reels', 'image']).default('reels'),
      is_ai_generated: z.boolean().default(true),
      media_url: z.string().max(2000).optional(),
      scheduled_at: z.string().optional(),
      timezone: z.string().default('Asia/Jakarta'),
      publish_mode: z.enum(['live', 'draft', 'now']).default('live'),
      title: z.string().max(300).optional(),
      caption: z.string().max(5000).optional(),
      caption_facebook: z.string().max(5000).optional(),
      caption_bio: z.string().max(5000).optional(),
      caption_tiktok: z.string().max(5000).optional(),
      tiktok_cta_mode: z.enum(['none', 'organic_engagement', 'yellow_basket']).optional(),
      platform_captions: z.record(z.string()).optional(),
      platform_titles: z.record(z.string().max(100)).optional(),
      trigger_sync_if_missing: z.boolean().default(true)
    },
    false,
    args => dispatchPublishingWithLookup(request, args)
  );

  register(
    'cf_retry_publishing_job',
    'Retry a failed social media publishing job (optionally confirming Repliz account reconnect).',
    {
      job_id: z.string().trim().min(1).max(128),
      confirmed_reconnect: z.boolean().default(false)
    },
    false,
    ({ job_id, confirmed_reconnect }) =>
      request(`/api/v2/publishing/jobs/${encodeURIComponent(job_id)}/retry`, {
        body: { confirmedReconnect: confirmed_reconnect }
      })
  );

  register(
    'cf_cancel_publishing_job',
    'Cancel a scheduled or pending publishing job (also removes remote Repliz schedule when applicable).',
    {
      job_id: z.string().trim().min(1).max(128),
      reason: z.string().max(500).optional()
    },
    false,
    ({ job_id, reason }) =>
      request(`/api/v2/publishing/jobs/${encodeURIComponent(job_id)}`, {
        method: 'PATCH',
        body: { action: 'cancel', ...(reason ? { reason } : {}) }
      })
  );

  register(
    'cf_list_publishing_jobs',
    'Monitor social media publishing job statuses (including scheduled and needs_review failures) and view live links.',
    {
      status: z.enum(['pending', 'processing', 'scheduled', 'completed', 'failed', 'needs_review', 'all']).default('all'),
      platform: z.string().optional(),
      limit: z.number().int().min(1).max(50).default(20)
    },
    true,
    args =>
      request(
        `/api/v2/publishing/jobs?${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );

  register(
    'cf_get_cluster_health',
    'Check real-time health of the 3-node cluster, services, API keys, and queue tasks.',
    {},
    true,
    () => request('/api/v2/system-health')
  );

  register(
    'cf_get_studio_stats',
    'Get overview metrics on content production, stock availability, and publishing counts.',
    {},
    true,
    () => request('/api/v2/dashboard/stats')
  );

  register(
    'cf_get_vo_quality_report',
    'Get weekly VO quality gate analytics report aggregated per brand (pass rate, anchor ratio, vague words, claim hits, top reasons).',
    {
      days: z.number().int().min(1).max(90).default(7),
      brand: z.string().max(120).optional()
    },
    true,
    ({ days, brand }) => {
      const qs = new URLSearchParams({ days: String(days || 7) });
      if (brand) qs.set('brand', brand);
      return request(`/api/v2/analytics/vo-quality?${qs.toString()}`);
    }
  );

  // ==========================================
  // 10. BRAND PROFILES, CONTENTFLOW & LABS PARITY
  // ==========================================

  register(
    'cf_list_brand_profiles',
    'List brand profiles available in the active tenant (needed to obtain brand_id for Auto Pipeline, Storyboards, and Schedules).',
    {},
    true,
    () => request('/api/v2/brand-profiles')
  );

  register(
    'cf_get_brand_profile',
    'Get detailed configuration of a specific brand profile (voice defaults, storage targets, visual signature).',
    {
      brand_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ brand_id }) => request(`/api/v2/brand-profiles/${encodeURIComponent(brand_id)}`)
  );

  register(
    'cf_create_brand_profile',
    'Create a new brand profile in the active tenant.',
    {
      brand_name: z.string().trim().min(1).max(200),
      visual_signature: z.string().trim().min(1).max(4000),
      tone_of_voice: z.string().max(1000).optional(),
      raw_guideline_text: z.string().max(12000).optional(),
      storage_provider: z.enum(['nextcloud', 'gdrive']).optional(),
      nextcloud_target_folder: z.string().max(300).optional(),
      drive_target_folder: z.string().max(300).optional(),
      finishing_skin: z.string().max(64).optional(),
      default_finishing_template: z.string().max(64).optional(),
      default_cta_tiktok: z.string().max(500).optional(),
      tiktok_cta_mode: z.enum(['none', 'organic_engagement', 'yellow_basket']).optional()
    },
    false,
    body => request('/api/v2/brand-profiles', { body })
  );

  register(
    'cf_update_brand_profile',
    'Update an existing brand profile in the active tenant.',
    {
      brand_id: z.string().trim().min(1).max(128),
      updates: z.record(z.any())
    },
    false,
    ({ brand_id, updates }) =>
      request(`/api/v2/brand-profiles/${encodeURIComponent(brand_id)}`, {
        method: 'PUT',
        body: updates
      })
  );

  register(
    'cf_link_product_brand',
    'Link a catalog product to a brand profile with that brand\'s own affiliate link, then read it back to verify. The product global affiliate_link is not changed. An existing active link with a different URL is kept unless replace_existing=true.',
    {
      brand_id: z.string().trim().min(1).max(128),
      product_id: z.string().trim().min(1).max(128),
      affiliate_link: z.string().trim().max(1000).regex(/^https?:\/\/\S+$/i, 'affiliate_link must be an http(s) URL'),
      tracking_code: z.string().trim().min(1).max(100).optional(),
      replace_existing: z.boolean().default(false)
    },
    false,
    async ({ brand_id, product_id, affiliate_link, tracking_code, replace_existing }) => {
      const brandsPath = `/api/v2/products/${encodeURIComponent(product_id)}/brands`;
      const findLink = res => (Array.isArray(res?.data) ? res.data : []).find(row => row.brand_profile_id === brand_id);
      const isActive = row => Boolean(row) && ![false, 0, '0'].includes(row.is_active);

      const before = await request(brandsPath);
      if (!before?.success) return before;
      const existing = findLink(before);
      const currentLink = String(existing?.affiliate_link || '').trim();
      if (isActive(existing) && currentLink && currentLink !== affiliate_link && !replace_existing) {
        return {
          success: false,
          error_code: 'BRAND_LINK_EXISTS',
          error: 'Produk ini sudah punya link berbeda untuk brand tersebut. Kirim ulang dengan replace_existing=true hanya bila pengguna ingin menggantinya.',
          brand_link: existing
        };
      }
      // Tanpa tracking_code, link yang sudah sama tidak perlu ditulis ulang.
      if (isActive(existing) && currentLink === affiliate_link && !tracking_code) {
        return { success: true, verified: true, changed: false, brand_link: existing };
      }

      const saved = await request(`/api/v2/brand-profiles/${encodeURIComponent(brand_id)}/products`, {
        method: 'PUT',
        body: {
          productId: product_id,
          affiliateLink: affiliate_link,
          ...(tracking_code ? { trackingCode: tracking_code } : {})
        }
      });
      if (!saved?.success) return saved;

      const after = await request(brandsPath);
      const link = findLink(after);
      if (!isActive(link) || String(link.affiliate_link || '').trim() !== affiliate_link) {
        return {
          success: false,
          error_code: 'BRAND_LINK_NOT_VERIFIED',
          error: after?.error || 'Link sudah dikirim, tetapi tidak terbaca sesuai pada pemeriksaan ulang. Periksa produk di CF Studio sebelum mengulang.',
          brand_link: link || null
        };
      }
      return { success: true, verified: true, changed: true, brand_link: link };
    }
  );

  register(
    'cf_set_product_affiliate_link',
    'Set or update a per-brand affiliate link for a catalog product via the strict narrow operator endpoint (cannot modify product name, USP, description, photos, or status). Optionally populates global product affiliate_link ONLY when it is currently empty (sync_global_if_empty=true). Existing different active links return BRAND_LINK_EXISTS unless replace_existing=true. Requires scope product_research:link_affiliate (or content:create) and allowed_brand_ids access.',
    {
      product_id: z.string().trim().min(1).max(128).describe('Catalog product ID to attach the affiliate link to'),
      brand_id: z.string().trim().min(1).max(128).describe('Target brand profile ID'),
      affiliate_link: z.string().trim().max(1000).regex(/^https?:\/\/\S+$/i, 'affiliate_link must be a valid http(s) URL').describe('Affiliate URL starting with http:// or https://'),
      tracking_code: z.string().trim().min(1).max(100).optional().describe('Optional sub-id or tracking code'),
      replace_existing: z.boolean().default(false).describe('Must be true to overwrite a different active brand affiliate link'),
      sync_global_if_empty: z.boolean().default(true).describe('Also populate global product_extractions.affiliate_link only when empty')
    },
    false,
    async body => {
      const res = await request('/api/operator/v2/products/affiliate-link', { body });
      if (!res?.success) return res;
      if (res.verified !== true || !res.brand_link || String(res.brand_link.affiliate_link || '').trim() !== body.affiliate_link) {
        return {
          ...res,
          success: false,
          error_code: 'BRAND_LINK_NOT_VERIFIED',
          error: 'Link affiliate sudah dikirim, tetapi verifikasi baca-balik dari server tidak sesuai. Periksa produk di CF Studio.'
        };
      }
      return res;
    }
  );

  register(
    'cf_get_brand_notification_settings',
    'Get Telegram topic notification settings for a brand profile and tenant bot status.',
    {
      brand_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ brand_id }) => request(`/api/v2/brand-profiles/${encodeURIComponent(brand_id)}/notification-settings`)
  );

  register(
    'cf_update_brand_notification_settings',
    'Update Telegram topic notification settings for a brand profile.',
    {
      brand_id: z.string().trim().min(1).max(128),
      enabled: z.boolean().optional(),
      message_thread_id: z.number().int().positive().nullable().optional(),
      chat_id: z.string().trim().max(64).nullable().optional(),
      events: z
        .array(
          z.enum([
            'production_and_schedule',
            'production_failed',
            'awaiting_approval',
            'publish_succeeded',
            'publish_failed'
          ])
        )
        .min(1)
        .optional(),
      quiet_start: z.string().nullable().optional(),
      quiet_end: z.string().nullable().optional(),
      bypass_quiet_for_errors: z.boolean().optional(),
      timezone: z.string().optional()
    },
    false,
    ({ brand_id, ...body }) =>
      request(`/api/v2/brand-profiles/${encodeURIComponent(brand_id)}/notification-settings`, {
        method: 'PUT',
        body
      })
  );

  register(
    'cf_test_brand_notification',
    'Enqueue a test Telegram message to the configured Forum Topic of a brand profile.',
    {
      brand_id: z.string().trim().min(1).max(128)
    },
    false,
    ({ brand_id }) =>
      request(`/api/v2/brand-profiles/${encodeURIComponent(brand_id)}/notification-settings/test`, {
        method: 'POST',
        body: {}
      })
  );

  register(
    'cf_list_content_flow',
    'List finished video/image assets in ContentFlow Hub ready for publishing (returns content_id, video_id, url_asset, affiliate links, and captions).',
    {
      q: z.string().max(200).optional(),
      source_type: z.string().max(50).optional(),
      account: z.string().max(100).optional(),
      pipeline_status: z.string().max(50).optional(),
      page: z.number().int().min(1).default(1),
      limit: z.number().int().min(1).max(100).default(30)
    },
    true,
    args =>
      request(
        `/api/content-flow?${new URLSearchParams(
          Object.entries(args)
            .filter(([_, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        )}`
      )
  );

  register(
    'cf_sync_content_flow',
    'Trigger immediate synchronization of completed OPC / Multiplier / Auto Pipeline outputs into ContentFlow Hub.',
    {},
    false,
    () => request('/api/content-flow/sync', { method: 'POST', body: {} })
  );

  register(
    'cf_get_deconstruct_status',
    'Check processing progress and extracted assets of a viral deconstruction batch.',
    {
      batch_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ batch_id }) => request(`/api/v2/deconstruct/${encodeURIComponent(batch_id)}`)
  );

  register(
    'cf_start_deconstruct',
    'Start AI deconstruction (download, Gemini video analysis, blueprint extraction) for videos already registered with cf_ingest_viral_video (status "saved" or "failed"). Uses Gemini quota. Max 50 assets per call; already-processed or in-progress assets are skipped. Returns batch_id; track it with cf_get_deconstruct_status.',
    {
      asset_ids: z.array(z.string().trim().min(1).max(128)).min(1).max(50)
    },
    false,
    async ({ asset_ids }) => {
      const ids = [...new Set(asset_ids)];
      const eligible = [];
      const skipped = [];
      const notFound = [];

      for (const id of ids) {
        const res = await request(`/api/v2/deconstruct/assets/${encodeURIComponent(id)}`);
        if (res?.success === false) {
          if (res.status === 404) {
            notFound.push(id);
            continue;
          }
          return res;
        }
        const status = res?.asset?.status || 'unknown';
        if (status === 'saved' || status === 'failed') eligible.push(id);
        else skipped.push({ id, status });
      }

      const warnings = [];
      const scheduler = await request('/api/v2/deconstruct/scheduler-control');
      if (scheduler?.success !== false && scheduler?.isSchedulerActive === false) {
        warnings.push('Deconstruct scheduler is inactive; queued assets will not be processed until it is re-enabled.');
      }

      if (eligible.length === 0) {
        return {
          success: true,
          batch_id: null,
          enqueued_count: 0,
          enqueued_ids: [],
          skipped,
          not_found: notFound,
          warnings,
          message: 'No asset has status "saved" or "failed"; nothing was queued.'
        };
      }

      const started = await request('/api/v2/deconstruct/process', { body: { asset_ids: eligible } });
      if (started?.success === false) return started;

      return {
        success: true,
        batch_id: started.batch_id,
        enqueued_count: eligible.length,
        enqueued_ids: eligible,
        skipped,
        not_found: notFound,
        warnings,
        next_step: 'Track progress with cf_get_deconstruct_status using batch_id.'
      };
    }
  );

  register(
    'cf_list_multiplier_tasks',
    'List Multiplier Lab production tasks (optionally filtered by batch_id) along with video task status and ContentFlow sync state.',
    {
      batch_id: z.string().max(128).optional()
    },
    true,
    ({ batch_id }) =>
      request(`/api/v2/multiplier${batch_id ? `?batchId=${encodeURIComponent(batch_id)}` : ''}`)
  );

  register(
    'cf_retry_multiplier_task',
    'Retry a failed (or stuck in-progress when force=true) Multiplier Lab task. Supports mode ("smart_resume" | "restart_all") or explicit stage ("remaking" | "t2i" | "tts" | "visuals" | "ffmpeg" | "cloud").',
    {
      task_id: z.string().trim().min(1).max(128),
      mode: z.enum(['smart_resume', 'restart_all']).optional(),
      force: z.boolean().optional(),
      stage: z.enum(['remaking', 't2i', 'tts', 'visuals', 'ffmpeg', 'cloud']).optional()
    },
    false,
    ({ task_id, mode, force, stage }) => request('/api/v2/multiplier', {
      method: 'PATCH',
      body: {
        action: 'retry_task',
        taskId: task_id,
        ...(mode ? { mode } : {}),
        ...(force !== undefined ? { force } : {}),
        ...(stage ? { stage } : {})
      }
    })
  );

  register(
    'cf_list_threads_series',
    'List generated and scheduled Threads Series posts in the tenant.',
    {
      limit: z.number().int().min(1).max(100).default(30)
    },
    true,
    ({ limit }) => request(`/api/v2/threads-series?limit=${limit}`)
  );

  register(
    'cf_create_threads_series',
    'Create and optionally publish a multi-post Threads Series (personal product, affiliate recommendation, or pure organic educational series).',
    {
      account_id: z.string().max(100).optional(),
      account_username: z.string().max(150).optional(),
      post_objective: z.enum(['personal_product', 'affiliate_recommendation', 'pure_organic']).default('personal_product'),
      personal_product_name: z.string().max(200).optional(),
      personal_product_cta: z.string().max(500).optional(),
      affiliate_product_title: z.string().max(200).optional(),
      affiliate_product_link: z.string().max(500).optional(),
      pure_organic_topic: z.string().max(500).optional(),
      visual_mode: z.enum(['glabs', 'imagen', 'none']).default('glabs'),
      auto_publish: z.boolean().default(true),
      publish_time: z.string().optional()
    },
    false,
    body => request('/api/v2/threads-series', { body })
  );

  // ==========================================
  // THREADS LABS (SOCIAL SELLING & REPLIZ API)
  // ==========================================

  register(
    'cf_threads_labs_list_accounts',
    'List all connected Threads accounts from Repliz and display currently selected active account.',
    {},
    true,
    () => request('/api/v2/threads-radar/accounts')
  );

  register(
    'cf_threads_labs_sync_accounts',
    'Force sync connected Threads accounts directly from Repliz API and update local cache.',
    {},
    false,
    () => request('/api/v2/threads-radar/accounts/sync', { method: 'POST' })
  );

  register(
    'cf_threads_labs_select_account',
    'Select active Threads account to be used for radar scanning and comment publishing.',
    {
      account_id: z.string().trim().min(1)
    },
    false,
    ({ account_id }) => request('/api/v2/threads-radar/accounts/select', {
      method: 'POST',
      body: { accountId: account_id }
    })
  );

  register(
    'cf_threads_labs_scan',
    'Scan Threads content via Repliz API based on active keywords and trigger AI Shopee affiliate product matching.',
    {},
    false,
    () => request('/api/v2/threads-radar/scan', { method: 'POST' })
  );

  register(
    'cf_threads_labs_list_opportunities',
    'List discovered user posts/complaints from Threads with AI matched Shopee products and natural reply drafts.',
    {
      status: z.enum(['all', 'ready', 'posted']).default('all'),
      limit: z.number().int().min(1).max(50).default(20)
    },
    true,
    args => request(`/api/v2/threads-radar/opportunities?status=${args.status}&limit=${args.limit}`)
  );

  register(
    'cf_threads_labs_approve_reply',
    'Approve and post an AI reply to Threads via Repliz API with product photo and affiliate link.',
    {
      draft_id: z.string().trim().min(1),
      custom_reply_text: z.string().optional()
    },
    false,
    ({ draft_id, custom_reply_text }) =>
      request(`/api/v2/threads-radar/reply/${encodeURIComponent(draft_id)}`, {
        method: 'POST',
        body: custom_reply_text ? { customText: custom_reply_text } : {}
      })
  );

  register(
    'cf_threads_labs_manage_keywords',
    'Manage Threads Labs monitoring keywords (list, add, or delete).',
    {
      action: z.enum(['list', 'add', 'delete']).default('list'),
      keyword: z.string().optional(),
      id: z.string().optional()
    },
    false,
    async args => {
      if (args.action === 'add') {
        return request('/api/v2/threads-radar/keywords', { method: 'POST', body: { keyword: args.keyword } });
      }
      if (args.action === 'delete') {
        return request(`/api/v2/threads-radar/keywords?id=${encodeURIComponent(args.id)}`, { method: 'DELETE' });
      }
      return request('/api/v2/threads-radar/keywords');
    }
  );

  register(
    'cf_threads_labs_get_schedule',
    'Get current automated Threads Labs scanning schedule, active days (Senin-Minggu), hours, and next execution time.',
    {},
    true,
    () => request('/api/v2/threads-radar/schedule')
  );

  register(
    'cf_threads_labs_update_schedule',
    'Update automated scanning schedule for Threads Labs (active days, specific hours or interval).',
    {
      is_active: z.boolean().optional(),
      schedule_mode: z.enum(['specific', 'interval']).optional(),
      active_days: z.array(z.string()).optional(),
      specific_hours: z.array(z.string()).optional(),
      interval_hours: z.number().int().optional()
    },
    false,
    body => request('/api/v2/threads-radar/schedule', { method: 'POST', body })
  );

  // 8. Universe Manager & Character Lock Reference Assets (MVP)
  register(
    'cf_list_universes',
    'List active Universe profiles in the current tenant (compact summary). Requires scope: content:read.',
    {
      query: z.string().trim().max(100).optional().describe('Optional case-insensitive filter on name or slug')
    },
    true,
    async ({ query }) => {
      const res = await request('/api/v2/universe-profiles');
      if (!res || res.success === false) return res;
      let items = Array.isArray(res.data) ? res.data : [];
      if (query) {
        const q = query.toLowerCase();
        items = items.filter(u =>
          String(u.name || '').toLowerCase().includes(q)
          || String(u.slug || '').toLowerCase().includes(q)
        );
      }
      const compact = items.map(u => ({
        id: u.id,
        tenant_id: u.tenant_id,
        slug: u.slug,
        name: u.name,
        status: u.status,
        universe_type: u.universe_type || null,
        version: u.version || 1,
        updated_at: u.updated_at || null
      }));
      return {
        success: true,
        tenant_id: res.tenant_id || activeTenantOverride || cachedOperatorTenantId || null,
        count: compact.length,
        universes: compact
      };
    }
  );

  register(
    'cf_get_universe',
    'Get detailed Universe profile with characters, locations, and approved reference asset summary per character. Requires scope: content:read.',
    {
      universe_id: z.string().trim().min(1).describe('Universe profile ID')
    },
    true,
    async ({ universe_id }) => {
      const res = await request(`/api/v2/universe-profiles/${encodeURIComponent(universe_id)}`);
      if (!res || res.success === false) return res;
      const data = res.data || {};
      const characters = Array.isArray(data.characters)
        ? data.characters.map(c => ({
            ...c,
            approved_assets: c.approved_assets
              ? {
                  identity: c.approved_assets.identity
                    ? { ...c.approved_assets.identity, preview_url: toAbsolutePreviewUrl(c.approved_assets.identity.public_path) }
                    : null,
                  character_sheet: c.approved_assets.character_sheet
                    ? { ...c.approved_assets.character_sheet, preview_url: toAbsolutePreviewUrl(c.approved_assets.character_sheet.public_path) }
                    : null
                }
              : null
          }))
        : [];
      return {
        success: true,
        tenant_id: res.tenant_id || data.tenant_id || null,
        universe: {
          ...data,
          characters
        }
      };
    }
  );

  register(
    'cf_create_universe_character',
    'Create a new character inside a Universe profile. character_key must match /^[a-z0-9_]{2,64}$/. Requires scope: content:create.',
    {
      universe_id: z.string().trim().min(1).describe('Target Universe profile ID'),
      name: z.string().trim().min(1).max(120).describe('Display name of the character'),
      character_key: z.string().regex(/^[a-z0-9_]{2,64}$/, 'character_key must match /^[a-z0-9_]{2,64}$/').describe('Unique slug-style key in the universe'),
      canonical_prompt: z.string().trim().min(1).describe('Detailed visual appearance prompt for character consistency'),
      species: z.string().optional(),
      breed: z.string().optional(),
      body_shape: z.string().optional(),
      fur_color: z.string().optional(),
      eye_color: z.string().optional(),
      wardrobe: z.string().optional(),
      personality: z.string().optional(),
      movement_style: z.string().optional(),
      relative_size: z.string().optional(),
      role: z.string().optional(),
      depiction_mode: z.string().optional(),
      forbidden_changes_json: z.array(z.string()).optional(),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ universe_id, expected_tenant_id, ...body }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      return request(`/api/v2/universe-profiles/${encodeURIComponent(universe_id)}/characters`, {
        method: 'POST',
        body
      });
    }
  );

  register(
    'cf_update_universe_character',
    'Update an existing character in a Universe profile. Supports optimistic concurrency via expected_updated_at. Requires scope: content:create.',
    {
      universe_id: z.string().trim().min(1).describe('Universe profile ID'),
      character_id: z.string().trim().min(1).describe('Character ID to update'),
      name: z.string().trim().min(1).max(120).optional(),
      character_key: z.string().regex(/^[a-z0-9_]{2,64}$/, 'character_key must match /^[a-z0-9_]{2,64}$/').optional(),
      canonical_prompt: z.string().trim().min(1).optional(),
      species: z.string().optional(),
      breed: z.string().optional(),
      body_shape: z.string().optional(),
      fur_color: z.string().optional(),
      eye_color: z.string().optional(),
      wardrobe: z.string().optional(),
      personality: z.string().optional(),
      movement_style: z.string().optional(),
      relative_size: z.string().optional(),
      role: z.string().optional(),
      depiction_mode: z.string().optional(),
      forbidden_changes_json: z.array(z.string()).optional(),
      expected_updated_at: z.string().trim().min(1).optional().describe('Optional updated_at token for optimistic concurrency'),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ universe_id, character_id, expected_tenant_id, ...body }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      return request(`/api/v2/universe-profiles/${encodeURIComponent(universe_id)}/characters/${encodeURIComponent(character_id)}`, {
        method: 'PUT',
        body
      });
    }
  );

  register(
    'cf_list_reference_assets',
    'List managed visual reference assets filtered by owner_type, owner_id, role, or status with absolute preview_url. Requires scope: content:read.',
    {
      owner_type: z.enum(['character', 'location', 'universe', 'visual_identity']).optional(),
      owner_id: z.string().trim().min(1).optional(),
      role: z.enum(ASSET_ROLES).optional(),
      status: z.enum(['generating', 'draft', 'approved', 'rejected', 'archived', 'failed']).optional()
    },
    true,
    async ({ owner_type, owner_id, role, status }) => {
      const qs = new URLSearchParams();
      if (owner_type) qs.set('owner_type', owner_type);
      if (owner_id) qs.set('owner_id', owner_id);
      if (role) qs.set('role', role);
      if (status) qs.set('status', status);
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';
      const res = await request(`/api/v2/reference-assets${queryStr}`);
      if (!res || res.success === false) return res;
      const assets = (Array.isArray(res.data) ? res.data : []).map(compactReferenceAsset);
      return {
        success: true,
        tenant_id: res.tenant_id || null,
        count: assets.length,
        assets
      };
    }
  );

  register(
    'cf_upload_reference_asset',
    'Upload a visual reference image as a draft version (provide exactly one of image_base64 or local MCP host file_path; URL import unsupported). Deduplicates identical SHA-256. Requires scope: content:create.',
    {
      owner_type: z.enum(['character', 'location', 'universe', 'visual_identity']),
      owner_id: z.string().trim().min(1),
      role: z.enum(ASSET_ROLES),
      universe_id: z.string().trim().min(1).optional(),
      image_base64: z.string().optional().describe('Base64 image data (max ~14 MB encoded / 10 MB binary)'),
      file_path: z.string().optional().describe('Local file path on the MCP host (.png, .jpg, .jpeg, .webp)'),
      photo_url: z.string().optional().describe('Not supported in MVP (rejected with clear error)'),
      filename: z.string().trim().min(1).max(200).optional(),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ owner_type, owner_id, role, universe_id, image_base64, file_path, photo_url, filename, expected_tenant_id }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;

      const resolved = await resolveReferenceAssetUploadInput({ image_base64, file_path, photo_url, filename, isRemoteHttp });
      if (resolved.error) return resolved.error;

      const formData = new FormData();
      formData.append('owner_type', owner_type);
      formData.append('owner_id', owner_id);
      formData.append('role', role);
      if (universe_id) formData.append('universe_id', universe_id);
      formData.append('file', new Blob([resolved.buffer], { type: resolved.mimeType }), resolved.filename);

      const res = await request('/api/v2/reference-assets/upload', {
        method: 'POST',
        body: formData
      });
      if (!res || res.success === false) return res;
      return {
        success: true,
        tenant_id: res.tenant_id || null,
        deduplicated: Boolean(res.deduplicated || res.data?.deduplicated),
        asset: compactReferenceAsset(res.data)
      };
    }
  );

  register(
    'cf_approve_reference_asset',
    'Approve a reviewed draft reference asset version. expected_sha256 is required to verify the exact reviewed image. Requires scope: content:approve.',
    {
      asset_id: z.string().trim().min(1).describe('Reference asset ID to approve'),
      expected_sha256: z.string().trim().min(8).describe('Required SHA-256 checksum matching the reviewed draft asset'),
      notes: z.string().max(500).optional(),
      attestation: z.boolean().optional(),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ asset_id, expected_sha256, notes, attestation, expected_tenant_id }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      const res = await request(`/api/v2/reference-assets/${encodeURIComponent(asset_id)}/approve`, {
        method: 'POST',
        body: {
          expected_sha256,
          ...(notes !== undefined ? { notes } : {}),
          ...(attestation !== undefined ? { attestation } : {})
        }
      });
      if (!res || res.success === false) return res;
      return {
        success: true,
        tenant_id: res.tenant_id || null,
        asset: compactReferenceAsset(res.data)
      };
    }
  );

  register(
    'cf_reject_reference_asset',
    'Reject a draft reference asset version without affecting the active approved version. reason is required. Requires scope: content:approve.',
    {
      asset_id: z.string().trim().min(1).describe('Draft reference asset ID to reject'),
      reason: z.string().trim().min(1).max(500).describe('Required rejection reason'),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ asset_id, reason, expected_tenant_id }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      const res = await request(`/api/v2/reference-assets/${encodeURIComponent(asset_id)}/reject`, {
        method: 'POST',
        body: { reason }
      });
      if (!res || res.success === false) return res;
      return {
        success: true,
        tenant_id: res.tenant_id || null,
        asset: compactReferenceAsset(res.data)
      };
    }
  );

  register(
    'cf_link_visual_identity_universe',
    'Link a Visual Identity preset to a Universe and character keys without altering other VI fields or schedules. Defaults to dry_run=true to preview diff. Requires scope: content:approve.',
    {
      visual_identity_id: z.string().trim().min(1),
      universe_id: z.string().trim().min(1),
      character_keys: z.array(z.string().trim().min(1)).min(1),
      character_lock_mode: z.enum(['off', 'strict']).optional(),
      dry_run: z.boolean().default(true).describe('When true (default), previews before/after diff without saving'),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ visual_identity_id, universe_id, character_keys, character_lock_mode, dry_run, expected_tenant_id }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      return request(`/api/v2/visual-identities/${encodeURIComponent(visual_identity_id)}/universe-link`, {
        method: 'POST',
        body: {
          universe_id,
          character_keys,
          ...(character_lock_mode !== undefined ? { character_lock_mode } : {}),
          dry_run
        }
      });
    }
  );

  register(
    'cf_preflight_character_lock',
    'Run a read-only Character Lock preflight check proving that approved reference assets, disk files, SHA-256 checksums, and production resolver align for a Visual Identity. Requires scope: content:read.',
    {
      visual_identity_id: z.string().trim().min(1),
      mode: z.enum(['advisory', 'required']).default('advisory'),
      sample_prompt: z.string().max(1000).optional().describe('Optional sample prompt (e.g. mentioning another character) to verify strict isolation')
    },
    true,
    async ({ visual_identity_id, mode, sample_prompt }) => {
      return request('/api/v2/reference-assets/character-lock-preflight', {
        method: 'POST',
        body: {
          visual_identity_id,
          mode,
          ...(sample_prompt ? { sample_prompt } : {})
        }
      });
    }
  );

  register(
    'cf_get_account_metrics',
    'Get aggregated content performance metrics for publishing accounts over a period (7d, 14d, 30d) with previous-period growth comparison. Requires scope: content:read.',
    {
      brand_id: z.string().trim().min(1).optional().describe('Optional brand ID filter'),
      platform: z.enum(['facebook', 'instagram', 'tiktok', 'youtube', 'threads']).optional().describe('Optional platform filter'),
      period: z.enum(['7d', '14d', '30d']).default('7d').describe('Analytics period window'),
      account_id: z.string().trim().min(1).optional().describe('Optional specific publishing account ID')
    },
    true,
    async ({ brand_id, platform, period, account_id }) => {
      const qs = new URLSearchParams();
      if (brand_id) qs.set('brandId', brand_id);
      if (platform) qs.set('platform', platform);
      if (period) qs.set('period', period);
      if (account_id) qs.set('accountId', account_id);
      const queryStr = qs.toString();
      return request(`/api/v2/analytics/accounts${queryStr ? `?${queryStr}` : ''}`);
    }
  );

  register(
    'cf_get_post_metrics',
    'Get post-level performance metrics, watch duration, and engagement scores for published content. Requires scope: content:read.',
    {
      brand_id: z.string().trim().min(1).optional().describe('Optional brand ID filter'),
      platform: z.enum(['facebook', 'instagram', 'tiktok', 'youtube', 'threads']).optional().describe('Optional platform filter'),
      tag: z.enum(['h24', 'h72', 'd7', 'latest']).default('latest').describe('Snapshot age tag'),
      limit: z.number().int().min(1).max(200).default(50).describe('Max posts to return'),
      offset: z.number().int().min(0).default(0).describe('Offset for pagination'),
      sort_by: z.enum(['engagement_score', 'views', 'reach', 'likes', 'comments', 'shares', 'saves', 'avg_watch_sec', 'post_created_at']).default('engagement_score').describe('Sort field'),
      order: z.enum(['desc', 'asc']).default('desc').describe('Sort order'),
      insight_available: z.boolean().optional().describe('Filter by insight availability')
    },
    true,
    async ({ brand_id, platform, tag, limit, offset, sort_by, order, insight_available }) => {
      const qs = new URLSearchParams();
      if (brand_id) qs.set('brandId', brand_id);
      if (platform) qs.set('platform', platform);
      if (tag) qs.set('tag', tag);
      if (limit) qs.set('limit', String(limit));
      if (offset) qs.set('offset', String(offset));
      if (sort_by) qs.set('sortBy', sort_by);
      if (order) qs.set('order', order);
      if (insight_available !== undefined) qs.set('insightAvailable', String(insight_available));
      const queryStr = qs.toString();
      return request(`/api/v2/analytics/posts${queryStr ? `?${queryStr}` : ''}`);
    }
  );

  register(
    'cf_collect_metrics_now',
    'Trigger immediate collection of performance metrics from Meta Graph API and Repliz for all active accounts or a specific account. Requires scope: content:publish.',
    {
      dry_run: z.boolean().default(false).describe('When true, tests API connectivity and counts without writing to database'),
      account_id: z.string().trim().min(1).optional().describe('Optional specific publishing account ID to collect')
    },
    false,
    async ({ dry_run, account_id }) => {
      return request('/api/v2/analytics/collect', {
        method: 'POST',
        body: {
          dryRun: dry_run,
          accountId: account_id
        }
      });
    }
  );

  // ── TTS Studio Tools (ElevenLabs, MiniMax, Gemini) ──
  register(
    'cf_tts_list_voices',
    'List available TTS providers (elevenlabs, minimax, gemini), models, voice personas (ID/EN), parameter ranges, and API key readiness for the active tenant. Requires scope: content:read.',
    {
      provider: z.enum(['minimax', 'elevenlabs', 'gemini']).optional().describe('Optional provider filter'),
      language: z.enum(['id-ID', 'en-US']).optional().describe('Optional language filter')
    },
    true,
    async ({ provider, language }) => {
      const qs = new URLSearchParams();
      if (provider) qs.set('provider', provider);
      if (language) qs.set('language', language);
      const queryStr = qs.toString();
      return request(`/api/v2/tts-studio/voices${queryStr ? `?${queryStr}` : ''}`);
    }
  );

  register(
    'cf_tts_generate',
    'Synthesize one or more voiceover clips via TTS Studio (supports elevenlabs, minimax, gemini) and persist as a reusable batch with audio_url and optional word timings. Requires scope: content:create.',
    {
      clips: z.array(z.string().trim().min(1)).min(1).max(30).describe('Ordered array of narration text clips (1-30 clips)'),
      provider: z.enum(['elevenlabs', 'minimax', 'gemini']).default('elevenlabs').describe('TTS engine provider'),
      language: z.enum(['id-ID', 'en-US']).default('id-ID').describe('Target language for voice catalog resolution'),
      voice_persona: z.string().trim().min(1).optional().describe('Voice ID, persona name (e.g. Zan, Maya, Mark), or custom ElevenLabs VoiceLab ID'),
      model: z.string().trim().min(1).optional().describe('Provider model ID (e.g. eleven_multilingual_v2, eleven_turbo_v2_5, speech-2.8-turbo, speech-2.8-hd)'),
      speed: z.number().min(0.5).max(2.0).optional().describe('Speech speed (clamped to 0.7-1.2 for ElevenLabs, 0.5-2.0 for MiniMax/Gemini)'),
      volume: z.number().min(0.5).max(1.5).optional().describe('Speech volume for MiniMax/Gemini (ignored by ElevenLabs)'),
      stability: z.number().min(0.0).max(1.0).optional().describe('ElevenLabs voice stability (0.0-1.0, default 0.50)'),
      similarity_boost: z.number().min(0.0).max(1.0).optional().describe('ElevenLabs similarity boost (0.0-1.0, default 0.75)'),
      gemini_8s: z.boolean().optional().describe('Enable cognitive 8-second pacing control when using Gemini'),
      source_type: z.string().trim().min(1).optional().describe('Optional batch source label (default mcp_agent)'),
      source_ref_id: z.string().trim().min(1).optional().describe('Optional reference ID'),
      include_word_timings: z.boolean().default(false).describe('Include word-level timing spans when available (e.g. ElevenLabs)'),
      include_audio_base64: z.boolean().default(false).describe('Include base64 audio payload inline (supported for single-clip batches <= 5 MB)'),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ expected_tenant_id, ...body }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      const res = await request('/api/v2/tts-studio/batches', {
        method: 'POST',
        timeoutMs: 120000,
        body
      });
      if (!res || res.success === false) return res;
      const batchId = res.batch_id || res.batch?.id;
      return {
        ...res,
        clips: Array.isArray(res.clips) ? res.clips.map(c => decorateTtsClip(c, batchId)) : []
      };
    }
  );

  register(
    'cf_tts_list_batches',
    'List persisted TTS Studio batches for the active tenant (reusable in Video Studio). Requires scope: content:read.',
    {
      provider: z.enum(['elevenlabs', 'minimax', 'gemini']).optional().describe('Optional provider filter'),
      limit: z.number().int().min(1).max(50).default(20).describe('Maximum batches to return'),
      include_clips: z.boolean().default(false).describe('When true, includes completed clips per batch')
    },
    true,
    async ({ provider, limit, include_clips }) => {
      const qs = new URLSearchParams();
      if (provider) qs.set('provider', provider);
      if (limit) qs.set('limit', String(limit));
      if (include_clips) qs.set('include_clips', 'true');
      const queryStr = qs.toString();
      const res = await request(`/api/v2/tts-studio/batches${queryStr ? `?${queryStr}` : ''}`);
      if (!res || res.success === false) return res;
      if (include_clips && Array.isArray(res.batches)) {
        return {
          ...res,
          batches: res.batches.map(b => ({
            ...b,
            clips: Array.isArray(b.clips) ? b.clips.map(c => decorateTtsClip(c, b.id)) : []
          }))
        };
      }
      return res;
    }
  );

  register(
    'cf_tts_get_batch',
    'Get details and clip download URLs (with optional word timings or single-clip base64 audio) for a TTS Studio batch. Requires scope: content:read.',
    {
      batch_id: z.string().trim().min(1).describe('TTS Studio batch ID (ttsb_...)'),
      include_word_timings: z.boolean().default(false).describe('Include word-level timing spans when available'),
      clip_index: z.number().int().min(0).optional().describe('Optional specific clip index filter (required when include_audio_base64=true)'),
      include_audio_base64: z.boolean().default(false).describe('Return audio_base64 for the selected clip_index (max 5 MB)')
    },
    true,
    async ({ batch_id, include_word_timings, clip_index, include_audio_base64 }) => {
      const qs = new URLSearchParams();
      if (include_word_timings) qs.set('include_word_timings', 'true');
      if (clip_index !== undefined) qs.set('clip_index', String(clip_index));
      if (include_audio_base64) qs.set('include_audio_base64', 'true');
      const queryStr = qs.toString();
      const res = await request(`/api/v2/tts-studio/batches/${encodeURIComponent(batch_id)}${queryStr ? `?${queryStr}` : ''}`);
      if (!res || res.success === false) return res;
      return {
        ...res,
        clips: Array.isArray(res.clips) ? res.clips.map(c => decorateTtsClip(c, batch_id)) : []
      };
    }
  );

  register(
    'cf_tts_regenerate_clip',
    'Re-synthesize a single clip inside an existing TTS Studio batch (optionally updating text, voice_persona, model, or audio parameters). Requires scope: content:create.',
    {
      batch_id: z.string().trim().min(1).describe('Existing TTS Studio batch ID (ttsb_...)'),
      clip_index: z.number().int().min(0).describe('Zero-based clip index to regenerate'),
      text: z.string().trim().min(1).optional().describe('Optional replacement narration text for this clip'),
      provider: z.enum(['elevenlabs', 'minimax', 'gemini']).optional().describe('Optional provider override'),
      language: z.enum(['id-ID', 'en-US']).optional().describe('Optional target language override'),
      voice_persona: z.string().trim().min(1).optional().describe('Optional voice persona / ID override'),
      model: z.string().trim().min(1).optional().describe('Optional model ID override'),
      speed: z.number().min(0.5).max(2.0).optional(),
      volume: z.number().min(0.5).max(1.5).optional(),
      stability: z.number().min(0.0).max(1.0).optional(),
      similarity_boost: z.number().min(0.0).max(1.0).optional(),
      gemini_8s: z.boolean().optional(),
      include_word_timings: z.boolean().default(false),
      include_audio_base64: z.boolean().default(false),
      expected_tenant_id: z.string().trim().min(1).optional().describe('Optional tenant guard checked before calling API')
    },
    false,
    async ({ batch_id, expected_tenant_id, ...body }) => {
      const mismatch = await checkExpectedTenant(expected_tenant_id);
      if (mismatch) return mismatch;
      const res = await request(`/api/v2/tts-studio/batches/${encodeURIComponent(batch_id)}/regenerate`, {
        method: 'POST',
        timeoutMs: 120000,
        body
      });
      if (!res || res.success === false) return res;
      return {
        ...res,
        clip: decorateTtsClip(res.clip, batch_id)
      };
    }
  );

  // =========================================================================
  // Native Carousel Engine (Layer 1 Layout Template x Layer 2 Brand Identity)
  // =========================================================================

  register(
    'cf_list_carousel_templates',
    'List global Carousel Layout Templates (Layer 1) with slide type schemas, aspect ratio, and text length limits. Requires scope: content:read.',
    {},
    true,
    () => request('/api/operator/v2/carousels/templates')
  );

  register(
    'cf_list_carousel_identities',
    'List active Carousel Identities (Layer 2) for the active tenant, optionally filtered by brand_id. Requires scope: content:read.',
    {
      brand_id: z.string().trim().min(1).max(128).optional(),
      include_archived: z.boolean().default(false)
    },
    true,
    ({ brand_id, include_archived }) => {
      const qs = new URLSearchParams();
      if (brand_id) qs.set('brand_id', brand_id);
      if (include_archived) qs.set('include_archived', 'true');
      const qStr = qs.toString();
      return request(`/api/operator/v2/carousels/identities${qStr ? `?${qStr}` : ''}`);
    }
  );

  register(
    'cf_upsert_carousel_identity',
    'Create or update a brand Carousel Identity (logo_url, WCAG AA validated palette, tagline, entity/location footer, default CTA, forbidden_phrases, no_price_in_ads, default_vo, safe_zone_profile). Requires scope: automation:write.',
    {
      brand_id: z.string().trim().min(1).max(128),
      identity_key: z.string().trim().min(1).max(128),
      label: z.string().trim().min(1).max(200),
      logo_url: z.string().max(2000).optional(),
      default_layout_key: z.string().trim().min(1).max(128).default('architectural_editorial_v1'),
      tagline: z.string().max(300).optional(),
      entity: z.string().max(300).optional(),
      location: z.string().max(300).optional(),
      default_cta_title: z.string().max(300).optional(),
      default_cta_sub: z.string().max(500).optional(),
      palette: z.record(z.string()).optional(),
      forbidden_phrases: z.array(z.string().trim().min(1)).optional(),
      no_price_in_ads: z.boolean().optional(),
      default_vo: z.record(z.any()).optional(),
      safe_zone_profile: z.union([z.string().max(128), z.record(z.any())]).optional(),
      config_json: z.record(z.any()).optional(),
      status: z.enum(['active', 'archived']).default('active')
    },
    false,
    body => request('/api/operator/v2/carousels/identities', { method: 'POST', body })
  );

  register(
    'cf_create_carousel',
    'Render a 2-5 slide carousel PNG set + kontak.png contact sheet using a global Layout Template and brand Carousel Identity, enforce Claim Guard & Overflow Guard, sync to ContentFlow Hub, and save as pending_approval. Requires scope: content:create.',
    {
      brand_id: z.string().trim().min(1).max(128),
      carousel_identity_id: z.string().trim().min(1).max(128).optional(),
      layout_template_key: z.string().trim().min(1).max(128).default('architectural_editorial_v1'),
      title: z.string().trim().min(1).max(300),
      slides: z.array(z.record(z.any())).min(2).max(5),
      captions: z.object({
        default: z.string().max(5000).optional(),
        instagram: z.string().max(5000).optional(),
        facebook: z.string().max(5000).optional(),
        tiktok: z.string().max(5000).optional()
      }).optional()
    },
    false,
    body => request('/api/operator/v2/carousels', { method: 'POST', timeoutMs: 120000, body })
  );

  register(
    'cf_approve_carousel',
    'Approve or reject a rendered carousel draft (required to unlock live Repliz album publishing). Requires scope: content:approve.',
    {
      carousel_id: z.string().trim().min(1).max(128),
      action: z.enum(['approve', 'reject']),
      reason: z.string().max(1000).optional()
    },
    false,
    ({ carousel_id, action, reason }) =>
      request(`/api/operator/v2/carousels/${encodeURIComponent(carousel_id)}/approve`, {
        method: 'POST',
        body: { action, ...(reason ? { reason } : {}) }
      })
  );

  // 10. Static Ad & Post Engine + Ad Creative Pack Export (Gelombang 2)
  register(
    'cf_list_static_templates',
    'List global Static Image Layout Templates (4:5, 1:1, 9:16) and supported aspect ratios. Requires scope: content:read.',
    {},
    true,
    () => request('/api/operator/v2/static-templates')
  );

  register(
    'cf_create_static_image',
    'Render a single static ad or editorial post PNG (4:5, 1:1, 9:16) using a global layout template + Brand Creative Identity + optional product_id auto-pull (mockups & ad_rules), enforce Ad Compliance Guard & Overflow Guard, sync to ContentFlow Hub, and save as pending_approval. Requires scope: content:create.',
    {
      brand_id: z.string().trim().min(1).max(128),
      product_id: z.string().trim().min(1).max(128).optional(),
      carousel_identity_id: z.string().trim().min(1).max(128).optional(),
      layout_template_key: z.enum([
        'ad_hook_mockup_hp_v1',
        'ad_before_after_split_v1',
        'ad_hidden_cost_card_v1',
        'ad_product_spec_hero_v1',
        'post_editorial_single_v1'
      ]).default('ad_hook_mockup_hp_v1'),
      aspect_ratio: z.enum(['4:5', '1:1', '9:16']).default('4:5'),
      angle_tag: z.string().max(128).optional(),
      purpose: z.enum(['paid_ad', 'organic_post']).default('paid_ad'),
      title: z.string().trim().min(1).max(300),
      payload: z.record(z.any()),
      caption: z.string().max(5000).optional(),
      no_price_in_ads: z.boolean().optional()
    },
    false,
    body => request('/api/operator/v2/static-images', { method: 'POST', timeoutMs: 120000, body })
  );

  register(
    'cf_approve_static_image',
    'Approve or reject a rendered static ad/post image draft (required to unlock live publishing and Ad Creative Pack export). Requires scope: content:approve.',
    {
      static_id: z.string().trim().min(1).max(128),
      action: z.enum(['approve', 'reject']),
      reason: z.string().max(1000).optional()
    },
    false,
    ({ static_id, action, reason }) =>
      request(`/api/operator/v2/static-images/${encodeURIComponent(static_id)}/approve`, {
        method: 'POST',
        body: { action, ...(reason ? { reason } : {}) }
      })
  );

  register(
    'cf_export_ad_pack',
    'Verify all creative assets are approved, stage files fail-closed to Google Drive (HTTP 200 verified), persist an ad_creative_packs record, and return a Paperclip Advertiser manifest JSON (drive_urls, angle_tag, format, aspect_ratio, lp_url). Requires scope: automation:write.',
    {
      brand_id: z.string().trim().min(1).max(128),
      product_id: z.string().trim().min(1).max(128).optional(),
      pack_name: z.string().trim().min(1).max(200),
      angle_tag: z.string().max(128).optional(),
      item_ids: z.array(z.union([z.string().trim().min(1), z.record(z.any())])).optional(),
      static_ids: z.array(z.string().trim().min(1)).optional(),
      carousel_ids: z.array(z.string().trim().min(1)).optional(),
      remotion_ids: z.array(z.string().trim().min(1)).optional()
    },
    false,
    body => request('/api/operator/v2/ad-packs/export', { method: 'POST', timeoutMs: 180000, body })
  );

  // 11. Mesin Video Remotion Modular v2 (Gelombang 3)
  register(
    'cf_list_remotion_templates',
    'List modular Remotion video compositions (ExplainerModularV1, HybridClipOverlayV1, ProductQuickSpecV1) and supported dual-ratio formats (9:16, 4:5). Requires scope: content:read.',
    {},
    true,
    () => request('/api/operator/v2/remotion/templates')
  );

  register(
    'cf_create_remotion_video',
    'Validate storyboard (words/Claim Guard/no_price_in_ads/safe-zone) and queue a FIFO Remotion video render (concurrency: 1) for dual ratios (9:16 & 4:5) in draft (Rp0) or final (TTS Studio + ffprobe AV sync) mode. Requires scope: content:create.',
    {
      brand_id: z.string().trim().min(1).max(128),
      product_id: z.string().trim().min(1).max(128).optional(),
      carousel_identity_id: z.string().trim().min(1).max(128).optional(),
      composition_key: z.enum(['ExplainerModularV1', 'HybridClipOverlayV1', 'ProductQuickSpecV1']).default('ExplainerModularV1'),
      aspect_ratios: z.array(z.enum(['9:16', '4:5'])).min(1).max(2).default(['9:16', '4:5']),
      angle_tag: z.string().max(128).optional(),
      purpose: z.enum(['paid_ad', 'organic_post']).default('paid_ad'),
      title: z.string().trim().min(1).max(300),
      storyboard: z.record(z.any()),
      vo_mode: z.enum(['draft', 'final']).default('draft'),
      vo_config: z.record(z.any()).optional(),
      no_price_in_ads: z.boolean().optional()
    },
    false,
    body => request('/api/operator/v2/remotion/videos', { method: 'POST', body })
  );

  register(
    'cf_get_remotion_job_status',
    'Read Remotion render progress (queued/rendering/rendered/failed), percentage, output_urls (9:16 & 4:5), kontak-video.png contact_sheet_url, and approval_status. Requires scope: content:read.',
    {
      remotion_id: z.string().trim().min(1).max(128)
    },
    true,
    ({ remotion_id }) => request(`/api/operator/v2/remotion/videos/${encodeURIComponent(remotion_id)}`)
  );

  register(
    'cf_approve_remotion_video',
    'Approve or reject a rendered Remotion modular video (required to unlock live publishing and cf_export_ad_pack). Requires scope: content:approve.',
    {
      remotion_id: z.string().trim().min(1).max(128),
      action: z.enum(['approve', 'reject']),
      reason: z.string().max(1000).optional()
    },
    false,
    ({ remotion_id, action, reason }) =>
      request(`/api/operator/v2/remotion/videos/${encodeURIComponent(remotion_id)}/approve`, {
        method: 'POST',
        body: { action, ...(reason ? { reason } : {}) }
      })
  );

  return server;
}

export const createMaknaServer = createCfStudioServer;
