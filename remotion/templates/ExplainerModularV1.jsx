import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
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
import { AnimatedChecklist, MetricCounterCard } from '../components/UiMicroComponents';
import { AnimatedConnectorLine, AnimatedPathIcon, VectorIcon } from '../components/VectorIcon';

const HookCardScene = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 150 } });
  const titleText = scene.headline || scene.title || 'Judul Utama Video';
  const subText = scene.subheadline || scene.subtitle || '';
  const eyebrow = scene.eyebrow || scene.kicker || '';
  const highlightWords = [
    ...(Array.isArray(scene.highlight_words) ? scene.highlight_words : []),
    ...(Array.isArray(scene.highlightWords) ? scene.highlightWords : []),
    scene.highlightWord,
    scene.highlight_word
  ].filter(Boolean);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 26 }}>
      {eyebrow ? (
        <div
          style={{
            alignSelf: 'flex-start',
            backgroundColor: palette.dark_surface,
            border: `2px solid ${palette.dark_accent}`,
            color: palette.dark_accent,
            padding: '10px 22px',
            borderRadius: 999,
            fontSize: 22,
            fontWeight: 800,
            fontFamily: HEADING_FONT_FAMILY,
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            transform: `scale(${pop})`
          }}
        >
          {scene.icon ? <VectorIcon name={scene.icon} size={20} color={palette.dark_accent} /> : null}
          <span>{eyebrow}</span>
        </div>
      ) : null}

      <KineticText
        text={titleText}
        highlightWords={highlightWords}
        fontSize={isShort ? 70 : 58}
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
      ) : null}

      {subText ? (
        <div
          style={{
            opacity: interpolate(frame, [6, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
            fontSize: isShort ? 34 : 30,
            lineHeight: 1.4,
            fontWeight: 600,
            fontFamily: BODY_FONT_FAMILY,
            color: palette.dark_muted || '#CBD5E1'
          }}
        >
          {subText}
        </div>
      ) : null}
    </div>
  );
};

