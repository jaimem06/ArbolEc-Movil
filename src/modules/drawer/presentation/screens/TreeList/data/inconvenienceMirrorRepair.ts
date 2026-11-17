import { getDb } from '../../../../../database/config';
import { sql } from 'drizzle-orm';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';
import { LocalVersionStore } from '@sync/LocalVersionStore';
import { SyncCoordinator } from '@sync/SyncCoordinator';

export interface InconvenienceMirrorHealth {
  tenantId: number;
  hasTrees: boolean;
  hasInconveniences: boolean;
}

/** ¿El espejo del tenant activo tiene árboles y algún inconveniente? Dos EXISTS: cuesta lo mismo con 10 o 10 000 filas. */
export const getInconvenienceMirrorHealth = async (): Promise<InconvenienceMirrorHealth | null> => {
  const tenantId = await StorageService.getSelectedTenantId();
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) return null;
  const [row] = await getDb()
    .select({
      hasTrees: sql<number>`EXISTS (SELECT 1 FROM tb_arbol a WHERE CAST(a.tenantId AS INTEGER) = ${tenantId}
        AND CAST(COALESCE(a.habilitado, 1) AS INTEGER) = 1)`,
      hasInconveniences: sql<number>`EXISTS (SELECT 1 FROM tb_inconveniente ti JOIN tb_arbol a ON a.id_a = ti.idArbol
        WHERE CAST(a.tenantId AS INTEGER) = ${tenantId})`,
    })
    .from(sql`(SELECT 1) d`);
  return { tenantId, hasTrees: Number(row?.hasTrees) === 1, hasInconveniences: Number(row?.hasInconveniences) === 1 };
};

/** Entre comprobaciones del mismo tenant: una consulta al manifiesto del servidor como máximo cada 5 min. */
const REFRESH_MIN_INTERVAL_MS = 5 * 60 * 1000;
const lastRefreshByTenant = new Map<number, number>();

/**
 * Mantiene al día el espejo de árboles antes de filtrar. Sincroniza el recurso `trees` (y sus
 * dependencias) con el servidor: si nada cambió el coordinador lo omite tras leer el manifiesto; si
 * cambió la versión o el contrato (p. ej. v14 inconvenientes, v15 árboles de prueba vencidos) hace la
 * descarga completa sin pedir "Preparar tenant". Si el espejo tiene árboles pero ningún inconveniente
 * (bajado antes de v14), invalida la versión local para forzar la descarga. Requiere red; se limita a
 * una vez cada 5 min por tenant. Devuelve true si los árboles se volvieron a descargar.
 */
export const ensureTreeMirrorUpToDate = async (options: { force?: boolean } = {}): Promise<boolean> => {
  try {
    const health = await getInconvenienceMirrorHealth();
    if (!health) return false;
    const last = lastRefreshByTenant.get(health.tenantId) ?? 0;
    if (!options.force && Date.now() - last < REFRESH_MIN_INTERVAL_MS) return false;
    if (!(await hasInternetConnection())) return false;
    lastRefreshByTenant.set(health.tenantId, Date.now());

    if (health.hasTrees && !health.hasInconveniences) {
      console.warn(`[TreeList] espejo del tenant ${health.tenantId} sin inconvenientes: se vuelve a descargar el inventario.`);
      await LocalVersionStore.invalidate('trees');
    }
    const results = await SyncCoordinator.sync(['trees']);
    const treeResult = results.find((result) => result.resource === 'trees');
    return Boolean(treeResult && !treeResult.error && !treeResult.skipped);
  } catch (error) {
    console.warn('[TreeList] no se pudo actualizar el espejo de árboles:', error);
    return false;
  }
};
