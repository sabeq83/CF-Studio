import fs from 'node:fs';
import path from 'node:path';
import { isValidProductImageUrl, parseHtml } from './url-scraper.js';
import { getCDPEndpoint } from './cdp-helper.js';

const SORT_CODE_MAP = {
  relevance: '23',
  sales: '5',
  rating: '9'
};

const BLOCK_PATTERNS = [
  { code: 'CAPTCHA_DETECTED', re: /\b(captcha|recaptcha|hcaptcha|cf-turnstile|verify you are human|bukan robot|verifikasi keamanan|security check)\b/i },
  { code: 'RATE_LIMITED', re: /\b(terlalu banyak permintaan|too many requests|rate limit|coba beberapa saat lagi)\b/i },
  { code: 'LOGIN_REQUIRED', re: /\b(masuk ke akun tokopedia|silakan masuk untuk melanjutkan|login tokopedia)\b/i },
  { code: 'ACCESS_DENIED', re: /\b(access denied|attention required|you have been blocked|pardon our interruption)\b/i }
];

export function buildTokopediaSearchUrl({ keyword, sortBy = 'relevance', minPrice = null } = {}) {
  const cleanKw = String(keyword || '').trim();
  if (!cleanKw) {
    throw new Error('Keyword pencarian Tokopedia tidak boleh kosong.');
  }
  const ob = SORT_CODE_MAP[sortBy] || SORT_CODE_MAP.relevance;
  const params = new URLSearchParams({
    st: 'product',
    q: cleanKw,
    ob
  });
  const numericMinPrice = Number(minPrice);
  if (Number.isFinite(numericMinPrice) && numericMinPrice > 0) {
    params.set('pmin', String(Math.floor(numericMinPrice)));
  }
  return `https://www.tokopedia.com/search?${params.toString()}`;
}

export function parseIdrPrice(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw >= 0 ? Math.round(raw) : null;
  }
  const text = String(raw || '').trim();
  if (!text) return null;
  const match = text.match(/(?:rp|idr)?\s*([\d.,]+)/i);
  if (!match) return null;
  const digits = match[1].replace(/[.,]/g, '');
  const val = Number(digits);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function parseIndonesianSoldCount(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw >= 0 ? Math.round(raw) : null;
  }
  const text = String(raw || '').toLowerCase().trim();
  if (!text) return null;
  const normalized = text.replace(/\s+/g, ' ');
  const m = normalized.match(/([\d]+(?:[.,]\d+)?)\s*(rb|ribu|jt|juta|k|m)?\+?\s*(?:terjual|sold)?/i);
  if (!m) return null;
  const numStr = m[1].replace(',', '.');
  const base = parseFloat(numStr);
  if (!Number.isFinite(base)) return null;
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'rb' || unit === 'ribu' || unit === 'k') return Math.round(base * 1000);
  if (unit === 'jt' || unit === 'juta' || unit === 'm') return Math.round(base * 1_000_000);
  return Math.round(base);
}

export function parseRatingAndReviews(rawRating, rawReviewText = '') {
  let rating = null;
  if (typeof rawRating === 'number' && Number.isFinite(rawRating) && rawRating >= 0 && rawRating <= 5) {
    rating = Number(rawRating.toFixed(2));
  } else {
    const rText = String(rawRating || '').replace(',', '.').trim();
    const rMatch = rText.match(/([0-5](?:\.\d+)?)/);
    if (rMatch) {
      const parsed = parseFloat(rMatch[1]);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 5) {
        rating = Number(parsed.toFixed(2));
      }
    }
  }

  let reviewCount = null;
  if (typeof rawReviewText === 'number' && Number.isFinite(rawReviewText)) {
    reviewCount = Math.max(0, Math.round(rawReviewText));
  } else {
    const revStr = String(rawReviewText || '').trim();
    if (revStr) {
      const revMatch = revStr.match(/\(?([\d.,]+\s*(?:rb|ribu|jt|k)?)\s*(?:ulasan|rating|penilaian|review)?\)?/i);
      if (revMatch) {
        reviewCount = parseIndonesianSoldCount(revMatch[1]);
      }
    }
  }

  return { rating, review_count: reviewCount };
}

export function unwrapTokopediaProductUrl(rawHref) {
  const input = String(rawHref || '').trim();
  if (!input) return null;
  try {
    let parsed = new URL(input, 'https://www.tokopedia.com');
    if (parsed.hostname.includes('ta.tokopedia.com') || parsed.pathname.includes('/promo/')) {
      const redirected = parsed.searchParams.get('r') || parsed.searchParams.get('url');
      if (redirected) {
        parsed = new URL(decodeURIComponent(redirected), 'https://www.tokopedia.com');
      }
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'tokopedia.com' && !host.endsWith('.tokopedia.com')) return null;
    if (host.startsWith('ta.')) return null;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;
    const blockedFirst = new Set(['search', 'discovery', 'promo', 'help', 'login', 'register', 'cart', 'checkout', 'p', 'find', 'blog', 'about']);
    if (blockedFirst.has(segments[0].toLowerCase())) return null;

    return `https://www.tokopedia.com/${segments[0]}/${segments[1]}`;
  } catch {
    return null;
  }
}

