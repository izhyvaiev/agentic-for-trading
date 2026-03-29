#!/usr/bin/env bash
set -e

set -a
source "$(dirname "$0")/../../.env"
set +a

SCRIPT_DIR=$(dirname "$0")
TRADINGVIEW_MCP_DIR="${SCRIPT_DIR}/../tradingview-mcp"

HOST=${HOST:-127.0.0.1}
PORT=${PORT:-8707}
TRANSPORT=${TRANSPORT:-streamable-http}

exec uv run --project "${TRADINGVIEW_MCP_DIR}" tradingview-mcp \
  --transport "${TRANSPORT}" \
  --host "${HOST}" \
  --port "${PORT}"
