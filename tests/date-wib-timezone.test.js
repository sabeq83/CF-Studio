import test from 'node:test';
import assert from 'node:assert/strict';
import pkg from 'pg';
import {
  parseTimestampUtc,
  formatWibDateTime,
  formatWibTime,
  getWibDateString
} from '../lib/date-wib.js';

// Memuat lib/db-pg.js agar type parser OID 1114 terpasang pada pg.types
import '../lib/db-pg.js';

test('parseTimestampUtc menafsirkan naive PostgreSQL timestamp sebagai UTC meski TZ=Asia/Jakarta', () => {
  const dt = parseTimestampUtc('2026-11-29 08:50:15.963183');
  assert.ok(dt instanceof Date);
  assert.equal(dt.toISOString(), '2026-11-29T08:50:15.963Z');

  const dtNoFrac = parseTimestampUtc('2026-11-29 09:20:45');
  assert.equal(dtNoFrac.toISOString(), '2026-11-29T09:20:45.000Z');

  const dtWithOffset = parseTimestampUtc('2026-11-29 08:50:10.127972+00');
  assert.equal(dtWithOffset.toISOString(), '2026-11-29T08:50:10.127Z');
});

test('formatWibDateTime dan formatWibTime memformat waktu ke Asia/Jakarta (GMT+7) dengan label WIB', () => {
  // 08:50:15 UTC = 15:50:15 WIB
  const formatted = formatWibDateTime('2026-11-29 08:50:15.963183');
  assert.match(formatted, /29\/11\/2026.*15[.:]50[.:]15 WIB/);

  // 09:20:45 UTC = 16:20:45 WIB
  const formattedIso = formatWibDateTime('2026-11-29T09:20:45.847Z');
  assert.match(formattedIso, /29\/11\/2026.*16[.:]20[.:]45 WIB/);

  const timeOnly = formatWibTime('2026-11-29T09:20:45.847Z');
  assert.match(timeOnly, /16[.:]20[.:]45 WIB/);

  assert.equal(formatWibDateTime(null), '-');
  assert.equal(formatWibTime(undefined), '-');
});

test('getWibDateString menggeser batas hari UTC ke WIB (18:00 UTC = hari berikutnya di WIB)', () => {
  assert.equal(getWibDateString('2026-11-29T18:00:00.000Z'), '2026-11-30');
  assert.equal(getWibDateString('2026-11-29T16:59:59.000Z'), '2026-11-29');
});

test('pg type parser OID 1114 memparse TIMESTAMP WITHOUT TIME ZONE sebagai UTC', () => {
  const parser = pkg.types.getTypeParser(1114, 'text');
  const parsed = parser('2026-11-29 08:50:15.963183');
  assert.ok(parsed instanceof Date);
  assert.equal(parsed.toISOString(), '2026-11-29T08:50:15.963Z');
});
