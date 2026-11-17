import { StorageService } from '@utils/storage'

/**
 * Alcance del inventario que la app descarga y lista: el tenant activo y los tenants que comparten
 * cantón con él (`?scope=canton` en /tree/tenant-locations, /sync/site-tenants y /sync/site-sections).
 * Es la misma base que la búsqueda avanzada de la web, que filtra por cantón y mezcla las instituciones
 * que trabajan en él. El servidor decide qué tenants entran y lo devuelve en `scopeTenantIds`; la app lo
 * recuerda por tenant activo para filtrar la lista y reconciliar el espejo. Registrar y editar siguen
 * siendo solo sobre el tenant activo (la API lo exige por tenant del árbol).
 */
export const INVENTORY_SCOPE_QUERY = 'scope=canton'

const unique = (ids: number[]): number[] =>
  Array.from(new Set(ids.filter((id) => Number.isFinite(id) && id > 0)))

/** Tenants del alcance guardados para el tenant activo; siempre incluye al activo. */
export const getInventoryTenantIds = async (activeTenantId: number): Promise<number[]> => {
  const stored = await StorageService.getInventoryTenantIds(activeTenantId)
  return unique([activeTenantId, ...stored])
}

/** Guarda los tenants del alcance que devolvió el servidor (si envió el campo). */
export const rememberInventoryTenantIds = async (
  activeTenantId: number | null | undefined,
  scopeTenantIds: unknown,
): Promise<void> => {
  if (!activeTenantId || !Array.isArray(scopeTenantIds)) return
  const ids = unique([activeTenantId, ...scopeTenantIds.map((id) => Number(id))])
  await StorageService.saveInventoryTenantIds(activeTenantId, ids)
}
