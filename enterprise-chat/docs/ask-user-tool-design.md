# ask_user 前端工具设计（Agent 主动向用户提问）

> 状态：设计定稿，待实现。实现时以本文档为唯一落点清单。
> 优先级：排在 sub-agent delegate 系列之后（delegate 分支落地后启动）。

## 1. 背景与目标

外部产品（ChatGPT Ask、Claude clarification、Devin 确认弹窗）的共性模式：把「向用户提问」做成 Agent 可调用的工具，run 暂停 → 用户作答 → 答案作为工具结果回传 → Agent 继续。

当前系统只有写死在审批场景的同类机制（`approval.request` / shell 命令风险拦截），缺少通用「产品主动提问」能力。本设计新增 `ask_user` 前端工具，支持一次 1–4 个问题。

## 2. 方案选型：frontend tool（服务端零改动）

调研结论：`ask_user` 与 approval 的本质区别——approval 是服务端工具执行中途的内联 gate（shell 跑到一半拦截），必须服务端实现；ask_user 是独立工具、唯一职责就是拿到答案，这正是 frontend tool 的既有契约。

| 复用点 | 位置 | 说明 |
|---|---|---|
| 暂停-等待-恢复 | `pending.ts` `waitForFrontendResult` | key = `sessionId::runId::callId`，与业务无关 |
| 回传路由 | `routes/agent-loop.ts` POST `/respond` | 不读 kind 字段，按三元组 settle；multi-instance 委派已内置 |
| LLM 工具合并 | `loop.ts` L387 `frontendByName` | run body `frontendTools` 声明，模型可调用，走 `executeFrontendTool` park |

**明确不做**：新增服务端事件（ask.request/ask.answer）、新增 /respond kind、改 pending.ts、改 manager.ts、delegate.ts。

**子代理天然排除**：`SUB_AGENTS` 预设 `frontendTools: []`，delegate 出的子 run 不会携带 ask_user，无需白名单决策，也不进 `BRIDGED_EVENT_TYPES`。

## 3. 工具 schema（多问题）

```ts
export const ASK_USER_TOOL: FrontendToolDefinition = {
  name: 'ask_user',
  description: 'Ask the user clarifying questions and pause for their answers. Use ONLY for genuine ambiguity or decision forks.',
  parameters: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        minItems: 1,
        maxItems: 4,
        items: {
          type: 'object',
          properties: {
            question: { type: 'string', description: 'One question' },
            options: { type: 'array', items: { type: 'string' }, maxItems: 4, description: 'Suggested answers; omit for free text' },
          },
          required: ['question'],
        },
      },
    },
    required: ['questions'],
  },
};
```

## 4. 回传格式

用户答案经 `POST /respond` 的 `content`（单字符串）回传，多问题用 JSON：

```json
[{"question":"用哪个框架？","answer":"Vue"},{"question":"要深色模式吗？","answer":"要"}]
```

- 卡片提交：`respondAgentLoop({ sessionId, runId, callId, content: JSON.stringify(answers), kind: 'ask' })`
- `question` 字段带上是为了 LLM 不靠顺序对位
- LLM 收到 JSON 字符串作为工具结果

## 5. 交互规则（MVP）

- 一张卡片渲染全部问题；每个问题独立作答（选项按钮 ≤4 或自由输入框）
- **全部答完才能提交**：提交按钮在最后一题答完时点亮；不做跳过/部分提交
- 提交后整体置终态（只读，显示已答内容）
- 超时：沿用 `FRONTEND_TOOL_TIMEOUT_MS` 60s fail-open（返回 "user is away; continue with best judgment"）；超时后 pending 已删，用户再提交得到 "no pending request"，MVP 可接受（模型可能重问，新 callId 新卡片）

## 6. 落点清单

### 前端（packages/chat-list）

