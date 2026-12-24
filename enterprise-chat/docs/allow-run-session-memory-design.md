# allow-run 会话记忆与通用只读白名单方案

> 状态：**已实施**（2026-12-11 修订 3：「本会话内不再询问」语义升级为**会话级完全放行**——点一次后该会话所有命令免审批（`rememberRunApproval(sessionId)` 只记哨兵，`isRunApproved` 顶部哨兵命中即放行，跳过命令替换/重定向/前缀匹配守卫，硬黑名单仍兜底）；菜单项不再显示前缀提醒（前缀展示仅保留给「始终允许此前缀」）。修订 2：①文案「本任务内」→「本会话内」；②审批卡展示将记住的前缀（`ApprovalToolRequest.prefixes`）；③ allow-always 落库 `user_allowed_commands` 表（desk 保持 permissions.json））
> 涉及模块：`enterprise-chat/server/src/services/agent-loop`（后端）、`desk-chat/server/src/services/agent-loop`（桌面版同构副本，需同步）、`packages/chat-list/components/card-shell-approval.tsx`（前端，按钮布局重组）

## 0. 问题与根因

### 0.1 「本任务不再需要审批」点了没效果

审批卡上选择 allow-run 后，下一条同前缀命令仍然弹卡。链路断在两处：

1. allow-run 目前是**纯提示机制**：`loop.ts` 的 `requestApproval()` 收到 allow-run 后不做任何持久化，由 `shell.ts` 在工具结果末尾追加一段 `[hint]` 文案，**请求模型**在后续命令上传 `trust: true`；
2. `trust: true` 仅在 `isLandlockAvailable()` 为真时被采纳（`shell.ts`），而 Landlock 只支持 Linux 内核 ≥ 5.13（`landlock.ts` 的 `staticChecksPass()` 要求 `process.platform === 'linux'`）。**macOS 开发/部署环境恒为 false，整条链路失效**——不是模型不听话，是机制在非 Linux 上根本走不通。

即使在 Landlock 可用的 Linux 上，hint 机制也依赖模型自觉遵守，且只授权精确二元前缀，可靠性不足。

### 0.2 officecli 只读命令也弹卡

`analyzeCommand()`（`permissions.ts`）的白名单只枚举了 Unix/PowerShell 内建命令、git 只读子命令和 `sed -n`。任何不在白名单里的二进制（officecli、ffprobe 等）一律落入 else 分支 → `needsApproval: true`、risk 标 `unknown`。于是 `officecli view`、`officecli --version` 这类纯读操作每次弹卡。

### 0.3 allow-always 路径的既有安全洞（本次一并修复）

现状下持久白名单（`isCommandAllowed`）只校验**首个执行段**的前缀：用户若持久放行了 `officecli view`，则 `officecli view a && rm b` 会整条跳卡——`rm` 段被首段前缀夹带。且 `rememberAllowedCommand` 没有包装器/内联代码豁免，「始终允许 `bash -c`」等于永久放行任意命令。恢复按钮前必须先补这两个守卫（见 §7）。

## 1. 已拍板的决策记录（2026-12-11）

| 决策点 | 结论 |
|---|---|
| 「本任务不再提醒」记忆作用域 | **会话级**（sessionId 键，跨轮次/run 生效，服务端内存态，重启即清） |
| 高危（destructive/system 风险）前缀是否允许 allow-run 记忆 | **允许**（硬黑名单 + 包装器豁免兜底） |
| 「Always allow」按钮（长期记忆入口） | **恢复**（修订：原「暂不恢复」作废；恢复时配套豁免对齐 + 统一守卫） |
| 管理员级配置文件（safe-prefixes.json） | **二期**（本期只在 §12 占位） |
| 记忆粒度 | 二元前缀；「按工具整体放行」（一元前缀）暂不做，弹卡频率可接受再议 |
| 审批卡按钮布局 | **3 个可见按钮 + 1 个下拉**：允许（主）/ 不再询问 ▾（本任务内、始终允许）/ 拒绝；不做第四个平级按钮；destructive 风险时隐藏「始终允许」入口（详见 §7 前端行） |

