# Docker Sandbox Architecture Plan

## Goal

Define a practical architecture for running local agentic development tools inside Docker Sandboxes while preserving the current multi-repo workflow, MCP access, indexing behavior, and internal package installation requirements.

This document is intentionally implementation-oriented, but it does not make any code or config changes.

## Scope

- Sandbox the agent runtimes for Claude Code and OpenCode
- Preserve the existing multi-repo workspace layout and absolute paths
- Keep the current agentic-development and cynomish workflows recognizable
- Minimize disruption to existing host-native usage where possible
- Identify config and file areas that will need follow-up implementation work

## Current State

### Agent setup today

- `agentic-development/README.md` establishes a host-native workflow: run `aws sso login`, initialize `cynomish`, run `cynomish sync-agentic`, then `cynomish setup-mcp` and `cynomish start-mcp`
- Claude Code is installed on the host and wrapped in shell so the current project `.env` is sourced before launch
- OpenCode is installed globally from the custom internal package `@cynomi/opencode`, not from Docker's stock OpenCode distribution
- OpenCode also depends on local project config in `.opencode/`, including a custom permission plugin that shells out to `cf-approve`

### Config propagation today

- `tooling/cynomish/index.js` `sync-agentic` creates a symlinked `.env` and symlinked config files from `agentic-development/config/{flat|monorepo}` into the developer workspace
- `tooling/cynomish/mcp/setup.js` and `tooling/cynomish/mcp/start.js` treat MCP setup as a host operation driven by `agentic-development/mcp-setup.json`
- The current design assumes the developer runs the agent from the parent directory that contains many repos, not from a single isolated repo

### MCP and indexing topology today

- Most MCP servers are already exposed as local HTTP endpoints through the context-proxy stack and are referenced from `opencode.json` and `.mcp.json` via `http://localhost:<port>/mcp`
- `agentic-development/agentic-mcp/context-proxy-mcp/ecosystem.config.cjs` starts separate pm2 apps for PostgreSQL, Claude Context, Kibana, Atlassian, and Figma
- `CodeGraphContext` is now exposed as an HTTP MCP inside the existing `context-proxy-mcp` pm2 set instead of remaining a local stdio-only MCP
- `agentic-development/scripts/init-cgc.sh` still writes `~/.codegraphcontext/.env` with `NEO4J_URI=neo4j://localhost:7687` and indexes repos using absolute filesystem paths, so the host-native index lifecycle still matters even after the MCP access model changed to HTTP

### Tooling and dependency assumptions

- `agentic-development/.planning/codebase/STACK.md` shows the agentic stack assumes Node.js, npm, uv, Docker, jq, pm2, Neo4j, Milvus, and multiple external API keys
- `tooling/cynomish/.planning/codebase/INTEGRATIONS.md` shows internal npm packages are authenticated through AWS CodeArtifact and AWS CLI login
- `tooling/cynomish/.planning/codebase/ARCHITECTURE.md` shows MCP setup is config-driven already, which is good leverage for adding sandbox-aware flows later
- `agentic-development/config/flat/.opencode/package.json` shows the OpenCode project config itself has runtime dependencies that may need installation inside the sandbox

### Progress since the initial draft

- `CodeGraphContext` has already been converted into an HTTP MCP and placed inside the existing `context-proxy-mcp` pm2 set
- The custom `@cynomi/opencode` package has no postinstall or runtime assumptions that block installation into sandbox-owned persisted storage
- A read-only mount of the host AWS files is sufficient for the expected CodeArtifact login lifecycle in phase one
- Official Docker Sandbox template images for both Claude Code and OpenCode are published as multi-arch OCI indexes with `linux/amd64` and `linux/arm64` variants
- Docker's template docs state the official sandbox templates use an Ubuntu base, so the sandbox guest environment is Ubuntu-based Linux even when the host is macOS or Windows

## What The Docker Docs Change

### Confirmed behaviors from the official docs

