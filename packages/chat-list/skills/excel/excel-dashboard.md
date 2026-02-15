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
- **code interpreter** - Executes Office JavaScript for formatting and styling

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

**Always create first** - Centered title at the top with styling:

```javascript
Excel.run(async (context) => {
    let sheet = context.workbook.worksheets.getItemOrNullObject("Dashboard");
    let pivotSheet = context.workbook.worksheets.getItemOrNullObject("PivotTable");
    await context.sync();
    if(sheet.isNullObject){
        sheet = context.workbook.worksheets.add("Dashboard");
    }
    if(pivotSheet.isNullObject){
        pivotSheet = context.workbook.worksheets.add("PivotTable");
        // Note: Don't set PivotTable worksheet to hidden, it will cause error
        // pivotSheet.visibility = "Hidden";
    }
    await context.sync();
    const range =  sheet.getRange("A1:L1");
    // Merge cells for title (A1:L1)
    range.merge();
    const title = sheet.getRange("A1");
    
    // Set title text and formatting
    title.values = [["Sales Performance Dashboard"]];  // User's title
    title.format.font.size = 18;
    title.format.font.bold = true;
    title.format.font.color = "#2C3E50";
    title.format.horizontalAlignment = "Center";
    title.format.verticalAlignment = "Center";

    // Note: Don't set column width, it will cause layout deformation
    // sheet.getRange("A:L").format.columnWidth = 12;
    
    // Optional: Add bottom border
    range.format.borders.getItem("EdgeBottom").style = "Continuous";
    range.format.borders.getItem("EdgeBottom").weight = "Medium";
    range.format.borders.getItem("EdgeBottom").color = "#4472C4";
    range.format.rowHeight = 35;
    await context.sync();
});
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

```javascript
await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    
    // Reusable KPI card function
    function createKPICard(range, title, formula, format, color) {
        const card = sheet.getRange(range);
        
        // Title (row 1 of card)
        card.getCell(0, 0).values = [[title]];
        card.getCell(0, 0).format.font.size = 11;
        card.getCell(0, 0).format.font.color = "#666666";
        card.getCell(0, 0).format.horizontalAlignment = "Center";
        
        // Value (row 2 of card) - uses GETPIVOTDATA
        card.getCell(1, 1).formulas = [[formula]];
        card.getCell(1, 1).numberFormat = [[format]];
        card.getCell(1, 1).format.font.size = 24;
        card.getCell(1, 1).format.font.bold = true;
        card.getCell(1, 1).format.font.color = color;
        card.getCell(1, 1).format.horizontalAlignment = "Center";
        
        // Styling
        card.format.borders.getItem("EdgeBottom").style = "Continuous";
        card.format.borders.getItem("EdgeBottom").weight = "Medium";
        card.format.borders.getItem("EdgeBottom").color = color;
        card.format.fill.color = "#F8F9FA";
    }
    
    // Create 4 cards
    createKPICard("A3:C5", "Total Sales", 
        "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)", "$#,##0", "#4472C4");
    createKPICard("D3:F5", "Order Count", 
        "=GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "#,##0", "#70AD47");
    createKPICard("G3:I5", "Avg Order Value", 
        "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)/GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "$#,##0", "#FFC000");
    createKPICard("J3:L5", "Growth Rate", 
        "=0.15", "0.0%", "#E74C3C");  // Placeholder formula
    
    await context.sync();
});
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
    position: { left: 10, top: 210 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: { left: 230, top: 210 }
})

create_slicer({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: { left: 400, top: 210 }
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
    position: { left: 10, top: 210 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: { left: 10, top: 330 }
})

create_slicer({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: { left: 10, top: 450 }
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

```javascript
await Excel.run(async (context) => {
    let sheet = context.workbook.worksheets.getItemOrNullObject("Dashboard");
    let pivotSheet = context.workbook.worksheets.getItemOrNullObject("PivotTable");
    await context.sync();
    if(sheet.isNullObject) sheet = context.workbook.worksheets.add("Dashboard");
    if(pivotSheet.isNullObject) {
        pivotSheet = context.workbook.worksheets.add("PivotTable");
        pivotSheet.visibility = "Hidden";
    }
    
    sheet.getRange("A1:L1").merge();
    const title = sheet.getRange("A1");
    title.values = [["E-commerce Sales Dashboard"]];
    title.format.font.size = 18;
    title.format.font.bold = true;
    title.format.font.color = "#2C3E50";
    title.format.horizontalAlignment = "Center";
    title.rowHeight = 35;
    await context.sync();
});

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

// ===== 3. Create KPI Cards =====
await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    function createKPICard(range, title, formula, format, color) {
        const card = sheet.getRange(range);
        card.getCell(0, 0).values = [[title]];
        card.getCell(0, 0).format.font.size = 11;
        card.getCell(0, 0).format.font.color = "#666666";
        card.getCell(0, 0).format.horizontalAlignment = "Center";
        card.getCell(1, 0).formulas = [[formula]];
        card.getCell(1, 0).numberFormat = [[format]];
        card.getCell(1, 0).format.font.size = 24;
        card.getCell(1, 0).format.font.bold = true;
        card.getCell(1, 0).format.font.color = color;
        card.getCell(1, 0).format.horizontalAlignment = "Center";
        card.getRow(1).merge();
        card.format.borders.getItem("EdgeBottom").style = "Continuous";
        card.format.borders.getItem("EdgeBottom").weight = "Medium";
        card.format.borders.getItem("EdgeBottom").color = color;
        card.format.fill.color = "#F8F9FA";
    }
    createKPICard("A3:C5", "Total Sales", "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)", "$#,##0", "#4472C4");
    createKPICard("D3:F5", "Orders", "=GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "#,##0", "#70AD47");
    createKPICard("G3:I5", "Avg Order", "=GETPIVOTDATA(\"Sales\",'PivotTable'!$A$1)/GETPIVOTDATA(\"Orders\",'PivotTable'!$A$1)", "$#,##0", "#FFC000");
    createKPICard("J3:L5", "Growth", "=0.15", "0.0%", "#E74C3C");
    await context.sync();
});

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

// ===== 5. Create Slicers (Layout A - Horizontal) =====
create_slicer({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Date Filter",
    position: { left: 10, top: 210 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: { left: 230, top: 210 }
})

create_slicer({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "PivotTable",
    target_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: { left: 400, top: 210 }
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
✓ 2-4 slicers for most important filters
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
