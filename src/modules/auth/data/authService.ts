import { API_CONFIG } from '../../../config/apiConfig';
import { UserData } from '@utils/storage';

interface LoginResponse {
  auth: boolean;
  accountLogin: 'approved' | 'pending' | 'rejected';
  token?: string;
  message?: string;
}

interface UserResponse {
  auth: boolean;
  user: UserData;
  message?: string;
}

interface VerifyResponse {
  auth: boolean;
  message?: string;
  isOffline?: boolean;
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
    console.error('Error en login:', error);
    return {
      auth: false,
      accountLogin: 'rejected',
      message: 'Error de conexión. Verifique su conexión a internet.',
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
      return {
        auth: false,
        message: data.message || 'Token inválido',
      };
    }

    return { ...data, isOffline: false };
  } catch (error) {
    console.error('Error al verificar token (intentando offline):', error);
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
