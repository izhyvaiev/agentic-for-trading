#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

# $1 = database name
DB_NAME="$1"

exec uvx mcp-server-sqlite \
  --db-path \
  "$(dirname "$0")/../../../${DB_NAME}.sqlite"
