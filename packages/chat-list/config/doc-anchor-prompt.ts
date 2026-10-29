/** Tool JSON Schema: paragraph/table anchor — semantics in system instructions ANCHOR PROTOCOL */
export const DOC_TOOL_ANCHOR_DESC =
    'Anchor string exactly as returned by read_document or get_document_map. Semantics (§N vs @token vs Tn) are defined in system instructions ANCHOR PROTOCOL; do not invent anchors.';

/** read_document start_anchor / end_anchor — §N / table anchors only (not @token; see ANCHOR PROTOCOL) */
export const DOC_TOOL_READ_RANGE_ANCHOR_DESC =
    'Optional range boundary: use §N or table anchors (Tn, Tn-Rx) from the latest read output. Do not use @token here — @token is for write tools only. Re-read after edits before picking §N bounds.';

/** Appended after read_document output */
export const DOC_READ_TOOL_HINT =
    '\n\n---\n\n(Hint: For paragraph writes, use the `@token` from read output. See ANCHOR PROTOCOL in your system instructions.\n\n';

/** Write tools only: first content in an empty document (not used for read_document ranges) */
export const DOC_TOOL_EMPTY_DOC_ANCHOR_DESC =
    'If the document is empty or read_document returned no content, use anchor "§0" to insert at the beginning.';
