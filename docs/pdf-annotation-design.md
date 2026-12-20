# PDF 预览批注与锚点导航 - 设计与改动说明

> 状态：P0（锚点导航）已完成并验证；P1（手动批注）已完成并验证（选区「批注」按钮 → 编辑 → 保存 → 高亮渲染 → 刷新恢复，2026-12-19 在 9000 dev 实测通过）。
> P1.5（右侧批注导航条）已完成：`pdf-comments-nav.tsx`，见 §2.5。
> 范围：仅 PDF（DOCX 不做）；移动端不动；不引入新依赖；批注存储在项目根 `comments/` 目录。

## 一、功能概述

在项目工作区 PDF 预览中支持三类能力：

1. **锚点导航（P0）**：消息里的 `[p.12](docs/paper.pdf#p=12)` 链接可跳转到 PDF 指定页，并支持 `#p=12&q=<片段>` 定位页内文本。
2. **手动 PDF 批注（P1）**：选中 PDF 文字后弹出「批注」按钮，可添加/编辑/删除批注，批注以高亮形式持久化，刷新后恢复。
3. **智能体批注（P2）**：智能体通过 `pdf_add_comment` 等工具读写 sidecar，批注渲染为蓝色高亮（见 §2.7）。

## 二、整体设计

### 2.1 批注存储（Sidecar JSON）

批注不写入 PDF 本身，而是按文件路径存为独立 JSON：

```
docs/paper.pdf  →  comments/docs/paper.pdf.json
```

- 数据结构：`PdfCommentRect {x,y,w,h}`（0~1 比例坐标，缩放无关）、`PdfSelectionAnchor {page, rects, quote, prefix?, suffix?}`、`PdfComment`（含 `id / body / author: 'me'|'agent' / createdAt / updatedAt? / resolved?`）。
- 读写走 `getProjectFileService().readText/writeText`。
- 写入按路径串行（`writeChains` 队列），且写前重读合并，避免并发覆盖。
- 定位策略：优先按 rects 高亮渲染；配合 `quote + prefix/suffix`（各 40 字符上下文）做冗余定位。

### 2.2 锚点协议

| URL 片段 | 含义 |
|---|---|
| `#p=N` | 跳到第 N 页 |
| `#p=N&q=<片段>` | 跳到第 N 页并搜索定位片段 |
| `#c=<commentId>` | 跳到该批注所在页并打开编辑气泡 |

跨模块传递采用**模块级 pending anchor store**（`preview-anchor.ts`）：打开文件前 `setPendingPreviewAnchor`，预览面板挂载后按 `normalizeAnchorPath` 认领，避免 props 层层透传。

### 2.3 两套 PDF 渲染器（关键背景）

| 渲染器 | 入口 | 页 DOM | 生效构建 |
|---|---|---|---|
| `@file-viewer` 版（`FileViewerPreviewPanel`） | `components/file-preview/file-viewer-preview-panel.tsx` | `.page[data-page-number]` + `.textLayer` | desk / enterprise 构建 |
| 内置 `PdfRenderer` | `components/file-preview/index.tsx` renderers 表 | `#pdf-page-N`（已补 `data-page-number`） | 通用 / dev 构建 |

两套渲染器均已接入批注层；webpack 解析顺序决定各构建实际走哪条链路（实测 9000 端口 dev server 编译的是 `index.desk.tsx` → `FileViewerPreviewPanel` → `@file-viewer`）。

### 2.3.1 Shadow DOM 问题（P1 按钮不显示的根因与修复）

`@file-viewer` 把整个查看器渲染进 **shadow DOM**（宿主为 `.sally-file-viewer-body`），页元素 `.page[data-page-number]`、`.textLayer` 都在 shadow 树里。浏览器把文档级 `Selection` 的边界 **retarget 到 shadow 宿主**，导致：

- `anchorNode.closest('[data-page-number]')` 拿不到页元素；
- `range.getClientRects()` 返回 0 个矩形；
- 且 retarget 后的选区会误报 `isCollapsed === true`（但仍能 `toString()` 出文本——这正是工具栏能显示「复制 / 添加到上下文」而唯独没有「批注」按钮的原因）。

修复（`pdf-annotation-bridge.ts`）：