| # | 文件 | 改动 |
|---|---|---|
| 1 | `components/card-ask-user.tsx`（新增） | 交互卡组件 ~150 行。Props：`{ sessionId, runId, callId, questions, answers? }`。无 `answers` → 可交互（选项按钮+输入框，全部答完点亮提交）；有 → 只读终态。i18n 走 `agent:ask.*` |
| 2 | `components/card-registry.ts` | `registerServerCard('ask_user', ...)`，仿 shell_approval（+4 行），放 registry 本身保证三构建入口生效 |
| 3 | `service/ask-user-tool.ts`（新增） | `ASK_USER_TOOL` 常量（§3 schema） |
| 4 | run body 调用点（index.tsx L831 CDN twin + enter/desk 变体） | `frontendTools: [ASK_USER_TOOL]`（每处 +1 行） |
| 5 | UI hook：`tool.call` 特判（server-agent-loop-ui.tsx L630 + index.tsx 孪生，2 处各 +15 行） | `name === 'ask_user'` → 不注册 toolCards handle，改 `getServerCard('ask_user')` 渲染交互卡，`_id` 用 payload `msgId`（与持久化一致，重入回放幂等去重）；toolLog/delegate 判断等其余分支照旧 |
| 6 | locales en-US / zh-CN base.json | `agent:ask.*`：placeholder / submit / answered 标签等（各 +4 key） |

### 服务端（enterprise-chat/server）

| # | 文件 | 改动 |
|---|---|---|
| 7 | `services/agent-loop/session-persist.ts` | 持久化补丁 ~25 行（§7） |
| 8 | `services/agent-loop/loop.ts` buildSystemPrompt | prompt 指引 +6 行（§8） |

### 明确不动

`/respond` 路由、pending.ts、manager.ts、delegate.ts、`BRIDGED_EVENT_TYPES`、SUB_AGENTS。

## 7. 持久化补丁（刷新/切回会话后卡片可交互）

现状三类卡片的刷新行为：审批卡专门持久化可复活（`approval-<callId>` + decision 回写）；普通工具卡只展示；ui.card 是 markdown 通知。ask_user 走 frontend tool 路径时服务端只有 tool.call/tool.result 事件，默认会还原成无按钮的普通工具卡 → 用户干等 60s 超时。补丁照抄 approval 模式：

- **`tool.call` 特判**（session-persist.ts L275 case 内）：`p.name === 'ask_user'` → 不落 `type:'tool'` 消息，改落 `type:'card'` + `serverCard: { name: 'ask_user', data: { sessionId, runId, callId, questions } }`，`_id` 用 `p.msgId`；**`toolCards.set(callId, msgId)` 保留**（tool.result 要找到它）
- **`tool.result` 特判**（L302 case 内）：命中 ask 卡 → `data.answers = JSON.parse(p.content)` 回写后 flush（解析失败存原文，不崩）

live 渲染与刷新还原共用同一卡片组件（§6 #1/#5 同 props 两种来源：事件参数 / serverCard.data）。

## 8. prompt 指引（buildSystemPrompt 条追加）

条件：`frontendByName.has('ask_user')` 时追加（仿 delegate 委派规则的追加方式）：

- 仅在真歧义 / 方案分叉 / 需要用户拍板时调用，一次最多 4 个紧密相关的问题，不要凑数问询
- 选项是建议答案，用户可自由输入
- 用户不回答时工具返回超时错误，凭最佳判断继续

## 9. 验证

```bash
cd packages/chat-list && npx tsc --noEmit 2>&1 | grep -E "card-ask-user|card-registry|ask-user-tool|server-agent-loop-ui|sally-chat"
cd enterprise-chat/server && npx tsc --noEmit 2>&1 | grep -E "session-persist|agent-loop/loop"
```

手测链路：

1. 实时：发起会话诱导模型调 ask_user → 卡片出现 → 选项作答 → 模型收到 JSON 继续
2. 刷新恢复：作答前刷新 → 卡片从历史还原可交互 → 补答成功
3. 已答还原：作答后刷新 → 只读终态
4. 切回会话：切走再切回，同刷新链路
5. 超时：不答，60s 后模型收到 fail-open 错误继续跑

## 10. 后续迭代（本期不做）

- per-name 超时覆盖（ask_user 单独放宽到 120s+，`waitForFrontendResult` 加参数 ~5 行）
- 部分提交/跳过（允许 answer 为空表示 skip）
- multiSelect 选项（多选问题）
- delegate 风暴下的 ask 卡与 delegate 卡叠加渲染调优
