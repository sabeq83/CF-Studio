import React from 'react';
import { AbsoluteFill, Img, interpolate, useCurrentFrame } from 'remotion';
import { loadFont as loadPlusJakartaSans } from '@remotion/google-fonts/PlusJakartaSans';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';

const plusJakartaFont = loadPlusJakartaSans('normal', {
  weights: ['600', '700', '800'],
  subsets: ['latin']
});

const interFont = loadInter('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin']
});

if (typeof plusJakartaFont.waitUntilDone === 'function') {
  void plusJakartaFont.waitUntilDone().catch(() => {});
}
if (typeof interFont.waitUntilDone === 'function') {
  void interFont.waitUntilDone().catch(() => {});
}

export const HEADING_FONT_FAMILY = `${plusJakartaFont.fontFamily}, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
export const BODY_FONT_FAMILY = `${interFont.fontFamily}, "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;

export const ALLOWED_BACKDROP_VARIANTS = Object.freeze(['grid_glow', 'particles', 'radar', 'minimal']);

const FALLBACK_PALETTE = {
  dark_bg: '#08182E',
  dark_surface: '#112947',
  dark_border: '#25456B',
  dark_accent: '#23C1E8',
  dark_accent_2: '#FF4B12',
  dark_accent_ink: '#071426',
  dark_muted: '#CBD5E1',
  paper_bg: '#F8FAFC',
  card_bg: '#FFFFFF',
  ink: '#0F172A',
  muted: '#475569',
  line: '#CBD5E1',
  light_accent: '#0E7490',
  stripe_1: '#23C1E8',
  stripe_2: '#FF4B12',
  stripe_3: '#08182E'
};

export function extractBrandTheme(brandIdentity = {}) {
  const cfg = brandIdentity?.config_json && typeof brandIdentity.config_json === 'object'
    ? brandIdentity.config_json
    : {};
  const palette = {
    ...FALLBACK_PALETTE,
    ...(cfg.palette && typeof cfg.palette === 'object' ? cfg.palette : {})
  };
  const ribbon = Array.isArray(cfg.ribbon_colors) && cfg.ribbon_colors.length === 3
    ? cfg.ribbon_colors
    : [
        palette.stripe_1 || palette.dark_accent,
        palette.stripe_2 || palette.dark_accent_2 || palette.dark_accent,
        palette.stripe_3 || palette.dark_bg
      ];

  return {
    brandName: cfg.brand_name || brandIdentity?.label || 'BRAND',
    tagline: cfg.tagline || '',
    entity: cfg.entity || '',
    location: cfg.location || '',
    logoUrl: brandIdentity?.logoDataUri || brandIdentity?.logo_url || '',
    defaultCtaTitle: cfg.default_cta_title || 'Pelajari Selengkapnya di Bio',
    defaultCtaSub: cfg.default_cta_sub || '',
    safeZoneProfile: cfg.safe_zone_profile || 'meta_default',
    palette,
    ribbon
  };
}

export function resolveSafeZone(aspectRatio = '9:16', safeZoneProfile = 'meta_default') {
  const isShort = aspectRatio !== '4:5';
  if (isShort) {
    return {
      isShort: true,
      top: safeZoneProfile === 'strict_reels' ? 140 : 108,
      bottom: safeZoneProfile === 'strict_reels' ? 270 : 225,
      side: 64
    };
  }
  return {
    isShort: false,
    top: 52,
    bottom: 120,
    side: 60
  };
}

const PARTICLE_SEEDS = Array.from({ length: 22 }, (_, idx) => {
  const pseudoA = Math.abs(Math.sin((idx + 1) * 12.9898) * 43758.5453) % 1;
  const pseudoB = Math.abs(Math.sin((idx + 1) * 78.233) * 19341.123) % 1;
  return {
    id: idx,
    xPct: Math.round((6 + pseudoA * 88) * 10) / 10,
    baseYPct: Math.round((10 + pseudoB * 85) * 10) / 10,
    size: 4 + (idx % 4) * 3,
    speed: 0.14 + (idx % 5) * 0.045,
    useSecondary: idx % 3 === 1
  };
});

