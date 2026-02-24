let chunkStore = '';
let chunkFormat: 'ooxml' | 'markdown' = 'ooxml';

export const appendChunk = (chunk: string, format: 'ooxml' | 'markdown' = 'ooxml'): { success: boolean; error?: string } => {
    // 如果是第一个 chunk，设置格式
    if (!chunkStore) {
        chunkFormat = format;
    } else {
        // 验证格式一致性：后续 chunk 的格式必须与第一个 chunk 一致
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
