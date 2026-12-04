---
name: table-fill-workflow
description: Generic workflow for filling Word document tables via Office JS (code interpreter) — optimized for heavily merged tables (research grant forms, declaration forms, data tables, etc.)
---

# Word Table Fill — Merged Cells (Office JS)

Filling tables where **apparent column count ≠ true grid column count** due to merged cells.

---

## The Core Problem

`row.cells.items.length` on the first row under-reports columns when that row has wide horizontal merges. The true grid may have many more columns in lower rows. **Never rely on `cells.items.length` for column count.**

`table.getCell(row, col)` always uses the true grid coordinate system. Use it exclusively for both reads and writes.

---

## Workflow

### 1. Read the document first

Use `read_document` (or equivalent) to get visual table dimensions:

```
[T2:23x27]  ← 23 rows, 27 visual columns
```

Set `MAX_COLS` to the visual column count (add a few for safety, e.g. `27 → 30`).

---

### 2. Scan the table

```javascript
function main() {
  return Word.run(async (context) => {
    const TABLE_INDEX = 1; // 0-based
    const MAX_COLS = 30;   // from read_document visual width

    const tables = context.document.body.tables;
    tables.load('items');
    await context.sync();

    const table = tables.items[TABLE_INDEX];
    table.load('rowCount');
    await context.sync();

    for (let r = 0; r < table.rowCount; r++) {
      let line = `Row ${r}: `;
      for (let c = 0; c < MAX_COLS; c++) {
        try {
          const cell = table.getCell(r, c);
          cell.load('value');
          await context.sync();
          const val = (cell.value || '').trim().replace(/\n/g, '|').substring(0, 25);
          if (val || c < 8) line += `(${r},${c})="${val}"  `;
        } catch {
          if (c < 8) line += `(${r},${c})=[MERGE]  `;
        }
      }
      console.log(line);
    }
  });
}
```

**`[MERGE]` means:** that coordinate is inside a merged region (not the anchor). The anchor is the first non-`[MERGE]` cell in reading order for that region — always write to the anchor.

---

### 3. Build the fill map

From scan output, identify label cells and their adjacent value cells:

- **Label cell**: non-empty, contains a field name → **do not overwrite**
- **Value cell**: empty cell immediately after a label → **write here**

Common pattern for multi-field rows:
```
(r,0)=label1  (r,1)=value1  (r,2)=label2  (r,3)=value2  ...
```

For participant/sub-tables, the header row defines columns; data rows start below.

---

### 4. Fill in batches

```javascript
function main() {
  return Word.run(async (context) => {
    const tables = context.document.body.tables;
    tables.load('items');
    await context.sync();
    const table = tables.items[1]; // adjust index

    const fillMap = [
      { row: 0, col: 1, value: 'Project Title' },
      { row: 3, col: 1, value: 'Jane Smith' },
      { row: 3, col: 3, value: 'Female' },
      // ...
    ];

    const BATCH_SIZE = 20;
    for (let i = 0; i < fillMap.length; i += BATCH_SIZE) {
      for (const { row, col, value } of fillMap.slice(i, i + BATCH_SIZE)) {
        const cell = table.getCell(row, col);
        cell.load('value');          // Required: prevents RichApiPropertyNotLoaded
        await context.sync();
        cell.value = value;
      }
      await context.sync();
    }
    console.log(`Done: ${fillMap.length} cells filled.`);
  });
}
```

---

### 5. Verify

Re-scan key rows after filling:

```javascript
for (const r of verifyRows) {
  for (const { row, col, value } of fillMap.filter(e => e.row === r)) {
    const cell = table.getCell(row, col);
    cell.load('value');
    await context.sync();
    const got = (cell.value || '').trim();
    if (got !== value) console.log(`MISMATCH (${row},${col}): expected="${value}" got="${got}"`);
  }
}
```

---

## Multiple Tables

Each table has its own coordinate grid. Scan and fill independently using the table's 0-based index:

```javascript
const configs = [
  { index: 0, fillMap: [...] },
  { index: 1, fillMap: [...] },
];
for (const { index, fillMap } of configs) {
  const table = tables.items[index];
  // fill logic
}
```

---

## Common Errors

| Error | Cause | Fix |
|---|---|---|
| Missing columns in scan | `MAX_COLS` too low | Use visual column count from `read_document` |
| Data lands in wrong cell | Misidentified anchor vs. merged region | Scan again; write only to cells that return a value (not `[MERGE]`) |
| `RichApiPropertyNotLoaded` | `cell.value` accessed without loading | Always `cell.load('value'); await context.sync();` before writing |
| Script timeout | Too many sync calls in large tables | Batch writes in groups of 20 |
| Label overwritten | Wrote to label cell instead of value cell | Check scan output; labels are non-empty; values are empty |
| `getCell` throws out-of-bounds | `MAX_COLS` exceeds true grid width | Reduce `MAX_COLS`; consistent `[MERGE]` at a column means that's the boundary |