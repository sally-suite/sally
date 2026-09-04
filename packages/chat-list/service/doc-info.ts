import docApi from '@api/doc';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';

export interface IDocInfo {
    id?: string;
    name?: string;
}

/**
 * 获取当前文档的 id / 名称快照，用于写入 session（docId / docName）。
 *
 * 实际取值委托给各宿主平台实现的 `getDocInfo`（定义在
 * `chat-list/types/api/{doc,sheet,slide}.ts`，由各 host app 的
 * `_share/api/*.ts` 提供）。平台未实现或拿不到时返回 null，
 * session 里就不带这两个字段，完全向后兼容。
 *
 * 结果做短时缓存，避免每次保存会话都去问一次编辑器。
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
