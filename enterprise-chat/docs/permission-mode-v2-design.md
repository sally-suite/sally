# 权限模式三档重构（手动审批 / 自动审批 / 完全访问）

> 状态：**已实施**（企业端与桌面端对称落地，旧值不兼容，旧客户端退化为逐条弹卡）
> 日期：2026-12-27
> 前置文档：`permission-mode-enterprise-design.md`（第一二期）、`sandbox-approval-dsh-alignment-design.md`（沙箱对齐）
> 涉及模块：`packages/chat-list`（前端组件 + i18n）、`enterprise-chat/server/src/services/agent-loop`、`desk-chat/server/src/services/agent-loop`（对称改）

## 1. 背景与问题

现行三档（read-only / workspace-write / full-access）对用户不友好，核心痛点：

**「python 写一个文件也要弹审批卡」。** 根因在静态分类器（`permissions.ts analyzeCommand`）：

- `SAFE_COMMANDS` 是白名单制，只有 ls/cat/grep 等可证只读命令；
- `python x.py`、`node x.js`、`npm run dev` 等一律落进「runs a non-read-only program
  (unknown)」→ 弹卡；
- 连 `mkdir` / `touch` / `cp` / `mv` 都被归进 `SYSTEM_COMMANDS` → 弹卡。

唯一免卡通道是模型声明 `trust: true`（且要求内核沙箱可用），但模型经常不声明，
弹卡噪声过大。此外现有门控顺序里 `trust:true` 排在风险分类**之前**——模型只要声明，
destructive / network 命令也能跳过审批卡（工具描述里「NEVER set trust:true for
destructive/network」仅靠模型自觉），违背「危险操作必须由人审核」的原则。

## 2. 新三档语义（已评审定稿）

| 档 | wire 值 | 谁来审 | 弹卡（询问用户） | 免卡（直接执行） |
|---|---|---|---|---|
| 手动审批 | `manual` | 用户 | destructive / network / 真·系统类 / 未知命令 / 命令替换 / 写重定向 | 只读命令；**项目内文件操作**；用户自己记忆的白名单（allow-always / allow-run） |
| 自动审批（**新默认**） | `auto` | AI（模型审核 + 静态安全网） | destructive / network / 真·系统类 / 命令替换 / 写重定向；**未知命令若模型显式 `trust:false` 则升级弹卡** | 手动的全部免卡项 + 灰色地带默认沙箱内直接执行 |
| 完全访问 | `full-access` | 无人 | 仅硬黑名单（sudo、rm -rf / 等） | 全部（Landlock / Seatbelt / Windows ACL 包裹照旧） |

三档是**递进放宽**关系，分界线在「灰色地带（分类器判不了的非只读命令）谁来审」：

- **手动**：灰色地带必须问用户（不看 trust）——「重要操作由你确认」；
- **自动**：灰色地带默认沙箱内直接执行，模型显式 `trust:false`（拿不准/要人审）才弹卡——「AI 审核，必要时询问你」；
- **完全**：无审批。

安全网三档一致：硬黑名单、内核沙箱包裹、命令替换 / 写重定向夹带防御、
destructive / network / system 静态分类弹卡。
**自动档在无沙箱主机上退化为手动行为**（trust 不生效），不会出现「无隔离又免审批」的组合。

### 2.1 trust 方向修订（2026-12-28，决策记录）

初始设计（2026-12-27）取「省略 trust = 请用户审核」的 fail-safe 方向：灰色地带默认
弹卡，模型声明 `trust:true` 才豁免。实施当天实测发现模型经常不声明 trust，`python3 -c`
这类无害灰色命令也频繁弹卡，与「自动审批减少打扰」的目标冲突。

修订后的方向（用户决策）：**灰色地带默认沙箱内直接执行，模型显式 `trust:false` 才
升级给用户审批**——trust 从「声明安全才免卡」翻转为「标记要问人才弹卡」，模型成为
审核者，漏标的失败模式是「沙箱内静默执行」而非无隔离执行（写边界仍有内核级兜底，
destructive / network / system 与命令替换 / 写重定向仍一律弹卡）。命名不改：
`trust` 已贯穿两端工具描述、白名单守卫、拒绝提示语，行为由 description 定义。

