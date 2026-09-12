# Sally Enterprise 压测脚本（k6）

按 **Word / PPT / Excel / Outlook** 四个宿主场景分开压测，核心目标是
`/api/chat_proxy`（SSE 流式）+ 初始化接口簇 + `history/upsert_messages`。

## 目录

```
perf-test/
├── run.sh              # 一键运行（单场景或 all）
├── lib/
│   ├── client.js       # 登录 / 初始化 / chat_proxy SSE / history 封装 + 指标
│   └── scenario.js     # ramping-vus 编排、thresholds、通用迭代逻辑
└── scenarios/
    ├── word.js         # 长文写作/总结/润色
    ├── ppt.js          # 大纲/单页润色
    ├── excel.js        # 公式/数据分析（消息体附加 600B 表格上下文）
    └── outlook.js      # 邮件撰写/摘要（消息体附加 800B 邮件正文）
```

## 安装 k6

```bash
brew install k6        # macOS
# 或 https://grafana.com/docs/k6/latest/set-up/install-k6/
```

## 运行

```bash
# 最小参数（账号 + 模型）
EMAIL=alice@corp.com PASSWORD=xxx MODEL=gpt-4o PROVIDER=openai ./run.sh all

# 单场景 + 自定义并发
VUS=50 DURATION=5m RAMP=1m ./run.sh excel

# 指定各场景 agent（正则匹配 get_agents 返回的 name，默认自动匹配）
AGENT_WORD='doc|文档' AGENT_OUTLOOK='email' ./run.sh word

# 指定服务地址（默认 http://127.0.0.1:3000）
BASE_URL=https://sally.corp.internal ./run.sh all
```

### 全部环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `BASE_URL` | http://127.0.0.1:3000 | 服务地址 |
| `EMAIL` / `PASSWORD` | 必填 | 压测账号（建议建专用账号） |
| `MODEL` / `PROVIDER` | - | 走 `user_models` 里已配置的模型 |
| `VUS` | 20 | 稳态并发虚拟用户 |
| `DURATION` | 3m | 稳态时长 |
| `RAMP` | 30s | 加压时间 |
| `THINK_TIME` | 3 | 每轮迭代后停留秒数（模拟阅读回复） |
| `MAX_TOKENS` | 512 | chat_proxy max_tokens |
| `AGENT_WORD/PPT/EXCEL/OUTLOOK` | 自动匹配 | 各场景 agent 名称正则 |

## 每轮迭代做了什么（模拟真实插件行为）

1. **初始化（仅一次）**：`/api/agent/get_agents` → `/api/models/get_models` → `/api/tools/get_tools` → `/api/user/get_skills`
2. **对话**：`POST /api/chat_proxy`（`stream: true`）
   - `timings.waiting` 记为 **首 token 时间**（TTFB ≈ 上游首包）
   - `duration` 记为 **完整回复耗时**
   - 统计响应中 `data:` 行数作为 **SSE chunk 数**（吞吐参考）
3. **落库**：`POST /api/history/upsert_messages`
4. 停留 `THINK_TIME` 秒

## 通过标准（thresholds，可在 lib/scenario.js 调整）

| 指标 | 阈值 |
| --- | --- |
| `chat_proxy_first_byte_ms` P95 | < 8000ms |
| `chat_proxy_duration_ms` P95 | < 120000ms |
| `api_errors` | < 5% |
| `chat_proxy_errors`（SSE 无数据/非 200） | 观察值，应趋近 0 |

## 读报告 / 建议流程

1. 先 `VUS=1 DURATION=30s ./run.sh word` 冒烟，确认登录、agent 匹配、SSE 有数据；
2. 逐步加压：VUS = 10 → 20 → 50，观察首 token P95 何时劣化；
3. 同时观察服务端：`pm2 monit`（CPU/内存）、PG `pg_stat_activity`（连接数）、上游模型服务的 RPM；
4. 结果存于 `results/*.txt`（`--summary-export` 可加导出 JSON）。

## 已知限制

- k6 的 `http` 模块无逐行 SSE 回调，故以「整次请求完成」计；TTFB 用 waiting 近似首 token。如需逐 chunk 时间分布，可改用 `k6/experimental/websockets` 或 Gatling/JMeter（JMeter 的 SSE 需 HTTP 请求 + Duration Assertion 组合）。
- 压测账号会真实调用上游模型，产生 token 费用；`MAX_TOKENS` 可调小控制成本。
- 脚本不压 `pandoc`、`wiki/ingest`、`cli/execute` 等 CPU 重接口，如需可基于 `lib/client.js` 的 `api()` 快速添加。
