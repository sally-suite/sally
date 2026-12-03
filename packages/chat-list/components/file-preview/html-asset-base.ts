/** Desktop HTML preview asset URL rewriting (docs 8.3 §4 / 14.2 A#7). */

/** Root-absolute src/href/poster (not protocol-relative //) */
const ROOT_ABS_ATTR_RE = /(\b(?:src|href|poster)\s*=\s*)(["'])\/(?!\/)([^"']+)\2/gi;
/** Root-absolute url() in CSS */
const ROOT_ABS_URL_RE = /(url\(\s*)(["']?)\/(?!\/)([^"')]+?)\2\s*\)/gi;
/** Parent refs (../) outside bundle */
const ESCAPE_ATTR_RE = /(\b(?:src|href|poster)\s*=\s*)(["'])((?:\.\.\/)+[^"']+)\2/gi;

/** Normalize project-relative path */
function normalizeProjectPath(dirPath: string, ref: string): string {
    const parts: string[] = [];
    for (const seg of `${dirPath}/${ref}`.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') {
            parts.pop();
            continue;
        }
        parts.push(seg);
    }
    return parts.join('/');
}

export function collectEscapedRefs(html: string, dirPath: string): string[] {
    const refs = new Set<string>();
    const dir = String(dirPath || '').replace(/^\/+|\/+$/g, '');
    const scan = (re: RegExp, prefix: string) => {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(html))) {
            const raw = m[m.length - 1];
            if (!raw) continue;
            refs.add(normalizeProjectPath(prefix, raw));
        }
    };
    scan(ROOT_ABS_ATTR_RE, '');
    scan(ROOT_ABS_URL_RE, '');
    scan(ESCAPE_ATTR_RE, dir);
    return [...refs].filter(Boolean);
}

export function applyAssetUrls(html: string, dirPath: string, resolve: (projectRelPath: string) => string | undefined): string {
    const dir = String(dirPath || '').replace(/^\/+|\/+$/g, '');
    const hit = (ref: string, prefix: string) => resolve(normalizeProjectPath(prefix, ref));
    let out = html.replace(ROOT_ABS_ATTR_RE, (all, pre, quote, ref) => {
        const url = hit(ref, '');
        return url ? `${pre}${quote}${url}${quote}` : all;
    });
    out = out.replace(ROOT_ABS_URL_RE, (all, pre, quote, ref) => {
        const url = hit(ref, '');
        return url ? `${pre}${quote}${url}${quote})` : all;
    });
    out = out.replace(ESCAPE_ATTR_RE, (all, pre, quote, ref) => {
        const url = hit(ref, dir);
        return url ? `${pre}${quote}${url}${quote}` : all;
    });
    return out;
}

export function withPreviewBase(html: string, baseHref: string): string {
    const tag = `<base href="${baseHref.replace(/"/g, '&quot;')}">`;
    if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}${tag}`);
    if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${tag}</head>`);
    return `${tag}${html}`;
}

export function htmlDirOf(filePath: string): string {
    const p = String(filePath || '').replace(/\\/g, '/');
    const idx = p.lastIndexOf('/');
    return idx <= 0 ? '' : p.slice(0, idx).replace(/^\/+/, '');
}
