---
name: business-report-cover-design
description: >
  Generate professional business report cover pages in WPS using the WPSJS JavaScript API.
  Use this skill when the user asks to create a business report cover, strategic analysis report cover,
  consulting report cover, industry research report cover, financial report cover, annual report cover,
  or any corporate/professional report cover in WPS.
  Even if the user simply says "make me a report cover" or "generate business cover code", this skill should be triggered.
  This skill outputs complete JS code that runs directly in a WPS add-in or the WPS developer console.
---

# Business Report Cover Design Skill (WPSJS)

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

### 1. Font Properties: Set Directly on Range.Font

In WPSJS, font properties are set directly on the `Range.Font` object — NOT via `.set({})`.

```js
// ❌ Wrong — Office JS API pattern, does not work in WPSJS
range.font.set({ name: "Calibri", size: 14, bold: true });

// ✅ Correct — WPSJS: set properties directly on Range.Font
const range = para.Range;
range.Font.Name = "Calibri";
range.Font.Size = 14;
range.Font.Bold = 1;  // 1 = true, 0 = false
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
sections.items[0].set({ pageSetup: { topMargin: 48, ... } });

// ✅ Correct — WPSJS: direct property access on PageSetup
const doc = wps.WpsApplication().ActiveDocument;
doc.PageSetup.TopMargin = 48;
doc.PageSetup.BottomMargin = 48;
doc.PageSetup.LeftMargin = 72;
doc.PageSetup.RightMargin = 72;
```

### 4. Paragraph Background Color, Exact Line Height, Borders: Use Range.InsertXML

The WPS JS API does not expose paragraph background colors (shading), exact line heights, or paragraph borders via simple JS properties.
Use `selection.Range.InsertXML()` to inject WordprocessingML for these cases.

See the `insertOoxmlPara` and `insertDivider` helper functions below.

**Important:** In WPSJS, `Range.InsertXML()` accepts WordprocessingML directly — you do NOT need the full OPC package wrapper (`pkg:package`). Only the `<w:p>` element is needed.

### 5. Text Color: Use Numeric BGR Values

In WPSJS, `Font.Color` expects a numeric BGR value (not a hex string like `"0D1F3C"`).

```js
// ✅ Correct — Convert hex to BGR numeric value
function hexToBGR(hex) {
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (b << 16) | (g << 8) | r;
}
// hexToBGR("0D1F3C") → 3939085
// hexToBGR("C9A84C") → 5024457
```

### 6. Mixed Formatting in One Paragraph: Use Range.InsertXML

When a paragraph needs mixed formatting (e.g., bold label + normal value), use `Range.InsertXML()` with multiple `<w:r>` runs:

```js
function addMetaLine(label, value) {
  selection.EndOf(6, 0);
  const escapedLabel = label.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const escapedValue = value.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:spacing w:before="100" w:after="100"/>
  </w:pPr>
  <w:r>
    <w:rPr><w:b/><w:color w:val="404040"/><w:sz w:val="20"/>
      <w:rFonts w:ascii="微软雅黑" w:hAnsi="微软雅黑" w:eastAsia="微软雅黑"/></w:rPr>
    <w:t>${escapedLabel}：</w:t>
  </w:r>
  <w:r>
    <w:rPr><w:color w:val="595959"/><w:sz w:val="20"/>
      <w:rFonts w:ascii="微软雅黑" w:hAnsi="微软雅黑" w:eastAsia="微软雅黑"/></w:rPr>
    <w:t xml:space="preserve">${escapedValue}</w:t>
  </w:r>
</w:p>`;
  selection.Range.InsertXML(xml);
}
```

### 7. WPS Alignment & Movement Constants

| Constant | Value | Usage |
|----------|-------|-------|
| `wdAlignParagraphLeft` | 0 | Left align |
| `wdAlignParagraphCenter` | 1 | Center align |
| `wdAlignParagraphRight` | 2 | Right align |
| `wdStory` | 6 | `selection.EndOf(6, 0)` — move to end of document |
| `wdPageBreak` | 7 | `selection.InsertBreak(7)` — insert page break |

### 8. Overall Structure: Preserve Existing Content → Set Page Setup → Insert Content → Page Break

```js
const app = wps.WpsApplication();
const doc = app.ActiveDocument;
const selection = doc.Application.Selection;

