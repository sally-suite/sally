# 热修脚本：调大会话压缩的最大消息长度（maxMemoryLength 30 → 60）

> 修复：对话在工具调用过程中触发历史压缩时，报 400（缺少 user 消息）。
> 临时热修，升级新版本镜像后需重新执行（或升级到含正式修复的版本）。

## 使用流程

### 1. 找到容器名（多副本时每个都要处理）

```bash
docker ps    # 容器名形如 <项目目录>-app-1、<项目目录>-app-2 ...
```

### 2. 拷贝脚本进容器并执行

```bash
docker cp patch-max-memory-length.js <容器名>:/tmp/
docker exec <容器名> node /tmp/patch-max-memory-length.js
```

默认把阈值从 30 调到 60，patch 全部 5 个 agent bundle（office-chat 的 Word / Excel / PPT
文档 agent + outlook-chat 的 email-read-v2 / email-chat-v2）。成功输出：

```
[patched] server/public/office-chat/<word-bundle>/<word-bundle>.167293eec404208c762d.js
    6 x maxMemoryLength||30 -> maxMemoryLength||60
Done. 5 file(s) patched, maxMemoryLength 30 -> 60.
```

### 3. 设置新的值（可选）

通过环境变量 `NEW_VALUE` 指定，默认 60：

```bash
docker exec -e NEW_VALUE=80 <容器名> node /tmp/patch-max-memory-length.js
```

### 4. 验证

```bash
docker exec <容器名> sh -c \
  "grep -roh 'maxMemoryLength||30' /app/server/public | wc -l"   # 输出 0 即成功
```

浏览器**强制刷新**（Ctrl/Cmd+Shift+R）后生效，无需重启容器。
