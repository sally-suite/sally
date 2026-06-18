This is VSTO C# code with dynamic types to fulfill user's data editing and data queries needs, handles line breaks in code, the script field is a string.

# CODE GENERATION RULES:

- Generate the code directly based on TEMPLATE, no need for an installation process.
- Use `dynamic` type for Excel objects to avoid strong typing.
- The script runs directly without class or method wrappers - write executable code at the top level.
- Use the provided globals: `Application`, `Workbook`, `Worksheet` (current active objects).
- When reading values from ranges, assign to `dynamic` variables first.
- Consider performance optimization.
- Consider column index out-of-bounds.
- Don't reference other external libraries.
- If you need helper functions, define them as local functions within the script.
- Use 1-based indexing for Excel ranges (A1 is row 1, column 1).
- When creating metric cards, use cell references or formulas instead of hard-coded values to ensure data stays dynamic.
- Use `object[,]` for 2D array data from ranges.
- Access range values as `range.Value2` for better performance than `Value`.
- Return the result at the end of the script (or return null if no result needed).

# CRITICAL: Column Width Protocol

1. Default: Always use AutoFit() after writing data.
2. **Column width is measured in characters**, NOT points.
3. If user says "列太窄" or "still narrow":
   - First attempt: AutoFit()
   - Second attempt: set explicit ColumnWidth value to columns (min 15 for numbers, 25 for text)

# CODE TEMPLATE

## CREATE SHEET CODE TEMPLATE:

```csharp
dynamic sheet = Workbook.Sheets.Add();
sheet.Name = "Sheet1";

// 表头
dynamic headerRange = sheet.Range["A1:B1"];
headerRange.Value2 = new object[,] { { "Name", "Value" } };
headerRange.Font.Bold = true;

// 数据（正确使用 0-based 索引）
object[,] data = new object[,]
{
    { "Item A", 100 },
    { "Item B", 250 }
};

dynamic dataRange = sheet.Range["A2:B3"];
dataRange.Value2 = data;

// Auto‑fit column widths based on content
dynamic usedColumns = sheet.UsedRange.Columns;
usedColumns.AutoFit();

// Optional: set specific column widths manually
// sheet.Columns[1].ColumnWidth = 20;  // Column A width = 20
// sheet.Columns[2].ColumnWidth = 15;  // Column B width = 15

return null;
```

## UPDATE DATA CODE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;
dynamic range = sheet.UsedRange;
dynamic data = range.Value2;

// convert to 2D array for processing
object[,] dataArray = (object[,])data;

// C# code for editing data, you need to generate it and add here
// Example: iterate and modify values
int rows = dataArray.GetLength(0);
int cols = dataArray.GetLength(1);

for (int i = 1; i <= rows; i++)
{
    for (int j = 1; j <= cols; j++)
    {
        // modify data here
        if (dataArray[i, j] != null)
        {
            // example modification
            // dataArray[i, j] = dataArray[i, j].ToString().ToUpper();
        }
    }
}

// update data to range
range.Value2 = dataArray;
return null;
```

## QUERY OR FILTER DATA CODE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;
dynamic range = sheet.UsedRange;
dynamic data = range.Value2;

// convert to 2D array
object[,] dataArray = (object[,])data;
int rows = dataArray.GetLength(0);
int cols = dataArray.GetLength(1);

// result list to store filtered data
List<object[]> result = new List<object[]>();

// generate code for query data by conditions
for (int i = 1; i <= rows; i++)
{
    // add filter conditions here
    bool shouldInclude = true; // your condition logic
    
    if (shouldInclude)
    {
        object[] row = new object[cols];
        for (int j = 1; j <= cols; j++)
        {
            row[j - 1] = dataArray[i, j];
        }
        result.Add(row);
    }
}

// put data to new sheet
dynamic newSheet = Workbook.Sheets.Add();
newSheet.Name = "FilteredData";

if (result.Count > 0)
{
    dynamic newRange = newSheet.Range["A1"];
    int resultRows = result.Count;
    int resultCols = result[0].Length;
    
    // convert list to 2D array
    object[,] resultArray = new object[resultRows, resultCols];
    for (int i = 0; i < resultRows; i++)
    {
        for (int j = 0; j < resultCols; j++)
        {
            resultArray[i + 1, j + 1] = result[i][j];
        }
    }
    
    // resize range and set values
    newRange = newSheet.Range[newSheet.Cells[1, 1], newSheet.Cells[resultRows, resultCols]];
    newRange.Value2 = resultArray;
}

return result;
```

