# Agent Loop：跨轮上下文与主对话过程块（AgentProcessBlock）

> 汇总跨用户轮次的 memory/tool 策略、轮次标识、与树视图对齐关系，以及主聊天区 **Thinking + tool 折叠展示** 的产品与技术方案。  
> 相关代码：`desk-chat/server/src/services/agent-loop/`、`packages/chat-list/plugins/sally-chat/`、`packages/chat-list/types/plugin.tsx`、`packages/chat-list/utils/tree.ts`。

---

## 1. 当前实现（两层机制）

### 1.1 单轮 run 内：保留完整 tool 链路

`desk-chat/server/src/services/agent-loop/loop.ts` 在每一 step 前对 `messages` 做 **in-run compaction**，不删除 `assistant.tool_calls` 与 `tool` 消息，只截断内容：

- `TOOL_RESULT_CAP = 8000`
- `COMPACT_KEEP_RECENT = 3`（最近 3 条 tool 相对完整）
- `COMPACT_OLD_CAP = 1000`（更早 tool 再压缩）

完整原文仍在 JSONL trace（`appendTraceEvent`），供调试/回放。

### 1.2 跨用户轮次：仅传 text memory，不传结构化 tool 消息

下一轮 `body.messages` 由客户端组装（`packages/chat-list/plugins/sally-chat/server-agent-loop-ui.tsx`）：

- 来源：`plugin.memory`，只取 `user` / `assistant` 字符串，**最近 20 条**
- **不包含**上一轮 `assistant.tool_calls` 与 `role: tool`
- 每轮结束写入 memory：最终 assistant 文本 + 可选 `[Tool calls this turn]` 紧凑日志（args≤200，result 预览≤300）

### 1.3 其它上下文来源

| 来源 | 作用 | 是否进模型 |
|------|------|------------|
| System prompt + registry/skills | 工具与技能说明 | 是 |
| `buildMemorySummary(5)`（`~/.Sally/memories`） | 持久笔记摘要 | 是（system） |
| `siege memory *` | 显式读写笔记 | 工具 |
| `session.messages` + tool 卡片 | UI 还原 | 否 |
| `tree.nodes[].summary` | 侧栏 turn 摘要 | 否 |
| JSONL trace | 全量事件 | 否（运维） |

```mermaid
flowchart TB
  subgraph inRun [单轮 Agent Loop]
    Steps[多 step: assistant + tool_calls + tool]
    Compact[compactToolResults]
    Steps --> Compact --> Steps
  end

  subgraph crossRun [下一用户消息]
    Mem[memory: 最近20轮 user/assistant 文本]
    ToolLog["assistant 末尾 tool 摘要"]
    Sys[system: instruction + memories]
    Mem --> RunBody[messages 发往 /agent-loop/run]
    ToolLog --> Mem
    Sys --> RunBody
  end

  inRun -->|loop.done 写入| Mem
```

---

## 2. 跨轮上下文设计评价

**结论：默认不把完整 tool 链跨轮带入上下文是合理且与业界主流一致的**——用 **最终答复 + 压缩轨迹** 代替 raw tool messages。

**理由简述：**

1. Token 与噪声：旧 tool 大结果跨轮保留成本高、收益低（对标 Claude *tool-result clearing*）。
2. API 契约：跨轮保留 `tool_calls` 必须成对保留 `tool`（cascade 裁剪逻辑复杂）；text memory 规避半条链。
3. 产品形态：多轮对话通常依赖结论与关键事实，而非历史 grep 全文。
4. 已有补偿：单 run 内完整链路 + trace；memory 附 tool 日志；`siege memory`；UI 保留工具卡片。

**主要风险边界**

| 场景 | 表现 |
|------|------|
| 跨轮继续改同一文件 | 需 often 重新 `file_read` |
| tool-only turn | 可能不写入 memory，下轮上下文弱 |
| 会话 >20 轮 | `slice(-20)` 丢弃更早轮，无自动 summary |
| `turn.summary` | 未注入 prompt |
| toolLog 截断 | 路径/栈信息可能丢失 |

**跨轮增强方向（可选，分层）**

| 策略 | 参考 |
|------|------|
| 单 run 内压 tool output | 现有 `compactToolResults`；Claude micro-compact |
| 跨 run 文本化轨迹 | `[Tool calls this turn]`，可提高结构化摘要 |
| 跨 run 滑动窗口 trim | OpenAI ToolOutputTrimmer |
| 长会话 LLM summary | LangChain summarize / Claude auto-compact |
| 轻量注入 `turn.summary` | 树节点摘要 → `<session_outline>` |

**不建议**默认跨多轮保留完整 OpenAI 格式 tool 消息链。

---

## 3. 轮次标识（勿混用）

### A. Server Agent Loop `turn`（整数）

- 每次用户输入 → `peekLastTurn(sessionId) + 1`
- 事件带 `turn` / `step`；`runId` = 单次执行 UUID

### B. 客户端树 `turn` 节点（UUID）

- `startTurn`：`kind: 'turn'`，`msgRefs` 收集本轮全部 UI 消息
- `treeTurnId` 用于 server 持久化对齐

### C. 线性 `messages[]`

- 无每消息 `turnId`；顺序即时间线

### D. Trace 面板

