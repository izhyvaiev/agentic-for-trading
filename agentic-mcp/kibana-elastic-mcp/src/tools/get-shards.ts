import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from '../client/kibana-client';
import { createLogger } from '../utils/logger';
import { MCPException, wrapError } from '../utils/error-handler';

const logger = createLogger('GetShardsTool');

export const getShardsTool: Tool = {
  name: 'get_shards',
  description:
    'Get shard information for all indices or a specific index. Returns details about shard state, document count, storage size, and node allocation.',
  inputSchema: {
    type: 'object',
    properties: {
      index: {
        type: 'string',
        description:
          'Optional: Filter shards by index name. If not provided, returns shards for all indices.',
      },
    },
    required: [],
  },
};

export async function handleGetShards(
  client: KibanaClient,
  args: { index?: string }
): Promise<any> {
  try {
    const { index } = args;

    logger.info('handleGetShards', 'Fetching shard information', {
      index: index || 'all indices',
    });

    const shards = await client.getShards(index);

    logger.info('handleGetShards', 'Successfully fetched shard information', {
      count: shards.length,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              count: shards.length,
              shards,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (error) {
    logger.errorWithStack(
      'handleGetShards',
      'Failed to get shard information',
      error as Error,
      { index: args.index }
    );

    if (error instanceof MCPException) {
      throw error;
    }

    const mcpError = wrapError(error, 'CONNECTION_ERROR');
    throw mcpError;
  }
}
