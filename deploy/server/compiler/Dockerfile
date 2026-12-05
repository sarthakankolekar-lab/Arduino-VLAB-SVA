FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Arduino CLI into /usr/local/bin
ARG ARDUINO_CLI_VERSION=1.6.0
RUN curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh \
    | BINDIR=/usr/local/bin sh -s "${ARDUINO_CLI_VERSION}" \
    && arduino-cli version

WORKDIR /app
COPY --chown=node:node arduinoCliCompiler.mjs compilerServer.mjs ./

# Pre-install arduino:avr core as non-root node user so /home/node/.arduino15 is ready
USER node
RUN arduino-cli core update-index \
    && arduino-cli core install arduino:avr@1.8.8

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4199 \
    COMPILER_MAX_CONCURRENT=1 \
    COMPILER_MAX_QUEUE=12

EXPOSE 4199

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4199) + '/api/compiler/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "compilerServer.mjs"]
