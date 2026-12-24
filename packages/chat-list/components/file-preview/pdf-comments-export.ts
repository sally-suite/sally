import {
    commentHighlightColor,
    PDF_HIGHLIGHT_COLORS,
    type PdfComment,
    type PdfHighlightColor,
} from 'chat-list/workspace-preview/pdf-comments';

/**
 * Builds the Markdown export of comments: grouped by page, each entry with a
 * quoted-text block, semantic color label and author, ready for excerpting
 * into write-ups. Strings are localized via the passed translate function
 * (react-i18next `t` on the component side).
 */

// Loosened signature to accept react-i18next's TFunction (complex overloads and return unions fail direct matching)
type Translate = (...args: any[]) => any;

export function buildPdfCommentsMarkdown(filePath: string, comments: PdfComment[], t: Translate): string {
    const fileName = filePath.split('/').pop() || filePath;
    const sorted = [...comments].sort(
        (a, b) => a.page - b.page || (a.createdAt || '').localeCompare(b.createdAt || ''),
    );

    const lines: string[] = [];
    lines.push(`# ${fileName} · ${t('base:common.pdf_export_title', '批注导出')}`);
    lines.push('');
    lines.push(`- ${t('base:common.pdf_export_exported_at', '导出时间')}：${new Date().toLocaleString()}`);

    const counts = new Map<PdfHighlightColor, number>();
    sorted.forEach((comment) => {
        const key = commentHighlightColor(comment);
        counts.set(key, (counts.get(key) || 0) + 1);
    });
    const statText = PDF_HIGHLIGHT_COLORS
        .filter((key) => counts.get(key))
        .map((key) => `${t(`base:common.pdf_color_${key}`, key)} ${counts.get(key)}`)
        .join(' · ');
    const totalText = t('base:common.pdf_export_total', '共 {{count}} 条批注', { count: sorted.length });
    lines.push(`- ${statText ? `${totalText}：${statText}` : totalText}`);

    let currentPage = -1;
    for (const comment of sorted) {
        if (comment.page !== currentPage) {
            currentPage = comment.page;
            lines.push('', `## ${t('base:common.pdf_export_page', '第 {{page}} 页', { page: comment.page })}`);
        }
        if (comment.quote) {
            lines.push('');
            comment.quote.split('\n').forEach((line) => lines.push(`> ${line}`));
        }
        const colorLabel = t(`base:common.pdf_color_${commentHighlightColor(comment)}`, '');
        const authorLabel = comment.author === 'agent'
            ? t('base:common.pdf_comment_author_agent', '智能体批注')
            : t('base:common.pdf_comment_author_me', '我的批注');
        const bodyLines = (comment.body || '').split('\n');
        lines.push('');
        if (bodyLines[0]) {
            lines.push(`- **[${colorLabel} · ${authorLabel}]** ${bodyLines[0]}`);
        } else {
            lines.push(`- **[${colorLabel} · ${authorLabel}]**`);
        }
        bodyLines.slice(1).forEach((line) => lines.push(`  ${line}`));
    }
    lines.push('');
    return lines.join('\n');
}
