import { StorageService } from '@utils/storage';
import { navigationRef } from '@navigation/navigationRef';
import { showAlert } from '@components/Alerts/alertService';
import { getApiUserMessage, isAccountDisabledResponse } from '@utils/apiErrorCodes';

/**
 * Cierre forzado de sesión cuando la API responde `401 accountDisabled`: desde noviembre de 2026 el
 * backend revalida en cada petición que el usuario y su rol sigan habilitados, así que un JWT
 * vigente ya no basta. Punto único para todas las rutas: cualquier cliente HTTP que detecte la
 * respuesta llama a `handleAccountDisabledResponse` y la app vuelve al Login con el `userMessage`.
 *
 * No importa stores de Zustand (evita ciclos con apiUtils): el badge de reportes se reinicia solo al
 * quedarse sin token, y la lista de tenants se recarga en el próximo login.
 */

const DEFAULT_MESSAGE = 'Tu cuenta no está habilitada. Contacta al administrador.';

let closing = false;

export const closeSessionForDisabledAccount = async (userMessage?: string | null): Promise<void> => {
  if (closing) return;
  closing = true;
  try {
    await StorageService.clearAll();
  } catch (error) {
    console.warn('[sessionGuard] No se pudo limpiar la sesión:', error);
  }
  try {
    if (navigationRef.isReady()) {
      navigationRef.reset({ index: 0, routes: [{ name: 'MainTabs', params: { screen: 'Login' } }] });
    }
  } finally {
    // Tras resetear la navegación el AlertProvider sigue montado (vive sobre el navigator).
    showAlert({
      variant: 'error',
      title: 'Cuenta deshabilitada',
      message: userMessage || DEFAULT_MESSAGE,
      onClose: () => { closing = false; },
    });
    // Si no hay handler de alertas registrado (p. ej. en pruebas), no bloquear cierres futuros.
    setTimeout(() => { closing = false; }, 10_000);
  }
};

/**
 * Devuelve true (y dispara el cierre de sesión) si la respuesta es `401 accountDisabled`.
 * Para llamar desde cualquier cliente HTTP tras un `!response.ok` con el body ya parseado.
 */
export const handleAccountDisabledResponse = (status: number, body: unknown): boolean => {
  if (!isAccountDisabledResponse(status, body)) return false;
  void closeSessionForDisabledAccount(getApiUserMessage(body));
  return true;
};
