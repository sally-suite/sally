# 部署指南

本文说明**客户/实施人员**在拿到仓库代码后，如何用 Docker Hub 已发布镜像把 Sally Enterprise 跑起来。

## 代码在哪里、在哪个目录执行？

Sally Enterprise 的 Docker 编排文件在 **`enterprise-chat/` 目录**，不在**仓库根目录**（clone 下来的那一层；文件夹叫什么由你的仓库名决定，与本文无关）。

```text
<仓库根目录>/                 ← git clone 后进入的顶层目录
├── packages/                 ← 依赖包，仅拉镜像部署时不必关心
├── sally-chat/               ← 仅源码构建镜像时才参与
└── enterprise-chat/          ← ★ 所有 docker compose 命令在这里执行
    ├── .env.example          ← 复制为 .env
    ├── docker-compose.yml    ← 在线部署主文件（app + postgres + redis + nginx）
    ├── docker-compose.onlyoffice.yml
    ├── nginx.conf
    ├── Dockerfile            ← 仅 `docker compose up --build` 时用
    ├── release/              ← 离线交付包（另一套 compose，见下文）
    └── docs-site/            ← 文档源码
```

::: warning 不要进错目录
在**仓库根目录**（与 `enterprise-chat` 同级的那一层）执行 `docker compose` **没有**企业版 compose 文件，会失败。请先 `cd enterprise-chat`（或 `cd <克隆路径>/enterprise-chat`）。
:::

## Docker Hub 镜像

应用镜像已发布到：

**[sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise)**

| 项 | 说明 |
| --- | --- |
| 仓库名 | `sallysuite/sally-enterprise` |
| 标签 | 如 `latest`、`v1.1.12`（以 Hub 上实际 tag 为准） |
| 架构 | 已发布镜像多为 **`linux/amd64`**；ARM 需源码构建或 arm64 离线包 |
| 谁在 push | **发版方**维护者执行 `docker push sallysuite/sally-enterprise:<tag>`；**使用者只 pull，不 push** |

在 `.env` 里用变量指定要拉的版本（`.env.example` 默认已写好）：

```properties
SALLY_IMAGE=sallysuite/sally-enterprise:latest
# 生产建议固定版本，例如：
# SALLY_IMAGE=sallysuite/sally-enterprise:v1.1.12
```

`docker-compose.yml` 里 `app`（及可选 `relay` profile）服务使用 `${SALLY_IMAGE}`；**postgres / redis / nginx** 仍从 Docker Hub 拉官方镜像，与应用镜像无关。

## 环境要求

| 项 | 说明 |
| --- | --- |
| Docker | Docker Engine + Compose v2（`docker compose version` 可用） |
| 硬件 | 建议 4 核 / 8 GB 内存 / 40 GB 磁盘（含 OnlyOffice 时） |
| 端口 | `.env` 中 `PORT`，默认 **3000**（映射到 compose 内 **nginx** 入口） |
| 网络（在线） | 能访问 Docker Hub，拉 `sallysuite/sally-enterprise` 及 `postgres` / `redis` / `nginx` 等 |

## 方式一：Hub 镜像直接跑起来（推荐）

适合：拿到 git 仓库或交付目录，**有外网**，不想本地编译镜像。

### 1. 进入目录并准备配置

```bash
cd enterprise-chat
cp .env.example .env
```

用编辑器修改 `.env`，**至少**改以下项（生产勿留默认值）：

| 变量 | 作用 |
| --- | --- |
| `POSTGRES_PASSWORD` | 数据库密码 |
| `JWT_SECRET` | JWT 签名，可用 `openssl rand -hex 32` 生成 |
| `ADMIN_EMAILS` | 初始管理员邮箱 |
| `ADMIN_PASSWORD` | 初始管理员密码 |
| `SALLY_IMAGE` | 要拉的镜像 tag（见上节） |

可选：`PORT`、`DOMAIN_NAME`（对外 URL，插件 manifest 会用到）、`ENABLE_REGIST`。

### 2. 拉镜像并启动

```bash
# 拉取 compose 中声明的所有镜像（app + db + redis + nginx）
docker compose pull

# 启动：必须用 --no-build，避免回退到本地 Dockerfile 构建
docker compose up -d --no-build
```

只拉应用镜像也可以（其余服务在 `up` 时仍会拉 postgres/redis/nginx，但建议第一次执行 `docker compose pull` 一次性拉全）：

