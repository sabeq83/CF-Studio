/**
 * Global Carousel Layout Template #1: architectural_editorial_v1
 * Faithful Node.js port of gim_carousel_render_v2.py (4:5 ratio, 1080x1350, 5 slide types,
 * white logo emblem tile, 3-color brand ribbon, auto-fit FIT_JS overflow detector, contact sheet).
 */

import { DEFAULT_CAROUSEL_PALETTE } from '../carousel-defaults.js';

export const TEMPLATE_WIDTH = 1080;
export const TEMPLATE_HEIGHT = 1350;

export const TEMPLATE_META = {
  key: 'architectural_editorial_v1',
  name: 'Architectural Editorial v1',
  description: 'Template carousel editorial 4:5 (1080x1350) dengan pita 3 warna brand, logo dalam emblem tile putih anti-tenggelam, auto-fit overflow guard, dan 5 tipe slide terstruktur.',
  aspect_ratio: '4:5',
  width: TEMPLATE_WIDTH,
  height: TEMPLATE_HEIGHT,
  min_slides: 2,
  max_slides: 5,
  slide_types: {
    cover: {
      theme: 'dark',
      description: 'Slide sampul gelap dengan tri-rule, kicker, judul utama (<= 10 kata), sub-judul, dan kotak catatan opsional.',
      fields: { kicker: 'string?', judul: 'string (wajib)', sub: 'string?', catatan: 'string?' },
      max_words_hint: { judul: 12, sub: 22 }
    },
    compare: {
      theme: 'light',
      description: 'Slide perbandingan 2 blok asimetris (status "warn" vs "ok") di atas latar kertas terang.',
      fields: {
        kicker: 'string?',
        judul: 'string (wajib)',
        blok: 'Array<{ status: "warn"|"ok", label: string, judul: string, isi: string }> (2 blok)',
        catatan: 'string?'
      },
      max_words_hint: { judul: 12, isi_per_blok: 24 }
    },
    produk: {
      theme: 'light',
      description: 'Slide spec sheet produk dengan header gelap, chip spesifikasi mono, dan baris poin manfaat.',
      fields: {
        kicker: 'string?',
        judul: 'string?',
        kategori: 'string?',
        nama_produk: 'string (wajib)',
        spesifikasi: 'string[] (2-4 chip)',
        poin: 'Array<{ label: string, isi: string }> (2-3 baris)',
        sumber: 'string?'
      },
      max_words_hint: { nama_produk: 8, isi_per_poin: 20 }
    },
    langkah: {
      theme: 'light',
      description: 'Slide checklist langkah bernomor (01, 02, 03) di atas latar kertas terang.',
      fields: {
        kicker: 'string?',
        judul: 'string (wajib)',
        langkah: 'Array<{ judul: string, isi: string }> (2-4 langkah)',
        catatan: 'string?'
      },
      max_words_hint: { judul: 12, isi_per_langkah: 18 }
    },
    penutup: {
      theme: 'dark',
      description: 'Slide penutup gelap dengan emblem logo hero, ringkasan, blok CTA utama, kotak data konsultasi, dan entitas footer.',
      fields: {
        kicker: 'string?',
        judul: 'string (wajib)',
        ringkas: 'string?',
        cta_judul: 'string?',
        cta_sub: 'string?',
        kirim_data: 'string?'
      },
      max_words_hint: { judul: 12, ringkas: 20 }
    }
  }
};

export const FIT_JS = `
(function() {
  const c = document.querySelector('.content');
  if (!c) return;
  const els = [...document.querySelectorAll('.content *')].filter(e => getComputedStyle(e).fontSize);
  const base = els.map(e => parseFloat(getComputedStyle(e).fontSize));
  let k = 1.0, guard = 0;
  while (c.scrollHeight > c.clientHeight + 2 && k > 0.74 && guard < 50) {
    k -= 0.02;
    guard++;
    els.forEach((e, i) => { e.style.fontSize = (base[i] * k).toFixed(2) + 'px'; });
  }
  document.title = (c.scrollHeight > c.clientHeight + 2) ? 'OVERFLOW' : ('OK ' + k.toFixed(2));
})();
`;

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatInlineMarkdown(text) {
  let s = escapeHtml(text);
  s = s.replace(/==(.+?)==/g, '<mark>$1</mark>');
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return s;
}

