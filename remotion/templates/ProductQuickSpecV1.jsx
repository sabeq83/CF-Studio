import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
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

const SpecGridBlock = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const specs = Array.isArray(scene.specs) ? scene.specs : (Array.isArray(scene.bullets) ? scene.bullets : []);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      <KineticText
        text={scene.title || scene.headline || 'Spesifikasi Teknis Produk'}
        highlightWords={scene.highlight_words || scene.highlightWords || []}
        fontSize={isShort ? 48 : 42}
        lineHeight={1.15}
        color="#FFFFFF"
        accentBg={palette.dark_accent}
        accentInk={palette.dark_accent_ink}
      />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
        {specs.slice(0, 6).map((item, idx) => {
          const sp = spring({ frame: Math.max(0, frame - idx * 5), fps, config: { damping: 14 } });
          const label = typeof item === 'object' ? (item.label || item.key || `Spec ${idx + 1}`) : `Spesifikasi ${idx + 1}`;
          const val = typeof item === 'object' ? (item.value || item.text || '') : String(item);
          const iconName = (typeof item === 'object' && item.icon) || 'layers';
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
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, color: palette.dark_accent, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {label}
                </span>
                <VectorIcon name={iconName} size={18} color={palette.dark_accent} />
              </div>
              <span style={{ fontSize: isShort ? 30 : 25, fontWeight: 800, fontFamily: BODY_FONT_FAMILY, color: '#FFFFFF', lineHeight: 1.25 }}>
                {val}
              </span>
            </div>
          );
        })}
      </div>
      {scene.counter ? (
        <MetricCounterCard
          counter={scene.counter}
          icon={scene.icon || 'award'}
          progressPct={scene.progress_pct}
          bars={scene.bars}
          theme={theme}
          isShort={isShort}
        />
      ) : null}
    </div>
  );
};

const SpecHeroVisualBlock = ({ scene, theme, isShort, defaultMockupUrl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const pop = spring({ frame, fps, config: { damping: 14 } });
  const imgUrl = scene.image_url || scene.mockupUrl || scene.mockup_url || defaultMockupUrl || '';
  const highlightWords = [
    ...(Array.isArray(scene.highlight_words) ? scene.highlight_words : []),
    ...(Array.isArray(scene.highlightWords) ? scene.highlightWords : []),
    scene.highlightWord,
    scene.highlight_word
  ].filter(Boolean);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      {scene.eyebrow ? (
        <div
          style={{
            fontSize: 20,
            fontWeight: 800,
            fontFamily: HEADING_FONT_FAMILY,
            color: palette.dark_accent,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          {scene.icon ? <VectorIcon name={scene.icon} size={20} color={palette.dark_accent} /> : null}
          <span>{scene.eyebrow}</span>
        </div>
      ) : null}

      <KineticText
        text={scene.title || scene.headline || 'Katalog Resmi'}
        highlightWords={highlightWords}
        fontSize={isShort ? 56 : 46}
        lineHeight={1.12}
        color="#FFFFFF"
        accentBg={palette.dark_accent}
        accentInk={palette.dark_accent_ink}
      />

      {scene.counter ? (
        <MetricCounterCard
          counter={scene.counter}
          icon={scene.icon || 'trending-up'}
          progressPct={scene.progress_pct}
          bars={scene.bars}
          theme={theme}
          isShort={isShort}
        />
      ) : (
        <GlassCard
          theme={theme}
          borderColor={palette.dark_accent}
          padding={20}
          borderRadius={24}
          style={{
            transform: `scale(${pop})`,
            height: isShort ? 600 : 410,
            backgroundColor: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden'
          }}
        >
          {imgUrl ? (
            <Img src={imgUrl} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          ) : (
            <div style={{ color: palette.ink, fontSize: 28, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, textAlign: 'center' }}>
              {scene.subtitle || scene.headline || 'Visual Produk B2B & Digital'}
            </div>
          )}
        </GlassCard>
      )}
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
      <div style={{ fontSize: isShort ? 54 : 46, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || brandName}
      </div>
      <div style={{ fontSize: 26, fontFamily: BODY_FONT_FAMILY, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.4 }}>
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
          fontWeight: 800,
          fontFamily: HEADING_FONT_FAMILY,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 12
        }}
      >
        <span>{scene.ctaText || scene.cta_text || defaultCtaTitle}</span>
        <VectorIcon name="arrow-right" size={28} color={palette.dark_accent_ink} strokeWidth={2.8} />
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
  defaultMockupUrl = null,
  sfxEnabled = true,
  sfxAssets = undefined,
  backdropVariant = 'radar',
  showAudioWave = false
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
    <AbsoluteFill style={{ fontFamily: BODY_FONT_FAMILY }}>
      <BrandBackdrop theme={theme} variant={backdropVariant} />
      {!hasPerSceneAudio && audioUrl ? <Audio src={audioUrl} /> : null}

      {timeline.map((sc, idx) => {
        const type = String(sc.type || sc.block_type || 'hook_card').trim();
        return (
          <Sequence key={sc.id} from={sc.startFrame} durationInFrames={sc.durationFrames}>
            {sc.backdrop_variant || sc.backdropVariant ? (
              <BrandBackdrop theme={theme} variant={sc.backdrop_variant || sc.backdropVariant} />
            ) : null}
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
              mediaMode="fullscreen"
              durationFrames={sc.durationFrames}
            >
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
            </CameraRig>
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

      <BrandHeaderBar theme={theme} safeZone={safeZone} badgeText="SPEC KATALOG" />
    </AbsoluteFill>
  );
};
