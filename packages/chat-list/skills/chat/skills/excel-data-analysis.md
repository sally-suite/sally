---
name: excel-data-analysis
description: Data analysis skill — triggered when user says "analyze this Excel", "help me look at the data", "do statistics", "data analysis", "data cleaning", "data visualization", "Excel analysis", etc. Specializes in reading and analyzing Excel files (.xlsx/.xls), performing data processing and statistical analysis with Python, and outputting English Markdown analysis reports with Python-generated chart images. Includes basic statistics, data quality checks, correlation analysis, group aggregation, trend analysis, etc.
---

# Excel Data Analysis Skill

## Core Workflow

When the user provides an Excel file, follow these steps:

### Step 1: Read Data

1. Use `siege "file --map <path>"` to inspect the Excel file structure (sheet names, column names, etc.)
2. If the file is large, use `siege "file <path> --lines <start>-<end>"` to preview the first few rows
3. Confirm the basic data situation before proceeding with further analysis

### Step 2: Python Data Analysis

Use `run_cli` to execute Python scripts for data analysis. Recommends: pandas + openpyxl + matplotlib + seaborn.

#### Standard Analysis Template

```python
import pandas as pd
import numpy as np
import json

df = pd.read_excel("/path/to/file.xlsx", sheet_name=0)

info = {
    "shape": list(df.shape),
    "columns": list(df.columns),
    "dtypes": {col: str(dtype) for col, dtype in df.dtypes.items()},
    "missing_values": df.isnull().sum().to_dict(),
    "missing_pct": (df.isnull().sum() / len(df) * 100).round(2).to_dict(),
    "duplicates": df.duplicated().sum()
}

numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
if numeric_cols:
    stats = df[numeric_cols].describe(percentiles=[.05, .25, .5, .75, .95]).round(2)
    info["numeric_stats"] = {col: stats[col].to_dict() for col in numeric_cols}

cat_cols = df.select_dtypes(include=["object", "category"]).columns.tolist()
if cat_cols:
    cat_stats = {}
    for col in cat_cols:
        cat_stats[col] = {
            "unique_count": df[col].nunique(),
            "top_values": df[col].value_counts().head(10).to_dict()
        }
    info["categorical_stats"] = cat_stats

if len(numeric_cols) >= 2:
    corr = df[numeric_cols].corr().round(3)
    info["correlation"] = corr.to_dict()

print(json.dumps(info, ensure_ascii=False, indent=2))
```

#### Data Quality Check Template

```python
# Outlier detection (IQR method)
def detect_outliers_iqr(df, col):
    Q1 = df[col].quantile(0.25)
    Q3 = df[col].quantile(0.75)
    IQR = Q3 - Q1
    lower = Q1 - 1.5 * IQR
    upper = Q3 + 1.5 * IQR
    outliers = df[(df[col] < lower) | (df[col] > upper)]
    return {
        "column": col,
        "lower_bound": round(lower, 2),
        "upper_bound": round(upper, 2),
        "outlier_count": len(outliers),
        "outlier_pct": round(len(outliers) / len(df) * 100, 2)
    }
```

### Step 3: Generate Markdown Analysis Report

Output in English with the following structure:

```markdown
# Data Analysis Report

## 1. Data Overview
- Data Dimensions: {rows} rows x {columns} columns
- Duplicate Rows: {count} rows ({pct}%)
- Missing Data: Total {count} missing cells

## 2. Column Information
| Column | Type | Non-Null Count | Missing Rate | Unique Values |
|--------|------|----------------|--------------|---------------|

## 3. Numeric Column Statistics
| Statistic | Col A | Col B |
|-----------|-------|-------|
| Mean | ... | ... |
| Std | ... | ... |
| Min | ... | ... |
| 25% | ... | ... |
| Median | ... | ... |
| 75% | ... | ... |
| Max | ... | ... |

## 4. Data Quality
- Missing Values: List columns with high missing rates
- Outliers: List columns with outliers and their counts
- Duplicates: Duplicate row description

## 5. Key Findings
- Summary of main data characteristics
- Notable trends or anomalies
- Suggestions for further analysis
```

### Step 4: Generate Python Charts

Use Python (matplotlib + seaborn) to generate visualization images, save them as PNG files, and then use `siege "file <image_path>"` to read and display the images in the chat.

**Important**: Always save charts as image files, then use `siege "file <image_path>"` to read them so the images can be displayed. Save charts to the current working directory, e.g. `./chart_xxx.png`.

#### Common Chart Types