- Docker Sandboxes preserve the same absolute workspace path inside the microVM, which is directly compatible with path-sensitive indexers
- Sandboxes are microVMs with a private Docker daemon, so the agent can run containers without access to the host Docker daemon
- Sandboxes can mount multiple workspaces and additional volumes
- Sandboxes persist packages and configuration until explicitly removed
- Custom templates are the intended way to pre-install tools and standardize repeated setups
- Official sandbox templates use an Ubuntu base image and development tooling, so sandboxed Claude Code and OpenCode run inside an Ubuntu-based Linux guest environment
- The official `docker/sandbox-templates:claude-code` and `docker/sandbox-templates:opencode` tags are multi-arch images with both `linux/amd64` and `linux/arm64` manifests, allowing Docker to select the matching Linux variant for the host platform

### Important constraints from the official docs

- Sandboxes cannot use the host `localhost` directly
- Credentials for supported LLM providers are proxy-managed by Docker, but internal npm registry authentication is not covered by those agent docs
- The stock OpenCode and Claude templates assume the stock agent binaries, not Cynomi-specific wrappers or plugins
- Docker Sandboxes do not currently provide native host-to-sandbox port publishing comparable to `docker run -p`, so services listening inside the sandbox are not directly reachable from the host by default

## Gap Analysis

### Gap 1: Official templates assume stock agents

Docker's official templates are enough for vanilla Claude Code and vanilla OpenCode, but the current setup uses:

- custom OpenCode package `@cynomi/opencode`
- custom permission flow via `cf-approve`
- checked-in `.opencode` plugins, commands, agents, and skills
- project bootstrap assumptions around `.env` loading and local repo config

Result: Claude can likely start from the official template with a thin wrapper, but OpenCode needs a custom template or custom launcher.

### Gap 2: Current configs are host-localhost centric

Today the agent-facing configs point to host MCPs through `localhost`:

- `agentic-development/config/flat/opencode.json`
- `agentic-development/config/flat/.mcp.json`

Inside a sandbox, `localhost` means the sandbox itself, not the host.

Result: sandboxed agents will not reach the current host MCP stack unless URLs are rewritten or the MCP stack is moved.

### Gap 3: `CodeGraphContext` transport has been fixed, but the migration still needs normalization

`CodeGraphContext` is no longer the main transport blocker because it now runs as an HTTP MCP inside the existing `context-proxy-mcp` pm2 set.

Remaining follow-up still depends on:

- ensuring both agent configs consume the HTTP endpoint rather than any leftover stdio config
- validating the host port and `host.docker.internal` reachability from both sandboxes
- preserving the existing host-native `~/.codegraphcontext/.env`, Neo4j, and path-sensitive indexing lifecycle

Result: the hardest architecture issue is now resolved, but config cleanup and connectivity validation still belong in the rollout plan.

### Gap 4: Internal npm auth depends on AWS SSO

The current host workflow assumes the developer runs `aws sso login` locally and then installs packages from CodeArtifact.

Result: a sandboxed OpenCode bootstrap cannot reliably install the custom package unless the sandbox can read the user's current AWS profile and SSO cache, or unless package installation remains outside the sandbox.

### Gap 5: Current cynomish flow is host-only

`cynomish sync-agentic`, `setup-mcp`, and `start-mcp` assume the agent and MCP services are all host-native.

Result: the project lacks a first-class sandbox launch story, sandbox-aware config generation, and sandbox-specific docs.

### Gap 6: Host tools cannot natively reach sandbox-listening ports

This matters for workflows where the agent starts a long-lived local server inside the sandbox, such as:

- `opencode web`
- host-side tools or GUIs that expect to connect to a localhost HTTP endpoint exposed by the agent runtime

Current state:

- Docker Sandboxes do not currently offer a native `-p` style port publishing flag for host access
- the official roadmap and public issue discussion indicate this is a known product gap rather than a supported but undocumented feature

Result: any host-visible sandbox UI or HTTP service needs a workaround bridge until Docker adds first-class port publishing.

## Recommended Architecture

## Decision Summary

Use a hybrid model:

