import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import {
  BODY_FONT_FAMILY,
  BrandBackdrop,
  BrandHeaderBar,
  HEADING_FONT_FAMILY,
  extractBrandTheme,
  resolveSafeZone
} from '../components/BrandChrome';
import { CameraRig } from '../components/CameraRig';
import { KineticText } from '../components/KineticText';
import { SubtitlePill } from '../components/SubtitlePill';
import { AudioReactiveBars, SceneSfx } from '../components/SceneSfx';
import { GlassCard, MetricCounterCard } from '../components/UiMicroComponents';
import { VectorIcon } from '../components/VectorIcon';

const PhoneFrameMediaLayer = ({ clipUrl, backdropClipUrl, backdropVariant, topChip, topChipTone, theme, safeZone }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;

  const cleanUrl = String(clipUrl || '').trim();
  const isClipImage = /\.(png|jpg|jpeg|webp|svg)(\?|$)/i.test(cleanUrl) || cleanUrl.startsWith('data:image/');

  const cleanBackdrop = String(backdropClipUrl || '').trim();
  const isBackdropImage = /\.(png|jpg|jpeg|webp|svg)(\?|$)/i.test(cleanBackdrop) || cleanBackdrop.startsWith('data:image/');

  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 150 } });
  const scale = interpolate(pop, [0, 1], [0.94, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  const isShort = Boolean(safeZone?.isShort);
  const pw = isShort ? 492 : 420;
  const vh = isShort ? 960 : 770;
  const py = isShort ? 266 : 178;

  const chipBg = topChipTone === 'danger'
    ? '#A33F2B'
    : (topChipTone === 'accent' ? palette.dark_accent : palette.dark_bg);
  const chipFg = topChipTone === 'accent' ? (palette.dark_accent_ink || '#071426') : '#FFFFFF';
  const inkColor = palette.ink || '#0F172A';

  return (
    <AbsoluteFill>
      {cleanBackdrop ? (
        <AbsoluteFill style={{ backgroundColor: palette.dark_bg, overflow: 'hidden' }}>
          {isBackdropImage ? (
            <Img
              src={cleanBackdrop}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'blur(8px) brightness(0.42)',
                transform: 'scale(1.06)'
              }}
            />
          ) : (
            <OffthreadVideo
              src={cleanBackdrop}
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'blur(8px) brightness(0.42)',
                transform: 'scale(1.06)'
              }}
            />
          )}
        </AbsoluteFill>
      ) : (
        <BrandBackdrop theme={theme} variant={backdropVariant || 'minimal'} />
      )}

      {topChip ? (
        <div
          style={{
            position: 'absolute',
            left: 44,
            right: 44,
            top: isShort ? 180 : 112,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 25
          }}
        >
          <div
            style={{
              backgroundColor: chipBg,
              color: chipFg,
              border: `2px solid ${palette.dark_accent}`,
              padding: '11px 24px',
              borderRadius: 999,
              fontSize: isShort ? 24 : 21,
              fontWeight: 800,
              fontFamily: HEADING_FONT_FAMILY,
              boxShadow: '0 10px 24px rgba(0,0,0,0.32)'
            }}
          >
            {topChip}
          </div>
        </div>
      ) : null}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: py,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 15,
          opacity: pop,
          transform: `scale(${scale})`
        }}
      >
        <div
          style={{
            width: pw,
            padding: 12,
            borderRadius: 46,
            background: 'linear-gradient(155deg,#253B33,#111D18)',
            boxShadow: '0 24px 52px rgba(0,0,0,0.42)'
          }}
        >
          <div
            style={{
              borderRadius: 36,
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.2)',
              backgroundColor: '#0B1320'
            }}
          >
            <div
              style={{
                height: 30,
                backgroundColor: '#FFFDF8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 18px',
                fontFamily: BODY_FONT_FAMILY
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: inkColor }}>09.45</span>
              <div style={{ width: 74, height: 16, borderRadius: 99, backgroundColor: '#111D18' }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: inkColor }}>5G</span>
            </div>

            <div style={{ width: '100%', height: vh, overflow: 'hidden', backgroundColor: '#000000' }}>
              {!cleanUrl ? (
                <BrandBackdrop theme={theme} variant={backdropVariant || 'minimal'} />
              ) : isClipImage ? (
                <Img
                  src={cleanUrl}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center' }}
                />
              ) : (
                <OffthreadVideo
                  src={cleanUrl}
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center' }}
                />
              )}
            </div>

            <div
              style={{
                height: 16,
                backgroundColor: '#FFFDF8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <div style={{ width: 94, height: 4, borderRadius: 99, backgroundColor: inkColor, opacity: 0.35 }} />
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const ClipMediaLayer = ({ scene = {}, clipUrl, theme, safeZone, fallbackBackdropVariant }) => {
  const mediaMode = String(scene.media_mode || scene.mediaMode || 'fullscreen').trim().toLowerCase();
  const backdropClipUrl = String(scene.backdrop_clip_url || scene.backdropClipUrl || '').trim();
  const backdropVariant = scene.backdrop_variant || scene.backdropVariant || fallbackBackdropVariant;
  const topChip = String(scene.top_chip || scene.topChip || '').trim();
  const topChipTone = String(scene.top_chip_tone || scene.topChipTone || 'primary').trim().toLowerCase();

  if (mediaMode === 'phone_frame') {
    return (
      <PhoneFrameMediaLayer
        clipUrl={clipUrl}
        backdropClipUrl={backdropClipUrl}
        backdropVariant={backdropVariant}
        topChip={topChip}
        topChipTone={topChipTone}
        theme={theme}
        safeZone={safeZone}
      />
    );
  }

  const cleanUrl = String(clipUrl || '').trim();
  const isImage = /\.(png|jpg|jpeg|webp|svg)(\?|$)/i.test(cleanUrl) || cleanUrl.startsWith('data:image/');
  if (!cleanUrl) {
    return <BrandBackdrop theme={theme} variant={backdropVariant || 'grid_glow'} />;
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
  const mediaMode = String(scene.media_mode || scene.mediaMode || 'fullscreen').trim().toLowerCase();
  const explicitOverlay = scene.overlay_type !== undefined && scene.overlay_type !== null && String(scene.overlay_type).trim() !== ''
    ? String(scene.overlay_type).trim()
    : (scene.overlayType !== undefined && scene.overlayType !== null && String(scene.overlayType).trim() !== ''
      ? String(scene.overlayType).trim()
      : '');
  const overlayType = explicitOverlay || (mediaMode === 'phone_frame' ? 'none' : (scene.counter ? 'counter_card' : (scene.type || 'hook_card')));

  if (overlayType === 'none') return null;

  if (overlayType === 'counter_card') {
    return (
      <div
        style={{
          position: 'absolute',
          top: safeZone.top + 104,
          left: safeZone.side,
          right: safeZone.side
        }}
      >
        <MetricCounterCard
          counter={scene.counter || { label: scene.title || 'METRIK', from: scene.from ?? 0, to: scene.to ?? 100, format: scene.format || 'number' }}
          icon={scene.icon || scene.counter?.icon || 'trending-up'}
          progressPct={scene.progress_pct ?? scene.counter?.progress_pct}
          bars={scene.bars || scene.counter?.bars}
          theme={theme}
          isShort={safeZone.isShort}
        />
      </div>
    );
  }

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
          <div style={{ fontSize: 44, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, color: '#FFFFFF', lineHeight: 1.15 }}>
            {scene.title || scene.headline || brandName}
          </div>
          <div
            style={{
              backgroundColor: palette.dark_accent,
              color: palette.dark_accent_ink,
              padding: '18px 34px',
              borderRadius: 16,
              fontSize: 30,
              fontWeight: 800,
              fontFamily: HEADING_FONT_FAMILY,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12
            }}
          >
            <span>{scene.ctaText || scene.cta_text || defaultCtaTitle}</span>
            <VectorIcon name="arrow-right" size={26} color={palette.dark_accent_ink} strokeWidth={2.8} />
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
          transform: `translateY(${interpolate(pop, [0, 1], [18, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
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
              fontFamily: HEADING_FONT_FAMILY,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 10px 24px rgba(0,0,0,0.3)'
            }}
          >
            {scene.icon ? <VectorIcon name={scene.icon} size={20} color={palette.dark_accent} /> : null}
            <span>{String(c)}</span>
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
            borderLeft: `8px solid ${palette.dark_accent}`,
            fontFamily: BODY_FONT_FAMILY
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, color: palette.light_accent, marginBottom: 6 }}>
            {scene.eyebrow || scene.sender || 'Pesan Penting'}
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, lineHeight: 1.25 }}>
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
            fontWeight: 800,
            fontFamily: HEADING_FONT_FAMILY,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            boxShadow: '0 14px 32px rgba(0,0,0,0.35)'
          }}
        >
          {scene.icon ? <VectorIcon name={scene.icon} size={24} color={palette.dark_accent_ink} /> : null}
          <span>{scene.title || scene.badge_text || scene.headline || 'Highlight'}</span>
        </div>
      </div>
    );
  }

  // Default: hook_card
  const highlightWords = [
    ...(Array.isArray(scene.highlight_words) ? scene.highlight_words : []),
    ...(Array.isArray(scene.highlightWords) ? scene.highlightWords : []),
    scene.highlightWord,
    scene.highlight_word
  ].filter(Boolean);

  return (
    <div
      style={{
        position: 'absolute',
        top: safeZone.top + 96,
        left: safeZone.side,
        right: safeZone.side,
        opacity: pop,
        transform: `translateY(${interpolate(pop, [0, 1], [24, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`
      }}
    >
      <GlassCard
        theme={theme}
        borderColor={palette.dark_accent}
        padding="24px 28px"
        style={{ backgroundColor: `${palette.dark_bg}DC` }}
      >
        {scene.eyebrow ? (
          <div
            style={{
              fontSize: 18,
              fontWeight: 800,
              fontFamily: HEADING_FONT_FAMILY,
              color: palette.dark_accent,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 8,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            {scene.icon ? <VectorIcon name={scene.icon} size={18} color={palette.dark_accent} /> : null}
            <span>{scene.eyebrow}</span>
          </div>
        ) : null}
        <KineticText
          text={scene.title || scene.headline || ''}
          highlightWords={highlightWords}
          fontSize={safeZone.isShort ? 44 : 38}
          lineHeight={1.18}
          color="#FFFFFF"
          accentBg={palette.dark_accent}
          accentInk={palette.dark_accent_ink}
        />
      </GlassCard>
    </div>
  );
};

export const HybridClipOverlayV1 = ({
  brandIdentity = {},
  aspectRatio = '9:16',
  captionMode = 'keyword_only',
  scenes = [],
  clips = [],
  audioUrl = null,
  sfxEnabled = true,
  sfxAssets = undefined,
  backdropVariant = 'grid_glow',
  showAudioWave = false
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
    <AbsoluteFill style={{ fontFamily: BODY_FONT_FAMILY }}>
      <BrandBackdrop theme={theme} variant={backdropVariant} />
      {!hasPerSceneAudio && audioUrl ? <Audio src={audioUrl} /> : null}

      {timeline.map((sc, idx) => {
        const mediaMode = String(sc.media_mode || sc.mediaMode || 'fullscreen').trim().toLowerCase();
        return (
          <Sequence key={sc.id} from={sc.startFrame} durationInFrames={sc.durationFrames}>
            {sc.audioUrl ? <Audio src={sc.audioUrl} /> : null}
            <SceneSfx
              scene={sc}
              sceneIndex={idx}
              durationFrames={sc.durationFrames}
              sfxEnabled={sfxEnabled}
              sfxAssets={sfxAssets}
            />
            <CameraRig
              motion={sc.camera_motion || sc.cameraMotion}
              mediaMode={mediaMode}
              durationFrames={sc.durationFrames}
            >
              <ClipMediaLayer
                scene={sc}
                clipUrl={sc.clip_url || sc.clipUrl}
                theme={theme}
                safeZone={safeZone}
                fallbackBackdropVariant={backdropVariant}
              />
            </CameraRig>
            <OverlayCard scene={sc} theme={theme} safeZone={safeZone} />
            {(sc.showAudioWave ?? showAudioWave) && (sc.audioUrl || audioUrl) ? (
              <div style={{ position: 'absolute', left: safeZone.side, right: safeZone.side, bottom: (safeZone.bottom || 120) + 96, zIndex: 35, pointerEvents: 'none' }}>
                <AudioReactiveBars
                  audioUrl={sc.audioUrl || audioUrl}
                  showAudioWave
                  barColor={theme.palette.dark_accent}
                />
              </div>
            ) : null}
            {(Array.isArray(sc.captions) && sc.captions.length > 0) || (Array.isArray(sc.words) && sc.words.length > 0) ? (
              <AbsoluteFill style={{ zIndex: 40, pointerEvents: 'none' }}>
                <SubtitlePill
                  words={sc.words}
                  captions={sc.captions}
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

      <BrandHeaderBar theme={theme} safeZone={safeZone} />
    </AbsoluteFill>
  );
};
