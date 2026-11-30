import { pgQuery } from './db-pg.js';
import { getActiveTenantId } from './tenant-context.js';
import { formatWibDateTime, getWibDateString } from './date-wib.js';

export const PRODUCTION_RANGES = new Set(['today', '7d', '14d', '30d', 'this_month', 'last_month', 'custom']);
export const PRODUCTION_ENGINES = new Set(['all', 'pillar', 'multiplier', 'autopipeline', 'recipe', 're']);

const ENGINE_LABELS = {
  pillar: 'Pillar',
  multiplier: 'Multiplier',
  autopipeline: 'Auto Pipeline',
  recipe: 'Recipe Labs',
  re: 'RE Campaign'
};

function addDaysYmd(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

/**
 * Parse and validate query parameters for Production Stats using WIB (Asia/Jakarta) day boundaries.
 */
export function parseProductionStatsFilters(rawInput = {}) {
  const params = typeof URLSearchParams !== 'undefined' && rawInput instanceof URLSearchParams
    ? Object.fromEntries(rawInput.entries())
    : { ...rawInput };

  const rawDateFrom = params.date_from || params.dateFrom || '';
  const rawDateTo = params.date_to || params.dateTo || '';
  let range = params.range || (rawDateFrom || rawDateTo ? 'custom' : '14d');

  if (!PRODUCTION_RANGES.has(range)) {
    const err = new Error(`Parameter range tidak valid: '${range}'.`);
    err.status = 400;
    throw err;
  }

  const engine = String(params.engine || 'all').trim().toLowerCase();
  if (!PRODUCTION_ENGINES.has(engine)) {
    const err = new Error(`Parameter engine tidak valid: '${engine}'.`);
    err.status = 400;
    throw err;
  }

  const brand = String(params.brand || 'all').trim();
  const todayWib = getWibDateString(new Date());

  let dateFrom = todayWib;
  let dateTo = todayWib;

  if (range === 'today') {
    dateFrom = todayWib;
    dateTo = todayWib;
  } else if (range === '7d') {
    dateFrom = addDaysYmd(todayWib, -6);
    dateTo = todayWib;
  } else if (range === '14d') {
    dateFrom = addDaysYmd(todayWib, -13);
    dateTo = todayWib;
  } else if (range === '30d') {
    dateFrom = addDaysYmd(todayWib, -29);
    dateTo = todayWib;
  } else if (range === 'this_month') {
    const [y, m] = todayWib.split('-');
    dateFrom = `${y}-${m}-01`;
    dateTo = todayWib;
  } else if (range === 'last_month') {
    const [y, m] = todayWib.split('-').map(Number);
    const prevYear = m === 1 ? y - 1 : y;
    const prevMonth = m === 1 ? 12 : m - 1;
    const prevMStr = String(prevMonth).padStart(2, '0');
    const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    dateFrom = `${prevYear}-${prevMStr}-01`;
    dateTo = `${prevYear}-${prevMStr}-${String(lastDay).padStart(2, '0')}`;
  } else if (range === 'custom') {
    const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!ymdRe.test(rawDateFrom) || !ymdRe.test(rawDateTo)) {
      const err = new Error('Untuk range=custom, date_from dan date_to wajib berformat YYYY-MM-DD.');
      err.status = 400;
      throw err;
    }
    const tFrom = Date.parse(`${rawDateFrom}T00:00:00Z`);
    const tTo = Date.parse(`${rawDateTo}T00:00:00Z`);
    if (Number.isNaN(tFrom) || Number.isNaN(tTo) || tFrom > tTo) {
      const err = new Error('Rentang tanggal custom tidak valid (date_from harus <= date_to).');
      err.status = 400;
      throw err;
    }
    const diffDays = Math.round((tTo - tFrom) / 86400000) + 1;
    if (diffDays > 366) {
      const err = new Error('Rentang tanggal maksimal adalah 366 hari.');
      err.status = 400;
      throw err;
    }
    dateFrom = rawDateFrom;
    dateTo = rawDateTo;
  }

  const startUtcIso = new Date(`${dateFrom}T00:00:00+07:00`).toISOString();
  const endExclusiveDate = addDaysYmd(dateTo, 1);
  const endExclusiveUtcIso = new Date(`${endExclusiveDate}T00:00:00+07:00`).toISOString();

  return {
    range,
    dateFrom,
    dateTo,
    startUtcIso,
    endExclusiveUtcIso,
    brand: brand || 'all',
    engine
  };
}

