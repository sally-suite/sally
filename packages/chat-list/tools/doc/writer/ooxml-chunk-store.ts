let chunkStore = '';
let chunkFormat: 'ooxml' | 'markdown' = 'ooxml';

export const appendChunk = (chunk: string, format: 'ooxml' | 'markdown' = 'ooxml'): { success: boolean; error?: string } => {
    if (!chunkStore) {
        chunkFormat = format;
    } else {
        // All chunks in one append operation must share the same format as the first chunk
        if (chunkFormat !== format) {
            return {
                success: false,
                error: `Format mismatch: Current chunk format is '${format}', but previous chunks used '${chunkFormat}'. All chunks in a single append operation must use the same format. To change format, start a new operation with is_first_chunk=true.`
            };
        }
    }
    chunkStore += chunk;
    return { success: true };
};

export const getChunks = () => {
    return chunkStore;
};

export const getFormat = () => {
    return chunkFormat;
};

export const clearChunks = () => {
    chunkStore = '';
    chunkFormat = 'ooxml';
};
