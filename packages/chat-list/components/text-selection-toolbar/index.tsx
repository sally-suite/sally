import React, { useState, useEffect, useRef } from 'react';
import { FileOutput, Quote } from 'lucide-react';
import CopyButton from 'chat-list/components/copy-button';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { chatActions } from 'chat-list/store/chat-adapter';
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
    const [showToolbar, setShowToolbar] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [selectedText, setSelectedText] = useState('');
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const docType = chatActions.docType;
    const toolbarRef = useRef(null);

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
                    return;
                }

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