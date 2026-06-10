import React from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';

export type StraightnessVariant = 'straight' | 'leaning' | 'very-leaning' | 'twisted';

type TrunkStraightnessIconProps = {
  variant: StraightnessVariant;
  size?: number;
  color?: string;
  trunkColor?: string;
};

const DEFAULT_CROWN_COLOR = '#2f8f4e';
const DEFAULT_TRUNK_COLOR = '#7c5a3a';
const DEFAULT_CROWN_SHADOW = '#24713d';
const DEFAULT_CROWN_HIGHLIGHT = '#8fd39b';

// La rectitud del fuste se representa por la forma del tronco (trazo grueso) con una copa pequeña
// arriba: recto vertical, inclinado/muy inclinado en diagonal creciente, torcido en S.
type TrunkShape = {
  path: string;
  branchPath: string;
  crown: { cx: number; cy: number; r: number };
  referencePath?: string;
};

const TRUNK_SHAPES: Record<StraightnessVariant, TrunkShape> = {
  straight: {
    path: 'M24 44 L24 15',
    branchPath: 'M24 27 C20 26 18 23 16 20 M24 26 C28 25 30 22 32 19',
    crown: { cx: 24, cy: 14, r: 8 },
  },
  leaning: {
    path: 'M24 44 C27 34 29 25 32 16',
    branchPath: 'M29 27 C25 25 23 22 21 19 M30 26 C33 25 35 22 37 20',
    crown: { cx: 32, cy: 15, r: 7.5 },
    referencePath: 'M24 44 L24 16',
  },
  'very-leaning': {
    path: 'M22 44 C28 34 34 25 39 18',
    branchPath: 'M33 28 C30 26 28 23 27 20 M34 27 C37 26 39 24 41 22',
    crown: { cx: 39, cy: 17, r: 6.5 },
    referencePath: 'M22 44 L22 17',
  },
  twisted: {
    path: 'M24 44 C18 38 31 32 24 26 C17 20 30 18 25 12',
    branchPath: 'M24 29 C20 28 18 25 16 22 M25 24 C29 23 32 21 35 18',
    crown: { cx: 25, cy: 12, r: 7.5 },
  },
};

export function TrunkStraightnessIcon({
  variant,
  size = 38,
  color = DEFAULT_CROWN_COLOR,
  trunkColor = DEFAULT_TRUNK_COLOR,
}: TrunkStraightnessIconProps) {
  const shape = TRUNK_SHAPES[variant];

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        d="M12 44 L37 44"
        stroke="#c9d1c7"
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
      {shape.referencePath ? (
        <Path
          d={shape.referencePath}
          stroke="#c9d1c7"
          strokeWidth={1.4}
          strokeLinecap="round"
          fill="none"
        />
      ) : null}
      <Path
        d={shape.path}
        stroke={trunkColor}
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d={shape.branchPath}
        stroke="#5f442b"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <G opacity={0.25}>
        <Circle
          cx={shape.crown.cx}
          cy={shape.crown.cy + 3}
          r={shape.crown.r + 1.5}
          fill={DEFAULT_CROWN_SHADOW}
        />
      </G>
      <Circle cx={shape.crown.cx} cy={shape.crown.cy} r={shape.crown.r} fill={color} />
      <Circle
        cx={shape.crown.cx - 5}
        cy={shape.crown.cy + 4}
        r={shape.crown.r - 2.5}
        fill={color}
      />
      <Circle
        cx={shape.crown.cx + 5}
        cy={shape.crown.cy + 4}
        r={shape.crown.r - 2.5}
        fill={color}
      />
      <G opacity={0.42}>
        <Circle
          cx={shape.crown.cx - 2}
          cy={shape.crown.cy - 2}
          r={1.8}
          fill={DEFAULT_CROWN_HIGHLIGHT}
        />
      </G>
    </Svg>
  );
}

export default TrunkStraightnessIcon;
