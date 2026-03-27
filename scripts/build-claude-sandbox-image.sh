#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENTIC_DIR="$(dirname "${SCRIPT_DIR}")"

IMAGE_TAG="${CLAUDE_SANDBOX_TEMPLATE:-cynomi/sandbox-claude:latest}"

cp "${AGENTIC_DIR}/sandbox/patch-npm-reify-symlink.sh" "${AGENTIC_DIR}/sandbox/claude/patch-npm-reify-symlink.sh"
trap 'rm -f "${AGENTIC_DIR}/sandbox/claude/patch-npm-reify-symlink.sh"' EXIT

docker build \
  -t "${IMAGE_TAG}" \
  -f "${AGENTIC_DIR}/sandbox/claude/Dockerfile" \
  "${AGENTIC_DIR}/sandbox/claude"
