import { handleGetShards } from '../../src/tools/get-shards';
import { KibanaClient } from '../../src/client/kibana-client';
import { ShardsResponse } from '../../src/types/elasticsearch';

jest.mock('../../src/client/kibana-client');

describe('handleGetShards', () => {
  let mockClient: jest.Mocked<KibanaClient>;
  const mockShards: ShardsResponse = [
    {
      index: 'test-index',
      shard: 0,
      prirep: 'p',
      state: 'STARTED',
      docs: '100',
      store: '1kb',
      ip: '127.0.0.1',
      node: 'node-1',
    },
  ];

  beforeEach(() => {
    mockClient = {
      listIndices: jest.fn(),
      authenticate: jest.fn(),
      isReady: jest.fn(),
      getMappings: jest.fn(),
      search: jest.fn(),
      executeESQL: jest.fn(),
      getShards: jest.fn(),
      getAuthStatus: jest.fn(),
      logout: jest.fn(),
    } as unknown as jest.Mocked<KibanaClient>;

    mockClient.getShards.mockResolvedValue(mockShards);
  });

  it('should return all shards when no index specified', async () => {
    const result = await handleGetShards(mockClient, {});

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    
    const data = JSON.parse(result.content[0].text);
    expect(data.success).toBe(true);
    expect(data.count).toBe(1);
    expect(data.shards).toEqual(mockShards);
  });

  it('should return shards for specific index', async () => {
    const result = await handleGetShards(mockClient, { index: 'test-index' });

    expect(mockClient.getShards).toHaveBeenCalledWith('test-index');
    
    const data = JSON.parse(result.content[0].text);
    expect(data.success).toBe(true);
  });

  it('should handle empty shards list', async () => {
    mockClient.getShards.mockResolvedValue([]);

    const result = await handleGetShards(mockClient, {});
    const data = JSON.parse(result.content[0].text);

    expect(data.count).toBe(0);
    expect(data.shards).toEqual([]);
  });

  it('should handle client errors', async () => {
    mockClient.getShards.mockRejectedValue(new Error('Failed to get shards'));

    await expect(handleGetShards(mockClient, {})).rejects.toThrow();
  });
});