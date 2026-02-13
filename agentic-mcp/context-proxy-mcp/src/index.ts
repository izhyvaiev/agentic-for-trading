import { fileURLToPath } from 'node:url';

import { parseConfig } from './config/index.js';
import { startHealthServer } from './health/health-server.js';
import { startStreamableHttpServer } from './http/streamable-http-server.js';
import { Logger } from './logging/logger.js';
import { ToolRouter } from './proxy/tool-router.js';
import { SessionManager } from './session/session-manager.js';
import { UpstreamManager } from './upstream/upstream-manager.js';

export const healthcheck = (): string => 'ok';

export const run = async (): Promise<void> => {
  const config = parseConfig(process.argv);
  const logger = new Logger(config.logLevel);
  console.error(process.argv, config);

  const upstreamManager = new UpstreamManager({
    command: config.command,
    contexts: config.contexts,
    toolCallTimeoutMs: config.toolCallTimeoutMs,
    logger,
  });

  await upstreamManager.start();

  const defaultContext = config.contexts.length === 1 ? config.contexts[0] : null;
  const sessionManager = new SessionManager(defaultContext);
  const toolRouter = new ToolRouter(upstreamManager, sessionManager, logger);
  const server = await startStreamableHttpServer({
    port: config.port,
    toolRouter,
    sessionManager,
    logger,
  });

  const healthServer =
    config.healthPort !== undefined
      ? await startHealthServer({
          port: config.healthPort,
          upstreamManager,
          logger,
        })
      : null;

  logger.info('Context proxy started', {
    port: server.port,
    healthPort: healthServer?.port,
    contexts: config.contexts,
  });

  const shutdown = async (): Promise<void> => {
    if (healthServer) {
      await healthServer.close();
    }

    await server.close();
    await upstreamManager.stop();
  };

  process.on('SIGINT', () => {
    void shutdown().finally(() => process.exit(0));
  });

  process.on('SIGTERM', () => {
    void shutdown().finally(() => process.exit(0));
  });
};

const entryFilePath = process.argv[1];
if (entryFilePath && fileURLToPath(import.meta.url) === entryFilePath) {
  void run();
}
