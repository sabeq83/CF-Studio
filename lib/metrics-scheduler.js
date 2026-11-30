/**
 * Staggered Multi-Tenant Analytics Collector Scheduler (WIB)
 * Default schedule: 00:30 WIB (90-minute early morning window, 1 tenant per tick)
 * to prevent server/database/API spikes across tenants.
 */

import { pgQuery } from './db-pg.js';
import { getWibTimeContext } from './threads-radar-scheduler.js';
import { collectMetrics } from './metrics-collector.js';

export const DEFAULT_COLLECTOR_HOUR_WIB = 0;
export const DEFAULT_COLLECTOR_MINUTE_WIB = 30;
export const DEFAULT_COLLECTOR_WINDOW_MINUTES = 90;

const SETTING_KEYS = [
  'analytics_collector_active',
  'analytics_collector_hour',
  'analytics_collector_minute',
  'analytics_collector_last_run_date',
  'analytics_collector_last_run_at'
];

let isCollectorTickRunning = false;

export function parseTimeStrToMinutes(timeStr = '00:00') {
  const [hRaw, mRaw] = String(timeStr || '00:00').split(':');
  const h = Number.parseInt(hRaw, 10);
  const m = Number.parseInt(mRaw, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return (((h % 24) + 24) % 24) * 60 + (((m % 60) + 60) % 60);
}

export function formatScheduleTimeWib(hour = DEFAULT_COLLECTOR_HOUR_WIB, minute = DEFAULT_COLLECTOR_MINUTE_WIB) {
  const hh = String(Math.max(0, Math.min(23, Number(hour) || 0))).padStart(2, '0');
  const mm = String(Math.max(0, Math.min(59, Number(minute) || 0))).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

export function isWithinScheduleWindowWib({
  nowMinutesWib,
  targetHour = DEFAULT_COLLECTOR_HOUR_WIB,
  targetMinute = DEFAULT_COLLECTOR_MINUTE_WIB,
  windowMinutes = DEFAULT_COLLECTOR_WINDOW_MINUTES
}) {
  const targetMinutes = (Math.max(0, Math.min(23, Number(targetHour) || 0)) * 60)
    + Math.max(0, Math.min(59, Number(targetMinute) || 0));
  const delta = (nowMinutesWib - targetMinutes + 1440) % 1440;
  return delta >= 0 && delta < windowMinutes;
}

/**
 * Pure helper: selects at most ONE due tenant for the current tick (staggered execution).
 */
export function pickNextDueTenantForCollector(tenantsWithConfig = [], wibDateStr, nowMinutesWib) {
  for (const item of tenantsWithConfig) {
    if (!item || !item.tenantId) continue;
    if (item.active === false) continue;
    if (item.lastRunDate === wibDateStr) continue;
    if (isWithinScheduleWindowWib({
      nowMinutesWib,
      targetHour: item.targetHour,
      targetMinute: item.targetMinute
    })) {
      return item;
    }
  }
  return null;
}

async function upsertTenantSetting(tenantId, key, value) {
  await pgQuery(
    `INSERT INTO tenant_settings (tenant_id, setting_key, setting_value)
     VALUES ($1, $2, $3)
     ON CONFLICT (tenant_id, setting_key)
     DO UPDATE SET setting_value = EXCLUDED.setting_value`,
    [tenantId, key, String(value)]
  );
}

export async function getTenantCollectorSchedule(tenantId = 'default_tenant') {
  const res = await pgQuery(
    `SELECT setting_key, setting_value
     FROM tenant_settings
     WHERE tenant_id = $1 AND setting_key = ANY($2::text[])`,
    [tenantId, SETTING_KEYS]
  );

  const map = {};
  for (const r of res.rows) map[r.setting_key] = r.setting_value;

  const active = map.analytics_collector_active !== undefined
    ? map.analytics_collector_active === 'true'
    : true;
  const targetHourWib = map.analytics_collector_hour !== undefined
    ? Math.max(0, Math.min(23, Number.parseInt(map.analytics_collector_hour, 10) || 0))
    : DEFAULT_COLLECTOR_HOUR_WIB;
  const targetMinuteWib = map.analytics_collector_minute !== undefined
    ? Math.max(0, Math.min(59, Number.parseInt(map.analytics_collector_minute, 10) || 0))
    : DEFAULT_COLLECTOR_MINUTE_WIB;

  return {
    tenantId,
    active,
    targetHourWib,
    targetMinuteWib,
    scheduleTimeWib: formatScheduleTimeWib(targetHourWib, targetMinuteWib),
    windowMinutes: DEFAULT_COLLECTOR_WINDOW_MINUTES,
    lastRunDate: map.analytics_collector_last_run_date || null,
    lastRunAt: map.analytics_collector_last_run_at || null
  };
}

export async function saveTenantCollectorSchedule(tenantId, { active, targetHourWib, targetMinuteWib } = {}) {
  if (typeof active === 'boolean') {
    await upsertTenantSetting(tenantId, 'analytics_collector_active', active ? 'true' : 'false');
  }
  if (targetHourWib !== undefined) {
    const cleanHour = Math.max(0, Math.min(23, Number.parseInt(targetHourWib, 10) || 0));
    await upsertTenantSetting(tenantId, 'analytics_collector_hour', cleanHour);
  }
  if (targetMinuteWib !== undefined) {
    const cleanMin = Math.max(0, Math.min(59, Number.parseInt(targetMinuteWib, 10) || 0));
    await upsertTenantSetting(tenantId, 'analytics_collector_minute', cleanMin);
  }
  return getTenantCollectorSchedule(tenantId);
}

/**
 * Executed periodically by campaign-scheduler.js.
 * Processes at most 1 active tenant per tick during its configured WIB window.
 */
export async function tickAnalyticsCollector({ now = new Date(), runner = collectMetrics } = {}) {
  if (isCollectorTickRunning) return null;
  isCollectorTickRunning = true;

  try {
    const wib = getWibTimeContext(now);
    const nowMinutesWib = parseTimeStrToMinutes(wib.timeStr);

    const tenantRes = await pgQuery(`
      SELECT DISTINCT bp.tenant_id
      FROM brand_profiles bp
      JOIN publishing_accounts pa ON pa.tenant_id = bp.tenant_id AND pa.status = 'active'
      LEFT JOIN tenants t ON t.id = bp.tenant_id
      WHERE (t.id IS NULL OR t.status = 'active')
      ORDER BY bp.tenant_id ASC
    `);

    const tenantIds = tenantRes.rows.map(r => r.tenant_id).filter(Boolean);
    if (tenantIds.length === 0) return null;

    const configs = [];
    for (const tId of tenantIds) {
      const cfg = await getTenantCollectorSchedule(tId);
      configs.push({
        tenantId: tId,
        active: cfg.active,
        targetHour: cfg.targetHourWib,
        targetMinute: cfg.targetMinuteWib,
        lastRunDate: cfg.lastRunDate
      });
    }

    const due = pickNextDueTenantForCollector(configs, wib.dateStr, nowMinutesWib);
    if (!due) return null;

    console.log(
      `[Analytics Collector] Menjalankan jadwal dini hari untuk tenant ${due.tenantId} ` +
      `(tanggal ${wib.dateStr}, jam ${wib.timeStr} WIB, target ${formatScheduleTimeWib(due.targetHour, due.targetMinute)})`
    );

    await upsertTenantSetting(due.tenantId, 'analytics_collector_last_run_date', wib.dateStr);
    await upsertTenantSetting(due.tenantId, 'analytics_collector_last_run_at', now.toISOString());

    const result = await runner({
      tenantId: due.tenantId,
      now,
      allowedBrandsOnly: true
    });

    console.log(
      `[Analytics Collector] Selesai tenant ${due.tenantId}: ` +
      `${result.accountsProcessed} akun brand, ${result.dailyMetricRowsUpserted} baris harian, ` +
      `${result.postSnapshotsUpserted} snapshot postingan (${result.skippedUnmappedCount || 0} non-brand dilewati).`
    );

    return { tenantId: due.tenantId, result };
  } finally {
    isCollectorTickRunning = false;
  }
}
