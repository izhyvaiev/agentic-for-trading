import { loadConfig, validateConfig, getConfig, resetConfig } from '../../src/config/environment';

describe('Configuration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    resetConfig();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    resetConfig();
  });

  it('should load configuration from environment variables', () => {
    process.env.KIBANA_URL = 'https://test-kibana.com';
    process.env.KIBANA_USERNAME = 'testuser';
    process.env.KIBANA_PASSWORD = 'testpass';
    process.env.KIBANA_TIMEOUT = '60000';
    process.env.LOG_LEVEL = 'debug';

    const config = loadConfig();

    expect(config.kibana.url).toBe('https://test-kibana.com');
    expect(config.kibana.username).toBe('testuser');
    expect(config.kibana.password).toBe('testpass');
    expect(config.kibana.timeout).toBe(60000);
    expect(config.logging.level).toBe('debug');
  });

  it('should use default values for optional variables', () => {
    process.env.KIBANA_URL = 'https://test-kibana.com';
    process.env.KIBANA_USERNAME = 'testuser';
    process.env.KIBANA_PASSWORD = 'testpass';

    const config = loadConfig();

    expect(config.kibana.timeout).toBe(30000);
    expect(config.logging.level).toBe('info');
  });

  it('should throw error for missing required variables', () => {
    process.env.KIBANA_URL = 'https://test-kibana.com';
    process.env.KIBANA_USERNAME = 'testuser';
    // Missing KIBANA_PASSWORD

    expect(() => loadConfig()).toThrow('Missing required environment variable: KIBANA_PASSWORD');
  });

  it('should validate valid configuration', () => {
    const config = {
      kibana: {
        url: 'https://test-kibana.com',
        username: 'testuser',
        password: 'testpass',
        timeout: 30000,
      },
      logging: {
        level: 'info' as any,
      },
      mcp: {
        name: 'test',
        version: '1.0.0',
      },
    };

    expect(() => validateConfig(config)).not.toThrow();
  });

  it('should throw error for invalid URL', () => {
    process.env.KIBANA_URL = 'not-a-valid-url';
    process.env.KIBANA_USERNAME = 'testuser';
    process.env.KIBANA_PASSWORD = 'testpass';

    expect(() => loadConfig()).toThrow('Invalid KIBANA_URL');
  });

  it('should throw error for missing URL', () => {
    const config = {
      kibana: {
        url: '',
        username: 'testuser',
        password: 'testpass',
        timeout: 30000,
      },
      logging: {
        level: 'info' as any,
      },
      mcp: {
        name: 'test',
        version: '1.0.0',
      },
    };

    expect(() => validateConfig(config)).toThrow('Kibana URL is required');
  });

  it('should throw error for invalid timeout', () => {
    const config = {
      kibana: {
        url: 'https://test-kibana.com',
        username: 'testuser',
        password: 'testpass',
        timeout: -100,
      },
      logging: {
        level: 'info' as any,
      },
      mcp: {
        name: 'test',
        version: '1.0.0',
      },
    };

    expect(() => validateConfig(config)).toThrow('Kibana timeout must be positive');
  });

  it('should return singleton config instance', () => {
    process.env.KIBANA_URL = 'https://test-kibana.com';
    process.env.KIBANA_USERNAME = 'testuser';
    process.env.KIBANA_PASSWORD = 'testpass';

    const config1 = getConfig();
    const config2 = getConfig();

    expect(config1).toBe(config2);
  });

  it('should reset config instance', () => {
    process.env.KIBANA_URL = 'https://test-kibana.com';
    process.env.KIBANA_USERNAME = 'testuser';
    process.env.KIBANA_PASSWORD = 'testpass';

    const config1 = getConfig();
    resetConfig();
    const config2 = getConfig();

    expect(config1).not.toBe(config2);
  });
});