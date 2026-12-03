export interface TenantActionContext {
  publicMode: boolean;
  offline: boolean;
  assignmentsVerified: boolean;
  preparing: boolean;
  syncing: boolean;
  collaborating: boolean;
}

/** Solo bloquea acciones de contexto; la consulta local sigue disponible. */
export function getTenantActionBlocker(context: TenantActionContext): string | null {
  if (context.publicMode) return 'El tenant está bloqueado durante la sesión de pruebas.';
  if (context.collaborating) return 'Guarda el registro o lote y finaliza la sesión colaborativa antes de cambiar o preparar el tenant.';
  if (context.preparing) return 'Espera a que termine la preparación del tenant.';
  if (context.syncing) return 'Espera a que termine el envío de registros antes de cambiar o preparar el tenant.';
  if (context.offline) return 'Necesitas Internet para cambiar, preparar o establecer el tenant principal. Los datos descargados siguen disponibles.';
  if (!context.assignmentsVerified) return 'Actualiza la lista de tenants con Internet para comprobar tus asignaciones antes de continuar.';
  return null;
}

export function formatSettingsDate(value?: string | null): string {
  if (!value) return 'Sin preparación previa';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Fecha no disponible' : date.toLocaleString('es-EC', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function formatSettingsBytes(bytes?: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return 'No disponible';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