## 2. 设计目标

- allow-run 在**服务端真实生效**：不依赖模型配合、不依赖 Landlock、OS 无关；
- 机制**完全通用**：对任意 CLI（officecli、python、ffmpeg、node…）生效，officecli 只作为白名单表里的一条数据，不做特判；
- 提供跨任务的**用户侧长期记忆**（allow-always → permissions.json，已有存储，恢复入口即可）；
- 安全边界不后退且修复既有洞：硬黑名单、包装器/内联代码豁免（两个记忆入口统一）、重定向守卫、全段覆盖匹配（两条记忆路径统一）。

## 3. 判定链路总览

命令到达 shell 工具后依次过五层（1、4、5 已存在；2 增强、3 新增）：

```
硬黑名单 BLOCKED_PATTERNS（不变，最外层）
  → analyzeCommand 只读判定（增强：SAFE_TOOL_SUBCOMMANDS + 通用 flag 规则）
    → 前缀放行检查（统一：会话记忆 + 持久白名单，共用守卫）
      → 审批卡片（不变）
```

**只读判定不依赖模型**：`trust: true`（模型自报）仅 Landlock 可用时采信的现状保留不变；白名单层是服务端静态分类器，模型与用户都不参与。

## 4. 记忆分层与生命周期

| 层 | 存放位置 | 生命周期 | 写入者 |
|---|---|---|---|
| 会话记忆（allow-run） | 服务端内存 Map | 本会话（sessionId 键，跨轮次/run），会话结束/重启即清 | 用户点「本会话内不再询问」 |
| 用户持久白名单（allow-always） | **enterprise：数据库表 `user_allowed_commands`（每行一条 (email, prefix)）**；desk 单机版：`~/.Sally/config/permissions.json` | 永久，跨任务、跨重启 | 用户点「始终允许此前缀」 |
| 内置只读表 | 代码 `SAFE_TOOL_SUBCOMMANDS` | 随版本迭代 | 产品方 |
| 管理员扩展表（二期） | `DATA_DIR/config/safe-prefixes.json`（占位） | 部署级永久，全用户生效 | 部署管理员 |

组合体验：**高频只读命令**走内置表零打扰；**个人常用写命令**点一次「始终允许」永久免卡；**陌生工具**本任务内首次弹卡、点「本任务不再提醒」后任务内免卡；**企业内部 CLI**（二期）由管理员进配置文件。

内置表定位是**高频已知工具的快车道，不是全集**：表外工具的代价仅是每前缀本任务首弹一次卡（allow-run 记忆即自动生长的会话级白名单）；`--version`/`--help` 通用规则零枚举覆盖所有工具。误判代价不对称（表外多只读命令 → 多弹一次卡；表内错放写命令 → 未经审批直接执行），故宁缺勿滥，高频工具逐步补行。

## 5. 通用只读白名单（analyzeCommand 增强）

### 5.1 工具只读子命令表

`permissions.ts` 新增数据表，新 CLI 接入只加一行、不加判定逻辑：

```ts
/** 已知 CLI 的只读子命令：`officecli view` 等据此免审批。数据驱动，
 * 新工具接入只加一行。 */
const SAFE_TOOL_SUBCOMMANDS: Record<string, Set<string>> = {
  officecli: new Set([
    'view', 'get', 'query', 'validate', 'help', 'dump', 'raw',
    'get-marks', 'plugins', 'load_skill',
  ]),
};
```

匹配规则：段首 token（basename、小写）命中表键，且首个参数在对应集合中 → 该段只读。

### 5.2 通用信息 flag 规则

任意二进制（含未知工具）首个参数为 `--version` 或 `--help` → 只读。**不收** `-v` / `-V` / `-h` 等短 flag：语义跨工具不可靠（`cp -v` 是复制、`shutdown -h` 是关机）。

### 5.3 共享分类函数

从 `analyzeCommand` 的段循环中提取 `isReadOnlySegment(key, restLower): boolean`，供 `analyzeCommand`、会话记忆、持久白名单校验**共用同一分类逻辑**。原有 cd/export/source/. 跳过、SAFE_COMMANDS、git 只读子命令、`sed -n` 判定全部收编，行为不变。

