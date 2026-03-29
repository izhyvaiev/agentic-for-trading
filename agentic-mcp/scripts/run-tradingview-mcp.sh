#!/usr/bin/env bash
set -e

SCRIPT_DIR=$(dirname "$0")
TRADINGVIEW_MCP_DIR="${SCRIPT_DIR}/../tradingview-mcp"

HOST=${HOST:-127.0.0.1}
PORT=${PORT:-8012}
TRANSPORT=${TRANSPORT:-streamable-http}

exec uv run --project "${TRADINGVIEW_MCP_DIR}" tradingview-mcp \
  --transport "${TRANSPORT}" \
  --host "${HOST}" \
  --port "${PORT}"
