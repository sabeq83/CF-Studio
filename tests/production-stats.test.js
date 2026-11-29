import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseProductionStatsFilters,
  mapFailStageLabel,
  formatDurationSeconds,
  buildProductionStatsCsv,
  getProductionStatsReport
} from '../lib/production-stats.js';
import { tenantContext } from '../lib/tenant-context.js';
import { getPgPool } from '../lib/db-pg.js';

test('parseProductionStatsFilters menghitung batas hari WIB (+07:00) dan validasi parameter', () => {
  const f = parseProductionStatsFilters({
    range: 'custom',
    date_from: '2026-11-01',
    date_to: '2026-11-10',
    engine: 'pillar',
    brand: 'NutriBake'
  });

  assert.equal(f.dateFrom, '2026-11-01');
  assert.equal(f.dateTo, '2026-11-10');
  assert.equal(f.startUtcIso, '2026-10-31T17:00:00.000Z');
  assert.equal(f.endExclusiveUtcIso, '2026-11-10T17:00:00.000Z');
  assert.equal(f.engine, 'pillar');

  assert.throws(() => parseProductionStatsFilters({ range: 'invalid' }), /tidak valid/);
  assert.throws(() => parseProductionStatsFilters({ engine: 'unknown' }), /tidak valid/);
  assert.throws(() => parseProductionStatsFilters({ range: 'custom', date_from: '2026-11-10', date_to: '2026-11-01' }), /date_from/);
});

test('mapFailStageLabel menyamarkan nama G-Labs dan memformat label dengan bersih', () => {
  const lbl = mapFailStageLabel('Multiplier: visuals');
  assert.equal(lbl, 'Multiplier: render video (visuals)');
  assert.equal(/g-?labs/i.test(lbl), false);

  const sanitized = mapFailStageLabel('glabs_t2i_error');
  assert.equal(/g-?labs/i.test(sanitized), false);
  assert.ok(sanitized.includes('mesin render'));
});

test('formatDurationSeconds & buildProductionStatsCsv bekerja tanpa error', () => {
  assert.equal(formatDurationSeconds(0), '-');
  assert.equal(formatDurationSeconds(45), '45d');
  assert.equal(formatDurationSeconds(494), '8m 14d');

  const csv = buildProductionStatsCsv({
    filters: { dateFrom: '2026-11-16', dateTo: '2026-11-29', engine: 'all' },
    brandMatrix: [{ brand: 'NutriBake', total: 10, completed: 8, active: 1, review: 0, failed: 1, stuck: 0, successRatePct: 80, contentFlowSynced: 7, publishedOrScheduled: 5 }],
    attentionItems: [{ timeWib: '29/11/2026, 15.50 WIB', displayId: 'mul_1', brand: 'NutriBake', engineLabel: 'Multiplier', stateLabel: 'Gagal', detail: 'Multiplier: render video (visuals)', targetUrl: '/multiplier-lab/mul_1' }]
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('NutriBake,10,8,1,0,1,0,80,7,5'));
  assert.ok(csv.includes('29/11/2026, 15.50 WIB'));
});

test('getProductionStatsReport menjalankan agregasi PostgreSQL schema dev dengan aman', async (t) => {
  t.after(async () => {
    try { await getPgPool().end(); } catch (_) {}
  });

  const report = await tenantContext.run('default_tenant', () =>
    getProductionStatsReport({ range: '30d', engine: 'all', brand: 'all' })
  );

  assert.ok(report && typeof report.kpis === 'object');
  assert.equal(typeof report.kpis.total, 'number');
  assert.equal(Array.isArray(report.dailyTrend), true);
  assert.equal(report.dailyTrend.length, 30);
  assert.equal(Array.isArray(report.engineBreakdown), true);
  assert.equal(Array.isArray(report.brandMatrix), true);
  assert.equal(Array.isArray(report.bottlenecks), true);
  assert.equal(typeof report.renderHealth.completed, 'number');
  assert.equal(Array.isArray(report.attentionItems), true);
});
