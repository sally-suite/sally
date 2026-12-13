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

打通预览的方式：

- `ProjectFilesWorkspace` 中 `onPreviewFile` → 自定义事件 `open_file_preview`（`detail.path`、`detail.store`）
- `ChatWorkspace` 监听并调用 `openPreview`
- Wiki 内链：`wiki_navigate` → 拼 `wiki/...md` 路径再走文件预览管线
- 特殊虚拟路径：如 `*.wikigraph` 在 `use-file-preview.ts` 内分支处理

问题：浏览在 library 侧栏，预览逻辑却集中在 **通用 FilePreview**，Wiki/Zotero/文件共用「路径字符串」耦合，新来源（浏览器 WebView 等）难以插入。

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
| `/skills` 或 `/p/{ref}/skills` | `SkillsWorkspace` | 不变 |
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
3. 选择类型 → `ConfigPanel`（若有）→ `validateConfig` → `POST` → 可选跳转到新 `source/{id}`

### 10.4 移除来源

- 入口：二级项右键/长按菜单，或插件设置内的「移除此来源」
- 流程：确认 → `onUninstall` → `DELETE` → 若当前路由在该 instance → 退回 `/files`

---

## 11. 中间栏 UI 变更

### 11.1 移除 FileListViewer 顶部 Tab

- `index.desk.tsx` / `index.enter.tsx` 中 **删除** files/wiki/zotero Tab 条
- 文件能力并入 `CoreFilesPanel`（可保留 `index.desk.tsx` 内文件树逻辑，去掉 wiki/zotero 分支）
- Wiki / Zotero 迁入对应插件的 `LibraryPanel`（包装现有 `WikiTab`、`ZoteroTab`）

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

### 12.5 与现有事件兼容（迁移）

| 旧机制 | 新机制 |
|---|---|
| `open_file_preview` | Provider 内监听 → 转为 `core:files` + `project-file` handle（一个版本兼容） |
| `wiki_navigate` | wiki 插件 `LibraryPanel` / `PreviewPanel` 内 `onOpenPreview`；短期可保留转发 |
| `file_watcher_change` | Core files 适配器：仅当 `preview.handle.key` 对应当前 path 时刷新 |
| `previewLoadingPath` 回传树节点 | LibraryPanel 订阅 context 中 loading 状态（由 Core 预览加载暴露） |

### 12.6 切换来源与关闭行为

| 场景 | 行为 |
|---|---|
| Nav 从 Wiki 切到 Zotero | `closePreview()`；可选日后按 `localStorage` 恢复各 instance 上次 handle |
| 用户点预览关闭 | 仅收起中间栏；聊天列保留（同现 `handleClosePreview`） |
| 离开 library 路由（回聊天首页） | `closePreview()` |
| 移除 wiki 插件实例 | 若当前预览属于该 instance → `closePreview()` |
| 移动端 | 预览可用全屏 `Sheet` 承载同一 `PreviewPanel`，外壳策略不同、插件 UI 复用 |

### 12.7 ChatWorkspace 重构要点

- 将现 `ChatWorkspace` 内 **FilePreview 所在 Panel** 抽到 `WorkspacePreviewHost`，或拆出 `ChatOnlyPanel` + 由 `ProjectWorkspaceMain` 统一横向 `PanelGroup`。
- `ChatWorkspace` 仅保留聊天与编辑器 Tab（OnlyOffice）相关逻辑；**不再**监听 `open_file_preview`（迁到 Provider 或 Workspace 层）。
- Skills 工作区若保留独立预览，可继续使用 `previewResolveService` 模式，或同样接入 `WorkspacePreviewContext`。

### 12.8 实施注意

- 插件 **禁止** 在 `LibraryPanel` 内嵌第二套「详情分栏」占满 main 区；详情一律走 `onOpenPreview` → 中间槽位，保证聊天列始终同一位置。  
- 预览区 toolbar（保存、外链编辑）由 `PreviewPanel` 或适配器自带；Core 外壳只提供可选的统一顶栏挂载点 `previewChromeSlot`（后续迭代）。  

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

---

## 18. 未来扩展（浏览器等）

1. 新增目录 `project-sources/plugins/browser/`，实现 `ProjectSourcePlugin`
2. 构建入口增加 side-effect `import`
3. 若允许每项目多个浏览器配置：设 `allowMultiple: true`，Catalog 允许多次 `POST` 同一 `typeId`
4. 企业租户策略：`allowedTypeIds` 限制 Catalog（服务端），客户端 `isAvailableInCatalog` 读策略缓存
5. 浏览器插件：`PreviewPanel` 内嵌 WebView；`LibraryPanel` 为书签/历史列表

---

## 19. 文档修订

| 日期 | 说明 |
|---|---|
| 2025-12-13 | 初稿：确认默认仅 files；wiki/zotero 用户自添加；每项目每类型单实例；项目级挂载；插件化 UI |
| 2025-12-13 | 增补 §12 预览区：`WorkspacePreviewHost` / `PreviewPanel` / 三栏数据流；调整实施阶段与测试项 |