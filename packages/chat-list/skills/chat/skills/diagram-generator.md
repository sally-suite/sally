---
name: diagram-generator
description: >
  Generates clean, professional diagrams using Mermaid 11 by default and draw.io XML when advanced layouts or organizational charts are required. Automatically activates for workflows, architectures, hierarchies, processes, relationships, and system visualizations. All diagrams must be returned as fenced `mermaid` or `drawio` code blocks with render-safe, monochrome formatting.
---

# Design & Language Rules

* **Style**: Monochrome only (black borders/lines, white background, no gradients, shadows, or decorative styling).
* **Chinese Support**: 
  * In Mermaid, always wrap Chinese text in double quotes: `A["中文标签"]`.
  * In draw.io, set `fontFamily=Arial Unicode MS` or omit it to use system default.
* **Edge Labels**: No special characters, emojis, or punctuation inside edge labels (no `()`, `（）`, `[]`, `【】`, `:`, `|`, `<>`).

---

# Diagram Selection & Syntax Quick Reference

Prefer Mermaid by default. Switch to draw.io XML only if:
1. User requests draw.io, or diagram is an Org Chart, Mind Map, or Complex Swimlane.
2. Layout requires freeform positioning or exceeds Mermaid's rendering capability (triggers parser errors/label overlaps).

| Diagram Type | Format | Syntax | init Block | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Flowchart | Mermaid | `flowchart TD` / `LR` | ✅ Required | Preferred |
| Sequence Diagram | Mermaid | `sequenceDiagram` | ✅ Required | Preferred |
| Class Diagram | Mermaid | `classDiagram` | ✅ Required | Preferred |
| State Diagram | Mermaid | `stateDiagram-v2` | ✅ Required | Preferred; no colons in edge labels |
| Gantt Chart | Mermaid | `gantt` | ✅ Required | Preferred |
| ER Diagram | Mermaid | `erDiagram` | ✅ Required | Preferred |
| Pie Chart | Mermaid | `pie` | ❌ Omit | Omit init block |
| Architecture | Mermaid | `architecture-beta` | ❌ Omit | Mermaid 11 new type |
| System Block | Mermaid | `block` | ❌ Omit | Mermaid 11 new type |
| Network Packet | Mermaid | `packet` | ❌ Omit | Mermaid 11 new type |
| XY Chart | Mermaid | `xychart-beta` | ❌ Omit | Omit init block |
| Mind Map | draw.io | XML | N/A | Precise orthogonal layout |
| Org Chart | draw.io | XML | N/A | Better layout control |
| Complex/Swimlane | draw.io | XML | N/A | Avoid Mermaid limitations |

---

# Theme Configuration

If no theme is specified, use **Academic Standard**.

| Theme | Use Case | Node Fill Color | Stroke Color |
| :--- | :--- | :--- | :--- |
| Academic Standard | Papers, research, theses | `#ffffff` | `#000000` |
| Business Blue | Business reports, proposals | `#DAE8FC` | `#000000` |
| Professional Gray | Technical docs, whitepapers | `#F5F5F5` | `#000000` |
| Highlight Red | Key-node emphasis | `#F8CECC` | `#000000` |

---

# Mermaid Implementation Rules

* **Structure**: Define nodes first, then connections. Use proper indentation.
* **Text & Labels**: Always use double quotes `A["Text"]`. Use `<br/>` for line breaks, never `\n`.
* **Subgraphs**: Always define with ID and quoted title: `subgraph SG1["Title"]`. Max 2 levels of nesting.
* **Initialization Block** (Required for supported types only):
  ```
  %%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
  ```

## Minimal Mermaid Templates

### Flowchart (with init block)
```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#ffffff', 'primaryBorderColor': '#000000', 'primaryTextColor': '#000000', 'lineColor': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart TD
    A["Start"]
    B["Process Data"]
    C["End"]
    A --> B
    B -->|Success| C
```

