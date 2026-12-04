Read Word document content in anchored Markdown format. Supports three modes:
1) Full document (default),
2) Specific range (`start_anchor` / `end_anchor` — **§N or table anchors only**, not `@token`),
3) Smart locate (`around_keyword='text'`).

Paragraph lines look like `[§1|@abc123|Normal] text…` (or `[§1|Normal]` if no stable id). **Use `@token` from read for paragraph writes** — see ANCHOR PROTOCOL in system instructions.
