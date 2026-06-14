import { useEffect, useMemo, useState } from 'react';
import {
  fetchAllSelectData,
  Family, Specie, Parish, CommonName, Site,
  getSpeciesByFamily, getCommonNamesBySpecie,
  uniqueSiteTypes, uniqueSiteNames, uniqueSectionsBySites, uniqueAcronymsBySites,
  getFamilyBySpecie, getSpecieByCommonName
} from '../data/selectService';
import { getLocalAllSelectData } from '../data/localSelectService';

type Option = { label: string; value: number | string; estadoValidacion?: string; isNew?: boolean };

export function useStep1Selects(selected: {
  familyId?: number; specieId?: number; parishId?: number; siteName?: string; siteType?: string;
}, preferOnlineCatalogs: boolean = false) {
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
        const data = preferOnlineCatalogs
          ? await fetchAllSelectData()
          : await getLocalAllSelectData();

        if (!mounted) return;
        setFamilies(data.families ?? []);
        setSpecies(data.species ?? []);
        setParishes(data.parishes ?? []);
        setCommons(data.commonNames ?? []);
        setSites(data.sites ?? []);
        setError(undefined);
      } catch (e: any) {
        try {
          const fallback = await getLocalAllSelectData();
          if (!mounted) return;
          setFamilies(fallback.families ?? []);
          setSpecies(fallback.species ?? []);
          setParishes(fallback.parishes ?? []);
          setCommons(fallback.commonNames ?? []);
          setSites(fallback.sites ?? []);
          setError(undefined);
        } catch (fallbackError: any) {
          if (!mounted) return;
          setError(fallbackError?.message || e?.message || 'Error al cargar catálogos');
        }
      } finally { setLoading(false); }
    })();
    return () => { mounted = false; };
  }, [preferOnlineCatalogs]);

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
        .map(f => ({ label: String(f.name).trim(), value: f.id, estadoValidacion: f.estadoValidacion ?? 'verificado', isNew: f.estadoValidacion === 'pendiente' }))
    ),
    [families]
  );

  const specieOptions: Option[] = useMemo(() =>
    dedupe(
      getSpeciesByFamily(species, selected.familyId)
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id, estadoValidacion: s.estadoValidacion ?? 'verificado', isNew: s.estadoValidacion === 'pendiente' }))
    ),
    [species, selected.familyId]
  );

  // Todas las especies sin filtrar por familia (para búsqueda inversa)
  const allSpecieOptions: Option[] = useMemo(() =>
    dedupe(
      species
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id, estadoValidacion: s.estadoValidacion ?? 'verificado', isNew: s.estadoValidacion === 'pendiente' }))
    ),
    [species]
  );

  const commonNameOptions: Option[] = useMemo(() =>
    dedupe(
      getCommonNamesBySpecie(commons, selected.specieId)
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id, estadoValidacion: c.estadoValidacion ?? 'verificado', isNew: c.estadoValidacion === 'pendiente' }))
    ),
    [commons, selected.specieId]
  );

  // Todos los nombres comunes sin filtrar por especie (para búsqueda inversa)
  const allCommonNameOptions: Option[] = useMemo(() =>
    dedupe(
      commons
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id, estadoValidacion: c.estadoValidacion ?? 'verificado', isNew: c.estadoValidacion === 'pendiente' }))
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