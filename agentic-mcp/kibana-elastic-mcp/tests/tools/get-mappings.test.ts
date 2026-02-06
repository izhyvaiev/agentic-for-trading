import { handleGetMappings } from '../../src/tools/get-mappings';
import { KibanaClient } from '../../src/client/kibana-client';
import { MappingsResponse } from '../../src/types/elasticsearch';

jest.mock('../../src/client/kibana-client');

describe('handleGetMappings', () => {
  let mockClient: jest.Mocked<KibanaClient>;
  const mockMappings: MappingsResponse = {
    'test-index': {
      mappings: {
        properties: {
          name: { type: 'text' },
          age: { type: 'integer' },
        },
      },
    },
  };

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

    mockClient.getMappings.mockResolvedValue(mockMappings);
  });

  it('should return mappings for valid index', async () => {
    const result = await handleGetMappings(mockClient, { index: 'test-index' });

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    
    const data = JSON.parse(result.content[0].text);
    expect(data.success).toBe(true);
    expect(data.index).toBe('test-index');
    expect(data.mappings).toEqual(mockMappings);
  });

  it('should call client.getMappings with correct index', async () => {
    await handleGetMappings(mockClient, { index: 'test-index' });

    expect(mockClient.getMappings).toHaveBeenCalledWith('test-index');
  });

  it('should throw error for empty index name', async () => {
    await expect(handleGetMappings(mockClient, { index: '' })).rejects.toThrow('Index name is required');
  });

  it('should throw error for missing index name', async () => {
    await expect(handleGetMappings(mockClient, { index: undefined as any })).rejects.toThrow('Index name is required');
  });

  it('should handle client errors', async () => {
    mockClient.getMappings.mockRejectedValue(new Error('Index not found'));

    await expect(handleGetMappings(mockClient, { index: 'test-index' })).rejects.toThrow();
  });
});