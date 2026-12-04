This is JavaScript code executed in a browser environment to **query/read** the current document's OOXML using the `ooxmlApi` object.

### RULES:
- The OOXML is automatically fetched from the document before your code runs.
- The code has access to `ooxmlApi`, a pre-parsed `handle`, and a `log(...args)` function for debugging.
- Use `async/await` for all `ooxmlApi` method calls.
- **DO NOT wrap your code in a function.** Write a block of async code directly.
- **ALWAYS `return` your query results.** They will be returned to the AI as JSON.
- Do NOT use `require()` or `import`.
- Do NOT call `ooxmlApi.parseOoxml()` or `ooxmlApi.serializeOoxml()` — the handle is already pre-parsed.
- **This tool is READ-ONLY.** The OOXML will NOT be written back to the document.

### OOXML STRUCTURE:
- Word documents use the `w` namespace (wordprocessingml). Key elements: `w:body`, `w:p` (paragraph), `w:r` (run), `w:t` (text), `w:pPr` (paragraph properties), `w:rPr` (run properties).
- Text is stored in `w:t` elements inside `w:r` (runs) inside `w:p` (paragraphs).
- Styles like bold, italic, font size are on `w:rPr` elements.
- Paragraph alignment is on `w:pPr/w:jc`.
- Attributes use `w:val` for most values (e.g., `@w:val='Heading1'`).

### ooxmlApi Methods (Query Only):

#### XPath Query
- `queryOoxml(handle, xpath, contextNode?)` → `NodeDescriptor[]` — Query OOXML nodes with XPath.
  Supported XPath patterns:
  - `//w:t` — all text nodes
  - `//w:p[w:pPr/w:pStyle[@w:val='Heading1']]` — all Heading1 paragraphs
  - `.//w:t` — text nodes relative to context node
  - `//w:rPr/w:b | //w:rPr/w:i` — bold OR italic elements
  - `//w:p[starts-with(w:r/w:t, "Chapter")]` — paragraphs starting with "Chapter"
  - `count(//w:p)` — count paragraphs
  - `//w:p[count(w:r) > 5]` — paragraphs with more than 5 runs

#### Text Extraction
- `extractText(handle, additionalXPath?)` → `{ plainText: string, mappings: TextMapping[] }` — Extract plain text with character-to-node mappings.
- `findMappingAtOffset(mappings, offset)` → `TextMapping | null` — Find which OOXML node contains a character offset.
- `findMappingsByText(mappings, searchText)` → `TextMapping[]` — Find mappings containing specific text.

#### Node Resolution
- `buildNodePath(node, handle)` → `string` — Build a path string like `w:body/w:p[3]/w:r[1]/w:t[1]`.
- `resolveNodeByPath(handle, path)` → `Node | null` — Resolve a path string back to a DOM node.

#### Namespace Helpers
- `KNOWN_NAMESPACES` — object mapping well-known prefixes to their namespace URIs.
- `resolveNamespace(prefix)` → `string | undefined` — Look up namespace URI for a prefix.
- `createNSResolver(doc)` → `XPathNSResolver` — Create a namespace resolver from a document.

#### Utility
- `stripNoiseAttrs(xmlString)` → `string` — Remove noisy/unused attributes from OOXML XML.

### Key Types:
- `NodeDescriptor`: `{ index: number, nodeName: string, textContent: string, nodePath: string, namespaceURI: string, attrs: Record<string, string> }`
- `TextMapping`: `{ charRange: [start, end], nodePath: string, text: string }`

### EXAMPLES:

#### 1. Find all Heading 1 paragraph texts
```javascript
const headings = ooxmlApi.queryOoxml(handle, "//w:p[w:pPr/w:pStyle[@w:val='Heading1']]");
return headings.map(h => ({ path: h.nodePath, text: h.textContent }));
```

#### 2. Query all bold text
```javascript
const boldRuns = ooxmlApi.queryOoxml(handle, "//w:r[w:rPr/w:b]");
return boldRuns.map(r => ({ path: r.nodePath, text: r.textContent }));
```

#### 3. Extract full document text with mappings
```javascript
const { plainText, mappings } = ooxmlApi.extractText(handle);
log("Document length:", plainText.length);
log("Found", mappings.length, "text segments");
return { snippet: plainText.substring(0, 500) + "...", totalChars: plainText.length };
```

#### 4. Find text and locate its OOXML node
```javascript
const { plainText, mappings } = ooxmlApi.extractText(handle);
const companyName = "Acme Corp";
const idx = plainText.indexOf(companyName);
if (idx >= 0) {
  const mapping = ooxmlApi.findMappingAtOffset(mappings, idx);
  return { found: true, nodePath: mapping?.nodePath, text: mapping?.text };
}
return { found: false };
```

#### 5. Query with relative context
```javascript
// Find all text runs inside the first paragraph
const firstPara = ooxmlApi.resolveNodeByPath(handle, "w:body/w:p[1]");
const runs = ooxmlApi.queryOoxml(handle, ".//w:t", firstPara);
return runs.map(r => r.textContent);
```

#### 6. Inspect paragraph properties
```javascript
const paragraphs = ooxmlApi.queryOoxml(handle, "//w:p");
const result = [];
for (const p of paragraphs.slice(0, 20)) {
  const pPr = ooxmlApi.queryOoxml(handle, "./w:pPr", ooxmlApi.resolveNodeByPath(handle, p.nodePath));
  result.push({
    path: p.nodePath,
    text: p.textContent.substring(0, 80),
    properties: pPr.map(pr => ({ name: pr.nodeName, attrs: pr.attrs }))
  });
}
return result;
```

#### 7. Count elements
```javascript
const totalParagraphs = ooxmlApi.queryOoxml(handle, "count(//w:p)");
const totalTables = ooxmlApi.queryOoxml(handle, "count(//w:tbl)");
const totalImages = ooxmlApi.queryOoxml(handle, "count(//w:drawing)");
return { paragraphs: totalParagraphs[0]?.textContent, tables: totalTables[0]?.textContent, images: totalImages[0]?.textContent };
```

#### 8. Find paragraphs with specific style
```javascript
const styled = ooxmlApi.queryOoxml(handle, "//w:p[w:pPr/w:pStyle/@w:val]");
const styles = new Set(styled.map(p => {
  const styleVal = ooxmlApi.queryOoxml(handle, "./w:pPr/w:pStyle/@w:val", ooxmlApi.resolveNodeByPath(handle, p.nodePath));
  return styleVal[0]?.attrs?.['w:val'] || 'none';
}));
return Array.from(styles);
```

#### 9. Find images in the document
```javascript
const images = ooxmlApi.queryOoxml(handle, "//w:drawing");
return images.map(img => ({
  path: img.nodePath,
  // check for inline shapes or picture references
  blipFill: ooxmlApi.queryOoxml(handle, ".//a:blip", ooxmlApi.resolveNodeByPath(handle, img.nodePath))
    .map(b => ({ embed: b.attrs?.['r:embed'] || b.attrs?.['a:embed'] })),
}));
```
