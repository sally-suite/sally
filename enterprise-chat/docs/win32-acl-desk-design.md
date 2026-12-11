# Windows 桌面端 ACL 沙箱设计（DSH 官方包复用）

目标：桌面端 Windows 获得「只操作项目文件夹」的内核级写围栏，复用 DeepSeek Harness 官方 npm 包，不移植源码。
状态：**已实现（2026-12-11）**——`packages/shell-sandbox/src/win32-acl.ts` + desk shell.ts win32 分支；
本机（macOS）验证覆盖 argv 组装契约与降级路径，**Win32 路径需 Windows 真机按 §5 清单验证**。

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
- **workspace = projectRoot ?? SALLY_ROOT**（~/.Sally）——写边界即项目目录，npm/pip 缓存经 env 重定向到私有 temp（ runner 每次调用自动建随机子目录、重写 TMP/TEMP、退出时删除）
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
