export type TrafficTone = 'success' | 'warning' | 'error' | 'extended';

export const normalizeTrafficValue = (value: string) =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const getToneByKeywords = (normalizedValue: string): TrafficTone | 'other' => {
  if (
    normalizedValue.includes('muy alto') ||
    normalizedValue.includes('severo') ||
    normalizedValue.includes('extremo') ||
    normalizedValue.includes('critical+')
  ) {
    return 'extended';
  }

  if (
    normalizedValue.includes('alto') ||
    normalizedValue.includes('high') ||
    normalizedValue.includes('critic') ||
    normalizedValue.includes('malo') ||
    normalizedValue.includes('mal estado') ||
    normalizedValue.includes('muerto')
  ) {
    return 'error';
  }

  if (
    normalizedValue.includes('medio') ||
    normalizedValue.includes('moderad') ||
    normalizedValue.includes('media') ||
    normalizedValue.includes('regular')
  ) {
    return 'warning';
  }

  if (
    normalizedValue.includes('bajo') ||
    normalizedValue.includes('leve') ||
    normalizedValue.includes('minim') ||
    normalizedValue.includes('bueno') ||
    normalizedValue.includes('excelente') ||
    normalizedValue.includes('sano')
  ) {
    return 'success';
  }

  return 'other';
};

export const getTrafficTone = (value: string, index: number, total: number): TrafficTone => {
  const normalizedValue = normalizeTrafficValue(value);
  const toneByKeyword = getToneByKeywords(normalizedValue);

  if (toneByKeyword !== 'other') {
    return toneByKeyword;
  }

  if (total >= 4) {
    const fourLevelPalette: TrafficTone[] = ['success', 'warning', 'error', 'extended'];
    return fourLevelPalette[Math.min(index, fourLevelPalette.length - 1)];
  }

  if (total === 3) {
    const threeLevelPalette: TrafficTone[] = ['success', 'warning', 'error'];
    return threeLevelPalette[index] || 'extended';
  }

  if (total === 2) {
    return index === 0 ? 'success' : 'error';
  }

  return 'extended';
};

export const withAlpha = (color: string, alpha: number) => {
  if (color.startsWith('#')) {
    const normalizedHex = color.replace('#', '');
    const fullHex = normalizedHex.length === 3
      ? normalizedHex.split('').map((char) => char + char).join('')
      : normalizedHex;

    const red = parseInt(fullHex.slice(0, 2), 16);
    const green = parseInt(fullHex.slice(2, 4), 16);
    const blue = parseInt(fullHex.slice(4, 6), 16);

    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  const rgbaMatch = color.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\)$/i);
  if (!rgbaMatch) return color;

  const [, red, green, blue, currentAlpha] = rgbaMatch;
  const finalAlpha = currentAlpha ? Math.max(0, Math.min(1, parseFloat(currentAlpha) * alpha)) : alpha;
  return `rgba(${red}, ${green}, ${blue}, ${finalAlpha})`;
};

export const buildOrderedLevels = (
  options: string[],
  fallbackLevels: string[] = ['Bajo', 'Medio', 'Alto'],
  levelOrder: string[] = []
) => {
  const incoming = (options || []).filter((option) => !!option && option.trim() !== '');
  const base = incoming.length > 0 ? incoming : fallbackLevels;

  const uniqueByNormalized = new Map<string, string>();
  base.forEach((option) => {
    const normalized = normalizeTrafficValue(option);
    if (!uniqueByNormalized.has(normalized)) {
      uniqueByNormalized.set(normalized, option.trim());
    }
  });

  const levels = Array.from(uniqueByNormalized.values());
  if (!levelOrder || levelOrder.length === 0) {
    return levels;
  }

  const orderIndex = new Map<string, number>();
  levelOrder.forEach((option, index) => {
    orderIndex.set(normalizeTrafficValue(option), index);
  });

  return levels.sort((left, right) => {
    const leftIndex = orderIndex.get(normalizeTrafficValue(left));
    const rightIndex = orderIndex.get(normalizeTrafficValue(right));

    if (leftIndex === undefined && rightIndex === undefined) return 0;
    if (leftIndex === undefined) return 1;
    if (rightIndex === undefined) return -1;
    return leftIndex - rightIndex;
  });
};