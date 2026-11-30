/**
 * 电脑端 HTML 预览的子资源地址改写（docs 8.3 第 4 条 / 14.2 A#7）
 *
 * blob: URL 文档没有可用的 base（相对路径会解析成 `blob:http://host/<uuid>` 而 404），
 * 解决办法是把 HTML 所在目录整目录镜像到企业服（见 relay-scope.requestDirBundle），
 * 再往文档里注入 `<base href="{企业服前缀}">`：此后 `assets/x.css`、外链 CSS 里的
 * `url(logo.png)`、`<script src>`、JS 里的相对 fetch 全部由浏览器原生解析。
 *
 * 只有两类引用 `<base>` 管不了，必须逐个换成绝对地址：
 * 1. 根绝对引用（`/assets/x.png`）——它解析到企业服根路径，而不是项目根；
 * 2. 越出打包目录的上级引用（`../x.png`）——它落在 bundle 之外。
 * 两者都退而走单文件云中转（relay-scope.requestFileTransit），由调用方注入解析器，
 * 本文件只做纯字符串处理，可在无网络环境下单测。
 */

/** 属性形态的根绝对引用：src/href/poster="/x/y"（`//host/path` 是协议相对，不改） */
const ROOT_ABS_ATTR_RE = /(\b(?:src|href|poster)\s*=\s*)(["'])\/(?!\/)([^"']+)\2/gi;
/** CSS url() 形态的根绝对引用：url("/x/y") / url('/x/y') / url(/x/y) */
const ROOT_ABS_URL_RE = /(url\(\s*)(["']?)\/(?!\/)([^"')]+?)\2\s*\)/gi;
/** 越出打包目录的上级引用（相对且以 ../ 开头） */
const ESCAPE_ATTR_RE = /(\b(?:src|href|poster)\s*=\s*)(["'])((?:\.\.\/)+[^"']+)\2/gi;

/** 归一化项目内路径：解析 `./` 与 `../`，去掉多余斜杠（不越过项目根） */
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

/**
 * 收集需要逐个换绝对地址的引用（返回项目内相对路径）。
 * `dirPath` = 该 HTML 相对项目根所在目录（'' = 项目根）；根绝对引用按项目根解析。
 */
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

/**
 * 把已解析出绝对地址的引用写回 HTML。
 * `resolve(ref)` 返回 undefined 表示该引用未能取到中转地址，保留原样（不连累整页渲染）。
 */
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

/** 注入 `<base>`：优先塞进已有 <head>，没有 <head> 就补一个，纯片段则置于文档最前 */
export function withPreviewBase(html: string, baseHref: string): string {
    const tag = `<base href="${baseHref.replace(/"/g, '&quot;')}">`;
    if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}${tag}`);
    if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${tag}</head>`);
    return `${tag}${html}`;
}

/** HTML 在项目内的所在目录（'' = 项目根），即整目录打包的打包根 */
export function htmlDirOf(filePath: string): string {
    const p = String(filePath || '').replace(/\\/g, '/');
    const idx = p.lastIndexOf('/');
    return idx <= 0 ? '' : p.slice(0, idx).replace(/^\/+/, '');
}
