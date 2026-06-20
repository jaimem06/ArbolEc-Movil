export const TREE_CODE_LABEL_MIN_ZOOM = 20;
export const TREE_CODE_LABEL_GROWTH_START_ZOOM = 17;
export const TREE_CODE_LABEL_FULL_ZOOM = 22;

export const TREE_FIXED_CIRCLE_VIEWPORT_STYLE = {
  circlePitchScale: 'viewport' as const,
  circlePitchAlignment: 'viewport' as const,
};

const interpolateZoom = (from: number, to: number) => [
  'interpolate',
  ['linear'],
  ['zoom'],
  TREE_CODE_LABEL_MIN_ZOOM,
  from,
  TREE_CODE_LABEL_FULL_ZOOM,
  to,
] as any;

export const TREE_HIGH_ZOOM_FILTERS = {
  lastFinished: ['==', ['get', 'isLastFinished'], true] as any,
  registerDraft: [
    'all',
    ['!=', ['get', 'isLastFinished'], true],
    ['==', ['get', 'isRegisterDraft'], true],
  ] as any,
  default: [
    'all',
    ['!=', ['get', 'isLastFinished'], true],
    ['!=', ['get', 'isRegisterDraft'], true],
  ] as any,
};

export const TREE_HIGH_ZOOM_STYLE_BY_KIND = {
  lastFinished: {
    circleRadius: interpolateZoom(7, 12),
    circleStrokeWidth: interpolateZoom(3, 3.5),
  },
  registerDraft: {
    circleRadius: interpolateZoom(6, 10),
    circleStrokeWidth: interpolateZoom(2.5, 3),
  },
  default: {
    circleRadius: interpolateZoom(4, 8),
    circleStrokeWidth: interpolateZoom(0.8, 1.6),
  },
};

export const TREE_CODE_LABEL_FILTER = [
  'all',
  ['has', 'code'],
  ['!=', ['get', 'code'], ''],
] as any;

const TREE_CODE_PLUS_INDEX = ['index-of', '+', ['get', 'code']] as any;
const TREE_CODE_HAS_PLUS = ['>=', TREE_CODE_PLUS_INDEX, 0] as any;

export const TREE_CODE_LABEL_STYLE = {
  textField: [
    'case',
    TREE_CODE_HAS_PLUS,
    [
      'format',
      ['slice', ['get', 'code'], 0, TREE_CODE_PLUS_INDEX],
      { 'font-scale': 0.88 },
      '\n',
      {},
      ['slice', ['get', 'code'], TREE_CODE_PLUS_INDEX],
      { 'font-scale': 1.12 },
    ],
    ['format', ['get', 'code'], { 'font-scale': 1 }],
  ] as any,
  textSize: [
    'interpolate',
    ['linear'],
    ['zoom'],
    TREE_CODE_LABEL_GROWTH_START_ZOOM,
    9,
    TREE_CODE_LABEL_FULL_ZOOM,
    14,
  ] as any,
  textColor: '#FFFFFF',
  textHaloColor: '#102536',
  textHaloWidth: [
    'interpolate',
    ['linear'],
    ['zoom'],
    TREE_CODE_LABEL_GROWTH_START_ZOOM,
    1.2,
    TREE_CODE_LABEL_FULL_ZOOM,
    2.4,
  ] as any,
  textHaloBlur: 0.2,
  textFont: ['Open Sans Bold'],
  textLineHeight: 0.95,
  textAnchor: 'top' as const,
  textOffset: [
    'interpolate',
    ['linear'],
    ['zoom'],
    TREE_CODE_LABEL_GROWTH_START_ZOOM,
    ['literal', [0, 0.95]],
    TREE_CODE_LABEL_FULL_ZOOM,
    ['literal', [0, 1.55]],
  ] as any,
  textAllowOverlap: true,
  textIgnorePlacement: true,
  textPitchAlignment: 'viewport' as const,
  textRotationAlignment: 'viewport' as const,
  symbolSortKey: 100,
};
