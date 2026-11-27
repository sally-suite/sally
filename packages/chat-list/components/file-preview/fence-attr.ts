/** 短属性值转义（语言标签等单行字段） */
export function escapeFenceAttr(s: string): string {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');
}

export function encodeFenceSourceBase64(source: string): string {
    if (typeof globalThis.btoa !== 'function') {
        return escapeFenceAttr(source);
    }
    return globalThis.btoa(globalThis.unescape(globalThis.encodeURIComponent(source)));
}

export function decodeFenceSourceFromElement(el: HTMLElement): string {
    const enc = el.getAttribute('data-source-encoded');
    const raw = el.getAttribute('data-source') ?? '';
    if (enc === 'base64' && raw) {
        try {
            return decodeURIComponent(escape(globalThis.atob(raw)));
        } catch (err) {
            console.warn('[fence-attr] failed to decode base64 fence source:', err);
        }
    }
    return raw;
}

export function fencedDiagramPlaceholder(
    type: string,
    source: string,
    extraAttrs?: Record<string, string>,
): string {
    const b64 = encodeFenceSourceBase64(source);
    const attrs = [
        `data-type="${type}"`,
        `data-source-encoded="base64"`,
        `data-source="${b64}"`,
        ...Object.entries(extraAttrs || {}).map(
            ([k, v]) => `${k}="${escapeFenceAttr(v)}"`,
        ),
    ];
    return `<div ${attrs.join(' ')}></div>`;
}

export function fenceDiagramRenderAttrs(
    type: string,
    source: string,
    extraAttrs?: Record<string, string>,
): Record<string, string> {
    return {
        'data-type': type,
        'data-source-encoded': 'base64',
        'data-source': encodeFenceSourceBase64(source),
        ...extraAttrs,
    };
}

export function fenceDiagramParseRule(
    dataType: string,
    mapAttrs?: (el: HTMLElement) => Record<string, unknown>,
) {
    return {
        tag: `div[data-type="${dataType}"]`,
        getAttrs: (el: HTMLElement) => ({
            source: decodeFenceSourceFromElement(el),
            ...(mapAttrs?.(el) ?? {}),
        }),
    };
}