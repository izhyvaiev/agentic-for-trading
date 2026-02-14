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
