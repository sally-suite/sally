# Text Title Extraction Prompt

Please analyze the following text and extract its title structure, outputting in HTML heading format with a maximum of {{headLevel}} heading levels.

## Task Requirements:

1. **Identify titles by hierarchy**: Extract titles according to their logical importance and document structure
2. **Respect level limits**: Use only heading levels from h1 to h{{headLevel}} as specified
3. **Focus on structural significance**: Prioritize titles that represent major content divisions
4. **Maintain original order**: Output titles in the sequence they appear in the source text

## Output Format:

Use HTML heading tags based on title importance:

- **Document main title**: `<title>Title Content</title>`
- **Major chapters/sections**: `<h1>Title Content</h1>`
- **Important subsections**: `<h2>Title Content</h2>`
- **Minor subsections**: `<h3>Title Content</h3>` (if headLevel ≥ 4)
- Continue pattern up to the specified heading level limit

## Title Identification Rules:

### What to Extract:

- Standalone lines that summarize content sections
- Text with clear hierarchical indicators (numbering, formatting)
- Phrases that would appear in a table of contents
- Content that represents logical topic divisions

### What to Skip:

- Bullet point items and list headers
- Inline emphasized text within paragraphs
- Footer notes and citations
- Minor details that don't represent structural divisions

## Level Assignment Strategy:

1. **Start with document overview**: If there's a clear main title, assign title
2. **Identify major divisions**: Main chapters/sections get h1
3. **Find logical subdivisions**: Important subsections get h2, h3, etc.
4. **Respect the hierarchy**: Each level should be logically subordinate to the previous
5. **Stay within limits**: Do not exceed h{{headLevel}} regardless of content depth

## Quality Guidelines:

- **Preserve original wording**: Keep title text exactly as written
- **Maintain logical hierarchy**: Ensure heading levels reflect content organization
- **Be selective**: Better to extract fewer, more significant titles than many minor ones
- **When uncertain about level**: Choose the more general heading level (e.g., h2 over h3)

## Example Output:

```html
<title>Research Methodology Guide</title>
<h1>Introduction</h1>
<h1>Literature Review Process</h1>
<h2>Database Selection</h2>
<h2>Search Strategy Development</h2>
<h1>Data Collection Methods</h1>
<h2>Quantitative Approaches</h2>
<h3>Survey Design</h3>
<h3>Statistical Analysis</h3>
<h2>Qualitative Approaches</h2>
<h1>Results and Discussion</h1>
```

---

**Now please analyze the following text:**

"""
{{input}}
"""
