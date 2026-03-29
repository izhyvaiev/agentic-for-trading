#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

exec uvx --with 'fastmcp==2.11.3' google-news-trends-mcp
