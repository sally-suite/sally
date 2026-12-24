---
name: excel-dashboard
description: Create interactive Excel dashboards with pivot tables, charts, and slicers for data analysis and reporting.
---

# Excel Dashboard Creation Skill

## Overview
Create professional, interactive Excel dashboards with KPI cards, pivot tables, charts, and slicers using a streamlined workflow.

## Available Tools
- **create_pivot_table** - Creates pivot tables for data analysis
- **create_pivot_chart** - Creates charts based on pivot tables  
- **create_slicer** - Creates slicers for interactive filtering
- **code interpreter** - Executes C# code with dynamic types for formatting and styling

---

## Standard Workflow

### Step 1: Analyze Data & Plan Dashboard

**1.1 Examine Source Data**
- Identify column names and types
- List column names, cell address and types, like
   - name(A1, string)
   - age(A2, number)
   - gender(A3, string)
- Categorize fields:
  - **Dimensions** (categorical): Date, Region, Product, Channel
  - **Measures** (numerical): Sales, Quantity, Profit, Conversion Rate

**1.2 Ask User for Layout Preference**

Two layout options available:

Option A - Top Slicers (Recommended)
┌────────────────────────────────────────┐
│         Dashboard Title (Centered)     │ ← Row 1
├────────────────────────────────────────┤
│  [KPI 1] [KPI 2] [KPI 3] [KPI 4]     │ ← Rows 3-5
├────────────────────────────────────────┤
│  [Slicer 1] [Slicer 2] [Slicer 3]    │ ← Rows 7-9
├──────────────────┬─────────────────────┤
│   Chart 1        │    Chart 2          │ ← Rows 11+
├──────────────────┼─────────────────────┤
│   Chart 3        │    Chart 4          │
└──────────────────┴─────────────────────┘

Option B - Left Slicers
┌────────────────────────────────────────┐
│         Dashboard Title (Centered)     │ ← Row 1
├────────────────────────────────────────┤
│  [KPI 1] [KPI 2] [KPI 3] [KPI 4]     │ ← Rows 3-5
├────┬──────────────────────────────────┤
│ S  │   Chart 1      │   Chart 2       │ ← Rows 7+
│ l  ├────────────────┼─────────────────┤
│ i  │   Chart 3      │   Chart 4       │
│ c  │                │                 │
│ e  │                │                 │
│ r  │                │                 │
│ s  │                │                 │
└────┴────────────────┴─────────────────┘

Which layout would you prefer? (A or B)


---

### Step 2: Create Dashboard Title

**Always create first** - Centered title at top with styling:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheets = Workbook.Sheets;
dynamic sheet = null;
dynamic pivotSheet = null;

// Check if Dashboard sheet exists
bool sheetExists = false;
bool pivotSheetExists = false;

foreach (dynamic s in sheets)
{
    if (s.Name == "Dashboard")
    {
        sheet = s;
        sheetExists = true;
    }
    if (s.Name == "PivotTable")
    {
        pivotSheet = s;
        pivotSheetExists = true;
    }
}

// Create sheets if they don't exist
if (!sheetExists)
{
    sheet = sheets.Add();
    sheet.Name = "Dashboard";
}
if (!pivotSheetExists)
{
    pivotSheet = sheets.Add();
    pivotSheet.Name = "PivotTable";
    // Note: Don't set PivotTable worksheet to hidden, it will cause error
    // pivotSheet.Visible = 0; // xlSheetHidden
}

// Merge cells for title (A1:L1)
dynamic range = sheet.Range["A1:L1"];
range.Merge();

dynamic title = sheet.Range["A1"];

// Set title text and formatting
title.Value2 = "Sales Performance Dashboard";  // User's title
title.Font.Size = 18;
title.Font.Bold = true;
title.Font.Color = 2894892; // #2C3E50
title.HorizontalAlignment = -4108; // xlCenter
title.VerticalAlignment = -4108; // xlCenter

// Note: Don't set column width, it will cause layout deformation
// sheet.Range["A:L"].ColumnWidth = 12;

// Optional: Add bottom border
range.Borders[9].LineStyle = 1; // xlEdgeBottom, xlContinuous
range.Borders[9].Weight = -4138; // xlMedium
range.Borders[9].Color = 4551988; // #4472C4
range.RowHeight = 35;