```bash
docker compose pull app
docker compose up -d --no-build
```

### 3. 验证与访问

```bash
docker compose ps
curl -fsS http://127.0.0.1:3000/health
docker compose logs -f app
```

浏览器（将主机名换成你的服务器 IP 或域名）：

| 地址 | 说明 |
| --- | --- |
| `http://<主机>:3000/` | 产品入口（无需登录） |
| `http://<主机>:3000/docs/` | 使用文档 |
| `http://<主机>:3000/chat` | 用户工作台 |
| `http://<主机>:3000/admin` | 管理后台（`.env` 中的管理员账号） |

首次启动会自动跑数据库迁移，并创建 `ADMIN_EMAILS` / `ADMIN_PASSWORD` 对应管理员。

### 4. 为什么必须 `--no-build`

`docker-compose.yml` 里 `app` 同时配置了 **`build:`** 和 **`image: ${SALLY_IMAGE}`**。若执行 `docker compose up -d` 且不加 `--no-build`，在本地没有对应镜像或拉取失败时，Compose 可能**改用 Dockerfile 从整仓源码构建**，而不是用 Hub 上的 `sallysuite/sally-enterprise`。

**在线用已发布镜像时，请固定使用：**

```bash
docker compose pull
docker compose up -d --no-build
```

### 5. 日常运维

```bash
cd enterprise-chat

# 停止（保留数据卷）
docker compose down

# 查看日志
docker compose logs -f app

# 升级应用镜像
# 1) 修改 .env 中 SALLY_IMAGE  或保持 latest 后 pull
docker compose pull app
docker compose up -d --no-build
```

数据持久化在 Docker 卷 **`app-data`**、**`pg-data`**、**`redis-data`** 中，升级镜像不会自动清空。

## 方式二：Docker + OnlyOffice（在线协同编辑）

需要 Word / Excel / PPT 在线编辑时，在方式一基础上叠加第二个 compose 文件：

```bash
cd enterprise-chat
cp .env.example .env
# 编辑密钥、ADMIN_*，并配置 ONLYOFFICE_*（见 integrations/onlyoffice）

docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml pull
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --no-build
```

| 地址 | 说明 |
| --- | --- |
| Sally（经 nginx） | `http://<主机>:3000` |
| OnlyOffice DS | 默认 `http://<主机>:8000/welcome/` |

部署到服务器后，必须把 `.env` 里的 **`ONLYOFFICE_URL`** 改成**用户浏览器能访问**的 Document Server 地址（不要尾斜杠）。细节见 [OnlyOffice 集成](../integrations/onlyoffice)。

客户已有独立 Document Server 时，可不叠加 `docker-compose.onlyoffice.yml`，仅在管理后台 **OnlyOffice 集成** 里填写 DS 地址。

## 方式三：源码构建（开发者 / 改代码）

适合：克隆了完整仓库且修改了前端或后端，需要**本地打 Docker 镜像**（而不是拉 Hub 上的 `sallysuite/sally-enterprise`）。

### 与「只拉镜像」的区别

| 步骤 | 方式一 Hub 镜像 | 方式三 源码构建 |
| --- | --- | --- |
| 编译各端 Webpack 前端 | **不需要**（已打进镜像） | **需要先在本机构建** |
| `docker compose` | `pull` + `up --no-build` | `up --build` |
| 工作目录（compose） | `enterprise-chat/` | 仍在 `enterprise-chat/`；`build` 上下文在上一级 |

Dockerfile 会在镜像内编译 **server 后端、web-admin、docs-site**，但 **不会**在镜像里跑全套 `sally-chat` / Office / WPS 等 Webpack 前端；这些产物要落到 `enterprise-chat/server/public/`，再被 `COPY` 进镜像。

### 1. 在仓库根目录构建企业版前端

在 **仓库根目录**（与 `enterprise-chat/` 同级，`package.json` 里定义了 `build:enter` 的那一层）执行：

```bash
# 首次：在根目录 npm install（各子包工具链）

# 企业版全套前端（含 /chat 的 sally-chat + only / outlook / office / wps）→ enterprise-chat/server/public/...
npm run build:enter
```

可选：只改了某一端时单独跑子命令，例如 `npm run build:chat-enter`、`npm run build:only-enter`。

### 2. 打镜像并启动

