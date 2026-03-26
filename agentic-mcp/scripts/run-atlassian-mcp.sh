#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

exec uvx --refresh  mcp-atlassian \
    --jira-token "${JIRA_API_TOKEN}" \
    --jira-username "${ALTLASSIAN_USERNAME}" \
    --jira-url https://api.atlassian.com/ex/jira/f8d79bca-e1fa-464e-8e56-48c46e9fdfdd \
    --confluence-token "${CONFLUENCE_API_TOKEN}" \
    --confluence-username "${ALTLASSIAN_USERNAME}" \
    --confluence-url https://api.atlassian.com/ex/confluence/f8d79bca-e1fa-464e-8e56-48c46e9fdfdd
