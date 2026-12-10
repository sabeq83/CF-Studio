import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'atau',
  'pada', 'saat', 'jika', 'bila', 'agar', 'karena', 'jadi', 'juga', 'masih',
  'sudah', 'belum', 'bisa', 'dapat', 'lebih', 'tapi', 'cuma', 'hanya', 'lewat',
  'akan', 'tidak', 'bukan', 'tiap', 'setiap', 'semua', 'saja', 'seperti', 'kamu'
]);

function normToken(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function chunkWords(words, chunkSize = 4) {
  const chunks = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize));
  }
  return chunks;
}

export const SubtitlePill = ({
  words = [],
  sceneStartSec = 0,
  safeZone,
  theme,
  captionMode = 'keyword_only',
  displayKeywords = []
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (captionMode === 'off' || !Array.isArray(words) || words.length === 0) {
    return null;
  }

  const { palette } = theme;
  const nowSec = sceneStartSec + frame / fps;
  const bottomInset = safeZone?.isShort ? Math.max(190, (safeZone.bottom || 225) - 20) : 56;

  if (captionMode === 'keyword_only') {
    const manualSet = new Set((displayKeywords || []).map(normToken).filter(Boolean));
    let kwWords = words.filter((w) => {
      const n = normToken(w.word);
      if (manualSet.size > 0) {
        return [...manualSet].some((k) => n.includes(k) || k.includes(n));
      }
      return n.length >= 4 && !STOPWORDS.has(n);
    });
    if (kwWords.length === 0) {
      kwWords = words.slice(0, 3);
    }
    const visibleKws = kwWords.slice(0, 4);

    let activeIdx = -1;
    for (let i = 0; i < visibleKws.length; i++) {
      if (nowSec >= visibleKws[i].startSec - 0.05) {
        activeIdx = i;
      }
    }

    return (
      <div
        style={{
          position: 'absolute',
          left: safeZone?.side || 60,
          right: safeZone?.side || 60,
          bottom: bottomInset,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          pointerEvents: 'none'
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '6px 8px',
            backgroundColor: `${palette.dark_bg}E8`,
            border: `2px solid ${palette.dark_accent}88`,
            borderRadius: 18,
            padding: '10px 18px',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.36)'
          }}
        >
          {visibleKws.map((w, i) => {
            const isActive = i === activeIdx;
            const isPassed = activeIdx >= 0 && i < activeIdx;
            return (
              <span
                key={`${w.word}-${i}`}
                style={{
                  fontSize: safeZone?.isShort ? 36 : 30,
                  fontWeight: 800,
                  lineHeight: 1.2,
                  color: isActive ? palette.dark_accent_ink : isPassed ? palette.dark_accent : '#FFFFFF',
                  backgroundColor: isActive ? palette.dark_accent : 'transparent',
                  padding: '4px 12px',
                  borderRadius: 10,
                  letterSpacing: '-0.015em'
                }}
              >
                {String(w.word || '').replace(/[.,!?]+$/g, '')}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  // full_caption mode (4-word progressive chunks)
  const chunks = chunkWords(words, 4);
  const currentChunk =
    chunks.find(
      (chunk) => nowSec >= chunk[0].startSec - 0.05 && nowSec <= chunk[chunk.length - 1].endSec + 0.12
    ) || chunks[chunks.length - 1];

  if (!currentChunk) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: safeZone?.side || 60,
        right: safeZone?.side || 60,
        bottom: bottomInset,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        pointerEvents: 'none'
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '4px 8px',
          backgroundColor: `${palette.dark_bg}E8`,
          border: `1.5px solid ${palette.dark_border}`,
          borderRadius: 18,
          padding: '10px 18px',
          boxShadow: '0 12px 28px rgba(0, 0, 0, 0.36)'
        }}
      >
        {currentChunk.map((w, i) => {
          const isActive = nowSec >= w.startSec - 0.04 && nowSec <= w.endSec + 0.08;
          return (
            <span
              key={`${w.word}-${i}`}
              style={{
                fontSize: safeZone?.isShort ? 34 : 28,
                fontWeight: 800,
                lineHeight: 1.25,
                color: isActive ? palette.dark_accent_ink : '#FFFFFF',
                backgroundColor: isActive ? palette.dark_accent : 'transparent',
                padding: '3px 9px',
                borderRadius: 8
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};
