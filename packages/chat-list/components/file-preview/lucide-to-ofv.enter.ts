import type { PreviewToolbarBuiltInAction } from '@open-file-viewer/core';
import type { LucideIcon } from 'lucide-react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Pencil,
  Printer,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ICON_SIZE = 16;
const STROKE = 1.5;

/** Lucide SVG sized for open-file-viewer toolbar (matches built-in 16px stroke icons). */
export function lucideToOfvIcon(Icon: LucideIcon): SVGSVGElement {
  const markup = renderToStaticMarkup(
    createElement(Icon, {
      size: ICON_SIZE,
      strokeWidth: STROKE,
      absoluteStrokeWidth: true,
    }),
  );
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  const node = template.content.firstElementChild;
  if (!(node instanceof SVGSVGElement)) {
    throw new Error('lucideToOfvIcon: expected SVG root');
  }
  return node;
}

function cloneIcon(icon: SVGSVGElement): SVGSVGElement {
  return icon.cloneNode(true) as SVGSVGElement;
}

let builtInCache: Partial<Record<PreviewToolbarBuiltInAction, SVGSVGElement>> | undefined;
let actionCache: { share: SVGSVGElement; edit: SVGSVGElement; close: SVGSVGElement } | undefined;

export function getOfvLucideToolbarIcons(): Partial<
  Record<PreviewToolbarBuiltInAction, SVGSVGElement>
> {
  if (typeof document === 'undefined') {
    return {};
  }
  if (!builtInCache) {
    builtInCache = {
      previous: lucideToOfvIcon(ChevronLeft),
      next: lucideToOfvIcon(ChevronRight),
      'zoom-out': lucideToOfvIcon(ZoomOut),
      'zoom-in': lucideToOfvIcon(ZoomIn),
      'rotate-left': lucideToOfvIcon(RotateCcw),
      'rotate-right': lucideToOfvIcon(RotateCw),
      download: lucideToOfvIcon(Download),
      fullscreen: lucideToOfvIcon(Maximize2),
      'exit-fullscreen': lucideToOfvIcon(Minimize2),
      print: lucideToOfvIcon(Printer),
      search: lucideToOfvIcon(Search),
    };
  }
  return builtInCache;
}

export function getOfvLucideActionIcon(
  id: 'share' | 'edit' | 'close',
): SVGSVGElement {
  if (typeof document === 'undefined') {
    throw new Error('getOfvLucideActionIcon requires document');
  }
  if (!actionCache) {
    actionCache = {
      share: lucideToOfvIcon(Share2),
      edit: lucideToOfvIcon(Pencil),
      close: lucideToOfvIcon(X),
    };
  }
  return cloneIcon(actionCache[id]);
}
