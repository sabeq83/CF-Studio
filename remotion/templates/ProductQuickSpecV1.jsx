import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandBackdrop, BrandHeaderBar, extractBrandTheme, resolveSafeZone } from '../components/BrandChrome';
import { SubtitlePill } from '../components/SubtitlePill';

const FONT_STACK = '"Plus Jakarta Sans", "Avenir Next", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const SpecGridBlock = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const specs = Array.isArray(scene.specs) ? scene.specs : (Array.isArray(scene.bullets) ? scene.bullets : []);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      <div style={{ fontSize: isShort ? 48 : 42, fontWeight: 900, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || 'Spesifikasi Teknis Produk'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
        {specs.slice(0, 6).map((item, idx) => {
          const sp = spring({ frame: Math.max(0, frame - idx * 5), fps, config: { damping: 14 } });
          const label = typeof item === 'object' ? (item.label || item.key || `Spec ${idx + 1}`) : `Spesifikasi ${idx + 1}`;
          const val = typeof item === 'object' ? (item.value || item.text || '') : String(item);
          return (
            <div
              key={idx}
              style={{
                opacity: sp,
                transform: `scale(${sp})`,
                backgroundColor: palette.dark_surface,
                border: `2px solid ${palette.dark_border}`,
                borderTop: `5px solid ${palette.dark_accent}`,
                borderRadius: 18,
                padding: isShort ? 24 : 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <span style={{ fontSize: 16, fontWeight: 800, color: palette.dark_accent, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {label}
              </span>
              <span style={{ fontSize: isShort ? 30 : 25, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.25 }}>
                {val}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const SpecHeroVisualBlock = ({ scene, theme, isShort, defaultMockupUrl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const pop = spring({ frame, fps, config: { damping: 14 } });
  const imgUrl = scene.image_url || scene.mockupUrl || scene.mockup_url || defaultMockupUrl || '';

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      {scene.eyebrow ? (
        <div style={{ fontSize: 20, fontWeight: 800, color: palette.dark_accent, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          {scene.eyebrow}
        </div>
      ) : null}
      <div style={{ fontSize: isShort ? 56 : 46, fontWeight: 900, color: '#FFFFFF', lineHeight: 1.12 }}>
        {scene.title || scene.headline || 'Katalog Resmi'}
      </div>
      <div
        style={{
          transform: `scale(${pop})`,
          height: isShort ? 620 : 420,
          borderRadius: 24,
          backgroundColor: '#FFFFFF',
          border: `3px solid ${palette.dark_accent}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          overflow: 'hidden'
        }}
      >
        {imgUrl ? (
          <Img src={imgUrl} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        ) : (
          <div style={{ color: palette.ink, fontSize: 28, fontWeight: 800, textAlign: 'center' }}>
            {scene.subtitle || scene.headline || 'Visual Produk B2B & Digital'}
          </div>
        )}
      </div>
    </div>
  );
};

const SpecCtaBlock = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette, brandName, logoUrl, defaultCtaTitle, entity, location } = theme;
  const pop = spring({ frame, fps, config: { damping: 13 } });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 26 }}>
      {logoUrl ? (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: 22, padding: 14, border: `3px solid ${palette.dark_accent}` }}>
          <Img src={logoUrl} style={{ height: 96, width: 'auto', objectFit: 'contain' }} />
        </div>
      ) : null}
      <div style={{ fontSize: isShort ? 54 : 46, fontWeight: 900, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || brandName}
      </div>
      <div style={{ fontSize: 26, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.4 }}>
        {scene.tagline || [entity, location].filter(Boolean).join(' · ')}
      </div>
      <div
        style={{
          transform: `scale(${pop})`,
          backgroundColor: palette.dark_accent,
          color: palette.dark_accent_ink,
          borderRadius: 18,
          padding: '22px 42px',
          fontSize: 32,
          fontWeight: 900
        }}
      >
        {scene.ctaText || scene.cta_text || defaultCtaTitle} -&gt;
      </div>
    </div>
  );
};

export const ProductQuickSpecV1 = ({
  brandIdentity = {},
  aspectRatio = '9:16',
  captionMode = 'keyword_only',
  scenes = [],
  audioUrl = null,
  defaultMockupUrl = null
}) => {
  const { fps } = useVideoConfig();
  const theme = extractBrandTheme(brandIdentity);
  const safeZone = resolveSafeZone(aspectRatio, theme.safeZoneProfile);

  let cursor = 0;
  const timeline = (Array.isArray(scenes) ? scenes : []).map((sc, idx) => {
    const startFrame = sc.startFrame ?? cursor;
    const durationFrames = sc.durationFrames ?? Math.max(45, Math.round(Number(sc.durationSec || 4) * fps));
    cursor = startFrame + durationFrames;
    return { ...sc, id: sc.id || `spec_${idx + 1}`, startFrame, durationFrames };
  });

  const hasPerSceneAudio = timeline.some(sc => Boolean(sc.audioUrl));

  return (
    <AbsoluteFill style={{ fontFamily: FONT_STACK }}>
      <BrandBackdrop theme={theme} />
      {!hasPerSceneAudio && audioUrl ? <Audio src={audioUrl} /> : null}
      <BrandHeaderBar theme={theme} safeZone={safeZone} badgeText="SPEC KATALOG" />

      {timeline.map((sc) => {
        const type = String(sc.type || sc.block_type || 'hook_card').trim();
        return (
          <Sequence key={sc.id} from={sc.startFrame} durationInFrames={sc.durationFrames}>
            {sc.audioUrl ? <Audio src={sc.audioUrl} /> : null}
            <AbsoluteFill
              style={{
                paddingTop: safeZone.top + 86,
                paddingBottom: safeZone.bottom + 80,
                paddingLeft: safeZone.side,
                paddingRight: safeZone.side,
                display: 'flex'
              }}
            >
              {type === 'spec_grid' || type === 'application_list' ? (
                <SpecGridBlock scene={sc} theme={theme} isShort={safeZone.isShort} />
              ) : type === 'brand_cta' || type === 'outro_cta' ? (
                <SpecCtaBlock scene={sc} theme={theme} isShort={safeZone.isShort} />
              ) : (
                <SpecHeroVisualBlock scene={sc} theme={theme} isShort={safeZone.isShort} defaultMockupUrl={defaultMockupUrl} />
              )}
            </AbsoluteFill>
            {Array.isArray(sc.words) && sc.words.length > 0 ? (
              <AbsoluteFill style={{ zIndex: 40, pointerEvents: 'none' }}>
                <SubtitlePill
                  words={sc.words}
                  sceneStartSec={sc.startFrame / fps}
                  safeZone={safeZone}
                  theme={theme}
                  captionMode={sc.captionMode || captionMode}
                  displayKeywords={sc.displayKeywords}
                />
              </AbsoluteFill>
            ) : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
