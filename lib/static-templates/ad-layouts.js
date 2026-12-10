/**
 * 5 Global Static Ad & Single Post Layouts
 * Supports 4:5 (1080x1350), 1:1 (1080x1080), and 9:16 (1080x1920)
 */

import {
  STATIC_FIT_JS,
  buildStaticCssBase,
  escapeHtml,
  formatInlineMarkdown,
  normalizeStaticAspectRatio,
  normalizeThemeFromIdentity,
  renderVisualSlotHtml,
  resolveSafeZoneInsets
} from './shared.js';

function renderBrandHeader({ theme, logoDataUri, badgeText, dark }) {
  const { palette, tagline } = theme;
  const brandName = theme.brand_name || theme.brandName || 'BRAND';
  const textColor = dark ? '#FFFFFF' : palette.ink;
  const badgeBg = dark ? palette.dark_accent : palette.dark_bg;
  const badgeColor = dark ? palette.dark_accent_ink : '#FFFFFF';
  return `
  <div class="brand-header">
    <div class="brand-left">
      <div class="logo-tile"><img src="${logoDataUri}" alt="${escapeHtml(brandName)}" /></div>
      <div>
        <div class="brand-name" style="color:${escapeHtml(textColor)}">${escapeHtml(brandName)}</div>
        ${tagline ? `<div class="brand-tagline" style="color:${escapeHtml(textColor)}">${escapeHtml(tagline)}</div>` : ''}
      </div>
    </div>
    ${badgeText ? `<div class="badge-pill" style="background:${escapeHtml(badgeBg)};color:${escapeHtml(badgeColor)}">${escapeHtml(badgeText)}</div>` : ''}
  </div>`;
}

function renderCtaBar({ ctaText, ctaArrow = '->', theme, dark = true }) {
  const { palette } = theme;
  const bg = dark ? palette.dark_accent : palette.dark_bg;
  const fg = dark ? palette.dark_accent_ink : '#FFFFFF';
  const fallbackCta = theme.default_cta_title || theme.defaultCtaTitle || 'Pelajari Selengkapnya';
  return `
  <div class="cta-bar" style="background:${escapeHtml(bg)};color:${escapeHtml(fg)}">
    <span>${escapeHtml(ctaText || fallbackCta)}</span>
    <span style="font-size:20px;opacity:0.9">${escapeHtml(ctaArrow)}</span>
  </div>`;
}

