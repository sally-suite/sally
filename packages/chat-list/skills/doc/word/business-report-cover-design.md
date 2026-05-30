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
// ❌ Wrong — paragraphFormat is a read-only proxy; assigning sub-properties directly throws undefined errors
p.paragraphFormat.spaceBefore = 12;
p.paragraphFormat.spaceAfter  = 12;
p.paragraphFormat.lineSpacingRule = Word.LineSpacingRule.multiple;

// ✅ Correct — spaceBefore/spaceAfter/lineSpacing/lineSpacingRule/alignment
//           are all direct properties of Paragraph; write them all at once via set()
p.set({
  alignment:        Word.Alignment.centered,
  spaceBefore:      12,
  spaceAfter:       12,
  lineSpacingRule:  Word.LineSpacingRule.multiple,
  lineSpacing:      1.5,
});
```

### 2. Font Properties: Use `range.font.set({})`

```js
// ❌ Wrong
range.font.name = "Calibri";
range.font.size = 14;

// ✅ Correct
range.font.set({ name: "Calibri", size: 14, bold: true, color: "0D1F3C" });
```

### 3. Page Margins: Via `sections.items[0].set({ pageSetup: {...} })`

```js
// ❌ Wrong — body.parentSection.properties is a read-only object
const pageSetup = body.parentSection.properties;
pageSetup.topMargin = 48;  // throws error

