# 文档 @ 提及通知（离线协作者）设计方案

> 状态：**已实现（P1 / P2 / P3 / 管理后台邮件配置全部完成，2026-11）**
> 范围：企业内网部署（enterprise-chat）
> 关联：`docs/AI-Office-PRD.md`、文档工作区协作（document-workspace）

---

## 1. 背景与问题

当前文档工作区中，用户在输入框 `@` 选择协作者时，候选列表只包含**当前在线的编辑者**（来源：presence 心跳数据）。对方不在线时无法 @，也就无法在对方回来后有效提醒。

目标：

1. 允许 @ 文档相关但**离线**的协作者（项目成员 / 文档分享 guest）；
2. 被 @ 的离线用户收到**消息通知**；
3. 通知渠道化：本期实现**邮件通知**（走企业内网 SMTP / Exchange），架构上预留 Webhook、Slack、钉钉、企业微信等渠道的扩展点。

## 2. 现状梳理（相关代码）

| 模块 | 位置 | 说明 |
|---|---|---|
| @ 选择器 | `packages/chat-list/components/document-room-mention-picker/index.enter.tsx` | 候选人 = `collab.editors`（仅在线编辑者） |
| 提及解析 | `packages/chat-list/utils/document-human-mention.enter.ts` | `resolveEmailFromMentionToken` 依赖在线 editors 名单，离线者解析不出 email |
| 消息提及字段 | `packages/chat-list/types/message.ts` → `IChatMessage.documentMentionEmails` | 发消息时已携带解析出的 email 列表（扩展点） |
| presence | `enterprise-chat/server/src/service/document-presence.ts` | 纯内存，90s TTL 心跳，无历史用户概念 |
| 文档聊天 | `enterprise-chat/server/src/routes/document-thread.ts` + `service/document-thread-hub.ts` | 消息落库（document_thread_messages 表）+ SSE fanout |
| 通知中心 | `enterprise-chat/server/src/service/notification-center.ts`、`models/user_notifications.ts` | 站内信已有 7 种类型，含 dedupeKey / readAt / payload；**仅站内，无邮件能力** |
| 成员数据源 | `models/project_members.ts`、`models/document_share_guests.ts`、`models/users.ts` | 可枚举"文档相关但离线"的用户 email |

## 3. 总体架构

```
┌────────────────────────── 前端 (packages/chat-list) ──────────────────────────┐
│                                                                               │
│  DocumentWorkspacePageEnter ──加载──> GET /api/document/mention-roster        │
│        │                                （在线 ∪ 项目成员 ∪ share guests）    │
│        ▼                                                                      │
│  DocumentRoomCollabProvider（新增 roster 上下文）                              │
│        ▼                                                                      │
│  DocumentRoomMentionPicker：在线/离线分组展示，离线者标"将邮件通知"            │
│        ▼                                                                      │
│  发消息：parseHumanMentionEmailsFromText(text, roster)                         │
│         → 消息 payload.documentMentionEmails（含离线提及）                     │
└───────────────────────────────────────────────────────────────────────────────┘
                                     │ POST /api/document/thread/messages
                                     ▼
┌────────────────────────── 服务端 (enterprise-chat/server) ────────────────────┐
│                                                                               │
│  document-thread 路由（发消息钩子）                                            │
│    └─> mention-notify.ts：                                                    │
│          取 payload.documentMentionEmails                                     │
│          剔除作者本人                                                          │
│          过滤当前在线者（document-presence）——在线者实时可见，不通知           │
│          ──> notification-center.pushInfoNotification(type: document_mention) │
│                 └─> notification-dispatcher.ts（渠道分发）                     │
│                       ├── inbox 渠道：现有站内信（必选）                       │
│                       └── email 渠道：email-sender.ts ──> 内网 SMTP/Exchange   │
│                             （延迟 30–60s 投递，若期间上线则跳过邮件）          │
└───────────────────────────────────────────────────────────────────────────────┘
```

## 4. 详细设计

### 4.1 阶段一：离线可 @（花名册）

**服务端**（`routes/document-workspace.ts` 新增）：