- `collectShadowRoots(scope)` / `findPdfPage(root, page)`：页元素查找自动穿透一层 shadow DOM；
- `resolvePdfSelectionAnchor(selection, scope?)`：先按 light DOM 解析（兼容内置 `PdfRenderer`），失败后用 scope 内 `shadowRoot.getSelection()` 取 shadow 树里的真实选区（anchorNode 在页内、rects 可用）；外层守卫**不能**按 `isCollapsed` 提前返回；
- `pdf-comments-layer.tsx`：所有页元素查找改走 `findPdfPage`；滚动 / 缩放监听除 light DOM 外，还在发现的各 shadowRoot 上补挂 `scroll`（capture）+ `MutationObserver`（shadow 树内的事件不会冒泡到 light DOM 观察器）；
- `text-selection-toolbar/index.tsx`：调用 `resolvePdfSelectionAnchor(selection, pdfHost)` 时传入批注宿主作为 scope。

### 2.3.2 高亮与文字错位的根因与修复（2026-12-19 实测）

实测（9000 dev，`@file-viewer` 链路）发现两个问题：

1. **垂直错位**：浏览器选区的行框（`range.getClientRects()`）按行高计算，比 pdf.js textLayer span（按字形框定位、高度≈字号）高出约 40% 且整体上浮数像素，直接存行框比例会让高亮比文字高出一截、上浮 ~3px。水平方向 Chrome 对 textLayer 的 `scaleX` 变换计算是准的，无需补偿。
2. **颜色过深**：`bg-amber-300/40` 遮挡正文。

修复（`pdf-comments-layer.tsx`）：

- `snapRectsToTextLines(pageEl, rects)`：渲染时把每个高亮矩形纵向吸附到同行 span 字形框的并集（按「行框中心落在 span 内」匹配；水平无交叠的间隙竖条退化为按同行任意 span 吸附，避免行框高度戳进相邻行）；水平坐标不动；
- 吸附放在 `recompute()` 的比例→视口换算之后、页内裁剪之前，对**所有**批注生效（含按旧行框数据存储的存量批注），无需迁移数据；
- 高亮减淡为 `bg-amber-200/30 hover:bg-amber-300/50`（智能体 `bg-sky-200/30`），下划线 `border-amber-400/sky-400`。

### 2.5 右侧批注导航条（P1.5）

`components/file-preview/pdf-comments-nav.tsx`：预览区右缘竖 rail，每条批注一根 bar（按页码 / 页内位置排序）。交互复用 `user-message-nav` 的 Dock 式波浪动画（直接 import `navBarWidth`）；hover 弹出批注卡片（页码 · 作者 · 原文引用 · 批注内容），点击经 `PdfCommentsLayer.scrollToComment` 仅滚动定位（不打开编辑气泡，`#c=` 锚点才走 `focusComment`）。滚动驱动的 `activeIndex`（视口中心最近的高亮）跟随滚动，真实 hover 优先。挂载：由 `PdfCommentsLayer` portal 进批注宿主容器（absolute，zIndex 取 `overlayZIndex + 10`，保证 hover 卡片盖过高亮层），两条渲染链路（`FileViewerPreviewPanel` / 内置 `PdfRenderer`）自动生效；颜色沿用 amber（我的）/ sky（智能体）。


### 2.4 选区工具栏接入

「批注」按钮加在既有 `TextSelectionToolbar`（复制与「添加到上下文」之间），非新建工具栏。判定条件：选区落在带 `data-pdf-annotation-host` 的容器内，且 `getPdfAnnotationTarget()` 有活动目标。

### 2.6 左上角目录面板（P1.6）

