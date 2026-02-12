import path from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { startStreamableHttpServer, type StreamableHttpProxyServer } from '../src/http/streamable-http-server.js';
import { ToolRouter } from '../src/proxy/tool-router.js';
import { SessionManager } from '../src/session/session-manager.js';
import { UpstreamManager } from '../src/upstream/upstream-manager.js';

const projectRoot = path.resolve(import.meta.dirname, '..');
const mockServerPath = path.resolve(projectRoot, 'test/fixtures/mock-upstream.ts');

describe('Session context tools', () => {
  let upstreamManager: UpstreamManager | null = null;
  let proxyServer: StreamableHttpProxyServer | null = null;
  let client: Client | null = null;

  afterEach(async () => {
    if (client) {
      await client.close();
      client = null;
    }

    if (proxyServer) {
      await proxyServer.close();
      proxyServer = null;
    }

    if (upstreamManager) {
      await upstreamManager.stop();
      upstreamManager = null;
    }
  });

  it('supports initialize -> list_contexts -> set_context -> show_current_context', async () => {
    upstreamManager = new UpstreamManager({
      command: `node --import tsx ${mockServerPath}`,
      contexts: ['users', 'authorization'],
    });
    await upstreamManager.start();

    const sessionManager = new SessionManager();
    const toolRouter = new ToolRouter(upstreamManager, sessionManager);
    proxyServer = await startStreamableHttpServer({
      port: 0,
      toolRouter,
      sessionManager,
    });

    client = new Client({
      name: 'proxy-integration-test-client',
      version: '1.0.0',
    });

    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${proxyServer.port}/mcp`));
    await client.connect(transport);

    const listToolsResult = await client.listTools();
    expect(listToolsResult.tools.some((tool) => tool.name === 'list_contexts')).toBe(true);

    const listContextsResult = await client.callTool({
      name: 'list_contexts',
      arguments: {},
    });
    expect((listContextsResult.structuredContent as { contexts: string[] }).contexts).toEqual([
      'users',
      'authorization',
    ]);

    const setContextResult = await client.callTool({
      name: 'set_context',
      arguments: {
        name: 'users',
      },
    });
    expect((setContextResult.structuredContent as { currentContext: string }).currentContext).toBe('users');

    const showCurrentResult = await client.callTool({
      name: 'show_current_context',
      arguments: {},
    });
    expect((showCurrentResult.structuredContent as { currentContext: string }).currentContext).toBe('users');
  });
});
