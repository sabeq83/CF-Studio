/**
 * Carousel Guardrails Module:
 * 1. WCAG AA Contrast Validator (>= 4.5:1 for normal text pairs).
 * 2. Claim Guard & Anti-Slop Guard (rejects em-dash and brand forbidden phrases).
 */

export function hexToRgb(hex) {
  const clean = String(hex || '').replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16)
    };
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

export function relativeLuminance(rgb) {
  const linearize = (channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(rgb.r) + 0.7152 * linearize(rgb.g) + 0.0722 * linearize(rgb.b);
}

/**
 * Computes exact unrounded WCAG 2.x contrast ratio between two hex colors.
 * Returns 0 if either color is invalid.
 */
export function computeContrastRatio(fgHex, bgHex) {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  if (!fg || !bg) return 0;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Validates critical text/background color pairs in a Carousel Identity palette against WCAG AA (>= 4.5:1).
 */
export function validatePaletteWcagAA(palette = {}, { minRatio = 4.5 } = {}) {
  const p = palette && typeof palette === 'object' ? palette : {};
  const pairs = [
    { key: 'white_on_dark_bg', label: 'Teks putih di atas Dark BG', fg: '#FFFFFF', bg: p.dark_bg },
    { key: 'white_on_dark_surface', label: 'Teks putih di atas Dark Surface', fg: '#FFFFFF', bg: p.dark_surface },
    { key: 'cta_ink_on_dark_accent', label: 'Teks CTA di atas Dark Accent', fg: p.dark_accent_ink, bg: p.dark_accent },
    { key: 'ink_on_paper_bg', label: 'Teks Ink di atas Paper BG', fg: p.ink, bg: p.paper_bg },
    { key: 'muted_on_card_bg', label: 'Teks Muted di atas Card BG', fg: p.muted, bg: p.card_bg || '#FFFFFF' },
    { key: 'light_accent_on_paper_bg', label: 'Kicker Light Accent di atas Paper BG', fg: p.light_accent, bg: p.paper_bg }
  ];

  const checks = pairs.map((pair) => {
    const rawRatio = computeContrastRatio(pair.fg, pair.bg);
    const passed = rawRatio >= minRatio;
    return {
      ...pair,
      ratio: Number(rawRatio.toFixed(2)),
      rawRatio,
      passed
    };
  });

  const failures = checks.filter((c) => !c.passed);
  return {
    passed: failures.length === 0,
    minRatio,
    checks,
    failures
  };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compilePhraseMatcher(phrase) {
  const raw = String(phrase || '').trim();
  if (!raw) return null;
  // Allow flexible whitespace around spaces and percentage signs
  const tokens = raw.split(/\s+/).map((tok) => escapeRegex(tok).replace(/%/g, '\\s*%'));
  const pattern = tokens.join('\\s+');
  const startsWord = /^[A-Za-z0-9]/.test(raw);
  const endsWord = /[A-Za-z0-9]$/.test(raw);
  const fullPattern = `${startsWord ? '\\b' : ''}${pattern}${endsWord ? '\\b' : ''}`;
  return {
    phrase: raw,
    regex: new RegExp(fullPattern, 'i')
  };
}

/**
 * Recursively audits title, slides, and captions for:
 * 1. Em-dash character (—) — always forbidden.
 * 2. All brand-specific forbidden phrases from carousel_identities.config_json.
 */
export function validateCarouselClaims(payload, forbiddenPhrases = []) {
  const issues = [];
  const compiled = (Array.isArray(forbiddenPhrases) ? forbiddenPhrases : [])
    .map(compilePhraseMatcher)
    .filter(Boolean);

  function walk(value, path) {
    if (typeof value === 'string') {
      if (value.includes('—')) {
        issues.push({
          path,
          rule: 'NO_EM_DASH',
          reason: 'karakter em-dash (—) dilarang; ganti koma, titik, atau titik dua',
          excerpt: value.slice(0, 100)
        });
      }
      for (const matcher of compiled) {
        if (matcher.regex.test(value)) {
          issues.push({
            path,
            rule: 'FORBIDDEN_PHRASE',
            phrase: matcher.phrase,
            reason: `frasa terlarang "${matcher.phrase}" terdeteksi`,
            excerpt: value.slice(0, 100)
          });
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, idx) => walk(item, `${path}[${idx}]`));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        walk(v, `${path}.${k}`);
      }
    }
  }

  walk(payload, 'carousel');
  return {
    passed: issues.length === 0,
    issues
  };
}
