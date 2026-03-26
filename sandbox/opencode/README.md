# OpenCode Docker Sandbox

This document explains how the current OpenCode sandbox setup works in this workspace, what is implemented, and what limitations remain.

## Scope and Baseline

The documented baseline reflects the active implementation in:

- `agentic-development/scripts/opencode-sandbox.sh`
- `agentic-development/scripts/opencode-web.sh`
- `agentic-development/scripts/opencode-web-relay.sh`
- `agentic-development/scripts/opencode-codenomad.sh`
- `agentic-development/sandbox/opencode/Dockerfile`
- `agentic-development/sandbox/opencode/bootstrap-opencode.sh`

It also includes the latest Playwright and proxy-policy updates currently present in the codebase.

## High-Level Architecture

```mermaid
flowchart LR
  HostUser[Developer Shell on Host]
  Launcher[opencode-sandbox.sh]
  Sandbox[(Docker Sandbox microVM)]
  Bootstrap[bootstrap-opencode.sh]
  OpenCode[opencode process]
  HostMCP[Host MCP stack over HTTP]
  AwsMount[Host ~/.aws mounted read-only]
  Workspace[Workspace root mounted at same absolute path]
  Relay[Host relay socat + sandbox exec + nc]
  Browser[Host browser or CodeNomad]

  HostUser --> Launcher
  Launcher --> Sandbox
  Workspace --> Sandbox
  AwsMount --> Sandbox
  Sandbox --> Bootstrap
  Bootstrap --> OpenCode
  OpenCode --> HostMCP
  OpenCode --> Relay
  Relay --> Browser
```

## Launch and Runtime Flow

```mermaid
sequenceDiagram
  participant U as User
  participant L as opencode-sandbox.sh
  participant D as docker sandbox
  participant B as bootstrap-opencode.sh
  participant A as aws/codeartifact
  participant O as opencode

  U->>L: run opencode ...
  L->>D: create sandbox if missing
  L->>D: apply network proxy allow rules
  L->>D: exec bootstrap with generated env file
  D->>B: start bootstrap script
  B->>B: select Node via nvm
  B->>B: wire mounted ~/.aws into sandbox home
  B->>A: aws codeartifact login --tool npm
  B->>B: npm install -g @cynomi/opencode-linux and permission hook
  B->>B: optional project .env sourcing
  B->>B: install Playwright Questing ARM compat deps
  B->>O: exec opencode with original args
```

## Key Components

## Image Build

- `scripts/build-opencode-sandbox-image.sh` builds `cynomi/sandbox-opencode:latest` from `sandbox/opencode/Dockerfile`.
- Base image is `docker/sandbox-templates:opencode` (Ubuntu-based, multi-arch).
- Image installs runtime tools including `awscli`, `jq`, `socat`, `netcat-openbsd`, and Python (prefers apt-installed 3.11/3.12/3.10; falls back to source build).
- `nvm` is installed and Node `20.18.2` is set as default.

## Launcher Scripts

- `opencode-sandbox.sh`
  - Computes workspace root from `agentic-development` location and runs sandbox there.
  - Creates sandbox if missing and mounts:
    - workspace root,
    - host `~/.aws` (if exists),
    - host `~/.claude-code-fast-permission-hook` (if exists),
    - host `~/.local/share/opencode` as read-only (if exists).
  - Applies proxy policy allow rules.
  - Generates a temporary env file and passes it to bootstrap.
- `opencode-web.sh`
  - Starts `opencode web --port <port>` in sandbox.
  - Starts host relay with `socat` and opens `http://127.0.0.1:<port>`.
- `opencode-codenomad.sh`
  - Starts `opencode serve` in sandbox.
  - Uses the same relay approach to expose host-local HTTP for CodeNomad.

## Bootstrap Responsibilities

`bootstrap-opencode.sh` performs runtime prep each launch:

- Validates `nvm` and switches to expected Node version.
- Wires mounted AWS files into sandbox home (`config`, `sso`, optional `credentials`).
- Validates AWS profile readiness if `AWS_PROFILE` is set.
- Runs `aws codeartifact login --tool npm` with resolved region/domain/repository values.
- Installs required global packages:
  - `@cynomi/opencode-linux`
  - `@cynomi/claude-code-fast-permission-hook`
