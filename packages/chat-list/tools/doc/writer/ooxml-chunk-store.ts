let chunkStore = '';

export const appendChunk = (chunk: string) => {
    chunkStore += chunk;
};

export const getChunks = () => {
    return chunkStore;
};

export const clearChunks = () => {
    chunkStore = '';
};
