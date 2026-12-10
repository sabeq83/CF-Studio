/**
 * Carousel Render Service
 * Orchestrates Claim Guard, HTML rendering via Global Layout Template x Brand Carousel Identity,
 * Playwright/Chromium headless PNG capture + FIT_JS overflow detection, kontak.png generation,
 * storage persistence, and ContentFlow Hub synchronization.
 */

import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

import { getCarouselTemplate } from './carousel-templates/index.js';
import { validateCarouselClaims } from './carousel-guard.js';
import {
  getCarouselIdentity,
  getDefaultCarouselIdentityForBrand,
  createCarouselProject
} from './carousel-repository.js';
import { upsertContentFlowItem } from './contentflow-repository.js';
import { getR2Config, uploadVideoBufferToR2 } from './cloudflare-r2-client.js';
import { pgQuery } from './db-pg.js';
import { CAROUSEL_MIN_SLIDES, CAROUSEL_MAX_SLIDES } from './publishing-contract.js';

const execFileAsync = promisify(execFile);

function buildFallbackLogoDataUri(brandName = 'CF') {
  const initials = String(brandName || 'CF')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || 'CF';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="20" fill="#0F2F56"/><text x="60" y="74" text-anchor="middle" fill="#FFFFFF" font-family="Helvetica,Arial,sans-serif" font-size="48" font-weight="800">${initials}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export async function resolveLogoDataUri(logoUrl, brandName = 'CF') {
  const raw = String(logoUrl || '').trim();
  if (!raw) return buildFallbackLogoDataUri(brandName);
  if (raw.startsWith('data:image/')) return raw;

  if (/^https?:\/\//i.test(raw)) {
    try {
      const res = await fetch(raw, { redirect: 'follow' });
      if (res.ok) {
        const ct = res.headers.get('content-type') || 'image/png';
        const buf = Buffer.from(await res.arrayBuffer());
        return `data:${ct.split(';')[0]};base64,${buf.toString('base64')}`;
      }
    } catch (err) {
      console.warn('[Carousel Render] Gagal mengunduh logo URL, memakai fallback:', err.message);
    }
    return buildFallbackLogoDataUri(brandName);
  }

  const cleanRel = raw.replace(/^\/+/, '');
  const candidates = [
    path.join(process.cwd(), 'public', cleanRel),
    path.join(process.cwd(), cleanRel),
    raw
  ];
  const resolved = candidates.find(p => p && fs.existsSync(p));
  if (!resolved) {
    return buildFallbackLogoDataUri(brandName);
  }

  const buf = await fsp.readFile(resolved);
  const ext = path.extname(resolved).toLowerCase();
  const mime = ext === '.svg'
    ? 'image/svg+xml'
    : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : (ext === '.webp' ? 'image/webp' : 'image/png'));
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function findSystemChromeBinary() {
  const candidates = [
    process.env.GIM_CHROME,
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  return candidates.find(bin => fs.existsSync(bin)) || null;
}

async function renderHtmlWithSystemChrome(html, { width, height }) {
  const chromeBin = findSystemChromeBinary();
  if (!chromeBin) {
    throw new Error('Browser headless (Playwright Chromium / Google Chrome) tidak ditemukan di server.');
  }

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-carousel-'));
  const htmlPath = path.join(tmpDir, 'slide.html');
  const pngPath = path.join(tmpDir, 'slide.png');
  try {
    await fsp.writeFile(htmlPath, html, 'utf8');
    const fileUrl = `file://${htmlPath}`;
    const commonArgs = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--window-size=${width},${height}`,
      '--virtual-time-budget=2000'
    ];

    const { stdout: dom } = await execFileAsync(chromeBin, [...commonArgs, '--dump-dom', fileUrl], {
      maxBuffer: 10 * 1024 * 1024
    });
    const m = String(dom || '').match(/<title>([\s\S]*?)<\/title>/i);
    const title = m ? m[1].trim() : 'UNKNOWN';

    await execFileAsync(chromeBin, [...commonArgs, '--hide-scrollbars', `--screenshot=${pngPath}`, fileUrl], {
      maxBuffer: 10 * 1024 * 1024
    });
    const pngBuffer = await fsp.readFile(pngPath);
    return { pngBuffer, statusTitle: title };
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Default HTML -> PNG renderer using Playwright Chromium, with seamless fallback to system Chrome headless.
 */
export async function createDefaultBatchRenderer() {
  let browser = null;
  try {
    const pw = await import('playwright');
    browser = await pw.chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-gpu']
    });
  } catch (pwErr) {
    console.warn('[Carousel Render] Playwright Chromium tidak siap, beralih ke Chrome headless CLI:', pwErr.message);
    browser = null;
  }

  return {
    async render(html, { width, height }) {
      if (!browser) {
        return renderHtmlWithSystemChrome(html, { width, height });
      }
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      try {
        await page.setContent(html, { waitUntil: 'load' });
        const statusTitle = (await page.title()).trim() || 'OK 1.00';
        const pngBuffer = await page.screenshot({ type: 'png', fullPage: false });
        return { pngBuffer, statusTitle };
      } finally {
        await page.close().catch(() => {});
      }
    },
    async close() {
      if (browser) {
        await browser.close().catch(() => {});
        browser = null;
      }
    }
  };
}

async function persistCarouselAsset({ tenantId, carouselId, filename, buffer, uploadToR2 = true }) {
  const safeTenant = String(tenantId || 'default_tenant').replace(/[^a-zA-Z0-9_-]/g, '_');
  const relDir = path.join('uploads', 'carousels', safeTenant, carouselId);
  const absDir = path.join(process.cwd(), 'public', relDir);
  await fsp.mkdir(absDir, { recursive: true });
  const absFile = path.join(absDir, filename);
  await fsp.writeFile(absFile, buffer);

  const localUrl = `/${relDir.replace(/\\/g, '/')}/${filename}`;

  if (uploadToR2) {
    try {
      const r2 = await getR2Config(tenantId);
      if (r2?.isConfigured) {
        const key = `carousels/${safeTenant}/${carouselId}/${filename}`;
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
      console.warn(`[Carousel Render] Upload R2 dilewati untuk ${filename}, pakai aset lokal:`, r2Err.message);
    }
  }

  return { url: localUrl, localUrl };
}

/**
 * Pure render + guard pipeline (reusable by both production service and unit tests).
 */
export async function renderCarouselSlides({
  title,
  slides,
  captions = {},
  identity,
  layoutTemplateKey = 'architectural_editorial_v1',
  renderer = null
}) {
  if (!Array.isArray(slides) || slides.length < CAROUSEL_MIN_SLIDES || slides.length > CAROUSEL_MAX_SLIDES) {
    const err = new Error(
      `Jumlah slide carousel harus antara ${CAROUSEL_MIN_SLIDES} sampai ${CAROUSEL_MAX_SLIDES} (diterima: ${Array.isArray(slides) ? slides.length : 0}).`
    );
    err.code = 'CAROUSEL_SLIDE_COUNT_INVALID';
    err.status = 400;
    throw err;
  }

  const template = getCarouselTemplate(layoutTemplateKey);
  const forbiddenPhrases = identity?.config_json?.forbidden_phrases || [];
  const claimCheck = validateCarouselClaims({ title, slides, captions }, forbiddenPhrases);
  if (!claimCheck.passed) {
    const err = new Error(
      `Gagal Claim Guard / Anti-Slop (${claimCheck.issues.length} temuan): ${claimCheck.issues.map(i => `${i.path}: ${i.reason}`).join('; ')}`
    );
    err.code = 'CAROUSEL_CLAIM_GUARD_FAILED';
    err.status = 422;
    err.issues = claimCheck.issues;
    throw err;
  }

  const brandName = identity?.config_json?.brand_name || identity?.label || 'BRAND';
  const logoUri = await resolveLogoDataUri(identity?.logo_url, brandName);

  const ownedRenderer = !renderer;
  const activeRenderer = renderer || (await createDefaultBatchRenderer());

  const slideBuffers = [];
  const slideStatuses = [];
  const overflowSlides = [];

  try {
    for (let i = 0; i < slides.length; i++) {
      const idx = i + 1;
      const html = template.buildSlideHtml(slides[i], idx, slides.length, identity, logoUri);
      const { pngBuffer, statusTitle } = await activeRenderer.render(html, {
        width: template.width,
        height: template.height
      });
      const isOverflow = String(statusTitle || '').startsWith('OVERFLOW');
      slideBuffers.push(pngBuffer);
      slideStatuses.push({
        slide_number: idx,
        type: slides[i]?.type || '',
        status: statusTitle,
        overflow: isOverflow
      });
      if (isOverflow) {
        overflowSlides.push(idx);
      }
    }

    const contactSpec = template.buildContactSheetSpec(slideBuffers, {
      label: title || 'carousel',
      brandName
    });
    const { pngBuffer: contactSheetBuffer } = await activeRenderer.render(contactSpec.html, {
      width: contactSpec.width,
      height: contactSpec.height
    });

    if (overflowSlides.length > 0) {
      const err = new Error(
        `OVERFLOW terdeteksi pada slide nomor: ${overflowSlides.join(', ')}. Pendekkan teks pada slide tersebut lalu render ulang.`
      );
      err.code = 'CAROUSEL_OVERFLOW_DETECTED';
      err.status = 422;
      err.overflow_slides = overflowSlides;
      err.slide_statuses = slideStatuses;
      throw err;
    }

    return {
      slideBuffers,
      contactSheetBuffer,
      slideStatuses,
      templateKey: template.meta.key
    };
  } finally {
    if (ownedRenderer && activeRenderer?.close) {
      await activeRenderer.close();
    }
  }
}

/**
 * End-to-end creation flow:
 * Resolve identity -> Claim Guard -> Headless render PNGs + kontak.png -> Persist files ->
 * Sync to ContentFlow Hub (source_type: 'carousel') -> Insert carousel_projects (pending_approval).
 */
export async function createAndRenderCarousel({
  tenantId,
  brandId,
  carouselIdentityId = null,
  layoutTemplateKey = null,
  title,
  slides,
  captions = {},
  createdBy = 'operator',
  renderer = null,
  uploadToR2 = true
}) {
  const cleanBrandId = String(brandId || '').trim();
  const cleanTitle = String(title || '').trim();
  if (!cleanBrandId) {
    const err = new Error('brand_id wajib diisi.');
    err.code = 'CAROUSEL_BRAND_REQUIRED';
    err.status = 400;
    throw err;
  }
  if (!cleanTitle) {
    const err = new Error('title wajib diisi.');
    err.code = 'CAROUSEL_TITLE_REQUIRED';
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
      const err = new Error(`Belum ada Carousel Identity aktif untuk brand "${cleanBrandId}". Buat terlebih dahulu via cf_upsert_carousel_identity.`);
      err.code = 'CAROUSEL_IDENTITY_NOT_FOUND';
      err.status = 404;
      throw err;
    }
  }

  const effectiveLayoutKey = String(layoutTemplateKey || identity.default_layout_key || 'architectural_editorial_v1').trim();
  const rendered = await renderCarouselSlides({
    title: cleanTitle,
    slides,
    captions,
    identity,
    layoutTemplateKey: effectiveLayoutKey,
    renderer
  });

  const carouselId = `car_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const mediaUrls = [];
  for (let i = 0; i < rendered.slideBuffers.length; i++) {
    const filename = `slide-${String(i + 1).padStart(2, '0')}.png`;
    const saved = await persistCarouselAsset({
      tenantId,
      carouselId,
      filename,
      buffer: rendered.slideBuffers[i],
      uploadToR2
    });
    mediaUrls.push(saved.url);
  }

  const savedContact = await persistCarouselAsset({
    tenantId,
    carouselId,
    filename: `kontak-${carouselId}.png`,
    buffer: rendered.contactSheetBuffer,
    uploadToR2
  });
  const contactSheetUrl = savedContact.url;

  // Resolve brand name for ContentFlow Hub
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

  const contentFlowId = `cf_${carouselId}`;
  const normalizedCaptions = captions && typeof captions === 'object' ? captions : {};
  const defaultCaption = normalizedCaptions.default || normalizedCaptions.instagram || normalizedCaptions.facebook || normalizedCaptions.tiktok || '';

  // Sync item to ContentFlow Hub so post-publish metrics (cf_get_post_metrics) & library connect seamlessly
  try {
    await upsertContentFlowItem({
      id: contentFlowId,
      source_type: 'carousel',
      source_campaign_id: carouselId,
      source_item_id: carouselId,
      account_name: String(brandName || 'umum').toLowerCase(),
      brand_profile_id: cleanBrandId,
      video_id: carouselId,
      campaign_title: cleanTitle,
      hook: slides[0]?.judul || cleanTitle,
      caption: defaultCaption,
      production_date: new Date().toISOString().slice(0, 10),
      url_asset: mediaUrls[0],
      nextcloud_url: contactSheetUrl || mediaUrls[0],
      pipeline_status: 'Pending Approval',
      content_kind: 'carousel',
      social_media_package_json: JSON.stringify({
        media_type: 'carousel',
        carousel_id: carouselId,
        carousel_identity_id: identity.id,
        layout_template_key: effectiveLayoutKey,
        media_urls: mediaUrls,
        contact_sheet_url: contactSheetUrl,
        captions: normalizedCaptions,
        approval_status: 'pending_approval',
        title: cleanTitle
      })
    });
  } catch (cfErr) {
    console.warn('[Carousel Render] Warning sinkronisasi ContentFlow Hub:', cfErr.message);
  }

  const project = await createCarouselProject(tenantId, {
    id: carouselId,
    brand_id: cleanBrandId,
    carousel_identity_id: identity.id,
    layout_template_key: effectiveLayoutKey,
    title: cleanTitle,
    slides_json: slides,
    captions_json: normalizedCaptions,
    media_urls_json: mediaUrls,
    contact_sheet_url: contactSheetUrl,
    content_flow_id: contentFlowId,
    render_status: 'rendered',
    approval_status: 'pending_approval',
    created_by: createdBy
  });

  return {
    carousel_id: project.id,
    content_id: project.content_flow_id || project.id,
    brand_id: project.brand_id,
    carousel_identity_id: project.carousel_identity_id,
    layout_template_key: project.layout_template_key,
    title: project.title,
    media_urls: mediaUrls,
    contact_sheet_url: contactSheetUrl,
    slide_statuses: rendered.slideStatuses,
    approval_status: project.approval_status,
    project
  };
}
