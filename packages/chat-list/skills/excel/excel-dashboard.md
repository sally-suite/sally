---
name: excel-dashboard
description: Create interactive Excel dashboards with pivot tables, charts, and slicers for data analysis and reporting.
---

# Excel Dashboard Creation Skill

## Overview
This skill helps create professional, interactive Excel dashboards using pivot tables, charts, and slicers. It provides a structured workflow that ensures consistent, high-quality output.

## Available Tools

This skill uses the following tools:
1. **create_pivot_table** - Creates pivot tables for data analysis
2. **create_pivot_chart** - Creates charts based on pivot tables
3. **create_slicer** - Creates slicers for interactive filtering
4. **code interpreter** - Executes Office JavaScript for formatting and advanced operations

## Core Workflow

### Phase 1: Data Analysis & Planning

#### 1.1 Analyze Source Data
```
Objectives: Understand data structure and identify available fields

Steps:
1. Examine all column names and data types
2. Identify dimension fields (categorical): Date, Region, Product, Channel, Customer Type, etc.
3. Identify measure fields (numerical): Sales, Quantity, Profit, Conversion Rate, etc.
4. Check data quality (missing values, outliers)
```

#### 1.2 Define Analysis Goals
```
Based on business requirements, determine core questions the dashboard should answer:
- How is overall performance? (Overall KPIs)
- How are trends changing? (Time series analysis)
- Which perform best/worst? (Ranking analysis)
- How do categories compare? (Category comparison)
- What is the composition? (Percentage breakdown)
```

#### 1.3 Plan Dashboard Layout
```
Recommended Layout (based on 1920x1080 resolution):

┌─────────────────────────────────────────────────────────┐
│  [KPI Card 1] [KPI Card 2] [KPI Card 3] [KPI Card 4]   │  ← KPI Cards (Rows 1-3)
│  Total Sales  Orders      Growth      Conversion        │
├─────────────────────────────────────────────────────────┤
│                                                         │  ← Spacing (Row 4)
├─────────────────────────────────────────────────────────┤
│  [Slicer 1] [Slicer 2] [Slicer 3] [Slicer 4]          │  ← Slicers (Rows 5-7)
├─────────────────────────────────────────────────────────┤
│                                                         │  ← Spacing (Row 8)
├──────────────────────┬──────────────────────────────────┤
│                      │                                  │
│   Core KPI Chart     │    Trend Analysis Chart          │  ← Charts (Rows 9+)
│   (Top-left priority)│                                  │
│                      │                                  │
├──────────────────────┼──────────────────────────────────┤
│                      │                                  │
│   Category Chart     │    Ranking/Composition Chart     │
│                      │                                  │
│                      │                                  │
└──────────────────────┴──────────────────────────────────┘

Grid System:
- KPI Cards area: A1-L3 (top bar with 4 cards)
  - Card 1: A1:C3
  - Card 2: D1:F3
  - Card 3: G1:I3
  - Card 4: J1:L3
- Spacing: Row 4 (empty)
- Slicer area: A5-M7 (second bar)
- Spacing: Row 8 (empty)
- Chart area: 2x2 grid starting at row 9
  - Top-left: A9 (500x350px)
  - Top-right: H9 (500x350px)
  - Bottom-left: A29 (500x350px)
  - Bottom-right: H29 (500x350px)
```

---

### Phase 2: Pivot Table Creation

#### 2.1 Pivot Table Design Principles

**Principle 1: One Table, One Purpose**
- Each pivot table focuses on a single analysis perspective
- Avoid mixing multiple analysis goals in one table

**Principle 2: Row/Column Selection**
- **Rows**: Primary analysis dimension (e.g., Time, Product, Region)
- **Columns**: Secondary grouping dimension (usually empty or just 1)
- **Values**: Metrics to calculate
- **Filters**: Dynamic filters not displayed in the table

**Principle 3: Aggregation Function Selection**
- **Sum**: Totals (Sales, Quantity)
- **Average**: Mean values (Average Order Value, Conversion Rate)
- **Count**: Count (Order Count, Customer Count)
- **Max/Min**: Maximum/Minimum values

#### 2.2 Standard Pivot Table Types

