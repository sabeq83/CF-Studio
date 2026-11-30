import { pgQuery } from './db-pg.js';
import { getActiveTenantId } from './tenant-context.js';
import { getWibDateString, parseTimestampUtc, formatWibTime } from './date-wib.js';

export const REPORTING_DATE_DIMENSIONS = new Set(['publish', 'production']);
export const REPORTING_PIPELINE_STATUSES = new Set(['all', 'Completed', 'In Production']);
export const REPORTING_RANGES = new Set(['today', 'yesterday', '7d', '30d', 'this_month', 'last_month', 'all', 'custom']);
export const REPORTING_PLATFORMS = new Set(['all', 'tiktok', 'facebook', 'instagram', 'youtube', 'threads', 'linkedin']);
export const SUPPORTED_PLATFORMS = ['tiktok', 'facebook', 'instagram', 'youtube', 'threads', 'linkedin'];

function addDaysJakarta(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function normalizeBrandKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/@/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/id$/, '')
    .trim();
}

function emptyPlatformCounts() {
  return { tiktok: 0, facebook: 0, instagram: 0, youtube: 0, threads: 0, linkedin: 0 };
}

function emptyPlatformBooleans() {
  return { tiktok: false, facebook: false, instagram: false, youtube: false, threads: false, linkedin: false };
}

function getJakartaWeekStart(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDaysJakarta(dateStr, diffToMonday);
}

export function parseAndValidateReportingFilters(rawInput = {}) {
  let params = rawInput;
  if (typeof URLSearchParams !== 'undefined' && rawInput instanceof URLSearchParams) {
    params = Object.fromEntries(rawInput.entries());
  }

  const dateDimension = params.date_dimension || params.dateDimension || 'publish';
  if (!REPORTING_DATE_DIMENSIONS.has(dateDimension)) {
    const err = new Error(`date_dimension tidak valid: '${dateDimension}'. Nilai yang diizinkan: publish, production`);
    err.status = 400;
    throw err;
  }

  const pipelineStatus = params.pipeline_status || params.pipelineStatus || 'all';
  if (!REPORTING_PIPELINE_STATUSES.has(pipelineStatus)) {
    const err = new Error(`pipeline_status tidak valid: '${pipelineStatus}'. Nilai yang diizinkan: all, Completed, In Production`);
    err.status = 400;
    throw err;
  }

  const platform = String(params.platform || 'all').toLowerCase();
  if (!REPORTING_PLATFORMS.has(platform)) {
    const err = new Error(`platform tidak valid: '${platform}'. Nilai yang diizinkan: all, tiktok, facebook, instagram, youtube, threads, linkedin`);
    err.status = 400;
    throw err;
  }

  let range = params.range;
  const rawDateFrom = params.date_from || params.dateFrom;
  const rawDateTo = params.date_to || params.dateTo;

  if (!range) {
    if (rawDateFrom || rawDateTo) {
      range = 'custom';
    } else {
      range = 'today';
    }
  }

  if (!REPORTING_RANGES.has(range)) {
    const err = new Error(`range tidak valid: '${range}'. Nilai yang diizinkan: today, yesterday, 7d, 30d, this_month, last_month, all, custom`);
    err.status = 400;
    throw err;
  }

  let dateFrom = null;
  let dateTo = null;
  const todayStr = getWibDateString();

  if (range === 'today') {
    dateFrom = todayStr;
    dateTo = todayStr;
  } else if (range === 'yesterday') {
    const yesterdayStr = addDaysJakarta(todayStr, -1);
    dateFrom = yesterdayStr;
    dateTo = yesterdayStr;
  } else if (range === '7d') {
    dateTo = todayStr;
    dateFrom = addDaysJakarta(todayStr, -6);
  } else if (range === '30d') {
    dateTo = todayStr;
    dateFrom = addDaysJakarta(todayStr, -29);
  } else if (range === 'this_month') {
    const [y, m] = todayStr.split('-');
    dateFrom = `${y}-${m}-01`;
    dateTo = todayStr;
  } else if (range === 'last_month') {
    const [y, m] = todayStr.split('-').map(Number);
    const prevYear = m === 1 ? y - 1 : y;
    const prevMonth = m === 1 ? 12 : m - 1;
    const prevMStr = String(prevMonth).padStart(2, '0');
    dateFrom = `${prevYear}-${prevMStr}-01`;
    const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    dateTo = `${prevYear}-${prevMStr}-${String(lastDay).padStart(2, '0')}`;
  } else if (range === 'all') {
    dateFrom = null;
    dateTo = null;
  } else if (range === 'custom') {
    if (!rawDateFrom || !rawDateTo) {
      const err = new Error('Untuk range=custom, parameter date_from dan date_to wajib diisi dengan format YYYY-MM-DD');
      err.status = 400;
      throw err;
    }
    const dateRegex = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
    if (!dateRegex.test(rawDateFrom) || !dateRegex.test(rawDateTo)) {
      const err = new Error('Format tanggal date_from atau date_to tidak valid. Gunakan YYYY-MM-DD');
      err.status = 400;
      throw err;
    }

    const tFrom = new Date(`${rawDateFrom}T00:00:00Z`).getTime();
    const tTo = new Date(`${rawDateTo}T00:00:00Z`).getTime();
    if (Number.isNaN(tFrom) || Number.isNaN(tTo)) {
      const err = new Error('Tanggal date_from atau date_to tidak dapat diparse');
      err.status = 400;
      throw err;
    }
    if (tFrom > tTo) {
      const err = new Error('date_from tidak boleh lebih besar dari date_to');
      err.status = 400;
      throw err;
    }

    const diffDays = Math.round((tTo - tFrom) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays > 366) {
      const err = new Error('Rentang custom date tidak boleh melebihi 366 hari');
      err.status = 400;
      throw err;
    }

    dateFrom = rawDateFrom;
    dateTo = rawDateTo;
  }

  const accountName = params.account || params.accountName || 'all';
  const productName = params.product || params.productName || 'all';
  const dateFromIso = dateFrom ? `${dateFrom}T00:00:00+07:00` : null;
  const dateToExclusiveIso = dateTo ? `${addDaysJakarta(dateTo, 1)}T00:00:00+07:00` : null;

  return {
    range,
    dateDimension,
    platform,
    dateFrom,
    dateTo,
    dateFromIso,
    dateToExclusiveIso,
    account: accountName,
    product: productName,
    pipelineStatus,
    timezone: 'Asia/Jakarta'
  };
}

