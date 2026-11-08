# onlyoffice-add-on

OnlyOffice 文档 / 表格 / 幻灯片宿主 API，供 **only-chat**（插件）与 **sally-chat**（Automation）共用。

## 使用方式（与 `chat-list` 一致）

1. 包位于 `packages/onlyoffice-add-on`，纳入根 workspace `packages/*`。
2. 在**仓库根目录**执行 `npm install`，会在根 `node_modules/onlyoffice-add-on` 生成指向本包的软链。
3. `only-chat` / `sally-chat` **不必**在各自 `package.json` 里写 `file:` 依赖；构建时通过 Node 模块解析（向上查找根 `node_modules`）引用，与 `chat-list` 相同。
4. 宿主 webpack 使用统一的现代 babel preset（`only-chat/script/babel-preset-modern.js`）；软链解析到 `packages/*` 后与 `chat-list` 一样参与编译。

## 代码结构

- `src/` — add-on 实现（doc / sheet / slide）
- `api/create-*-service.ts` — 服务工厂；宿主 `_share/api` 注入 `getDocInfo`
