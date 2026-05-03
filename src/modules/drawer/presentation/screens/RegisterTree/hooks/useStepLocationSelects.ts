import { useState, useEffect } from 'react';
import { fetchSites, Site } from '../data/selectService';
import { getLocalSites } from '../data/localSelectService';

interface SiteOption {
  label: string;
  value: number | string;
}

export function useStepLocationSelects(useOnline: boolean) {
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadSites = async () => {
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
      } catch (e: any) {
        setError(e.message || 'Failed to load sites');
        console.error('Error loading sites:', e);
      } finally {
        setLoading(false);
      }
    };

    loadSites();
  }, [useOnline]);

  const siteOptions: SiteOption[] = [
    ...sites.map(site => ({ label: site.name, value: site.id })),
    { label: '+ Agregar nuevo sitio', value: '__ADD_NEW__' },
  ];

  return { loading, error, sites, siteOptions };
}
