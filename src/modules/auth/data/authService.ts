import { BASE_URL } from '@env';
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

export const login = async ({ email, password }: { email: string; password: string }): Promise<LoginResponse> => {
  try {
    const response = await fetch(`${BASE_URL}/auth/login`, {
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

export const getUserData = async (token: string): Promise<UserResponse> => {
  try {
    const response = await fetch(`${BASE_URL}/app-user/me`, {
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
