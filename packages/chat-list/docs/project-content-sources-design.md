# 项目内容来源（Project Content Sources）设计文档

## 1. 背景与目标

### 1.1 背景

桌面端（desk）与企业端（enter）在聊天主壳 `ChatLayout` 下，左侧边栏展示项目列表；用户进入项目后，通过 `/files` 打开中间栏「项目文件」侧栏，并在 `FileListViewer` 顶部用 Tab 切换：

| 端 | Tab |
|---|---|
| 桌面端 | 文件、Wiki、Zotero（remote 项目隐藏 Zotero） |
| 企业端 | 文件、Wiki |

该模型存在以下问题：

1. **扩展性差**：每增加一种来源（如浏览器、外部连接器），需改 `index.desk.tsx` / `index.enter.tsx` 与 Tab 条件分支。
2. **导航语义混乱**：项目行点击在「聊天 ↔ 文件面板」间 toggle，来源能力藏在文件面板内，与用户心智「项目下的多种资料库」不一致。
3. **配置与 UI 耦合**：Wiki 开关、Zotero 账号等分散在 Tab 内，难以统一「添加 / 移除来源」流程。

### 1.2 目标

1. **默认仅 files**：新建或已有项目在迁移后，侧栏只保证「文件」来源；Wiki、Zotero 等由用户**主动添加**。
2. **files 不可移除**：作为项目沙箱/工作区的基础能力，每个项目**有且仅有一份** files，不提供删除入口。
3. **可选来源挂到项目下**：Wiki、Zotero 及未来来源均作为**该项目**的安装项，不跨项目共享实例。
4. **每类型每项目至多一个实例**：同一项目内不允许两个 Wiki 或两个 Zotero；未来若支持「浏览器」多实例，需在插件 `meta` 单独声明。
5. **插件化 UI**：每种来源独立实现配置界面、**浏览面板**（`LibraryPanel`）与**预览内容**（`PreviewPanel` 或预览适配器），通过注册表接入，避免在 `FileListViewer` 堆 Tab。
6. **预览区职责分离**：Core 提供预览槽位外壳（与聊天分屏、折叠、关闭）；插件提供预览区「画什么」。
7. **桌面端与企业端共用架构**：差异通过插件 `isAvailableInCatalog` 与构建时注册的内置插件列表表达，而非复制 Tab 逻辑。

### 1.3 非目标（本阶段）

- 运行时从网络下载任意第三方 UI 代码。
- 同一项目内同类型多实例（wiki / zotero 明确不支持）。
- 替换现有文件读写、Wiki 服务、Zotero API 的后端实现（仅调整前端导航与安装模型）。
- **地址栏深链到具体文档**：不在 URL 中嵌入文件路径、wiki 页名或预览 handle（无 `?open=` / path 后缀等）；分享单篇文档仍走现有 `/share/d/:token`，与本工作区导航无关。

---

## 2. 已确认产品规则

| 规则 | 说明 |
|---|---|
| 默认来源 | 仅 **files**；不自动为用户创建 Wiki / Zotero 实例 |
| files | 核心来源，**不可删除**；路由与菜单中始终存在 |
| Wiki / Zotero | 用户通过「添加来源」安装；可配置、可**移除**（卸载实例） |
| 实例数量 | 每个项目、每种 `typeId` **最多 1 个**实例 |
| 作用域 | 所有可选来源实例 **绑定 projectRef**（`backend:owner:id`） |
| 多实例例外 | 未来新插件若在 `meta.allowMultiple === true` 才可突破；wiki / zotero 固定为 `false` |

---

## 3. 现状梳理（代码锚点）

### 3.1 路由

- 入口：`packages/chat-list/apps/chat/index.tsx`（desk / MOCK）、`index.enter.tsx`（企业）
- 项目壳：`ChatLayout` → `LeftNavigation` + `Outlet`
- 文件工作区：`/files`、`/p/{projectRef}/files` → `ProjectFilesWorkspace` → `ProjectFilesSidebar` → `FileListViewer`

### 3.2 左侧项目列表

- `components/nav-left/project-list.desk.tsx` / `project-list.enter.tsx`
- 点击项目：同项目时在聊天首页与 `/files` 间 toggle；切换项目时 `projectHomeWithActiveView` 仅保留是否在 `/files`

### 3.3 文件列表与 Tab

- `components/file-list-viewer/index.desk.tsx`：`files | wiki | zotero`
- `components/file-list-viewer/index.enter.tsx`：`files | wiki`
- Wiki / Zotero 面板：`wiki-tab.tsx`、`zotero-tab.tsx`

### 3.4 项目路径工具

- `utils/chat-project-path.ts`：`joinProjectHomePath`、`projectHomeWithActiveView`、`encodeProjectRef` / `decodeProjectRef`

### 3.5 预览区（现状）

用户在 library 路由下的实际布局为 **三栏**：

```text
[ Nav 项目列表 | 来源浏览侧栏 | 预览区 | 聊天 ]
   ChatLayout     WorkspaceListSidebarLayout 内    ChatWorkspace 内
```

| 栏 | 现状实现 | 说明 |
|---|---|---|
| 来源浏览 | `ProjectFilesSidebar` → `FileListViewer` / WikiTab / ZoteroTab | 点条目触发预览 |
| 预览 | `ChatWorkspace` → `useFilePreview` + `FilePreview` | 中间可折叠 Panel |
| 聊天 | `ChatRender` | 右侧 |

