import type { EndNoteItemSlim } from '../../lib/endnote/library';

export function formatEndNoteItem(item: EndNoteItemSlim): string {
    const lines = [
        `# ${item.title}`,
        '',
        item.creators.length ? `**Authors:** ${item.creators.join('; ')}` : '',
        item.year ? `**Year:** ${item.year}` : '',
        item.publicationTitle ? `**Journal/Source:** ${item.publicationTitle}` : '',
        item.doi ? `**DOI:** ${item.doi}` : '',
        item.tags.length ? `**Keywords:** ${item.tags.join(', ')}` : '',
        item.hasPdf ? '**PDF:** attached in library' : '**PDF:** not found locally',
        '',
        item.abstract ? `## Abstract\n\n${item.abstract}` : '',
    ].filter(Boolean);
    return lines.join('\n');
}

export function formatEndNoteSearchResults(query: string, items: EndNoteItemSlim[]): string {
    if (items.length === 0) {
        return `No EndNote references found for "${query}".`;
    }
    const body = items.map((item) => {
        const authors = item.creators.slice(0, 3).join(', ') || 'Unknown author';
        return `- **${item.title}** (${authors}${item.year ? `, ${item.year}` : ''}) — id: \`${item.id}\`${item.hasPdf ? ' [PDF]' : ''}`;
    }).join('\n');
    return `## EndNote search: "${query}"\n\n${body}\n\nUse \`endnote_item_metadata\` or \`endnote_item_fulltext\` with the record id.`;
}