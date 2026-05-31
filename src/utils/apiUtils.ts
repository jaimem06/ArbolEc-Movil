import SecureStorage from '@modules/auth/data/secureStorage';
import { API_CONFIG } from '@config/apiConfig';

export interface ApiHeaders {
  'Content-Type': 'application/json';
  Authorization: string;
  [key: string]: string;
}

export const getAuthHeaders = async (): Promise<ApiHeaders> => {
  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

export const apiFetch = async <T>(
  endpoint: string,
  options: RequestInit = {},
  headers: ApiHeaders,
): Promise<T> => {
  const fullUrl = endpoint.startsWith('http') ? endpoint : `${API_CONFIG.BASE_URL}${endpoint}`;

  const response = await fetch(fullUrl, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`[API Error] Status: ${response.status} URL: ${fullUrl} Body: ${errorBody}`);
    throw new Error(
      `Error de API (${response.status}): ${errorBody || response.statusText}`,
    );
  }

  return (await response.json()) as T;
};
