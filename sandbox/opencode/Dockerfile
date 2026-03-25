FROM docker/sandbox-templates:opencode

USER root

ENV NVM_VERSION=v0.40.3
ENV OPENCODE_NODE_VERSION=20.18.2
ENV NPM_CONFIG_PREFIX=

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    awscli \
    curl \
    jq \
    netcat-openbsd \
    socat \
    unzip \
  && rm -rf /var/lib/apt/lists/*

RUN mkdir -p /var/lib/opencode-bootstrap

COPY bootstrap-opencode.sh /usr/local/bin/bootstrap-opencode.sh
RUN chmod +x /usr/local/bin/bootstrap-opencode.sh

USER agent

ENV NVM_DIR=/home/agent/.nvm
ENV PATH=${NVM_DIR}/versions/node/v20.18.2/bin:${PATH}

RUN curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/install.sh" | bash \
  && bash -lc 'unset NPM_CONFIG_PREFIX && . "${NVM_DIR}/nvm.sh" && nvm install "${OPENCODE_NODE_VERSION}" && nvm alias default "${OPENCODE_NODE_VERSION}" && nvm use default'

RUN printf '%s\n' \
  'unset NPM_CONFIG_PREFIX' \
  'unset ANTHROPIC_API_KEY OPENAI_API_KEY GOOGLE_GENERATIVE_AI_API_KEY AWS_ACCESS_KEY_ID GROQ_API_KEY' \
  'export NVM_DIR="$HOME/.nvm"' \
  '[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"' \
  'nvm use default >/dev/null 2>&1' >> /home/agent/.bashrc
