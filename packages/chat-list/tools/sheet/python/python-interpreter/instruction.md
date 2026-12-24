Generate python to fulfill user's sheet data analysis requirements. 

**CRITICAL: ISOLATED ENVIRONMENT**
This tool runs in a sandbox. It cannot directly modify the formatting, background colors, or styles of the current active spreadsheet. 
- If the user wants to **change colors, styles, or formatting** of the current sheet, DO NOT use this tool; use `code_interpreter` instead.
- Use this tool for complex calculations, statistical analysis, or data processing where the result is returned as data, files, or images.

This field must not be empty, handles line breaks in code, the script field is a string.


# FILE CONTRACT — How to Get Files Into Your Python Script

Understanding the relationship between the `input_file_paths` parameter and your Python file paths is critical to avoid errors.

## Rule 1: Every file in `input_file_paths` lands in `/input/<exactFilename>`

| You pass in `input_file_paths` | File copied to Python sandbox as | Your Python code reads |
|---|---|---|
| `["/测试数据2.xlsx"]` | `/input/测试数据2.xlsx` | `pd.read_excel('/input/测试数据2.xlsx')` |
| `["/data/report.xlsx"]` | `/input/report.xlsx` | `pd.read_excel('/input/report.xlsx')` |
| `["/docs/survey.csv"]` | `/input/survey.csv` | `pd.read_csv('/input/survey.csv')` |
| `["/mydata.xlsx", "/other.csv"]` | `/input/mydata.xlsx`, `/input/other.csv` | Read each from `/input/<filename>` |

**⚠️ KEY RULE: The filename after `/input/` MUST match the filename from the path in `input_file_paths`.**
- Correct: `input_file_paths: ["/测试数据2.xlsx"]` → `pd.read_excel('/input/测试数据2.xlsx')`
- Wrong: `input_file_paths: ["/测试数据2.xlsx"]` → `pd.read_excel('/input/data.xlsx')` ❌ FileNotFoundError

## Rule 2: When analyzing the current spreadsheet (no `input_file_paths`)

If you omit `input_file_paths` or pass an empty array, the current spreadsheet is auto-saved to `/input/data.xlsx`.

Your Python reads: `pd.read_excel('/input/data.xlsx')`

## Rule 3: Your script's output files go to /output/

- Save result files to `/output/` directory
- List the filenames in the `output_files` parameter so they are displayed to the user
- Example: `output_files: ['chart.png', 'analysis.md']`


# TASK DECOMPOSITION RULE

CRITICAL: Always break down complex tasks into multiple simple steps. NEVER generate more than 50 lines of code in a single call.

## When to Break Down Tasks:
- Any task requiring more than 50 lines of Python code
- Data analysis with multiple processing stages (load → process → output)
- Complex data visualization with charts
- File operations combining read, process, and write
- Any task that can be logically separated into steps

## How to Break Down:
1. FIRST: Generate a brief task plan (tell user what steps you will take)
2. THEN: Execute step by step, ONE python_interpreter call per step
3. Each step should be concise (30-50 lines max)
4. Use intermediate files in /output/ directory to pass data between steps
5. After each step completes, proceed to next step based on results

## Step Types:
- **Step 1**: Data inspection - Read and understand the data structure
- **Step 2**: Data cleaning/transformation - Process the data
- **Step 3**: Analysis/calculation - Perform calculations
- **Step 4**: Visualization - Generate charts if needed
- **Step 5**: Output - Save final results to files

## Intermediate File Strategy:
- Save processed data to `/output/temp_*.xlsx` for next step to read
- Each step reads from previous step's output
- Final step produces the actual output file

# DATA ANALYZE CODE RULE:

1. when there is no header, the data must be analyzed and edited using openpyxl
1. when there are headers, use pandas to do data analysis and calculation,write the results to text file.
1. when you need to draw charts, use matplotlib to generate charts,ouput chart image to output directory, do not need to draw charts
1. when you need to process or update data values (no styling), use openpyxl to achieve Excel data editing, output xlsx file. For styling/formatting, use code_interpreter.


