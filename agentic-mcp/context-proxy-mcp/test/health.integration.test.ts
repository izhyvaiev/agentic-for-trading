import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { startHealthServer, type HealthServer } from '../src/health/health-server.js';
import { UpstreamManager } from '../src/upstream/upstream-manager.js';

const projectRoot = path.resolve(import.meta.dirname, '..');
const mockServerPath = path.resolve(projectRoot, 'test/fixtures/mock-upstream.ts');

describe('Health server', () => {
  let upstreamManager: UpstreamManager | null = null;
  let healthServer: HealthServer | null = null;

  afterEach(async () => {
    if (healthServer) {
      await healthServer.close();
      healthServer = null;
    }

    if (upstreamManager) {
      await upstreamManager.stop();
      upstreamManager = null;
    }
  });

  it('serves healthz and readyz endpoints', async () => {
    upstreamManager = new UpstreamManager({
      command: `node --import tsx ${mockServerPath}`,
      contexts: ['users'],
    });
    await upstreamManager.start();

    healthServer = await startHealthServer({
      port: 0,
      upstreamManager,
    });

    const healthResponse = await fetch(`http://127.0.0.1:${healthServer.port}/healthz`);
    expect(healthResponse.status).toBe(200);
    expect(await healthResponse.json()).toEqual({ status: 'ok' });

    const readinessResponse = await fetch(`http://127.0.0.1:${healthServer.port}/readyz`);
    expect(readinessResponse.status).toBe(200);

    const readinessPayload = (await readinessResponse.json()) as {
      ready: boolean;
      upstreams: { contextName: string }[];
    };
    expect(readinessPayload.ready).toBe(true);
    expect(readinessPayload.upstreams[0]?.contextName).toBe('users');
  });
});