// 1. Preserve existing content; do not clear the document

// 2. Set page margins
doc.PageSetup.TopMargin = 48;
doc.PageSetup.BottomMargin = 48;
doc.PageSetup.LeftMargin = 72;
doc.PageSetup.RightMargin = 72;

// 3. Move to the insertion point where the cover should be created
selection.EndOf(6, 0);

// 4. Insert cover content using helper functions...

// 5. Page break at end of cover
selection.InsertBreak(7);
```

---

## Helper Functions (Business Report Cover)

All business report cover code should include the following five helper functions; call them as needed.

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

### insertOoxmlPara — Paragraph with Background Color / Exact Line Height (WordprocessingML)

Use for: brand color bars, highlight blocks, any paragraph that needs a background color.

```js
function insertOoxmlPara(text, opts = {}) {
  const {
    bgColor = null,                   // 6-digit hex, no #
    fontName = "微软雅黑", fontSize = 11,
    fontColor = "000000", bold = false, italic = false,
    alignment = "left",               // "left" | "center" | "right"
    beforeTwips = 0, afterTwips = 0,  // spacing (1pt = 20 twips)
    lineHeightTwips = null,           // exact line height (twips), null = auto
    leftIndentTwips = 0,
  } = opts;

  const jcVal = alignment === "center" ? "center"
              : alignment === "right"  ? "right" : "left";

  const shadingXml = bgColor
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgColor}"/>`
    : "";

  const spacingAttr = lineHeightTwips
    ? `w:before="${beforeTwips}" w:after="${afterTwips}" w:line="${lineHeightTwips}" w:lineRule="exact"`
    : `w:before="${beforeTwips}" w:after="${afterTwips}"`;

  const indXml = leftIndentTwips
    ? `<w:ind w:left="${leftIndentTwips}"/>`
    : "";

  const boldXml   = bold   ? "<w:b/>"   : "";
  const italicXml = italic ? "<w:i/>"   : "";

  const szVal = fontSize * 2;

  const escapedText = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  selection.EndOf(6, 0);
  const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:jc w:val="${jcVal}"/>
    <w:spacing ${spacingAttr}/>
    ${indXml}
    ${shadingXml}
  </w:pPr>
  <w:r>
    <w:rPr>
      ${boldXml}${italicXml}
      <w:color w:val="${fontColor}"/>
      <w:sz w:val="${szVal}"/>
      <w:szCs w:val="${szVal}"/>
      <w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/>
    </w:rPr>
    <w:t xml:space="preserve">${escapedText}</w:t>
  </w:r>
</w:p>`;
  selection.Range.InsertXML(xml);
}
```

### insertDivider — Divider Paragraph with Bottom Border (WordprocessingML)

