export interface OoxmlMediaImage {
    /** media part 在包内的 target（media/imageN.png） */
    target: string;
    /** 图片二进制（base64，无 data: 前缀） */
    base64: string;
}

/** 从标签属性串中取属性值（前缀无关，pkg:name / name 都能取到） */
function tagAttr(tag: string, attr: string): string | null {
    const m = tag.match(new RegExp(`(?:[\\w.-]+:)?${attr}\\s*=\\s*"([^"]*)"`));
    return m ? m[1] : null;
}

/**
 * 从 Flat OPC XML 中按文档出现顺序提取 /word/media/* 图片。
 * 顺序依据 document.xml 中 r:embed 的出现顺序（与文档读取时的占位符编号一致）。
 *
 * Word（Office.js getOoxml）返回无前缀的 Flat OPC，WPS（Range.WordOpenXML）
 * 返回带 pkg: 等命名空间前缀的 Flat OPC，本实现用前缀无关的正则解析，
 * 对两者通用（不依赖 DOMParser，也容忍 XML 序列化差异）。
 */
export function parseFlatOpcMediaImages(ooxml: string): OoxmlMediaImage[] {
    // 1. media part: target → base64
    //    匹配 <pkg:part pkg:name="/word/media/x.png" ...>...<pkg:binaryData ...>BASE64</pkg:binaryData>...</pkg:part>
    const mediaMap = new Map<string, string>();
    const partRe = /<([\w.-]+:)?part\b([^>]*)>([\s\S]*?)<\/([\w.-]+:)?part>/g;
    let pm: RegExpExecArray | null;
    while ((pm = partRe.exec(ooxml)) !== null) {
        const attrs = pm[2] || '';
        const content = pm[3] || '';
        const name = tagAttr(attrs, 'name') || tagAttr(content.match(/<([\w.-]+:)?\w+[^>]*>/)?.[0] || '', 'name') || '';
        if (!name.includes('media/')) continue;
        const bin = content.match(/<([\w.-]+:)?binaryData\b[^>]*>([\s\S]*?)<\//);
        if (bin?.[2]) {
            mediaMap.set(name.replace(/^\/word\//, ''), bin[2].replace(/\s+/g, ''));
        }
    }

    // 2. rels: rId → target（全局抓 Relationship 标签，属性顺序无关）
    const relMap = new Map<string, string>();
    const relRe = /<([\w.-]+:)?Relationship\b([^>]*)\/?>/g;
    let rm: RegExpExecArray | null;
    while ((rm = relRe.exec(ooxml)) !== null) {
        const attrs = rm[2] || '';
        const id = tagAttr(attrs, 'Id');
        const target = tagAttr(attrs, 'Target');
        if (id && target && target.includes('media/')) {
            relMap.set(id, target);
        }
    }

    // 3. document.xml part 内容中 r:embed 的出现顺序
    let documentXml = '';
    partRe.lastIndex = 0;
    while ((pm = partRe.exec(ooxml)) !== null) {
        const name = tagAttr(pm[2] || '', 'name');
        if (name === '/word/document.xml') {
            documentXml = pm[3] || '';
            break;
        }
    }

    const ordered: OoxmlMediaImage[] = [];
    const embedRe = /r:embed="([^"]+)"/g;
    let m: RegExpExecArray | null;
    const seen = new Set<string>();
    while ((m = embedRe.exec(documentXml)) !== null) {
        const target = relMap.get(m[1]);
        if (!target || seen.has(target)) continue;
        const base64 = mediaMap.get(target);
        if (!base64) continue;
        seen.add(target);
        ordered.push({ target, base64 });
    }
    return ordered;
}

/** 打印用：列出 Flat OPC 中全部 part 的 name（前缀无关），用于线上排查 */
export function listFlatOpcPartNames(ooxml: string): string {
    const names: string[] = [];
    const partRe = /<([\w.-]+:)?part\b([^>]*)>/g;
    let pm: RegExpExecArray | null;
    while ((pm = partRe.exec(ooxml)) !== null) {
        names.push(tagAttr(pm[2] || '', 'name') || '(no-name)');
    }
    return names.join(' ');
}
