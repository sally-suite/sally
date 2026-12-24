# Markdown Document Reading Guide

## Overview
Read Word documents in Markdown format. Documents can be very large, so use efficient reading strategies.

## Two Tools

### 1. get_document_map
- **When**: First call for large documents
- **Returns**: Structure, headings, keyword locations, samples (~2-5KB)
- **Parameters**:
  - `sample_interval`: Sample every N lines (default: 100)
  - `keywords`: Search for keywords, returns line numbers

### 2. read_document
- **When**: Read specific content or small docs
- **Three modes**:
  a) `around_keyword='text'` - Read ±50 lines around keyword
  b) `view_range=[start, end]` - Read specific lines (use -1 for EOF)
  c) No parameters - Read all (only if <50K chars)
- **Returns**: Line-numbered content (`line_num\tcontent`)

## Decision Flow
```
User Request
    ├─ User attached doc? → Use content directly, DON'T call read_document
    ├─ Small doc (<50K) & read all? → read_document (no params)
    ├─ Specific content? → get_document_map with keywords → read_document with view_range
    ├─ Vague on large doc? → get_document_map → Check structure.headings
    └─ Know line numbers? → read_document with view_range
```

## Examples

**Smart search:**
```javascript
// "Read the conclusion"
{
  "tool": "read_document",
  "input": {"around_keyword": "Conclusion", "context_lines": 100}
}
```

**Keyword location:**
```javascript
// "What about Q4 2024?"
{
  "tool": "get_document_map",
  "input": {"keywords": ["Q4 2024"]}
}
// → Returns suggested_range, then:
{
  "tool": "read_document",
  "input": {"view_range": [1473, 1573]}
}
```

**Large doc overview:**
```javascript
// "What's in this document?"
{
  "tool": "get_document_map",
  "input": {"sample_interval": 100}
}
// → Returns headings, ask user which section
```

## Key Rules

1. **Check size first** - Large docs (>50K) MUST use get_document_map first
2. **Use suggested_range** - Map provides efficient ranges for headings/keywords
3. **around_keyword is powerful** - Single call to locate and read
4. **Line numbers for reference** - Format: `123\tcontent`
5. **Handle attachments** - Don't call read_document if user attached doc

## Token Usage

- get_document_map: ~2-5K tokens (even for 500-page doc)
- read_document with range: ~5-20K tokens per 1000 lines
- Full read (large docs): **BLOCKED**

## Common Mistakes

❌ Reading full large document without map
✅ Use get_document_map first

❌ Guessing line numbers
✅ Use keywords in map to locate

❌ Reading whole doc for specific section
✅ Use around_keyword or view_range

❌ Calling read_document when doc attached
✅ Use attached content directly

---

## **Summary**

**Two Tools:**
1. **get_document_map** - Scan structure, return landmarks
2. **read_document** - Read content (keywords/line numbers/full text)

**Decision Flow:**
```
User Request
  → Document attached? Use directly
  → Small document (<50K)? Direct read_document
  → Large document? First get_document_map
    → Know keywords? Search with keywords
    → Need sections? Look at headings
    → Smart location? Use around_keyword
    → Know line numbers? Use view_range
```

**Core Advantages:** Efficient, precise, intelligent, safe (50K limit)