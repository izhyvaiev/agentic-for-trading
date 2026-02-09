#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

# $1 = database name
DB_NAME="$1"

exec node "$(dirname "$0")/../kibana-elastic-mcp/build/index.js"
