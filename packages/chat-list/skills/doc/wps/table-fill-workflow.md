---
name: table-fill-workflow
description: Generic workflow for filling Word document tables via WPS JS API (WPS Add-in / code interpreter)
---

# Word Table Fill Workflow — WPS JS

A step-by-step process for reliably filling tables in WPS Word documents using the WPS JS API. Always follow the **scan → analyze → fill** order.

---

## Core Principles

1. **Scan before writing** — Always scan the target table first to get the actual cell structure. Never assume column layout from visual appearance.
2. **Merged cell trap** — WPS JS `table.Cell(row, col)` uses **1-based physical indices**, not logical column positions. Vertically merged continuation cells (`[MERGE:V]`) are invisible to `Cell()` — they are skipped entirely. Scanning the OOXML reveals the true logical → physical mapping.
3. **Preserve labels** — Only write to data/value cells. Never overwrite header or field-label cells.
4. **Use realistic test data** — When filling for testing purposes, use plausible placeholder values and clearly label them as test data.

---

## Step 1 — Scan the Table Structure

WPS JS does not expose a direct `.cells` collection per row. To get cell text by visual row, iterate `Paragraphs` and use `Information(12)` to filter, **or** use the OOXML path to read grid structure. The simplest approach for scanning is to iterate `table.Rows` and `table.Cell()`.

**Template — scan by table index (1-based):**

```javascript
function main() {
  try {
    const TABLE_INDEX = 1; // ← 1-based: 1 = first table, 2 = second, ...

    const doc = window.Application.ActiveDocument;
    const table = doc.Tables.Item(TABLE_INDEX);

    const rowCount = table.Rows.Count;
    const colCount = table.Columns.Count; // total logical columns (includes merged)

    console.log(`=== Table[${TABLE_INDEX}] — ${rowCount} rows, ${colCount} logical cols ===`);

    for (let r = 1; r <= rowCount; r++) {
      let line = `Row ${r - 1} (r${r}): `;
      for (let c = 1; c <= colCount; c++) {
        try {
          const cell = table.Cell(r, c);
          const text = (cell.Range.Text || '')
            .replace(/[\r\x07]/g, '')
            .trim()
            .substring(0, 30);
          line += `[c${c}]="${text}"  `;
        } catch {
          // Cell() throws when (r,c) is inside a merged continuation — mark it
          line += `[c${c}]=[MERGE:V]  `;
        }
      }
      console.log(line);
    }

    console.log('--- Scan complete ---');
  } catch (e) {
    console.error(e.message);
  }
}
```

> **Why `Cell()` throws on merged cells:** In WPS JS, `table.Cell(r, c)` uses the physical grid. When a cell spans multiple rows (vertical merge), calling `Cell()` on the continuation row/col throws an error. Catching that error is how you detect `[MERGE:V]` slots during scanning.

---

## Step 2 — Analyze Cell Index Mapping

Examine the scan output to determine which `(row, col)` pair maps to which field.

### Case A — No merged cells

```
Row 0 (r1): [c1]="Name"  [c2]="Date"  [c3]="Category"  [c4]="Status"
Row 1 (r2): [c1]=""      [c2]=""      [c3]=""           [c4]=""
→ Direct mapping: Cell(r,1)=Name, Cell(r,2)=Date, Cell(r,3)=Category, Cell(r,4)=Status
```

### Case B — Vertical merge in first column

```
Row 0 (r1): [c1]="Section"  [c2]="Name"  [c3]="Role"  [c4]="Notes"
Row 1 (r2): [c1]=[MERGE:V]  [c2]=""      [c3]=""      [c4]=""
Row 2 (r3): [c1]=[MERGE:V]  [c2]=""      [c3]=""      [c4]=""
→ For data rows r2, r3: skip c1 (MERGE:V), write to Cell(r,2), Cell(r,3), Cell(r,4)
```

### Case C — Vertical merge + horizontal span

```
Row 0 (r1): [c1]="Group"   [c2]="Sub"   [c3]=[MERGE:V]  [c4]="Owner"
Row 1 (r2): [c1]=[MERGE:V] [c2]=""      [c3]=[MERGE:V]  [c4]=""
→ For data rows: write to Cell(r,2) and Cell(r,4) only; c1 and c3 are always merged
```

### Decision rules

| Observation | Interpretation |
|---|---|
| All `Cell(r,c)` calls succeed | No vertical merges; map all columns directly |
| `Cell(r,c)` throws for column c | That slot is a vertical-merge continuation; skip it |
| `Cell(r,c).Range.Text` is empty but call succeeds | Horizontal merge start or empty data cell; check header row to distinguish |

---

