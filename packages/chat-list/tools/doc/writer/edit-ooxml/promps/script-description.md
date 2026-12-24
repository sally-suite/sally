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
- Word documents use the `w` namespace (wordprocessingml). Key elements: `w:body`, `w:p` (paragraph), `w:r` (run), `w:t` (text), `w:pPr` (paragraph properties), `w:rPr` (run properties).
- Text is stored in `w:t` elements inside `w:r` (runs) inside `w:p` (paragraphs).
- Styles like bold, italic, font size are on `w:rPr` elements.
- Paragraph alignment is on `w:pPr/w:jc`.

### MATH OOXML (m: namespace):

Word supports mathematical formulas via the `m:` namespace (Office Math Markup Language). Key elements:

| Element       | Purpose                        | Required Children                          |
|---------------|--------------------------------|--------------------------------------------|
| `m:oMath`     | Inline math container          | `m:r`, `m:f`, `m:rad`, `m:nary`, etc.     |
| `m:oMathPara` | Display math (centered block)  | `m:oMath`                                  |
| `m:r`         | Math run                       | `m:rPr` (optional), `m:t`                 |
| `m:t`         | Math text content              | (text)                                     |
| `m:f`         | Fraction                       | `m:fPr`, `m:num`, `m:den`                 |
| `m:sSub`      | Subscript                      | `m:sSubPr`, `m:e` (base), `m:sub`         |
| `m:sSup`      | Superscript                    | `m:sSupPr`, `m:e` (base), `m:sup`         |
| `m:sSubSup`   | Sub+superscript                | `m:sSubSupPr`, `m:e`, `m:sub`, `m:sup`    |
| `m:rad`       | Radical / square root          | `m:radPr`, `m:deg` (**required**), `m:e`  |
| `m:nary`      | Sum / integral operator        | `m:naryPr`, `m:sub`, `m:sup`, `m:e`       |
| `m:e`         | Base expression                | Child math elements                        |
| `m:acc`       | Accent (dot, hat, bar)         | `m:accPr`, `m:e`                           |

**Display vs inline:**
- Inline formula: `<m:oMath>` directly inside `<w:p>`
- Display (block) formula: `<m:oMathPara><m:oMath>...</m:oMath></m:oMathPara>` inside `<w:p>`
- For display formulas add `<w:jc w:val="center"/>` in `<w:pPr>` for centering

**Formula rules:**
- Attributes on `m:` elements must use the `m:` namespace — never `w:`
  - ✅ `<m:chr m:val="∑"/>` `<m:degHide m:val="1"/>`
  - ❌ `<m:chr w:val="∑"/>` `<m:degHide w:val="1"/>`
- **m:rad — radical:** `m:deg` is **always required**, even when hidden or empty. Use `<m:degHide m:val="1"/>` in `m:radPr` to hide the degree, but still include `<m:deg/>`
- **m:nary — summation/integral:** `m:sub` and `m:sup` hold their content **directly** — do NOT wrap in `m:e`. The main operand goes inside `m:e`
- **m:f — fraction:** `m:fPr` is required. Use `m:ctrlPr` inside it for font control:
  ```xml
  <m:f>
    <m:fPr><m:ctrlPr><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr></m:ctrlPr></m:fPr>
    <m:num>...</m:num>
    <m:den>...</m:den>
  </m:f>
  ```
- **m:r — math run:** Use `<m:nor/>` inside `m:rPr` for upright (non-italic) text such as function names ("sin", "cos", "log")
- **Font:** Formula runs use Cambria Math: `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>`
- Never omit required children: `m:deg`, `m:e`, `m:fPr`
- Never wrap `m:sub` / `m:sup` content in an extra `m:e`
- Never invent elements or attributes absent from the OOXML schema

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

#### 8. Insert an inline formula (fraction)
```javascript
const formula = `
  <w:p>
    <w:r>
      <w:t>The heat equation: </w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>
      </w:rPr>
      <m:oMath>
        <m:f>
          <m:fPr>
            <m:ctrlPr>
              <w:rPr>
                <w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>
              </w:rPr>
            </m:ctrlPr>
          </m:fPr>
          <m:num><m:r><m:t>∂u</m:t></m:r></m:num>
          <m:den><m:r><m:t>∂t</m:t></m:r></m:den>
        </m:f>
        <m:r><m:t> = α∇²u</m:t></m:r>
      </m:oMath>
    </w:r>
  </w:p>
`;
ooxmlApi.insertFragment(handle, "w:body/w:p[3]", "after", formula);
```

#### 9. Insert a display (block) formula with summation
```javascript
const displayFormula = `
  <w:p>
    <w:pPr>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>
      </w:rPr>
      <m:oMathPara>
        <m:oMath>
          <m:nary>
            <m:naryPr>
              <m:chr m:val="∑"/>
              <m:limLoc m:val="undOvr"/>
            </m:naryPr>
            <m:sub><m:r><m:t>i=1</m:t></m:r></m:sub>
            <m:sup><m:r><m:t>n</m:t></m:r></m:sup>
            <m:e>
              <m:r><m:t>x</m:t></m:r>
              <m:sSub>
                <m:e><m:r><m:t>i</m:t></m:r></m:e>
                <m:sub><m:r><m:t>i</m:t></m:r></m:sub>
              </m:sSub>
            </m:e>
          </m:nary>
        </m:oMath>
      </m:oMathPara>
    </w:r>
  </w:p>
`;
ooxmlApi.insertFragment(handle, "w:body/w:p[5]", "after", displayFormula);
```

#### 10. Insert a formula with subscript and superscript
```javascript
const superSubFormula = `
  <w:p>
    <w:r>
      <w:t>The general term is </w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>
      </w:rPr>
      <m:oMath>
        <m:sSubSup>
          <m:e><m:r><m:t>a</m:t></m:r></m:e>
          <m:sub><m:r><m:t>n</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>2</m:t></m:r></m:sup>
        </m:sSubSup>
      </m:oMath>
    </w:r>
  </w:p>
`;
ooxmlApi.insertFragment(handle, "w:body/w:p[7]", "after", superSubFormula);
```

#### 11. Insert a square root formula
```javascript
const sqrtFormula = `
  <w:p>
    <w:r>
      <w:t>The quadratic formula: </w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>
      </w:rPr>
      <m:oMath>
        <m:r><m:t>x = </m:t></m:r>
        <m:f>
          <m:fPr>
            <m:ctrlPr>
              <w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>
            </m:ctrlPr>
          </m:fPr>
          <m:num>
            <m:r><m:t>-b ± </m:t></m:r>
            <m:rad>
              <m:radPr><m:degHide m:val="1"/></m:radPr>
              <m:deg/>
              <m:e>
                <m:r><m:t>b</m:t></m:r>
                <m:sSup>
                  <m:e><m:r><m:t>2</m:t></m:r></m:e>
                  <m:sup><m:r><m:t>2</m:t></m:r></m:sup>
                </m:sSup>
                <m:r><m:t> - 4ac</m:t></m:r>
              </m:e>
            </m:rad>
          </m:num>
          <m:den><m:r><m:t>2a</m:t></m:r></m:den>
        </m:f>
      </m:oMath>
    </w:r>
  </w:p>
`;
ooxmlApi.insertFragment(handle, "w:body/w:p[4]", "after", sqrtFormula);
```
