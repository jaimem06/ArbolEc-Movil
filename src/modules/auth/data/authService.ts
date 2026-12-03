import { API_CONFIG } from '../../../config/apiConfig';
import { UserData, StorageService } from '@utils/storage';
import SecureStorage from './secureStorage';
import { Platform } from 'react-native';

interface LoginResponse {
  auth: boolean;
  accountLogin: 'approved' | 'pending' | 'rejected';
  token?: string;
  message?: string;
  /** true si la cuenta sigue usando el código temporal que envió el administrador: hay que cambiarlo. */
  contrasena_temporal?: boolean;
}

interface UserResponse {
  auth: boolean;
  user: UserData;
  message?: string;
}

/** Asignación tal como la devuelve `user.assignedTenants` en GET /auth/is-verify. */
export interface VerifiedTenantAssignment {
  tenantId: number;
  tenantSlug?: string;
  tenantName?: string;
  isPrimary?: boolean;
  canRegister?: boolean;
  canUpdate?: boolean;
}

interface VerifyResponse {
  auth: boolean;
  message?: string;
  isOffline?: boolean;
  /** Código estable del rechazo (p. ej. 'accountDisabled'). */
  error?: string;
  userMessage?: string;
  contrasena_temporal?: boolean;
  user?: { assignedTenants?: VerifiedTenantAssignment[]; contrasena_temporal?: boolean; [key: string]: unknown };
}

// Decodificar JWT sin verificar firma (solo para extraer payload)
const decodeJWT = (token: string): any => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (error) {
    console.error('Error decoding JWT:', error);
    return null;
  }
};

// Validar token offline.
const validateTokenOffline = (token: string): VerifyResponse => {
  try {
    const decoded = decodeJWT(token);

    if (!decoded) {
      return {
        auth: false,
        message: 'Token inválido',
        isOffline: true,
      };
    }
    // Verificar si el token tiene fecha de expiración
    if (!decoded.exp) {
      return {
        auth: false,
        message: 'Token sin fecha de expiración',
        isOffline: true,
      };
    }

    // Verificar si el token ha expirado
    const currentTime = Math.floor(Date.now() / 1000);
    const isExpired = decoded.exp < currentTime;

    if (isExpired) {
      return {
        auth: false,
        message: 'Token expirado',
        isOffline: true,
      };
    }

    // Token válido según validación offline
    return {
      auth: true,
      message: 'Token válido (validación offline)',
      isOffline: true,
    };
  } catch (error) {
    console.error('Error validating token offline:', error);
    return {
      auth: false,
      message: 'Error al validar token offline',
      isOffline: true,
    };
  }
};

export const login = async ({ email, password }: { email: string; password: string }): Promise<LoginResponse> => {
  try {
    const response = await fetch(API_CONFIG.AUTH.LOGIN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        contrasena: password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        auth: false,
        accountLogin: 'rejected',
        message: data.message || 'Error en el servidor',
      };
    }

    return data;
  } catch (error) {
    const buildNetworkGuidance = (url: string): string => {
      let protocol = '';
      let host = '';
      try {
        const parsed = new URL(url);
        protocol = parsed.protocol;
        host = parsed.hostname;
      } catch {
        // No-op: si la URL es inválida, mostramos mensaje genérico.
      }

      const privateIpRegex = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/;
      const looksPrivateHost = privateIpRegex.test(host);
      const cleartextTip = protocol === 'http:'
        ? ' Si usa Android, habilite tráfico HTTP (cleartext) o migre a HTTPS.'
        : '';
      const networkTip = looksPrivateHost
        ? ' Verifique que el celular/emulador y el backend estén en la misma red, y que el servidor escuche en 0.0.0.0.'
        : '';
      const emulatorTip = Platform.OS === 'android'
        ? ' Backend en producción no accesible desde el emulador Android. Use backend local.'
        : '';

      return `${cleartextTip}${networkTip}${emulatorTip}`.trim();
    };

    const guidance = buildNetworkGuidance(API_CONFIG.AUTH.LOGIN);
    console.error('Error en login:', error, 'URL:', API_CONFIG.AUTH.LOGIN, guidance ? `Tips: ${guidance}` : '');
    return {
      auth: false,
      accountLogin: 'rejected',
      message: `Error de conexión con el servidor.${guidance ? ` ${guidance}` : ''}`,
    };
  }
};

