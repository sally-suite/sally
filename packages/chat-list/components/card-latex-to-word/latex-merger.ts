import JSZip from 'jszip';

/**
 * Normalizes a path by removing './' and handling '../'
 */
function normalizePath(path: string): string {
    const parts = path.split('/');
    const result = [];
    for (const part of parts) {
        if (part === '.' || part === '') continue;
        if (part === '..') {
            result.pop();
        } else {
            result.push(part);
        }
    }
    return result.join('/');
}

export async function mergeLatexFiles(zipFile: File | Blob, entryPath: string = 'main.tex'): Promise<string> {
    const zip = await JSZip.loadAsync(zipFile);
    const processedFiles = new Set<string>();

    async function getMergedContent(currentPath: string): Promise<string> {
        // Normalize path
        let path = currentPath.trim();
        let file = zip.file(path);

        if (!file) {
            if (!path.endsWith('.tex')) {
                const texPath = path + '.tex';
                file = zip.file(texPath);
                if (file) path = texPath;
            }
        }

        if (!file) {
            // Try to find it if it has ./ prefix or something
            const normalized = normalizePath(path);
            file = zip.file(normalized);
            if (file) path = normalized;
        }

        if (!file) {
            console.warn("File not found in ZIP:", path);
            return `% [File not found in ZIP: ${path}]\n`;
        }

        const absPath = path; // In ZIP, paths are relative to root
        if (processedFiles.has(absPath)) {
            return `% [Circular inclusion detected: ${absPath}]\n`;
        }
        processedFiles.add(absPath);

        let content = await file.async("string");
        const lines = content.split('\n');
        const resultLines: string[] = [];

        const dir = absPath.split('/').slice(0, -1).join('/');

        for (let line of lines) {
            const stripped = line.trim();
            if (!stripped || stripped.startsWith('%')) {
                resultLines.push(line);
                continue;
            }

            // Simple comment handling (ignoring % not preceded by \)
            let commentIdx = -1;
            for (let i = 0; i < line.length; i++) {
                if (line[i] === '%' && (i === 0 || line[i - 1] !== '\\')) {
                    commentIdx = i;
                    break;
                }
            }

            let nonCommentPart = commentIdx !== -1 ? line.substring(0, commentIdx) : line;
            let commentPart = commentIdx !== -1 ? line.substring(commentIdx) : "";

            // Recursive replacement
            const inputRegex = /\\(input|include)\s*(?:\{([^}]+)\}|([^\s%{}]+))/g;
            let match;
            let lastIdx = 0;
            let processedLine = "";

            while ((match = inputRegex.exec(nonCommentPart)) !== null) {
                processedLine += nonCommentPart.substring(lastIdx, match.index);
                const fileName = (match[2] || match[3]).trim();

                const subPath = dir ? `${dir}/${fileName}` : fileName;
                const subContent = await getMergedContent(subPath);
                processedLine += subContent;

                lastIdx = inputRegex.lastIndex;
            }
            processedLine += nonCommentPart.substring(lastIdx);

            resultLines.push(processedLine + commentPart);
        }

        return resultLines.join('\n');
    }

    return await getMergedContent(entryPath);
}
