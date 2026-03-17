#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

# $1 = database name
DB_NAME="$1"

exec uvx --refresh  postgres-mcp \
  --access-mode=unrestricted \
  "${POSTGRES_DATABASE_URI}/${DB_NAME}"