1. Keep the shared MCP infrastructure host-managed in the first rollout
2. Keep `CodeGraphContext` on the host as an HTTP MCP inside the existing `context-proxy-mcp` pm2 set so both agents can consume it remotely like the other MCPs
3. Run Claude Code and OpenCode themselves inside Docker Sandboxes
4. Preserve the developer's multi-repo root as the primary sandbox workspace so absolute paths remain identical
5. Override OpenCode through the exact synced workspace root `opencode.json` path inside the sandbox, not through lower-precedence global config alone
6. Mount only the minimum host credential material needed for AWS SSO based package bootstrap, read only in phase one, while forcing sandbox-local npm auth state
7. Inject a curated sandbox env for both agents instead of sourcing the full mounted project `.env`
8. Treat host access to sandbox-listening ports as unsupported natively in phase one and use an explicit temporary relay when host access is required

This is the least disruptive design that still gives strong sandbox isolation for the autonomous agent runtime.

## Target Topology

```mermaid
flowchart LR
  Host[Host repo root and host MCP stack]
  Cfg[Sandbox config overlays]
  Aws[Read only AWS profile mount]
  Claude[Claude sandbox]
  OpenCode[OpenCode sandbox]
  Proxy[Host MCP HTTP endpoints]
  CGC[Host CodeGraphContext HTTP bridge]

  Host --> Claude
  Host --> OpenCode
  Cfg --> Claude
  Cfg --> OpenCode
  Aws --> OpenCode
  Claude --> Proxy
  Claude --> CGC
  OpenCode --> Proxy
  OpenCode --> CGC
```

## Why this architecture

### Keep the repo root path identical

Docker Sandboxes preserve the workspace at the same absolute path inside the microVM. That directly addresses the user's biggest indexing concern.

Recommendation:

- launch sandboxes from the parent directory that contains all repos, not from a single repo
- keep that parent directory as the primary workspace
- avoid remapping project paths inside the sandbox

This keeps:

- indexed file paths stable for Claude Context and CodeGraphContext
- error messages consistent between host and sandbox
- symlinked agentic config behavior predictable

### Keep MCP services on the host first

Do not move the whole MCP stack into the sandbox in phase one.

Reasoning:

- the current MCP stack is already standardized through `cynomish`
- host-managed pm2 and Docker services already exist and are documented
- some local service connectivity still appears to assume host-local dependencies
- sandboxing the agent runtime is the main security win; re-platforming every MCP immediately adds too much migration risk

Instead:

- keep `cynomish setup-mcp` and `cynomish start-mcp` as the MCP lifecycle mechanism
- make the sandboxes consume those MCPs through a host alias
- defer full MCP-in-sandbox migration unless phase-one testing shows a clear need

### Keep `CodeGraphContext` on host HTTP

This is the key architectural simplification, and it is already underway.

Recommendation:

- keep the `CodeGraphContext` bridge inside the existing `context-proxy-mcp` pm2 set
- expose it on its own stable local HTTP port on the host
- change Claude and OpenCode sandbox configs to use that remote endpoint instead of any local stdio command

Benefits:

- removes the hardest sandbox-local dependency from both agents
- avoids mounting `~/.codegraphcontext` into the sandbox
- keeps the existing host index and Neo4j lifecycle intact
- makes Claude and OpenCode MCP topologies more uniform

### Use sandbox-specific config overlays with correct precedence

Do not replace host-native configs outright.

Recommendation:

- keep the existing checked-in host configs as the baseline
- add sandbox overlay config that only changes MCP endpoint hosts and any agent-specific bootstrap env
- load overlays at runtime instead of permanently rewriting project files

Recommended approach by agent:

- Claude Code: prefer updating `.mcp.json` to use environment expansion for host names such as `${MCP_HOST:-localhost}` because Claude supports env expansion in `.mcp.json` URLs and headers
- OpenCode: do not rely on `OPENCODE_CONFIG` as the decisive override, because the synced workspace root `opencode.json` still wins on precedence
- OpenCode: generate a sandbox-specific `opencode.json` and bind-mount it over the exact synced workspace target created by `cynomish sync-agentic`, namely the multi-repo root `opencode.json` file at the same absolute path inside the sandbox, such as `/Users/ivan_zhyvaiev/repos-v2/opencode.json` for the current flat workspace
- OpenCode: keep the checked-in `.opencode/` tree from the mounted workspace as config and source only, but replace only the root `opencode.json` file that carries MCP endpoint rewrites and sandbox bootstrap settings

