import docApi from '@api/doc';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';

export interface IDocInfo {
    id?: string;
    name?: string;
}

/**
 * Snapshot of the current document id/name for session persistence (docId / docName).
 *
 * Delegates to each host's `getDocInfo` (declared in
 * `chat-list/types/api/{doc,sheet,slide}.ts`, implemented in host `_share/api/*.ts`).
 * Returns null when unsupported; session omits those fields — fully backward compatible.
 *
 * Short-lived cache so every session save does not query the editor.
 */
let cache: { info: IDocInfo | null; at: number } | null = null;
const CACHE_TTL = 30 * 1000;

export const getDocInfo = async (docType: string): Promise<IDocInfo | null> => {
    if (cache && Date.now() - cache.at < CACHE_TTL) {
        return cache.info;
    }
    let info: IDocInfo | null = null;
    try {
        const api: any =
            docType === 'sheet' ? sheetApi :
                docType === 'slide' ? slideApi :
                    docApi;
        if (api && typeof api.getDocInfo === 'function') {
            info = await api.getDocInfo();
        }
    } catch (e) {
        // ignore — host may not support it
    }
    cache = { info: info || null, at: Date.now() };
    return info || null;
};
