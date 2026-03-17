# Docker Sandbox Architecture for Agentic Development

**Date:** 2026-03-12
**Status:** Draft (Revised per review feedback 2026-03-12)

---

## 1. Executive Summary

This document defines the architecture for running Claude Code and OpenCode inside Docker Sandboxes while preserving the full agentic development setup: MCP servers, context-proxy routing, CodeGraphContext, semantic search, and all external integrations.

The core challenge is that Docker Sandboxes run in isolated microVMs with their own network namespace. `localhost` inside the sandbox refers to the sandbox itself, not the host machine. All MCP servers (context-proxy-mcp on port 8787, claude-context on 8767, elastic-mcp on 8085, etc.) run on the host and are unreachable via `localhost` from within the sandbox by default.

**Chosen approach:** Keep all MCP servers running on the host (unchanged). Use the sandbox's built-in HTTP proxy at `host.docker.internal:3128` with `--allow-host localhost:<port>` network policies to allow the sandbox agent to reach host MCP endpoints. Build custom Docker templates that include the required tooling (uv, uvx, Node.js, npm, Python, AWS CLI). Generate sandbox-specific MCP config files that rewrite `localhost` URLs to `host.docker.internal`. Extend cynomish with sandbox lifecycle commands.

**Why this approach:**
- Zero changes to existing host-side MCP infrastructure
- MCP servers remain managed by pm2/Docker Compose as they are today
- The sandbox proxy already supports allowing localhost access with port-level granularity
- Custom templates ensure repeatable, fast sandbox creation
- Config file transformation is a simple URL rewrite handled by cynomish

---

## 2. Architecture Overview

```
+------------------------------------------------------------------+
|                         HOST MACHINE                              |
|                                                                   |
|  +------------------+  +------------------+  +-----------------+  |
|  | pm2 ecosystem    |  | Docker Containers|  | External APIs   |  |
|  |                  |  |                  |  |                 |  |
|  | context-proxy    |  | Neo4j :7474/7687 |  | ref.tools       |  |
|  |  :8787 (postgres)|  | Milvus :19530    |  | exa.ai          |  |
|  |  :8747 (atlassn) |  | elastic-mcp:8085 |  | github MCP      |  |
|  |  :8767 (claude-c)|  |                  |  |                 |  |
|  |  :8757 (kibana)  |  +------------------+  +-----------------+  |
|  |  :8797 (figma)   |                                |            |
|  |  :8777 (codegrph)|                                |            |
|  +--------|---------+                                |            |
|           |                                          |            |
|  +--------|------------------------------------------|--------+   |
|  |  HTTP/HTTPS Proxy  (host.docker.internal:3128)    |        |   |
|  |  - Credential injection for LLM API keys          |        |   |
|  |  - Network policy enforcement                     |        |   |
|  |  - localhost access gated by --allow-host rules    |        |   |
|  +--------|------------------------------------------|--------+   |
|           |                                          |            |
+-----------|------------------------------------------|------------+
            |                                          |
  +---------v------------------------------------------v---------+
  |              DOCKER SANDBOX (microVM)                         |
  |                                                               |
  |  Workspace: ${WORKSPACE_ROOT} (synced)                        |
  |  Volume mounts: ~/.ssh:ro, ~/.gitconfig:ro, ~/.aws:ro         |
  |                                                               |
  |  +---------------------------+  +---------------------------+ |
  |  | Claude Code               |  | OpenCode (@cynomi/oc)     | |
  |  | --dangerously-skip-perms  |  | custom npm binary         | |
  |  +---------------------------+  +---------------------------+ |
  |                                                               |
  |  MCP Config (sandbox version - GENERATED, never hand-edited): |
  |    localhost:XXXX -> host.docker.internal:XXXX                |
  |                                                               |
  |  Installed tools:                                             |
  |    uv, uvx, Python 3, Node.js, npm, AWS CLI v2               |
  |                                                               |
  |  CodeGraphContext: accessed via HTTP proxy on host             |
  |    (http://host.docker.internal:8777/mcp)                     |
  |                                                               |
  |  .env loaded via source (bind from host)                      |
  |  ~/.aws/ credentials available for npm registry               |
  +---------------------------------------------------------------+
```

<!-- [Review: M1] Permission hook removed from sandbox diagram.
     Inside Docker sandbox, Claude Code runs with --dangerously-skip-permissions,
     so the permission hook is NOT needed. Sandbox isolation replaces permission checking. -->

<!-- [Review: m1] Hardcoded home directory replaced with ${WORKSPACE_ROOT} variable in diagram. -->

---

## 3. Network Architecture

### 3.1 The Problem

Docker Sandboxes run in isolated microVMs. From the sandbox:
- `localhost` / `127.0.0.1` refers to the sandbox VM itself
- Host services are unreachable by default
- `host.docker.internal` resolves to the host, but only through the proxy at port 3128
- Default BlockCIDR rules block `127.0.0.0/8` (loopback) and all RFC 1918 ranges

### 3.2 The Solution: Proxy Allow-Host Rules

The sandbox includes an HTTP/HTTPS filtering proxy at `host.docker.internal:3128`. By configuring network policies, we can allow the sandbox to reach specific host ports through this proxy.

<!-- [Review: C1] The --allow-host flag configures the sandbox's HTTP proxy to permit
     outbound requests to the specified host:port combinations. The proxy intercepts
     all HTTP traffic; direct TCP connections to the host are NOT established.
     For non-HTTP protocols, see Section 3.4. -->

**Required allow-host rules (per sandbox):**

```bash
docker sandbox network proxy <sandbox-name> \
  --allow-host localhost:8787 \
  --allow-host localhost:8788 \
  --allow-host localhost:8747 \
  --allow-host localhost:8748 \
  --allow-host localhost:8767 \
  --allow-host localhost:8757 \
  --allow-host localhost:8797 \
  --allow-host localhost:8085 \
  --allow-host localhost:8777 \
  --allow-host localhost:8778 \
  --allow-host localhost:7474 \
  --allow-host localhost:7687 \
  --allow-host localhost:19530
```

<!-- [Review: m2] Added CodeGraphContext ports 8777/8778 to the allow-host list. -->

Port mapping:

| Port  | Service                        | Protocol |
|-------|--------------------------------|----------|
| 8787  | context-proxy-mcp (postgres)   | HTTP     |
| 8788  | context-proxy-mcp health       | HTTP     |
| 8747  | context-proxy-mcp (atlassian)  | HTTP     |
| 8748  | context-proxy-mcp atl. health  | HTTP     |
| 8767  | claude-context (semantic)      | HTTP     |
| 8757  | context-proxy-mcp (kibana)     | HTTP     |
| 8777  | context-proxy-mcp (codegraph)  | HTTP     |
| 8778  | context-proxy-mcp codegr.health| HTTP     |
| 8797  | context-proxy-mcp (figma)      | HTTP     |
| 8085  | elastic-mcp                    | HTTP     |
| 7474  | Neo4j Browser                  | HTTP     |
| 7687  | Neo4j Bolt (CodeGraphContext)  | TCP      |
| 19530 | Milvus (vector DB)             | TCP      |

