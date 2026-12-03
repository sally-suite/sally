# Sally Enterprise 文档站（VitePress）

构建产物输出到 `server/public/docs/`，对外路径 **`/docs/`**（无需登录）。

## 开发

```bash
cd enterprise-chat/docs-site
npm install
npm run dev    # 默认 http://localhost:5173/docs/
```

本地预览需后端提供静态资源时，可先 `npm run build`，再由 server 托管。

## 编写

- 在 `guide/`、`integrations/` 下新增或修改 `.md`
- 侧边栏在 `.vitepress/config.ts` 的 `themeConfig.sidebar` 维护
- 品牌色见 `.vitepress/theme/custom.css`

## 构建

```bash
npm run build
```

Docker 镜像构建与 `web-admin` 的 `npm run build` 会在 Dockerfile 中一并执行。