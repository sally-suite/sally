export function isMarkdownFilePath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'md' || ext === 'markdown';
}

export function isPlainTextFilePath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'txt' || ext === 'text' || ext === 'log';
}
