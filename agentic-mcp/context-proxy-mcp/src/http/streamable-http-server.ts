import { randomUUID } from 'node:crypto';
import type { Server as NodeHttpServer } from 'node:http';

import express, { type Request, type Response } from 'express';

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema, isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';

import type { Logger } from '../logging/logger.js';
import type { ToolRouter } from '../proxy/tool-router.js';
import type { SessionManager } from '../session/session-manager.js';

type RuntimeSession = {
  server: Server;
  transport: StreamableHTTPServerTransport;
};

type StreamableHttpServerOptions = {
  port: number;
  toolRouter: ToolRouter;
  sessionManager: SessionManager;
  logger?: Logger;
};

export type StreamableHttpProxyServer = {
  port: number;
  close: () => Promise<void>;
};

const createMcpSessionServer = (toolRouter: ToolRouter): Server => {
  const server = new Server(
    {
      name: 'context-proxy-mcp',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {
          listChanged: false,
        },
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: toolRouter.listTools(),
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const sessionId = extra.sessionId;
    if (!sessionId) {
      throw new Error('Missing session identifier in tool call');
    }

    const args = request.params.arguments as Record<string, unknown> | undefined;

    return toolRouter.callTool(sessionId, request.params.name, args);
  });

  return server;
};

export const startStreamableHttpServer = async (
  options: StreamableHttpServerOptions,
): Promise<StreamableHttpProxyServer> => {
  const app = express();
  app.use(express.json());

  const sessions = new Map<string, RuntimeSession>();

  const createSession = async (): Promise<RuntimeSession> => {
    const server = createMcpSessionServer(options.toolRouter);

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sessionId) => {
        options.sessionManager.ensureSession(sessionId);
        sessions.set(sessionId, session);
        options.logger?.info('MCP session initialized', {
          sessionId,
        });
      },
    });

    const session: RuntimeSession = {
      server,
      transport,
    };

    transport.onclose = () => {
      const closedSessionId = transport.sessionId;
      if (closedSessionId) {
        sessions.delete(closedSessionId);
        options.sessionManager.deleteSession(closedSessionId);
        options.logger?.info('MCP session closed', {
          sessionId: closedSessionId,
        });
      }
    };

    await server.connect(transport);
    return session;
  };

  const postHandler = async (req: Request, res: Response): Promise<void> => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    const existing = sessionId ? sessions.get(sessionId) : undefined;

    try {
      if (existing) {
        options.logger?.debug('Handling MCP request for existing session', {
          sessionId,
        });
        await existing.transport.handleRequest(req, res, req.body);
        return;
      }

      if (!sessionId && isInitializeRequest(req.body)) {
        const created = await createSession();
        options.logger?.debug('Handling MCP initialize request');
        await created.transport.handleRequest(req, res, req.body);
        return;
      }

      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: No valid session ID provided',
        },
        id: null,
      });
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: error instanceof Error ? error.message : 'Internal server error',
          },
          id: null,
        });
        options.logger?.error('Failed to handle MCP POST request', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  };

  const getHandler = async (req: Request, res: Response): Promise<void> => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId) {
      res.status(400).send('Invalid or missing session ID');
      return;
    }

    const runtime = sessions.get(sessionId);
    if (!runtime) {
      res.status(400).send('Invalid or missing session ID');
      return;
    }

    await runtime.transport.handleRequest(req, res);
  };

  const deleteHandler = async (req: Request, res: Response): Promise<void> => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId) {
      res.status(400).send('Invalid or missing session ID');
      return;
    }

    const runtime = sessions.get(sessionId);
    if (!runtime) {
      res.status(400).send('Invalid or missing session ID');
      return;
    }

    await runtime.transport.handleRequest(req, res);
  };

  app.post('/mcp', (req, res) => {
    void postHandler(req, res);
  });
  app.get('/mcp', (req, res) => {
    void getHandler(req, res);
  });
  app.delete('/mcp', (req, res) => {
    void deleteHandler(req, res);
  });

  const httpServer = await new Promise<NodeHttpServer>((resolve) => {
    const server = app.listen(options.port, () => resolve(server));
  });

  const boundAddress = httpServer.address();
  const boundPort = typeof boundAddress === 'object' && boundAddress ? boundAddress.port : options.port;

  return {
    port: boundPort,
    close: async () => {
      await Promise.all(
        [...sessions.values()].map(async (runtime) => {
          await runtime.transport.close();
          await runtime.server.close();
        }),
      );

      sessions.clear();

      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });

      options.logger?.info('Streamable HTTP server closed');
    },
  };
};
