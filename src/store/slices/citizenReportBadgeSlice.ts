import { create } from 'zustand';
import { fetchOpenReportCount } from '@modules/citizenReport/data/citizenReportService';
import { getTenantIdFromRawToken, isAdmin } from '@modules/auth/data/authService';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';

/** Evita pedir el conteo cada vez que se abre el menú. */
const BADGE_TTL_MS = 60 * 1000;

interface CitizenReportBadgeStore {
  /** Reportes que esperan acción del usuario: asignados abiertos (+ por asignar del tenant si es admin). */
  count: number;
  fetchedAt: number;
  refresh: (options?: { force?: boolean }) => Promise<void>;
  reset: () => void;
}

let inFlight: Promise<void> | null = null;

/**
 * Badge de "Reportes Ciudadanos" en el menú. Requiere red; ante cualquier fallo conserva el último
 * valor (el menú nunca debe romperse por esto).
 */
export const useCitizenReportBadgeStore = create<CitizenReportBadgeStore>((set, get) => ({
  count: 0,
  fetchedAt: 0,
  refresh: async (options = {}) => {
    if (!options.force && Date.now() - get().fetchedAt < BADGE_TTL_MS) return;
    if (inFlight) return inFlight;
    inFlight = (async () => {
      try {
        const [token, publicMode] = await Promise.all([StorageService.getToken(), StorageService.getPublicMode()]);
        if (!token || publicMode) {
          set({ count: 0, fetchedAt: Date.now() });
          return;
        }
        if (!(await hasInternetConnection())) return;
        const count = await fetchOpenReportCount({ isAdmin: isAdmin(token), tenantId: getTenantIdFromRawToken(token) });
        set({ count, fetchedAt: Date.now() });
      } catch {
        // Se conserva el último conteo.
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  },
  reset: () => set({ count: 0, fetchedAt: 0 }),
}));
