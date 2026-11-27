export interface PreviewImageRect {
    left: number;
    top: number;
    width: number;
    height: number;
    naturalWidth: number;
    naturalHeight: number;
}

/** Fixed `position` anchor for a toolbar sitting just below the rendered image. */
export interface PreviewToolbarAnchor {
    left: number;
    width: number;
    top: number;
}

export function computeToolbarBelowImage(
    img: PreviewImageRect,
    host: Pick<DOMRect, 'left' | 'top' | 'width' | 'height' | 'bottom'>,
    toolbarHeight: number,
    gapPx = 8,
    sideInsetPx = 12,
    hostBottomPadPx = 8,
): PreviewToolbarAnchor {
    const left = img.left + sideInsetPx;
    const width = Math.max(0, img.width - sideInsetPx * 2);
    const belowImage = img.top + img.height + gapPx;
    const hostFloor = host.bottom - toolbarHeight - hostBottomPadPx;
    let top = Math.min(belowImage, hostFloor);
    const minTop = img.top + img.height + 2;
    if (top < minTop) top = Math.min(minTop, hostFloor);
    return { left, width, top };
}

const LIGHTBOX_ANCESTOR = '.image-lightbox, .tiff-lightbox';

function isPreviewStageImage(img: HTMLImageElement): boolean {
    return !img.closest(LIGHTBOX_ANCESTOR);
}

/** Prefer the main stage image over lightbox / incidental icons. */
function pickBestPreviewImage(imgs: HTMLImageElement[]): HTMLImageElement | null {
    const stage = imgs.filter(isPreviewStageImage);
    const list = stage.length ? stage : imgs;
    let best: HTMLImageElement | null = null;
    let bestArea = 0;
    for (const img of list) {
        const r = img.getBoundingClientRect();
        const area = r.width * r.height;
        if (area > bestArea) {
            bestArea = area;
            best = img;
        }
    }
    if (best && bestArea >= 1) return best;
    return list.find((img) => img.complete && img.naturalWidth > 0) ?? list[0] ?? null;
}

function queryPreviewImages(root: ParentNode): HTMLImageElement[] {
    const selectors = [
        '.image-stage .image-frame > img',
        '.tiff-stage .tiff-frame > img',
        '.filumo-image-surface img',
        '.filumo-image-scope img',
        '.image-viewer img',
        '.tiff-viewer img',
        '.sally-file-viewer-body img',
    ];
    const seen = new Set<HTMLImageElement>();
    const ordered: HTMLImageElement[] = [];
    for (const selector of selectors) {
        root.querySelectorAll(selector).forEach((el) => {
            if (el instanceof HTMLImageElement && isPreviewStageImage(el) && !seen.has(el)) {
                seen.add(el);
                ordered.push(el);
            }
        });
        if (ordered.length) return ordered;
    }
    return ordered;
}

function findPreviewImageInShadowTrees(host: HTMLElement): HTMLImageElement[] {
    const found: HTMLImageElement[] = [];
    const visit = (node: ParentNode) => {
        queryPreviewImages(node).forEach((img) => {
            if (!found.includes(img)) found.push(img);
        });
        node.querySelectorAll('*').forEach((el) => {
            if (el.shadowRoot) visit(el.shadowRoot);
        });
    };
    visit(host);
    if (host.shadowRoot) visit(host.shadowRoot);
    return found;
}

export function findPreviewImage(host: HTMLElement | null): HTMLImageElement | null {
    if (!host) return null;
    const direct = queryPreviewImages(host);
    if (direct.length) return pickBestPreviewImage(direct);
    const fromShadow = findPreviewImageInShadowTrees(host);
    if (fromShadow.length) return pickBestPreviewImage(fromShadow);
    const fallback = host.querySelector('img');
    return fallback instanceof HTMLImageElement && isPreviewStageImage(fallback) ? fallback : null;
}

/** Visual box after Filumo pan/zoom (`transform: scale(...)`). */
export function measurePreviewImageRect(img: HTMLImageElement): PreviewImageRect | null {
    const r = img.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        naturalWidth: img.naturalWidth || r.width,
        naturalHeight: img.naturalHeight || r.height,
    };
}

function rectKey(rect: PreviewImageRect | null): string {
    if (!rect) return '';
    return [rect.left, rect.top, rect.width, rect.height].map((n) => n.toFixed(2)).join('|');
}

/**
 * Keeps overlay aligned while Filumo zoom/pan updates img `transform` (no ResizeObserver).
 */
export function subscribePreviewImageLayout(
    resolveHost: () => HTMLElement | null,
    onRect: (rect: PreviewImageRect | null) => void,
): () => void {
    let raf = 0;
    let lastKey = '';
    let mutation: MutationObserver | null = null;
    let hostMutation: MutationObserver | null = null;
    let ro: ResizeObserver | null = null;
    let currentImg: HTMLImageElement | null = null;
    let loadCleanup: (() => void) | null = null;

    const push = () => {
        const host = resolveHost();
        const img = findPreviewImage(host);
        if (img !== currentImg) {
            loadCleanup?.();
            loadCleanup = null;
            mutation?.disconnect();
            currentImg = img;
            if (img && typeof MutationObserver !== 'undefined') {
                mutation = new MutationObserver(() => measure());
                mutation.observe(img, { attributes: true, attributeFilter: ['style', 'class'] });
            }
            if (img && !img.complete) {
                const onLoad = () => measure();
                img.addEventListener('load', onLoad);
                loadCleanup = () => img.removeEventListener('load', onLoad);
            }
        }
        const rect = img ? measurePreviewImageRect(img) : null;
        const key = rectKey(rect);
        if (key !== lastKey) {
            lastKey = key;
            onRect(rect);
        }
    };

    const measure = () => push();

    const tick = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            push();
        }
        raf = requestAnimationFrame(tick);
    };

    const host = resolveHost();
    measure();
    raf = requestAnimationFrame(tick);

    if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => measure());
        if (host) ro.observe(host);
        const surface =
            host?.querySelector('.filumo-image-surface')
            ?? host?.querySelector('.image-viewer')
            ?? host?.querySelector('.tiff-viewer');
        if (surface) ro.observe(surface);
        const img = findPreviewImage(host);
        if (img) ro.observe(img);
    }

    if (host && typeof MutationObserver !== 'undefined') {
        hostMutation = new MutationObserver(() => measure());
        hostMutation.observe(host, { childList: true, subtree: true });
    }

    const onZoomUi = (ev: Event) => {
        const el = ev.target as HTMLElement | null;
        if (
            el?.closest(
                '.filumo-zoom-field, .filumo-zoom-control, .filumo-capability-group, .sally-file-viewer-body, .image-viewer, .image-toolbar, .tiff-viewer, .tiff-toolbar',
            )
        ) {
            measure();
            requestAnimationFrame(measure);
        }
    };

    host?.addEventListener('click', onZoomUi, true);
    host?.addEventListener('input', onZoomUi, true);
    host?.addEventListener('change', onZoomUi, true);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
        cancelAnimationFrame(raf);
        ro?.disconnect();
        mutation?.disconnect();
        hostMutation?.disconnect();
        loadCleanup?.();
        host?.removeEventListener('click', onZoomUi, true);
        host?.removeEventListener('input', onZoomUi, true);
        host?.removeEventListener('change', onZoomUi, true);
        window.removeEventListener('resize', measure);
        window.removeEventListener('scroll', measure, true);
    };
}