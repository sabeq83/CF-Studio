import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Calculator,
  Check,
  Clock,
  FileText,
  Flame,
  Layers,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  Zap
} from 'lucide-react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { evolvePath } from '@remotion/paths';

export const ICON_MAP = Object.freeze({
  check: Check,
  x: X,
  alert: AlertTriangle,
  clock: Clock,
  calculator: Calculator,
  'shopping-bag': ShoppingBag,
  'trending-up': TrendingUp,
  'trending-down': TrendingDown,
  sparkles: Sparkles,
  shield: ShieldCheck,
  smartphone: Smartphone,
  'file-text': FileText,
  flame: Flame,
  'arrow-right': ArrowRight,
  zap: Zap,
  award: Award,
  layers: Layers,
  package: Package
});

export const SUPPORTED_VECTOR_ICONS = Object.freeze(Object.keys(ICON_MAP));

export const VectorIcon = ({
  name = 'sparkles',
  size = 28,
  color = '#FFFFFF',
  strokeWidth = 2.4,
  style = {}
}) => {
  const key = String(name || 'sparkles').trim().toLowerCase();
  const IconComp = ICON_MAP[key] || Sparkles;
  return <IconComp size={size} color={color} strokeWidth={strokeWidth} style={style} />;
};

const PRESET_PATHS = Object.freeze({
  check: 'M 5 13 L 10 18 L 19 7',
  arrow: 'M 4 12 L 20 12 M 14 6 L 20 12 L 14 18'
});

export const AnimatedPathIcon = ({
  variant = 'check',
  pathD = '',
  size = 28,
  color = '#23C1E8',
  strokeWidth = 3,
  startFrame = 0,
  bgColor = 'transparent',
  borderRadius = 999
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const localFrame = Math.max(0, frame - startFrame);
  const progress = spring({
    frame: localFrame,
    fps,
    config: { damping: 16, stiffness: 160 }
  });
  const clamped = interpolate(progress, [0, 1], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp'
  });

  const d = pathD || PRESET_PATHS[variant] || PRESET_PATHS.check;
  const evolution = evolvePath(clamped, d);

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius,
        backgroundColor: bgColor,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      <svg width={size * 0.78} height={size * 0.78} viewBox="0 0 24 24" fill="none">
        <path
          d={d}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={evolution.strokeDasharray}
          strokeDashoffset={evolution.strokeDashoffset}
        />
      </svg>
    </div>
  );
};

export const AnimatedConnectorLine = ({
  height = 24,
  width = 4,
  color = '#23C1E8',
  startFrame = 4,
  orientation = 'vertical'
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const localFrame = Math.max(0, frame - startFrame);
  const progress = interpolate(
    spring({ frame: localFrame, fps, config: { damping: 18, stiffness: 150 } }),
    [0, 1],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const isHorizontal = orientation === 'horizontal';
  const w = isHorizontal ? height : width;
  const h = isHorizontal ? width : height;
  const pathD = isHorizontal
    ? `M 0 ${h / 2} L ${w} ${h / 2}`
    : `M ${w / 2} 0 L ${w / 2} ${h}`;
  const evolution = evolvePath(progress, pathD);

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ flexShrink: 0 }}>
      <path
        d={pathD}
        stroke={color}
        strokeWidth={Math.max(2, width - 1)}
        strokeLinecap="round"
        strokeDasharray={evolution.strokeDasharray}
        strokeDashoffset={evolution.strokeDashoffset}
      />
    </svg>
  );
};
