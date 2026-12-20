import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, FileOutput, MessageSquarePlus, Quote, Sparkles } from 'lucide-react';
import CopyButton from 'chat-list/components/copy-button';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { LANGUAGE_MAP, getDefaultTranslateTarget, setDefaultTranslateTarget } from 'chat-list/data/translate/languages';
import {
    getPdfAnnotationTarget,
    resolvePdfSelectionAnchor,
    type PdfQuickActionKind,
} from 'chat-list/workspace-preview/pdf-annotation-bridge';
import type { PdfSelectionAnchor } from 'chat-list/workspace-preview/pdf-comments';
import docApi from '@api/doc';
import slideApi from '@api/slide';
import emailApi from '@api/email';

import { buildHtml, removeMentions } from 'chat-list/utils';
/**
 * 选区工具栏默认只在带有 `data-selection-toolbar` 属性的容器内生效，
 * 可通过 selector 自定义启用范围。
 */
const DEFAULT_TOOLBAR_SELECTOR = '[data-selection-toolbar]';

const TextSelectionToolbar = ({ selector = DEFAULT_TOOLBAR_SELECTOR }: { selector?: string } = {}) => {
    const { t } = useTranslation(['base']);
    const [showToolbar, setShowToolbar] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [selectedText, setSelectedText] = useState('');
    // Normalized PDF selection: the annotate entry only appears for selections
    // inside a PDF page that have an annotation target.
    const [pdfSelection, setPdfSelection] = useState<PdfSelectionAnchor | null>(null);
    const [showAiMenu, setShowAiMenu] = useState(false);
    const [showLangMenu, setShowLangMenu] = useState(false);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const docType = chatActions.docType;
    const toolbarRef = useRef(null);
    // Default translate target follows the UI language; display name comes from the language namespace.
    const defaultTranslateTarget = getDefaultTranslateTarget();
    const defaultLanguageName = t(`language:${defaultTranslateTarget}`);

    useEffect(() => {
        const handleMouseUp = (e: MouseEvent) => {
            if ((e.target as HTMLElement).closest('svg')) {
                return;
            }
            setTimeout(() => {
                const selection = window.getSelection();
                const text = selection.toString().trim();

                // 仅在启用容器（selector 匹配）内的选区才显示工具栏
                const anchorNode = selection.anchorNode;
                const anchorEl = anchorNode?.nodeType === Node.TEXT_NODE
                    ? anchorNode.parentElement
                    : (anchorNode as Element | null);
                if (!anchorEl?.closest(selector)) {
                    setShowToolbar(false);
                    setPdfSelection(null);
                    setShowAiMenu(false);
                    setShowLangMenu(false);
                    return;
                }

                // PDF selection: compute page number + relative coords for the annotate
                // button. Pass the annotation host as scope: @file-viewer's PDF lives in a
                // shadow DOM, so the real selection must come from shadowRoot.getSelection()
                // inside the host.
                const pdfHost = anchorEl.closest('[data-pdf-annotation-host]');
                setPdfSelection(
                    pdfHost
                        ? resolvePdfSelectionAnchor(selection, pdfHost)
                        : null,
                );

                if (text) {
                    setTimeout(() => {
                        const toolbarEl = toolbarRef.current;
                        if (!toolbarEl) return;

                        // const toolbarRect = toolbarEl.getBoundingClientRect();
                        const viewportWidth = window.innerWidth;
                        const toolWidth = 32 * 3;
                        const toolHeight = 32;
                        let x = e.clientX;
                        let y = window.scrollY + e.clientY - 50;

                        if (x - toolWidth / 2 < 0) {
                            x = toolWidth / 2 + 8;
                        } else if (x + toolWidth / 2 > viewportWidth) {
                            x = viewportWidth - toolWidth / 2 - 8;
                        }

                        if (y < toolHeight) {
                            y = window.scrollY + 10;
                        }
                        setPosition({ x, y });
                        setShowToolbar(true);
                        setShowAiMenu(false);
                        setShowLangMenu(false);
                    }, 100);

                    setSelectedText(text);

                }
            }, 200);

        };

        const handleMouseDown = (e: any) => {
            if (!e.target.closest('.selection-toolbar')) {
                setShowToolbar(false);
            }
        };

        document.addEventListener('mouseup', handleMouseUp);
        document.addEventListener('mousedown', handleMouseDown);

        return () => {
            document.removeEventListener('mouseup', handleMouseUp);
            document.removeEventListener('mousedown', handleMouseDown);
        };
    }, [selector]);

    const onCopy = () => {
        setShowToolbar(false);
    };

    const onInsert = async () => {
        const content = selectedText;
        const result = removeMentions(content);
        const html = await buildHtml(result);
        // if (platform == 'office') {
        //     await docApi.insertText(html, {
        //         type: 'html'
        //     });
        // } else {
        //     await docApi.insertText(result);
        // }
        if (docType == 'doc' || docType == 'side') {
            await docApi.insertText(html, {
                type: 'markdown',
                position: "Replace",
                text: result,
            });
        } else if (docType == 'slide') {
            await slideApi.insertText(result);
        } else if (docType == 'email') {
            await emailApi.insertText(html, {
                type: 'html',
                text: result,
            });
        }
        setShowToolbar(false);
    };

    const onQuote = () => {
        mergeDataContextItems?.([{ type: 'selected_text', data: selectedText }]);
        setShowToolbar(false);
    };

    const onAnnotate = () => {
        const target = getPdfAnnotationTarget();
        if (target && pdfSelection) {
            target.annotateSelection(pdfSelection);
        }
        setShowToolbar(false);
    };

    // Quick AI actions dispatch through quickAction registered by the annotation
    // layer (sending collapses the toolbar). Translate passes a target language:
    // the main button uses the UI language, the submenu uses the chosen one.
    const onQuickAction = (action: PdfQuickActionKind, targetLanguage?: string) => {
        const target = getPdfAnnotationTarget();
        if (target?.quickAction && pdfSelection) {
            target.quickAction(
                pdfSelection,
                action,
                action === 'translate'
                    ? { targetLanguage: targetLanguage || defaultTranslateTarget }
                    : undefined,
            );
        }
        setShowAiMenu(false);
        setShowLangMenu(false);
        setShowToolbar(false);
    };

    return (
        <div
            ref={toolbarRef}
            className={`selection-toolbar fixed  z-[101000] bg-white dark:bg-secondary shadow-lg border dark:border-gray-700 rounded-full px-0 py-0 ${showToolbar ? 'block' : 'hidden'
                }`}
            style={{
                left: `${position.x}px`,
                top: `${position.y}px`,
                transform: 'translateX(-50%)',
            }}
        >
            <div className="flex "
                onMouseUp={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="p-2 hover:bg-gray-100 dark:hover:bg-accent rounded-full transition-colors cursor-pointer">
                    <CopyButton height={16} width={16} content={selectedText} onCopy={onCopy} />
                </div>
                {pdfSelection && getPdfAnnotationTarget() && (
                    <button
                        type="button"
                        onClick={onAnnotate}
                        title={t('base:common.pdf_comment_add', 'Add comment')}
                        aria-label={t('base:common.pdf_comment_add', 'Add comment')}
                        className="p-2 hover:bg-gray-100 dark:hover:bg-accent rounded-full transition-colors cursor-pointer"
                    >
                        <MessageSquarePlus className="w-4 h-4 dark:text-foreground" />
                    </button>
                )}
                {pdfSelection && getPdfAnnotationTarget()?.quickAction && (
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setShowAiMenu((prev) => !prev)}
                            title={t('base:common.pdf_quick_ai', 'Ask AI about this')}
                            aria-label={t('base:common.pdf_quick_ai', 'Ask AI about this')}
                            className="p-2 hover:bg-gray-100 dark:hover:bg-accent rounded-full transition-colors cursor-pointer"
                        >
                            <Sparkles className="w-4 h-4 dark:text-foreground" />
                        </button>
                        {showAiMenu && (
                            <div className="absolute left-1/2 top-full z-10 mt-1 flex -translate-x-1/2 flex-col rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-secondary">
                                {(
                                    ['explain', 'translate', 'summarize'] as const
                                ).map((action) => {
                                    if (action === 'translate') {
                                        return (
                                            <div
                                                key={action}
                                                className="relative flex items-center"
                                                onMouseEnter={() => setShowLangMenu(true)}
                                                onMouseLeave={() => setShowLangMenu(false)}
                                            >
                                                <button
                                                    type="button"
                                                    className="whitespace-nowrap px-3 py-1.5 text-left text-xs text-gray-700 transition-colors hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent"
                                                    onClick={() => onQuickAction('translate')}
                                                >
                                                    {t('base:common.pdf_quick_translate', { language: defaultLanguageName })}
                                                </button>
                                                <button
                                                    type="button"
                                                    title={t('base:common.pdf_quick_translate_language', '选择翻译语言')}
                                                    aria-label={t('base:common.pdf_quick_translate_language', '选择翻译语言')}
                                                    className="mr-1.5 rounded p-0.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-accent dark:hover:text-foreground"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setShowLangMenu((prev) => !prev);
                                                    }}
                                                >
                                                    <ChevronRight className="h-3 w-3" />
                                                </button>
                                                {showLangMenu && (
                                                    <div className="absolute left-full top-0 z-20 flex max-h-72 w-44 flex-col overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-secondary">
                                                        {LANGUAGE_MAP.filter(
                                                            (lang) => lang.value && lang.value !== 'none',
                                                        ).map((lang) => (
                                                            <button
                                                                key={lang.value}
                                                                type="button"
                                                                className="flex items-center justify-between gap-2 whitespace-nowrap px-3 py-1.5 text-left text-xs text-gray-700 transition-colors hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent"
                                                                onClick={() => {
                                                                    // The chosen language becomes the default target; the main button and ✓ update accordingly.
                                                                    setDefaultTranslateTarget(lang.value);
                                                                    onQuickAction('translate', lang.value);
                                                                }}
                                                            >
                                                                <span className="truncate">
                                                                    {t(`language:${lang.value}`)}
                                                                </span>
                                                                {lang.value === defaultTranslateTarget && (
                                                                    <Check className="h-3 w-3 shrink-0 text-gray-400" />
                                                                )}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    }
                                    return (
                                        <button
                                            key={action}
                                            type="button"
                                            className="whitespace-nowrap px-3 py-1.5 text-left text-xs text-gray-700 transition-colors hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent"
                                            onClick={() => onQuickAction(action)}
                                        >
                                            {t(`base:common.pdf_quick_${action}`, '')}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
                {
                    docType !== 'chat' && (
                        <div className="p-2 hover:bg-gray-100 dark:hover:bg-accent rounded-full transition-colors cursor-pointer"
                            onClick={onInsert}
                        >
                            <FileOutput className="w-4 h-4 dark:text-foreground" />
                        </div>
                    )
                }
                <button
                    onClick={onQuote}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-accent rounded-full transition-colors cursor-pointer"
                >
                    <Quote className="w-4 h-4 dark:text-foreground" />
                </button>
            </div>
        </div>
    );
};

export default TextSelectionToolbar;