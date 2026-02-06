import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from '../client/kibana-client';
import { createLogger } from '../utils/logger';
import {
  MCPException,
  wrapError,
  createInvalidRequestError,
} from '../utils/error-handler';

const logger = createLogger('SearchTool');

export const searchTool: Tool = {
  name: 'search',
  description:
    'Execute a search query against Elasticsearch using the Elasticsearch Query DSL. Supports all Elasticsearch search features including queries, aggregations, sorting, and pagination.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'object',
        description:
          'The Elasticsearch Query DSL object. Can include query, aggs, sort, size, from, and other Elasticsearch search parameters.',
      },
    },
    required: ['query'],
  },
};

export async function handleSearch(
  client: KibanaClient,
  args: { query: any }
): Promise<any> {
  try {
    const { query } = args;

    if (!query || typeof query !== 'object') {
      throw createInvalidRequestError('Query must be a valid object');
    }

    logger.info('handleSearch', 'Executing search query', {
      queryKeys: Object.keys(query),
    });

    const results = await client.search(query);

    logger.info('handleSearch', 'Search completed successfully', {
      totalHits: results.hits.total.value,
      took: results.took,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              took: results.took,
              total: results.hits.total.value,
              hits: results.hits.hits,
              aggregations: results.aggregations,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (error) {
    logger.errorWithStack(
      'handleSearch',
      'Failed to execute search',
      error as Error
    );

    if (error instanceof MCPException) {
      throw error;
    }

    const mcpError = wrapError(error, 'QUERY_ERROR');
    throw mcpError;
  }
}
