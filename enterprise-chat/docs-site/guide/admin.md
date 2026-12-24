# 管理后台

路径：**`/admin`**（Hash 路由，例如登录页 `/admin/#/login`）。

## 能力概览

- 概览：用户、会话、消息、模型统计
- 用户管理：增删改、启用/禁用、提升管理员
- 模型 / 生图 / 站点品牌 / 邮件 / OnlyOffice / MCP
- 技能、智能体、工具、会话与审计、错误日志

接口前缀：`/api/admin/*`，服务端校验 `isAdmin`，非管理员 403。

## 与 `/chat` 的区别

| | `/chat` | `/admin` |
| --- | --- | --- |
| 受众 | 员工 | 系统管理员 |
| 范围 | 个人模型、记忆、插件等 | 全局策略与租户级配置 |

## 本地开发后台

```bash
cd enterprise-chat/web-admin
npm install && npm run dev   # 默认 5173，/api 代理到后端
npm run build                # 产出 admin + 入口页 + 文档（若已装 docs-site）
```