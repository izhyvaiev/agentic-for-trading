#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

npx -y figma-developer-mcp --figma-api-key=${FIGMA_API_TOKEN} --stdio