// ✅ Correct
const sections = context.document.sections;
sections.load("items");
await context.sync();
sections.items[0].set({
  pageSetup: { topMargin: 48, bottomMargin: 48, leftMargin: 72, rightMargin: 72 }
});
await context.sync();
```

### 4. Paragraph Background Color, Exact Line Height, Borders: Must Use OOXML Injection

The Word JS API does not support setting paragraph background colors or paragraph borders via JS objects directly.
You must use `body.insertOoxml(ooxmlString, Word.InsertLocation.end)` to inject OOXML.
See the `insertOoxmlPara` and `insertDivider` helper functions below.

### 5. Overall Structure: Clear + Sync First → Set Page Margins + Sync → Write Content → Final Sync

```js
await Word.run(async (context) => {
  const body = context.document.body;
  body.clear();
  await context.sync();          // ← Must sync here

  // Set page margins
  const sections = context.document.sections;
  sections.load("items");
  await context.sync();          // ← Must sync after load
  sections.items[0].set({ pageSetup: { ... } });
  await context.sync();          // ← Sync after set

  // Insert content... (can batch; one final sync)
  await context.sync();
});
```

---

## Helper Functions (Business Report Cover)

All business report cover code should include the following four helper functions; call them as needed.

### addPara — Insert a Normal Paragraph

```js
function addPara(text, opts = {}) {
  const p = body.insertParagraph(text, Word.InsertLocation.end);
  const props = {};
  if (opts.alignment   !== undefined) props.alignment        = opts.alignment;
  if (opts.spaceBefore !== undefined) props.spaceBefore      = opts.spaceBefore;
  if (opts.spaceAfter  !== undefined) props.spaceAfter       = opts.spaceAfter;
  if (opts.lineSpacing !== undefined) {
    props.lineSpacingRule = Word.LineSpacingRule.multiple;
    props.lineSpacing     = opts.lineSpacing;
  }
  if (Object.keys(props).length) p.set(props);
  return p;
}
```

### setFont — Write Text into a Paragraph and Set Font

```js
function setFont(p, text, f = {}) {
  const r = p.insertText(text, Word.InsertLocation.replace);
  const fp = {};
  if (f.name)              fp.name   = f.name;
  if (f.size)              fp.size   = f.size;
  if (f.bold  !== undefined) fp.bold = f.bold;
  if (f.color)             fp.color  = f.color;
  if (f.italic !== undefined) fp.italic = f.italic;
  if (Object.keys(fp).length) r.font.set(fp);
  return r;
}
```

### insertOoxmlPara — Paragraph with Background Color / Exact Line Height (OOXML)

Use for: brand color bars, highlight blocks, any paragraph that needs a background color.

```js
function insertOoxmlPara(text, opts = {}) {
  const {
    bgColor = null,                   // 6-digit hex, no #
    fontName = "微软雅黑", fontSize = 11,
    fontColor = "000000", bold = false, italic = false,
    alignment = "left",               // "left" | "center" | "right"
    beforeTwips = 0, afterTwips = 0,  // spacing (1pt = 20twips)
    lineHeightTwips = null,           // exact line height (twips), null = auto
    leftIndentTwips = 0,
  } = opts;

  const jcVal      = alignment === "center" ? "center" : alignment === "right" ? "right" : "left";
  const shadingXml = bgColor ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgColor}"/>` : "";
  const spacingAttr = lineHeightTwips
    ? `w:before="${beforeTwips}" w:after="${afterTwips}" w:line="${lineHeightTwips}" w:lineRule="exact"`
    : `w:before="${beforeTwips}" w:after="${afterTwips}"`;
  const indXml    = leftIndentTwips ? `<w:ind w:left="${leftIndentTwips}"/>` : "";
  const boldXml   = bold   ? "<w:b/>"  : "";
  const italicXml = italic ? "<w:i/>"  : "";
  const szVal     = fontSize * 2;
  const escaped   = text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

  const ooxml = `
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
  <pkg:part pkg:name="/_rels/.rels"
    pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1"
          Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
          Target="word/document.xml"/>
      </Relationships>
    </pkg:xmlData>
  </pkg:part>
  <pkg:part pkg:name="/word/document.xml"
    pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
    <pkg:xmlData>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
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
              <w:t xml:space="preserve">${escaped}</w:t>
            </w:r>
          </w:p>
        </w:body>
      </w:document>
    </pkg:xmlData>
  </pkg:part>
</pkg:package>`;
  body.insertOoxml(ooxml, Word.InsertLocation.end);
}
```

### insertDivider — Divider Paragraph with Bottom Border (OOXML)

```js
function insertDivider(color, szEighthPt, beforePt, afterPt) {
  // szEighthPt: line width (1/8 pt), recommended 4–12; beforePt/afterPt in pt
  const ooxml = `
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
  <pkg:part pkg:name="/_rels/.rels"
    pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1"
          Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
          Target="word/document.xml"/>
      </Relationships>
    </pkg:xmlData>
  </pkg:part>
  <pkg:part pkg:name="/word/document.xml"
    pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
    <pkg:xmlData>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:pPr>
              <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
              <w:pBdr>
                <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
              </w:pBdr>
            </w:pPr>
          </w:p>
        </w:body>
      </w:document>
    </pkg:xmlData>
  </pkg:part>
</pkg:package>`;
  body.insertOoxml(ooxml, Word.InsertLocation.end);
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
```
Primary:   #0D1F3C  Deep Navy (brand bar, main title)
Accent:    #C9A84C  Muted Gold (dividers, labels, brand name)
Light Gold:#E8D48B  Light Gold (brand text on dark backgrounds)
Block:     #EEF2F8  Light Blue-Gray (highlight background)
Text:      #595959  Deep Gray (subtitles)
```

### Modern Orange & Blue (Industry Reports)
```
Primary:   #1B3A6B  Dark Blue (main title, dividers)
Accent:    #E07B3C  Orange (labels, highlights)
Block:     #FFF4ED  Light Orange (highlight background)
Text:      #2D2D2D  Near-Black (body text)
```

### Financial Green & Gold (Annual Reports)
```
Primary:   #1A3C34  Dark Green (main title, dividers)
Accent:    #BFA060  Matte Gold (labels, subtle accents)
Block:     #F2F0EA  Off-White (highlight background, if used)
Text:      #2D2D2D  Near-Black (body text)
```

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

### Strategic Analysis / Consulting Report Cover (Full Example)

```javascript
/**
 * Business Report Cover Generator - Office JavaScript API
 * Fixed: All paragraph properties written via p.set({}), never accessing paragraphFormat sub-properties
 *        Paragraph shading uses OOXML injection to avoid shading API compatibility issues
 */
async function createBusinessReportCover() {
  await Word.run(async (context) => {
    const body = context.document.body;
    body.clear();
    await context.sync();

    // ── Page Margins ──────────────────────────────────────────────────────
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({
      pageSetup: {
        topMargin: 48, bottomMargin: 48,
        leftMargin: 72, rightMargin: 72,
      }
    });
    await context.sync();

    // ── Helper: Insert paragraph; write properties via p.set() ────────────
    function addPara(text, opts = {}) {
      const p = body.insertParagraph(text, Word.InsertLocation.end);
      const props = {};
      if (opts.alignment   !== undefined) props.alignment        = opts.alignment;
      if (opts.spaceBefore !== undefined) props.spaceBefore      = opts.spaceBefore;
      if (opts.spaceAfter  !== undefined) props.spaceAfter       = opts.spaceAfter;
      if (opts.lineSpacing !== undefined) {
        props.lineSpacingRule = Word.LineSpacingRule.multiple;
        props.lineSpacing     = opts.lineSpacing;
      }
      if (Object.keys(props).length) p.set(props);
      return p;
    }

    // ── Helper: Set font ──────────────────────────────────────────────────
    function setFont(p, text, f = {}) {
      const r = p.insertText(text, Word.InsertLocation.replace);
      const fp = {};
      if (f.name)              fp.name   = f.name;
      if (f.size)              fp.size   = f.size;
      if (f.bold  !== undefined) fp.bold = f.bold;
      if (f.color)             fp.color  = f.color;
      if (f.italic !== undefined) fp.italic = f.italic;
      if (Object.keys(fp).length) r.font.set(fp);
      return r;
    }

    // ── Helper: OOXML paragraph (supports background color + font + exact line height) ─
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

      const ooxml = `
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
  <pkg:part pkg:name="/_rels/.rels"
    pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1"
          Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
          Target="word/document.xml"/>
      </Relationships>
    </pkg:xmlData>
  </pkg:part>
  <pkg:part pkg:name="/word/document.xml"
    pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
    <pkg:xmlData>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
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
          </w:p>
        </w:body>
      </w:document>
    </pkg:xmlData>
  </pkg:part>
</pkg:package>`;
      body.insertOoxml(ooxml, Word.InsertLocation.end);
    }

    // ── Helper: Divider paragraph with bottom border ──────────────────────
    function insertDivider(color, szEighthPt, beforePt, afterPt) {
      const ooxml = `
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
  <pkg:part pkg:name="/_rels/.rels"
    pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1"
          Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
          Target="word/document.xml"/>
      </Relationships>
    </pkg:xmlData>
  </pkg:part>
  <pkg:part pkg:name="/word/document.xml"
    pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
    <pkg:xmlData>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:pPr>
              <w:spacing w:before="${beforePt * 20}" w:after="${afterPt * 20}"/>
              <w:pBdr>
                <w:bottom w:val="single" w:sz="${szEighthPt}" w:space="1" w:color="${color}"/>
              </w:pBdr>
            </w:pPr>
          </w:p>
        </w:body>
      </w:document>
    </pkg:xmlData>
  </pkg:part>
</pkg:package>`;
      body.insertOoxml(ooxml, Word.InsertLocation.end);
    }

    // ════════════════════════════════════════════════════════════
    // Cover Content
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

    // Meta info lines
    const metaItems = [
      ["发布机构", "NOVA Consulting Group  战略研究院"],
      ["报告日期", "2025 年 6 月"],
      ["保密等级", "内部使用  |  未经授权禁止转发"],
    ];
    for (const [k, v] of metaItems) {
      const mPara = addPara("", { spaceBefore: 5, spaceAfter: 5 });
      // Write label first (bold)
      const labelRange = mPara.insertText(`${k}：`, Word.InsertLocation.replace);
      labelRange.font.set({ name: "微软雅黑", size: 10, bold: true, color: "404040" });
      // Append value
      const valRange = mPara.insertText(v, Word.InsertLocation.end);
      valRange.font.set({ name: "微软雅黑", size: 10, bold: false, color: "595959" });
    }

    // ── Bottom brand bars ─────────────────────────────────────────────────
    insertOoxmlPara("", {
      bgColor: "0D1F3C",
      lineHeightTwips: 400,
      beforeTwips: 480, afterTwips: 0,
    });
    insertOoxmlPara("", {
      bgColor: "C9A84C",
      lineHeightTwips: 120,
      beforeTwips: 0, afterTwips: 0,
    });

    // Page break
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.end);

    await context.sync();
    console.log("✅ Business report cover generated");
  });
}

createBusinessReportCover().catch(console.error);
```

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

### Fixed Skeleton for Generated Code

```js
async function createBusinessReportCover() {
  await Word.run(async (context) => {
    const body = context.document.body;
    body.clear();
    await context.sync();

    // 1. Page margins — business report standard
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({ pageSetup: { topMargin:48, bottomMargin:48, leftMargin:72, rightMargin:72 } });
    await context.sync();

    // 2. Define helper functions (addPara / setFont / insertOoxmlPara / insertDivider)
    // ... paste the four helper functions ...

    // 3. Insert content following the layout rhythm for the chosen report type
    // ...

    // 4. Page break (end of cover)
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.end);

    await context.sync();
    console.log("✅ Business report cover generated");
  });
}

createBusinessReportCover().catch(console.error);
```
