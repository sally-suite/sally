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

// ✅ Correct — write all at once via set()
p.set({
  alignment:   Word.Alignment.centered,
  spaceBefore: 12,
  spaceAfter:  12,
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
// ❌ Wrong — body.parentSection.properties is read-only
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

### 4. No Divider Lines

Do NOT generate any divider / separator lines of any kind — no dashes, no OOXML borders, no horizontal rules.
The cover layout uses spacing (spaceBefore / spaceAfter) alone to separate sections.

### 5. Default Parameters: Use Guard Pattern, Not ES6 Defaults

ES6 default parameters (`opts = {}`) may not be supported in all Script Lab environments.

```js
// ❌ Risky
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
setFont(row, `${label}：${value}`, ...);
for (const [label, value] of infoItems) { ... }

// ✅ Safe
setFont(row, item[0] + "：" + item[1], ...);
for (const item of infoItems) { ... }
```

### 7. Entry Point: Wrap in `function main()` + Call Pattern

```js
// ❌ Wrong for Script Lab
(async () => { await Word.run(...); })();

// ✅ Correct
function main() {
  return Word.run(async function (context) {
    ...
  });
}
```

### 8. ⚠️ Inserting Cover at Document Beginning: Anchor + `beforeSelf`

Never call `body.insertParagraph(text, Word.InsertLocation.start)` in a loop —
each call inserts at the very top, reversing the order.

```js
// Step 1: Insert page break at start → pushes existing content to page 2
body.insertBreak(Word.BreakType.page, Word.InsertLocation.start);
await context.sync();

// Step 2: Load paragraphs to get a reference to the anchor
const paragraphs = body.paragraphs;
paragraphs.load("items");
await context.sync();
const anchorPara = paragraphs.items[0]; // ← the page-break paragraph

// Step 3: All cover content uses beforeSelf — written in natural top-to-bottom order
// Step 4: No extra page break needed — the anchor IS the separator
```

---

## Helper Functions (Thesis Cover)

All thesis cover code includes these two helper functions.
`anchorPara` must be in scope before they are called.

### addPara — Insert a Paragraph Before the Anchor

```js
function addPara(text, opts) {
  if (!opts) opts = {};
  const p = anchorPara.insertParagraph(text, Word.InsertLocation.beforeSelf);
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
function setFont(p, text, f) {
  if (!f) f = {};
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

---

## Page Setup Templates

Unit: pt (1 pt = 1/72 inch; 1 cm ≈ 28.35 pt)

| Scenario | topMargin | bottomMargin | leftMargin | rightMargin |
|----------|-----------|--------------|------------|-------------|
| Thesis standard (top/bottom 2.54 cm, left/right 3 cm) | 72 | 72 | 85 | 85 |

---

## Cover Type Selection Guide

| Type | Style Characteristics | Primary Color |
|------|-----------------------|---------------|
| **Undergraduate Thesis** | Clean, pure text layout, no decorative elements | Black / Dark Gray |
| **Master's Thesis** | Moderately formal | Dark Blue `1F3864` |
| **PhD Dissertation** | Most formal, bilingual labels | Dark Blue `1F3864` + Medium Blue `2F5496` |

**Required Fields:**
University name, department, thesis type, title, author name, advisor, major, submission date.

**Layout Rhythm (top → bottom):**
```
Whitespace 48pt
University Name (22–26pt Heiti, bold)
Department (14–16pt Songti)
[larger spaceBefore gap]
Thesis Type Label (18–20pt Heiti, bold)
[English subtitle — PhD/Master's only]
Thesis Title (24–28pt Heiti, bold)
[English Title — PhD only]
Whitespace
Author Info Lines (12–14pt Songti)
[larger spaceBefore gap]
Year & City footer (12pt Songti, gray)
```

**Variations by Degree Level:**

| Feature | Undergraduate | Master's | PhD |
|---------|--------------|----------|-----|
| English type subtitle | None | Optional | Required |
| Font sizes | 2–4 pt smaller | Baseline | Baseline |
| Color scheme | Black / Dark Gray | Academic Blue | Academic Blue (dual-tone) |

---

## Color Schemes

### Academic Blue (Master's / PhD)
```
Primary:   #1F3864  Deep Navy Blue (title)
Secondary: #2F5496  Medium Blue (thesis type label)
Text:      #1F1F1F  Near-Black (body info)
Auxiliary: #7F7F7F  Medium Gray (subtitles, year)
```

### Black & Gray (Undergraduate)
```
Primary:   #000000  Black (title)
Secondary: #333333  Dark Gray (type label, department)
Text:      #1F1F1F  Near-Black (body info)
Auxiliary: #7F7F7F  Medium Gray (year footer)
```

---

## Typography Guidelines

| Usage | Chinese Font | English Font | Size (pt) |
|-------|-------------|--------------|-----------|
| University Name | 黑体 (Heiti) | Calibri Bold | 26 → **22** (undergrad) |
| Department | 宋体 (Songti) | Times New Roman | 16 → **14** (undergrad) |
| Thesis Type Label | 黑体 (Heiti) | Times New Roman | 18–20 → **18** (undergrad) |
| Thesis Title (Chinese) | 黑体 (Heiti) | — | 28 → **24** (undergrad) |
| Thesis Title (English) | — | Times New Roman | 12 (omit for undergrad) |
| Author Info Lines | 宋体 (Songti) | Times New Roman | 14 → **12** (undergrad) |
| Year & City Footer | 宋体 (Songti) | Times New Roman | 12 |

---

## Reference Code

### Fixed Skeleton (Script Lab compatible)

```js
function main() {
  return Word.run(async function (context) {
    const body = context.document.body;

    // 1. Page margins
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    sections.items[0].set({
      pageSetup: { topMargin: 72, bottomMargin: 72, leftMargin: 85, rightMargin: 85 }
    });
    await context.sync();

    // 2. Anchor: push existing content to page 2
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.start);
    await context.sync();
    const paragraphs = body.paragraphs;
    paragraphs.load("items");
    await context.sync();
    const anchorPara = paragraphs.items[0];

    // 3. Helper functions (addPara / setFont) — paste here

    // 4. Cover content in natural top-to-bottom order

    await context.sync();
    console.log("✅ Cover prepended");
  });
}
```

---

### Undergraduate Thesis Cover — Verified Working Example

This is the **canonical reference implementation**. All other cover types should be derived from this.

```javascript
function main() {
  return Word.run(async function (context) {
    const body = context.document.body;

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

    // ── Anchor: push existing content to page 2 ───────────────────────────
    body.insertBreak(Word.BreakType.page, Word.InsertLocation.start);
    await context.sync();

    const paragraphs = body.paragraphs;
    paragraphs.load("items");
    await context.sync();
    const anchorPara = paragraphs.items[0]; // page-break anchor

    // ── Helper: Insert paragraph before anchor ────────────────────────────
    function addPara(text, opts) {
      if (!opts) opts = {};
      const p = anchorPara.insertParagraph(text, Word.InsertLocation.beforeSelf);
      const props = {};
      if (opts.alignment    !== undefined) props.alignment    = opts.alignment;
      if (opts.spaceBefore  !== undefined) props.spaceBefore  = opts.spaceBefore;
      if (opts.spaceAfter   !== undefined) props.spaceAfter   = opts.spaceAfter;
      if (opts.lineSpacing  !== undefined) {
        props.lineSpacingRule = Word.LineSpacingRule.multiple;
        props.lineSpacing     = opts.lineSpacing;
      }
      if (Object.keys(props).length) p.set(props);
      return p;
    }

    // ── Helper: Write text and set font ───────────────────────────────────
    function setFont(p, text, f) {
      if (!f) f = {};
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

    // ════════════════════════════════════════════════════════════
    // Cover Content — Undergraduate
    // Written in natural top-to-bottom order.
    // Sections separated by spaceBefore/spaceAfter — no divider lines.
    // ════════════════════════════════════════════════════════════

    // Top whitespace
    addPara("", { spaceAfter: 48 });

    // University name (22pt Heiti)
    const uniPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 4 });
    setFont(uniPara, "北京大学", { name: "黑体", size: 22, bold: true, color: "000000" });

    // Department (14pt Songti)
    const deptPara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 16 });
    setFont(deptPara, "计算机科学与技术学院", { name: "宋体", size: 14, color: "333333" });

    // Thesis type label (18pt Heiti) — spaceBefore creates section gap
    const typePara = addPara("", { alignment: Word.Alignment.centered, spaceBefore: 32, spaceAfter: 48 });
    setFont(typePara, "本  科  毕  业  论  文", { name: "黑体", size: 18, bold: true, color: "333333" });

    // Chinese thesis title (24pt Heiti)
    const titlePara = addPara("", { alignment: Word.Alignment.centered, spaceAfter: 56 });
    setFont(titlePara, "基于深度学习的自然语言处理研究", { name: "黑体", size: 24, bold: true, color: "000000" });

    // Author info (12pt Songti)
    const infoItems = [
      ["作  者  姓  名", "张  三"],
      ["指导教师姓名", "李教授"],
      ["专          业", "计算机科学与技术"],
      ["论文提交日期", "二〇二六年六月"],
    ];
    for (const item of infoItems) {
      const row = addPara("", { alignment: Word.Alignment.centered, spaceBefore: 5, spaceAfter: 5 });
      setFont(row, item[0] + "：" + item[1], { name: "宋体", size: 12, color: "1F1F1F" });
    }

    // Year & city footer — spaceBefore creates section gap
    const yearPara = addPara("", { alignment: Word.Alignment.centered, spaceBefore: 44, spaceAfter: 0 });
    setFont(yearPara, "二〇二六年六月  ·  北京", { name: "宋体", size: 12, color: "7F7F7F" });

    // ── No extra page break — anchorPara IS the page separator ───────────

    await context.sync();
    console.log("✅ 本科论文封面已成功添加");
  });
}

