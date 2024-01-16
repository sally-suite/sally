import { uuid } from "chat-list/utils";

const IMAGES = new Map();

export default {
    set(value: string) {
        const key = `https://${uuid()}.png`;
        IMAGES.set(key, value);
        return key;
    },
    get(key: string): string {
        return IMAGES.get(key) || ''
    },
}