### 2.2 trust 语义与门控顺序（2026-12-28 修订）

门控顺序（两端 shell.ts 对称）：

```
auto / manual 档审批门：
  1. 静态危险类（destructive / network / 真系统类）→ 一律弹卡，trust 不生效
  2. 命令替换 $() / 写重定向夹带 → 一律弹卡，trust 不生效
  3. 只读段 / 项目内文件操作 → 免卡
  4. 灰色地带（unknown）：
     - auto 档：默认免卡（沙箱兜底写边界）；模型显式 trust:false → 弹卡
       （AI 审核的升级通道）；无沙箱主机 → 弹卡（不出现无隔离又免审批）
     - manual 档：不看 trust → 弹卡（请用户审核）
  5. 白名单命中（会话 allow-run / 持久 allow-always，经 isRunApproved
     全段覆盖守卫）→ 免卡（任一档生效，用户自己放行过的）
```

危险类永远到得了用户面前，AI 只对真正需要判断力的灰色地带行使「标记升级」权。

## 3. 分类器改动

`SYSTEM_COMMANDS` 拆出**项目内文件操作**集合（写边界由内核沙箱兜底）：

- 移出（新集合 `PROJECT_FILE_OPS`）：`mkdir`、`touch`、`cp`、`mv`、`ln`
  （及 PowerShell 对应项 `new-item`/`copy-item`/`move-item` 等）；
- 留在系统类（照旧弹卡）：`chmod`、`chown`、`chgrp`、`launchctl`、`systemctl`、
  `diskutil`、`defaults` 等。

`analyzeCommand` 对 PROJECT_FILE_OPS 段产出可区分的标记（如新增
`projectLocal: true` 或 `risk: 'project-write'`），供门控区分「项目内写」与「系统级」。
手动 / 自动两档对项目内文件操作均免卡（用户评审决定：手动档也免卡，
两档差异收敛在灰色地带由谁审）。

## 4. 模式解析

### 4.1 wire 值归一化（服务端 `resolvePermissionMode`）

| 输入 | 归一化结果 | 说明 |
|---|---|---|
| `manual` / `auto` / `full-access` | 原样 | 三档新值 |
| `full-access` 且 `SHELL_ALLOW_FULL_ACCESS !== 'true'` | 降级 **manual** | 保留逐条确认；管理员未授权的自动放行一律不给 |
| 未传 | `auto` | 新默认 |

不保留旧值（`read-only` / `workspace-write`）的兼容映射——按用户决定，
旧客户端发旧值会原样落到 shell 审批门，无对应分支即退化为逐条弹卡
（manual 行为），属于可接受的退化。类型 union 仅含三档新值。

类型 union 更新点：`RunToolContext.permissionMode`、`AgentRunBody.permissionMode`、
delegate 透传类型（`tools/delegate.ts`、`sub-agents.ts`，两端）。

### 4.2 前端 localStorage（`permission-mode-util.ts`）

key `sally-permission-mode` 不变，仅认三档新值，其余一律回落 `auto`。

## 5. 改动清单

**服务端（enterprise-chat 与 desk-chat 对称）**

1. `types.ts`：permissionMode union 收敛为 `manual | auto | full-access`；
2. `permissions.ts`：union 收敛 + `resolvePermissionMode()` 降级目标改 manual +
   `SYSTEM_COMMANDS` 拆分 `PROJECT_FILE_OPS` + `analyzeCommand` 产出 projectLocal 标记；
3. `tools/shell.ts`（两端）：按 §2.2 顺序重写审批门，移除 read-only 分支；
4. desk `tools/browser.ts`：mode 分支对齐（移除 read-only 分支，manual/auto 走审批卡）；
5. `tools/delegate.ts` / `sub-agents.ts`：类型透传，无逻辑改动。