```
GET /api/document/mention-roster?projectId=&filePath=&shareToken=
→ { members: [{ email, name?, online: boolean, source: 'presence'|'project_member'|'share_guest' }] }
```

- 在线集合来自 `listDocumentEditors(projectId, filePath)`；
- 离线集合 = 项目成员 ∪ 文档 share guests − 在线集合，需校验请求者对文档有 chat 权限（复用 `assertDocumentFileCapabilities`）；
- online 为尽力而为标记（presence 在内存中），不影响正确性。

**前端**：

- `DocumentWorkspacePageEnter` 拉取 roster，注入 `DocumentRoomCollabProvider` context；
- `DocumentRoomMentionPicker` 分组展示："在线"（绿色圆点）/ "离线"（灰色 + `将邮件通知` 角标）；
- `parseHumanMentionEmailsFromText` 增加接受 roster 的重载（presence editors 是 roster 的在线子集），发消息时把离线提及 email 一并写入 `documentMentionEmails` 随消息上传 —— **服务端无需复刻 @handle 消歧逻辑**。

### 4.2 阶段二：提及通知（站内）

- `models/user_notifications.ts` 的 `UserNotificationType` 增加 `'document_mention'`；
- 新建 `server/src/service/mention-notify.ts`，在发消息路由 `upsertDocumentThreadMessage` 之后异步触发（不阻塞消息返回）：
  - 收件人 = `documentMentionEmails` − 作者 − 当前在线者；
  - dedupeKey：`document_mention:{projectId}:{filePath}:{messageSeq}:{recipient}`（消息 seq 天然幂等）；
  - payload：`{ projectId, filePath, fileName, shareToken, messageSeq, authorEmail, excerpt }`（excerpt = 消息前 120 字符）；
- 前端 `components/notification-center/index.enter.tsx` 识别 `document_mention` 类型，点击跳转文档工作区（`/{projectId}/d/{fileRef}` 或带 shareToken 的分享链接）。



### 4.3 阶段三：邮件渠道（内网 SMTP）

#### 渠道化分发器（可扩展架构）

新建 `server/src/service/notification-dispatcher.ts`：

```ts
export interface NotificationChannel {
  name: string;                          // 'inbox' | 'email' | 未来: webhook/slack/dingtalk...
  deliver(n: NotificationEnvelope): Promise<void>;
}
// pushInfoNotification / upsertActionableNotification 落库后
// 发事件给 dispatcher；dispatcher 遍历已启用渠道，各渠道自带限流与失败重试
```

- `user_notifications` 主表**保持不变**，投递状态由独立投递记录表承载（见 4.4），加新渠道零表变更；
- 未来接入新端（钉钉/企业微信/Slack）只需实现一个 `NotificationChannel` 并注册，不动业务代码。

#### 邮件发送（`server/src/service/email-sender.ts`，新建）

企业内网无需任何外部服务，用 `nodemailer` 直连内网邮件服务器：

```ts
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: cfg.host,        // 内网 Exchange / 企业邮箱 SMTP，如 smtp.internal.corp
  port: cfg.port,        // 25 / 465 / 587
  secure: cfg.secure,    // 465 → true；25/587 → false(+STARTTLS)
  auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined, // 内网中继常免认证
});

await transporter.sendMail({ from: cfg.from, to, subject, html });
```

- 配置存放在现有 `configs` 表（`models/config.ts`，走 `service/config.ts` 的缓存读取）或环境变量：`SMTP_HOST / SMTP_PORT / SMTP_SECURE / SMTP_USER / SMTP_PASS / SMTP_FROM`；
- **配置缺失或连接失败 → email 渠道自动禁用，仅保留站内通知**，不影响主流程；
- 邮件模板：简单内联 HTML，主题 `【AI Office】张三 在文档「xx.docx」中提到了你`，正文含消息摘要 + 文档深链（内网 URL，从请求 host 或配置 `APP_BASE_URL` 生成）。

#### 防打扰策略（重要）

