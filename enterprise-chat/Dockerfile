# ==============================
# Builder stage
# Build context: monorepo root (mate-chat) — paths mirror local layout so
# `file:../../../packages/agent-loop-sandbox` resolves correctly.
# ==============================
FROM node:22-alpine AS builder

RUN apk add --no-cache python3 py3-pip py3-setuptools make g++

WORKDIR /app/mate-chat

COPY packages/agent-loop-sandbox ./packages/agent-loop-sandbox

COPY enterprise-chat/server/package*.json ./enterprise-chat/server/
WORKDIR /app/mate-chat/enterprise-chat/server
RUN npm install --legacy-peer-deps

WORKDIR /app/mate-chat
COPY enterprise-chat/web-admin/package*.json ./enterprise-chat/web-admin/
WORKDIR /app/mate-chat/enterprise-chat/web-admin
RUN npm install

WORKDIR /app/mate-chat
COPY enterprise-chat/server/ ./enterprise-chat/server/
COPY enterprise-chat/web-admin/ ./enterprise-chat/web-admin/

RUN cd /app/mate-chat/enterprise-chat/web-admin && npm run build
RUN cd /app/mate-chat/enterprise-chat/server && npm run build
RUN cd /app/mate-chat/enterprise-chat/server && npm run prune

# ==============================
# Production stage
# ==============================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 enterprise

COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/package*.json ./server/
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/node_modules ./server/node_modules
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/dist ./server/dist
COPY --from=builder --chown=enterprise:nodejs /app/mate-chat/enterprise-chat/server/public ./server/public
COPY --chown=enterprise:nodejs enterprise-chat/server/docker-entrypoint.sh ./server/docker-entrypoint.sh
RUN chmod +x ./server/docker-entrypoint.sh

RUN mkdir -p /app/server/data && chown -R enterprise:nodejs /app/server/data

USER enterprise

EXPOSE 3000

ENTRYPOINT ["/app/server/docker-entrypoint.sh"]
CMD ["node", "server/dist/app.js"]