**（历史）** 曾用 `open_file_preview` / `wiki_navigate` 事件 + `ChatWorkspace` 内嵌预览。现状见 §6.3.2（单一预览槽、`workspace-open-target.ts`、库壳 `WorkspacePreviewHost`）。

---

## 4. 目标架构概览

```mermaid
flowchart TB
  subgraph nav [左侧导航]
    PL[ProjectList]
    PL --> Chat[聊天]
    PL --> Files["文件 core"]
    PL --> Plugins[已安装可选来源…]
    PL --> Add["+ 添加来源"]
  end

  subgraph routes [路由]
    R0["/p/ref → ChatWorkspace"]
    R1["/p/ref/files → FilesLibraryWorkspace"]
    R2["/p/ref/source/:instanceId → PluginLibraryWorkspace"]
  end

  subgraph core [Core]
    Store[ProjectSourceStore]
    Reg[SourcePluginRegistry]
    FilesCore[Core Files Panel]
  end

  Files --> R1
  Plugins --> R2
  R2 --> Reg
  R1 --> FilesCore
  Store --> PL
  Add --> Catalog[Catalog 对话框]
  Catalog --> Reg
```

**职责划分**

| 模块 | 职责 |
|---|---|
| **Core** | files 浏览/预览适配、`WorkspacePreviewHost`（预览槽位外壳）、路由壳、实例持久化 API、导航合成 |
| **SourcePluginRegistry** | 内置（及未来受信扩展）插件注册、`typeId` → Handler |
| **ProjectSourcePlugin** | Catalog 元数据、`ConfigPanel`、`LibraryPanel`、`PreviewPanel`（或预览适配器）、安装/卸载钩子 |

---

## 5. 核心概念

### 5.1 两类来源

| 种类 | typeId | 持久化 | 用户可删 |
|---|---|---|---|
| **核心** | `files`（固定） | 不写入 `plugins[]`，由 Core 隐式提供 | 否 |
| **可选插件** | `wiki`、`zotero`、`browser`… | 存入项目 `plugins[]` | 是（插件级） |

### 5.2 导航列表（合成，非直接读库）

对每个 `projectRef`：

```text
navSources = [ CORE_FILES_ITEM, ...enabledPluginsSortedByOrder ]
```

- `CORE_FILES_ITEM`：固定 `id = "core:files"`，仅用于高亮与路由到 `/files`
- 可选插件：`ProjectSourceInstance`，`id` 为 UUID，路由 `/source/{id}`

### 5.3 typeId 与 instance

- **typeId**：插件类型，全局注册表中唯一（如 `wiki`）
- **instance**：某项目下该类型的一个安装记录；在「不允许多实例」约束下，`(projectRef, typeId)` 唯一

---

## 6. 数据模型

### 6.1 ProjectSourceInstance（仅可选插件）

```ts
interface ProjectSourceInstance {
  /** UUID，路由段与 API 主键 */
  id: string;
  /** 注册表类型，如 wiki | zotero */
  typeId: string;
  /** 用户可见名称；缺省用插件 i18n 默认名 */
  title?: string;
  enabled: boolean;
  /** 侧栏排序，越小越靠上（files 固定最前，不参与 order 竞争） */
  order: number;
  /** 类型私有配置（JSON）；敏感字段服务端加密或 desk 本地安全存储 */
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
```

### 6.2 项目来源快照

```ts
interface ProjectSourcesSnapshot {
  /** backend:owner:id，与 URL 中 projectRef 一致 */
  projectRef: string;
  /** 不含 files；files 永远存在，不入库 */
  plugins: ProjectSourceInstance[];
}
```

### 6.3 约束（服务端 / 本地 Store 强制执行）

1. `POST` 时：若已存在相同 `typeId` 且该插件 `allowMultiple === false` → `409 Conflict`
2. `DELETE`：`typeId === 'files'` 或固定 core id → `403`
3. 切换 `projectRef` 时：客户端重新 `GET` 对应快照

### 6.3.2 实现收口（预览与 Store）

- **预览**：`ProjectWorkspaceShell` 持有**唯一** `useFilePreview`；插件 `PreviewPanel` 只通过 `WorkspacePreviewContext.previewFile` 读内容，经 `syncFilePreviewForPluginState` 按 handle 触发加载（见 `workspace-preview/preview-handle-sync.ts`）。不再在插件内 second `useFilePreview`。
- **Session**：仅 **core `/files`** 路由恢复 `sessionStorage` 中的预览路径；`wiki/` 永不写入/读出 session。插件预览走 `persistSession: false`（`PLUGIN_OWNED_FILE_PREVIEW_OPTS`）。
- **Wiki 链接**：`openWorkspaceContent` / `wiki_navigate` 事件（`workspace-open-target.ts`）；在 wiki 来源路由内由 shell `resolveWikiNavigate` → `openWorkspacePreview`，否则中间文件预览。
- **Wiki 能力判定**：`isProjectWikiActive` = 已安装 wiki 来源 **或** legacy `getProjectWikiEnable`（scoped `sourceId:id`）。`WikiTab` 仅在已安装的 Library 内使用，**不再**展示 Tab 内 enable 开关。
- **Zotero 预览**：`ZoteroPreviewPanel` + `{ kind: 'zotero-attachment', path }` handle；`syncFilePreviewForHandle` 统一触发共享 `useFilePreview` 加载项目内下载路径。
- **来源切换**：`libraryRouteKey(pathname)` 变化时 shell `closePreview()`（Wiki ↔ Zotero ↔ Files）；离开 `/files` 或 `/source/*` 回聊天首页亦关闭；移除当前来源实例时关闭插件预览。
- **单一预览槽（重要）**：同一时刻只应有一个预览面板。**聊天首页**（`/p/ref`）→ 预览在 `ChatWorkspace` 内（左预览 | 右聊天），仅此一处监听 `openWorkspaceContent`。**库路由**（`/files`、`/source/*`）→ 预览仅在中间 `WorkspacePreviewHost`；`ChatWorkspace` 为 `delegated`（聊天区不再嵌第二块预览）；聊天链接与侧栏点选共用 shell 的 `openProjectFilePreview`。
- **来源列表**：`ProjectSourcePluginsProvider` 挂在 `ChatLayout`（含左侧导航），`useProjectSourcePlugins` 为 context 消费端；API 加载在 `persistence.ts` 内 in-flight 去重。

