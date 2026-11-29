export const WIB_TIME_ZONE = 'Asia/Jakarta';

/**
 * Parse database or API timestamps safely, treating timezone-naive strings
 * (such as PostgreSQL TIMESTAMP WITHOUT TIME ZONE under Etc/UTC) as UTC.
 * @param {Date|string|number|null|undefined} value
 * @returns {Date|null}
 */
export function parseTimestampUtc(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'number') {
    const dt = new Date(value);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const raw = String(value).trim();
  if (!raw || raw === 'infinity' || raw === '-infinity') return null;

  // Date-only YYYY-MM-DD -> start of UTC day
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const dt = new Date(`${raw}T00:00:00.000Z`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Naive timestamp without Z or numeric offset: YYYY-MM-DD[ T]HH:MM(:SS(.ffffff))
  const naiveMatch = raw.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d+))?$/);
  if (naiveMatch) {
    const [, datePart, timePart, fracPart] = naiveMatch;
    const normalizedTime = timePart.length === 5 ? `${timePart}:00` : timePart;
    const msPart = fracPart ? `.${fracPart.slice(0, 3).padEnd(3, '0')}` : '';
    const dt = new Date(`${datePart}T${normalizedTime}${msPart}Z`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Timestamp with space separator and PG offset (e.g. '2026-11-29 08:50:10.127972+00')
  let normalized = raw.replace(' ', 'T');
  normalized = normalized.replace(/([+-]\d{2})$/, '$1:00');
  const dt = new Date(normalized);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Format timestamp into Indonesia Western Time (WIB / Asia/Jakarta).
 * @param {Date|string|number|null|undefined} value
 * @param {{ includeSeconds?: boolean, includeSuffix?: boolean, fallback?: string }} [options]
 * @returns {string}
 */
export function formatWibDateTime(value, options = {}) {
  const { includeSeconds = true, includeSuffix = true, fallback = '-' } = options;
  const dt = parseTimestampUtc(value);
  if (!dt) return fallback;

  const fmtOptions = {
    timeZone: WIB_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  };
  if (includeSeconds) {
    fmtOptions.second = '2-digit';
  }

  const formatted = new Intl.DateTimeFormat('id-ID', fmtOptions).format(dt);
  return includeSuffix ? `${formatted} WIB` : formatted;
}

/**
 * Format only the clock time in WIB (Asia/Jakarta).
 * @param {Date|string|number|null|undefined} value
 * @param {{ includeSeconds?: boolean, includeSuffix?: boolean, fallback?: string }} [options]
 * @returns {string}
 */
export function formatWibTime(value, options = {}) {
  const { includeSeconds = true, includeSuffix = true, fallback = '-' } = options;
  const dt = parseTimestampUtc(value);
  if (!dt) return fallback;

  const fmtOptions = {
    timeZone: WIB_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  };
  if (includeSeconds) {
    fmtOptions.second = '2-digit';
  }

  const formatted = new Intl.DateTimeFormat('id-ID', fmtOptions).format(dt);
  return includeSuffix ? `${formatted} WIB` : formatted;
}

/**
 * Return calendar date string 'YYYY-MM-DD' in WIB (Asia/Jakarta).
 * @param {Date|string|number|null|undefined} [value]
 * @returns {string}
 */
export function getWibDateString(value = new Date()) {
  const dt = parseTimestampUtc(value) || new Date();
  return new Intl.DateTimeFormat('sv-SE', { timeZone: WIB_TIME_ZONE }).format(dt);
}