This keeps host-native usage working while making sandboxed usage deterministic, because the sandboxed file lives at the highest-precedence location OpenCode already reads.

### OpenCode needs a custom template

Recommendation:

- build a custom image derived from `docker/sandbox-templates:opencode`
- add AWS CLI, uv, jq, and any other bootstrap dependencies missing from the stock template
- add a launcher that ensures the custom `@cynomi/opencode` package is installed before the agent starts
- install or verify `cf-approve` and the runtime dependencies needed by `.opencode/plugins/gatekeeper.ts` from sandbox-owned storage, not from the mounted workspace

Important detail:

- do not depend on build-time access to the internal npm registry for the first version
- instead, use a runtime bootstrap that can authenticate against CodeArtifact using mounted host AWS config and existing SSO session state

This avoids making image builds depend on internal registry credentials while still producing a repeatable team template.

### OpenCode bootstrap and auth flow

Recommendation:

- require host `aws sso login` before launching the OpenCode sandbox; sandbox startup should fail fast with a clear message if the host SSO cache is missing or expired
- mount the host AWS material that CodeArtifact login actually needs, read only in phase one: `~/.aws/config`, `~/.aws/credentials` if present, and the SSO cache under `~/.aws/sso/cache`
- force sandbox-local npm auth by setting `NPM_CONFIG_USERCONFIG` or the equivalent npm userconfig flag to a sandbox-owned file such as `/var/lib/opencode-bootstrap/.npmrc`; never let bootstrap fall back to the mounted workspace or mounted host home for npm config writes
- run `aws codeartifact login --tool npm ...` inside the sandbox during bootstrap, but target the sandbox-local npm auth file so the command reuses the mounted host SSO session without mutating host npm state
- install `@cynomi/opencode` into sandbox-owned state, not through any host-global install; the launcher should reuse the persisted sandbox copy when the requested version is already present and only re-run login plus install when missing or outdated
- install `cf-approve` inside the sandbox image or bootstrap cache as a sandbox-owned binary
- treat the mounted `.opencode/` tree as read-only config and source for bootstrap purposes; stage `.opencode/package.json` and any required lockfile into a sandbox-owned bootstrap directory, run `npm install` there, and expose the resulting modules to OpenCode via launcher-managed module resolution such as `NODE_PATH` or an equivalent sandbox-local mechanism

Operationally, the bootstrap sequence is: verify mounted AWS files and SSO cache, force sandbox-local npm userconfig, perform sandbox-local CodeArtifact login, ensure the requested OpenCode package version exists in sandbox-owned storage, ensure `cf-approve` exists, materialize the plugin dependency tree in sandbox-owned storage from the mounted `.opencode` manifests, then launch the agent against the mounted workspace.

### Claude Code can start from the official template with a thin wrapper

Recommendation:

- start from `docker/sandbox-templates:claude-code`
- add only the small amount of glue needed for sandbox-specific env and optional helper tooling
- keep Anthropic auth proxy-managed by Docker rather than stored in the sandbox

Claude does not need the same internal npm bootstrap complexity as OpenCode.

### Env propagation policy for both sandboxes

Do not source the mounted project `.env` wholesale inside either sandbox.

Recommendation:

- Claude sandbox: inject a curated subset from the launcher, limited to sandbox routing and agent runtime values such as MCP host aliasing and any explicitly approved non-secret tool settings
- OpenCode sandbox: inject the same curated runtime subset plus the small bootstrap set needed for AWS and package resolution, such as AWS profile selection, region, and CodeArtifact coordinates
- mounted project env files remain visible through the workspace mount for developer inspection and for project commands that explicitly read them later, but sandbox startup does not automatically export them into the agent process
- if a later tool proves it truly needs additional project env, add those keys explicitly to the launcher allowlist rather than restoring blanket env sourcing

