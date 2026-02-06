import { handleESQL } from '../../src/tools/esql';
import { KibanaClient } from '../../src/client/kibana-client';
import { ESQLResponse } from '../../src/types/elasticsearch';

jest.mock('../../src/client/kibana-client');

describe('handleESQL', () => {
  let mockClient: jest.Mocked<KibanaClient>;
  const mockESQLResponse: ESQLResponse = {
    columns: [
      { name: 'name', type: 'keyword' },
      { name: 'count', type: 'long' },
    ],
    values: [['test', 10], ['example', 20]],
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

    mockClient.executeESQL.mockResolvedValue(mockESQLResponse);
  });

  it('should return ES|QL results', async () => {
    const query = 'FROM test | STATS count()';
    const result = await handleESQL(mockClient, { query });

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    
    const data = JSON.parse(result.content[0].text);
    expect(data.success).toBe(true);
    expect(data.columns).toEqual(mockESQLResponse.columns);
    expect(data.values).toEqual(mockESQLResponse.values);
  });

  it('should call client.executeESQL with query', async () => {
    const query = 'FROM test | STATS count()';
    await handleESQL(mockClient, { query });

    expect(mockClient.executeESQL).toHaveBeenCalledWith(query);
  });

  it('should throw error for empty query', async () => {
    await expect(handleESQL(mockClient, { query: '' })).rejects.toThrow('ES|QL query is required');
  });

  it('should throw error for whitespace-only query', async () => {
    await expect(handleESQL(mockClient, { query: '   ' })).rejects.toThrow('ES|QL query is required');
  });

  it('should handle empty results', async () => {
    const emptyResponse: ESQLResponse = { columns: [], values: [] };
    mockClient.executeESQL.mockResolvedValue(emptyResponse);

    const result = await handleESQL(mockClient, { query: 'FROM test' });
    const data = JSON.parse(result.content[0].text);

    expect(data.columns).toEqual([]);
    expect(data.values).toEqual([]);
  });
});