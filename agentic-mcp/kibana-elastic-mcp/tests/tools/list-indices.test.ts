import { handleListIndices } from '../../src/tools/list-indices';
import { KibanaClient } from '../../src/client/kibana-client';
import { IndicesResponse } from '../../src/types/elasticsearch';

// Mock KibanaClient
jest.mock('../../src/client/kibana-client');

describe('handleListIndices', () => {
  let mockClient: jest.Mocked<KibanaClient>;
  const mockIndices: IndicesResponse[] = [
    {
      health: 'green',
      status: 'open',
      index: 'test-index',
      uuid: 'uuid-1',
      pri: '1',
      rep: '1',
      'docs.count': '100',
      'docs.deleted': '0',
      'store.size': '1kb',
      'pri.store.size': '512b',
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

    mockClient.listIndices.mockResolvedValue(mockIndices);
  });

  it('should return list of indices', async () => {
    const result = await handleListIndices(mockClient);

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    
    const data = JSON.parse(result.content[0].text);
    expect(data.success).toBe(true);
    expect(data.count).toBe(1);
    expect(data.indices).toEqual(mockIndices);
  });

  it('should call client.listIndices', async () => {
    await handleListIndices(mockClient);

    expect(mockClient.listIndices).toHaveBeenCalledTimes(1);
  });

  it('should handle empty indices list', async () => {
    mockClient.listIndices.mockResolvedValue([]);

    const result = await handleListIndices(mockClient);
    const data = JSON.parse(result.content[0].text);

    expect(data.count).toBe(0);
    expect(data.indices).toEqual([]);
  });

  it('should throw error on client failure', async () => {
    mockClient.listIndices.mockRejectedValue(new Error('Connection failed'));

    await expect(handleListIndices(mockClient)).rejects.toThrow();
  });
});