**Type A: Time Trend Pivot Table**
```javascript
// Purpose: Show metrics changing over time
{
    pivot_table_name: "Time Trend Analysis",
    source_range: "Sheet1!A1:H1000",
    target_sheet: "Dashboard",
    target_address: "A50",  // Hidden area
    rows: [1],  // Assuming column 1 is Date/Month
    columns: [],
    values: [
        {
            column: 5,  // Assuming column 5 is Sales
            title: "Total Sales",
            summarize_by: "SUM"
        },
        {
            column: 6,  // Assuming column 6 is Order Count
            title: "Orders",
            summarize_by: "COUNT"
        }
    ],
    filters: []
}
```

**Type B: Category Comparison Pivot Table**
```javascript
// Purpose: Compare performance across categories
{
    pivot_table_name: "Product Category Comparison",
    source_range: "Sheet1!A1:H1000",
    target_sheet: "Dashboard",
    target_address: "A70",
    rows: [3],  // Assuming column 3 is Product Category
    columns: [],
    values: [
        {
            column: 5,
            title: "Sales",
            summarize_by: "SUM"
        },
        {
            column: 5,
            title: "Sales %",
            summarize_by: "SUM",
            show_as: "PERCENT_OF_COLUMN"
        }
    ],
    filters: []
}
```

**Type C: Top N Ranking Pivot Table**
```javascript
// Purpose: Find top performers
{
    pivot_table_name: "Top Products Ranking",
    source_range: "Sheet1!A1:H1000",
    target_sheet: "Dashboard",
    target_address: "A90",
    rows: [4],  // Assuming column 4 is Product Name
    columns: [],
    values: [
        {
            column: 5,
            title: "Sales",
            summarize_by: "SUM"
        }
    ],
    filters: []
}
// Note: Sorting must be done separately via code interpreter
```

**Type D: Cross-Dimensional Pivot Table**
```javascript
// Purpose: Show cross-analysis of two dimensions
{
    pivot_table_name: "Region-Product Analysis",
    source_range: "Sheet1!A1:H1000",
    target_sheet: "Dashboard",
    target_address: "A110",
    rows: [2],  // Assuming column 2 is Region
    columns: [3],  // Assuming column 3 is Product Category
    values: [
        {
            column: 5,
            title: "Sales",
            summarize_by: "SUM"
        }
    ],
    filters: []
}
```

#### 2.3 Pivot Table Creation Checklist
```
✓ Each pivot table has a clear business purpose
✓ source_range includes all necessary data (with headers)
✓ target_address is in hidden area (e.g., after A50)
✓ rows field selects the most important analysis dimension
✓ values includes at least 1 core metric
✓ pivot_table_name is clear for later reference
✓ For marketing dashboards, create 4-6 pivot tables
```

---

### Phase 3: KPI Cards Creation (Recommended)

**Why:** Display 3-5 key metrics at the top for instant visibility and quick decision-making.

**Important:** KPI cards must be created AFTER pivot tables because they use `GETPIVOTDATA` formulas to reference the pivot table data.

**Layout:** Place cards in top row (A1:C3, D1:F3, G1:I3, J1:L3), then shift slicers/charts down accordingly.

**Implementation Example (Code Interpreter):**

```javascript
await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    
    // Reusable function to create KPI cards
    function createKPICard(range, title, formula, format, color) {
        const card = sheet.getRange(range);
        
        // Title
        card.getCell(0, 0).values = [[title]];
        card.getCell(0, 0).format.font.size = 11;
        card.getCell(0, 0).format.font.color = "#666666";
        
        // Value (using GETPIVOTDATA to reference pivot tables)
        card.getCell(1, 0).formulas = [[formula]];
        card.getCell(1, 0).numberFormat = [[format]];
        card.getCell(1, 0).format.font.size = 24;
        card.getCell(1, 0).format.font.bold = true;
        card.getCell(1, 0).format.font.color = color;
        
        // Border and background
        card.format.borders.getItem("EdgeBottom").style = "Continuous";
        card.format.borders.getItem("EdgeBottom").weight = "Medium";
        card.format.borders.getItem("EdgeBottom").color = color;
        card.format.fill.color = "#F8F9FA";
    }
    
    // Create 4 KPI cards (formulas reference pivot tables created in Phase 2)
    createKPICard("A1:C3", "Total Sales", "=GETPIVOTDATA(\"Sales\",A50)", "$#,##0", "#4472C4");
    createKPICard("D1:F3", "Order Count", "=GETPIVOTDATA(\"Orders\",A50)", "#,##0", "#70AD47");
    createKPICard("G1:I3", "Avg Order Value", "=GETPIVOTDATA(\"Sales\",A50)/GETPIVOTDATA(\"Orders\",A50)", "$#,##0", "#FFC000");
    createKPICard("J1:L3", "Conversion Rate", "=GETPIVOTDATA(\"Orders\",A50)/GETPIVOTDATA(\"Visitors\",A50)", "0.0%", "#E74C3C");
    
    await context.sync();
});
```

