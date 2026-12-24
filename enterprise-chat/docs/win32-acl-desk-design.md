# Windows 桌面端 ACL 沙箱设计（DSH 官方包复用）

目标：桌面端 Windows 获得「只操作项目文件夹」的内核级写围栏，复用 DeepSeek Harness 官方 npm 包，不移植源码。
状态：**已实现（2026-12-11）**——`packages/shell-sandbox/src/win32-acl.ts` + desk shell.ts win32 分支；
本机（macOS）验证覆盖 argv 组装契约与降级路径，**Win32 路径需 Windows 真机按 §5 清单验证**。

**多写边界升级（2026-12-12）**：写边界从「projectRoot ?? ~/.Sally 二选一」改为
**项目目录 + ~/.Sally 工作空间的并集**（项目通常在工作空间外），并补齐 JS 层绝对路径写围栏，见 §7。

## 1. 机制回顾（为什么能做到）

DSH `@deepseek-ai/dsh-sandbox-windows-acl`：`WRITE_RESTRICTED` 受限令牌（内核两遍访问检查取交集）+ Low integrity 标签（第二道闸门）+ 每个可写目录的三件套授权（能力 SID allow ACE / deny `FILE_DELETE_CHILD` / Low IL 标签）。`workspace-write` 模式的写边界 = workspace 目录 + 私有 temp——即「只操作项目文件夹」的写保证。

## 2. 依赖路线（已确认）

- `@deepseek-ai/dsh-sandbox-windows-acl@0.2.3-alpha.4`（MIT，npm 上 dependencies 已重写为真实版本）
- `@deepseek-ai/dsh-subprocess@0.2.3-alpha.4`（runner 运行时 import `control`，但只是 peerDep——**必须显式安装**）
- 安装命令：`npm install @deepseek-ai/dsh-sandbox-windows-acl@0.2.3-alpha.4 @deepseek-ai/dsh-subprocess@0.2.3-alpha.4 --legacy-peer-deps`
  （跳过 cordis peer——`4.2.0-alpha.3` 不在 npm 上；已验证 runner 运行时 import 链不含 cordis/dsh-skill，跳过无影响）
- runner 以独立子进程运行（`node <node_modules>/@deepseek-ai/dsh-sandbox-windows-acl/lib/runner.js`），ESM 包直接执行，**不 import 进我们的 CJS bundle**，绕开模块体系差异
- koffi@3.1.1（DSH 依赖，预编译二进制，无需本地编译）；electron 打包时 server/node_modules 在 Resources 下不进 asar，.node 原生模块可直接加载

## 3. 集成设计

### 3.1 packages/shell-sandbox/src/win32-acl.ts（新增）

非 win32 平台恒 null；win32 上：

```ts
/** require.resolve('@deepseek-ai/dsh-sandbox-windows-acl/runner')；
 *  SHELL_WIN_ACL=off 或解析失败（包未装等）→ null，调用方如实降级走原路径。 */
resolveWin32AclRunner(): string | null

/** 组装 runner spawn 参数；command 已含 PWSH_UTF8_PRELUDE。 */
buildWin32AclSpawn({ command, workspace, cwd }): {
  execPath,            // process.execPath（Electron binary）
  args,                // [runnerJs, '--workspace', ws, '--temp', tmp/sally-acl,
                       //  '--mode', 'workspace-write', '--',
                       //  'powershell.exe', '-NoProfile', '-NonInteractive', '-Command', command]
  env,                 // {...process.env, ELECTRON_RUN_AS_NODE:'1',
                       //  npm_config_cache / PIP_CACHE_DIR / UV_CACHE_DIR → <tmp>/sally-acl/*}
  cwd,
} | null
```

要点：
- **workspace = projectRoot ?? SALLY_ROOT**（~/.Sally）——写边界即项目目录；runner 每次调用建随机私有 temp 子目录、重写 TMP/TEMP、退出时删除；npm/pip 缓存固定指向 `%TEMP%\sally-acl\npm|pip|uv`（cache 根经 standing grant 持久化，见 §7.4 #2 v2）
- `ELECTRON_RUN_AS_NODE=1` 必须设置：desk server 本身是 Electron-as-Node，runner 再 spawn execPath 不加此标记会拉起完整 Electron
- cacheDir 放 temp 下：npm/pip 默认缓存写 `%LocalAppData%`（项目外），重定向后 `npm install` 才能跑通

