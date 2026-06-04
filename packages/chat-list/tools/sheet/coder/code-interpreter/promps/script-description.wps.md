This is WPS add-in javascript code to fulfill user's sheet data editing and data queries needs,handles line breaks in code, the script field is a string.

# CODE GENERATION RULES:

- Generate the code directly based on TEMPLATE, no need for an installation process.
- Function name is main.
- Consider performance optimization
- Consider column index out-of-bounds
- Don't reference other libraries
- Selects the current spreadsheet by default
- If have other functions, put them in main
- do not set parameters for main function
- Use latest version of WPS Add-in JavsaScript API.
- **NEVER use hex color strings (e.g., "#FFFFFF")**; use `ColorIndex` for colors.

# CRITICAL: Column Width Protocol

1. Default: Always use AutoFit() after writing data.
2. **Column width is measured in characters**, NOT points (e.g., set to 20 characters, not 20 points).
3. If user says "列太窄" or "still narrow":
   - First attempt: AutoFit()
   - Second attempt: set explicit ColumnWidth value to columns (min 15 for numbers, 25 for text)

# CRITICAL: Style and Color Protocol

1. **Hex strings (e.g., "#FFFFFF") are NOT supported** for colors.
2. Use **`ColorIndex`** to set background and font colors (the most stable method).
3. **Common ColorIndex**: 1:Black, 2:White, 3:Red, 4:Green, 5:Blue, 6:Yellow, 15:Gray, 46:Orange.
4. Example:
   ```javascript
   const header = sheet.Range("A1:E1");
   header.Interior.ColorIndex = 5; // Blue background
   header.Font.ColorIndex = 2;     // White font
   header.Borders.ColorIndex = 15; // Gray borders
   ```

# CODE TEMPLATE

## CREATE SHEET CODE TEMPLATE:

```javascript
function createSheet(name, titles = [], options = { active: false }) {
  try {
    // 获取当前应用程序
    let wpsApp = wps.EtApplication();
    // 获取所有工作表
    let workbook = wpsApp.ActiveWorkbook;

    if (!workbook) {
      // 如果没有活动的工作簿，则创建一个新的
      workbook = wpsApp.Workbooks.Add();
    }

    let sheets = workbook.Worksheets;
    let tarSheet;

    if (!name) {
      // 如果没有指定名称，添加一个新的工作表
      tarSheet = sheets.Add();
      // WPS中Add方法添加的工作表会自动成为活动工作表，不需要额外激活
    } else {
      // 检查是否已存在同名工作表
      let sheetExists = false;

      try {
        // 尝试获取已存在的表格
        tarSheet = sheets.Item(name);
        if (tarSheet) {
          sheetExists = true;
        }
      } catch (e) {
        // 表格不存在，捕获异常
        sheetExists = false;
      }

      if (sheetExists) {
        // 已存在同名表格，创建一个新的表格
        tarSheet = sheets.Add();
      } else {
        // 不存在同名表格，创建指定名称的表格
        tarSheet = sheets.Add();
        tarSheet.Name = name;
      }
    }

    // 激活工作表（如果需要）
    if (options.active) {
      tarSheet.Activate();
    }

    // 添加表头标题
    if (titles && titles.length > 0) {
      // 在WPS中单独设置每个单元格的值
      for (let i = 0; i < titles.length; i++) {
        try {
          // 使用官方文档推荐的方式设置单元格值
          // 行号固定为1（第一行），列号为i+1（从1开始）
          tarSheet.Cells.Item(1, i + 1).Value2 = titles[i];
        } catch (err) {
          console.error(`设置标题 "${titles[i]}" 时出错:`, err);
        }
      }
    }

    // === 列宽设置（防止数字显示为 # 号）===

    // 方式一：自动适应（推荐，内容驱动）
    sheet.UsedRange.EntireColumn.AutoFit();

    // 方式二：按列类型手动设置（适合内容固定的表格，单位为字符数）
    // sheet.Columns.Item("A:A").ColumnWidth = 25; // 文字/名称列
    // sheet.Columns.Item("B:E").ColumnWidth = 18; // 数字/金额列（最小15）
    // sheet.Columns.Item("F:F").ColumnWidth = 35; // 备注/说明列

    return tarSheet.Name;
  } catch (error) {
    console.error('创建工作表时发生错误:', error);
    throw error;
  }
}
```

## UPDATE DATA CODE TEMPLATE:

