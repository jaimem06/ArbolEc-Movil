import type { FloweringVariant } from '../components/SelectModal/FloweringIcon';
import type { FruitingVariant } from '../components/SelectModal/FruitingIcon';

export type PhenologyOptionTone = 'recommended' | 'usual' | 'unusual';

type FruitingRule = {
  defaultVariant?: FruitingVariant;
  usualVariants: FruitingVariant[];
};

const FRUITING_RULES_BY_FLOWERING: Record<FloweringVariant, FruitingRule> = {
  starting: {
    defaultVariant: 'none',
    usualVariants: ['none'],
  },
  full: {
    defaultVariant: 'none',
    usualVariants: ['none'],
  },
  ending: {
    usualVariants: ['none', 'starting', 'full'],
  },
  none: {
    usualVariants: ['none', 'starting', 'full', 'ending'],
  },
};

export const getDefaultFruitingVariantForFlowering = (
  floweringVariant?: FloweringVariant,
): FruitingVariant | undefined =>
  floweringVariant ? FRUITING_RULES_BY_FLOWERING[floweringVariant]?.defaultVariant : undefined;

export const isUsualFruitingForFlowering = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
) => {
  if (!floweringVariant || !fruitingVariant) return true;
  return FRUITING_RULES_BY_FLOWERING[floweringVariant].usualVariants.includes(fruitingVariant);
};

export const isUsualFloweringForFruiting = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
) => isUsualFruitingForFlowering(floweringVariant, fruitingVariant);

export const getFruitingToneForFlowering = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
): PhenologyOptionTone | undefined => {
  if (!floweringVariant || !fruitingVariant) return undefined;

  const defaultVariant = getDefaultFruitingVariantForFlowering(floweringVariant);
  if (defaultVariant === fruitingVariant) return 'recommended';

  return isUsualFruitingForFlowering(floweringVariant, fruitingVariant)
    ? 'usual'
    : 'unusual';
};

export const getFloweringToneForFruiting = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
): PhenologyOptionTone | undefined => {
  if (!floweringVariant || !fruitingVariant) return undefined;
  return isUsualFloweringForFruiting(floweringVariant, fruitingVariant)
    ? 'usual'
    : 'unusual';
};
