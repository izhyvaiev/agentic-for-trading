#!/usr/bin/env bash
set -euo pipefail

BOOTSTRAP_ROOT="${CLAUDE_BOOTSTRAP_ROOT:-${XDG_STATE_HOME:-$HOME/.local/state}/claude-bootstrap}"
NPM_STATE_DIR="${BOOTSTRAP_ROOT}/npm"
AWS_MOUNT_DIR="${AWS_MOUNT_DIR:-$HOME/.aws}"
SANDBOX_AWS_DIR="${HOME}/.aws"
CLAUDE_PERMISSION_HOOK_MOUNT_PATH="${CLAUDE_PERMISSION_HOOK_MOUNT_PATH:-}"
SANDBOX_CLAUDE_PERMISSION_HOOK_PATH="${HOME}/.claude-code-fast-permission-hook"
CLAUDE_PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$PWD}"
WORKSPACE_ROOT="${WORKSPACE_ROOT:-${CLAUDE_PROJECT_DIR}}"
POSTGRES_BIN_DIR=""
POSTGRES_DATA_DIR="${BOOTSTRAP_ROOT}/postgres14"
POSTGRES_LOG_FILE="${BOOTSTRAP_ROOT}/postgres14.log"

CODEARTIFACT_DOMAIN="${CYNOMI_CODEARTIFACT_DOMAIN:-cynomi}"
CODEARTIFACT_REPOSITORY="${CYNOMI_CODEARTIFACT_REPOSITORY:-cynomi-npm}"
CODEARTIFACT_NAMESPACE="${CYNOMI_CODEARTIFACT_NAMESPACE:-@cynomi}"
CODEARTIFACT_OWNER="${CYNOMI_CODEARTIFACT_OWNER:-${CODEARTIFACT_DOMAIN_OWNER:-}}"

mkdir -p "${BOOTSTRAP_ROOT}" "${NPM_STATE_DIR}"
chmod 700 "${BOOTSTRAP_ROOT}" "${NPM_STATE_DIR}"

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
  echo "nvm is not installed in the sandbox at ${NVM_DIR}. Rebuild the Claude sandbox image." >&2
  exit 1
fi

CLAUDE_NODE_BIN_DIR="${NVM_DIR}/versions/node/v${CLAUDE_NODE_VERSION}/bin"

prepend_node_path() {
  case ":${PATH}:" in
    *":${CLAUDE_NODE_BIN_DIR}:"*)
      PATH="${PATH//"${CLAUDE_NODE_BIN_DIR}:"/}"
      PATH="${PATH//":${CLAUDE_NODE_BIN_DIR}"/}"
      ;;
  esac
  export PATH="${CLAUDE_NODE_BIN_DIR}:${PATH}"
  export PLAYWRIGHT_NODEJS_PATH="${CLAUDE_NODE_BIN_DIR}/node"
}

read_db_connection_url_test() {
  local env_file="$1"
  local line
  local value=""

  if [ ! -f "${env_file}" ]; then
    return 1
  fi

  while IFS= read -r line || [ -n "${line}" ]; do
    case "${line}" in
      [[:space:]]*'#'*)
        continue
        ;;
    esac

    if [[ "${line}" =~ ^[[:space:]]*export[[:space:]]+DB_CONNECTION_URL_TEST= ]]; then
      value="${line#*=}"
    elif [[ "${line}" =~ ^[[:space:]]*DB_CONNECTION_URL_TEST= ]]; then
      value="${line#*=}"
    fi
  done < "${env_file}"

  if [ -z "${value}" ]; then
    return 1
  fi

  value="${value%$'\r'}"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"

  if [ "${#value}" -ge 2 ] && [ "${value:0:1}" = '"' ] && [ "${value: -1}" = '"' ]; then
    value="${value:1:${#value}-2}"
  elif [ "${#value}" -ge 2 ] && [ "${value:0:1}" = "'" ] && [ "${value: -1}" = "'" ]; then
    value="${value:1:${#value}-2}"
  fi

  printf '%s' "${value}"
}

PARSED_DB_NAME=""
PARSED_DB_USER=""
PARSED_DB_PASSWORD=""
PARSED_DB_PORT=""

