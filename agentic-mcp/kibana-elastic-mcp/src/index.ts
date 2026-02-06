import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from './client/kibana-client';
import { getConfig } from './config/environment';
import { createLogger } from './utils/logger';
import {
  listIndicesTool,
  handleListIndices,
} from './tools/list-indices';
import {
  getMappingsTool,
  handleGetMappings,
} from './tools/get-mappings';
import {
  searchTool,
  handleSearch,
} from './tools/search';
import {
  esqlTool,
  handleESQL,
} from './tools/esql';
import {
  getShardsTool,
  handleGetShards,
} from './tools/get-shards';

const logger = createLogger('Server');

async function main() {
  logger.info('main', 'Starting Kibana Elastic MCP Server');

  // Load configuration
  const config = getConfig();
  logger.setLevel(config.logging.level);

  // Create Kibana client
  const client = new KibanaClient(
    config.kibana.url,
    config.kibana.username,
    config.kibana.password
  );

  // Authenticate
  try {
    await client.authenticate();
    logger.info('main', 'Successfully authenticated with Kibana');
  } catch (error) {
    logger.error('main', 'Failed to authenticate with Kibana', error instanceof Error ? error.message : String(error));
    throw error;
  }

  // Create MCP server
  const server = new Server(
    {
      name: config.mcp.name,
      version: config.mcp.version,
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // List tools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    logger.info('ListToolsRequestSchema', 'Listing available tools');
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

  // Call tool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    logger.info('CallToolRequestSchema', 'Tool called', { name });

    try {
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
    } catch (error) {
      logger.errorWithStack('CallToolRequestSchema', 'Tool execution failed', error as Error, { name });
      throw error;
    }
  });

  // Start server
  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info('main', 'MCP Server started and listening');
}

// Start the server
main().catch((error) => {
  logger.error('main', 'Fatal error starting server', error instanceof Error ? error.message : String(error));
  process.exit(1);
});