export function normalizeThemeFromIdentity(identity = {}) {
  const cfg = identity.config_json && typeof identity.config_json === 'object' ? identity.config_json : {};
  const palette = {
    ...DEFAULT_CAROUSEL_PALETTE,
    ...(cfg.palette && typeof cfg.palette === 'object' ? cfg.palette : {})
  };
  const ribbon = Array.isArray(cfg.ribbon_colors) && cfg.ribbon_colors.length === 3
    ? cfg.ribbon_colors
    : [palette.stripe_1 || palette.dark_accent, palette.stripe_2 || palette.dark_accent_2, palette.stripe_3 || palette.dark_bg];

  return {
    brand_name: cfg.brand_name || identity.label || 'BRAND',
    tagline: cfg.tagline || '',
    entity: cfg.entity || '',
    location: cfg.location || '',
    default_cta_title: cfg.default_cta_title || 'Konsultasi Gratis via WA di Bio',
    default_cta_sub: cfg.default_cta_sub || 'Diskusikan kebutuhan Anda bersama tim kami.',
    typography: {
      display: cfg.typography?.display || '"Helvetica Neue", "Avenir Next", Arial, sans-serif',
      body: cfg.typography?.body || '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
      mono: cfg.typography?.mono || '"Menlo", "Monaco", monospace'
    },
    palette: {
      ...palette,
      stripe_1: ribbon[0],
      stripe_2: ribbon[1],
      stripe_3: ribbon[2]
    }
  };
}

