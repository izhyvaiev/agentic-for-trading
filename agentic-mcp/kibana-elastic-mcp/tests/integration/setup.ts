import { resetConfig } from '../../src/config/environment';

// Reset configuration before each test
beforeEach(() => {
  resetConfig();
});

// Set default test environment variables
process.env.KIBANA_URL =
  process.env.TEST_KIBANA_URL || 'https://test-kibana.example.com';
process.env.KIBANA_USERNAME = process.env.TEST_KIBANA_USERNAME || 'testuser';
process.env.KIBANA_PASSWORD = process.env.TEST_KIBANA_PASSWORD || 'testpass';
process.env.KIBANA_TIMEOUT = '30000';
process.env.LOG_LEVEL = 'error'; // Reduce log noise during tests