### 6.3.4 Composer 上下文栏 · 按来源选内容

- **两层 Tab 分离**：输入框上方 **ComposerContextBar** 的 Tab 仍是「选项目 / 云 vs 本机」（`index.enter.tsx` / `index.desk.tsx`）；点「文件」后弹出的 **`ProjectContentPicker`** 才按**当前项目已安装来源**铺开 Tab。
- **Tab 构成**：恒有 **Files**（`FileListViewer`）；`useProjectSourcePlugins()` 中已启用且 `isAvailableInCatalog` 的插件再各一 Tab（v1：`wiki`、`zotero`）。未安装任何插件时 UI 与重构前一致，仅文件树，不展示来源 Tab 条。
- **与库侧复用**：Wiki / Zotero Tab 内嵌既有 `WikiTab`、`ZoteroTab` 多选 +「Add to chat」；上下文项与库侧相同（`wiki_page` + `sourceInstanceId`；Zotero 走 `buildZoteroContextItems`）。弹层内**不做** `WorkspacePreview`（聊天首页无中间预览槽）；库路由仍走 `WikiLibraryPanel` / `ZoteroLibraryPanel`。
- **Pick 模式**：`onPickFiles`（如图选）仅 **Files**，不展示 Wiki/Zotero Tab。
- **壳组件**：`ProjectFilePickerDialog` → `ProjectContentPicker`；侧栏 `/files` 仍只用 `FileListViewer`，不在侧栏重复来源 Tab。

### 6.3.3 Skills 工作区（与项目来源分离）

- **路由**：canonical **`/skills`**；desk/enter 均不再使用 `/p/{ref}/skills`（旧链路由 `Navigate` 到 `/skills`）。
- **壳**：`SkillsLibraryShell` — 独立 `useWorkspaceFilePreview`（`store: skills`）、`listenToGlobalPreviewEvents: false`、session 仅恢复 `restoreSessionStore: 'skills'`。
- **不接入**：`project-sources`、`WorkspacePreviewHost`、`open_file_preview`。
- **仍共享**：`ChatLayout` 左侧导航、右侧 `ChatWorkspace` 使用**当前选中项目**的会话；点技能文件时 `mergeDataContextItems` 附带 `type: file`。desk 上技能树列表仍随 `currentProject` backend 作用域刷新。

### 6.3.1 持久化落点（v1）

| 场景 | 事实源 | API |
|---|---|---|
| Desk 本机项目（`electron` + `backend !== remote`） | `~/.Sally/config/project-content-sources/{projectId}.json` | `POST /api/project/get_content_sources`、`set_content_sources` |
| Enterprise / 云端项目（浏览器、`backend === remote`、Desk 连云项目） | DB 表 `project_content_sources`（`(project_id, scope_email, type_id)` 唯一；`project_id === 0` 时 `scope_email` 为当前用户） | 同上 |
| 纯前端降级 | `localStorage`（`sally_project_sources_v1:{projectRef}`） | API 失败或未启用时读缓存 |

客户端统一经 `project-sources/persistence.ts`：`usesProjectContentSourcesApi` 判定后走 API，并始终把最近成功快照写入 `localStorage` 作离线缓存。

### 6.4 配置示例（示意）

**wiki**

```json
{
  "enabledFeatures": ["index", "ingest"]
}
```

（具体字段由 `wiki` 插件 `ConfigPanel` 与迁移逻辑定义；可与原 `getProjectWikiEnable` 合并为「无实例 = 未安装」。）

**zotero**

```json
{
  "libraryMode": "project",
  "linkedUserId": "..."
}
```

（与现有 `zotero-tab` 项目级配置对齐，迁入 `config`。）

---

## 7. 插件接口（ProjectSourcePlugin）

内置插件位于 `packages/chat-list/project-sources/plugins/{typeId}/`（实施阶段创建）。

