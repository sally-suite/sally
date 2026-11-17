# MCP marketplace seed (Enterprise Docker)

Populated by `desk-chat/script/sync-connectors-marketplace.mjs` before image build.

On container start, `docker-entrypoint.sh` copies this tree into `${DATA_DIR}/connectors-marketplace` when the catalog index is missing (same pattern as config/skills seed).

Runtime path: **`{DATA_DIR}/connectors-marketplace`** (default `/app/server/data/connectors-marketplace` in Docker).

Desk uses the parallel slot: `desk-chat/server/data/connectors-marketplace/`.