export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  component: string;
  operation: string;
  message: string;
  metadata?: any;
}

export class Logger {
  private level: LogLevel;
  private component: string;
  private levelPriority: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
  };

  constructor(component: string, level: LogLevel = 'info') {
    this.component = component;
    this.level = level;
  }

  /**
   * Set the log level
   */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /**
   * Check if a level should be logged
   */
  private shouldLog(level: LogLevel): boolean {
    return this.levelPriority[level] >= this.levelPriority[this.level];
  }

  /**
   * Create a log entry
   */
  private createLogEntry(
    level: LogLevel,
    operation: string,
    message: string,
    metadata?: any
  ): LogEntry {
    return {
      timestamp: new Date().toISOString(),
      level,
      component: this.component,
      operation,
      message,
      metadata,
    };
  }

  /**
   * Format a log entry for output
   */
  private formatLogEntry(entry: LogEntry): string {
    const metadataStr = entry.metadata
      ? ` ${JSON.stringify(entry.metadata)}`
      : '';
    return `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.component}:${entry.operation}] ${entry.message}${metadataStr}`;
  }

  /**
   * Log a debug message
   */
  debug(operation: string, message: string, metadata?: any): void {
    if (this.shouldLog('debug')) {
      const entry = this.createLogEntry('debug', operation, message, metadata);
      console.debug(this.formatLogEntry(entry));
    }
  }

  /**
   * Log an info message
   */
  info(operation: string, message: string, metadata?: any): void {
    if (this.shouldLog('info')) {
      const entry = this.createLogEntry('info', operation, message, metadata);
      console.info(this.formatLogEntry(entry));
    }
  }

  /**
   * Log a warning message
   */
  warn(operation: string, message: string, metadata?: any): void {
    if (this.shouldLog('warn')) {
      const entry = this.createLogEntry('warn', operation, message, metadata);
      console.warn(this.formatLogEntry(entry));
    }
  }

  /**
   * Log an error message
   */
  error(operation: string, message: string, metadata?: any): void {
    if (this.shouldLog('error')) {
      const entry = this.createLogEntry('error', operation, message, metadata);
      console.error(this.formatLogEntry(entry));
    }
  }

  /**
   * Log an error with stack trace
   */
  errorWithStack(
    operation: string,
    message: string,
    error: Error,
    metadata?: any
  ): void {
    if (this.shouldLog('error')) {
      const entry = this.createLogEntry('error', operation, message, {
        ...metadata,
        error: error.message,
        stack: error.stack,
      });
      console.error(this.formatLogEntry(entry));
    }
  }
}

/**
 * Create a logger instance for a component
 */
export function createLogger(component: string, level?: LogLevel): Logger {
  return new Logger(component, level);
}
