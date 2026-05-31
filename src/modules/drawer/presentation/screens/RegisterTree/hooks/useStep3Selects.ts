import { useState, useEffect } from 'react';
import { fetchMetaFeatures, MetaFeature, fetchCategoryTypes, groupCategoryTypesByKey } from '../data/selectService';
import { getLocalMetaFeatures, getLocalCategoryTypes } from '../data/localSelectService';

export const useStep3Selects = (preferOnlineCatalogs: boolean = false) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metaFeatures, setMetaFeatures] = useState<MetaFeature[]>([]);
  const [estadoCopa, setEstadoCopa] = useState<{ description: string; options: string[] }>({
    description: 'Estado de Copa',
    options: []
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [data, fitosanitarioTypes] = preferOnlineCatalogs
          ? await Promise.all([fetchMetaFeatures(), fetchCategoryTypes(1)])
          : await Promise.all([getLocalMetaFeatures(), getLocalCategoryTypes(1)]);

        const fitosanitarioGrouped = groupCategoryTypesByKey(fitosanitarioTypes);
        const copaData = fitosanitarioGrouped.calidadCopa;

        setMetaFeatures(data);
        setEstadoCopa({
          description: copaData?.description || 'Estado de Copa',
          options: copaData?.options || []
        });
        setError(null);
      } catch (err: any) {
        try {
          const [fallback, fitosanitarioTypesFallback] = await Promise.all([
            getLocalMetaFeatures(),
            getLocalCategoryTypes(1)
          ]);

          const fitosanitarioGroupedFallback = groupCategoryTypesByKey(fitosanitarioTypesFallback);
          const copaDataFallback = fitosanitarioGroupedFallback.calidadCopa;

          setMetaFeatures(fallback);
          setEstadoCopa({
            description: copaDataFallback?.description || 'Estado de Copa',
            options: copaDataFallback?.options || []
          });
          setError(null);
        } catch (fallbackError: any) {
          setError(fallbackError.message || err.message || 'Error al cargar características');
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [preferOnlineCatalogs]);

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
    madurezOptions: getOptionsByKey('madurez'),
    floracionOptions: getOptionsByKey('floracion'),
    fructificacionOptions: getOptionsByKey('fructificacion'),
    rectitudOptions: getOptionsByKey('fusteRectitud'),
    espacioCrecOptions: getOptionsByKey('espaciamiento'),
    estadoCopaLabel: estadoCopa.description,
    estadoCopaOptions: estadoCopa.options.map(opt => ({ label: opt, value: opt })),
  };
};
