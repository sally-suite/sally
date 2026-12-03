---
layout: home
title: Sally Enterprise
titleTemplate: false
hero:
  name: Sally Enterprise
  text: 企业内网私有部署文档
  tagline: 部署、运维、管理后台与用户工作台使用说明
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/overview
    - theme: alt
      text: 部署指南
      link: /guide/deployment
    - theme: alt
      text: 站点入口
      link: /guide/portal
features:
  - icon: 🐳
    title: Docker 交付
    details: 在 enterprise-chat/ 目录用 compose 拉取 sallysuite/sally-enterprise 镜像即可启动。
  - icon: 🔐
    title: 数据在内网
    details: Fastify + PostgreSQL + JWT，聊天与配置数据留在企业侧。
  - icon: 📱
    title: 多端接入
    details: 浏览器工作台、管理后台；移动端经企业服连接云端与桌面中继项目。
---

## 文档导航

| 主题 | 说明 |
| --- | --- |
| [产品概览](/guide/overview) | 架构与能力边界 |
| [部署方式](/guide/deployment) | 四种部署场景与命令 |
| [管理后台](/guide/admin) | `/admin` 能力与初始账号 |
| [用户工作台](/guide/workspace) | `/chat` 员工使用说明 |
| [OnlyOffice](/integrations/onlyoffice) | 在线编辑与 DS 联调 |
| [移动端中继](/guide/mobile-relay) | 手机、企业服、桌面端拓扑 |

::: tip 公开访问
文档站点默认 **无需登录**（与产品入口页相同）。进入 `/chat` 或 `/admin` 时才需要认证。
:::