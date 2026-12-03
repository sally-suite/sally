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