/**
 * Translate internal failure stage identifiers to neutral Indonesian/operational labels
 * without exposing internal render-worker vendor names.
 */
export function mapFailStageLabel(rawStage) {
  const raw = String(rawStage || '').trim();
  if (!raw) return 'Tahap tidak diketahui';
  const cleaned = raw.replace(/g-?labs/gi, 'mesin render');
  const map = {
    'Multiplier: visuals': 'Multiplier: render video (visuals)',
    'Multiplier: t2i': 'Multiplier: start frame (t2i)',
    'Multiplier: tts': 'Multiplier: audio VO (tts)',
    'Multiplier: ffmpeg_muxing': 'Multiplier: penggabungan video (ffmpeg)',
    'Multiplier: uploading_assets': 'Multiplier: unggah aset (cloud)',
    'Multiplier: remaking': 'Multiplier: penyusunan naskah (remaking)',
    'Pillar: start_frame_status': 'Pillar: gambar awal (start_frame)',
    'Pillar: tts_status': 'Pillar: audio VO (tts)',
    'Pillar: visual_status': 'Pillar: render video (visual)',
    'Pillar: ffmpeg_status': 'Pillar: penggabungan video (ffmpeg)',
    'Pillar: upload_status': 'Pillar: unggah aset (upload)',
    'Pillar: generation_status': 'Pillar: penyusunan naskah (creative)',
    'RE Campaign: analyze_status': 'RE Campaign: analisis video',
    'RE Campaign: visual_status': 'RE Campaign: render video',
    'RE Campaign: ffmpeg_status': 'RE Campaign: penggabungan video',
    'Auto Pipeline: failed': 'Auto Pipeline: eksekusi antrean',
    'Recipe Labs: failed': 'Recipe Labs: proses konten resep'
  };
  return map[cleaned] || cleaned;
}

export function formatDurationSeconds(seconds) {
  const sec = Number(seconds);
  if (!Number.isFinite(sec) || sec <= 0) return '-';
  const rounded = Math.round(sec);
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  if (mins === 0) return `${rem}d`;
  return `${mins}m ${rem}d`;
}

