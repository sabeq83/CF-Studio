import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { createTikTokStyleCaptions } from '@remotion/captions';
import { HEADING_FONT_FAMILY } from './BrandChrome';

const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'atau',
  'pada', 'saat', 'jika', 'bila', 'agar', 'karena', 'jadi', 'juga', 'masih',
  'sudah', 'belum', 'bisa', 'dapat', 'lebih', 'tapi', 'cuma', 'hanya', 'lewat',
  'akan', 'tidak', 'bukan', 'tiap', 'setiap', 'semua', 'saja', 'seperti', 'kamu'
]);

function normToken(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function toOfficialCaptions(captions = [], words = []) {
  if (Array.isArray(captions) && captions.length > 0) {
    return captions;
  }
  if (!Array.isArray(words) || words.length === 0) {
    return [];
  }
  return words
    .map((w, idx) => {
      const cleanWord = String(w?.word ?? w?.text ?? '').trim();
      if (!cleanWord) return null;
      const startMs = Math.max(0, Math.round(Number(w.startSec ?? 0) * 1000));
      const endMs = Math.max(startMs + 50, Math.round(Number(w.endSec ?? (w.startSec || 0) + 0.2) * 1000));
      return {
        text: idx === 0 ? cleanWord : ` ${cleanWord}`,
        startMs,
        endMs,
        timestampMs: Math.round((startMs + endMs) / 2),
        confidence: 1
      };
    })
    .filter(Boolean);
}

export const SubtitlePill = ({
  words = [],
  captions = [],
  sceneStartSec = 0,
  safeZone,
  theme,
  captionMode = 'keyword_only',
  displayKeywords = []
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const hasWords = Array.isArray(words) && words.length > 0;
  const hasCaptions = Array.isArray(captions) && captions.length > 0;

  if (captionMode === 'off' || (!hasWords && !hasCaptions)) {
    return null;
  }

  const { palette } = theme;
  const nowSec = sceneStartSec + frame / fps;
  const nowMs = nowSec * 1000;
  const bottomInset = safeZone?.isShort ? Math.max(190, (safeZone.bottom || 225) - 20) : 56;

  if (captionMode === 'keyword_only') {
    const manualSet = new Set((displayKeywords || []).map(normToken).filter(Boolean));
    const sourceWords = hasWords
      ? words
      : toOfficialCaptions(captions, words).map((c) => ({
          word: String(c.text || '').trim(),
          startSec: Number(c.startMs || 0) / 1000,
          endSec: Number(c.endMs || 0) / 1000
        }));

    let kwWords = sourceWords.filter((w) => {
      const n = normToken(w.word);
      if (manualSet.size > 0) {
        return [...manualSet].some((k) => n.includes(k) || k.includes(n));
      }
      return n.length >= 4 && !STOPWORDS.has(n);
    });
    if (kwWords.length === 0) {
      kwWords = sourceWords.slice(0, 3);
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
          pointerEvents: 'none',
          fontFamily: HEADING_FONT_FAMILY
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
                  fontFamily: HEADING_FONT_FAMILY,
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

  // full_caption mode powered by @remotion/captions createTikTokStyleCaptions
  const officialCaptions = toOfficialCaptions(captions, words);
  const { pages } = createTikTokStyleCaptions({
    captions: officialCaptions,
    combineTokensWithinMilliseconds: 1150
  });

  if (!Array.isArray(pages) || pages.length === 0) return null;

  const currentPage =
    pages.find((pg) => nowMs >= pg.startMs - 50 && nowMs <= pg.startMs + pg.durationMs + 120)
    || [...pages].reverse().find((pg) => nowMs >= pg.startMs - 50)
    || pages[0];

  if (!currentPage) return null;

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
        pointerEvents: 'none',
        fontFamily: HEADING_FONT_FAMILY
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
        {currentPage.tokens.map((tok, i) => {
          const isActive = nowMs >= tok.fromMs - 40 && nowMs <= tok.toMs + 80;
          const cleanLabel = String(tok.text || '').trim();
          if (!cleanLabel) return null;
          return (
            <span
              key={`${cleanLabel}-${i}`}
              style={{
                fontFamily: HEADING_FONT_FAMILY,
                fontSize: safeZone?.isShort ? 34 : 28,
                fontWeight: 800,
                lineHeight: 1.25,
                color: isActive ? palette.dark_accent_ink : '#FFFFFF',
                backgroundColor: isActive ? palette.dark_accent : 'transparent',
                padding: '3px 9px',
                borderRadius: 8
              }}
            >
              {cleanLabel}
            </span>
          );
        })}
      </div>
    </div>
  );
};
