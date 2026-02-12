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

describe('Tool routing', () => {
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

  it('returns error when proxied tool is called before selecting context', async () => {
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
      name: 'proxy-routing-test-client',
      version: '1.0.0',
    });

    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${proxyServer.port}/mcp`));
    await client.connect(transport);

    const noContextResult = await client.callTool({
      name: 'echo',
      arguments: {
        text: 'hello',
      },
    });

    expect(noContextResult.isError).toBe(true);

    await client.callTool({
      name: 'set_context',
      arguments: {
        name: 'authorization',
      },
    });

    const contextAfterSet = await client.callTool({
      name: 'get_context_name',
      arguments: {},
    });
    expect((contextAfterSet.structuredContent as { contextName: string }).contextName).toBe('authorization');

    await client.callTool({
      name: 'set_context',
      arguments: {
        name: 'users',
      },
    });

    const contextAfterSwitch = await client.callTool({
      name: 'get_context_name',
      arguments: {},
    });
    expect((contextAfterSwitch.structuredContent as { contextName: string }).contextName).toBe('users');
  });
});
