# Use the official Node.js image as the build environment
FROM node:20-alpine AS builder

# Set the working directory
WORKDIR /app

# Install build tools (if there are native dependencies)
RUN apk add --no-cache python3 py3-pip py3-setuptools make g++ sqlite-dev

# Copy package-related files
COPY package*.json ./

# Configure the enterprise internal NPM source (if applicable)
# RUN npm config set registry http://your-internal-npm-registry

# Clean npm cache and remove any existing node_modules
RUN npm cache clean --force
RUN rm -rf node_modules package-lock.json

# Install dependencies with rebuild for current architecture
RUN npm install --omit=dev

# Force rebuild native modules for current architecture
RUN npm rebuild sqlite3

# Globally install PM2
RUN npm install -g pm2

# Copy the source code
COPY . .

# Build the application
RUN npm run build


# Production environment image, use a smaller base image
FROM node:20-alpine AS runner

# Set the working directory
WORKDIR /app

# Set the production environment variable
ENV NODE_ENV=production

# Install runtime dependencies including build tools for potential rebuilding
RUN apk add --no-cache sqlite-libs python3 make g++

# Add a non-root user
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# Copy package.json first
COPY --from=builder --chown=nextjs:nodejs /app/package*.json ./

# Copy node_modules
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules

# Rebuild sqlite3 in the target environment to ensure architecture compatibility
RUN npm rebuild sqlite3

# Copy the rest of the application
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/next.config.js ./

# Install PM2 globally in runner stage
RUN npm install -g pm2

# Switch to the non-root user
USER nextjs

# Expose the port
EXPOSE 3000

# Use PM2 to start the Next.js application
CMD ["pm2-runtime", "npm", "--", "start"]