# ==============================
# Builder stage
# ==============================
FROM node:22-alpine AS builder

WORKDIR /app

# Build deps (native modules like pg / sqlite can need python/gcc)
RUN apk add --no-cache python3 py3-pip py3-setuptools make g++

# Install server deps (devDependencies needed to compile TS + run esbuild)
COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm install --legacy-peer-deps

# Install admin web deps
WORKDIR /app
COPY web-admin/package*.json ./web-admin/
WORKDIR /app/web-admin
RUN npm install

# Copy source (excludes node_modules / dist / data via .dockerignore)
WORKDIR /app
COPY server/ ./server/
COPY web-admin/ ./web-admin/

# Build the admin web frontend first (outputs to server/public/admin)
RUN cd /app/web-admin && npm run build

# Compile the server bundle (esbuild) -> server/dist
RUN cd /app/server && npm run build

# Prune node_modules: keep only runtime-external modules (pg + transitive deps).
# Everything else is already bundled into dist/bundle.js by esbuild, so this
# dramatically shrinks the node_modules that gets copied into the final image.
RUN cd /app/server && npm run prune

# ==============================
# Production stage
# ==============================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Non-root user
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 enterprise

# Copy server runtime files (node_modules already pruned in the builder stage:
# only pg + transitive deps remain; all dev deps were removed)
COPY --from=builder --chown=enterprise:nodejs /app/server/package*.json ./server/
COPY --from=builder --chown=enterprise:nodejs /app/server/node_modules ./server/node_modules
COPY --from=builder --chown=enterprise:nodejs /app/server/dist ./server/dist
COPY --from=builder --chown=enterprise:nodejs /app/server/public ./server/public
COPY --chown=enterprise:nodejs server/docker-entrypoint.sh ./server/docker-entrypoint.sh
RUN chmod +x ./server/docker-entrypoint.sh

# Runtime data directory (uploads / projects / skills / mcp config)
RUN mkdir -p /app/server/data && chown -R enterprise:nodejs /app/server/data

USER enterprise

EXPOSE 3000

# Entrypoint runs the DB migration (schema sync + admin seeding) first —
# guarded by a PostgreSQL advisory lock so concurrent/rolling containers are
# safe — then execs the app server.
ENTRYPOINT ["/app/server/docker-entrypoint.sh"]
CMD ["node", "server/dist/app.js"]