## 6. allow-run 会话记忆（核心新增）

### 6.1 记忆单元：二元前缀

复用现有 `commandPrefix()` 语义：首个执行段的前两个有效 token，basename 归一化，跳过 `cd`/`export`/`source`/`.` 与 `FOO=bar` 环境赋值。token 过滤正则 `/^[A-Za-z0-9_./@+-]+$/` 天然把中文文件名、引号路径、`2>&1` 排除在前缀之外——**文件名和参数随便换，前缀不变**。

| 被批准的命令 | 记住的前缀 | 下次免卡 / 仍弹卡 |
|---|---|---|
| `officecli view 房屋租赁合同.docx '/footer[1]/p[1]' 2>&1 \| head -20` | `officecli view` | 换文件/换路径 ✓；`officecli set` ✗（另一个前缀） |
| `python build.py` | `python build.py` | 重跑该脚本 ✓；`python hack.py` ✗ |
| `/usr/local/bin/ffmpeg -i x.mp4 ...` | `ffmpeg -i` | 任意 ffmpeg 转码 ✓ |

> 注：左列第一行在 §5 生效后根本不会弹卡（三段全只读），此表仅示意前缀提取。

实现上从 `commandPrefix()` 重构出单段提取 `segmentPrefix(segment): string | null`，`commandPrefix` 改为调它，行为不变。

### 6.2 写入：可记忆前缀的统一提取

新增共享函数 `rememberablePrefixes(command): string[]`——返回命令中**可被记忆**的前缀集合，两个记忆入口共用：

- 只提取**非只读段**的前缀（只读段无需记忆）；
- **豁免一（包装器）**：段首 token 属于 `WRAPPER_TOKENS`（bash/sh/zsh/fish/dash/ksh/csh/tcsh/env/nohup/xargs/timeout/eval/exec/watch/sudo/strace/nice）的段不记忆——批准 `bash -c` 等于放行后续任意载荷；
- **豁免二（内联代码）**：第二 token 属于 `INLINE_CODE_FLAGS`（`-c`/`-e`/`--eval`/`--execute`/`-ic`/`/c`）的段不记忆——`python build.py` 可记忆，`python -c "…"` 不可。

**写入点**：

| 入口 | 时机 | 动作 |
|---|---|---|
| `rememberRunApproval(sessionId, command)`（新增） | `loop.ts` 的 `requestApproval()` 收到 `allow-run` | `rememberablePrefixes` 全部加入会话 Map |
| `rememberAllowedCommand`（已有，loop.ts allow-always 分支改调） | 收到 `allow-always` | `rememberablePrefixes` 逐条持久到 permissions.json（原实现只存首段前缀且无豁免，一并修正） |

`request.command` 在 `ApprovalToolRequest` 上，与 shell 解耦，未来任何需要审批的工具自动复用。

**风险策略**（已拍板）：destructive/system 风险前缀**允许记忆**（如 `rm tmp`），由硬黑名单兜底。

### 6.3 匹配：isRunApproved（统一前缀放行检查）

shell.ts 的审批门前做一次**统一检查**，会话记忆与持久白名单共用同一套守卫（免卡条件，全部满足）：

1. 命令不含命令替换（`$()` / 反引号）→ 否则直接不放行；
2. 命令不含文件写入重定向——复用 `analyzeCommand` 的重定向探测（先剥 `2>&1` 与 `>/dev/null`，再查 `> f` / `>> f`）→ 有写文件重定向一律弹卡，即使前缀已批（防 `officecli view a > out.txt` 借前缀夹带写文件）；
3. **每个非只读段**的二元前缀都在会话集合或用户持久白名单中（或该段本身只读）——**全段覆盖同时作用于两条记忆路径**，修复 §0.3 中持久白名单只查首段的夹带洞。

只读段（含命中 §5 白名单的段）既不消耗记忆也无需匹配。豁免前缀（包装器/内联 flag）永远进不了记忆，这类命令每次照常弹卡，匹配侧无需重复设防。