```ts
export interface ProjectSourcePlugin {
  meta: {
    typeId: string;
    version: number;
    labelKey: string;
    icon: LucideIcon;
    category: 'integration' | 'connector';
    /** wiki / zotero 为 false；未来浏览器等可为 true */
    allowMultiple: boolean;
    /** 可选插件均为 true；files 不通过此接口注册 */
    deletable: true;
  };

  /** 是否出现在「添加来源」目录（含 desk/enter、local/remote 等） */
  isAvailableInCatalog: (ctx: {
    build: 'desk' | 'enter';
    project: IProject;
  }) => boolean;

  /** 添加或编辑实例时的配置 UI；无配置可省略 */
  ConfigPanel?: React.ComponentType<SourceConfigPanelProps>;

  validateConfig?: (config: unknown) => { ok: boolean; messageKey?: string };

  /** 来源浏览侧栏（原 WikiTab / ZoteroTab / 文件树） */
  LibraryPanel: React.ComponentType<SourceLibraryPanelProps>;

  /**
   * 中间预览槽位内容。省略时可配合 Core 的 previewAdapter（见 §12）。
   * 浏览器 WebView、Wiki 图谱等建议完整自实现 PreviewPanel。
   */
  PreviewPanel?: React.ComponentType<SourcePreviewPanelProps>;

  /** 将 Library 选中项转为预览句柄；默认由 LibraryPanel 直接构造 handle */
  buildPreviewHandle?: (selection: unknown) => SourcePreviewHandle | null;

  healthCheck?: (
    instance: ProjectSourceInstance,
    project: IProject,
  ) => Promise<'ok' | 'warning' | 'error'>;

  onInstall?: (project: IProject, config: unknown) => Promise<void>;
  onUninstall?: (project: IProject, instance: ProjectSourceInstance) => Promise<void>;

  /** 聊天上下文、Agent 提示（可选） */
  contextAdapters?: SourceContextAdapter[];
}

/** 插件内部 payload 形状自定；Core 只透传 */
export type SourcePreviewPayload = unknown;

export interface SourcePreviewHandle {
  /** 稳定键：去重、持久化「上次预览」、file_watcher 匹配 */
  key: string;
  title?: string;
  payload: SourcePreviewPayload;
}

export interface SourceLibraryPanelProps {
  project: IProject;
  /** files Core 时 instance 为合成占位 */
  instance: ProjectSourceInstance | CoreFilesInstancePlaceholder;
  onClose: () => void;
  /** 打开中间预览区（推荐）；替代直接 dispatch 事件 */
  onOpenPreview: (handle: SourcePreviewHandle) => void;
  onClosePreview?: () => void;
}

export interface SourcePreviewPanelProps {
  project: IProject;
  instance: ProjectSourceInstance | CoreFilesInstancePlaceholder;
  handle: SourcePreviewHandle;
  onClose: () => void;
  /** Wiki 内链、预览内跳转另一词条/文件等 */
  onOpenPreview?: (handle: SourcePreviewHandle) => void;
}
```

**files（Core）**

- 不注册为 `ProjectSourcePlugin`
- `CoreFilesPanel` + `CoreFilesPreviewPanel`（包装现有 `useFilePreview` + `FilePreview`）
- `deletable` 在类型系统层不可表达

**注册**

```ts
// project-sources/registry.ts
registerProjectSourcePlugin(wikiPlugin);
registerProjectSourcePlugin(zoteroPlugin);

// apps/chat 入口 side-effect import
import 'chat-list/project-sources/plugins/wiki';
import 'chat-list/project-sources/plugins/zotero';
```

---

## 8. 路由设计

### 8.1 路径

| 路径 | 页面 | 说明 |
|---|---|---|
| `/` 或 `/p/{ref}` | `ChatWorkspace` | 聊天首页 |
| `/skills` | `SkillsWorkspace` + `SkillsLibraryShell` | **全局**技能库，与项目来源无关；`/p/{ref}/skills` 重定向到此 |
| `/files` 或 `/p/{ref}/files` | `FilesLibraryWorkspace` | **仅** files 核心面板 |
| `/p/{ref}/source/{instanceId}` | `PluginLibraryWorkspace` | 某一已安装插件 |

企业端 numeric `/p/:projectId` 与 desk 端 `encodeProjectRef` 路径**均**适用上述子路径。

### 8.2 Workspace 行为

- `FilesLibraryWorkspace`：布局同现 `ProjectFilesWorkspace`（可调整宽度、右侧 `ChatWorkspace`），侧栏挂载 `CoreFilesPanel`
- `PluginLibraryWorkspace`：
  1. 解析 `instanceId` → `GET` 快照中的 instance
  2. `registry.get(instance.typeId)` → `LibraryPanel`
  3. 若 instance 不存在、已禁用、或 handler 不可用 → `Navigate` 到 `/files` 或聊天首页

### 8.3 切换项目保留视图

扩展 `projectHomeWithActiveView`（`chat-project-path.ts`）：

```text
/p/a/files        → 切换项目 → /p/b/files
/p/a/source/uuid  → 切换项目 → /p/b/source/uuid' 
```

Fallback 规则：

1. 若新项目存在**相同 instanceId**（一般不会）→ 保留
2. 否则若存在**相同 typeId** 的实例 → `/p/b/source/{thatId}`
3. 否则 → `/p/b/files`

### 8.4 与 `:agent/*` 路由顺序

在 `createHashRouter` 中保持：**显式** `files`、`source/:instanceId` 注册在 `{ path: ':agent/*' }` **之前**。

### 8.5 URL 与「当前打开的文档」（已确认：不写进地址栏）

**原则**：URL 只表达**在哪个项目、哪个库壳**（聊天首页、`/files`、`/source/:instanceId`、`/skills`）。**不**在 query、hash 或额外 path 段里编码「正在预览哪一份内容」。

