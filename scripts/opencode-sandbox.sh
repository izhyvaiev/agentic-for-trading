#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENTIC_DIR="$(dirname "${SCRIPT_DIR}")"
WORKSPACE_ROOT="$(dirname "${AGENTIC_DIR}")"
AGENTIC_ENV_FILE="${AGENTIC_DIR}/.env"
INVOCATION_DIR="$(pwd)"

SANDBOX_VERSION="${OPENCODE_SANDBOX_VERSION:-2}"
SANDBOX_NAME="${OPENCODE_SANDBOX_NAME:-cynomi-opencode-v${SANDBOX_VERSION}}"
SANDBOX_TEMPLATE="${OPENCODE_SANDBOX_TEMPLATE:-cynomi/sandbox-opencode:latest}"
OPENCODE_NODE_VERSION="${OPENCODE_NODE_VERSION:-20.18.2}"
BUILD_IMAGE_SCRIPT="${SCRIPT_DIR}/build-opencode-sandbox-image.sh"
MCP_HOST_PORTS=(8085 8747 8757 8767 8777 8787 8797)
HOST_POSTGRES_PORT="${HOST_POSTGRES_PORT:-5432}"
SANDBOX_POSTGRES_PORT="${SANDBOX_POSTGRES_PORT:-5432}"

wait_for_sandbox() {
  local attempts=0

  while [ "${attempts}" -lt 60 ]; do
    if docker sandbox exec "${SANDBOX_NAME}" true >/dev/null 2>&1; then
      return 0
    fi
    attempts=$((attempts + 1))
    sleep 1
  done

  echo "Sandbox ${SANDBOX_NAME} did not become ready in time." >&2
  return 1
}

read_config_value() {
  local key="$1"

  if [ -n "${!key:-}" ]; then
    printf '%s' "${!key}"
    return 0
  fi

  if [ ! -f "${AGENTIC_ENV_FILE}" ]; then
    return 0
  fi

  while IFS= read -r line; do
    case "${line}" in
      "${key}="*)
        printf '%s' "${line#*=}"
        return 0
        ;;
    esac
  done < "${AGENTIC_ENV_FILE}"
}

EXTRA_WORKSPACES=()

if [ -d "${HOME}/.aws" ]; then
  EXTRA_WORKSPACES+=("${HOME}/.aws")
fi

if [ -e "${HOME}/.claude-code-fast-permission-hook" ]; then
  EXTRA_WORKSPACES+=("${HOME}/.claude-code-fast-permission-hook")
fi

if [ -d "${HOME}/.local/share/opencode" ]; then
  EXTRA_WORKSPACES+=("${HOME}/.local/share/opencode:ro")
fi

if ! docker sandbox ls --json | grep -q "${SANDBOX_NAME}"; then
  "${BUILD_IMAGE_SCRIPT}"
  docker sandbox create \
    --name "${SANDBOX_NAME}" \
    -t "${SANDBOX_TEMPLATE}" \
    opencode \
    "${WORKSPACE_ROOT}" \
    "${EXTRA_WORKSPACES[@]}"
fi

wait_for_sandbox

PROXY_POLICY_ARGS=(
  --allow-cidr "::1/128"
  --allow-host "dashboard.release.int.cynomi.com:443"
  --allow-host "dashboard.develop.int.cynomi.com:443"
  --allow-host "dashboard.preprod.int.eu2.cynomi.com:443"
)
for mcp_port in "${MCP_HOST_PORTS[@]}"; do
  PROXY_POLICY_ARGS+=(--allow-host "localhost:${mcp_port}")
done
PROXY_POLICY_ARGS+=(--allow-host "localhost:${HOST_POSTGRES_PORT}")
docker sandbox network proxy "${SANDBOX_NAME}" "${PROXY_POLICY_ARGS[@]}" >/dev/null

BOOTSTRAP_ENV_FILE="$(mktemp)"

cleanup() {
  rm -f "${BOOTSTRAP_ENV_FILE}"
}

trap cleanup EXIT

cat > "${BOOTSTRAP_ENV_FILE}" <<EOF
WORKSPACE_ROOT=${WORKSPACE_ROOT}
OPENCODE_PROJECT_DIR=${INVOCATION_DIR}
AWS_MOUNT_DIR=${HOME}/.aws
OPENCODE_MOUNT_DIR=${HOME}/.local/share/opencode
CLAUDE_PERMISSION_HOOK_MOUNT_PATH=${HOME}/.claude-code-fast-permission-hook
CYNOMI_CODEARTIFACT_DOMAIN=$(read_config_value CYNOMI_CODEARTIFACT_DOMAIN)
CYNOMI_CODEARTIFACT_OWNER=$(read_config_value CYNOMI_CODEARTIFACT_OWNER)
CYNOMI_CODEARTIFACT_REPOSITORY=$(read_config_value CYNOMI_CODEARTIFACT_REPOSITORY)
CYNOMI_CODEARTIFACT_REGION=$(read_config_value CYNOMI_CODEARTIFACT_REGION)
CODEARTIFACT_DOMAIN=$(read_config_value CODEARTIFACT_DOMAIN)
CODEARTIFACT_DOMAIN_OWNER=$(read_config_value CODEARTIFACT_DOMAIN_OWNER)
CODEARTIFACT_REPOSITORY=$(read_config_value CODEARTIFACT_REPOSITORY)
AWS_REGION=$(read_config_value AWS_REGION)
AWS_DEFAULT_REGION=$(read_config_value AWS_DEFAULT_REGION)
PLAYWRIGHT_NODEJS_PATH=/home/agent/.nvm/versions/node/v${OPENCODE_NODE_VERSION}/bin/node
HOST_POSTGRES_PORT=${HOST_POSTGRES_PORT}
SANDBOX_POSTGRES_PORT=${SANDBOX_POSTGRES_PORT}
EOF

AWS_PROFILE_VALUE="$(read_config_value AWS_PROFILE)"
if [ -n "${AWS_PROFILE_VALUE}" ]; then
  printf 'AWS_PROFILE=%s\n' "${AWS_PROFILE_VALUE}" >> "${BOOTSTRAP_ENV_FILE}"
fi

if [ -t 0 ] && [ -t 1 ]; then
  docker sandbox exec -i -t --env-file "${BOOTSTRAP_ENV_FILE}" "${SANDBOX_NAME}" /usr/local/bin/bootstrap-opencode.sh "$@"
else
  docker sandbox exec --env-file "${BOOTSTRAP_ENV_FILE}" "${SANDBOX_NAME}" /usr/local/bin/bootstrap-opencode.sh "$@"
fi
