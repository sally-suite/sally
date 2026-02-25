/**
 * Markdown Map Usage Examples
 * 
 * This file demonstrates how to use the md-map.ts utilities for working with Markdown documents.
 */

import { getMarkdownMap, readMarkdown, markdownReplace } from './md-map';

// Example 1: Get document map with keyword search
async function example1() {
    // Get document structure and search for keywords
    const result = await getMarkdownMap({
        sample_interval: 100,  // Sample every 100 lines
        keywords: ['introduction', 'api', 'usage']  // Keywords to search
    });

    if (result.success) {
        console.log('Document Stats:', result.stats);
        console.log('Headings:', result.structure?.headings);
        console.log('Code Blocks:', result.structure?.code_blocks);
        console.log('Keyword Locations:', result.keyword_locations);
    }
}

// Example 2: Read specific range of the document
async function example2() {
    // Read lines 100-200
    const result = await readMarkdown({
        view_range: [100, 200],
        include_line_numbers: true,
        return_metadata: true
    });

    if (result.success) {
        console.log('Content:', result.content);
        console.log('Metadata:', result.metadata);
    }
}

// Example 3: Read around a keyword
async function example3() {
    // Read 50 lines before and after the keyword "introduction"
    const result = await readMarkdown({
        around_keyword: 'introduction',
        context_lines: 50,
        include_line_numbers: true,
        return_metadata: true
    });

    if (result.success) {
        console.log('Content around keyword:', result.content);
        console.log('Located by:', result.metadata?.located_by_keyword);
    }
}

// Example 4: Replace content in the document
async function example4() {
    // First, read the document to cache it
    await readMarkdown();

    // Then replace a specific section
    const result = await markdownReplace({
        old_str: '## Old Title\nThis is the old content.',
        new_str: '## New Title\nThis is the new content.'
    });

    if (result.success) {
        console.log('Replacement successful:', result.message);
        console.log('Diff:', result.diff);
    } else {
        console.error('Replacement failed:', result.error);
        console.error('Suggestion:', result.suggestion);
    }
}

// Example 5: Replace multiple occurrences
async function example5() {
    // First, read the document to cache it
    await readMarkdown();

    // Replace all occurrences when you know the count
    const result = await markdownReplace({
        old_str: 'old-text',
        new_str: 'new-text',
        expected_count: 3  // Expect exactly 3 occurrences
    });

    if (result.success) {
        console.log('All replacements successful');
    }
}

// Example 6: Workflow for editing a large document
async function example6() {
    // Step 1: Get document map to understand structure
    const map = await getMarkdownMap({
        keywords: ['section', 'chapter']
    });

    if (!map.success) return;

    console.log('Document has', map.stats?.total_lines, 'lines');

    // Step 2: Find a specific section using keyword
    if (map.keyword_locations?.section) {
        const location = map.keyword_locations.section[0];
        const range = location.suggested_range;

        // Step 3: Read the section
        const section = await readMarkdown({
            view_range: range,
            include_line_numbers: true
        });

        if (section.success) {
            console.log('Section content:', section.content);

            // Step 4: Make changes (after reviewing the content)
            // ... (user reviews and decides what to change)

            // Step 5: Apply replacement
            // const replaceResult = await markdownReplace({
            //     old_str: '...',
            //     new_str: '...'
            // });
        }
    }
}

// Example 7: Analyze document structure
async function example7() {
    const map = await getMarkdownMap();

    if (map.success && map.structure) {
        console.log('Document Structure Analysis:');
        console.log('- Headings:', map.structure.headings.length);
        console.log('- Code Blocks:', map.structure.code_blocks.length);
        console.log('- Lists:', map.structure.lists.length);
        console.log('- Tables:', map.structure.tables.length);

        // Print all headings
        map.structure.headings.forEach(heading => {
            console.log(`  ${'#'.repeat(heading.level)} ${heading.text} (line ${heading.line_number})`);
        });
    }
}

// Example 8: Read entire document with metadata
async function example8() {
    const result = await readMarkdown({
        view_range: null,  // Read entire document
        include_line_numbers: false,  // Don't add line numbers
        return_metadata: true
    });

    if (result.success) {
        console.log('Document length:', result.content?.length, 'characters');
        console.log('Total lines:', result.metadata?.total_lines);
        console.log('Estimated tokens:', result.metadata?.estimated_tokens);
    }
}

// Example 9: Error handling
async function example9() {
    // Try to read around a non-existent keyword
    const result = await readMarkdown({
        around_keyword: 'nonexistent-keyword',
        context_lines: 50
    });

    if (!result.success) {
        console.error('Error:', result.error);
        console.error('Suggestion:', result.suggestion);

        // Fallback: get document map to see what's available
        const map = await getMarkdownMap({
            sample_interval: 50
        });

        if (map.success) {
            console.log('Available content samples:', map.samples);
        }
    }
}

// Example 10: Batch processing with ranges
async function example10() {
    // Get total document size
    const fullDoc = await readMarkdown({ return_metadata: true });

    if (!fullDoc.success || !fullDoc.metadata) return;

    const totalLines = fullDoc.metadata.total_lines;
    const chunkSize = 1000;

    // Process document in chunks
    for (let start = 1; start <= totalLines; start += chunkSize) {
        const end = Math.min(start + chunkSize - 1, totalLines);

        const chunk = await readMarkdown({
            view_range: [start, end],
            include_line_numbers: false
        });

        if (chunk.success && chunk.content) {
            console.log(`Processing lines ${start}-${end}`);
            // Process chunk.content here
        }
    }
}

export {
    example1,
    example2,
    example3,
    example4,
    example5,
    example6,
    example7,
    example8,
    example9,
    example10
};