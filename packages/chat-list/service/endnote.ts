/**
 * service/endnote.ts — EndNote local library (desk server proxy).
 */

import api from '@api/index';

export interface EndNoteProjectLink {
    library_path: string;
}

export interface EndNoteItem {
    id: string;
    title: string;
    creators: string[];
    year: string;
    abstract: string;
    publicationTitle: string;
    doi: string;
    tags: string[];
    hasPdf: boolean;
}

export interface EndNoteAttachment {
    key: string;
    title: string;
    filename: string;
    contentType: string;
    linkMode: string;
}

export async function endnoteGetConfig(projectId: number): Promise<{ link: EndNoteProjectLink | null }> {
    const res = await api.endnoteGetConfig({ projectId });
    return res ?? { link: null };
}

export async function endnoteSaveLink(projectId: number, libraryPath: string): Promise<void> {
    await api.endnoteSaveLink({ projectId, libraryPath });
}

export async function endnotePing(libraryPath?: string, projectId?: number): Promise<{ ok: boolean; totalResults?: number }> {
    return await api.endnotePing({ libraryPath, projectId });
}

export async function endnoteItems(
    projectId: number,
    opts?: { q?: string; start?: number; limit?: number },
): Promise<{ items: EndNoteItem[]; total: number }> {
    const res = await api.endnoteItems({ projectId, ...opts });
    return res ?? { items: [], total: 0 };
}

export async function endnoteItem(
    projectId: number,
    recordId: string,
): Promise<{ item: EndNoteItem; attachments: EndNoteAttachment[] }> {
    return await api.endnoteItem({ projectId, recordId });
}

export async function endnoteDownload(
    projectId: number,
    recordId: string,
    attachmentTitle?: string,
): Promise<{ relativePath: string; cached?: boolean; size?: number }> {
    return await api.endnoteDownload({ projectId, recordId, attachmentTitle });
}