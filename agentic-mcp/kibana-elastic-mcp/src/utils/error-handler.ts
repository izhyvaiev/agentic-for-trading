export interface MCPError {
  code: string;
  message: string;
  details?: any;
  isRetryable: boolean;
}

export type ErrorCode =
  | 'AUTHENTICATION_ERROR'
  | 'CONNECTION_ERROR'
  | 'INVALID_REQUEST'
  | 'INDEX_NOT_FOUND'
  | 'QUERY_ERROR'
  | 'TIMEOUT_ERROR'
  | 'UNKNOWN_ERROR';

export class MCPException extends Error implements MCPError {
  code: string;
  details?: any;
  isRetryable: boolean;

  constructor(
    code: ErrorCode,
    message: string,
    isRetryable: boolean = false,
    details?: any
  ) {
    super(message);
    this.name = 'MCPException';
    this.code = code;
    this.isRetryable = isRetryable;
    this.details = details;

    // Maintains proper stack trace for where our error was thrown
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, MCPException);
    }
  }

  toJSON(): MCPError {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      isRetryable: this.isRetryable,
    };
  }

  static fromError(error: unknown): MCPException {
    if (error instanceof MCPException) {
      return error;
    }

    if (error instanceof Error) {
      // Determine error type based on error message or code
      const message = error.message.toLowerCase();

      if (message.includes('timeout')) {
        return new MCPException('TIMEOUT_ERROR', error.message, true);
      }

      if (message.includes('connection') || message.includes('network')) {
        return new MCPException('CONNECTION_ERROR', error.message, true);
      }

      if (
        message.includes('authentication') ||
        message.includes('unauthorized')
      ) {
        return new MCPException('AUTHENTICATION_ERROR', error.message, false);
      }

      if (
        message.includes('not found') ||
        message.includes('index_not_found')
      ) {
        return new MCPException('INDEX_NOT_FOUND', error.message, false);
      }

      if (message.includes('query') || message.includes('parse')) {
        return new MCPException('QUERY_ERROR', error.message, false);
      }

      return new MCPException('UNKNOWN_ERROR', String(error), false);
    }

    return new MCPException('UNKNOWN_ERROR', String(error), false);
  }
}

/**
 * Create an authentication error
 */
export function createAuthError(message: string, details?: any): MCPException {
  return new MCPException('AUTHENTICATION_ERROR', message, false, details);
}

/**
 * Create a connection error
 */
export function createConnectionError(
  message: string,
  details?: any
): MCPException {
  return new MCPException('CONNECTION_ERROR', message, true, details);
}

/**
 * Create an invalid request error
 */
export function createInvalidRequestError(
  message: string,
  details?: any
): MCPException {
  return new MCPException('INVALID_REQUEST', message, false, details);
}

/**
 * Create an index not found error
 */
export function createIndexNotFoundError(
  index: string,
  details?: any
): MCPException {
  return new MCPException(
    'INDEX_NOT_FOUND',
    `Index '${index}' not found`,
    false,
    details
  );
}

/**
 * Create a query error
 */
export function createQueryError(message: string, details?: any): MCPException {
  return new MCPException('QUERY_ERROR', message, false, details);
}

/**
 * Create a timeout error
 */
export function createTimeoutError(
  message: string,
  details?: any
): MCPException {
  return new MCPException('TIMEOUT_ERROR', message, true, details);
}

/**
 * Wrap an error in an MCPException
 */
export function wrapError(
  error: unknown,
  defaultCode: ErrorCode = 'UNKNOWN_ERROR'
): MCPException {
  if (error instanceof MCPException) {
    return error;
  }

  if (error instanceof Error) {
    return new MCPException(defaultCode, error.message, false, {
      originalError: error.name,
      stack: error.stack,
    });
  }

  return new MCPException(defaultCode, String(error), false);
}
