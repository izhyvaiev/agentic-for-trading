#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENTIC_DIR="$(dirname "${SCRIPT_DIR}")"
WORKSPACE_ROOT="$(dirname "${AGENTIC_DIR}")"
AGENTIC_ENV_FILE="${AGENTIC_DIR}/.env"

SANDBOX_VERSION="${OPENCODE_SANDBOX_VERSION:-2}"
SANDBOX_NAME="${OPENCODE_SANDBOX_NAME:-cynomi-opencode-v${SANDBOX_VERSION}}"
SANDBOX_TEMPLATE="${OPENCODE_SANDBOX_TEMPLATE:-cynomi/sandbox-opencode:latest}"
BUILD_IMAGE_SCRIPT="${SCRIPT_DIR}/build-opencode-sandbox-image.sh"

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
  EXTRA_WORKSPACES+=("${HOME}/.aws:ro")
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

BOOTSTRAP_ENV_FILE="$(mktemp)"

cleanup() {
  rm -f "${BOOTSTRAP_ENV_FILE}"
}

trap cleanup EXIT

cat > "${BOOTSTRAP_ENV_FILE}" <<EOF
WORKSPACE_ROOT=${WORKSPACE_ROOT}
AWS_MOUNT_DIR=${HOME}/.aws
CYNOMI_CODEARTIFACT_DOMAIN=$(read_config_value CYNOMI_CODEARTIFACT_DOMAIN)
CYNOMI_CODEARTIFACT_OWNER=$(read_config_value CYNOMI_CODEARTIFACT_OWNER)
CYNOMI_CODEARTIFACT_REPOSITORY=$(read_config_value CYNOMI_CODEARTIFACT_REPOSITORY)
CYNOMI_CODEARTIFACT_REGION=$(read_config_value CYNOMI_CODEARTIFACT_REGION)
CODEARTIFACT_DOMAIN=$(read_config_value CODEARTIFACT_DOMAIN)
CODEARTIFACT_DOMAIN_OWNER=$(read_config_value CODEARTIFACT_DOMAIN_OWNER)
CODEARTIFACT_REPOSITORY=$(read_config_value CODEARTIFACT_REPOSITORY)
AWS_REGION=$(read_config_value AWS_REGION)
AWS_DEFAULT_REGION=$(read_config_value AWS_DEFAULT_REGION)
EOF

AWS_PROFILE_VALUE="$(read_config_value AWS_PROFILE)"
if [ -n "${AWS_PROFILE_VALUE}" ]; then
  printf 'AWS_PROFILE=%s\n' "${AWS_PROFILE_VALUE}" >> "${BOOTSTRAP_ENV_FILE}"
fi

docker sandbox exec --env-file "${BOOTSTRAP_ENV_FILE}" "${SANDBOX_NAME}" /usr/local/bin/bootstrap-opencode.sh "$@"
