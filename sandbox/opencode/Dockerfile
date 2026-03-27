FROM docker/sandbox-templates:opencode

USER root

ENV NVM_VERSION=v0.40.3
ENV OPENCODE_NODE_VERSION=20.18.2
ENV GIT_AI_VERSION=v1.1.20
ENV NPM_CONFIG_PREFIX=

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    awscli \
    curl \
    jq \
    libasound2t64 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libx264-164 \
    libxkbcommon0 \
    libxrandr2 \
    netcat-openbsd \
    postgresql \
    postgresql-client \
    postgresql-postgis \
    socat \
    unzip

RUN set -eux; \
  arch="$(dpkg --print-architecture)"; \
  codename="$(. /etc/os-release && printf '%s' "${VERSION_CODENAME:-}")"; \
  if [ "${arch}" = "arm64" ] && [ "${codename}" = "questing" ]; then \
    curl -fsSL -o /tmp/libicu74_74.2-1ubuntu4_arm64.deb \
      https://old-releases.ubuntu.com/ubuntu/pool/main/i/icu/libicu74_74.2-1ubuntu4_arm64.deb; \
    curl -fsSL -o /tmp/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb \
      https://old-releases.ubuntu.com/ubuntu/pool/main/libx/libxml2/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb; \
    apt-get install -y /tmp/libicu74_74.2-1ubuntu4_arm64.deb /tmp/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb; \
    rm -f /tmp/libicu74_74.2-1ubuntu4_arm64.deb /tmp/libxml2_2.12.7+dfsg-3ubuntu0.3_arm64.deb; \
  fi

RUN set -eux; \
  arch="$(dpkg --print-architecture)"; \
  case "${arch}" in \
    amd64) git_ai_arch="x64" ;; \
    arm64) git_ai_arch="arm64" ;; \
    *) echo "Unsupported architecture for git-ai: ${arch}" >&2; exit 1 ;; \
  esac; \
  install_dir="/opt/git-ai/bin"; \
  mkdir -p "${install_dir}"; \
  curl -fsSL -o "${install_dir}/git-ai" "https://github.com/git-ai-project/git-ai/releases/download/${GIT_AI_VERSION}/git-ai-linux-${git_ai_arch}"; \
  chmod +x "${install_dir}/git-ai"; \
  ln -sfn "${install_dir}/git-ai" "${install_dir}/git"; \
  ln -sfn /usr/bin/git "${install_dir}/git-og"; \
  mkdir -p /home/agent/.git-ai /root/.git-ai; \
  printf '{\n  "git_path": "/usr/bin/git"\n}\n' > /root/.git-ai/config.json; \
  cp /root/.git-ai/config.json /home/agent/.git-ai/config.json; \
  chown -R agent:agent /home/agent/.git-ai

RUN set -eux; \
  PYTHON_BIN=""; \
  for PYTHON_VERSION in 3.11 3.12 3.10; do \
    if apt-get install -y --no-install-recommends "python${PYTHON_VERSION}" "python${PYTHON_VERSION}-venv"; then \
      PYTHON_BIN="/usr/bin/python${PYTHON_VERSION}"; \
      break; \
    fi; \
  done; \
  if [ -z "${PYTHON_BIN}" ]; then \
    PYTHON_SOURCE_VERSION="3.11.11"; \
    apt-get install -y --no-install-recommends \
      build-essential \
      libbz2-dev \
      libffi-dev \
      liblzma-dev \
      libreadline-dev \
      libsqlite3-dev \
      libssl-dev \
      tk-dev \
      wget \
      xz-utils \
      zlib1g-dev; \
    wget -qO /tmp/Python.tgz "https://www.python.org/ftp/python/${PYTHON_SOURCE_VERSION}/Python-${PYTHON_SOURCE_VERSION}.tgz"; \
    tar -xzf /tmp/Python.tgz -C /tmp; \
    cd "/tmp/Python-${PYTHON_SOURCE_VERSION}"; \
    ./configure --prefix=/opt/python3.11 --with-ensurepip=install; \
    make -j"$(nproc)"; \
    make altinstall; \
    PYTHON_BIN="/opt/python3.11/bin/python3.11"; \
    rm -rf "/tmp/Python-${PYTHON_SOURCE_VERSION}" /tmp/Python.tgz; \
  fi; \
  if [ -z "${PYTHON_BIN}" ]; then \
    echo "Failed to install a supported Python version (3.11/3.12/3.10)." >&2; \
    exit 1; \
  fi; \
  "${PYTHON_BIN}" -m ensurepip --upgrade || true; \
  printf '%s\n' '#!/usr/bin/env bash' 'exec /usr/local/bin/python -m pip "$@"' > /usr/local/bin/pip; \
  chmod +x /usr/local/bin/pip; \
  ln -sf /usr/local/bin/pip /usr/local/bin/pip3; \
  ln -sf "${PYTHON_BIN}" /usr/local/bin/python; \
  ln -sf "${PYTHON_BIN}" /usr/local/bin/python3; \
  rm -rf /var/lib/apt/lists/*

COPY patch-npm-reify-symlink.sh /usr/local/bin/patch-npm-reify-symlink.sh
RUN chmod +x /usr/local/bin/patch-npm-reify-symlink.sh

RUN mkdir -p /var/lib/opencode-bootstrap

COPY bootstrap-opencode.sh /usr/local/bin/bootstrap-opencode.sh
RUN chmod +x /usr/local/bin/bootstrap-opencode.sh

USER agent

ENV NVM_DIR=/home/agent/.nvm
ENV PATH=/opt/git-ai/bin:${NVM_DIR}/versions/node/v20.18.2/bin:${PATH}

RUN curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/install.sh" | bash \
  && bash -lc 'unset NPM_CONFIG_PREFIX && . "${NVM_DIR}/nvm.sh" && nvm install "${OPENCODE_NODE_VERSION}" && nvm alias default "${OPENCODE_NODE_VERSION}" && nvm use default'

RUN bash /usr/local/bin/patch-npm-reify-symlink.sh "${OPENCODE_NODE_VERSION}"

RUN printf '%s\n' \
  'unset NPM_CONFIG_PREFIX' \
  'unset ANTHROPIC_API_KEY OPENAI_API_KEY GOOGLE_GENERATIVE_AI_API_KEY AWS_ACCESS_KEY_ID GROQ_API_KEY' \
  'export NVM_DIR="$HOME/.nvm"' \
  '[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"' \
  'nvm use default >/dev/null 2>&1' >> /home/agent/.bashrc
