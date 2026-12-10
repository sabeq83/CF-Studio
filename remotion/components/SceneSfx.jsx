import React from 'react';
import { Audio, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { useAudioData, visualizeAudio } from '@remotion/media-utils';

export const DEFAULT_SFX_ASSETS = Object.freeze({
  whoosh: '/assets/sfx/whoosh.wav',
  pop: '/assets/sfx/pop.wav',
  ding: '/assets/sfx/ding.wav',
  click: '/assets/sfx/click.wav'
});

export function resolveSfxSrc(name, sfxAssets = {}) {
  const custom = sfxAssets && typeof sfxAssets === 'object' ? sfxAssets[name] : '';
  return custom || DEFAULT_SFX_ASSETS[name] || '';
}

/**
 * Resolves automatic deterministic SFX cues for a modular scene.
 * Kept at low volume (0.22 - 0.26) so voice-over stays clear.
 */
export function buildSceneSfxCues({
  scene = {},
  sceneIndex = 0,
  durationFrames = 90,
  fps = 30
} = {}) {
  const cues = [];
  const type = String(scene.overlay_type || scene.overlayType || scene.type || scene.block_type || '').trim().toLowerCase();
  const safeDuration = Math.max(12, Number(durationFrames) || 90);

  // Scene transition whoosh on 2nd+ scene
  if (sceneIndex > 0) {
    cues.push({
      key: 'whoosh',
      name: 'whoosh',
      from: 0,
      durationInFrames: Math.min(safeDuration, Math.max(8, Math.round(fps * 0.35))),
      volume: 0.22
    });
  }

  // Positive confirmation chime on CTA or counter finish
  if (type === 'brand_cta' || type === 'outro_cta') {
    const ctaDelay = Math.min(Math.max(0, safeDuration - 14), 4);
    cues.push({
      key: 'ding_cta',
      name: 'ding',
      from: ctaDelay,
      durationInFrames: Math.min(safeDuration - ctaDelay, Math.max(10, Math.round(fps * 0.45))),
      volume: 0.25
    });
    return cues;
  }

  if (scene.counter && typeof scene.counter === 'object') {
    const finishFrame = Math.min(
      Math.max(0, safeDuration - 12),
      Math.max(6, Math.round(fps * 0.95))
    );
    cues.push({
      key: 'ding_counter',
      name: 'ding',
      from: finishFrame,
      durationInFrames: Math.min(safeDuration - finishFrame, Math.max(10, Math.round(fps * 0.45))),
      volume: 0.24
    });
  }

  // Soft click cues for checklists, steps, or problem items
  if (type === 'steps_flow' || type === 'checklist_steps' || type === 'diagram_flow' || type === 'problem_list' || type === 'spec_grid' || type === 'application_list') {
    const maxClicks = Math.min(3, safeDuration >= 36 ? 3 : 2);
    for (let i = 0; i < maxClicks; i++) {
      const start = 4 + i * 7;
      if (start + 4 < safeDuration) {
        cues.push({
          key: `click_${i}`,
          name: 'click',
          from: start,
          durationInFrames: Math.min(safeDuration - start, Math.max(4, Math.round(fps * 0.15))),
          volume: 0.22
        });
      }
    }
    return cues;
  }

  // Soft pop on card / chip / phone_frame entrance
  if (type !== 'none' || scene.top_chip || scene.topChip || scene.chips) {
    const popStart = Math.min(Math.max(0, safeDuration - 8), 3);
    cues.push({
      key: 'pop_card',
      name: 'pop',
      from: popStart,
      durationInFrames: Math.min(safeDuration - popStart, Math.max(6, Math.round(fps * 0.2))),
      volume: 0.23
    });
  }

  return cues;
}

export const SceneSfx = ({
  scene = {},
  sceneIndex = 0,
  durationFrames = 90,
  sfxEnabled = true,
  sfxAssets = DEFAULT_SFX_ASSETS
}) => {
  const { fps } = useVideoConfig();

  const perSceneToggle = scene.sfx_enabled ?? scene.sfxEnabled;
  if (sfxEnabled === false || perSceneToggle === false) {
    return null;
  }

  const cues = buildSceneSfxCues({ scene, sceneIndex, durationFrames, fps });
  if (cues.length === 0) return null;

  return (
    <>
      {cues.map((cue) => {
        const src = resolveSfxSrc(cue.name, sfxAssets);
        if (!src) return null;
        return (
          <Sequence key={cue.key} from={cue.from} durationInFrames={cue.durationInFrames}>
            <Audio src={src} volume={cue.volume} />
          </Sequence>
        );
      })}
    </>
  );
};

const AudioReactiveBarsInner = ({
  audioUrl,
  barColor = '#23C1E8',
  barCount = 16,
  height = 40
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const audioData = useAudioData(audioUrl);

  if (!audioData) {
    return null;
  }

  const samples = visualizeAudio({
    fps,
    frame,
    audioData,
    numberOfSamples: barCount
  });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        gap: 5,
        height
      }}
    >
      {samples.map((amp, idx) => {
        const barH = Math.max(6, Math.round(Math.min(1, amp * 2.4) * height));
        return (
          <div
            key={idx}
            style={{
              width: 6,
              height: barH,
              borderRadius: 999,
              backgroundColor: barColor,
              opacity: 0.85
            }}
          />
        );
      })}
    </div>
  );
};

export const AudioReactiveBars = ({
  audioUrl = null,
  showAudioWave = false,
  barColor = '#23C1E8',
  barCount = 16,
  height = 40
}) => {
  const cleanUrl = String(audioUrl || '').trim();
  if (!showAudioWave || !cleanUrl) {
    return null;
  }
  return (
    <AudioReactiveBarsInner
      audioUrl={cleanUrl}
      barColor={barColor}
      barCount={barCount}
      height={height}
    />
  );
};
