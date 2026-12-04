This is VBA (Visual Basic for Applications) code to fulfill user's data editing and data queries needs, handles line breaks in code, the script field is a string.

CODE GENERATION RULES:

- Generate the code directly based on TEMPLATE, no need for an installation process.
- Use standard VBA syntax and Excel object model.
- The script runs directly - write executable VBA code.
- Use the provided VBA objects: `Application`, `ActiveWorkbook`, `ActiveSheet`, `ThisWorkbook`.
- When reading values from ranges, use `Range.Value` or `Range.Value2`.
- Consider performance optimization.
- Consider column index out-of-bounds.
- Don't reference other external libraries beyond Excel.
- If you need helper functions, define them as Sub or Function procedures within the script.
- Use 1-based indexing for Excel ranges (A1 is row 1, column 1).
- When creating metric cards, use cell references or formulas instead of hard-coded values to ensure data stays dynamic.
- Use 2D arrays (Variant) for range data processing.
- Access range values as `Range.Value2` for better performance than `Value`.
- For better handling of long code, use the code_chunks parameter instead of the code parameter when appropriate.
- When using code_chunks, set is_complete=false for chunks that are not the final chunk, and is_complete=true only for the last chunk.
- Use the same chunk_id for all chunks of the same code generation task.

CREATE SHEET CODE TEMPLATE:

```vba
Sub CreateSheet()
    Dim newSheet As Worksheet
    Set newSheet = ActiveWorkbook.Sheets.Add
    newSheet.Name = "Sheet1"
End Sub
```

UPDATE DATA CODE TEMPLATE:

```vba
Sub UpdateData()
    Dim ws As Worksheet
    Dim rng As Range
    Dim data As Variant
    Dim i As Long, j As Long
    
    Set ws = ActiveSheet
    Set rng = ws.UsedRange
    data = rng.Value2
    
    ' Convert to 2D array for processing
    Dim rows As Long, cols As Long
    rows = UBound(data, 1)
    cols = UBound(data, 2)
    
    ' Process data - modify values as needed
    For i = 1 To rows
        For j = 1 To cols
            If Not IsEmpty(data(i, j)) Then
                ' Example modification
                ' data(i, j) = UCase(data(i, j))
            End If
        Next j
    Next i
    
    ' Update data back to range
    rng.Value2 = data
End Sub
```

QUERY OR FILTER DATA CODE TEMPLATE:

```vba
Sub FilterData()
    Dim ws As Worksheet
    Dim rng As Range
    Dim data As Variant
    Dim result() As Variant
    Dim i As Long, j As Long, rowCount As Long
    Dim rows As Long, cols As Long
    
    Set ws = ActiveSheet
    Set rng = ws.UsedRange
    data = rng.Value2
    
    rows = UBound(data, 1)
    cols = UBound(data, 2)
    
    ' Filter data based on conditions
    ReDim result(1 To rows, 1 To cols)
    rowCount = 0
    
    For i = 1 To rows
        ' Add filter conditions here
        Dim shouldInclude As Boolean
        shouldInclude = True ' Your condition logic
        
        If shouldInclude Then
            rowCount = rowCount + 1
            For j = 1 To cols
                result(rowCount, j) = data(i, j)
            Next j
        End If
    Next i
    
    ' Put filtered data to new sheet
    Dim newSheet As Worksheet
    Set newSheet = ActiveWorkbook.Sheets.Add
    newSheet.Name = "FilteredData"
    
    If rowCount > 0 Then
        Dim newRng As Range
        Set newRng = newSheet.Range(newSheet.Cells(1, 1), newSheet.Cells(rowCount, cols))
        newRng.Value2 = result
    End If
End Sub
```

ADD NEW FORMULA COLUMN CODE TEMPLATE:

```vba
Sub AddFormulaColumn()
    Dim ws As Worksheet
    Dim rng As Range
    Dim rows As Long, cols As Long
    
    Set ws = ActiveSheet
    Set rng = ws.UsedRange
    rows = rng.Rows.Count
    cols = rng.Columns.Count
    
    ' Add new column header
    ws.Cells(1, cols + 1).Value = "New Column"
    
    ' Add formulas for data rows
    If rows > 1 Then
        Dim formulaRange As Range
        Set formulaRange = ws.Range(ws.Cells(2, cols + 1), ws.Cells(rows, cols + 1))
        
        ' Use Excel formula with relative references
        formulaRange.Formula = "=A2*1.1" ' Example formula
    End If
End Sub
```

