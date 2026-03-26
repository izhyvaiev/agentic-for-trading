#!/usr/bin/env bash
set -e

# Load .env
set -a
source "$(dirname "$0")/../../.env"
set +a

exec uvx --refresh --with 'tree-sitter-language-pack>=0.6.0,<1.0.0' codegraphcontext mcp start
