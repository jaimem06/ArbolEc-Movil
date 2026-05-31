import { useState, useEffect } from 'react';
import { fetchSites, Site } from '../data/selectService';
import { getLocalSites, getLocalZoneTypes, getLocalSiteTypes } from '../data/localSelectService';

interface SiteOption {
  label: string;
  value: number | string;
}

interface CatalogOption {
  label: string;
  value: number;
}

export function useStepLocationSelects(useOnline: boolean) {
  const [sites, setSites] = useState<Site[]>([]);
  const [zoneTypes, setZoneTypes] = useState<CatalogOption[]>([]);
  const [siteTypes, setSiteTypes] = useState<CatalogOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        let sitesData: Site[];
        if (useOnline) {
          try {
            sitesData = await fetchSites();
          } catch {
            sitesData = await getLocalSites();
          }
        } else {
          sitesData = await getLocalSites();
        }
        setSites(sitesData);

        const [zones, sTypes] = await Promise.all([
          getLocalZoneTypes(),
          getLocalSiteTypes(),
        ]);
        setZoneTypes(zones.map(z => ({ label: z.nombre, value: z.id })));
        setSiteTypes(sTypes.map(s => ({ label: s.nombre, value: s.id })));
      } catch (e: any) {
        setError(e.message || 'Failed to load location selects');
        console.error('Error loading location selects:', e);
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, [useOnline]);

  const siteOptions: SiteOption[] = sites.map(site => ({ label: site.name, value: site.id }));

  return { loading, error, sites, siteOptions, zoneTypeOptions: zoneTypes, siteTypeOptions: siteTypes };
}
