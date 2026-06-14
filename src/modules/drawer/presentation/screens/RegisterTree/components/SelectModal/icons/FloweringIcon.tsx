import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type FloweringVariant = 'none' | 'starting' | 'full' | 'ending';

type FloweringIconProps = {
  variant: FloweringVariant;
  size?: number;
  color?: string;
  trunkColor?: string;
  flowerColor?: string;
  flowerCenterColor?: string;
};

const DEFAULT_CROWN_COLOR = '#2f8f4e';
const DEFAULT_TRUNK_COLOR = '#7c5a3a';
const DEFAULT_FLOWER_COLOR = '#f3a6c8';
const DEFAULT_FLOWER_CENTER_COLOR = '#f6cf4f';

const CROWN_BLOBS = [
  { cx: 24, cy: 18, r: 12 },
  { cx: 15, cy: 23, r: 8 },
  { cx: 33, cy: 23, r: 8 },
  { cx: 24, cy: 27, r: 7 },
];

const FLOWERS: Record<FloweringVariant, { cx: number; cy: number; scale?: number }[]> = {
  none: [],
  starting: [
    { cx: 18, cy: 21, scale: 0.75 },
    { cx: 29, cy: 16, scale: 0.75 },
    { cx: 32, cy: 27, scale: 0.75 },
  ],
  full: [
    { cx: 17, cy: 22 },
    { cx: 23, cy: 16 },
    { cx: 30, cy: 21 },
    { cx: 22, cy: 27 },
    { cx: 34, cy: 27 },
  ],
  ending: [
    { cx: 18, cy: 20, scale: 0.8 },
    { cx: 31, cy: 22, scale: 0.8 },
  ],
};

const FALLING_PETALS = [
  { cx: 15, cy: 34, r: 1.7 },
  { cx: 34, cy: 35, r: 1.6 },
  { cx: 27, cy: 39, r: 1.5 },
];

function Flower({
  cx,
  cy,
  scale = 1,
  flowerColor,
  flowerCenterColor,
}: {
  cx: number;
  cy: number;
  scale?: number;
  flowerColor: string;
  flowerCenterColor: string;
}) {
  const petalRadius = 1.55 * scale;
  const offset = 2 * scale;

  return (
    <G>
      <Circle cx={cx} cy={cy - offset} r={petalRadius} fill={flowerColor} />
      <Circle cx={cx + offset} cy={cy} r={petalRadius} fill={flowerColor} />
      <Circle cx={cx} cy={cy + offset} r={petalRadius} fill={flowerColor} />
      <Circle cx={cx - offset} cy={cy} r={petalRadius} fill={flowerColor} />
      <Circle cx={cx} cy={cy} r={1.25 * scale} fill={flowerCenterColor} />
    </G>
  );
}

export function FloweringIcon({
  variant,
  size = 38,
  color = DEFAULT_CROWN_COLOR,
  trunkColor = DEFAULT_TRUNK_COLOR,
  flowerColor = DEFAULT_FLOWER_COLOR,
  flowerCenterColor = DEFAULT_FLOWER_CENTER_COLOR,
}: FloweringIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect x={21.5} y={27} width={5} height={17} rx={2.5} fill={trunkColor} />
      {CROWN_BLOBS.map((blob, index) => (
        <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={color} />
      ))}
      {FLOWERS[variant].map((flower, index) => (
        <Flower
          key={index}
          cx={flower.cx}
          cy={flower.cy}
          scale={flower.scale}
          flowerColor={flowerColor}
          flowerCenterColor={flowerCenterColor}
        />
      ))}
      {variant === 'ending' ? (
        <G>
          <Path
            d="M16 29 C15 31 15 32.5 15 34"
            stroke={flowerColor}
            strokeWidth={1.4}
            strokeLinecap="round"
            fill="none"
          />
          {FALLING_PETALS.map((petal, index) => (
            <Circle key={index} cx={petal.cx} cy={petal.cy} r={petal.r} fill={flowerColor} />
          ))}
        </G>
      ) : null}
    </Svg>
  );
}

export default FloweringIcon;
