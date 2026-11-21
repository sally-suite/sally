import api from '@api/index';

/** 判断路径是否为 Markdown 文件（.md / .markdown） */
export function isMarkdownFilePath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'md' || ext === 'markdown';
}

/** 判断路径是否为纯文本文件（.txt / .text / .log） */
export function isPlainTextFilePath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'txt' || ext === 'text' || ext === 'log';
}

export interface SaveTextFileArgs {
    projectId?: number;
    filePath?: string;
    content: string;
}

/**
 * 把编辑后的文本写回项目内文件（/file/write 协议，
 * desk 本地 server 与企业 server 均已实现）。
 * 没有 projectId + filePath 时（纯聊天附件）不支持保存。
 */
export async function saveTextFileToProject({ projectId, filePath, content }: SaveTextFileArgs): Promise<void> {
    if (typeof projectId !== 'number' || !filePath) {
        throw new Error('此文件不属于项目工作区，无法保存');
    }
    await api.fileWrite({
        projectId,
        filePath,
        content,
        encoding: 'utf-8',
    });
}
