import type { PreviewToolbarBuiltInAction } from '@open-file-viewer/core';

const ICON_SIZE = 16;
const STROKE = 1.5;

/**
 * Lucide icon node data (copied from lucide-react 0.294 icon definitions).
 * Deliberately avoids rendering via react-dom/server: the desk build
 * externalizes `react` to the global UMD (18.2) while a bundled
 * react-dom/server (18.3 dev build) mismatches it and crashes at runtime
 * ("Cannot read properties of undefined (reading 'getCurrentStack')").
 */
type IconNode = Array<[tag: string, attrs: Record<string, string | number>]>;

const ICON_NODES: Record<string, IconNode> = {
  ChevronLeft: [['path', { d: 'm15 18-6-6 6-6' }]],
  ChevronRight: [['path', { d: 'm9 18 6-6-6-6' }]],
  ZoomOut: [
    ['circle', { cx: '11', cy: '11', r: '8' }],
    ['line', { x1: '21', x2: '16.65', y1: '21', y2: '16.65' }],
    ['line', { x1: '8', x2: '14', y1: '11', y2: '11' }],
  ],
  ZoomIn: [
    ['circle', { cx: '11', cy: '11', r: '8' }],
    ['line', { x1: '21', x2: '16.65', y1: '21', y2: '16.65' }],
    ['line', { x1: '11', x2: '11', y1: '8', y2: '14' }],
    ['line', { x1: '8', x2: '14', y1: '11', y2: '11' }],
  ],
  RotateCcw: [
    ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
    ['path', { d: 'M3 3v5h5' }],
  ],
  RotateCw: [
    ['path', { d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }],
    ['path', { d: 'M21 3v5h-5' }],
  ],
  Download: [
    ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
    ['polyline', { points: '7 10 12 15 17 10' }],
    ['line', { x1: '12', x2: '12', y1: '15', y2: '3' }],
  ],
  Maximize2: [
    ['polyline', { points: '15 3 21 3 21 9' }],
    ['polyline', { points: '9 21 3 21 3 15' }],
    ['line', { x1: '21', x2: '14', y1: '3', y2: '10' }],
    ['line', { x1: '3', x2: '10', y1: '21', y2: '14' }],
  ],
  Minimize2: [
    ['polyline', { points: '4 14 10 14 10 20' }],
    ['polyline', { points: '20 10 14 10 14 4' }],
    ['line', { x1: '14', x2: '21', y1: '10', y2: '3' }],
    ['line', { x1: '3', x2: '10', y1: '21', y2: '14' }],
  ],
  Printer: [
    ['polyline', { points: '6 9 6 2 18 2 18 9' }],
    ['path', { d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2' }],
    ['rect', { width: '12', height: '8', x: '6', y: '14' }],
  ],
  Search: [
    ['circle', { cx: '11', cy: '11', r: '8' }],
    ['path', { d: 'm21 21-4.3-4.3' }],
  ],
  Share2: [
    ['circle', { cx: '18', cy: '5', r: '3' }],
    ['circle', { cx: '6', cy: '12', r: '3' }],
    ['circle', { cx: '18', cy: '19', r: '3' }],
    ['line', { x1: '8.59', x2: '15.42', y1: '13.51', y2: '17.49' }],
    ['line', { x1: '15.41', x2: '8.59', y1: '6.51', y2: '10.49' }],
  ],
  Pencil: [
    ['path', { d: 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z' }],
    ['path', { d: 'm15 5 4 4' }],
  ],
  X: [
    ['path', { d: 'M18 6 6 18' }],
    ['path', { d: 'm6 6 12 12' }],
  ],
  ExternalLink: [
    ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }],
    ['polyline', { points: '15 3 21 3 21 9' }],
    ['line', { x1: '10', x2: '21', y1: '14', y2: '3' }],
  ],
};

const escapeAttr = (value: string | number): string =>
  String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Lucide-style 16px SVG sized for the open-file-viewer toolbar. */
export function lucideToOfvIcon(name: keyof typeof ICON_NODES): SVGSVGElement {
  const node = ICON_NODES[name];
  if (!node) {
    throw new Error(`lucideToOfvIcon: unknown icon "${name}"`);
  }
  const children = node
    .map(([tag, attrs]) => {
      const attrStr = Object.entries(attrs)
        .map(([key, value]) => ` ${key}="${escapeAttr(value)}"`)
        .join('');
      return `<${tag}${attrStr}></${tag}>`;
    })
    .join('');
  const markup =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" ` +
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    `stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`;

  const template = document.createElement('template');
  template.innerHTML = markup;
  const el = template.content.firstElementChild;
  if (!(el instanceof SVGSVGElement)) {
    throw new Error('lucideToOfvIcon: expected SVG root');
  }
  return el;
}

function cloneIcon(icon: SVGSVGElement): SVGSVGElement {
  return icon.cloneNode(true) as SVGSVGElement;
}

let builtInCache: Partial<Record<PreviewToolbarBuiltInAction, SVGSVGElement>> | undefined;
let actionCache: { share: SVGSVGElement; edit: SVGSVGElement; close: SVGSVGElement; openwith: SVGSVGElement } | undefined;

export function getOfvLucideToolbarIcons(): Partial<
  Record<PreviewToolbarBuiltInAction, SVGSVGElement>
> {
  if (typeof document === 'undefined') {
    return {};
  }
  if (!builtInCache) {
    builtInCache = {
      previous: lucideToOfvIcon('ChevronLeft'),
      next: lucideToOfvIcon('ChevronRight'),
      'zoom-out': lucideToOfvIcon('ZoomOut'),
      'zoom-in': lucideToOfvIcon('ZoomIn'),
      'rotate-left': lucideToOfvIcon('RotateCcw'),
      'rotate-right': lucideToOfvIcon('RotateCw'),
      download: lucideToOfvIcon('Download'),
      fullscreen: lucideToOfvIcon('Maximize2'),
      'exit-fullscreen': lucideToOfvIcon('Minimize2'),
      print: lucideToOfvIcon('Printer'),
      search: lucideToOfvIcon('Search'),
    };
  }
  return builtInCache;
}

export function getOfvLucideActionIcon(
  id: 'share' | 'edit' | 'close' | 'openwith',
): SVGSVGElement {
  if (typeof document === 'undefined') {
    throw new Error('getOfvLucideActionIcon requires document');
  }
  if (!actionCache) {
    actionCache = {
      share: lucideToOfvIcon('Share2'),
      edit: lucideToOfvIcon('Pencil'),
      close: lucideToOfvIcon('X'),
      openwith: lucideToOfvIcon('ExternalLink'),
    };
  }
  return cloneIcon(actionCache[id]);
}
