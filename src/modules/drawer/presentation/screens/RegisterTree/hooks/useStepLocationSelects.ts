import { useState, useEffect } from 'react';
import { db } from '../../../../../../db';
import { tb_sitio } from '../../../../../../db/schema/sitio';
import { fetchSites, Site } from '../data/selectService';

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
          sitesData = await fetchSites();
        } else {
          if (!db) {
            throw new Error('Database not available for offline mode');
          }
          const result = await db.select().from(tb_sitio).all();
          sitesData = result.map(s => ({
            id: s.id_s,
            name: s.nombre,
            type: '',
            acronym: '',
            section: '',
            parishId: 0,
          }));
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
  }, [db, useOnline]);

  const siteOptions: SiteOption[] = [
    ...sites.map(site => ({ label: site.name, value: site.id })),
    { label: '+ Agregar nuevo sitio', value: '__ADD_NEW__' },
  ];

  return { loading, error, sites, siteOptions };
}
