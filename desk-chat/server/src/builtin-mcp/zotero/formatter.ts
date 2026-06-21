/**
 * Zotero item formatting utilities.
 * Ported from the Python zotero-mcp project's format_item() and search results formatting.
 */

function stripHtml(text: string): string {
  return text
    .replace(/<p>/g, '')
    .replace(/<\/p>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<strong>/g, '**')
    .replace(/<\/strong>/g, '**')
    .replace(/<em>/g, '*')
    .replace(/<\/em>/g, '*')
    .replace(/<[^>]*>/g, '')
    .trim();
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 3) + '...';
}

/**
 * Format a Zotero item's metadata as a Markdown string optimized for LLM consumption.
 * Ported from Python format_item().
 */
export function formatItem(item: any): string {
  const data = item.data || item;
  const itemKey = item.key || data.key || '';
  const itemType = data.itemType || 'unknown';

  // Special handling for notes
  if (itemType === 'note') {
    const noteContent = data.note ? stripHtml(data.note) : '';
    const formatted: string[] = ['## 📝 Note', `Item Key: \`${itemKey}\``];

    if (data.parentItem) {
      formatted.push(`Parent Item: \`${data.parentItem}\``);
    }
    if (data.dateModified) {
      formatted.push(`Last Modified: ${data.dateModified}`);
    }
    if (data.tags && data.tags.length > 0) {
      const tagList = data.tags.map((t: any) => `\`${t.tag}\``);
      formatted.push(`\n### Tags\n${tagList.join(', ')}`);
    }
    formatted.push(`\n### Note Content\n${noteContent}`);
    return formatted.join('\n');
  }

  // Regular item handling (non-notes)
  const formatted: string[] = [
    `## ${data.title || 'Untitled'}`,
    `Item Key: \`${itemKey}\``,
    `Type: ${itemType}`,
    `Date: ${data.date || 'No date'}`,
  ];

  // Creators with role differentiation
  const creatorsByRole: Record<string, string[]> = {};
  for (const creator of data.creators || []) {
    const role = creator.creatorType || 'contributor';
    let name = '';
    if (creator.firstName && creator.lastName) {
      name = `${creator.lastName}, ${creator.firstName}`;
    } else if (creator.name) {
      name = creator.name;
    }
    if (name) {
      if (!creatorsByRole[role]) creatorsByRole[role] = [];
      creatorsByRole[role].push(name);
    }
  }

  for (const [role, names] of Object.entries(creatorsByRole)) {
    const roleDisplay =
      role.charAt(0).toUpperCase() + role.slice(1) + (names.length > 1 ? 's' : '');
    formatted.push(`${roleDisplay}: ${names.join('; ')}`);
  }

  // Publication details
  if (data.publicationTitle) {
    formatted.push(`Publication: ${data.publicationTitle}`);
  }
  if (data.volume) {
    let volumeInfo = `Volume: ${data.volume}`;
    if (data.issue) volumeInfo += `, Issue: ${data.issue}`;
    if (data.pages) volumeInfo += `, Pages: ${data.pages}`;
    formatted.push(volumeInfo);
  }

  // Abstract
  if (data.abstractNote) {
    formatted.push(`\n### Abstract\n${data.abstractNote}`);
  }

  // Tags
  if (data.tags && data.tags.length > 0) {
    const tagList = data.tags.map((t: any) => `\`${t.tag}\``);
    formatted.push(`\n### Tags\n${tagList.join(', ')}`);
  }

  // Identifiers (URLs, DOIs, etc.)
  const identifiers: string[] = [];
  if (data.url) identifiers.push(`URL: ${data.url}`);
  if (data.DOI) identifiers.push(`DOI: ${data.DOI}`);
  if (data.ISBN) identifiers.push(`ISBN: ${data.ISBN}`);
  if (data.ISSN) identifiers.push(`ISSN: ${data.ISSN}`);
  if (identifiers.length > 0) {
    formatted.push('\n### Identifiers\n' + identifiers.join('\n'));
  }

  // Notes and attachments count
  if (item.meta?.numChildren) {
    formatted.push(
      `\n### Additional Information\nNumber of notes/attachments: ${item.meta.numChildren}`
    );
  }

  return formatted.join('\n');
}