**Key Points:**
- `GETPIVOTDATA("FieldName", PivotTableCell)` references pivot table data and updates automatically
- Common formulas: `=GETPIVOTDATA("Sales",A50)`, `=Field1/Field2`, `=(Current-Previous)/Previous`
- Card placement: A1:C3, D1:F3, G1:I3, J1:L3 (3 columns × 3 rows each)

---

### Phase 4: Chart Creation

#### 3.1 Chart Type Selection Guide

```
Data Pattern → Recommended Chart Type:

1. Time Series Data (Trend Analysis)
   - Line: Best choice, clearly shows trends
   - Area: Emphasizes cumulative effect
   - Column: Good for monthly/quarterly comparison

2. Category Comparison (3-8 categories)
   - Column: Most common, clear comparison
   - Bar: Use when category names are long
   - ColumnStacked: Shows composition + comparison

3. Composition/Percentage Analysis
   - Pie: 2-5 categories
   - Doughnut: Modern alternative to pie chart
   - ColumnStacked100: Multi-period composition comparison

4. Ranking Analysis
   - Bar: Top choice for Top N rankings
   - Column: Use when fewer than 5 items

5. Multi-Metric Comparison
   - ColumnClustered: Compare 2-3 metrics
   - ComboColumnLine: Metrics with different scales

6. Many Categories (>8)
   - Bar: More horizontal space
   - Consider showing only Top 10
```

#### 3.2 Chart Size Standards

```
Recommended Size Options:

Option A - Balanced (Recommended for most dashboards)
width: 480px
height: 320px

Option B - Widescreen (Good for time series)
width: 600px
height: 300px

Option C - Compact (3 charts per row)
width: 380px
height: 280px

Option D - Featured (For core KPI charts)
width: 600px
height: 400px

Principles:
- Keep sizes consistent within the same dashboard
- Aspect ratio approximately 3:2 or 4:3
- Consider total width relative to Excel column width (~60px/column)
```

#### 3.3 Chart Creation Examples

**Example 1: Time Trend Line Chart**
```javascript
{
    pivot_table_name: "Time Trend Analysis",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A5",  // Top-left position
    chart_name: "Sales Trend",
    chart_type: "Line",
    width: 480,
    height: 320
}
```

**Example 2: Category Comparison Column Chart**
```javascript
{
    pivot_table_name: "Product Category Comparison",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H5",  // Top-right position
    chart_name: "Product Category Sales Comparison",
    chart_type: "Column",
    width: 480,
    height: 320
}
```

**Example 3: Top N Bar Chart**
```javascript
{
    pivot_table_name: "Top Products Ranking",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A25",  // Bottom-left position
    chart_name: "Top 10 Products",
    chart_type: "Bar",
    width: 480,
    height: 320
}
```

**Example 4: Composition Pie Chart**
```javascript
{
    pivot_table_name: "Regional Sales Distribution",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H25",  // Bottom-right position
    chart_name: "Regional Sales Share",
    chart_type: "Pie",
    width: 480,
    height: 320
}
```

#### 3.4 Chart Creation Checklist
```
✓ chart_type matches data characteristics
✓ Chart sizes are consistent (or intentionally different)
✓ target_address does not overlap (consider actual chart dimensions)
✓ chart_name is concise and descriptive
✓ Each pivot table has a corresponding chart
✓ Chart positions follow visual priority (important ones top-left)
```

---

### Phase 5: Slicer Creation

#### 4.1 Slicer Field Selection Principles

```
Priority Ranking:

P0 - Must Create:
1. Time dimension (Date, Month, Quarter) - Most frequently used filter
2. Primary business dimension (Product Line, Region, Channel, etc.)

P1 - Recommended:
3. Secondary category dimension (Customer Type, Sales Rep, etc.)
4. Status fields (Order Status, Project Phase, etc.)

Selection Criteria:
✓ Different values of this field are meaningful for analysis
✓ Users need to frequently switch between different values
✓ Field exists in multiple pivot tables
✓ Moderate number of values (2-20 optimal)

Avoid:
✗ Fields with too many unique values (e.g., Order ID)
✗ Fields with too few unique values (e.g., Yes/No)
✗ Numerical fields (use filters instead of slicers)
```