This keeps parity with the current workflow where env matters, but it avoids silently leaking the entire project secret surface into both agent runtimes.

### Mount AWS config selectively and read only by default

Recommendation:

- require the user to run `aws sso login` on the host before sandbox startup
- mount `~/.aws` into the sandbox at the same absolute path, read only in the first rollout
- let the sandbox consume existing SSO session state rather than refresh it itself

Why read only first:

- avoids letting the sandbox rewrite the user's host AWS state
- aligns with the current documented workflow that already expects host-side `aws sso login`
- matches the current conclusion that a read-only mount is sufficient for the expected CodeArtifact login lifecycle

If this proves too restrictive for token refresh, move to a copied writable sandbox cache in a later phase instead of direct read-write mounting of the host folder.

## Verified Sandbox Runtime Facts

### CPU architecture behavior

- `docker/sandbox-templates:claude-code` is published as a multi-arch OCI image index with `linux/amd64` and `linux/arm64` manifests
- `docker/sandbox-templates:opencode` is published as a multi-arch OCI image index with `linux/amd64` and `linux/arm64` manifests
- the practical implication is that Docker selects the matching Linux image variant for the sandbox runtime based on the host platform, rather than requiring separate architecture-specific template tags in normal use

### Guest operating system behavior

- the official Docker Sandboxes template documentation states that official templates include the agent binary, an Ubuntu base, and common development tooling
- as a result, Claude Code and OpenCode sandboxes run inside an Ubuntu-based Linux guest environment under the hood
- this remains true even when the developer host is macOS or Windows, because the sandbox runtime is a Linux microVM rather than a native host OS process

### Use Docker host credentials mode only as a supplement

`--credentials host` is useful for host credentials like Git config and SSH, but it should not be treated as the complete solution for AWS SSO.

Recommendation:

- use `--credentials host` for standard developer credentials where appropriate
- still handle AWS explicitly through a targeted `~/.aws` mount because that dependency is central to the OpenCode bootstrap path

## Temporary Host Access Workaround

### Native port publishing status

- Docker Sandboxes currently lack a native host-to-sandbox port publishing mechanism similar to `docker run -p`
- this means a service started inside the sandbox on `127.0.0.1:<port>` or `0.0.0.0:<port>` is not automatically reachable from the host browser or host GUI

### Temporary relay approach

- the most practical temporary workaround found so far is a host-side relay using `socat` on the host plus `docker sandbox exec -i` and `nc` (netcat-openbsd version) inside the sandbox
- this effectively binds a host localhost port and forwards the byte stream into a sandbox-local listening port
- this should be treated as an operational bridge, not as a permanent platform capability

Example shape:

```bash
socat TCP-LISTEN:37777,fork,reuseaddr EXEC:"docker sandbox exec -i <sandbox-name> nc 127.0.0.1 37777"
```

### Expected fit for Cynomi use cases

- `opencode web`: likely workable when the requirement is a single stable HTTP port for local preview or local UI access
- host-side GUI integrations such as Code Nomad: potentially workable only if the integration talks to one stable HTTP endpoint; anything that needs multiple ports, automatic discovery, or more complex session wiring should be treated as higher risk
- WebSocket or SSE based traffic may work through the relay, but that should be validated explicitly rather than assumed

### Architecture implication

- if host-side access to a sandboxed web UI is required in phase one, prefer an explicit host relay wrapper rather than trying to redesign the sandbox network model
- if the workflow becomes productized or needs to support multiple sessions cleanly, plan for a dedicated host relay service or wait for native Docker Sandbox port publishing

## Proposed Runtime Model

### Host connectivity decision tree

Use the following order of operations for every host-managed MCP or support service the sandbox must reach:

1. Prefer `host.docker.internal` in sandbox-visible URLs
2. Validate that the target host service is reachable through that alias and port without changing the current host workflow
3. If access fails because the host service binds only to `127.0.0.1` or another sandbox-invisible interface, do not special-case the sandbox network first; instead add an explicit host-side reverse proxy or rebind the service to a safe reachable interface
4. Keep the sandbox config pointed at the stable host alias endpoint after the host-side proxy or rebinding change so both agents use one consistent access pattern

