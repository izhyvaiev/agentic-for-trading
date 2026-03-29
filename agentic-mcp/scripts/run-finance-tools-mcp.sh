#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

SCRIPT_DIR=$(dirname "$0")
FINANCE_TOOLS_MCP_DIR="${SCRIPT_DIR}/../finance-tools-mcp"

exec uv run \
  --with 'finance-tools-mcp' \
  --with 'pyrate-limiter==2.10.0' \
  --with 'requests-ratelimiter==0.7.0' \
  python "${FINANCE_TOOLS_MCP_DIR}/run_local_mcp.py"