#### 4.2 Slicer Layout Options

**Option A: Top Horizontal Bar (Recommended)**
```
Position calculation (based on column width ~60px):

Slicer 1 (Date):
position: { left: 10, top: 60 }
Width: ~200px

Slicer 2 (Region):
position: { left: 230, top: 60 }
Width: ~150px

Slicer 3 (Product):
position: { left: 400, top: 60 }
Width: ~150px

Slicer 4 (Channel):
position: { left: 570, top: 60 }
Width: ~150px

Advantages:
- Follows F-pattern visual flow
- Easy to operate
- Saves vertical space
```

**Option B: Left Vertical Stack**
```
Slicer 1: { left: 10, top: 60 }
Slicer 2: { left: 10, top: 180 }
Slicer 3: { left: 10, top: 300 }
Slicer 4: { left: 10, top: 420 }

Advantages:
- Wider chart area
- Good for many slicers

Note: Chart starting column needs to shift right to C or D
```

#### 4.3 Slicer Creation Examples

```javascript
// Slicer 1: Time Filter
{
    pivot_table_name: "Time Trend Analysis",
    pivot_sheet_name: "Dashboard",
    field_name: "Month",  // Must match field name in pivot table
    slicer_name: "Month Filter",
    position: {
        left: 10,
        top: 60
    }
}

// Slicer 2: Product Category
{
    pivot_table_name: "Product Category Comparison",
    pivot_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: {
        left: 230,
        top: 60
    }
}

// Slicer 3: Region
{
    pivot_table_name: "Regional Sales Distribution",
    pivot_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: {
        left: 400,
        top: 60
    }
}

// Slicer 4: Channel
{
    pivot_table_name: "Channel Analysis",
    pivot_sheet_name: "Dashboard",
    field_name: "Sales Channel",
    slicer_name: "Channel Filter",
    position: {
        left: 570,
        top: 60
    }
}
```

#### 4.4 Slicer Creation Checklist
```
✓ field_name exists in the corresponding pivot table
✓ Number of slicers controlled at 2-5
✓ position settings do not overlap
✓ slicer_name clearly describes filtering content
✓ Priority given to main pivot tables for slicer creation
```

---

### Phase 6: Slicer Connection & Formatting

#### 5.1 Important API Limitation

⚠️ **Critical Limitation**: Office JavaScript API does NOT support programmatically connecting one slicer to multiple pivot tables.

**Available Options:**

**Option A: Individual Slicers (Fully Automated)**
- Create separate slicers for each pivot table
- Fully automated, no manual steps
- More slicers on dashboard (less clean)
- Each slicer only controls one pivot table

**Option B: Manual Connection (Better User Experience)** ⭐ Recommended
- Create one slicer per dimension
- Provide user with manual connection instructions
- Cleaner dashboard appearance
- One slicer controls all pivot tables

#### 5.2 Manual Slicer Connection Guide

If using Option B, provide these instructions to users after automation completes:

```
MANUAL STEPS REQUIRED:

After the automated dashboard creation is complete, please follow these steps 
to connect slicers to multiple pivot tables:

1. Open the Excel file
2. Right-click on any slicer
3. Select "Report Connections" (or "PivotTable Connections")
4. Check all pivot tables you want this slicer to control
5. Click OK
6. Repeat for each slicer
7. (Optional) Delete duplicate slicers if you created individual ones

Requirements:
- All pivot tables must use the same source data range
- The slicer field must exist in all selected pivot tables
- Field names must match exactly across pivot tables

Tip: Create all pivot tables with the same source_range to make 
manual connection easier.
```

#### 5.3 Formatting with Code Interpreter

Use code interpreter for formatting operations not covered by the tools:

**Sort Pivot Table (Top N Analysis)**
```javascript
await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    const pivotTable = sheet.pivotTables.getItem("Top Products Ranking");
    
    // Get the row hierarchy
    const rowHierarchy = pivotTable.rowHierarchies.getItem("Product Name");
    
    // Sort by sales value descending
    rowHierarchy.sortByValues(
        Excel.SortBy.descending,
        "Sales"  // Value field name
    );
    
    await context.sync();
});
```

