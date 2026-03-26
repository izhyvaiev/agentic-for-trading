#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

if [ -n "${OPENAI_API_SHARED_KEY:-}" ] && [ -z "${OPENAI_API_KEY:-}" ]; then
  export OPENAI_API_KEY="${OPENAI_API_SHARED_KEY}"
fi

exec npx -y @zilliz/claude-context-mcp@latest
