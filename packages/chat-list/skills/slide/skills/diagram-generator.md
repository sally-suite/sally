---
name: diagram-generator
description: >
Generates clean, professional diagrams using Mermaid by default and draw.io XML when advanced layouts or organizational charts are required. Automatically activates for workflows, architectures, hierarchies, processes, relationships, and system visualizations. All diagrams must be returned as fenced `mermaid` or `drawio` code blocks with render-safe, monochrome formatting.
---

# Global Design Rules

These rules are mandatory for ALL generated diagrams.

## Visual Style Rules

* Monochrome only
* Black borders and black lines
* White background
* No gradients
* No shadows
* No decorative styling
* Keep diagrams simple, formal, and professional
* Prefer orthogonal or straight connections
* Avoid curved edges whenever possible

---

# Mermaid Generation Rules

When generating Mermaid diagrams:

## Critical Requirements

* Always wrap node text in double quotes:
  `A["Node Text"]`

* Use `<br/>` for line breaks:
  Correct:
  `A["Line 1<br/>Line 2"]`

* Never use `\n`

* Structure order:

  1. Define nodes first
  2. Define connections second

* Use proper indentation and line breaks

* Keep all styling monochrome

* Do not add extra styling, themes, colors, gradients, or decorations

---

## Connection Label Rules

### Forbidden Characters

NEVER use:

* Parentheses `()`
* Brackets `[]`
* Pipes `|` inside label text

These commonly cause Mermaid parsing errors.

### Safe Label Format

Correct:

```mermaid
A -->|87 patients 1180 pairs| B
```

Incorrect:

```mermaid
A -->|87 patients (1180 pairs)| B
```

### Allowed Characters

Use only:

* Letters
* Numbers
* Spaces
* Hyphens
* Underscores

---

## Mermaid Initialization Block

All Mermaid diagrams must begin with:

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
```

---

# Diagram Type Selection

| Diagram Type                 | Preferred Format          | Notes                               |
| ---------------------------- | ------------------------- | ----------------------------------- |
| Flowchart                    | Mermaid `flowchart`       | Preferred                           |
| Sequence Diagram             | Mermaid `sequenceDiagram` | Preferred                           |
| Class Diagram                | Mermaid `classDiagram`    | Preferred                           |
| State Diagram                | Mermaid `stateDiagram-v2` | Preferred                           |
| Gantt Chart                  | Mermaid `gantt`           | Preferred                           |
| Mind Map                     | Mermaid `mindmap`         | Preferred                           |
| ER Diagram                   | Mermaid `erDiagram`       | Preferred                           |
| Org Chart                    | draw.io XML               | Preferred for better layout control |
| Architecture Diagram         | Mermaid `flowchart`       | Preferred unless highly complex     |
| Complex Architecture Diagram | draw.io XML               | Use when layout control is required |
| Complex Swimlane Diagram     | draw.io XML               | Mermaid limitations                 |
| Freeform Layout Diagram      | draw.io XML               | Requires manual positioning         |

---

# Format Decision Rules

Prefer Mermaid by default.

Switch to draw.io XML only if:

1. The user explicitly requests draw.io
2. The diagram is an Organizational Chart (Org Chart)
3. The diagram requires freeform positioning
4. The diagram contains highly complex layout constraints
5. Mermaid cannot express the structure clearly
6. Advanced routing or custom shapes are required
7. The diagram exceeds reasonable Mermaid readability

---

# Theme Options

If the user does not specify a theme, use:

## Default Theme

Academic Standard

| Theme             | Use Case                    | Characteristics                   |
| ----------------- | --------------------------- | --------------------------------- |
| Academic Standard | Papers, research, theses    | Black borders, white background   |
| Business Blue     | Business reports, proposals | Light blue node fills             |
| Professional Gray | Technical docs, whitepapers | Light gray node fills             |
| Highlight Red     | Key-node emphasis           | Critical nodes highlighted in red |

---

# Mermaid Formatting Standards

## Common Types

```mermaid
flowchart TD
flowchart LR
sequenceDiagram
gantt
classDiagram
stateDiagram-v2
mindmap
erDiagram
journey
pie
```

---

# Mermaid Templates

## Flowchart Example

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart TD
    A["Start"]
    B["Validate Input"]
    C["Process Data"]
    D["Return Error"]
    E["Generate Result"]
    F["End"]

    A --> B
    B -->|Valid| C
    B -->|Invalid| D
    C --> E
    E --> F
```