| 载荷 | 存放位置 | 生命周期 |
|---|---|---|
| 核心 files 预览路径 | `sessionStorage`（`sally-workspace-preview-path` + store） | 仅 **`/files`（及同壳）** 读写；用于 `/files` ↔ 聊天首页切换时恢复 |
| Wiki / 插件预览 handle | React 状态（`WorkspacePreviewContext`） | `persistSession: false`；换来源路由、回聊天首页、刷新 → 不保证恢复 |
| 聊天 → 库「带着打开某文件」 | 单次 `navigate(..., { state })` 或内存 API | 仅当次导航有效，**不**同步到地址栏 |
| 聊天首页就地预览 | `useFilePreview` 内存态 | 离开聊天壳或未监听预览时关闭 |

**接受的代价**：刷新或新开标签无法从 URL 还原当时打开的文档；复制地址栏不能作为「打开这篇 wiki/文件」的链接（除项目/库壳层级）。

**不做的事（避免回退）**：`?open=encodeURIComponent(path)`、catch-all `/files/~/**`、在 URL 里写 wiki **展示名**（不稳定；解析仍用 `wikiResolveLink` → 内存/state 打开）。

---

## 9. API 设计（形状统一，desk / 企业各实现）

前缀示意：`/api/projects/{projectRef}/sources`

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/plugins` | 返回 `ProjectSourcesSnapshot.plugins` |
| `POST` | `/plugins` | Body: `{ typeId, config?, title? }`；校验 catalog、唯一 typeId |
| `PATCH` | `/plugins/:id` | 更新 `title`、`enabled`、`config`、`order` |
| `DELETE` | `/plugins/:id` | 调用 `onUninstall` 后删除记录 |

**无**「删除 files」接口。files 能力始终由项目沙箱 API（现有 file service）提供。

客户端 Hook：

```ts
useProjectSourcePlugins(projectRef): {
  plugins: ProjectSourceInstance[];
  loading: boolean;
  addPlugin(typeId, config?): Promise<ProjectSourceInstance>;
  removePlugin(id): Promise<void>;
  updatePlugin(id, patch): Promise<void>;
  refresh(): void;
}
```

监听 `project_changed` 与安装/卸载成功后 `refresh`。

---

## 10. 左侧导航交互

### 10.1 项目行结构（展开态）

```text
▼ [项目名称]
    聊天                 → projectHome
    文件                 → .../files        （常驻）
    Wiki                 → .../source/{id}  （已安装时）
    Zotero               → .../source/{id}  （已安装时）
    ＋ 添加来源            → 打开 Catalog
```

### 10.2 交互约定

| 操作 | 行为 |
|---|---|
| 点击项目名称/图标 | 进入该项目**聊天首页**（不再 toggle 文件面板） |
| 点击展开箭头 | 仅展开/收起二级菜单 |
| 点击「文件 / Wiki / …」 | `navigate` 对应路由；移动端 `onOpen(false)` |
| 高亮 | 路径匹配 `/files`、`/source/:id` 或聊天首页 |

### 10.3 「添加来源」Catalog

1. `registry.listCatalog({ build, project })`：所有 `isAvailableInCatalog === true` 的插件
2. 过滤：已安装且 `allowMultiple === false` 的 `typeId` 不再展示（或展示为禁用并说明「已添加」）
3. 选择类型（目录项含 `descriptionKey` 说明）→ **继续** → `ConfigPanel`（若有）→ **确认添加** → `addPlugin` → 可选跳转到新 `source/{id}`

### 10.4 移除来源

- 入口：二级项右键/长按菜单，或插件设置内的「移除此来源」
- 流程：确认 → `onUninstall` → `DELETE` → 若当前路由在该 instance → 退回 `/files`

---

## 11. 中间栏 UI 变更

### 11.1 移除 FileListViewer 顶部 Tab

- `index.desk.tsx` / `index.enter.tsx` 仅保留 **Files** 条（已移除 wiki/zotero Tab 与相关 state）
- 文件能力在 `ProjectFilesSidebar` → `FileListViewer`；Wiki / Zotero 仅在插件 `LibraryPanel`（`WikiTab` / `ZoteroTab` 包装）

### 11.2 共享布局（三栏）

`FilesLibraryWorkspace` / `PluginLibraryWorkspace` 统一结构：

```text
WorkspaceListSidebarLayout
├── sidebar: LibraryPanel（插件 / CoreFilesPanel）
└── main: ProjectWorkspaceMain
         ├── WorkspacePreviewHost（中，可折叠）
         └── ChatWorkspace（右，仅聊天区；预览外壳上移后不再内含 FilePreview）
```

- `onClose`（Library 顶部关闭）→ 回到项目聊天首页，并 `closePreview()`
- 浏览与预览通过 `WorkspacePreviewContext`（或等价 Provider）通信，见 §12

### 11.3 插件独立 UI

每个插件目录自包含：

```text
project-sources/plugins/wiki/
  index.ts             # registerProjectSourcePlugin(...)
  wiki-config.tsx      # ConfigPanel（可选）
  wiki-library.tsx     # LibraryPanel → 原 WikiTab
  wiki-preview.tsx     # PreviewPanel → 词条页 / 图谱等
