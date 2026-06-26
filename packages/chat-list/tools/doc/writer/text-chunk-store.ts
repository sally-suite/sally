let textChunkStore = '';

export const appendTextChunk = (chunk: string): void => {
    if (textChunkStore.length > 0) {
        // Ensure chunks are separated by at least one newline to prevent paragraphs from merging
        const needsNewline = !textChunkStore.endsWith('\n') && !chunk.startsWith('\n');
        if (needsNewline) {
            textChunkStore += '\n\n';
        }
    }
    textChunkStore += chunk;
};

export const getTextChunks = (): string => {
    return textChunkStore;
};

export const clearTextChunks = (): void => {
    textChunkStore = '';
};