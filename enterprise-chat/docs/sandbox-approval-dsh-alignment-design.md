# 沙箱与权限审批对齐设计（参考 DeepSeek Harness）

参考文档：`/Users/hongyin/Workfolder/deepseek-harness/permission-approval-design.md`、`sandbox-design.md`。
本文盘点 mate-chat 企业端 / 桌面端现状与 DSH 设计的差距，给出分期改进提案。
基线：2026-12-11 工作树（会话记忆 + DB 白名单 + Landlock 执行期包裹已落地后）。

**状态（2026-12-11）**：P0 / P1 / P2 已全部实现——共享包 `packages/shell-sandbox`
（landlock + seatbelt + `confineCommand` seam），企业端与桌面端 shell 工具均已接入；
macOS Seatbelt 端到端实测通过（允许写 / 拒绝写 / /dev/null sink / cacheDir 注入 /
路径规范化 6 项）。下文保留设计过程与最终决策记录。

## 1. 现状 vs DSH 对照

| 维度 | DSH | 企业端 | 桌面端 | 结论 |
|---|---|---|---|---|
| fail-closed 审批 | 异常路径归一化 `unavailable`（拒绝） | timeout/abort/非法应答→reject；禁用审批→reject | 同左 | ✅ 已达标 |
| 审计成对落盘 | `approval/asked`+`decided` 进 JSONL，模型不可见 | `approval.request/decision` 落 trace JSONL，不进模型上下文 | 同左 | ✅ 已达标 |
| 授权存储 | 仅一次性 + 独立 consent store | 会话记忆（allow-run）+ DB 白名单（allow-always），更丰富 | 同左（白名单为 permissions.json） | ✅ 超出 DSH |
| 夹带防御 | — | 命令替换不放行、写重定向不放行、全段前缀覆盖 | 同左 | ✅ 超出 DSH |
| 沙箱后端 | Linux bwrap→Landlock / macOS Seatbelt / Windows ACL | 仅 Linux Landlock（每命令执行期包裹） | 无任何内核沙箱 | ⚠️ 主要差距 |
| enforcement 如实上报 | `full`/`partial` 随结果携带 | probe 通过才包裹，但结果无 sandbox 事实 | 无 | ⚠️ 缺失 |
| 拒绝 / runner 失败双方言 | denialSignatures 精确匹配，结果带方言标记 | 沙箱拒绝（EACCES）原样返回，模型不知道是沙箱拦截 | 无 | ⚠️ 缺失 |
| per-call 策略解析 | 显式批准 > 会话事件 > 部署默认 | run 级 preset（每次 run 携带） | 同左 | ⚠️ 无会话内切换；但审批卡动态放行体验等价，暂不动 |
| 模型侧升级链路 | `sandbox_permissions`+`justification` 单次放宽 | 无；用户经审批卡逐条放行 | 同左 | 非目标（交互模型不同，见 §6） |
| read-only 拒绝指引 | 拒绝附升级提示 | 拒绝文案已含「ask the user to switch the permission mode」 | 同左 | ✅ 已达标 |

## 2. 已达标项（确认不动）

- **fail-closed**：`requestApproval` 的所有异常路径（超时、abort、非法应答、审批禁用）都归一化为 reject，命令不执行。
- **审计**：`approval.request` / `approval.decision` 成对写入 trace JSONL（两端 `emit` → `appendTraceEvent`），模型上下文不含审计事件——满足 DSH「模型可见 ⟺ 已落盘」与「审计 log-only」两条不变量。
- **策略词汇**：`read-only` / `workspace-write` / `full-access` 与 DSH `read-only` / `workspace-write` / `danger-full-access` 一一对应。

## 3. 提案总览（分期）

