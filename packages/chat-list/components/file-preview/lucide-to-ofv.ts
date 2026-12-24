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
  BarChart3: [
    ['path', { d: 'M3 3v18h18' }],
    ['path', { d: 'M18 17V9' }],
    ['path', { d: 'M13 17V5' }],
    ['path', { d: 'M8 17v-3' }],
  ],
  ChevronDown: [
    ['path', { d: 'm6 9 6 6 6-6' }],
  ],
};

const escapeAttr = (value: string | number): string =>
  String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function lucideToOfvIcon(name: keyof typeof ICON_NODES): SVGSVGElement {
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

let actionCache: { share: SVGSVGElement; edit: SVGSVGElement; close: SVGSVGElement; openwith: SVGSVGElement; 'openwith-arrow': SVGSVGElement; analyze: SVGSVGElement } | undefined;

export function getOfvLucideActionIcon(
  id: 'share' | 'edit' | 'close' | 'openwith' | 'openwith-arrow' | 'analyze',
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
      'openwith-arrow': lucideToOfvIcon('ChevronDown'),
      analyze: lucideToOfvIcon('BarChart3'),
    };
  }
  return cloneIcon(actionCache[id]);
}
