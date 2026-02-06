import { handleSearch } from '../../src/tools/search';
import { KibanaClient } from '../../src/client/kibana-client';
import { SearchResponse } from '../../src/types/elasticsearch';

jest.mock('../../src/client/kibana-client');

describe('handleSearch', () => {
  let mockClient: jest.Mocked<KibanaClient>;
  const mockSearchResponse: SearchResponse = {
    took: 5,
    timed_out: false,
    _shards: {
      total: 5,
      successful: 5,
      skipped: 0,
      failed: 0,
    },
    hits: {
      total: { value: 10, relation: 'eq' },
      max_score: 1.0,
      hits: [
        {
          _index: 'test-index',
          _id: '1',
          _score: 1.0,
          _source: { name: 'test' },
        },
      ],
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

    mockClient.search.mockResolvedValue(mockSearchResponse);
  });

  it('should return search results', async () => {
    const query = { query: { match_all: {} } };
    const result = await handleSearch(mockClient, { query });

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    
    const data = JSON.parse(result.content[0].text);
    expect(data.success).toBe(true);
    expect(data.total).toBe(10);
    expect(data.hits).toEqual(mockSearchResponse.hits.hits);
  });

  it('should call client.search with query', async () => {
    const query = { query: { match_all: {} } };
    await handleSearch(mockClient, { query });

    expect(mockClient.search).toHaveBeenCalledWith(query);
  });

  it('should throw error for invalid query', async () => {
    await expect(handleSearch(mockClient, { query: null as any })).rejects.toThrow('Query must be a valid object');
  });

  it('should throw error for string query', async () => {
    await expect(handleSearch(mockClient, { query: 'invalid' as any })).rejects.toThrow('Query must be a valid object');
  });

  it('should handle empty results', async () => {
    const emptyResponse: SearchResponse = {
      took: 0,
      timed_out: false,
      _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
      hits: { total: { value: 0, relation: 'eq' }, max_score: null, hits: [] },
    };
    mockClient.search.mockResolvedValue(emptyResponse);

    const result = await handleSearch(mockClient, { query: { match_all: {} } });
    const data = JSON.parse(result.content[0].text);

    expect(data.total).toBe(0);
    expect(data.hits).toEqual([]);
  });
});