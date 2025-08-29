import { BASE_URL } from '@env';
import SecureStorageService from '../auth/secureStorage';

/**
 * HTTP client with secure authentication for API calls
 * Only to be used by the sync service - UI should never call this directly
 */
export class ServerApiClient {
  private baseURL: string;

  constructor(baseURL: string = BASE_URL) {
    this.baseURL = baseURL;
  }

  /**
   * Get authorization headers with secure token
   */
  private async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await SecureStorageService.getToken();
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  /**
   * Make authenticated API request
   */
  private async request<T = any>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<{
    data: T;
    status: number;
    headers: Headers;
  }> {
    const url = `${this.baseURL}${endpoint}`;
    const authHeaders = await this.getAuthHeaders();
    
    const config: RequestInit = {
      ...options,
      headers: {
        ...authHeaders,
        ...(options.headers || {})
      }
    };

    try {
      console.log(`[API] ${config.method || 'GET'} ${url}`);
      
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new ApiError(
          `HTTP ${response.status}: ${response.statusText}`,
          response.status,
          errorText
        );
      }

      const data = await response.json();
      
      return {
        data,
        status: response.status,
        headers: response.headers
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      
      console.error('[API] Request failed:', error);
      throw new ApiError(
        `Network error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        0,
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  /**
   * GET request
   */
  async get<T = any>(endpoint: string, params?: Record<string, any>): Promise<T> {
    let url = endpoint;
    
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, String(value));
        }
      });
      const queryString = searchParams.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    const response = await this.request<T>(url, { method: 'GET' });
    return response.data;
  }

  /**
   * POST request
   */
  async post<T = any>(endpoint: string, data?: any): Promise<T> {
    const response = await this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined
    });
    return response.data;
  }

  /**
   * PUT request
   */
  async put<T = any>(endpoint: string, data?: any): Promise<T> {
    const response = await this.request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined
    });
    return response.data;
  }

  /**
   * PATCH request
   */
  async patch<T = any>(endpoint: string, data?: any): Promise<T> {
    const response = await this.request<T>(endpoint, {
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined
    });
    return response.data;
  }

  /**
   * DELETE request
   */
  async delete<T = any>(endpoint: string): Promise<T> {
    const response = await this.request<T>(endpoint, { method: 'DELETE' });
    return response.data;
  }

  /**
   * Login endpoint (doesn't require auth)
   */
  async login(credentials: { email: string; password: string }): Promise<{
    auth: boolean;
    accountLogin: 'approved' | 'pending' | 'rejected';
    token?: string;
    message?: string;
    error?: boolean;
  }> {
    try {
      const response = await fetch(`${this.baseURL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: credentials.email,
          contrasena: credentials.password,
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
      console.error('[API] Login failed:', error);
      return {
        error: true,
        message: 'Error de conexión',
        auth: false,
        accountLogin: 'rejected',
      };
    }
  }

  /**
   * Fetch trees with delta support
   */
  async fetchTrees(since?: number): Promise<any[]> {
    const params = since ? { since } : {};
    const response = await this.get('/trees', params);
    return Array.isArray(response) ? response : (response.res || []);
  }

  /**
   * Fetch tree details by ID
   */
  async fetchTreeDetail(id: string): Promise<any> {
    return await this.get(`/trees/${id}`);
  }

  /**
   * Fetch catalog data with delta support
   */
  async fetchCatalog(type: string, since?: number): Promise<any[]> {
    const endpoint = this.getCatalogEndpoint(type);
    const params = since ? { since } : {};
    const response = await this.get(endpoint, params);
    return Array.isArray(response) ? response : (response.res || []);
  }

  /**
   * Get catalog endpoint based on type
   */
  private getCatalogEndpoint(type: string): string {
    const endpoints: Record<string, string> = {
      families: '/family',
      species: '/specie',
      parishes: '/parish',
      commonNames: '/pseudonym',
      sites: '/sites'
    };

    return endpoints[type] || `/${type}`;
  }

  /**
   * Push tree data to server
   */
  async pushTree(tree: any): Promise<any> {
    if (tree.id) {
      return await this.put(`/trees/${tree.id}`, tree);
    } else {
      return await this.post('/trees', tree);
    }
  }

  /**
   * Push tree detail to server
   */
  async pushTreeDetail(detail: any): Promise<any> {
    if (detail.id) {
      return await this.put(`/tree-details/${detail.id}`, detail);
    } else {
      return await this.post('/tree-details', detail);
    }
  }

  /**
   * Delete tree on server
   */
  async deleteTree(id: string): Promise<any> {
    return await this.delete(`/trees/${id}`);
  }

  /**
   * Check connectivity
   */
  async ping(): Promise<boolean> {
    try {
      await this.get('/health');
      return true;
    } catch (error) {
      console.warn('[API] Ping failed:', error);
      return false;
    }
  }
}

/**
 * API Error class for better error handling
 */
export class ApiError extends Error {
  public status: number;
  public details: string;

  constructor(message: string, status: number, details: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

// Singleton instance
export const serverApi = new ServerApiClient();