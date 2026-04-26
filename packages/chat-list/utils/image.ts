import { uuid, } from "./common";
import { getImgSize } from './img';

const IMAGES = new Map();

export default {
    set: async function (value: string, url?: string) {
        const key = url ? `https://${url}.png` : `https://sally-image.app/${uuid()}.png`;
        const { width, height } = await getImgSize(value);
        const targetKey = `${key}?w=${width}&h=${height}`;
        IMAGES.set(targetKey, value);
        return targetKey;
    },
    get(key: string): string {
        return IMAGES.get(key) || '';
    },
    clear() {
        IMAGES.clear();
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
            IMAGES.set(key, values[key]);
        });
    }
};