### 6.4 存储与会话清理

```ts
/** 会话级 allow-run 记忆：sessionId → 已批准命令前缀。内存态，
 * 服务重启即清，不做持久化（贴合「当前任务」语义）。 */
const runApprovals = new Map<string, Set<string>>();
```

- 同一会话跨轮次（跨 run）生效：文档类任务往往跨多条用户消息，run 级会重现「明明批过了又弹」的抱怨；
- 每条记忆都来自用户一次显式点击，增长上限天然受控，不做 TTL / 数量上限；
- 跨任务需求由 allow-always 持久白名单承接，会话记忆保持内存态。

## 7. 改动清单

| 文件 | 改动 |
|---|---|
| `permissions.ts` | 新增 `SAFE_TOOL_SUBCOMMANDS`、通用 flag 规则、`isReadOnlySegment()`（由 `analyzeCommand` 内联判定提取）；`commandPrefix()` 重构出 `segmentPrefix()`（行为不变）；新增 `WRAPPER_TOKENS`、`INLINE_CODE_FLAGS`、`rememberablePrefixes()`；`rememberRunApproval()` / `isRunApproved()`；`rememberAllowedCommand` 改为接受 `rememberablePrefixes` 的结果并保留原签名语义 |
| `loop.ts` | `requestApproval()`：allow-run 分支调 `rememberRunApproval(this.sessionId, request.command)`；allow-always 分支改用 `rememberablePrefixes` 批量持久；删除「'allow-run' needs no persistence」注释 |
| `tools/shell.ts` | 审批门改为统一前缀放行检查（守卫 + 会话记忆 + 持久白名单合并为一次判定）；**删除 `runHint` 拼接及 `[hint]` 文案**（不再依赖模型传 `trust: true`）；`trust: true` 参数与 Landlock 门**保留不变**（模型自我声明路径，安全语义不动） |
| 前端 `card-shell-approval.tsx` | **按钮布局重组：3 个可见按钮 + 1 个下拉**（2026-12-11 定稿）：<br>① **✓ 允许**（主按钮，= allow-once，最高频最保守）<br>② **📌 不再询问 ▾**（下拉两项，各带时效小字）：<br>&nbsp;&nbsp;· 本任务内不再询问 → `allow-run`，小字「会话级记忆，重启后失效」<br>&nbsp;&nbsp;· 始终允许此前缀 → `allow-always`，小字「写入 permissions.json，跨任务生效」<br>③ **✕ 拒绝**（= reject）<br>不恢复第四个平级按钮（窄卡片四按钮拥挤、移动端换行）；`risk === 'destructive'` 时下拉**隐藏「始终允许」项**（永久放行不给入口，会话级记忆仍按拍板提供）。`decide()` 发送逻辑已就绪，后端 `VALID_APPROVAL_DECISIONS` 四值不动；核对 `locales/language/*/agent.json` 的 `approval.allow_always` 等文案 key（组件有 fallback，缺失不阻塞） |
| `types.ts` | 无改动（`sessionId` 已在 `RunToolContext`） |
| `desk-chat/server/src/services/agent-loop/` | 同名文件为同构副本，同步修改 |
| `models/user_allowed_commands.ts`（新增，enterprise） | allow-always 持久白名单落库：(email, prefix) 唯一索引，`findOrCreate` 幂等写入；`models/sync.ts` 注册 + `ensureIndexes` 补建索引 |
| `permissions.ts`（enterprise，修订 2） | 删除 permissions.json 文件读写（`readAllowList`/`isCommandAllowed`），`rememberAllowedCommand` 改为 DB `findOrCreate`；`isRunApproved` 改查 `getUserAllowedPrefixes`（查询失败 fail-safe 返回空 → 照常弹卡）；`ApprovalToolRequest` 增加可选 `prefixes` 字段 |

## 8. 行为对照