1. **延迟投递**：mention 触发后在 `notification_deliveries` 写入 `status='pending'`、`scheduled_at=NOW()+30~60s` 的邮件任务；dispatcher 定时扫描到期任务，投递前再查一次 presence，若对方已上线则标记 `skipped`（站内信已足够）；
2. **聚合**：同一（收件人, 文档）在 60s 窗口内的多条 mention 合并为一封邮件（列出差者与摘要）；
3. **渠道开关**：由管理员在 `configs` 统一配置 `notification_email_enabled`（见 4.5），不做个人偏好；站内信不受影响；
4. 延迟任务已持久化在 `notification_deliveries`，进程重启不丢（未到期任务重启后继续扫描执行）。

### 4.4 数据表设计（`server/sql/` 新增迁移脚本）

设计原则：**`user_notifications` 主表不动，投递状态独立成表**。这样后续新增渠道（钉钉/Slack/Webhook…）只增加 `channel` 取值，无需任何 ALTER TABLE。

```sql
-- notification_mention.sql
CREATE TABLE IF NOT EXISTS notification_deliveries (
  id SERIAL PRIMARY KEY,
  notification_id INTEGER NOT NULL,               -- → user_notifications.id
  channel VARCHAR(32) NOT NULL,                   -- 'inbox' | 'email' | 未来: 'webhook' | 'dingtalk' | ...
  status VARCHAR(16) NOT NULL DEFAULT 'pending',  -- pending | sent | skipped | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  detail JSONB NOT NULL DEFAULT '{}',             -- 渠道扩展参数（如邮件 messageId、聚合信息）
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),-- 延迟投递时间（邮件防打扰 30–60s 窗口）
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notification_deliveries_notification_channel
  ON notification_deliveries (notification_id, channel);
CREATE INDEX IF NOT EXISTS notification_deliveries_status_scheduled
  ON notification_deliveries (status, scheduled_at);  -- 定时扫描待投递任务
```

要点：

- 每条通知 × 每个渠道一条投递记录，天然支持重试计数（`attempts`）、失败原因（`last_error`）与延迟调度；
- **`scheduled_at` 即防打扰延迟队列的持久化形式**：dispatcher 定时扫描 `status='pending' AND scheduled_at<=NOW()` 的记录执行投递，进程重启不丢任务（优于内存队列）；
- 邮件渠道投递前查 presence，若对方已上线则写 `status='skipped'`；
- inbox 渠道也写一条记录（status 恒 `sent`），dispatcher 逻辑统一且可审计。

### 4.5 偏好配置（管理员统一管理）

通知渠道开关由**企业管理员统一配置，不提供个人级偏好**。复用现有 `configs` key-value 表（`service/config.ts` 缓存读取），每个渠道一个 key：

```
configs 表 key：notification_email_enabled     （未配置 = 默认开启）
未来示例：notification_dingtalk_enabled、notification_webhook_enabled ...
```

```ts
// service/notification-preference.ts
export async function isChannelEnabled(channel: string): Promise<boolean> {
  const v = await configService.get(`notification_${channel}_enabled`);
  return v ?? true;   // 未配置 = 开启，开箱即用
}
```

- dispatcher 投递前对每个渠道调 `isChannelEnabled(channel)`，未配置即放行；
- 实际落地：判定逻辑直接内置于 `service/email-sender.ts` 的 `isEmailChannelEnabled()`（未单独拆 `notification-preference.ts`），加新渠道时可在同处按 channel 扩展；
- 加新渠道 = 管理员在 configs 加一个 key（或后台开关），**零表变更、零代码分支**；
- 管理端只需一个通用开关接口（读/写 `notification_*_enabled`）；
- 若未来出现个人化需求，可在此判定之前插入个人偏好查询，dispatcher 调用点不变，平滑演进；
- 内网单企业部署下 configs 全局 key 即默认值；未来多租户再升级为 per-org key，本层逻辑不变。

## 5. 实施计划