parse_postgres_connection_url() {
  local url="$1"
  local without_scheme
  local authority
  local host_part
  local credentials
  local path

  PARSED_DB_NAME=""
  PARSED_DB_USER=""
  PARSED_DB_PASSWORD=""
  PARSED_DB_PORT=""

  case "${url}" in
    postgres://*|postgresql://*)
      ;;
    *)
      return 1
      ;;
  esac

  without_scheme="${url#*://}"
  authority="${without_scheme%%/*}"
  path="${without_scheme#*/}"

  if [ "${path}" = "${without_scheme}" ]; then
    return 1
  fi

  PARSED_DB_NAME="${path%%\?*}"
  PARSED_DB_NAME="${PARSED_DB_NAME%%#*}"
  if [ -z "${PARSED_DB_NAME}" ]; then
    return 1
  fi

  host_part="${authority}"
  if [[ "${authority}" == *@* ]]; then
    credentials="${authority%@*}"
    host_part="${authority#*@}"

    if [[ "${credentials}" == *:* ]]; then
      PARSED_DB_USER="${credentials%%:*}"
      PARSED_DB_PASSWORD="${credentials#*:}"
    fi
  fi

  if [[ "${host_part}" == *:* ]]; then
    PARSED_DB_PORT="${host_part##*:}"
    if [[ ! "${PARSED_DB_PORT}" =~ ^[0-9]+$ ]]; then
      PARSED_DB_PORT=""
    fi
  fi

  return 0
}