### 3.3 MCP URL Rewriting

Since the sandbox proxy rewrites `host.docker.internal` requests to `localhost` on the host side, MCP config files inside the sandbox must use `host.docker.internal` instead of `localhost`.

**Original (host) `.mcp.json`:**
```json
{
  "postgres": {
    "type": "http",
    "url": "http://localhost:8787/mcp"
  }
}
```

**Sandbox `.mcp.json`:**
```json
{
  "postgres": {
    "type": "http",
    "url": "http://host.docker.internal:8787/mcp"
  }
}
```

This transformation applies to all local MCP URLs. External URLs (ref.tools, exa.ai, github) remain unchanged.

### 3.4 Non-HTTP Services (Neo4j Bolt, Milvus TCP)

The sandbox proxy operates at the HTTP/HTTPS layer. Neo4j Bolt (port 7687) and Milvus (port 19530) use raw TCP protocols.

**Challenge:** The HTTP proxy cannot forward raw TCP connections.

**Mitigation strategies (in priority order):**

1. **Run CodeGraphContext as a remote HTTP MCP on the host.** Instead of spawning `uvx codegraphcontext mcp start` inside the sandbox (which needs direct TCP to Neo4j), run it as another pm2 process on the host behind context-proxy-mcp. The sandbox only needs HTTP access to the proxy.

2. **Use `docker sandbox exec` with socat.** Install socat in the sandbox template and create TCP tunnels:
   ```bash
   socat TCP-LISTEN:7687,fork,reuseaddr \
     TCP:host.docker.internal:7687 &
   ```
   This requires the proxy to allow TCP passthrough on those ports, which may not be supported.

3. **Run CodeGraphContext databases inside the sandbox.** Mount Neo4j and Milvus data volumes into the sandbox. This is complex and defeats the purpose of shared state.

**Recommended approach:** Option 1 - Promote CodeGraphContext to a host-side HTTP MCP server managed by context-proxy-mcp. This eliminates the need for raw TCP from the sandbox entirely. The CodeGraphContext MCP already supports stdio transport; wrapping it through context-proxy-mcp (as is done for postgres, atlassian, etc.) makes it accessible over HTTP.

---

## 4. Custom Docker Templates

### 4.1 Claude Code Template

<!-- [Review: m1] All paths use ARG/ENV AGENT_HOME instead of hardcoded /Users/ivan_zhyvaiev. -->

**File:** `agentic-development/sandbox-templates/Dockerfile.claude`

```dockerfile
FROM docker/sandbox-templates:claude-code

ARG AGENT_HOME=/home/agent

USER root

RUN apt-get update && apt-get install -y \
    socat \
    jq \
    && rm -rf /var/lib/apt/lists/*

RUN curl -LsSf https://astral.sh/uv/install.sh | sh
ENV PATH="/root/.local/bin:$PATH"

RUN curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip" \
    && unzip awscliv2.zip \
    && ./aws/install \
    && rm -rf aws awscliv2.zip

RUN mkdir -p /etc/sandbox-mcp

USER agent

ENV PATH="/root/.local/bin:${AGENT_HOME}/.local/bin:$PATH"
```

<!-- [Review: M1] Removed `npm install -g @cynomi/claude-code-fast-permission-hook || true`.
     Inside Docker sandbox, Claude Code runs with --dangerously-skip-permissions.
     The sandbox microVM provides the isolation boundary, replacing the need for
     a permission hook. This is an intentional security tradeoff: the microVM
     prevents the agent from affecting the host, so fine-grained permission
     checking within the sandbox is redundant. -->

**Build:**
```bash
docker build -t cynomi/sandbox-claude:latest \
  --build-arg AGENT_HOME=/home/agent \
  -f sandbox-templates/Dockerfile.claude .
```

**Run:**
```bash
docker sandbox run -t cynomi/sandbox-claude:latest claude ${WORKSPACE_ROOT}
```

<!-- [Review: m5] TODO: Validate the exact `docker sandbox run` pass-through syntax
     for agent flags (e.g., --dangerously-skip-permissions, --print, --no-input).
     The `--` separator and flag ordering need testing against the actual Docker
     sandbox CLI. -->

### 4.2 OpenCode Template

**File:** `agentic-development/sandbox-templates/Dockerfile.opencode`

```dockerfile
FROM docker/sandbox-templates:opencode

ARG AGENT_HOME=/home/agent

USER root

RUN apt-get update && apt-get install -y \
    socat \
    jq \
    && rm -rf /var/lib/apt/lists/*

RUN curl -LsSf https://astral.sh/uv/install.sh | sh
ENV PATH="/root/.local/bin:$PATH"

RUN curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip" \
    && unzip awscliv2.zip \
    && ./aws/install \
    && rm -rf aws awscliv2.zip

RUN mkdir -p /etc/sandbox-mcp

USER agent

ENV PATH="/root/.local/bin:${AGENT_HOME}/.local/bin:$PATH"
```

**Important note on custom OpenCode binary:** The default `docker/sandbox-templates:opencode` ships with the upstream opencode binary. Our setup uses `@cynomi/opencode` from the internal npm registry. There are two approaches:

**Option A - Replace at build time (preferred if registry auth can be baked in):**
```dockerfile
RUN npm install -g @cynomi/opencode
```

**Option B - Replace at sandbox startup via init script:**
Create an init script that runs on sandbox start, authenticates to AWS SSO, and installs the custom opencode. This is more flexible but slower on first boot.

**Recommendation:** Option B, because AWS SSO tokens are short-lived and should not be baked into images.

### 4.3 Building and Distributing Templates

Templates can be:
1. Built locally: `docker build -t cynomi/sandbox-claude:latest .`
2. Pushed to a private registry for team sharing
3. Built automatically by cynomish as part of `cynomish setup-mcp`

---

## 5. MCP Configuration Strategy

### 5.1 Config File Transformation

Cynomish already generates and symlinks config files via `sync-agentic`. For sandbox mode, it must generate a second set of configs with rewritten URLs.

<!-- [Review: C3] Sandbox configs are ALWAYS generated programmatically from source
     configs by the generateSandboxConfigs() function. They must never be hand-edited.
     The function copies ALL alwaysAllow/permission entries verbatim from the source. -->

**Transformation rules:**

| Original Pattern | Sandbox Pattern |
|---|---|
| `http://localhost:XXXX/mcp` | `http://host.docker.internal:XXXX/mcp` |
| `https://api.ref.tools/mcp` | (unchanged - external) |
| `https://mcp.exa.ai/mcp?...` | (unchanged - external) |
| `https://api.githubcopilot.com/mcp/` | (unchanged - external) |
| `uvx codegraphcontext mcp start` (command) | `http://host.docker.internal:8777/mcp` (HTTP, promoted to host) |

**Generated files:**

| File | Location (host) | Purpose |
|---|---|---|
| `.mcp.sandbox.json` | `config/flat/.mcp.sandbox.json` | Claude Code MCP config for sandbox |
| `opencode.sandbox.json` | `config/flat/opencode.sandbox.json` | OpenCode MCP config for sandbox |