The fallback is therefore host-side remediation, not ad hoc sandbox-specific networking hacks.

### Claude sandbox launch shape

- primary workspace: multi-repo root
- additional volumes only if needed later
- env: curated subset only, including `MCP_HOST=host.docker.internal`
- config: shared `.mcp.json` with env-expanded URLs
- template: official Claude template or thin custom derivative

### OpenCode sandbox launch shape

- primary workspace: multi-repo root
- env: curated subset only, including AWS and registry bootstrap variables
- volume: read-only `~/.aws` at the same absolute path
- template: custom OpenCode derivative with bootstrap launcher
- config override target: keep the checked-in `.opencode/` project directory available from the mounted workspace, but bind-mount the sandbox-generated file over the exact synced workspace root `opencode.json` path that `cynomish sync-agentic` creates
- plugin dependency state: keep `.opencode/` mounted as config and source only, while storing npm auth, installed packages, and bootstrap markers in sandbox-owned storage

### Running both sandboxes against one mounted workspace

- give Claude and OpenCode separate sandbox names so their persisted package caches, home directories, and bootstrap markers never collide
- keep bootstrap state independent inside each sandbox; one sandbox may be recreated or reset without invalidating the other
- do not depend on mutable host-global agent installs for either runtime; both sandboxes must be able to start from the mounted workspace plus their own persisted sandbox state alone
- do not let either sandbox write `node_modules` or npm auth files into the mounted workspace; shared workspace content stays source and config only

## Concrete Changes Likely Needed Later

These are the most likely implementation touch points.

### Agent config files

- `agentic-development/config/flat/.mcp.json`
- `agentic-development/config/flat/opencode.json`
- `agentic-development/config/flat/.opencode/package.json`
- `agentic-development/config/flat/.opencode/plugins/gatekeeper.ts`

Expected work:

- add sandbox-aware MCP host resolution
- add or generate the sandbox-only root `opencode.json` file that is bind-mounted over the synced workspace root config path
- ensure plugin dependencies and `cf-approve` expectations are satisfied inside the sandbox
- remove any leftover `CodeGraphContext` stdio usage from agent configs and standardize on the remote HTTP endpoint

### MCP setup and process management

- `agentic-development/mcp-setup.json`
- `agentic-development/agentic-mcp/context-proxy-mcp/ecosystem.config.cjs`
- `agentic-development/agentic-mcp/context-proxy-mcp/configs/`
- `agentic-development/agentic-mcp/scripts/`
- `agentic-development/scripts/init-cgc.sh`

Expected work:

- keep the existing host HTTP entrypoint for `CodeGraphContext` inside `context-proxy-mcp`
- validate the run wiring for the new bridge inside the current pm2 set
- assign or confirm a stable local port for the bridge
- decide whether `init-cgc.sh` remains fully host-native or gets minor host alias awareness

### Sandbox assets and launch wrappers

- new `agentic-development/sandbox/` directory or similar
- Dockerfiles for `claude` and `opencode`
- bootstrap scripts for runtime checks and first-run setup
- launch scripts or wrappers for `docker sandbox run`

Expected work:

- create agent-specific templates
- standardize workspace and credential mounts
- standardize curated runtime env injection
- standardize sandbox-local bootstrap state locations for npm auth, package installs, and bootstrap markers
- standardize sandbox-local staging for `.opencode` runtime dependencies so mounted workspace files are never mutated
- standardize optional host relay helpers for cases where a sandboxed HTTP service must be reachable from the host
- hide command complexity from end users

### Cynomish integration

- `tooling/cynomish/index.js`
- `tooling/cynomish/mcp/setup.js`
- `tooling/cynomish/mcp/start.js`
- `tooling/cynomish/README.md`

Expected work:

- optionally add sandbox-aware commands such as launch or bootstrap helpers
- keep current MCP host setup intact while adding sandbox launch ergonomics
- document the new expected workflow and prerequisites

