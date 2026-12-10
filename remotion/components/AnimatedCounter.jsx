import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BODY_FONT_FAMILY, HEADING_FONT_FAMILY } from './BrandChrome';

function formatGroupedInteger(n) {
  return Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatCounterValue(value, { format = 'number', prefix = '', suffix = '' } = {}) {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  const cleanFormat = String(format || 'number').trim().toLowerCase();
  const sign = num < 0 ? '-' : '';

  let body = '';
  if (cleanFormat === 'idr' || cleanFormat === 'currency') {
    body = `${sign}Rp${formatGroupedInteger(num)}`;
  } else if (cleanFormat === 'percent') {
    body = `${Math.round(num)}%`;
  } else {
    body = `${sign}${formatGroupedInteger(num)}`;
  }

  return `${prefix || ''}${body}${suffix || ''}`;
}

export const AnimatedCounter = ({
  from = 0,
  to = 100,
  format = 'number',
  prefix = '',
  suffix = '',
  startFrame = 4,
  endFrame = 34,
  fontSize = 68,
  color = '#FFFFFF',
  style = {}
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const start = Number(startFrame) || 0;
  const end = Math.max(start + 6, Number(endFrame) || 34);
  const linearT = interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });
  const springT = spring({
    frame: Math.max(0, frame - start),
    fps,
    config: { damping: 18, stiffness: 120 }
  });
  const blendedT = interpolate(
    linearT * 0.45 + Math.min(1, springT) * 0.55,
    [0, 1],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const currentVal = interpolate(blendedT, [0, 1], [Number(from) || 0, Number(to) || 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  return (
    <span
      style={{
        fontFamily: HEADING_FONT_FAMILY,
        fontSize,
        fontWeight: 800,
        letterSpacing: '-0.03em',
        lineHeight: 1.05,
        color,
        fontVariantNumeric: 'tabular-nums',
        ...style
      }}
    >
      {formatCounterValue(currentVal, { format, prefix, suffix })}
    </span>
  );
};

export const AnimatedMiniBarChart = ({
  bars = [],
  theme,
  height = 170,
  startFrame = 6
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = theme?.palette || {};
  const list = Array.isArray(bars) ? bars.slice(0, 6) : [];
  if (list.length === 0) return null;

  const maxVal = Math.max(
    1,
    ...list.map((b) => (typeof b === 'object' ? Math.abs(Number(b.value || b.pct || 0)) : Math.abs(Number(b) || 0)))
  );

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 14,
        height: height + 54,
        paddingTop: 18,
        fontFamily: BODY_FONT_FAMILY
      }}
    >
      {list.map((b, idx) => {
        const label = typeof b === 'object' ? (b.label || `#${idx + 1}`) : `#${idx + 1}`;
        const rawVal = typeof b === 'object' ? Number(b.value || b.pct || 0) : Number(b) || 0;
        const barColor = (typeof b === 'object' && b.color)
          ? b.color
          : (idx === list.length - 1 ? (palette.dark_accent || '#23C1E8') : `${palette.dark_accent || '#23C1E8'}88`);

        const sp = spring({
          frame: Math.max(0, frame - startFrame - idx * 4),
          fps,
          config: { damping: 14, stiffness: 150 }
        });
        const targetPx = Math.max(16, Math.round((Math.abs(rawVal) / maxVal) * height));
        const currentPx = Math.round(interpolate(sp, [0, 1], [6, targetPx], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp'
        }));

        return (
          <div
            key={idx}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 8,
              height: '100%'
            }}
          >
            <span
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: '#FFFFFF',
                opacity: sp
              }}
            >
              {typeof b === 'object' && b.display ? b.display : rawVal}
            </span>
            <div
              style={{
                width: '100%',
                maxWidth: 72,
                height: currentPx,
                borderRadius: '12px 12px 6px 6px',
                backgroundColor: barColor,
                border: `1.5px solid ${palette.dark_accent || '#23C1E8'}`
              }}
            />
            <span
              style={{
                fontSize: 16,
                fontWeight: 700,
                color: palette.dark_muted || '#CBD5E1',
                textAlign: 'center',
                lineHeight: 1.2
              }}
            >
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
};
