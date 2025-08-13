import { BASE_URL } from '@env';

interface LoginRequest {
  email: string;
  contrasena: string;
}

interface LoginResponse {
  auth: boolean;
  accountLogin: 'approved' | 'pending' | 'rejected';
  token?: string;
  message?: string;
  error?: boolean;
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
        error: true,
        message: data.message || 'Error en el servidor',
        auth: false,
        accountLogin: 'rejected',
      };
    }

    return {
      error: false,
      ...data,
    };
  } catch (error) {
    return {
      error: true,
      message: 'Error de conexión',
      auth: false,
      accountLogin: 'rejected',
    };
  }
};