function buildCss(theme) {
  const p = theme.palette;
  const t = theme.typography;
  return `
:root {
  --dark-bg: ${p.dark_bg};
  --dark-surface: ${p.dark_surface};
  --dark-border: ${p.dark_border};
  --dark-accent: ${p.dark_accent};
  --dark-accent-2: ${p.dark_accent_2};
  --dark-accent-ink: ${p.dark_accent_ink};
  --paper-bg: ${p.paper_bg};
  --card-bg: ${p.card_bg};
  --ink: ${p.ink};
  --muted: ${p.muted};
  --line: ${p.line};
  --light-accent: ${p.light_accent};
  --light-accent-2: ${p.light_accent_2};
  --light-accent-soft: ${p.light_accent_soft};
  --warn-bg: ${p.warn_bg};
  --warn-ink: ${p.warn_ink};
  --ok-bg: ${p.ok_bg};
  --ok-ink: ${p.ok_ink};
  --stripe-1: ${p.stripe_1};
  --stripe-2: ${p.stripe_2};
  --stripe-3: ${p.stripe_3};
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  width: 1080px;
  height: 1350px;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
body {
  font-family: ${t.body};
  color: var(--ink);
  background: var(--paper-bg);
}
.slide {
  position: relative;
  width: 1080px;
  height: 1350px;
  padding: 176px 88px 146px;
  display: flex;
  flex-direction: column;
  background: var(--paper-bg);
}
.slide.dark {
  background: var(--dark-bg);
  color: #FFFFFF;
}
.brand-ribbon {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 12px;
  display: flex;
}
.brand-ribbon span:nth-child(1) { flex: 1; background: var(--stripe-1); }
.brand-ribbon span:nth-child(2) { flex: 1; background: var(--stripe-2); }
.brand-ribbon span:nth-child(3) { flex: 1; background: var(--stripe-3); }
.top {
  position: absolute;
  top: 48px;
  left: 88px;
  right: 88px;
  height: 82px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 2px solid var(--line);
  padding-bottom: 16px;
}
.slide.dark .top { border-bottom-color: var(--dark-border); }
.brand-lockup { display: flex; align-items: center; gap: 18px; }
.logo-tile {
  width: 62px;
  height: 62px;
  background: #FFFFFF;
  border-radius: 14px;
  border: 2px solid var(--line);
  padding: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.slide.dark .logo-tile { border-color: #FFFFFF; }
.logo-tile img { width: 100%; height: 100%; object-fit: contain; display: block; }
.brand-meta { display: flex; flex-direction: column; gap: 2px; }
.wordmark {
  font-size: 25px;
  font-weight: 800;
  letter-spacing: 1.2px;
  color: var(--ink);
  line-height: 1.1;
}
.slide.dark .wordmark { color: #FFFFFF; }
.tagline { font-size: 19px; font-weight: 600; color: var(--muted); line-height: 1.1; }
.slide.dark .tagline { color: #CBD5E1; }
.counter {
  font-family: ${t.mono};
  font-size: 24px;
  font-weight: 700;
  color: var(--muted);
}
.slide.dark .counter { color: var(--dark-accent); }
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.content.center { justify-content: center; }
.foot {
  position: absolute;
  bottom: 50px;
  left: 88px;
  right: 88px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 2px solid var(--line);
  padding-top: 16px;
  font-size: 24px;
  font-weight: 600;
  color: var(--muted);
}
.slide.dark .foot { border-top-color: var(--dark-border); color: #CBD5E1; }
.progress { display: flex; gap: 10px; align-items: center; }
.progress span { width: 22px; height: 6px; background: var(--line); }
.slide.dark .progress span { background: var(--dark-border); }
.progress span.on { width: 56px; background: var(--light-accent-2); }
.slide.dark .progress span.on { background: var(--dark-accent); }
.swipe { font-weight: 700; color: var(--ink); }
.slide.dark .swipe { color: var(--dark-accent); }

.kicker {
  font-size: 25px;
  font-weight: 800;
  letter-spacing: 1.6px;
  text-transform: uppercase;
  color: var(--light-accent);
  margin: 0 0 22px;
}
.slide.dark .kicker { color: var(--dark-accent); }
h1 {
  font-family: ${t.display};
  font-size: 80px;
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -1.5px;
  margin: 0 0 34px;
}
h2 {
  font-family: ${t.display};
  font-size: 60px;
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -0.9px;
  margin: 0 0 30px;
}
p { font-size: 37px; line-height: 1.44; font-weight: 500; margin: 0 0 22px; }
.lead { font-size: 39px; line-height: 1.42; font-weight: 500; color: #E6EFFA; margin: 0; }
.tri-rule { display: flex; gap: 10px; margin-bottom: 34px; }
.tri-rule span:nth-child(1) { width: 72px; height: 10px; background: var(--dark-accent); }
.tri-rule span:nth-child(2) { width: 32px; height: 10px; background: var(--dark-accent-2); }
.cover-box {
  margin-top: 42px;
  padding: 28px 34px;
  background: var(--dark-surface);
  border: 2px solid var(--dark-border);
  border-radius: 12px;
  font-size: 31px;
  line-height: 1.4;
  font-weight: 600;
  color: #FFFFFF;
}
mark { background: var(--light-accent-soft); color: var(--ink); padding: 2px 8px; font-weight: 700; }
.slide.dark mark { background: none; color: var(--dark-accent); padding: 0; }

.compare-stack { display: flex; flex-direction: column; gap: 24px; }
.cmp-card { background: var(--card-bg); border: 2px solid var(--line); border-radius: 14px; padding: 32px 36px; }
.cmp-card.primary { border: 3px solid var(--ink); }
.cmp-tag {
  display: inline-block;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 1.3px;
  text-transform: uppercase;
  padding: 8px 16px;
  border-radius: 6px;
  margin-bottom: 16px;
}
.cmp-tag.warn { background: var(--warn-bg); color: var(--warn-ink); }
.cmp-tag.ok { background: var(--ok-bg); color: var(--ok-ink); }
.cmp-title { font-size: 39px; font-weight: 800; line-height: 1.22; margin: 0 0 12px; color: var(--ink); }
.cmp-body { font-size: 33px; line-height: 1.42; font-weight: 500; margin: 0; color: var(--muted); }
.footnote { margin-top: 24px; font-size: 29px; line-height: 1.4; font-weight: 600; color: var(--light-accent-2); }

.spec-sheet { background: var(--card-bg); border: 3px solid var(--ink); border-radius: 16px; overflow: hidden; }
.spec-head { background: var(--dark-bg); color: #FFFFFF; padding: 32px 38px; }
.spec-cat { font-size: 21px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: var(--dark-accent); margin-bottom: 10px; }
.spec-name { font-size: 48px; font-weight: 800; line-height: 1.14; margin: 0; }
.spec-strip { display: flex; flex-wrap: wrap; gap: 12px; padding: 22px 38px; background: var(--paper-bg); border-bottom: 2px solid var(--line); }
.spec-chip {
  font-family: ${t.mono};
  font-size: 23px;
  font-weight: 700;
  color: var(--ink);
  background: #FFFFFF;
  border: 2px solid var(--line);
  border-radius: 6px;
  padding: 10px 16px;
}
.spec-body { padding: 32px 38px; }
.spec-row + .spec-row { margin-top: 20px; padding-top: 20px; border-top: 2px solid var(--line); }
.spec-lbl { font-size: 21px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase; color: var(--light-accent); margin-bottom: 8px; }
.spec-val { font-size: 33px; line-height: 1.4; font-weight: 500; color: var(--ink); margin: 0; }
.source-line { margin-top: 20px; font-family: ${t.mono}; font-size: 21px; color: var(--muted); }

.steps { display: flex; flex-direction: column; gap: 20px; }
.step { display: flex; gap: 24px; align-items: flex-start; background: var(--card-bg); border: 2px solid var(--line); border-radius: 14px; padding: 24px 30px; }
.step-num {
  flex: none;
  width: 62px;
  height: 62px;
  border-radius: 10px;
  background: var(--dark-bg);
  color: var(--dark-accent);
  font-family: ${t.mono};
  font-size: 30px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}
.step-text h3 { font-size: 35px; font-weight: 800; line-height: 1.24; margin: 0 0 8px; color: var(--ink); }
.step-text p { font-size: 30px; line-height: 1.38; font-weight: 500; color: var(--muted); margin: 0; }

.closing-top { display: flex; align-items: center; gap: 24px; margin-bottom: 28px; }
.logo-hero {
  width: 104px;
  height: 104px;
  background: #FFFFFF;
  border-radius: 22px;
  padding: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.logo-hero img { width: 100%; height: 100%; object-fit: contain; display: block; }
.cta-box { margin-top: 28px; background: var(--dark-accent); color: var(--dark-accent-ink); border-radius: 12px; padding: 30px 36px; }
.cta-title { font-size: 39px; font-weight: 800; line-height: 1.2; margin: 0 0 10px; }
.cta-sub { font-size: 29px; font-weight: 600; line-height: 1.35; margin: 0; }
.send-info { margin-top: 24px; padding: 24px 32px; background: var(--dark-surface); border: 2px solid var(--dark-border); border-radius: 12px; }
.send-info-lbl { font-size: 21px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: var(--dark-accent); margin-bottom: 10px; }
.send-info-val { font-size: 30px; line-height: 1.42; font-weight: 500; color: #FFFFFF; margin: 0; }
.entity-bar { margin-top: 24px; font-size: 25px; font-weight: 600; color: #CBD5E1; }
`;
}

