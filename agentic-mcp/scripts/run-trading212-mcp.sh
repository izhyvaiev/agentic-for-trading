#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

SCRIPT_DIR=$(dirname "$0")
OPENAPI_MCP_SERVER_DIR="${SCRIPT_DIR}/../openapi-mcp-server"

if ! compgen -G "${OPENAPI_MCP_SERVER_DIR}/dist/*.whl" > /dev/null; then
  uv build --project "${OPENAPI_MCP_SERVER_DIR}"
fi

exec uv run --project "${OPENAPI_MCP_SERVER_DIR}" awslabs.openapi-mcp-server \
  --api-name trading212 \
  --api-url https://demo.trading212.com \
  --spec-url https://docs.trading212.com/_bundle/api.json \
  --auth-type basic \
  --auth-username ${TRADING212_KEY} \
  --auth-password ${TRADING212_SECRET}