## Step 3 — Fill the Table

Write values directly via `cell.Range.Text = '...'`. No `load`/`sync` needed — WPS JS is synchronous.

**Template — generic fill loop:**

```javascript
function main() {
  try {
    const TABLE_INDEX  = 1; // ← 1-based table index
    const HEADER_ROWS  = 1; // ← number of rows to skip (labels/headers)

    // Column map: logical field name → physical column index (1-based)
    // Determine these from Step 2 scan output.
    const COL = {
      field0: 1,
      field1: 2,
      field2: 3,
      // Add more columns as needed ...
    };

    // Columns to skip entirely (vertical merge continuations from scan)
    const SKIP_COLS = new Set([]); // e.g. new Set([1]) if c1 is always [MERGE:V]

    const doc = window.Application.ActiveDocument;
    const table = doc.Tables.Item(TABLE_INDEX);
    const rowCount = table.Rows.Count;

    // --- Define your data ---
    const data = [
      { field0: 'Value A', field1: 'Value B', field2: 'Value C' },
      { field0: 'Value D', field1: 'Value E', field2: 'Value F' },
      // Add more rows as needed ...
    ];

    window.Application.ScreenUpdating = false;

    for (let i = 0; i < data.length; i++) {
      const r = HEADER_ROWS + 1 + i; // convert to 1-based row index
      if (r > rowCount) break;       // safety: don't exceed table bounds

      const d = data[i];
      for (const [field, col] of Object.entries(COL)) {
        if (SKIP_COLS.has(col)) continue;
        try {
          table.Cell(r, col).Range.Text = d[field] ?? '';
        } catch {
          // Cell threw — this slot is a merge continuation, skip silently
        }
      }
    }

    window.Application.ScreenUpdating = true;
    console.log(`Filled ${data.length} row(s) starting at table row ${HEADER_ROWS + 1}.`);
  } catch (e) {
    window.Application.ScreenUpdating = true;
    console.error(e.message);
  }
}
```

---

## Complete Example — Vertical Merge in First Column

**Scan result:**
```
Row 0 (r1): [c1]="Participants"  [c2]="Name"  [c3]="Role"  [c4]="Department"  [c5]="Notes"
Row 1 (r2): [c1]=[MERGE:V]       [c2]=""      [c3]=""      [c4]=""            [c5]=""
Row 2 (r3): [c1]=[MERGE:V]       [c2]=""      [c3]=""      [c4]=""            [c5]=""
```

**Analysis:** Column 1 ("Participants") is vertically merged across all data rows. Data rows use columns 2–5.

**Fill code:**

```javascript
function main() {
  try {
    const doc = window.Application.ActiveDocument;
    const table = doc.Tables.Item(1);

    const data = [
      { name: 'Alice Chen',   role: 'Lead Researcher', dept: 'Engineering',  notes: '' },
      { name: 'Bob Martinez', role: 'Data Analyst',    dept: 'Data Science', notes: '' },
    ];

    window.Application.ScreenUpdating = false;

    for (let i = 0; i < data.length; i++) {
      const r = 2 + i; // skip header row 1; data starts at r2 (1-based)
      const d = data[i];

      // c1 is [MERGE:V] — skip it
      table.Cell(r, 2).Range.Text = d.name;
      table.Cell(r, 3).Range.Text = d.role;
      table.Cell(r, 4).Range.Text = d.dept;
      table.Cell(r, 5).Range.Text = d.notes;
    }

    window.Application.ScreenUpdating = true;
    console.log('Done.');
  } catch (e) {
    window.Application.ScreenUpdating = true;
    console.error(e.message);
  }
}
```

---

## Handling Large Tables (> 50 rows)

WPS JS is synchronous so there is no `context.sync()` timeout risk, but `ScreenUpdating` should stay `false` for the whole batch to avoid visible flicker:

