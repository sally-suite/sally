---
name: thesis-cover-design
description: >
  Generate professional academic thesis cover pages in Word using the Office JavaScript API.
  Use this skill when the user asks to create a thesis cover, dissertation cover, degree thesis cover,
  or mentions undergraduate thesis, master's thesis, PhD dissertation, graduation thesis cover in Word.
  Even if the user simply says "make me a thesis cover" or "generate thesis cover code", this skill should be triggered.
  This skill outputs complete JS code that runs directly in Script Lab or a Word add-in — no task pane UI required.
---

# Thesis Cover Design Skill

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
range.font.name = "黑体";
range.font.size = 14;

// ✅ Correct
range.font.set({ name: "黑体", size: 14, bold: true, color: "1F3864" });
```

### 3. Page Margins: Via `sections.items[0].set({ pageSetup: {...} })`

```js
// ❌ Wrong — body.parentSection.properties is a read-only object
const pageSetup = body.parentSection.properties;
pageSetup.topMargin = 72;  // throws error

// ✅ Correct
const sections = context.document.sections;
sections.load("items");
await context.sync();
sections.items[0].set({
  pageSetup: { topMargin: 72, bottomMargin: 72, leftMargin: 85, rightMargin: 85 }
});
await context.sync();
```

### 4. Paragraph Borders (Dividers): Must Use OOXML Injection

The Word JS API does not support setting paragraph borders via JS objects directly.
You must use `body.insertOoxml(ooxmlString, Word.InsertLocation.end)` to inject OOXML.
See the `insertDivider` helper function below.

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

## Helper Functions (Thesis Cover)

All thesis cover code should include the following three helper functions; call them as needed.

### addPara — Insert a Normal Paragraph

```js
function addPara(text, opts = {}) {
  const p = body.insertParagraph(text, Word.InsertLocation.end);
  const props = {};
  if (opts.alignment   !== undefined) props.alignment       = opts.alignment;
  if (opts.spaceBefore !== undefined) props.spaceBefore     = opts.spaceBefore;
  if (opts.spaceAfter  !== undefined) props.spaceAfter      = opts.spaceAfter;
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

### insertDivider — Divider Paragraph with Bottom Border (OOXML)

```js
function insertDivider(color, szEighthPt, beforePt, afterPt) {
  // szEighthPt: line width (1/8 pt), recommended 8–16; beforePt/afterPt in pt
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
```
Primary:   #1F3864  Deep Navy Blue (title, dividers)
Secondary: #2F5496  Medium Blue (thesis type label)
Text:      #1F1F1F  Near-Black (body info)
Auxiliary: #7F7F7F  Medium Gray (subtitles, year)
```

### Black & Gray (Undergraduate — Simplified)
```
Primary:   #000000  Black (title)
Secondary: #333333  Dark Gray (type label)
Text:      #1F1F1F  Near-Black (body info)
Auxiliary: #7F7F7F  Medium Gray (subtitles, year)
Divider:   #333333  Dark Gray (divider lines)
```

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

### Undergraduate Thesis Cover (Full Example)

```javascript
/**
 * Undergraduate Thesis Cover Generator - Office JavaScript API
 * Style: Black & Gray color scheme, single divider, no English subtitle, smaller font sizes
 */
async function createUndergraduateCover() {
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
        topMargin: 72, bottomMargin: 72,
        leftMargin: 85, rightMargin: 85,
      }
    });
    await context.sync();

    // ── Helper: Insert paragraph ──────────────────────────────────────────
    function addPara(text, opts = {}) {
      const p = body.insertParagraph(text, Word.InsertLocation.end);
      const props = {};
      if (opts.alignment   !== undefined) props.alignment       = opts.alignment;
      if (opts.spaceBefore !== undefined) props.spaceBefore     = opts.spaceBefore;
      if (opts.spaceAfter  !== undefined) props.spaceAfter      = opts.spaceAfter;
      if (opts.lineSpacing !== undefined) {
        props.lineSpacingRule = Word.LineSpacingRule.multiple;
        props.lineSpacing     = opts.lineSpacing;
      }
      if (Object.keys(props).length) p.set(props);
      return p;
    }

    // ── Helper: Write text and set font ───────────────────────────────────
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

    // ── Helper: Divider line via OOXML ────────────────────────────────────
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
              <w:jc w:val="center"/>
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
    // Cover Content — Undergraduate
    // Color scheme: Black & Gray (no blue)
    // Font sizes: 2–4pt smaller than PhD baseline
    // Dividers: single only
    // English type subtitle: omitted
    // ════════════════════════════════════════════════════════════

    // Top whitespace
    addPara("", { spaceAfter: 48 });

    // University name (22pt, reduced from PhD's 26pt)
    const uniPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 4 });
    setFont(uniPara, "北京大学", { name: "黑体", size: 22, bold: true, color: "000000" });

    // Department (14pt, reduced from PhD's 16pt)
    const deptPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 16 });
    setFont(deptPara, "计算机科学与技术学院", { name: "宋体", size: 14, color: "333333" });

    // Single divider — dark gray
    insertDivider("333333", 10, 4, 32);

    // Thesis type label (18pt, no English subtitle)
    const typePara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 48 });
    setFont(typePara, "本  科  毕  业  论  文", { name: "黑体", size: 18, bold: true, color: "333333" });

    // Chinese thesis title (24pt, reduced from PhD's 28pt)
    const titlePara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 56 });
    setFont(titlePara, "基于深度学习的自然语言处理研究", { name: "黑体", size: 24, bold: true, color: "000000" });

    // Author info (12pt, reduced from PhD's 14pt; no English subtitle row)
    const infoItems = [
      ["作  者  姓  名", "张  三"],
      ["指导教师姓名", "李教授"],
      ["专          业", "计算机科学与技术"],
      ["论文提交日期", "二〇二五年六月"],
    ];
    for (const [label, value] of infoItems) {
      const row = addPara("", { alignment: Word.Alignment.centered, spaceBefore: 5, spaceAfter: 5 });
      setFont(row, `${label}：${value}`, { name: "宋体", size: 12, color: "1F1F1F" });
    }

    // Single lower divider
    insertDivider("333333", 10, 44, 12);

    // Year & city footer
    const yearPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 0 });
    setFont(yearPara, "二〇二五年六月  ·  北京", { name: "宋体", size: 12, color: "7F7F7F" });

    // Page break
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.end);

    await context.sync();
    console.log("✅ Undergraduate thesis cover generated");
  });
}