export const verifyToken = async (token: string): Promise<VerifyResponse> => {
  try {
    const response = await fetch(API_CONFIG.AUTH.VERIFY, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      // 401 accountDisabled: usuario o rol deshabilitados aunque el JWT siga vigente. El caller limpia
      // la sesión; se conservan `error`/`userMessage` para mostrar el motivo.
      return {
        auth: false,
        message: data.message || 'Token inválido',
        error: typeof data.error === 'string' ? data.error : undefined,
        userMessage: typeof data.userMessage === 'string' ? data.userMessage : undefined,
      };
    }

    return { ...data, isOffline: false };
  } catch (error) {
    console.warn('Error al verificar token (intentando offline):', error);
    // Si falla la verificación online, intentar validación offline
    return validateTokenOffline(token);
  }
};

export const getUserData = async (token: string): Promise<UserResponse> => {
  try {
    // Decodificar el token para obtener el ID del usuario
    const decoded = decodeJWT(token);

    if (!decoded || !decoded.user || !decoded.user.id) {
      return {
        auth: false,
        user: {} as UserData,
        message: 'Token inválido o no contiene información del usuario',
      };
    }

    const userId = decoded.user.id;

    // Obtener datos del usuario usando el ID extraído del token
    const response = await fetch(API_CONFIG.AUTH.USER(userId), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        auth: false,
        user: {} as UserData,
        message: data.message || 'Error al obtener datos del usuario',
      };
    }

    return data;
  } catch (error) {
    console.error('Error al obtener datos del usuario:', error);
    return {
      auth: false,
      user: {} as UserData,
      message: 'Error de conexión al obtener datos del usuario.',
    };
  }
};

// Exportar también la función de validación offline para uso directo
export { validateTokenOffline };

// Exportar la función de decodificación para uso en otros módulos
export { decodeJWT };

/**
 * Verifica si el usuario actual tiene rol de administrador
 * @param token - Token JWT del usuario
 * @returns true si el usuario es administrador, false en caso contrario
 */
export const isAdmin = (token: string): boolean => {
  try {
    const decoded = decodeJWT(token);
    if (!decoded || !decoded.user || !decoded.user.rol) {
      return false;
    }
    // El rol es un array, verificamos si contiene 'administrador'
    return Array.isArray(decoded.user.rol) && decoded.user.rol.includes('administrador');
  } catch (error) {
    console.error('Error checking admin role:', error);
    return false;
  }
};

/**
 * Obtiene los roles del usuario del token
 * @param token - Token JWT del usuario
 * @returns Array de roles o array vacío si no hay roles
 */
export const getUserRoles = (token: string): string[] => {
  try {
    const decoded = decodeJWT(token);
    if (!decoded || !decoded.user || !decoded.user.rol) {
      return [];
    }
    return Array.isArray(decoded.user.rol) ? decoded.user.rol : [];
  } catch (error) {
    console.error('Error getting user roles:', error);
    return [];
  }
};

/**
 * Verifica si el usuario puede crear nuevas entradas taxonómicas
 * (familias, especies, nombres comunes con estado 'pendiente').
 * Incluye administradores e investigadores.
 */
export const canCreateTaxonomy = (token: string): boolean => {
  try {
    const roles = getUserRoles(token);
    return roles.includes('administrador') || roles.includes('investigador');
  } catch (error) {
    console.error('Error checking taxonomy creation permission:', error);
    return false;
  }
};

export interface Tenant {
  tenantId: number;
  tenantSlug: string;
  tenantName: string;
  cantonName: string | null;
  cantonSlug?: string | null;
  countryId?: number | null;
  countryIso2?: string | null;
  isPrimary: boolean;
  center?: [number | null, number | null] | null;
  zoom?: number | null;
  bounds?: [[number | null, number | null], [number | null, number | null]] | null;
  boundaryGeoJson?: string | Record<string, any> | null;
  mapVersion?: string | null;
  /**
   * Permisos efectivos de la asignación (`puede_registrar` / `puede_actualizar`, elegidos por el
   * administrador). Ausentes en un backend sin permisos por asignación: se tratan como true.
   */
  canRegister?: boolean;
  canUpdate?: boolean;
}

