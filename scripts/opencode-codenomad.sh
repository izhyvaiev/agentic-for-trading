#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RELAY_SCRIPT="${SCRIPT_DIR}/opencode-web-relay.sh"
SANDBOX_LAUNCHER="${SCRIPT_DIR}/opencode-sandbox.sh"

SANDBOX_VERSION="${OPENCODE_SANDBOX_VERSION:-2}"
SANDBOX_NAME="${OPENCODE_SANDBOX_NAME:-cynomi-opencode-v${SANDBOX_VERSION}}"

pick_random_port() {
  node -e "const net=require('net');const s=net.createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();});"
}

PORT="${OPENCODE_WEB_PORT:-}"
if [ -z "${PORT}" ]; then
  PORT="$(pick_random_port)"
fi

wait_for_sandbox() {
  local timeout_seconds="${1:-180}"
  local deadline

  deadline=$((SECONDS + timeout_seconds))

  while [ "${SECONDS}" -lt "${deadline}" ]; do
    if docker sandbox exec "${SANDBOX_NAME}" true >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done

  return 1
}

cleanup_sandbox_port() {
  if ! docker sandbox exec "${SANDBOX_NAME}" true >/dev/null 2>&1; then
    return 0
  fi

  docker sandbox exec "${SANDBOX_NAME}" sh -lc "
    pids=''
    if command -v lsof >/dev/null 2>&1; then
      pids=\$(lsof -tiTCP:${PORT} -sTCP:LISTEN 2>/dev/null || true)
    fi
    if [ -n \"\${pids}\" ]; then
      kill \${pids} >/dev/null 2>&1 || true
      sleep 1
      kill -9 \${pids} >/dev/null 2>&1 || true
    fi
    pkill -f \"opencode serve.*--port ${PORT}\" >/dev/null 2>&1 || true
  " >/dev/null 2>&1 || true
}

cleanup() {
  if [ -n "${SERVER_PID:-}" ]; then
    kill "${SERVER_PID}" >/dev/null 2>&1 || true
  fi

  if [ -n "${RELAY_PID:-}" ]; then
    kill "${RELAY_PID}" >/dev/null 2>&1 || true
  fi
}

trap cleanup EXIT INT TERM

cleanup_sandbox_port

FILTERED_ARGS=()
SKIP_NEXT=0
for arg in "$@"; do
  if [ "${SKIP_NEXT}" -eq 1 ]; then
    SKIP_NEXT=0
    continue
  fi

  case "${arg}" in
    serve|web)
      ;;
    --port)
      SKIP_NEXT=1
      ;;
    --port=*)
      ;;
    *)
      FILTERED_ARGS+=("${arg}")
      ;;
  esac
done

"${SANDBOX_LAUNCHER}" serve --port "${PORT}" "${FILTERED_ARGS[@]}" &
SERVER_PID=$!

if wait_for_sandbox 180; then
  socat "TCP-LISTEN:${PORT},fork,reuseaddr" "EXEC:${RELAY_SCRIPT} ${SANDBOX_NAME} ${PORT}" &
  RELAY_PID=$!
else
  echo "Sandbox ${SANDBOX_NAME} was not created in time." >&2
  exit 1
fi

wait "${SERVER_PID}"
