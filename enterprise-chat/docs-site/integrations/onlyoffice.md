# OnlyOffice 集成

使用 OnlyOffice Document Server 实现在线编辑 Word / Excel / PPT。通过 `.env` 的 `ONLYOFFICE_IMAGE` 选择镜像版本。

| 版本 | 镜像 | 说明 |
| --- | --- | --- |
| 社区版（默认） | `onlyoffice/documentserver:latest` | 免费，约 20 并发连接 |
| 开发者版 | `onlyoffice/documentserver-de:latest` | 需 `license.lic` |

## 一键启动（联调）

```bash
cd enterprise-chat
cp .env.example .env
chmod +x scripts/up-onlyoffice-stack.sh
./scripts/up-onlyoffice-stack.sh
```

## 访问地址

| 服务 | 地址 |
| --- | --- |
| Sally | `http://<主机>:3000/chat` |
| Document Server | `http://<主机>:8000/welcome/` |

部署到服务器后，将 `.env` 中 **`ONLYOFFICE_URL`** 改为用户浏览器能访问的 DS 地址（不要尾斜杠）。

## 管理后台配置

在 **`/admin` → OnlyOffice 集成** 可配置（存 DB，优先于 env）：

- 版本（`developer` | `enterprise`）
- DS 外部地址、回调地址、JWT
- 「测试连接」

社区版无 Automation API，AI 侧边栏走 **autostart 插件** 模式。

## 关键环境变量

```properties
ONLYOFFICE_URL=http://localhost:8000
ONLYOFFICE_IMAGE=onlyoffice/documentserver:latest
ONLYOFFICE_EDITION=community
ONLYOFFICE_JWT_SECRET=<与 DS 容器一致>
ONLYOFFICE_PORT=8000
```

全 Docker 联调时，DS 通过 compose 内网访问 `http://app:3000/api/onlyoffice/file/...`，避免私有 IP 被 DS 拦截。

## 默认连接如何生效（离线包 / compose）

1. **`release/.env.example`**（或联调 overlay）里写好内网地址：`ONLYOFFICE_INTERNAL_URL=http://app:3000`、`ONLYOFFICE_DS_INTERNAL_URL=http://onlyoffice`、`ONLYOFFICE_JWT_ENABLED=false`。**不写入数据库**；运行时 DB 为空则直接用 env。
2. **`install.sh`** 首次生成 `.env` 时会尝试用本机内网 IP 设置 `DOMAIN_NAME` / `ONLYOFFICE_URL`（浏览器加载编辑器用）。
3. 管理后台 **OnlyOffice 集成** 打开时，未在 DB 保存过的项会**显示当前 env 生效值**，便于核对；只有点「保存」才会写入 DB 并覆盖 env。
4. **发版 `docker-compose.yml`**：`app` 等待 `onlyoffice` **healthy** 后再启动；OnlyOffice 启动前清理 supervisord 僵死 socket，降低重启后 502/空白概率。
5. 上线后点 **「测试连接」**；勿把 DS→应用改成 `host.docker.internal`（Linux 上常不可用）。

## 验证

```bash
docker exec sally-enterprise-onlyoffice curl -sS http://localhost/healthcheck
curl -fsS http://127.0.0.1:3000/health
```

## 停止

```bash
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml down
```

::: details 更长的运维说明
仓库内 `enterprise-chat/docs/ONLYOFFICE-DOCKER.md` 含 JWT 排障、开发者版许可、document.url 抓取等细节，发版时可与本文同步维护。
:::