export function detectTokopediaBlock({ httpStatus = 200, title = '', bodyText = '', html = '' } = {}) {
  if (httpStatus === 429) {
    return { blocked: true, reason_code: 'RATE_LIMITED', message: 'Tokopedia membatasi frekuensi permintaan (HTTP 429).' };
  }
  if (httpStatus === 403) {
    return { blocked: true, reason_code: 'ACCESS_DENIED', message: 'Tokopedia menolak akses halaman pencarian (HTTP 403).' };
  }

  const combined = `${title || ''}\n${bodyText || ''}\n${String(html || '').slice(0, 6000)}`;
  for (const entry of BLOCK_PATTERNS) {
    if (entry.re.test(combined)) {
      return {
        blocked: true,
        reason_code: entry.code,
        message: `Tokopedia menampilkan gerbang verifikasi/pembatasan (${entry.code}).`
      };
    }
  }

  return { blocked: false, reason_code: null, message: null };
}

export function filterTokopediaCandidates(items = [], filters = {}) {
  const minSold = filters?.min_sold !== undefined && filters?.min_sold !== null ? Number(filters.min_sold) : null;
  const minRating = filters?.min_rating !== undefined && filters?.min_rating !== null ? Number(filters.min_rating) : null;
  const minPrice = filters?.min_price !== undefined && filters?.min_price !== null ? Number(filters.min_price) : null;

  return (Array.isArray(items) ? items : []).filter(item => {
    if (Number.isFinite(minSold) && minSold > 0) {
      if (item.sold_count === null || item.sold_count === undefined || Number(item.sold_count) < minSold) {
        return false;
      }
    }
    if (Number.isFinite(minRating) && minRating > 0) {
      if (item.rating === null || item.rating === undefined || Number(item.rating) < minRating) {
        return false;
      }
    }
    if (Number.isFinite(minPrice) && minPrice > 0) {
      if (item.price_idr === null || item.price_idr === undefined || Number(item.price_idr) < minPrice) {
        return false;
      }
    }
    return true;
  });
}

async function openPlaywrightContext() {
  const { chromium } = await import('playwright');
  let browserOrContext;
  let isCDP = true;
  try {
    const endpoint = await getCDPEndpoint();
    browserOrContext = await chromium.connectOverCDP(endpoint, { noDefaults: true });
  } catch {
    isCDP = false;
    const headless = process.platform !== 'darwin' && process.platform !== 'win32';
    const userDataDir = path.join(process.cwd(), 'data', 'playwright-profile');
    if (!fs.existsSync(userDataDir)) {
      fs.mkdirSync(userDataDir, { recursive: true });
    }
    browserOrContext = await chromium.launchPersistentContext(userDataDir, {
      headless,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-http2'
      ],
      viewport: { width: 1280, height: 840 }
    });
  }

  const context = isCDP ? (browserOrContext.contexts()[0] || null) : browserOrContext;
  if (!context) {
    throw new Error('Konteks Chrome CDP tidak tersedia untuk Tokopedia adapter.');
  }

  return {
    context,
    close: async () => {
      if (!isCDP && browserOrContext) {
        await browserOrContext.close().catch(() => {});
      }
    }
  };
}

async function preparePage(context) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'languages', { get: () => ['id-ID', 'id', 'en-US', 'en'] });
  });
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    Referer: 'https://www.tokopedia.com/'
  });
  return page;
}

