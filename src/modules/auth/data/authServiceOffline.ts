import { serverApi } from '../../../services/api/serverApi';
import SecureStorageService from '../../../services/auth/secureStorage';
import { syncService } from '../../../services/sync/SyncService';

interface LoginResponse {
  auth: boolean;
  accountLogin: 'approved' | 'pending' | 'rejected';
  token?: string;
  message?: string;
  error?: boolean;
}

interface LoginCredentials {
  email: string;
  password: string;
}

/**
 * Offline-first authentication service
 * Uses secure storage and integrates with sync service
 */
export class AuthService {
  /**
   * Login with credentials
   */
  static async login(credentials: LoginCredentials): Promise<LoginResponse> {
    try {
      console.log('[AuthService] Attempting login...');
      
      // Use the server API client for login
      const response = await serverApi.login(credentials);
      
      if (response.error || !response.auth || !response.token) {
        console.warn('[AuthService] Login failed:', response.message);
        return response;
      }

      // Store authentication data securely
      const authSuccess = await SecureStorageService.setAuthSession({
        token: response.token,
        userData: {
          email: credentials.email,
          accountLogin: response.accountLogin,
          loginTime: Date.now()
        }
      });

      if (!authSuccess) {
        console.error('[AuthService] Failed to store auth data');
        return {
          error: true,
          message: 'Error al guardar datos de autenticación',
          auth: false,
          accountLogin: 'rejected'
        };
      }

      console.log('[AuthService] Login successful');
      
      // Trigger initial sync after successful login
      syncService.sync().catch(error => {
        console.warn('[AuthService] Initial sync after login failed:', error);
      });

      return response;
    } catch (error) {
      console.error('[AuthService] Login error:', error);
      return {
        error: true,
        message: 'Error de conexión',
        auth: false,
        accountLogin: 'rejected'
      };
    }
  }

  /**
   * Logout user
   */
  static async logout(): Promise<boolean> {
    try {
      console.log('[AuthService] Logging out...');
      
      // Clear secure storage
      const success = await SecureStorageService.clearAuthData();
      
      if (success) {
        console.log('[AuthService] Logout successful');
      }
      
      return success;
    } catch (error) {
      console.error('[AuthService] Logout error:', error);
      return false;
    }
  }

  /**
   * Check if user is authenticated
   */
  static async isAuthenticated(): Promise<boolean> {
    try {
      return await SecureStorageService.isAuthenticated();
    } catch (error) {
      console.error('[AuthService] Authentication check error:', error);
      return false;
    }
  }

  /**
   * Get current user data
   */
  static async getCurrentUser(): Promise<any> {
    try {
      return await SecureStorageService.getUserData();
    } catch (error) {
      console.error('[AuthService] Get current user error:', error);
      return null;
    }
  }

  /**
   * Get authentication token
   */
  static async getToken(): Promise<string | null> {
    try {
      return await SecureStorageService.getToken();
    } catch (error) {
      console.error('[AuthService] Get token error:', error);
      return null;
    }
  }

  /**
   * Validate current token
   */
  static async validateToken(): Promise<boolean> {
    try {
      return await SecureStorageService.isTokenValid();
    } catch (error) {
      console.error('[AuthService] Token validation error:', error);
      return false;
    }
  }

  /**
   * Get complete auth session
   */
  static async getAuthSession(): Promise<{
    token: string | null;
    userData: any;
    isValid: boolean;
  }> {
    try {
      const session = await SecureStorageService.getAuthSession();
      const isValid = session.token ? await SecureStorageService.isTokenValid() : false;
      
      return {
        token: session.token,
        userData: session.userData,
        isValid
      };
    } catch (error) {
      console.error('[AuthService] Get auth session error:', error);
      return {
        token: null,
        userData: null,
        isValid: false
      };
    }
  }

  /**
   * Refresh authentication (check if still valid)
   */
  static async refreshAuth(): Promise<boolean> {
    try {
      const isAuthenticated = await this.isAuthenticated();
      const isTokenValid = await this.validateToken();
      
      if (!isAuthenticated || !isTokenValid) {
        // Clear invalid auth data
        await this.logout();
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('[AuthService] Refresh auth error:', error);
      return false;
    }
  }
}

// Legacy compatibility functions (to replace existing authService.ts)
export const login = AuthService.login;
export const logout = AuthService.logout;
export const isAuthenticated = AuthService.isAuthenticated;
export const getCurrentUser = AuthService.getCurrentUser;
export const getToken = AuthService.getToken;