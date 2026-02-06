import { KibanaAuthService } from '../../src/auth/kibana-auth';

describe('KibanaAuthService Integration', () => {
  let authService: KibanaAuthService;
  const testConfig = {
    kibanaUrl: process.env.TEST_KIBANA_URL || 'https://test-kibana.example.com',
    username: process.env.TEST_KIBANA_USERNAME || 'testuser',
    password: process.env.TEST_KIBANA_PASSWORD || 'testpass',
  };

  beforeAll(() => {
    authService = new KibanaAuthService(
      testConfig.kibanaUrl,
      testConfig.username,
      testConfig.password
    );
  });

  describe('Authentication Flow', () => {
    it('should authenticate successfully with valid credentials', async () => {
      const result = await authService.authenticate();

      expect(result).toBeDefined();
      expect(result.username).toBe(testConfig.username);
      expect(Array.isArray(result.roles)).toBe(true);
    });

    it('should mark user as authenticated after successful login', async () => {
      await authService.authenticate();

      expect(authService.isAuthenticatedUser()).toBe(true);
    });

    it('should have session cookie after authentication', async () => {
      await authService.authenticate();

      const status = authService.getAuthStatus();
      expect(status.hasSessionCookie).toBe(true);
    });

    it('should fail authentication with invalid credentials', async () => {
      const invalidAuthService = new KibanaAuthService(
        testConfig.kibanaUrl,
        'invalid-user',
        'invalid-password'
      );

      await expect(invalidAuthService.authenticate()).rejects.toThrow();
    });
  });

  describe('Session Management', () => {
    it('should logout and clear session', async () => {
      await authService.authenticate();
      expect(authService.isAuthenticatedUser()).toBe(true);

      await authService.logout();

      expect(authService.isAuthenticatedUser()).toBe(false);
    });

    it('should return correct auth status', async () => {
      await authService.authenticate();

      const status = authService.getAuthStatus();
      expect(status.isAuthenticated).toBe(true);
      expect(status.hasSessionCookie).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle connection errors gracefully', async () => {
      const badAuthService = new KibanaAuthService(
        'https://non-existent-kibana.example.com',
        'user',
        'pass'
      );

      await expect(badAuthService.authenticate()).rejects.toThrow();
    });
  });
});
