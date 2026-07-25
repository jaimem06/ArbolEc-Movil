/**
 * Estilo de la etiqueta de código sobre los marcadores de árbol (portado de ArbolEc.v1).
 *
 * El código solo aparece a zoom cercano (>= `TREE_CODE_LABEL_MIN_ZOOM`) para no saturar la vista
 * general ni el minimapa del registro (que operan a zoom menor). Para códigos Plus Code (con `+`)
 * se apila la parte previa al `+` sobre el sufijo; el resto se muestra en una sola línea.
 *
 * Coordenadas/expresiones en formato Mapbox GL. Se aplica como `<Mapbox.SymbolLayer>` hijo de la
 * fuente de árboles, con `filter={TREE_CODE_LABEL_FILTER}` y `minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}`.
 */

export const TREE_CODE_LABEL_MIN_ZOOM = 20;
const TREE_CODE_LABEL_GROWTH_START_ZOOM = 17;
const TREE_CODE_LABEL_FULL_ZOOM = 22;

// Solo etiqueta árboles con `code` presente y no vacío.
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
