import React, { useEffect, useState } from 'react';
import { cn } from 'chat-list/lib/utils';

/** 与 Word 预览一致：210mm @ 96dpi，容器较窄时保持最小可读宽度 */
export const EDITOR_PAPER_A4_MIN_WIDTH = 600;
export const EDITOR_PAPER_A4_MAX_WIDTH = 800;

interface EditorPaperLayoutProps {
    children: React.ReactNode;
    /** 纸张内层额外 class（如 CodeMirror 容器） */
    innerClassName?: string;
    /** 铺满父级高度（纯文本 / 代码视图） */
    fillHeight?: boolean;
}

/**
 * 文档类预览的「灰底 + 居中 A4 白纸 + 阴影」布局，与 docx / pdf 预览视觉一致。
 */
export function EditorPaperLayout({ children, innerClassName, fillHeight }: EditorPaperLayoutProps) {
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const root = window.document.documentElement;
        const detect = () => setIsDark(root.classList.contains('dark'));
        detect();
        const observer = new MutationObserver(detect);
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

    return (
        <div
            className={cn(
                'flex-1 min-h-0 overflow-auto p-4',
                fillHeight && 'flex flex-col',
            )}
            style={{ backgroundColor: isDark ? '#1e1e1e' : '#f3f4f6' }}
        >
            <div
                style={{ minWidth: `${EDITOR_PAPER_A4_MIN_WIDTH}px` }}
                className={cn(
                    'mx-auto w-full max-w-[800px]',
                    fillHeight && 'flex flex-1 flex-col min-h-0',
                )}
            >
                <div
                    className={cn(
                        'shadow-lg p-8',
                        isDark
                            ? 'bg-stone-900 text-stone-200 shadow-black/30'
                            : 'bg-white text-gray-900',
                        fillHeight ? 'flex flex-1 flex-col min-h-0 min-h-[320px]' : '',
                        innerClassName,
                    )}
                    style={{ colorScheme: isDark ? 'dark' : 'light' }}
                >
                    {children}
                </div>
            </div>
        </div>
    );
}

export default EditorPaperLayout;