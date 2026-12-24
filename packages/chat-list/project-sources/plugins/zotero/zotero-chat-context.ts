import { zoteroItem, zoteroDownload, type ZoteroItem, type ZoteroAttachment } from 'chat-list/service/zotero';
import type { DataContextItem } from 'chat-list/types/plugin';

function pickBestAttachment(attachments: ZoteroAttachment[]): ZoteroAttachment | null {
    if (!attachments || attachments.length === 0) return null;
    return (
        attachments.find((a) => a.linkMode === 'imported_file' && (a.contentType || '').includes('pdf'))
        || attachments.find((a) => (a.contentType || '').includes('pdf'))
        || attachments.find((a) => a.linkMode === 'imported_file')
        || attachments[0]
    );
}

export async function buildZoteroContextItems(
    projectId: number,
    items: ZoteroItem[],
    sourceInstanceId?: string,
): Promise<{
    items: DataContextItem[];
    downloaded: number;
    noAttachment: number;
    failed: number;
}> {
    const result: DataContextItem[] = [];
    let downloaded = 0;
    let noAttachment = 0;
    let failed = 0;

    for (const item of items) {
        let downloadedPath: string | null = null;
        try {
            const res = await zoteroItem(projectId, item.key);
            const att = pickBestAttachment(res.attachments || []);
            if (att) {
                const dl = await zoteroDownload(projectId, item.key, att);
                downloadedPath = dl?.relativePath || null;
                if (!downloadedPath) failed += 1;
            } else {
                noAttachment += 1;
            }
        } catch {
            failed += 1;
        }

        if (downloadedPath) {
            downloaded += 1;
            result.push({
                type: 'zotero_file',
                sourceInstanceId,
                data: { path: downloadedPath, name: item.title, zoteroKey: item.key },
                hint: `The following reference attachment is a project file: ${downloadedPath} (Zotero item: ${item.creators.slice(0, 3).join(', ')}${item.date ? `, ${item.date.slice(0, 4)}` : ''}). You can read it using file tools.`,
            });
        } else {
            result.push({
                type: 'zotero_item',
                sourceInstanceId,
                data: {
                    key: item.key,
                    title: item.title,
                    itemType: item.itemType,
                    creators: item.creators,
                    date: item.date,
                    doi: item.doi,
                    publicationTitle: item.publicationTitle,
                    abstract: item.abstract,
                    tags: item.tags,
                },
                hint: `This is a Zotero reference item (key: ${item.key}) without a locally downloaded attachment. Use the built-in Zotero MCP tools to retrieve details.`,
            });
        }
    }
    return { items: result, downloaded, noAttachment, failed };
}