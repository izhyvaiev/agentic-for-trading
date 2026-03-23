FROM docker/sandbox-templates:opencode

USER root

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
