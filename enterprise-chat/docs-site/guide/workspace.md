# 用户工作台

路径：**`/chat`**。

员工使用企业账号登录后，可进行：

- 多轮对话与流式输出
- 项目 / 工作区与文件浏览
- Agent、工具、MCP、知识库（视管理员开放能力而定）
- 办公场景插件（Office / WPS 等指向同一企业服地址）

## 注册与登录

是否开放自助注册由管理员在后台 **站点配置** 或环境变量 `ENABLE_REGIST` 决定。管理员也可在后台预先创建账号。

## 模型与密钥

全局模型由管理员配置；员工可在个人范围内选用已开放模型。敏感 Key 由服务端保管，不暴露给浏览器。

## 前端产物从哪来？

`/chat` 静态资源在 **`enterprise-chat/server/public/sally-chat/`**。源码构建镜像前，在仓库根目录先构建企业版前端：

```bash
npm run build:enter    # 仓库根目录，含 sally-chat（/chat）与各插件前端
```

仅拉 Docker Hub 镜像时无需在本机构建。

## 文档编写

产品使用说明、内网规范等可继续写在本 **VitePress 文档站**（`enterprise-chat/docs-site/`），构建后随镜像发布到 `/docs/`。