| 期 | 提案 | 端 | 改动量 | 收益 |
|---|---|---|---|---|
| P0-1 | 沙箱拒绝方言：结果附沙箱拦截标记 | 企业端 | 小（shell.ts catch 分支 ~20 行） | 模型能区分「沙箱拦截」与「命令自身失败」，不再盲目重试 |
| P0-2 | enforcement 事实进工具描述 | 企业端 | 极小（description 一行） | 模型预期正确：完全权限≠无边界 |
| P1 | macOS Seatbelt 后端（企业端） | 企业端 | 中（新 seatbelt.ts + runner 链） | 补齐 macOS 内核沙箱缺口（此前「目录约束做不到」结论可升级） |
| P2 | 沙箱共享包 `packages/shell-sandbox` | 双端 | 中（迁移 landlock/seatbelt + desk 接入） | 桌面端 Linux/macOS 获得执行期沙箱 |
| 非目标 | Windows ACL、模型侧升级参数、additionalWritableRoots 可配置化、网络限制 | — | — | 见 §6 |

## 4. P0：拒绝方言 + enforcement 事实（企业端，立即收益）

### 4.1 沙箱拒绝标记（P0-1）

**问题**：Landlock 包裹下命令写越界文件时内核返回 EACCES，stderr 表现为 `Permission denied`。模型看到的是一条普通失败命令，会反复重试、换路径重试，或误判为工具损坏——DSH 用 denial 方言标记解决同一问题。

**设计**（`shell.ts` catch 分支）：

```ts
// 仅当本次命令确实被 Landlock 包裹时才做拒绝归因，避免把普通
// chmod 问题误标为沙箱拦截（DSH 同样接受此类应用级误报，标记行
// 只是追加信息，不掩盖原始 stderr）。
const SANDBOX_DENIAL_SIGNATURES = ['permission denied', 'operation not permitted'];

// wrapped 为 true 时（本次执行走了 wrapCommandWithLandlock），若
// stderr 命中签名，在输出尾部追加：
`[sandbox: file access denied by project confinement — the command
cannot write outside the project directory; ask the user to switch
the permission mode if broader access is truly needed]`
```

要点：
- 标记行**只在包裹过且命中签名时追加**，正常放行零额外 token（对齐 DSH「正常放行零额外 token」）。
- 原始 stderr 保留不动，标记只是附加归因。
- runner 失败（landlock-exec helper 自身起不来，命令从未运行）暂不做独立方言：探测已把这类情况挡在包裹之前（`isLandlockAvailable` 要求 probe 通过），残余风险是探测后 helper 被删——概率极低，失败表现为普通命令错误，可接受。

### 4.2 工具描述补一行（P0-2）

shell 工具 description 追加：企业端部署中，命令在内核层被限制在项目目录（+ /tmp、/dev）内执行；即使完全权限模式也无法写项目外路径。让模型在生成写越界命令前就有正确预期，减少先撞墙再解释的往返。

## 5. P1：macOS Seatbelt 后端（已实现，落地于共享包）

**背景**：企业端此前仅 Linux 有内核沙箱；macOS 部署上 full-access 完全放行、workspace-write 靠审批卡文本分类。Seatbelt 方案直接补上这个缺口（本机 macOS 26.6.2 实测 sandbox-exec 探测通过）。

**最终落地**（`packages/shell-sandbox/src/seatbelt.ts`，企业端与桌面端共用）：

```
可用性探测 probeSeatbelt():
  darwin && /usr/bin/sandbox-exec 存在
  && 试运行 sandbox-exec -p '(version 1)(allow default)' /usr/bin/true 成功（一次，缓存）
  && SHELL_SEATBELT != off

包裹 wrapWithSeatbelt(loginCommand, writablePaths):
  (version 1)
  (allow default)                          ; 读全放
  (deny file-write*)                       ; 写全禁（SBPL 后匹配规则覆盖先匹配，
                                           ; 随后的 per-root allow 生效——DSH 同款顺序）
  (allow file-write* (subpath "<每个 writable root 规范化后>"))
  (+ /dev/null 恒可写：rc-source 的 `2>/dev/null` 是 shell 必备 sink)
  然后 sandbox-exec -p '<profile>' <SHELL> -c '<loginCommand>'
```

