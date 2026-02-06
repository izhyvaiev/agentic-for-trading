import { KibanaClient } from '../../src/client/kibana-client';

describe('KibanaClient Integration', () => {
  let client: KibanaClient;
  const testConfig = {
    kibanaUrl: process.env.TEST_KIBANA_URL || 'https://test-kibana.example.com',
    username: process.env.TEST_KIBANA_USERNAME || 'testuser',
    password: process.env.TEST_KIBANA_PASSWORD || 'testpass',
  };

  beforeAll(async () => {
    client = new KibanaClient(
      testConfig.kibanaUrl,
      testConfig.username,
      testConfig.password
    );
    await client.authenticate();
  });

  afterAll(async () => {
    await client.logout();
  });

  describe('Client Initialization', () => {
    it('should authenticate successfully', () => {
      expect(client.isReady()).toBe(true);
    });

    it('should return auth status', () => {
      const status = client.getAuthStatus();
      expect(status.isAuthenticated).toBe(true);
    });
  });

  describe('listIndices', () => {
    it('should return list of indices', async () => {
      const indices = await client.listIndices();

      expect(Array.isArray(indices)).toBe(true);
      if (indices.length > 0) {
        expect(indices[0]).toHaveProperty('index');
        expect(indices[0]).toHaveProperty('health');
        expect(indices[0]).toHaveProperty('status');
      }
    });
  });

  describe('getMappings', () => {
    it('should return mappings for system indices', async () => {
      const indices = await client.listIndices();
      if (indices.length > 0) {
        const firstIndex = indices[0].index;
        const mappings = await client.getMappings(firstIndex);

        expect(mappings).toBeDefined();
        expect(typeof mappings).toBe('object');
      }
    });

    it('should throw error for non-existent index', async () => {
      await expect(
        client.getMappings('non-existent-index-xyz')
      ).rejects.toThrow();
    });
  });

  describe('search', () => {
    it('should execute match_all query', async () => {
      const query = {
        query: { match_all: {} },
        size: 10,
      };

      const results = await client.search(query);

      expect(results).toHaveProperty('took');
      expect(results).toHaveProperty('hits');
      expect(results.hits).toHaveProperty('total');
      expect(Array.isArray(results.hits.hits)).toBe(true);
    });

    it('should handle aggregations', async () => {
      const query = {
        size: 0,
        aggs: {
          index_count: {
            terms: {
              field: '_index',
              size: 10,
            },
          },
        },
      };

      const results = await client.search(query);

      expect(results.aggregations).toBeDefined();
      expect(results.aggregations?.index_count).toBeDefined();
    });
  });

  describe('executeESQL', () => {
    it('should execute ES|QL query', async () => {
      // Simple ES|QL query that should work on any cluster
      const query = 'FROM metadata | LIMIT 5';

      const results = await client.executeESQL(query);

      expect(results).toHaveProperty('columns');
      expect(results).toHaveProperty('values');
      expect(Array.isArray(results.columns)).toBe(true);
      expect(Array.isArray(results.values)).toBe(true);
    });

    it('should handle invalid ES|QL syntax', async () => {
      const invalidQuery = 'INVALID SYNTAX HERE';

      await expect(client.executeESQL(invalidQuery)).rejects.toThrow();
    });
  });

  describe('getShards', () => {
    it('should return shard information', async () => {
      const shards = await client.getShards();

      expect(Array.isArray(shards)).toBe(true);
      if (shards.length > 0) {
        expect(shards[0]).toHaveProperty('index');
        expect(shards[0]).toHaveProperty('shard');
        expect(shards[0]).toHaveProperty('state');
      }
    });

    it('should filter shards by index', async () => {
      const indices = await client.listIndices();
      if (indices.length > 0) {
        const firstIndex = indices[0].index;
        const shards = await client.getShards(firstIndex);

        expect(Array.isArray(shards)).toBe(true);
        shards.forEach((shard) => {
          expect(shard.index).toBe(firstIndex);
        });
      }
    });
  });
});
