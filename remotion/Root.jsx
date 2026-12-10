import React from 'react';
import { Composition } from 'remotion';
import { GarliBeeExplainer } from './templates/GarliBeeExplainer';
import { ExplainerModularV1 } from './templates/ExplainerModularV1';
import { HybridClipOverlayV1 } from './templates/HybridClipOverlayV1';
import { ProductQuickSpecV1 } from './templates/ProductQuickSpecV1';

function calculateModularMetadata({ props }) {
  const ar = props?.aspectRatio === '4:5'
    ? { width: 1080, height: 1350 }
    : { width: 1080, height: 1920 };
  const fps = Number(props?.fps) > 0 ? Number(props.fps) : 30;
  let durationInFrames = Number(props?.totalFrames) > 0 ? Math.round(Number(props.totalFrames)) : 0;

  if (!durationInFrames) {
    const items = Array.isArray(props?.scenes) && props.scenes.length > 0
      ? props.scenes
      : (Array.isArray(props?.clips) ? props.clips : []);
    durationInFrames = items.reduce(
      (sum, item) => sum + (Number(item?.durationFrames) || Math.max(45, Math.round(Number(item?.durationSec || item?.duration_sec || 4) * fps))),
      0
    );
  }

  return {
    width: ar.width,
    height: ar.height,
    fps,
    durationInFrames: Math.max(60, durationInFrames || 450)
  };
}

export const RemotionRoot = () => {
  return (
    <>
      {/* Legacy composition kept 100% backward-compatible */}
      <Composition
        id="GarliBeeExplainer"
        component={GarliBeeExplainer}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          audioUrl: null,
          themeColor: '#F59E0B',
          hookTitle: 'Makan enak?',
          hookHighlight: 'Boleh banget.',
          hookSubtitle: 'Makan enak itu hak semua orang.',
          brandName: 'GarliBee',
          packSize: 'Kemasan 300 Gram',
          ctaText: 'Cek Keranjang',
          disclaimer: 'Pangan olahan, bukan obat.'
        }}
      />

      {/* Gelombang 3: Modular Multi-Brand Compositions (9:16 & 4:5) */}
      <Composition
        id="ExplainerModularV1"
        component={ExplainerModularV1}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        calculateMetadata={calculateModularMetadata}
        defaultProps={{
          brandIdentity: {},
          aspectRatio: '9:16',
          captionMode: 'keyword_only',
          scenes: [],
          audioUrl: null,
          defaultMockupUrl: null,
          totalFrames: 450,
          sfxEnabled: true
        }}
      />

      <Composition
        id="HybridClipOverlayV1"
        component={HybridClipOverlayV1}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        calculateMetadata={calculateModularMetadata}
        defaultProps={{
          brandIdentity: {},
          aspectRatio: '9:16',
          captionMode: 'keyword_only',
          scenes: [],
          clips: [],
          audioUrl: null,
          totalFrames: 450,
          sfxEnabled: true
        }}
      />

      <Composition
        id="ProductQuickSpecV1"
        component={ProductQuickSpecV1}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        calculateMetadata={calculateModularMetadata}
        defaultProps={{
          brandIdentity: {},
          aspectRatio: '9:16',
          captionMode: 'keyword_only',
          scenes: [],
          audioUrl: null,
          defaultMockupUrl: null,
          totalFrames: 450,
          sfxEnabled: true
        }}
      />
    </>
  );
};
