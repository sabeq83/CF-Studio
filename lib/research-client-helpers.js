const PROMO_NAMA_RE = /[\[\]【】{}]|\b(cod|promo|diskon|sale|flash|gratis|termurah|murah|best ?seller|terlaris|ready( stock)?|ori(ginal)?|100 ?%|bisa cod|big deals?|grebek|spesial|special|exclusive|hampers|bonus|garansi)\b|\d+\.\d+\b(?! ?(ml|l|g|gr|kg|mm|cm|w|v))/i;
const KONTAK_RE = /\b(wa|whatsapp|hubungi|chat (?:kami|admin))\b|\b08\d{8,}|https?:\/\//i;

function splitCsvLine(line, delimiter) {
  const out = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseResearchCsvText(csvText) {
  const clean = String(csvText || '').replace(/^\uFEFF/, '');
  const rawLines = clean.split(/\r?\n/).filter(line => line.trim() !== '');
  if (rawLines.length === 0) {
    return { headers: [], rows: [], suggestedColumn: '', suggestedLabelColumn: '' };
  }

  const firstLine = rawLines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const headers = splitCsvLine(firstLine, delimiter).filter(Boolean);
  const rows = [];
  for (let i = 1; i < rawLines.length; i += 1) {
    const cols = splitCsvLine(rawLines[i], delimiter);
    if (cols.every(c => c === '')) continue;
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? '';
    });
    rows.push(record);
  }

  const lowerHeaders = headers.map(h => h.toLowerCase());
  const urlIdx = lowerHeaders.findIndex(h => h.includes('url') || h.includes('link'));
  const kwIdx = lowerHeaders.findIndex(h => h.includes('kata') || h.includes('keyword') || h.includes('produk') || h.includes('nama'));
  const suggestedColumn = headers[urlIdx >= 0 ? urlIdx : (kwIdx >= 0 ? kwIdx : 0)] || '';

  const labelIdx = lowerHeaders.findIndex(h =>
    h !== suggestedColumn.toLowerCase() &&
    (h.includes('kategori') || h.includes('label') || h.includes('catatan') || h.includes('tag'))
  );
  const suggestedLabelColumn = labelIdx >= 0 ? headers[labelIdx] : '';

  return { headers, rows, suggestedColumn, suggestedLabelColumn };
}

const SHOPEE_SHOP_TYPE_MAP = {
  all: [],
  mall: [1],
  star_plus: [1, 4],
  star: [2],
  premium: [5]
};

export function buildExtensionStartBatchPayload({
  inputMode = 'keywords',
  executionMode = 'manual_review',
  records = [],
  column = '',
  labelColumn = '',
  marketplace = 'shopee',
  limit = 3,
  delaySeconds = 8,
  sort = 'terlaris',
  sellerType = 'all',
  extraCommission = true,
  createAffiliateLink = true,
  tag1 = '',
  name = '',
  batch = {},
  apiBaseUrl = '',
  batchToken = ''
}) {
  const safeInputMode = inputMode === 'urls' ? 'urls' : 'keywords';
  const safeMarketplace = safeInputMode === 'keywords' && marketplace === 'auto'
    ? 'shopee'
    : (['auto', 'shopee', 'tokopedia'].includes(marketplace) ? marketplace : 'shopee');
  const safeDelay = Math.min(120, Math.max(5, Number(delaySeconds) || 8));
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(Number(limit) || 3)));
  const topSort = sort === 'relevan' || sort === 'terkait' ? 'relevan' : 'terlaris';
  const shopeeSort = ['terkait', 'terlaris', 'komisi'].includes(sort) ? sort : 'terlaris';
  const cleanTag1 = String(tag1 || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 50);

  return {
    type: 'startBatch',
    inputMode: safeInputMode,
    executionMode: executionMode === 'full_auto' ? 'full_auto' : 'manual_review',
    // Copywriting AI runs on CF Studio backend via tenant Gemini Key Pool, not inside the extension.
    copyWithAI: false,
    records,
    column,
    labelColumn: labelColumn || undefined,
    marketplace: safeMarketplace,
    limit: safeLimit,
    delaySeconds: safeDelay,
    sort: topSort,
    shopee: {
      sort: shopeeSort,
      shopTypes: SHOPEE_SHOP_TYPE_MAP[sellerType] || [],
      xtra: Boolean(extraCommission),
      description: true,
      links: Boolean(createAffiliateLink),
      tag1: cleanTag1
    },
    ai: null,
    name: name || batch.name || batch.id || '',
    studio: {
      batchId: batch.id,
      tenantId: batch.tenant_id,
      brandId: batch.brand_id || '',
      apiBaseUrl,
      batchToken
    }
  };
}

export function validateCopyDraftClient(draft = {}) {
  const errors = [];
  const nama = String(draft.nama_final || '').trim();
  const desc = String(draft.deskripsi_final || '').trim();
  const usp = String(draft.usp || '').trim();

  if (!nama || nama.length < 8 || nama.length > 70) {
    errors.push(`nama_final ${nama.length} karakter (wajib 8 sampai 70).`);
  }
  if (nama && nama === nama.toUpperCase() && /[A-Z]/.test(nama)) {
    errors.push('nama_final tidak boleh huruf kapital semua.');
  }
  const promoHit = nama.match(PROMO_NAMA_RE);
  if (promoHit) {
    errors.push(`nama_final mengandung tempelan promosi: "${promoHit[0]}".`);
  }
  if (!desc || desc.length < 80 || desc.length > 900) {
    errors.push(`deskripsi_final ${desc.length} karakter (wajib 80 sampai 900).`);
  }
  if (KONTAK_RE.test(desc)) {
    errors.push('deskripsi_final memuat kontak atau tautan toko.');
  }
  const lines = usp.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (lines.length < 1 || lines.length > 5) {
    errors.push('usp harus 1 sampai 5 baris.');
  }
  if (lines.some(line => !line.startsWith('- '))) {
    errors.push('tiap baris usp wajib diawali "- ".');
  }
  if (lines.some(line => line.replace(/^-\s*/, '').split(/\s+/).filter(Boolean).length > 14)) {
    errors.push('usp maksimal 14 kata per baris.');
  }
  return errors;
}

export function sendExtensionMessage(extensionId, payload, { runtime = null, timeoutMs = 15000 } = {}) {
  const cleanId = String(extensionId || '').trim();
  if (!cleanId) {
    return Promise.reject(new Error('Extension ID Chrome belum diisi.'));
  }

  const chromeRuntime = runtime || (typeof window !== 'undefined' ? window.chrome?.runtime : null);
  if (!chromeRuntime || typeof chromeRuntime.sendMessage !== 'function') {
    return Promise.reject(
      new Error('chrome.runtime.sendMessage tidak tersedia. Buka CF Studio di Chrome dengan origin yang diizinkan oleh CF_Extension_v2.')
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Ekstensi tidak merespons (timeout).'));
    }, timeoutMs);

    try {
      chromeRuntime.sendMessage(cleanId, payload, (response) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        const lastErr = chromeRuntime.lastError;
        if (lastErr) {
          reject(new Error(lastErr.message || 'Gagal menghubungi ekstensi Chrome.'));
          return;
        }
        if (!response || response.ok === false) {
          reject(new Error(response?.error || 'Ekstensi mengembalikan respons error.'));
          return;
        }
        resolve(response);
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    }
  });
}