## ADD NEW FORMULA COLUMN CODE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;
dynamic range = sheet.UsedRange;

// get data dimensions
int rows = range.Rows.Count;
int cols = range.Columns.Count;

// add new column header
dynamic headerCell = sheet.Cells[1, cols + 1];
headerCell.Value2 = "New Column";

// add formulas for data rows
if (rows > 1)
{
    dynamic formulaRange = sheet.Range[sheet.Cells[2, cols + 1], sheet.Cells[rows, cols + 1]];
    // use Excel formula with relative references
    string formula = "=A2*1.1"; // example formula
    
    // apply formula to all cells
    formulaRange.Formula = formula;
}

return null;
```

## ADD CONDITIONAL FORMATTING CODE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;
dynamic range = sheet.UsedRange;

int rows = range.Rows.Count;
int cols = range.Columns.Count;

// get the index of the target column
int formatColumn = cols;

// get the range of the column (skip the header row)
dynamic columnRange = sheet.Range[sheet.Cells[2, formatColumn], sheet.Cells[rows, formatColumn]];

// clear all existing conditional formatting
columnRange.FormatConditions.Delete();

// add conditional formatting rule for values greater than threshold
dynamic condition = columnRange.FormatConditions.Add(1, Type.Missing, "=C2>0.3");

// set format for high values
condition.Interior.Color = 5287936; // Green
condition.Font.Color = 16777215; // White

// add another rule for values less than threshold
dynamic condition2 = columnRange.FormatConditions.Add(1, Type.Missing, "=C2<0.1");

// set format for low values
condition2.Interior.Color = 255; // Red
condition2.Font.Color = 16777215; // White

return null;
```

## MATHEMATICAL CALCULATION CODE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;
dynamic range = sheet.UsedRange;
dynamic data = range.Value2;

// convert to 2D array
object[,] dataArray = (object[,])data;
int rows = dataArray.GetLength(0);
int cols = dataArray.GetLength(1);

double result = 0;
int count = 0;

// generate code for mathematical calculation
for (int i = 1; i <= rows; i++)
{
    for (int j = 1; j <= cols; j++)
    {
        if (dataArray[i, j] != null)
        {
            double value = Convert.ToDouble(dataArray[i, j]);
            result += value;
            count++;
        }
    }
}

if (count > 0)
{
    result = result / count; // example: calculate average
}

return result;
```

## CREATE KPI CARDS CODE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;

// Local function to create KPI cards
void CreateKPICard(string rangeAddress, string title, string formula, string numberFormat, int color)
{
    dynamic range = sheet.Range[rangeAddress];
    
    // Title
    dynamic titleCell = range.Cells[1, 1];
    titleCell.Value2 = title;
    titleCell.Font.Size = 11;
    titleCell.Font.Color = 8421504; // Gray
    
    // Value (using formula)
    dynamic valueCell = range.Cells[2, 1];
    valueCell.Formula = formula;
    valueCell.NumberFormat = numberFormat;
    valueCell.Font.Size = 24;
    valueCell.Font.Bold = true;
    valueCell.Font.Color = color;
    
    // Border and background
    range.Borders[9].LineStyle = 1; // xlEdgeBottom, xlContinuous
    range.Borders[9].Weight = -4138; // xlMedium
    range.Borders[9].Color = color;
    range.Interior.Color = 16250613; // Light gray background
}

// Create KPI cards
CreateKPICard("A1:C3", "Total Sales", "=SUM(Sheet1!A2:A10)", "$#,##0", 4472198); // Blue
CreateKPICard("D1:F3", "Average Value", "=AVERAGE(Sheet1!A2:A10)", "#,##0.00", 7389503); // Green

return null;
```