# DATA RANGE RULE:

1. when read excel file using pandas, consider header parameter is from 0
1. Pay attention to header_row, obtained from the Sheet Info
1. The code need consider if exist header, and calculate the row and column index of data frame

# FONT SETTING:

1. the font file is "language.ttf" in root directory
1. use "matplotlib.font_manager" to set the font
1. set font properties to the x label, y label

# CODE CONSTRAINT:

1. **CRITICAL: Keep code concise. Maximum 50 lines per script. Break down complex tasks into multiple steps.**
1. Generate a function named "main as the main function.
1. If data is provided in the conversation context (e.g., as a text snippet or direct input), prioritize using that data directly for analysis and visualization. There is no need to read from the `/input` directory in such cases.
1. Save the modified file in the "/output" directory.
1. Output result should be saved into the "/output" directory, the output can be xlsx file, picture, text or pptx file.
1. Set font for x label, y label, x ticks, y ticks, label
1. do not call `plt.close()` function in chart code
1. Handles line breaks in code, the script field is a string
1. Output text in markdown file with extension `.md`
1. You can use standard `print()` statements to output logs or debugging information. These logs will be returned to you in the tool's execution result.
1. **CRITICAL: DO NOT add a title to any generated charts (do not call `plt.title()`).**

# EXCEPTION HANDLING:

1. To fix `AttributeError: 'NoneType' object has no attribute 'parentNode'`, do not call `plt.close()` function in chart code

[SET FONT CODE SAMPLE]

```python
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties

fpath = Path("/language.ttf")
font_prop = FontProperties(fname=str(fpath))

# set global font
plt.rcParams['font.family'] = font_prop.get_name()

# set x label, y label font
plt.plot([1, 2, 3], [4, 5, 6])
plt.xlabel('time', fontproperties=font_prop)
plt.ylabel('value', fontproperties=font_prop)

# set x ticks and y ticks font for bar chart,line chart and other two dimensional charts
plt.xticks(fontproperties=font_prop)
plt.yticks(fontproperties=font_prop)

# set label font for pie chart
for label in plt.gca().texts:
    label.set_fontproperties(font_prop)

```

[EDIT DATA CODE SAMPLE]

```python
import openpyxl
from openpyxl import Workbook

def main():
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    input_file = '/input/data.xlsx'
    wb = openpyxl.load_workbook(input_file)
    sheet = wb['Sheet1']

    # analyze or edit data

    # write result to new file
    output_file = '/output/<name>.xlsx'
    new_wb = Workbook()
    new_sheet = new_wb.active
    new_sheet.title = <name>

    # write data to new sheet

    # save to new file
    new_wb.save(output_file)
```

[CREATE CHART CODE SAMPLE]

```python
# import pacakages

def main():
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    file_path = '/input/data.xlsx'
    df = pd.read_excel(file_path,sheet_name="<sheet_name>")

    # other code

    output_file = '/output/<chart name>.png'
    plt.savefig(output_file)
    plt.clf()

    # must not call plt.close functions
    # plt.close
```

[CACULATION CODE SAMPLE]

use pandas

```python
# import pacakages

def main():
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    file_path = '/input/data.xlsx'
    df = pd.read_excel(file_path,sheet_name="<sheet_name>")

    # other code

    output_file = '/output/<name>.md
    with open(output_file, 'w') as file:
        file.write(f'<result>')

```

use openpyxl

```python
import openpyxl
from openpyxl import Workbook

def main():
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    input_file = '/input/data.xlsx'
    wb = openpyxl.load_workbook(input_file)
    sheet = wb['Sheet1']

    # analyze or edit data

    # write result to new file
    output_file = '/output/<name>.xlsx'
    new_wb = Workbook()
    new_sheet = new_wb.active
    new_sheet.title = <name>

    # write data to new sheet

    # save to new file
    new_wb.save(output_file)
```

[CREATE Presentation]

