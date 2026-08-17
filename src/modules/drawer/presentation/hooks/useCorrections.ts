import { useCallback, useEffect, useState } from 'react';
import { StorageService } from '@utils/storage';
import { SyncCoordinator } from '@sync/SyncCoordinator';
import { getCurrentUserId } from '../screens/RegisterTree/data/serverTreeService';
import {
  getCorrectionTrees,
  type CorrectionTreeItem,
} from '../screens/Corrections/data/correctionsService';

interface UseCorrectionsResult {
  mine: CorrectionTreeItem[];
  team: CorrectionTreeItem[];
  loading: boolean;
  error: string | null;
  /** No hay tenant seleccionado: el flujo operativo está bloqueado. */
  tenantMissing: boolean;
  refresh: () => Promise<void>;
  /** true mientras el pull-to-refresh baja cambios del servidor. */
  syncing: boolean;
  /** Pull-to-refresh: sync de árboles desde el servidor + re-lectura local. */
  syncAndRefresh: () => Promise<void>;
}

/**
 * Estado de UI para la pantalla "Por Corregir". Carga desde SQLite (offline-first) los árboles
 * del tenant en 'en_revision', separados en "Míos" y "Del equipo".
 */
export const useCorrections = (): UseCorrectionsResult => {
  const [mine, setMine] = useState<CorrectionTreeItem[]>([]);
  const [team, setTeam] = useState<CorrectionTreeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tenantMissing, setTenantMissing] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userId, tenantId] = await Promise.all([
        getCurrentUserId(),
        StorageService.getSelectedTenantId(),
      ]);

      if (!tenantId) {
        setTenantMissing(true);
        setMine([]);
        setTeam([]);
        return;
      }
      setTenantMissing(false);

      const { mine: mineTrees, team: teamTrees } = await getCorrectionTrees(userId, tenantId);
      setMine(mineTrees);
      setTeam(teamTrees);
    } catch (err) {
      console.warn('[useCorrections] load error:', err);
      setError('No se pudieron cargar los árboles por corregir.');
      setMine([]);
      setTeam([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Pull-to-refresh: baja del servidor los cambios de árboles (observaciones/estado de revisión
  // nuevos del revisor) ANTES de re-leer local. SyncCoordinator maneja offline sin lanzar
  // (no-op + reload local), así que el gesto nunca rompe la pantalla.
  const syncAndRefresh = useCallback(async () => {
    setSyncing(true);
    try {
      await SyncCoordinator.sync(['trees']);
    } catch (err) {
      console.warn('[useCorrections] syncAndRefresh error:', err);
    } finally {
      setSyncing(false);
    }
    await load();
  }, [load]);

  useEffect(() => {
    load();
  }, [load]);

  return { mine, team, loading, error, tenantMissing, refresh: load, syncing, syncAndRefresh };
};
