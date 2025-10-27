import { useState, useEffect } from 'react';
import { fetchMetaFeatures, MetaFeature } from '../data/selectService';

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
        setError(err.message || 'Error al cargar las características');
        console.error('Error loading meta features:', err);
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