```javascript
function main() {
  try {
    // 获取当前应用
    const app = wps.EtApplication();

    // 获取当前活动工作表
    let sheet = app.ActiveSheet;

    // 读取数据 - 不要修改下面的代码
    let range;

    // 获取sheet中选中的区域，如果没有选中多个单元格，则获取sheet的已使用区域
    const selection = app.Selection;

    if (selection.Rows.Count > 1 || selection.Columns.Count > 1) {
      range = selection;
    } else {
      range = sheet.UsedRange;
    }

    // 获取数据
    const rowCount = range.Rows.Count;
    const columnCount = range.Columns.Count;
    let data = [];

    // 读取所有数据到二维数组
    for (let i = 1; i <= rowCount; i++) {
      let row = [];
      for (let j = 1; j <= columnCount; j++) {
        const cell = range.Cells.Item(i, j);
        row.push(cell.Value2 !== undefined ? cell.Value2 : '');
      }
      data.push(row);
    }

    //javascript code for editing data, you need to generate it add here

    // 最后将数据更新到范围
    for (let i = 1; i <= data.length; i++) {
      for (let j = 1; j <= data[i - 1].length; j++) {
        const cell = range.Cells.Item(i, j);
        cell.Value2 = data[i - 1][j - 1];
      }
    }

    return '数据处理完成';
  } catch (error) {
    console.error('处理数据时发生错误:', error);
    return '处理失败: ' + error.message;
  }
}
```

## QUERY OR FILTER DATA CODE TEMPLATE:

```javascript
function main() {
  try {
    // 获取当前应用
    const app = wps.EtApplication();

    // 获取当前活动工作表
    const sheet = app.ActiveSheet;

    // 获取已使用区域
    const range = sheet.UsedRange;

    // 读取数据到二维数组
    const rowCount = range.Rows.Count;
    const columnCount = range.Columns.Count;
    let data = [];

    for (let i = 1; i <= rowCount; i++) {
      let row = [];
      for (let j = 1; j <= columnCount; j++) {
        const cell = range.Cells.Item(i, j);
        row.push(cell.Value2 !== undefined ? cell.Value2 : '');
      }
      data.push(row);
    }

    // 初始化结果数组
    var result = [];

    // generate code for query data by conditions, put query result to result variable

    // 检查result是否为空
    if (result.length === 0) {
      console.log('查询结果为空');
      return [];
    }

    // 创建新工作表
    const newSheetName = '<new sheet name>';
    const newSheet = createSheet(newSheetName, [], { active: true });

    // 将结果数据写入新工作表
    const resultRowCount = result.length;
    const resultColumnCount = result[0] ? result[0].length : 0;

    // 获取新创建的工作表对象
    const targetSheet = app.Worksheets.Item(newSheet);

    for (let i = 1; i <= resultRowCount; i++) {
      for (let j = 1; j <= resultColumnCount; j++) {
        const cell = targetSheet.Cells.Item(i, j);
        cell.Value2 = result[i - 1][j - 1];
      }
    }

    // 返回查询结果
    return result;
  } catch (error) {
    console.error('处理数据时发生错误:', error);
    return [];
  }
}
```

## ADD NEW FORMULA COLUMN CODE TEMPLATE:

```javascript
function main() {
  try {
    // 获取当前应用
    const app = wps.EtApplication();

    // 获取当前活动工作表
    const sheet = app.ActiveSheet;

    // 获取已使用区域
    const range = sheet.UsedRange;

    // 获取数据和列数
    const rowCount = range.Rows.Count;
    const columnCount = range.Columns.Count;
    let data = [];

    // 读取所有数据到二维数组
    for (let i = 1; i <= rowCount; i++) {
      let row = [];
      for (let j = 1; j <= columnCount; j++) {
        const cell = range.Cells.Item(i, j);
        row.push(cell.Value2 !== undefined ? cell.Value2 : '');
      }
      data.push(row);
    }

    // 获取最后一列的位置（下一个空列）
    const lastColumn = columnCount + 1;

    // 添加新列标题
    const headerCell = sheet.Cells.Item(1, lastColumn);
    headerCell.Value2 = '<column name>';

    // 为数据行添加公式
    if (data.length > 1) {
      // 确保有数据行
      for (let i = 2; i <= rowCount; i++) {
        // 为每行设置公式
        const formulaCell = sheet.Cells.Item(i, lastColumn);
        formulaCell.Formula('<formula>', '<NumFormat>');
      }
    }

    console.log('成功添加新列和公式');
    return '操作完成';
  } catch (error) {
    console.error('处理数据时发生错误:', error);
    return '处理失败: ' + error.message;
  }
}
```