```

企业端与桌面端若 UI 有差异，使用 `.enter.tsx` / `.desk.tsx` 变体后缀（与现有 monorepo 约定一致）。

---

## 12. 预览区设计（Workspace Preview）

### 12.1 原则

| 归属 | 内容 |
|---|---|
| **Core** | 预览槽位外壳：宽度、`react-resizable-panels`、折叠/展开、关闭按钮、与聊天的分屏比例、`ColResizeDragShield`、桌面端与移动端「全屏预览」策略 |
| **插件（或 Core files 适配器）** | 预览区**内部 UI**：文件阅读器、Wiki 词条、Zotero 元数据/附件、浏览器 WebView |
| **不在每个插件重复实现** | 三栏 Panel 编排、聊天列、全局「收起聊天」控件 |

用户路径（与产品心智一致）：

1. 左侧 Nav 选来源（文件 / Wiki / …）→ 进入对应 library 路由  
2. **LibraryPanel** 展示列表/树（文件树、Wiki 索引、Zotero 库）  
3. 点击一项 → **PreviewPanel** 在中间展示详情  
4. 右侧聊天独立；选中文件/词条时可继续 `mergeDataContextItems` 加到输入框  

```mermaid
sequenceDiagram
  participant LP as LibraryPanel 插件
  participant Ctx as WorkspacePreviewContext
  participant Host as WorkspacePreviewHost Core
  participant PP as PreviewPanel 插件
  participant Chat as ChatWorkspace

  LP->>Ctx: onOpenPreview(handle)
  Ctx->>Host: previewState 更新
  Host->>PP: handle + instance
  PP-->>Chat: 可选：更新 data context
  Note over Host,Chat: 外壳分屏由 Core 控制
```

### 12.2 预览状态模型

```ts
interface WorkspacePreviewState {
  /** 'core:files' 或插件 instance UUID */
  sourceInstanceId: string;
  handle: SourcePreviewHandle;
}

interface WorkspacePreviewContextValue {
  preview: WorkspacePreviewState | null;
  openPreview: (state: WorkspacePreviewState) => void;
  closePreview: () => void;
  /** 同来源内替换预览（如 Wiki 内链） */
  replacePreview: (handle: SourcePreviewHandle) => void;
}
```

Provider 挂载在 `ProjectWorkspaceMain`（包裹 PreviewHost + Chat），使 Library 与 Preview 共享同一 context。

**解析渲染**：

1. `sourceInstanceId === 'core:files'` → `CoreFilesPreviewPanel`  
2. 否则 `GET instance` → `registry.get(typeId)` → 若存在 `PreviewPanel` 则渲染  
3. 若插件未提供 `PreviewPanel` 但注册了 `previewAdapterId` → Core 适配器表（见 12.4）  
4. 均不满足 → 空态 + 关闭  

### 12.3 各内置来源的预览分工（首版）

| 来源 | LibraryPanel 点击 | Preview payload 示例 | 预览实现 |
|---|---|---|---|
| **files** | 文件树节点 | `{ kind: 'project-file', path, store: 'project' }` | Core：`useFilePreview` + `FilePreview` |
| **wiki** | 词条 / 图谱入口 | `{ kind: 'wiki-page', pagePath }` 或 `{ kind: 'wiki-graph' }` | 插件：`WikiPreviewPanel`（词条用 `wiki-page-viewer`，图谱从 `FilePreview` 迁出） |
| **zotero** | 文献行 | `{ kind: 'zotero-item', key }` 或附件 `{ kind: 'project-file', path }` | 插件：元数据视图；PDF 附件可 `onOpenPreview` 转 Core 文件预览适配器 |

Wiki **不再**依赖全局 `wiki_navigate` 拼路径进通用 FilePreview；改为 `onOpenPreview` 在 wiki 插件内闭环。Zotero「加到聊天」仍在 Library 多选区，与预览独立。

### 12.4 预览适配器（可选，复用文件管线）

供「本质是项目路径」的预览复用 Core 逻辑，避免每个插件复制 `useFilePreview`：

```ts
interface ProjectPreviewAdapter {
  adapterId: string;
  match: (handle: SourcePreviewHandle) => boolean;
  render: React.ComponentType<SourcePreviewPanelProps>;
}
```

files 默认适配器 `project-file`；wiki 附件 PDF 等可调用：

```ts
openPreview({
  sourceInstanceId: 'core:files',
  handle: { key: `file:${path}`, payload: { kind: 'project-file', path } },
});
```

### 12.5 与现有事件兼容

| 机制 | 现状 |
|---|---|
| `openWorkspaceContent` | 统一入口（`workspace-open-target.ts`），派发 `open_file_preview` / `wiki_navigate` |
| `open_file_preview` / `wiki_navigate` | **聊天首页** → `ChatWorkspaceWithPreview` 内置预览；**库路由** → `ProjectWorkspaceShell.onGlobalOpenFromChat` → 中间 `WorkspacePreviewHost`（互斥挂载） |
| 侧栏点选 | `WorkspacePreviewContext.openProjectFilePreview` / `openWorkspacePreview`（不经全局事件） |
| `file_watcher_change` | 当前打开路径匹配时由 shell / 聊天侧 `useWorkspaceFilePreview` 刷新 |
| `previewLoadingPath` | LibraryPanel 订阅 context loading |

### 12.6 切换来源与关闭行为

| 场景 | 行为 |
|---|---|
| Nav 从 Wiki 切到 Zotero | `closePreview()`；可选日后按 `localStorage` 恢复各 instance 上次 handle |
| 用户点预览关闭 | 仅收起中间栏；聊天列保留（同现 `handleClosePreview`） |
| 离开 library 路由（回聊天首页） | `closePreview()` |
| 移除 wiki 插件实例 | 若当前预览属于该 instance → `closePreview()` |
| 移动端 | 预览可用全屏 `Sheet` 承载同一 `PreviewPanel`，外壳策略不同、插件 UI 复用 |

### 12.7 ChatWorkspace 要点

- **聊天首页**：`ChatWorkspaceWithPreview` — 内置预览列 + 监听 `openWorkspaceContent` 事件。
- **库路由 / Skills**：`filePreviewPlacement="delegated"` — 仅 `ChatRender`；预览由父壳中间列承担；`chatPanelRef` 挂在父级 `Panel` 上。
- **Skills**：`SkillsLibraryShell`（§6.3.3），中间技能预览 + delegated 聊天，不接入 `WorkspacePreviewContext`。

### 12.8 实施注意

- 插件 **禁止** 在 `LibraryPanel` 内嵌第二套「详情分栏」占满 main 区；详情一律走 `onOpenPreview` → 中间槽位，保证聊天列始终同一位置。  
- 预览区 toolbar（保存、外链编辑）由 `PreviewPanel` 或适配器自带；Core 外壳只提供可选的统一顶栏挂载点 `previewChromeSlot`（后续迭代）。  

### 12.9 聊天区打开 wiki / 文件路径（无 URL 深链）

聊天 Markdown（`[[wiki]]`、`wiki/` 链接）、工具卡片、Agent 引用路径时，**统一经一层 opener**（建议模块名 `openWorkspaceContent` / `workspace-open-target.ts`），**不**扩展路由表、**不**写地址栏。

#### 判定与行为

| 输入 | 行为 |
|---|---|
| `wiki/` 或 `[[页名]]` | **页名**（无 `/`、无 `.md` 后缀，如 `wiki/预训练范式`）→ `wikiResolveLink`；**磁盘路径**（如 `wiki/concepts/foo.md`）→ 直接 `openWorkspaceContent` |
| 可选：进库打开（产品开关） | `navigate('/p/{ref}/source/{wikiInstanceId}')` + **`location.state` 或紧接 `openWorkspacePreview`**（状态不落 URL） |
| 项目相对路径（非 `skills/`） | `openWorkspaceContent` → 聊天首页：**聊天内置**预览；库路由：**中间**预览（与侧栏共用一套 shell loader） |
| `skills/…` | `navigate('/skills')` + `openPreview(..., { store: 'skills' })`（Skills 壳，§6.3.3） |

#### 实现收口（P6 后续）

1. `markdown/link.tsx`：wiki 链调用 opener，逐步替代裸 `dispatchWikiNavigate`（事件可保留为 opener 内部实现）。
2. 库内仍只用 `WorkspacePreviewContext.openWorkspacePreview` / `openProjectFilePreview`；聊天侧调用 opener，由 opener 根据 `location.pathname` + 是否已装 wiki 来源分支。
3. **禁止**为「打开文档」新增 URL 参数（见 §8.5）。

#### 与遗留事件

| 机制 | 角色 |
|---|---|
| `wiki_navigate` / `open_file_preview` | 聊天首页 → `ChatWorkspaceWithPreview`；库路由 → `ProjectWorkspaceShell`（互斥挂载，避免双预览） |

---

## 13. 内置插件 Catalog 约定（首版）

| typeId | allowMultiple | desk 本地项目 | desk remote | enter |
|---|---|---|---|---|
| `files` | —（Core） | 始终有 | 始终有 | 始终有 |
| `wiki` | false | 可添加 | 可添加 | 可添加 |
| `zotero` | false | 可添加 | **不可添加** | **不可添加**（若企业无 Zotero 服务则整端不可用） |

（enter 是否提供 Zotero 以产品为准；当前 Tab 仅 desk 有 Zotero，建议 enter Catalog 不注册 zotero 插件。）

---

## 14. 聊天上下文与 Agent

可选来源向聊天注入上下文时，建议携带 `sourceInstanceId`：

```ts
type DataContextItem =
  | { type: 'file'; data: { path: string }; ... }
  | { type: 'wiki_page'; sourceInstanceId: string; data: { path: string }; ... }
  | { type: 'zotero_item'; sourceInstanceId: string; data: { ... }; ... };
