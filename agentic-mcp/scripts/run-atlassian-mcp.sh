#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

exec uvx mcp-atlassian \
    --jira-token "${ALTLASSIAN_API_TOKEN}" \
    --confluence-token "${ALTLASSIAN_API_TOKEN}"