export const hashString = async (str: string): Promise<string> => {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
        try {
            const msgUint8 = new TextEncoder().encode(str);
            const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
            return hashHex;
        } catch (e) {
            // fallback
        }
    }
    let hash = 5381;
    for (let i = 0, len = str.length; i < len; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i); /* hash * 33 + c */
        hash |= 0; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36);
};

hashString('A'.repeat(1000000)).then(console.log);