`components/file-preview/pdf-toc-panel.tsx`：批注宿主容器左上角的悬浮按钮，点开弹出「页面 / 章节 / 批注」三个 tab。页面 tab 为页码网格（打开时实时统计 `[data-page-number]`，懒渲染也能拿到）；章节 tab 懒加载 PDF 书签大纲（缩进树，dest 解析失败只显示标题）；批注 tab 列出当前文档的批注（页码 · 作者 · 原文引用 · 批注内容），点击定位到批注所在位置。点击页面 / 章节 / 批注项都**不关闭**面板，点击文档区域才收起（面板外 mousedown）。点击统一走 `PdfCommentsLayer.scrollToPage` / `scrollToComment`（翻页 + 等页元素 + 居中滚动，不打开编辑气泡）。大纲数据经 `PdfCommentsLayer` 的新可选 prop `getPdfOutline` 注入：内置 `PdfRenderer` 用已加载的 `pdfDoc.getOutline()`；`FileViewerPreviewPanel` 因查看器 handle 不暴露大纲，懒加载 pdfjs 独立解析一份（`url` 或 `File`，用完销毁）。批注列表经 `comments` prop 注入（与右侧导航条共用 `navComments` 排序结果）。层去掉了无批注时的整体早退，目录按钮在无批注文档同样可用。zIndex 取 `overlayZIndex + 12`。

### 2.7 智能体批注（P2）

**工具**（`desk-chat/server` 与 `enterprise-chat/server` 的 `services/agent-loop/tools/pdf-comments.ts`）：

- `pdf_list_comments(path, author?)`：读 sidecar 返回精简字段（id / page / quote / body / author / createdAt / resolved）；
- `pdf_add_comment(path, page, quote, body, prefix?, suffix?)`：新增 `author: 'agent'` 批注，同页同文同内容视为重复跳过；
- `pdf_remove_comment(path, comment_id)`：只允许删除 `author === 'agent'` 的批注。

**暴露链路（三层，缺一层模型就看不到工具）**：registry 注册 → 前端 run 的 `tools` 池（`plugins/sally-chat/server-agent-loop-ui.tsx` 与 `index.tsx` 对称双写）→ `dynamic-state.ts` 的 `DEFAULT_TOOLS`（常驻，无需 `siege "tool install"`）。

**坐标在服务端解析**：服务端无 DOM，但 `pdf_add_comment` 用 pdfjs `getTextContent()` 读该页文本——与 `file_read` 抽取 PDF 的文本是同一套，模型复制的 quote 匹配率最高。按 quote（prefix/suffix 消歧）定位字符区间后，用 `Util.transform` 把命中 text item 换算成页内比例坐标，同行相邻 item 合并成一条高亮。指定页找不到时扫描其它页并纠正页码。工具结果返回 `located: true/false`，失败时提示模型用 `file_read` 复制原文重试，避免「写入成功但没有高亮」的静默失败。

**前端兜底**：`pdf-annotation-bridge.ts` 的 `findQuoteRects` 用「无分隔符 / 补空格」两种拼法在 textLayer 里搜索（PDF 的 span 之间未必有空格字符，中文与英文需要不同拼法）。仅处理 `rects` 为空的旧批注或服务端定位失败的批注。定位不到的批注，打开编辑气泡时提示「在当前页找不到这段原文，无法显示高亮」。

**刷新（不轮询）**：agent 首次写入会新建 `comments/<dir>/` 目录，`fs.watch` 对这种刚创建目录下的事件经常漏发。所以主通路是 `tool.result` 事件——`pdf_add_comment` / `pdf_remove_comment` 成功即派发 `pdf_comments_changed`，批注层重读 sidecar；快照比对，内容不变不重渲染。`file_watcher_change` 保留，覆盖其它窗口 / 外部编辑。

## 三、改动清单

### 新增文件

| 文件 | 职责 |
|---|---|
| `packages/chat-list/workspace-preview/pdf-comments.ts` | sidecar 读写：`pdfCommentsPath / readPdfComments / savePdfComment / removePdfComment`，类型定义，串行写队列 |
| `packages/chat-list/workspace-preview/pdf-annotation-bridge.ts` | 模块级活动目标（`set/clear/getPdfAnnotationTarget`）；`resolvePdfSelectionAnchor`（`range.getClientRects()` 相对页归一化、`closest('[data-page-number]')`、textLayer 取 prefix/suffix） |
| `packages/chat-list/components/file-preview/pdf-toc-panel.tsx` | 左上角悬浮目录面板：页面网格 + 章节大纲树（见 §2.6） |
| `packages/chat-list/components/file-preview/pdf-comments-nav.tsx` | 右侧批注导航条：Dock 波浪动画 + hover 批注卡片（含原文引用）+ 点击跳转（见 §2.5） |
| `packages/chat-list/components/file-preview/pdf-comments-layer.tsx` | 高亮层 + hover 气泡 + 编辑气泡（保存/删除/发送到对话），`createPortal` 到 body；我的批注琥珀色、智能体蓝色；滚动/缩放/懒加载用 rAF + ResizeObserver + MutationObserver 重算；监听 `pdf_comments_changed`（agent 工具结果）与 `file_watcher_change` 刷新，不轮询；支持 `#c=` 锚点跳转打开气泡；「发送到对话」生成 `[p.N](path#p=N&c=id)` 回链 |

