This is JavaScript code executed in a browser environment to query and edit the current document's OOXML using the `ooxmlApi` object.

### RULES:
- The OOXML is automatically fetched from the document before your code runs and written back if you modify it.
- The code has access to `ooxmlApi`, a pre-parsed `handle`, and a `log(...args)` function for debugging.
- Use `async/await` for all `ooxmlApi` method calls.
- **DO NOT wrap your code in a function.** Write a block of async code directly.
- **If you only need to query/read data**: `return` the query results. They will be returned to the AI as JSON.
- **If you modify the document**: do NOT return anything. The modified OOXML will be written back to the document automatically.
- Do NOT use `require()` or `import`.
- Do NOT call `ooxmlApi.parseOoxml()` or `ooxmlApi.serializeOoxml()` — the handle is already parsed, and serialization/writeback is automatic.

### OOXML STRUCTURE:
- Word documents use the `w` namespace (wordprocessingml). Key elements: `w:body`, `w:p` (paragraph), `w:r` (run), `w:t` (text), `w:pPr` (paragraph properties), `w:rPr` (run properties), `w:tbl` (table).
- Text is stored in `w:t` elements inside `w:r` (runs) inside `w:p` (paragraphs).
- Styles like bold, italic, font size are on `w:rPr` elements.
- Paragraph alignment is on `w:pPr/w:jc`.

### DOCUMENT ANCHOR TO OOXML XPATH MAPPING:
When the user refers to document anchors (visible in `read_document` output), map them to xpath positions as follows:
- **Paragraph anchor `§N`** → `//w:p[N]` in xpath (e.g., `§5` = `w:body/w:p[5]`). Both use 1‑based indexing, so the mapping is direct: anchor number equals xpath position.
- **Table anchor `TN`** → `//w:tbl[N]` in xpath (e.g., `T2` = `w:body/w:tbl[2]`). Same rule: anchor number equals xpath position.
- This means `§1` is the first `<w:p>` in `<w:body>`, `T1` is the first `<w:tbl>`, etc.

### ooxmlApi Methods:

#### Parsing & Serialization (handled automatically, do not call directly)
- `parseOoxml(xmlString)` → `OoxmlHandle` — Already called. The handle is passed to your code.
- `serializeOoxml(handle)` → `string` — Called automatically after your code runs if no value is returned.

#### Query
- `queryOoxml(handle, xpath, contextNode?)` → `NodeDescriptor[]` — Query OOXML nodes with XPath.
  Supported XPath patterns:
  - `//w:t` — all text nodes
  - `//w:p[w:pPr/w:pStyle[@w:val='Heading1']]` — all Heading1 paragraphs
  - `.//w:t` — text nodes relative to context node
  - `//w:rPr/w:b | //w:rPr/w:i` — bold OR italic elements

#### Text Extraction
- `extractText(handle, additionalXPath?)` → `{ plainText: string, mappings: TextMapping[] }` — Extract plain text with character-to-node mappings.
- `findMappingAtOffset(mappings, offset)` → `TextMapping | null` — Find which OOXML node contains a character offset.
- `findMappingsByText(mappings, searchText)` → `TextMapping[]` — Find mappings containing specific text.

#### Mutation
- `replaceText(handle, nodePath, newText)` — Replace text content of a node.
- `setAttribute(handle, nodePath, attrName, value)` — Set an attribute on a node.
- `insertFragment(handle, targetNodePath, position, ooxmlFragment)` — Insert OOXML fragment before/after/append-child/prepend-child.
- `deleteNode(handle, nodePath)` — Remove a node.
- `cloneNode(handle, sourceNodePath, targetNodePath, position)` — Clone a node to another position.

#### Utilities
- `buildNodePath(node, handle)` → `string` — Build a path string like `w:body/w:p[3]/w:r[1]/w:t[1]`.
- `resolveNodeByPath(handle, path)` → `Node | null` — Resolve a path string back to a DOM node.

### Key Types:
- `NodeDescriptor`: `{ index: number, nodeName: string, textContent: string, nodePath: string, namespaceURI: string }`
- `TextMapping`: `{ charRange: [start, end], nodePath: string, text: string }`
- `InsertPosition`: `"before" | "after" | "append-child" | "prepend-child"`

### EXAMPLES:

#### 1. Find all text in Heading 1 paragraphs
```javascript
const headings = ooxmlApi.queryOoxml(handle, "//w:p[w:pPr/w:pStyle[@w:val='Heading1']]");
for (const h of headings) {
  log(`Heading 1 at ${h.nodePath}: ${h.textContent}`);
}
return headings.map(h => ({ path: h.nodePath, text: h.textContent }));
```

#### 2. Replace text in a specific node
```javascript
ooxmlApi.replaceText(handle, "w:body/w:p[3]/w:r[1]/w:t[1]", "New text content");
// No return → modified OOXML will be returned automatically
```

#### 3. Find and replace using plain text view
```javascript
const { plainText, mappings } = ooxmlApi.extractText(handle);
log("Document text:", plainText);

// Find "old text" and replace with "new text"
const matches = ooxmlApi.findMappingsByText(mappings, "old text");
for (const m of matches) {
  const newText = m.text.replace("old text", "new text");
  ooxmlApi.replaceText(handle, m.nodePath, newText);
}
```

#### 4. Delete a paragraph
```javascript
ooxmlApi.deleteNode(handle, "w:body/w:p[5]");
```

#### 5. Insert a new paragraph after an existing one
```javascript
const newParagraph = `
  <w:p>
    <w:r>
      <w:t>Inserted paragraph text</w:t>
    </w:r>
  </w:p>
`;
ooxmlApi.insertFragment(handle, "w:body/w:p[3]", "after", newParagraph);
```

#### 6. Query with relative context
```javascript
// Find all text runs inside a specific paragraph
const runs = ooxmlApi.queryOoxml(handle, ".//w:t", 
  ooxmlApi.resolveNodeByPath(handle, "w:body/w:p[1]"));
return runs.map(r => r.textContent);
```

#### 7. Change an attribute value
```javascript
// Change paragraph style
ooxmlApi.setAttribute(handle, "w:body/w:p[2]/w:pPr/w:pStyle", "w:val", "Heading2");
```

#### 8. Target by document anchor
```javascript
// User says: "modify paragraph §5" → use w:p[5]
const para = ooxmlApi.queryOoxml(handle, "//w:p[5]");
log(`§5 text:`, para[0].textContent);

// User says: "read table T2" → use w:tbl[2]
const table = ooxmlApi.queryOoxml(handle, "//w:tbl[2]");
log(`T2 rows:`, ooxmlApi.queryOoxml(handle, ".//w:tr", 
  ooxmlApi.resolveNodeByPath(handle, table[0].nodePath)).length);

// User says: "delete paragraph §3" → use w:p[3]
ooxmlApi.deleteNode(handle, "w:body/w:p[3]");
```
