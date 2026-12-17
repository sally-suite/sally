import { endnoteDownload, endnoteItem, type EndNoteItem } from 'chat-list/service/endnote';
import type { DataContextItem } from 'chat-list/types/plugin';

export async function buildEndNoteContextItems(
    projectId: number,
    items: EndNoteItem[],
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
            const res = await endnoteItem(projectId, item.id);
            if (res.attachments?.length) {
                const dl = await endnoteDownload(projectId, item.id, res.attachments[0].title);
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
                type: 'endnote_file',
                sourceInstanceId,
                data: { path: downloadedPath, name: item.title, recordId: item.id },
                hint: `The following reference PDF is in the project: ${downloadedPath} (EndNote id: ${item.id}). You can read it using file tools.`,
            });
        } else {
            result.push({
                type: 'endnote_item',
                sourceInstanceId,
                data: {
                    recordId: item.id,
                    title: item.title,
                    creators: item.creators,
                    year: item.year,
                    doi: item.doi,
                    publicationTitle: item.publicationTitle,
                    abstract: item.abstract,
                    tags: item.tags,
                },
                hint: `This is an EndNote reference (id: ${item.id}) without a copied PDF. Use the built-in EndNote MCP tools to search or fetch details.`,
            });
        }
    }
    return { items: result, downloaded, noAttachment, failed };
}