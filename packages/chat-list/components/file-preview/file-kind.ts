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
