import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolResultSchema, type CallToolResult, type Tool } from '@modelcontextprotocol/sdk/types.js';

import { splitAndAppendContextArg } from '../config/index.js';
import type { Logger } from '../logging/logger.js';

type UpstreamHealth = 'healthy' | 'unhealthy';

type UpstreamConnection = {
  contextName: string;
  health: UpstreamHealth;
  client: Client;
  transport: StdioClientTransport;
  tools: Tool[];
  lastError: string | null;
  pid: number | null;
};

export type UpstreamStatus = {
  contextName: string;
  health: UpstreamHealth;
  pid: number | null;
  lastError: string | null;
};

type UpstreamManagerOptions = {
  command: string;
  contexts: string[];
  toolCallTimeoutMs?: number;
  logger?: Logger;
};

const stringifyStable = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stringifyStable(entry)).join(',')}]`;
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    const normalized = entries.map(([key, entry]) => `${JSON.stringify(key)}:${stringifyStable(entry)}`).join(',');

    return `{${normalized}}`;
  }

  return JSON.stringify(value);
};

const normalizeTools = (tools: Tool[]): string => {
  const sorted = [...tools].sort((left, right) => left.name.localeCompare(right.name));
  return stringifyStable(sorted);
};

export class UpstreamManager {
  private readonly command: string;
  private readonly contexts: string[];
  private readonly toolCallTimeoutMs: number;
  private readonly logger?: Logger;
  private readonly connections = new Map<string, UpstreamConnection>();
  private compatibleTools: Tool[] = [];

  public constructor(options: UpstreamManagerOptions) {
    this.command = options.command;
    this.contexts = options.contexts;
    this.toolCallTimeoutMs = options.toolCallTimeoutMs ?? 30_000;
    this.logger = options.logger;
  }

  public async start(): Promise<void> {
    const startupResults = await Promise.all(this.contexts.map((contextName) => this.startContext(contextName)));

    startupResults.forEach((connection) => {
      this.connections.set(connection.contextName, connection);
    });

    this.validateToolCompatibility();
    this.logger?.info('Upstream contexts initialized', {
      contexts: this.contexts,
    });
  }

  public async stop(): Promise<void> {
    const allConnections = [...this.connections.values()];
    await Promise.all(allConnections.map(async (connection) => connection.transport.close()));
    this.connections.clear();
    this.compatibleTools = [];
    this.logger?.info('Upstream manager stopped');
  }

  public getContexts(): string[] {
    return [...this.contexts];
  }

  public getTools(): Tool[] {
    return [...this.compatibleTools];
  }

  public getStatus(): UpstreamStatus[] {
    return [...this.connections.values()].map((connection) => ({
      contextName: connection.contextName,
      health: connection.health,
      pid: connection.pid,
      lastError: connection.lastError,
    }));
  }

  public async callTool(
    contextName: string,
    toolName: string,
    args: Record<string, unknown> | undefined,
  ): Promise<CallToolResult> {
    const connection = this.connections.get(contextName);
    if (!connection) {
      throw new Error(`Unknown context: ${contextName}`);
    }

    if (connection.health !== 'healthy') {
      throw new Error(`Context '${contextName}' is unhealthy: ${connection.lastError ?? 'upstream is not available'}`);
    }

    const callPromise = connection.client.request(
      {
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: args,
        },
      },
      CallToolResultSchema,
    );

    return this.withTimeout(
      callPromise,
      this.toolCallTimeoutMs,
      `Tool '${toolName}' timed out for context '${contextName}'`,
    );
  }

  private async startContext(contextName: string): Promise<UpstreamConnection> {
    const spawnCommand = splitAndAppendContextArg(this.command, contextName);
    const transport = new StdioClientTransport({
      command: spawnCommand.executable,
      args: spawnCommand.args,
      stderr: 'pipe',
    });

    const client = new Client({
      name: 'context-proxy-mcp',
      version: '0.1.0',
    });

    const connection: UpstreamConnection = {
      contextName,
      health: 'healthy',
      client,
      transport,
      tools: [],
      lastError: null,
      pid: null,
    };

    transport.onclose = () => {
      connection.health = 'unhealthy';
      connection.lastError = 'Upstream process closed unexpectedly';
      this.logger?.warn('Upstream process closed', {
        contextName,
      });
    };

    transport.onerror = (error) => {
      connection.health = 'unhealthy';
      connection.lastError = error.message;
      this.logger?.error('Upstream transport error', {
        contextName,
        error: error.message,
      });
    };

    try {
      await client.connect(transport);
      connection.pid = transport.pid;
      connection.tools = (await client.listTools()).tools;
      this.logger?.info('Upstream context connected', {
        contextName,
        pid: connection.pid,
      });
      return connection;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      connection.health = 'unhealthy';
      connection.lastError = message;
      throw new Error(`Failed to initialize upstream context '${contextName}': ${message}`);
    }
  }

  private validateToolCompatibility(): void {
    const connections = [...this.connections.values()];

    if (connections.length === 0) {
      this.compatibleTools = [];
      return;
    }

    const first = connections[0];
    if (!first) {
      this.compatibleTools = [];
      return;
    }

    const rest = connections.slice(1);
    const baseline = normalizeTools(first.tools);

    rest.forEach((connection) => {
      const current = normalizeTools(connection.tools);
      if (current !== baseline) {
        throw new Error(`Underlying tool mismatch detected for context '${connection.contextName}'`);
      }
    });

    this.compatibleTools = first.tools;
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
    let timeoutHandle: NodeJS.Timeout | null = null;

    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(timeoutMessage));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }
}
