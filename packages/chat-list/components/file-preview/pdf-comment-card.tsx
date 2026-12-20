import React from 'react';
import { useTranslation } from 'react-i18next';
import MarkdownPlain from 'chat-list/components/markdown/plain';
import type { PdfComment } from 'chat-list/workspace-preview/pdf-comments';

/**
 * PDF comment card: page/author, quoted text and Markdown-rendered body
 * (capped height scrolls, left-aligned). Positioning and hover-keep logic
 * stay with outer containers — the nav rail and highlight hover card reuse it.
 */
export default function PdfCommentCard({ comment }: { comment: PdfComment }) {
    const { t } = useTranslation(['base']);
    return (
        <div className="w-[280px] rounded-lg border border-gray-200/90 bg-white/95 px-2.5 py-2 text-xs shadow-lg backdrop-blur-md dark:border-border dark:bg-card/95">
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-muted-foreground">
                {t('base:common.pdf_comment_page', 'Page {{page}}', { page: comment.page })}
                {' · '}
                {comment.author === 'agent'
                    ? t('base:common.pdf_comment_author_agent', 'Agent comment')
                    : t('base:common.pdf_comment_author_me', 'My comment')}
            </p>
            {comment.quote && (
                <p className="mb-1 line-clamp-2 whitespace-pre-wrap break-words rounded-md bg-gray-100/80 px-1.5 py-1 text-[11px] leading-relaxed text-gray-500 dark:bg-secondary dark:text-muted-foreground">
                    {comment.quote}
                </p>
            )}
            {/* Markdown body: agent comments carry model output format; capped
                height scrolls without spilling over the PDF. */}
            <div className="max-h-40 overflow-y-auto overscroll-contain">
                <MarkdownPlain
                    className="break-words text-left leading-relaxed [&_.markdown]:text-xs [&_.markdown]:text-gray-700 dark:[&_.markdown]:text-foreground"
                >
                    {comment.body || comment.quote}
                </MarkdownPlain>
            </div>
        </div>
    );
}