```js
function insertDivider(color, szEighthPt, beforePt, afterPt) {
  // color: hex string like "C9A84C"
  // szEighthPt: line width in 1/8 pt, recommended 4–12
  // beforePt/afterPt: space before/after in points
  selection.EndOf(6, 0);
  const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
    <w:pBdr>
      <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
    </w:pBdr>
  </w:pPr>
</w:p>`;
  selection.Range.InsertXML(xml);
}
```

### addMetaLine — Paragraph with Mixed Formatting (Bold Label + Normal Value)

```js
function addMetaLine(label, value, opts = {}) {
  const {
    fontName = "微软雅黑", fontSize = 10,
    labelColor = "404040", valueColor = "595959",
    beforePt = 5, afterPt = 5,
  } = opts;

  const szVal = fontSize * 2;
  const escapedLabel = label.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const escapedValue = value.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  selection.EndOf(6, 0);
  const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
  </w:pPr>
  <w:r>
    <w:rPr>
      <w:b/>
      <w:color w:val="${labelColor}"/>
      <w:sz w:val="${szVal}"/>
      <w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/>
    </w:rPr>
    <w:t>${escapedLabel}：</w:t>
  </w:r>
  <w:r>
    <w:rPr>
      <w:color w:val="${valueColor}"/>
      <w:sz w:val="${szVal}"/>
      <w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/>
    </w:rPr>
    <w:t xml:space="preserve">${escapedValue}</w:t>
  </w:r>
</w:p>`;
  selection.Range.InsertXML(xml);
}
```

---

## Page Setup Templates

Unit: pt (1pt = 1/72 inch; 1cm ≈ 28.35pt)

| Scenario | topMargin | bottomMargin | leftMargin | rightMargin |
|----------|-----------|--------------|------------|-------------|
| Business report (narrow margins) | 48 | 48 | 72 | 72 |
| Minimal design (full-bleed) | 0 | 0 | 0 | 0 |

---

## Cover Type Selection Guide

Choose the appropriate style based on the user's request.

| Type | Style Characteristics | Primary Color | Brand Bar | Highlight Blocks |
|------|-----------------------|---------------|-----------|-----------------|
| **Strategic Analysis Report** | Dark brand bar + gold accents, modern and authoritative | Deep Navy `0D1F3C` + Gold `C9A84C` | ✓ | ✓ |
| **Consulting Report** | Same as strategic; replace brand name with consulting firm name | Deep Navy `0D1F3C` + Gold `C9A84C` | ✓ | ✓ |
| **Industry Research Report** | Simplified, no brand bar, orange accent highlights | Dark Blue `1B3A6B` + Orange `E07B3C` | ✗ | ✓ |
| **Financial / Annual Report** | Dignified and steady, dark tones, minimalist | Dark Green `1A3C34` + Gold `BFA060` | ✗ | ✗ |

**Business Report Cover Layout Rhythm (top to bottom):**
```
Brand Color Bar (dark background, company name in gold)   ← omit for Industry/Financial
Gold/Accent Thin Line                                      ← omit for Financial
Whitespace (48pt)
Report Type Label (English uppercase + Chinese)
Main Title (36pt, can span multiple lines)
English Subtitle (12pt italic)
─── Divider ───
Core Highlights 3 items (light-colored background blocks)  ← omit for Financial
Whitespace
─── Divider ───
Meta Info (publisher, date, confidentiality level)
Bottom Brand Color Bar                                     ← omit for Industry/Financial
```

**Report Type Adaptations:**

| Feature | Strategic / Consulting | Industry Research | Financial / Annual |
|---------|----------------------|-------------------|-------------------|
| Top brand bar | ✓ (Deep Navy) | ✗ | ✗ |
| Gold accent line | ✓ (thin) | ✗ | ✗ |
| Highlight blocks | ✓ (3 items, light blue) | ✓ (3 items, light orange) | ✗ |
| Bottom brand bar | ✓ (Deep Navy + Gold) | ✗ | ✗ |
| Divider color | Gold `C9A84C` | Orange `E07B3C` | Gold `BFA060` |
| Overall tone | Modern & authoritative | Data-driven & energetic | Conservative & trustworthy |

---

## Color Schemes

### Business Navy & Gold (Strategic / Consulting Reports)

| Role | Hex | BGR Numeric | Usage |
|------|-----|-------------|-------|
| Primary | `#0D1F3C` | `3939085` | Deep Navy (brand bar, main title) |
| Accent | `#C9A84C` | `5024457` | Muted Gold (dividers, labels) |
| Light Gold | `#E8D48B` | `9172200` | Brand text on dark backgrounds |
| Block BG | `#EEF2F8` | `16315118` | Light Blue-Gray (highlight background) |
| Block Text | `#1F3864` | `6567967` | Dark Blue (highlight text) |
| Text | `#595959` | `5855577` | Deep Gray (subtitles) |

### Modern Orange & Blue (Industry Reports)

| Role | Hex | BGR Numeric | Usage |
|------|-----|-------------|-------|
| Primary | `#1B3A6B` | `7027227` | Dark Blue (main title, dividers) |
| Accent | `#E07B3C` | `3963872` | Orange (labels, highlights) |
| Block BG | `#FFF4ED` | `15594751` | Light Orange (highlight background) |
| Text | `#2D2D2D` | `2960685` | Near-Black (body text) |

### Financial Green & Gold (Annual Reports)

| Role | Hex | BGR Numeric | Usage |
|------|-----|-------------|-------|
| Primary | `#1A3C34` | `3423258` | Dark Green (main title, dividers) |
| Accent | `#BFA060` | `6316159` | Matte Gold (labels, subtle accents) |
| Block BG | `#F2F0EA` | `15397031` | Off-White (highlight background) |
| Text | `#2D2D2D` | `2960685` | Near-Black (body text) |

---

## Typography Guidelines

| Usage | Chinese Font | English Font | Size (pt) |
|-------|-------------|--------------|-----------|
| Company / Brand Name | Microsoft YaHei (微软雅黑) | Calibri Bold | 18 |
| Report Main Title | Microsoft YaHei (微软雅黑) | Calibri | 36 |
| Report Type Label (EN) | — | Calibri Bold | 11 |
| Report Type Label (ZH) | Microsoft YaHei (微软雅黑) | — | 12 |
| English Subtitle | — | Calibri Italic | 12 |
| Highlight Items | Microsoft YaHei (微软雅黑) | Calibri | 11 |
| Meta Info Labels | Microsoft YaHei (微软雅黑) | Calibri | 10 |
| Meta Info Values | Microsoft YaHei (微软雅黑) | Calibri | 10 |

**Key Differences from Thesis Covers:**
- Business covers use **Microsoft YaHei** instead of Heiti/Songti for a modern, clean look
- Font sizes are generally larger and more dramatic (36pt main title vs 28pt thesis)
- English labels and subtitles play a prominent role (bilingual presentation)
- Brand color bars use OOXML with exact line heights for pixel-perfect control

---

## Reference Code

### Strategic Analysis / Consulting Report Cover (Full Example — WPSJS)

```javascript
/**
 * Business Report Cover Generator - WPSJS API
 * Style: Deep Navy brand bar + Gold accents, modern & authoritative
 * Uses WordprocessingML via Range.InsertXML() for brand bars, highlights, and mixed-format meta lines
 */
function createBusinessReportCover() {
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

  // ── 2. Page Margins — business report standard ───────────────────────
  doc.PageSetup.TopMargin = 48;
  doc.PageSetup.BottomMargin = 48;
  doc.PageSetup.LeftMargin = 72;
  doc.PageSetup.RightMargin = 72;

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

  // ── 5. Helper: OOXML paragraph (background color + exact line height) ─
  function insertOoxmlPara(text, opts = {}) {
    const {
      bgColor = null,
      fontName = "微软雅黑", fontSize = 11,
      fontColor = "000000", bold = false, italic = false,
      alignment = "left",
      beforeTwips = 0, afterTwips = 0,
      lineHeightTwips = null,
      leftIndentTwips = 0,
    } = opts;

    const jcVal = alignment === "center" ? "center"
                : alignment === "right"  ? "right" : "left";

    const shadingXml = bgColor
      ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgColor}"/>`
      : "";

    const spacingAttr = lineHeightTwips
      ? `w:before="${beforeTwips}" w:after="${afterTwips}" w:line="${lineHeightTwips}" w:lineRule="exact"`
      : `w:before="${beforeTwips}" w:after="${afterTwips}"`;

    const indXml = leftIndentTwips
      ? `<w:ind w:left="${leftIndentTwips}"/>`
      : "";

    const boldXml   = bold   ? "<w:b/>"   : "";
    const italicXml = italic ? "<w:i/>"   : "";

    const szVal = fontSize * 2;

    const escapedText = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    selection.EndOf(6, 0);
    const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:jc w:val="${jcVal}"/>
    <w:spacing ${spacingAttr}/>
    ${indXml}
    ${shadingXml}
  </w:pPr>
  <w:r>
    <w:rPr>
      ${boldXml}${italicXml}
      <w:color w:val="${fontColor}"/>
      <w:sz w:val="${szVal}"/>
      <w:szCs w:val="${szVal}"/>
      <w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/>
    </w:rPr>
    <w:t xml:space="preserve">${escapedText}</w:t>
  </w:r>
</w:p>`;
    selection.Range.InsertXML(xml);
  }

  // ── 6. Helper: Divider paragraph with bottom border ──────────────────
  function insertDivider(color, szEighthPt, beforePt, afterPt) {
    selection.EndOf(6, 0);
    const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
    <w:pBdr>
      <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
    </w:pBdr>
  </w:pPr>
</w:p>`;
    selection.Range.InsertXML(xml);
  }

  // ── 7. Helper: Meta info line with mixed formatting ──────────────────
  function addMetaLine(label, value, opts = {}) {
    const {
      fontName = "微软雅黑", fontSize = 10,
      labelColor = "404040", valueColor = "595959",
      beforePt = 5, afterPt = 5,
    } = opts;

    const szVal = fontSize * 2;
    const escapedLabel = label.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const escapedValue = value.replace(/&/g, "&amp;").replace(/</g, "&lt;");

    selection.EndOf(6, 0);
    const xml = `<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:pPr>
    <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
  </w:pPr>
  <w:r>
    <w:rPr>
      <w:b/>
      <w:color w:val="${labelColor}"/>
      <w:sz w:val="${szVal}"/>
      <w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/>
    </w:rPr>
    <w:t>${escapedLabel}：</w:t>
  </w:r>
  <w:r>
    <w:rPr>
      <w:color w:val="${valueColor}"/>
      <w:sz w:val="${szVal}"/>
      <w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/>
    </w:rPr>
    <w:t xml:space="preserve">${escapedValue}</w:t>
  </w:r>
</w:p>`;
    selection.Range.InsertXML(xml);
  }

  // ════════════════════════════════════════════════════════════
  // Cover Content — Strategic Analysis / Consulting Report
  // ════════════════════════════════════════════════════════════

  // ── Top dark brand bar (exact line height 36pt) ──────────────────────
  insertOoxmlPara("", {
    bgColor: "0D1F3C",
    lineHeightTwips: 720,   // 36pt × 20
    beforeTwips: 0, afterTwips: 0,
  });

  // ── Brand name (dark background, line height 48pt) ───────────────────
  insertOoxmlPara("  NOVA CONSULTING  GROUP", {
    bgColor: "0D1F3C",
    fontName: "Calibri", fontSize: 18, bold: true, fontColor: "E8D48B",
    lineHeightTwips: 960,   // 48pt × 20
    beforeTwips: 0, afterTwips: 0,
  });

  // ── Gold thin line (line height 8pt) ─────────────────────────────────
  insertOoxmlPara("", {
    bgColor: "C9A84C",
    lineHeightTwips: 160,   // 8pt × 20
    beforeTwips: 0, afterTwips: 0,
  });

  // Spacing
  addPara("", { spaceAfter: 48 });

  // ── Report type label ─────────────────────────────────────────────────
  const tagPara = addPara("", { spaceAfter: 6 });
  setFont(tagPara, "STRATEGIC MARKET ANALYSIS",
    { name: "Calibri", size: 11, bold: true, color: "C9A84C" });

  const tagZhPara = addPara("", { spaceAfter: 60 });
  setFont(tagZhPara, "战略市场分析报告",
    { name: "微软雅黑", size: 12, color: "7F7F7F" });

  // ── Main title (two lines) ────────────────────────────────────────────
  const title1 = addPara("", { spaceAfter: 6 });
  setFont(title1, "2025 年中国新能源汽车",
    { name: "微软雅黑", size: 36, bold: true, color: "0D1F3C" });

  const title2 = addPara("", { spaceAfter: 20 });
  setFont(title2, "行业全景与投资机遇",
    { name: "微软雅黑", size: 36, bold: true, color: "0D1F3C" });

  // English subtitle
  const enSub = addPara("", { spaceAfter: 48 });
  setFont(enSub, "China New Energy Vehicle Industry Landscape & Investment Opportunities 2025",
    { name: "Calibri", size: 12, italic: true, color: "595959" });

  // ── Gold divider ──────────────────────────────────────────────────────
  insertDivider("C9A84C", 8, 0, 36);

  // ── Core highlights (light blue background, OOXML paragraphs) ─────────
  const highlights = [
    "▸  2025 年市场规模预测突破 1.5 万亿元，同比增长 23%",
    "▸  头部车企格局重塑，智能驾驶成核心竞争壁垒",
    "▸  海外出口高速扩张，东南亚与欧洲市场潜力巨大",
  ];
  for (const hl of highlights) {
    insertOoxmlPara(`  ${hl}`, {
      bgColor: "EEF2F8",
      fontName: "微软雅黑", fontSize: 11, fontColor: "1F3864",
      beforeTwips: 100, afterTwips: 100,
    });
  }

  // Spacing
  addPara("", { spaceAfter: 72 });

  // ── Bottom meta info divider ──────────────────────────────────────────
  insertDivider("0D1F3C", 6, 0, 14);

  // Meta info lines — using addMetaLine for mixed formatting
  addMetaLine("发布机构", "NOVA Consulting Group  战略研究院");
  addMetaLine("报告日期", "2025 年 6 月");
  addMetaLine("保密等级", "内部使用  |  未经授权禁止转发");

  // ── Bottom brand bars ─────────────────────────────────────────────────
  insertOoxmlPara("", {
    bgColor: "0D1F3C",
    lineHeightTwips: 400,   // 20pt × 20
    beforeTwips: 480, afterTwips: 0,  // 24pt before
  });
  insertOoxmlPara("", {
    bgColor: "C9A84C",
    lineHeightTwips: 120,   // 6pt × 20
    beforeTwips: 0, afterTwips: 0,
  });

  // Page break
  selection.InsertBreak(7);

  console.log("✅ Business report cover generated");
}

