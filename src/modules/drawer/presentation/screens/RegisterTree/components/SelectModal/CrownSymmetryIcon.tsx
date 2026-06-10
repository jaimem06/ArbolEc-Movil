import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type CrownVariant = 'irregular' | 'low' | 'symmetric';

type CrownSymmetryIconProps = {
  variant: CrownVariant;
  size?: number;
  /** Color de la copa (follaje). Por defecto un verde claro y legible sobre tarjeta blanca. */
  color?: string;
  /** Color del tronco. */
  trunkColor?: string;
};

const DEFAULT_CROWN_COLOR = '#2f8f4e';
const DEFAULT_TRUNK_COLOR = '#7c5a3a';
const DEFAULT_CROWN_SHADOW = '#24713d';
const DEFAULT_CROWN_HIGHLIGHT = '#8fd39b';

type CrownShape = {
  trunk: { x: number; y: number; width: number; height: number };
  branchPath: string;
  shadow: { cx: number; cy: number; r: number }[];
  blobs: { cx: number; cy: number; r: number }[];
  highlights: { cx: number; cy: number; r: number }[];
};

// Copas caducifolias redondeadas, con volumen y ramas visibles. Las diferencias de variante se
// leen por balance lateral y distribución de lóbulos, no por formas de pino.
const CROWN_SHAPES: Record<CrownVariant, CrownShape> = {
  symmetric: {
    trunk: { x: 21, y: 25.5, width: 6, height: 18 },
    branchPath: 'M24 32 L24 22 M24 27 C20 25 18 23 16 20 M24 27 C28 25 30 23 32 20',
    shadow: [
      { cx: 24, cy: 22, r: 13 },
      { cx: 14, cy: 25, r: 8 },
      { cx: 34, cy: 25, r: 8 },
    ],
    blobs: [
      { cx: 24, cy: 17, r: 12 },
      { cx: 14, cy: 23, r: 8 },
      { cx: 34, cy: 23, r: 8 },
      { cx: 24, cy: 27, r: 7 },
    ],
    highlights: [
      { cx: 19, cy: 15, r: 3 },
      { cx: 29, cy: 15, r: 3 },
    ],
  },
  low: {
    trunk: { x: 21, y: 26, width: 6, height: 17.5 },
    branchPath: 'M24 32 L25 23 M25 27 C21 26 18 24 15 22 M25 27 C30 25 33 23 37 21',
    shadow: [
      { cx: 27, cy: 22, r: 13 },
      { cx: 15, cy: 27, r: 7 },
      { cx: 37, cy: 25, r: 9 },
    ],
    blobs: [
      { cx: 27, cy: 17, r: 11.5 },
      { cx: 16, cy: 24, r: 7 },
      { cx: 36, cy: 23, r: 10 },
      { cx: 28, cy: 28, r: 6 },
    ],
    highlights: [
      { cx: 23, cy: 15, r: 2.7 },
      { cx: 35, cy: 20, r: 2.8 },
    ],
  },
  irregular: {
    trunk: { x: 21.5, y: 26, width: 5.5, height: 17.5 },
    branchPath: 'M24 32 L23 21 M23 27 C18 26 16 23 13 20 M23 27 C29 26 31 22 35 20',
    shadow: [
      { cx: 24, cy: 19, r: 10 },
      { cx: 14, cy: 23, r: 9 },
      { cx: 34, cy: 27, r: 7 },
    ],
    blobs: [
      { cx: 25, cy: 14, r: 8.5 },
      { cx: 15, cy: 20, r: 9 },
      { cx: 35, cy: 23, r: 7 },
      { cx: 21, cy: 27, r: 6.5 },
      { cx: 30, cy: 29, r: 5 },
    ],
    highlights: [
      { cx: 21, cy: 13, r: 2.4 },
      { cx: 12, cy: 18, r: 2.5 },
    ],
  },
};

export function CrownSymmetryIcon({
  variant,
  size = 38,
  color = DEFAULT_CROWN_COLOR,
  trunkColor = DEFAULT_TRUNK_COLOR,
}: CrownSymmetryIconProps) {
  const shape = CROWN_SHAPES[variant];

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect
        x={shape.trunk.x}
        y={shape.trunk.y}
        width={shape.trunk.width}
        height={shape.trunk.height}
        rx={2.7}
        fill={trunkColor}
      />
      <Path
        d={shape.branchPath}
        stroke="#5f442b"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <G opacity={0.28}>
        {shape.shadow.map((blob, index) => (
          <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={DEFAULT_CROWN_SHADOW} />
        ))}
      </G>
      {shape.blobs.map((blob, index) => (
        <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={color} />
      ))}
      <G opacity={0.45}>
        {shape.highlights.map((blob, index) => (
          <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={DEFAULT_CROWN_HIGHLIGHT} />
        ))}
      </G>
    </Svg>
  );
}

export default CrownSymmetryIcon;
