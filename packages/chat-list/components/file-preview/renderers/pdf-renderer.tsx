import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { PreviewFile } from '../types';
import { ChevronDown, ChevronUp, ZoomIn, ZoomOut, Camera } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfCommentsLayer from '../pdf-comments-layer';
import { createPdfTocSource, type PdfTocSource } from '../pdf-toc-source';
import PdfRegionCapture from 'chat-list/components/screen-shot/region-capture';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/legacy/build/pdf.worker.mjs',
    import.meta.url,
).toString();

// eslint-disable-next-line @typescript-eslint/no-var-requires
require('pdfjs-dist/web/pdf_viewer.css');

interface PdfRendererProps {
    file: PreviewFile;
}

interface PageRefs {
    canvas: HTMLCanvasElement;
    textLayer: HTMLDivElement;
}

const PdfRenderer: React.FC<PdfRendererProps> = ({ file }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    // The PDF annotation layer uses the whole render root as its coordinate container (pages carry data-page-number).
    const rootRef = useRef<HTMLDivElement>(null);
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
    const [showScreenshot, setShowScreenshot] = useState(false);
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

    // TOC panel data source: lazily load a shared pdfjs document providing the chapter outline
    // plus offscreen page thumbnails (the built-in render pipeline lazy-renders page canvases
    // too, so DOM capture can only cover visible pages).
    const tocSourceRef = useRef<PdfTocSource | null>(null);
    const getTocSource = useCallback((): PdfTocSource | null => {
        if (!file.blobUrl) return null;
        tocSourceRef.current ??= createPdfTocSource(file.blobUrl);
        return tocSourceRef.current;
    }, [file.blobUrl]);
    const getPdfOutline = useCallback(
        () => getTocSource()?.getOutline() ?? Promise.resolve(null),
        [getTocSource],
    );
    const renderPageThumbnail = useCallback(
        (page: number) => getTocSource()?.renderPageThumbnail(page) ?? Promise.resolve(null),
        [getTocSource],
    );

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

        textLayerTasksRef.current.forEach((t) => {
            try { t?.cancel?.(); } catch (_) { /* ignore */ }
        });
        textLayerTasksRef.current = [];

        const tasks = pagesToRender.map(async (pageNum) => {
            const refs = pageRefsMap.current.get(pageNum)!;
            try {
                const page = await pdfDoc.getPage(pageNum);
                const viewport = page.getViewport({ scale });

                const canvasWidth = viewport.width * dpr;
                const canvasHeight = viewport.height * dpr;

                refs.canvas.width = canvasWidth;
                refs.canvas.height = canvasHeight;
                refs.canvas.style.width = `${viewport.width}px`;
                refs.canvas.style.height = `${viewport.height}px`;

                const ctx = refs.canvas.getContext('2d')!;
                ctx.scale(dpr, dpr);
                await page.render({ canvasContext: ctx, viewport }).promise;
                ctx.setTransform(1, 0, 0, 1, 0, 0);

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

    useEffect(() => {
        if (pdfDoc && numPages > 0) {
            const timer = setTimeout(() => renderAllPages(), 50);
            return () => clearTimeout(timer);
        }
    }, [pdfDoc, numPages, scale, renderAllPages]);

    const zoomIn = () => setScale((s) => Math.min(4, s + 0.25));
    const zoomOut = () => setScale((s) => Math.max(0.5, s - 0.25));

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
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-muted-foreground text-sm">
                暂无内容
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-muted-foreground text-sm">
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
        <div ref={rootRef} className="h-full flex flex-col" data-pdf-annotation-host="">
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
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed"
                    title="上一页"
                >
                    <ChevronUp className="w-4 h-4" />
                </button>

                <span className="text-xs select-none">{currentPage} / {numPages}</span>

                <button
                    onClick={scrollToNextPage}
                    disabled={currentPage >= numPages}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed"
                    title="下一页"
                >
                    <ChevronDown className="w-4 h-4" />
                </button>

                <div className="w-px h-4 bg-gray-300 dark:bg-muted" />

                <button
                    onClick={zoomOut}
                    disabled={scale <= 0.5}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed"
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
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed"
                    title="放大"
                >
                    <ZoomIn className="w-4 h-4" />
                </button>

                <div className="w-px h-4 bg-gray-300 dark:bg-muted" />

                <button
                    onClick={() => setShowScreenshot(true)}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent"
                    title="框选截图"
                >
                    <Camera className="w-4 h-4" />
                </button>
            </div>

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
                            data-page-number={pageNum}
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
            {file.path && (
                <PdfCommentsLayer
                    filePath={file.path}
                    containerRef={rootRef}
                    getPdfOutline={getPdfOutline}
                    renderPageThumbnail={renderPageThumbnail}
                />
            )}
            {showScreenshot && (
                <PdfRegionCapture onClose={() => setShowScreenshot(false)} />
            )}
        </div>
    );
};

export default PdfRenderer;
