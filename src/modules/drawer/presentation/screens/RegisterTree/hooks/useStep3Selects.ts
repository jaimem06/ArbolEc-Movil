import { useMemo } from 'react';
import { MetaFeature, groupCategoryTypesByKey } from '../data/selectService';
import { useRegisterCatalogs } from '../context/RegisterCatalogsContext';

// Categoría fitosanitaria que aporta el estado de copa (grupo calidadCopa).
const FITOSANITARIO_CATEGORY_ID = 1;

/**
 * Selects del step de medición avanzada. Lee los catálogos precargados por
 * RegisterCatalogsProvider (offline-first, en memoria) en vez de consultar SQLite por montaje:
 * así la navegación entre steps es instantánea (sin spinner). El parámetro se conserva por
 * compatibilidad de firma; el provider es la única fuente y no hace fetch online.
 */
export const useStep3Selects = (_preferOnlineCatalogs: boolean = false) => {
  const { metaFeatures, categoryTypesById, status } = useRegisterCatalogs();
  const loading = status === 'loading';
  const error = status === 'error' ? 'Error al cargar características' : null;

  const estadoCopa = useMemo(() => {
    const grouped = groupCategoryTypesByKey(categoryTypesById[FITOSANITARIO_CATEGORY_ID] || []);
    const copaData = grouped.calidadCopa;
    return {
      description: copaData?.description || 'Estado de Copa',
      options: copaData?.options || [],
    };
  }, [categoryTypesById]);

  // Helper para obtener opciones por key
  const getOptionsByKey = (key: string) => {
    const feature = metaFeatures.find((mf: MetaFeature) => mf.key === key);
    return feature?.options.map(opt => ({ label: opt, value: opt })) || [];
  };

  // Helper para verificar si un campo es de tipo texto (select) o numérico (input)
  const isSelectField = (key: string) => {
    const feature = metaFeatures.find((mf: MetaFeature) => mf.key === key);
    return feature?.dataType === 'texto';
  };

  return {
    loading,
    error,
    metaFeatures,
    getOptionsByKey,
    isSelectField,
    // Opciones específicas por campo
    madurezOptions: getOptionsByKey('madurez'),
    floracionOptions: getOptionsByKey('floracion'),
    fructificacionOptions: getOptionsByKey('fructificacion'),
    rectitudOptions: getOptionsByKey('fusteRectitud'),
    espacioCrecOptions: getOptionsByKey('espaciamiento'),
    estadoCopaLabel: estadoCopa.description,
    estadoCopaOptions: estadoCopa.options.map(opt => ({ label: opt, value: opt })),
  };
};