export function buildStaticLayoutHtml(layoutKey, payload = {}, { identity, logoDataUri, assetDataUri = null, aspectRatio = '4:5' }) {
  const dims = normalizeStaticAspectRatio(aspectRatio);
  const theme = normalizeThemeFromIdentity(identity);
  const { palette } = theme;
  const safeZone = resolveSafeZoneInsets(dims.key, identity?.config_json?.safe_zone_profile);
  const baseCss = buildStaticCssBase({ width: dims.width, height: dims.height, theme, safeZone });

  const kicker = payload.kicker || payload.eyebrow || '';
  const headline = payload.headline || payload.judul || 'Judul Utama Iklan';
  const subheadline = payload.subheadline || payload.subjudul || payload.subtitle || '';
  const ctaText = payload.cta_cue || payload.cta_text || theme.defaultCtaTitle || 'Lihat Detail Lengkap';
  const bullets = Array.isArray(payload.bullets) ? payload.bullets.slice(0, 4) : [];

  const isSquare = dims.key === '1:1';
  const isStory = dims.key === '9:16';

  if (layoutKey === 'ad_hook_mockup_hp_v1') {
    const phoneHeight = isSquare ? 430 : (isStory ? 840 : 590);
    return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8" /><title>STATIC</title>
<style>${baseCss}
  .canvas { background: ${escapeHtml(palette.dark_bg)}; color: #FFFFFF; }
  .hero-title { font-size: ${isSquare ? 44 : (isStory ? 60 : 52)}px; font-weight: 800; line-height: 1.1; letter-spacing: -0.02em; margin-bottom: 14px; }
  .hero-sub { font-size: ${isSquare ? 20 : 23}px; line-height: 1.4; color: ${escapeHtml(palette.dark_muted || '#CBD5E1')}; margin-bottom: 22px; }
  .phone-frame {
    margin: 0 auto 20px auto;
    width: ${isSquare ? 360 : (isStory ? 520 : 420)}px;
    height: ${phoneHeight}px;
    border-radius: 34px;
    border: 8px solid #1E293B;
    background: #0F172A;
    padding: 12px;
    box-shadow: 0 24px 50px rgba(0,0,0,0.45);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .phone-notch { width: 96px; height: 10px; border-radius: 999px; background: #334155; margin: 4px auto 10px auto; flex-shrink: 0; }
  .phone-screen { flex: 1; border-radius: 22px; background: #FFFFFF; overflow: hidden; display: flex; align-items: center; justify-content: center; color: #0F172A; }
  .bullet-row { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
  .bullet-chip { background: ${escapeHtml(palette.dark_surface)}; border: 1px solid ${escapeHtml(palette.dark_accent)}; border-radius: 10px; padding: 8px 14px; font-size: 16px; font-weight: 600; color: #FFFFFF; }
</style></head><body>
<div id="canvas-root" class="canvas">
  <div class="ribbon"><span></span><span></span><span></span></div>
  ${renderBrandHeader({ theme, logoDataUri, badgeText: kicker || 'PREVIEW PRODUK', dark: true })}
  <div class="fit-wrap" data-static-fit="1">
    <h1 class="hero-title">${formatInlineMarkdown(headline)}</h1>
    ${subheadline ? `<p class="hero-sub">${formatInlineMarkdown(subheadline)}</p>` : ''}
    <div class="phone-frame">
      <div class="phone-notch"></div>
      <div class="phone-screen">
        ${assetDataUri
          ? `<img src="${assetDataUri}" alt="Mockup Preview" style="width:100%;height:100%;object-fit:contain;" />`
          : `<div style="padding:24px;text-align:center;"><div style="font-weight:800;font-size:20px;color:${escapeHtml(palette.ink)}">${escapeHtml(payload.mockup_label || 'Mockup Layar Produk')}</div><div style="font-size:14px;color:#475569;margin-top:8px;">Tampilan interaktif &amp; siap pakai</div></div>`}
      </div>
    </div>
    ${bullets.length ? `<div class="bullet-row">${bullets.map(b => `<div class="bullet-chip">${formatInlineMarkdown(String(b))}</div>`).join('')}</div>` : ''}
  </div>
  ${renderCtaBar({ ctaText, theme, dark: true })}
</div>${STATIC_FIT_JS}</body></html>`;
  }

  if (layoutKey === 'ad_before_after_split_v1') {
    const beforeTitle = payload.before_title || 'Cara Lama / Sebelumnya';
    const afterTitle = payload.after_title || 'Dengan Solusi Kami';
    const beforePoints = Array.isArray(payload.before_points) ? payload.before_points.slice(0, 4) : (bullets.slice(0, 2));
    const afterPoints = Array.isArray(payload.after_points) ? payload.after_points.slice(0, 4) : (bullets.slice(2, 4));
    const stackVertical = isStory;
    return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8" /><title>STATIC</title>
<style>${baseCss}
  .canvas { background: ${escapeHtml(palette.paper_bg)}; color: ${escapeHtml(palette.ink)}; }
  .hero-title { font-size: ${isSquare ? 42 : 50}px; font-weight: 800; line-height: 1.12; letter-spacing: -0.02em; margin-bottom: 12px; color: ${escapeHtml(palette.ink)}; }
  .hero-sub { font-size: 21px; line-height: 1.4; color: ${escapeHtml(palette.muted)}; margin-bottom: 24px; }
  .split-grid {
    display: grid;
    grid-template-columns: ${stackVertical ? '1fr' : '1fr 1fr'};
    gap: 20px;
    flex: 1;
    margin-bottom: 22px;
  }
  .split-card { border-radius: 20px; padding: 26px; display: flex; flex-direction: column; gap: 14px; }
  .card-before { background: ${escapeHtml(palette.card_bg || '#FFFFFF')}; border: 2px solid ${escapeHtml(palette.line || palette.rule_light || '#CBD5E1')}; }
  .card-after { background: ${escapeHtml(palette.dark_bg)}; color: #FFFFFF; border: 2px solid ${escapeHtml(palette.dark_accent)}; }
  .card-label { font-size: 14px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
  .card-head { font-size: 26px; font-weight: 800; line-height: 1.2; }
  .point-list { list-style: none; display: flex; flex-direction: column; gap: 12px; margin-top: 6px; }
  .point-item { font-size: ${isSquare ? 18 : 20}px; line-height: 1.4; padding-left: 18px; border-left: 4px solid currentColor; }
</style></head><body>
<div id="canvas-root" class="canvas">
  <div class="ribbon"><span></span><span></span><span></span></div>
  ${renderBrandHeader({ theme, logoDataUri, badgeText: kicker || 'PERBANDINGAN NYATA', dark: false })}
  <div class="fit-wrap" data-static-fit="1">
    <h1 class="hero-title">${formatInlineMarkdown(headline)}</h1>
    ${subheadline ? `<p class="hero-sub">${formatInlineMarkdown(subheadline)}</p>` : ''}
    <div class="split-grid">
      <div class="split-card card-before">
        <div class="card-label" style="color:${escapeHtml(palette.muted)}">SEBELUM</div>
        <div class="card-head" style="color:${escapeHtml(palette.ink)}">${escapeHtml(beforeTitle)}</div>
        <ul class="point-list">
          ${(beforePoints.length ? beforePoints : ['Proses manual memakan waktu', 'Hasil tidak konsisten']).map(pt => `<li class="point-item" style="border-color:${escapeHtml(palette.line || palette.rule_light || '#CBD5E1')};color:${escapeHtml(palette.ink)}">${formatInlineMarkdown(String(pt))}</li>`).join('')}
        </ul>
      </div>
      <div class="split-card card-after">
        <div class="card-label" style="color:${escapeHtml(palette.dark_accent)}">SESUDAH</div>
        <div class="card-head">${escapeHtml(afterTitle)}</div>
        <ul class="point-list">
          ${(afterPoints.length ? afterPoints : ['Alur kerja terstruktur', 'Output rapi siap pakai']).map(pt => `<li class="point-item" style="border-color:${escapeHtml(palette.dark_accent)};color:#FFFFFF">${formatInlineMarkdown(String(pt))}</li>`).join('')}
        </ul>
      </div>
    </div>
  </div>
  ${renderCtaBar({ ctaText, theme, dark: false })}
</div>${STATIC_FIT_JS}</body></html>`;
  }

  if (layoutKey === 'ad_hidden_cost_card_v1') {
    const items = Array.isArray(payload.items) && payload.items.length
      ? payload.items.slice(0, 4)
      : (bullets.length ? bullets : ['Waktu terbuang melakukan revisi berulang', 'Peluang konversi hilang karena pesan tidak fokus', 'Biaya operasional membengkak tanpa standar jelas']);
    const takeaway = payload.takeaway || payload.closing_note || 'Perbaiki sistemnya sebelum membuang lebih banyak sumber daya.';
    return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8" /><title>STATIC</title>
<style>${baseCss}
  .canvas { background: ${escapeHtml(palette.paper_bg)}; color: ${escapeHtml(palette.ink)}; }
  .hero-title { font-size: ${isSquare ? 44 : (isStory ? 58 : 50)}px; font-weight: 800; line-height: 1.12; letter-spacing: -0.02em; margin-bottom: 12px; }
  .hero-sub { font-size: 21px; line-height: 1.4; color: ${escapeHtml(palette.muted)}; margin-bottom: 24px; }
  .cost-card { background: ${escapeHtml(palette.card_bg || '#FFFFFF')}; border: 2px solid ${escapeHtml(palette.line || palette.rule_light || '#CBD5E1')}; border-radius: 22px; padding: 28px; display: flex; flex-direction: column; gap: 16px; margin-bottom: 20px; box-shadow: 0 12px 30px rgba(0,0,0,0.06); }
  .cost-row { display: flex; align-items: flex-start; gap: 16px; padding-bottom: 14px; border-bottom: 1px solid ${escapeHtml(palette.line || palette.rule_light || '#CBD5E1')}; }
  .cost-row:last-child { border-bottom: none; padding-bottom: 0; }
  .cost-num { width: 38px; height: 38px; border-radius: 10px; background: ${escapeHtml(palette.dark_bg)}; color: #FFFFFF; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .cost-text { font-size: ${isSquare ? 20 : 22}px; line-height: 1.4; font-weight: 600; color: ${escapeHtml(palette.ink)}; }
  .takeaway { background: ${escapeHtml(palette.dark_surface)}; color: #FFFFFF; padding: 18px 22px; border-radius: 16px; font-size: 19px; font-weight: 700; line-height: 1.4; border-left: 6px solid ${escapeHtml(palette.dark_accent)}; margin-bottom: 20px; }
</style></head><body>
<div id="canvas-root" class="canvas">
  <div class="ribbon"><span></span><span></span><span></span></div>
  ${renderBrandHeader({ theme, logoDataUri, badgeText: kicker || 'RISIKO TERSEMBUNYI', dark: false })}
  <div class="fit-wrap" data-static-fit="1">
    <h1 class="hero-title">${formatInlineMarkdown(headline)}</h1>
    ${subheadline ? `<p class="hero-sub">${formatInlineMarkdown(subheadline)}</p>` : ''}
    <div class="cost-card">
      ${items.map((it, idx) => {
        const text = typeof it === 'object' ? (it.label || it.title || it.text || JSON.stringify(it)) : String(it);
        return `<div class="cost-row"><div class="cost-num">0${idx + 1}</div><div class="cost-text">${formatInlineMarkdown(text)}</div></div>`;
      }).join('')}
    </div>
    <div class="takeaway">${formatInlineMarkdown(takeaway)}</div>
  </div>
  ${renderCtaBar({ ctaText, theme, dark: false })}
</div>${STATIC_FIT_JS}</body></html>`;
  }

  if (layoutKey === 'ad_product_spec_hero_v1') {
    const specs = Array.isArray(payload.specs) && payload.specs.length
      ? payload.specs.slice(0, 4)
      : bullets.map((b, i) => ({ label: `Poin ${i + 1}`, value: String(b) }));
    const heroHeight = isSquare ? 360 : (isStory ? 680 : 480);
    return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8" /><title>STATIC</title>
<style>${baseCss}
  .canvas { background: ${escapeHtml(palette.dark_bg)}; color: #FFFFFF; }
  .hero-title { font-size: ${isSquare ? 42 : 50}px; font-weight: 800; line-height: 1.12; letter-spacing: -0.02em; margin-bottom: 10px; }
  .hero-sub { font-size: 20px; line-height: 1.4; color: ${escapeHtml(palette.dark_muted || '#CBD5E1')}; margin-bottom: 18px; }
  .spec-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 18px; margin-bottom: 18px; }
  .spec-box { background: ${escapeHtml(palette.dark_surface)}; border: 1px solid rgba(255,255,255,0.16); border-radius: 14px; padding: 14px 18px; }
  .spec-k { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: ${escapeHtml(palette.dark_accent)}; margin-bottom: 4px; }
  .spec-v { font-size: 18px; font-weight: 700; line-height: 1.3; color: #FFFFFF; }
</style></head><body>
<div id="canvas-root" class="canvas">
  <div class="ribbon"><span></span><span></span><span></span></div>
  ${renderBrandHeader({ theme, logoDataUri, badgeText: kicker || 'SPESIFIKASI RESMI', dark: true })}
  <div class="fit-wrap" data-static-fit="1">
    <h1 class="hero-title">${formatInlineMarkdown(headline)}</h1>
    ${subheadline ? `<p class="hero-sub">${formatInlineMarkdown(subheadline)}</p>` : ''}
    ${renderVisualSlotHtml({ assetDataUri, alt: headline, heightPx: heroHeight, dark: true, placeholderTitle: payload.product_label || headline })}
    ${specs.length ? `<div class="spec-grid">${specs.map(s => {
      const lbl = typeof s === 'object' ? (s.label || s.key || 'Spesifikasi') : 'Keunggulan';
      const val = typeof s === 'object' ? (s.value || s.text || '') : String(s);
      return `<div class="spec-box"><div class="spec-k">${escapeHtml(lbl)}</div><div class="spec-v">${formatInlineMarkdown(val)}</div></div>`;
    }).join('')}</div>` : ''}
  </div>
  ${renderCtaBar({ ctaText, theme, dark: true })}
</div>${STATIC_FIT_JS}</body></html>`;
  }

  // Default / 5th Layout: post_editorial_single_v1
  const points = bullets.length ? bullets : (Array.isArray(payload.points) ? payload.points.slice(0, 4) : []);
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8" /><title>STATIC</title>
<style>${baseCss}
  .canvas { background: ${escapeHtml(palette.paper_bg)}; color: ${escapeHtml(palette.ink)}; }
  .editorial-kicker { font-size: 15px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: ${escapeHtml(palette.light_accent)}; margin-bottom: 12px; }
  .hero-title { font-size: ${isSquare ? 48 : (isStory ? 64 : 56)}px; font-weight: 800; line-height: 1.1; letter-spacing: -0.025em; margin-bottom: 18px; color: ${escapeHtml(palette.ink)}; }
  .hero-sub { font-size: 24px; line-height: 1.45; color: ${escapeHtml(palette.muted)}; margin-bottom: 24px; }
  .editorial-card { background: ${escapeHtml(palette.card_bg || '#FFFFFF')}; border: 1px solid ${escapeHtml(palette.line || palette.rule_light || '#CBD5E1')}; border-radius: 20px; padding: 26px; display: flex; flex-direction: column; gap: 16px; margin-bottom: 20px; }
  .editorial-item { display: flex; gap: 14px; align-items: flex-start; font-size: 21px; line-height: 1.4; color: ${escapeHtml(palette.ink)}; font-weight: 600; }
  .dot-mark { width: 12px; height: 12px; border-radius: 999px; background: ${escapeHtml(palette.dark_bg)}; margin-top: 9px; flex-shrink: 0; }
</style></head><body>
<div id="canvas-root" class="canvas">
  <div class="ribbon"><span></span><span></span><span></span></div>
  ${renderBrandHeader({ theme, logoDataUri, badgeText: 'EDITORIAL NOTE', dark: false })}
  <div class="fit-wrap" data-static-fit="1">
    ${kicker ? `<div class="editorial-kicker">${escapeHtml(kicker)}</div>` : ''}
    <h1 class="hero-title">${formatInlineMarkdown(headline)}</h1>
    ${subheadline ? `<p class="hero-sub">${formatInlineMarkdown(subheadline)}</p>` : ''}
    ${assetDataUri ? `<div style="margin-bottom:18px;">${renderVisualSlotHtml({ assetDataUri, alt: headline, heightPx: isSquare ? 280 : 380, dark: false })}</div>` : ''}
    ${points.length ? `<div class="editorial-card">${points.map(pt => `<div class="editorial-item"><span class="dot-mark"></span><span>${formatInlineMarkdown(String(pt))}</span></div>`).join('')}</div>` : ''}
  </div>
  ${renderCtaBar({ ctaText, theme, dark: false })}
</div>${STATIC_FIT_JS}</body></html>`;
}