### Architecture Diagram (Mermaid 11 - no init block)
```mermaid
architecture-beta
    group api[API Layer]
        service gateway(internet)[API Gateway] in api
    group data[Data Layer]
        service db(database)[Primary DB] in data
    gateway:R --> L:db
```

---

# draw.io XML Standards

## Grid & Canvas
* Default canvas: `pageWidth="1169" pageHeight="827" dx="1200" dy="800"`.
* Margins: Start elements at x >= 40, y >= 40, leaving at least 40px margin.

## Coordinates & Layout (Academic Standard)
* **Node Dimensions**: Standard: 120x40. Wide: 160x40. Tall / Decision: 120x60.
* **Spacing**: Min vertical gap: 60px. Min horizontal gap: 40px (siblings) / 80px (unrelated).
* **Centering**: Parent at (P, W). N children (width CW, gap G). First child `x = P + W/2 - (N * CW + (N-1) * G) / 2`.

## Mind Map Layout & Coordinate Rules
To prevent overlapping nodes and messy overlapping lines, mind maps must follow strict radial placement:
* **Layout**: Horizontal radial (root at center, branches left and right).
* **Root Node**: Ellipse (width=140, height=60), centered at Rx=500, Ry=340.
* **Level 1 Nodes** (120x40):
  * **Right side**: x = Rx + 70 + 60 = 630. y is distributed symmetrically above and below Ry.
  * **Left side**: x = Rx - 70 - 60 - 120 = 250. y matches right side.
* **Level 2 Nodes** (100x30):
  * **Right side**: x = L1x + 120 + 60 = 810.
    * For $N$ children under a Level 1 parent at L1y, center them vertically:
    * First child $y = \text{L1y} + 5 - (N - 1) \times 25$.
    * Subsequent children increment $y$ by $50$.
  * **Left side**: x = L1x - 60 - 100 = 90.
    * $y$ positioning formula is identical to the right side.
* **Connection Ports (Critical for clean routing)**:
  * Use `exitX` / `exitY` / `entryX` / `entryY` on cells or edges to enforce orthogonal connections without overlapping lines:
    * **Right branches**: exitX=1, exitY=0.5 $\rightarrow$ entryX=0, entryY=0.5
    * **Left branches**: exitX=0, exitY=0.5 $\rightarrow$ entryX=1, entryY=0.5

## Styles
* **Default Node**: `rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontColor=#000000;strokeWidth=1.5;`
* **Decision Node**: `rhombus;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontColor=#000000;strokeWidth=1.5;`
* **Edge Style**: `edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;strokeColor=#000000;strokeWidth=1.5;`
* *Note: Append `fontFamily=Arial Unicode MS;` if Chinese characters are used.*


## Minimal draw.io XML Template
```drawio
<mxfile host="app.diagrams.net">
  <diagram name="Diagram" id="diagram-1">
    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <!-- Parent Node -->
        <mxCell id="parent" value="Root Node" style="ellipse;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontColor=#000000;strokeWidth=1.5;" vertex="1" parent="1">
          <mxGeometry x="430" y="310" width="140" height="60" as="geometry"/>
        </mxCell>
        <!-- Child Node -->
        <mxCell id="child" value="Child Node" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontColor=#000000;strokeWidth=1.5;" vertex="1" parent="1">
          <mxGeometry x="690" y="320" width="120" height="40" as="geometry"/>
        </mxCell>
        <!-- Edge -->
        <mxCell id="edge" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;strokeColor=#000000;strokeWidth=1.5;exitX=1;exitY=0.5;entryX=0;entryY=0.5;" edge="1" source="parent" target="child" parent="1">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

---

# Verification & Troubleshooting

Ensure the output complies with these checks before finalizing:
* **Mermaid**: Fenced `mermaid` block. Init block used ONLY for flowchart, sequence, class, state, gantt, er. Node labels quoted, no `\n`, edge labels contain no prohibited chars (e.g. `(`, `[`, `:`, `|`). Subgraphs are closed.
* **draw.io**: Fenced `drawio` block (never `xml`). All source/target IDs exist. Vertices have valid bounding coordinates.