### 3.2 desk-chat shell.ts（win32 分支改造）

现有 execAsync(shell-string) 路径保留为降级路径；新增 runner spawn 路径：

- `child_process.spawn`（argv 数组，避免经 cmd.exe 二次转义），stdio `['ignore','pipe','pipe']`
- 收集 stdout/stderr Buffer，沿用 decodeBufferOutput 编码处理；镜像退出码
- timeout（默认 30s max 120s）到点 `taskkill /pid <runnerPid> /T /F` 杀整树（runner 被杀后受限 powershell 不会残留）
- runner 失败方言：stderr 含 `windows-acl-run:` 或 exit 127 → 返回「沙箱 runner 失败」明确错误（对齐 DSH runner-failure 规则）
- 审批门（BLOCKED_PATTERNS / analyzeCommand / 审批卡 / trust 门槛）完全不变——沙箱只是执行期的第二道边界

### 3.3 降级语义

runner 不可解析、包未安装、`SHELL_WIN_ACL=off` → 原样走旧路径（与 macOS Seatbelt 降级同口径：enforcement 是上报的事实）。

## 4. 已知限制（如实披露，DSH 实测）

1. **读不限**：`WRITE_RESTRICTED` 只交集写类访问；子进程可读用户可读的任何文件
2. **管道子进程风险（重点验证项）**：DSH 实测受限令牌下 libuv 命名管道客户端 open 被拒 → `node` 脚本内 `spawn(cmd, {stdio:'pipe'})` 可能 EPERM；`npm install` 内部大量 spawn 子进程，**真机验证必须重点确认**
3. **常驻副作用**：workspace 的 Low IL 标签 + 能力 ACE 是 standing 的（跨进程生命周期留在用户项目目录）；首次授权对大目录做全树 ACL 传播（可能几十秒，之后命中缓存秒过）
4. **硬链接别名**：pnpm 安装的硬链接文件可从外部路径写
5. **目录前提**：NTFS、caller-owned 且有 `WRITE_DAC`/`WRITE_OWNER`

## 5. 验证

