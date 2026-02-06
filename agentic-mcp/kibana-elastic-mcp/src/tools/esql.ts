import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { KibanaClient } from '../client/kibana-client';
import { createLogger } from '../utils/logger';
import {
  MCPException,
  wrapError,
  createInvalidRequestError,
} from '../utils/error-handler';

const logger = createLogger('ESQLTool');

export const esqlTool: Tool = {
  name: 'esql',
  description:
    'Execute an ES|QL (Elasticsearch Query Language) query. ES|QL is a powerful query language for Elasticsearch that supports piped commands for data analysis and transformation.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description:
          'The ES|QL query string to execute. Example: FROM index | WHERE field = "value" | STATS count()',
      },
    },
    required: ['query'],
  },
};

export async function handleESQL(
  client: KibanaClient,
  args: { query: string }
): Promise<any> {
  try {
    const { query } = args;

    if (!query || query.trim() === '') {
      throw createInvalidRequestError('ES|QL query is required');
    }

    logger.info('handleESQL', 'Executing ES|QL query', { query });

    const results = await client.executeESQL(query);

    logger.info('handleESQL', 'ES|QL query completed successfully', {
      columns: results.columns.length,
      rows: results.values.length,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              columns: results.columns,
              values: results.values,
              cursor: results.cursor,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (error) {
    logger.errorWithStack(
      'handleESQL',
      'Failed to execute ES|QL query',
      error as Error,
      { query: args.query }
    );

    if (error instanceof MCPException) {
      throw error;
    }

    const mcpError = wrapError(error, 'QUERY_ERROR');
    throw mcpError;
  }
}
