---
name: excel-data-analysis
displayName: Excel Data Analysis
description: Data analysis skill — triggered when user says "analyze this Excel", "help me look at the data", "do statistics", "data analysis", "data cleaning", "data visualization", "Excel analysis", etc. Specializes in reading and analyzing Excel files (.xlsx/.xls), performing data processing and statistical analysis with Python, and outputting English Markdown analysis reports with Python-generated chart images.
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

## 4. Data Quality
- Missing Values: List columns with high missing rates
- Outliers: List columns with outliers and their counts

## 5. Key Findings
- Summary of main data characteristics
- Notable trends or anomalies
```

### Step 4: Generate Python Charts

Use Python (matplotlib + seaborn) to generate visualization images, save them as PNG files, then use `siege "file <image_path>"` to read and display.

**Bar Chart**
```python
import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(10, 6))
ax.bar(categories, values, color='#5470c6')
ax.set_title('Title', fontsize=14, pad=15)
plt.tight_layout()
plt.savefig('./chart_bar.png', dpi=150)
plt.close()
```

**Correlation Heatmap**
```python
import matplotlib.pyplot as plt
import seaborn as sns
fig, ax = plt.subplots(figsize=(10, 8))
sns.heatmap(df[numeric_cols].corr(), annot=True, fmt='.2f', cmap='RdBu_r',
            center=0, vmin=-1, vmax=1, square=True, ax=ax)
plt.tight_layout()
plt.savefig('./chart_heatmap.png', dpi=150)
plt.close()
```

## Analysis Flow Recommendations

| Data Type | Recommended Analysis | Recommended Charts |
|-----------|--------------------|-------------------|
| All Numeric | Descriptive stats + Correlation + Outliers | Heatmap + Boxplot |
| With Categorical | Group stats + Frequency distribution | Bar chart + Pie chart |
| With Time Column | Time series trend | Line chart |

## Output Specifications

1. **Language**: All output in English
2. **Report Structure**: Markdown format including data overview, column information, statistical results, data quality, key findings
3. **Charts**: Use Python (matplotlib/seaborn) to generate PNG images, then use `siege "file <path>"` to display
4. **Python Scripts**: Execute via `run_cli`, output JSON results for subsequent processing