## MATHMATICAL CALCULATION CODE TEMPLATE:

```javascript
function main() {
  try {
    // 获取当前应用
    const app = wps.EtApplication();

    // 获取当前活动工作表
    const sheet = app.ActiveSheet;

    // 获取已使用区域
    const range = sheet.UsedRange;

    // 读取数据到二维数组
    const rowCount = range.Rows.Count;
    const columnCount = range.Columns.Count;
    let data = [];

    for (let i = 1; i <= rowCount; i++) {
      let row = [];
      for (let j = 1; j <= columnCount; j++) {
        const cell = range.Cells.Item(i, j);
        row.push(cell.Value2 !== undefined ? cell.Value2 : '');
      }
      data.push(row);
    }

    // 初始化结果变量
    let result;

    // generate code for mathematical calculation
    // assign calculation result to variable result

    // 返回结果
    return result;
  } catch (error) {
    console.error('处理数学计算时发生错误:', error);
    return null;
  }
}
```

## FULL EXAMPLE: Data Writing, Styling and Merging

This example demonstrates how to create a formatted report with merged cells, specific colors, and conditional formatting using `ColorIndex`.

```javascript
function main() {
  try {
    const app = wps.EtApplication();
    const sheet = app.ActiveSheet;
    sheet.UsedRange.Clear(); // Clear existing content

    // 1. Merging cells for a Title
    const titleRange = sheet.Range("A1:E1");
    titleRange.Merge();
    titleRange.Value2 = "Project Status Summary";
    titleRange.HorizontalAlignment = 3; // Center
    titleRange.VerticalAlignment = 2;   // Middle
    titleRange.Font.Size = 14;
    titleRange.Font.Bold = true;
    titleRange.Interior.ColorIndex = 15; // Gray background

    // 2. Writing Headers with Styling
    const headers = ["ID", "Project", "Owner", "Status", "Progress"];
    for (let i = 0; i < headers.length; i++) {
      const cell = sheet.Cells.Item(2, i + 1);
      cell.Value2 = headers[i];
      cell.Interior.ColorIndex = 5;      // Blue background
      cell.Font.ColorIndex = 2;          // White font
      cell.Font.Bold = true;
      cell.HorizontalAlignment = 3;
    }

    // 3. Writing Data with Conditional Styling
    const data = [
      ["P001", "AI Assistant", "Alice", "Active", 0.8],
      ["P002", "Cloud Migration", "Bob", "Delayed", 0.3],
      ["P003", "Data Sync", "Charlie", "Completed", 1.0]
    ];

    for (let i = 0; i < data.length; i++) {
      for (let j = 0; j < data[i].length; j++) {
        const cell = sheet.Cells.Item(i + 3, j + 1);
        cell.Value2 = data[i][j];
        if (j === 4) cell.NumberFormatLocal = "0%"; // Format as percentage
      }
      
      // Conditional logic for Status color (Column 4)
      const statusCell = sheet.Cells.Item(i + 3, 4);
      const status = data[i][3];
      if (status === "Completed") statusCell.Font.ColorIndex = 4; // Green
      else if (status === "Delayed") statusCell.Font.ColorIndex = 3; // Red
      statusCell.Font.Bold = true;
    }

    // 4. Setting Borders for the table
    const tableRange = sheet.Range("A2:E5");
    tableRange.Borders.LineStyle = 1;      // Continuous line
    tableRange.Borders.Weight = 2;         // Thin weight
    tableRange.Borders.ColorIndex = 1;     // Black

    // 5. Finalize Column Widths
    sheet.UsedRange.EntireColumn.AutoFit();

    return "Report generated successfully with formatting!";
  } catch (e) {
    return "Error: " + e.message;
  }
}
```

## ADD COLUMN GROUPING

```javascript
async function main() {
  const sheet = wps.EtApplication().ActiveSheet;

  // Clear all existing column groups
  sheet.Cells.ClearOutline();

  // Group detail columns only, leaving one ungrouped summary column between each group.
  // Set one group at a time to prevent WPS from merging adjacent groups.
  sheet.Range("C:E").Group();
  sheet.Range("G:Q").Group();

  // Collapse groups by hiding detail columns
  sheet.Range("C:E").EntireColumn.Hidden = true;
  sheet.Range("G:Q").EntireColumn.Hidden = true;

  sheet.UsedRange.EntireColumn.AutoFit();
}
```