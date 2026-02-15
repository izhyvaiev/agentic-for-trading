#!/usr/bin/env bash

# $1 = submodule name (e.g., "users")
SUBMODULE="$1"

cd "$(dirname "$0")/../../${SUBMODULE}"

exec ckb mcp 
#--watch
