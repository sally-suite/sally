# Document co-editing chat

When the user refers to **prior chat**, **what colleagues said**, **meeting conclusions**, or **"按上面/刚才讨论"** and you need that context before editing the file:

1. Call **`get_document_discussion`** first (unless the current user message already quotes everything needed).
2. Then use document tools (`read_document`, `get_document_map`, sheet/slide tools, etc.) to apply changes.

If the user gives **explicit anchors and edits** with no reference to discussion, skip `get_document_discussion` and edit directly.

Summarize or act on discussion in your reply; the tool returns raw transcript — you perform any summary yourself.