resolve_postgres_bin_dir() {
  local candidate

  if [ -d "/usr/lib/postgresql/14/bin" ] && [ -x "/usr/lib/postgresql/14/bin/postgres" ]; then
    POSTGRES_BIN_DIR="/usr/lib/postgresql/14/bin"
    return 0
  fi

  for candidate in /usr/lib/postgresql/*/bin; do
    if [ -x "${candidate}/postgres" ] && [ -x "${candidate}/pg_ctl" ] && [ -x "${candidate}/psql" ]; then
      POSTGRES_BIN_DIR="${candidate}"
    fi
  done

  [ -n "${POSTGRES_BIN_DIR}" ]
}

setup_local_postgres() {
  local directory
  local url
  local postgres_port="5432"
  local postgres_user=""
  local postgres_password=""
  local db_name
  local db_owner="agent"
  local -a db_names=()

  if [ ! -d "${WORKSPACE_ROOT}" ]; then
    return
  fi

  for directory in "${WORKSPACE_ROOT}"/*; do
    if [ ! -d "${directory}" ]; then
      continue
    fi

    url=""
    if [ -f "${directory}/.env" ]; then
      url="$(read_db_connection_url_test "${directory}/.env" || true)"
    fi

    if [ -z "${url}" ] && [ -f "${directory}/.development.env" ]; then
      url="$(read_db_connection_url_test "${directory}/.development.env" || true)"
    fi

    if [ -z "${url}" ] || ! parse_postgres_connection_url "${url}"; then
      continue
    fi

    db_names+=("${PARSED_DB_NAME}")
    if [ -z "${postgres_user}" ] && [ -n "${PARSED_DB_USER}" ] && [ -n "${PARSED_DB_PASSWORD}" ]; then
      postgres_user="${PARSED_DB_USER}"
      postgres_password="${PARSED_DB_PASSWORD}"
    fi

    if [ "${postgres_port}" = "5432" ] && [ -n "${PARSED_DB_PORT}" ]; then
      postgres_port="${PARSED_DB_PORT}"
    fi
  done

  if [ "${#db_names[@]}" -eq 0 ]; then
    return
  fi

  if ! resolve_postgres_bin_dir; then
    echo "Postgres binaries are not available in sandbox image." >&2
    return
  fi

  mkdir -p "${POSTGRES_DATA_DIR}"

  if [ ! -f "${POSTGRES_DATA_DIR}/PG_VERSION" ]; then
    "${POSTGRES_BIN_DIR}/initdb" -D "${POSTGRES_DATA_DIR}" --auth-local trust --auth-host trust >/dev/null
  fi

  if ! "${POSTGRES_BIN_DIR}/pg_isready" -h 127.0.0.1 -p "${postgres_port}" >/dev/null 2>&1; then
    "${POSTGRES_BIN_DIR}/pg_ctl" -D "${POSTGRES_DATA_DIR}" -l "${POSTGRES_LOG_FILE}" -o "-h 127.0.0.1 -p ${postgres_port} -k ${POSTGRES_DATA_DIR}" start >/dev/null
  fi

  if [ -n "${postgres_user}" ] && [ -n "${postgres_password}" ]; then
    db_owner="${postgres_user}"
    "${POSTGRES_BIN_DIR}/psql" -h 127.0.0.1 -p "${postgres_port}" -d postgres -v ON_ERROR_STOP=1 -v db_user="${postgres_user}" -v db_password="${postgres_password}" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'db_user', :'db_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'db_user')\gexec
SELECT format('ALTER ROLE %I LOGIN PASSWORD %L', :'db_user', :'db_password')\gexec
SQL
  fi

  for db_name in "${db_names[@]}"; do
    "${POSTGRES_BIN_DIR}/psql" -h 127.0.0.1 -p "${postgres_port}" -d postgres -v ON_ERROR_STOP=1 -v db_name="${db_name}" -v db_owner="${db_owner}" <<'SQL'
SELECT format('CREATE DATABASE %I OWNER %I', :'db_name', :'db_owner')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db_name')\gexec
SQL
    "${POSTGRES_BIN_DIR}/psql" -h 127.0.0.1 -p "${postgres_port}" -d "${db_name}" -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS postgis;' >/dev/null
  done
}

unset NPM_CONFIG_PREFIX || true
. "${NVM_DIR}/nvm.sh"
nvm use "${CLAUDE_NODE_VERSION}" >/dev/null
prepend_node_path


if [ "$(node -v)" != "v${CLAUDE_NODE_VERSION}" ]; then
  echo "Expected node v${CLAUDE_NODE_VERSION} via nvm, got $(node -v)." >&2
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

if [ -n "${AWS_PROFILE:-}" ] && ! aws configure get region --profile "${AWS_PROFILE}" >/dev/null 2>&1; then
  echo "AWS profile '${AWS_PROFILE}' is not ready inside the sandbox. Run 'aws sso login --profile ${AWS_PROFILE}' on the host, or unset AWS_PROFILE so the default AWS config is used." >&2
  exit 1
fi

if [ -n "${AWS_PROFILE:-}" ]; then
  export AWS_PROFILE
else
  unset AWS_PROFILE || true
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

if [ -n "${CODEARTIFACT_OWNER}" ]; then
  CODEARTIFACT_LOGIN_ARGS+=(--domain-owner "${CODEARTIFACT_OWNER}")
fi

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
  export AWS_REGION="${CODEARTIFACT_REGION}"
  export AWS_DEFAULT_REGION="${CODEARTIFACT_REGION}"
fi

if ! aws "${CODEARTIFACT_LOGIN_ARGS[@]}" >/dev/null; then
  if [ -n "${AWS_PROFILE:-}" ]; then
    echo "CodeArtifact login failed for AWS profile '${AWS_PROFILE}'. Verify the mounted ~/.aws SSO session with 'aws sso login --profile ${AWS_PROFILE}' on the host." >&2
  else
    echo "CodeArtifact login failed using the default AWS config from the mounted ~/.aws directory. Verify your host AWS SSO session with 'aws sso login'." >&2
  fi
  exit 1
fi

npm install -g --silent --force @cynomi/claude-code-fast-permission-hook

CLAUDE_SETTINGS_PATH="${HOME}/.claude/settings.json"
mkdir -p "$(dirname "${CLAUDE_SETTINGS_PATH}")"

node - "${CLAUDE_SETTINGS_PATH}" <<'NODE'
const fs = require("node:fs");

const settingsPath = process.argv[2];
let settings = {};

if (fs.existsSync(settingsPath)) {
  try {
    settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
  } catch {
    settings = {};
  }
}

if (typeof settings !== "object" || settings === null || Array.isArray(settings)) {
  settings = {};
}

if (typeof settings.hooks !== "object" || settings.hooks === null || Array.isArray(settings.hooks)) {
  settings.hooks = {};
}

settings.hooks.PermissionRequest = [
  {
    matcher: "*",
    hooks: [
      {
        type: "command",
        command: "cf-approve permission",
      },
    ],
  },
];

fs.writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
NODE

if [ -d "${CLAUDE_PROJECT_DIR}" ]; then
  cd "${CLAUDE_PROJECT_DIR}"
fi

if [ -f .env ]; then
  set -a
  . ./.env 2>/dev/null || true
  set +a
fi

setup_local_postgres

prepend_node_path

CLAUDE_BIN="$(command -v claude)"

if [ -t 1 ]; then
  clear
fi

exec "${CLAUDE_BIN}" "$@"
