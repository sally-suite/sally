---
name: excel-dashboard
description: Create professional interactive Excel dashboards with pivot tables, charts, and slicers. Use when users want to build marketing dashboards, sales analytics dashboards, financial reports, operational metrics dashboards, or any data visualization requiring pivot tables, charts, and interactive filtering.
---

# Excel Dashboard Creation Skill

## Overview
Creates professional, interactive Excel dashboards using pivot tables, charts, and slicers in a dedicated Dashboard sheet.

## Available Tools
- **create_pivot_table** - Creates pivot tables for data analysis
- **create_pivot_chart** - Creates charts based on pivot tables
- **create_slicer** - Creates slicers for interactive filtering
- **code interpreter** - Executes Office JavaScript for formatting

---

## Dashboard Layout Strategy

### Standard Layout (1920x1080 optimized)

```
Dashboard Sheet Structure:

Row 1-2:   Dashboard Title & Description
Row 3-15:  Slicers (12 rows high, horizontal arrangement)
Row 16:    Spacing
Row 17-40: Charts (2x2 grid)
Row 41+:   Hidden pivot tables

Column Layout:
A-G:   Left column charts (width ~420px)
H-N:   Right column charts (width ~420px)
```

### Positioning Guide

**Slicers (Height: 12 rows ≈ 180px)**
```javascript
// Top horizontal bar (Row 3)
Slicer 1: { left: 10,  top: 40 }   // Column A
Slicer 2: { left: 230, top: 40 }   // Column D
Slicer 3: { left: 450, top: 40 }   // Column H  
Slicer 4: { left: 670, top: 40 }   // Column K
```

**Charts (Start at Row 17 to avoid slicer overlap)**
```javascript
// Top-left chart (A17)
{ target_address: "A17", width: 420, height: 280 }

// Top-right chart (H17)
{ target_address: "H17", width: 420, height: 280 }

// Bottom-left chart (A35)
{ target_address: "A35", width: 420, height: 280 }

// Bottom-right chart (H35)
{ target_address: "H35", width: 420, height: 280 }
```

**Pivot Tables (Hidden area)**
```javascript
// Place all pivot tables below row 60
{ target_address: "A60" }  // Pivot 1
{ target_address: "A80" }  // Pivot 2
{ target_address: "A100" } // Pivot 3
{ target_address: "A120" } // Pivot 4
```

---

## Workflow

### Phase 1: Data Analysis

```
1. Examine source data structure
   - Column names and types
   - Dimension fields (Date, Region, Product, etc.)
   - Measure fields (Sales, Quantity, Profit, etc.)

2. Define dashboard purpose
   - Overall KPIs
   - Time trends
   - Category comparisons
   - Rankings

3. Create Dashboard sheet
   wb.create_sheet('Dashboard')
```

---

### Phase 2: Create Pivot Tables

#### Pivot Table Design Principles
- **One table, one purpose**: Focus on single analysis
- **Rows**: Primary dimension (Time, Product, Region)
- **Values**: Metrics with appropriate aggregation (SUM/AVG/COUNT)
- **Placement**: Hidden area (row 60+)

#### Standard Types

**Time Trend Analysis**
```javascript
{
    pivot_table_name: "Monthly Trend",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A60",
    rows: [1],  // Date column
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 6, title: "Orders", summarize_by: "COUNT" }
    ]
}
```

**Category Comparison**
```javascript
{
    pivot_table_name: "Product Analysis",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A80",
    rows: [3],  // Product Category
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 5, title: "Share %", summarize_by: "SUM", 
          show_as: "PERCENT_OF_COLUMN" }
    ]
}
```

**Top N Ranking**
```javascript
{
    pivot_table_name: "Top Products",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A100",
    rows: [4],  // Product Name
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ]
}
// Use code interpreter to sort descending
```

---

### Phase 3: Create Charts

#### Chart Type Selection

| Data Pattern | Chart Type | Use Case |
|-------------|-----------|----------|
| Time series | Line | Trends over time |
| Category comparison (3-8 items) | Column | Compare categories |
| Composition | Pie | Percentage breakdown |
| Ranking | Bar | Top N analysis |
| Multi-metric | ColumnClustered | Compare 2-3 metrics |

#### Standard Sizes
```
Option A (Recommended): 420px × 280px
Option B (Featured):    500px × 350px
Option C (Compact):     350px × 250px
```

#### Positioning Examples

```javascript
// Chart 1: Top-left (A17)
{
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A17",
    chart_name: "Sales Trend",
    chart_type: "Line",
    width: 420,
    height: 280
}

// Chart 2: Top-right (H17)
{
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H17",
    chart_name: "Product Categories",
    chart_type: "Column",
    width: 420,
    height: 280
}

// Chart 3: Bottom-left (A35)
{
    pivot_table_name: "Regional Sales",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A35",
    chart_name: "Regional Distribution",
    chart_type: "Pie",
    width: 420,
    height: 280
}

// Chart 4: Bottom-right (H35)
{
    pivot_table_name: "Top Products",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H35",
    chart_name: "Top 10 Products",
    chart_type: "Bar",
    width: 420,
    height: 280
}
```

---

### Phase 4: Create Slicers

#### Slicer Selection
Create 2-4 slicers for most frequently used filters:
- **Priority 1**: Time dimension (Date, Month, Quarter)
- **Priority 2**: Primary business dimension (Product, Region, Channel)

**Avoid**: Too many unique values (e.g., Order ID) or too few (Yes/No)

#### Positioning (Row 3, Height: 12 rows)

