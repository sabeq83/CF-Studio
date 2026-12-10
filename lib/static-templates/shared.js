/**
 * Shared Static Ad / Single Post Template Utilities
 * Reuses palette normalizer and text formatters from architectural-editorial-v1
 * so Carousel & Static engines share 100% consistent Brand Creative Identity styling.
 */

import {
  escapeHtml,
  formatInlineMarkdown,
  normalizeThemeFromIdentity
} from '../carousel-templates/architectural-editorial-v1.js';

export { escapeHtml, formatInlineMarkdown, normalizeThemeFromIdentity };

export const STATIC_ASPECT_RATIOS = Object.freeze({
  '4:5': { key: '4:5', width: 1080, height: 1350, label: '4:5 Feed Portrait (1080x1350)' },
  '1:1': { key: '1:1', width: 1080, height: 1080, label: '1:1 Square Feed (1080x1080)' },
  '9:16': { key: '9:16', width: 1080, height: 1920, label: '9:16 Story / Reels (1080x1920)' }
});

export function normalizeStaticAspectRatio(aspectRatio = '4:5') {
  const clean = String(aspectRatio || '4:5').trim();
  if (!STATIC_ASPECT_RATIOS[clean]) {
    const err = new Error(
      `aspect_ratio "${aspectRatio}" tidak didukung. Pilih salah satu: ${Object.keys(STATIC_ASPECT_RATIOS).join(', ')}.`
    );
    err.code = 'STATIC_ASPECT_RATIO_INVALID';
    err.status = 400;
    throw err;
  }
  return STATIC_ASPECT_RATIOS[clean];
}

export const STATIC_FIT_JS = `
<script>
window.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('canvas-root');
  if (!root) { document.title = 'OK 1.00'; return; }
  const fitBox = root.querySelector('[data-static-fit="1"]') || root;
  const maxH = root.clientHeight - 4;
  let scale = 1.0;
  let tries = 0;
  while (root.scrollHeight > maxH && scale > 0.72 && tries < 24) {
    scale -= 0.025;
    fitBox.style.fontSize = (scale * 100).toFixed(1) + '%';
    tries++;
  }
  if (root.scrollHeight > maxH + 4) {
    document.title = 'OVERFLOW ' + root.scrollHeight + '>' + root.clientHeight;
  } else {
    document.title = 'OK ' + scale.toFixed(2);
  }
});
</script>`;

export function resolveSafeZoneInsets(aspectRatio, safeZoneProfile = 'meta_default') {
  if (aspectRatio === '9:16') {
    return {
      top: safeZoneProfile === 'strict_reels' ? 180 : 145,
      bottom: safeZoneProfile === 'strict_reels' ? 230 : 190,
      side: 64
    };
  }
  if (aspectRatio === '1:1') {
    return { top: 48, bottom: 48, side: 56 };
  }
  return { top: 56, bottom: 56, side: 64 };
}

export function buildStaticCssBase({ width, height, theme, safeZone }) {
  const { palette } = theme;
  const ribbon = [
    palette.stripe_1 || palette.dark_accent,
    palette.stripe_2 || palette.dark_accent_2 || palette.dark_bg,
    palette.stripe_3 || palette.dark_bg
  ];
  const ruleColor = palette.line || palette.rule_light || '#CBD5E1';
  return `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative;
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    padding: ${safeZone.top}px ${safeZone.side}px ${safeZone.bottom}px ${safeZone.side}px;
  }
  .ribbon {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 12px;
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    z-index: 5;
  }
  .ribbon span:nth-child(1) { background: ${escapeHtml(ribbon[0])}; }
  .ribbon span:nth-child(2) { background: ${escapeHtml(ribbon[1])}; }
  .ribbon span:nth-child(3) { background: ${escapeHtml(ribbon[2])}; }
  .brand-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 24px;
    flex-shrink: 0;
  }
  .brand-left {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .logo-tile {
    width: 60px;
    height: 60px;
    border-radius: 14px;
    background: #FFFFFF;
    padding: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.14);
    border: 1px solid ${escapeHtml(ruleColor)};
    flex-shrink: 0;
  }
  .logo-tile img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .brand-name {
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.15;
  }
  .brand-tagline {
    font-size: 13px;
    font-weight: 600;
    opacity: 0.8;
    margin-top: 2px;
  }
  .badge-pill {
    display: inline-flex;
    align-items: center;
    padding: 8px 16px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .cta-bar {
    margin-top: auto;
    padding: 18px 22px;
    border-radius: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    font-weight: 800;
    font-size: 21px;
    flex-shrink: 0;
  }
  .hl {
    color: ${escapeHtml(palette.dark_accent)};
  }
  .fit-wrap {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }`;
}

export function renderVisualSlotHtml({ assetDataUri, alt = 'Asset Preview', heightPx = 420, dark = true, placeholderTitle = 'Visual Preview' }) {
  if (assetDataUri) {
    return `
      <div style="width:100%;height:${heightPx}px;border-radius:18px;overflow:hidden;border:1px solid ${dark ? 'rgba(255,255,255,0.16)' : '#E2E8F0'};background:${dark ? '#0B1320' : '#FFFFFF'};display:flex;align-items:center;justify-content:center;padding:12px;">
        <img src="${assetDataUri}" alt="${escapeHtml(alt)}" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:10px;" />
      </div>`;
  }
  return `
    <div style="width:100%;height:${heightPx}px;border-radius:18px;border:2px dashed ${dark ? 'rgba(255,255,255,0.22)' : '#CBD5E1'};background:${dark ? 'rgba(255,255,255,0.04)' : '#F8FAFC'};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;">
      <div style="font-size:18px;font-weight:800;opacity:0.85;">${escapeHtml(placeholderTitle)}</div>
      <div style="font-size:13px;opacity:0.6;margin-top:6px;">Siap diisi mockup atau foto produk</div>
    </div>`;
}
