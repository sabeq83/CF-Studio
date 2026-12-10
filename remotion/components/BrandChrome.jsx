import React from 'react';
import { AbsoluteFill, Img } from 'remotion';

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

export const BrandBackdrop = ({ theme }) => {
  const { palette } = theme;
  return (
    <AbsoluteFill style={{ backgroundColor: palette.dark_bg }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `radial-gradient(circle at 18% 15%, ${palette.dark_accent}22 0%, transparent 45%), radial-gradient(circle at 82% 85%, ${palette.dark_accent_2 || palette.dark_accent}1E 0%, transparent 45%)`
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          pointerEvents: 'none'
        }}
      />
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
          zIndex: 30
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
                fontWeight: 900,
                fontSize: 22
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
                lineHeight: 1.15
              }}
            >
              {brandName}
            </span>
            {theme.tagline ? (
              <span
                style={{
                  color: palette.dark_muted || '#CBD5E1',
                  fontSize: 15,
                  fontWeight: 600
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
              textTransform: 'uppercase'
            }}
          >
            {badgeText}
          </div>
        ) : null}
      </div>
    </>
  );
};
