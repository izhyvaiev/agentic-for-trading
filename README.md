Make sure you're logged into AWS SSO in the terminal:

```bash
aws sso login
```

You'll need uv to use MCPs:

```bash
brew install uv
```

Setup project .env

```bash
cp .env.example .env
```

fill the .env with you values

Pull the latest changes from tooling repo main branch.

Ensure you have cynomish build and initialized in tooling repo `cynomish` dir:

```bash
npm i && npm link
```

init cynomish in the directory where you have all your projects (no need to run --force if you already have it init):

```bash
cynomish init && cynomish clone
```

init your agentic setup

```bash
cynomish sync-agentic
cynomish setup-mcp
cynomish start-mcp
```

Install AI-Assisted command approval

```bash
npm install -g @cynomi/claude-code-fast-permission-hook
cf-approve install
```

Select OpenAI as provider, use shared OpenAI key from bitwarden

# Claude Setup

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

in project dir run `claude` and answer questions

```bash
which claude
```

append to ~/.zshrc, replacing [PATH TO BINARY FROM "which claude"] with the output from the above command

```
claude() {
  emulate -L zsh
  local bin="[PATH TO BINARY FROM 'which claude']"

  if [[ -f .env ]]; then
    (
      set -a
      source .env 2>/dev/null || true
      set +a
      command "$bin" "$@"
    )
  else
    command "$bin" "$@"
  fi
}
```

Optionally install desktop app by downloading it from https://claude.com/download

# Opencode Setup

```bash
./scripts/build-opencode-sandbox-image.sh
```

[`build-opencode-sandbox-image.sh`](scripts/build-opencode-sandbox-image.sh:1) builds and tags the local sandbox image as `cynomi/sandbox-opencode:latest`. [`opencode-sandbox.sh`](scripts/opencode-sandbox.sh:46) also runs it automatically before creating a missing sandbox.

append to ~/.zshrc

```zsh
export AGENTIC_DEVELOPMENT_DIR="/path/to/agentic-development"

opencode() {
  "$AGENTIC_DEVELOPMENT_DIR/scripts/opencode-sandbox.sh" "$@"
}

opencode-web() {
  "$AGENTIC_DEVELOPMENT_DIR/scripts/opencode-web.sh" "$@"
}
```

Reload shell and run `opencode` from your projects root. This alias now starts OpenCode inside Docker Sandbox with runtime bootstrap.

`opencode-web` starts `opencode web` on a random free localhost port (or `OPENCODE_WEB_PORT` when set), starts the documented host relay workaround (`socat` + `docker sandbox exec -i ... nc`), and opens the matching `http://127.0.0.1:<port>` URL in your browser.

- run `opencode` in project dir
- press `ctrl+p`, select "connect provider"
- select OpenAI => ChatGPT Plus/Pro Browser => login into your cynomi chatgpt account
- press `ctrl+p`, select "connect provider"
- select "Github Copilot" => connect your copilot account

Prefer OpenAI models over Coplot models. Copliot models except GPT-5.3-Codex have only 128K of context

If you want GUI:

- Download latest stable release from https://github.com/NeuralNomadsAI/CodeNomad/releases
- Copy the binary into Applications
- Allow permissions by:

```
xattr -l /Applications/CodeNomad.app
xattr -dr com.apple.quarantine /Applications/CodeNomad.app
```

Create `opencode-env` file inside `agentic-development` with the following content

```
#!/bin/zsh
emulate -L zsh
set -euo pipefail
script_dir="${${(%):-%N}:A:h}"
local bin="${script_dir}/scripts/opencode-codenomad.sh"
command "$bin" "$@"
```

run `chmod +x opencode-env`

This wrapper is safe when CodeNomad is launched from Finder/Applications on macOS because it resolves paths from the wrapper file location. If you keep the `AGENTIC_DEVELOPMENT_DIR` variant, launch CodeNomad from a shell that exports that variable.

`scripts/opencode-codenomad.sh` starts sandboxed `opencode web` on a random free localhost port, relays that same port to host localhost, prints the final URL, and stays running in the foreground until CodeNomad (or you) stop it.

CodeNomad integration details can vary by app version; if your version expects a fixed port, set `OPENCODE_WEB_PORT` in the wrapper environment before launching CodeNomad.

- Open CodeNomad from your Applications folder
- Press "Advanced Settings" button below "Browse Folders"
- insert path to "opencode-env" to "Enter Path to Opencode" field and press "Add"
- Close settings and open your agentic-development folder in CodeNomad

Finally open Claude Code/Opencode/CodeNomad at the directory with all your projects and ask AI to index it for semantic search:

```
Please index project root directory with claude context
```
