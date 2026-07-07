import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { PreviewFile } from '../types';
import { ChevronDown, ChevronUp, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

// webpack 5 处理 worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/legacy/build/pdf.worker.mjs',
    import.meta.url,
).toString();

// eslint-disable-next-line @typescript-eslint/no-var-requires
require('pdfjs-dist/web/pdf_viewer.css');

interface PdfRendererProps {
    file: PreviewFile;
}

/** 每页的 DOM 引用 */
interface PageRefs {
    canvas: HTMLCanvasElement;
    textLayer: HTMLDivElement;
}

/**
 * PDF 文件预览渲染器
 * 一次性渲染所有页面，纵向滚动查看
 * Canvas + 官方 renderTextLayer 文本层叠加，支持选中文本
 */
const PdfRenderer: React.FC<PdfRendererProps> = ({ file }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const pageRefsMap = useRef<Map<number, PageRefs>>(new Map());
    const textLayerTasksRef = useRef<any[]>([]);
    const [pdfDoc, setPdfDoc] = useState<any>(null);
    const [numPages, setNumPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const currentPageRef = useRef(currentPage);
    currentPageRef.current = currentPage;
    const [scale, setScale] = useState(1.25);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isDark, setIsDark] = useState(() => {
        if (typeof document !== 'undefined') {
            return document.documentElement.classList.contains('dark');
        }
        return true;
    });

    // 监听主题切换，实时响应 dark/light 变化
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

    // 加载 PDF 文档
    useEffect(() => {
        if (!file.blobUrl) {
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);

        const loadingTask = pdfjsLib.getDocument(file.blobUrl);
        loadingTask.promise
            .then((doc: any) => {
                setPdfDoc(doc);
                setNumPages(doc.numPages);
                setLoading(false);
            })
            .catch((err: any) => {
                console.error('PDF 加载失败:', err);
                setError('PDF Loading failed');
                setLoading(false);
            });

        return () => {
            loadingTask.destroy?.();
            textLayerTasksRef.current.forEach((t) => {
                try { t?.cancel?.(); } catch (_) { /* ignore */ }
            });
            textLayerTasksRef.current = [];
            pageRefsMap.current.clear();
        };
    }, [file.blobUrl]);

    // 注册单个页面的 canvas + textLayer ref
    const registerPageRef = useCallback(
        (pageNum: number) => ({
            canvasRef: (el: HTMLCanvasElement | null) => {
                if (el) {
                    const entry = pageRefsMap.current.get(pageNum) || {
                        canvas: el,
                        textLayer: null as any,
                    };
                    entry.canvas = el;
                    pageRefsMap.current.set(pageNum, entry);
                }
            },
            textLayerRef: (el: HTMLDivElement | null) => {
                if (el) {
                    const entry = pageRefsMap.current.get(pageNum) || {
                        canvas: null as any,
                        textLayer: el,
                    };
                    entry.textLayer = el;
                    pageRefsMap.current.set(pageNum, entry);
                }
            },
        }),
        [],
    );

    // 渲染所有页面
    const renderAllPages = useCallback(async () => {
        if (!pdfDoc || numPages === 0) return;

        const dpr = window.devicePixelRatio || 1;

        const pagesToRender: number[] = [];
        for (let i = 1; i <= numPages; i++) {
            const refs = pageRefsMap.current.get(i);
            if (refs?.canvas && refs?.textLayer) {
                pagesToRender.push(i);
            }
        }

        // 先取消旧任务
        textLayerTasksRef.current.forEach((t) => {
            try { t?.cancel?.(); } catch (_) { /* ignore */ }
        });
        textLayerTasksRef.current = [];

        const tasks = pagesToRender.map(async (pageNum) => {
            const refs = pageRefsMap.current.get(pageNum)!;
            try {
                const page = await pdfDoc.getPage(pageNum);
                const viewport = page.getViewport({ scale });

                // HiDPI canvas：实际像素 = viewport * DPR，CSS 尺寸仍为 viewport
                const canvasWidth = viewport.width * dpr;
                const canvasHeight = viewport.height * dpr;

                refs.canvas.width = canvasWidth;
                refs.canvas.height = canvasHeight;
                refs.canvas.style.width = `${viewport.width}px`;
                refs.canvas.style.height = `${viewport.height}px`;

                const ctx = refs.canvas.getContext('2d')!;
                ctx.scale(dpr, dpr);
                await page.render({ canvasContext: ctx, viewport }).promise;
                ctx.setTransform(1, 0, 0, 1, 0, 0); // 重置 transform，避免影响后续缩放重绘

                // 文本层
                // 注意：不要手动设置 textLayer 的 width/height inline style，
                // pdfjs 内部的 setLayerDimensions() 会用 calc(var(--scale-factor) * pageWidth) 覆盖它们。
                // textLayer 通过 --scale-factor CSS 变量 + inset: 0 获得正确尺寸。
                refs.textLayer.innerHTML = '';
                const textContent = await page.getTextContent();
                const task = pdfjsLib.renderTextLayer({
                    textContentSource: textContent,
                    container: refs.textLayer,
                    viewport,
                });
                await task.promise;
                textLayerTasksRef.current.push(task);
            } catch (err) {
                console.error(`渲染第 ${pageNum} 页失败:`, err);
            }
        });

        await Promise.all(tasks);
    }, [pdfDoc, numPages, scale]);

    // pdfDoc 加载完成 或 scale 变化后重新渲染全部页面
    useEffect(() => {
        if (pdfDoc && numPages > 0) {
            // 给一点时间让 DOM 挂载（React 渲染 page divs 到 DOM）
            const timer = setTimeout(() => renderAllPages(), 50);
            return () => clearTimeout(timer);
        }
    }, [pdfDoc, numPages, scale, renderAllPages]);

    // 缩放
    const zoomIn = () => setScale((s) => Math.min(4, s + 0.25));
    const zoomOut = () => setScale((s) => Math.max(0.5, s - 0.25));

    // 监听当前可见的页面
    useEffect(() => {
        if (numPages === 0 || !scrollRef.current) return;

        const observer = new IntersectionObserver(
            (entries) => {
                let maxRatio = 0;
                let mostVisiblePage = currentPageRef.current;
                entries.forEach((entry) => {
                    if (entry.isIntersecting && entry.intersectionRatio > maxRatio) {
                        maxRatio = entry.intersectionRatio;
                        const pageNum = Number(entry.target.id.replace('pdf-page-', ''));
                        if (!isNaN(pageNum)) {
                            mostVisiblePage = pageNum;
                        }
                    }
                });
                if (mostVisiblePage !== currentPageRef.current) {
                    setCurrentPage(mostVisiblePage);
                }
            },
            { root: scrollRef.current, threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
        );

        const pageEls = scrollRef.current.querySelectorAll('[id^="pdf-page-"]');
        pageEls.forEach((el) => observer.observe(el));

        return () => observer.disconnect();
    }, [numPages, scale]);

    // 快速翻页按钮
    const scrollToPage = (pageNum: number) => {
        const el = document.getElementById(`pdf-page-${pageNum}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const scrollToPrevPage = () => {
        scrollToPage(currentPage - 1);
    };

    const scrollToNextPage = () => {
        scrollToPage(currentPage + 1);
    };

    if (!file.blobUrl) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-slate-500 text-sm">
                暂无内容
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-slate-500 text-sm">
                加载中...
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center justify-center h-full text-red-400 text-sm">
                {error}
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            {/* 工具栏 */}
            <div
                className={`flex items-center justify-center gap-3 px-4 py-2 border-b shrink-0 ${
                    isDark
                        ? 'bg-[#252526] border-[#3c3c3c] text-slate-300'
                        : 'bg-gray-50 border-gray-200 text-gray-600'
                }`}
            >
                <button
                    onClick={scrollToPrevPage}
                    disabled={currentPage <= 1}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed"
                    title="上一页"
                >
                    <ChevronUp className="w-4 h-4" />
                </button>

                <span className="text-xs select-none">{currentPage} / {numPages}</span>

                <button
                    onClick={scrollToNextPage}
                    disabled={currentPage >= numPages}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed"
                    title="下一页"
                >
                    <ChevronDown className="w-4 h-4" />
                </button>

                <div className="w-px h-4 bg-gray-300 dark:bg-slate-600" />

                <button
                    onClick={zoomOut}
                    disabled={scale <= 0.5}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed"
                    title="缩小"
                >
                    <ZoomOut className="w-4 h-4" />
                </button>

                <span className="text-xs min-w-[40px] text-center select-none">
                    {Math.round(scale * 100)}%
                </span>

                <button
                    onClick={zoomIn}
                    disabled={scale >= 4}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed"
                    title="放大"
                >
                    <ZoomIn className="w-4 h-4" />
                </button>
            </div>

            {/* 滚动页面区域 */}
            <div
                ref={scrollRef}
                className={`flex-1 overflow-auto flex flex-col items-center py-4 gap-4 ${
                    isDark ? 'bg-[#1e1e1e]' : ''
                }`}
            >
                {Array.from({ length: numPages }, (_, i) => {
                    const pageNum = i + 1;
                    const refs = registerPageRef(pageNum);
                    return (
                        <div
                            key={pageNum}
                            id={`pdf-page-${pageNum}`}
                            className="relative shadow-lg"
                            style={{
                                backgroundColor: isDark ? '#2d2d2d' : '#fff',
                            }}
                        >
                            <div
                                className="relative"
                                style={{
                                    width: 'fit-content',
                                    height: 'fit-content',
                                    ...({ '--scale-factor': scale } as React.CSSProperties),
                                    ...(isDark
                                        ? { filter: 'invert(0.85) hue-rotate(180deg)' }
                                        : {}),
                                }}
                            >
                                <canvas
                                    ref={refs.canvasRef}
                                    className="block"
                                />
                                <div
                                    ref={refs.textLayerRef}
                                    className="textLayer"
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default PdfRenderer;