### 修改文件

| 文件 | 改动 |
|---|---|
| `components/file-preview/file-viewer-preview-panel.tsx` | 新增 props `anchor? / anchorSeq? / docCommentPath?`；`ready` 后 `applyViewState({page})` + `searchDocument(quote)`；容器加 `data-pdf-annotation-host` 并挂载 `PdfCommentsLayer` |
| `components/file-preview/renderers/pdf-renderer.tsx` | 根 div 加 `data-pdf-annotation-host`，页容器加 `data-page-number`，挂载 `PdfCommentsLayer` |
| `components/file-preview/index.desk.tsx` / `index.enter.tsx` | 订阅 pending anchor 认领跳转；`isPdfPreview` 判定后传 `docCommentPath` |
| `components/text-selection-toolbar/index.tsx` | `handleMouseUp` 检测 `[data-pdf-annotation-host]` 内选区并解析锚点；新增「批注」按钮（条件渲染） |
| `packages/chat-list/workspace-preview/workspace-open-target.ts` | `parseDocHref` 解析 `#p/q/c`；`dispatchOpenFilePreview` / `openWorkspaceContent` 携带 anchor |
| `components/chat-list/...`（P0 链路） | 消息内 doc 链接点击时解析 anchor 并分发 |
| desk / enterprise `fs.ts`（服务端） | PDF 解析改用 pdfjs-dist，输出 `## [Page N]` 页码标记，供提示词约定引用格式 |
| 语言包 `zh-CN/base.json` / `en-US/base.json` | 新增 `common.pdf_comment_*` 文案 |

## 四、数据流

### 手动批注

```
选区 → TextSelectionToolbar.handleMouseUp
     → resolvePdfSelectionAnchor（rects 归一化 + quote/prefix/suffix）
     → PdfCommentsLayer 编辑气泡 → savePdfComment → comments/<path>.json
     → 同窗口 applyComments；agent 写入走 tool.result → pdf_comments_changed；
       其它窗口走 file_watcher_change → 层内重读 sidecar → 高亮渲染
```

### 批注回链导航

```
发送到对话 → 消息 [p.N](path#p=N&c=id)
→ parseDocHref 解析 anchor → setPendingPreviewAnchor
→ openWorkspaceContent(path, {anchor})
→ 预览面板认领 → applyViewState({page}) / scrollToPage
→ PdfCommentsLayer 定位批注 → scrollIntoView + 打开编辑气泡
```

## 五、已知约束与排查要点

- **Shadow DOM（最重要）**：`@file-viewer` 的 PDF 页面在 shadow 树里，任何 `querySelector` / `closest` / 事件监听都要显式穿透（见 §2.3.1）；按钮不显示时优先确认这一层，其次才是旧包问题（`document.querySelector('[data-pdf-annotation-host]')` 应非 null）。
- **构建差异**：9000 端口 dev server 实测编译 `index.desk.tsx`（走 `@file-viewer`），与 desk/enterprise 同链路。
- **z-index**：`PdfCommentsLayer` 支持 `overlayZIndex`（默认 70，全屏传 220），避免全屏预览被盖住。
- **TS 检查**：仓库 TS 4.9.5，`@types/d3-dispatch` 含 TS5 语法会跳过语义检查；验证时需临时替换为桩并加 `--types react`，检查后还原。
- 既有告警（勿修）：`uuid` 无声明文件、`@api/doc` 解析失败、`Blob.name`、i18n 键类型、`@types/d3-dispatch`。

## 六、后续规划

- **P1 收尾**：内置 `PdfRenderer` 路径补 `#p=` / `#c=` 锚点消费（可复用其 `scrollToPage`）。
- **P2 智能体批注**：已完成，见 §2.7。