**Format Pivot Table Numbers**
```javascript
await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    const pivotTable = sheet.pivotTables.getItem("Time Trend Analysis");
    
    // Get the data body range
    const dataBodyRange = pivotTable.getDataBodyRange();
    dataBodyRange.load("address");
    await context.sync();
    
    // Apply number format
    const formatRange = sheet.getRange(dataBodyRange.address);
    formatRange.numberFormat = [["#,##0"]];  // Thousands separator
    
    await context.sync();
});
```

**Apply Pivot Table Style**
```javascript
await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    const pivotTable = sheet.pivotTables.getItem("Time Trend Analysis");
    
    // Apply built-in style
    pivotTable.layout.layoutType = Excel.PivotLayoutType.tabular;
    pivotTable.layout.showColumnGrandTotals = false;
    pivotTable.layout.showRowGrandTotals = false;
    
    await context.sync();
});
```

---

## Complete Workflow Example

### Scenario: E-commerce Marketing Dashboard
**Data Fields:** Date(col1), Region(col2), Product Category(col3), Product Name(col4), Sales(col5), Orders(col6), Visitors(col7)

```javascript
// ============ Step 1: Create Pivot Tables (4 tables) ============
// IMPORTANT: Create pivot tables FIRST before KPI cards

// Pivot Table 1: Monthly Trend
create_pivot_table({
    pivot_table_name: "Monthly Trend",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A50",
    rows: [1],  // Date
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 6, title: "Orders", summarize_by: "SUM" }
    ],
    filters: []
})

// Pivot Table 2: Product Comparison
create_pivot_table({
    pivot_table_name: "Product Comparison",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A70",
    rows: [3],  // Product Category
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 5, title: "Share", summarize_by: "SUM", show_as: "PERCENT_OF_COLUMN" }
    ],
    filters: []
})

// Pivot Table 3: Regional Analysis
create_pivot_table({
    pivot_table_name: "Regional Analysis",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A90",
    rows: [2],  // Region
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" }
    ],
    filters: []
})

// Pivot Table 4: Top Products
create_pivot_table({
    pivot_table_name: "Top Products",
    source_range: "Data!A1:G5000",
    target_sheet: "Dashboard",
    target_address: "A110",
    rows: [4],  // Product Name
    columns: [],
    values: [
        { column: 5, title: "Sales", summarize_by: "SUM" },
        { column: 7, title: "Conversion", summarize_by: "AVERAGE" }
    ],
    filters: []
})

// ============ Step 2: Create KPI Cards (4 cards) ============
// Create AFTER pivot tables so GETPIVOTDATA formulas work correctly

await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Dashboard");
    
    function createKPICard(range, title, formula, format, color) {
        const card = sheet.getRange(range);
        card.getCell(0, 0).values = [[title]];
        card.getCell(0, 0).format.font.size = 11;
        card.getCell(0, 0).format.font.color = "#666666";
        card.getCell(1, 0).formulas = [[formula]];
        card.getCell(1, 0).numberFormat = [[format]];
        card.getCell(1, 0).format.font.size = 24;
        card.getCell(1, 0).format.font.bold = true;
        card.getCell(1, 0).format.font.color = color;
        card.format.borders.getItem("EdgeBottom").style = "Continuous";
        card.format.borders.getItem("EdgeBottom").weight = "Medium";
        card.format.borders.getItem("EdgeBottom").color = color;
        card.format.fill.color = "#F8F9FA";
    }
    
    createKPICard("A1:C3", "Total Sales", "=GETPIVOTDATA(\"Sales\",A50)", "$#,##0", "#4472C4");
    createKPICard("D1:F3", "Order Count", "=GETPIVOTDATA(\"Orders\",A50)", "#,##0", "#70AD47");
    createKPICard("G1:I3", "Avg Order Value", "=GETPIVOTDATA(\"Sales\",A50)/GETPIVOTDATA(\"Orders\",A50)", "$#,##0", "#FFC000");
    createKPICard("J1:L3", "Conversion Rate", "=GETPIVOTDATA(\"Orders\",A50)/GETPIVOTDATA(\"Visitors\",A50)", "0.0%", "#E74C3C");
    
    await context.sync();
});

// ============ Step 3: Create Charts (4 charts) ============

// Chart 1: Sales Trend Line Chart (Top-left)
create_pivot_chart({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A5",
    chart_name: "Monthly Sales Trend",
    chart_type: "Line",
    width: 480,
    height: 320
})

// Chart 2: Product Category Column Chart (Top-right)
create_pivot_chart({
    pivot_table_name: "Product Comparison",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H5",
    chart_name: "Product Category Sales",
    chart_type: "Column",
    width: 480,
    height: 320
})

// Chart 3: Regional Pie Chart (Bottom-left)
create_pivot_chart({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "A25",
    chart_name: "Regional Sales Distribution",
    chart_type: "Pie",
    width: 480,
    height: 320
})

// Chart 4: Top Products Bar Chart (Bottom-right)
create_pivot_chart({
    pivot_table_name: "Top Products",
    pivot_sheet_name: "Dashboard",
    target_sheet: "Dashboard",
    target_address: "H25",
    chart_name: "Top 10 Products",
    chart_type: "Bar",
    width: 480,
    height: 320
})

// ============ Step 4: Create Slicers (3 slicers) ============
// Note: Slicer positions shifted down to accommodate KPI cards

// Slicer 1: Time Filter
create_slicer({
    pivot_table_name: "Monthly Trend",
    pivot_sheet_name: "Dashboard",
    field_name: "Date",
    slicer_name: "Time Filter",
    position: { left: 10, top: 120 }  // Shifted from top: 60 to top: 120
})

// Slicer 2: Product Category Filter
create_slicer({
    pivot_table_name: "Product Comparison",
    pivot_sheet_name: "Dashboard",
    field_name: "Product Category",
    slicer_name: "Product Filter",
    position: { left: 230, top: 120 }  // Shifted from top: 60 to top: 120
})

// Slicer 3: Region Filter
create_slicer({
    pivot_table_name: "Regional Analysis",
    pivot_sheet_name: "Dashboard",
    field_name: "Region",
    slicer_name: "Region Filter",
    position: { left: 400, top: 120 }  // Shifted from top: 60 to top: 120
})

// ============ Step 5: Manual Connection Required ============
// Inform user to manually connect slicers to all pivot tables
// See "Manual Slicer Connection Guide" above
```