- Optionally sources project `.env` in target project directory.
- Applies Questing ARM Playwright compatibility package logic.
- Executes `opencode` with original arguments.

## Environment Injection and Config

- Launcher injects a curated set of vars via temp env file (workspace paths, AWS/CodeArtifact values, `PLAYWRIGHT_NODEJS_PATH`, optional `AWS_PROFILE`).
- Current `PLAYWRIGHT_NODEJS_PATH` value:
  - `/home/agent/.nvm/versions/node/v20.18.2/bin/node`
- Root workspace `opencode.json` (mounted at same absolute path inside sandbox) points MCP endpoints to `host.docker.internal`.
- This keeps shared MCP infrastructure host-managed in phase one.

## Network Proxy Policy Behavior

Current launcher policy config allows:

- localhost IPv6 loopback CIDR (`::1/128`),
- private CIDR `10.0.0.0/8`,
- selected internal dashboard hosts on `:443`,
- localhost MCP ports used by host-managed MCP services.

Important notes:

- Docker Sandboxes networking is HTTP/HTTPS proxy mediated.
- External raw TCP/UDP are not generally available.
- Native host-to-sandbox port publishing is not available; relay is required for host-visible sandbox web endpoints.

## Playwright and Python Support Status

Current state is improved but still operationally sensitive on ARM:

- Python tooling support is present in sandbox image.
- `cynomi_playwright_automation/requirements.txt` now pins `playwright>=1.57,<1.58`.
- `cynomi_playwright_automation/features/environment.py` now:
  - defaults to headless mode,
  - launches Chromium with `--ignore-certificate-errors`,
  - sets browser context `ignore_https_errors=True`.
- Bootstrap now includes Questing ARM compatibility package installs:
  - apt install `libx264-164`,
  - fallback install of older `libicu74` and `libxml2` from Ubuntu old-releases `.deb` files when needed.

## Relay Approach for Host Access

Because host cannot directly publish sandbox ports in phase one:

- host listens on localhost with `socat`,
- each accepted connection runs `docker sandbox exec -i <sandbox> nc 127.0.0.1 <port>`,
- this bridges host localhost traffic to sandbox localhost service.

This is intentionally a workaround and should be treated as such in operations.

## Known Limitations

- Native host-to-sandbox port publishing is unavailable; relay complexity remains.
- Proxy/network behavior can differ between host and sandbox paths.
- Confirmed observation: sandbox curl reached Docker Sandboxes MITM proxy but got empty response from an internal site while host curl succeeded. This is a risk signal, not yet a proven root cause.
- Current policy includes broad private CIDR allowance (`10.0.0.0/8`), which may be wider than least-privilege needs.
- Bootstrap uses runtime global npm installs and AWS SSO state; startup can fail when host session is stale.
- Questing/ARM compatibility currently depends on distro/version-specific package fallback logic.

## Troubleshooting

## Sandbox Creation/Launch

- If sandbox fails to start, rebuild image first:
  - `agentic-development/scripts/build-opencode-sandbox-image.sh`
- If `nvm` error appears in bootstrap, rebuild image to restore Node/nvm layer.

## AWS and CodeArtifact

- On host, run AWS SSO login before launching sandbox.
- If `AWS_PROFILE` is set, ensure that profile resolves region and active SSO session.
- If CodeArtifact login fails in sandbox, verify mounted host `~/.aws/config` and `~/.aws/sso/cache` are present.

## Relay/Port Exposure

- If browser cannot connect, ensure no stale process is holding the chosen port on host or in sandbox.
- Re-run `opencode-web.sh` to let script clean stale listeners and restart relay.

## MCP Connectivity

- Verify host MCP stack is running and listening on expected ports.
- Confirm root `opencode.json` endpoints target `host.docker.internal` and allowed ports match current launcher policy.

## Internal HTTPS/Proxy Path Issues

- Compare host curl vs sandbox curl behavior for the same URL.
- If sandbox reaches proxy but gets empty/invalid response, treat as sandbox proxy-path issue and collect request details before changing application logic.

## Practical Usage

- Use `opencode-sandbox.sh` for normal CLI usage.
- Use `opencode-web.sh` for browser-based OpenCode UI with relay.
- Use `opencode-codenomad.sh` as CodeNomad wrapper path.
- Keep host-managed MCP stack running outside sandbox in phase one.
