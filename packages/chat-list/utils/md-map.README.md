# Markdown Map Utility

A powerful utility for working with Markdown documents, especially useful for handling large documents efficiently. This tool provides document mapping, intelligent content reading, and safe content replacement capabilities.

## Features

- **Document Mapping**: Get an overview of document structure, statistics, and keyword locations
- **Smart Reading**: Read specific ranges or search around keywords
- **Safe Replacement**: Replace content with validation and conflict detection
- **Structure Analysis**: Automatically identify headings, code blocks, lists, and tables
- **Keyword Search**: Quickly locate specific content in large documents
- **Document Caching**: Optimized performance with intelligent caching

## Installation

```typescript
import { getMarkdownMap, readMarkdown, markdownReplace } from './md-map';
```

## API Reference

### `getMarkdownMap(options)`

Get a comprehensive map of the document including structure, statistics, and keyword locations.

**Parameters:**
- `options` (optional)
  - `sample_interval` (number, default: 100): Lines between samples
  - `keywords` (string[], default: []): Keywords to search for

**Returns:** `IMarkdownDocMapResponse`

```typescript
const map = await getMarkdownMap({
    sample_interval: 100,
    keywords: ['introduction', 'api', 'usage']
});

if (map.success) {
    console.log('Total lines:', map.stats?.total_lines);
    console.log('Headings:', map.structure?.headings);
    console.log('Keywords:', map.keyword_locations);
}
```

### `readMarkdown(options)`

Read document content with various filtering options.

**Parameters:**
- `options` (optional)
  - `view_range` ([number, number] | null, default: null): Specific line range to read
  - `include_line_numbers` (boolean, default: true): Add line numbers to output
  - `return_metadata` (boolean, default: false): Include document metadata
  - `around_keyword` (string | null, default: null): Read around a specific keyword
  - `context_lines` (number, default: 50): Lines before/after keyword

**Returns:** `IMarkdownReadResponse`

```typescript
// Read specific range
const result = await readMarkdown({
    view_range: [100, 200],
    include_line_numbers: true,
    return_metadata: true
});

// Read around keyword
const result = await readMarkdown({
    around_keyword: 'introduction',
    context_lines: 50
});

// Read entire document
const result = await readMarkdown({
    view_range: null,
    include_line_numbers: false
});
```

### `markdownReplace(options)`

Replace specific content in the document safely.

**Parameters:**
- `old_str` (string, required): Content to replace
- `new_str` (string, required): New content
- `expected_count` (number | null, optional): Expected number of occurrences

**Returns:** `IMarkdownReplaceResponse`

**Note:** You must call `readMarkdown()` before `markdownReplace()` to cache the document.

```typescript
// Cache the document first
await readMarkdown();

// Replace single occurrence
const result = await markdownReplace({
    old_str: '## Old Title\nThis is the old content.',
    new_str: '## New Title\nThis is the new content.'
});

// Replace multiple occurrences
const result = await markdownReplace({
    old_str: 'old-text',
    new_str: 'new-text',
    expected_count: 3
});
```

## Document Structure Analysis

The utility automatically identifies:

