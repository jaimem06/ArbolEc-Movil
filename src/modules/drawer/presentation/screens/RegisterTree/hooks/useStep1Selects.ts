import { useMemo } from 'react';
import {
  getSpeciesByFamily, getCommonNamesBySpecie,
  uniqueSiteTypes, uniqueSectionsBySites, uniqueAcronymsBySites,
  getFamilyBySpecie, getSpecieByCommonName,
  getSpeciesByCommonNameText, getCommonNameId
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

  // Desdupe por NOMBRE prefiriendo la fila verificada (id del servidor, positivo) sobre la
  // pendiente (id reservado negativo, creada offline). Evita opciones duplicadas en el picker
  // cuando una entrada creada offline ya fue sincronizada y vuelve a bajar con su id real.
  const dedupeByNamePreferVerified = (opts: Option[]): Option[] => {
    const byName = new Map<string, Option>();
    for (const o of opts) {
      if (!o.label || o.value == null || o.label.trim() === '') continue;
      const key = o.label.trim().toLowerCase();
      const existing = byName.get(key);
      if (!existing) { byName.set(key, o); continue; }
      const existingVerified = typeof existing.value === 'number' && existing.value > 0;
      const candidateVerified = typeof o.value === 'number' && o.value > 0;
      if (!existingVerified && candidateVerified) byName.set(key, o);
    }
    return Array.from(byName.values());
  };

  const familyOptions: Option[] = useMemo(() =>
    dedupeByNamePreferVerified(
      families
        .filter(f => f?.id != null && f?.name && f.name.trim() !== '')
        .map(f => ({ label: String(f.name).trim(), value: f.id, estadoValidacion: f.estadoValidacion ?? 'verificado' }))
    ),
    [families]
  );

  const specieOptions: Option[] = useMemo(() =>
    dedupeByNamePreferVerified(
      getSpeciesByFamily(species, selected.familyId)
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id, estadoValidacion: s.estadoValidacion ?? 'verificado' }))
    ),
    [species, selected.familyId]
  );

  // Todas las especies sin filtrar por familia (para búsqueda inversa)
  const allSpecieOptions: Option[] = useMemo(() =>
    dedupeByNamePreferVerified(
      species
        .filter(s => s?.id != null && s?.scientificName && s.scientificName.trim() !== '')
        .map(s => ({ label: String(s.scientificName).trim(), value: s.id, estadoValidacion: s.estadoValidacion ?? 'verificado' }))
    ),
    [species]
  );

  const commonNameOptions: Option[] = useMemo(() =>
    dedupeByNamePreferVerified(
      getCommonNamesBySpecie(commons, selected.specieId)
        .filter(c => c?.id != null && c?.name && c.name.trim() !== '')
        .map(c => ({ label: String(c.name).trim(), value: c.id, estadoValidacion: c.estadoValidacion ?? 'verificado' }))
    ),
    [commons, selected.specieId]
  );

  // Todos los nombres comunes sin filtrar por especie (búsqueda inversa): un option por
  // nombre (A2), prefiriendo la fila verificada. La desambiguación a especie la resuelve StepGeneral.
  const allCommonNameOptions: Option[] = useMemo(() =>
    dedupeByNamePreferVerified(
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
          // El selector de sitio usa el nombre como value, así que la dedupe por value ya
          // colapsa nombre duplicado; preferir la entrada verificada cuando coexisten.
          value: String(site.name),
          estadoValidacion: site.estadoValidacion ?? 'verificado',
        }))
        .sort((a, b) => (b.estadoValidacion === 'verificado' ? 1 : 0) - (a.estadoValidacion === 'verificado' ? 1 : 0))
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

  // Todas las especies que comparten un nombre común (por texto): base de la desambiguación por chips.
  const lookupSpeciesByCommonNameText = (name?: string) =>
    getSpeciesByCommonNameText(species, commons, name);

  // id_ps exacto para (nombre común, especie) ya elegidos.
  const resolveCommonNameId = (name?: string, specieId?: number) =>
    getCommonNameId(commons, name, specieId);

  return {
    loading, error,
    familyOptions, specieOptions, allSpecieOptions, commonNameOptions, allCommonNameOptions,
    parishOptions, siteTypeOptions, siteOptions, sectionOptions, acronymOptions,
    // Lookup inverso
    lookupFamilyBySpecie,
    lookupSpecieByCommonName,
    lookupSpeciesByCommonNameText,
    resolveCommonNameId,
    // Datos crudos para lookups adicionales
    families,
    species,
    commonNames: commons,
  };
}
