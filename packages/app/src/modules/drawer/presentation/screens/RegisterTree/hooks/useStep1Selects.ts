import { useEffect, useMemo, useState } from 'react';
import {
  fetchAllSelectData,
  Family, Specie, Parish, CommonName, Site,
  getSpeciesByFamily, getCommonNamesBySpecie, getSitesByParishAndType,
  uniqueSiteTypes, uniqueSiteNames, uniqueSectionsBySites, uniqueAcronymsBySites
} from '../data/selectService';

type Option = { label: string; value: number | string };

export function useStep1Selects(selected: {
  familyId?: number; specieId?: number; parishId?: number; siteName?: string; siteType?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|undefined>();
  const [families, setFamilies] = useState<Family[]>([]);
  const [species, setSpecies] = useState<Specie[]>([]);
  const [parishes, setParishes] = useState<Parish[]>([]);
  const [commons, setCommons] = useState<CommonName[]>([]);
  const [sites, setSites] = useState<Site[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const data = await fetchAllSelectData();
        if (!mounted) return;
        setFamilies(data.families ?? []);
        setSpecies(data.species ?? []);
        setParishes(data.parishes ?? []);
        setCommons(data.commonNames ?? []);
        setSites(data.sites ?? []);
      } catch (e: any) {
        setError(e?.message || 'Error al cargar selects');
      } finally { setLoading(false); }
    })();
    return () => { mounted = false; };
  }, []);

  // util para desduplicar por value y filtrar indefinidos
  const dedupe = (opts: Option[]) => {
    const seen = new Set<string | number>();
    return opts.filter(o => {
      // Filtrar opciones sin label o value válido
      if (!o.label || o.value == null || o.label.trim() === '') return false;
      
      // Crear key única para deduplicar
      const key = `${o.label}-${o.value}`;
      if (seen.has(key)) return false;
      
      seen.add(key);
      return true;
    });
  };

  const familyOptions: Option[] = useMemo(() =>
    dedupe(
      families
        .filter(f => f?.id != null && f?.name && f.name.trim() !== '')
        .map(f => ({ label: String(f.name).trim(), value: f.id }))
    ),
    [families]
  );

  const specieOptions: Option[] = useMemo(() =>
    dedupe(
      getSpeciesByFamily(species, selected.familyId)
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id }))
    ),
    [species, selected.familyId]
  );

  const commonNameOptions: Option[] = useMemo(() =>
    dedupe(
      getCommonNamesBySpecie(commons, selected.specieId)
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id }))
    ),
    [commons, selected.specieId]
  );

  const parishOptions: Option[] = useMemo(() =>
    dedupe(
      parishes
        .filter(p => p?.id != null && p?.name)
        .map(p => ({ label: String(p.name), value: p.id }))
    ),
    [parishes]
  );

  const siteTypeOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueSiteTypes(sites)
        .filter(Boolean)
        .map(type => ({ label: String(type), value: String(type) }))
    ),
    [sites]
  );

  const sitesFiltered = useMemo(
    () => getSitesByParishAndType(sites, selected.parishId, selected.siteType),
    [sites, selected.parishId, selected.siteType]
  );

  const siteOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueSiteNames(sitesFiltered)
        .filter(Boolean)
        .map(n => ({ label: String(n), value: String(n) }))
    ),
    [sitesFiltered]
  );

  const sectionOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueSectionsBySites(sitesFiltered)
        .filter(Boolean)
        .map(s => ({ label: String(s), value: String(s) }))
    ),
    [sitesFiltered]
  );

  const acronymOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueAcronymsBySites(sitesFiltered)
        .filter(Boolean)
        .map(a => ({ label: String(a), value: String(a) }))
    ),
    [sitesFiltered]
  );

  return {
    loading, error,
    familyOptions, specieOptions, commonNameOptions,
    parishOptions, siteTypeOptions, siteOptions, sectionOptions, acronymOptions,
  };
}
