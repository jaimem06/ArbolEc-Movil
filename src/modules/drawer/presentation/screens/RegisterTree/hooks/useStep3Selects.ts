import { useMemo } from 'react';
import { groupCategoryTypesByKey } from '../data/selectService';
import { useRegisterCatalogs } from '../context/RegisterCatalogsContext';
import type { CrownVariant } from '../components/SelectModal/CrownSymmetryIcon';
import type { MaturityVariant } from '../components/SelectModal/TreeMaturityIcon';
import type { SpaceVariant } from '../components/SelectModal/GrowthSpaceIcon';
import type { StraightnessVariant } from '../components/SelectModal/TrunkStraightnessIcon';
import type { FloweringVariant } from '../components/SelectModal/FloweringIcon';
import type { FruitingVariant } from '../components/SelectModal/FruitingIcon';

// Campos con grid + icono: cada opción se etiqueta con su variante de icono por
// palabra clave y se ordena por `order`. El label/value se preserva intacto: es el valor que se
// persiste y viaja al backend.
const COMBINING_MARKS = /[̀-ͯ]/g;
const normalizeLabel = (label: string) =>
  label.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase();

// `keyword` se evalúa por inclusión en el orden del arreglo (lista primero las más específicas,
// ej. "muy inclinado" antes de "inclinado"); `order` define la posición en el grid de forma
// independiente del orden de match.
type KeywordVariant<V extends string> = { keyword: string; variant: V; order: number };
type TaggedOption<V extends string> = { label: string; value: any; variant?: V };

const tagAndOrderOptions = <V extends string>(
  options: { label: string; value: any }[],
  entries: KeywordVariant<V>[],
): TaggedOption<V>[] =>
  options
    .map(option => {
      const normalized = normalizeLabel(option.label);
      const match = entries.find(entry => normalized.includes(entry.keyword));
      return {
        label: option.label,
        value: option.value,
        variant: match?.variant,
        order: match ? match.order : entries.length,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(({ label, value, variant }) => ({ label, value, variant }));

const COPA_VARIANTS: KeywordVariant<CrownVariant>[] = [
  { keyword: 'irregular', variant: 'irregular', order: 0 },
  { keyword: 'poco', variant: 'low', order: 1 },
  { keyword: 'simetr', variant: 'symmetric', order: 2 },
];
const MADUREZ_VARIANTS: KeywordVariant<MaturityVariant>[] = [
  { keyword: 'joven', variant: 'young', order: 0 },
  { keyword: 'adulto', variant: 'adult', order: 1 },
  { keyword: 'viejo', variant: 'old', order: 2 },
];
const FLORACION_VARIANTS: KeywordVariant<FloweringVariant>[] = [
  { keyword: 'sin ', variant: 'none', order: 0 },
  { keyword: 'iniciando', variant: 'starting', order: 1 },
  { keyword: 'terminando', variant: 'ending', order: 3 },
  { keyword: 'en floracion', variant: 'full', order: 2 },
  { keyword: 'floracion', variant: 'full', order: 2 },
];
const FRUCTIFICACION_VARIANTS: KeywordVariant<FruitingVariant>[] = [
  { keyword: 'sin ', variant: 'none', order: 0 },
  { keyword: 'iniciando', variant: 'starting', order: 1 },
  { keyword: 'terminando', variant: 'ending', order: 3 },
  { keyword: 'en fructificacion', variant: 'full', order: 2 },
  { keyword: 'fructificacion', variant: 'full', order: 2 },
];
const ESPACIO_VARIANTS: KeywordVariant<SpaceVariant>[] = [
  { keyword: 'estrecho', variant: 'narrow', order: 0 },
  { keyword: 'moderado', variant: 'moderate', order: 1 },
  { keyword: 'amplio', variant: 'wide', order: 2 },
];
// "muy inclinado" antes de "inclinado" para evitar el match por substring.
const RECTITUD_VARIANTS: KeywordVariant<StraightnessVariant>[] = [
  { keyword: 'recto', variant: 'straight', order: 0 },
  { keyword: 'muy inclinado', variant: 'very-leaning', order: 2 },
  { keyword: 'inclinado', variant: 'leaning', order: 1 },
  { keyword: 'torcido', variant: 'twisted', order: 3 },
];

export const useStep3Selects = () => {
  // Catálogos precargados local-first desde el provider (sin fetch online ni spinner por step).
  const { metaFeatures, categoryTypesById, status, errorDetail } = useRegisterCatalogs();
  const loading = status === 'loading';
  const error = status === 'error'
    ? (errorDetail === 'db' ? 'Error de base de datos local' : 'Catálogos incompletos')
    : null;

  // Estado de copa: vive en los tipos de la categoría 1 (calidadCopa).
  const estadoCopa = useMemo(() => {
    const grouped = groupCategoryTypesByKey(categoryTypesById[1] ?? []);
    const copaData = grouped.calidadCopa;
    return {
      description: copaData?.description || 'Estado de Copa',
      options: copaData?.options || [],
    };
  }, [categoryTypesById]);

  // Helper para obtener opciones por key
  const getOptionsByKey = (key: string) => {
    const feature = metaFeatures.find(mf => mf.key === key);
    return feature?.options.map(opt => ({ label: opt, value: opt })) || [];
  };

  // Helper para verificar si un campo es de tipo texto (select) o numérico (input)
  const isSelectField = (key: string) => {
    const feature = metaFeatures.find(mf => mf.key === key);
    return feature?.dataType === 'texto';
  };

  return {
    loading,
    error,
    metaFeatures,
    getOptionsByKey,
    isSelectField,
    // Opciones específicas por campo
    madurezOptions: tagAndOrderOptions(getOptionsByKey('madurez'), MADUREZ_VARIANTS),
    floracionOptions: tagAndOrderOptions(getOptionsByKey('floracion'), FLORACION_VARIANTS),
    fructificacionOptions: tagAndOrderOptions(
      getOptionsByKey('fructificacion'),
      FRUCTIFICACION_VARIANTS,
    ),
    rectitudOptions: tagAndOrderOptions(getOptionsByKey('fusteRectitud'), RECTITUD_VARIANTS),
    espacioCrecOptions: tagAndOrderOptions(getOptionsByKey('espaciamiento'), ESPACIO_VARIANTS),
    estadoCopaLabel: estadoCopa.description,
    estadoCopaOptions: tagAndOrderOptions(
      estadoCopa.options.map(opt => ({ label: opt, value: opt })),
      COPA_VARIANTS,
    ),
  };
};