async function scrapeTokopediaSearchDom(page) {
  await page.evaluate(async () => {
    const delay = ms => new Promise(res => setTimeout(res, ms));
    for (let y = 0; y < 2200; y += 350) {
      window.scrollBy(0, 350);
      await delay(180);
    }
  });
  await page.waitForTimeout(1200);

  return page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll('a[href]'));
    const seen = new Set();
    const cards = [];

    for (const a of anchors) {
      const href = a.getAttribute('href') || '';
      if (!href || (!href.includes('tokopedia.com/') && !href.startsWith('/'))) continue;
      if (href.includes('/search?') || href.includes('/discovery/') || href.includes('/promo/')) continue;

      const cardRoot = a.closest('[data-testid="divProductWrapper"], [data-testid="master-product-card"], div[class*="prd_container"]') || a;
      const text = (cardRoot.innerText || a.innerText || '').trim();
      if (!text || !/rp\s*[\d.,]+/i.test(text)) continue;

      const cleanKey = href.split('?')[0];
      if (seen.has(cleanKey)) continue;
      seen.add(cleanKey);

      const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
      const nameEl = cardRoot.querySelector('[data-testid="spnSRPProdName"], span[class*="link-product-name"], div[class*="prd_link-product-name"]');
      const priceEl = cardRoot.querySelector('[data-testid="spnSRPProdPrice"], div[class*="prd_link-product-price"]');
      const soldEl = cardRoot.querySelector('[data-testid="spnSRPProdSold"], span[class*="prd_label-integrity"]');
      const shopEl = cardRoot.querySelector('[data-testid="spnSRPProdTabShopLoc"], span[class*="prd_link-shop-name"]');
      const imgEl = cardRoot.querySelector('img[src^="http"]');

      const ratingMatch = text.match(/\b([0-5][.,]\d)\b/);
      const soldMatch = text.match(/([\d.,]+\s*(?:rb|ribu|jt|k)?\+?\s*terjual)/i);

      cards.push({
        href: a.href || href,
        name: (nameEl?.textContent || lines[0] || '').trim(),
        price_text: (priceEl?.textContent || (text.match(/rp\s*[\d.,]+/i)?.[0] || '')).trim(),
        sold_text: (soldEl?.textContent || soldMatch?.[1] || '').trim(),
        rating_text: ratingMatch ? ratingMatch[1] : '',
        shop: (shopEl?.textContent || '').trim(),
        thumb_url: imgEl ? (imgEl.currentSrc || imgEl.src || '') : ''
      });
    }
    return cards;
  });
}

async function scrapeTokopediaProductDetail(page, url) {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const httpStatus = response ? response.status() : 200;
  await page.waitForTimeout(2500);

  const [title, bodyText, html] = await Promise.all([
    page.title(),
    page.evaluate(() => document.body?.innerText || ''),
    page.content()
  ]);

  const blockCheck = detectTokopediaBlock({ httpStatus, title, bodyText, html });
  if (blockCheck.blocked) {
    const err = new Error(blockCheck.message);
    err.code = blockCheck.reason_code;
    err.blocked = true;
    throw err;
  }

  const domDetail = await page.evaluate(() => {
    const titleEl = document.querySelector('[data-testid="lblPDPDetailProductName"], h1');
    const priceEl = document.querySelector('[data-testid="lblPDPDetailProductPrice"], [data-testid="pdpProductPrice"]');
    const descEl = document.querySelector('[data-testid="lblPDPDescriptionProduk"], div[data-testid="lblPDPDescriptionProduk"]');
    const soldEl = document.querySelector('[data-testid="lblPDPDetailProductSoldCounter"]');
    const ratingEl = document.querySelector('[data-testid="lblPDPDetailProductRatingNumber"]');
    const reviewEl = document.querySelector('[data-testid="lblPDPDetailProductRatingCounter"]');
    const shopEl = document.querySelector('[data-testid="llbPDPFooterShopName"] h2, [data-testid="llbPDPFooterShopName"]');

    const imgs = [];
    const seen = new Set();
    const candidates = document.querySelectorAll(
      '[data-testid="PDPImageThumbnail"] img, [data-testid="PDPMainImage"], img[alt^="Product detail media"], img[src*="tokopedia"]'
    );
    for (const img of candidates) {
      const src = img.currentSrc || img.src || '';
      if (!src || !src.startsWith('http') || seen.has(src)) continue;
      seen.add(src);
      imgs.push({ src, w: img.naturalWidth || 0, h: img.naturalHeight || 0, alt: img.alt || '' });
    }

    return {
      name: (titleEl?.textContent || '').trim(),
      price_text: (priceEl?.textContent || '').trim(),
      description: (descEl?.innerText || descEl?.textContent || '').trim(),
      sold_text: (soldEl?.textContent || '').trim(),
      rating_text: (ratingEl?.textContent || '').trim(),
      review_text: (reviewEl?.textContent || '').trim(),
      shop: (shopEl?.textContent || '').trim(),
      domImages: imgs
    };
  });

  const parsedHtml = parseHtml(html, url, domDetail.domImages || []);
  const galleryUrls = Array.from(new Set([
    ...(domDetail.domImages || []).map(i => i.src),
    ...(parsedHtml.imageCandidates || []).map(c => c.url)
  ].filter(u => isValidProductImageUrl(u) && !/assets-tokopedia-lite|assets-unify|avatar|favicon/i.test(u)))).slice(0, 10);

  return {
    name: domDetail.name || parsedHtml.title,
    price_text: domDetail.price_text,
    description: domDetail.description || parsedHtml.description || parsedHtml.bodyText.slice(0, 1800),
    sold_text: domDetail.sold_text,
    rating_text: domDetail.rating_text,
    review_text: domDetail.review_text,
    shop: domDetail.shop,
    gallery_urls: galleryUrls
  };
}

