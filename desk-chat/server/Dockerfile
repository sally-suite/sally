# ==============================
# Builder stage
# ==============================
FROM node:20-alpine AS builder

WORKDIR /app

# 安装构建依赖
RUN apk add --no-cache python3 py3-pip py3-setuptools make g++ sqlite-dev

# 复制 package 文件
COPY package*.json ./

# 安装生产依赖
RUN npm install --legacy-peer-deps --omit=dev

# 复制源码
COPY . .

# 确保 sqlite3 在当前环境下正确编译
RUN npm rebuild sqlite3 --build-from-source

# 构建应用
RUN npm run build

# ==============================
# Production stage
# ==============================
FROM node:20-alpine AS runner

WORKDIR /app

# 设置生产环境变量
ENV NODE_ENV=production

# 安装 runtime 依赖
RUN apk add --no-cache sqlite-libs

# 添加非 root 用户
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# 拷贝 package.json 和已经编译好的 node_modules
COPY --from=builder --chown=nextjs:nodejs /app/package*.json ./
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules

# 拷贝构建产物
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/next.config.js ./

# 安装 PM2 仅在生产阶段
RUN npm install -g pm2

# 切换到非 root 用户
USER nextjs

# 暴露端口
EXPOSE 3000

# 启动应用
CMD ["pm2-runtime", "npm", "--", "start"]