/**
 * Format search results as Markdown.
 * Ported from the Python zotero_search_items formatting logic.
 */
export function formatSearchResults(
  query: string,
  results: any[],
  tag?: string
): string {
  if (!results || results.length === 0) {
    return 'No items found matching your query.';
  }

  const header: string[] = [
    `# Search Results for: '${query}'`,
    `Found ${results.length} items.` + (tag ? ` Using tag filter: ${tag}` : ''),
    'Use item keys with zotero_item_metadata or zotero_item_fulltext for more details.\n',
  ];

  const formattedResults: string[] = [];

  for (let i = 0; i < results.length; i++) {
    const item = results[i];
    const data = item.data || item;
    const itemKey = item.key || data.key || '';
    const itemType = data.itemType || 'unknown';

    // Special handling for notes
    if (itemType === 'note') {
      const noteContent = data.note ? stripHtml(data.note) : '';

      // Extract a title from the first line if possible
      let titlePreview = '';
      if (noteContent) {
        const lines = noteContent.split('\n');
        const firstLine = lines[0].trim();
        if (firstLine) {
          if (firstLine.length <= 50) {
            titlePreview = firstLine;
          } else {
            titlePreview = firstLine.split(' ').slice(0, 5).join(' ') + '...';
          }
        }
      }

      const noteTitle = titlePreview || 'Note';
      const preview = noteContent ? truncate(noteContent, 150) : '';

      const entry: string[] = [
        `## ${i + 1}. 📝 ${noteTitle}`,
        `**Type**: Note | **Key**: \`${itemKey}\``,
      ];

      if (data.parentItem) {
        entry.splice(2, 0, `**Parent Item**: \`${data.parentItem}\``);
      }

      entry.push(`\n${preview}`);

      if (data.tags && data.tags.length > 0) {
        const tagList = data.tags.slice(0, 5).map((t: any) => `\`${t.tag}\``);
        if (data.tags.length > 5) tagList.push('...');
        entry.push(`\n**Tags**: ${tagList.join(' ')}`);
      }

      formattedResults.push(entry.join('\n'));
      continue;
    }

    // Regular item processing (non-notes)
    const title = data.title || 'Untitled';
    const date = data.date || '';

    // Format primary creators (limited to first 3)
    const creators: string[] = [];
    for (const creator of (data.creators || []).slice(0, 3)) {
      if (creator.firstName && creator.lastName) {
        creators.push(`${creator.lastName}, ${creator.firstName}`);
      } else if (creator.name) {
        creators.push(creator.name);
      }
    }
    if ((data.creators || []).length > 3) {
      creators.push('et al.');
    }

    const creatorStr = creators.length > 0 ? creators.join('; ') : 'No authors';

    // Source info
    let source = '';
    if (data.publicationTitle) {
      source = data.publicationTitle;
    } else if (data.bookTitle) {
      source = `In: ${data.bookTitle}`;
    } else if (data.publisher) {
      source = data.publisher;
    }

    const abstract = data.abstractNote ? truncate(data.abstractNote, 150) : '';

    const entry: string[] = [
      `## ${i + 1}. ${title}`,
      `**Type**: ${itemType} | **Date**: ${date} | **Key**: \`${itemKey}\``,
      `**Authors**: ${creatorStr}`,
    ];

    if (source) {
      entry.push(`**Source**: ${source}`);
    }

    if (abstract) {
      entry.push(`\n${abstract}`);
    }

    if (data.tags && data.tags.length > 0) {
      const tagList = data.tags.slice(0, 5).map((t: any) => `\`${t.tag}\``);
      if (data.tags.length > 5) tagList.push('...');
      entry.push(`\n**Tags**: ${tagList.join(' ')}`);
    }

    formattedResults.push(entry.join('\n'));
  }

  return header.join('\n') + '\n\n' + formattedResults.join('\n\n');
}