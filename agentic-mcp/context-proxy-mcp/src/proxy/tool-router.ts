import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';

import type { Logger } from '../logging/logger.js';
import type { SessionManager } from '../session/session-manager.js';
import type { UpstreamManager } from '../upstream/upstream-manager.js';

const LOCAL_TOOL_NAMES = {
  listContexts: 'list_contexts',
  setContext: 'set_context',
  showCurrentContext: 'show_current_context',
} as const;

const createJsonToolResult = (value: Record<string, unknown>, isError = false): CallToolResult => {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(value),
      },
    ],
    structuredContent: value,
    isError,
  };
};

export class ToolRouter {
  private readonly upstreamManager: UpstreamManager;
  private readonly sessionManager: SessionManager;
  private readonly localTools: Tool[];
  private readonly logger?: Logger;
  private readonly supportsContextSelection: boolean;

  public constructor(upstreamManager: UpstreamManager, sessionManager: SessionManager, logger?: Logger) {
    this.upstreamManager = upstreamManager;
    this.sessionManager = sessionManager;
    this.logger = logger;
    this.supportsContextSelection = this.upstreamManager.getContexts().length > 1;
    this.localTools = this.supportsContextSelection
      ? [
          {
            name: LOCAL_TOOL_NAMES.listContexts,
            description: 'Lists available context names',
            inputSchema: {
              type: 'object',
              properties: {},
              additionalProperties: false,
            },
          },
          {
            name: LOCAL_TOOL_NAMES.setContext,
            description: 'Sets the active context for current MCP session',
            inputSchema: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                },
              },
              required: ['name'],
              additionalProperties: false,
            },
          },
          {
            name: LOCAL_TOOL_NAMES.showCurrentContext,
            description: 'Shows currently selected context for current MCP session',
            inputSchema: {
              type: 'object',
              properties: {},
              additionalProperties: false,
            },
          },
        ]
      : [];
  }

  public listTools(): Tool[] {
    const upstreamTools = this.upstreamManager.getTools();
    this.validateNoNameCollision(upstreamTools);

    return [...upstreamTools, ...this.localTools];
  }

  public async callTool(
    sessionId: string,
    toolName: string,
    args: Record<string, unknown> | undefined,
  ): Promise<CallToolResult> {
    this.sessionManager.ensureSession(sessionId);

    if (this.supportsContextSelection && toolName === LOCAL_TOOL_NAMES.listContexts) {
      return createJsonToolResult({ contexts: this.upstreamManager.getContexts() });
    }

    if (this.supportsContextSelection && toolName === LOCAL_TOOL_NAMES.showCurrentContext) {
      return createJsonToolResult({ currentContext: this.sessionManager.getCurrentContext(sessionId) });
    }

    if (this.supportsContextSelection && toolName === LOCAL_TOOL_NAMES.setContext) {
      const contextName = args?.name;
      if (typeof contextName !== 'string' || contextName.length === 0) {
        return createJsonToolResult({ error: "'name' must be a non-empty string" }, true);
      }

      if (!this.upstreamManager.getContexts().includes(contextName)) {
        return createJsonToolResult({ error: `Unknown context: ${contextName}` }, true);
      }

      this.sessionManager.setCurrentContext(sessionId, contextName);
      this.logger?.info('Session context changed', {
        sessionId,
        contextName,
      });
      return createJsonToolResult({ currentContext: contextName });
    }

    const currentContext = this.sessionManager.getCurrentContext(sessionId);
    if (!currentContext) {
      return createJsonToolResult(
        {
          error: 'No context selected for this session. Call set_context first.',
        },
        true,
      );
    }

    try {
      this.logger?.debug('Forwarding tool call to upstream context', {
        sessionId,
        toolName,
        contextName: currentContext,
      });
      return await this.upstreamManager.callTool(currentContext, toolName, args);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return createJsonToolResult({ error: message }, true);
    }
  }

  private validateNoNameCollision(upstreamTools: Tool[]): void {
    const localNames = new Set(this.localTools.map((tool) => tool.name));

    upstreamTools.forEach((tool) => {
      if (localNames.has(tool.name)) {
        throw new Error(`Underlying tool '${tool.name}' conflicts with local proxy tool name`);
      }
    });
  }
}

export { LOCAL_TOOL_NAMES };
