import type { Server as NodeHttpServer } from 'node:http';

import express from 'express';

import type { Logger } from '../logging/logger.js';
import type { UpstreamManager } from '../upstream/upstream-manager.js';

type HealthServerOptions = {
  port: number;
  upstreamManager: UpstreamManager;
  logger?: Logger;
};

export type HealthServer = {
  port: number;
  close: () => Promise<void>;
};

export const startHealthServer = async (options: HealthServerOptions): Promise<HealthServer> => {
  const app = express();

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/readyz', (_req, res) => {
    const statuses = options.upstreamManager.getStatus();
    const isReady = statuses.every((status) => status.health === 'healthy');

    res.status(isReady ? 200 : 503).json({
      ready: isReady,
      upstreams: statuses,
    });
  });

  const httpServer = await new Promise<NodeHttpServer>((resolve) => {
    const server = app.listen(options.port, () => resolve(server));
  });

  const boundAddress = httpServer.address();
  const boundPort = typeof boundAddress === 'object' && boundAddress ? boundAddress.port : options.port;

  options.logger?.info('Health server started', {
    port: boundPort,
  });

  return {
    port: boundPort,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });

      options.logger?.info('Health server closed');
    },
  };
};
