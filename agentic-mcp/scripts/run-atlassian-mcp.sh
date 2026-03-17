#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

exec uvx --refresh  mcp-atlassian \
    --jira-token "${ALTLASSIAN_API_TOKEN}" \
    --jira-username "${ALTLASSIAN_USERNAME}" \
    --jira-url https://cynomi.atlassian.net \
    --confluence-token "${ALTLASSIAN_API_TOKEN}" \
    --confluence-username "${ALTLASSIAN_USERNAME}" \
    --confluence-url https://cynomi.atlassian.net/wiki
