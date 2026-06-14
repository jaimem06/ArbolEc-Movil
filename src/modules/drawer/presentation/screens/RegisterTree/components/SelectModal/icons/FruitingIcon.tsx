import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type FruitingVariant = 'none' | 'starting' | 'full' | 'ending';

type FruitingIconProps = {
  variant: FruitingVariant;
  size?: number;
  color?: string;
  trunkColor?: string;
  fruitColor?: string;
  ripeFruitColor?: string;
};

const DEFAULT_CROWN_COLOR = '#2f8f4e';
const DEFAULT_TRUNK_COLOR = '#7c5a3a';
const DEFAULT_FRUIT_COLOR = '#f2a33a';
const DEFAULT_RIPE_FRUIT_COLOR = '#d85a3a';

const CROWN_BLOBS = [
  { cx: 24, cy: 18, r: 12 },
  { cx: 15, cy: 23, r: 8 },
  { cx: 33, cy: 23, r: 8 },
  { cx: 24, cy: 27, r: 7 },
];

const FRUITS: Record<FruitingVariant, { cx: number; cy: number; r: number; ripe?: boolean }[]> = {
  none: [],
  starting: [
    { cx: 18, cy: 22, r: 1.7 },
    { cx: 29, cy: 17, r: 1.7 },
    { cx: 32, cy: 27, r: 1.7 },
  ],
  full: [
    { cx: 17, cy: 22, r: 2.6 },
    { cx: 24, cy: 16, r: 2.6 },
    { cx: 31, cy: 21, r: 2.6 },
    { cx: 22, cy: 28, r: 2.6 },
    { cx: 34, cy: 27, r: 2.6 },
  ],
  ending: [
    { cx: 17, cy: 24, r: 2.5, ripe: true },
    { cx: 31, cy: 23, r: 2.5, ripe: true },
    { cx: 25, cy: 31, r: 2.5, ripe: true },
  ],
};

const FALLING_FRUITS = [
  { cx: 15, cy: 37, r: 2.2 },
  { cx: 35, cy: 39, r: 2.2 },
];

export function FruitingIcon({
  variant,
  size = 38,
  color = DEFAULT_CROWN_COLOR,
  trunkColor = DEFAULT_TRUNK_COLOR,
  fruitColor = DEFAULT_FRUIT_COLOR,
  ripeFruitColor = DEFAULT_RIPE_FRUIT_COLOR,
}: FruitingIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect x={21.5} y={27} width={5} height={17} rx={2.5} fill={trunkColor} />
      {CROWN_BLOBS.map((blob, index) => (
        <Circle key={index} cx={blob.cx} cy={blob.cy} r={blob.r} fill={color} />
      ))}
      {FRUITS[variant].map((fruit, index) => (
        <Circle
          key={index}
          cx={fruit.cx}
          cy={fruit.cy}
          r={fruit.r}
          fill={fruit.ripe ? ripeFruitColor : fruitColor}
        />
      ))}
      {variant === 'ending' ? (
        <G>
          <Path
            d="M14 30 C15 32 15 34 15 37"
            stroke={ripeFruitColor}
            strokeWidth={1.4}
            strokeLinecap="round"
            fill="none"
          />
          {FALLING_FRUITS.map((fruit, index) => (
            <Circle key={index} cx={fruit.cx} cy={fruit.cy} r={fruit.r} fill={ripeFruitColor} />
          ))}
        </G>
      ) : null}
    </Svg>
  );
}

export default FruitingIcon;
