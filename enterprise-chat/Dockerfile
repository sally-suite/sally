# NOTE: the `# syntax=docker/dockerfile:1` directive is removed because
# docker.io is unreachable in some networks — the built-in BuildKit frontend
# also supports RUN --mount=type=cache below.
# Pin Node.js for security patches; override via: docker compose build --build-arg NODE_VERSION=...
ARG NODE_VERSION=26.12.1
# OfficeCLI (docx/xlsx/pptx CLI for agents): https://github.com/iOfficeAI/OfficeCLI
ARG OFFICECLI_VERSION=v1.0.158

# ==============================
# Builder stage
# Build context: monorepo root (mate-chat) — paths mirror local layout so
# `file:../../../packages/agent-loop-sandbox` resolves correctly.
# ==============================
FROM node:${NODE_VERSION}-alpine AS builder

# Cache-mount apk so repeated builds skip re-downloading build tools.
RUN --mount=type=cache,target=/var/cache/apk,sharing=locked \
    apk add --no-cache python3 py3-pip py3-setuptools make g++

WORKDIR /app/mate-chat

COPY packages/agent-loop-sandbox ./packages/agent-loop-sandbox
COPY packages/shell-sandbox ./packages/shell-sandbox

COPY enterprise-chat/server/package*.json ./enterprise-chat/server/
WORKDIR /app/mate-chat/enterprise-chat/server
# npm ci (lockfile-based, reproducible) + cache mount: dependencies are only
# re-downloaded when package-lock.json changes, not on every source edit.
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --legacy-peer-deps

WORKDIR /app/mate-chat
COPY enterprise-chat/web-admin/package*.json ./enterprise-chat/web-admin/
WORKDIR /app/mate-chat/enterprise-chat/web-admin
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci

WORKDIR /app/mate-chat
COPY enterprise-chat/docs-site/package*.json ./enterprise-chat/docs-site/
WORKDIR /app/mate-chat/enterprise-chat/docs-site
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci

WORKDIR /app/mate-chat
COPY enterprise-chat/server/ ./enterprise-chat/server/
COPY enterprise-chat/web-admin/ ./enterprise-chat/web-admin/
COPY enterprise-chat/docs-site/ ./enterprise-chat/docs-site/
# web-admin `npm run build` also builds VitePress → server/public/docs (no git in image).
RUN cd /app/mate-chat/enterprise-chat/web-admin && npm run build
RUN cd /app/mate-chat/enterprise-chat/server && npm run build
# Landlock exec helper (kernel-level FS confinement for the shell tool's
# full-access preset): plain C, no kernel headers needed (syscall numbers +
# structs are inlined). Emitted into dist/ so it ships with the runner stage.
RUN cd /app/mate-chat/enterprise-chat/server \
    && cc -O2 -Wall -o dist/landlock-exec landlock/landlock-exec.c
RUN cd /app/mate-chat/enterprise-chat/server && npm run prune

# ==============================
# Production stage
# ==============================
ARG NODE_VERSION=26.12.1
ARG OFFICECLI_VERSION=v1.0.158
FROM node:${NODE_VERSION}-alpine AS runner

ARG OFFICECLI_VERSION=v1.0.158

WORKDIR /app

ENV NODE_ENV=production

# OfficeCLI (.NET): needs ICU on Alpine for globalization.
# bash: the agent-loop shell tool spawns a Unix shell; Alpine's busybox /bin/sh
# alone breaks bash-specific syntax (and older builds failed with spawn ENOENT).
# python3 + pip: agent shell tooling may execute Python scripts; python exists
# only in the builder stage otherwise (node-gyp) and never reaches the runner.
RUN --mount=type=cache,target=/var/cache/apk,sharing=locked \
    apk add --no-cache curl icu-libs bash python3 py3-pip \
    && ARCH="$(uname -m)" \
    && case "$ARCH" in \
         x86_64) OARCH=x64 ;; \
         aarch64|arm64) OARCH=arm64 ;; \
         *) echo "unsupported arch for officecli: $ARCH" >&2; exit 1 ;; \
       esac \
    && curl -fsSL -o /usr/local/bin/officecli \
         "https://github.com/iOfficeAI/OfficeCLI/releases/download/${OFFICECLI_VERSION}/officecli-linux-alpine-${OARCH}" \
    && chmod 755 /usr/local/bin/officecli \
    && officecli --version \
    && apk del curl

# Pre-install common Python libraries for agent shell tooling:
# - Data analysis: numpy, matplotlib (installed via Alpine's precompiled
#   py3-* packages: no cp314 musllinux wheels exist on PyPI yet, and a
#   source build would need freetype/libpng/gcc), pandas via pip
# - Office documents: python-docx (Word), openpyxl/XlsxWriter (Excel),
#   python-pptx (PowerPoint)
# - PDF: pypdf, pdfplumber
# - Web/HTTP: requests, beautifulsoup4, lxml
# --break-system-packages: Alpine's python is PEP 668 "externally managed",
# so system-wide pip installs need this flag.
RUN --mount=type=cache,target=/var/cache/apk,sharing=locked \
    --mount=type=cache,target=/root/.cache/pip,sharing=locked \
    apk add --no-cache py3-numpy py3-matplotlib \
    && pip install --break-system-packages \
        pandas \
        python-docx openpyxl XlsxWriter python-pptx \
        pypdf pdfplumber \
        requests beautifulsoup4 lxml \
    && python3 -c "import numpy, pandas, matplotlib, docx, openpyxl, xlsxwriter, pptx, pypdf, pdfplumber, requests, bs4, lxml; print('python libs OK')"

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 enterprise

COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/package*.json ./server/
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/node_modules ./server/node_modules
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/dist ./server/dist
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/public ./server/public
COPY --chown=enterprise:nodejs enterprise-chat/server/docker-entrypoint.sh ./server/docker-entrypoint.sh
RUN chmod +x ./server/docker-entrypoint.sh

# Pre-bundled seed templates (config / skills), copied into DATA_DIR by
# docker-entrypoint.sh on first boot (existing files are never overwritten).
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/seed ./server/seed

RUN mkdir -p /app/server/data && chown -R enterprise:nodejs /app/server/data

USER enterprise

EXPOSE 3000

ENTRYPOINT ["/app/server/docker-entrypoint.sh"]
CMD ["node", "server/dist/app.js"]