### 5.2 Sandbox Config Generation

<!-- [Review: C3] Replaced hand-written partial example with a note about programmatic generation.
     The previous example had truncated alwaysAllow lists that did not match the source configs. -->

Sandbox MCP configs are **always generated programmatically** from the source config files (`config/flat/.mcp.json` and `config/flat/opencode.json`) by the `generateSandboxConfigs()` function described in Section 8.2.

The generation process:
1. Reads the source config files verbatim
2. Rewrites `http://localhost:` URLs to `http://host.docker.internal:`
3. Converts command-based MCPs (CodeGraphContext) to HTTP type pointing at the host proxy
4. **Copies all `alwaysAllow` entries and `permission` entries verbatim** -- no truncation or filtering
5. Writes the result to `.mcp.sandbox.json` / `opencode.sandbox.json`

No hand-written sandbox config examples are provided here because they would inevitably drift from the source configs. Run `cynomish sandbox-config` to generate and inspect the current output.

### 5.3 `ckb` MCP Server

<!-- [Review: C2] Added ckb MCP server handling. -->

The `opencode.json` config includes a `ckb` MCP server with extensive permission rules (see `opencode.json` permission section: `ckb_*` entries). This server is present **only in OpenCode config**, not in Claude's `.mcp.json`.

**Current status: TBD / Investigation Required**

| Item | Detail |
|---|---|
| Server name | `ckb` |
| Present in | `opencode.json` only |
| Type | Unknown - not defined in opencode.json `mcp` section, only in `permission` section |
| Permissions | Extensive allow/deny rules for tools like `analyzeImpact`, `batchGet`, `explore`, `getArchitecture`, etc. |
| Port allocation | TBD (suggest 8807/8808 if HTTP promotion needed) |
| Sandbox handling | TBD - needs investigation to determine if ckb is a local command, remote service, or OpenCode built-in |

**Action items:**
- [ ] Investigate what `ckb` is and how it connects (local command? remote? built-in?)
- [ ] If it requires a host port, add to port allocation table and allow-host rules
- [ ] Add to `generateSandboxConfigs()` transformation logic once type is known
- [ ] If it is an OpenCode-specific feature, document that it is not applicable to Claude sandbox

### 5.4 CodeGraphContext Promotion to HTTP

Currently, CodeGraphContext runs as a local command (`uvx codegraphcontext mcp start`) spawned by each agent process. To make it accessible over HTTP from the sandbox, add it to the context-proxy-mcp ecosystem:

**New config file:** `agentic-mcp/context-proxy-mcp/configs/codegraph.json`
```json
{
  "command": "../scripts/run-codegraph-mcp.sh",
  "contexts": ["default"],
  "port": 8777,
  "healthPort": 8778,
  "logLevel": "info",
  "toolCallTimeoutMs": 60000
}
```

**New script:** `agentic-mcp/scripts/run-codegraph-mcp.sh`

<!-- [Review: M4] Script now sources both the project .env AND ~/.codegraphcontext/.env. -->

```bash
#!/usr/bin/env bash
set -e

set -a
source "$(dirname "$0")/../../.env"

CGC_ENV="$HOME/.codegraphcontext/.env"
if [ -f "$CGC_ENV" ]; then
  source "$CGC_ENV"
fi
set +a

exec uvx codegraphcontext mcp start
```

<!-- [Review: M4] ~/.codegraphcontext must be included in the context-proxy-mcp
     execution environment. Since context-proxy-mcp runs on the HOST (not in the sandbox),
     this directory is already available. The wrapper script above handles sourcing it.
     No additional volume mounts needed for the host-side process. -->

**Add to ecosystem.config.cjs:**
```javascript
{
  name: 'codegraph',
  script: 'npm',
  args: 'run start -- --config ./configs/codegraph.json',
}
```

This makes CodeGraphContext available at `http://localhost:8777/mcp` on the host and `http://host.docker.internal:8777/mcp` from the sandbox. No raw TCP needed.

<!-- [Review: M5] Validation: uvx availability in context-proxy-mcp execution context.
     The run-codegraph-mcp.sh wrapper calls `exec uvx ...`. For this to work:
     - Python 3.8+ and uv must be installed on the HOST
     - uvx must be on the PATH for the user running pm2
     - Verify with: `which uvx && uvx --version`
     Add a prerequisite check to cynomish setup-mcp that validates uvx availability. -->

### 5.5 `figma-mcp` Configuration Note

<!-- [Review: m6] figma-mcp is in pm2 ecosystem but NOT in mcp-setup.json. -->

The `figma-mcp` process is defined in `ecosystem.config.cjs` (pm2 managed) but is **not listed in `mcp-setup.json`** under `mcps` or `setupOrder`. This means `cynomish setup-mcp` does not handle figma-mcp setup/lifecycle.

**Recommendation:** Add `figma-mcp` to `mcp-setup.json` for consistency:
```json
"figma-mcp": {
  "description": "Figma MCP Server (context-proxy)",
  "directory": "agentic-mcp/context-proxy-mcp",
  "note": "Managed as part of context-proxy-mcp pm2 ecosystem"
}
```

Alternatively, document that figma-mcp is intentionally managed only through pm2 and not through `mcp-setup.json`.

---

## 6. Environment Variable Management

### 6.1 The .env File

The `.env` file in `agentic-development/` contains all secrets (API keys, database URIs, etc.). Currently, the zsh wrapper functions `source .env` before launching Claude/OpenCode.

### 6.2 Sandbox Strategy