- **Headings**: Markdown headings (# through ######) with levels
- **Code Blocks**: Fenced code blocks with language detection
- **Lists**: Ordered and unordered lists
- **Tables**: Markdown tables

```typescript
const map = await getMarkdownMap();

if (map.success && map.structure) {
    console.log('Headings:', map.structure.headings);
    console.log('Code Blocks:', map.structure.code_blocks);
    console.log('Lists:', map.structure.lists);
    console.log('Tables:', map.structure.tables);
}
```

## Use Cases

### 1. Working with Large Documents

For documents too large to process at once:

```typescript
// Get document overview
const map = await getMarkdownMap();
console.log('Document size:', map.stats?.total_lines, 'lines');

// Process in chunks
const chunkSize = 1000;
for (let i = 1; i <= map.stats!.total_lines; i += chunkSize) {
    const chunk = await readMarkdown({
        view_range: [i, i + chunkSize - 1]
    });
    // Process chunk.content
}
```

### 2. Finding and Editing Content

```typescript
// Step 1: Find the content
const map = await getMarkdownMap({
    keywords: ['introduction']
});

if (map.keyword_locations?.introduction) {
    const range = map.keyword_locations.introduction[0].suggested_range;
    
    // Step 2: Read the section
    const section = await readMarkdown({ view_range: range });
    
    // Step 3: Review and decide changes
    // ...
    
    // Step 4: Apply replacement
    await readMarkdown(); // Cache first
    await markdownReplace({
        old_str: 'old content',
        new_str: 'new content'
    });
}
```

### 3. Document Navigation

```typescript
// Get all headings to create a table of contents
const map = await getMarkdownMap();

if (map.success && map.structure) {
    map.structure.headings.forEach(heading => {
        console.log(`${'  '.repeat(heading.level - 1)}- ${heading.text}`);
        console.log(`  (line ${heading.line_number})`);
    });
}
```

### 4. Code Block Analysis

```typescript
const map = await getMarkdownMap();

if (map.success && map.structure) {
    console.log('Code blocks found:', map.structure.code_blocks.length);
    
    map.structure.code_blocks.forEach(block => {
        console.log(`${block.language || 'unknown'}: lines ${block.start_line}-${block.end_line}`);
        
        // Read the code block
        const code = await readMarkdown({
            view_range: [block.start_line, block.end_line]
        });
    });
}
```

## Safety Features

### Document Hashing

The utility uses SHA-256 hashing to detect document modifications:

```typescript
// Before replacing, it verifies the document hasn't changed
const result = await markdownReplace({
    old_str: '...',
    new_str: '...'
});

if (!result.success && result.error.includes('modified since last read')) {
    // Document was changed externally, re-read it
    await readMarkdown();
    // Try again
}
```

### Unique Content Validation

Prevents accidental multiple replacements:

```typescript
const result = await markdownReplace({
    old_str: 'duplicate content',
    new_str: 'replacement'
});

if (!result.success && result.occurrences) {
    console.log(`Found ${result.occurrences} occurrences. Please add more context.`);
}
```

### Similar Content Suggestions

When content isn't found, suggests similar alternatives:

```typescript
const result = await markdownReplace({
    old_str: 'slightly wrong text',
    new_str: 'replacement'
});

if (!result.success) {
    console.log('Suggestion:', result.suggestion);
    // Shows similar content that might be what you're looking for
}
```

## Error Handling

All functions return a response object with a `success` flag:

```typescript
const result = await readMarkdown({ around_keyword: 'keyword' });

if (!result.success) {
    console.error('Error:', result.error);
    console.error('Suggestion:', result.suggestion);
    
    // Fallback strategies
    const map = await getMarkdownMap();
    // ... use map to find what's available
}
```

## Performance Considerations

- **Caching**: The document is cached after the first read to avoid repeated API calls
- **Hash Verification**: Ensures data integrity but adds minimal overhead
- **Sampling**: Document map uses sampling to avoid processing entire document
- **Chunked Reading**: For large documents, read in chunks rather than all at once

## Comparison with OOXML Map

This Markdown version is simpler than the OOXML version because:

1. **No XML Parsing**: Markdown is plain text, no need for XML extraction
2. **Simpler Structure**: Markdown structure is more straightforward than OOXML
3. **Direct Text**: No need to extract text from XML tags
4. **No Normalization**: No need to handle revision IDs or similar metadata

However, it provides the same core functionality:
- Document mapping
- Keyword search
- Range-based reading
- Safe replacement

## Examples

See `md-map.example.ts` for comprehensive examples including:

1. Getting document maps with keywords
2. Reading specific ranges
3. Reading around keywords
4. Replacing content
5. Batch processing workflows
6. Structure analysis
7. Error handling
8. And more...

## License

This utility is part of the mate-chat project.