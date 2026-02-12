import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { UpstreamManager } from '../src/upstream/upstream-manager.js';

const projectRoot = path.resolve(import.meta.dirname, '..');
const mockServerPath = path.resolve(projectRoot, 'test/fixtures/mock-upstream.ts');

describe('UpstreamManager', () => {
  let manager: UpstreamManager | null = null;

  afterEach(async () => {
    if (manager) {
      await manager.stop();
      manager = null;
    }
  });

  it('spawns stdio upstream and completes initialize/tools-list handshake', async () => {
    manager = new UpstreamManager({
      command: `node --import tsx ${mockServerPath}`,
      contexts: ['users'],
    });

    await manager.start();

    const tools = manager
      .getTools()
      .map((tool) => tool.name)
      .sort();
    expect(tools).toEqual(['echo', 'get_context_name']);

    const status = manager.getStatus();
    expect(status).toHaveLength(1);
    expect(status[0]?.health).toBe('healthy');
  });
});
