# 一键热修脚本：patch-hotfix.js

> 客户环境临时热修，**无需更新版本**，直接修改容器内已部署的构建产物。
> 一个脚本同时完成两个修复（均为幂等，可安全重复执行）：
>
> **Fix 1** 调大会话压缩的最大消息长度（`maxMemoryLength` 30 → 60，可用 `NEW_VALUE` 自定义）
> 修复：对话在工具调用过程中触发历史压缩时，报 400（缺少 user 消息）。
>
> **Fix 2** 把压缩摘要消息的 role 从 `assistant` 改成 `user`
> 修复：部分服务端校验 "No user query found in messages" / "first message must be user"。
>
> 升级新版本镜像后需重新执行（或升级到含正式修复的版本）。

## 覆盖范围（默认 5 个目录）

office-chat 的 Word / Excel / PPT 文档 bundle + outlook-chat 的 email-chat-v2 / email-read-v2

## 使用流程

### 1. 找到容器名（多副本时每个都要处理）

```bash
docker ps    # 容器名形如 <项目目录>-app-1、<项目目录>-app-2 ...
```

### 2. 拷贝脚本进容器并执行

```bash
docker cp patch-hotfix.js <容器名>:/tmp/
docker exec <容器名> node /tmp/patch-hotfix.js
```

成功输出（每文件两行 = 两个修复都命中；已打过的修复显示 0 属正常，脚本幂等）：

```
[patched] server/public/office-chat/<word-bundle>/<word-bundle>.52d53978f274f9eb05d5.js
    6 x maxMemoryLength||30 -> 60
    2 x maxMemoryLength:30} -> 60}
    1 x role:"assistant" -> role:"user" (compression summary)
Done. 6 file(s) patched.
  Fix 1: maxMemoryLength 30 -> 60: 48 occurrence(s).
  Fix 2: summary role assistant -> user: 6 occurrence(s).
```

### 3. 可选参数

自定义阈值（默认 60）：

```bash
docker exec -e NEW_VALUE=80 <容器名> node /tmp/patch-hotfix.js
```

指定其他目录（如 ai-format / email-vsto，冒号分隔）：

```bash
docker exec -e PATCH_DIRS=/app/server/public/office-chat/ai-format:/app/server/public/outlook-chat/email-vsto-v2 <容器名> node /tmp/patch-hotfix.js
```

### 4. 验证

```bash
docker exec <容器名> sh -c \
  "grep -roh 'maxMemoryLength||30' /app/server/public | wc -l"      # 输出 0 即 Fix 1 成功
docker exec <容器名> sh -c \
  "grep -roh '\[{role:\"assistant\",content:[A-Za-z_$]*}\].concat' /app/server/public/office-chat | wc -l"   # 输出 0 即 Fix 2 成功
```

浏览器**强制刷新**（Ctrl/Cmd+Shift+R）后生效，无需重启容器。

---

## 附：源码与构建产物的映射关系（脚本替换依据）

### Fix 1

源码 `options.maxMemoryLength || 30` / `{ maxMemoryLength: 30 }` →
minified `maxMemoryLength||30` / `maxMemoryLength:30}`。

### Fix 2

源码 `packages/chat-list/types/plugin.tsx` 第 929 行（`summaryHistory` 内）：

```ts
const summaryMessages: IMessageBody[] = [
    { role: 'assistant', content: summaryContent },   // ← 这一行
    ...lastMessages,
];
```

构建后被压缩为（变量名/helper 因 bundle 而异）：

```js
w=[{role:"assistant",content:x}].concat((0,o.Z)(y))   // office/outlook agents
```

⚠️ 每个 bundle 里还有另一处 `[{role:"assistant",...}]`（长回复分块续写逻辑）**不能改**：

```js
m=[].concat((0,a.Z)(m),[{role:"assistant",content:g.content||""},{role:"user",content:l}])
```

脚本正则 `\[{role:"assistant",content:(\w+)}\]\.concat\(\(0,(\w+)\.(\w+)\)\((\w+)\)\)`
只命中摘要处（content 是单个标识符 + webpack 展开辅助调用），分块处
（`content:g.content||""`）不会匹配；并额外校验匹配点前后有 `[History]\n`
提示词或 `"user"!==` 角色检查，不满足则跳过该文件并告警，绝不盲改。
