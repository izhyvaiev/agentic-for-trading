#!/usr/bin/env bash
set -euo pipefail

SANDBOX_NAME="$1"
PORT="$2"

for _ in $(seq 1 120); do
  if docker sandbox exec "${SANDBOX_NAME}" nc -z 127.0.0.1 "${PORT}" >/dev/null 2>&1; then
    exec docker sandbox exec -i "${SANDBOX_NAME}" nc 127.0.0.1 "${PORT}"
  fi
  sleep 0.25
done

exit 1
