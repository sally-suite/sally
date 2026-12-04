export const hashString = (str: string) => {
    let hash = 5381;
    for (let i = 0, len = str.length; i < len; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i); /* hash * 33 + c */
        hash |= 0; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36);
};

const IMAGES = new Map();
const HASH_TO_KEY = new Map();

export const getImgSize = (base64Data: string): Promise<{ width: number | string, height: number | string }> => {
    return new Promise((resolve, reject) => {
        if (!base64Data.startsWith('data:image')) {
            resolve({ width: 'auto', height: 'auto' });
        }
        const img = new Image();
        img.src = base64Data;
        img.onload = () => {
            const width = img.width;
            const height = img.height;
            resolve({ width, height });
        };
        img.onerror = (e) => {
            reject(e);
        };
    });
};

export default {
    set: async function (value: string, url?: string) {
        const hash = value.length + '_' + hashString(value);
        if (HASH_TO_KEY.has(hash)) {
            return HASH_TO_KEY.get(hash);
        }

        const key = url ? `https://${url}.png` : `https://sally-image.app/${hash}.png`;
        const { width, height } = await getImgSize(value);
        const targetKey = encodeURI(`${key}?w=${width}&h=${height}`);

        IMAGES.set(targetKey, value);
        HASH_TO_KEY.set(hash, targetKey);

        return targetKey;
    },
    get(key: string): string {
        if (!key) return '';
        const decoded = (function () { try { return decodeURIComponent(key); } catch (e) { return key; } })();
        const encoded = encodeURI(decoded);
        return IMAGES.get(key) || IMAGES.get(encoded) || IMAGES.get(decoded) || '';
    },
    clear() {
        IMAGES.clear();
        HASH_TO_KEY.clear();
    },
    values() {
        // convert IMAGES to json
        return Array.from(IMAGES.entries()).reduce((acc: any, [key, value]) => {
            acc[key] = value;
            return acc;
        }, {});
    },
    load(values: any) {
        // convert json to IMAGES
        Object.keys(values).forEach(key => {
            const value = values[key];
            IMAGES.set(key, value);
            const hash = value.length + '_' + hashString(value);
            HASH_TO_KEY.set(hash, key);
        });
    }
};