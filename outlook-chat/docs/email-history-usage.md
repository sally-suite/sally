# 获取邮件历史功能使用说明

## 功能概述

我已经为你实现了获取用户最近几天收发邮件历史的功能。这个功能使用 Microsoft Graph API 来访问用户的邮箱数据。

## 新增的函数

### 1. `getRecentEmailHistory(days?, maxResults?)`

获取用户最近几天的收发邮件历史。

**参数:**
- `days` (可选): 获取最近几天的邮件，默认为 7 天
- `maxResults` (可选): 最多返回的邮件数量，默认为 50

**返回值:**
```typescript
Promise<{
  received: EmailHistoryItem[],  // 收件箱邮件
  sent: EmailHistoryItem[]        // 已发送邮件
}>
```

**使用示例:**
```typescript
import { getRecentEmailHistory } from './outlook';

// 获取最近 7 天的邮件（默认）
const history = await getRecentEmailHistory();
console.log('收件箱邮件:', history.received);
console.log('已发送邮件:', history.sent);

// 获取最近 3 天的邮件，最多 20 封
const recentHistory = await getRecentEmailHistory(3, 20);

// 遍历收件箱邮件
history.received.forEach(email => {
  console.log(`主题: ${email.subject}`);
  console.log(`发件人: ${email.from.name} <${email.from.email}>`);
  console.log(`收件时间: ${email.receivedDateTime}`);
  console.log(`预览: ${email.bodyPreview}`);
  console.log(`是否已读: ${email.isRead}`);
  console.log(`有附件: ${email.hasAttachments}`);
  console.log('---');
});
```

### 2. `getEmailFullContent(emailId)`

获取指定邮件的完整内容（HTML 格式）。

**参数:**
- `emailId`: 邮件的唯一标识符（可以从 `EmailHistoryItem.id` 获取）

**返回值:**
```typescript
Promise<string>  // 邮件的完整 HTML 内容
```

**使用示例:**
```typescript
import { getRecentEmailHistory, getEmailFullContent } from './outlook';

// 先获取邮件列表
const history = await getRecentEmailHistory();

// 获取第一封邮件的完整内容
if (history.received.length > 0) {
  const firstEmail = history.received[0];
  const fullContent = await getEmailFullContent(firstEmail.id);
  console.log('完整邮件内容:', fullContent);
}
```

## EmailHistoryItem 类型

```typescript
interface EmailHistoryItem {
  id: string;                    // 邮件唯一标识符
  subject: string;               // 邮件主题
  from: {                        // 发件人信息
    name: string;                // 发件人姓名
    email: string;               // 发件人邮箱
  };
  to: Array<{                    // 收件人列表
    name: string;                // 收件人姓名
    email: string;               // 收件人邮箱
  }>;
  receivedDateTime: string;      // 接收时间 (ISO 格式)
  sentDateTime?: string;         // 发送时间 (ISO 格式，可选)
  bodyPreview: string;           // 邮件正文预览
  hasAttachments: boolean;       // 是否有附件
  importance: string;            // 重要性 ('low', 'normal', 'high')
  isRead: boolean;               // 是否已读
  conversationId: string;        // 会话 ID（用于关联同一主题的邮件）
}
```

## 实际应用场景

### 场景 1: 显示最近的未读邮件

```typescript
const history = await getRecentEmailHistory(7, 100);
const unreadEmails = history.received.filter(email => !email.isRead);

console.log(`您有 ${unreadEmails.length} 封未读邮件：`);
unreadEmails.forEach(email => {
  console.log(`- ${email.subject} (来自: ${email.from.name})`);
});
```

### 场景 2: 查找包含附件的邮件

```typescript
const history = await getRecentEmailHistory(30);
const emailsWithAttachments = history.received.filter(email => email.hasAttachments);

console.log(`最近 30 天有 ${emailsWithAttachments.length} 封邮件包含附件`);
```

### 场景 3: 分析邮件往来

```typescript
const history = await getRecentEmailHistory(7);

// 统计发件人
const senderStats = new Map<string, number>();
history.received.forEach(email => {
  const count = senderStats.get(email.from.email) || 0;
  senderStats.set(email.from.email, count + 1);
});

console.log('最近 7 天邮件发件人统计:');
senderStats.forEach((count, email) => {
  console.log(`${email}: ${count} 封邮件`);
});
```

### 场景 4: 搜索特定主题的邮件

```typescript
const history = await getRecentEmailHistory(30);
const keyword = '会议';

const matchedEmails = history.received.filter(email => 
  email.subject.includes(keyword) || email.bodyPreview.includes(keyword)
);

console.log(`找到 ${matchedEmails.length} 封包含"${keyword}"的邮件`);
```

## 权限要求

要使用这些功能，你的 Outlook 插件需要在 manifest 文件中配置以下权限：

```xml
<Permissions>ReadWriteMailbox</Permissions>
```

并且需要在 `WebApplicationInfo` 部分配置 Microsoft Graph API 的权限范围：

```xml
<WebApplicationInfo>
  <Id>YOUR_APP_ID</Id>
  <Resource>api://YOUR_DOMAIN/YOUR_APP_ID</Resource>
  <Scopes>
    <Scope>Mail.Read</Scope>
    <Scope>Mail.ReadWrite</Scope>
  </Scopes>
</WebApplicationInfo>
```

## 注意事项

1. **认证**: 这些函数会自动处理 Microsoft Graph API 的认证，使用 `Office.context.auth.getAccessTokenAsync()` 获取访问令牌。

2. **性能**: 获取大量邮件可能需要一些时间，建议合理设置 `maxResults` 参数。

3. **错误处理**: 所有函数都会抛出错误，建议使用 try-catch 包裹：
   ```typescript
   try {
     const history = await getRecentEmailHistory();
     // 处理数据
   } catch (error) {
     console.error('获取邮件历史失败:', error);
     // 错误处理逻辑
   }
   ```

4. **日期过滤**: `receivedDateTime` 字段是 ISO 格式的字符串，可以使用 `new Date()` 转换为日期对象进行进一步处理。

## 后续扩展建议

如果需要更多功能，可以考虑添加：

- 按发件人筛选邮件
- 按主题关键词搜索
- 获取特定文件夹的邮件
- 标记邮件为已读/未读
- 移动邮件到其他文件夹
- 删除邮件

这些功能都可以通过 Microsoft Graph API 实现，实现方式类似于现有的函数。
