---
name: thesis-cover-design
description: >
  Generate professional academic thesis cover pages in WPS using the WPSJS JavaScript API.
  Use this skill when the user asks to create a thesis cover, dissertation cover, degree thesis cover,
  or mentions undergraduate thesis, master's thesis, PhD dissertation, graduation thesis cover in WPS.
  Even if the user simply says "make me a thesis cover" or "generate thesis cover code", this skill should be triggered.
  This skill outputs complete JS code that runs directly in a WPS add-in or the WPS developer console.
---

# Thesis Cover Design Skill (WPSJS)

## Table of Contents

- [Required Reading: API Limitations & Correct Patterns](#api-limitations--correct-patterns)
- [Helper Functions (Thesis Cover)](#helper-functions-thesis-cover)
- [Page Setup Templates](#page-setup-templates)
- [Cover Type Selection Guide](#cover-type-selection-guide)
- [Color Schemes](#color-schemes)
- [Typography Guidelines](#typography-guidelines)
- [Reference Code](#reference-code)

---

## API Limitations & Correct Patterns

> ⚠️ **This is the most important section of this skill. You must follow these rules before generating any code.**

### 1. Font Properties: Set Directly on Selection.Font

In WPSJS, font properties are set directly on the `Selection.Font` object — NOT via `.set({})` and NOT via `range.font`.

```js
// ❌ Wrong — Office JS API pattern, does not work in WPSJS
range.font.set({ name: "黑体", size: 14, bold: true });

// ❌ Wrong — Setting Font properties before text exists has no effect
// Selection.Font only works AFTER text is typed, or on a Range with existing text
selection.Font.Name = "黑体";

// ✅ Correct — Type text first, then apply font to the paragraph's range
selection.TypeText("北京大学");
const para = selection.Paragraphs.Item(1);
para.Range.Font.Name = "黑体";
para.Range.Font.Size = 26;
para.Range.Font.Bold = 1;
```

### 2. Paragraph Format: Set Directly on ParagraphFormat

```js
// ❌ Wrong — Office JS API pattern
p.set({ alignment: Word.Alignment.centered, spaceBefore: 12, spaceAfter: 12 });

// ✅ Correct — WPSJS: set properties directly on ParagraphFormat
selection.TypeParagraph();
selection.TypeText("Some text");
const para = selection.Paragraphs.Item(1);
para.ParagraphFormat.Alignment = 1;    // 1 = wdAlignParagraphCenter
para.ParagraphFormat.SpaceBefore = 12;
para.ParagraphFormat.SpaceAfter = 12;
para.LineSpacingRule = 1;              // 1 = wdLineSpaceMultiple
para.LineSpacing = 18;                 // in points
```

### 3. Page Margins: Via ActiveDocument.PageSetup

```js
// ❌ Wrong — Office JS API pattern
const sections = context.document.sections;
sections.load("items");
await context.sync();
sections.items[0].set({ pageSetup: { topMargin: 72, ... } });

// ✅ Correct — WPSJS: direct property access on PageSetup
const doc = wps.WpsApplication().ActiveDocument;
doc.PageSetup.TopMargin = 72;
doc.PageSetup.BottomMargin = 72;
doc.PageSetup.LeftMargin = 85;
doc.PageSetup.RightMargin = 85;
```

### 4. Paragraph Borders (Dividers): Use Range.InsertXML with WordprocessingML

The WPS JS API does not expose paragraph borders via a simple JS property.
Use `selection.Range.InsertXML()` to inject WordprocessingML for divider paragraphs.

See the `insertDivider` helper function below.

### 5. Text Color: Use Numeric BGR Values

In WPSJS, `Font.Color` expects a numeric BGR value (not a hex string like `"1F3864"`).

```js
// ✅ Correct — Convert hex to BGR numeric value
// #1F3864 → BGR = (0x64 << 16) | (0x38 << 8) | 0x1F = 6567967
range.Font.Color = 6567967;  // #1F3864

// Common color helpers:
function hexToBGR(hex) {
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (b << 16) | (g << 8) | r;
}
// hexToBGR("1F3864") → 6567967
```

### 6. WPS Alignment Constants

| Constant | Value | Meaning |
|----------|-------|---------|
| `wdAlignParagraphLeft` | 0 | Left align |
| `wdAlignParagraphCenter` | 1 | Center align |
| `wdAlignParagraphRight` | 2 | Right align |
| `wdAlignParagraphJustify` | 3 | Justify |

### 7. WPS Selection Movement Constants

| Constant | Value | Usage |
|----------|-------|-------|
| `wdStory` | 6 | `selection.EndOf(6, 0)` — move to end of document |
| `wdCollapseEnd` | 0 | `selection.Collapse(0)` — collapse to end of selection |
| `wdPageBreak` | 7 | `selection.InsertBreak(7)` — insert page break |

### 8. Overall Structure: Preserve Existing Content → Set Page Setup → Insert Content → Page Break

```js
const wps = window.wps || (window as any).wps;
const app = wps.WpsApplication();
const doc = app.ActiveDocument;
const selection = doc.Application.Selection;

// 1. Preserve existing content; do not clear the document

// 2. Set page margins
doc.PageSetup.TopMargin = 72;
doc.PageSetup.BottomMargin = 72;
doc.PageSetup.LeftMargin = 85;
doc.PageSetup.RightMargin = 85;

// 3. Move to the insertion point where the cover should be created
selection.EndOf(6, 0);

// 4. Insert cover content using helper functions...

// 5. Page break at end of cover
selection.InsertBreak(7);
```

---

## Helper Functions (Thesis Cover)

All thesis cover code should include the following three helper functions; call them as needed.

### Color Helper: hexToBGR

```js
function hexToBGR(hex) {
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (b << 16) | (g << 8) | r;
}
```

### addPara — Insert a Paragraph with Formatting

```js
function addPara(text, opts = {}) {
  const selection = doc.Application.Selection;
  selection.EndOf(6, 0);  // move to document end
  selection.TypeParagraph();
  selection.TypeText(text);
  const para = selection.Paragraphs.Item(1);
  if (opts.alignment !== undefined)
    para.ParagraphFormat.Alignment = opts.alignment;
  if (opts.spaceBefore !== undefined)
    para.ParagraphFormat.SpaceBefore = opts.spaceBefore;
  if (opts.spaceAfter !== undefined)
    para.ParagraphFormat.SpaceAfter = opts.spaceAfter;
  if (opts.lineSpacing !== undefined) {
    para.LineSpacingRule = 1;               // wdLineSpaceMultiple
    para.LineSpacing = opts.lineSpacing;     // in points
  }
  return para;
}
```

### setFont — Apply Font to a Paragraph's Range

```js
function setFont(para, f = {}) {
  const range = para.Range;
  if (f.name)   range.Font.Name = f.name;
  if (f.size)   range.Font.Size = f.size;
  if (f.bold !== undefined)   range.Font.Bold = f.bold ? 1 : 0;
  if (f.color)  range.Font.Color = typeof f.color === 'string'
    ? hexToBGR(f.color) : f.color;
  if (f.italic !== undefined) range.Font.Italic = f.italic ? 1 : 0;
  return range;
}
```

### insertDivider — Divider Paragraph with Bottom Border via WordprocessingML

```js
function insertDivider(color, szEighthPt, beforePt, afterPt) {
  // color: hex string like "1F3864"
  // szEighthPt: line width in 1/8 pt, recommended 8–16
  // beforePt/afterPt: space before/after in points
  const selection = doc.Application.Selection;
  selection.EndOf(6, 0);
  // spacing values in twips (1pt = 20 twips)
  const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:jc w:val="center"/>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
    <w:pBdr>
      <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
    </w:pBdr>
  </w:pPr>
</w:p>`;
  selection.Range.InsertXML(xml);
}
```

---

## Page Setup Templates

Unit: pt (1pt = 1/72 inch; 1cm ≈ 28.35pt)

| Scenario | topMargin | bottomMargin | leftMargin | rightMargin |
|----------|-----------|--------------|------------|-------------|
| Thesis standard (top/bottom 2.54cm, left/right 3cm) | 72 | 72 | 85 | 85 |

---

## Cover Type Selection Guide

Choose the appropriate style based on the user's request.

| Type | Style Characteristics | Primary Color | Reference |
|------|-----------------------|---------------|-----------|
| **Undergraduate Thesis** | Clean and structured, no decorative lines, pure text layout | Black / Dark Gray | See code template below |
| **Master's Thesis** | Moderately formal, single divider line, space reserved for university logo | Dark Blue `1F3864` | See code template below |
| **PhD Dissertation** | Most formal, double divider lines, bilingual (Chinese + English) labels | Dark Blue `1F3864` + Medium Blue `2F5496` | See code template below |

**Required Fields for Thesis Cover:**
- University name, department/school name
- Thesis type (Undergraduate / Master's / PhD)
- Thesis title (Chinese + English)
- Author name, advisor name, major, research direction, submission date

**Thesis Cover Layout Rhythm (top to bottom):**
```
Whitespace 48pt
University Name (26pt Heiti)
Department (16pt Songti)
─── Divider ───
Thesis Type Label (18–20pt Heiti, bold)
Thesis Title (28pt Heiti, bold)
English Title (12pt Times New Roman)
Whitespace
Author Info Lines (each 14pt Songti)
─── Divider ───
Year & City (12pt Songti, gray)
```

**Variations by Degree Level:**

| Feature | Undergraduate | Master's | PhD |
|---------|--------------|----------|-----|
| Divider lines | Single | Single | Double |
| English type subtitle | None | Optional | Required |
| Font sizes | 2–4pt smaller than baseline | Baseline | Baseline |
| Color scheme | Black / Dark Gray | Academic Blue | Academic Blue (dual-tone) |

---

## Color Schemes

### Academic Blue (Thesis)

| Role | Hex | BGR Numeric | Usage |
|------|-----|-------------|-------|
| Primary | `#1F3864` | `6567967` | Deep Navy Blue (title, dividers) |
| Secondary | `#2F5496` | `9851951` | Medium Blue (thesis type label) |
| Text | `#1F1F1F` | `2039583` | Near-Black (body info) |
| Auxiliary | `#7F7F7F` | `8355711` | Medium Gray (subtitles, year) |

### Black & Gray (Undergraduate — Simplified)

| Role | Hex | BGR Numeric | Usage |
|------|-----|-------------|-------|
| Primary | `#000000` | `0` | Black (title) |
| Secondary | `#333333` | `3355443` | Dark Gray (type label) |
| Text | `#1F1F1F` | `2039583` | Near-Black (body info) |
| Auxiliary | `#7F7F7F` | `8355711` | Medium Gray (subtitles, year) |
| Divider | `#333333` | `3355443` | Dark Gray (divider lines) |

---

## Typography Guidelines

| Usage | Chinese Font | English Font | Size (pt) |
|-------|-------------|--------------|-----------|
| University Name | Heiti (黑体) | Calibri Bold | 26 → **22** (undergrad) |
| Department / School | Songti (宋体) | Times New Roman | 16 → **14** (undergrad) |
| Thesis Type Label | Heiti (黑体) | Times New Roman | 18–20 → **18** (undergrad) |
| Thesis Title (Chinese) | Heiti (黑体) | — | 28 → **24** (undergrad) |
| Thesis Title (English) | — | Times New Roman | 12 (omit for undergrad) |
| Author Info Lines | Songti (宋体) | Times New Roman | 14 → **12** (undergrad) |
| Year & City Footer | Songti (宋体) | Times New Roman | 12 |

---

## Reference Code

### Undergraduate Thesis Cover (Full Example — WPSJS)

```javascript
/**
 * Undergraduate Thesis Cover Generator - WPSJS API
 * Style: Black & Gray color scheme, single divider, no English subtitle, smaller font sizes
 */
function createUndergraduateCover() {
  const app = wps.WpsApplication();
  const doc = app.ActiveDocument;
  const selection = doc.Application.Selection;

  // ── Color helper ─────────────────────────────────────────────────────
  function hexToBGR(hex) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (b << 16) | (g << 8) | r;
  }

  // ── 1. Preserve existing content; do not clear the document ─────────

  // ── 2. Page Margins ──────────────────────────────────────────────────
  doc.PageSetup.TopMargin = 72;
  doc.PageSetup.BottomMargin = 72;
  doc.PageSetup.LeftMargin = 85;
  doc.PageSetup.RightMargin = 85;

  // Move to the insertion point where the cover should be created
  selection.EndOf(6, 0);

  // ── 3. Helper: Insert paragraph with formatting ──────────────────────
  function addPara(text, opts = {}) {
    selection.EndOf(6, 0);
    selection.TypeParagraph();
    selection.TypeText(text);
    const para = selection.Paragraphs.Item(1);
    if (opts.alignment !== undefined)
      para.ParagraphFormat.Alignment = opts.alignment;
    if (opts.spaceBefore !== undefined)
      para.ParagraphFormat.SpaceBefore = opts.spaceBefore;
    if (opts.spaceAfter !== undefined)
      para.ParagraphFormat.SpaceAfter = opts.spaceAfter;
    if (opts.lineSpacing !== undefined) {
      para.LineSpacingRule = 1;
      para.LineSpacing = opts.lineSpacing;
    }
    return para;
  }

  // ── 4. Helper: Apply font to a paragraph's range ─────────────────────
  function setFont(para, f = {}) {
    const range = para.Range;
    if (f.name)   range.Font.Name = f.name;
    if (f.size)   range.Font.Size = f.size;
    if (f.bold !== undefined)   range.Font.Bold = f.bold ? 1 : 0;
    if (f.color)  range.Font.Color = typeof f.color === 'string'
      ? hexToBGR(f.color) : f.color;
    if (f.italic !== undefined) range.Font.Italic = f.italic ? 1 : 0;
    return range;
  }

  // ── 5. Helper: Insert divider via WordprocessingML ───────────────────
  function insertDivider(color, szEighthPt, beforePt, afterPt) {
    selection.EndOf(6, 0);
    const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:jc w:val="center"/>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
    <w:pBdr>
      <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
    </w:pBdr>
  </w:pPr>
</w:p>`;
    selection.Range.InsertXML(xml);
  }

  // ════════════════════════════════════════════════════════════
  // Cover Content — Undergraduate
  // Color scheme: Black & Gray (no blue)
  // Font sizes: 2–4pt smaller than PhD baseline
  // Dividers: single only
  // English type subtitle: omitted
  // ════════════════════════════════════════════════════════════

  // Top whitespace
  addPara("", { spaceAfter: 48 });

  // University name (22pt, reduced from PhD's 26pt)
  const uniPara = addPara("北京大学", { alignment: 1, spaceAfter: 4 });
  setFont(uniPara, { name: "黑体", size: 22, bold: true, color: "000000" });

  // Department (14pt, reduced from PhD's 16pt)
  const deptPara = addPara("计算机科学与技术学院", { alignment: 1, spaceAfter: 16 });
  setFont(deptPara, { name: "宋体", size: 14, color: "333333" });

  // Single divider — dark gray
  insertDivider("333333", 10, 4, 32);

  // Thesis type label (18pt, no English subtitle)
  const typePara = addPara("本  科  毕  业  论  文", { alignment: 1, spaceAfter: 48 });
  setFont(typePara, { name: "黑体", size: 18, bold: true, color: "333333" });

  // Chinese thesis title (24pt, reduced from PhD's 28pt)
  const titlePara = addPara("基于深度学习的自然语言处理研究", { alignment: 1, spaceAfter: 56 });
  setFont(titlePara, { name: "黑体", size: 24, bold: true, color: "000000" });

  // Author info (12pt, reduced from PhD's 14pt; no English subtitle row)
  const infoItems = [
    ["作  者  姓  名", "张  三"],
    ["指导教师姓名", "李教授"],
    ["专          业", "计算机科学与技术"],
    ["论文提交日期", "二〇二五年六月"],
  ];
  for (const [label, value] of infoItems) {
    const row = addPara(`${label}：${value}`, { alignment: 1, spaceBefore: 5, spaceAfter: 5 });
    setFont(row, { name: "宋体", size: 12, color: "1F1F1F" });
  }

  // Single lower divider
  insertDivider("333333", 10, 44, 12);

  // Year & city footer
  const yearPara = addPara("二〇二五年六月  ·  北京", { alignment: 1, spaceAfter: 0 });
  setFont(yearPara, { name: "宋体", size: 12, color: "7F7F7F" });

  // Page break
  selection.InsertBreak(7);

  console.log("✅ Undergraduate thesis cover generated");
}

createUndergraduateCover();
```

---

### PhD Dissertation Cover (Full Example — WPSJS)

```javascript
/**
 * PhD Dissertation Cover Generator - WPSJS API
 * Style: Academic Blue dual-tone color scheme, double dividers, bilingual labels
 */
function createPhDCover() {
  const app = wps.WpsApplication();
  const doc = app.ActiveDocument;
  const selection = doc.Application.Selection;

  // ── Color helper ─────────────────────────────────────────────────────
  function hexToBGR(hex) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (b << 16) | (g << 8) | r;
  }

  // ── 1. Preserve existing content; do not clear the document ─────────

  // ── 2. Page Margins ──────────────────────────────────────────────────
  doc.PageSetup.TopMargin = 72;
  doc.PageSetup.BottomMargin = 72;
  doc.PageSetup.LeftMargin = 85;
  doc.PageSetup.RightMargin = 85;

  selection.EndOf(6, 0);

  // ── 3. Helper: Insert paragraph with formatting ──────────────────────
  function addPara(text, opts = {}) {
    selection.EndOf(6, 0);
    selection.TypeParagraph();
    selection.TypeText(text);
    const para = selection.Paragraphs.Item(1);
    if (opts.alignment !== undefined)
      para.ParagraphFormat.Alignment = opts.alignment;
    if (opts.spaceBefore !== undefined)
      para.ParagraphFormat.SpaceBefore = opts.spaceBefore;
    if (opts.spaceAfter !== undefined)
      para.ParagraphFormat.SpaceAfter = opts.spaceAfter;
    if (opts.lineSpacing !== undefined) {
      para.LineSpacingRule = 1;
      para.LineSpacing = opts.lineSpacing;
    }
    return para;
  }

  // ── 4. Helper: Apply font to a paragraph's range ─────────────────────
  function setFont(para, f = {}) {
    const range = para.Range;
    if (f.name)   range.Font.Name = f.name;
    if (f.size)   range.Font.Size = f.size;
    if (f.bold !== undefined)   range.Font.Bold = f.bold ? 1 : 0;
    if (f.color)  range.Font.Color = typeof f.color === 'string'
      ? hexToBGR(f.color) : f.color;
    if (f.italic !== undefined) range.Font.Italic = f.italic ? 1 : 0;
    return range;
  }

  // ── 5. Helper: Insert divider via WordprocessingML ───────────────────
  function insertDivider(color, szEighthPt, beforePt, afterPt) {
    selection.EndOf(6, 0);
    const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:jc w:val="center"/>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
    <w:pBdr>
      <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
    </w:pBdr>
  </w:pPr>
</w:p>`;
    selection.Range.InsertXML(xml);
  }

  // ════════════════════════════════════════════════════════════
  // Cover Content — PhD Dissertation
  // ════════════════════════════════════════════════════════════

  // Top whitespace
  addPara("", { spaceAfter: 48 });

  // University name (26pt)
  const uniPara = addPara("北京大学", { alignment: 1, spaceAfter: 4 });
  setFont(uniPara, { name: "黑体", size: 26, bold: true, color: "1F3864" });

  // Department (16pt)
  const deptPara = addPara("计算机科学与技术学院", { alignment: 1, spaceAfter: 16 });
  setFont(deptPara, { name: "宋体", size: 16, color: "1F3864" });

  // Upper divider — dark blue
  insertDivider("1F3864", 12, 4, 32);

  // Thesis type label (20pt)
  const typePara = addPara("博  士  学  位  论  文", { alignment: 1, spaceAfter: 6 });
  setFont(typePara, { name: "黑体", size: 20, bold: true, color: "2F5496" });

  // English type subtitle
  const typeEnPara = addPara("Doctor of Philosophy Dissertation", { alignment: 1, spaceAfter: 48 });
  setFont(typeEnPara, { name: "Times New Roman", size: 12, color: "7F7F7F" });

  // Chinese thesis title (28pt)
  const titlePara = addPara("基于深度学习的自然语言处理研究", { alignment: 1, spaceAfter: 8 });
  setFont(titlePara, { name: "黑体", size: 28, bold: true, color: "1F3864" });

  // English thesis title
  const titleEnPara = addPara("Research on Natural Language Processing Based on Deep Learning",
    { alignment: 1, spaceAfter: 56 });
  setFont(titleEnPara, { name: "Times New Roman", size: 12, color: "404040" });

  // Author info (14pt)
  const infoItems = [
    ["作  者  姓  名", "张  三"],
    ["导  师  姓  名", "李教授"],
    ["专        业", "计算机科学与技术"],
    ["研  究  方  向", "自然语言处理 · 机器学习"],
    ["论文提交日期", "二〇二五年六月"],
  ];
  for (const [label, value] of infoItems) {
    const row = addPara(`${label}：${value}`, { alignment: 1, spaceBefore: 5, spaceAfter: 5 });
    setFont(row, { name: "宋体", size: 14, color: "1F1F1F" });
  }

  // Lower divider — dark blue
  insertDivider("1F3864", 12, 44, 12);

  // Year & city footer
  const yearPara = addPara("二〇二五年六月  ·  北京", { alignment: 1, spaceAfter: 0 });
  setFont(yearPara, { name: "宋体", size: 12, color: "7F7F7F" });

  // Page break
  selection.InsertBreak(7);

  console.log("✅ PhD thesis cover generated");
}

createPhDCover();
```

---

### How to Adapt for Master's Thesis

Master's differs from PhD in only a few places; no separate full example is needed:

- Change thesis type text: `"硕  士  学  位  论  文"`
- Change English subtitle (optional): `"Master's Degree Dissertation"`
- Remove the **upper** `insertDivider` call (keep only the lower one)
- Change `insertDivider("1F3864", ...)` to `insertDivider("2F5496", ...)` for a subtle visual distinction
- Keep font sizes and Academic Blue color scheme identical to PhD

### Fixed Skeleton for Generated WPSJS Code

```js
function createThesisCover() {
  const app = wps.WpsApplication();
  const doc = app.ActiveDocument;
  const selection = doc.Application.Selection;

  // Color helper
  function hexToBGR(hex) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (b << 16) | (g << 8) | r;
  }

  // 1. Preserve existing content; do not clear the document
  doc.PageSetup.TopMargin = 72;
  doc.PageSetup.BottomMargin = 72;
  doc.PageSetup.LeftMargin = 85;
  doc.PageSetup.RightMargin = 85;
  selection.EndOf(6, 0);

  // 2. Define helper functions (addPara / setFont / insertDivider)
  // ... paste the three helper functions ...

  // 3. Insert content following the layout rhythm
  // ...

  // 4. Page break (end of cover)
  selection.InsertBreak(7);

  console.log("✅ Thesis cover generated");
}

createThesisCover();
```

---

## WPSJS vs Office JS API — Quick Migration Cheat Sheet

| Operation | Office JS API | WPSJS API |
|-----------|--------------|-----------|
| **Get document** | `context.document` | `wps.WpsApplication().ActiveDocument` |
| **Get selection** | N/A (use ranges) | `doc.Application.Selection` |
| **Preserve document content** | Keep existing body and insert cover without wiping content | Omit `doc.Content.Delete()` |
| **Set page margins** | `sections.items[0].set({ pageSetup: {...} })` | `doc.PageSetup.TopMargin = 72` etc. |
| **Insert paragraph** | `body.insertParagraph(text, loc)` | `selection.TypeParagraph()` + `selection.TypeText(text)` |
| **Set font** | `range.font.set({...})` | `range.Font.Name = "..."`, `range.Font.Size = 12`, etc. |
| **Set alignment** | `p.set({ alignment: Word.Alignment.centered })` | `para.ParagraphFormat.Alignment = 1` |
| **Set spacing** | `p.set({ spaceBefore: 12 })` | `para.ParagraphFormat.SpaceBefore = 12` |
| **Font bold** | `range.font.set({ bold: true })` | `range.Font.Bold = 1` (or `-1` for `wdToggle`) |
| **Font color** | `range.font.set({ color: "#1F3864" })` | `range.Font.Color = hexToBGR("1F3864")` |
| **Insert OOXML** | `body.insertOoxml(ooxml, loc)` | `selection.Range.InsertXML(xml)` |
| **Page break** | `body.insertBreak(Word.BreakType.page, loc)` | `selection.InsertBreak(7)` |
| **Move to end** | N/A (insert at end) | `selection.EndOf(6, 0)` |
| **Sync** | `await context.sync()` | Not needed (synchronous API) |
