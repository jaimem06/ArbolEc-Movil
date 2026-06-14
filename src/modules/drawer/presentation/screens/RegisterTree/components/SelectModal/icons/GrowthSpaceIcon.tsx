import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type SpaceVariant = 'narrow' | 'moderate' | 'wide';

type GrowthSpaceIconProps = {
  variant: SpaceVariant;
  size?: number;
  color?: string;
  trunkColor?: string;
  barColor?: string;
};

const DEFAULT_CROWN_COLOR = '#2f8f4e';
const DEFAULT_TRUNK_COLOR = '#7c5a3a';
const DEFAULT_BAR_COLOR = '#9aa0a6';
const DEFAULT_CROWN_SHADOW = '#24713d';
const DEFAULT_CROWN_HIGHLIGHT = '#8fd39b';

// El espacio de crecimiento se representa con un árbol centrado entre dos barreras laterales
// (vecinos/muros): cuanto más cerca están las barreras, menor es el espacio disponible.
// Estrecho = barreras pegadas a la copa, Amplio = barreras en los bordes.
const SPACE_SHAPES: Record<
  SpaceVariant,
  { bars: { left: number; right: number }; crownRadius: number }
> = {
  narrow: { bars: { left: 13, right: 32 }, crownRadius: 7 },
  moderate: { bars: { left: 7, right: 38 }, crownRadius: 8 },
  wide: { bars: { left: 2, right: 43 }, crownRadius: 9 },
};

const BAR_WIDTH = 3;
const arrowPath = (left: number, right: number) =>
  `M${left} 40 L${right} 40 M${left} 40 L${left + 3} 37 M${left} 40 L${left + 3} 43 M${right} 40 L${right - 3} 37 M${right} 40 L${right - 3} 43`;

export function GrowthSpaceIcon({
  variant,
  size = 38,
  color = DEFAULT_CROWN_COLOR,
  trunkColor = DEFAULT_TRUNK_COLOR,
  barColor = DEFAULT_BAR_COLOR,
}: GrowthSpaceIconProps) {
  const shape = SPACE_SHAPES[variant];
  const { left, right } = shape.bars;
  const arrowLeft = left + BAR_WIDTH + 2;
  const arrowRight = right - 2;

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect x={left} y={7} width={BAR_WIDTH} height={36} rx={1.5} fill={barColor} />
      <Rect x={right} y={7} width={BAR_WIDTH} height={36} rx={1.5} fill={barColor} />
      <Path
        d={arrowPath(arrowLeft, arrowRight)}
        stroke={barColor}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d="M24 42 C21 42 19 43 17 44 M24 42 C27 42 29 43 31 44"
        stroke={trunkColor}
        strokeWidth={1.3}
        strokeLinecap="round"
        fill="none"
      />
      <Rect x={22} y={27} width={4} height={16} rx={2} fill={trunkColor} />
      <Path
        d="M24 33 L24 22 M24 28 C21 27 19 25 17 23 M24 28 C27 27 29 25 31 23"
        stroke="#5f442b"
        strokeWidth={1.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <G opacity={0.24}>
        <Circle cx={24} cy={22} r={shape.crownRadius + 2} fill={DEFAULT_CROWN_SHADOW} />
      </G>
      <Circle cx={24} cy={19} r={shape.crownRadius} fill={color} />
      <Circle cx={18} cy={24} r={Math.max(shape.crownRadius - 2, 4)} fill={color} />
      <Circle cx={30} cy={24} r={Math.max(shape.crownRadius - 2, 4)} fill={color} />
      <Circle cx={24} cy={27} r={Math.max(shape.crownRadius - 3, 4)} fill={color} />
      <G opacity={0.42}>
        <Circle cx={21} cy={17} r={2.2} fill={DEFAULT_CROWN_HIGHLIGHT} />
        <Circle cx={28} cy={19} r={1.8} fill={DEFAULT_CROWN_HIGHLIGHT} />
      </G>
    </Svg>
  );
}

export default GrowthSpaceIcon;
