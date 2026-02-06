import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from '../client/kibana-client';
import { createLogger } from '../utils/logger';
import { wrapError } from '../utils/error-handler';

const logger = createLogger('ListIndicesTool');

export const listIndicesTool: Tool = {
  name: 'list_indices',
  description:
    'List all Elasticsearch indices with their metadata including health, status, document count, and storage size',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export async function handleListIndices(client: KibanaClient): Promise<any> {
  try {
    logger.info('handleListIndices', 'Fetching list of indices');

    const indices = await client.listIndices();

    logger.info('handleListIndices', 'Successfully fetched indices', {
      count: indices.length,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              count: indices.length,
              indices,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (error) {
    logger.errorWithStack(
      'handleListIndices',
      'Failed to list indices',
      error as Error
    );
    const mcpError = wrapError(error, 'CONNECTION_ERROR');
    throw mcpError;
  }
}