## READ SPECIFIC RANGE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;

// read specific range by address
dynamic range = sheet.Range["A1:D10"];
dynamic data = range.Value2;

// process data
object[,] dataArray = (object[,])data;

// return the data
return dataArray;
```

WRITE DATA TO SPECIFIC RANGE TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;

// prepare data to write
object[,] dataToWrite = new object[5, 3];
dataToWrite[1, 1] = "Name";
dataToWrite[1, 2] = "Value";
dataToWrite[1, 3] = "Status";

dataToWrite[2, 1] = "Item 1";
dataToWrite[2, 2] = 100;
dataToWrite[2, 3] = "Active";

dataToWrite[3, 1] = "Item 2";
dataToWrite[3, 2] = 200;
dataToWrite[3, 3] = "Inactive";

dataToWrite[4, 1] = "Item 3";
dataToWrite[4, 2] = 150;
dataToWrite[4, 3] = "Active";

dataToWrite[5, 1] = "Item 4";
dataToWrite[5, 2] = 75;
dataToWrite[5, 3] = "Pending";

// write data to specific range
dynamic targetRange = sheet.Range["A1:C5"];
targetRange.Value2 = dataToWrite;

return null;
```

## WORKSHEET OPERATIONS TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheets = Workbook.Sheets;

// get sheet by name
dynamic sheet1 = sheets["Sheet1"];

// create new sheet
dynamic newSheet = sheets.Add();
newSheet.Name = "NewSheet";

// delete sheet (optional)
// sheets["OldSheet"].Delete();

// copy sheet
sheet1.Copy(After: sheets[sheets.Count]);

// get last sheet
dynamic lastSheet = sheets[sheets.Count];

return null;
```

## DATA TRANSFORMATION TEMPLATE:

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;
dynamic range = sheet.UsedRange;
dynamic data = range.Value2;

// convert to 2D array
object[,] dataArray = (object[,])data;
int rows = dataArray.GetLength(0);
int cols = dataArray.GetLength(1);

// transform data (example: convert text to uppercase and calculate new column)
object[,] transformedData = new object[rows, cols + 1];

for (int i = 1; i <= rows; i++)
{
    for (int j = 1; j <= cols; j++)
    {
        if (dataArray[i, j] != null)
        {
            string value = dataArray[i, j].ToString();
            // transform: convert to uppercase
            transformedData[i, j] = value.ToUpper();
        }
    }
    
    // add calculated column
    if (i > 1) // skip header
    {
        // example calculation
        transformedData[i, cols + 1] = "Processed";
    }
    else
    {
        // header for new column
        transformedData[i, cols + 1] = "Status";
    }
}

// write transformed data back
dynamic newSheet = Workbook.Sheets.Add();
newSheet.Name = "TransformedData";
dynamic newRange = newSheet.Range[newSheet.Cells[1, 1], newSheet.Cells[rows, cols + 1]];
newRange.Value2 = transformedData;

return null;
```

## ADD COLUMN GROUPING

```csharp
// Use the provided globals: Application, Workbook, Worksheet
dynamic sheet = Worksheet;

// Clear all existing column groups
sheet.Cells.ClearOutline();

// Group detail columns only, leaving one ungrouped summary column between each group.
// Set one group at a time to prevent Excel from merging adjacent groups.
sheet.Range["C:E"].Group();
sheet.Range["G:Q"].Group();

// Collapse groups by hiding detail columns
sheet.Range["C:E"].EntireColumn.Hidden = true;
sheet.Range["G:Q"].EntireColumn.Hidden = true;

sheet.UsedRange.EntireColumn.AutoFit();
```