const ProblemListScene = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const items = Array.isArray(scene.items) ? scene.items : (Array.isArray(scene.bullets) ? scene.bullets : []);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      <KineticText
        text={scene.title || scene.headline || 'Masalah Yang Sering Terjadi'}
        highlightWords={scene.highlight_words || scene.highlightWords || []}
        fontSize={isShort ? 48 : 42}
        lineHeight={1.16}
        color="#FFFFFF"
        accentBg={palette.dark_accent}
        accentInk={palette.dark_accent_ink}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.slice(0, 4).map((item, idx) => {
          const itemSpring = spring({ frame: Math.max(0, frame - idx * 6), fps, config: { damping: 14 } });
          const label = typeof item === 'object' ? (item.title || item.label || item.text || '') : String(item);
          const sub = typeof item === 'object' ? (item.sub || item.desc || '') : '';
          const iconName = (typeof item === 'object' && item.icon) || scene.icon || 'alert';
          return (
            <div
              key={idx}
              style={{
                opacity: itemSpring,
                transform: `translateX(${interpolate(itemSpring, [0, 1], [-24, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
                backgroundColor: palette.dark_surface,
                border: `1.5px solid ${palette.dark_border}`,
                borderLeft: `6px solid ${palette.dark_accent_2 || palette.dark_accent}`,
                borderRadius: 18,
                padding: isShort ? '22px 24px' : '16px 20px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 16
              }}
            >
              <span
                style={{
                  minWidth: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: palette.dark_bg,
                  color: palette.dark_accent_2 || palette.dark_accent,
                  fontWeight: 800,
                  fontSize: 20,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <VectorIcon name={iconName} size={22} color={palette.dark_accent_2 || palette.dark_accent} />
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: isShort ? 30 : 25, fontWeight: 700, fontFamily: BODY_FONT_FAMILY, color: '#FFFFFF', lineHeight: 1.25 }}>
                  {label}
                </span>
                {sub ? (
                  <span style={{ fontSize: 21, fontFamily: BODY_FONT_FAMILY, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.35 }}>
                    {sub}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const BeforeAfterScene = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const s1 = spring({ frame, fps, config: { damping: 14 } });
  const s2 = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 14 } });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      <KineticText
        text={scene.title || scene.headline || 'Perbandingan Sebelum vs Sesudah'}
        highlightWords={scene.highlight_words || scene.highlightWords || []}
        fontSize={isShort ? 48 : 42}
        lineHeight={1.15}
        color="#FFFFFF"
        accentBg={palette.dark_accent}
        accentInk={palette.dark_accent_ink}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isShort ? '1fr' : '1fr 1fr',
          gap: 18
        }}
      >
        <div
          style={{
            opacity: s1,
            backgroundColor: 'rgba(255,255,255,0.06)',
            border: `2px solid ${palette.dark_border}`,
            borderRadius: 20,
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <VectorIcon name="x" size={20} color={palette.dark_accent_2 || '#EF4444'} />
            <span style={{ fontSize: 18, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, letterSpacing: '0.08em', color: palette.dark_muted || '#CBD5E1' }}>
              {scene.beforeLabel || scene.before_label || 'SEBELUM'}
            </span>
          </div>
          <span style={{ fontSize: isShort ? 32 : 28, fontWeight: 700, fontFamily: BODY_FONT_FAMILY, color: '#E2E8F0', lineHeight: 1.3 }}>
            {scene.beforeText || scene.before_text || 'Proses manual memakan waktu'}
          </span>
        </div>

        <div
          style={{
            opacity: s2,
            backgroundColor: palette.dark_surface,
            border: `2.5px solid ${palette.dark_accent}`,
            borderRadius: 20,
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: `0 18px 36px ${palette.dark_accent}22`
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AnimatedPathIcon
              variant="check"
              size={26}
              startFrame={10}
              color={palette.dark_accent_ink || '#071426'}
              bgColor={palette.dark_accent}
              strokeWidth={3.2}
            />
            <span style={{ fontSize: 18, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, letterSpacing: '0.08em', color: palette.dark_accent }}>
              {scene.afterLabel || scene.after_label || 'SESUDAH'}
            </span>
          </div>
          <span style={{ fontSize: isShort ? 32 : 28, fontWeight: 800, fontFamily: BODY_FONT_FAMILY, color: '#FFFFFF', lineHeight: 1.3 }}>
            {scene.afterText || scene.after_text || 'Terstruktur & siap pakai'}
          </span>
        </div>
      </div>
      {scene.counter ? (
        <MetricCounterCard
          counter={scene.counter}
          icon={scene.icon || 'trending-up'}
          progressPct={scene.progress_pct}
          bars={scene.bars}
          theme={theme}
          isShort={isShort}
        />
      ) : null}
      {scene.noteText ? (
        <div style={{ fontSize: 20, fontWeight: 600, fontFamily: BODY_FONT_FAMILY, color: palette.dark_muted || '#CBD5E1' }}>
          {scene.noteText}
        </div>
      ) : null}
    </div>
  );
};

const StepsFlowScene = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const steps = Array.isArray(scene.steps) ? scene.steps : (Array.isArray(scene.items) ? scene.items : []);
  const capped = steps.slice(0, 4);

  if (scene.type === 'checklist_steps') {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
        <KineticText
          text={scene.title || scene.headline || 'Checklist Siap Pakai'}
          highlightWords={scene.highlight_words || scene.highlightWords || []}
          fontSize={isShort ? 48 : 42}
          lineHeight={1.15}
          color="#FFFFFF"
          accentBg={palette.dark_accent}
          accentInk={palette.dark_accent_ink}
        />
        <AnimatedChecklist items={capped} theme={theme} isShort={isShort} />
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      <KineticText
        text={scene.title || scene.headline || 'Langkah Praktis'}
        highlightWords={scene.highlight_words || scene.highlightWords || []}
        fontSize={isShort ? 48 : 42}
        lineHeight={1.15}
        color="#FFFFFF"
        accentBg={palette.dark_accent}
        accentInk={palette.dark_accent_ink}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {capped.map((st, idx) => {
          const sp = spring({ frame: Math.max(0, frame - idx * 7), fps, config: { damping: 14 } });
          const title = typeof st === 'object' ? (st.title || st.label || '') : String(st);
          const sub = typeof st === 'object' ? (st.sub || st.desc || '') : '';
          return (
            <React.Fragment key={idx}>
              <div
                style={{
                  opacity: sp,
                  transform: `translateY(${interpolate(sp, [0, 1], [18, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
                  backgroundColor: palette.dark_surface,
                  border: `1.5px solid ${palette.dark_accent}66`,
                  borderRadius: 18,
                  padding: isShort ? '20px 24px' : '15px 20px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 18
                }}
              >
                <div
                  style={{
                    minWidth: 48,
                    height: 48,
                    borderRadius: 12,
                    backgroundColor: palette.dark_accent,
                    color: palette.dark_accent_ink,
                    fontSize: 22,
                    fontWeight: 800,
                    fontFamily: HEADING_FONT_FAMILY,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {idx + 1}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: isShort ? 30 : 26, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, color: '#FFFFFF' }}>{title}</span>
                  {sub ? <span style={{ fontSize: 22, fontFamily: BODY_FONT_FAMILY, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.35 }}>{sub}</span> : null}
                </div>
              </div>
              {idx < capped.length - 1 ? (
                <div style={{ paddingLeft: 44, display: 'flex', alignItems: 'center' }}>
                  <AnimatedConnectorLine
                    height={16}
                    width={4}
                    color={palette.dark_accent}
                    startFrame={idx * 7 + 4}
                  />
                </div>
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

const AssetShowcaseScene = ({ scene, theme, isShort, defaultMockupUrl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const pop = spring({ frame, fps, config: { damping: 14 } });
  const mockupSrc = scene.mockupUrl || scene.mockup_url || scene.image_url || defaultMockupUrl || '';

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 22 }}>
      <KineticText
        text={scene.title || scene.headline || 'Tampilan Produk Asli'}
        highlightWords={scene.highlight_words || scene.highlightWords || []}
        fontSize={isShort ? 44 : 38}
        lineHeight={1.15}
        color="#FFFFFF"
        textAlign="center"
        accentBg={palette.dark_accent}
        accentInk={palette.dark_accent_ink}
      />

      {scene.counter ? (
        <div style={{ width: '100%', maxWidth: isShort ? 780 : 680 }}>
          <MetricCounterCard
            counter={scene.counter}
            icon={scene.icon || 'package'}
            progressPct={scene.progress_pct}
            bars={scene.bars}
            theme={theme}
            isShort={isShort}
          />
        </div>
      ) : (
        <div
          style={{
            transform: `scale(${pop})`,
            width: isShort ? 620 : 480,
            height: isShort ? 780 : 520,
            borderRadius: 28,
            border: `4px solid ${palette.dark_accent}`,
            backgroundColor: '#FFFFFF',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            boxShadow: '0 28px 64px rgba(0,0,0,0.48)'
          }}
        >
          {mockupSrc ? (
            <Img src={mockupSrc} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          ) : (
            <div style={{ textAlign: 'center', color: palette.ink, padding: 24, fontFamily: BODY_FONT_FAMILY }}>
              <div style={{ fontSize: 30, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY }}>{scene.docTitle || scene.calloutBadge || 'Preview Aset'}</div>
              <div style={{ fontSize: 20, color: palette.muted, marginTop: 10 }}>
                {scene.calloutText || 'Siap langsung digunakan'}
              </div>
            </div>
          )}
        </div>
      )}

      {scene.calloutText ? (
        <div
          style={{
            backgroundColor: palette.dark_surface,
            border: `1.5px solid ${palette.dark_accent}`,
            color: '#FFFFFF',
            padding: '12px 24px',
            borderRadius: 14,
            fontSize: 24,
            fontWeight: 700,
            fontFamily: BODY_FONT_FAMILY
          }}
        >
          {scene.calloutText}
        </div>
      ) : null}
    </div>
  );
};

const BrandCtaScene = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette, brandName, logoUrl, defaultCtaTitle, tagline } = theme;
  const pop = spring({ frame, fps, config: { damping: 13 } });
  const pulse = interpolate(Math.sin(frame / 9), [-1, 1], [1, 1.03], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 30 }}>
      {logoUrl ? (
        <div
          style={{
            transform: `scale(${pop})`,
            backgroundColor: '#FFFFFF',
            borderRadius: 24,
            padding: 16,
            border: `4px solid ${palette.dark_accent}`,
            boxShadow: '0 20px 50px rgba(0,0,0,0.4)'
          }}
        >
          <Img src={logoUrl} style={{ height: 104, width: 'auto', objectFit: 'contain', display: 'block' }} />
        </div>
      ) : null}

      <div style={{ fontSize: isShort ? 58 : 50, fontWeight: 800, fontFamily: HEADING_FONT_FAMILY, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || brandName}
      </div>

      {(scene.tagline || tagline) ? (
        <div style={{ fontSize: isShort ? 32 : 28, fontWeight: 600, fontFamily: BODY_FONT_FAMILY, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.35 }}>
          {scene.tagline || tagline}
        </div>
      ) : null}

      <div
        style={{
          transform: `scale(${pop * pulse})`,
          backgroundColor: palette.dark_accent,
          color: palette.dark_accent_ink,
          borderRadius: 20,
          padding: '24px 44px',
          fontSize: isShort ? 34 : 30,
          fontWeight: 800,
          fontFamily: HEADING_FONT_FAMILY,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 14,
          boxShadow: `0 18px 40px ${palette.dark_accent}44`
        }}
      >
        <span>{scene.ctaText || scene.cta_text || scene.ctaTitle || defaultCtaTitle}</span>
        <VectorIcon name="arrow-right" size={30} color={palette.dark_accent_ink} strokeWidth={2.8} />
      </div>
    </div>
  );
};

function renderModularBlock(scene, ctx) {
  const type = String(scene?.type || scene?.block_type || 'hook_card').trim();
  switch (type) {
    case 'counter_card':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
          <MetricCounterCard
            counter={scene.counter || { label: scene.title || 'METRIK', from: scene.from ?? 0, to: scene.to ?? 100, format: scene.format || 'number' }}
            icon={scene.icon || 'trending-up'}
            progressPct={scene.progress_pct}
            bars={scene.bars}
            theme={ctx.theme}
            isShort={ctx.isShort}
          />
        </div>
      );
    case 'hook_card':
    case 'hook_kinetic':
      return <HookCardScene scene={scene} {...ctx} />;
    case 'problem_list':
      return <ProblemListScene scene={scene} {...ctx} />;
    case 'before_after':
      return <BeforeAfterScene scene={scene} {...ctx} />;
    case 'steps_flow':
    case 'checklist_steps':
    case 'diagram_flow':
      return <StepsFlowScene scene={scene} {...ctx} />;
    case 'asset_showcase':
    case 'phone_demo_3d':
      return <AssetShowcaseScene scene={scene} {...ctx} />;
    case 'brand_cta':
    case 'outro_cta':
      return <BrandCtaScene scene={scene} {...ctx} />;
    default:
      return <HookCardScene scene={scene} {...ctx} />;
  }
}

export const ExplainerModularV1 = ({
  brandIdentity = {},
  aspectRatio = '9:16',
  captionMode = 'keyword_only',
  scenes = [],
  audioUrl = null,
  defaultMockupUrl = null,
  sfxEnabled = true,
  sfxAssets = undefined,
  backdropVariant = 'grid_glow',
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
    return { ...sc, id: sc.id || `scene_${idx + 1}`, startFrame, durationFrames };
  });

  const hasPerSceneAudio = timeline.some(sc => Boolean(sc.audioUrl));

  return (
    <AbsoluteFill style={{ fontFamily: BODY_FONT_FAMILY }}>
      <BrandBackdrop theme={theme} variant={backdropVariant} />
      {!hasPerSceneAudio && audioUrl ? <Audio src={audioUrl} /> : null}

      {timeline.map((sc, idx) => (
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
              {renderModularBlock(sc, { theme, isShort: safeZone.isShort, defaultMockupUrl })}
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
      ))}

      <BrandHeaderBar theme={theme} safeZone={safeZone} />
    </AbsoluteFill>
  );
};