**Bar Chart - Categorical Data Distribution**
```python
import matplotlib.pyplot as plt
import seaborn as sns
import pandas as pd
import numpy as np

# ... prepare categories and values from your DataFrame ...

plt.rcParams['font.size'] = 12
fig, ax = plt.subplots(figsize=(10, 6))
ax.bar(categories, values, color='#5470c6')
ax.set_title('Title', fontsize=14, pad=15)
ax.set_xlabel('Category')
ax.set_ylabel('Value')
plt.xticks(rotation=45, ha='right')
plt.tight_layout()
plt.savefig('./chart_bar.png', dpi=150)
plt.close()
```

**Then display with:** `siege "file ./chart_bar.png"`

**Line Chart - Trend Analysis**
```python
import matplotlib.pyplot as plt
import seaborn as sns

fig, ax = plt.subplots(figsize=(10, 6))
ax.plot(dates, values, marker='o', linestyle='-', linewidth=2, color='#5470c6')
ax.set_title('Trend Chart', fontsize=14, pad=15)
ax.set_xlabel('Date')
ax.set_ylabel('Value')
plt.grid(True, alpha=0.3)
plt.tight_layout()
plt.savefig('./chart_line.png', dpi=150)
plt.close()
```

**Then display with:** `siege "file ./chart_line.png"`

**Box Plot - Data Distribution**
```python
import matplotlib.pyplot as plt
import seaborn as sns

fig, ax = plt.subplots(figsize=(10, 6))
sns.boxplot(data=df[numeric_cols], ax=ax)
ax.set_title('Box Plot - Data Distribution', fontsize=14, pad=15)
plt.xticks(rotation=45, ha='right')
plt.tight_layout()
plt.savefig('./chart_boxplot.png', dpi=150)
plt.close()
```

**Then display with:** `siege "file ./chart_boxplot.png"`

**Heatmap - Correlation Matrix**
```python
import matplotlib.pyplot as plt
import seaborn as sns

fig, ax = plt.subplots(figsize=(10, 8))
sns.heatmap(df[numeric_cols].corr(), annot=True, fmt='.2f', cmap='RdBu_r',
            center=0, vmin=-1, vmax=1, square=True, ax=ax)
ax.set_title('Correlation Heatmap', fontsize=14, pad=15)
plt.tight_layout()
plt.savefig('./chart_heatmap.png', dpi=150)
plt.close()
```

**Then display with:** `siege "file ./chart_heatmap.png"`

**Pie Chart - Proportion Distribution**
```python
import matplotlib.pyplot as plt

fig, ax = plt.subplots(figsize=(8, 8))
colors = plt.cm.Set3(np.linspace(0, 1, len(labels)))
wedges, texts, autotexts = ax.pie(
    values, labels=labels, autopct='%1.1f%%',
    colors=colors, startangle=90, pctdistance=0.85
)
ax.set_title('Proportion Distribution', fontsize=14, pad=15)
plt.tight_layout()
plt.savefig('./chart_pie.png', dpi=150)
plt.close()
```

**Then display with:** `siege "file ./chart_pie.png"`

**Histogram - Value Distribution**
```python
import matplotlib.pyplot as plt
import seaborn as sns

fig, ax = plt.subplots(figsize=(10, 6))
sns.histplot(df[column], bins=30, kde=True, ax=ax)
ax.set_title(f'Distribution of {column}', fontsize=14, pad=15)
ax.set_xlabel(column)
ax.set_ylabel('Frequency')
plt.tight_layout()
plt.savefig('./chart_hist.png', dpi=150)
plt.close()
```

**Then display with:** `siege "file ./chart_hist.png"`

## Analysis Flow Recommendations

| Data Type | Recommended Analysis | Recommended Charts |
|-----------|--------------------|-------------------|
| All Numeric | Descriptive stats + Correlation + Outliers | Heatmap + Boxplot |
| With Categorical | Group stats + Frequency distribution | Bar chart + Pie chart |
| With Time Column | Time series trend | Line chart |
| Mixed Type | Combine all of the above | Combined charts |

## Output Specifications

1. **Language**: All output in English
2. **Report Structure**: Markdown format, including data overview, column information, statistical results, data quality, key findings
3. **Charts**: Use Python (matplotlib/seaborn) to generate PNG images, saved to the current working directory (e.g., `./chart_xxx.png`), then use `siege "file <path>"` to read and display them. Each chart should be a separate image file.
4. **Python Scripts**: Execute via `run_cli`, output JSON results for subsequent processing
5. **Performance Note**: For large files (over 100,000 rows), prioritize reading the first 1000 rows for quick analysis, then perform full analysis as needed