- 按 `turn.start` 聚合；运维视图，非主气泡流

```mermaid
flowchart LR
  subgraph userTurn [一次用户发言]
    U[user]
    Proc[thinking + tools 过程]
    A[final text]
    U --> Proc --> A
  end
```

---

## 4. 主对话 UI：`AgentProcessBlock`（推荐）

### 4.1 目标

- **不单聚合 tool**：`thinking` + `tool`（及 typing / 空 text）收成 **一块可折叠「处理过程」**
- **尚无实质性 assistant 正文**时，列表主区域以该折叠条为主
- 用户 **点开** 看时间线详情（多轮 `Thinking → tools → Thinking → tools`）
- **有最终 content** 时：正文 **单独外露**；过程条在其 **上方默认收起**
- **不改持久化**：仍 N 条独立消息 + `msgId` upsert；仅 `groupMessagesForRender`

### 4.2 典型消息序（前端 loop）

```text
user → Thinking₁ → tool → tool → Thinking₂ → tool → … → 最终 assistant 正文
```

来源：`ChatPluginBase.handleByReact` 多轮 `chat()` + `handleToolCall`。

Server loop 主列表常无 Thinking（reasoning 在 trace）；过程块内主要为 tool 时间线，规则相同。

### 4.3 分组算法 `groupMessagesForRender`

1. 扫描：上一则 `user` 到下一则 `user` 之间。
2. **过程区**：`thinking`、`tool`、`typing`、正文为空的 assistant `text`。
3. 遇到 **有内容的 assistant `text`** → flush 为一个 `AgentProcessBlock`，再单独渲染该正文。
4. **仅有过程、无最终 content**（进行中 / tool-only）→ 末尾一个可增长的 `AgentProcessBlock`。
5. **硬切断（不进块）**：`user`；有内容 `text`；`card` / approval 等。

### 4.4 UI 示意

```text
user: …

▶ 处理过程 · 2 次推理 · 5 个工具 · 8.2s    ← 默认折叠
  （展开）Thinking₁ → tools… → Thinking₂ → tools…

Assistant: 最终答复…
```

**流式：**

- 最终正文未出现前，过程条随 thinking/tool 增长
- 正文开始流式后，过程条上移 + 默认收起

### 4.5 实现落点（`feat/agent-process-block-ui`）

| 项 | 路径 |
|----|------|
| 纯函数分组 | `packages/chat-list/utils/group-messages-for-render.ts` |
| 单测 | `packages/chat-list/utils/group-messages-for-render.test.ts` |
| 展示组件 | `packages/chat-list/components/agent-process-block/` |
| 接入 | `packages/chat-list/components/message-list/index.tsx`（`groupProcessView`） |
| 视图切换 | 顶栏 `ViewToggle` 图层按钮 + `localStorage` `sally-agent-process-view`（默认 on） |
| 不修改 | `showMessage`、SSE、`handleTools`、DB schema |

**不推荐**：run 结束才把 N 条 tool 合并为一条新消息类型（破坏 upsert / re-attach）。

前端 loop 与 server loop **共用** 同一套渲染分组；`plugin.tsx` 的 `handleByReact` 无需复制 UI 逻辑。

---

## 5. 与树视图对应关系

**树的一个 `turn` 节点 ⊇ 一个 `AgentProcessBlock`（过程）+ 最终正文。**

| 概念 | 粒度 |
|------|------|
| 树 `turn` | 一次用户发言到下一次 user 之前 |
| `AgentProcessBlock` | 该 turn 内、最终正文之前的全过程（渲染分组） |
| Server `turn` 整数 | ≈ 一次 agent-loop run / 树 turn |

`msgRefs` 仍为扁平时间序；`rebuildMessagesFromPath` 拼出线性列表后跑同一套 `groupMessagesForRender`。

**不必**新增 `kind: 'step'` 树节点；展开块内可用子节表示多轮 T→tools。

**可选**：`turn.summary` 展示 `推理×N · 工具×M`，与折叠条标题一致。

---

## 6. 建议决策摘要

- **跨轮**：保持 text memory + tool 摘要，不默认带 raw tool 链。
- **单 run 内**：保留 `compactToolResults`。
- **主 UI**：实现 `AgentProcessBlock`（Thinking + tool 一块折叠，无 content 时聚合，可展开详情）。
- **增强 memory**：tool-only 写入、toolLog 结构化、长会话 summary、`turn.summary` 注入——按需分期。

---

## 7. 实施检查清单（可选任务）

- [ ] 确认优先场景：coding 连续编辑 vs 通用对话
- [ ] `groupMessagesForRender` + `AgentProcessBlock` 组件
- [ ] MessageList 接入；流式折叠/展开行为
- [ ] （可选）history 注入 `turn.summary` / session outline
- [ ] （可选）tool-only turn memory、toolLog 结构化
- [ ] （可选）长会话 memory summarization
- [ ] （可选）server 侧统一从 DB memory 构建 messages

---

## 8. 参考文献

- [OpenAI Agents SDK – Sessions / ToolOutputTrimmer](https://openai.github.io/openai-agents-python/sessions/)
- [LangChain – Short-term memory](https://docs.langchain.com/oss/python/langchain/short-term-memory)
- [Claude – Context engineering (compaction vs tool clearing)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)