import { createLogger, LogLevel } from '../utils/logger';

const logger = createLogger('Config');

export interface Config {
  kibana: {
    url: string;
    username: string;
    password: string;
    timeout: number;
  };
  logging: {
    level: LogLevel;
  };
  mcp: {
    name: string;
    version: string;
  };
}

/**
 * Get environment variable or throw error if missing
 */
function getEnvVar(name: string, defaultValue?: string): string {
  const value = process.env[name] || defaultValue;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Parse environment variable as number
 */
function getEnvNumber(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (value === undefined) {
    return defaultValue;
  }
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    logger.warn(
      'getEnvNumber',
      `Invalid number for ${name}, using default: ${defaultValue}`,
      { value }
    );
    return defaultValue;
  }
  return parsed;
}

/**
 * Parse environment variable as log level
 */
function getLogLevel(defaultValue: LogLevel): LogLevel {
  const value = process.env['LOG_LEVEL'];
  if (!value) {
    return defaultValue;
  }
  const validLevels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
  if (validLevels.includes(value as LogLevel)) {
    return value as LogLevel;
  }
  logger.warn(
    'getLogLevel',
    `Invalid log level: ${value}, using default: ${defaultValue}`,
    { value }
  );
  return defaultValue;
}

/**
 * Load and validate configuration from environment variables
 */
export function loadConfig(): Config {
  try {
    const kibanaUrl = getEnvVar('KIBANA_URL');
    const kibanaUsername = getEnvVar('KIBANA_USERNAME');
    const kibanaPassword = getEnvVar('KIBANA_PASSWORD');
    const kibanaTimeout = getEnvNumber('KIBANA_TIMEOUT', 30000);
    const logLevel = getLogLevel('info');

    // Validate Kibana URL
    try {
      new URL(kibanaUrl);
    } catch (error) {
      throw new Error(`Invalid KIBANA_URL: ${kibanaUrl}`);
    }

    const config: Config = {
      kibana: {
        url: kibanaUrl,
        username: kibanaUsername,
        password: kibanaPassword,
        timeout: kibanaTimeout,
      },
      logging: {
        level: logLevel,
      },
      mcp: {
        name: 'kibana-elastic-mcp',
        version: '1.0.0',
      },
    };

    logger.info('loadConfig', 'Configuration loaded successfully', {
      kibanaUrl: config.kibana.url,
      timeout: config.kibana.timeout,
      logLevel: config.logging.level,
    });

    return config;
  } catch (error) {
    logger.error(
      'loadConfig',
      'Failed to load configuration',
      error instanceof Error ? error.message : String(error)
    );
    throw error;
  }
}

/**
 * Validate configuration
 */
export function validateConfig(config: Config): void {
  if (!config.kibana.url) {
    throw new Error('Kibana URL is required');
  }
  if (!config.kibana.username) {
    throw new Error('Kibana username is required');
  }
  if (!config.kibana.password) {
    throw new Error('Kibana password is required');
  }
  if (config.kibana.timeout <= 0) {
    throw new Error('Kibana timeout must be positive');
  }
}

/**
 * Get a singleton instance of the configuration
 */
let configInstance: Config | null = null;

export function getConfig(): Config {
  if (!configInstance) {
    configInstance = loadConfig();
    validateConfig(configInstance);
  }
  return configInstance;
}

/**
 * Reset the configuration (useful for testing)
 */
export function resetConfig(): void {
  configInstance = null;
}
