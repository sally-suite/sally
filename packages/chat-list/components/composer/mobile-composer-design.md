# 移动端输入框（Mobile Composer）设计文档

## 1. 背景与目标

当前移动端（Capacitor 壳，加载 sally-chat 的 `.mobile` 变体产物）复用桌面端 Composer：
输入区默认 2~4 行 + 底部一整条操作栏（语音 / 技能 / Bot / 附件 / 右侧动作 / 发送按钮），
在手机上纵向空间占用大、按钮触控目标小、操作密度过高。

目标：提供移动端 IM 风格的输入框——

- **两行卡片**：第一行是输入框（单行起，自适应展开，上限约 5 行）；第二行是工具栏——左侧 `+` 按钮，右侧动作与发送图标；
- 附件预览浮在输入卡片上方；
- `+` 展开移动端菜单（底部 ActionSheet），收纳技能、上传、MCP、权限模式等低频能力；
- 软键盘 Enter 行为可切换（发送 / 换行）；
- 桌面端与企业端行为完全不变（build-time 变体切换，非运行时判断）。

## 2. 现状梳理

### 2.1 组件结构

```
composer/
├── index.tsx                 # ChatComposer：接 ChatContext，包 QuickReply + Commands + Composer（外层逻辑通用，不动）
└── Composer/
    ├── index.tsx             # 核心 Composer：输入区 + 底部操作栏 + Plus 折叠菜单 + Enter 模式
    ├── ComposerInput.tsx     # 包 Input，rows=4、autoSize、enterKeyHint="send"
    ├── Input.tsx             # textarea 封装（⚠️ 有自动 focus 逻辑，见 2.3）
    ├── Action.tsx            # 图标按钮（h-7，桌面尺寸）
    ├── SendButton.tsx        # 发送 / 停止（PauseCircle）按钮
    ├── FileList.tsx          # 附件预览（图片 + 文件条目）
    ├── FileSelector.tsx      # 系统文件选择
    ├── Recorder.tsx          # 语音（当前 canRecord=false，移动端暂不需要）
    └── Toolbar.tsx           # Bot 工具栏（在 ActionSheet 中展示）
```

### 2.2 关键现有机制（直接复用）

| 机制 | 位置 | 说明 |
|---|---|---|
| `.mobile` 变体交换 | `sally-chat/webpack.mobile.config.js` resolve.extensions 中 `.mobile.tsx/.mobile.ts` 优先于 `.enter.*` | **build-time** 按文件后缀换实现；目录导入 `./Composer` 时 `Composer/index.mobile.tsx` 优先生效 |
| Plus 折叠菜单 | `Composer/index.tsx` `collapseLeadingActions` | 已有 `+` 按钮菜单（技能 `/`、上传文件、leftActions 折叠项），菜单项通过 `presentation: 'menu'` 协议让子组件渲染成菜单行 |
| Enter 发送模式 | `SEND_ON_ENTER_KEY`（local store）+ `showSendHint` | Enter 发送 / ⌘+Enter 发送双模式，桌面端在输入框右下角点击提示文字切换 |
| 发送协议 | `onSend('text' | 'file' | 'parts', payload)` | 纯文本 / 纯文件 / 文本+文件混合，移动变体必须保持一致 |
| 停止生成 | `isStopping` + `onStop` | 发送按钮切换为暂停图标 |
| 底部弹层先例 | `ui/sheet.mobile.tsx`、`popover.mobile.tsx` | 底部圆角 + `pb-[calc(1rem+env(safe-area-inset-bottom))]` 的移动端样式约定 |
| ActionSheet | `chat-list/components/action-sheet` | Composer 已用它展示 Toolbar |

### 2.3 移动端直接复用桌面 Composer 的问题

