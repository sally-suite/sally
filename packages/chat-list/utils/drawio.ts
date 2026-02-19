
const DRAWIO_BASE_URL = 'https://app.diagrams.net/';

/**
 * Simple deflate raw compression for browser
 * This is a minimal implementation that creates valid deflate raw stream
 */
function deflateRaw(str: string): Uint8Array {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);

    // Create a simple uncompressed deflate block (BFINAL=1, BTYPE=00)
    // This is not true compression but works for draw.io URL generation
    const result: number[] = [];

    // Process data in chunks of 65535 bytes (max for uncompressed block)
    let pos = 0;
    while (pos < data.length) {
        const chunkSize = Math.min(data.length - pos, 65535);
        const isLast = pos + chunkSize >= data.length;

        // Block header: BFINAL (1 bit) + BTYPE (2 bits) = 0b001 for final uncompressed
        result.push(isLast ? 0x01 : 0x00);

        // LEN (16 bits) - length of uncompressed data
        result.push(chunkSize & 0xFF);
        result.push((chunkSize >> 8) & 0xFF);

        // NLEN (16 bits) - one's complement of LEN
        result.push((~chunkSize) & 0xFF);
        result.push(((~chunkSize) >> 8) & 0xFF);

        // Copy uncompressed data
        for (let i = 0; i < chunkSize; i++) {
            result.push(data[pos + i]);
        }

        pos += chunkSize;
    }

    return new Uint8Array(result);
}

/**
 * Compresses data using deflateRaw and encodes as base64
 * This matches the compression used by draw.io tools
 */
function compressData(data: string): string {
    if (!data || data.length === 0) {
        return data;
    }
    const encoded = encodeURIComponent(data);
    const compressed = deflateRaw(encoded);
    // Convert Uint8Array to base64
    const binary = Array.from(compressed)
        .map((byte: number) => String.fromCharCode(byte))
        .join('');
    return btoa(binary);
}

/**
 * Generates a draw.io URL with the #create hash parameter
 */
export function generateDrawioUrl(
    data: string,
    type: 'xml' | 'csv' | 'mermaid',
    options: {
        lightbox?: boolean;
        border?: number;
        dark?: boolean | 'auto';
        edit?: string;
    } = {}
): string {
    const {
        lightbox = false,
        border = 10,
        dark = false,
        edit = '_blank',
    } = options;

    const compressedData = compressData(data);

    const createObj = {
        type: type,
        compressed: true,
        data: compressedData,
    };

    const params = new URLSearchParams();

    if (lightbox) {
        params.set('lightbox', '1');
        params.set('edit', '_blank');
        params.set('border', '10');
    } else {
        params.set('grid', '0');
        params.set('pv', '0');
    }

    if (dark === true) {
        params.set('dark', '1');
    }

    params.set('border', border.toString());
    params.set('edit', edit);

    const createHash = '#create=' + encodeURIComponent(JSON.stringify(createObj));
    const paramsStr = params.toString();

    return DRAWIO_BASE_URL + (paramsStr ? '?' + paramsStr : '') + createHash;
}
