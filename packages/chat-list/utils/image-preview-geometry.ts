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

export function findPreviewImage(host: HTMLElement | null): HTMLImageElement | null {
    if (!host) return null;
    const scoped = host.querySelector('.filumo-image-surface img, .filumo-image-scope img');
    return (scoped ?? host.querySelector('img')) as HTMLImageElement | null;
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
    let ro: ResizeObserver | null = null;
    let currentImg: HTMLImageElement | null = null;

    const push = () => {
        const host = resolveHost();
        const img = findPreviewImage(host);
        if (img !== currentImg) {
            mutation?.disconnect();
            currentImg = img;
            if (img && typeof MutationObserver !== 'undefined') {
                mutation = new MutationObserver(() => measure());
                mutation.observe(img, { attributes: true, attributeFilter: ['style', 'class'] });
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
        const surface = host?.querySelector('.filumo-image-surface');
        if (surface) ro.observe(surface);
        const img = findPreviewImage(host);
        if (img) ro.observe(img);
    }

    const onZoomUi = (ev: Event) => {
        const el = ev.target as HTMLElement | null;
        if (el?.closest('.filumo-zoom-field, .filumo-zoom-control, .filumo-capability-group')) {
            measure();
            requestAnimationFrame(measure);
        }
    };

    host?.addEventListener('click', onZoomUi, true);
    host?.addEventListener('input', onZoomUi, true);
    host?.addEventListener('change', onZoomUi, true);

    const img = findPreviewImage(host);
    if (img && !img.complete) img.addEventListener('load', measure);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
        cancelAnimationFrame(raf);
        ro?.disconnect();
        mutation?.disconnect();
        host?.removeEventListener('click', onZoomUi, true);
        host?.removeEventListener('input', onZoomUi, true);
        host?.removeEventListener('change', onZoomUi, true);
        img?.removeEventListener('load', measure);
        window.removeEventListener('resize', measure);
        window.removeEventListener('scroll', measure, true);
    };
}