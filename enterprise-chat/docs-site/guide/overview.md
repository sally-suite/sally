# 产品概览

Sally Enterprise 是企业内网私有部署版 Web 服务，基于 **Fastify 5 + PostgreSQL + JWT**，供员工在浏览器中使用 AI 工作台，管理员在独立后台做全局治理。

## 核心组成

| 组件 | 说明 |
| --- | --- |
| `server/` | Fastify API、静态资源、Relay 网关 |
| `web-admin/` | 管理后台（构建到 `/admin`） |
| `sally-chat` | 用户工作台（`/chat`） |
| PostgreSQL / Redis | 数据与会话；Docker Compose 内置 |
| nginx（在线 compose） | 对外统一端口，支持扩容 |

## 与云端 / 桌面端的边界

- **无**积分、订阅、订单等 SaaS 模块。
- 认证为本地 JWT（管理员 + 可配置自助注册）。
- 聊天、Agent、知识库、办公插件能力与企业员工场景对齐。

## 部署从哪里开始？

Docker Compose 配置在 **`enterprise-chat/`**（不在仓库根目录；clone 后的顶层目录名随开源仓库名而变）。应用镜像为 Docker Hub **`sallysuite/sally-enterprise:<tag>`**，在该目录复制 `.env` 后执行 `docker compose pull` 与 `docker compose up -d --no-build`。步骤见 [部署指南](./deployment)。

## 默认访问路径

部署完成后（默认端口 `3000`）：

| 路径 | 用途 | 是否需登录 |
| --- | --- | --- |
| `/` | 产品入口页（介绍 + 快捷入口） | 否 |
| `/docs/` | 本文档站 | 否 |
| `/chat` | 用户工作台 | 是（员工账号） |
| `/admin` | 管理后台 | 是（管理员） |

::: tip
入口与文档页面向全员开放；业务数据与配置接口仍走 JWT / 管理员鉴权。
:::