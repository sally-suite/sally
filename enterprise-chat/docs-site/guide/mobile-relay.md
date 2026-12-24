# 移动端与桌面中继

## 目标

手机在外网时，只需连接**企业服务器**即可：

1. 使用企业云端项目（与 Web `/chat` 同链路）
2. 通过 Relay 访问内网桌面端项目（电脑无公网 IP，仅出站连接企业服）

## 拓扑

```text
手机 ──HTTPS──▶ 企业服务器 ◀──出站 WSS── 桌面端（内网）
```

- 桌面端 **desk-chat** 用企业 JWT 向 `/relay` 建长连接
- 手机请求经企业服转发到对应电脑，Agent 在 **电脑本机** 执行，结果流式回传

## 企业服侧

- nginx / Fastify 已预留 `/relay` WebSocket 升级（见 `enterprise-chat/nginx.conf`）
- 与 `/api/*` 业务 API 分离；扩独立 relay-gateway 时主要改 nginx 上游

## 产品形态

原生 Capacitor App 仍在规划中；当前可先通过移动端浏览器访问 `/chat`，桌面端按技术方案完成 relay 注册后即可在同一企业源下看到电脑项目。