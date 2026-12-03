/** Exclusión en el runtime JS entre activar otro tenant y acceder a datos de la sesión actual. */
let dataReaders = 0;
let changingTenant = false;
let contextRevision = 0;

type Release = () => void;

export class TenantContextBusyError extends Error {
  readonly code = 'TENANT_CONTEXT_BUSY';

  constructor(message = 'Se está cambiando el tenant. Espera a que termine e inténtalo de nuevo.') {
    super(message);
    this.name = 'TenantContextBusyError';
  }
}

export const isTenantChangeActive = (): boolean => changingTenant;
export const isTenantDataAccessActive = (): boolean => dataReaders > 0;
export const getTenantContextRevision = (): number => contextRevision;

/** Reserva exclusiva, síncrona y sin espera. El caller conserva el release hasta terminar. */
export function tryAcquireTenantChange(): Release | null {
  if (changingTenant || dataReaders > 0) return null;
  changingTenant = true;
  // Invalida también pulls encolados antes de empezar el cambio, aunque aún no accedan a la BD.
  contextRevision += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    changingTenant = false;
  };
}

/** Los pushes y pulls pueden coexistir; ninguno comienza durante un cambio de contexto. */
export function tryAcquireTenantDataAccess(): Release | null {
  if (changingTenant) return null;
  dataReaders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    dataReaders -= 1;
  };
}
