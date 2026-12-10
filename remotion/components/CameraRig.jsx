import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export const ALLOWED_CAMERA_MOTIONS = Object.freeze([
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'static'
]);

export function resolveEffectiveCameraMotion(motion, mediaMode = 'fullscreen') {
  const clean = String(motion || '').trim().toLowerCase();
  if (clean && ALLOWED_CAMERA_MOTIONS.includes(clean)) {
    return clean;
  }
  if (String(mediaMode || '').trim().toLowerCase() === 'phone_frame') {
    return 'static';
  }
  return 'zoom_in';
}

export const CameraRig = ({
  children,
  motion = '',
  mediaMode = 'fullscreen',
  durationFrames = 90
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const effectiveMotion = resolveEffectiveCameraMotion(motion, mediaMode);
  if (effectiveMotion === 'static') {
    return <AbsoluteFill>{children}</AbsoluteFill>;
  }

  const endFrame = Math.max(15, Number(durationFrames) || 90);
  const entrance = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 150 }
  });
  const entranceScale = interpolate(entrance, [0, 1], [0.985, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });
  const opacity = interpolate(frame, [0, 8], [0.9, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  let motionScale = 1;
  let translateX = 0;

  if (effectiveMotion === 'zoom_in') {
    motionScale = interpolate(frame, [0, endFrame], [1.0, 1.045], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp'
    });
  } else if (effectiveMotion === 'zoom_out') {
    motionScale = interpolate(frame, [0, endFrame], [1.045, 1.0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp'
    });
  } else if (effectiveMotion === 'pan_left') {
    motionScale = 1.04;
    translateX = interpolate(frame, [0, endFrame], [14, -14], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp'
    });
  } else if (effectiveMotion === 'pan_right') {
    motionScale = 1.04;
    translateX = interpolate(frame, [0, endFrame], [-14, 14], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp'
    });
  }

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `translate3d(${translateX.toFixed(2)}px, 0, 0) scale(${(motionScale * entranceScale).toFixed(4)})`
      }}
    >
      {children}
    </AbsoluteFill>
  );
};
