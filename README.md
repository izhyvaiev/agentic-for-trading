To init submodules run

```bash
git submodule update --init --recursive
aws sso login
chmod +x ./scripts/checkout-pull-install.sh
./scripts/checkout-pull-install.sh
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

Setup MCPs from README.md in the following order:
- agentic-mcp/claude-context
- agentic-mcp/code-knowledge-backend
- agentic-mcp/elastic-mcp
- agentic-mcp/context-proxy-mcp

Install https://usegitai.com to have AI coded lines marked at git

Install AI assisted approval tool, to not manually approve all commands

```bash
npm install -g @abdo-el-mobayad/claude-code-fast-permission-hook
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

If you want AI assisted approval for OpenCode

```bash
npm i -g @webivan/opencode
```

otherwise

```bash
curl -fsSL https://opencode.ai/install | bash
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
