import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from '../client/kibana-client';
import { createLogger } from '../utils/logger';
import {
  MCPException,
  wrapError,
  createInvalidRequestError,
} from '../utils/error-handler';

const logger = createLogger('GetMappingsTool');

export const getMappingsTool: Tool = {
  name: 'get_mappings',
  description:
    'Get field mappings for a specific Elasticsearch index. Returns the structure and types of all fields in the index.',
  inputSchema: {
    type: 'object',
    properties: {
      index: {
        type: 'string',
        description: 'The name of the index to get mappings for',
      },
    },
    required: ['index'],
  },
};

export async function handleGetMappings(
  client: KibanaClient,
  args: { index: string }
): Promise<any> {
  try {
    const { index } = args;

    if (!index || index.trim() === '') {
      throw createInvalidRequestError('Index name is required');
    }

    logger.info('handleGetMappings', 'Fetching mappings for index', { index });

    const mappings = await client.getMappings(index);

    logger.info('handleGetMappings', 'Successfully fetched mappings', {
      index,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              index,
              mappings,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (error) {
    logger.errorWithStack(
      'handleGetMappings',
      'Failed to get mappings',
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
