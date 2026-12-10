import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandBackdrop, BrandHeaderBar, extractBrandTheme, resolveSafeZone } from '../components/BrandChrome';
import { SubtitlePill } from '../components/SubtitlePill';

const FONT_STACK = '"Plus Jakarta Sans", "Avenir Next", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const ClipMediaLayer = ({ clipUrl, theme }) => {
  const cleanUrl = String(clipUrl || '').trim();
  const isImage = /\.(png|jpg|jpeg|webp|svg)(\?|$)/i.test(cleanUrl) || cleanUrl.startsWith('data:image/');
  if (!cleanUrl) {
    return <BrandBackdrop theme={theme} />;
  }
  if (isImage) {
    return (
      <AbsoluteFill style={{ backgroundColor: theme.palette.dark_bg }}>
        <Img src={cleanUrl} style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.72 }} />
        <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(8,24,46,0.72) 0%, rgba(8,24,46,0.22) 45%, rgba(8,24,46,0.86) 100%)' }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ backgroundColor: '#000000' }}>
      <OffthreadVideo
        src={cleanUrl}
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(8,24,46,0.70) 0%, rgba(8,24,46,0.16) 45%, rgba(8,24,46,0.82) 100%)' }} />
    </AbsoluteFill>
  );
};

const OverlayCard = ({ scene, theme, safeZone }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette, brandName, logoUrl, defaultCtaTitle } = theme;
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 150 } });
  const overlayType = String(scene.overlay_type || scene.type || 'hook_card').trim();

  if (overlayType === 'none') return null;

  if (overlayType === 'brand_cta' || overlayType === 'outro_cta') {
    return (
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          padding: `0 ${safeZone.side}px`,
          backgroundColor: `${palette.dark_bg}E6`
        }}
      >
        <div
          style={{
            transform: `scale(${pop})`,
            backgroundColor: palette.dark_surface,
            border: `2px solid ${palette.dark_accent}`,
            borderRadius: 28,
            padding: 36,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 20,
            textAlign: 'center',
            maxWidth: 880
          }}
        >
          {logoUrl ? (
            <div style={{ backgroundColor: '#FFFFFF', padding: 12, borderRadius: 18 }}>
              <Img src={logoUrl} style={{ height: 84, width: 'auto', objectFit: 'contain' }} />
            </div>
          ) : null}
          <div style={{ fontSize: 44, fontWeight: 900, color: '#FFFFFF', lineHeight: 1.15 }}>
            {scene.title || scene.headline || brandName}
          </div>
          <div
            style={{
              backgroundColor: palette.dark_accent,
              color: palette.dark_accent_ink,
              padding: '18px 34px',
              borderRadius: 16,
              fontSize: 30,
              fontWeight: 800
            }}
          >
            {scene.ctaText || scene.cta_text || defaultCtaTitle} -&gt;
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (overlayType === 'chips') {
    const chips = Array.isArray(scene.chips) ? scene.chips : (Array.isArray(scene.bullets) ? scene.bullets : []);
    return (
      <div
        style={{
          position: 'absolute',
          top: safeZone.top + 96,
          left: safeZone.side,
          right: safeZone.side,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          transform: `translateY(${interpolate(pop, [0, 1], [18, 0])}px)`,
          opacity: pop
        }}
      >
        {chips.slice(0, 4).map((c, idx) => (
          <div
            key={idx}
            style={{
              backgroundColor: `${palette.dark_bg}E0`,
              border: `2px solid ${palette.dark_accent}`,
              color: '#FFFFFF',
              padding: '12px 20px',
              borderRadius: 999,
              fontSize: 24,
              fontWeight: 800,
              boxShadow: '0 10px 24px rgba(0,0,0,0.3)'
            }}
          >
            {String(c)}
          </div>
        ))}
      </div>
    );
  }

  if (overlayType === 'chat_bubble') {
    return (
      <div
        style={{
          position: 'absolute',
          top: safeZone.top + 100,
          left: safeZone.side,
          right: safeZone.side,
          display: 'flex',
          justifyContent: 'flex-start',
          opacity: pop,
          transform: `scale(${pop})`
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            color: palette.ink,
            borderRadius: '24px 24px 24px 6px',
            padding: '22px 28px',
            maxWidth: 820,
            boxShadow: '0 20px 44px rgba(0,0,0,0.35)',
            borderLeft: `8px solid ${palette.dark_accent}`
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, color: palette.light_accent, marginBottom: 6 }}>
            {scene.eyebrow || scene.sender || 'Pesan Penting'}
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.25 }}>
            {scene.title || scene.headline || scene.overlay_text || ''}
          </div>
        </div>
      </div>
    );
  }

  if (overlayType === 'badge') {
    return (
      <div
        style={{
          position: 'absolute',
          top: safeZone.top + 96,
          left: safeZone.side,
          opacity: pop
        }}
      >
        <div
          style={{
            backgroundColor: palette.dark_accent,
            color: palette.dark_accent_ink,
            padding: '14px 26px',
            borderRadius: 16,
            fontSize: 28,
            fontWeight: 900,
            boxShadow: '0 14px 32px rgba(0,0,0,0.35)'
          }}
        >
          {scene.title || scene.badge_text || scene.headline || 'Highlight'}
        </div>
      </div>
    );
  }

  // Default: hook_card
  return (
    <div
      style={{
        position: 'absolute',
        top: safeZone.top + 96,
        left: safeZone.side,
        right: safeZone.side,
        opacity: pop,
        transform: `translateY(${interpolate(pop, [0, 1], [24, 0])}px)`
      }}
    >
      <div
        style={{
          backgroundColor: `${palette.dark_bg}DC`,
          border: `2px solid ${palette.dark_accent}`,
          borderRadius: 22,
          padding: '24px 28px',
          boxShadow: '0 18px 40px rgba(0,0,0,0.4)'
        }}
      >
        {scene.eyebrow ? (
          <div style={{ fontSize: 18, fontWeight: 800, color: palette.dark_accent, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
            {scene.eyebrow}
          </div>
        ) : null}
        <div style={{ fontSize: safeZone.isShort ? 44 : 38, fontWeight: 900, color: '#FFFFFF', lineHeight: 1.18 }}>
          {scene.title || scene.headline || ''}
        </div>
      </div>
    </div>
  );
};

export const HybridClipOverlayV1 = ({
  brandIdentity = {},
  aspectRatio = '9:16',
  captionMode = 'keyword_only',
  scenes = [],
  clips = [],
  audioUrl = null
}) => {
  const { fps } = useVideoConfig();
  const theme = extractBrandTheme(brandIdentity);
  const safeZone = resolveSafeZone(aspectRatio, theme.safeZoneProfile);
  const rawItems = Array.isArray(scenes) && scenes.length > 0 ? scenes : clips;

  let cursor = 0;
  const timeline = (Array.isArray(rawItems) ? rawItems : []).map((sc, idx) => {
    const startFrame = sc.startFrame ?? cursor;
    const durationFrames = sc.durationFrames ?? Math.max(45, Math.round(Number(sc.durationSec || sc.duration_sec || 4) * fps));
    cursor = startFrame + durationFrames;
    return { ...sc, id: sc.id || `clip_${idx + 1}`, startFrame, durationFrames };
  });

  const hasPerSceneAudio = timeline.some(sc => Boolean(sc.audioUrl));

  return (
    <AbsoluteFill style={{ fontFamily: FONT_STACK }}>
      <BrandBackdrop theme={theme} />
      {!hasPerSceneAudio && audioUrl ? <Audio src={audioUrl} /> : null}

      {timeline.map((sc) => (
        <Sequence key={sc.id} from={sc.startFrame} durationInFrames={sc.durationFrames}>
          {sc.audioUrl ? <Audio src={sc.audioUrl} /> : null}
          <ClipMediaLayer clipUrl={sc.clip_url || sc.clipUrl} theme={theme} />
          <OverlayCard scene={sc} theme={theme} safeZone={safeZone} />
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
      ))}

      <BrandHeaderBar theme={theme} safeZone={safeZone} />
    </AbsoluteFill>
  );
};
