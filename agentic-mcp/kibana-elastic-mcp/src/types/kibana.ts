export interface KibanaAuth {
  username: string;
  password: string;
  sessionCookie?: string;
  csrfToken?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  username: string;
  fullName: string;
  email: string;
  roles: string[];
  // Add any other relevant fields from Kibana login response
}

export interface AuthError {
  code: string;
  message: string;
  details?: any;
  isRetryable: boolean;
}

export type AuthErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'SESSION_EXPIRED'
  | 'CONNECTION_ERROR'
  | 'AUTHENTICATION_FAILED'
  | 'UNKNOWN_ERROR';
