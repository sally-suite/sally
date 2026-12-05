---
name: business-report-cover-design
description: >
  Generate professional business report cover pages in Word using the Office JavaScript API.
  Use this skill when the user asks to create a business report cover, strategic analysis report cover,
  consulting report cover, industry research report cover, financial report cover, annual report cover,
  or any corporate/professional report cover in Word.
  Even if the user simply says "make me a report cover" or "generate business cover code", this skill should be triggered.
  This skill outputs complete JS code that runs directly in Script Lab or a Word add-in — no task pane UI required.
---

# Business Report Cover Design Skill

## Table of Contents

- [Required Reading: API Limitations & Correct Patterns](#api-limitations--correct-patterns)
- [Helper Functions (Business Report Cover)](#helper-functions-business-report-cover)
- [Page Setup Templates](#page-setup-templates)
- [Cover Type Selection Guide](#cover-type-selection-guide)
- [Color Schemes](#color-schemes)
- [Typography Guidelines](#typography-guidelines)
- [Reference Code](#reference-code)

---

## API Limitations & Correct Patterns

> ⚠️ **This is the most important section of this skill. You must follow these rules before generating any code.**

### 1. Paragraph Properties: Use `p.set({})` Only — Never Access `paragraphFormat` Sub-Properties

```js
// ❌ Wrong — paragraphFormat is a read-only proxy
p.paragraphFormat.spaceBefore = 12;

// ✅ Correct
p.set({
  alignment:   Word.Alignment.centered,
  spaceBefore: 12,
  spaceAfter:  12,
});
```

### 2. Font Properties: Use `range.font.set({})`

```js
// ❌ Wrong
range.font.name = "Calibri";

// ✅ Correct
range.font.set({ name: "Calibri", size: 14, bold: true, color: "0D1F3C" });
```

### 3. Page Margins: Via `sections.items[0].set({ pageSetup: {...} })`

```js
const sections = context.document.sections;
sections.load("items");
await context.sync();
sections.items[0].set({
  pageSetup: { topMargin: 48, bottomMargin: 48, leftMargin: 72, rightMargin: 72 }
});
await context.sync();
```

### 4. Paragraph Background Color / Exact Line Height / Borders: OOXML Injection

The Word JS API does not support paragraph background colors or borders via JS objects.
Use `anchorPara.insertOoxml(ooxmlString, Word.InsertLocation.beforeSelf)` to inject OOXML.
Use `insertOoxmlPara` for colored blocks or thin accent bars when needed.
Avoid textual divider glyphs such as `━━━━━━━━━━━━━━━━` unless the design explicitly requires them.

### 5. Default Parameters: Use Guard Pattern, Not ES6 Defaults

```js
// ❌ Risky in some Script Lab environments
function addPara(text, opts = {}) { ... }

// ✅ Safe
function addPara(text, opts) {
  if (!opts) opts = {};
  ...
}
```

### 6. Template Literals and Destructuring: Use Compatible Syntax

```js
// ❌ Risky
for (const [k, v] of metaItems) { ... }
setFont(p, `${k}：${v}`, ...);

// ✅ Safe
for (var i = 0; i < metaItems.length; i++) {
  var k = metaItems[i][0];
  var v = metaItems[i][1];
  ...
}
```

### 7. Entry Point: `function main()` — Script Lab Calls It Automatically

Script Lab automatically calls `main()` once. **Do NOT call `main()` manually** — doing so runs the script twice, producing a duplicate cover.

```js
// ❌ Wrong — causes duplicate cover
function main() { return Word.run(...); }
main().catch(console.error);  // ← DELETE THIS

// ✅ Correct — define only, Script Lab handles the call
function main() {
  return Word.run(async function (context) { ... });
}
```

### 8. No `\n` in Text or Repeated Divider Characters — Use Separate Paragraphs and Spacing

```js
// ❌ Wrong
setFont(p, "第一行\n第二行", { ... });

// ✅ Correct
const p1 = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 6 });
setFont(p1, "第一行", { ... });
const p2 = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 20 });
setFont(p2, "第二行", { ... });

// ❌ Wrong
setFont(p, "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━", { ... });

// ✅ Better
addPara("", { spaceAfter: 12 });
```

### 9. ⚠️ Inserting Cover at Document Beginning: Anchor + `beforeSelf`

Never loop with `InsertLocation.start` — it reverses insertion order.

```js
// Step 1: Push existing content to page 2
body.insertBreak(Word.BreakType.page, Word.InsertLocation.start);
await context.sync();

// Step 2: Get anchor reference
const paragraphs = body.paragraphs;
paragraphs.load("items");
await context.sync();
const anchorPara = paragraphs.items[0]; // ← the page-break paragraph

// Step 3: All helpers use anchorPara + beforeSelf
// Step 4: No extra page break needed — the anchor IS the separator
```

---

## Helper Functions (Business Report Cover)

All helpers use `anchorPara` (in scope from the anchor setup) with `beforeSelf`.

### addPara

```js
function addPara(text, opts) {
  if (!opts) opts = {};
  const p = anchorPara.insertParagraph(text, Word.InsertLocation.beforeSelf);
  const props = {};
  if (opts.alignment   !== undefined) props.alignment   = opts.alignment;
  if (opts.spaceBefore !== undefined) props.spaceBefore = opts.spaceBefore;
  if (opts.spaceAfter  !== undefined) props.spaceAfter  = opts.spaceAfter;
  if (opts.lineSpacing !== undefined) {
    props.lineSpacingRule = Word.LineSpacingRule.multiple;
    props.lineSpacing     = opts.lineSpacing;
  }
  if (Object.keys(props).length) p.set(props);
  return p;
}
```

### setFont

```js
function setFont(p, text, f) {
  if (!f) f = {};
  const r = p.insertText(text, Word.InsertLocation.replace);
  const fp = {};
  if (f.name)             fp.name   = f.name;
  if (f.size)             fp.size   = f.size;
  if (f.bold  !== undefined) fp.bold  = f.bold;
  if (f.color)            fp.color  = f.color;
  if (f.italic !== undefined) fp.italic = f.italic;
  if (Object.keys(fp).length) r.font.set(fp);
  return r;
}
```

### insertOoxmlPara — Paragraph with Background Color / Exact Line Height

```js
function insertOoxmlPara(text, opts) {
  if (!opts) opts = {};
  var bgColor         = opts.bgColor         || null;
  var fontName        = opts.fontName        || "微软雅黑";
  var fontSize        = opts.fontSize        || 11;
  var fontColor       = opts.fontColor       || "000000";
  var bold            = opts.bold            || false;
  var italic          = opts.italic          || false;
  var alignment       = opts.alignment       || "left";
  var beforeTwips     = opts.beforeTwips     || 0;
  var afterTwips      = opts.afterTwips      || 0;
  var lineHeightTwips = opts.lineHeightTwips || null;
  var leftIndentTwips = opts.leftIndentTwips || 0;

  var jcVal      = alignment === "center" ? "center" : alignment === "right" ? "right" : "left";
  var shadingXml = bgColor ? '<w:shd w:val="clear" w:color="auto" w:fill="' + bgColor + '"/>' : "";
  var spacingAttr = lineHeightTwips
    ? 'w:before="' + beforeTwips + '" w:after="' + afterTwips + '" w:line="' + lineHeightTwips + '" w:lineRule="exact"'
    : 'w:before="' + beforeTwips + '" w:after="' + afterTwips + '"';
  var indXml    = leftIndentTwips ? '<w:ind w:left="' + leftIndentTwips + '"/>' : "";
  var boldXml   = bold   ? "<w:b/>"  : "";
  var italicXml = italic ? "<w:i/>"  : "";
  var szVal     = fontSize * 2;
  var escaped   = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  var ooxml = '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">'
    + '<pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">'
    + '<pkg:xmlData><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '</Relationships></pkg:xmlData></pkg:part>'
    + '<pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">'
    + '<pkg:xmlData><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p>'
    + '<w:pPr>'
    + '<w:jc w:val="' + jcVal + '"/>'
    + '<w:spacing ' + spacingAttr + '/>'
    + indXml
    + shadingXml
    + '</w:pPr>'
    + '<w:r><w:rPr>'
    + boldXml + italicXml
    + '<w:color w:val="' + fontColor + '"/>'
    + '<w:sz w:val="' + szVal + '"/><w:szCs w:val="' + szVal + '"/>'
    + '<w:rFonts w:ascii="' + fontName + '" w:hAnsi="' + fontName + '" w:eastAsia="' + fontName + '"/>'
    + '</w:rPr><w:t xml:space="preserve">' + escaped + '</w:t></w:r>'
    + '</w:p></w:body></w:document></pkg:xmlData></pkg:part></pkg:package>';

  anchorPara.insertOoxml(ooxml, Word.InsertLocation.beforeSelf);
}
```

---

## Page Setup Templates

Unit: pt (1 pt = 1/72 inch; 1 cm ≈ 28.35 pt)

| Scenario | topMargin | bottomMargin | leftMargin | rightMargin |
|----------|-----------|--------------|------------|-------------|
| Business report (narrow margins) | 48 | 48 | 72 | 72 |
| Minimal design (full-bleed) | 0 | 0 | 0 | 0 |

---

## Cover Type Selection Guide

| Type | Style Characteristics | Primary Color | Accent Bars | Highlight Blocks |
|------|-----------------------|---------------|-------------|-----------------|
| **Strategic / Consulting** | One top brand band, restrained gold accents | Deep Navy `0D1F3C` + Gold `C9A84C` | Optional | ✓ |
| **Industry Research** | Minimal, orange accent highlights, mostly whitespace | Dark Blue `1B3A6B` + Orange `E07B3C` | None by default | ✓ |
| **Financial / Annual** | Dignified, dark tones, minimalist | Dark Green `1A3C34` + Gold `BFA060` | None | ✗ |

**Layout Rhythm (top → bottom):**
```
Optional top brand band (Strategic/Consulting only)
Whitespace (48pt)
Report Type Label (EN uppercase + ZH)
Main Title (32pt for single-page research covers; 36pt only for spacious layouts)
English Subtitle (11-12pt italic)
Core Highlights 2-3 items max (colored background blocks, if needed)
Whitespace
Meta Info (publisher, date, confidentiality)
No footer accent bar by default
```

---

## Color Schemes

### Business Navy & Gold (Strategic / Consulting)
```
Primary:    #0D1F3C  Deep Navy
Accent:     #C9A84C  Muted Gold
Light Gold: #E8D48B  (text on dark bg)
Block:      #EEF2F8  Light Blue-Gray (highlight bg)
Text:       #595959  Deep Gray
```

### Modern Orange & Blue (Industry Research)
```
Primary:  #1B3A6B  Dark Blue
Accent:   #E07B3C  Orange
Block:    #FFF4ED  Light Orange (highlight bg)
Text:     #2D2D2D  Near-Black
```

### Financial Green & Gold (Annual Reports)
```
Primary:  #1A3C34  Dark Green
Accent:   #BFA060  Matte Gold
Text:     #2D2D2D  Near-Black
```

---

## Typography Guidelines

| Usage | Font | Size (pt) |
|-------|------|-----------|
| Company / Brand Name | Calibri Bold | 18 |
| Report Main Title | 微软雅黑 | 32-36 |
| Report Type Label (EN) | Calibri Bold | 11 |
| Report Type Label (ZH) | 微软雅黑 | 12 |
| English Subtitle | Calibri Italic | 11-12 |
| Highlight Items | 微软雅黑 | 11 |
| Meta Info | 微软雅黑 | 10 |

---

## Reference Code

### Strategic / Consulting Report Cover — Verified Working Example

```javascript
function main() {
  return Word.run(async function (context) {
    var body = context.document.body;

    // ── Page Margins ──────────────────────────────────────────────────────
    var sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({
      pageSetup: { topMargin: 48, bottomMargin: 48, leftMargin: 72, rightMargin: 72 }
    });
    await context.sync();

    // ── Anchor: push existing content to page 2 ───────────────────────────
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.start);
    await context.sync();

    var paragraphs = body.paragraphs;
    paragraphs.load("items");
    await context.sync();
    var anchorPara = paragraphs.items[0]; // page-break anchor

    // ── Helper: addPara ───────────────────────────────────────────────────
    function addPara(text, opts) {
      if (!opts) opts = {};
      var p = anchorPara.insertParagraph(text, Word.InsertLocation.beforeSelf);
      var props = {};
      if (opts.alignment   !== undefined) props.alignment   = opts.alignment;
      if (opts.spaceBefore !== undefined) props.spaceBefore = opts.spaceBefore;
      if (opts.spaceAfter  !== undefined) props.spaceAfter  = opts.spaceAfter;
      if (opts.lineSpacing !== undefined) {
        props.lineSpacingRule = Word.LineSpacingRule.multiple;
        props.lineSpacing     = opts.lineSpacing;
      }
      if (Object.keys(props).length) p.set(props);
      return p;
    }

    // ── Helper: setFont ───────────────────────────────────────────────────
    function setFont(p, text, f) {
      if (!f) f = {};
      var r = p.insertText(text, Word.InsertLocation.replace);
      var fp = {};
      if (f.name)             fp.name   = f.name;
      if (f.size)             fp.size   = f.size;
      if (f.bold  !== undefined) fp.bold  = f.bold;
      if (f.color)            fp.color  = f.color;
      if (f.italic !== undefined) fp.italic = f.italic;
      if (Object.keys(fp).length) r.font.set(fp);
      return r;
    }

    // ── Helper: insertOoxmlPara ───────────────────────────────────────────
    function insertOoxmlPara(text, opts) {
      if (!opts) opts = {};
      var bgColor         = opts.bgColor         || null;
      var fontName        = opts.fontName        || "微软雅黑";
      var fontSize        = opts.fontSize        || 11;
      var fontColor       = opts.fontColor       || "000000";
      var bold            = opts.bold            || false;
      var italic          = opts.italic          || false;
      var alignment       = opts.alignment       || "left";
      var beforeTwips     = opts.beforeTwips     || 0;
      var afterTwips      = opts.afterTwips      || 0;
      var lineHeightTwips = opts.lineHeightTwips || null;
      var leftIndentTwips = opts.leftIndentTwips || 0;

      var jcVal      = alignment === "center" ? "center" : alignment === "right" ? "right" : "left";
      var shadingXml = bgColor ? '<w:shd w:val="clear" w:color="auto" w:fill="' + bgColor + '"/>' : "";
      var spacingAttr = lineHeightTwips
        ? 'w:before="' + beforeTwips + '" w:after="' + afterTwips + '" w:line="' + lineHeightTwips + '" w:lineRule="exact"'
        : 'w:before="' + beforeTwips + '" w:after="' + afterTwips + '"';
      var indXml    = leftIndentTwips ? '<w:ind w:left="' + leftIndentTwips + '"/>' : "";
      var boldXml   = bold   ? "<w:b/>"  : "";
      var italicXml = italic ? "<w:i/>"  : "";
      var szVal     = fontSize * 2;
      var escaped   = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      var ooxml = '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">'
        + '<pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">'
        + '<pkg:xmlData><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        + '</Relationships></pkg:xmlData></pkg:part>'
        + '<pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">'
        + '<pkg:xmlData><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p>'
        + '<w:pPr>'
        + '<w:jc w:val="' + jcVal + '"/>'
        + '<w:spacing ' + spacingAttr + '/>'
        + indXml + shadingXml
        + '</w:pPr>'
        + '<w:r><w:rPr>'
        + boldXml + italicXml
        + '<w:color w:val="' + fontColor + '"/>'
        + '<w:sz w:val="' + szVal + '"/><w:szCs w:val="' + szVal + '"/>'
        + '<w:rFonts w:ascii="' + fontName + '" w:hAnsi="' + fontName + '" w:eastAsia="' + fontName + '"/>'
        + '</w:rPr><w:t xml:space="preserve">' + escaped + '</w:t></w:r>'
        + '</w:p></w:body></w:document></pkg:xmlData></pkg:part></pkg:package>';

      anchorPara.insertOoxml(ooxml, Word.InsertLocation.beforeSelf);
    }

    // ════════════════════════════════════════════════════════════
    // Cover Content — Strategic / Consulting
    // Written in natural top-to-bottom order.
    // The anchor page-break automatically separates cover from body.
    // ════════════════════════════════════════════════════════════

    // Whitespace
    addPara("", { spaceAfter: 48 });

    // Report type label (EN)
    var tagPara = addPara("", { spaceAfter: 6 });
    setFont(tagPara, "STRATEGIC MARKET ANALYSIS", { name: "Calibri", size: 11, bold: true, color: "C9A84C" });

    // Report type label (ZH)
    var tagZhPara = addPara("", { spaceAfter: 60 });
    setFont(tagZhPara, "战略市场分析报告", { name: "微软雅黑", size: 12, color: "7F7F7F" });

    // Main title — multi-line: each line is a separate addPara (no \n)
    var title1 = addPara("", { spaceAfter: 6 });
    setFont(title1, "2025 年中国新能源汽车", { name: "微软雅黑", size: 36, bold: true, color: "0D1F3C" });

    var title2 = addPara("", { spaceAfter: 20 });
    setFont(title2, "行业全景与投资机遇", { name: "微软雅黑", size: 36, bold: true, color: "0D1F3C" });

    // English subtitle
    var enSub = addPara("", { spaceAfter: 48 });
    setFont(enSub, "China New Energy Vehicle Industry Landscape & Investment Opportunities 2025",
      { name: "Calibri", size: 12, italic: true, color: "595959" });

    // Small spacing break instead of a divider line
    addPara("", { spaceAfter: 24 });

    // Core highlights
    var highlights = [
      "  2025 年市场规模预测突破 1.5 万亿元，同比增长 23%",
      "  头部车企格局重塑，智能驾驶成核心竞争壁垒",
      "  海外出口高速扩张，东南亚与欧洲市场潜力巨大",
    ];
    for (var i = 0; i < highlights.length; i++) {
      insertOoxmlPara(highlights[i], {
        bgColor: "EEF2F8",
        fontName: "微软雅黑", fontSize: 11, fontColor: "1F3864",
        beforeTwips: 100, afterTwips: 100,
      });
    }

    // Whitespace
    addPara("", { spaceAfter: 72 });

    // Small spacing before metadata
    addPara("", { spaceAfter: 14 });

    // Meta info
    var metaItems = [
      ["发布机构", "NOVA Consulting Group  战略研究院"],
      ["报告日期", "2025 年 6 月"],
      ["保密等级", "内部使用  |  未经授权禁止转发"],
    ];
    for (var j = 0; j < metaItems.length; j++) {
      var mPara = addPara("", { spaceBefore: 5, spaceAfter: 5 });
      var labelRange = mPara.insertText(metaItems[j][0] + "：", Word.InsertLocation.replace);
      labelRange.font.set({ name: "微软雅黑", size: 10, bold: true, color: "404040" });
      var valRange = mPara.insertText(metaItems[j][1], Word.InsertLocation.end);
      valRange.font.set({ name: "微软雅黑", size: 10, bold: false, color: "595959" });
    }

    // Optional footer accent can be added here if the brand requires it,
    // but keep it to a single thin bar rather than multiple divider lines.

    // ── No extra page break — anchorPara IS the page separator ───────────

    await context.sync();
    console.log("✅ Business report cover prepended");
  });
}
```

---

### How to Adapt for Different Report Types

**For Industry Research Report:** modify the baseline above:
- Prefer no brand bars; use whitespace and one accent color only
- If you need a separator, use a single thin colored block, not a repeated text line
- Color changes: title `"0D1F3C"` → `"1B3A6B"`, accent `"C9A84C"` → `"E07B3C"`, highlight bg `"EEF2F8"` → `"FFF4ED"`, highlight text `"1F3864"` → `"1B3A6B"`
- For one-page output, use 32pt title, 2 highlight lines, and remove the bottom accent bar

**For Financial / Annual Report:** modify the baseline above:
- Remove brand bar section entirely
- Remove highlight blocks section
- Avoid divider lines; use spacing only
- Color changes: title `"0D1F3C"` → `"1A3C34"`, accent `"C9A84C"` → `"BFA060"`, meta divider `"0D1F3C"` → `"1A3C34"`
- Reduce title font size 36pt → 32pt

### Industry Research Report Cover — Single-Page Example

Use this shorter rhythm when the cover must stay within one page:

```javascript
// Top whitespace
addPara("", { spaceAfter: 24 });

// Label
var tagPara = addPara("", { spaceAfter: 4 });
setFont(tagPara, "TECHNICAL RESEARCH REPORT", { name: "Calibri", size: 10, bold: true, color: "E07B3C" });

// ZH label
var tagZhPara = addPara("", { spaceAfter: 24 });
setFont(tagZhPara, "技术研究报告", { name: "微软雅黑", size: 11, color: "7F7F7F" });

// Title
var title1 = addPara("", { spaceAfter: 2 });
setFont(title1, "余弦相似度", { name: "微软雅黑", size: 32, bold: true, color: "1B3A6B" });
var title2 = addPara("", { spaceAfter: 10 });
setFont(title2, "原理、应用与对比分析", { name: "微软雅黑", size: 32, bold: true, color: "1B3A6B" });

// English subtitle
var enSub = addPara("", { spaceAfter: 18 });
setFont(enSub, "Cosine Similarity: Principles, Applications & Comparative Analysis",
  { name: "Calibri", size: 11, italic: true, color: "2D2D2D" });

// Highlights, max 2 lines
var h1 = addPara("", { spaceAfter: 4, spaceBefore: 2 });
setFont(h1, "  ▸ 核心数学原理与取值范围解析", { name: "微软雅黑", size: 10.5, color: "1B3A6B" });
var h2 = addPara("", { spaceAfter: 4, spaceBefore: 2 });
setFont(h2, "  ▸ 与欧氏距离、皮尔逊相关系数的对比", { name: "微软雅黑", size: 10.5, color: "1B3A6B" });

// Small gap before metadata, no footer bar
addPara("", { spaceAfter: 10 });
```

---

### Fixed Skeleton

```js
function main() {
  return Word.run(async function (context) {
    var body = context.document.body;

    // 1. Page margins
    var sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({ pageSetup: { topMargin: 48, bottomMargin: 48, leftMargin: 72, rightMargin: 72 } });
    await context.sync();

    // 2. Anchor: push existing content to page 2
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.start);
    await context.sync();
    var paragraphs = body.paragraphs;
    paragraphs.load("items");
    await context.sync();
    var anchorPara = paragraphs.items[0];

    // 3. Helper functions (addPara / setFont / insertOoxmlPara)
    // ... paste helpers here ...

    // 4. Cover content in natural top-to-bottom order
    // ...

    // 5. Prefer spacing over divider lines unless a brand bar is explicitly needed

    await context.sync();
    console.log("✅ Cover prepended");
  });
}
```
