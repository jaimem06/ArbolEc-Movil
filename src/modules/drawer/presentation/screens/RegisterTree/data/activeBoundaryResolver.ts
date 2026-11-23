import { getCurrentTenantMapConfig, syncTenantBoundaryFromApi } from '@utils/tenantMapConfig';
import { StorageService } from '@utils/storage';

type TenantMapConfig = Awaited<ReturnType<typeof getCurrentTenantMapConfig>>;
type BoundaryGeoJson = NonNullable<TenantMapConfig['boundaryGeoJson']>;

export type BoundaryResolution =
  | { ok: true; tenantId: number; boundaryGeoJson: BoundaryGeoJson }
  | { ok: false; message: string };

export interface ActiveBoundaryResolver {
  /** Polígono del tenant activo para validar coordenadas. Cachea por tenant en memoria. */
  resolve(): Promise<BoundaryResolution>;
  /** Olvida el polígono cacheado (p. ej. al volver a la pantalla, por si se re-preparó el tenant). */
  invalidate(): void;
}

/**
 * Resolver con caché del polígono del tenant activo.
 *
 * Sin caché, cada salida del paso de ubicación (siguiente, deslizar o tocar el Stepper) leía el
 * tenant completo de AsyncStorage y volvía a parsear/normalizar el polígono del cantón, que puede
 * pesar cientos de KB: ese trabajo bloqueaba el hilo de JavaScript justo en el toque y hacía sentir
 * lenta la navegación. Ahora se hace una vez por tenant y por visita a la pantalla; la única lectura
 * por toque es el id del tenant seleccionado, para detectar un cambio de tenant.
 */
export const createActiveBoundaryResolver = (): ActiveBoundaryResolver => {
  let cached: { tenantId: number; boundaryGeoJson: BoundaryGeoJson } | null = null;
  let inFlight: Promise<BoundaryResolution> | null = null;

  const load = async (): Promise<BoundaryResolution> => {
    const tenantConfig = await getCurrentTenantMapConfig({ allowDefaultFallback: false });
    if (!tenantConfig.tenantId) {
      return {
        ok: false,
        message: 'No hay un tenant activo válido. Activa un tenant antes de capturar la ubicación.',
      };
    }

    let boundaryGeoJson = tenantConfig.boundaryGeoJson;
    if (!boundaryGeoJson) {
      boundaryGeoJson = await syncTenantBoundaryFromApi(tenantConfig.tenantId, { requireAreaBoundary: true });
    }
    if (!boundaryGeoJson) {
      return {
        ok: false,
        message: 'No se pudo validar la ubicación porque el tenant activo no tiene un boundary_geojson poligonal configurado.',
      };
    }

    cached = { tenantId: tenantConfig.tenantId, boundaryGeoJson };
    return { ok: true, ...cached };
  };

  return {
    async resolve() {
      const selectedTenantId = await StorageService.getSelectedTenantId();
      if (cached && selectedTenantId === cached.tenantId) return { ok: true, ...cached };
      if (cached && selectedTenantId !== cached.tenantId) cached = null;
      if (!inFlight) {
        inFlight = load().finally(() => { inFlight = null; });
      }
      return inFlight;
    },
    invalidate() {
      cached = null;
    },
  };
};
