# 文档分享 + 审批｜基线快照与生产级对照清单

> **分支**：`feature/ai-office-workbuddy`  
> **快照日期**：2026-10-24  
> **范围**：文档级外链（`#/share/d/:token`）、访客申请/审批、与文档工作区（OO + 文档会话）联动。  
> **刻意不做**：DocBuilder 离线改写（整文件离线用 office cli）。  
> **配套 PRD**：[AI-Office-PRD.md](./AI-Office-PRD.md) 第十章；Agent 路线：[ai-office-document-agent.md](./ai-office-document-agent.md)。

后续每次改代码，在本文件对应项打勾 `[x]`，并在「变更记录」追加一行（日期 + 做了什么）。

---

## 一、MVP 已交付（基线，勿删）

| 能力 | 状态 | 主要代码 |
|------|------|----------|
| 外链预览 `#/share/d/:token` | ✅ | `pages/document-share` |
| 外链编辑 `#/share/d/:token/edit`（获批后） | ✅ | `pages/document-workspace` + `shareToken` |
| 链接类型：`view_only` / `request_edit` | ✅ | `document_share_links.linkMode` |
| Owner 建链 / 复制 / 关链 | ✅ | `document-share-settings` + `/api/document/share/*` |
| 访客申请编辑 | ✅ | `POST /document/share/request` |
| Owner 同意 / 拒绝 / 撤销访客 | ✅ | approve / reject / revoke |
| 非成员无 token → 404 式拒绝（resolve） | ✅ | `resolveDocumentCapabilities` |
| 文档线程 / lease / agent 带 `shareToken` | ✅ | thread-sync、`document-lease.enter` |
| 只读访客不计入协同锁人数 | ✅ | presence `countsAsEditor` |
| 项目成员打开分享链 → 跳转项目编辑页 | ✅ | `document-share` preview 逻辑 |

**库表**（`sequelize.sync`）：`document_share_links`、`document_share_guests`。

---

## 二、生产级对照清单（后续改一项勾一项）

### P0 — 阻塞上线（不修则外链编辑不可靠）

- [x] **OO 下载/保存走 owner 沙箱**  
  - 问题：`onlyoffice/file`、`onlyoffice/callback` 仍 `resolveProjectRootForUser(projectId, payload.email)`，访客 `email` 无项目根目录。  
  - 目标：token payload 增加 `sandboxOwnerEmail`（或等价字段），下载与 callback 一律按 owner 解析路径；`email` 仅标识协作者。  
  - 文件：`onlyoffice-tokens.ts`、`onlyoffice-editor.ts`、`document-share.ts`（发 session 时写入 owner）。

- [x] **`GET /api/document/status` 鉴权**  
  - 问题：任意登录用户凭 `projectId+filePath` 可查 presence。  
  - 目标：与 `resolve` 一致，`assertDocumentFileCapabilities(..., 'view', shareToken?)`；非授权 404。  
  - 文件：`routes/document-workspace.ts`。

- [x] **撤销/关链后实时降级**  
  - 问题：已打开 Tab 可继续编辑/聊天直至刷新。  
  - 目标：SSE `permission.change` + `permissionEpoch`；enter 前端 refetch resolve、OO remount（`onlyoffice-editor/index.enter`）、聊天侧 SSE（`document-permission-sse`）。  
  - 文件：`document-thread-hub`、`pages/document-workspace/index.enter`、`document-workspace-chat/index.enter`。

### P1 — 安全与 PRD 第十章

- [x] **分享 API 统一「token 优先」**  
  - `GET /document/share/resolve?token=`（与 `document/resolve?shareToken=` 能力对齐）。

- [x] **申请接口限流**  
  - `POST /document/share/request`：每用户+token 5/h、每 IP+token 10/h（进程内）。

- [x] **拒绝后再申请策略**  
  - 拒绝后 24h 冷却；撤销不可再申请；`preview` 返回 `requestBlockedReason`。

- [x] **文件删除/重命名 → 失效外链**  
  - `POST /api/file/delete`、`POST /api/file/rename` 调用 `invalidateDocumentShareForFilePath`（旧路径）。

- [x] **审计日志**  
  - 分享 create/disable/request/approve/reject/revoke；访客 OO callback 保存写 `guest-save`。

- [ ] **SSE / JWT 不落 query（中长期）**  
  - 现状：`EventSource` + `token`/`shareToken` query。  
  - 目标：cookie 会话或短 TTL SSE ticket。

- [x] **项目 viewer 与 PRD「只读可问 AI、不可应用」**  
  - `resolve`：viewer `canAgent=true`、`canEdit=false`；`document-agent-base` 拦截 mutating tools；session 传 `canEdit`。

