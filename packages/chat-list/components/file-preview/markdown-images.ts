import imageApi from 'chat-list/utils/image';

/**
 * Markdown 编辑器的项目图片解析：
 * - 编辑时：`./x.png` / `../assets/y.jpg` 等相对路径 → 通过项目文件接口
 *   （imageApi.get，内部走 getProjectFileService 读文件）解析成 base64 显示；
 * - 保存/预览时：把编辑器序列化出来的 base64 还原为文件里的原始相对路径，
 *   避免把巨大的 base64 写回文件。
 * http(s)/data/blob 地址保持原样。
 */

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

/** 匹配 `![alt](dest)`；dest 可为 `<带空格的路径>` 或任意非 `)` 字符（CommonMark 自动链接形式） */
const IMAGE_MARKDOWN_RE = /!\[([^\]]*)\]\((<[^>\n]+>|[^)\n]+?)(?:\s+"[^"]*")?\)/g;
const IMG_HTML_RE = /(<img\b[^>]*\ssrc=["'])([^"']+)(["'])/gi;

const isExternalSrc = (src: string) =>
    /^(https?:)?\/\//i.test(src) || src.startsWith('data:') || src.startsWith('blob:');

const rawSrcOf = (dest: string) => {
    const d = dest.trim();
    return d.startsWith('<') && d.endsWith('>') ? d.slice(1, -1) : d;
};

/** 写入 Markdown 时的图片 URL：含空格或括号时用尖括号包裹，便于 markdown-it 解析。 */
export function markdownImageDest(src: string): string {
    if (!src) return '';
    if (/^(data:|https?:|blob:)/i.test(src) || src.startsWith('<')) return src.replace(/[()]/g, '\\$&');
    if (/[\s()]/.test(src)) return `<${src}>`;
    return src.replace(/[()]/g, '\\$&');
}

/**
 * 加载/写回编辑器前：把 `![](./path with space.png)` 规范为 `![](<...>)`，
 * 并修复序列化时丢失的块级分隔（如 `)##`）。
 */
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

/** 解析单个图片 src：项目相对路径 → 文件接口读出的 base64；外部地址原样返回。 */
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

/**
 * 加载 Markdown 时调用：把所有相对路径图片替换为可显示的 base64。
 * 返回 urlMap（display → 原始 src），保存时用 restoreImageSrcs 还原。
 */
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

/**
 * 把项目内路径（如 /assets/a.png）转成相对于当前 md 文件的 Markdown src
 * （如 ./assets/a.png 或 ../assets/a.png），外部地址原样返回。
 */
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

/** 保存/预览前调用：把 base64 显示 src 还原为文件里的原始相对路径。 */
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
