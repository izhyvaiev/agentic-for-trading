import { Logger, createLogger, LogLevel } from '../../src/utils/logger';

describe('Logger', () => {
  let logger: Logger;
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    logger = new Logger('TestComponent');
    consoleSpy = jest.spyOn(console, 'info').mockImplementation();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it('should create logger with component name', () => {
    expect(logger).toBeInstanceOf(Logger);
  });

  it('should log info message', () => {
    logger.info('testOperation', 'Test message');
    
    expect(consoleSpy).toHaveBeenCalled();
    const logMessage = consoleSpy.mock.calls[0][0];
    expect(logMessage).toContain('[INFO]');
    expect(logMessage).toContain('[TestComponent:testOperation]');
    expect(logMessage).toContain('Test message');
  });

  it('should log debug message when level is debug', () => {
    logger.setLevel('debug');
    const debugSpy = jest.spyOn(console, 'debug').mockImplementation();
    
    logger.debug('testOperation', 'Debug message');
    
    expect(debugSpy).toHaveBeenCalled();
    debugSpy.mockRestore();
  });

  it('should not log debug message when level is info', () => {
    logger.setLevel('info');
    const debugSpy = jest.spyOn(console, 'debug').mockImplementation();
    
    logger.debug('testOperation', 'Debug message');
    
    expect(debugSpy).not.toHaveBeenCalled();
    debugSpy.mockRestore();
  });

  it('should log warn message', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
    
    logger.warn('testOperation', 'Warning message');
    
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should log error message', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();
    
    logger.error('testOperation', 'Error message');
    
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('should log error with stack trace', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();
    const testError = new Error('Test error');
    
    logger.errorWithStack('testOperation', 'Error occurred', testError);
    
    expect(errorSpy).toHaveBeenCalled();
    const logMessage = errorSpy.mock.calls[0][0];
    expect(logMessage).toContain('Error occurred');
    errorSpy.mockRestore();
  });

  it('should include metadata in log', () => {
    logger.info('testOperation', 'Test message', { key: 'value' });
    
    expect(consoleSpy).toHaveBeenCalled();
    const logMessage = consoleSpy.mock.calls[0][0];
    expect(logMessage).toContain('key');
    expect(logMessage).toContain('value');
  });

  it('should respect log level priority', () => {
    logger.setLevel('error');
    const infoSpy = jest.spyOn(console, 'info').mockImplementation();
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();
    
    logger.info('testOperation', 'Info message');
    logger.error('testOperation', 'Error message');
    
    expect(infoSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
    
    infoSpy.mockRestore();
    errorSpy.mockRestore();
  });
});

describe('createLogger', () => {
  it('should create logger instance', () => {
    const logger = createLogger('TestComponent');
    
    expect(logger).toBeInstanceOf(Logger);
  });

  it('should create logger with specified level', () => {
    const logger = createLogger('TestComponent', 'debug');
    
    expect(logger).toBeInstanceOf(Logger);
  });
});