**关键实现细节**：
- **路径规范化**：Seatbelt 匹配解析后路径，`/tmp` IS `/private/tmp`——每个 root 过 `realpathSync`（DSH 同款）；不存在的 root 跳过（无法授予）。
- **runner 链**：`confineCommand()`（index.ts）——Linux→Landlock，macOS→Seatbelt，其余平台→null。
- **探测竞态修复**：probe 在模块加载时启动（原企业端行为），但 `isLandlockAvailable` 在 probe 未落定时会误读为不可用导致漏包裹；新增 `ensureSandboxProbed()`（await probe 落定，memoized），shell.ts 在审批门与包裹前各调一次，竞态关闭。
- **trust:true 门槛泛化**：`args.trust === true && isSandboxAvailable()`（Landlock 或 Seatbelt 任一可用），不再写死 Landlock。

**降级语义不变**：Seatbelt 不可用（Apple 未来移除 sandbox-exec）→ confineCommand 返回 null，不包裹，完全权限照旧由管理员开关把关——对齐 DSH「enforcement 是上报的事实，绝不过度承诺」。

## 6. P2：沙箱共享包 `packages/shell-sandbox`（已实现）

landlock + seatbelt 迁入共享包，统一 seam：

```ts
/** 包裹后的命令；null = 当前平台无可用沙箱后端（如实上报）。 */
confineCommand(loginCommand, {
  writablePaths: (string | null | undefined)[],  // 各端自定义写边界
  cacheDir?: string,  // 可选：npm/pip/XDG 缓存重定向（server home 不可触达时用）
}) → { command, backend: 'landlock' | 'seatbelt' } | null
ensureSandboxProbed(): Promise<void>  // await 探测落定，关闭模块加载竞态
isSandboxAvailable(): boolean         // 同步视图（trust:true 门槛用）
```

企业端（`tools/shell.ts`）：`writablePaths = [projectRoot, '/tmp', '/dev', SKILLS_DIR]` + `cacheDir = /tmp/sally-cache-<hash>`——与原 landlock 行为完全等价，外加 macOS Seatbelt。原 `tools/landlock.ts` 已删除。

**桌面端接入**（`desk-chat .../tools/shell.ts`）：desk 是本地单用户，写边界以 home 为中心：

```ts
writablePaths: [os.homedir(), '/tmp', '/opt/homebrew', '/usr/local', getProjectRoot()]
```

- `$HOME`：本地 CLI 缓存（~/.npm、~/Library/Caches）与 rc 文件都在家目录，必须可写；
- `/opt/homebrew`、`/usr/local`：用户管理的工具前缀（Homebrew 安装区）；
- 实际保护强度 = 系统区写保护（/etc、/usr、/bin、/System 等被禁写），而非企业端的跨租户项目围栏——如实反映单用户威胁模型；
- 桌面端 Linux：landlock-exec helper 随桌面包构建的链路尚未打通，helper 缺位 → 静态检查不过 → confineCommand 返回 null（如实降级，与原行为一致）；macOS 无需 helper（sandbox-exec 属系统），桌面端 macOS 直接获得沙箱；
- Windows：无后端，行为不变。

**非目标（本轮不做）**：
- **Windows ACL 受限令牌（企业端）**：企业端 Windows 暂不立项；桌面端 Windows 已用 DSH 官方 npm 包实现，见 `win32-acl-desk-design.md`。
- **模型侧 `sandbox_permissions` 升级参数**：DSH 让模型带 justification 请求放宽后重试一次；我们的交互模型是审批卡逐条放行 + 会话记忆，用户侧通道已覆盖同一需求，双通道反而增加提示注入面。
- **additionalWritableRoots 可配置化**：现有 SKILLS_DIR / /tmp 硬编码满足当前需求。
- **网络限制**：Landlock/Seatbelt 均只管文件效果，DSH 同样明确网络不在词汇表内。

## 7. 部署注意

