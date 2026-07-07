import React, { useEffect, useRef, useState } from 'react';
import type { PreviewFile } from '../types';
import { renderAsync } from 'docx-preview';

// A4 纸张宽度: 210mm @ 96dpi ≈ 794px，留出内边距后最小容器宽度
const A4_MIN_WIDTH = 600;

interface DocxRendererProps {
    file: PreviewFile;
}

const DocxRenderer: React.FC<DocxRendererProps> = ({ file }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [status, setStatus] = useState<'loading' | 'error' | 'done'>('loading');
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // 监听主题切换，实时响应 dark/light 变化（同 pdf-renderer）
    const [isDark, setIsDark] = useState(() => {
        if (typeof document !== 'undefined') {
            return document.documentElement.classList.contains('dark');
        }
        return true;
    });

    useEffect(() => {
        if (typeof document === 'undefined') return;

        const observer = new MutationObserver(() => {
            setIsDark(document.documentElement.classList.contains('dark'));
        });

        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class'],
        });

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!file.blobUrl) {
            setStatus('error');
            setErrorMsg('暂无内容');
            return;
        }

        setStatus('loading');
        setErrorMsg(null);

        // 等待 containerRef 挂载到 DOM 后再执行渲染
        const timer = requestAnimationFrame(async () => {
            if (!containerRef.current) {
                setStatus('error');
                setErrorMsg('容器未挂载');
                return;
            }
            try {
                const response = await fetch(file.blobUrl);
                if (!response.ok) {
                    throw new Error(`HTTP error: ${response.status}`);
                }
                const blob = await response.blob();
                containerRef.current.innerHTML = '';
                await renderAsync(blob, containerRef.current, undefined, {
                    className: 'docx-preview-container',
                    inWrapper: false,
                    ignoreWidth: true,
                    ignoreHeight: false,
                    experimental: true,
                    ignoreFonts: false, //disables fonts rendering
                    breakPages: true,
                    renderChanges: true,
                    renderHeaders: true, //enables headers rendering
                    renderFooters: true, //enables footers rendering
                    renderFootnotes: true, //enables footnotes rendering
                    renderEndnotes: true, //enables endnotes rendering
                    renderComments: true, //enables experimental comments rendering
                    renderAltChunks: true, //enables altChunks (html parts) rendering
                });
                setStatus('done');
            } catch (err) {
                console.error('[DocxRenderer] renderAsync failed:', err);
                setErrorMsg('Word 预览加载失败：' + String(err));
                setStatus('error');
            }
        });

        return () => cancelAnimationFrame(timer);
    }, [file.blobUrl]);

    return (
        <div
            className="relative h-full flex flex-col overflow-hidden"
            style={{ backgroundColor: isDark ? '#1e1e1e' : '' }}
        >
            {/* Loading overlay */}
            {status === 'loading' && (
                <div
                    className="absolute inset-0 flex items-center justify-center z-10 text-sm pointer-events-none"
                    style={{
                        backgroundColor: isDark ? 'rgba(30,30,30,0.8)' : 'rgba(255,255,255,0.8)',
                        color: isDark ? '#94a3b8' : '#9ca3af',
                    }}
                >
                    加载中...
                </div>
            )}
            {/* Error state */}
            {status === 'error' && (
                <div className="flex items-center justify-center h-full text-red-400 text-sm">
                    {errorMsg || 'Word 预览加载失败'}
                </div>
            )}
            {/* 滚动区域：始终挂载保证 ref 可用 */}
            <div
                className="flex-1 overflow-auto p-4"
                style={{
                    display: status === 'error' ? 'none' : '',
                    backgroundColor: isDark ? '#1e1e1e' : '#f3f4f6',
                }}
            >
                {/* A4 最小宽度容器，内容居中 */}
                <div style={{ minWidth: `${A4_MIN_WIDTH}px` }} className="mx-auto w-full max-w-[800px]">
                    <div
                        ref={containerRef}
                        className="shadow-lg p-8"
                        style={{
                            backgroundColor: isDark ? '#ffffff' : '#ffffff',
                            color: isDark ? '#d4d4d4' : '#111827',
                            // dark 模式下对 docx-preview 渲染的内容做 invert 处理，同 pdf-renderer
                            filter: isDark ? 'invert(0.85) hue-rotate(180deg)' : 'none',
                        }}
                    />
                </div>
            </div>
        </div>
    );
};

export default DocxRenderer;
