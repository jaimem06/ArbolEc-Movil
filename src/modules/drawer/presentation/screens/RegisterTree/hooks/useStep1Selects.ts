import { useMemo } from 'react';
import {
  getSpeciesByFamily, getCommonNamesBySpecie,
  uniqueSiteTypes, uniqueSectionsBySites, uniqueAcronymsBySites,
  getFamilyBySpecie, getSpecieByCommonName
} from '../data/selectService';
import { useRegisterCatalogs } from '../context/RegisterCatalogsContext';

type Option = { label: string; value: number | string; estadoValidacion?: string };

export function useStep1Selects(selected: {
  familyId?: number; specieId?: number; parishId?: number; siteName?: string; siteType?: string;
}) {
  // Catálogos precargados local-first desde el provider (sin fetch online ni spinner por step).
  const { selectData, status, errorDetail } = useRegisterCatalogs();
  const loading = status === 'loading';
  const error = status === 'error'
    ? (errorDetail === 'db' ? 'Error de base de datos local' : 'Catálogos incompletos')
    : undefined;
  const families = selectData.families;
  const species = selectData.species;
  const parishes = selectData.parishes;
  const commons = selectData.commonNames;
  const sites = selectData.sites;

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
        .map(f => ({ label: String(f.name).trim(), value: f.id, estadoValidacion: f.estadoValidacion ?? 'verificado' }))
    ),
    [families]
  );

  const specieOptions: Option[] = useMemo(() =>
    dedupe(
      getSpeciesByFamily(species, selected.familyId)
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id, estadoValidacion: s.estadoValidacion ?? 'verificado' }))
    ),
    [species, selected.familyId]
  );

  // Todas las especies sin filtrar por familia (para búsqueda inversa)
  const allSpecieOptions: Option[] = useMemo(() =>
    dedupe(
      species
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id, estadoValidacion: s.estadoValidacion ?? 'verificado' }))
    ),
    [species]
  );

  const commonNameOptions: Option[] = useMemo(() =>
    dedupe(
      getCommonNamesBySpecie(commons, selected.specieId)
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id, estadoValidacion: c.estadoValidacion ?? 'verificado' }))
    ),
    [commons, selected.specieId]
  );

  // Todos los nombres comunes sin filtrar por especie (para búsqueda inversa)
  const allCommonNameOptions: Option[] = useMemo(() =>
    dedupe(
      commons
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id, estadoValidacion: c.estadoValidacion ?? 'verificado' }))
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
      sites
        .filter(site => site?.name)
        .map(site => ({
          label: String(site.name),
          value: String(site.name),
          estadoValidacion: site.estadoValidacion ?? 'verificado',
        }))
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
