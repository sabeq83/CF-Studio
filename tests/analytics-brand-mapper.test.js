process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';

import test from 'node:test';
import assert from 'node:assert/strict';

const { resolveAccountBrand } = await import('../lib/analytics-brand-mapper.js');
const {
  parseTimeStrToMinutes,
  isWithinScheduleWindowWib,
  pickNextDueTenantForCollector
} = await import('../lib/metrics-scheduler.js');

const SAMPLE_TENANT_BRANDS = [
  { id: 'bp_db', brand_name: 'Dapur Botani' },
  { id: 'bp_nb', brand_name: 'NutriBake ID' },
  { id: 'bp_hf', brand_name: 'HabitFolk' },
  { id: 'bp_ss', brand_name: 'Siasat Sehat' }
];

test('resolveAccountBrand mencocokkan handle/display_name ke brand tenant dengan akurat', () => {
  assert.equal(resolveAccountBrand({ display_name: '@dapurbotani.id' }, SAMPLE_TENANT_BRANDS).brandId, 'bp_db');
  assert.equal(resolveAccountBrand({ display_name: 'Dapur Botani Official' }, SAMPLE_TENANT_BRANDS).brandId, 'bp_db');
  assert.equal(resolveAccountBrand({ display_name: '@nutribake_id' }, SAMPLE_TENANT_BRANDS).brandId, 'bp_nb');
  assert.equal(resolveAccountBrand({ display_name: 'NutriBake ID' }, SAMPLE_TENANT_BRANDS).brandId, 'bp_nb');
  assert.equal(resolveAccountBrand({ display_name: 'HabitFolk Studio' }, SAMPLE_TENANT_BRANDS).brandId, 'bp_hf');
});

test('resolveAccountBrand tidak boleh mencocokkan string kosong, nama pendek ambigu, atau akun tenant lain', () => {
  assert.equal(resolveAccountBrand({ display_name: '' }, SAMPLE_TENANT_BRANDS).brandId, null);
  assert.equal(resolveAccountBrand({ display_name: 'ID' }, SAMPLE_TENANT_BRANDS).brandId, null);
  assert.equal(resolveAccountBrand({ display_name: 'Garlibee Official' }, SAMPLE_TENANT_BRANDS).brandId, null);
  assert.equal(resolveAccountBrand({ display_name: 'Momais Story' }, SAMPLE_TENANT_BRANDS).brandId, null);
});

test('scheduler window WIB 00:30-02:00 aktif di dini hari dan tidak memicu di siang hari', () => {
  const m0029 = parseTimeStrToMinutes('00:29');
  const m0030 = parseTimeStrToMinutes('00:30');
  const m0159 = parseTimeStrToMinutes('01:59');
  const m0200 = parseTimeStrToMinutes('02:00');
  const m1400 = parseTimeStrToMinutes('14:00');

  assert.equal(isWithinScheduleWindowWib({ nowMinutesWib: m0029, targetHour: 0, targetMinute: 30, windowMinutes: 90 }), false);
  assert.equal(isWithinScheduleWindowWib({ nowMinutesWib: m0030, targetHour: 0, targetMinute: 30, windowMinutes: 90 }), true);
  assert.equal(isWithinScheduleWindowWib({ nowMinutesWib: m0159, targetHour: 0, targetMinute: 30, windowMinutes: 90 }), true);
  assert.equal(isWithinScheduleWindowWib({ nowMinutesWib: m0200, targetHour: 0, targetMinute: 30, windowMinutes: 90 }), false);
  assert.equal(isWithinScheduleWindowWib({ nowMinutesWib: m1400, targetHour: 0, targetMinute: 30, windowMinutes: 90 }), false);
});

test('pickNextDueTenantForCollector memilih maksimal 1 tenant per tick dan melewati yang paused atau sudah jalan hari ini', () => {
  const configs = [
    { tenantId: 'tnt_a', active: false, targetHour: 0, targetMinute: 30, lastRunDate: null },
    { tenantId: 'tnt_b', active: true, targetHour: 0, targetMinute: 30, lastRunDate: '2026-11-30' },
    { tenantId: 'tnt_c', active: true, targetHour: 0, targetMinute: 30, lastRunDate: '2026-11-29' },
    { tenantId: 'tnt_d', active: true, targetHour: 0, targetMinute: 30, lastRunDate: null }
  ];

  const firstPick = pickNextDueTenantForCollector(configs, '2026-11-30', parseTimeStrToMinutes('00:35'));
  assert.equal(firstPick?.tenantId, 'tnt_c');

  // Setelah tnt_c ditandai selesai, tick berikutnya memilih tnt_d (staggered)
  configs[2].lastRunDate = '2026-11-30';
  const secondPick = pickNextDueTenantForCollector(configs, '2026-11-30', parseTimeStrToMinutes('00:36'));
  assert.equal(secondPick?.tenantId, 'tnt_d');
});