function renderSlideBody(slide, theme, logoUri) {
  const stype = String(slide?.type || '').trim().toLowerCase();

  if (stype === 'cover') {
    const parts = ['<div class="tri-rule"><span></span><span></span></div>'];
    if (slide.kicker) parts.push(`<div class="kicker">${formatInlineMarkdown(slide.kicker)}</div>`);
    parts.push(`<h1>${formatInlineMarkdown(slide.judul || '')}</h1>`);
    if (slide.sub) parts.push(`<p class="lead">${formatInlineMarkdown(slide.sub)}</p>`);
    if (slide.catatan) parts.push(`<div class="cover-box">${formatInlineMarkdown(slide.catatan)}</div>`);
    return { isDark: true, alignClass: 'center', bodyHtml: parts.join('') };
  }

  if (stype === 'compare') {
    const parts = [];
    if (slide.kicker) parts.push(`<div class="kicker">${formatInlineMarkdown(slide.kicker)}</div>`);
    parts.push(`<h2>${formatInlineMarkdown(slide.judul || '')}</h2>`);
    parts.push('<div class="compare-stack">');
    for (const item of Array.isArray(slide.blok) ? slide.blok : []) {
      const isOk = item?.status === 'ok';
      const cardCls = isOk ? 'cmp-card primary' : 'cmp-card';
      const tagCls = isOk ? 'cmp-tag ok' : 'cmp-tag warn';
      parts.push(
        `<div class="${cardCls}"><div class="${tagCls}">${formatInlineMarkdown(item?.label || '')}</div>` +
        `<div class="cmp-title">${formatInlineMarkdown(item?.judul || '')}</div>` +
        `<p class="cmp-body">${formatInlineMarkdown(item?.isi || '')}</p></div>`
      );
    }
    parts.push('</div>');
    if (slide.catatan) parts.push(`<div class="footnote">${formatInlineMarkdown(slide.catatan)}</div>`);
    return { isDark: false, alignClass: '', bodyHtml: parts.join('') };
  }

  if (stype === 'produk') {
    const parts = [];
    if (slide.kicker) parts.push(`<div class="kicker">${formatInlineMarkdown(slide.kicker)}</div>`);
    if (slide.judul) parts.push(`<h2>${formatInlineMarkdown(slide.judul)}</h2>`);
    const specs = (Array.isArray(slide.spesifikasi) ? slide.spesifikasi : [])
      .map(sp => `<span class="spec-chip">${formatInlineMarkdown(sp)}</span>`)
      .join('');
    const rows = (Array.isArray(slide.poin) ? slide.poin : [])
      .map(r => `<div class="spec-row"><div class="spec-lbl">${formatInlineMarkdown(r?.label || '')}</div><p class="spec-val">${formatInlineMarkdown(r?.isi || '')}</p></div>`)
      .join('');
    parts.push(
      `<div class="spec-sheet">` +
      `<div class="spec-head"><div class="spec-cat">${formatInlineMarkdown(slide.kategori || 'SOLUSI KATALOG')}</div><div class="spec-name">${formatInlineMarkdown(slide.nama_produk || '')}</div></div>` +
      `<div class="spec-strip">${specs}</div>` +
      `<div class="spec-body">${rows}</div>` +
      `</div>`
    );
    if (slide.sumber) parts.push(`<div class="source-line">${formatInlineMarkdown(slide.sumber)}</div>`);
    return { isDark: false, alignClass: '', bodyHtml: parts.join('') };
  }

  if (stype === 'langkah') {
    const parts = [];
    if (slide.kicker) parts.push(`<div class="kicker">${formatInlineMarkdown(slide.kicker)}</div>`);
    parts.push(`<h2>${formatInlineMarkdown(slide.judul || '')}</h2>`);
    parts.push('<div class="steps">');
    const items = Array.isArray(slide.langkah) ? slide.langkah : [];
    items.forEach((st, i) => {
      const n = String(i + 1).padStart(2, '0');
      parts.push(
        `<div class="step"><div class="step-num">${n}</div><div class="step-text">` +
        `<h3>${formatInlineMarkdown(st?.judul || '')}</h3>` +
        `<p>${formatInlineMarkdown(st?.isi || '')}</p>` +
        `</div></div>`
      );
    });
    parts.push('</div>');
    if (slide.catatan) parts.push(`<div class="footnote">${formatInlineMarkdown(slide.catatan)}</div>`);
    return { isDark: false, alignClass: '', bodyHtml: parts.join('') };
  }

  if (stype === 'penutup') {
    const entityFooter = [theme.entity, theme.location].filter(Boolean).join(' · ');
    const parts = [
      `<div class="closing-top">` +
      `<div class="logo-hero"><img src="${logoUri}" width="80" height="80" alt="Logo ${escapeHtml(theme.brand_name)}"></div>` +
      `<div><div class="kicker" style="margin-bottom:8px">${formatInlineMarkdown(slide.kicker || 'KONSULTASI')}</div>` +
      `<div class="tagline" style="font-size:26px;color:#FFFFFF;font-weight:700">${escapeHtml(theme.tagline)}</div></div>` +
      `</div>`
    ];
    parts.push(`<h2>${formatInlineMarkdown(slide.judul || '')}</h2>`);
    if (slide.ringkas) parts.push(`<p class="lead">${formatInlineMarkdown(slide.ringkas)}</p>`);
    parts.push(
      `<div class="cta-box"><div class="cta-title">${formatInlineMarkdown(slide.cta_judul || theme.default_cta_title)}</div>` +
      `<p class="cta-sub">${formatInlineMarkdown(slide.cta_sub || theme.default_cta_sub)}</p></div>`
    );
    if (slide.kirim_data) {
      parts.push(
        `<div class="send-info"><div class="send-info-lbl">Siapkan Data Ini Saat Chat</div>` +
        `<p class="send-info-val">${formatInlineMarkdown(slide.kirim_data)}</p></div>`
      );
    }
    if (entityFooter) {
      parts.push(`<div class="entity-bar">${formatInlineMarkdown(entityFooter)}</div>`);
    }
    return { isDark: true, alignClass: 'center', bodyHtml: parts.join('') };
  }

  const err = new Error(`Tipe slide tidak dikenal untuk architectural_editorial_v1: "${stype}". Gunakan salah satu dari: cover, compare, produk, langkah, penutup.`);
  err.code = 'CAROUSEL_INVALID_SLIDE_TYPE';
  err.status = 400;
  throw err;
}

