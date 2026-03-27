# Agentic Development Setup (Sandbox-first)

OpenCode setup is sandbox-only now. Do not install or run host-global OpenCode for this workspace.

## 1) Host prerequisites

Install required host tools:

```bash
brew install uv socat
```

Ensure Docker Sandbox is available:

```bash
docker sandbox version
```

Ensure AWS SSO session is active before launching sandboxed OpenCode:

```bash
aws sso login
```

## 2) Configure agentic-development

Create local env file:

```bash
cp .env.example .env
```

Fill `.env` with required values (CodeArtifact/AWS and MCP-related keys used by your setup).

## 3) Initialize cynomish and host MCP stack

From `tooling/cynomish`:

```bash
npm i && npm link
```

From your multi-repo root (where all repos live):

```bash
cynomish init && cynomish clone
cynomish sync-agentic
cynomish setup-mcp
cynomish start-mcp
```

Phase-one architecture keeps MCP infrastructure host-managed. Sandboxed OpenCode connects to MCPs through host HTTP endpoints.

## 4) Install helper tools

## 4.1) Install AI-Assisted command approval

```bash
npm install -g @cynomi/claude-code-fast-permission-hook
cf-approve install
```
Select OpenAI as provider, use shared OpenAI key from bitwarden

## 4.2) Install opencode and add providers

```bash
npm install -g opencode-ai
opencode
```

- press `ctrl+p`, select "connect provider"
- select OpenAI => ChatGPT Plus/Pro Browser => login into your cynomi chatgpt account
- press `ctrl+p`, select "connect provider"
- select "Github Copilot" => connect your copilot account

## 4.3) Install CodeNomad

If you want GUI:
- Download latest stable release from https://github.com/NeuralNomadsAI/CodeNomad/releases
- Copy the binary into Applications
- Allow permissions by:
```
xattr -l /Applications/CodeNomad.app
xattr -dr com.apple.quarantine /Applications/CodeNomad.app
```


## 5) Build sandbox images

From `agentic-development`:

```bash
./scripts/build-claude-sandbox-image.sh
./scripts/build-opencode-sandbox-image.sh
```

This builds `cynomi/sandbox-claude:latest` and `cynomi/sandbox-opencode:latest`. Each launch script auto-builds its image if the sandbox is missing.

## 6) Add shell wrappers

Append to `~/.zshrc`:

```zsh
export AGENTIC_DEVELOPMENT_DIR="/path/to/agentic-development"


claude-sandbox() {
  "$AGENTIC_DEVELOPMENT_DIR/scripts/claude-sandbox.sh" "$@"
}


opencode-web() {
  "$AGENTIC_DEVELOPMENT_DIR/scripts/opencode-web.sh" "$@"
}
```

Reload shell.

## 7) Launch Claude Code (sandbox)

From your multi-repo root:

```bash
claude-sandbox
```

This is pure CLI sandboxing with curated env injection and host-managed MCP access; no web or CodeNomad wrapper is involved.

## 8) Launch OpenCode-web (sandbox)

From your multi-repo root:

```bash
opencode-web
```

This starts sandboxed `opencode web` and exposes it on host localhost through relay (`socat` + `docker sandbox exec -i` + `nc`).


## 9) Optional CodeNomad integration

In CodeNomad advanced settings, set "Path to Opencode" directly to:

```bash
/path/to/agentic-development/scripts/opencode-codenomad.sh
```

If your local checkout path is different, use your absolute path to `scripts/opencode-codenomad.sh`.

## 10) Index project root with Claude context

```
Please index project root directory with claude context. JUST ask AI to index project root directory with claude context
```

## What changed from old setup

- Removed obsolete host-native OpenCode setup path.
- Removed obsolete host-global permission hook install step for OpenCode bootstrap.
- Removed legacy Claude host wrapper instructions from this guide.
- Sandbox launcher now handles runtime bootstrap, AWS/CodeArtifact auth flow, MCP host-access routing, and Playwright Node runtime env.
- Host access to sandbox web endpoints is relay-based (no native `-p` publishing in phase one).

## Known limitations (current baseline)

- Sandbox networking is HTTP/HTTPS proxy mediated.
- Host-to-sandbox native port publishing is not available.
- Internal HTTPS behavior can differ between host curl and sandbox curl in some cases; treat this as an active networking risk under investigation.

## Additional docs

- `./sandbox/claude/README.md`
- `./sandbox/opencode/README.md`