| 命令 / 场景 | 修复前 | 修复后 |
|---|---|---|
| `officecli view a.docx ...` | 弹卡（risk unknown） | 直接执行（只读子命令表） |
| `officecli --version` / 任意工具 `--version` | 弹卡 | 直接执行（通用 flag 规则） |
| `officecli set a.docx ...`（同会话第 2 次起） | 每次弹卡（hint 链路在 macOS 失效） | 首次弹卡；点「本任务不再提醒」后免卡（含改参数/文件名） |
| 下一条用户消息（同会话新 run） | 重新弹卡 | 仍免卡（会话级作用域） |
| 点「始终允许」后跨会话/重启 | —（按钮隐藏） | 永久免卡（permissions.json） |
| 已批 `officecli view` 后执行 `officecli view a && rm b` | 弹卡 | 弹卡（`rm` 段未记忆，全段覆盖） |
| 持久放行 `officecli view` 后执行 `officecli view a && rm b` | **静默执行（既有洞）** | 弹卡（全段覆盖修复 §0.3） |
| 已批 `officecli view` 后执行 `officecli view a > out.txt` | 弹卡 | 弹卡（重定向守卫） |
| `bash -c 'x'` / `python -c 'x'` | 弹卡 | 每次弹卡（豁免不记忆，含「始终允许」） |
| `rm tmp`（用户点 allow-run 后） | 每次弹卡 | `rm tmp` 前缀内免卡；`rm other` 另行弹卡（已拍板：高危允许记忆） |
| read-only / full-access 模式 | — | 语义不变 |
| 硬黑名单（sudo、`rm -rf /`…） | — | 仍最外层拦截 |

## 9. 安全边界汇总

1. 硬黑名单在 shell 工具最前端，先于一切记忆/白名单；
2. 包装器豁免防「前缀放大」（`bash -c` 类），**同时作用于会话记忆与持久白名单**；
3. 内联代码豁免防「参数即代码」（`python -c` 类），同上；
4. 重定向守卫防「借只读前缀写文件」，统一检查；
5. 全段覆盖防「复合命令夹带未批准段」，统一检查（修复既有首段洞）；
6. 命令替换（`$()`）一律不跳卡；
7. 只读判定不依赖模型：白名单为服务端静态分类，`trust: true` 仅 Landlock 可用时采信；
8. Landlock 可用时每条命令仍被 `wrapCommandWithLandlock` 包裹（文件系统边界不动）；
9. 会话记忆无持久化，重启清空；持久白名单仅存经豁免筛选的前缀。

## 10. 验证清单

1. macOS：`officecli view` / `get` / `--version` 不弹卡；
2. `officecli set` 首次弹卡 → 点「本任务不再提醒」→ 后续 `officecli set`（换文件、换参数）免卡；
3. 同会话下一条用户消息发起的新 run 仍免卡（会话级作用域）；
4. 已批 `officecli set` 后执行 `rm` / `cp` 仍弹卡（前缀不匹配）；
5. `bash -c` / `python -c` 每次弹卡（点「始终允许」后重启服务再试，确认未持久化）；
6. 带写文件重定向（`> f`）的命令即使前缀已批仍弹卡；`2>&1` / `>/dev/null` 不误伤；
7. 点「始终允许」→ 重启服务 → 同前缀命令仍免卡（permissions.json 生效）；
8. 持久放行 `officecli view` 后执行 `officecli view a && rm b` → 弹卡（§0.3 修复回归）；
9. read-only 拒绝写命令、full-access 跳卡 + Landlock 兜底，行为回归不变；
10. desk-chat 桌面版同样回归一遍。

## 11. 二期占位：管理员级 safe-prefixes.json

部署级只读前缀配置，全用户生效，免发版扩表（表结构同 §5.1，JSON 形态 `{"tool": ["verb", ...]}`），读取后合并进 `isReadOnlySegment` 的判定源。企业内部 CLI（表外高频工具）由部署管理员维护。本期不实现，仅保留设计占位；实现时需一并考虑：
- 与内置表的合并优先级（建议并集）；
- 配置热加载（复用 `readAllowList` 的 mtime 缓存模式）；
- 管理控制台的编辑入口与校验（豁免名单同样适用于管理员配置）。
