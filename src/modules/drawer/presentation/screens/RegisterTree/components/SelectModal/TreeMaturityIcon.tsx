import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type MaturityVariant = 'young' | 'adult' | 'old';

type TreeMaturityIconProps = {
  variant: MaturityVariant;
  size?: number;
  color?: string;
  trunkColor?: string;
};

const DEFAULT_CROWN_COLOR = '#2f8f4e';
const DEFAULT_TRUNK_COLOR = '#7c5a3a';
const DEFAULT_CROWN_SHADOW = '#24713d';
const DEFAULT_CROWN_HIGHLIGHT = '#8fd39b';

// La madurez se representa por el tamaño/porte del árbol (copa caducifolia redondeada, nunca
// un pino): Joven = brote pequeño, Adulto = árbol pleno, Viejo = árbol grande y de copa ancha.
type TreeShape = {
  trunk: { x: number; y: number; width: number; height: number };
  branchPath: string;
  blobs: { cx: number; cy: number; r: number }[];
  shadow: { cx: number; cy: number; r: number }[];
  highlights: { cx: number; cy: number; r: number }[];
  rootPath: string;
  hollow?: { cx: number; cy: number; r: number };
};

const TREE_SHAPES: Record<MaturityVariant, TreeShape> = {
  young: {
    trunk: { x: 22.5, y: 29.5, width: 3, height: 13.5 },
    branchPath: 'M24 34 L24 25 M24 29 C21 28 19 26 18 24 M24 29 C27 28 29 26 30 24',
    blobs: [
      { cx: 22, cy: 23, r: 5.5 },
      { cx: 28, cy: 24, r: 5 },
      { cx: 24, cy: 20, r: 5.5 },
    ],
    shadow: [{ cx: 25, cy: 25, r: 7 }],
    highlights: [{ cx: 22, cy: 20, r: 1.8 }],
    rootPath: 'M24 43 C21 43 19 44 17 45 M24 43 C27 43 29 44 31 45',
  },
  adult: {
    trunk: { x: 21.5, y: 26.5, width: 5, height: 17 },
    branchPath: 'M24 34 L24 22 M24 28 C20 27 17 25 15 22 M24 28 C28 27 31 25 33 22',
    blobs: [
      { cx: 24, cy: 18, r: 11 },
      { cx: 15, cy: 24, r: 7.5 },
      { cx: 33, cy: 24, r: 7.5 },
      { cx: 24, cy: 28, r: 7 },
    ],
    shadow: [
      { cx: 24, cy: 22, r: 12 },
      { cx: 15, cy: 27, r: 7 },
      { cx: 33, cy: 27, r: 7 },
    ],
    highlights: [
      { cx: 20, cy: 16, r: 2.5 },
      { cx: 29, cy: 18, r: 2.1 },
    ],
    rootPath: 'M24 43 C20 43 18 44 15 45 M24 43 C28 43 30 44 33 45',
  },
  old: {
    trunk: { x: 20.5, y: 24.5, width: 7, height: 19 },
    branchPath:
      'M24 35 L24 20 M24 27 C18 27 15 24 12 21 M24 27 C30 27 33 24 36 21 M24 31 C20 30 18 29 15 29 M24 31 C28 30 31 29 34 29',
    blobs: [
      { cx: 24, cy: 16, r: 12.5 },
      { cx: 12, cy: 23, r: 9 },
      { cx: 36, cy: 23, r: 9 },
      { cx: 24, cy: 28, r: 9 },
      { cx: 18, cy: 30, r: 6 },
      { cx: 30, cy: 30, r: 6 },
    ],
    shadow: [
      { cx: 24, cy: 21, r: 14 },
      { cx: 12, cy: 27, r: 8 },
      { cx: 36, cy: 27, r: 8 },
    ],
    highlights: [
      { cx: 19, cy: 14, r: 2.6 },
      { cx: 29, cy: 15, r: 2.4 },
      { cx: 12, cy: 20, r: 2.2 },
    ],
    rootPath: 'M24 43 C19 43 16 44 12 45 M24 43 C29 43 32 44 36 45',
    hollow: { cx: 24, cy: 36.5, r: 1.6 },
  },
};

export function TreeMaturityIcon({
  variant,
  size = 38,
  color = DEFAULT_CROWN_COLOR,
  trunkColor = DEFAULT_TRUNK_COLOR,
}: TreeMaturityIconProps) {
  const shape = TREE_SHAPES[variant];

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        d={shape.rootPath}
        stroke={trunkColor}
        strokeWidth={1.6}
        strokeLinecap="round"
        fill="none"
      />
      <Rect
        x={shape.trunk.x}
        y={shape.trunk.y}
        width={shape.trunk.width}
        height={shape.trunk.height}
        rx={2.5}
        fill={trunkColor}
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
        {shape.shadow.map((blob, index) => (
          <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={DEFAULT_CROWN_SHADOW} />
        ))}
      </G>
      {shape.blobs.map((blob, index) => (
        <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={color} />
      ))}
      <G opacity={0.42}>
        {shape.highlights.map((blob, index) => (
          <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={DEFAULT_CROWN_HIGHLIGHT} />
        ))}
      </G>
      {shape.hollow ? (
        <Circle cx={shape.hollow.cx} cy={shape.hollow.cy} r={shape.hollow.r} fill="#5f442b" />
      ) : null}
    </Svg>
  );
}

export default TreeMaturityIcon;