### Documentation and onboarding

- `agentic-development/README.md`
- `.env.example` if any sandbox host variable becomes standardized
- any sandbox usage guide added under `agentic-development/.planning/` or a dedicated docs area

Expected work:

- document the new launch flow for Claude and OpenCode
- clarify host prerequisites versus sandbox responsibilities
- document AWS SSO expectations and failure modes

## Risks And Tradeoffs

### Risk: some host services may still bind too narrowly for sandbox access

The preferred path is `host.docker.internal`, but services bound only to `127.0.0.1` may still block sandbox access.

Impact:

- host MCP endpoints may require a small amount of host-side remediation before the sandbox can use them reliably

Mitigation:

- validate connectivity first through `host.docker.internal`
- if binding is the blocker, add an explicit host-side reverse proxy or rebind the service to a safe reachable interface
- keep the sandbox pointed at the stable host alias URL after that host-side fix

### Risk: sandboxed local web servers are not directly reachable from the host

If a workflow depends on a UI or API listening inside the sandbox, the host cannot connect to it through native Docker Sandbox port publishing today.

Impact:

- host browser previews and host GUI integrations are blocked unless an explicit relay is added

Mitigation:

- use a host-side relay such as `socat` plus `docker sandbox exec -i` plus `nc` as a temporary bridge
- validate long-lived HTTP behaviors such as WebSockets or SSE before treating the relay as sufficient for a given tool
- keep this workaround scoped to phase one and revisit it when Docker ships native port publishing

### Risk: OpenCode bootstrap may be fragile if AWS SSO cache is stale

If the mounted AWS SSO cache is expired, the sandbox bootstrap may fail to install the internal npm package.

Tradeoff:

- read-only AWS mounts are safer
- writable AWS mounts are more flexible but expose more host state

Mitigation:

- require host `aws sso login` before sandbox use
- fail bootstrap early when mounted AWS state is missing or expired
- treat stale SSO handling as an explicit validation item

### Risk: CodeGraphContext HTTP bridge adds moving parts

Keeping CGC on host HTTP introduces one more managed process in the host MCP stack.

Tradeoff:

- more infrastructure to run on the host
- much cleaner sandbox story for both agents

Recommendation:

- accept this tradeoff because it removes the biggest cross-environment inconsistency

### Risk: sandbox override files can drift from primary configs

If host and sandbox configs diverge too much, onboarding and debugging get harder.

Mitigation:

- keep the override file minimal and generated when possible
- centralize only the small set of values that differ, mainly hostnames and bootstrap env

### Tradeoff: host-managed MCPs reduce isolation purity

This plan sandboxes the agent runtime first, not the entire toolchain.

Tradeoff:

- faster rollout, lower migration risk
- less total isolation than moving every MCP into sandboxes

Recommendation:

- accept this for phase one
- revisit full MCP sandboxing only after the agent runtime flow is stable

## Resolved Questions And Research Findings

1. The custom `@cynomi/opencode` package has no postinstall or runtime assumptions that block installation into sandbox-owned persisted storage
2. The `CodeGraphContext` HTTP bridge should live inside the existing `context-proxy-mcp` pm2 set, and that change is already in place
3. A read-only mount of the host AWS files is sufficient for the expected CodeArtifact login lifecycle in phase one
4. The official Docker Sandbox template images for Claude Code and OpenCode support both `linux/amd64` and `linux/arm64`, with Docker selecting the matching variant for the runtime platform
5. The sandbox guest OS for the official templates is Ubuntu-based Linux
6. Docker Sandboxes do not currently expose sandbox-listening ports to the host through a native `-p` style mechanism
7. A temporary host-relay workaround exists using `socat` on the host and `docker sandbox exec -i` plus `nc` into the sandbox; this looks suitable for simple single-port HTTP use cases and should be treated as a stopgap

## Recommended Phased Rollout

### Phase 1: Architecture spikes and validation