- 本机（macOS）：tsc 双端 + shell-sandbox；argv 组装/解析回退逻辑可单测；**Win32 路径无法本机验证**
- Windows 真机清单（打包/测试机）：
  1. `npm install --legacy-peer-deps` 成功（canvas 平台钉子可能需 --force，仓库既有状况）
  2. `dir` / `echo x > <project>\a.txt` 成功
  3. 写 `C:\Windows\` 下文件被拒（`Access is denied`）
  4. **`npm install` 在项目内跑通**（重点：限制 2 是否实际影响）
  5. `git commit` / 独立 node 脚本验证
  6. 首次命令在项目目录的 ACL 传播时长可接受
  7. `SHELL_WIN_ACL=off` 回退原路径正常
- 若验证发现 npm 生态破坏面过大：翻转默认为 opt-in（`SALLY_WIN_ACL=on`），或仅对非包管理命令启用

## 6. 改动文件清单

| 文件 | 改动 |
|---|---|
| desk-chat/server/package.json | +2 依赖 |
| packages/shell-sandbox/src/win32-acl.ts | 新增（~80 行） |
| packages/shell-sandbox/src/index.ts | re-export win32 API |
| desk-chat/server/src/services/agent-loop/tools/shell.ts | win32 分支 spawn 路径（~60 行） |
| enterprise-chat/docs/win32-acl-desk-design.md | 本文档 |
| enterprise-chat/docs/sandbox-approval-dsh-alignment-design.md | §6 非目标更新（Windows 桌面端移出非目标） |

## 7. 多写边界升级（2026-12-12，已实现）

需求语义：**可写 = 项目目录 + 整个 ~/.Sally 工作空间；其余位置拒绝写**（项目目录可在磁盘任意处，
通常在工作空间外）。读写边界两层各自收口：

### 7.1 JS 层写围栏（所有 server 写类工具）

`packages/agent-loop-sandbox/src/desk.ts`：此前绝对路径不设限（legacy），`file_edit` /
`create-images` 等传绝对路径可写任意位置。现在：

- `write: true` 的解析（**相对与绝对**）必须落在 `workspaceRoot` 或 `projectRoot` 内，
  否则 throw「escapes the writable boundary」——所有走 `validatePathSafe` 的工具一次收口；
- 无 project 时相对路径写 `../` 逃逸 workspace 根也拒绝（此前未检查）；
- Windows 路径比较大小写折叠（`D:\Work` ≡ `d:\work`）；
- 读不设限（单用户桌面威胁模型，与内核层「读不限」如实一致）。

### 7.2 内核层多 root runner

DSH 官方 runner 脚本 `--workspace` 是单值（重复传仅最后一个生效，已核源码），但其库 API
`AclSandbox` 原生支持 `writableDirs` 数组（一个 capability write SID 授予所有目录，
standing ACE 逐 root exact-ACE skip）。因此新增 **Sally 薄 wrapper runner**：

- `packages/shell-sandbox/win32-acl-runner.mjs`（包根，src/dist 两侧 `__dirname/..` 均可达，
  无需构建拷贝）：argv 契约 `[node, wrapper, <acl-lib-entry>, (--workspace <dir>)+, --temp <root>, --, <cmd>]`；
  ACL 库入口由宿主 `require.resolve` 后经 argv 传入（wrapper 自身不做依赖解析假设）；
  失败契约与官方 runner 完全一致（`windows-acl-run: <detail>` + exit 127 → 宿主判沙箱故障 fail-closed）；
- `win32-acl.ts`：`resolveWin32AclRunner` → `resolveWin32AclLaunch`（wrapper + 库入口双解析）；
  `buildWin32AclSpawn` 接受 `workspaces[]`（去重、过滤非目录），**temp 根与任一 writable root
  相交（如项目开在 %TEMP% 下）→ 宿主直接返回 null 如实降级**，避免 runner 中途 fail 后 shell 全废；
- desk `shell.ts`：`workspaces: [getProjectRoot(), SALLY_ROOT]`；
- `shell-sandbox/package.json`：显式声明 DSH 两依赖（此前只在 desk server 声明——
  shell-sandbox 经 `createRequire(__filename)` 解析时 walk-up 不经过 desk 的 node_modules）；
- wrapper 复用官方库的 standing-ACE 语义：两个 root 各留跨会话复用缓存（首次全树传播），
  私有 temp 每命令独立、退出即删；npm/pip/uv 缓存固定指向 `%TEMP%\sally-acl` 下的
  npm/pip/uv 子目录，cache 根 standing grant（§7.4 #2 v2），跨命令命中。

### 7.3 真机验证清单（在 §5 基础上增补）

8. 双 root 各写一个文件成功（项目内 + ~/.Sally 内）；写两者之外（如 `C:\Users\Public`）被拒；
9. `file_edit` 传绝对路径写 `C:\Users\<me>\Desktop\x.txt` → JS 层直接报错（无需到内核层）；
10. 项目目录含 %TEMP% 下 temp 根 → shell 如实走无沙箱路径（审批卡兜底），不出现每命令 fail；
11. Electron 打包后 wrapper `.mjs` 与 DSH 包（node_modules 不进 asar）均可解析；
12. `$env:SHELL_WIN_ACL='off'` 回退原路径正常。

### 7.4 真机验证结果（2026-12-12，Windows 10 x64，非提权 Medium token，NTFS）

**#1–#12 全部通过**（含 #11 Electron 打包链路）：#1/2 首次命令 ~1.2s（小目录，含 grant 传播）、
#3/#8b 越界写内核拒绝（`access is denied` + 方言标记）、#4-read 越界读放行（如实语义）、
#4 **npm install 在沙箱内跑通**（left-pad，2s）、#5 git init/add/commit 跑通、
#8 双 root 写入均成功、#9 JS 层绝对路径拒绝、#10/#12 如实降级、
#11 打包产物端到端验证通过（`win-unpacked/resources/server/dist/win32-acl-runner.mjs` +
`node_modules/@deepseek-ai/*` 全链 + `@koromix/koffi-win32-x64/win32_x64/koffi.node` 齐备；
bundle 上下文 `require.resolve` 正确；用打包产物直接跑 runner：项目内写入 OK、越界写拒绝）。

**打包链路注意（#11 落地过程中发现）**：

- esbuild 把 shell-sandbox 代码打进 bundle，`__dirname` = `Resources/server/dist` →
  `build-bundle.mjs` 会把 wrapper `.mjs` 拷到 dist；`win32-acl.ts` 双候选解析（包根 + 同目录）；
- prune 白名单必须包含 ACL 运行时闭包（`@deepseek-ai/*` 全链 + `koffi` +
  `@koromix/koffi-win32-x64` + `yaml`）——koffi 的原生二进制经 optional 平台包
  `@koromix/koffi-win32-x64` 分发，npm 经 file: 依赖链可能漏装，已在 server
  package.json 显式钉入全套闭包；
- **npm install / electron-builder 必须在真实 shell（非 agent 沙箱）运行**：沙箱会把 npm
  为 file: 依赖创建的 junction 目标重写进其虚拟存储，命令结束后 junction 悬空
  （lstat ENOENT），electron-builder 遍历 node_modules 即崩；prune 脚本已加固为强制删除
  不可读条目作为兜底。

验证过程发现并修复了三个问题（均已落地）：

1. **pristine 目录 grant 拒绝（非提权 quirk）**：DAC L 仅含继承 ACE 的目录上，
   组合 DACL|LABEL 的 `SetNamedSecurityInfoW` 返回 Win32 5——mandatory label 写入要求
   调用者访问权被**显式**授予，owner 隐式 WRITE_DAC 只够写 DACL 不够写 label。
   实测：`icacls /grant`（加显式 ACE）解锁且 ACE 必须常驻（移除后重新上锁）；
   `/inheritance:d`（物化继承）无效。**修复**：wrapper runner 对每个 writable root 播种
   `icacls <dir> /grant "*S-1-3-0:(F)"`（Creator Owner、仅目录、不继承——语义冗余无害、
   幂等、standing）。%TEMP% 下的 root 天然带显式 owner ACE，不受影响。
2. **npm 缓存 EPERM（既有 bug）**：宿主把 `npm_config_cache` 指到 ambient temp 根
   `%TEMP%\sally-acl\npm`，但 runner 只授予随机私有子目录 → npm mkdir EPERM。
   **修复（v2，2026-12-12 缓存持久化）**：wrapper 对 `%TEMP%\sally-acl` cache 根施加
   standing grant（`AclWriteGrant.create(writeSid).add(tempRoot, true)`——同一个能力 SID，
   ACE + ambient-delete deny + Low 标签，standing 不随 dispose 撤销；cache 根同样先播种
   `icacls /grant *S-1-3-0:(F)` 解锁 pristine 目录 quirk）。缓存 env 固定指向
   `%TEMP%\sally-acl\npm|pip|uv`，`TMP/TEMP` 仍指向每命令随机私有子目录（退出即删）。
   真机验证：冷装 left-pad 1.9s，清 node_modules 后热装两次均 ~0.4s（npm 显示 cache 命中、
   无网络下载），`_cacache` 跨命令保留；负面检查越界写（Desktop）仍 `Access is denied`，
   cache 根 standing grant 未放大写边界。
3. **管道子进程限制实测**：受限进程内 `spawnSync stdio:'pipe'` / `execSync` → EPERM
   （libuv 命名管道 open 被拒，DSH limitation #2 实锤）；`stdio:'ignore'/'inherit'` 正常。
   无生命周期脚本的 `npm install` 不受影响；**含生命周期脚本/构建链（node-gyp 等）的安装
   会失败**——按 §5 预案走审批卡（不进沙箱）或文档提示用户，产品默认不为此翻开关。

**依赖闭包修正**（§2 的旧结论过时）：DSH 库运行时需要完整 peer 链
`@deepseek-ai/cordis@~4.2.0-alpha.3`（现已发布 npm）+ `dsh-error` + `dsh-skill` +
`dsh-scope` + `dsh-llm`，已全部钉入 `packages/shell-sandbox/package.json`。
另外修正 `desk-chat/server/package.json` 的 `file:` 相对路径（`../../../` 多算一级 →
`../../`），此前 npm 从该目录解析必然失败。
