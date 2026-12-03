import { Site } from '../data/selectService';
import { useRegisterCatalogs } from '../context/RegisterCatalogsContext';

interface SiteOption {
  label: string;
  value: number | string;
  /** 'pendiente' = sitio creado offline aún sin pushear; alimenta el badge "Nuevo". */
  estadoValidacion?: string;
}

interface CatalogOption {
  label: string;
  value: number;
}

/**
 * Selects del step de ubicación (sitios + tipos de zona/sitio). Lee del RegisterCatalogsProvider
 * (offline-first, precargado en memoria) para que navegar al step no dispare un fetch ni un spinner.
 * El parámetro se conserva por compatibilidad de firma; el provider es la única fuente offline.
 */
export function useStepLocationSelects(_useOnline: boolean) {
  const { selectData, zoneTypes, siteTypes, status, errorDetail } = useRegisterCatalogs();

  const loading = status === 'loading';
  const error =
    status === 'error'
      ? errorDetail === 'db'
        ? 'Error de base de datos local'
        : 'Catálogos incompletos'
      : null;

  const sites: Site[] = selectData.sites;
  const siteOptions: SiteOption[] = sites.map(site => ({
    label: site.name,
    value: site.id,
    estadoValidacion: site.estadoValidacion,
  }));
  const zoneTypeOptions: CatalogOption[] = zoneTypes.map(z => ({ label: z.nombre, value: z.id }));
  const siteTypeOptions: CatalogOption[] = siteTypes.map(s => ({ label: s.nombre, value: s.id }));

  return { loading, error, sites, siteOptions, zoneTypeOptions, siteTypeOptions };
}
