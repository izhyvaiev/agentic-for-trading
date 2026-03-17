#!/usr/bin/env bash
set -e

# Check if prefix argument is provided
if [ -z "$1" ]; then
  echo "Error: Prefix argument is required"
  echo "Usage: $0 <prefix>"
  exit 1
fi

PREFIX="$1"

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

# Set Kibana environment variables from prefixed variables
KIBANA_URL_VAR="${PREFIX}_KIBANA_URL"
KIBANA_USERNAME_VAR="${PREFIX}_KIBANA_USERNAME"
KIBANA_PASSWORD_VAR="${PREFIX}_KIBANA_PASSWORD"

export KIBANA_URL="${!KIBANA_URL_VAR}"
export KIBANA_USERNAME="${!KIBANA_USERNAME_VAR}"
export KIBANA_PASSWORD="${!KIBANA_PASSWORD_VAR}"


npx -y @tocharianou/mcp-server-kibana@latest
