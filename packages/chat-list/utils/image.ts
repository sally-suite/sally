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

    // 生成更稳健的 hash（长度 + 内容哈希）
    const makeHash = (value: string): string => {
        const h1 = hashString(value);
        // 用不同种子做二次哈希，降低碰撞概率
        const h2 = hashString(value.split('').reverse().join(''));
        return `${value.length}_${h1}_${h2}`;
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

        get(key: string): string {
            if (!key) return '';
            // ✅ 提取 basePath 作为查找 key（去掉 query 参数）
            const basePath = key.split('?')[0];
            const normalized = normalizeKey(basePath);
            return IMAGES.get(basePath) ?? IMAGES.get(normalized) ?? '';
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