/**
 * Mencari produk di Tokopedia per kata kunci via Playwright / Chrome CDP.
 * Mendeteksi captcha/rate-limit/login secara jujur tanpa melakukan bypass.
 */
export async function searchTokopediaProducts({
  keyword,
  sortBy = 'relevance',
  maxProducts = 10,
  filters = {},
  searchExecutor = null
} = {}) {
  if (typeof searchExecutor === 'function') {
    return await searchExecutor({ keyword, sortBy, maxProducts, filters });
  }

  const searchUrl = buildTokopediaSearchUrl({
    keyword,
    sortBy,
    minPrice: filters?.min_price
  });

  const session = await openPlaywrightContext();
  let page = null;
  try {
    page = await preparePage(session.context);
    const response = await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const httpStatus = response ? response.status() : 200;
    await page.waitForTimeout(3000);

    const [title, bodyText, html] = await Promise.all([
      page.title(),
      page.evaluate(() => document.body?.innerText || ''),
      page.content()
    ]);

    const blockCheck = detectTokopediaBlock({ httpStatus, title, bodyText, html });
    if (blockCheck.blocked) {
      return {
        success: false,
        blocked: true,
        reason_code: blockCheck.reason_code,
        error: blockCheck.message,
        items: []
      };
    }

    const rawCards = await scrapeTokopediaSearchDom(page);
    const normalizedCards = [];
    const seenUrls = new Set();

    for (const card of rawCards) {
      const canonicalUrl = unwrapTokopediaProductUrl(card.href);
      if (!canonicalUrl || seenUrls.has(canonicalUrl)) continue;
      seenUrls.add(canonicalUrl);

      const priceIdr = parseIdrPrice(card.price_text);
      const soldCount = parseIndonesianSoldCount(card.sold_text);
      const { rating, review_count } = parseRatingAndReviews(card.rating_text, '');

      normalizedCards.push({
        product_url: canonicalUrl,
        name: card.name,
        price_idr: priceIdr,
        price_text: card.price_text || (priceIdr ? `Rp${priceIdr.toLocaleString('id-ID')}` : ''),
        sold_count: soldCount,
        rating,
        review_count,
        shop: card.shop || '',
        gallery_urls: isValidProductImageUrl(card.thumb_url) ? [card.thumb_url] : []
      });
    }

    const filtered = filterTokopediaCandidates(normalizedCards, filters);
    const selected = filtered.slice(0, Math.max(1, Math.min(30, Number(maxProducts) || 10)));

    const detailedItems = [];
    for (let idx = 0; idx < selected.length; idx++) {
      const base = selected[idx];
      try {
        await page.waitForTimeout(800 + Math.floor(Math.random() * 700));
        const detail = await scrapeTokopediaProductDetail(page, base.product_url);
        const detailPrice = parseIdrPrice(detail.price_text) ?? base.price_idr;
        const detailSold = parseIndonesianSoldCount(detail.sold_text) ?? base.sold_count;
        const detailRatings = parseRatingAndReviews(detail.rating_text || base.rating, detail.review_text);
        const galleryUrls = detail.gallery_urls.length > 0 ? detail.gallery_urls : base.gallery_urls;

        const candidate = {
          rank: idx + 1,
          keyword,
          marketplace: 'tokopedia',
          product_url: base.product_url,
          name: detail.name || base.name,
          shop: detail.shop || base.shop,
          price_idr: detailPrice,
          price_text: detail.price_text || base.price_text,
          sold_count: detailSold,
          rating: detailRatings.rating ?? base.rating,
          review_count: detailRatings.review_count ?? base.review_count,
          commission_rate: null,
          description: detail.description || '',
          gallery_urls: galleryUrls
        };
        if (filterTokopediaCandidates([candidate], filters).length > 0) {
          detailedItems.push(candidate);
        }
      } catch (detailErr) {
        if (detailErr?.blocked) {
          return {
            success: detailedItems.length > 0,
            partial: detailedItems.length > 0,
            blocked: true,
            reason_code: detailErr.code || 'BLOCKED',
            error: detailErr.message,
            items: detailedItems
          };
        }
        detailedItems.push({
          rank: idx + 1,
          keyword,
          marketplace: 'tokopedia',
          product_url: base.product_url,
          name: base.name,
          shop: base.shop,
          price_idr: base.price_idr,
          price_text: base.price_text,
          sold_count: base.sold_count,
          rating: base.rating,
          review_count: base.review_count,
          commission_rate: null,
          description: '',
          gallery_urls: base.gallery_urls,
          warning: detailErr.message
        });
      }
    }

    return {
      success: true,
      blocked: false,
      reason_code: null,
      error: null,
      items: detailedItems
    };
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
    await session.close();
  }
}