**For Claude Code:** Docker Sandboxes automatically inject `ANTHROPIC_API_KEY` via the proxy credential system (set in host's shell config). Other env vars from `.env` must be loaded differently.

**For all other env vars:** The `.env` file is part of the workspace directory and gets synced into the sandbox at the same path. The sandbox can source it directly.

**Sandbox init script** (placed in the template or run via cynomish):

```bash
#!/usr/bin/env bash
# /etc/sandbox-mcp/init-env.sh

WORKSPACE_ROOT="${WORKSPACE_ROOT:-/Users/ivan_zhyvaiev/repos-v2}"
ENV_FILE="${WORKSPACE_ROOT}/agentic-development/.env"

if [ -f "$ENV_FILE" ]; then
  set -a
  source "$ENV_FILE"
  set +a
fi
```

<!-- [Review: m1] WORKSPACE_ROOT is now parameterized with a default fallback. -->

**For Claude Code sandbox:** Claude launches with `--dangerously-skip-permissions` by default. The env vars must be available in the shell environment before claude starts. This can be handled by:

1. Setting env vars via `docker sandbox exec -e` before launching the agent
2. Adding the source command to the agent user's `.bashrc` in the template:
   ```dockerfile
   USER agent
   ARG WORKSPACE_ROOT=/Users/ivan_zhyvaiev/repos-v2
   RUN echo "if [ -f ${WORKSPACE_ROOT}/agentic-development/.env ]; then set -a; source ${WORKSPACE_ROOT}/agentic-development/.env; set +a; fi" >> ~/.bashrc
   ```

**Security consideration:** The `.env` file is synced into the sandbox via workspace sync. This is acceptable because the sandbox is a local development environment, and the agent already has full read access to the workspace. The file is not committed to version control.

### 6.3 Env Var Interpolation Tokens

<!-- [Review: C4] Document how env var tokens are resolved differently by each agent. -->

Claude Code and OpenCode use **different syntax** for environment variable interpolation in MCP config files:

| Agent | Syntax | Example | Resolution |
|---|---|---|---|
| Claude Code | `${VAR_NAME}` | `${REF_API_KEY}` | Resolved by Claude from the shell environment at runtime |
| OpenCode | `{env:VAR_NAME}` | `{env:REF_API_KEY}` | Resolved by OpenCode's config loader from process env |

**Affected MCP servers (external, using env var tokens):**

| Server | Token (Claude) | Token (OpenCode) | Env Var |
|---|---|---|---|
| ref | `${REF_API_KEY}` in headers | `{env:REF_API_KEY}` in headers | `REF_API_KEY` |
| exa | `${EXA_API_KEY}` in URL | `{env:EXA_API_KEY}` in URL | `EXA_API_KEY` |
| github | `${GITHUB_MCP_PAT}` in headers | `{env:GITHUB_MCP_PAT}` in headers | `GITHUB_MCP_PAT` |

**Sandbox requirement:** For these tokens to resolve correctly inside the sandbox, the `.env` file **must be sourced before the agent process starts**. The init script in Section 6.2 handles this. The sandbox `.bashrc` approach (option 2) is preferred because it ensures env vars are present in every shell session, including the one that launches the agent.

**Important:** The `generateSandboxConfigs()` function must NOT attempt to resolve these tokens. It must copy them verbatim. Token resolution happens at agent runtime, not at config generation time.

### 6.4 CodeGraphContext .env

The `~/.codegraphcontext/.env` file contains Neo4j and Milvus connection details. For sandbox use, this file must be rewritten to use `host.docker.internal` instead of `localhost`/`127.0.0.1`.

If CodeGraphContext is promoted to a host-side HTTP MCP (Section 5.4), this file is only needed on the host and the sandbox does not need it at all.

---

## 7. Git and SSH Configuration

<!-- [Review: M2] New section for git/SSH configuration in sandbox. -->

### 7.1 Volume Mounts for Git Operations

The sandbox needs access to host git/SSH configuration for repository operations (clone, push, pull, commit signing). Add these read-only volume mounts:

| Mount | Purpose | Required |
|---|---|---|
| `~/.ssh:ro` | SSH keys for git operations (clone, push, pull) | Yes |
| `~/.gitconfig:ro` | Git user identity, aliases, settings | Yes |
| `~/.gnupg:ro` | GPG keys for commit signing | Optional |

**Updated sandbox run command:**
```bash
docker sandbox run -t cynomi/sandbox-claude:latest claude \
  ${WORKSPACE_ROOT} \
  ${HOME}/.aws:ro \
  ${HOME}/.ssh:ro \
  ${HOME}/.gitconfig:ro
```

### 7.2 Git Config Setup in Sandbox Init Script

Add to the sandbox init script (`/etc/sandbox-mcp/init-env.sh`):

```bash
if [ -d "$HOME/.ssh" ]; then
  chmod 700 "$HOME/.ssh"
  chmod 600 "$HOME/.ssh"/* 2>/dev/null || true
fi
```

### 7.3 SSH Agent Forwarding Limitation

SSH agent forwarding (`SSH_AUTH_SOCK`) is **unlikely to work** in the microVM sandbox environment. The Unix socket path from the host cannot be mapped into the microVM's network namespace.

**Workaround:** Mount the actual SSH key files as read-only (Section 7.1). This works for most git operations. If SSH agent forwarding is strictly required (e.g., for hardware security keys), this is a known limitation that would need Docker sandbox upstream support.

---

## 8. AWS SSO and Internal Registry

### 8.1 Problem

The `@cynomi/opencode` package lives in an internal npm registry that requires AWS SSO authentication. Inside the sandbox, npm must be able to pull from this registry.

<!-- [Review: M1] Removed reference to @cynomi/claude-code-fast-permission-hook.
     It is not needed in the sandbox (see Section 4.1 note). -->

### 8.2 Solution: Mount AWS Credentials

AWS SSO credentials are stored in `~/.aws/`. The sandbox workspace sync handles the project directory, but `~/.aws/` is outside the workspace.

**Approach:** Use `docker sandbox exec` to copy credentials, or include `~/.aws/` as an extra read-only workspace:

```bash
docker sandbox run -t cynomi/sandbox-claude:latest claude \
  ${WORKSPACE_ROOT} \
  ${HOME}/.aws:ro
```

This mounts `~/.aws/` at the same absolute path inside the sandbox, read-only.

**Alternative:** Use `docker sandbox exec` after creation to copy the credentials:
```bash
docker sandbox exec <sandbox-name> -- \
  mkdir -p /home/agent/.aws

docker cp ~/.aws/credentials <sandbox-name>:/home/agent/.aws/credentials
docker cp ~/.aws/config <sandbox-name>:/home/agent/.aws/config
```

**Note:** AWS SSO tokens expire. The user must run `aws sso login` on the host and remount/recopy as needed. This is an inherent limitation of SSO-based auth.

### 8.3 .npmrc Configuration

The sandbox template should include an `.npmrc` that points to the internal registry. This can be baked into the template or generated by cynomish:

```ini
@cynomi:registry=https://your-internal-registry.example.com/
//your-internal-registry.example.com/:_authToken=${CODEARTIFACT_AUTH_TOKEN}
```

The auth token is generated from AWS credentials at runtime:
```bash
export CODEARTIFACT_AUTH_TOKEN=$(aws codeartifact get-authorization-token \
  --domain your-domain \
  --query authorizationToken \
  --output text)
```

This command must run inside the sandbox after AWS credentials are mounted.

---

## 9. Workspace Sync and Context Files

<!-- [Review: M3] New section addressing cynomish sync-context and .ai-instructions. -->

### 9.1 Files Handled by Workspace Sync

The following files live **inside the workspace** and are automatically synced into the sandbox by Docker's workspace sync mechanism:

| File/Directory | Purpose |
|---|---|
| `.ai-instructions` | Per-project AI agent instructions |
| `CLAUDE.md` | Claude-specific project instructions |
| `.env` | Environment variables (in agentic-development/) |
| MCP config files | Generated sandbox configs placed in workspace |

These require no additional configuration.

### 9.2 `cynomish sync-context` Behavior

The `cynomish sync-context` command copies context files into the workspace. If it copies files **from outside the workspace** (e.g., from a global config directory or another repository), those source paths will not be available inside the sandbox.

**Mitigation:**
- Run `cynomish sync-context` on the **host** before starting the sandbox, so the destination files are already in the workspace
- If `sync-context` needs to run inside the sandbox, ensure all source paths are either within the workspace or added as additional volume mounts
- Document any external paths used by `sync-context` and add them to the sandbox mount list

---

## 10. Cynomish Integration

### 10.1 New Commands

#### `cynomish sandbox-build`

Builds custom Docker templates for Claude and OpenCode.

```
Usage: cynomish sandbox-build [--agent claude|opencode|all] [--push]

Builds Docker sandbox templates from agentic-development/sandbox-templates/
  --agent    Which template to build (default: all)
  --push     Push to registry after build
```

**Implementation:**
```javascript
async function sandboxBuild(agent, push) {
  const agenticDir = pathUtils.getRepoCwd(getAgenticRepo());
  const templateDir = path.join(agenticDir, 'sandbox-templates');

  const agents = agent === 'all' ? ['claude', 'opencode'] : [agent];

  for (const a of agents) {
    const dockerfile = path.join(templateDir, `Dockerfile.${a}`);
    const tag = `cynomi/sandbox-${a}:latest`;

    execSync(`docker build -t ${tag} -f ${dockerfile} ${templateDir}`, {
      stdio: 'inherit'
    });

    if (push) {
      execSync(`docker push ${tag}`, { stdio: 'inherit' });
    }
  }
}
```

#### `cynomish sandbox-start`

Creates/starts a sandbox with all required configuration.

```
Usage: cynomish sandbox-start [--agent claude|opencode] [--workspace PATH]

Creates a Docker sandbox with full MCP configuration.
  --agent      Agent to run (default: claude)
  --workspace  Workspace directory (default: CWD parent)
```

**Implementation steps:**
1. Verify host MCP services are running (`pm2 list`)
2. Generate sandbox MCP config files (URL rewriting)
3. Copy sandbox configs into workspace
4. Build template if not already built
5. Run `docker sandbox run` with correct template, workspaces, and volume mounts
6. Configure network policies (allow-host for all MCP ports)
7. Optionally install `@cynomi/opencode` if agent is opencode

```javascript
async function sandboxStart(agent, workspace) {
  const agenticDir = pathUtils.getRepoCwd(getAgenticRepo());
  const homeDir = os.homedir();

  verifyMcpRunning();

  generateSandboxConfigs(agenticDir);

  const sandboxName = `cynomi-${agent}-${path.basename(workspace)}`;

  const templateTag = `cynomi/sandbox-${agent}:latest`;
  ensureTemplateBuilt(agent, agenticDir);

  const mounts = [
    workspace,
    `${homeDir}/.aws:ro`,
    `${homeDir}/.ssh:ro`,
    `${homeDir}/.gitconfig:ro`,
  ].join(' ');

  execSync(
    `docker sandbox run --name ${sandboxName} -t ${templateTag} ${agent} ${mounts}`,
    { stdio: 'inherit' }
  );

  const ports = [8787, 8788, 8747, 8748, 8767, 8757, 8797, 8085, 8777, 8778];
  const allowFlags = ports.map(p => `--allow-host localhost:${p}`).join(' ');
  execSync(
    `docker sandbox network proxy ${sandboxName} ${allowFlags}`,
    { stdio: 'inherit' }
  );
}
```

#### `cynomish sandbox-stop`

Stops and optionally removes a sandbox.

```
Usage: cynomish sandbox-stop [--agent claude|opencode] [--rm]

  --rm  Remove the sandbox after stopping (default: false)
```

#### `cynomish sandbox-config`

Generates sandbox-specific config files without starting a sandbox.

```
Usage: cynomish sandbox-config [--output PATH]

Generates .mcp.sandbox.json and opencode.sandbox.json with
host.docker.internal URLs for use inside Docker Sandboxes.
```

### 10.2 Config Generation Logic

<!-- [Review: C3] generateSandboxConfigs() copies ALL alwaysAllow/permission entries verbatim. -->

```javascript
function generateSandboxConfigs(agenticDir) {
  const structureType = global.CYNOMISH_CONFIG.monorepo ? 'monorepo' : 'flat';
  const configDir = path.join(agenticDir, 'config', structureType);

  const mcpJson = fse.readJsonSync(path.join(configDir, '.mcp.json'));
  const opencodeJson = fse.readJsonSync(path.join(configDir, 'opencode.json'));

  const transformUrl = (url) => {
    return url.replace(/http:\/\/localhost:/g, 'http://host.docker.internal:');
  };

  const transformMcpConfig = (config, isClaude) => {
    const result = JSON.parse(JSON.stringify(config));
    const servers = isClaude ? result.mcpServers : result.mcp;

    for (const [name, server] of Object.entries(servers)) {
      if (server.url && server.url.startsWith('http://localhost:')) {
        server.url = transformUrl(server.url);
      }
      if (server.command === 'uvx' || (Array.isArray(server.command) && server.command[0] === 'uvx')) {
        if (isClaude) {
          delete server.command;
          delete server.args;
          server.type = 'http';
          server.url = 'http://host.docker.internal:8777/mcp';
        } else {
          server.type = 'remote';
          delete server.command;
          server.url = 'http://host.docker.internal:8777/mcp';
        }
      }
      // [C3] alwaysAllow arrays are preserved via deep clone above - no filtering
    }

    // [C3] For OpenCode: permission block is preserved via deep clone - no filtering
    return result;
  };

  const sandboxMcp = transformMcpConfig(mcpJson, true);
  fse.writeJsonSync(
    path.join(configDir, '.mcp.sandbox.json'),
    sandboxMcp,
    { spaces: 2 }
  );

  const sandboxOpencode = transformMcpConfig(opencodeJson, false);
  fse.writeJsonSync(
    path.join(configDir, 'opencode.sandbox.json'),
    sandboxOpencode,
    { spaces: 2 }
  );
}
```

### 10.3 Sync-Agentic Extension

The existing `sync-agentic` command should be extended to also generate sandbox configs:

```javascript
generateSandboxConfigs(agenticDir);
console.log('Generated sandbox config files'.brightGreen);
```

The sandbox configs are NOT symlinked into the workspace. Instead, `cynomish sandbox-start` copies them to the correct location inside the sandbox via `docker sandbox exec`.

---

## 11. CodeGraphContext Strategy

### 11.1 Current State

CodeGraphContext runs as a local stdio command (`uvx codegraphcontext mcp start`) spawned by each agent. It connects to:
- Neo4j at `localhost:7687` (Bolt protocol)
- Milvus at `127.0.0.1:19530` (gRPC)

The config lives in `~/.codegraphcontext/.env`.

### 11.2 Sandbox Strategy: Promote to HTTP MCP

**Rationale:** Raw TCP connections (Bolt, gRPC) cannot traverse the sandbox HTTP proxy. Rather than running Neo4j/Milvus inside the sandbox or setting up TCP tunnels, the cleanest approach is to run CodeGraphContext as a host-side HTTP MCP behind context-proxy-mcp.

**Steps:**
1. Create `configs/codegraph.json` for context-proxy-mcp (see Section 5.4)
2. Create `scripts/run-codegraph-mcp.sh` wrapper script (sources both `.env` and `~/.codegraphcontext/.env`)
3. Add `codegraph` entry to `ecosystem.config.cjs`
4. Update `mcp-setup.json` to include codegraph in setupOrder
5. In sandbox configs, reference CodeGraphContext as HTTP at `host.docker.internal:8777/mcp`

<!-- [Review: M4] The wrapper script must source ~/.codegraphcontext/.env for Neo4j/Milvus
     connection strings. This directory is already on the host where pm2 runs. -->

<!-- [Review: M5] Prerequisites for uvx on host:
     - Python 3.8+ installed
     - uv installed: curl -LsSf https://astral.sh/uv/install.sh | sh
     - uvx available on PATH (installed as part of uv)
     - Validate with: which uvx && uvx --version
     Add this check to cynomish setup-mcp prerequisites. -->

**Impact on host setup:** This adds one more pm2 process. The host-side `.mcp.json` and `opencode.json` can optionally keep the local command version (for direct agent use on the host) while sandbox configs use the HTTP version.

**Backward compatibility:** Host agents continue to work exactly as before. The HTTP version is an additional access path for sandboxed agents.

### 11.3 CGC Watcher Processes

The pm2 ecosystem includes CodeGraphContext watchers (auto-generated per repo by `init-cgc.sh`). These run on the host and are not affected by sandboxing. They index code into Neo4j which is accessed by the CGC MCP, whether spawned locally or via HTTP proxy.

---

## 12. Sandbox Lifecycle

<!-- [Review: M6] New section covering sandbox persistence and lifecycle. -->

### 12.1 First Boot vs. Subsequent Boots

| Stage | First Boot | Subsequent Boot |
|---|---|---|
| Template image | Must be built or pulled | Cached locally |
| Workspace sync | Full initial sync | Incremental delta sync |
| AWS credentials | Must be mounted/copied | Already present if sandbox not destroyed |
| npm packages | Installed fresh | Cached in sandbox filesystem |
| Agent binary | Installed via init script | Already installed |
| Network policies | Must be configured | Persisted in proxy-config.json |

### 12.2 When to Destroy vs. Reuse

**Reuse the sandbox when:**
- Switching between tasks in the same workspace
- Agent crashed and needs restart
- AWS credentials refreshed (remount/recopy)

**Destroy and recreate when:**
- MCP config files changed (new servers added, ports changed)
- Dockerfile template updated
- Sandbox is in a broken state
- Major version upgrade of agent binary

### 12.3 Caching Strategy

| Artifact | Cache Location | Persistence |
|---|---|---|
| npm global packages | Sandbox filesystem `/usr/lib/node_modules` | Persists across sandbox restarts, lost on destroy |
| uv/uvx cache | `~/.cache/uv` in sandbox | Persists across restarts |
| AWS SSO tokens | `~/.aws/sso/cache/` (mounted) | Managed by host, expires per SSO policy |
| Workspace files | Synced directory | Always fresh from host |

### 12.4 Updating Sandbox When Configs Change

When host MCP configs change (e.g., new MCP server added, port changed):

1. Regenerate sandbox configs: `cynomish sandbox-config`
2. Copy new configs into running sandbox: `docker sandbox exec <name> -- cp ...`
3. Restart the agent inside the sandbox

If network policy changes are needed (new ports), the sandbox must be stopped and the proxy reconfigured:
```bash
cynomish sandbox-stop --agent claude
cynomish sandbox-start --agent claude
```

---

## 13. Phase Plan

### Phase 0: Network Validation

<!-- [Review: C1] New phase - must come before all other phases. -->

- [ ] Create a bare sandbox from the default template (no customization)
- [ ] Test `curl http://host.docker.internal:<port>` from inside the sandbox for each MCP port
- [ ] Verify that `--allow-host localhost:<port>` actually permits the proxy to forward requests
- [ ] Test with a simple HTTP MCP endpoint (e.g., context-proxy-mcp postgres at :8787)
- [ ] Document whether `host.docker.internal` resolves correctly inside the microVM
- [ ] If `host.docker.internal` does NOT work:
  - [ ] Test `--mount-docker-socket` flag as alternative
  - [ ] Test running a single MCP server inside the sandbox as fallback
  - [ ] Evaluate running ALL MCPs inside the sandbox (fallback architecture)
- [ ] Clarify `--allow-host` behavior: does it configure the HTTP proxy only, or does it also allow direct TCP?
- [ ] Document results and update Section 3 if assumptions need correction

### Phase 1: Infrastructure Preparation

- [ ] Create `sandbox-templates/` directory in agentic-development
- [ ] Write `Dockerfile.claude` with uv, AWS CLI, socat, jq (no permission hook)
- [ ] Write `Dockerfile.opencode` with uv, AWS CLI, socat, jq
- [ ] Parameterize home directory paths with `ARG AGENT_HOME`
- [ ] Build and test both templates locally
- [ ] Verify templates work with `docker sandbox run -t <tag> claude .`
- [ ] Validate `docker sandbox run` pass-through syntax for agent flags

### Phase 2: CodeGraphContext HTTP Promotion

- [ ] Verify `uvx` is available on the host PATH (prerequisite for context-proxy-mcp to spawn CGC)
- [ ] Create `agentic-mcp/context-proxy-mcp/configs/codegraph.json`
- [ ] Create `agentic-mcp/scripts/run-codegraph-mcp.sh` (sourcing both `.env` and `~/.codegraphcontext/.env`)
- [ ] Add codegraph entry to `ecosystem.config.cjs`
- [ ] Update `mcp-setup.json` with codegraph in setupOrder and mcps
- [ ] Test: start pm2 ecosystem, verify `http://localhost:8777/mcp` responds
- [ ] Test: verify all CodeGraphContext tools work through the HTTP proxy

### Phase 3: Config File Generation

- [ ] Implement `generateSandboxConfigs()` function in cynomish
- [ ] Ensure ALL `alwaysAllow` and `permission` entries are copied verbatim (no truncation)
- [ ] Ensure env var tokens (`${VAR}` and `{env:VAR}`) are preserved, not resolved
- [ ] Handle CodeGraphContext command-to-HTTP transformation
- [ ] Handle `ckb` MCP server (once investigation from 5.3 is complete)
- [ ] Test: verify generated configs have correct `host.docker.internal` URLs
- [ ] Test: verify external API URLs remain unchanged
- [ ] Test: diff generated alwaysAllow against source to confirm no entries lost

### Phase 4: Cynomish Sandbox Commands

- [ ] Implement `cynomish sandbox-build` command
- [ ] Implement `cynomish sandbox-config` command
- [ ] Implement `cynomish sandbox-start` command with network policy setup and volume mounts (~/.ssh, ~/.gitconfig, ~/.aws)
- [ ] Implement `cynomish sandbox-stop` command
- [ ] Add `--sandbox` flag to `cynomish sync-agentic` to auto-generate sandbox configs
- [ ] Test: full lifecycle - build, start, verify MCP access, stop

### Phase 5: AWS SSO and Custom OpenCode

- [ ] Implement `~/.aws` mounting as read-only workspace in sandbox-start
- [ ] Create sandbox init script for AWS CodeArtifact token generation
- [ ] Create sandbox init script for `@cynomi/opencode` installation
- [ ] Test: verify npm registry access inside sandbox
- [ ] Test: verify custom opencode binary works in sandbox

### Phase 6: Environment and Git Setup

<!-- [Review: M1] Renamed from "Environment and Permission Hook" - hook is not needed in sandbox. -->

- [ ] Implement .env sourcing in sandbox template (agent .bashrc)
- [ ] Verify .env file is accessible via workspace sync
- [ ] Verify env var tokens resolve correctly for external MCPs (ref, exa, github)
- [ ] Configure git identity from mounted ~/.gitconfig
- [ ] Verify SSH key access for git operations
- [ ] Test: verify env vars are available to Claude/OpenCode processes
- [ ] Test: verify git push/pull works from inside sandbox

### Phase 7: End-to-End Testing and Documentation

- [ ] Test: Claude Code sandbox with all MCP servers
- [ ] Test: OpenCode sandbox with all MCP servers
- [ ] Test: CodeGraphContext queries from sandbox
- [ ] Test: Atlassian MCP (Jira/Confluence) from sandbox
- [ ] Test: postgres MCP context switching from sandbox
- [ ] Test: elasticsearch MCP queries from sandbox
- [ ] Test: external APIs (ref, exa, github) from sandbox
- [ ] Test: `ckb` MCP from OpenCode sandbox (if applicable)
- [ ] Test: sandbox destroy and recreate cycle
- [ ] Update README.md with sandbox setup instructions
- [ ] Document troubleshooting guide for common sandbox issues

---

## 14. Backward Compatibility Notes

### 14.1 `elaticsearch` Typo

<!-- [Review: m3] The name `elaticsearch` (missing 's') is intentional for backward compatibility. -->

The MCP server name `elaticsearch` (note: missing 's' in "elastic") appears in both `.mcp.json` and `opencode.json`. This is an **intentional preserved typo** for backward compatibility. All tool names, permission rules, and config references use `elaticsearch`. Renaming it would break existing permission configurations, CLAUDE.md references, and agent tool resolution. Do not "fix" this spelling.

### 14.2 IDE Integration

<!-- [Review: m4] IDE integration is out of scope for v1. -->

IDE integration (VS Code, JetBrains, etc.) with the Docker sandbox is **out of scope for v1**. The current architecture focuses on CLI-based agent execution (Claude Code, OpenCode) inside the sandbox.

Future considerations for IDE integration:
- VS Code Remote - Containers extension could attach to the sandbox
- Requires exposing additional ports (e.g., VS Code Server)
- Would need separate Dockerfile template with IDE server components
- This should be a separate design document if pursued

---

## 15. Risk Assessment

### High Risk

| Risk | Impact | Mitigation |
|------|--------|------------|
| HTTP proxy cannot forward MCP Streamable HTTP correctly | All local MCPs broken in sandbox | Test early in Phase 0. The proxy handles standard HTTP; MCP uses JSON-RPC over HTTP POST which should work. If SSE streaming is needed, verify proxy supports it. |
| `host.docker.internal` unreachable from microVM | Entire sandbox approach fails | Phase 0 validates this before any other work. Fallback: run MCPs inside sandbox. |
| Neo4j Bolt / Milvus gRPC blocked by proxy | CodeGraphContext non-functional | Phase 2 addresses this by promoting CGC to HTTP MCP. No raw TCP needed. |
| AWS SSO token expiration during long sandbox sessions | npm registry access fails, cannot install custom packages | Document re-auth procedure. Consider caching installed packages in sandbox volume. |

### Medium Risk

| Risk | Impact | Mitigation |
|------|--------|------------|
| Workspace file sync latency | Files modified on host may not appear immediately in sandbox | Docker Desktop workspace sync is near-instant but not instantaneous. For large repos, initial sync may take time. Test with repos-v2 size. |
| Custom OpenCode binary version mismatch | Features/bugs differ from expected | Pin version in sandbox init script. Include version check in `sandbox-start`. |
| Proxy credential injection conflicts with manual env vars | Double authentication or auth failures | Test that manually sourced .env vars do not conflict with proxy-injected ANTHROPIC_API_KEY. |
| MCP session state lost on sandbox restart | Context switches and active sessions reset | MCP sessions are already ephemeral (in-memory). This is existing behavior. |
| SSH agent forwarding not available | Cannot use hardware security keys for git | Mount SSH key files directly. Document limitation. |

### Low Risk

| Risk | Impact | Mitigation |
|------|--------|------------|
| Template image size too large | Slow first-start experience | Minimize apt packages. Use multi-stage builds if needed. Cache template locally. |
| Network policy changes not persisting | MCP access lost after sandbox restart | Policies persist in `~/.docker/sandboxes/vm/<name>/proxy-config.json`. Verify persistence across restarts. |
| `ckb` MCP requires unknown host resources | OpenCode sandbox missing features | Investigate in Phase 3, mark as TBD until resolved. |

---

## 16. Testing Strategy

### 16.1 Unit Tests

Test the config transformation logic in isolation:

```javascript
describe('generateSandboxConfigs', () => {
  it('should rewrite localhost URLs to host.docker.internal', () => {
    const input = { url: 'http://localhost:8787/mcp' };
    const output = transformUrl(input.url);
    expect(output).toBe('http://host.docker.internal:8787/mcp');
  });

  it('should not modify external URLs', () => {
    const input = { url: 'https://api.ref.tools/mcp' };
    const output = transformUrl(input.url);
    expect(output).toBe('https://api.ref.tools/mcp');
  });

  it('should convert CodeGraphContext command to HTTP', () => {
    const input = { command: 'uvx', args: ['codegraphcontext', 'mcp', 'start'] };
    // After transformation
    expect(output.url).toBe('http://host.docker.internal:8777/mcp');
    expect(output.command).toBeUndefined();
  });

  it('should preserve all alwaysAllow entries verbatim', () => {
    const input = fse.readJsonSync('config/flat/.mcp.json');
    const output = transformMcpConfig(input, true);
    for (const [name, server] of Object.entries(input.mcpServers)) {
      if (server.alwaysAllow) {
        expect(output.mcpServers[name].alwaysAllow).toEqual(server.alwaysAllow);
      }
    }
  });

  it('should preserve env var tokens without resolving them', () => {
    const input = { url: 'https://mcp.exa.ai/mcp?exaApiKey=${EXA_API_KEY}' };
    const output = transformUrl(input.url);
    expect(output).toContain('${EXA_API_KEY}');
  });
});
```

### 16.2 Integration Tests

**Test matrix (manual, per phase):**

| Test | Command | Expected Result |
|------|---------|-----------------|
| Network validation | (inside bare sandbox) `curl http://host.docker.internal:8787/mcp` | HTTP response or clear error |
| Template builds | `docker build -t test ...` | Image builds without errors |
| Sandbox starts | `docker sandbox run -t cynomi/sandbox-claude:latest claude ~/repos-v2` | Agent prompt appears |
| Network policy | `docker sandbox network proxy <name> --allow-host localhost:8787` | Policy applied |
| MCP proxy reach | (inside sandbox) `curl http://host.docker.internal:8787/mcp` | JSON-RPC response |
| All MCP servers | Use agent to call each MCP tool | Tools return valid results |
| CGC via HTTP | `curl http://host.docker.internal:8777/mcp` | CodeGraphContext tools listed |
| AWS creds | (inside sandbox) `aws sts get-caller-identity` | Returns identity |
| npm registry | (inside sandbox) `npm view @cynomi/opencode` | Package info displayed |
| .env loaded | (inside sandbox) `echo $POSTGRES_DATABASE_URI` | Value present |
| Git operations | (inside sandbox) `git pull` in a repo | Succeeds with SSH |
| uvx on host | `which uvx && uvx --version` | Version displayed |

### 16.3 Smoke Test Script

```bash
#!/usr/bin/env bash
# smoke-test-sandbox.sh
set -e

SANDBOX_NAME="test-sandbox-smoke"
TEMPLATE="cynomi/sandbox-claude:latest"
WORKSPACE="${WORKSPACE_ROOT:-/Users/ivan_zhyvaiev/repos-v2}"
HOME_DIR="${HOME}"

echo "=== Building template ==="
docker build -t $TEMPLATE -f sandbox-templates/Dockerfile.claude sandbox-templates/

echo "=== Creating sandbox ==="
docker sandbox run --name $SANDBOX_NAME -t $TEMPLATE claude \
  $WORKSPACE \
  ${HOME_DIR}/.aws:ro \
  ${HOME_DIR}/.ssh:ro \
  ${HOME_DIR}/.gitconfig:ro \
  -- --print "echo test" --no-input

echo "=== Configuring network ==="
for port in 8787 8747 8767 8757 8797 8085 8777 8778; do
  docker sandbox network proxy $SANDBOX_NAME --allow-host localhost:$port
done

echo "=== Testing MCP connectivity ==="
docker sandbox exec $SANDBOX_NAME -- \
  curl -s -X POST http://host.docker.internal:8787/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"initialize","params":{"capabilities":{}},"id":1}'

echo "=== Testing env vars ==="
docker sandbox exec $SANDBOX_NAME -- bash -c "source ${WORKSPACE}/agentic-development/.env && echo 'ENV OK: vars loaded'"

echo "=== Testing uv/uvx ==="
docker sandbox exec $SANDBOX_NAME -- uvx --version

echo "=== Testing git ==="
docker sandbox exec $SANDBOX_NAME -- git config user.name

echo "=== Cleanup ==="
docker sandbox rm $SANDBOX_NAME

echo "=== All smoke tests passed ==="
```

---

## Appendix A: Port Allocation Summary

| Port | Service | Host Process | Sandbox Access |
|------|---------|-------------|----------------|
| 7474 | Neo4j Browser | Docker container | Not needed (CGC promoted to HTTP) |
| 7687 | Neo4j Bolt | Docker container | Not needed (CGC promoted to HTTP) |
| 8085 | elastic-mcp | Docker container | `host.docker.internal:8085` |
| 8747 | context-proxy (atlassian) | pm2 | `host.docker.internal:8747` |
| 8757 | context-proxy (kibana) | pm2 | `host.docker.internal:8757` |
| 8767 | claude-context (semantic) | pm2 | `host.docker.internal:8767` |
| 8777 | context-proxy (codegraph) | pm2 (NEW) | `host.docker.internal:8777` |
| 8778 | context-proxy (codegraph health) | pm2 (NEW) | `host.docker.internal:8778` |
| 8787 | context-proxy (postgres) | pm2 | `host.docker.internal:8787` |
| 8797 | context-proxy (figma) | pm2 | `host.docker.internal:8797` |
| 8807 | ckb (TBD - if HTTP promotion needed) | TBD | TBD |
| 8808 | ckb health (TBD) | TBD | TBD |
| 19530 | Milvus | Docker container | Not needed (CGC promoted to HTTP) |

<!-- [Review: C2] Added ckb placeholder ports (8807/8808) pending investigation. -->

## Appendix B: File Changes Summary

| File | Change Type | Description |
|------|------------|-------------|
| `sandbox-templates/Dockerfile.claude` | NEW | Claude Code sandbox template (no permission hook) |
| `sandbox-templates/Dockerfile.opencode` | NEW | OpenCode sandbox template |
| `agentic-mcp/context-proxy-mcp/configs/codegraph.json` | NEW | CGC HTTP proxy config |
| `agentic-mcp/scripts/run-codegraph-mcp.sh` | NEW | CGC startup script (sources .env + ~/.codegraphcontext/.env) |
| `agentic-mcp/context-proxy-mcp/ecosystem.config.cjs` | MODIFY | Add codegraph pm2 process |
| `mcp-setup.json` | MODIFY | Add codegraph to setup order and mcps |
| `config/flat/.mcp.sandbox.json` | NEW (generated) | Sandbox Claude MCP config |
| `config/flat/opencode.sandbox.json` | NEW (generated) | Sandbox OpenCode MCP config |
| `tooling/cynomish/index.js` | MODIFY | Add sandbox-build, sandbox-start, sandbox-stop, sandbox-config commands |
| `tooling/cynomish/sandbox/` | NEW | Sandbox command modules |
| `README.md` | MODIFY | Add sandbox setup section |

## Appendix C: Review Feedback Traceability

| ID | Type | Summary | Addressed In |
|----|------|---------|-------------|
| C1 | Critical | Network validation must come first | Phase 0 (Section 13), Section 3.2 inline note |
| C2 | Critical | Add ckb MCP server handling | Section 5.3, Appendix A, Phase 3 |
| C3 | Critical | Fix sandbox config example in Section 5.2 | Section 5.2 rewritten, Section 10.2 annotated |
| C4 | Critical | Document env var interpolation differences | Section 6.3 |
| M1 | Major | Fix permission hook handling | Section 4.1, Section 8.1, Phase 6 renamed |
| M2 | Major | Add git/SSH configuration | Section 7 (new), sandbox-start mounts |
| M3 | Major | Address cynomish sync-context and .ai-instructions | Section 9 (new) |
| M4 | Major | Fix CodeGraphContext wrapper | Section 5.4 script updated |
| M5 | Major | Validate context-proxy-mcp can run uvx | Section 5.4 note, Phase 2 task |
| M6 | Major | Leverage sandbox persistence | Section 12 (new) |
| m1 | Minor | Parameterize hardcoded home directory | Dockerfile ARG, ${WORKSPACE_ROOT} usage |
| m2 | Minor | Add CodeGraphContext ports to allow-host | Section 3.2, port table |
| m3 | Minor | Note elaticsearch typo as intentional | Section 14.1 |
| m4 | Minor | IDE integration out of scope for v1 | Section 14.2 |
| m5 | Minor | Validate docker sandbox run pass-through syntax | Section 4.1 note, Phase 1 task |
| m6 | Minor | Note figma-mcp in pm2 but not mcp-setup.json | Section 5.5 |

---

*Architecture plan: 2026-03-12 (revised per review feedback)*
