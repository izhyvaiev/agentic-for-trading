#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

exec npx -y @zilliz/claude-context-mcp@latest