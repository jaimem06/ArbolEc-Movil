import { create } from 'zustand';
import { StorageService } from '@utils/storage';
import { isAdmin } from '@modules/auth/data/authService';
import { TenantLocalRepository } from '@modules/auth/data/tenantLocalRepository';

/**
 * Permisos efectivos de la cuenta en el tenant activo (`canRegister` / `canUpdate` de la API de
 * permisos por asignación) y marcas de sesión que la UI debe respetar.
 *
 * La app solo oculta lo que ya sabe que la API rechazará; la API decide igualmente en cada petición.
 * Fuente: el snapshot local de asignaciones (tb_user_tenant_local), que se refresca desde
 * /user-tenants/me en el Splash, el login, al cambiar de tenant y al volver a primer plano. Un
 * backend sin estos campos deja ambos permisos en true (compatibilidad).
 */
interface TenantPermissionsState {
  tenantId: number | null;
  canRegister: boolean;
  canUpdate: boolean;
  /** La cuenta entró con la contraseña temporal del administrador: debe cambiarla antes de seguir. */
  mustChangePassword: boolean;
  refresh: () => Promise<void>;
  setMustChangePassword: (value: boolean) => void;
  reset: () => void;
}

const ALLOWED = { canRegister: true, canUpdate: true };

let inFlight: Promise<void> | null = null;

export const useTenantPermissionsStore = create<TenantPermissionsState>((set) => ({
  tenantId: null,
  canRegister: true,
  canUpdate: true,
  mustChangePassword: false,

  refresh: async () => {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      try {
        const [token, publicMode, tenantId] = await Promise.all([
          StorageService.getToken(),
          StorageService.getPublicMode(),
          StorageService.getSelectedTenantId(),
        ]);
        // Sin sesión no hay nada que ocultar. En sesión de evento los indicadores de la asignación no
        // aplican (solo es efectivo el tenant del evento) y el administrador siempre puede todo.
        if (!token || publicMode || isAdmin(token) || tenantId == null) {
          set({ tenantId: tenantId ?? null, ...ALLOWED });
          return;
        }
        const permissions = await TenantLocalRepository.getAssignmentPermissions(tenantId);
        set({ tenantId, ...permissions });
      } catch (error) {
        console.warn('[tenantPermissions] No se pudieron leer los permisos del tenant:', error);
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  },

  setMustChangePassword: (value) => set({ mustChangePassword: value }),

  reset: () => set({ tenantId: null, ...ALLOWED, mustChangePassword: false }),
}));
