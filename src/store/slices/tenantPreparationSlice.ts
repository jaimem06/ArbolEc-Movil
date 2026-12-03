import { create } from 'zustand';
import type { Tenant } from '@modules/auth/data/authService';
import {
  TenantPreparationService,
  type TenantPreparationProgress,
  type TenantPreparationResult,
} from '@modules/auth/data/tenantPreparationService';
import { showAlert } from '@components/Alerts';

export type TenantPreparationStatus = 'idle' | 'running' | 'done' | 'error';

interface TenantPreparationState {
  status: TenantPreparationStatus;
  tenantId: number | null;
  tenantName: string | null;
  progress: TenantPreparationProgress | null;
  /**
   * Si el tenant ya tenía una preparación completa ANTES de esta ejecución. Decide si el registro de
   * árboles se bloquea (nunca preparado: faltan catálogos) o solo se advierte mientras corre.
   */
  hadPreviousPreparation: boolean;
  result: TenantPreparationResult | null;
  error: string | null;
}

interface TenantPreparationStore extends TenantPreparationState {
  /**
   * Prepara el tenant para campo fuera de cualquier pantalla: el usuario puede navegar mientras
   * tanto. Una sola preparación a la vez; pedir la del mismo tenant devuelve la que ya corre.
   */
  startPreparation: (tenant: Tenant, options?: { errorTitle?: string }) => Promise<TenantPreparationResult>;
  /** Oculta el resultado (listo/error) del indicador global. No afecta a una preparación en curso. */
  dismissResult: () => void;
}

const INITIAL_STATE: TenantPreparationState = {
  status: 'idle',
  tenantId: null,
  tenantName: null,
  progress: null,
  hadPreviousPreparation: false,
  result: null,
  error: null,
};

// Se fijan de forma síncrona al arrancar (antes del primer await) para que dos pulsaciones seguidas
// no lancen dos preparaciones mientras el estado aún no pasó a 'running'.
let runningTask: Promise<TenantPreparationResult> | null = null;
let runningTenant: { id: number; name: string } | null = null;

export class TenantPreparationBusyError extends Error {
  constructor(tenantName: string | null) {
    super(`Ya se está preparando ${tenantName ?? 'otro tenant'}. Espera a que termine.`);
    this.name = 'TenantPreparationBusyError';
  }
}

export const useTenantPreparationStore = create<TenantPreparationStore>((set, get) => ({
  ...INITIAL_STATE,

  startPreparation: (tenant, options = {}) => {
    if (runningTask && runningTenant) {
      if (runningTenant.id === tenant.tenantId) return runningTask;
      return Promise.reject(new TenantPreparationBusyError(runningTenant.name));
    }

    runningTenant = { id: tenant.tenantId, name: tenant.tenantName };
    const task = (async () => {
      const previousMeta = await TenantPreparationService.getPreparationMeta(tenant.tenantId).catch(() => null);
      set({
        ...INITIAL_STATE,
        status: 'running',
        tenantId: tenant.tenantId,
        tenantName: tenant.tenantName,
        hadPreviousPreparation: Boolean(previousMeta?.preparedAt),
        progress: { stage: 'connection', label: 'Iniciando preparación', percentage: 0 },
      });

      try {
        const result = await TenantPreparationService.prepareForField(tenant, {
          onProgress: (progress) => set({ progress }),
        });
        set({ status: 'done', result, hadPreviousPreparation: true });
        return result;
      } catch (error: any) {
        const message = error?.message || 'No se pudo preparar el tenant para campo.';
        set({
          status: 'error',
          error: message,
          progress: { stage: 'error', label: 'Preparación incompleta', detail: message },
        });
        // Modal, no solo el indicador: en campo un fallo sin aviso deja al técnico creyendo que el
        // tenant quedó listo para operar offline. Se muestra en cualquier pantalla en la que esté.
        showAlert({
          variant: 'error',
          title: options.errorTitle ?? 'Preparación incompleta',
          message: `${message} Verifica tu conexión e inténtalo de nuevo.`,
        });
        throw error;
      }
    })();

    runningTask = task;
    const release = () => {
      runningTask = null;
      runningTenant = null;
    };
    task.then(release, release);
    return task;
  },

  dismissResult: () => {
    if (get().status === 'running') return;
    set(INITIAL_STATE);
  },
}));

/** True mientras se prepara el tenant y este nunca se había preparado: el registro debe esperar. */
export const selectBlocksRegistration = (state: TenantPreparationState): boolean =>
  state.status === 'running' && !state.hadPreviousPreparation;