/**
 * Cambia la contraseña de la cuenta con sesión (PUT /app-user/update-account). Se usa para dejar como
 * definitiva la contraseña temporal que el administrador envió por correo al crear la cuenta.
 * Devuelve null si no hay sesión; lanza con el mensaje del backend si rechaza el cambio.
 */
export const updateAccountPassword = async (newPassword: string): Promise<boolean> => {
  const token = await SecureStorage.getToken();
  if (!token) return false;

  const response = await fetch(API_CONFIG.AUTH.UPDATE_ACCOUNT, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ contrasena: newPassword }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.userMessage || data?.message || `No se pudo cambiar la contraseña (HTTP ${response.status}).`;
    throw new Error(message);
  }
  return true;
};

/**
 * Activa un tenant para el usuario autenticado.
 * Llama a /auth/activate-tenant y guarda el nuevo JWT (con tenantId embebido) en storage.
 */
export const activateTenant = async (tenantId: number, options: { signal?: AbortSignal } = {}): Promise<{ token: string } | null> => {
  try {
    const token = await SecureStorage.getToken();
    if (!token) return null;

    const response = await fetch(API_CONFIG.AUTH.ACTIVATE_TENANT, {
      signal: options.signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ tenantId }),
    });

    if (!response.ok) {
      // El status distingue "sin permisos" (401/403) de "backend caído" (5xx): el caller solo
      // ve null, así que este log es el único diagnóstico en campo (regresión db1f5ea).
      console.error(`[activateTenant] tenant=${tenantId} status=${response.status}`);
      return null;
    }
    const data = await response.json();

    if (data.token) {
      await SecureStorage.setToken(data.token);
      await StorageService.saveToken(data.token);
      await StorageService.saveSelectedTenantId(tenantId);
    }
    return data;
  } catch (error) {
    console.error('Error activating tenant:', error);
    return null;
  }
};

/**
 * Obtiene los tenants accesibles al usuario autenticado desde el backend.
 */
export const fetchMyTenants = async (options: {
  signal?: AbortSignal;
  throwOnError?: boolean;
} = {}): Promise<Tenant[]> => {
  try {
    const token = await SecureStorage.getToken();
    if (!token) {
      if (options.throwOnError) throw new Error('La sesión no está disponible.');
      return [];
    }

    const response = await fetch(API_CONFIG.AUTH.MY_TENANTS, {
      headers: { Authorization: `Bearer ${token}` },
      signal: options.signal,
    });
    if (!response.ok) {
      if (options.throwOnError) throw new Error('No se pudieron actualizar los tenants.');
      return [];
    }
    const data = await response.json();
    if (!Array.isArray(data.tenants)) {
      if (options.throwOnError) throw new Error('La respuesta de tenants no es válida.');
      return [];
    }
    return data.tenants;
  } catch (error) {
    if (options.throwOnError) throw error;
    console.error('Error fetching tenants:', error);
    return [];
  }
};

/**
 * Fija el tenant principal del usuario autenticado.
 *
 * NO cambia el tenant activo de la sesión actual (para eso está `activateTenant`): el principal es el que
 * el backend embebe en el JWT al iniciar sesión, así que aplica desde el PRÓXIMO login.
 */
