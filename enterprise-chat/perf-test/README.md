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

# 多用户模式（推荐，更接近真实场景）：
# 每个 VU 使用 <EMAIL_PREFIX>N@<EMAIL_DOMAIN>（N 按取模分配，自动注册）
# 注意：EMAIL 仍为必填（run.sh 会校验），可填账号池中的任一账号；
#       EMAIL_DOMAIN 只是邮箱域名后缀（拼进邮箱），不是服务地址
EMAIL_PREFIX=k6user USER_COUNT=50 EMAIL_DOMAIN=corp.com EMAIL=k6user1@corp.com PASSWORD=xxx \
  MODEL=gpt-4o PROVIDER=openai VUS=50 ./run.sh all

# 登录风暴专项（压 /auth/login 的 bcrypt CPU，需账号已存在）
EMAIL_PREFIX=k6user USER_COUNT=50 EMAIL=k6user1@corp.com PASSWORD=xxx LOGIN_RATE=20 ./run.sh login-storm

# 指定服务地址（默认 http://127.0.0.1:3000）
BASE_URL=https://sally.corp.internal ./run.sh all
```

### 全部环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `BASE_URL` | http://127.0.0.1:3000 | 服务地址 |
| `EMAIL` / `PASSWORD` | 必填 | 压测账号（建议建专用账号）。**始终必填**（run.sh 无条件校验），多用户模式下可填账号池中任一账号，仅作兜底 |
| `MODEL` / `PROVIDER` | - | 走 `user_models` 里已配置的模型 |
| `VUS` | 20 | 稳态并发虚拟用户 |
| `DURATION` | 3m | 稳态时长 |
| `RAMP` | 30s | 加压时间 |
| `THINK_TIME` | 3 | 每轮迭代后停留秒数（模拟阅读回复） |
| `MAX_TOKENS` | 512 | chat_proxy max_tokens |
| `AGENT_WORD/PPT/EXCEL/OUTLOOK` | 自动匹配 | 各场景 agent 名称正则 |
| `EMAIL_PREFIX` | -（单账号） | 设置后进入**多用户模式**：VU 按取模使用 `<PREFIX><N>@<EMAIL_DOMAIN>`，首次运行自动注册 |
| `USER_COUNT` | 50 | 多用户模式的账号池大小 |
| `EMAIL_DOMAIN` | k6.local | 多用户模式账号的邮箱域名后缀（拼成 `<PREFIX>N@<EMAIL_DOMAIN>`），**不是服务地址**，服务地址用 `BASE_URL` |
| `LOGIN_RATE` | 20 | login-storm 场景：每秒登录次数（constant-arrival-rate） |

## 场景说明

- **word / ppt / excel / outlook**：核心链路压测（save_session → chat_proxy SSE → upsert_messages）。
  - 单账号模式（只传 EMAIL）：测的是「单用户 × 高并发」，适合找服务端/模型并发上限；
  - 多用户模式（EMAIL_PREFIX）：测「多用户 × 并发」，会额外覆盖登录、注册、
    按用户过滤的会话查询等路径，更接近真实容量。
- **login-storm**：专压 `/auth/login`（bcryptjs 哈希是同步 CPU 密集型，登录风暴会阻塞
  事件循环并拖垮并行 chat 请求）。thresholds：login P95 < 500ms、失败率 < 1%。
  运行前确保账号池已存在（先跑一次多用户场景，或预建账号）。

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
