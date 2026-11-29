import fs from 'fs';
import path from 'path';
import { detectImageMime, readLocalImageToBuffer, sha256Hex } from './product-image-storage.js';
import {
  ALLOWED_RESEARCH_IMAGE_MIMES,
  MAX_RESEARCH_IMAGE_BYTES,
  decodeResearchBase64Image,
  validateResearchImageBuffer
} from './product-research-image-storage.js';

function sanitizeSegment(value, fallback = 'item') {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 64);
  return cleaned || fallback;
}

function isBlockedHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host === '::1' || host.endsWith('.local')) return true;
  if (/^127\./.test(host)) return true;
  if (/^10\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true;
  if (/^0\./.test(host)) return true;
  return false;
}

export async function saveResearchBatchImage({
  tenantId,
  batchId,
  itemId,
  kind = 'raw',
  buffer
}) {
  if (!tenantId || tenantId === '__none__') {
    const err = new Error('Tenant tidak valid untuk penyimpanan foto batch.');
    err.status = 403;
    throw err;
  }

  const mimeType = validateResearchImageBuffer(buffer);
  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp';
  const tenantSafe = sanitizeSegment(tenantId, 'tenant');
  const batchSafe = sanitizeSegment(batchId, 'batch');
  const itemSafe = sanitizeSegment(itemId, 'item');
  const kindSafe = ['raw', 'upload', 'studio', 'gallery'].includes(kind) ? kind : 'raw';
  const sha256 = sha256Hex(buffer);

  const fileName = `${itemSafe}_${kindSafe}_${sha256.slice(0, 12)}.${ext}`;
  const dirPath = path.join(process.cwd(), 'public', 'uploads', 'research-batches', tenantSafe, batchSafe);
  await fs.promises.mkdir(dirPath, { recursive: true });

  const absolutePath = path.join(dirPath, fileName);
  if (!fs.existsSync(absolutePath)) {
    await fs.promises.writeFile(absolutePath, buffer);
  }

  const relativePath = `/uploads/research-batches/${tenantSafe}/${batchSafe}/${fileName}`;
  return {
    relativePath,
    absolutePath,
    sha256,
    mimeType,
    sizeBytes: buffer.length
  };
}

export function resolveResearchBatchImageAbsolutePath({ relativePath, tenantId }) {
  if (!relativePath || typeof relativePath !== 'string' || !tenantId || tenantId === '__none__') {
    return null;
  }
  const tenantSafe = sanitizeSegment(tenantId, '');
  if (!tenantSafe) return null;

  const expectedPrefix = `/uploads/research-batches/${tenantSafe}/`;
  if (!relativePath.startsWith(expectedPrefix)) {
    return null;
  }

  const tenantBaseDir = path.resolve(process.cwd(), 'public', 'uploads', 'research-batches', tenantSafe);
  const cleanRel = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  const resolved = path.resolve(process.cwd(), 'public', cleanRel);

  if (!resolved.startsWith(tenantBaseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export async function downloadRemoteResearchImage(rawUrl, { fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('URL gambar tidak valid.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Protokol URL gambar wajib http atau https.');
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('Host gambar tidak diizinkan.');
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(parsed.toString(), {
      method: 'GET',
      signal: ctrl.signal,
      headers: { Accept: 'image/*' }
    });
    if (!res.ok) {
      throw new Error(`Gagal mengunduh gambar (${res.status}).`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!buffer.length || buffer.length > MAX_RESEARCH_IMAGE_BYTES) {
      throw new Error('Ukuran gambar unduhan tidak valid atau melebihi 5 MB.');
    }
    const mimeType = detectImageMime(buffer);
    if (!mimeType || !ALLOWED_RESEARCH_IMAGE_MIMES.has(mimeType)) {
      throw new Error('Format gambar unduhan bukan jpg, png, atau webp.');
    }
    return { buffer, mimeType };
  } finally {
    clearTimeout(timer);
  }
}

export async function persistResearchPhotoFromInput({
  tenantId,
  batchId,
  itemId,
  kind = 'raw',
  buffer = null,
  photoBase64 = null,
  photoUrl = null,
  fetchImpl = globalThis.fetch
}) {
  let resolvedBuffer = buffer;
  if (!resolvedBuffer && photoBase64) {
    resolvedBuffer = decodeResearchBase64Image(photoBase64).buffer;
  }
  if (!resolvedBuffer && photoUrl && /^https?:\/\//i.test(String(photoUrl))) {
    const dl = await downloadRemoteResearchImage(photoUrl, { fetchImpl });
    resolvedBuffer = dl.buffer;
  }
  if (!resolvedBuffer) {
    return null;
  }
  return await saveResearchBatchImage({
    tenantId,
    batchId,
    itemId,
    kind,
    buffer: resolvedBuffer
  });
}

export async function loadResearchImageBuffer({
  sourcePathOrUrl,
  tenantId,
  fetchImpl = globalThis.fetch
}) {
  if (!sourcePathOrUrl || typeof sourcePathOrUrl !== 'string') return null;

  if (sourcePathOrUrl.startsWith('/uploads/research-batches/')) {
    const abs = resolveResearchBatchImageAbsolutePath({ relativePath: sourcePathOrUrl, tenantId });
    if (abs && fs.existsSync(abs)) {
      const buffer = await fs.promises.readFile(abs);
      return { buffer, mimeType: detectImageMime(buffer) || 'image/jpeg', localPath: sourcePathOrUrl };
    }
    return null;
  }

  if (sourcePathOrUrl.startsWith('/uploads/')) {
    const buffer = readLocalImageToBuffer(sourcePathOrUrl);
    if (buffer) {
      return { buffer, mimeType: detectImageMime(buffer) || 'image/jpeg', localPath: sourcePathOrUrl };
    }
    return null;
  }

  if (/^https?:\/\//i.test(sourcePathOrUrl)) {
    const dl = await downloadRemoteResearchImage(sourcePathOrUrl, { fetchImpl });
    return { buffer: dl.buffer, mimeType: dl.mimeType, localPath: null };
  }

  return null;
}

export function toResearchImageProxyUrl(value) {
  if (!value || typeof value !== 'string') return null;
  if (value.startsWith('/uploads/research-batches/')) {
    return `/api/research/image?path=${encodeURIComponent(value)}`;
  }
  if (value.startsWith('/uploads/products/')) {
    return `/api/v2/products/image?path=${encodeURIComponent(value)}`;
  }
  return value;
}
