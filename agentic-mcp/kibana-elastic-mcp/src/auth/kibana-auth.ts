import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  KibanaAuth,
  LoginRequest,
  LoginResponse,
  AuthError,
  AuthErrorCode,
} from '../types/kibana';

export class KibanaAuthService {
  private axiosInstance: AxiosInstance;
  private auth: KibanaAuth;
  private kibanaUrl: string;
  private isAuthenticated: boolean = false;

  constructor(kibanaUrl: string, username: string, password: string) {
    this.kibanaUrl = kibanaUrl.replace(/\/$/, ''); // Remove trailing slash
    this.auth = { username, password };

    this.axiosInstance = axios.create({
      baseURL: this.kibanaUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'kbn-xsrf': 'kibana',
      },
      withCredentials: true,
    });

    // Add request interceptor to include auth headers
    this.axiosInstance.interceptors.request.use((config: any) => {
      if (this.auth.sessionCookie) {
        config.headers['Cookie'] = this.auth.sessionCookie;
      }
      if (this.auth.csrfToken) {
        config.headers['kbn-xsrf'] = this.auth.csrfToken;
      }
      return config;
    });

    // Add response interceptor to handle session management
    this.axiosInstance.interceptors.response.use(
      (response: any) => response,
      async (error: AxiosError) => {
        if (this.isSessionExpired(error)) {
          try {
            await this.authenticate();
            // Retry the original request
            return this.axiosInstance.request(error.config!);
          } catch (retryError) {
            throw this.createAuthError(
              'SESSION_EXPIRED',
              'Failed to refresh session',
              false
            );
          }
        }
        throw error;
      }
    );
  }

  /**
   * Authenticate with Kibana
   */
  async authenticate(): Promise<LoginResponse> {
    try {
      const loginRequest: LoginRequest = {
        username: this.auth.username,
        password: this.auth.password,
      };

      const response = await this.axiosInstance.post<LoginResponse>(
        '/api/security/v1/login',
        loginRequest
      );

      // Extract session cookie and CSRF token from response headers
      const setCookieHeader = response.headers['set-cookie'];
      if (setCookieHeader) {
        this.auth.sessionCookie = setCookieHeader
          .filter((cookie: string) => cookie.includes('sid='))
          .map((cookie: string) => cookie.split(';')[0])
          .join('; ');
      }

      const csrfToken = response.headers['kbn-xsrf'];
      if (csrfToken) {
        this.auth.csrfToken = csrfToken;
      }

      this.isAuthenticated = true;
      return response.data;
    } catch (error) {
      this.isAuthenticated = false;
      throw this.handleAuthError(error);
    }
  }

  /**
   * Check if currently authenticated
   */
  isAuthenticatedUser(): boolean {
    return this.isAuthenticated && !!this.auth.sessionCookie;
  }

  /**
   * Get the axios instance with auth headers
   */
  getAxiosInstance(): AxiosInstance {
    if (!this.isAuthenticatedUser()) {
      throw this.createAuthError(
        'AUTHENTICATION_FAILED',
        'Not authenticated. Please call authenticate() first.',
        false
      );
    }
    return this.axiosInstance;
  }

  /**
   * Logout and clear session
   */
  async logout(): Promise<void> {
    try {
      await this.axiosInstance.post('/api/security/v1/logout');
    } catch (error) {
      // Ignore logout errors
    } finally {
      this.auth.sessionCookie = undefined;
      this.auth.csrfToken = undefined;
      this.isAuthenticated = false;
    }
  }

  /**
   * Check if error indicates session expiration
   */
  private isSessionExpired(error: AxiosError): boolean {
    if (!error.response) return false;
    const status = error.response.status;
    return status === 401 || status === 403;
  }

  /**
   * Handle authentication errors
   */
  private handleAuthError(error: unknown): AuthError {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;

      if (status === 401) {
        return this.createAuthError(
          'INVALID_CREDENTIALS',
          'Invalid username or password',
          false
        );
      }

      if (status === 403) {
        return this.createAuthError(
          'AUTHENTICATION_FAILED',
          'Access forbidden. Check permissions.',
          false
        );
      }

      if (
        (error as any).code === 'ECONNREFUSED' ||
        (error as any).code === 'ETIMEDOUT'
      ) {
        return this.createAuthError(
          'CONNECTION_ERROR',
          `Cannot connect to Kibana: ${(error as any).message}`,
          true
        );
      }
    }

    return this.createAuthError(
      'UNKNOWN_ERROR',
      `Authentication error: ${error instanceof Error ? error.message : String(error)}`,
      false
    );
  }

  /**
   * Create a standardized auth error
   */
  private createAuthError(
    code: AuthErrorCode,
    message: string,
    isRetryable: boolean
  ): AuthError {
    return {
      code,
      message,
      isRetryable,
    };
  }

  /**
   * Get auth status (for debugging/monitoring)
   */
  getAuthStatus(): {
    isAuthenticated: boolean;
    hasSessionCookie: boolean;
    hasCsrfToken: boolean;
  } {
    return {
      isAuthenticated: this.isAuthenticated,
      hasSessionCookie: !!this.auth.sessionCookie,
      hasCsrfToken: !!this.auth.csrfToken,
    };
  }
}