---

## Best Practices Summary

### 1. Data Preparation
```
✓ Ensure source data has headers and consistent format
✓ Date fields use Excel date format
✓ Numerical fields contain no text
✓ Remove empty rows and columns
✓ Data range includes all records
```

### 2. Pivot Table Design
```
✓ Create 4-6 pivot tables per dashboard
✓ Each pivot table focuses on single analysis purpose
✓ Prefer rows over columns (better for charts)
✓ Place pivot tables in hidden area (after A50)
✓ Use clear names for easy reference
```

### 3. KPI Cards Design
```
✓ Create KPI cards AFTER pivot tables (GETPIVOTDATA requires existing pivot tables)
✓ Create 3-5 KPI cards maximum (avoid information overload)
✓ Place cards at the very top of dashboard (rows 1-3)
✓ Display most critical metrics (Total Sales, Order Count, etc.)
✓ Use GETPIVOTDATA formulas to reference pivot tables
✓ Format numbers appropriately ($#,##0, 0.0%, etc.)
✓ Use consistent sizing (3 columns × 3 rows per card)
✓ Apply color coding for visual hierarchy
✓ Keep titles short and descriptive (2-3 words)
✓ Test formulas work correctly with slicer filtering
```

### 4. Chart Design
```
✓ Select appropriate chart type based on data pattern
✓ Keep sizes consistent (480x320 or similar ratio)
✓ Place important charts in top-left corner
✓ Maintain reasonable spacing to avoid overlap
✓ Use concise, clear titles
✓ Avoid 3D effects and excessive decoration
```

### 5. Slicer Design
```
✓ Select 2-4 most frequently used filter dimensions
✓ Place consistently at top or left side
✓ Ensure field_name exactly matches pivot table field
✓ Set position reasonably to avoid overlap
✓ Plan for manual connection to multiple pivot tables
```

### 6. Layout Principles
```
✓ Follow F-pattern or Z-pattern visual flow
✓ Place core KPIs in top-left
✓ Group related charts together
✓ Maintain visual balance
✓ Provide adequate white space
```

---

## Quality Checklist

After creation, verify the following:

### Functionality Check
- [ ] All pivot tables created correctly with data
- [ ] All charts display correctly with accurate data
- [ ] All slicers function normally
- [ ] Slicer filtering updates charts correctly (if connected)
- [ ] No error messages or warnings