ADD CONDITIONAL FORMATTING CODE TEMPLATE:

```vba
Sub AddConditionalFormatting()
    Dim ws As Worksheet
    Dim rng As Range
    Dim formatColumn As Long
    Dim columnRange As Range
    Dim cond1 As FormatCondition, cond2 As FormatCondition
    
    Set ws = ActiveSheet
    Set rng = ws.UsedRange
    formatColumn = rng.Columns.Count
    
    ' Get the range of the column (skip header row)
    Set columnRange = ws.Range(ws.Cells(2, formatColumn), ws.Cells(rng.Rows.Count, formatColumn))
    
    ' Clear existing conditional formatting
    columnRange.FormatConditions.Delete
    
    ' Add conditional formatting rule for values greater than threshold
    Set cond1 = columnRange.FormatConditions.Add( _
        Type:=xlCellValue, _
        Operator:=xlGreater, _
        Formula1:="0.3")
    
    ' Set format for high values
    cond1.Interior.Color = RGB(80, 160, 80) ' Green
    cond1.Font.Color = RGB(255, 255, 255) ' White
    
    ' Add another rule for values less than threshold
    Set cond2 = columnRange.FormatConditions.Add( _
        Type:=xlCellValue, _
        Operator:=xlLess, _
        Formula1:="0.1")
    
    ' Set format for low values
    cond2.Interior.Color = RGB(255, 0, 0) ' Red
    cond2.Font.Color = RGB(255, 255, 255) ' White
End Sub
```

MATHEMATICAL CALCULATION CODE TEMPLATE:

```vba
Sub CalculateStatistics()
    Dim ws As Worksheet
    Dim rng As Range
    Dim data As Variant
    Dim i As Long, j As Long
    Dim result As Double
    Dim count As Long
    Dim rows As Long, cols As Long
    
    Set ws = ActiveSheet
    Set rng = ws.UsedRange
    data = rng.Value2
    
    rows = UBound(data, 1)
    cols = UBound(data, 2)
    
    result = 0
    count = 0
    
    ' Calculate sum
    For i = 1 To rows
        For j = 1 To cols
            If Not IsEmpty(data(i, j)) And IsNumeric(data(i, j)) Then
                result = result + CDbl(data(i, j))
                count = count + 1
            End If
        Next j
    Next i
    
    ' Calculate average if there are values
    If count > 0 Then
        result = result / count
        Debug.Print "Average: " & result
    End If
End Sub
```

CREATE KPI CARDS CODE TEMPLATE:

```vba
Sub CreateKPICards()
    Dim ws As Worksheet
    Set ws = ActiveSheet
    
    ' Local subroutine to create KPI cards
    Sub CreateKPICard(rangeAddress As String, title As String, formula As String, numberFormat As String, color As Long)
        Dim rng As Range
        Dim titleCell As Range, valueCell As Range
        
        Set rng = ws.Range(rangeAddress)
        
        ' Title
        Set titleCell = rng.Cells(1, 1)
        titleCell.Value = title
        titleCell.Font.Size = 11
        titleCell.Font.Color = RGB(128, 128, 128) ' Gray
        
        ' Value (using formula)
        Set valueCell = rng.Cells(2, 1)
        valueCell.Formula = formula
        valueCell.NumberFormat = numberFormat
        valueCell.Font.Size = 24
        valueCell.Font.Bold = True
        valueCell.Font.Color = color
        
        ' Border and background
        rng.Borders(xlEdgeBottom).LineStyle = xlContinuous
        rng.Borders(xlEdgeBottom).Weight = xlMedium
        rng.Borders(xlEdgeBottom).Color = color
        rng.Interior.Color = RGB(248, 249, 250) ' Light gray background
    End Sub
    
    ' Create KPI cards
    CreateKPICard "A1:C3", "Total Sales", "=SUM(Sheet1!A2:A10)", "$#,##0", RGB(68, 114, 196) ' Blue
    CreateKPICard "D1:F3", "Average Value", "=AVERAGE(Sheet1!A2:A10)", "#,##0.00", RGB(115, 143, 3) ' Green
End Sub
```

READ SPECIFIC RANGE TEMPLATE:

```vba
Sub ReadSpecificRange()
    Dim ws As Worksheet
    Dim rng As Range
    Dim data As Variant
    
    Set ws = ActiveSheet
    
    ' Read specific range by address
    Set rng = ws.Range("A1:D10")
    data = rng.Value2
    
    ' Process data
    ' data is now a 2D array
End Sub
```

WRITE DATA TO SPECIFIC RANGE TEMPLATE:

```vba
Sub WriteToSpecificRange()
    Dim ws As Worksheet
    Dim targetRange As Range
    Dim dataToWrite() As Variant
    
    Set ws = ActiveSheet
    
    ' Prepare data to write
    ReDim dataToWrite(1 To 5, 1 To 3)
    
    dataToWrite(1, 1) = "Name"
    dataToWrite(1, 2) = "Value"
    dataToWrite(1, 3) = "Status"
    
    dataToWrite(2, 1) = "Item 1"
    dataToWrite(2, 2) = 100
    dataToWrite(2, 3) = "Active"
    
    dataToWrite(3, 1) = "Item 2"
    dataToWrite(3, 2) = 200
    dataToWrite(3, 3) = "Inactive"
    
    dataToWrite(4, 1) = "Item 3"
    dataToWrite(4, 2) = 150
    dataToWrite(4, 3) = "Active"
    
    dataToWrite(5, 1) = "Item 4"
    dataToWrite(5, 2) = 75
    dataToWrite(5, 3) = "Pending"
    
    ' Write data to specific range
    Set targetRange = ws.Range("A1:C5")
    targetRange.Value = dataToWrite
End Sub
```

WORKSHEET OPERATIONS TEMPLATE:

```vba
Sub WorksheetOperations()
    Dim sheets As Sheets
    Dim sheet1 As Worksheet
    Dim newSheet As Worksheet
    Dim lastSheet As Worksheet
    
    Set sheets = ActiveWorkbook.Sheets
    
    ' Get sheet by name
    Set sheet1 = sheets("Sheet1")
    
    ' Create new sheet
    Set newSheet = sheets.Add
    newSheet.Name = "NewSheet"
    
    ' Copy sheet
    sheet1.Copy After:=sheets(sheets.Count)
    
    ' Get last sheet
    Set lastSheet = sheets(sheets.Count)
    
    ' Delete sheet (optional)
    ' sheets("OldSheet").Delete
End Sub
```

DATA TRANSFORMATION TEMPLATE:

```vba
Sub TransformData()
    Dim ws As Worksheet
    Dim rng As Range
    Dim data As Variant
    Dim transformedData() As Variant
    Dim i As Long, j As Long
    Dim rows As Long, cols As Long
    
    Set ws = ActiveSheet
    Set rng = ws.UsedRange
    data = rng.Value2
    
    rows = UBound(data, 1)
    cols = UBound(data, 2)
    
    ' Transform data
    ReDim transformedData(1 To rows, 1 To cols + 1)
    
    For i = 1 To rows
        For j = 1 To cols
            If Not IsEmpty(data(i, j)) Then
                ' Transform: convert to uppercase
                transformedData(i, j) = UCase(data(i, j))
            End If
        Next j
        
        ' Add calculated column
        If i > 1 Then ' Skip header
            transformedData(i, cols + 1) = "Processed"
        Else
            ' Header for new column
            transformedData(i, cols + 1) = "Status"
        End If
    Next i
    
    ' Write transformed data to new sheet
    Dim newSheet As Worksheet
    Dim newRng As Range
    
    Set newSheet = ActiveWorkbook.Sheets.Add
    newSheet.Name = "TransformedData"
    Set newRng = newSheet.Range(newSheet.Cells(1, 1), newSheet.Cells(rows, cols + 1))
    newRng.Value = transformedData
End Sub
```

USEFUL VBA SNIPPETS:

```vba
' Clear contents of a range
Sub ClearRange()
    ActiveSheet.Range("A1:D10").ClearContents
End Sub

' Set cell color
Sub SetCellColor()
    ActiveSheet.Range("A1").Interior.Color = RGB(255, 0, 0)
End Sub

' Add a chart
Sub AddChart()
    Dim chartObj As ChartObject
    Set chartObj = ActiveSheet.ChartObjects.Add(Left:=100, Width:=300, Top:=50, Height:=200)
    chartObj.Chart.SetSourceData Source:=ActiveSheet.Range("A1:B10")
End Sub

' Loop through all sheets
Sub LoopThroughSheets()
    Dim ws As Worksheet
    For Each ws In ActiveWorkbook.Worksheets
        Debug.Print ws.Name
    Next ws
End Sub

' Get last used row in a column
Sub GetLastRow()
    Dim lastRow As Long
    lastRow = ActiveSheet.Cells(ActiveSheet.Rows.Count, "A").End(xlUp).Row
    Debug.Print "Last row in column A: " & lastRow
End Sub
```