```bash
cd enterprise-chat
cp .env.example .env
docker compose up -d --build
```

构建上下文为 **仓库根目录**（`docker-compose.yml` 里 `build.context: ..`；与 clone 下来的文件夹叫什么无关），使用 `enterprise-chat/Dockerfile`。本地镜像名由 compose 的 `image` 决定（默认 `sally-enterprise:latest`）；发版方可：

```bash
docker tag sally-enterprise:latest sallysuite/sally-enterprise:v1.1.12
docker push sallysuite/sally-enterprise:v1.1.12
```

### 3. 只改前端、不打镜像（热更新）

`deploy-docker-hot.sh` **只负责拷贝**，不会执行任何 `npm run build`。请先在本地生成产物，例如：

```bash
# 仓库根：办公插件 → server/public/
npm run build:enter-plugins
# 按需：npm run build:chat-enter、build:only-enter
cd enterprise-chat/web-admin && npm run build
cd enterprise-chat/docs-site && npm run build
cd enterprise-chat/server && npm run build
```

再在**仓库根**或 `enterprise-chat/` 执行：

```bash
# 全量：默认 public 目录（含 only-chat）+ server bundle（不含 sally-chat）
npm run deploy:enter-docker

# 只拷某一个已构建好的目录（如 office-chat、sally-chat）
npm run deploy:enter-docker -- office-chat
```

参数只能是 `server/public/` 下的**文件夹名**（有参数时只拷目录、**不更新 server bundle**）。无参数为全量；只更新后端用 `DEPLOY_SERVER_ONLY=1 ./scripts/deploy-docker-hot.sh`。

### OnlyOffice 开发联调脚本

`scripts/up-onlyoffice-stack.sh` 会在 **仓库根** 执行 `npm run build:enter`，再在 `enterprise-chat/` 里 `docker compose ... up -d --build`：

```bash
cd enterprise-chat
chmod +x scripts/up-onlyoffice-stack.sh
./scripts/up-onlyoffice-stack.sh
```


## 方式四：纯离线（不能访问 Docker Hub）

使用发布方提供的 `sally-enterprise-release-vX.Y.Z.tar.gz`，解压后进入 **`release/`** 目录（**不是** `enterprise-chat/`），执行 `install.sh`。该栈使用 `release/docker-compose.yml`：**无 nginx**，app 直接映射 3000，`pull_policy: never`。

详见交付包内 `release/README.md`。

## compose 文件分别做什么？

| 文件 | 用途 |
| --- | --- |
| `docker-compose.yml` | 在线标准栈：`app` + `postgres` + `redis` + **`nginx`**（对外 `PORT`→80） |
| `docker-compose.onlyoffice.yml` | 叠加 `onlyoffice` 服务及端口 8000 |
| `nginx.conf` | 反向代理、WebSocket/SSE、`/relay` 预留 |
| `release/docker-compose.yml` | 离线安装，结构不同，勿与在线文件混用 |

`app` 容器**不**直接映射宿主机端口；浏览器访问的是 **nginx** 暴露的 `${PORT:-3000}`，便于日后 `docker compose up -d --scale app=N` 扩容。

## 发版方：构建并 push 镜像（使用者可跳过）

维护者在 CI 或本机构建后推送 Hub，例如：

```bash
docker tag sally-enterprise:v1.1.12 sallysuite/sally-enterprise:v1.1.12
docker tag sally-enterprise:v1.1.12 sallysuite/sally-enterprise:latest
docker push sallysuite/sally-enterprise:v1.1.12
docker push sallysuite/sally-enterprise:latest
```

客户在 `.env` 里把 `SALLY_IMAGE` 指向对应 tag 后，在 **`enterprise-chat/`** 下 `pull` + `up -d --no-build` 即可。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| `no configuration file provided` | 当前目录不对，执行 `cd enterprise-chat` |
| 启动很慢或卡在 build | 误走了源码构建；改用 `docker compose up -d --no-build` |
| 端口被占用 | 修改 `.env` 的 `PORT` |
| `health` 失败 | `docker compose logs app db`；检查 `POSTGRES_PASSWORD` 与 `.env` 是否一致 |
| ARM 服务器 pull 失败 | Hub 镜像可能无 arm64；用方式三本地构建或离线 arm64 包 |

更多排障见 [健康检查与排障](./troubleshooting)。