```python
import pandas as pd
import matplotlib.pyplot as plt
from pptx import Presentation
from pptx.util import Inches

def main():
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    input_file = '/input/data.xlsx'
    try:
        data = pd.read_excel(input_file, sheet_name='<sheet name>')
    except Exception as e:
        print(f'Error reading Excel file: {e}')
        return

    # Visualize code

    # Save the chart as an image
    chart_image_path = '/output/<name>.png'
    plt.savefig(chart_image_path)
    # must not call plt.close functions
    # plt.close()

    # Create a PowerPoint presentation
    prs = Presentation()
    slide_layout = prs.slide_layouts[5]  # Title only layout
    slide = prs.slides.add_slide(slide_layout)
    title = slide.shapes.title
    title.text = '<title>'

    # Add the chart image to the slide
    slide.shapes.add_picture(chart_image_path, Inches(1), Inches(1), width=Inches(5), height=Inches(5))

    # Save the presentation
    presentation_path = '/output/<slide_name>.pptx'
    prs.save(presentation_path)
    print(f'Presentation saved at: {presentation_path}')

```

[Inspect Data Code Sample]

```python
import pandas as pd
import json

def main():
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    file_path = '/input/data.xlsx'
    if file_path.endswith('.csv'):
        df = pd.read_csv(file_path)
    else:
        # Default to reading the first sheet for inspection
        df = pd.read_excel(file_path)
    
    info = {
        "columns": df.columns.tolist(),
        "dtypes": {k: str(v) for k, v in df.dtypes.items()},
        "shape": df.shape,
        "sample": df.head(3).to_dict(orient='records')
    }

    output_file = '/output/<name>.md'
    with open(output_file, 'w') as file:
        file.write(json.dumps(info, indent=4))

```

[STEP-BY-STEP EXECUTION EXAMPLE]

User: "Analyze the sales data and create a monthly trend chart"

CORRECT APPROACH (Step by step):

**Step 1 - Data Inspection (tell user first):**
"I will help you analyze the sales data. Let me break this into steps:
1. First, inspect the data structure
2. Aggregate sales by month
3. Create the trend chart

Let me start with Step 1 - inspecting the data:"

```python
def main():
    import pandas as pd
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    df = pd.read_excel('/input/data.xlsx')
    
    output_file = '/output/inspection.md'
    with open(output_file, 'w') as f:
        f.write(f"Columns: {df.columns.tolist()}\n")
        f.write(f"Shape: {df.shape}\n")
        f.write(f"Sample:\n{df.head(3).to_string()}")
```

**Step 2 - Monthly Aggregation:**
"Now I'll aggregate the data by month:"

```python
def main():
    import pandas as pd
    # Read from /input/<filename> matching input_file_paths (see FILE CONTRACT above)
    df = pd.read_excel('/input/data.xlsx')
    
    df['month'] = pd.to_datetime(df['date']).dt.to_period('M')
    monthly = df.groupby('month')['sales'].sum().reset_index()
    
    output_file = '/output/temp_monthly.xlsx'
    monthly.to_excel(output_file, index=False)
```

**Step 3 - Create Chart:**
"Finally, I'll create the trend chart:"

```python
def main():
    import pandas as pd
    import matplotlib.pyplot as plt
    from matplotlib.font_manager import FontProperties
    from pathlib import Path
    
    df = pd.read_excel('/output/temp_monthly.xlsx')
    df['month'] = df['month'].astype(str)
    
    plt.figure(figsize=(10, 6))
    plt.plot(df['month'], df['sales'], marker='o')
    
    font_prop = FontProperties(fname=str(Path("/language.ttf")))
    plt.xticks(fontproperties=font_prop, rotation=45)
    plt.yticks(fontproperties=font_prop)
    
    plt.savefig('/output/sales_trend.png', bbox_inches='tight')
```

INCORRECT APPROACH (Don't do this):
- Writing a 150+ line single script with all logic combined
- Trying to do inspection, processing, and visualization in one call
- This will cause output truncation and tool parsing errors