export function buildSlideHtml(slide, idx, total, identity, logoUri) {
  const theme = normalizeThemeFromIdentity(identity);
  const { isDark, alignClass, bodyHtml } = renderSlideBody(slide, theme, logoUri);
  const slideCls = isDark ? 'slide dark' : 'slide';
  const dots = Array.from({ length: total }, (_, i) => (i + 1 === idx ? '<span class="on"></span>' : '<span></span>')).join('');
  const footRight = idx === total ? 'Simpan &amp; Bagikan' : 'Geser &rarr;';
  const counterStr = `${String(idx).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  const css = buildCss(theme);

  return (
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Slide</title>` +
    `<style>${css}</style></head><body>` +
    `<div class="${slideCls}">` +
    `<div class="brand-ribbon"><span></span><span></span><span></span></div>` +
    `<div class="top">` +
    `<div class="brand-lockup">` +
    `<div class="logo-tile"><img src="${logoUri}" width="50" height="50" alt="Logo ${escapeHtml(theme.brand_name)}"></div>` +
    `<div class="brand-meta"><span class="wordmark">${escapeHtml(theme.brand_name)}</span><span class="tagline">${escapeHtml(theme.tagline)}</span></div>` +
    `</div>` +
    `<div class="counter">${counterStr}</div>` +
    `</div>` +
    `<div class="content ${alignClass}">${bodyHtml}</div>` +
    `<div class="foot">` +
    `<div class="progress">${dots}</div>` +
    `<div class="swipe">${footRight}</div>` +
    `</div>` +
    `</div>` +
    `<script>${FIT_JS}</script></body></html>`
  );
}

