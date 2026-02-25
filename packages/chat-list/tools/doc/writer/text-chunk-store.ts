let textChunkStore = '';

export const appendTextChunk = (chunk: string): void => {
    textChunkStore += chunk;
};

export const getTextChunks = (): string => {
    return textChunkStore;
};

export const clearTextChunks = (): void => {
    textChunkStore = '';
};