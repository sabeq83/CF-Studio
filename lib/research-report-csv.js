function parseUrlSafe(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return new URL(raw.trim());
  } catch {
    return null;
  }
}

function isShopeeHost(hostname = '') {
  const host = String(hostname || '').toLowerCase();
  return host === 'shopee.co.id' || host.endsWith('.shopee.co.id') || /^shopee\.[a-z.]+$/i.test(host) || /\.shopee\.[a-z.]+$/i.test(host);
}

function isTokopediaHost(hostname = '') {
  const host = String(hostname || '').toLowerCase();
  return host === 'tokopedia.com' || host.endsWith('.tokopedia.com');
}

function extractShopeeIdsFromUrl(rawUrl) {
  const parsed = parseUrlSafe(rawUrl);
  const target = parsed ? parsed.pathname : String(rawUrl || '');
  const productMatch = target.match(/\/product\/(\d+)\/(\d+)(?:\/|$)/);
  if (productMatch) {
    return { shopId: productMatch[1], itemId: productMatch[2] };
  }
  const slugMatch = target.match(/-i\.(\d+)\.(\d+)(?:\/|$)/);
  if (slugMatch) {
    return { shopId: slugMatch[1], itemId: slugMatch[2] };
  }
  return null;
}

/**
 * Normalize marketplace product URLs to their canonical CSV report format:
 * Shopee -> https://shopee.co.id/product/<shop_id>/<item_id>
 * Tokopedia -> https://www.tokopedia.com/<toko>/<produk>
 */
export function canonicalizeMarketplaceUrl(item = {}) {
  const candidates = [
    item?.canonical_url,
    item?.source_url,
    item?.url_produk_lengkap,
    item?.input_url
  ]
    .filter(Boolean)
    .map(u => String(u).trim())
    .filter(Boolean);

  const marketplace = String(item?.marketplace || '').trim().toLowerCase();
  const rawShopId = String(item?.raw_product?.shop_id || '').trim();
  const rawItemId = String(item?.raw_product?.item_id || '').trim();
  const hasRawShopeeIds = /^\d+$/.test(rawShopId) && /^\d+$/.test(rawItemId);

  for (const url of candidates) {
    const parsed = parseUrlSafe(url);
    if (parsed && isShopeeHost(parsed.hostname)) {
      const ids = extractShopeeIdsFromUrl(url);
      if (ids) {
        return `https://shopee.co.id/product/${ids.shopId}/${ids.itemId}`;
      }
      if (hasRawShopeeIds) {
        return `https://shopee.co.id/product/${rawShopId}/${rawItemId}`;
      }
    } else if (!parsed) {
      const ids = extractShopeeIdsFromUrl(url);
      if (ids) {
        return `https://shopee.co.id/product/${ids.shopId}/${ids.itemId}`;
      }
    }
  }

  for (const url of candidates) {
    const parsed = parseUrlSafe(url);
    if (parsed && isTokopediaHost(parsed.hostname)) {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2) {
        return `https://www.tokopedia.com/${segments[0]}/${segments[1]}`;
      }
      if (segments.length === 1) {
        return `https://www.tokopedia.com/${segments[0]}`;
      }
      return 'https://www.tokopedia.com';
    }
  }

  if (hasRawShopeeIds && (marketplace === 'shopee' || marketplace === '' || marketplace === 'auto')) {
    return `https://shopee.co.id/product/${rawShopId}/${rawItemId}`;
  }

  if (candidates.length > 0) {
    const first = candidates[0];
    const parsed = parseUrlSafe(first);
    if (parsed) {
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString().replace(/\/+$/, '');
    }
    return first.split('?')[0].split('#')[0].replace(/\/+$/, '');
  }

  return '';
}

export function isValidResearchReportItem(item) {
  if (!item || typeof item !== 'object') return false;
  const status = String(item.status || '').trim().toLowerCase();
  if (status === 'failed' || status === 'skipped') return false;
  if (item.studio_mode === 'skip') return false;
  if (item.included === false) return false;
  return true;
}

export function isPublishedResearchReportItem(item) {
  if (!item || typeof item !== 'object') return false;
  return Boolean(String(item.published_product_id || '').trim());
}

export function resolveReportScope(requestedScope, batchStatus) {
  const raw = String(requestedScope || '').trim().toLowerCase();
  if (!raw) {
    return batchStatus === 'published' ? 'published' : 'valid';
  }
  if (raw === 'valid' || raw === 'published') {
    return raw;
  }
  const err = new Error('Parameter scope laporan CSV harus "valid" atau "published".');
  err.status = 400;
  err.code = 'INVALID_REPORT_SCOPE';
  throw err;
}

function scoreReportCandidate(item, row) {
  let score = 0;
  if (row.url_affiliate) score += 100;
  if (String(item?.published_product_id || '').trim()) score += 40;
  if (String(item?.copy_draft?.nama_final || '').trim()) score += 20;
  if (String(item?.clean_photo_url || '').trim()) score += 10;
  if (String(item?.status || '').trim().toLowerCase() === 'complete') score += 5;
  if (row.nama_produk) score += 2;
  return score;
}

export function buildResearchReportRows(items = [], { scope = 'valid' } = {}) {
  const predicate = scope === 'published' ? isPublishedResearchReportItem : isValidResearchReportItem;
  const deduped = [];
  const indexByKey = new Map();

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!predicate(item)) continue;

    const row = {
      nama_produk: String(item?.copy_draft?.nama_final || item?.raw_product?.name || '').trim(),
      url_marketplace: canonicalizeMarketplaceUrl(item),
      url_affiliate: String(item?.affiliate_link || '').trim()
    };
    const score = scoreReportCandidate(item, row);
    const dedupKey = row.url_marketplace || `__item:${item?.id || item?.item_key || i}`;

    if (indexByKey.has(dedupKey)) {
      const existingIdx = indexByKey.get(dedupKey);
      if (score > deduped[existingIdx].score) {
        deduped[existingIdx] = { row, score };
      }
    } else {
      indexByKey.set(dedupKey, deduped.length);
      deduped.push({ row, score });
    }
  }

  return deduped.map(entry => entry.row);
}

export function sanitizeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula triggers even after leading spaces or control chars.
  const safe = /^[\s\u0000-\u001F]*[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function serializeResearchReportCsv(rows = []) {
  const header = ['nama_produk', 'url_marketplace', 'url_affiliate'].map(sanitizeCsvCell).join(',');
  const body = rows.map(row =>
    [row?.nama_produk ?? '', row?.url_marketplace ?? '', row?.url_affiliate ?? '']
      .map(sanitizeCsvCell)
      .join(',')
  );
  return `\uFEFF${[header, ...body].join('\r\n')}`;
}
