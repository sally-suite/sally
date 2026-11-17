# MCP Connector Marketplace (bundled slot)

This directory is the **canonical install location** for the Workbuddy-style connector catalog when shipping Sally Desk or Enterprise server images.

## Layout (after sync / copy)

```
data/connectors-marketplace/
  .codebuddy-connector/connectors.json
  connectors/<id>/mcp.json
  connectors/<id>/token-schema.json   (optional)
  connectors/<id>/cli.json            (optional)
  icons/<id>.png | .svg
```

## Do not commit the full catalog

The tree is large (~600+ connectors). It is **gitignored** by default. Only this README is tracked.

## Populate before release build

From repo root:

```bash
# Source: local Workbuddy install (default) or explicit path
CONNECTORS_MARKETPLACE_SOURCE=~/.workbuddy/connectors-marketplace \
  node desk-chat/script/sync-connectors-marketplace.mjs

# Then build desk as usual (bundle + electron-builder)
cd desk-chat && npm run dist:mac
```

## Runtime resolution order

1. `CONNECTORS_MARKETPLACE_PATH` (absolute override)
2. `{server}/data/connectors-marketplace` (this directory)
3. `~/.workbuddy/connectors-marketplace` (developer machine)

## Enterprise (Docker / self-hosted)

| 阶段 | 路径 |
|------|------|
| 构建前 sync 槽位 | `enterprise-chat/server/seed/connectors-marketplace/` |
| 容器运行时 | `{DATA_DIR}/connectors-marketplace`（entrypoint 从 seed 拷入） |

与 Desk 共用同一脚本：`CONNECTORS_SYNC_TARGETS=desk,enterprise`（默认两者都 sync）。