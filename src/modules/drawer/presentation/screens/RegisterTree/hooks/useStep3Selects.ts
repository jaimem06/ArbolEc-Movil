import { useState, useEffect } from 'react';
import { fetchMetaFeatures, MetaFeature } from '../data/selectService';
import { getLocalMetaFeatures } from '../data/localSelectService';

export const useStep3Selects = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metaFeatures, setMetaFeatures] = useState<MetaFeature[]>([]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const data = await fetchMetaFeatures();
        setMetaFeatures(data);
        setError(null);
      } catch (err: any) {
        console.warn('API fetch meta-features failed, trying local DB:', err);
        try {
          const localData = await getLocalMetaFeatures();
          setMetaFeatures(localData);
          setError(null);
        } catch (localError) {
          console.error('Local DB fetch meta-features failed:', localError);
          setError(err.message || 'Error al cargar las características');
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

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
  };
};