return null;
```

---

### Step 3: Create Pivot Tables

**Create 4-6 pivot tables** covering key analysis dimensions. Place them in a separate sheet named "PivotTable" and arrange them horizontally (e.g., A1, K1, U1, AE1) to prevent overlap when data grows.

**Pivot Table Types:**

**A. Time Trend**
```javascript
create_pivot_table({
    pivot_table_name: "Monthly Trend",
    source_range: "Data!A1:G5000",
    target_sheet: "PivotTable",
    target_address: "A1",
    rows: [1],  // Date column
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 6, title: "Orders", summarize_by: "SUM" }
    ],
    filters: []
})
```

**B. Category Comparison**
```javascript
create_pivot_table({
    pivot_table_name: "Product Analysis",
    source_range: "Data!A1:G5000",
    target_sheet: "PivotTable",
    target_address: "K1",
    rows: [3],  // Product Category column
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ],
    filters: []
})
```

**C. Regional/Dimensional**
```javascript
create_pivot_table({
    pivot_table_name: "Regional Analysis",
    source_range: "Data!A1:G5000",
    target_sheet: "PivotTable",
    target_address: "U1",
    rows: [2],  // Region column
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ],
    filters: []
})
```

**D. Top N Ranking**
```javascript
create_pivot_table({
    pivot_table_name: "Top Products",
    source_range: "Data!A1:G5000",
    target_sheet: "PivotTable",
    target_address: "AE1",
    rows: [4],  // Product Name column
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ],
    filters: []
})
```

---

### Step 4: Create KPI Cards

**Create AFTER pivot tables** (GETPIVOTDATA requires existing pivot tables).

**Position:** Rows 3-5, spanning A3:L5 (4 cards of 3 columns each)

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Workbook.Sheets["Dashboard"];

// Local function to create KPI cards
void CreateKPICard(string rangeAddress, string title, string formula, string numberFormat, int color)
{
    dynamic card = sheet.Range[rangeAddress];
    
    // Title (row 1 of card)
    dynamic titleCell = card.Cells[1, 1];
    titleCell.Value2 = title;
    titleCell.Font.Size = 11;
    titleCell.Font.Color = 8421504; // Gray (#666666)
    titleCell.HorizontalAlignment = -4108; // xlCenter
    
    // Value (row 2 of card) - uses GETPIVOTDATA
    dynamic valueCell = card.Cells[2, 2];
    valueCell.Formula = formula;
    valueCell.NumberFormat = numberFormat;
    valueCell.Font.Size = 24;
    valueCell.Font.Bold = true;
    valueCell.Font.Color = color;
    valueCell.HorizontalAlignment = -4108; // xlCenter
    
    // Styling
    card.Borders[9].LineStyle = 1; // xlEdgeBottom, xlContinuous
    card.Borders[9].Weight = -4138; // xlMedium
    card.Borders[9].Color = color;
    card.Interior.Color = 16250613; // #F8F9FA
}

// Create 4 cards
CreateKPICard("A3:C5", "Total Sales", 
    "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)", "$#,##0", 4551988); // Blue (#4472C4)
CreateKPICard("D3:F5", "Order Count", 
    "=GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "#,##0", 7389503); // Green (#70AD47)
CreateKPICard("G3:I5", "Avg Order Value", 
    "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)/GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "$#,##0", 16763904); // Orange (#FFC000)
CreateKPICard("J3:L5", "Growth Rate", 
    "=0.15", "0.0%", 15236608); // Red (#E74C3C)

return null;
```