1. **体积**：`inputOptions.rows=2` + autoSize + 独立操作栏，默认高度约 90px+，移动端期望紧凑两行卡片。
2. **触控目标**：Action/SendButton 均为 `h-7`（28px），低于 44px 触控标准。
3. **自动聚焦弹键盘**：`Input.tsx` 挂载时 `disabled=false` 即 `inputRef.current.focus()`，移动端进入页面会立刻弹出软键盘。
4. **初始高度错误**：`Input.tsx` autoSize 空文本时写死 `height: 56px`，与单行诉求不符。
5. **Enter 模式不可用分支**：`sendOnEnter=false` 时发送依赖 ⌘/Ctrl+Enter，移动端软键盘没有修饰键，该分支在手机上等于"只能点发送按钮"，需要独立的模式语义与切换入口。
6. **操作栏按钮过多**：技能、Bot、附件、权限等在手机上应全部收进 `+` 菜单。

## 3. 交互设计

### 3.1 状态与布局

**默认态（无文本、未展开）**：两行卡片容器（`rounded-[18px]`，带边框），第一行输入、第二行工具栏：

```
[ 输入消息……                          ]
[+] [权限]                  [模型] [➤]
```

权限模式（PermissionModeSelect）按组件类型从 leftActions 中识别并内联在 `+` 旁（与桌面工具栏一致），其余 leftActions 进入 `+` 菜单。

**输入态**：textarea autoSize 向上展开，1 → 最多 5 行（maxHeight ≈ 120px），工具栏始终固定在第二行，不随输入展开移动。

**附件态**：`FileList`（图片缩略图行 + 文件条目）渲染在输入容器上方、`Commands`/`QuickReply` 浮层之下，样式沿用现有 `FileList.tsx`，仅压缩行高。

**停止态**：`isStopping=true` 时发送按钮显示暂停图标，点击触发 `onStop`（沿用桌面逻辑）。

**菜单态**：点击 `+` 从底部弹出 ActionSheet：

- 技能（插入 ` /`）
- 上传文件（FileSelector）
- leftActions 折叠项（Google Drive 附件、MCP 管理、权限模式等，走 `presentation: 'menu'` 协议，与桌面 Plus 菜单一致）
- **发送模式切换项**（见 3.2）
- 语音输入项（预留，本期不实现，`canRecord=false` 不渲染）

选中或点击遮罩后关闭，菜单项点击需回调关闭（复用桌面的 `onMenuAction` 协议）。

### 3.2 Enter 发送模式（移动端语义）

- 移动端默认 **Enter = 换行**（软键盘回车用于换行，发送靠右侧按钮；对齐微信/iMessage 习惯，避免误发）。
- 通过 `+` 菜单中的「按 Enter 发送」开关切换，持久化沿用同一 `SEND_ON_ENTER_KEY`，与桌面端共享偏好：
  - `sendOnEnter=true`：软键盘 Enter 发送，`enterKeyHint="send"`；
  - `sendOnEnter=false`：Enter 换行，`enterKeyHint="enter"`。
- 移动端隐藏桌面输入框右下角的 `showSendHint` 提示行（快捷键在触屏无意义），切换入口统一收敛到 `+` 菜单。
- 仍保留 `isComposing`（输入法组合中）不发送的保护。

### 3.3 尺寸与安全区

- 卡片默认两行高约 80px（输入 36 + 工具栏 36 + 内边距），图标按钮最小触控区 44×44（图标 20px，容器留白补足）。
- 底部留 `pb-[env(safe-area-inset-bottom)]`（与 `sheet.mobile.tsx` 约定一致）。
- 键盘顶起依赖 Capacitor 壳现有的键盘 resize 行为，composer 自身不做额外监听；如验证有问题再单独处理（列入后续事项）。

## 4. 实现方案

### 4.1 文件清单

| 文件 | 操作 | 说明 |
|---|---|---|
| `composer/Composer/index.mobile.tsx` | 新增 | 移动端核心 Composer，**导出与桌面版完全一致的 `ComposerProps` / `ComposerHandle` / `Composer`**，保证 `import { Composer } from './Composer'` 与外层 `composer/index.tsx` 的类型引用不变 |
| `composer/Composer/PlusSheet.tsx` | 新增 | 移动端 `+` 底部菜单（基于 ActionSheet），承载技能/上传/leftActions 折叠项/发送模式切换 |
| `composer/index.tsx` | 不动 | 外层 ChatComposer 逻辑（ChatContext、QuickReply、Commands、文件合并、Google Drive）全部通用 |
| `Input.tsx` / 桌面 `Composer/index.tsx` | 不动 | 桌面、企业端零影响 |

