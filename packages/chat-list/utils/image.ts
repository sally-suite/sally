import { getProjectFileService } from "chat-list/service/file";
import { bufferToBase64 } from "./file";

export const hashString = (str: string): string => {
    let hash = 5381;
    for (let i = 0, len = str.length; i < len; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash).toString(36);
};

// 统一的 key 规范化：始终存储为完全编码的形式
const normalizeKey = (key: string): string => {
    try {
        // 先 decode 防止双重编码，再统一 encode
        return encodeURIComponent(decodeURIComponent(key));
    } catch {
        return encodeURIComponent(key);
    }
};

function ensureService() {
    try {
        return getProjectFileService();
    } catch {
        return null;
    }
}

export const getImgSize = (
    base64Data: string
): Promise<{ width: number | string; height: number | string }> => {
    return new Promise((resolve, reject) => {
        if (!base64Data.startsWith('data:image')) {
            resolve({ width: 'auto', height: 'auto' });
            return; // ✅ 修复：必须 return，阻止后续执行
        }
        const img = new Image();
        img.src = base64Data;
        img.onload = () => resolve({ width: img.width, height: img.height });
        img.onerror = (e) => reject(e);
    });
};

// 改为工厂函数，支持多实例、便于测试
export const createImageCache = () => {
    const IMAGES = new Map<string, string>();
    const HASH_TO_KEY = new Map<string, string>();

    // Strip data URI prefix (e.g. "data:image/png;base64,") to get raw base64
    const stripPrefix = (v: string): string => {
        if (v.includes(';base64,')) {
            return v.split(';base64,')[1] || v;
        }
        if (v.startsWith('data:')) {
            return v.split(',')[1] || v;
        }
        return v;
    };

    // 生成更稳健的 hash（基于纯 base64，忽略 MIME 前缀）
    const makeHash = (value: string): string => {
        const raw = stripPrefix(value);
        const h1 = hashString(raw);
        // 用不同种子做二次哈希，降低碰撞概率
        const h2 = hashString(raw.split('').reverse().join(''));
        return `${raw.length}_${h1}_${h2}`;
    };

    return {
        set: async function (value: string, url?: string): Promise<string> {
            const hash = makeHash(value);

            if (HASH_TO_KEY.has(hash)) {
                return HASH_TO_KEY.get(hash)!;
            }

            // ✅ url 统一用 encodeURIComponent 处理，支持中文
            const basePath = url
                ? `https://${url.split('/').map(encodeURIComponent).join('/')}.png`
                : `https://sally-image.app/${hash}.png`;

            const { width, height } = await getImgSize(value);

            // ✅ 用 encodeURIComponent 而非 encodeURI，完整编码所有特殊字符
            const targetKey = `${basePath}?w=${encodeURIComponent(String(width))}&h=${encodeURIComponent(String(height))}`;

            IMAGES.set(basePath, value);
            HASH_TO_KEY.set(hash, targetKey);

            return targetKey;
        },

        get:async function(path: string): Promise<string> {
            try {

                if (!path) return '';
                // ✅ 提取 basePath 作为查找 key（去掉 query 参数）
                const basePath = path.split('?')[0];
                const normalized = normalizeKey(basePath);
                const baes64str = IMAGES.get(basePath) ?? IMAGES.get(normalized) ?? '';
                if (baes64str) {
                    return baes64str;
                }
                // Path is known but base64 not yet loaded (shouldn't happen
                // after load() completes, but return empty string gracefully)

                const fs = ensureService();

                if (!fs) {
                    console.warn('[file] No project file service available');
                    // return 'No project selected. Please select a project first.';
                    return "";
                }

                // ✅ 对路径进行 URL decode，因为 IndexedDB 中存储的是原始中文字符，
                //    但 Markdown 的图片 src 会被 HTML 解析器自动 URL 编码（例如 "图片" → %E5%9B%BE%E7%89%87）
                const decodedPath = decodeURIComponent(path);
                const meta = await fs.stat(decodedPath);
                if (!meta) {
                    console.warn('[file] file not found', { path, decodedPath });
                    return "";
                }

                console.log('[file] read meta', { name: meta.name, size: meta.size, mimeType: meta.mimeType, isDirectory: meta.isDirectory });

                if (meta.isDirectory) {
                    console.log('[file] path is a directory, redirecting');
                    // return `"${path}" is a directory. Use **file --map ${path}** to list contents.`;
                    return "";
                }
                console.log('[file] image file detected', { path: decodedPath });
                const buffer = await fs.readBinary(decodedPath);
                const ext = meta.name.split('.').pop()?.toLowerCase() ?? 'png';
                const mimeType = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
                const base64Url = `data:${mimeType};base64,${bufferToBase64(buffer)}`;
                return base64Url;
            } catch (e) {
                console.error('[file] error reading file', { path, e });
                return "";
            }
        },

        clear() {
            IMAGES.clear();
            HASH_TO_KEY.clear();
        },

        values(): Record<string, string> {
            return Object.fromEntries(IMAGES.entries());
        },

        load(values: Record<string, string>) {
            Object.entries(values).forEach(([key, value]) => {
                IMAGES.set(key, value);
                HASH_TO_KEY.set(makeHash(value), key);
            });
        },
    };
};

export default createImageCache();