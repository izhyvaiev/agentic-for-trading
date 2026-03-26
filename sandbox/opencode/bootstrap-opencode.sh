#!/usr/bin/env bash
set -euo pipefail

BOOTSTRAP_ROOT="${OPENCODE_BOOTSTRAP_ROOT:-${XDG_STATE_HOME:-$HOME/.local/state}/opencode-bootstrap}"
NPM_STATE_DIR="${BOOTSTRAP_ROOT}/npm"
AWS_MOUNT_DIR="${AWS_MOUNT_DIR:-$HOME/.aws}"
SANDBOX_AWS_DIR="${HOME}/.aws"
OPENCODE_MOUNT_DIR="${OPENCODE_MOUNT_DIR:-}"
SANDBOX_OPENCODE_STATE_DIR="${HOME}/.local/share/opencode"
SANDBOX_OPENCODE_AUTH_FILE_PATH="${SANDBOX_OPENCODE_STATE_DIR}/auth.json"
OPENCODE_AUTH_FILE_MOUNT_PATH="${OPENCODE_MOUNT_DIR}/auth.json"
CLAUDE_PERMISSION_HOOK_MOUNT_PATH="${CLAUDE_PERMISSION_HOOK_MOUNT_PATH:-}"
SANDBOX_CLAUDE_PERMISSION_HOOK_PATH="${HOME}/.claude-code-fast-permission-hook"
OPENCODE_PROJECT_DIR="${OPENCODE_PROJECT_DIR:-$PWD}"

install_playwright_questing_compat_deps() {
  if ! command -v apt-get >/dev/null 2>&1; then
    return 0
  fi

  local sudo_cmd=""
  if [ "$(id -u)" -ne 0 ]; then
    sudo_cmd="sudo"
  fi

  local arch
  arch="$(dpkg --print-architecture 2>/dev/null || uname -m)"
  if [ "${arch}" != "arm64" ] && [ "${arch}" != "aarch64" ]; then
    return 0
  fi

  local codename=""
  if [ -r /etc/os-release ]; then
    codename="$(. /etc/os-release && printf '%s' "${VERSION_CODENAME:-}")"
  fi

  if [ "${codename}" != "questing" ]; then
    return 0
  fi

  ${sudo_cmd} apt-get update
  ${sudo_cmd} apt-get install -y wget libx264-164

  if ! dpkg -s libicu74 >/dev/null 2>&1; then
    wget -q -O /tmp/libicu74_74.2-1ubuntu4_arm64.deb \
      https://old-releases.ubuntu.com/ubuntu/pool/main/i/icu/libicu74_74.2-1ubuntu4_arm64.deb
  fi

  if ! dpkg -s libxml2 >/dev/null 2>&1; then
    wget -q -O /tmp/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb \
      https://old-releases.ubuntu.com/ubuntu/pool/main/libx/libxml2/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb
  fi

  if [ -f /tmp/libicu74_74.2-1ubuntu4_arm64.deb ] || [ -f /tmp/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb ]; then
    ${sudo_cmd} apt-get install -y /tmp/libicu74_74.2-1ubuntu4_arm64.deb /tmp/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb
  fi
}

CODEARTIFACT_DOMAIN="${CYNOMI_CODEARTIFACT_DOMAIN:-cynomi}"
CODEARTIFACT_REPOSITORY="${CYNOMI_CODEARTIFACT_REPOSITORY:-cynomi-npm}"
CODEARTIFACT_NAMESPACE="${CYNOMI_CODEARTIFACT_NAMESPACE:-@cynomi}"
CODEARTIFACT_OWNER="${CYNOMI_CODEARTIFACT_OWNER:-${CODEARTIFACT_DOMAIN_OWNER:-}}"

mkdir -p "${BOOTSTRAP_ROOT}" "${NPM_STATE_DIR}"
chmod 700 "${BOOTSTRAP_ROOT}" "${NPM_STATE_DIR}"

mkdir -p "$(dirname "${SANDBOX_OPENCODE_STATE_DIR}")"
if [ -L "${SANDBOX_OPENCODE_STATE_DIR}" ]; then
  rm -f "${SANDBOX_OPENCODE_STATE_DIR}"
fi
mkdir -p "${SANDBOX_OPENCODE_STATE_DIR}"

if [ -n "${OPENCODE_MOUNT_DIR}" ] && [ -f "${OPENCODE_AUTH_FILE_MOUNT_PATH}" ]; then
  ln -sfn "${OPENCODE_AUTH_FILE_MOUNT_PATH}" "${SANDBOX_OPENCODE_AUTH_FILE_PATH}"
fi

resolve_claude_permission_hook_mount_path() {
  local candidate

  for candidate in \
    "${CLAUDE_PERMISSION_HOOK_MOUNT_PATH}" \
    "/workspace/.claude-code-fast-permission-hook" \
    "/workspaces/.claude-code-fast-permission-hook" \
    "/mnt/workspaces/.claude-code-fast-permission-hook"; do
    if [ -n "${candidate}" ] && [ -e "${candidate}" ]; then
      printf '%s' "${candidate}"
      return 0
    fi
  done

  return 1
}

