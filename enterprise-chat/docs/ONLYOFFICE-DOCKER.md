# OnlyOffice + Sally Enterprise（全 Docker 联调）

[English](ONLYOFFICE-DOCKER.en.md) | **简体中文**

使用 **OnlyOffice Document Server** 镜像，通过 `.env` 里的 `ONLYOFFICE_IMAGE` 选择版本：

| 版本 | 镜像 | 费用 | 能力 |
|------|------|------|------|
| **社区版（开源免费，默认）** | `onlyoffice/documentserver:latest` | 免费，无需 license | 在线编辑 + callback 保存 + 插件；无 Automation API，20 并发连接限制 |
| 开发者版 | `onlyoffice/documentserver-de:latest` | 需 license.lic | Automation API（Command Service、DocBuilder、编辑器外连接器） |

与社区版相比，开发者版在有效许可下支持 **Automation API**（Command Service、DocBuilder、自定义插件等）。当前 Sally 集成仍走 **session + callback** 编辑链路；Automation 接入见 `docs/ai-office-tech-design.md` Phase 3。

## 开源社区版（默认，免 license）

默认 `docker-compose.onlyoffice.yml` / `release/docker-compose.yml` 已使用社区版镜像，`.env` 中：

```env
ONLYOFFICE_IMAGE=onlyoffice/documentserver:latest
ONLYOFFICE_EDITION=community
```

重建容器（镜像变了需要重建而非重启）：

```bash
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --force-recreate onlyoffice app
```

若之前在管理后台保存过 OnlyOffice 配置（DB 优先于 env），到 **「OnlyOffice 集成」** 页把版本切为 **「企业版」**——社区版没有 Automation API，应用侧行为与「企业版」一致：AI 侧边栏自动走插件桥（autostart plugin）模式，插件在社区版上可用。

社区版限制：最多 **20 个并发编辑连接**、编辑器内有开源版横幅、不支持 `createConnector`/DocBuilder。对纯在线编辑 + AI 插件侧边栏的场景足够。

## 版本选择与企业版接入（管理后台）

在 web-admin **「OnlyOffice 集成」** 页（`/onlyoffice-config`）可配置（存 DB，优先于 env，保存即时生效）：

- **版本**（`developer` | `enterprise`）
- **DS 外部地址**（浏览器加载 api.js / iframe）
- **DS → 应用地址**（document.url / callbackUrl 基址）
- **应用 → DS 地址**（保存回调下载基址）
- **JWT 开关与密钥**；提供「测试连接」（DS `/healthcheck` + 应用→DS 互通）

`enterprise` 模式行为：

1. 不调用 `createConnector`（Automation API 不可用）。
2. `/api/onlyoffice/session` 在 `editorConfig.plugins.autostart` 注入由本服务托管
   的 doc-chat 插件（`/only-chat/doc-chat/config.json`）。
3. AI 侧边栏与编辑器之间通过**插件桥**通信：父页面 postMessage → 插件
   （`scripts/plugin-bridge.js`）→ `Asc.plugin.callCommand` / `executeMethod`，
   对上层 `@api/doc|sheet|slide` 工具链透明（见 `docs/onlyoffice-enterprise-integration.md`）。
4. 若客户 DS 版本不支持 `plugins.autostart`，可从「OnlyOffice 插件」页下载 zip 手动安装。


宿主机 `npm run dev` + 独立 OnlyOffice 容器时，`document.url` 需要 `host.docker.internal`，且 OnlyOffice 默认会拦截私有 IP 下载。

**推荐联调方式**：企业端与 OnlyOffice 在同一 `docker compose` 网络内，由 Document Server 访问 `http://app:3000/api/onlyoffice/file/...`。

## 一键启动

```bash
cd enterprise-chat
cp .env.example .env   # 首次：设置 POSTGRES_PASSWORD / JWT_SECRET / ADMIN_PASSWORD

chmod +x scripts/up-onlyoffice-stack.sh
./scripts/up-onlyoffice-stack.sh
```

脚本会：

1. 在仓库根目录执行 `npm run build:enter`（含 `sally-chat` 与 enter 插件前端，含文档新 Tab 编辑）
2. 构建并启动 `app` + `db` + `nginx` + `onlyoffice`（**documentserver** 社区版）
3. 若存在旧的 `onlyoffice-documentserver` 容器，会先停掉以释放 8000 端口

## 访问

| 服务 | 地址 |
|------|------|
| Sally | http://localhost:3000/chat |
| OnlyOffice 欢迎页 | http://localhost:8000/welcome/ |

## 开发者版许可

> 开源社区版（`ONLYOFFICE_IMAGE=onlyoffice/documentserver:latest`）**不需要**本节的 license.lic。

1. 从 OnlyOffice 获取 **license.lic**（试用或正式）。
2. 任选一种方式：
   - **挂载文件**（推荐）：在 `.env` 设置 `ONLYOFFICE_LICENSE_FILE=/绝对路径/license.lic`，并在 `docker-compose.onlyoffice.yml` 中取消注释 license 卷映射后 `docker compose up -d`。
   - **写入数据卷**：`docker cp license.lic sally-enterprise-onlyoffice:/var/www/onlyoffice/Data/license.lic` 后重启容器。

无有效许可时编辑器可能受限或提示过期；在线编辑 POC 仍建议先确认欢迎页与 `healthcheck` 正常。

## 环境变量（`enterprise-chat/.env` 可选）

```env
ONLYOFFICE_URL=http://localhost:8000
ONLYOFFICE_IMAGE=onlyoffice/documentserver:latest
ONLYOFFICE_EDITION=community
ONLYOFFICE_INTERNAL_URL=http://app:3000
ONLYOFFICE_DS_INTERNAL_URL=http://onlyoffice
ONLYOFFICE_JWT_SECRET=my-super-secret-jwt-key-change-me
ONLYOFFICE_DEBUG=true
ONLYOFFICE_PORT=8000
# 开发者版：ONLYOFFICE_IMAGE=onlyoffice/documentserver-de:latest ONLYOFFICE_EDITION=developer
# ONLYOFFICE_LICENSE_FILE=/path/to/license.lic
```

`ONLYOFFICE_JWT_SECRET` 必须与 OnlyOffice 容器的 `JWT_SECRET` 一致（compose 里已用同一变量）。全 Docker 联调默认 `ONLYOFFICE_JWT_ENABLED=false`，避免 JWT 不一致导致 DS 无法拉取 `document.url`。

## 验证镜像与 JWT

```bash
docker exec sally-enterprise-onlyoffice documentserver-jwt-status.sh
docker exec sally-enterprise-onlyoffice curl -sS http://localhost/healthcheck
```

## 验证 Document Server 能否拉文件

```bash
# 1. 浏览器登录 Sally，点编辑，从 app 日志复制 documentUrl 里的 token
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml logs -f app | rg onlyoffice

# 2. 在 OnlyOffice 容器内 curl（token 需未过期）
docker exec sally-enterprise-onlyoffice curl -sS -o /tmp/t.docx -w "code=%{http_code}\n" \
  "http://app:3000/api/onlyoffice/file/<token>"
```

打开编辑时，app 日志应出现 `GET /file/:token — download requested`（userAgent **不是** curl）。

## 停止

```bash
cd enterprise-chat
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml down
```

## 独立 OnlyOffice（only-chat）

`only-chat/onlyoffice/docker-compose.yml` 同样使用 `onlyoffice/documentserver-de:latest`。不要与 `sally-enterprise-onlyoffice` 同时占用 8000 端口。