- 企业端：无需 DB 迁移、无需前端改动；Linux 链路（landlock-exec helper、Dockerfile 编译）完全不变，macOS 部署自动获得 Seatbelt 包裹。若个别工具链因写路径受限报错，按方言标记排查（写路径越出项目目录/临时区），必要时设 `SHELL_SEATBELT=off` 关闭（Landlock 同款开关 `SHELL_LANDLOCK=off` 保留）。
- 桌面端（macOS）行为变化：此前无条件直跑的命令将进入 Seatbelt——写 /etc、/usr、/System 等系统区会得到 `operation not permitted`；写 $HOME、/tmp、Homebrew 区不受影响。发版说明需注明。桌面端 Linux 行为不变（helper 链路后继补）。

## 8. 复审缺口清单（2026-12-11，对照 DSH 两份设计文档）

### 已达标（不再重复）

fail-closed 归一化拒绝、审计成对落盘（模型不可见）、三级模式词汇、enforcement 如实降级、runner 失败与拒绝双方言（企业端）、UI 与策略解耦、策略分层（部署开关 → run 级 preset → 会话记忆/白名单）。

### 本轮已收口（#1–#3）

1. **审计完整性收紧**：`appendTraceEvent` 失败不再只打 console——同步落 `error_logs`（管理端可见审计缺口）；allow-always 记忆持久化失败重试一次，仍失败则 `approval.decision` 事件如实携带 `persistFailed: true`（用户点击的放行不能反悔，本次照常执行，但下次照常弹卡——fail-safe，审计与事实不脱节）。
2. **enforcement 事实进 trace**：新增 `tool.sandbox` 审计事件（`{tool, backend: 'landlock'|'seatbelt'|'windows-acl'|'none', denied?}`），每条 shell 命令执行前记录围栏后端、沙箱拒绝时补 `denied: true`。实现：`RunToolContext.emitSandboxFact`（两端对称），工具侧 fire-safe，log-only 不进模型上下文。
3. **桌面端拒绝方言**：desk shell 复用 `SANDBOX_DENIAL_SIGNATURES`（含 Windows 的 `access is denied`），仅 confined 命令命中时追加标记行；`trust:true` 门槛对齐企业端（`isSandboxAvailable()`，Windows 计入 ACL runner 解析）。

### 遗留缺口（明确记录，暂不实施）

4. **模型策略快照**：DSH 在首个请求/策略变更时注入 `sandbox:policy` 上下文说明（append-only，KV-cache 友好），我们只有工具 description 的静态说明——模型不知道当前 permission mode，被 read-only 拒绝时才后知后觉。涉及提示词/上下文管理，单独立项。
5. **策略切换通知**：用户切模式后模型无感知（DSH 有注明来源的切换通知 user message）。随 #4。

### 明确不做（决策记录）

- 模型侧升级链路（`sandbox_permissions`+`justification`）：审批卡 + 会话记忆已覆盖，双通道增加提示注入面。
- additionalWritableRoots 可配置化、网络限制、企业端 Windows。
- 会话内模式切换的服务端投影：前端每次 run 携带 permissionMode，等效 DSH `sandbox/mode` 事件。
- 桌面端 landlock helper 构建（desk Linux）、SSH 远程后端、审批卡键盘快捷键（Enter/Esc）。
- 沙箱拒绝（EACCES/EPERM）的结果会追加方言标记行，模型可据此向用户申请放宽权限，而非盲目重试。

## 补记：三档重构词汇映射（2026-12-27）

permission mode 已重构为 manual / auto / full-access（详见 `permission-mode-v2-design.md`）：
read-only 档移除（explore 子代理的只读保障走独立 `readOnly` 布尔字段，与档位解耦）；
workspace-write 拆分为 manual / auto（新默认），项目内文件操作两档均免卡，差异收敛在
灰色地带（risk=unknown）由谁审核——manual 一律弹卡，auto 默认沙箱内直接执行，
模型显式 `trust:false` 才弹卡（2026-12-28 修订）。本文中的 read-only / workspace-write
字样按此映射理解；`trust` 语义相应调整：auto 档灰色地带默认免卡（沙箱兜底），
`trust:false` 是「升级给用户审批」的显式标记（destructive/network/system 类与
命令替换/写重定向段 trust 永远不生效），见 `permission-mode-v2-design.md` §2.2。
