#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENTIC_DIR="$(dirname "${SCRIPT_DIR}")"

IMAGE_TAG="${OPENCODE_SANDBOX_TEMPLATE:-cynomi/sandbox-opencode:latest}"

docker build \
  -t "${IMAGE_TAG}" \
  -f "${AGENTIC_DIR}/sandbox/opencode/Dockerfile" \
  "${AGENTIC_DIR}/sandbox/opencode"
