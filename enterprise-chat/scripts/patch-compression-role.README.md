# 热修脚本：压缩摘要消息的 role 从 assistant 改为 user

> 修复：会话历史压缩后，摘要消息以 `assistant` 角色插入 messages，
> 部分服务端校验 "No user query found in messages" / "first message must be user" 报 400。
> 与 `patch-max-memory-length.js` 配套使用，均为临时热修，升级新版本镜像后需重新评估。

## 源码与构建产物的映射关系

源码 `packages/chat-list/types/plugin.tsx` 第 929 行（`summaryHistory` 内）：

```ts
const summaryMessages: IMessageBody[] = [
    { role: 'assistant', content: summaryContent },   // ← 这一行
    ...lastMessages,
];
```

构建后被压缩为（变量名/helper 因 bundle 而异，sally-chat 是 `.A`，office/outlook 是 `.Z`）：

```js
w=[{role:"assistant",content:A}].concat((0,o.A)(y))   // sally-chat
w=[{role:"assistant",content:x}].concat((0,o.Z)(y))   // office/outlook agents
```

⚠️ 每个 bundle 里还有另一处 `[{role:"assistant",...}]`（长回复分块续写逻辑）**不能改**：

```js
m=[].concat((0,a.Z)(m),[{role:"assistant",content:g.content||""},{role:"user",content:l}])
```

脚本正则 `\[{role:"assistant",content:(\w+)}\]\.concat\(\(0,(\w+)\.(\w+)\)\((\w+)\)\)`
只会命中摘要处（content 是单个标识符 + webpack 展开辅助调用），分块处（`content:g.content||""`）
不会匹配；并额外校验匹配点前后有 `[History]\n` 提示词或 `"user"!==` 角色检查才替换。

## 使用流程

### 1. 找到容器名（多副本时每个都要处理）

```bash
docker ps    # 容器名形如 <项目目录>-app-1、<项目目录>-app-2 ...
```

### 2. 拷贝脚本进容器并执行

```bash
docker cp patch-compression-role.js <容器名>:/tmp/
docker exec <容器名> node /tmp/patch-compression-role.js
```

默认 patch 6 个 bundle（office-chat 的 Word / Excel / PPT 文档 agent、
outlook-chat 的 email-chat-v2 / email-read-v2、sally-chat）。成功输出：

```
[patched] server/public/office-chat/<word-bundle>/<word-bundle>.52d53978f274f9eb05d5.js
    1 x role:"assistant" -> role:"user" (compression summary)
Done. 6 file(s) patched, 6 occurrence(s): summary role assistant -> user.
```

### 3. 其他目录（可选）

`ai-format`、`email-vsto(-v2)` 等 bundle 里也存在相同模式，如需一并处理：

```bash
docker exec -e PATCH_DIRS=/app/server/public/office-chat/ai-format:/app/server/public/outlook-chat/email-vsto-v2:/app/server/public/outlook-chat/email-vsto <容器名> node /tmp/patch-compression-role.js
```

### 4. 验证

```bash
docker exec <容器名> sh -c \
  "grep -roh '\[{role:\"assistant\",content:[A-Za-z_$]*}\].concat' /app/server/public/office-chat /app/server/public/sally-chat | wc -l"   # 输出 0 即成功
```

浏览器**强制刷新**（Ctrl/Cmd+Shift+R）后生效，无需重启容器。
