import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StorageService } from '@utils/storage';
import { useTenantPreparationStore } from '@store/index';
import {
  SelectData,
  CategoryType,
  Family,
  Specie,
  MetaFeature,
  getFamilyBySpecie,
  getSpecieByCommonName,
} from '../data/selectService';
import {
  getLocalAllSelectData,
  getLocalCategoryTypes,
  getLocalZoneTypes,
  getLocalSiteTypes,
  probeLocalDb,
} from '../data/localSelectService';

/**
 * RegisterCatalogsProvider — fuente única de catálogos del formulario de registro/edición.
 *
 * Offline-first estricto: lee SQLite y SOLO SQLite (sin fetch online de catálogos), una vez
 * al entrar al formulario, y comparte el resultado a todos los steps. Evita el spinner por
 * step y el refetch por flicker de NetInfo (no depende de la conectividad).
 *
 * Estados:
 * - loading: carga inicial.
 * - error:   DB local ilegible ('db') o catálogos globales incompletos ('catalogs').
 * - empty:   sin tenant activo → gate "Preparar tenant para campo".
 * - ready:   catálogos globales listos; navegación entre steps instantánea. 0 sitios
 *            es válido: el usuario crea el primer sitio inline en StepLocation.
 */

export type CatalogStatus = 'loading' | 'ready' | 'empty' | 'error';
export type CatalogErrorDetail = 'db' | 'catalogs';

// IDs de categorías que consumen StepAdvanceMeasurement (1), StepPhytosanitary (1-5) y StepRisks (6-8).
export const REGISTER_CATEGORY_IDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

type CatalogOption = { id: number; nombre: string };

interface RegisterCatalogsValue {
  status: CatalogStatus;
  errorDetail?: CatalogErrorDetail;
  tenantId: number | null;
  selectData: SelectData;
  metaFeatures: MetaFeature[];
  categoryTypesById: Record<number, CategoryType[]>;
  zoneTypes: CatalogOption[];
  siteTypes: CatalogOption[];
  lookupFamilyBySpecie: (specieId?: number) => Family | undefined;
  lookupSpecieByCommonName: (commonNameId?: number) => Specie | undefined;
  /** Recarga local (p. ej. tras crear un ítem offline). */
  refreshCatalogs: () => Promise<void>;
}

const EMPTY_SELECT_DATA: SelectData = {
  families: [],
  species: [],
  parishes: [],
  commonNames: [],
  sites: [],
  categories: [],
  metaFeatures: [],
};

const RegisterCatalogsContext = createContext<RegisterCatalogsValue | null>(null);

export function useRegisterCatalogs(): RegisterCatalogsValue {
  const ctx = useContext(RegisterCatalogsContext);
  if (!ctx) throw new Error('useRegisterCatalogs debe usarse dentro de <RegisterCatalogsProvider>');
  return ctx;
}

const buildCategoryTypesById = (lists: CategoryType[][]): Record<number, CategoryType[]> => {
  const map: Record<number, CategoryType[]> = {};
  REGISTER_CATEGORY_IDS.forEach((id, index) => {
    map[id] = lists[index] ?? [];
  });
  return map;
};

// Completitud de catálogos globales (no tenant-scoped): el seed solo corre si tb_arbol está vacía
// y meta_features no entra en la preparación de tenant, así que pueden faltar y dejar selects vacíos.
const areGlobalCatalogsComplete = (
  categoryTypesById: Record<number, CategoryType[]>,
  zoneTypes: CatalogOption[],
  siteTypes: CatalogOption[],
  metaFeatures: MetaFeature[],
): boolean => {
  const everyCategoryHasRows = REGISTER_CATEGORY_IDS.every(
    id => (categoryTypesById[id]?.length ?? 0) > 0,
  );
  return everyCategoryHasRows && zoneTypes.length > 0 && siteTypes.length > 0 && metaFeatures.length > 0;
};

