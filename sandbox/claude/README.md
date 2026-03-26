# Claude Code Docker Sandbox

This directory contains the Claude Code sandbox implementation that mirrors the OpenCode sandbox baseline for CLI usage.

## Files

- `agentic-development/scripts/build-claude-sandbox-image.sh`
- `agentic-development/scripts/claude-sandbox.sh`
- `agentic-development/sandbox/claude/Dockerfile`
- `agentic-development/sandbox/claude/bootstrap-claude.sh`

## What this includes

- Custom image built from `docker/sandbox-templates:claude-code`.
- Shared runtime dependencies aligned with OpenCode sandbox baseline:
  - Python runtime setup with apt-first and source fallback.
  - nvm-managed Node `20.18.2`.
  - `awscli`, `jq`, `socat`, `netcat-openbsd`, and Playwright-related Linux libraries.
- Launcher behavior aligned with OpenCode sandbox launcher:
  - Preserves multi-repo absolute workspace root mount.
  - Applies MCP localhost allow-host rules and internal allow rules.
  - Injects curated env only (including `PLAYWRIGHT_NODEJS_PATH`).
  - Mounts host `~/.aws` when available.
- Claude bootstrap behavior:
  - Requires mounted AWS SSO config and runs `aws codeartifact login --tool npm` for `@cynomi`.
  - Installs `@cynomi/claude-code-fast-permission-hook` in sandbox npm state.
  - Auto-writes `~/.claude/settings.json` PermissionRequest hook to run `cf-approve permission`.

## Explicit non-goals in this Claude sandbox

- No OpenCode state mounts.
- No `.opencode` mount or OpenCode plugin/bootstrap flow.
- No `@cynomi/opencode` replacement or Claude binary replacement.
- No web wrapper and no CodeNomad integration.
