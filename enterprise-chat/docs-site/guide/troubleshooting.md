# 健康检查与排障

## 健康检查

```bash
curl -fsS http://127.0.0.1:3000/health
docker compose ps
docker compose logs -f app
```

## 文档站 `/docs/` 异常

| 现象 | 处理 |
| --- | --- |
| 刷新后只有 `{"error":"Not found"}` | 服务端需带 cleanUrl 映射（`app.ts` 中 `/docs/*`）；**重建并重启** `server`（`npm run build` + `npm run dev` / 重启 Docker `app`） |
| 先看到正文再变成 404 页 | 常见：**JS 未带 `Content-Type`**，或从 `/docs/guide/xxx.js` 拉错路径（应对应 `/docs/assets/xxx.js`）。在 `enterprise-chat/server` 执行 `npm run build` 并**重启**进程（确认 3000 端口不是旧进程）；F12 若见 `MIME type of ""` 或 `ChunkLoadError` 到 `/docs/guide/*.js`，即属此类 |
| `href` 进了 `/guide/...`（缺 `/docs` 前缀） | 不要从仓库根路径猜文档 URL；正确形式为 `http://<主机>:<PORT>/docs/guide/...` |

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 端口占用 | 修改 `.env` 的 `PORT`（在线 compose 为 nginx 入口） |
| 流式聊天卡住 | 前置 Nginx 需保留 `Upgrade` / `Connection`，关闭 `proxy_buffering` |
| OnlyOffice 空白 | 检查 `ONLYOFFICE_URL` 浏览器是否可达；JWT 与 DS 一致 |
| 离线安装缺镜像 | 确认交付包含 **4 个** 镜像 tar |

## 数据库迁移

首次启动自动迁移；亦可手动：

```bash
docker compose exec app node server/dist/migrate.js
```

## 错误日志

管理员登录后可在 **错误日志** 页按 `requestId` 检索；5xx 响应体中也会带上 `requestId` 便于用户报障。