export const setPrimaryTenant = async (tenantId: number, options: { signal?: AbortSignal } = {}): Promise<boolean> => {
  try {
    const token = await SecureStorage.getToken();
    if (!token) return false;

    const response = await fetch(API_CONFIG.AUTH.SET_PRIMARY_TENANT(tenantId), {
      signal: options.signal,
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.ok;
  } catch (error) {
    console.error('Error setting primary tenant:', error);
    return false;
  }
};

/**
 * Obtiene el boundary del tenant solo cuando el flujo de mapa/validacion lo necesita.
 * `/user-tenants/me` debe mantenerse liviano para no cargar GeoJSON grande en el login.
 */
// El límite de un tenant grande pesa cientos de KB: con mala cobertura no puede quedar colgado.
const TENANT_BOUNDARY_TIMEOUT_MS = 30_000;

export const fetchTenantBoundary = async (tenantSlug: string): Promise<Record<string, any> | null> => {
  const slug = tenantSlug.trim();
  if (!slug) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TENANT_BOUNDARY_TIMEOUT_MS);
  try {
    const response = await fetch(API_CONFIG.TENANT.BOUNDARY(slug), {
      headers: {
        Accept: 'application/geo+json, application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const data = await response.json();
    if (!data || typeof data !== 'object') return null;
    if ((data as any).es_generico && !(data as any).type) return null;

    return data as Record<string, any>;
  } catch (error) {
    console.error('Error fetching tenant boundary:', error);
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Lee el tenantId embebido en el JWT actual desde SecureStorage.
 * Retorna null si el token no existe o no tiene tenantId.
 */
export const getTenantIdFromToken = async (): Promise<number | null> => {
  try {
    const token = await SecureStorage.getToken();
    if (!token) return null;
    const decoded = decodeJWT(token);
    return decoded?.user?.tenantId ?? null;
  } catch (error) {
    console.error('Error reading tenantId from token:', error);
    return null;
  }
};

export const getTenantIdFromRawToken = (token: string): number | null => {
  try {
    const decoded = decodeJWT(token);
    const tenantId = Number(decoded?.user?.tenantId);
    return Number.isFinite(tenantId) && tenantId > 0 ? tenantId : null;
  } catch {
    return null;
  }
};

/** id_u del usuario del JWT (o null). */
export const getUserIdFromRawToken = (token: string): string | null => {
  try {
    const userId = decodeJWT(token)?.user?.id;
    return userId === undefined || userId === null || userId === '' ? null : String(userId);
  } catch {
    return null;
  }
};

interface PublicTokenTenant {
  tenantId: number;
  tenantSlug: string;
  tenantName: string;
  center: [number, number];
  zoom: number;
  bounds: [[number, number], [number, number]];
  mapVersion: string | null;
}

interface PublicTokenResponse {
  auth: boolean;
  token: string;
  tenantId: number;
  eventId: number;
  eventStartDate?: string;
  eventEndDate: string;
  tenant?: PublicTokenTenant | null;
}

export const isEventExpired = (eventEndDateIso: string): boolean => {
  try {
    const end = new Date(eventEndDateIso).getTime();
    if (isNaN(end)) return false;
    return Date.now() > end;
  } catch {
    return false;
  }
};

export const getEventEndDateFromToken = (token: string): string | null => {
  try {
    const decoded = decodeJWT(token);
    return decoded?.user?.eventEndDate ?? null;
  } catch {
    return null;
  }
};

export const getEventStartDateFromToken = (token: string): string | null => {
  try {
    const decoded = decodeJWT(token);
    return decoded?.user?.eventStartDate ?? null;
  } catch {
    return null;
  }
};

export const isTestSessionExpired = (testSessionEndDateIso: string): boolean =>
  isEventExpired(testSessionEndDateIso);

export const getTestModeEndDateFromToken = (token: string): string | null =>
  getEventEndDateFromToken(token);

export const getTestModeStartDateFromToken = (token: string): string | null =>
  getEventStartDateFromToken(token);

/**
 * Inicia sesión como usuario público (Modo Pruebas).
 * Llama a POST /auth/public-token con el código de pruebas.
 * El backend valida el código, fechas y retorna un JWT con eventId embebido.
 */
export const loginAsPublicUser = async (eventCode: string): Promise<PublicTokenResponse> => {
  const response = await fetch(API_CONFIG.AUTH.PUBLIC_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventCode: eventCode.trim().toUpperCase() }),
  });

  const data = await response.json();

  if (!response.ok || !data.auth) {
    throw new Error(data.message || 'No se pudo iniciar el modo de pruebas. Intente nuevamente.');
  }

  return data as PublicTokenResponse;
};

export const loginAsTestUser = async (testCode: string): Promise<PublicTokenResponse> =>
  loginAsPublicUser(testCode);
