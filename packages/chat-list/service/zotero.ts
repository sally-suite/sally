/**
 * service/zotero.ts — Zotero client service.
 *
 * Wraps Zotero API calls (proxied via the desk server).
 */

import api from '@api/index';

// ─── Types ────────────────────────────────────────────────

export interface ZoteroAccountConfig {
    mode: 'local' | 'remote';
    url: string;
    user_id?: string;
    /** '__SET__' means configured but not echoed back */
    api_key?: string;
}

export interface ZoteroProjectLink {
    library_scope: string; // 'my' | 'group:<id>'
    collection_key?: string | null;
    collection_name?: string | null;
}

export interface ZoteroItem {
    key: string;
    itemType: string;
    title: string;
    creators: string[];
    date: string;
    abstract: string;
    publicationTitle: string;
    doi: string;
    tags: string[];
    numChildren: number;
    raw?: any;
}

export interface ZoteroAttachment {
    key: string;
    title: string;
    filename: string;
    contentType: string;
    linkMode: string;
}

export interface ZoteroGroup {
    id: string;
    name: string;
}

export interface ZoteroCollection {
    key: string;
    name: string;
    parentCollection: string | null;
}

// ─── API methods ────────────────────────────────────────────────

export async function zoteroGetConfig(projectId: number): Promise<{ account: ZoteroAccountConfig | null; link: ZoteroProjectLink | null }> {
    return await api.zoteroGetConfig({ projectId });
}

export async function zoteroSaveConfig(config: ZoteroAccountConfig): Promise<void> {
    await api.zoteroSaveConfig(config);
}

export async function zoteroSaveLink(projectId: number, link: ZoteroProjectLink): Promise<void> {
    await api.zoteroSaveLink({ projectId, libraryScope: link.library_scope, collectionKey: link.collection_key, collectionName: link.collection_name });
}

export async function zoteroPing(): Promise<{ ok: boolean; totalResults?: number }> {
    return await api.zoteroPing({});
}

export async function zoteroGroups(): Promise<ZoteroGroup[]> {
    const res = await api.zoteroGroups({});
    return res?.groups || [];
}

export async function zoteroCollections(libraryScope: string): Promise<ZoteroCollection[]> {
    const res = await api.zoteroCollections({ libraryScope });
    return res?.collections || [];
}

export async function zoteroItems(
    projectId: number,
    options?: { q?: string; start?: number; limit?: number },
): Promise<{ items: ZoteroItem[]; total: number }> {
    const res = await api.zoteroItems({
        projectId,
        q: options?.q || '',
        start: options?.start || 0,
        limit: options?.limit || 25,
    });
    return { items: res?.items || [], total: res?.total || 0 };
}

export async function zoteroItem(projectId: number, itemKey: string): Promise<{ item: ZoteroItem; attachments: ZoteroAttachment[] }> {
    return await api.zoteroItem({ projectId, itemKey });
}

export async function zoteroDownload(
    projectId: number,
    itemKey: string,
    attachment: ZoteroAttachment,
): Promise<{ relativePath: string; cached?: boolean; size?: number }> {
    const res = await api.zoteroDownload({
        projectId,
        itemKey,
        attachmentKey: attachment.key,
        attachmentTitle: attachment.filename || attachment.title,
    });
    // In-project paths are relative without a leading slash (a leading slash makes
    // resolveProjectPath treat them as filesystem absolute paths)
    return { ...res, relativePath: (res?.relativePath || '').replace(/^\//, '') };
}