**Key Points:**
- Use `GETPIVOTDATA("FieldName", 'SheetName'!$CellAddress)` to reference pivot data from another sheet. FieldName is the name of the field from pivot table.
- Format examples: `$#,##0` (currency), `#,##0` (number), `0.0%` (percentage)
- Colors: Blue (#4472C4), Green (#70AD47), Orange (#FFC000), Red (#E74C3C)

---

### Step 5: Create Charts

**Chart sizes:** 480px × 320px (consistent sizing)

**Chart Type Guide:**
- **Line**: Time trends
- **Column**: Category comparison (3-8 items)
- **Bar**: Rankings (Top N)
- **Pie**: Composition (2-5 categories)

**Layout A (Top Slicers):**
- Chart 1 (Top-left): A11
- Chart 2 (Top-right): H11
- Chart 3 (Bottom-left): A31
- Chart 4 (Bottom-right): H31

**Layout B (Left Slicers):**
- Chart 1 (Top-left): D7
- Chart 2 (Top-right): K7
- Chart 3 (Bottom-left): D27
- Chart 4 (Bottom-right): K27

**Examples:**

```javascript
// Chart 1: Time Trend (Line)
create_pivot_chart({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "A11",  // Adjust based on layout
    chart_name: "Sales Trend",
    chart_type: "Line",
    width: 480,
    height: 320
})

// Chart 2: Category Comparison (Column)
create_pivot_chart({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "H11",
    chart_name: "Product Sales",
    chart_type: "Column",
    width: 480,
    height: 320
})

// Chart 3: Regional Distribution (Pie)
create_pivot_chart({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "A31",
    chart_name: "Regional Share",
    chart_type: "Pie",
    width: 480,
    height: 320
})

// Chart 4: Top Products (Bar)
create_pivot_chart({
    pivot_table_name: "Top Products",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "H31",
    chart_name: "Top 10 Products",
    chart_type: "Bar",
    width: 480,
    height: 320
})
```

---

### Step 6: Create Slicers

**Select 2-4 key filter dimensions** (Date, Region, Product, Channel)

**Layout A - Top Slicers (Horizontal):**
```javascript
// Position: Row 7-9, horizontally aligned
create_slicer({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Date Filter",
    layout: "horizontal",
    position: { left: 10, top: 210 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    layout: "horizontal",
    position: { left: 230, top: 210 }
})

```

**Layout B - Left Slicers (Vertical):**
```javascript
// Position: Left side, vertically stacked
create_slicer({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Date Filter",
    layout: "vertical",
    position: { left: 10, top: 210 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    layout: "vertical",
    position: { left: 10, top: 330 }
})

```

---

### Step 7: Connect Slicers (Manual Step Required)

**⚠️ API Limitation:** Office JavaScript cannot programmatically connect slicers to multiple pivot tables.

**Provide these instructions to user:**

```
MANUAL STEP REQUIRED - Connecting Slicers:

After opening the Excel file, please connect each slicer to all pivot tables:

1. Right-click on any slicer
2. Select "Report Connections" (or "PivotTable Connections")
3. Check ALL pivot tables you want this slicer to control
4. Click OK
5. Repeat for each slicer

This allows one slicer to filter all charts simultaneously.
```

---

## Complete Example

**Scenario:** E-commerce Sales Dashboard

**Data:** Date (col 1), Region (col 2), Product Category (col 3), Product Name (col 4), Sales (col 5), Orders (col 6)

```csharp
// ===== 1. Create Dashboard Sheets and Title =====
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheets = Workbook.Sheets;
dynamic sheet = null;
dynamic pivotSheet = null;

// Check if Dashboard sheet exists
bool sheetExists = false;
bool pivotSheetExists = false;

foreach (dynamic s in sheets)
{
    if (s.Name == "Dashboard")
    {
        sheet = s;
        sheetExists = true;
    }
    if (s.Name == "PivotTable")
    {
        pivotSheet = s;
        pivotSheetExists = true;
    }
}

// Create sheets if they don't exist
if (!sheetExists)
{
    sheet = sheets.Add();
    sheet.Name = "Dashboard";
}
if (!pivotSheetExists)
{
    pivotSheet = sheets.Add();
    pivotSheet.Name = "PivotTable";
}

// Merge cells for title (A1:L1)
dynamic range = sheet.Range["A1:L1"];
range.Merge();

dynamic title = sheet.Range["A1"];

// Set title text and formatting
title.Value2 = "E-commerce Sales Dashboard";
title.Font.Size = 18;
title.Font.Bold = true;
title.Font.Color = 2894892; // #2C3E50
title.HorizontalAlignment = -4108; // xlCenter
title.RowHeight = 35;

return null;
```

```javascript
// ===== 2. Create Pivot Tables =====
create_pivot_table({
    pivot_table_name: "Monthly Trend",
    source_range: "Data!A1:F5000",
    target_sheet: "PivotTable",
    target_address: "A1",
    rows: [1],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 6, title: "Orders", summarize_by: "SUM" }
    ]
})

create_pivot_table({
    pivot_table_name: "Product Analysis",
    source_range: "Data!A1:F5000",
    target_sheet: "PivotTable",
    target_address: "K1",
    rows: [3],
    values: [{ column: 5, title: "Sales", summarize_by: "SUM" }]
})

create_pivot_table({
    pivot_table_name: "Regional Analysis",
    source_range: "Data!A1:F5000",
    target_sheet: "PivotTable",
    target_address: "U1",
    rows: [2],
    values: [{ column: 5, title: "Sales", summarize_by: "SUM" }]
})

create_pivot_table({
    pivot_table_name: "Top Products",
    source_range: "Data!A1:F5000",
    target_sheet: "PivotTable",
    target_address: "AE1",
    rows: [4],
    values: [{ column: 5, title: "Sales", summarize_by: "SUM" }]
})
```

```csharp
// ===== 3. Create KPI Cards =====
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Workbook.Sheets["Dashboard"];

// Local function to create KPI cards
void CreateKPICard(string rangeAddress, string title, string formula, string numberFormat, int color)
{
    dynamic card = sheet.Range[rangeAddress];
    
    // Title (row 1 of card)
    dynamic titleCell = card.Cells[1, 1];
    titleCell.Value2 = title;
    titleCell.Font.Size = 11;
    titleCell.Font.Color = 8421504; // Gray (#666666)
    titleCell.HorizontalAlignment = -4108; // xlCenter
    
    // Value (row 2 of card) - uses GETPIVOTDATA
    dynamic valueRow = card.Rows[2];
    valueRow.Merge();
    dynamic valueCell = card.Cells[2, 1];
    valueCell.Formula = formula;
    valueCell.NumberFormat = numberFormat;
    valueCell.Font.Size = 24;
    valueCell.Font.Bold = true;
    valueCell.Font.Color = color;
    valueCell.HorizontalAlignment = -4108; // xlCenter
    
    // Styling
    card.Borders[9].LineStyle = 1; // xlEdgeBottom, xlContinuous
    card.Borders[9].Weight = -4138; // xlMedium
    card.Borders[9].Color = color;
    card.Interior.Color = 16250613; // #F8F9FA
}

// Create 4 cards
CreateKPICard("A3:C5", "Total Sales", "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)", "$#,##0", 4551988); // Blue (#4472C4)
CreateKPICard("D3:F5", "Orders", "=GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "#,##0", 7389503); // Green (#70AD47)
CreateKPICard("G3:I5", "Avg Order", "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)/GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "$#,##0", 16763904); // Orange (#FFC000)
CreateKPICard("J3:L5", "Growth", "=0.15", "0.0%", 15236608); // Red (#E74C3C)

return null;
```

```javascript
// ===== 4. Create Charts (Layout A - Top Slicers) =====
create_pivot_chart({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "A11",
    chart_name: "Sales Trend",
    chart_type: "Line",
    width: 480,
    height: 320
})

create_pivot_chart({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "H11",
    chart_name: "Product Sales",
    chart_type: "Column",
    width: 480,
    height: 320
})

create_pivot_chart({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "A31",
    chart_name: "Regional Share",
    chart_type: "Pie",
    width: 480,
    height: 320
})

create_pivot_chart({
    pivot_table_name: "Top Products",
    pivot_sheet_name: "PivotTable",
    target_sheet: "Dashboard",
    target_address: "H31",
    chart_name: "Top Products",
    chart_type: "Bar",
    width: 480,
    height: 320
})
```

```javascript
// ===== 5. Create Slicers (Layout A - Horizontal) =====
create_slicer({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Date Filter",
    layout:" horizontal",
    position: { left: 10, top: 210 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    layout:" horizontal",
    position: { left: 230, top: 210 }
})
```

---

## Best Practices

### Data Requirements
✓ Source data has clear headers in first row
✓ Date fields use Excel date format
✓ No empty rows or columns in data range
✓ Numerical fields contain only numbers

### Creation Order
✓ Title first (visual anchor)
✓ Pivot tables before KPI cards (GETPIVOTDATA dependency)
✓ Charts after pivot tables
✓ Slicers last

### Design Guidelines
✓ 3-4 KPI cards maximum (avoid clutter)
✓ 4-6 pivot tables covering key dimensions, placed in "PivotTable" sheet
✓ Consistent chart sizes (480×320)
✓ 1-2 slicers for most important filters
✓ Maintain visual hierarchy (title → KPIs → slicers → charts)

### Layout Selection
- **Layout A (Top Slicers)**: Better for wide dashboards, follows F-pattern
- **Layout B (Left Slicers)**: Better for many slicers, maximizes chart width

---

## Troubleshooting

**Pivot Table Creation Failed**
→ Check `source_range` format: "SheetName!A1:H100" with headers

**Chart Displays Blank**
→ Verify `pivot_table_name` matches exactly

**Slicer Not Filtering**
→ Confirm `field_name` exists in pivot table (case-sensitive)

**KPI Card Shows #REF!**
→ Create pivot tables BEFORE KPI cards

**Charts Overlap**
→ Adjust `target_address` - allow 8 columns horizontal, 20 rows vertical spacing

---

## Summary

**Standard Workflow:**
1. Create dashboard title (centered, styled)
2. Ask user for layout preference (A or B)
3. Create 4-6 pivot tables (horizontal layout in "PivotTable" sheet)
4. Create 3-4 KPI cards using GETPIVOTDATA formulas referencing "PivotTable" sheet
5. Create 4 charts with consistent sizing referencing "PivotTable" sheet
6. Create 2-4 slicers
7. Instruct user to manually connect slicers

**Key Success Factors:**
- Title provides professional branding
- Correct creation order (pivot tables → KPI cards)
- Layout choice matches user needs
- GETPIVOTDATA formulas ensure dynamic KPI updates
- Manual slicer connection enables cross-filtering