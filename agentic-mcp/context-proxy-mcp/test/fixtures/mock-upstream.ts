import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const contextName = process.argv.at(-1) ?? 'unknown';

const server = new McpServer({
  name: `mock-upstream-${contextName}`,
  version: '1.0.0',
});

server.registerTool(
  'echo',
  {
    description: 'Echoes text',
    inputSchema: {
      text: z.string(),
    },
  },
  async ({ text }) => {
    return {
      content: [
        {
          type: 'text' as const,
          text,
        },
      ],
      structuredContent: {
        text,
      },
    };
  },
);

server.registerTool(
  'get_context_name',
  {
    description: 'Returns process context name',
    inputSchema: {},
  },
  async () => {
    return {
      content: [
        {
          type: 'text' as const,
          text: contextName,
        },
      ],
      structuredContent: {
        contextName,
      },
    };
  },
);

const transport = new StdioServerTransport();

await server.connect(transport);