### Visual Check
- [ ] Chart positions do not overlap
- [ ] Chart sizes are coordinated and consistent
- [ ] Slicers are aligned neatly
- [ ] Overall layout is balanced and attractive
- [ ] Color scheme is professional (if customized)

### Business Logic Check
- [ ] Displayed metrics meet business requirements
- [ ] Analysis dimensions are reasonably selected
- [ ] Chart types match data characteristics
- [ ] Filter dimensions cover main analysis needs
- [ ] Dashboard answers core business questions

---

## Troubleshooting

### Common Issues & Solutions:

**Issue 1: Pivot Table Creation Failed**
```
Cause: source_range doesn't include headers or incorrect format
Solution: Ensure range format is "SheetName!A1:H100" and includes first row headers
```

**Issue 2: Chart Displays Blank**
```
Cause: pivot_table_name or pivot_sheet_name spelling error
Solution: Ensure names exactly match those in create_pivot_table
```

**Issue 3: Slicer Cannot Filter**
```
Cause: field_name doesn't match actual field name in pivot table
Solution: Check actual field name in pivot table (may be "Product Category" not "Category")
```

**Issue 4: Chart Position Overlap**
```
Cause: target_address calculation error, didn't account for actual chart size
Solution:
- Horizontal spacing at least 8 columns (~480px)
- Vertical spacing at least 20 rows (~320px + margin)
```

**Issue 5: Slicer Not Visible**
```
Cause: position outside visible area or overlaps with chart
Solution: Adjust left and top values, ensure within visible range (left < 800, top < 600)
```

**Issue 6: Cannot Connect Slicer to Multiple Pivot Tables**
```
Cause: API limitation - Office JavaScript doesn't support this operation
Solution: Provide manual connection instructions to user (see Phase 5.2)
```

---

## Field Mapping Template

Use this template before creating dashboards:

```
Data Source: __________ Sheet
Data Range: A1:____

Field Mapping:
Column 1 (A): __________ [Dimension/Measure] - Use for [Row/Column/Value/Filter]
Column 2 (B): __________ [Dimension/Measure] - Use for [Row/Column/Value/Filter]
Column 3 (C): __________ [Dimension/Measure] - Use for [Row/Column/Value/Filter]
Column 4 (D): __________ [Dimension/Measure] - Use for [Row/Column/Value/Filter]
Column 5 (E): __________ [Dimension/Measure] - Use for [Row/Column/Value/Filter]
...

Core Metrics:
1. __________ (Column #: __, Aggregation: SUM/AVG/COUNT)
2. __________ (Column #: __, Aggregation: SUM/AVG/COUNT)
3. __________ (Column #: __, Aggregation: SUM/AVG/COUNT)

Main Dimensions:
1. __________ (Column #: __) - Create Slicer: Yes/No
2. __________ (Column #: __) - Create Slicer: Yes/No
3. __________ (Column #: __) - Create Slicer: Yes/No
```

---

## Summary

This skill provides a complete workflow for creating professional Excel dashboards:

1. **Analysis & Planning**: Understand data, define goals, design layout
2. **Create Pivot Tables**: 4-6 pivot tables, each with single focus
3. **Create KPI Cards**: Display 3-5 key metrics at the top using GETPIVOTDATA formulas
4. **Create Charts**: Select appropriate types, unified sizes, reasonable layout
5. **Create Slicers**: 2-4 core filter dimensions, easy operation
6. **Manual Connection**: Connect slicers to multiple pivot tables (API limitation)
7. **Quality Check**: Comprehensive verification of functionality, visuals, and business logic

**Key Success Factors:**
- Correct workflow order: Pivot tables BEFORE KPI cards (GETPIVOTDATA requires existing pivot tables)
- KPI cards provide immediate insight into core metrics
- Reasonable pivot table design (one table, one purpose)
- Chart types match data characteristics
- Layout follows visual priority (KPI Cards → Slicers → Charts)
- Slicers cover core filtering needs
- Clear documentation of API limitations
- GETPIVOTDATA formulas ensure KPI cards update with data

**Recommended Additional Capabilities:**
If Office JavaScript API adds these features in the future, this skill could be enhanced:
1. Programmatic slicer connection to multiple pivot tables
2. Advanced pivot table formatting API
3. Conditional formatting for pivot tables
4. More granular chart customization options
5. Native KPI card component (currently using formatted cell ranges)
