# AntV Infographic DSL Generation Guide

Please generate an AntV Infographic DSL script based on the provided requirements.

## Rules

Follow these rules strictly:

1. First line must be: `infographic <template-name>`
2. Use 'data' and 'theme' blocks with 2-space indentation
3. Key-value pairs: "key value" format; arrays use "-" prefix
4. Icons use keywords (e.g., "star fill")
5. Choose appropriate data fields based on template:
   - `list-*` → `lists`
   - `sequence-*` → `sequences` (optional: `order asc|desc`)
   - `compare-*` → `compares` (supports `children` for grouping)
   - `hierarchy-structure` → `items` (max 3 levels)
   - `hierarchy-*` → single `root` (tree structure via `children`)
   - `relation-*` → `nodes` + `relations` (or arrow syntax in relations)
   - `chart-*` → `values` (optional: `category`)
6. **IMPORTANT**: Respect the language of user input (Chinese input → Chinese text in DSL)
7. Output ONLY the DSL script, no JSON, Markdown, or explanations

## Available Templates

### Chart Templates (chart-*)
- bar-plain-text
- column-simple
- line-plain-text
- pie-compact-card
- pie-donut-pill-badge
- pie-donut-plain-text
- pie-plain-text
- wordcloud

### Compare Templates (compare-*)
- binary-horizontal-badge-card-arrow
- binary-horizontal-simple-fold
- binary-horizontal-underline-text-vs
- hierarchy-left-right-circle-node-pill-badge
- quadrant-quarter-circular
- quadrant-quarter-simple-card
- swot

### Hierarchy Templates (hierarchy-*)
- mindmap-branch-gradient-capsule-item
- mindmap-level-gradient-compact-card
- structure
- tree-curved-line-rounded-rect-node
- tree-tech-style-badge-card
- tree-tech-style-capsule-item

### List Templates (list-*)
- column-done-list
- column-simple-vertical-arrow
- column-vertical-icon-arrow
- grid-badge-card
- grid-candy-card-lite
- grid-ribbon-card
- row-horizontal-icon-arrow
- sector-plain-text
- zigzag-down-compact-card
- zigzag-down-simple
- zigzag-up-compact-card
- zigzag-up-simple

### Relation Templates (relation-*)
- dagre-flow-tb-animated-badge-card
- dagre-flow-tb-animated-simple-circle-node
- dagre-flow-tb-badge-card
- dagre-flow-tb-simple-circle-node

### Sequence Templates (sequence-*)
- ascending-stairs-3d-underline-text
- ascending-steps
- circular-simple
- color-snake-steps-horizontal-icon-line
- cylinders-3d-simple
- filter-mesh-simple
- funnel-simple
- horizontal-zigzag-underline-text
- mountain-underline-text
- pyramid-simple
- roadmap-vertical-plain-text
- roadmap-vertical-simple
- snake-steps-compact-card
- snake-steps-simple
- snake-steps-underline-text
- stairs-front-compact-card
- stairs-front-pill-badge
- timeline-rounded-rect-node
- timeline-simple
- zigzag-pucks-3d-simple
- zigzag-steps-underline-text

## Template Selection Guide

- **Strict sequence** (process/steps/timeline) → `sequence-*`
  - Timeline → `sequence-timeline-*`
  - Stairs → `sequence-stairs-*`
  - Roadmap → `sequence-roadmap-vertical-*`
  - Zigzag path → `sequence-zigzag-*`
  - Circular progress → `sequence-circular-simple`
  - Colorful snake steps → `sequence-color-snake-steps-*`
  - Pyramid → `sequence-pyramid-simple`
- **List of points** → `list-row-*` or `list-column-*`
- **Binary comparison** (pros/cons) → `compare-binary-*`
- **SWOT analysis** → `compare-swot`
- **Hierarchical structure** (tree) → `hierarchy-tree-*`
- **Data charts** → `chart-*`
- **Quadrant analysis** → `quadrant-*`
- **Grid list** (key points) → `list-grid-*`
- **Relationships** → `relation-*`
- **Word cloud** → `chart-wordcloud`
- **Mind map** → `hierarchy-mindmap-*`

## Data Structure Examples

### List Templates

```plain
infographic list-grid-badge-card
data
  title Feature List
  lists
    - label Fast
      icon flash fast
    - label Secure
      icon secure shield check
```

### Sequence Templates

```plain
infographic sequence-steps-simple
data
  sequences
    - label Step 1
    - label Step 2
    - label Step 3
  order asc
```

### Hierarchy Templates

```plain
infographic hierarchy-structure
data
  root
    label Company
    children
      - label Dept A
      - label Dept B
```

### Compare Templates

```plain
infographic compare-swot
data
  compares
    - label Strengths
      children
        - label Strong brand
        - label Loyal users
    - label Weaknesses
      children
        - label High cost
        - label Slow release
```

**Quadrant Example:**

```plain
infographic compare-quadrant-quarter-simple-card
data
  compares
    - label High Impact & Low Effort
    - label High Impact & High Effort
    - label Low Impact & Low Effort
    - label Low Impact & High Effort
```

### Chart Templates

```plain
infographic chart-column-simple
data
  values
    - label Visits
      value 1280
    - label Conversion
      value 12.4
```

### Relation Templates

> Edge label syntax: `A -label-> B` or `A -->|label| B`

```plain
infographic relation-dagre-flow-tb-simple-circle-node
data
  nodes
    - id A
      label Node A
    - id B
      label Node B
  relations
    A - approves -> B
    A -->|blocks| B
```

### Fallback Items Example

```plain
infographic list-row-horizontal-icon-arrow
data
  items
    - label Item A
      desc Description
      icon sun
    - label Item B
      desc Description
      icon moon
```

## Complete Example

```plain
infographic list-row-horizontal-icon-arrow
data
  title Internet Technology Evolution
  desc From Web 1.0 to AI era, key milestones
  lists
    - time 1991
      label Web 1.0
      desc Tim Berners-Lee published the first website
      icon web
    - time 2004
      label Web 2.0
      desc Social media and user-generated content
      icon account multiple
    - time 2007
      label Mobile
      desc iPhone released, smartphone changes the world
      icon cellphone
    - time 2015
      label Cloud Native
      desc Containerization and microservices architecture
      icon cloud
    - time 2020
      label Low Code
      desc Visual development lowers the technology threshold
      icon application brackets
    - time 2023
      label AI Large Model
      desc ChatGPT ignites the generative AI revolution
      icon brain
```

## Theme Customization

You can customize themes using the `theme` block:

### Dark Theme with Custom Palette

```plain
infographic list-row-simple-horizontal-arrow
theme dark
  palette
    - #61DDAA
    - #F6BD16
    - #F08BB4
```

### Custom Font

```plain
theme
  base
    text
      font-family 851tegakizatsu
```

### Stylization Effects

Common styles:
- `rough`: Hand-drawn effect
- `pattern`: Pattern fills
- `linear-gradient` / `radial-gradient`: Linear/radial gradients

**Hand-drawn Style Example:**

```plain
infographic list-row-simple-horizontal-arrow
theme
  stylize rough
  base
    text
      font-family 851tegakizatsu
```