export const BrandBackdrop = ({ theme, variant = 'grid_glow' }) => {
  const frame = useCurrentFrame();
  const { palette } = theme;
  const safeVariant = ALLOWED_BACKDROP_VARIANTS.includes(String(variant || '').trim())
    ? String(variant).trim()
    : 'grid_glow';

  const breath = interpolate(Math.sin(frame / 45), [-1, 1], [0.85, 1.18], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  if (safeVariant === 'minimal') {
    return (
      <AbsoluteFill style={{ backgroundColor: palette.dark_bg }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `radial-gradient(circle at 50% 30%, ${palette.dark_surface}88 0%, ${palette.dark_bg} 78%)`
          }}
        />
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: palette.dark_bg, overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `scale(${breath})`,
          backgroundImage: `radial-gradient(circle at 18% 15%, ${palette.dark_accent}26 0%, transparent 48%), radial-gradient(circle at 82% 85%, ${(palette.dark_accent_2 || palette.dark_accent)}22 0%, transparent 48%)`
        }}
      />

      {(safeVariant === 'grid_glow' || safeVariant === 'radar') ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.032) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.032) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            pointerEvents: 'none'
          }}
        />
      ) : null}

      {safeVariant === 'particles' ? (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          {PARTICLE_SEEDS.map((pt) => {
            const yOffset = (pt.baseYPct - ((frame * pt.speed) % 110) + 110) % 110;
            const driftX = Math.sin(frame / 28 + pt.id) * 1.4;
            const alpha = interpolate(Math.sin(frame / 22 + pt.id * 0.8), [-1, 1], [0.16, 0.52], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp'
            });
            const color = pt.useSecondary
              ? (palette.dark_accent_2 || palette.dark_accent)
              : palette.dark_accent;
            return (
              <div
                key={pt.id}
                style={{
                  position: 'absolute',
                  left: `${pt.xPct + driftX}%`,
                  top: `${yOffset}%`,
                  width: pt.size,
                  height: pt.size,
                  borderRadius: 999,
                  backgroundColor: color,
                  opacity: alpha,
                  boxShadow: `0 0 ${pt.size * 2}px ${color}88`
                }}
              />
            );
          })}
        </AbsoluteFill>
      ) : null}

      {safeVariant === 'radar' ? (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            pointerEvents: 'none'
          }}
        >
          {[0, 1, 2].map((ringIdx) => {
            const wave = interpolate(Math.sin((frame - ringIdx * 18) / 28), [-1, 1], [0.92, 1.08], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp'
            });
            const ringSize = (360 + ringIdx * 240);
            const ringAlpha = interpolate(Math.sin((frame - ringIdx * 18) / 28), [-1, 1], [0.08, 0.24], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp'
            });
            return (
              <div
                key={ringIdx}
                style={{
                  position: 'absolute',
                  width: ringSize,
                  height: ringSize,
                  borderRadius: 999,
                  border: `1.5px solid ${palette.dark_accent}`,
                  opacity: ringAlpha,
                  transform: `scale(${wave})`
                }}
              />
            );
          })}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const BrandHeaderBar = ({ theme, safeZone, badgeText = '' }) => {
  const { palette, ribbon, brandName, logoUrl } = theme;
  return (
    <>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 12,
          display: 'flex',
          zIndex: 35
        }}
      >
        <div style={{ flex: 1, backgroundColor: ribbon[0] }} />
        <div style={{ flex: 1, backgroundColor: ribbon[1] }} />
        <div style={{ flex: 1, backgroundColor: ribbon[2] }} />
      </div>

      <div
        style={{
          position: 'absolute',
          top: safeZone.top,
          left: safeZone.side,
          right: safeZone.side,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          zIndex: 30,
          fontFamily: BODY_FONT_FAMILY
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
          {logoUrl ? (
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 14,
                backgroundColor: '#FFFFFF',
                padding: 7,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 24px rgba(0,0,0,0.28)'
              }}
            >
              <Img
                src={logoUrl}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
          ) : (
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 14,
                backgroundColor: palette.dark_accent,
                color: palette.dark_accent_ink,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: 22,
                fontFamily: HEADING_FONT_FAMILY
              }}
            >
              {String(brandName || 'B').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span
              style={{
                color: '#FFFFFF',
                fontSize: 24,
                fontWeight: 800,
                letterSpacing: '-0.01em',
                lineHeight: 1.15,
                fontFamily: HEADING_FONT_FAMILY
              }}
            >
              {brandName}
            </span>
            {theme.tagline ? (
              <span
                style={{
                  color: palette.dark_muted || '#CBD5E1',
                  fontSize: 15,
                  fontWeight: 600,
                  fontFamily: BODY_FONT_FAMILY
                }}
              >
                {theme.tagline}
              </span>
            ) : null}
          </div>
        </div>

        {badgeText ? (
          <div
            style={{
              backgroundColor: palette.dark_surface,
              border: `1.5px solid ${palette.dark_accent}`,
              color: palette.dark_accent,
              padding: '8px 16px',
              borderRadius: 999,
              fontSize: 15,
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              fontFamily: HEADING_FONT_FAMILY
            }}
          >
            {badgeText}
          </div>
        ) : null}
      </div>
    </>
  );
};