createUndergraduateCover().catch(console.error);
```

---

### PhD Dissertation Cover (Full Example)

```javascript
/**
 * Thesis Cover Generator - Office JavaScript API
 * Fixed: All paragraph properties written via p.set({}), never accessing paragraphFormat sub-properties
 */
async function createThesisCover() {
  await Word.run(async (context) => {
    const body = context.document.body;
    body.clear();
    await context.sync();

    // ── Page Margins (set via first section) ──────────────────────────────
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({
      pageSetup: {
        topMargin: 72, bottomMargin: 72,
        leftMargin: 85, rightMargin: 85,
      }
    });
    await context.sync();

    // ── Helper: Insert paragraph; all properties written at once via p.set() ─
    function addPara(text, opts = {}) {
      const p = body.insertParagraph(text, Word.InsertLocation.end);
      const props = {};
      if (opts.alignment    !== undefined) props.alignment        = opts.alignment;
      if (opts.spaceBefore  !== undefined) props.spaceBefore      = opts.spaceBefore;
      if (opts.spaceAfter   !== undefined) props.spaceAfter       = opts.spaceAfter;
      if (opts.lineSpacing  !== undefined) {
        props.lineSpacingRule = Word.LineSpacingRule.multiple;
        props.lineSpacing     = opts.lineSpacing;
      }
      if (Object.keys(props).length) p.set(props);
      return p;
    }

    // ── Helper: Write text into a paragraph and set font ──────────────────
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

    // ── Helper: Insert divider paragraph with bottom border via OOXML ─────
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
              <w:jc w:val="center"/>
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

    // Top whitespace
    addPara("", { spaceAfter: 48 });

    // University name
    const uniPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 4 });
    setFont(uniPara, "北京大学", { name: "黑体", size: 26, bold: true, color: "1F3864" });

    // Department
    const deptPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 16 });
    setFont(deptPara, "计算机科学与技术学院", { name: "宋体", size: 16, color: "1F3864" });

    // Upper divider
    insertDivider("1F3864", 12, 4, 32);

    // Thesis type
    const typePara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 6 });
    setFont(typePara, "博  士  学  位  论  文", { name: "黑体", size: 20, bold: true, color: "2F5496" });

    // English type subtitle
    const typeEnPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 48 });
    setFont(typeEnPara, "Doctor of Philosophy Dissertation", { name: "Times New Roman", size: 12, color: "7F7F7F" });

    // Chinese thesis title
    const titlePara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 8 });
    setFont(titlePara, "基于深度学习的自然语言处理研究", { name: "黑体", size: 28, bold: true, color: "1F3864" });

    // English thesis title
    const titleEnPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 56 });
    setFont(titleEnPara, "Research on Natural Language Processing Based on Deep Learning",
      { name: "Times New Roman", size: 12, color: "404040" });

    // Author info
    const infoItems = [
      ["作  者  姓  名", "张  三"],
      ["导  师  姓  名", "李教授"],
      ["专        业", "计算机科学与技术"],
      ["研  究  方  向", "自然语言处理 · 机器学习"],
      ["论文提交日期", "二〇二五年六月"],
    ];
    for (const [label, value] of infoItems) {
      const row = addPara("", { alignment: Word.Alignment.centered, spaceBefore: 5, spaceAfter: 5 });
      setFont(row, `${label}：${value}`, { name: "宋体", size: 14, color: "1F1F1F" });
    }

    // Lower divider
    insertDivider("1F3864", 12, 44, 12);

    // Year
    const yearPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 0 });
    setFont(yearPara, "二〇二五年六月  ·  北京", { name: "宋体", size: 12, color: "7F7F7F" });

    // Page break
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.end);

    await context.sync();
    console.log("✅ Thesis cover generated");
  });
}

createThesisCover().catch(console.error);
```

---

### How to Adapt for Master's Thesis

Master's differs from PhD in only a few places; no separate full example is needed:

- Change thesis type text: `"硕  士  学  位  论  文"`
- Change English subtitle (optional): `"Master's Degree Dissertation"`
- Remove the **upper** `insertDivider` call (keep only the lower one)
- Keep font sizes and Academic Blue color scheme identical to PhD

### Fixed Skeleton for Generated Code

```js
async function createThesisCover() {
  await Word.run(async (context) => {
    const body = context.document.body;
    body.clear();
    await context.sync();

    // 1. Page margins — thesis standard
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({ pageSetup: { topMargin:72, bottomMargin:72, leftMargin:85, rightMargin:85 } });
    await context.sync();

    // 2. Define helper functions (addPara / setFont / insertDivider)
    // ... paste the three helper functions ...

    // 3. Insert content following the layout rhythm
    // ...

    // 4. Page break (end of cover)
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.end);

    await context.sync();
    console.log("✅ Thesis cover generated");
  });
}

createThesisCover().catch(console.error);
```