```javascript
function main() {
  try {
    const doc = window.Application.ActiveDocument;
    const table = doc.Tables.Item(1);
    const rowCount = table.Rows.Count;

    window.Application.ScreenUpdating = false;

    const BATCH_SIZE  = 50;
    const HEADER_ROWS = 1;

    for (let i = 0; i < data.length; i += BATCH_SIZE) {
      const slice = data.slice(i, i + BATCH_SIZE);
      for (let j = 0; j < slice.length; j++) {
        const r = HEADER_ROWS + 1 + i + j;
        if (r > rowCount) break;
        table.Cell(r, 1).Range.Text = slice[j].field0;
        table.Cell(r, 2).Range.Text = slice[j].field1;
        // ... more columns
      }
      console.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1} done.`);
    }

    window.Application.ScreenUpdating = true;
  } catch (e) {
    window.Application.ScreenUpdating = true;
    console.error(e.message);
  }
}
```

---

## Filling Multiple Tables

```javascript
function main() {
  try {
    const doc = window.Application.ActiveDocument;
    window.Application.ScreenUpdating = false;

    const configs = [
      {
        tableIndex: 1,
        headerRows: 1,
        col: { name: 2, role: 3 },
        skipCols: new Set([1]),
        data: [{ name: 'Alice', role: 'Engineer' }],
      },
      {
        tableIndex: 2,
        headerRows: 1,
        col: { title: 1, date: 2, status: 3 },
        skipCols: new Set(),
        data: [{ title: 'Report', date: '2025-01', status: 'Done' }],
      },
    ];

    for (const cfg of configs) {
      const table = doc.Tables.Item(cfg.tableIndex);
      const rowCount = table.Rows.Count;

      for (let i = 0; i < cfg.data.length; i++) {
        const r = cfg.headerRows + 1 + i;
        if (r > rowCount) break;
        const d = cfg.data[i];
        for (const [field, col] of Object.entries(cfg.col)) {
          if (cfg.skipCols.has(col)) continue;
          try { table.Cell(r, col).Range.Text = d[field] ?? ''; } catch {}
        }
      }
      console.log(`Table ${cfg.tableIndex} filled.`);
    }

    window.Application.ScreenUpdating = true;
  } catch (e) {
    window.Application.ScreenUpdating = true;
    console.error(e.message);
  }
}
```

---

## Read Cell Content (for Verification)

```javascript
function main() {
  try {
    const doc = window.Application.ActiveDocument;
    const table = doc.Tables.Item(1); // ← change index

    const TARGET_ROWS = [1, 2, 3]; // ← 1-based rows to inspect
    const COL_COUNT   = table.Columns.Count;

    for (const r of TARGET_ROWS) {
      let line = `Row ${r}: `;
      for (let c = 1; c <= COL_COUNT; c++) {
        try {
          const text = (table.Cell(r, c).Range.Text || '')
            .replace(/[\r\x07]/g, '').trim().substring(0, 20);
          line += `[c${c}]="${text}"  `;
        } catch {
          line += `[c${c}]=[MERGE:V]  `;
        }
      }
      console.log(line);
    }
  } catch (e) {
    console.error(e.message);
  }
}
```

---

## Quick Reference

| Situation | Action |
|---|---|
| All `Cell(r,c)` succeed | Map columns directly; no skipping needed |
| `Cell(r,c)` throws for column c | That slot is `[MERGE:V]`; skip in data loop |
| Need to write rich/formatted content | Use `cell.Range.InsertXML(ooxml)` instead of `.Range.Text` |
| Table has > 50 rows | Keep `ScreenUpdating = false` for whole batch |
| Multiple tables | Loop over a config array; handle each table independently |
| Data lands in wrong columns | Re-run scan; verify 1-based `Cell(r,c)` indices match your `COL` map |

---

## Common Errors

| Error | Cause | Fix |
|---|---|---|
| `Cell is not valid` / `Cell()` throws | `(r,c)` hits a vertical-merge continuation slot | Catch the exception; skip that column |
| Data written to wrong columns | Off-by-one: WPS uses 1-based indices | Double-check `TABLE_INDEX`, `r`, and `col` are all 1-based |
| Header labels overwritten | `HEADER_ROWS` set too low | Confirm with scan output which row is the first empty data row |
| Screen flickers during fill | `ScreenUpdating` not set | Wrap fill loop with `ScreenUpdating = false` / `true` |
| Text contains `\r` or `\x07` | WPS appends paragraph/cell markers to `Range.Text` | Always strip with `.replace(/[\r\x07]/g, '').trim()` when reading |

---

## API Rules (WPS JS)

- **All indices are 1-based** — `doc.Tables.Item(1)` is the first table; `table.Cell(1, 1)` is the top-left cell.
- **`Range.Text` strips on read** — Always `.replace(/[\r\x07]/g, '').trim()` when reading cell text; WPS appends a paragraph mark (`\r`) and a cell end marker (`\x07`).
- **`Range.Text = '...'` on write** — Replaces all content in the cell with plain text. Use `Range.InsertXML(ooxml)` for formatted/rich content.
- **`Cell()` throws on merged continuations** — Use a `try/catch` to detect `[MERGE:V]` slots.
- **`ScreenUpdating`** — Set to `false` before a multi-row fill loop; always restore to `true` in a `finally` or catch block.
- **`table.Rows.Count` / `table.Columns.Count`** — Use these to guard loop bounds; do not hardcode row/column counts.