# Usage steps

```bash
npm install
npm run build
npm install -g pm2
pm2 start ecosystem.config.cjs
```


# context-proxy-mcp

`context-proxy-mcp` is a Streamable HTTP MCP proxy that starts one stdio MCP process per context and routes tool calls to the context selected for each MCP session.

When multiple contexts are configured, it also adds three proxy-local tools:

- `list_contexts`
- `set_context`
- `show_current_context`

## Requirements

- Node.js `>=20.18.2`

## Install

```bash
npm install
```

## Build and test

```bash
# build TypeScript
npm run build

# run tests once
npm run test

# optional quality checks
npm run lint
npm run format
```

## Run

### Development mode

```bash
npm run dev -- --command "./agentic-mcp/scripts/run-postgres-mcp.sh --user=johnny" --contexts users,authorization
```

### Build + run compiled server

```bash
npm run build
npm run start -- --command "./agentic-mcp/scripts/run-postgres-mcp.sh --user=johnny" --contexts users,authorization,pax --port 8787
```

### Run with `--config` JSON file

Create `config.json`:

```json
{
  "command": "./agentic-mcp/scripts/run-postgres-mcp.sh --user=johnny",
  "contexts": ["users", "authorization", "pax"],
  "port": 8787,
  "healthPort": 8788,
  "logLevel": "info",
  "toolCallTimeoutMs": 30000
}
```

Run:

```bash
npm run start -- --config ./config.json
```

### Notes on command and contexts

- `--command` is required and is treated as the base command.
- `--contexts` is required and supports comma-separated values (or repeated values).
- `--config` is optional and loads settings from a JSON file.
- CLI flags override values loaded from `--config`.
- JSON config accepts both camelCase and kebab-case for these keys: `healthPort` / `health-port`, `logLevel` / `log-level`, `toolCallTimeoutMs` / `tool-call-timeout-ms`.
- The proxy appends each context as the final CLI arg when spawning upstream MCPs.

Example:

- `--command "./run-upstream.sh --flag value" --contexts users,authorization`
- starts:
  - `./run-upstream.sh --flag value users`
  - `./run-upstream.sh --flag value authorization`

## Proxy-local tools

If two or more contexts are configured, these tools are available in `tools/list`:

- `list_contexts`
  - input: `{}`
  - output: `{ "contexts": ["users", "authorization", ...] }`
- `set_context`
  - input: `{ "name": "users" }`
  - output: `{ "currentContext": "users" }`
  - returns error if `name` is missing/empty or unknown.
- `show_current_context`
  - input: `{}`
  - output: `{ "currentContext": "users" }` or `{ "currentContext": null }`

When multiple contexts are configured, any non-local tool call requires a selected context first. If not set, the proxy returns:

- `No context selected for this session. Call set_context first.`

If exactly one context is configured, that context is auto-selected for every new session and the three proxy-local tools are not exposed.

## Health behavior

- MCP transport is exposed at `/mcp` (POST/GET/DELETE) on `--port`.
- Optional dedicated health server can be started with `--health-port`.
- Health server endpoints:
  - `GET /healthz` -> `{ "status": "ok" }`
  - `GET /readyz` -> `{ "ready": boolean, "upstreams": [...] }`
- Readiness is `true` only when all upstream context processes are healthy.
- If an upstream process closes or errors, that context becomes `unhealthy` and routed tool calls for it return a clear error.