**前端（packages/chat-list）**

6. `components/permission-mode-select/permission-mode-util.ts`：新 union，仅认三档新值；
7. `components/permission-mode-select/index.tsx` + `index.mobile.tsx`：
   三档 MODES（full-access 风险确认弹窗保留；图标：手动 NewShieldCheck /
   自动 Bot、完全 ShieldAlert）；
8. 11 个语言的 `locales/language/*/agent.json`：新增 `permission_mode.manual_*` /
   `auto_*` 文案，删除旧 `read_only_*` / `workspace_write_*` key；
9. `plugins/sally-chat/server-agent-loop-ui.tsx`：**不动**（只透传 `getPermissionMode()`）。

**文档**

10. `permission-mode-enterprise-design.md`、`sandbox-approval-dsh-alignment-design.md`
    补记本次语义变更（三级词汇映射关系）。

## 6. 兼容性与发布顺序

| 组合 | 行为 |
|---|---|
| 新客户端 + 新服务端 | 目标行为 |
| 旧客户端 + 新服务端 | 服务端归一化（workspace-write → auto、read-only 保留） |
| 新客户端 + 旧服务端 | 旧服务端未知值落入 else 分支 → 退化为逐条弹卡 |

**先发服务端，再发前端。**

## 7. 验证清单

1. 默认（无 localStorage）：选择器显示自动审批；`python x.py`（写项目内文件）免卡直接执行；
2. 自动档：`curl ...` / `rm ...` / `chmod ...` 弹卡，卡上风险分类正确；`python3 -c "..." 2>&1 | head -3` 等灰色命令未加 trust 直接执行（沙箱内）；模型声明 trust:false 的未知命令弹卡；destructive/network 无论 trust 取值都弹卡；
3. 手动档：项目内 `mkdir`/`touch`/`cp` 免卡；`python x.py`（unknown）弹卡；trust:true 不生效；
4. 完全访问：确认弹窗保留；免审批执行；`SHELL_ALLOW_FULL_ACCESS=false` 时服务端降级 manual（弹卡）；
5. 白名单：allow-run 会话记忆 / allow-always 前缀在三档中均免卡；夹带防御（命令替换 / 写重定向）不因档位放宽而失效；
6. 沙箱：Landlock / Seatbelt 包裹照旧；无沙箱主机上 auto 退化为手动行为（trust 不生效）；
7. 旧值迁移：localStorage `workspace-write` → 自动审批、`read-only` → 自动审批；刷新持久化；
8. 旧客户端（发 workspace-write）+ 新服务端：表现为自动档；
9. desk browser：manual/auto 档 browser_click/type 照旧弹卡；
10. 多语言文案、移动端选择器（index.mobile.tsx）正常；
11. 桌面端 / 企业端 shell 工具行为对称（同一命令同档位同结果）。

## 8. 风险与备注

- **auto 档灰色地带默认执行（2026-12-28 修订接受 fail-open）**：`python x.py` 类命令
  免卡的前提是沙箱可用（写边界内核级兜底）；模型漏标 trust:false 的失败模式是
  「沙箱内静默执行」——网络外呼不在 Landlock/Seatbelt 词汇内（DSH 同款边界），
  但 network 类静态分类仍弹卡；
- **`trust:true` 收紧可能增加弹卡**：此前靠 trust 跳过 network/destructive 的场景
  现在会弹卡——这是有意的行为修正（危险类必须过人），发版说明需注明；
- **`trust:false` 升级通道**：模型拿不准的灰色命令显式标记后弹卡，工具描述已引导
  （"set false to hand this command to the user for approval"）；
- 项目内文件操作免卡依赖 `getProjectRoot()` 正确解析；无项目（workspace 根）时
  同样适用（写边界 = workspace 根 + /tmp）；
- 后续增强（不在本期）：审批卡展示 AI 免卡原因（audit 事件已有 tool.sandbox /
  approval 通道，可复用）。