export function RegisterCatalogsProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<CatalogStatus>('loading');
  const [errorDetail, setErrorDetail] = useState<CatalogErrorDetail | undefined>();
  const [tenantId, setTenantId] = useState<number | null>(null);
  const [selectData, setSelectData] = useState<SelectData>(EMPTY_SELECT_DATA);
  const [categoryTypesById, setCategoryTypesById] = useState<Record<number, CategoryType[]>>({});
  const [zoneTypes, setZoneTypes] = useState<CatalogOption[]>([]);
  const [siteTypes, setSiteTypes] = useState<CatalogOption[]>([]);

  const load = useCallback(async () => {
    setStatus('loading');
    setErrorDetail(undefined);

    // Tenant activo (base: getSelectedTenantId; el source usaba getSelectedTenantContext().tenantId).
    const activeTenantId = await StorageService.getSelectedTenantId();
    setTenantId(activeTenantId);

    // Probe de salud de DB: distingue fallo de SQLite/schema de "sin datos".
    try {
      await probeLocalDb();
    } catch (e) {
      console.error('[RegisterCatalogs] DB local ilegible', e);
      setStatus('error');
      setErrorDetail('db');
      return;
    }

    // Gate de tenant: sin tenant no se opera offline. Es el único caso de 'empty'.
    if (activeTenantId == null) {
      setStatus('empty');
      return;
    }

    try {
      const [data, categoryLists, zones, places] = await Promise.all([
        getLocalAllSelectData(),
        Promise.all(REGISTER_CATEGORY_IDS.map(id => getLocalCategoryTypes(id))),
        getLocalZoneTypes(),
        getLocalSiteTypes(),
      ]);

      const byId = buildCategoryTypesById(categoryLists);

      // Completitud de globales: si faltan, los steps mostrarían selects vacíos.
      // Incluye zoneTypes y siteTypes, requeridos para crear el primer sitio inline.
      if (!areGlobalCatalogsComplete(byId, zones, places, data.metaFeatures)) {
        console.warn('[RegisterCatalogs] catálogos globales incompletos');
        setSelectData(data);
        setCategoryTypesById(byId);
        setZoneTypes(zones);
        setSiteTypes(places);
        setStatus('error');
        setErrorDetail('catalogs');
        return;
      }

      // 0 sitios es estado válido: tenant preparado sin sitios aún. El usuario crea el
      // primer sitio inline en StepLocation (insertLocalSite, id reservado negativo).
      setSelectData(data);
      setCategoryTypesById(byId);
      setZoneTypes(zones);
      setSiteTypes(places);
      setStatus('ready');
    } catch (e) {
      console.error('[RegisterCatalogs] error cargando catálogos locales', e);
      setStatus('error');
      setErrorDetail('db');
    }
  }, []);

  // Carga única al montar el provider (al entrar al formulario). No depende de NetInfo:
  // el flicker de señal no debe re-disparar la carga de catálogos ya en memoria.
  useEffect(() => {
    load();
  }, [load]);

  // Si el formulario se abrió sin catálogos ("Tenant no preparado") y la preparación termina con el
  // usuario aún aquí, recargar sin obligarlo a pulsar Reintentar. Con catálogos ya listos no se
  // recarga: el gate desmontaría los steps a mitad de un registro.
  const preparationStatus = useTenantPreparationStore((s) => s.status);
  useEffect(() => {
    if (preparationStatus === 'done' && status !== 'ready' && status !== 'loading') {
      load();
    }
  }, [preparationStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const lookupFamilyBySpecie = useCallback(
    (specieId?: number) => getFamilyBySpecie(selectData.families, selectData.species, specieId),
    [selectData.families, selectData.species],
  );

  const lookupSpecieByCommonName = useCallback(
    (commonNameId?: number) => getSpecieByCommonName(selectData.species, selectData.commonNames, commonNameId),
    [selectData.species, selectData.commonNames],
  );

  const value = useMemo<RegisterCatalogsValue>(
    () => ({
      status,
      errorDetail,
      tenantId,
      selectData,
      metaFeatures: selectData.metaFeatures,
      categoryTypesById,
      zoneTypes,
      siteTypes,
      lookupFamilyBySpecie,
      lookupSpecieByCommonName,
      refreshCatalogs: load,
    }),
    [
      status,
      errorDetail,
      tenantId,
      selectData,
      categoryTypesById,
      zoneTypes,
      siteTypes,
      lookupFamilyBySpecie,
      lookupSpecieByCommonName,
      load,
    ],
  );

  return <RegisterCatalogsContext.Provider value={value}>{children}</RegisterCatalogsContext.Provider>;
}