function enumerateWibDates(dateFrom, dateTo) {
  const out = [];
  let cursor = dateFrom;
  while (cursor <= dateTo && out.length < 367) {
    out.push(cursor);
    cursor = addDaysYmd(cursor, 1);
  }
  return out;
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build UTF-8 CSV report (with BOM) summarizing Brand performance and Attention items in WIB.
 */
export function buildProductionStatsCsv(report) {
  const lines = [];
  lines.push(`# Laporan Statistik Produksi CF Studio (WIB)`);
  lines.push(`# Periode,${escapeCsvCell(`${report.filters.dateFrom} s/d ${report.filters.dateTo} WIB`)}`);
  lines.push(`# Engine,${escapeCsvCell(report.filters.engine === 'all' ? 'Semua Engine' : (ENGINE_LABELS[report.filters.engine] || report.filters.engine))}`);
  lines.push('');
  lines.push('RINGKASAN PER BRAND');
  lines.push('Brand,Total Dimulai,Selesai,Proses,Menunggu Review,Gagal,Macet (>=60m),Rasio Sukses (%),Masuk ContentFlow,Terjadwal / Tayang');
  for (const row of report.brandMatrix || []) {
    lines.push([
      escapeCsvCell(row.brand),
      row.total,
      row.completed,
      row.active,
      row.review,
      row.failed,
      row.stuck,
      row.successRatePct,
      row.contentFlowSynced,
      row.publishedOrScheduled
    ].join(','));
  }

  lines.push('');
  lines.push('ITEM GAGAL / MACET / MENUNGGU REVIEW');
  lines.push('Waktu (WIB),ID / Batch,Brand,Engine,Status,Tahap / Diagnosa,Tautan');
  for (const item of report.attentionItems || []) {
    lines.push([
      escapeCsvCell(item.timeWib),
      escapeCsvCell(item.displayId),
      escapeCsvCell(item.brand),
      escapeCsvCell(item.engineLabel),
      escapeCsvCell(item.stateLabel),
      escapeCsvCell(item.detail),
      escapeCsvCell(item.targetUrl)
    ].join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}

function buildBrandFilterSql({ brand, allowedAccounts, params, idCol, nameCol }) {
  const clauses = [];
  if (brand && brand !== 'all') {
    params.push(brand);
    const pIdx = `$${params.length}`;
    clauses.push(`(${idCol} = ${pIdx} OR LOWER(COALESCE(${nameCol}, '')) = LOWER(${pIdx}))`);
  }
  if (Array.isArray(allowedAccounts)) {
    if (allowedAccounts.length === 0) {
      clauses.push('FALSE');
    } else {
      const lowered = allowedAccounts.map(a => String(a || '').trim().toLowerCase()).filter(Boolean);
      if (lowered.length === 0) {
        clauses.push('FALSE');
      } else {
        params.push(lowered);
        clauses.push(`LOWER(COALESCE(${nameCol}, '')) = ANY($${params.length}::text[])`);
      }
    }
  }
  return clauses.length > 0 ? ` AND ${clauses.join(' AND ')}` : '';
}

/**
 * Query and aggregate cross-engine production statistics from PostgreSQL.
 */
export async function getProductionStatsReport(rawFilters = {}, { allowedAccounts } = {}) {
  const filters = parseProductionStatsFilters(rawFilters);
  const tenantId = getActiveTenantId();

  // Base params: $1 = tenantId, $2 = startUtcIso, $3 = endExclusiveUtcIso
  const params = [tenantId, filters.startUtcIso, filters.endExclusiveUtcIso];

  const pillarBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params,
    idCol: 'pc.brand_profile_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), NULLIF(pc.account_name, ''), 'Tanpa Brand')`
  });
  const multBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params,
    idCol: 't.brand_profile_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), NULLIF(t.account_name, ''), 'Tanpa Brand')`
  });
  const autoBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params,
    idCol: 'j.brand_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), 'Tanpa Brand')`
  });
  const recipeBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params,
    idCol: 'rc.brand_profile_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), 'Tanpa Brand')`
  });
  const reBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params,
    idCol: 'rec.brand_profile_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), 'Tanpa Brand')`
  });

  const engineFilterClause = filters.engine !== 'all'
    ? (() => {
        params.push(filters.engine);
        return `WHERE engine = $${params.length}`;
      })()
    : '';

  const unifiedCte = `
    WITH raw_items AS (
      SELECT
        'pillar'::text AS engine,
        pc.id || ' (#' || pi.id::text || ')' AS display_id,
        '/pillar-campaigns/' || pc.id AS target_url,
        COALESCE(NULLIF(bp.brand_name, ''), NULLIF(pc.account_name, ''), 'Tanpa Brand') AS brand_name,
        (pi.created_at::timestamp AT TIME ZONE 'UTC') AS ts_utc,
        CASE
          WHEN pi.workflow_status = 'cancelled' THEN 'cancelled'
          WHEN pi.workflow_status = 'completed' OR (pi.generation_status = 'completed' AND pi.workflow_status IS NULL) THEN 'completed'
          WHEN pi.generation_status = 'failed'
            OR pi.start_frame_status = 'failed'
            OR pi.tts_status = 'failed'
            OR pi.visual_status = 'failed'
            OR pi.ffmpeg_status = 'failed'
            OR pi.upload_status = 'failed' THEN 'failed'
          WHEN pi.workflow_status IN ('ready_for_review', 'waiting_approval') THEN 'review'
          ELSE 'active'
        END AS item_state,
        CASE
          WHEN pi.start_frame_status = 'failed' THEN 'Pillar: start_frame_status'
          WHEN pi.tts_status = 'failed' THEN 'Pillar: tts_status'
          WHEN pi.visual_status = 'failed' THEN 'Pillar: visual_status'
          WHEN pi.ffmpeg_status = 'failed' THEN 'Pillar: ffmpeg_status'
          WHEN pi.upload_status = 'failed' THEN 'Pillar: upload_status'
          WHEN pi.generation_status = 'failed' THEN 'Pillar: generation_status'
          ELSE NULL
        END AS fail_stage,
        COALESCE(pi.workflow_status, pi.generation_status, 'pending') AS raw_status,
        NULL::double precision AS duration_sec
      FROM pillar_campaign_items pi
      JOIN pillar_campaigns pc ON pc.id = pi.campaign_id
      LEFT JOIN brand_profiles bp ON bp.id = pc.brand_profile_id
      WHERE pc.tenant_id = $1
        AND (pi.created_at::timestamp AT TIME ZONE 'UTC') >= $2::timestamptz
        AND (pi.created_at::timestamp AT TIME ZONE 'UTC') < $3::timestamptz
        ${pillarBrandSql}

      UNION ALL

      SELECT
        'multiplier'::text AS engine,
        t.id AS display_id,
        '/multiplier-lab/' || COALESCE(NULLIF(t.batch_id, ''), 'single_' || t.id) AS target_url,
        COALESCE(NULLIF(bp.brand_name, ''), NULLIF(t.account_name, ''), 'Tanpa Brand') AS brand_name,
        (t.created_at::timestamp AT TIME ZONE 'UTC') AS ts_utc,
        CASE
          WHEN t.status IN ('cancelled', 'draft') THEN 'cancelled'
          WHEN t.status = 'completed' THEN 'completed'
          WHEN t.status = 'failed' THEN 'failed'
          WHEN t.status = 'waiting_approval' THEN 'review'
          ELSE 'active'
        END AS item_state,
        CASE
          WHEN t.status = 'failed' THEN 'Multiplier: ' || COALESCE(NULLIF(t.failed_stage, ''), 'unknown_stage')
          ELSE NULL
        END AS fail_stage,
        COALESCE(t.status, 'pending') AS raw_status,
        NULL::double precision AS duration_sec
      FROM re_multiplier_tasks t
      LEFT JOIN brand_profiles bp ON bp.id = t.brand_profile_id
      WHERE t.tenant_id = $1
        AND (t.created_at::timestamp AT TIME ZONE 'UTC') >= $2::timestamptz
        AND (t.created_at::timestamp AT TIME ZONE 'UTC') < $3::timestamptz
        ${multBrandSql}

      UNION ALL

      SELECT
        'autopipeline'::text AS engine,
        j.id::text AS display_id,
        '/auto-pipeline' AS target_url,
        COALESCE(NULLIF(bp.brand_name, ''), 'Tanpa Brand') AS brand_name,
        j.created_at AS ts_utc,
        CASE
          WHEN j.status = 'cancelled' THEN 'cancelled'
          WHEN j.status = 'completed' THEN 'completed'
          WHEN j.status = 'failed' THEN 'failed'
          ELSE 'active'
        END AS item_state,
        CASE
          WHEN j.status = 'failed' THEN 'Auto Pipeline: failed'
          ELSE NULL
        END AS fail_stage,
        COALESCE(j.pipeline_type || ' (' || j.status || ')', j.status) AS raw_status,
        CASE
          WHEN j.status = 'completed' AND j.started_at IS NOT NULL AND j.completed_at IS NOT NULL AND j.completed_at >= j.started_at
          THEN EXTRACT(EPOCH FROM (j.completed_at - j.started_at))
          ELSE NULL
        END AS duration_sec
      FROM auto_pipeline_jobs j
      LEFT JOIN brand_profiles bp ON bp.id = j.brand_id
      WHERE j.tenant_id = $1
        AND j.created_at >= $2::timestamptz
        AND j.created_at < $3::timestamptz
        ${autoBrandSql}

      UNION ALL

      SELECT
        'recipe'::text AS engine,
        ri.id::text AS display_id,
        '/recipe-labs' AS target_url,
        COALESCE(NULLIF(bp.brand_name, ''), 'Tanpa Brand') AS brand_name,
        (ri.created_at::timestamp AT TIME ZONE 'UTC') AS ts_utc,
        CASE
          WHEN ri.status = 'cancelled' THEN 'cancelled'
          WHEN ri.status = 'completed' THEN 'completed'
          WHEN ri.status = 'failed' THEN 'failed'
          ELSE 'active'
        END AS item_state,
        CASE
          WHEN ri.status = 'failed' THEN 'Recipe Labs: failed'
          ELSE NULL
        END AS fail_stage,
        COALESCE(ri.status, 'pending') AS raw_status,
        NULL::double precision AS duration_sec
      FROM recipe_items ri
      JOIN recipe_campaigns rc ON rc.id = ri.campaign_id
      LEFT JOIN brand_profiles bp ON bp.id = rc.brand_profile_id
      WHERE COALESCE(NULLIF(ri.tenant_id, ''), rc.tenant_id) = $1
        AND (ri.created_at::timestamp AT TIME ZONE 'UTC') >= $2::timestamptz
        AND (ri.created_at::timestamp AT TIME ZONE 'UTC') < $3::timestamptz
        ${recipeBrandSql}

      UNION ALL

      SELECT
        're'::text AS engine,
        rec.id || ' (#' || rei.id::text || ')' AS display_id,
        '/re-campaigns/' || rec.id AS target_url,
        COALESCE(NULLIF(bp.brand_name, ''), 'Tanpa Brand') AS brand_name,
        (rec.created_at::timestamp AT TIME ZONE 'UTC') AS ts_utc,
        CASE
          WHEN rei.workflow_status = 'cancelled' THEN 'cancelled'
          WHEN rei.workflow_status = 'completed' OR rei.ffmpeg_status = 'completed' THEN 'completed'
          WHEN rei.analyze_status = 'failed'
            OR rei.visual_status = 'failed'
            OR rei.ffmpeg_status = 'failed'
            OR rei.tts_status = 'failed'
            OR rei.upload_status = 'failed' THEN 'failed'
          WHEN rei.workflow_status IN ('ready_for_review', 'waiting_approval') THEN 'review'
          ELSE 'active'
        END AS item_state,
        CASE
          WHEN rei.analyze_status = 'failed' THEN 'RE Campaign: analyze_status'
          WHEN rei.visual_status = 'failed' THEN 'RE Campaign: visual_status'
          WHEN rei.ffmpeg_status = 'failed' THEN 'RE Campaign: ffmpeg_status'
          ELSE NULL
        END AS fail_stage,
        COALESCE(rei.workflow_status, rei.analyze_status, 'pending') AS raw_status,
        NULL::double precision AS duration_sec
      FROM re_campaign_items rei
      JOIN re_campaigns rec ON rec.id = rei.campaign_id
      LEFT JOIN brand_profiles bp ON bp.id = rec.brand_profile_id
      WHERE rec.tenant_id = $1
        AND (rec.created_at::timestamp AT TIME ZONE 'UTC') >= $2::timestamptz
        AND (rec.created_at::timestamp AT TIME ZONE 'UTC') < $3::timestamptz
        ${reBrandSql}
    ),
    scoped AS (
      SELECT
        *,
        TO_CHAR(ts_utc AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS day_wib,
        (item_state = 'active' AND ts_utc <= NOW() - INTERVAL '60 minutes') AS is_stuck
      FROM raw_items
      ${engineFilterClause}
    )
  `;

  // Query 1: Aggregations (KPIs, daily trend, engine breakdown, brand breakdown, bottlenecks, attention list)
  const aggRes = await pgQuery(`
    ${unifiedCte}
    SELECT
      (SELECT json_build_object(
        'total', COUNT(*) FILTER (WHERE item_state != 'cancelled'),
        'completed', COUNT(*) FILTER (WHERE item_state = 'completed'),
        'active', COUNT(*) FILTER (WHERE item_state = 'active'),
        'review', COUNT(*) FILTER (WHERE item_state = 'review'),
        'failed', COUNT(*) FILTER (WHERE item_state = 'failed'),
        'stuck', COUNT(*) FILTER (WHERE is_stuck),
        'avgDurationSec', ROUND(COALESCE(AVG(duration_sec), 0)::numeric, 1)
      ) FROM scoped) AS kpis,
      (SELECT COALESCE(json_agg(d ORDER BY d.day_wib ASC), '[]'::json) FROM (
        SELECT
          day_wib,
          COUNT(*) FILTER (WHERE item_state = 'completed')::int AS completed,
          COUNT(*) FILTER (WHERE item_state IN ('active', 'review'))::int AS active,
          COUNT(*) FILTER (WHERE item_state = 'failed')::int AS failed,
          COUNT(*) FILTER (WHERE engine = 'pillar' AND item_state != 'cancelled')::int AS pillar,
          COUNT(*) FILTER (WHERE engine = 'multiplier' AND item_state != 'cancelled')::int AS multiplier,
          COUNT(*) FILTER (WHERE engine = 'autopipeline' AND item_state != 'cancelled')::int AS autopipeline,
          COUNT(*) FILTER (WHERE engine = 'recipe' AND item_state != 'cancelled')::int AS recipe,
          COUNT(*) FILTER (WHERE engine = 're' AND item_state != 'cancelled')::int AS re
        FROM scoped
        GROUP BY day_wib
      ) d) AS daily_trend,
      (SELECT COALESCE(json_agg(e ORDER BY e.total DESC), '[]'::json) FROM (
        SELECT
          engine,
          COUNT(*) FILTER (WHERE item_state != 'cancelled')::int AS total,
          COUNT(*) FILTER (WHERE item_state = 'completed')::int AS completed,
          COUNT(*) FILTER (WHERE item_state IN ('active', 'review'))::int AS active,
          COUNT(*) FILTER (WHERE item_state = 'failed')::int AS failed,
          ROUND(COALESCE(AVG(duration_sec), 0)::numeric, 1) AS avg_duration_sec
        FROM scoped
        GROUP BY engine
      ) e) AS engine_rows,
      (SELECT COALESCE(json_agg(b ORDER BY b.total DESC), '[]'::json) FROM (
        SELECT
          brand_name AS brand,
          COUNT(*) FILTER (WHERE item_state != 'cancelled')::int AS total,
          COUNT(*) FILTER (WHERE item_state = 'completed')::int AS completed,
          COUNT(*) FILTER (WHERE item_state = 'active')::int AS active,
          COUNT(*) FILTER (WHERE item_state = 'review')::int AS review,
          COUNT(*) FILTER (WHERE item_state = 'failed')::int AS failed,
          COUNT(*) FILTER (WHERE is_stuck)::int AS stuck
        FROM scoped
        GROUP BY brand_name
      ) b) AS brand_rows,
      (SELECT COALESCE(json_agg(f ORDER BY f.cnt DESC), '[]'::json) FROM (
        SELECT fail_stage, COUNT(*)::int AS cnt
        FROM scoped
        WHERE item_state = 'failed' AND fail_stage IS NOT NULL
        GROUP BY fail_stage
        ORDER BY cnt DESC
        LIMIT 6
      ) f) AS bottlenecks,
      (SELECT COALESCE(json_agg(a), '[]'::json) FROM (
        SELECT engine, display_id, target_url, brand_name, ts_utc, item_state, is_stuck, fail_stage, raw_status
        FROM scoped
        WHERE item_state IN ('failed', 'review') OR is_stuck
        ORDER BY (CASE WHEN item_state = 'failed' THEN 0 WHEN is_stuck THEN 1 ELSE 2 END), ts_utc DESC
        LIMIT 25
      ) a) AS attention_rows
  `, params);

  // Query 2: ContentFlow sync, Publishing handoff, Brand dropdown options, and Render Health
  const cfParams = [tenantId, filters.startUtcIso, filters.endExclusiveUtcIso];
  const cfBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params: cfParams,
    idCol: 'cf.brand_profile_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), NULLIF(cf.account_name, ''), 'Tanpa Brand')`
  });

  const cfRes = await pgQuery(`
    SELECT
      COALESCE(NULLIF(bp.brand_name, ''), NULLIF(cf.account_name, ''), 'Tanpa Brand') AS brand,
      COUNT(*)::int AS cf_total,
      COUNT(*) FILTER (WHERE cf.pipeline_status = 'Completed')::int AS cf_completed
    FROM content_flow_items cf
    LEFT JOIN brand_profiles bp ON bp.id = cf.brand_profile_id
    WHERE cf.tenant_id = $1
      AND (cf.created_at::timestamp AT TIME ZONE 'UTC') >= $2::timestamptz
      AND (cf.created_at::timestamp AT TIME ZONE 'UTC') < $3::timestamptz
      ${cfBrandSql}
    GROUP BY 1
  `, cfParams);

  const pubParams = [tenantId, filters.startUtcIso, filters.endExclusiveUtcIso];
  const pubBrandSql = buildBrandFilterSql({
    brand: filters.brand,
    allowedAccounts,
    params: pubParams,
    idCol: 'cf.brand_profile_id',
    nameCol: `COALESCE(NULLIF(bp.brand_name, ''), NULLIF(cf.account_name, ''), 'Tanpa Brand')`
  });

  const pubRes = await pgQuery(`
    SELECT
      COALESCE(NULLIF(bp.brand_name, ''), NULLIF(cf.account_name, ''), 'Tanpa Brand') AS brand,
      COUNT(*) FILTER (WHERE pj.status IN ('scheduled', 'published'))::int AS pub_active
    FROM publishing_jobs pj
    LEFT JOIN content_flow_items cf ON cf.id = pj.content_id
    LEFT JOIN brand_profiles bp ON bp.id = cf.brand_profile_id
    WHERE pj.tenant_id = $1
      AND pj.created_at >= $2::timestamptz
      AND pj.created_at < $3::timestamptz
      ${pubBrandSql}
    GROUP BY 1
  `, pubParams);

  // Render worker throughput (scoped to tenant's campaigns)
  const renderRes = await pgQuery(`
    SELECT
      COUNT(*) FILTER (WHERE g.status = 'completed')::int AS completed,
      COUNT(*) FILTER (WHERE g.status = 'failed')::int AS failed,
      COUNT(*) FILTER (WHERE g.status = 'processing')::int AS processing
    FROM glabs_tasks g
    WHERE (g.created_at::timestamp AT TIME ZONE 'UTC') >= $2::timestamptz
      AND (g.created_at::timestamp AT TIME ZONE 'UTC') < $3::timestamptz
      AND (
        EXISTS (SELECT 1 FROM pillar_campaigns pc WHERE pc.id = g.campaign_id AND pc.tenant_id = $1)
        OR EXISTS (SELECT 1 FROM re_multiplier_tasks mt WHERE mt.id = g.campaign_id AND mt.tenant_id = $1)
        OR EXISTS (SELECT 1 FROM re_campaigns rc WHERE rc.id = g.campaign_id AND rc.tenant_id = $1)
        OR EXISTS (SELECT 1 FROM recipe_campaigns rp WHERE rp.id = g.campaign_id AND rp.tenant_id = $1)
      )
  `, [tenantId, filters.startUtcIso, filters.endExclusiveUtcIso]);

  // Brand options for filter dropdown
  const brandOptRes = await pgQuery(`
    SELECT id, brand_name
    FROM brand_profiles
    WHERE tenant_id = $1
    ORDER BY brand_name ASC
  `, [tenantId]);

  const row = aggRes.rows[0] || {};
  const rawKpis = row.kpis || {};
  const total = Number(rawKpis.total || 0);
  const completed = Number(rawKpis.completed || 0);
  const active = Number(rawKpis.active || 0);
  const review = Number(rawKpis.review || 0);
  const failed = Number(rawKpis.failed || 0);
  const stuck = Number(rawKpis.stuck || 0);
  const avgDurationSec = Number(rawKpis.avgDurationSec || 0);
  const successRatePct = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;

  const cfByBrand = new Map(cfRes.rows.map(r => [r.brand, r]));
  const pubByBrand = new Map(pubRes.rows.map(r => [r.brand, r]));

  let totalCfSynced = 0;
  let totalPublishedOrScheduled = 0;
  for (const r of cfRes.rows) totalCfSynced += Number(r.cf_total || 0);
  for (const r of pubRes.rows) totalPublishedOrScheduled += Number(r.pub_active || 0);

  const syncRatePct = completed > 0 ? Math.min(100, Number(((totalCfSynced / completed) * 100).toFixed(1))) : 0;

  // Fill every WIB calendar day in the window so chart has continuous axis
  const dailyMap = new Map((row.daily_trend || []).map(d => [d.day_wib, d]));
  const dailyTrend = enumerateWibDates(filters.dateFrom, filters.dateTo).map(dayWib => {
    const found = dailyMap.get(dayWib) || {};
    return {
      dayWib,
      label: `${dayWib.slice(8, 10)}/${dayWib.slice(5, 7)}`,
      completed: Number(found.completed || 0),
      active: Number(found.active || 0),
      failed: Number(found.failed || 0),
      pillar: Number(found.pillar || 0),
      multiplier: Number(found.multiplier || 0),
      autopipeline: Number(found.autopipeline || 0),
      recipe: Number(found.recipe || 0),
      re: Number(found.re || 0)
    };
  });

  const engineBreakdown = (row.engine_rows || []).map(e => {
    const eTotal = Number(e.total || 0);
    const eDone = Number(e.completed || 0);
    return {
      engine: e.engine,
      label: ENGINE_LABELS[e.engine] || e.engine,
      total: eTotal,
      completed: eDone,
      active: Number(e.active || 0),
      failed: Number(e.failed || 0),
      successRatePct: eTotal > 0 ? Number(((eDone / eTotal) * 100).toFixed(1)) : 0,
      avgDurationLabel: formatDurationSeconds(e.avg_duration_sec)
    };
  });

  const brandMatrix = (row.brand_rows || []).map(b => {
    const bTotal = Number(b.total || 0);
    const bDone = Number(b.completed || 0);
    const cfInfo = cfByBrand.get(b.brand) || {};
    const pubInfo = pubByBrand.get(b.brand) || {};
    return {
      brand: b.brand,
      total: bTotal,
      completed: bDone,
      active: Number(b.active || 0),
      review: Number(b.review || 0),
      failed: Number(b.failed || 0),
      stuck: Number(b.stuck || 0),
      successRatePct: bTotal > 0 ? Number(((bDone / bTotal) * 100).toFixed(1)) : 0,
      contentFlowSynced: Number(cfInfo.cf_total || 0),
      publishedOrScheduled: Number(pubInfo.pub_active || 0)
    };
  });

  const rawBottlenecks = row.bottlenecks || [];
  const totalFailWithStage = rawBottlenecks.reduce((acc, b) => acc + Number(b.cnt || 0), 0);
  const bottlenecks = rawBottlenecks.map(b => {
    const cnt = Number(b.cnt || 0);
    return {
      stageKey: b.fail_stage,
      label: mapFailStageLabel(b.fail_stage),
      count: cnt,
      pct: totalFailWithStage > 0 ? Math.round((cnt / totalFailWithStage) * 100) : 0
    };
  });

  const attentionItems = (row.attention_rows || []).map(a => {
    const stateLabel = a.item_state === 'failed'
      ? `Gagal (${mapFailStageLabel(a.fail_stage || a.raw_status)})`
      : a.is_stuck
        ? `Macet >= 60m (${a.raw_status})`
        : 'Menunggu Review';
    return {
      timeWib: formatWibDateTime(a.ts_utc),
      displayId: a.display_id,
      targetUrl: a.target_url,
      brand: a.brand_name,
      engine: a.engine,
      engineLabel: ENGINE_LABELS[a.engine] || a.engine,
      state: a.item_state,
      isStuck: Boolean(a.is_stuck),
      stateLabel,
      detail: a.fail_stage ? mapFailStageLabel(a.fail_stage) : `Status saat ini: ${a.raw_status}`
    };
  });

  const rh = renderRes.rows[0] || {};
  const rhDone = Number(rh.completed || 0);
  const rhFail = Number(rh.failed || 0);
  const rhProc = Number(rh.processing || 0);
  const rhFinished = rhDone + rhFail;
  const renderHealth = {
    completed: rhDone,
    failed: rhFail,
    processing: rhProc,
    successRatePct: rhFinished > 0 ? Number(((rhDone / rhFinished) * 100).toFixed(1)) : 0
  };

  const brandOptions = brandOptRes.rows
    .filter(b => !Array.isArray(allowedAccounts) || allowedAccounts.some(a => String(a).toLowerCase() === String(b.brand_name || '').toLowerCase()))
    .map(b => ({ id: b.id, name: b.brand_name }));

  return {
    filters: {
      range: filters.range,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      brand: filters.brand,
      engine: filters.engine
    },
    brandOptions,
    kpis: {
      total,
      completed,
      active,
      review,
      failed,
      stuck,
      successRatePct,
      avgDurationLabel: formatDurationSeconds(avgDurationSec),
      contentFlowSynced: totalCfSynced,
      syncRatePct,
      publishedOrScheduled: totalPublishedOrScheduled
    },
    dailyTrend,
    engineBreakdown,
    brandMatrix,
    bottlenecks,
    renderHealth,
    attentionItems
  };
}