function parseCfDateString(rawVal) {
  if (!rawVal) return null;
  const s = String(rawVal).trim();
  if (!s) return null;
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)) {
    return new Date(`${s}T00:00:00+07:00`);
  }
  return parseTimestampUtc(s);
}

function getWibDateFromItemProduced(row) {
  // production_date di sebagian pipeline lama tersimpan sebagai naive WIB timestamp
  const rawProd = row.production_date_text || row.production_date;
  if (rawProd) {
    const dt = parseTimestampUtc(rawProd);
    if (dt) return { dateWib: getWibDateString(dt), ts: dt };
  }
  if (row.created_at) {
    const dt = parseTimestampUtc(row.created_at);
    if (dt) return { dateWib: getWibDateString(dt), ts: dt };
  }
  return { dateWib: null, ts: null };
}

export async function getContentFlowReporting(filters = {}) {
  const tenantId = getActiveTenantId();
  if (!tenantId || tenantId === '__none__') {
    const error = new Error('Tenant operasional tidak tersedia.');
    error.status = 403;
    throw error;
  }

  const {
    range = 'today',
    dateDimension = 'publish',
    platform: platformFilter = 'all',
    dateFrom = null,
    dateTo = null,
    account: accountName = 'all',
    product: productName = 'all',
    pipelineStatus = 'all',
    allowedAccounts
  } = filters;

  const allowedSet = Array.isArray(allowedAccounts)
    ? new Set(allowedAccounts.map(a => String(a).toLowerCase()))
    : null;

  const isBrandAllowed = (brandLower) => {
    if (!allowedSet) return true;
    return allowedSet.has(String(brandLower || '').toLowerCase());
  };

  if (allowedSet && allowedSet.size === 0) {
    return {
      summary: {
        total_posts_published: 0,
        unique_published_videos: 0,
        active_platforms_count: 0,
        total_assets: 0,
        completed_assets: 0,
        in_production_assets: 0,
        published_any_assets: 0,
        never_published_assets: 0,
        ready_unpublished_assets: 0,
        fully_distributed_assets: 0
      },
      platforms: emptyPlatformCounts(),
      connected_platforms: emptyPlatformBooleans(),
      daily_matrix: [],
      timeline: [],
      brands: [],
      products: [],
      published_posts: [],
      anomalies: {
        published_without_date: 0,
        date_without_published_status: 0,
        invalid_publish_date: 0,
        total: 0
      },
      available_accounts: [],
      available_products: []
    };
  }

  const [cfRes, pjRes, paRes] = await Promise.all([
    pgQuery(`
      SELECT
        id,
        video_id,
        LOWER(TRIM(account_name)) AS brand,
        COALESCE(NULLIF(TRIM(nama_produk), ''), 'Umum') AS product_name,
        COALESCE(NULLIF(TRIM(hook), ''), NULLIF(TRIM(campaign_title), ''), video_id) AS title,
        pipeline_status,
        production_date,
        created_at,
        tiktok_status, tiktok_publish_date, permalink_tiktok,
        facebook_status, facebook_publish_date, permalink_facebook,
        instagram_status, instagram_publish_date, permalink_instagram,
        youtube_status, youtube_publish_date, permalink_youtube,
        threads_status, threads_publish_date, permalink_threads,
        linkedin_status, linkedin_publish_date, permalink_linkedin
      FROM content_flow_items
      WHERE tenant_id = $1
    `, [tenantId]),
    pgQuery(`
      SELECT
        pj.id AS job_id,
        pj.content_id,
        LOWER(TRIM(pj.platform)) AS platform,
        pj.external_permalink,
        pj.title_snapshot,
        COALESCE(pj.published_at, pj.verified_at, pj.updated_at, pj.scheduled_at) AS publish_ts,
        pa.display_name AS account_display_name
      FROM publishing_jobs pj
      LEFT JOIN publishing_accounts pa ON pa.id = pj.account_id
      WHERE pj.tenant_id = $1
        AND LOWER(COALESCE(pj.status, '')) = 'published'
    `, [tenantId]),
    pgQuery(`
      SELECT DISTINCT LOWER(TRIM(platform)) AS platform, display_name
      FROM publishing_accounts
      WHERE tenant_id = $1 AND LOWER(COALESCE(status, '')) = 'active'
    `, [tenantId])
  ]);

  const cfRows = cfRes.rows || [];
  const pjRows = pjRes.rows || [];
  const paRows = paRes.rows || [];

  // Index content_flow_items by both video_id and id (fixes opc_2509-like content_id links)
  const cfByKey = new Map();
  const brandNormToName = new Map();
  const allAccountsSet = new Set();

  for (const row of cfRows) {
    if (!row.brand) continue;
    if (!isBrandAllowed(row.brand)) continue;
    allAccountsSet.add(row.brand);
    const norm = normalizeBrandKey(row.brand);
    if (norm && !brandNormToName.has(norm)) {
      brandNormToName.set(norm, row.brand);
    }
    if (row.video_id) cfByKey.set(row.video_id, row);
    if (row.id) cfByKey.set(row.id, row);
  }

  // Facet products for selected account
  const productFacetSet = new Set();
  const reqAccountLower = accountName && accountName !== 'all' ? accountName.toLowerCase() : null;
  for (const row of cfRows) {
    if (!row.brand || !isBrandAllowed(row.brand)) continue;
    if (reqAccountLower && row.brand !== reqAccountLower) continue;
    productFacetSet.add(row.product_name || 'Umum');
  }

  // Resolve connected platforms from active publishing_accounts
  const connectedPlatforms = emptyPlatformBooleans();
  for (const acc of paRows) {
    if (!SUPPORTED_PLATFORMS.includes(acc.platform)) continue;
    if (reqAccountLower) {
      const reqNorm = normalizeBrandKey(reqAccountLower);
      const accNorm = normalizeBrandKey(acc.display_name);
      if (accNorm === reqNorm || accNorm.includes(reqNorm) || reqNorm.includes(accNorm)) {
        connectedPlatforms[acc.platform] = true;
      }
    } else {
      connectedPlatforms[acc.platform] = true;
    }
  }

  const matchesProductFilter = (prod) => {
    if (!productName || productName === 'all') return true;
    if (productName.toLowerCase() === 'umum') {
      return !prod || prod.toLowerCase() === 'umum';
    }
    return prod === productName;
  };

  const matchesPipelineFilter = (status) => {
    if (!pipelineStatus || pipelineStatus === 'all') return true;
    return status === pipelineStatus;
  };

  const inDateRange = (dateWib) => {
    if (!dateFrom || !dateTo) return true;
    if (!dateWib) return false;
    return dateWib >= dateFrom && dateWib <= dateTo;
  };

  // Build deduplicated publish events per (canonical_video_id, platform)
  // Priority 1: publishing_jobs (status='published')
  const publishEventMap = new Map();

  for (const pj of pjRows) {
    const plat = pj.platform;
    if (!SUPPORTED_PLATFORMS.includes(plat)) continue;

    const cfi = cfByKey.get(pj.content_id) || null;
    let brand = cfi?.brand || '';
    if (!brand && pj.account_display_name) {
      const norm = normalizeBrandKey(pj.account_display_name);
      brand = brandNormToName.get(norm) || String(pj.account_display_name).toLowerCase().replace(/\s+/g, '_');
    }
    if (!brand || !isBrandAllowed(brand)) continue;
    if (reqAccountLower && brand !== reqAccountLower) continue;

    const prod = cfi?.product_name || 'Umum';
    const pipStatus = cfi?.pipeline_status || 'Completed';
    if (!matchesProductFilter(prod)) continue;
    if (!matchesPipelineFilter(pipStatus)) continue;

    const canonicalVideoId = cfi?.video_id || pj.content_id || pj.job_id;
    const dedupKey = `${canonicalVideoId}::${plat}`;

    const pubDt = parseTimestampUtc(pj.publish_ts);
    const pubDateWib = pubDt ? getWibDateString(pubDt) : null;
    const pubTimeWib = pubDt ? formatWibTime(pubDt, { includeSeconds: false }) : '-';
    const prodInfo = cfi ? getWibDateFromItemProduced(cfi) : { dateWib: pubDateWib, ts: pubDt };

    const cfiPermalink = cfi ? cfi[`permalink_${plat}`] : null;
    const permalink = pj.external_permalink || cfiPermalink || null;
    const title = pj.title_snapshot || cfi?.title || canonicalVideoId;

    const existing = publishEventMap.get(dedupKey);
    if (!existing || (pubDt && (!existing.pubTs || pubDt > existing.pubTs))) {
      publishEventMap.set(dedupKey, {
        id: pj.job_id,
        video_id: canonicalVideoId,
        brand,
        product_name: prod,
        title,
        platform: plat,
        pubTs: pubDt,
        published_at: pubDt ? pubDt.toISOString() : null,
        published_date_wib: pubDateWib,
        published_time_wib: pubTimeWib,
        produced_date_wib: prodInfo.dateWib,
        permalink,
        source: 'publishing_jobs'
      });
    }
  }

  // Priority 2: fallback manual/legacy published flags in content_flow_items
  for (const row of cfRows) {
    if (!row.brand || !isBrandAllowed(row.brand)) continue;
    if (reqAccountLower && row.brand !== reqAccountLower) continue;
    const prod = row.product_name || 'Umum';
    if (!matchesProductFilter(prod)) continue;
    if (!matchesPipelineFilter(row.pipeline_status)) continue;

    const canonicalVideoId = row.video_id || row.id;
    const prodInfo = getWibDateFromItemProduced(row);

    for (const plat of SUPPORTED_PLATFORMS) {
      const statusVal = String(row[`${plat}_status`] || '').toLowerCase();
      if (statusVal !== 'published') continue;

      const dedupKey = `${canonicalVideoId}::${plat}`;
      if (publishEventMap.has(dedupKey)) continue;

      const rawDate = row[`${plat}_publish_date`];
      const pubDt = parseCfDateString(rawDate);
      const pubDateWib = pubDt ? getWibDateString(pubDt) : null;
      const pubTimeWib = pubDt ? formatWibTime(pubDt, { includeSeconds: false }) : '-';

      publishEventMap.set(dedupKey, {
        id: `${row.id}_${plat}`,
        video_id: canonicalVideoId,
        brand: row.brand,
        product_name: prod,
        title: row.title || canonicalVideoId,
        platform: plat,
        pubTs: pubDt,
        published_at: pubDt ? pubDt.toISOString() : null,
        published_date_wib: pubDateWib,
        published_time_wib: pubTimeWib,
        produced_date_wib: prodInfo.dateWib,
        permalink: row[`permalink_${plat}`] || null,
        source: 'content_flow_manual'
      });
    }
  }

  // Filter publish events by platform & active date dimension
  const allFilteredEvents = [];
  for (const ev of publishEventMap.values()) {
    if (platformFilter !== 'all' && ev.platform !== platformFilter) continue;
    const checkDate = dateDimension === 'publish' ? ev.published_date_wib : ev.produced_date_wib;
    if (!inDateRange(checkDate)) continue;
    allFilteredEvents.push(ev);
  }

  allFilteredEvents.sort((a, b) => {
    const ta = a.pubTs ? a.pubTs.getTime() : 0;
    const tb = b.pubTs ? b.pubTs.getTime() : 0;
    return tb - ta;
  });

  // Assets summary & anomalies (based on content_flow_items + publish events)
  const assetPublishedPlatforms = new Map(); // video_id -> Set(platform)
  for (const ev of publishEventMap.values()) {
    if (platformFilter !== 'all' && ev.platform !== platformFilter) continue;
    if (dateDimension === 'publish' && dateFrom && dateTo && !inDateRange(ev.published_date_wib)) continue;
    if (!assetPublishedPlatforms.has(ev.video_id)) assetPublishedPlatforms.set(ev.video_id, new Set());
    assetPublishedPlatforms.get(ev.video_id).add(ev.platform);
  }

  const scopedAssets = new Map(); // video_id -> row
  const anomalies = {
    published_without_date: 0,
    date_without_published_status: 0,
    invalid_publish_date: 0,
    total: 0
  };

  for (const row of cfRows) {
    if (!row.brand || !isBrandAllowed(row.brand)) continue;
    if (reqAccountLower && row.brand !== reqAccountLower) continue;
    if (!matchesProductFilter(row.product_name)) continue;
    if (!matchesPipelineFilter(row.pipeline_status)) continue;

    const vid = row.video_id || row.id;
    const prodInfo = getWibDateFromItemProduced(row);

    let inScope = false;
    if (!dateFrom || !dateTo) {
      inScope = true;
    } else if (dateDimension === 'production') {
      inScope = inDateRange(prodInfo.dateWib);
    } else {
      // In publish dimension, an asset is in scope if it published in range
      inScope = assetPublishedPlatforms.has(vid);
    }

    if (!inScope) continue;
    if (!scopedAssets.has(vid)) {
      scopedAssets.set(vid, row);
    }

    // Anomalies check
    let hasPubNoDate = false;
    let hasDateNoPub = false;
    let hasInvDate = false;
    for (const plat of SUPPORTED_PLATFORMS) {
      const isPub = String(row[`${plat}_status`] || '').toLowerCase() === 'published';
      const rawDt = String(row[`${plat}_publish_date`] || '').trim();
      if (isPub && !rawDt) hasPubNoDate = true;
      if (!isPub && rawDt) hasDateNoPub = true;
      if (rawDt && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(rawDt)) hasInvDate = true;
    }
    if (hasPubNoDate) anomalies.published_without_date++;
    if (hasDateNoPub) anomalies.date_without_published_status++;
    if (hasInvDate) anomalies.invalid_publish_date++;
  }
  anomalies.total = anomalies.published_without_date + anomalies.date_without_published_status + anomalies.invalid_publish_date;

  // Platform counts + unique published videos
  const platforms = emptyPlatformCounts();
  const uniquePubVideosSet = new Set();
  const activePlatformsSet = new Set();
  for (const ev of allFilteredEvents) {
    platforms[ev.platform]++;
    uniquePubVideosSet.add(ev.video_id);
    activePlatformsSet.add(ev.platform);
  }

  let completedAssets = 0;
  let inProductionAssets = 0;
  let publishedAnyAssets = 0;
  let neverPublishedAssets = 0;
  let readyUnpublishedAssets = 0;
  let fullyDistributedAssets = 0;

  for (const [vid, row] of scopedAssets.entries()) {
    if (row.pipeline_status === 'Completed') completedAssets++;
    else if (row.pipeline_status === 'In Production') inProductionAssets++;

    const pubs = assetPublishedPlatforms.get(vid);
    if (pubs && pubs.size > 0) {
      publishedAnyAssets++;
      if (pubs.has('tiktok') && pubs.has('facebook') && pubs.has('instagram')) {
        fullyDistributedAssets++;
      }
    } else {
      neverPublishedAssets++;
      if (row.pipeline_status === 'Completed') readyUnpublishedAssets++;
    }
  }

  // Also count unique published videos whose job didn't have a scopedAsset entry (e.g. orphan job)
  for (const vid of uniquePubVideosSet) {
    if (!scopedAssets.has(vid)) {
      publishedAnyAssets++;
    }
  }

  const totalAssets = Math.max(scopedAssets.size, publishedAnyAssets);

  const summary = {
    total_posts_published: allFilteredEvents.length,
    unique_published_videos: uniquePubVideosSet.size,
    active_platforms_count: activePlatformsSet.size,
    total_assets: totalAssets,
    completed_assets: completedAssets,
    in_production_assets: inProductionAssets,
    published_any_assets: publishedAnyAssets,
    never_published_assets: neverPublishedAssets,
    ready_unpublished_assets: readyUnpublishedAssets,
    fully_distributed_assets: fullyDistributedAssets
  };

  // Daily Matrix (WIB date x 6 platforms)
  const dailyMap = new Map();
  for (const ev of allFilteredEvents) {
    const d = (dateDimension === 'publish' ? ev.published_date_wib : ev.produced_date_wib) || 'Tanpa Tanggal';
    if (!dailyMap.has(d)) {
      dailyMap.set(d, {
        date: d,
        total_posts: 0,
        videos: new Set(),
        ...emptyPlatformCounts()
      });
    }
    const entry = dailyMap.get(d);
    entry.total_posts++;
    entry.videos.add(ev.video_id);
    entry[ev.platform]++;
  }

  const daily_matrix = Array.from(dailyMap.values())
    .map(entry => ({
      date: entry.date,
      total_posts: entry.total_posts,
      unique_videos: entry.videos.size,
      tiktok: entry.tiktok,
      facebook: entry.facebook,
      instagram: entry.instagram,
      youtube: entry.youtube,
      threads: entry.threads,
      linkedin: entry.linkedin
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  // Timeline (bucketed by day / week / month using active dimension in WIB)
  let diffDays = 30;
  if (dateFrom && dateTo) {
    const tFrom = new Date(`${dateFrom}T00:00:00Z`).getTime();
    const tTo = new Date(`${dateTo}T00:00:00Z`).getTime();
    diffDays = Math.round((tTo - tFrom) / (1000 * 60 * 60 * 24)) + 1;
  } else if (range === 'all') {
    diffDays = 365;
  }

  const bucketKey = (dateStr) => {
    if (!dateStr) return null;
    if (diffDays > 180) return dateStr.slice(0, 7); // YYYY-MM
    if (diffDays > 45) return getJakartaWeekStart(dateStr); // week start YYYY-MM-DD
    return dateStr;
  };

  const timelineMap = new Map();
  for (const row of scopedAssets.values()) {
    const { dateWib } = getWibDateFromItemProduced(row);
    const key = bucketKey(dateWib);
    if (!key) continue;
    if (!timelineMap.has(key)) timelineMap.set(key, { period: key, produced: new Set(), published: 0 });
    timelineMap.get(key).produced.add(row.video_id || row.id);
  }
  for (const ev of allFilteredEvents) {
    const d = dateDimension === 'publish' ? ev.published_date_wib : ev.produced_date_wib;
    const key = bucketKey(d);
    if (!key) continue;
    if (!timelineMap.has(key)) timelineMap.set(key, { period: key, produced: new Set(), published: 0 });
    timelineMap.get(key).published++;
  }

  const timeline = Array.from(timelineMap.values())
    .map(t => ({ period: t.period, produced: t.produced.size, published: t.published }))
    .sort((a, b) => a.period.localeCompare(b.period));

  // Brands breakdown
  const brandMap = new Map();
  const ensureBrand = (b) => {
    if (!brandMap.has(b)) {
      brandMap.set(b, {
        brand: b,
        total_posts: 0,
        pubVideos: new Set(),
        assets: new Set(),
        pubAssets: new Set(),
        ...emptyPlatformCounts()
      });
    }
    return brandMap.get(b);
  };

  for (const [vid, row] of scopedAssets.entries()) {
    if (!row.brand) continue;
    const bEntry = ensureBrand(row.brand);
    bEntry.assets.add(vid);
    if (assetPublishedPlatforms.has(vid)) {
      bEntry.pubAssets.add(vid);
    }
  }
  for (const ev of allFilteredEvents) {
    const bEntry = ensureBrand(ev.brand);
    bEntry.total_posts++;
    bEntry.pubVideos.add(ev.video_id);
    bEntry.assets.add(ev.video_id);
    bEntry.pubAssets.add(ev.video_id);
    bEntry[ev.platform]++;
  }

  const brands = Array.from(brandMap.values())
    .map(b => {
      const totalA = b.assets.size;
      const pubA = b.pubAssets.size;
      return {
        brand: b.brand,
        total_posts: b.total_posts,
        unique_published_videos: b.pubVideos.size,
        total_assets: totalA,
        published_any_assets: pubA,
        never_published_assets: Math.max(0, totalA - pubA),
        tiktok: b.tiktok,
        facebook: b.facebook,
        instagram: b.instagram,
        youtube: b.youtube,
        threads: b.threads,
        linkedin: b.linkedin,
        coverage_percent: totalA > 0 ? Number(((pubA / totalA) * 100).toFixed(2)) : 0
      };
    })
    .sort((a, b) => (b.total_posts - a.total_posts) || (b.total_assets - a.total_assets));

  // Products breakdown
  const productMap = new Map();
  const ensureProduct = (prodName, brand) => {
    const k = `${brand}::${prodName}`;
    if (!productMap.has(k)) {
      productMap.set(k, {
        name: prodName,
        brand,
        total_posts: 0,
        pubVideos: new Set(),
        assets: new Set(),
        completed: new Set(),
        inProd: new Set(),
        pubAssets: new Set(),
        ...emptyPlatformCounts()
      });
    }
    return productMap.get(k);
  };

  for (const [vid, row] of scopedAssets.entries()) {
    const pEntry = ensureProduct(row.product_name || 'Umum', row.brand || 'umum');
    pEntry.assets.add(vid);
    if (row.pipeline_status === 'Completed') pEntry.completed.add(vid);
    else if (row.pipeline_status === 'In Production') pEntry.inProd.add(vid);
    if (assetPublishedPlatforms.has(vid)) pEntry.pubAssets.add(vid);
  }
  for (const ev of allFilteredEvents) {
    const pEntry = ensureProduct(ev.product_name || 'Umum', ev.brand || 'umum');
    pEntry.total_posts++;
    pEntry.pubVideos.add(ev.video_id);
    pEntry.assets.add(ev.video_id);
    pEntry.pubAssets.add(ev.video_id);
    pEntry[ev.platform]++;
  }

  const products = Array.from(productMap.values())
    .map(p => {
      const totalA = p.assets.size;
      const pubA = p.pubAssets.size;
      return {
        name: p.name,
        brand: p.brand,
        total_posts: p.total_posts,
        unique_published_videos: p.pubVideos.size,
        total_assets: totalA,
        completed_assets: p.completed.size,
        in_production_assets: p.inProd.size,
        published_any_assets: pubA,
        never_published_assets: Math.max(0, totalA - pubA),
        tiktok: p.tiktok,
        facebook: p.facebook,
        instagram: p.instagram,
        youtube: p.youtube,
        threads: p.threads,
        linkedin: p.linkedin,
        coverage_percent: totalA > 0 ? Number(((pubA / totalA) * 100).toFixed(2)) : 0
      };
    })
    .sort((a, b) => (b.total_posts - a.total_posts) || (b.total_assets - a.total_assets));

  const published_posts = allFilteredEvents.slice(0, 500).map(ev => ({
    id: ev.id,
    video_id: ev.video_id,
    brand: ev.brand,
    product_name: ev.product_name,
    title: ev.title,
    platform: ev.platform,
    published_at: ev.published_at,
    published_date_wib: ev.published_date_wib,
    published_time_wib: ev.published_time_wib,
    permalink: ev.permalink,
    source: ev.source
  }));

  const available_accounts = Array.from(allAccountsSet).sort((a, b) => a.localeCompare(b));
  const available_products = Array.from(productFacetSet).sort((a, b) => a.localeCompare(b));

  return {
    summary,
    platforms,
    connected_platforms: connectedPlatforms,
    daily_matrix,
    timeline,
    brands,
    products,
    published_posts,
    anomalies,
    available_accounts,
    available_products
  };
}