> ✅ 全部阶段已完成（2026-11）。实际落地与设计差异：
> - 渠道开关改为**管理员统一配置**（`configs` 表 + web-admin"邮件通知"页），未做个人级偏好（见 4.5）；
> - 延迟邮件队列持久化在 `notification_deliveries`（`scheduled_at`），由 dispatcher 每 15s 扫描，进程重启不丢；
> - **多实例安全**：邮件行投递前先在事务内 `SELECT ... FOR UPDATE` 原子抢占为 `sending`，同一条投递只会被一个实例处理，无需 Redis 等外部锁；实例崩溃残留的 `sending` 行超过 5 分钟会被自动回收重试；
> - **每服务器/容器一个 scanner**：`service/dispatcher-role.ts` 用 PG session 级 advisory lock（key = 主机名哈希，专用连接）选出本机唯一的 scanner 实例；持锁进程崩溃 → 连接断开 → 锁由 PG 自动释放，同机其他实例 10s 内接管，无心跳协议、无脑裂窗口。K8s 下 pod hostname 天然按容器区分；可用 `DISPATCHER_ROLE_HOSTNAME` 覆盖；
> - 邮件按（收件人 × 文档）在扫描批次内聚合，发送前重查 presence，已上线则 `skipped`；
> - SMTP 配置可在 web-admin 管理后台"邮件通知"页维护并测试发送（`/api/admin/email-config*`，密码脱敏 + 审计日志脱敏）。

| 阶段 | 状态 | 关键落地文件 |
|---|---|---|
| P1 离线可 @ | ✅ 完成 | `server/src/routes/document-workspace.ts`（`GET /api/document/mention-roster`）、`api/api.ts`（`documentMentionRoster`）、`pages/document-workspace/index.enter.tsx`（roster 拉取 + 注入）、`document-room-collab/context.enter.tsx`（`offlineMembers`）、`document-room-mention-picker/index.enter.tsx`（在线/离线分组 + "邮件通知"提示）、`utils/document-outbound-message.enter.ts`（roster 解析重载） |
| P2 站内提及通知 | ✅ 完成 | `models/user_notifications.ts`（`document_mention` 类型）、`service/mention-notify.ts`（新）、`routes/document-thread.ts`（发消息钩子）、`components/notification-center/index.enter.tsx`（点击跳转文档/分享链接） |
| P3 邮件渠道 | ✅ 完成 | `service/notification-dispatcher.ts`（新：渠道分发 + 延迟扫描 + 聚合 + 重试）、`service/dispatcher-role.ts`（新：每主机单 scanner 选主）、`service/email-sender.ts`（新：nodemailer + 配置读写）、`models/notification_deliveries.ts`（新）、`models/sync.ts`（建表）、`sql/notification_mention.sql`（reference）、`app.ts`（启动 dispatcher） |
| P3.1 管理后台邮件配置 | ✅ 完成 | `web-admin/src/pages/EmailConfig.tsx`（新）、`web-admin/src/api/admin.ts`、`server/src/routes/admin.ts`（`/api/admin/email-config*`）、`server/src/service/config.ts`（`setConfig` 缓存失效） |

P1、P2 可独立上线（无邮件也闭环：离线可 @ + 站内提醒）；P3 叠加邮件能力。

## 6. 权衡与风险

- **解析放前端、服务端只认 `documentMentionEmails`**：服务端不复刻 `@handle(2)` 消歧逻辑；发消息路由已有 chat 权限校验，伪造 payload 风险低（最坏 = 给同文档有权限的人发通知）。
- **presence 在内存**：roster 的 online 标记尽力而为；多实例部署时 presence 与 SSE fanout 已同样受限（见 `document-presence.ts` 头注释），后续统一迁 Redis 时一并解决。
- **内网 SMTP 注意事项**：
  - 确认内网邮件服务器允许应用服务器 IP 中继（否则 554 relay denied）；
  - 免认证 25 端口内网中继最简单，但需运维开通；Exchange 也可用带凭证的 587；
  - 发件人地址建议用固定服务账号（如 `ai-office@内网域名`），避免伪装个人邮箱被拦截。
- **@ 未发生但文本含 `@xxx`**：解析不中的 token 按现有行为忽略，不产生通知。