if RESOLVED_CLAUDE_PERMISSION_HOOK_MOUNT_PATH="$(resolve_claude_permission_hook_mount_path)"; then
  if [ -e "${SANDBOX_CLAUDE_PERMISSION_HOOK_PATH}" ] && [ ! -L "${SANDBOX_CLAUDE_PERMISSION_HOOK_PATH}" ]; then
    SANDBOX_CLAUDE_PERMISSION_HOOK_BACKUP_PATH="${BOOTSTRAP_ROOT}/claude-permission-hook-backup"
    if [ ! -e "${SANDBOX_CLAUDE_PERMISSION_HOOK_BACKUP_PATH}" ]; then
      mv "${SANDBOX_CLAUDE_PERMISSION_HOOK_PATH}" "${SANDBOX_CLAUDE_PERMISSION_HOOK_BACKUP_PATH}"
    else
      rm -rf "${SANDBOX_CLAUDE_PERMISSION_HOOK_PATH}"
    fi
  fi

  ln -sfn "${RESOLVED_CLAUDE_PERMISSION_HOOK_MOUNT_PATH}" "${SANDBOX_CLAUDE_PERMISSION_HOOK_PATH}"
fi

#export NPM_CONFIG_USERCONFIG="${NPM_STATE_DIR}/.npmrc"

if [ ! -s "${NVM_DIR}/nvm.sh" ]; then
  echo "nvm is not installed in the sandbox at ${NVM_DIR}. Rebuild the OpenCode sandbox image." >&2
  exit 1
fi

unset NPM_CONFIG_PREFIX || true
. "${NVM_DIR}/nvm.sh"
nvm use "${OPENCODE_NODE_VERSION}" >/dev/null

if [ "$(node -v)" != "v${OPENCODE_NODE_VERSION}" ]; then
  echo "Expected node v${OPENCODE_NODE_VERSION} via nvm, got $(node -v)." >&2
  exit 1
fi

if [ ! -r "${AWS_MOUNT_DIR}/config" ] || [ ! -d "${AWS_MOUNT_DIR}/sso/cache" ]; then
  echo "Missing AWS SSO files in sandbox mount. Run aws sso login on host and mount ~/.aws as read-only." >&2
  exit 1
fi
mkdir -p "${SANDBOX_AWS_DIR}"
ln -sfn "${AWS_MOUNT_DIR}/config" "${SANDBOX_AWS_DIR}/config"
ln -sfn "${AWS_MOUNT_DIR}/sso" "${SANDBOX_AWS_DIR}/sso"

export AWS_CONFIG_FILE="${SANDBOX_AWS_DIR}/config"

if [ -f "${AWS_MOUNT_DIR}/credentials" ]; then
  ln -sfn "${AWS_MOUNT_DIR}/credentials" "${SANDBOX_AWS_DIR}/credentials"
  export AWS_SHARED_CREDENTIALS_FILE="${SANDBOX_AWS_DIR}/credentials"
fi

unset ANTHROPIC_API_KEY OPENAI_API_KEY GOOGLE_GENERATIVE_AI_API_KEY AWS_ACCESS_KEY_ID GROQ_API_KEY || true
unset AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_SECURITY_TOKEN AWS_SESSION_EXPIRATION || true

if [ -n "${AWS_PROFILE:-}" ]; then
  export AWS_PROFILE
else
  unset AWS_PROFILE || true
fi

if [ -n "${AWS_PROFILE:-}" ] && ! aws configure get region --profile "${AWS_PROFILE}" >/dev/null 2>&1; then
  echo "AWS profile '${AWS_PROFILE}' is not ready inside the sandbox. Run 'aws sso login --profile ${AWS_PROFILE}' on the host, or unset AWS_PROFILE so the default AWS config is used." >&2
  exit 1
fi

CODEARTIFACT_LOGIN_ARGS=(
  codeartifact
  login
  --tool
  npm
  --repository
  "${CODEARTIFACT_REPOSITORY}"
  --domain
  "${CODEARTIFACT_DOMAIN}"
  --namespace
  "${CODEARTIFACT_NAMESPACE}"
)

CODEARTIFACT_REGION="${CYNOMI_CODEARTIFACT_REGION:-${AWS_REGION:-${AWS_DEFAULT_REGION:-}}}"

if [ -z "${CODEARTIFACT_REGION}" ]; then
  if [ -n "${AWS_PROFILE:-}" ]; then
    CODEARTIFACT_REGION="$(aws configure get region --profile "${AWS_PROFILE}" 2>/dev/null || true)"
  fi

  if [ -z "${CODEARTIFACT_REGION}" ]; then
    CODEARTIFACT_REGION="$(aws configure get region 2>/dev/null || true)"
  fi
fi

if [ -n "${CODEARTIFACT_REGION}" ]; then
  CODEARTIFACT_LOGIN_ARGS+=(--region "${CODEARTIFACT_REGION}")
fi

if ! aws "${CODEARTIFACT_LOGIN_ARGS[@]}" >/dev/null; then
  if [ -n "${AWS_PROFILE:-}" ]; then
    echo "CodeArtifact login failed for AWS profile '${AWS_PROFILE}'. Verify the mounted ~/.aws SSO session with 'aws sso login --profile ${AWS_PROFILE}' on the host." >&2
  else
    echo "CodeArtifact login failed using the default AWS config from the mounted ~/.aws directory. Verify your host AWS SSO session with 'aws sso login'." >&2
  fi
  exit 1
fi

npm install -g --silent --force @cynomi/opencode-linux @cynomi/claude-code-fast-permission-hook

if [ -d "${OPENCODE_PROJECT_DIR}" ]; then
  cd "${OPENCODE_PROJECT_DIR}"
fi

if [ -f .env ]; then
  set -a
  . ./.env 2>/dev/null || true
  set +a
fi

install_playwright_questing_compat_deps

OPENCODE_BIN="$(command -v opencode)"
exec "${OPENCODE_BIN}" "$@"
