import {
  MCPException,
  createAuthError,
  createConnectionError,
  createInvalidRequestError,
  createIndexNotFoundError,
  createQueryError,
  createTimeoutError,
  wrapError,
  ErrorCode,
} from '../../src/utils/error-handler';

describe('MCPException', () => {
  it('should create an exception with all properties', () => {
    const error = new MCPException('AUTHENTICATION_ERROR', 'Test error', false, { detail: 'test' });
    
    expect(error.name).toBe('MCPException');
    expect(error.code).toBe('AUTHENTICATION_ERROR');
    expect(error.message).toBe('Test error');
    expect(error.isRetryable).toBe(false);
    expect(error.details).toEqual({ detail: 'test' });
  });

  it('should serialize to JSON correctly', () => {
    const error = new MCPException('AUTHENTICATION_ERROR', 'Test error', false);
    const json = error.toJSON();
    
    expect(json).toEqual({
      code: 'AUTHENTICATION_ERROR',
      message: 'Test error',
      isRetryable: false,
    });
  });

  it('should create error from Error instance', () => {
    const originalError = new Error('Test error');
    const mcpError = MCPException.fromError(originalError);
    
    expect(mcpError).toBeInstanceOf(MCPException);
    expect(mcpError.message).toBe('Error: Test error');
  });

  it('should create timeout error from timeout message', () => {
    const originalError = new Error('Request timeout');
    const mcpError = MCPException.fromError(originalError);
    
    expect(mcpError.code).toBe('TIMEOUT_ERROR');
    expect(mcpError.isRetryable).toBe(true);
  });

  it('should create connection error from connection message', () => {
    const originalError = new Error('Connection refused');
    const mcpError = MCPException.fromError(originalError);
    
    expect(mcpError.code).toBe('CONNECTION_ERROR');
    expect(mcpError.isRetryable).toBe(true);
  });

  it('should return same MCPException instance', () => {
    const originalError = new MCPException('AUTHENTICATION_ERROR', 'Test', false);
    const mcpError = MCPException.fromError(originalError);
    
    expect(mcpError).toBe(originalError);
  });
});

describe('Error Factory Functions', () => {
  it('should create auth error', () => {
    const error = createAuthError('Invalid credentials');
    
    expect(error.code).toBe('AUTHENTICATION_ERROR');
    expect(error.message).toBe('Invalid credentials');
    expect(error.isRetryable).toBe(false);
  });

  it('should create connection error', () => {
    const error = createConnectionError('Cannot connect');
    
    expect(error.code).toBe('CONNECTION_ERROR');
    expect(error.message).toBe('Cannot connect');
    expect(error.isRetryable).toBe(true);
  });

  it('should create invalid request error', () => {
    const error = createInvalidRequestError('Bad request');
    
    expect(error.code).toBe('INVALID_REQUEST');
    expect(error.message).toBe('Bad request');
    expect(error.isRetryable).toBe(false);
  });

  it('should create index not found error', () => {
    const error = createIndexNotFoundError('test-index');
    
    expect(error.code).toBe('INDEX_NOT_FOUND');
    expect(error.message).toBe("Index 'test-index' not found");
    expect(error.isRetryable).toBe(false);
  });

  it('should create query error', () => {
    const error = createQueryError('Invalid query');
    
    expect(error.code).toBe('QUERY_ERROR');
    expect(error.message).toBe('Invalid query');
    expect(error.isRetryable).toBe(false);
  });

  it('should create timeout error', () => {
    const error = createTimeoutError('Request timed out');
    
    expect(error.code).toBe('TIMEOUT_ERROR');
    expect(error.message).toBe('Request timed out');
    expect(error.isRetryable).toBe(true);
  });
});

describe('wrapError', () => {
  it('should wrap Error instance', () => {
    const originalError = new Error('Test error');
    const wrapped = wrapError(originalError, 'CONNECTION_ERROR');
    
    expect(wrapped).toBeInstanceOf(MCPException);
    expect(wrapped.code).toBe('CONNECTION_ERROR');
    expect(wrapped.message).toBe('Test error');
  });

  it('should return MCPException as-is', () => {
    const mcpError = new MCPException('AUTHENTICATION_ERROR', 'Test', false);
    const wrapped = wrapError(mcpError);
    
    expect(wrapped).toBe(mcpError);
  });

  it('should wrap unknown error', () => {
    const wrapped = wrapError('Unknown error');
    
    expect(wrapped).toBeInstanceOf(MCPException);
    expect(wrapped.code).toBe('UNKNOWN_ERROR');
    expect(wrapped.message).toBe('Unknown error');
  });
});