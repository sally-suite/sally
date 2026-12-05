import imageApi from 'chat-list/utils/image';

/** Resolve project-relative image paths for the Markdown editor (base64 in UI, relative paths on save). */

function directoryOf(path: string): string {
    const clean = path.split('?')[0];
    const slash = clean.lastIndexOf('/');
    return slash <= 0 ? '' : clean.slice(0, slash);
}

function joinProjectPath(dir: string, relative: string): string {
    const parts = dir.split('/').filter(Boolean);
    for (const part of relative.split('/')) {
        if (!part || part === '.') continue;
        if (part === '..') parts.pop();
        else parts.push(decodeURIComponent(part));
    }
    return parts.join('/');
}

const IMAGE_MARKDOWN_RE = /!\[([^\]]*)\]\((<[^>\n]+>|[^)\n]+?)(?:\s+"[^"]*")?\)/g;
const IMG_HTML_RE = /(<img\b[^>]*\ssrc=["'])([^"']+)(["'])/gi;

const isExternalSrc = (src: string) =>
    /^(https?:)?\/\//i.test(src) || src.startsWith('data:') || src.startsWith('blob:');

const rawSrcOf = (dest: string) => {
    const d = dest.trim();
    return d.startsWith('<') && d.endsWith('>') ? d.slice(1, -1) : d;
};

export function markdownImageDest(src: string): string {
    if (!src) return '';
    if (/^(data:|https?:|blob:)/i.test(src) || src.startsWith('<')) return src.replace(/[()]/g, '\\$&');
    if (/[\s()]/.test(src)) return `<${src}>`;
    return src.replace(/[()]/g, '\\$&');
}

export function normalizeMarkdownForEditor(markdown: string): string {
    if (!markdown) return markdown;
    let text = markdown.replace(/!\\\[]\\\]\(/g, '![](');
    text = text.replace(/\)([ \t]*)(#{1,6}\s)/g, ')\n\n$2');
    text = text.replace(IMAGE_MARKDOWN_RE, (full, alt, dest) => {
        const src = rawSrcOf(dest);
        if (!src || isExternalSrc(src) || dest.trim().startsWith('<')) return full;
        if (/\s/.test(src)) return `![${alt}](<${src}>)`;
        return full;
    });
    return text;
}

export async function resolveImageSrc(src: string, filePath: string): Promise<{ display: string; original: string }> {
    if (!src || isExternalSrc(src)) return { display: src, original: src };
    const dir = directoryOf(filePath || '');
    const projectPath = src.startsWith('/') ? src : joinProjectPath(dir, src);
    try {
        const base64 = await imageApi.get(projectPath);
        if (base64) return { display: base64, original: src };
    } catch (e) {
        console.warn('[markdown-images] failed to resolve project image:', projectPath, e);
    }
    return { display: src, original: src };
}

export async function rewriteRelativeImageSrcs(text: string, filePath: string): Promise<{ text: string; urlMap: Map<string, string> }> {
    text = normalizeMarkdownForEditor(text);
    const urlMap = new Map<string, string>();
    const srcs = new Set<string>();
    for (const m of text.matchAll(IMAGE_MARKDOWN_RE)) {
        const src = rawSrcOf(m[2]);
        if (src && !isExternalSrc(src)) srcs.add(src);
    }
    for (const m of text.matchAll(IMG_HTML_RE)) {
        const src = m[2];
        if (src && !isExternalSrc(src)) srcs.add(src);
    }
    if (srcs.size === 0) return { text, urlMap };

    const resolved = new Map<string, string>();
    await Promise.all([...srcs].map(async (src) => {
        const { display } = await resolveImageSrc(src, filePath);
        resolved.set(src, display);
        if (display !== src) urlMap.set(display, src);
    }));

    let out = text.replace(IMAGE_MARKDOWN_RE, (full, alt, dest) => {
        const src = rawSrcOf(dest);
        const display = resolved.get(src);
        if (!display || display === src) return full;
        return `![${alt}](${markdownImageDest(display)})`;
    });
    out = out.replace(IMG_HTML_RE, (full, pre, src) => {
        const display = resolved.get(src);
        if (!display || display === src) return full;
        return `${pre}${display}`;
    });
    return { text: out, urlMap };
}

export function toRelativeMarkdownSrc(src: string, filePath: string): string {
    if (!src || isExternalSrc(src) || src.startsWith('./') || src.startsWith('../')) return src;
    const projectPath = src.startsWith('/') ? src.slice(1) : src;
    const fromParts = directoryOf(filePath || '').split('/').filter(Boolean);
    const toParts = projectPath.split('/').filter(Boolean);
    let i = 0;
    while (i < fromParts.length && i < toParts.length && fromParts[i] === toParts[i]) i++;
    const rel = [...Array(fromParts.length - i).fill('..'), ...toParts.slice(i)].join('/');
    if (!rel) return src;
    return rel.startsWith('.') ? rel : `./${rel}`;
}

export function restoreImageSrcs(text: string, urlMap: Map<string, string>): string {
    if (!urlMap || urlMap.size === 0) return text;
    return text
        .replace(IMAGE_MARKDOWN_RE, (full, alt, dest) => {
            const src = rawSrcOf(dest);
            const original = urlMap.get(src);
            if (!original) return full;
            return `![${alt}](${markdownImageDest(original)})`;
        })
        .replace(IMG_HTML_RE, (full, pre, src) => {
            const original = urlMap.get(src);
            if (!original) return full;
            return `${pre}${original}`;
        });
}