export function buildContactSheetSpec(slidePngBuffers, { label = 'carousel', brandName = 'BRAND' } = {}) {
  const cols = slidePngBuffers.length;
  const thumbW = 340;
  const thumbH = Math.round((thumbW * TEMPLATE_HEIGHT) / TEMPLATE_WIDTH);
  const pad = 24;
  const width = cols * thumbW + (cols + 1) * pad;
  const height = thumbH + 116;

  const cards = slidePngBuffers.map((buf, idx) => {
    const b64 = Buffer.isBuffer(buf) ? buf.toString('base64') : String(buf || '');
    const n = String(idx + 1).padStart(2, '0');
    return `<div class="cell"><img src="data:image/png;base64,${b64}" width="${thumbW}" height="${thumbH}" alt="Slide ${idx + 1}"><div class="cap">Slide ${n}</div></div>`;
  }).join('');

  const html =
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Kontak</title><style>` +
    `body{margin:0;background:#0B1220;color:#F8FAFC;font-family:"Avenir Next","Helvetica Neue",Arial,sans-serif;padding:${pad}px}` +
    `.hdr{font-size:20px;font-weight:700;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center}` +
    `.row{display:flex;gap:${pad}px}` +
    `.cell img{display:block;border-radius:8px;border:2px solid #334155}` +
    `.cap{text-align:center;font-size:16px;font-weight:700;margin-top:8px;color:#CBD5E1}` +
    `</style></head><body>` +
    `<div class="hdr"><span>${escapeHtml(label)}</span><span>${escapeHtml(brandName)} · ${cols} slide (4:5)</span></div>` +
    `<div class="row">${cards}</div></body></html>`;

  return { html, width, height };
}

export default {
  meta: TEMPLATE_META,
  width: TEMPLATE_WIDTH,
  height: TEMPLATE_HEIGHT,
  buildSlideHtml,
  buildContactSheetSpec,
  normalizeThemeFromIdentity
};