createBusinessReportCover();
```

---

### How to Adapt for Different Report Types

**For Strategic Analysis / Consulting Report (baseline):** Use the code above as-is. Full brand bars, gold accents, highlight blocks.

**For Industry Research Report:** Make these changes to the baseline:
- Remove the top brand bar section (delete `insertOoxmlPara` calls for top bar, brand name, and gold thin line)
- Remove the bottom brand bar section (delete the two `insertOoxmlPara` calls at the bottom)
- Change color scheme to Modern Orange & Blue:
  - Main title color: `"0D1F3C"` → `"1B3A6B"`
  - Accent/label color: `"C9A84C"` → `"E07B3C"`
  - Highlight background: `"EEF2F8"` → `"FFF4ED"`
  - Highlight text: `"1F3864"` → `"1B3A6B"`
  - Divider color: `"C9A84C"` → `"E07B3C"`
  - English subtitle color: `"595959"` → `"404040"`

**For Financial / Annual Report:** Make these changes to the baseline:
- Remove the top brand bar section
- Remove highlight blocks section
- Remove the bottom brand bar section
- Change color scheme to Financial Green & Gold:
  - Main title color: `"0D1F3C"` → `"1A3C34"`
  - Accent/label color: `"C9A84C"` → `"BFA060"`
  - Divider color: `"C9A84C"` → `"BFA060"`
  - Meta info divider: `"0D1F3C"` → `"1A3C34"`
- Reduce title font size from 36pt to 32pt for a more conservative look

### Fixed Skeleton for Generated WPSJS Code

```js
function createBusinessReportCover() {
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
  doc.PageSetup.TopMargin = 48;
  doc.PageSetup.BottomMargin = 48;
  doc.PageSetup.LeftMargin = 72;
  doc.PageSetup.RightMargin = 72;
  selection.EndOf(6, 0);

  // 2. Define helper functions (addPara / setFont / insertOoxmlPara / insertDivider / addMetaLine)
  // ... paste the five helper functions ...

  // 3. Insert content following the layout rhythm for the chosen report type
  // ...

  // 4. Page break (end of cover)
  selection.InsertBreak(7);

  console.log("✅ Business report cover generated");
}

createBusinessReportCover();
```
