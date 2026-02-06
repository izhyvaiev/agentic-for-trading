import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from '../../src/client/kibana-client';
import { getConfig } from '../../src/config/environment';
import {
  listIndicesTool,
  handleListIndices,
} from '../../src/tools/list-indices';
import {
  getMappingsTool,
  handleGetMappings,
} from '../../src/tools/get-mappings';
import { searchTool, handleSearch } from '../../src/tools/search';
import { esqlTool, handleESQL } from '../../src/tools/esql';
import { getShardsTool, handleGetShards } from '../../src/tools/get-shards';

describe('MCP Server Integration', () => {
  let server: Server;
  let client: KibanaClient;

  beforeAll(async () => {
    // Load test configuration
    const config = getConfig();

    // Create Kibana client
    client = new KibanaClient(
      config.kibana.url,
      config.kibana.username,
      config.kibana.password
    );
    await client.authenticate();

    // Create MCP server
    server = new Server(
      {
        name: 'kibana-elastic-mcp-test',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    // Register handlers
    server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          listIndicesTool,
          getMappingsTool,
          searchTool,
          esqlTool,
          getShardsTool,
        ],
      };
    });

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      switch (name) {
        case 'list_indices':
          return await handleListIndices(client);
        case 'get_mappings':
          return await handleGetMappings(client, args as { index: string });
        case 'search':
          return await handleSearch(client, args as { query: any });
        case 'esql':
          return await handleESQL(client, args as { query: string });
        case 'get_shards':
          return await handleGetShards(client, args as { index?: string });
        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    });
  });

  afterAll(async () => {
    await client.logout();
  });

  describe('List Tools', () => {
    it('should list all available tools', async () => {
      const result = await server.request(
        { method: 'tools/list' },
        ListToolsRequestSchema
      );

      expect(result.tools).toHaveLength(5);
      expect(result.tools.map((t: any) => t.name)).toEqual([
        'list_indices',
        'get_mappings',
        'search',
        'esql',
        'get_shards',
      ]);
    });

    it('should have proper tool descriptions', async () => {
      const result = await server.request(
        { method: 'tools/list' },
        ListToolsRequestSchema
      );

      result.tools.forEach((tool: any) => {
        expect(tool.name).toBeDefined();
        expect(tool.description).toBeDefined();
        expect(tool.inputSchema).toBeDefined();
      });
    });
  });

  describe('Call Tools', () => {
    it('should execute list_indices tool', async () => {
      const result = await server.request(
        {
          method: 'tools/call',
          params: {
            name: 'list_indices',
            arguments: {},
          },
        },
        CallToolRequestSchema
      );

      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe('text');

      const data = JSON.parse(result.content[0].text);
      expect(data.success).toBe(true);
      expect(data.indices).toBeDefined();
    });

    it('should execute get_mappings tool', async () => {
      // First get an index name
      const listResult = await server.request(
        {
          method: 'tools/call',
          params: {
            name: 'list_indices',
            arguments: {},
          },
        },
        CallToolRequestSchema
      );

      const listData = JSON.parse(listResult.content[0].text);
      if (listData.indices.length > 0) {
        const indexName = listData.indices[0].index;

        const result = await server.request(
          {
            method: 'tools/call',
            params: {
              name: 'get_mappings',
              arguments: { index: indexName },
            },
          },
          CallToolRequestSchema
        );

        expect(result.content).toHaveLength(1);
        const data = JSON.parse(result.content[0].text);
        expect(data.success).toBe(true);
        expect(data.mappings).toBeDefined();
      }
    });

    it('should execute search tool', async () => {
      const result = await server.request(
        {
          method: 'tools/call',
          params: {
            name: 'search',
            arguments: {
              query: {
                query: { match_all: {} },
                size: 5,
              },
            },
          },
        },
        CallToolRequestSchema
      );

      expect(result.content).toHaveLength(1);
      const data = JSON.parse(result.content[0].text);
      expect(data.success).toBe(true);
      expect(data.hits).toBeDefined();
    });

    it('should execute esql tool', async () => {
      const result = await server.request(
        {
          method: 'tools/call',
          params: {
            name: 'esql',
            arguments: {
              query: 'FROM metadata | LIMIT 5',
            },
          },
        },
        CallToolRequestSchema
      );

      expect(result.content).toHaveLength(1);
      const data = JSON.parse(result.content[0].text);
      expect(data.success).toBe(true);
      expect(data.columns).toBeDefined();
      expect(data.values).toBeDefined();
    });

    it('should execute get_shards tool', async () => {
      const result = await server.request(
        {
          method: 'tools/call',
          params: {
            name: 'get_shards',
            arguments: {},
          },
        },
        CallToolRequestSchema
      );

      expect(result.content).toHaveLength(1);
      const data = JSON.parse(result.content[0].text);
      expect(data.success).toBe(true);
      expect(data.shards).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle unknown tool names', async () => {
      await expect(
        server.request(
          {
            method: 'tools/call',
            params: {
              name: 'unknown_tool',
              arguments: {},
            },
          },
          CallToolRequestSchema
        )
      ).rejects.toThrow('Unknown tool');
    });

    it('should handle invalid arguments', async () => {
      await expect(
        server.request(
          {
            method: 'tools/call',
            params: {
              name: 'get_mappings',
              arguments: {}, // Missing required 'index' parameter
            },
          },
          CallToolRequestSchema
        )
      ).rejects.toThrow();
    });
  });
});