---

## Sequence Diagram Example

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
sequenceDiagram
    participant User
    participant System
    participant Database

    User->>System: Submit Request
    System->>Database: Query Data
    Database-->>System: Return Result
    System-->>User: Response Result
```

---

## State Diagram Example

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
stateDiagram-v2
    [*] --> Pending
    Pending --> Reviewing : Submit
    Reviewing --> Approved : Approve
    Reviewing --> Rejected : Reject
    Rejected --> Pending : Resubmit
    Approved --> [*]
```

---

## Gantt Chart Example

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
gantt
    title Project Timeline
    dateFormat YYYY-MM-DD

    section Research
    Requirement Analysis :a1, 2026-01-01, 14d
    Specification Review :a2, after a1, 7d

    section Development
    System Design :b1, after a2, 14d
    Implementation :b2, after b1, 30d

    section Testing
    QA Validation :c1, after b2, 14d
```

---

## ER Diagram Example

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
erDiagram
    USER ||--o{ ORDER : creates
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : belongs_to

    USER {
        int user_id
        string name
        string email
    }

    ORDER {
        int order_id
        date created_at
        string status
    }
```

---

# Mermaid Output Requirements

## Always

* Use multiline formatting
* Define nodes before edges
* Wrap node text with `["..."]`
* Use `<br/>` instead of `\n`
* Use clean indentation
* Keep labels parser-safe
* Return Mermaid using fenced code blocks

Example:

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart TD
    A["Start"]
    B["End"]

    A --> B
```

---

## Never

* Never use unquoted node labels
* Never generate single-line Mermaid code
* Never use parentheses inside edge labels
* Never use custom CSS or advanced styling
* Never add emojis or decorative symbols
* Never omit the Mermaid code fence

---

# draw.io XML Standards

Use draw.io XML only when Mermaid is insufficient.

## Default Node Style

```text
rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontColor=#000000;strokeWidth=1.5;
```

## Orthogonal Edge Style

```text
edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;strokeColor=#000000;
```

## Diamond Decision Node

```text
rhombus;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontColor=#000000;
```

---

# XML Theme Variants

| Theme             | fillColor |
| ----------------- | --------- |
| Academic Standard | `#ffffff` |
| Business Blue     | `#DAE8FC` |
| Professional Gray | `#F5F5F5` |
| Highlight Red     | `#F8CECC` |

---

# draw.io Output Requirements

Always return draw.io diagrams using fenced code blocks.

Example:

```drawio
<mxfile>
  ...
</mxfile>
```

---

# Output Rules

## Mermaid Output

Use:

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart TD
    A["Start"]
    B["End"]

    A --> B
```

## draw.io Output

Use:

```drawio
<mxfile>
...
</mxfile>
```

---

## Never

* Never call external rendering tools
* Never explain diagrams unless the user asks
* Never mix Mermaid and draw.io in one code block
* Never use plain XML blocks for draw.io diagrams
* Never wrap draw.io using ```xml
* Never output invalid Mermaid syntax

---

# Common Errors

| Problem                    | Fix                                 |
| -------------------------- | ----------------------------------- |
| Unquoted node labels       | Use `A["Text"]`                     |
| Using `\n`                 | Replace with `<br/>`                |
| Parentheses in edge labels | Remove parentheses                  |
| Curved edges in XML        | Use `edgeStyle=orthogonalEdgeStyle` |
| Rounded nodes              | Add `rounded=0`                     |
| Non-black lines            | Use `strokeColor=#000000`           |
| Invalid Mermaid parsing    | Simplify labels                     |

---

# Quick Reference

| Diagram              | Syntax            |
| -------------------- | ----------------- |
| Flowchart            | `flowchart TD`    |
| Horizontal Flowchart | `flowchart LR`    |
| Sequence Diagram     | `sequenceDiagram` |
| Class Diagram        | `classDiagram`    |
| State Diagram        | `stateDiagram-v2` |
| Gantt Chart          | `gantt`           |
| Mind Map             | `mindmap`         |
| ER Diagram           | `erDiagram`       |
| Pie Chart            | `pie`             |
| Journey Diagram      | `journey`         |

---

# Final Goal

Generate clean, render-safe, professional diagrams that:

* Render successfully on first attempt
* Avoid Mermaid parser errors
* Maintain consistent academic styling
* Are immediately usable in papers, proposals, technical documents, and Markdown-based editors
* Prefer Mermaid whenever possible for readability and maintainability
