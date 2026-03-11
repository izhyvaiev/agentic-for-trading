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
npm i -g @cynomi/opencode
```

run

```bash
which opencode
```

append to ~/.zshrc, replacing [PATH TO BINARY FROM "which opencode"] with the output from the above command

```
opencode() {
  emulate -L zsh
  local bin="[PATH TO BINARY FROM 'which opencode']"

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

Create `opencode-env` file in the same directory your `which opencode` binary is located with the following content, replacing [PATH TO BINARY FROM "which opencode"] with the output from the above command

```
#!/bin/zsh
emulate -L zsh
local bin="[PATH TO BINARY FROM 'which opencode']"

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
```

run `chmod +x opencode-env`

- Open CodeNomad from your Applications folder
- Press "Advanced Settings" button below "Browse Folders"
- insert path to "opencode-env" to "Enter Path to Opencode" field and press "Add"
- Close settings and open your agentic-development folder in CodeNomad

Finally open Claude Code/Opencode/CodeNomad at the directory with all your projects and ask AI to index it for semantic search:
```
Please index project root directory with claude context
```
