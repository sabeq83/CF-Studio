import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BODY_FONT_FAMILY, HEADING_FONT_FAMILY } from './BrandChrome';
import { AnimatedCounter, AnimatedMiniBarChart } from './AnimatedCounter';
import { AnimatedPathIcon, VectorIcon } from './VectorIcon';

export const GlassCard = ({
  children,
  theme,
  borderColor = '',
  padding = '24px 28px',
  borderRadius = 22,
  style = {}
}) => {
  const palette = theme?.palette || {};
  return (
    <div
      style={{
        backgroundColor: `${palette.dark_surface || '#112947'}CC`,
        backdropFilter: 'blur(14px)',
        border: `2px solid ${borderColor || palette.dark_border || '#25456B'}`,
        borderRadius,
        padding,
        boxShadow: '0 20px 48px rgba(0, 0, 0, 0.36)',
        fontFamily: BODY_FONT_FAMILY,
        ...style
      }}
    >
      {children}
    </div>
  );
};

export const MetricBadge = ({
  label = '',
  icon = 'sparkles',
  theme,
  tone = 'accent'
}) => {
  const palette = theme?.palette || {};
  const isAccent = tone === 'accent';
  const bg = isAccent ? (palette.dark_accent || '#23C1E8') : (palette.dark_surface || '#112947');
  const fg = isAccent ? (palette.dark_accent_ink || '#071426') : '#FFFFFF';

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        backgroundColor: bg,
        color: fg,
        border: `1.5px solid ${palette.dark_accent || '#23C1E8'}`,
        borderRadius: 999,
        padding: '8px 16px',
        fontFamily: HEADING_FONT_FAMILY,
        fontSize: 18,
        fontWeight: 800
      }}
    >
      <VectorIcon name={icon} size={18} color={fg} />
      <span>{label}</span>
    </div>
  );
};

export const AnimatedProgressBar = ({
  percent = 80,
  label = '',
  theme,
  startFrame = 6,
  endFrame = 36,
  height = 18
}) => {
  const frame = useCurrentFrame();
  const palette = theme?.palette || {};
  const targetPct = Math.max(0, Math.min(100, Number(percent) || 0));
  const currentPct = interpolate(frame, [startFrame, endFrame], [0, targetPct], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8, fontFamily: BODY_FONT_FAMILY }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 20, fontWeight: 700, color: palette.dark_muted || '#CBD5E1' }}>
          {label || 'Progres'}
        </span>
        <span
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: palette.dark_accent || '#23C1E8',
            fontFamily: HEADING_FONT_FAMILY,
            fontVariantNumeric: 'tabular-nums'
          }}
        >
          {Math.round(currentPct)}%
        </span>
      </div>
      <div
        style={{
          width: '100%',
          height,
          borderRadius: 999,
          backgroundColor: `${palette.dark_bg || '#08182E'}CC`,
          border: `1.5px solid ${palette.dark_border || '#25456B'}`,
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            width: `${currentPct}%`,
            height: '100%',
            borderRadius: 999,
            background: `linear-gradient(90deg, ${palette.dark_accent || '#23C1E8'}, ${palette.dark_accent_2 || palette.dark_accent || '#23C1E8'})`
          }}
        />
      </div>
    </div>
  );
};

export const AnimatedChecklist = ({
  items = [],
  theme,
  isShort = true,
  staggerFrames = 6
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = theme?.palette || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontFamily: BODY_FONT_FAMILY }}>
      {(Array.isArray(items) ? items : []).slice(0, 5).map((item, idx) => {
        const start = idx * staggerFrames;
        const sp = spring({
          frame: Math.max(0, frame - start),
          fps,
          config: { damping: 14, stiffness: 165 }
        });
        const label = typeof item === 'object' ? (item.title || item.label || item.text || '') : String(item);
        const sub = typeof item === 'object' ? (item.sub || item.desc || '') : '';
        return (
          <div
            key={idx}
            style={{
              opacity: sp,
              transform: `translateY(${interpolate(sp, [0, 1], [16, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
              backgroundColor: `${palette.dark_surface || '#112947'}E6`,
              border: `1.5px solid ${(palette.dark_accent || '#23C1E8')}66`,
              borderRadius: 18,
              padding: isShort ? '18px 22px' : '14px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 16
            }}
          >
            <AnimatedPathIcon
              variant="check"
              size={38}
              startFrame={start + 2}
              color={palette.dark_accent_ink || '#071426'}
              bgColor={palette.dark_accent || '#23C1E8'}
              strokeWidth={3.2}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: isShort ? 28 : 24, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.25 }}>
                {label}
              </span>
              {sub ? (
                <span style={{ fontSize: 20, color: palette.dark_muted || '#CBD5E1', lineHeight: 1.3 }}>
                  {sub}
                </span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const MetricCounterCard = ({
  counter = {},
  icon = 'trending-up',
  progressPct = null,
  bars = null,
  theme,
  isShort = true
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = theme?.palette || {};
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 155 } });

  return (
    <GlassCard
      theme={theme}
      borderColor={palette.dark_accent}
      padding={isShort ? '28px 32px' : '22px 26px'}
      style={{
        opacity: pop,
        transform: `scale(${interpolate(pop, [0, 1], [0.94, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })})`,
        display: 'flex',
        flexDirection: 'column',
        gap: 18
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
        <span
          style={{
            fontSize: isShort ? 22 : 19,
            fontWeight: 800,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            color: palette.dark_accent || '#23C1E8',
            fontFamily: HEADING_FONT_FAMILY
          }}
        >
          {counter.label || 'METRIK UTAMA'}
        </span>
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            backgroundColor: `${palette.dark_accent || '#23C1E8'}24`,
            border: `1.5px solid ${palette.dark_accent || '#23C1E8'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <VectorIcon name={counter.icon || icon} size={24} color={palette.dark_accent || '#23C1E8'} />
        </div>
      </div>

      <AnimatedCounter
        from={counter.from ?? 0}
        to={counter.to ?? 100}
        format={counter.format || 'number'}
        prefix={counter.prefix || ''}
        suffix={counter.suffix || ''}
        fontSize={isShort ? 74 : 62}
        color="#FFFFFF"
      />

      {progressPct !== null && progressPct !== undefined ? (
        <AnimatedProgressBar
          percent={Number(progressPct)}
          label={counter.progressLabel || 'Capaian'}
          theme={theme}
        />
      ) : null}

      {Array.isArray(bars) && bars.length > 0 ? (
        <AnimatedMiniBarChart bars={bars} theme={theme} height={isShort ? 150 : 120} />
      ) : null}
    </GlassCard>
  );
};

export const TerminalMockup = ({
  title = 'log-sistem',
  lines = [],
  theme,
  isShort = true
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = theme?.palette || {};

  return (
    <GlassCard theme={theme} borderColor={palette.dark_border} padding="18px 22px">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: '#EF4444' }} />
        <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: '#F59E0B' }} />
        <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: '#10B981' }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: palette.dark_muted || '#CBD5E1', marginLeft: 8 }}>
          {title}
        </span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(Array.isArray(lines) ? lines : []).slice(0, 5).map((ln, idx) => {
          const sp = spring({
            frame: Math.max(0, frame - idx * 5),
            fps,
            config: { damping: 16 }
          });
          return (
            <div
              key={idx}
              style={{
                opacity: sp,
                fontSize: isShort ? 22 : 19,
                fontWeight: 600,
                color: '#E2E8F0',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace'
              }}
            >
              {String(ln)}
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
};
