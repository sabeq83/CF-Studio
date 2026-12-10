/**
 * Static Image Render Service
 * Orchestrates product metadata/mockup auto-pull, Ad Compliance Guard,
 * Global Layout Template x Brand Creative Identity rendering (4:5, 1:1, 9:16),
 * Overflow Guard, storage persistence, and ContentFlow Hub sync.
 */

import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';

import {
  getCarouselIdentity,
  getDefaultCarouselIdentityForBrand
} from './carousel-repository.js';
import { createDefaultBatchRenderer, resolveLogoDataUri } from './carousel-render-service.js';
import { validateStaticCompliance } from './static-guard.js';
import { getStaticTemplate, normalizeStaticAspectRatio } from './static-templates/index.js';
import { createStaticProject } from './static-repository.js';
import { upsertContentFlowItem } from './contentflow-repository.js';
import { getR2Config, uploadVideoBufferToR2 } from './cloudflare-r2-client.js';
import { pgQuery } from './db-pg.js';

function parseJsonSafe(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

async function resolveOptionalVisualDataUri(rawUrl) {
  const raw = String(rawUrl || '').trim();
  if (!raw) return null;
  if (raw.startsWith('data:image/')) return raw;

  if (/^https?:\/\//i.test(raw)) {
    try {
      const res = await fetch(raw, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const ct = res.headers.get('content-type') || 'image/png';
        const buf = Buffer.from(await res.arrayBuffer());
        return `data:${ct.split(';')[0]};base64,${buf.toString('base64')}`;
      }
    } catch (err) {
      console.warn('[Static Render] Gagal mengunduh visual asset:', err.message);
    }
    return null;
  }

  const cleanRel = raw.replace(/^\/+/, '');
  const candidates = [
    path.join(process.cwd(), 'public', cleanRel),
    path.join(process.cwd(), cleanRel),
    raw
  ];
  const resolved = candidates.find(p => p && fs.existsSync(p));
  if (!resolved) return null;

  const buf = await fsp.readFile(resolved);
  const ext = path.extname(resolved).toLowerCase();
  const mime = ext === '.svg'
    ? 'image/svg+xml'
    : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : (ext === '.webp' ? 'image/webp' : 'image/png'));
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function persistStaticAsset({ tenantId, staticId, filename, buffer, uploadToR2 = true }) {
  const safeTenant = String(tenantId || 'default_tenant').replace(/[^a-zA-Z0-9_-]/g, '_');
  const relDir = path.join('uploads', 'statics', safeTenant, staticId);
  const absDir = path.join(process.cwd(), 'public', relDir);
  await fsp.mkdir(absDir, { recursive: true });
  const absFile = path.join(absDir, filename);
  await fsp.writeFile(absFile, buffer);

  const localUrl = `/${relDir.replace(/\\/g, '/')}/${filename}`;

  if (uploadToR2) {
    try {
      const r2 = await getR2Config(tenantId);
      if (r2?.isConfigured) {
        const key = `statics/${safeTenant}/${staticId}/${filename}`;
        const uploaded = await uploadVideoBufferToR2({
          buffer,
          key,
          contentType: 'image/png',
          tenantId
        });
        if (uploaded?.publicUrl) {
          return { url: uploaded.publicUrl, localUrl };
        }
      }
    } catch (r2Err) {
      console.warn(`[Static Render] Upload R2 dilewati untuk ${filename}, pakai aset lokal:`, r2Err.message);
    }
  }

  return { url: localUrl, localUrl };
}

/**
 * Resolves automatic product context from product_extractions (asset_kit_json.mockups + product_meta_json.ad_rules).
 */
export async function resolveProductContextForStatic({ tenantId, productId, payload = {} }) {
  if (!productId) {
    return { product: null, productMeta: {}, assetKit: {}, enrichedPayload: { ...payload } };
  }

  const res = await pgQuery(
    `SELECT id, product_name, product_type, product_description, unique_selling_point,
            product_meta_json, asset_kit_json, clean_photo_url, cleaned_photo_url, photo_url, raw_photo_url
     FROM product_extractions
     WHERE tenant_id = $1 AND id = $2
     LIMIT 1`,
    [tenantId, String(productId).trim()]
  );
  const product = res.rows[0] || null;
  if (!product) {
    const err = new Error(`Produk "${productId}" tidak ditemukan di tenant ini.`);
    err.code = 'STATIC_PRODUCT_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  const productMeta = parseJsonSafe(product.product_meta_json, {});
  const assetKit = parseJsonSafe(product.asset_kit_json, {});
  const mockups = Array.isArray(assetKit.mockups) ? assetKit.mockups : [];
  const firstMockup = mockups
    .map(m => (typeof m === 'string' ? m : (m?.url || m?.path || '')))
    .find(Boolean);
  const fallbackPhoto = product.clean_photo_url || product.cleaned_photo_url || product.photo_url || product.raw_photo_url || null;

  const enrichedPayload = { ...payload };
  if (!enrichedPayload.mockups && mockups.length > 0) {
    enrichedPayload.mockups = mockups;
  }
  if (!enrichedPayload.mockup_url && !enrichedPayload.image_url) {
    const autoVisual = firstMockup || fallbackPhoto;
    if (autoVisual) {
      enrichedPayload.mockup_url = autoVisual;
    }
  }
  if (!enrichedPayload.cta_cue && productMeta?.ad_rules?.default_cta) {
    enrichedPayload.cta_cue = String(productMeta.ad_rules.default_cta);
  }
  if (!enrichedPayload.product_label && product.product_name) {
    enrichedPayload.product_label = product.product_name;
  }

  return { product, productMeta, assetKit, enrichedPayload };
}

/**
 * Pure render + compliance + overflow pipeline (also usable directly by tests with mocked renderer).
 */
export async function renderStaticImageAsset({
  title,
  payload = {},
  caption = '',
  identity,
  layoutTemplateKey = 'ad_hook_mockup_hp_v1',
  aspectRatio = '4:5',
  purpose = 'paid_ad',
  productMeta = {},
  noPriceInAds = undefined,
  renderer = null
}) {
  const dims = normalizeStaticAspectRatio(aspectRatio);
  const template = getStaticTemplate(layoutTemplateKey);

  const compliance = validateStaticCompliance({
    title,
    payload,
    caption,
    identity,
    productMeta,
    purpose,
    noPriceInAds
  });
  if (!compliance.passed) {
    const err = new Error(
      `Gagal Ad Compliance Guard (${compliance.issues.length} temuan): ${compliance.issues.map(i => `${i.path}: ${i.reason}`).join('; ')}`
    );
    err.code = 'STATIC_COMPLIANCE_FAILED';
    err.status = 422;
    err.issues = compliance.issues;
    throw err;
  }

  const brandName = identity?.config_json?.brand_name || identity?.label || 'BRAND';
  const logoDataUri = await resolveLogoDataUri(identity?.logo_url, brandName);
  const rawVisual = payload?.mockup_url || payload?.image_url || (Array.isArray(payload?.mockups) ? (typeof payload.mockups[0] === 'string' ? payload.mockups[0] : payload.mockups[0]?.url) : null);
  const assetDataUri = await resolveOptionalVisualDataUri(rawVisual);

  const html = template.buildHtml(payload, {
    identity,
    logoDataUri,
    assetDataUri,
    aspectRatio: dims.key
  });

  const ownedRenderer = !renderer;
  const activeRenderer = renderer || (await createDefaultBatchRenderer());
  try {
    const { pngBuffer, statusTitle } = await activeRenderer.render(html, {
      width: dims.width,
      height: dims.height
    });
    const isOverflow = String(statusTitle || '').startsWith('OVERFLOW');
    if (isOverflow) {
      const err = new Error(
        `Teks melebihi batas kanvas ${dims.key} (${statusTitle}). Ringkas teks lalu coba lagi.`
      );
      err.code = 'STATIC_OVERFLOW_GUARD';
      err.status = 422;
      err.status_title = statusTitle;
      throw err;
    }

    return {
      pngBuffer,
      statusTitle,
      dimensions: dims,
      compliance
    };
  } finally {
    if (ownedRenderer && activeRenderer?.close) {
      await activeRenderer.close();
    }
  }
}

export async function createAndRenderStaticImage({
  tenantId,
  brandId,
  productId = null,
  carouselIdentityId = null,
  layoutTemplateKey = null,
  aspectRatio = '4:5',
  angleTag = null,
  purpose = 'paid_ad',
  title,
  payload = {},
  caption = '',
  noPriceInAds = undefined,
  createdBy = 'operator',
  uploadToR2 = true,
  renderer = null
}) {
  const cleanBrandId = String(brandId || '').trim();
  const cleanTitle = String(title || '').trim();
  const cleanPurpose = ['paid_ad', 'organic_post'].includes(String(purpose || 'paid_ad').trim())
    ? String(purpose || 'paid_ad').trim()
    : 'paid_ad';

  if (!cleanBrandId) {
    const err = new Error('brand_id wajib diisi.');
    err.code = 'STATIC_BRAND_REQUIRED';
    err.status = 400;
    throw err;
  }
  if (!cleanTitle) {
    const err = new Error('title wajib diisi.');
    err.code = 'STATIC_TITLE_REQUIRED';
    err.status = 400;
    throw err;
  }

  let identity = null;
  if (carouselIdentityId) {
    identity = await getCarouselIdentity(tenantId, carouselIdentityId);
    if (!identity) {
      const err = new Error(`Carousel identity "${carouselIdentityId}" tidak ditemukan di tenant ini.`);
      err.code = 'CAROUSEL_IDENTITY_NOT_FOUND';
      err.status = 404;
      throw err;
    }
    if (identity.brand_id !== cleanBrandId) {
      const err = new Error(`Carousel identity "${carouselIdentityId}" bukan milik brand "${cleanBrandId}".`);
      err.code = 'CAROUSEL_IDENTITY_BRAND_MISMATCH';
      err.status = 400;
      throw err;
    }
  } else {
    identity = await getDefaultCarouselIdentityForBrand(tenantId, cleanBrandId);
    if (!identity) {
      const err = new Error(`Belum ada Brand Creative Identity aktif untuk brand "${cleanBrandId}". Buat terlebih dahulu via cf_upsert_carousel_identity.`);
      err.code = 'CAROUSEL_IDENTITY_NOT_FOUND';
      err.status = 404;
      throw err;
    }
  }

  const { product, productMeta, enrichedPayload } = await resolveProductContextForStatic({
    tenantId,
    productId,
    payload
  });

  const effectiveLayoutKey = String(layoutTemplateKey || 'ad_hook_mockup_hp_v1').trim();
  const dims = normalizeStaticAspectRatio(aspectRatio);

  const rendered = await renderStaticImageAsset({
    title: cleanTitle,
    payload: enrichedPayload,
    caption,
    identity,
    layoutTemplateKey: effectiveLayoutKey,
    aspectRatio: dims.key,
    purpose: cleanPurpose,
    productMeta,
    noPriceInAds,
    renderer
  });

  const staticId = `stc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const filename = `static-${dims.key.replace(':', 'x')}.png`;
  const saved = await persistStaticAsset({
    tenantId,
    staticId,
    filename,
    buffer: rendered.pngBuffer,
    uploadToR2
  });

  let brandName = identity.label || 'umum';
  try {
    const bpRes = await pgQuery(
      `SELECT brand_name FROM brand_profiles WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [cleanBrandId, tenantId]
    );
    if (bpRes.rows[0]?.brand_name) {
      brandName = bpRes.rows[0].brand_name;
    }
  } catch (_) {}

  const contentFlowId = `cf_${staticId}`;
  try {
    await upsertContentFlowItem({
      id: contentFlowId,
      source_type: 'static_ad',
      source_campaign_id: staticId,
      source_item_id: staticId,
      account_name: String(brandName || 'umum').toLowerCase(),
      brand_profile_id: cleanBrandId,
      video_id: staticId,
      campaign_title: cleanTitle,
      hook: enrichedPayload.headline || cleanTitle,
      caption: caption || '',
      production_date: new Date().toISOString().slice(0, 10),
      url_asset: saved.url,
      nextcloud_url: saved.url,
      pipeline_status: 'Pending Approval',
      content_kind: 'static_ad',
      social_media_package_json: JSON.stringify({
        media_type: 'image',
        static_id: staticId,
        product_id: product?.id || productId || null,
        carousel_identity_id: identity.id,
        layout_template_key: effectiveLayoutKey,
        aspect_ratio: dims.key,
        angle_tag: angleTag || null,
        purpose: cleanPurpose,
        media_url: saved.url,
        caption: caption || '',
        approval_status: 'pending_approval',
        title: cleanTitle
      })
    });
  } catch (cfErr) {
    console.warn('[Static Render] Warning sinkronisasi ContentFlow Hub:', cfErr.message);
  }

  const project = await createStaticProject(tenantId, {
    id: staticId,
    brand_id: cleanBrandId,
    product_id: product?.id || productId || null,
    carousel_identity_id: identity.id,
    layout_template_key: effectiveLayoutKey,
    aspect_ratio: dims.key,
    angle_tag: angleTag || null,
    purpose: cleanPurpose,
    title: cleanTitle,
    payload_json: enrichedPayload,
    caption: caption || '',
    media_url: saved.url,
    content_flow_id: contentFlowId,
    render_status: 'rendered',
    approval_status: 'pending_approval',
    created_by: createdBy
  });

  return {
    static_id: project.id,
    content_id: project.content_flow_id || project.id,
    brand_id: project.brand_id,
    product_id: project.product_id,
    carousel_identity_id: project.carousel_identity_id,
    layout_template_key: project.layout_template_key,
    aspect_ratio: project.aspect_ratio,
    angle_tag: project.angle_tag,
    purpose: project.purpose,
    title: project.title,
    media_url: saved.url,
    status_title: rendered.statusTitle,
    compliance: rendered.compliance,
    approval_status: project.approval_status,
    project
  };
}
