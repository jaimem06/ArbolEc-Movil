import { useMemo } from 'react';
import { useRegisterCatalogs } from '../context/RegisterCatalogsContext';

interface SiteOption {
  label: string;
  value: number | string;
  estadoValidacion?: string;
}

interface CatalogOption {
  label: string;
  value: number;
}

export function useStepLocationSelects() {
  // Catálogos precargados local-first desde el provider (sin fetch online ni spinner por step).
  const { selectData, zoneTypes, siteTypes, status, errorDetail } = useRegisterCatalogs();
  const loading = status === 'loading';
  const error = status === 'error'
    ? (errorDetail === 'db' ? 'Error de base de datos local' : 'Catálogos incompletos')
    : null;

  const sites = selectData.sites;
  const siteOptions: SiteOption[] = useMemo(
    () => sites.map(site => ({
      label: site.name,
      value: site.id,
      estadoValidacion: site.estadoValidacion ?? 'verificado',
    })),
    [sites],
  );
  const zoneTypeOptions: CatalogOption[] = useMemo(
    () => zoneTypes.map(z => ({ label: z.nombre, value: z.id })),
    [zoneTypes],
  );
  const siteTypeOptions: CatalogOption[] = useMemo(
    () => siteTypes.map(s => ({ label: s.nombre, value: s.id })),
    [siteTypes],
  );

  return { loading, error, sites, siteOptions, zoneTypeOptions, siteTypeOptions };
}
