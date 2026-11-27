import { fencedDiagramPlaceholder } from './fence-attr';

function replaceFencedLang(
    markdown: string,
    langPattern: string,
    toPlaceholder: (source: string, lang: string) => string,
): string {
    if (!markdown || !new RegExp('```\\s*(?:' + langPattern + ')\\b', 'i').test(markdown)) {
        return markdown;
    }
    const re = new RegExp('```\\s*(' + langPattern + ')[^\\n]*\\n([\\s\\S]*?)```', 'gi');
    return markdown.replace(re, (_m, lang, body) => {
        const source = String(body).replace(/\n$/, '');
        return `${toPlaceholder(source, String(lang).toLowerCase())}\n\n`;
    });
}

/** 将 ```mermaid 围栏块转为 TipTap 占位 HTML（需在 encodeMathToPlaceholders 之前调用）。 */
export function encodeMermaidToPlaceholders(markdown: string): string {
    return replaceFencedLang(
        markdown,
        'mermaid',
        (source) => fencedDiagramPlaceholder('mermaid-diagram', source),
    );
}

/** 在 encodeMathToPlaceholders 之前调用：Mermaid / SVG / ECharts 围栏 → TipTap 占位 HTML。 */
export function encodeRichFencesToPlaceholders(markdown: string): string {
    let text = markdown;
    text = encodeMermaidToPlaceholders(text);
    text = replaceFencedLang(
        text,
        'svg',
        (source) => fencedDiagramPlaceholder('svg-diagram', source),
    );
    text = replaceFencedLang(
        text,
        'echart|echarts',
        (source, lang) =>
            fencedDiagramPlaceholder('echart-diagram', source, { 'data-fence-lang': lang }),
    );
    return text;
}

export { escapeFenceAttr } from './fence-attr';