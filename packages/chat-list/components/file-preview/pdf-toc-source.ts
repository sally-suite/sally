import type { PdfTocItem } from './pdf-toc-panel';

let pdfjsPromise: Promise<any> | null = null;

async function loadPdfjs(): Promise<any> {
    if (!pdfjsPromise) {
        pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => {
            if (!pdfjs.GlobalWorkerOptions.workerSrc) {
                pdfjs.GlobalWorkerOptions.workerSrc = new URL(
                    'pdfjs-dist/legacy/build/pdf.worker.mjs',
                    import.meta.url,
                ).toString();
            }
            return pdfjs;
        });
    }
    return pdfjsPromise;
}

export interface PdfTocSource {
    /** PDF bookmark outline (cached; null when the document has none). */
    getOutline: () => Promise<PdfTocItem[] | null>;
    /** Page thumbnail dataURL (112px-wide JPEG; per-page cache, null on failure). */
    renderPageThumbnail: (page: number) => Promise<string | null>;
    destroy: () => void;
}

/**
 * Data source for the TOC panel: lazily loads pdfjs to open the PDF and
 * exposes outline parsing plus offscreen thumbnail rendering (shared by the
 * TOC panel and comment nav).
 */
export function createPdfTocSource(source: string | File): PdfTocSource {
    let doc: any = null;
    let docPromise: Promise<any> | null = null;
    let destroyed = false;
    let outlinePromise: Promise<PdfTocItem[] | null> | null = null;
    const thumbCache = new Map<number, Promise<string | null>>();

    const getDoc = (): Promise<any> => {
        if (doc) return Promise.resolve(doc);
        docPromise ??= (async () => {
            const pdfjs = await loadPdfjs();
            return typeof source === 'string'
                ? pdfjs.getDocument(source).promise
                : pdfjs.getDocument({ data: await source.arrayBuffer() }).promise;
        })();
        return docPromise.then((loaded) => {
            doc = loaded;
            return loaded;
        });
    };

    const resolvePage = async (target: any, dest: unknown): Promise<number | null> => {
        try {
            let resolved = dest;
            if (typeof resolved === 'string') resolved = await target.getDestination(resolved);
            if (Array.isArray(resolved) && resolved[0]) {
                return (await target.getPageIndex(resolved[0])) + 1;
            }
        } catch (_) { /* ignore */ }
        return null;
    };

    return {
        getOutline: () => {
            outlinePromise ??= (async () => {
                try {
                    const loaded = await getDoc();
                    const mapItems = async (items: any[]): Promise<PdfTocItem[]> =>
                        Promise.all(items.map(async (item) => ({
                            title: String(item.title ?? ''),
                            page: await resolvePage(loaded, item.dest),
                            items: Array.isArray(item.items) && item.items.length
                                ? await mapItems(item.items)
                                : undefined,
                        })));
                    const outline = await loaded.getOutline();
                    if (!outline?.length) return null;
                    return mapItems(outline);
                } catch (error) {
                    console.warn('[pdf-toc] outline load failed', error);
                    return null;
                }
            })();
            return outlinePromise;
        },

        renderPageThumbnail: (page: number) => {
            let task = thumbCache.get(page);
            if (!task) {
                task = (async () => {
                    try {
                        const loaded = await getDoc();
                        const pdfPage = await loaded.getPage(page);
                        const base = pdfPage.getViewport({ scale: 1 });
                        const targetWidth = 112;
                        const viewport = pdfPage.getViewport({ scale: targetWidth / base.width });
                        const canvas = document.createElement('canvas');
                        canvas.width = Math.ceil(viewport.width);
                        canvas.height = Math.ceil(viewport.height);
                        await pdfPage.render({
                            canvasContext: canvas.getContext('2d'),
                            viewport,
                        }).promise;
                        return canvas.toDataURL('image/jpeg', 0.7);
                    } catch (error) {
                        console.warn('[pdf-toc] thumbnail render failed', page, error);
                        return null;
                    }
                })();
                thumbCache.set(page, task);
            }
            return task;
        },

        destroy: () => {
            if (destroyed) return;
            destroyed = true;
            void docPromise?.then((loaded) => loaded.destroy?.()).catch(() => { /* ignore */ });
            doc = null;
            docPromise = null;
        },
    };
}
