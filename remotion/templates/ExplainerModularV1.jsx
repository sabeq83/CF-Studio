import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandBackdrop, BrandHeaderBar, extractBrandTheme, resolveSafeZone } from '../components/BrandChrome';
import { SubtitlePill } from '../components/SubtitlePill';

const FONT_STACK = '"Plus Jakarta Sans", "Avenir Next", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const HookCardScene = ({ scene, theme, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = theme;
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 150 } });
  const titleText = scene.headline || scene.title || 'Judul Utama Video';
  const subText = scene.subheadline || scene.subtitle || '';
  const eyebrow = scene.eyebrow || scene.kicker || '';
  const highlightWord = scene.highlightWord || scene.highlight_word || '';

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
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            transform: `scale(${pop})`
          }}
        >
          {eyebrow}
        </div>
      ) : null}

      <div
        style={{
          opacity: pop,
          transform: `translateY(${interpolate(pop, [0, 1], [36, 0])}px)`,
          fontSize: isShort ? 72 : 60,
          fontWeight: 900,
          lineHeight: 1.1,
          color: '#FFFFFF',
          letterSpacing: '-0.025em'
        }}
      >
        {titleText}
        {highlightWord ? (
          <span
            style={{
              display: 'inline-block',
              marginLeft: 14,
              padding: '2px 18px',
              borderRadius: 16,
              backgroundColor: palette.dark_accent,
              color: palette.dark_accent_ink
            }}
          >
            {highlightWord}
          </span>
        ) : null}
      </div>

      {subText ? (
        <div
          style={{
            opacity: interpolate(frame, [6, 18], [0, 1], { extrapolateRight: 'clamp' }),
            fontSize: isShort ? 34 : 30,
            lineHeight: 1.4,
            fontWeight: 600,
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
      <div style={{ fontSize: isShort ? 50 : 44, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.16 }}>
        {scene.title || scene.headline || 'Masalah Yang Sering Terjadi'}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.slice(0, 4).map((item, idx) => {
          const itemSpring = spring({ frame: Math.max(0, frame - idx * 6), fps, config: { damping: 14 } });
          const label = typeof item === 'object' ? (item.title || item.label || item.text || '') : String(item);
          const sub = typeof item === 'object' ? (item.sub || item.desc || '') : '';
          return (
            <div
              key={idx}
              style={{
                opacity: itemSpring,
                transform: `translateX(${interpolate(itemSpring, [0, 1], [-24, 0])}px)`,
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
                  minWidth: 42,
                  height: 42,
                  borderRadius: 10,
                  backgroundColor: palette.dark_bg,
                  color: palette.dark_accent,
                  fontWeight: 800,
                  fontSize: 20,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                0{idx + 1}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: isShort ? 30 : 25, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.25 }}>
                  {label}
                </span>
                {sub ? (
                  <span style={{ fontSize: 21, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.35 }}>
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
      <div style={{ fontSize: isShort ? 48 : 42, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || 'Perbandingan Sebelum vs Sesudah'}
      </div>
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
          <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.08em', color: palette.dark_muted || '#CBD5E1' }}>
            {scene.beforeLabel || scene.before_label || 'SEBELUM'}
          </span>
          <span style={{ fontSize: isShort ? 32 : 28, fontWeight: 700, color: '#E2E8F0', lineHeight: 1.3 }}>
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
          <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.08em', color: palette.dark_accent }}>
            {scene.afterLabel || scene.after_label || 'SESUDAH'}
          </span>
          <span style={{ fontSize: isShort ? 32 : 28, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.3 }}>
            {scene.afterText || scene.after_text || 'Terstruktur & siap pakai'}
          </span>
        </div>
      </div>
      {scene.noteText ? (
        <div style={{ fontSize: 20, fontWeight: 600, color: palette.dark_muted || '#CBD5E1' }}>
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

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
      <div style={{ fontSize: isShort ? 48 : 42, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || 'Langkah Praktis'}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {steps.slice(0, 4).map((st, idx) => {
          const sp = spring({ frame: Math.max(0, frame - idx * 7), fps, config: { damping: 14 } });
          const title = typeof st === 'object' ? (st.title || st.label || '') : String(st);
          const sub = typeof st === 'object' ? (st.sub || st.desc || '') : '';
          return (
            <div
              key={idx}
              style={{
                opacity: sp,
                transform: `translateY(${interpolate(sp, [0, 1], [18, 0])}px)`,
                backgroundColor: palette.dark_surface,
                border: `1.5px solid ${palette.dark_accent}66`,
                borderRadius: 18,
                padding: isShort ? '22px 24px' : '16px 20px',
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
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {idx + 1}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: isShort ? 30 : 26, fontWeight: 800, color: '#FFFFFF' }}>{title}</span>
                {sub ? <span style={{ fontSize: 22, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.35 }}>{sub}</span> : null}
              </div>
            </div>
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
      <div style={{ fontSize: isShort ? 44 : 38, fontWeight: 800, color: '#FFFFFF', textAlign: 'center', lineHeight: 1.15 }}>
        {scene.title || scene.headline || 'Tampilan Produk Asli'}
      </div>
      <div
        style={{
          transform: `scale(${pop})`,
          width: isShort ? 620 : 480,
          height: isShort ? 820 : 540,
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
          <div style={{ textAlign: 'center', color: palette.ink, padding: 24 }}>
            <div style={{ fontSize: 30, fontWeight: 800 }}>{scene.docTitle || scene.calloutBadge || 'Preview Aset'}</div>
            <div style={{ fontSize: 20, color: palette.muted, marginTop: 10 }}>
              {scene.calloutText || 'Siap langsung digunakan'}
            </div>
          </div>
        )}
      </div>
      {scene.calloutText ? (
        <div
          style={{
            backgroundColor: palette.dark_surface,
            border: `1.5px solid ${palette.dark_accent}`,
            color: '#FFFFFF',
            padding: '12px 24px',
            borderRadius: 14,
            fontSize: 24,
            fontWeight: 700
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
  const pulse = interpolate(Math.sin(frame / 9), [-1, 1], [1, 1.03]);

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

      <div style={{ fontSize: isShort ? 58 : 50, fontWeight: 900, color: '#FFFFFF', lineHeight: 1.15 }}>
        {scene.title || scene.headline || brandName}
      </div>

      {(scene.tagline || tagline) ? (
        <div style={{ fontSize: isShort ? 32 : 28, fontWeight: 600, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.35 }}>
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
          boxShadow: `0 18px 40px ${palette.dark_accent}44`
        }}
      >
        {scene.ctaText || scene.cta_text || scene.ctaTitle || defaultCtaTitle} -&gt;
      </div>
    </div>
  );
};

function renderModularBlock(scene, ctx) {
  const type = String(scene?.type || scene?.block_type || 'hook_card').trim();
  switch (type) {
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
    return { ...sc, id: sc.id || `scene_${idx + 1}`, startFrame, durationFrames };
  });

  const hasPerSceneAudio = timeline.some(sc => Boolean(sc.audioUrl));

  return (
    <AbsoluteFill style={{ fontFamily: FONT_STACK }}>
      <BrandBackdrop theme={theme} />
      {!hasPerSceneAudio && audioUrl ? <Audio src={audioUrl} /> : null}
      <BrandHeaderBar theme={theme} safeZone={safeZone} />

      {timeline.map((sc) => (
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
            {renderModularBlock(sc, { theme, isShort: safeZone.isShort, defaultMockupUrl })}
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
      ))}
    </AbsoluteFill>
  );
};