```

---

### PhD Dissertation Cover — Derived from Verified Pattern

Adapt the undergraduate example above with these changes:

- University name: 26pt, color `1F3864`
- Department: 16pt, color `1F3864`
- Thesis type: `"博  士  学  位  论  文"`, 20pt, color `2F5496`, `spaceBefore: 32`
- Add English subtitle after type: `"Doctor of Philosophy Dissertation"`, Times New Roman 12pt, color `7F7F7F`, `spaceAfter: 48`
- Chinese title: 28pt, color `1F3864`
- Add English title after Chinese title: Times New Roman 12pt, color `404040`, `spaceAfter: 56`
- Author info: 14pt (not 12pt)
- Add research direction row: `["研  究  方  向", "自然语言处理 · 机器学习"]`
- Year footer: `spaceBefore: 44` (same as undergrad)

### Master's Thesis Cover — Derived from Verified Pattern

- Thesis type: `"硕  士  学  位  论  文"`, 20pt, color `2F5496`
- English subtitle (optional): `"Master's Degree Dissertation"`, `spaceAfter: 48`
- Font sizes and Academic Blue colors same as PhD
- No English title after Chinese title (unlike PhD)

---

### How to Adapt for Different Universities / Fields

Only these values need changing — the structure and helpers remain identical:

| Field | Where to change |
|-------|----------------|
| University name | `setFont(uniPara, "YOUR_UNIVERSITY", ...)` |
| Department | `setFont(deptPara, "YOUR_DEPARTMENT", ...)` |
| Thesis title | `setFont(titlePara, "YOUR_TITLE", ...)` |
| Author / advisor / major / date | values in `infoItems` array |
| Footer date & city | `setFont(yearPara, "YOUR_DATE · YOUR_CITY", ...)` |