> 说明：目录导入在 mobile 构建下自动解析到 `Composer/index.mobile.tsx`，无需任何运行时 `isMobile` 判断，也无需改动 webpack 配置。

### 4.2 index.mobile.tsx 关键实现点

1. **输入框**：不复用 `Input.tsx`（自动 focus + 56px 初始高度两个问题），在 mobile 变体内直接渲染 `<textarea>`：`rows=1`、`autoSize`（1→5 行，maxHeight≈120px）、`enterKeyHint` 随 `sendOnEnter` 动态、`onKeyDown` 处理 Enter（组合输入保护 + 模式判断）。挂载时不自动聚焦。
2. **Props 兼容**：接受全部 `ComposerProps`。`inputOptions.rows/disabled`、`toolbar`（Bot 工具栏并入 `+` 菜单的 Toolbar 入口或本期隐藏，取隐藏——`chat` 场景 `toolbar` 实际为空）、`recorder`、`onImageSend`、`wideBreakpoint` 在移动端忽略。
3. **发送逻辑**：完整移植桌面 `send()`：文件+文本 → `onSend('parts', { text, fileList })`；仅文件 → `'file'`；仅文本 → `'text'`；发送后清空并保持焦点状态（移动端不强制 refocus，避免二次弹键盘——由用户点击行为决定）。
4. **`collapseLeadingActions` 语义**：移动端不折叠部分——**所有** leftActions 一律进 `+` 菜单（手机上不保留内联低频按钮）。
5. **发送模式切换**：读写同一 `getLocalStore/setLocalStore('composer-send-on-enter')`，菜单项文案随状态切换，并带当前状态说明（如「开启后按 Enter 直接发送」）。
6. **`+` 菜单方向检测**：移除桌面版的上/下弹出方向计算，固定底部 ActionSheet。
7. **样式**：Tailwind 单独书写，`text-base`（防 iOS 聚焦自动缩放，input 字号 ≥16px），dark mode 沿用 `dark:` 类。

### 4.3 复用组件

- `FileList.tsx`、`FileSelector.tsx`、`SendButton.tsx`（传 className 放大触控区）、`ActionSheet`、`Toolbar`、`cn`、`useTranslation`。
- `ComposerHandle` 的 `focus()/getText()/setPlaceholder()` 语义保持一致（外层 `index.tsx` 通过 ref 使用）。

## 5. 边界与本期不做

- 语音输入（Recorder）：`canRecord=false`，不渲染入口，`+` 菜单预留占位。
- `Commands`（@提及 / 斜杠命令浮层）与 `QuickReply`：位于外层 `composer/index.tsx`，本期不动；若浮层被软键盘遮挡，后续单独适配。
- 桌面/企业端：不引入任何运行时平台判断，桌面产物不含 mobile 代码（tree-shaking 不需要，变体是 build-time 文件交换）。
- 键盘顶起布局：依赖 Capacitor 现状，先验证再决定是否加 Keyboard 插件监听。

## 6. 验证方式

1. `cd sally-chat && npm run dev:mobile`（浏览器移动模拟：iPhone 尺寸 + 触控）验证单行/展开/附件/停止/`+` 菜单/Enter 切换。
2. 桌面回归：`npm run dev`（sally-chat enter 变体）确认 composer 无任何变化。
3. Capacitor 真机（`mobile-app` 壳）验证：软键盘 Enter 行为、安全区、聚焦不自动弹键盘、键盘顶起布局。
4. 类型检查：`index.mobile.tsx` 导出签名与桌面版一致性（`ComposerProps`、`ComposerHandle` 直接从共享类型导入，避免漂移）。