```

移除插件实例时：清理当前会话中引用该 `sourceInstanceId` 的 context 项。

各插件通过 `contextAdapters` 声明默认 hint（与现 `buildWikiContext` / `buildZoteroContext` 对齐）。

---

## 15. 迁移策略

### 15.1 新模型默认

- **不**为老用户自动创建 Wiki / Zotero 实例；默认侧栏仅 **文件**。
- 用户需要时从 Catalog 添加；添加后行为与现 Tab 内一致。

### 15.2 旧本地状态

| 旧机制 | 迁移 |
|---|---|
| `getProjectWikiEnable` / localStorage | 可选：首次启动若曾为 `true`，提示一次「是否添加 Wiki 来源」；**不**静默创建（与「默认仅 files」一致） |
| 文件列表 Tab 习惯 | `/files` 路径保留，书签仍有效 |
| `projectHomeWithActiveView` 仅认 `/files` | 扩展认 `/source/:id` |

### 15.3 兼容期（可选，一个版本）

FileListViewer 若短期保留 Tab：Tab 切换时 `navigate` 到对应路由，以路由为准；下一版本移除 Tab。

---

## 16. 实施阶段建议

| 阶段 | 交付物 |
|---|---|
| **P1** | `project-sources/types.ts`、`registry.ts`；`CoreFilesPanel`；`/files` 去 Tab；路由不变 |
| **P2** | `WorkspacePreviewContext` + `WorkspacePreviewHost`；files 预览从 `ChatWorkspace` 迁出；兼容 `open_file_preview` |
| **P3** | `wiki` / `zotero` 插件化（`LibraryPanel` + `PreviewPanel`）；`/source/:instanceId` |
| **P4** | `ProjectSourceStore` API（desk + enter）；`useProjectSourcePlugins` |
| **P5** | `ProjectList` 二级菜单 + Catalog + 移除；更新 `projectHomeWithActiveView` |
| **P6** | 聊天 Context `sourceInstanceId`；移除 `wiki_navigate` 等遗留事件；`onUninstall` 清理 |

### 16.1 实施状态（2025-12-13）

| 阶段 | 状态 | 备注 |
|---|---|---|
| P1–P5 | **完成** | 路由、二级导航、Catalog、API v1 bulk、Files 侧栏 |
| P3 预览 | **完成** | wiki/zotero `PreviewPanel`；Skills 独立 §6.3.3 |
| P6 | **部分** | `openWorkspaceContent`（`workspace-open-target.ts`）+ `link.tsx`；事件名常量集中；`wiki_navigate` 仍作监听通道；Agent/工具卡片尚未统一切入 opener |
| URL 预览深链 | **明确不做** | §8.5：文档路径不进地址栏 |
| 文件树 Wiki 角标 | **完成** | `useWikiIndexedProjectFiles` + `wiki_index_changed` / 来源变更刷新 |
| §7 ConfigPanel | **部分** | Zotero：添加来源前 `ConfigPanel` + `instance.config`；Wiki 无安装配置（进库后 guide）；库/集合链接仍在 `zotero-tab` |
| §9 REST | **未做** | 仍为 `get/set_content_sources` |
| Composer `ProjectContentPicker` | **完成** | §6.3.4：`ProjectFilePickerDialog`；仅 Files / 多来源 Tab；`closeOnAdd` 关窗 |
| §17 测试 | **待手测** | 无自动化 |

---

## 17. 测试要点

1. 新项目仅显示「文件」；添加 Wiki 后出现二级项且可进入面板。
2. 同一项目重复添加 Wiki → 409 或 Catalog 不可选。
3. 移除 Wiki 后路由从 `/source/id` 退回 `/files`；`wiki/` 目录保留策略符合 `onUninstall` 说明。
4. desk remote 项目 Catalog 无 Zotero；本地项目有。
5. 切换项目：在 Wiki 面板时落到目标项目 Wiki（若已装）或 files。
6. 企业 `/p/5/source/uuid` 与 desk `/p/local::1/source/uuid` 行为一致。
7. files 无删除入口；API DELETE 不会作用于 files。
8. 文件树点击 → 中间预览展开 → 关闭预览后聊天仍可用。
9. Wiki 点词条 → `WikiPreviewPanel`；内链跳转不换插件、中间栏更新。
10. 从 `/source/wiki-id` 切到 `/files` 再点文件，预览来源切换为 Core files。
11. `file_watcher_change` 仅刷新当前打开的项目文件预览。
12. 聊天内 `[[wiki]]` / `wiki/` 链：首页展开预览；在 Wiki 来源路由内链走插件预览；**地址栏无文档 path**（§8.5）。
13. 从聊天 `navigate` 到 `/files` 带 `state` 打开文件：刷新后预览丢失，符合设计。
14. Composer 弹窗：仅 Files 来源时文件树可见，Add to chat 后弹窗关闭。
15. Composer 弹窗：已装 Wiki/Zotero 时顶栏 Tab 切换；多选 Add to chat 后关闭。
16. Composer 图选（`onPickFiles`）仅 Files Tab；desk 连云企业项目文件列表正常。

---

## 18. 未来扩展（浏览器等）

1. 新增目录 `project-sources/plugins/browser/`，实现 `ProjectSourcePlugin`
2. 构建入口增加 side-effect `import`
3. 若允许每项目多个浏览器配置：设 `allowMultiple: true`，Catalog 允许多次 `POST` 同一 `typeId`
4. 企业租户策略：`allowedTypeIds` 限制 Catalog（服务端），客户端 `isAvailableInCatalog` 读策略缓存
5. 浏览器插件（desk）：`LibraryPanel` = 左侧 `browser/history.txt` 列表 + 右侧 `AgentBrowserPanel`；访问记录纯文本落盘；Agent `browser_*` 自动跳转 Browser 来源；见 `desk-chat/docs/agent-embedded-browser.md`

---

## 19. 文档修订

| 日期 | 说明 |
|---|---|
| 2025-12-13 | 初稿：确认默认仅 files；wiki/zotero 用户自添加；每项目每类型单实例；项目级挂载；插件化 UI |
| 2025-12-13 | 增补 §12 预览区：`WorkspacePreviewHost` / `PreviewPanel` / 三栏数据流；调整实施阶段与测试项 |
| 2025-12-13 | 确认 §8.5 / §12.9：URL 不嵌入文档路径；聊天打开 wiki/文件走内存 + session（files）+ navigate state；§1.3 非目标 |
| 2025-12-13 | P6：`workspace-open-target.ts`（`openWorkspaceContent` / `openWikiResolvedPage`）；`link.tsx` 接入 |
| 2025-12-13 | 预览清理：删 `wiki-navigate.ts` shim；`onGlobalOpenFromChat`；delegated 去掉无效 props；§12.5/§12.7 与实现对齐 |
| 2025-12-13 | §6.3.4 `ProjectContentPicker`；§16.1/§17 Composer 手测项 |