```javascript
// Slicer 1: Time Filter
{
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Time Filter",
    position: { left: 10, top: 40 }
}

// Slicer 2: Product Filter
{
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: { left: 230, top: 40 }
}

// Slicer 3: Region Filter
{
    pivot_table_name: "Regional Sales",
    pivot_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: { left: 450, top: 40 }
}

// Slicer 4: Channel Filter (if needed)
{
    pivot_table_name: "Channel Analysis",
    pivot_sheet_name: "Dashboard",
    field_name: "Sales Channel",
    slicer_name: "Channel Filter",
    position: { left: 670, top: 40 }
}
```

---

### Phase 5: Manual Slicer Connection

**⚠️ API Limitation**: Office JavaScript API does not support programmatically connecting one slicer to multiple pivot tables.

**Manual Steps Required**:
```
After dashboard creation:

1. Right-click on any slicer
2. Select "Report Connections"
3. Check all pivot tables to control
4. Click OK
5. Repeat for each slicer

Requirements:
- All pivot tables use same source_range
- Field names match exactly
```

---

## Complete Example

### E-commerce Dashboard

```javascript
// Step 1: Create Dashboard sheet
function main() {
   return await Excel.run(async (context) => {
    let sheets = context.workbook.worksheets;
    const name = 'sheet1';
    const sheet = sheets.add(name);
    await context.sync();
  });
}

// Step 2: Create 4 pivot tables (hidden area)

// Pivot 1: Monthly Trend (A60)
create_pivot_table({
    pivot_table_name: "Monthly Trend",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A60",
    rows: [1],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 6, title: "Orders", summarize_by: "SUM" }
    ]
})

// Pivot 2: Product Categories (A80)
create_pivot_table({
    pivot_table_name: "Product Analysis",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A80",
    rows: [3],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ]
})

// Pivot 3: Regional Sales (A100)
create_pivot_table({
    pivot_table_name: "Regional Sales",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A100",
    rows: [2],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ]
})

// Pivot 4: Top Products (A120)
create_pivot_table({
    pivot_table_name: "Top Products",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A120",
    rows: [4],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ]
})

// Step 3: Create 4 charts (visible area)

// Chart 1: Sales Trend (A17)
create_pivot_chart({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A17",
    chart_name: "Monthly Sales Trend",
    chart_type: "Line",
    width: 420,
    height: 280
})

// Chart 2: Product Categories (H17)
create_pivot_chart({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H17",
    chart_name: "Product Category Sales",
    chart_type: "Column",
    width: 420,
    height: 280
})

// Chart 3: Regional Distribution (A35)
create_pivot_chart({
    pivot_table_name: "Regional Sales",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A35",
    chart_name: "Regional Sales Distribution",
    chart_type: "Pie",
    width: 420,
    height: 280
})

// Chart 4: Top Products (H35)
create_pivot_chart({
    pivot_table_name: "Top Products",
    pivot_sheet_name: "Dashboard",
    target_address: "H35",
    chart_name: "Top 10 Products",
    chart_type: "Bar",
    width: 420,
    height: 280
})

// Step 4: Create slicers (Row 3)

create_slicer({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Time Filter",
    position: { left: 10, top: 40 }
})

create_slicer({
    pivot_table_name: "Product Analysis",
    pivot_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: { left: 230, top: 40 }
})

create_slicer({
    pivot_table_name: "Regional Sales",
    pivot_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: { left: 450, top: 40 }
})

// Step 5: Inform user about manual slicer connection
```

---

## Best Practices

### Data Preparation
- Ensure headers in row 1
- Date fields use Excel date format
- No empty rows/columns
- Consistent data types

### Pivot Table Design
- Create 4-6 tables per dashboard
- One purpose per table
- Place in hidden area (row 60+)
- Use clear names for reference

### Chart Design
- Match chart type to data pattern
- Use consistent sizes (420×280 recommended)
- Top-left for most important chart
- Start at row 17 to avoid slicer overlap

### Slicer Design
- Create 2-4 most-used filters
- Place at top (row 3, top: 40)
- Horizontal spacing: 220px apart
- Provide manual connection guide

### Layout Principles
- Dedicated Dashboard sheet
- Clear vertical zones: Slicers → Charts → Pivot Tables
- No overlap between elements
- Adequate spacing (1-2 row gap minimum)

---

## Quality Checklist

**Functionality**
- [ ] All pivot tables created successfully
- [ ] All charts display correct data
- [ ] Slicers filter correctly (after manual connection)
- [ ] No overlapping elements

**Visual**
- [ ] Charts aligned in 2×2 grid
- [ ] Slicers aligned horizontally
- [ ] Consistent chart sizes
- [ ] Professional color scheme

**Business Logic**
- [ ] Metrics match requirements
- [ ] Analysis dimensions appropriate
- [ ] Chart types suit data
- [ ] Filters cover key needs

---

## Troubleshooting

**Charts overlap slicers**
- Ensure charts start at row 17 or below
- Slicers use rows 3-15 (12 rows high)

**Charts overlap pivot tables**
- Place pivot tables at row 60+
- Each pivot table needs ~15 rows of space

**Slicer doesn't filter**
- Check field_name matches exactly
- Provide manual connection instructions

**Chart position overlap**
- Left column: target_address A17, A35
- Right column: target_address H17, H35
- Use 420px width for both columns

---

## Summary

**Key Success Factors**:
1. Create dedicated Dashboard sheet
2. Use vertical zoning: Slicers (top) → Charts (middle) → Pivot Tables (bottom)
3. Standard positioning prevents overlap
4. Manual slicer connection required (API limitation)

**Recommended Layout**:
- Slicers: Row 3, horizontal bar, 4 max
- Charts: 2×2 grid starting row 17, 420×280px
- Pivot Tables: Hidden area row 60+