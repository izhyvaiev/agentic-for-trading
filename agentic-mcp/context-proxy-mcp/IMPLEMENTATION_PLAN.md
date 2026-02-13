# Context Proxy MCP - Implementation Plan

## Rephrased task (for clarity)

Build a Node.js/TypeScript MCP proxy server that:

- Starts multiple underlying **stdio** MCP servers (one per logical context, eg `users`, `authorization`, `pax`) using a shared base command plus the context name appended as the last CLI argument.
- Exposes a single **MCP Streamable HTTP** endpoint to agent clients.
- Proxies the _same_ tool surface from any underlying MCP, depending on the selected context.
- Adds three proxy-local tools when 2+ contexts are configured:
  - `list_contexts`
  - `set_context`
  - `show_current_context`
- Maintains context **per MCP session**:
  - with 2+ contexts, context defaults to empty and proxied calls fail until `set_context` is used.
  - with exactly 1 context, that context is auto-selected and proxy-local context tools are not exposed.

---

## Non-goals / explicit constraints

- Underlying MCP transport support: **stdio only** (no SSE/HTTP as upstream).
- Exposed transport support: **Streamable HTTP only** (no stdio, no SSE).
- Underlying MCPs are assumed to have an identical tool list and compatible schemas.

---

## Inputs & configuration

### CLI flags

- `--command` (required): base command to spawn, eg `./mcps/start-postgres.sh --user=johnny`
- `--contexts` (required): comma-separated list, eg `users,authorization,pax`
- `--config` (optional): path to JSON config
- `--port` (optional): HTTP port
- `--health-port` (optional): separate health endpoint port
- `--log-level` (optional): `debug|info|warn|error`
- `--tool-call-timeout-ms` (optional): upstream tool call timeout in ms

### JSON config shape

```json
{
  "command": "./mcps/start-postgres.sh --user=johnny",
  "contexts": ["users", "authorization", "pax"],
  "port": 8787,
  "healthPort": 8788,
  "logLevel": "info",
  "toolCallTimeoutMs": 30000
}
```

---

## Architecture

- **HTTP MCP Server**: implements MCP Streamable HTTP and exposes tools.
- **Session Manager**: stores per-session state (`contextName`, timestamps).
- **Upstream Manager**: spawns and monitors underlying MCP subprocesses and keeps a client connection to each.
- **Tool Router**: merges tool lists, handles `set_context` / `list_contexts` / `show_current_context`, forwards other tool calls to the selected upstream client.

---

## Staged implementation overview

1. Scaffold TS project and baseline DX.
2. Implement configuration parsing and validation.
3. Implement upstream stdio MCP process manager.
4. Implement Streamable HTTP MCP server + per-session context.
5. Implement tool routing + compatibility validation.
6. Add hardening, health endpoints, logging, and docs.

---

## Testing strategy

### Unit tests

- Config parsing and validation.
- Session manager behavior.
- Tool router logic.

### Integration tests

- Mock stdio upstream MCP with tools:
  - `echo`
  - `get_context_name`
- Verify initialize/list/set/show flow over Streamable HTTP.
- Verify proxied tool call without context returns error.
- Verify routing switches after `set_context`.
- Verify health endpoints (`/healthz`, `/readyz`).