- validate that a sandbox can reach each required host MCP endpoint through `host.docker.internal`
- where connectivity fails, classify whether the fix is host-side reverse proxying or host-side rebinding
- validate that preserved absolute paths are sufficient for existing indexes and search results
- validate that OpenCode bootstrap can install the internal package using a mounted host AWS profile after host-side `aws sso login`
- validate that sandbox-local npm auth and package install state persist correctly across sandbox restarts
- validate the temporary host relay for any sandboxed HTTP service that must be consumed from the host

Validation checklist:

- MCP reachability test: from each sandbox, confirm every host-managed MCP URL resolves through `host.docker.internal`
- path stability test: from each sandbox, confirm indexed repositories report the same absolute paths as host-native runs
- OpenCode override test: confirm the sandbox sees the generated root `opencode.json` while the mounted `.opencode/` tree remains unchanged
- workspace immutability test: run OpenCode bootstrap and verify the mounted workspace does not gain Linux `node_modules`, `.npmrc`, or other sandbox bootstrap artifacts
- npm auth isolation test: confirm CodeArtifact login writes only to the sandbox-owned npm userconfig path and leaves host npm config untouched
- plugin runtime test: confirm `.opencode/plugins/gatekeeper.ts` resolves its dependencies from sandbox-owned storage and still executes successfully
- host relay test: confirm a host localhost relay can reach a sandbox-local HTTP service reliably for the target workflow
- streaming test: if the target tool uses WebSockets or SSE, confirm those long-lived connections survive through the relay

### Phase 2: Normalize MCP access model

- keep the existing host HTTP bridge for `CodeGraphContext` in the managed MCP lifecycle
- assign or confirm a stable port for the bridge and document it
- update agent configs so all sandbox-visible local MCPs are remote HTTP endpoints

### Phase 3: Add sandbox config overlays

- make Claude's `.mcp.json` host-aware through env-expanded URLs
- generate the OpenCode sandbox override file and bind-mount it over the synced workspace root `opencode.json` path
- keep host-native defaults unchanged for non-sandbox users

### Phase 4: Add agent templates and bootstrap wrappers

- create the custom OpenCode sandbox template and runtime bootstrap launcher
- create the thin Claude sandbox template or wrapper
- standardize sandbox startup flags, workspace mount shape, credential mounts, curated env injection, and sandbox naming

### Phase 5: Integrate with cynomish and docs

- add convenience commands or wrappers so developers do not handcraft long `docker sandbox run` commands
- update onboarding docs in `agentic-development/README.md` and `tooling/cynomish/README.md`
- add troubleshooting guidance for AWS SSO, host aliasing, and sandbox recreation

### Phase 6: Optional hardening and second wave

- decide whether more MCP services should move into sandboxes later
- decide whether AWS state should move from direct mount to copied ephemeral cache
- decide whether sandbox templates should be versioned and published internally for team-wide reuse

## Recommended Final Direction

The best first implementation is:

- sandbox Claude Code and OpenCode, not the whole MCP platform
- keep the multi-repo root mounted at the same absolute path
- preserve the existing host MCP lifecycle through `cynomish`
- keep `CodeGraphContext` as a host HTTP MCP inside `context-proxy-mcp` so both agents use the same remote-access pattern
- prefer `host.docker.internal`, with host-side reverse proxying or rebinding as the fallback when a host service is not reachable from the sandbox
- use a generated root `opencode.json` override file that is bind-mounted into the sandbox at the synced workspace path OpenCode already reads first, while host-native usage stays unchanged
- use a custom OpenCode sandbox template with runtime bootstrap for internal npm installation through mounted host AWS SSO state, forced sandbox-local npm auth, and sandbox-local bootstrap caches
- inject curated env into both sandboxes rather than sourcing the full mounted project `.env`
- treat the official sandbox templates as Ubuntu-based Linux multi-arch images, with `linux/amd64` and `linux/arm64` selected automatically to match the host runtime platform
- assume native host access to sandbox-listening ports is unavailable in phase one and rely on an explicit relay only where a host-visible sandbox HTTP service is genuinely required

This gives a practical migration path with clear rollback points and avoids a risky full redesign of the current agentic development stack.
