import { useEffect, useMemo, useState } from 'react';
import {
  fetchAllSelectData,
  Family, Specie, Parish, CommonName, Site,
  getSpeciesByFamily, getCommonNamesBySpecie, getSitesByParishAndType,
  uniqueSiteTypes, uniqueSiteNames, uniqueSectionsBySites, uniqueAcronymsBySites,
  getFamilyBySpecie, getSpecieByCommonName
} from '../data/selectService';
import { getLocalAllSelectData } from '../data/localSelectService';

type Option = { label: string; value: number | string };

export function useStep1Selects(selected: {
  familyId?: number; specieId?: number; parishId?: number; siteName?: string; siteType?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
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
        console.warn('API fetch failed, trying local DB:', e);
        try {
          const localData = await getLocalAllSelectData();
          if (!mounted) return;
          setFamilies(localData.families ?? []);
          setSpecies(localData.species ?? []);
          setParishes(localData.parishes ?? []);
          setCommons(localData.commonNames ?? []);
          setSites(localData.sites ?? []);
        } catch (localError) {
          console.error('Local DB fetch failed:', localError);
          setError(e?.message || 'Error al cargar selects');
        }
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

  // Todas las especies sin filtrar por familia (para búsqueda inversa)
  const allSpecieOptions: Option[] = useMemo(() =>
    dedupe(
      species
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id }))
    ),
    [species]
  );

  const commonNameOptions: Option[] = useMemo(() =>
    dedupe(
      getCommonNamesBySpecie(commons, selected.specieId)
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id }))
    ),
    [commons, selected.specieId]
  );

  // Todos los nombres comunes sin filtrar por especie (para búsqueda inversa)
  const allCommonNameOptions: Option[] = useMemo(() =>
    dedupe(
      commons
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id }))
    ),
    [commons]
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

  const siteOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueSiteNames(sites)
        .filter(Boolean)
        .map(n => ({ label: String(n), value: String(n) }))
    ),
    [sites]
  );

  const sectionOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueSectionsBySites(sites)
        .filter(Boolean)
        .map(s => ({ label: String(s), value: String(s) }))
    ),
    [sites]
  );

  const acronymOptions: Option[] = useMemo(() =>
    dedupe(
      uniqueAcronymsBySites(sites)
        .filter(Boolean)
        .map(a => ({ label: String(a), value: String(a) }))
    ),
    [sites]
  );

  // Funciones de lookup inverso
  const lookupFamilyBySpecie = (specieId?: number) =>
    getFamilyBySpecie(families, species, specieId);

  const lookupSpecieByCommonName = (commonNameId?: number) =>
    getSpecieByCommonName(species, commons, commonNameId);

  return {
    loading, error,
    familyOptions, specieOptions, allSpecieOptions, commonNameOptions, allCommonNameOptions,
    parishOptions, siteTypeOptions, siteOptions, sectionOptions, acronymOptions,
    // Lookup inverso
    lookupFamilyBySpecie,
    lookupSpecieByCommonName,
    // Datos crudos para lookups adicionales
    families,
    species,
    commonNames: commons,
  };
}