- [x] **审批通知（PRD 6）— MVP**  
  - `GET /document/share/pending-count`；编辑页分享按钮角标 + 分享弹窗 30s 刷新待审列表。

- [x] **分享入口扩展**  
  - 编辑页顶栏 ✅；文件树（enter）OO 文件 hover「分享」→ `DocumentShareSettingsEnter`。

### P2 — 工程与运维

- [x] **显式 DB migration（参考 SQL）**  
  - `enterprise-chat/server/sql/document_share_tables.sql`（生产仍可按 ORM sync 演进）。

- [ ] **链接策略产品化**  
  - 同文件多链并存规则；「更新链接」是否轮换 token、旧链是否自动 disable。

- [ ] **多实例 Redis**  
  - OO file token、presence、SSE、lease（与 [ai-office-document-agent.md](./ai-office-document-agent.md) 路线图一致）。

- [x] **集成测试（纯逻辑，无 DB）**  
  - `document-share-member-caps.test.ts`、`document-share-eligibility.test.ts`；E2E 仍见第三节表格。

- [ ] **i18n**  
  - `document-share`、`document-share-settings` 文案进 `locales`。

- [ ] **发布**  
  - 重建 `sally-chat` enter 产物并部署 `enterprise-chat/server`；验证 `public/sally-chat` 非陈旧 bundle。

### P3 — 体验与 PRD 余量

- [ ] 权限面板：待审批/已通过/已拒绝/历史、继承文件夹权限说明  
- [ ] 拒绝理由回传给访客  
- [ ] 外链密码 / 有效期（PRD 二期可标为不做）  
- [ ] 与「三会话 / 回项目群」等产品项分开排期（见 [AI-Office-PRD.md](./AI-Office-PRD.md)）

---

## 三、E2E 验收（勾一项测一项）

| # | 场景 | MVP | 生产再验 |
|---|------|-----|----------|
| 1 | Owner 建 `request_edit` 链 → 访客登录打开 → 只读预览 | ☐ | ☐ |
| 2 | 访客申请 → Owner 同意 → `/share/d/:token/edit` 可编辑 | ☐ | ☐ |
| 3 | 访客获批后文档会话消息同步、@docagent 仅执行端 loop | ☐ | ☐ |
| 4 | 访客保存后文件落在 **owner 沙箱** 同路径（P0 修后必测） | — | ☐ |
| 5 | Owner 撤销 → 访客 Tab **立即** 只读/踢出（P0 修后必测） | — | ☐ |
| 6 | 关链后旧 token 404 | ☐ | ☐ |
| 7 | `view_only` 无申请按钮、无聊天 | ☐ | ☐ |
| 8 | 项目成员打开分享链 → 进 `/p/.../edit` 不进访客流 | ☐ | ☐ |
| 9 | 非成员无 token 调 `document/status` → 404（P1 修后） | — | ☐ |

---

## 四、关键文件索引（改需求时从这里搜）

```
enterprise-chat/server/src/
  models/document_share_links.ts
  models/document_share_guests.ts
  service/document-share.ts
  routes/document-share.ts
  routes/document-workspace.ts   # resolve / presence / status
  routes/document-thread.ts
  routes/onlyoffice-editor.ts  # P0 落盘
  service/document-presence.ts

packages/chat-list/
  pages/document-share/
  pages/document-workspace/
  components/document-share-settings/
  utils/document-share.enter.ts
  api/api.ts                   # documentShare*
```

---

## 五、变更记录（后续追加）

| 日期 | 勾选的清单项 | 说明 |
|------|----------------|------|
| 2026-10-24 | — | 创建本对照清单；MVP 文档分享+审批已合入 feature 分支（未勾生产项）。 |
| 2026-10-24 | P0 三项 | 服务端 sandboxOwnerEmail、status 鉴权、permission SSE；enter 构建前端 permission 降级与 OO remount。 |
| 2026-10-24 | P1 多项 | share/resolve、申请限流、拒绝冷却、删除失效外链、审计、待审批角标。 |
| 2026-10-24 | P1/P2 部分 | file/rename、viewer canAgent、文件树分享、SQL 参考、member-caps 单测。 |
| 2026-10-24 | P1/P2 部分 | file/rename、viewer canAgent、文件树分享、SQL 参考、member-caps 单测。 |
| 2026-10-24 | P1/P2 部分 | file/rename、viewer canAgent、文件树分享、SQL 参考、member-caps 单测。 |

---

*维护约定：完成 P0/P1 某条时，把第二节对应 `[ ]` 改为 `[x]`，并在第五节写一行摘要；重大行为变化同步改 [ai-office-document-agent.md](./ai-office-document-agent.md) 接口表。*
