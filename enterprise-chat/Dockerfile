# ==============================
# Builder stage
# ==============================
FROM node:20-alpine AS builder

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

# ==============================
# Production stage
# ==============================
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Non-root user
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 enterprise

# Copy server runtime files
COPY --from=builder --chown=enterprise:nodejs /app/server/package*.json ./server/
COPY --from=builder --chown=enterprise:nodejs /app/server/node_modules ./server/node_modules
COPY --from=builder --chown=enterprise:nodejs /app/server/dist ./server/dist
COPY --from=builder --chown=enterprise:nodejs /app/server/public ./server/public

# Remove dev-only dependencies (esbuild, tsx, typescript, pm2, ...)
RUN cd /app/server && npm prune --omit=dev

# Runtime data directory (uploads / projects / skills / mcp config)
RUN mkdir -p /app/server/data && chown -R enterprise:nodejs /app/server/data

USER enterprise

EXPOSE 3000

CMD ["node", "server/dist/app.js"]
