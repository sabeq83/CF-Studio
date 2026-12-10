import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { HEADING_FONT_FAMILY } from './BrandChrome';

function normalizeWord(word) {
  return String(word || '')
    .toLowerCase()
    .replace(/[^a-z0-9%]/g, '');
}

export const KineticText = ({
  text = '',
  highlightWords = [],
  fontSize = 66,
  lineHeight = 1.12,
  staggerFrames = 3,
  color = '#FFFFFF',
  accentBg = '#23C1E8',
  accentInk = '#071426',
  textAlign = 'left',
  maxWidth = '100%',
  style = {}
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const highlightSet = new Set(
    (Array.isArray(highlightWords) ? highlightWords : [highlightWords])
      .map(normalizeWord)
      .filter(Boolean)
  );

  if (words.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: textAlign === 'center' ? 'center' : 'flex-start',
        gap: '8px 14px',
        maxWidth,
        fontFamily: HEADING_FONT_FAMILY,
        fontSize,
        fontWeight: 800,
        lineHeight,
        letterSpacing: '-0.025em',
        color,
        ...style
      }}
    >
      {words.map((word, idx) => {
        const localFrame = Math.max(0, frame - idx * staggerFrames);
        const pop = spring({
          frame: localFrame,
          fps,
          config: { damping: 13, stiffness: 175 }
        });
        const translateY = interpolate(pop, [0, 1], [24, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp'
        });
        const scale = interpolate(pop, [0, 1], [0.92, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp'
        });

        const norm = normalizeWord(word);
        const isHighlighted = Boolean(norm && highlightSet.has(norm));

        return (
          <span
            key={`${word}-${idx}`}
            style={{
              display: 'inline-block',
              opacity: pop,
              transform: `translateY(${translateY.toFixed(1)}px) scale(${scale.toFixed(3)})`,
              ...(isHighlighted
                ? {
                    backgroundColor: accentBg,
                    color: accentInk,
                    padding: '2px 16px',
                    borderRadius: 14
                  }
                : null)
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};
