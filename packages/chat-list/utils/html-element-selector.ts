const MAX_TEXT = 200;
const MAX_HTML = 500;

export function truncateText(value: string, max = MAX_TEXT): string {
  const t = value.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export function truncateHtml(value: string, max = MAX_HTML): string {
  const t = value.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

/** Simple stable-ish CSS path within the document. */
export function getCssSelector(el: Element, root: Document): string {
  if (el === root.body || el === root.documentElement) {
    return 'body';
  }
  if (el.id) {
    try {
      return `#${CSS.escape(el.id)}`;
    } catch {
      return `#${el.id}`;
    }
  }

  const segments: string[] = [];
  let current: Element | null = el;
  while (current && current !== root.documentElement) {
    let part = current.tagName.toLowerCase();
    if (current.id) {
      try {
        part = `#${CSS.escape(current.id)}`;
      } catch {
        part = `#${current.id}`;
      }
      segments.unshift(part);
      break;
    }
    const parent = current.parentElement;
    if (parent) {
      const sameTag = Array.from(parent.children).filter((c) => c.tagName === current!.tagName);
      if (sameTag.length > 1) {
        part += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
      }
    }
    segments.unshift(part);
    current = parent;
  }
  return segments.join(' > ');
}

export function pickInspectableElement(
  doc: Document,
  x: number,
  y: number,
): Element | null {
  const el = doc.elementFromPoint(x, y);
  if (!el) return null;
  if (el === doc.documentElement || el === doc.body) return null;
  return el;
}

export type ViewportRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

/** Scale between iframe layout pixels and its box on the parent page. */
export function iframeClientScale(iframe: HTMLIFrameElement): { scaleX: number; scaleY: number } {
  const frame = iframe.getBoundingClientRect();
  const scaleX = iframe.clientWidth > 0 ? frame.width / iframe.clientWidth : 1;
  const scaleY = iframe.clientHeight > 0 ? frame.height / iframe.clientHeight : 1;
  return { scaleX, scaleY };
}

/** Map a rect in the iframe layout viewport to `position: fixed` on the top document. */
export function iframeViewportRectToTopDocument(
  iframe: HTMLIFrameElement,
  rect: ViewportRect,
): ViewportRect {
  const frame = iframe.getBoundingClientRect();
  const { scaleX, scaleY } = iframeClientScale(iframe);
  return {
    top: frame.top + iframe.clientTop + rect.top * scaleY,
    left: frame.left + iframe.clientLeft + rect.left * scaleX,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  };
}

export function iframeViewportPointToTopDocument(
  iframe: HTMLIFrameElement,
  x: number,
  y: number,
): { x: number; y: number } {
  const mapped = iframeViewportRectToTopDocument(iframe, {
    left: x,
    top: y,
    width: 0,
    height: 0,
  });
  return { x: mapped.left, y: mapped.top };
}

/**
 * Map an element inside a same-origin iframe to coordinates for `position: fixed`
 * on the top-level document.
 */
export function elementRectInTopViewport(
  el: Element,
  iframe: HTMLIFrameElement,
): ViewportRect {
  const r = el.getBoundingClientRect();
  const inIframeDoc =
    el.ownerDocument != null &&
    el.ownerDocument !== document &&
    el.ownerDocument === iframe.contentDocument;

  if (!inIframeDoc) {
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  }

  return iframeViewportRectToTopDocument(iframe, {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
  });
}

export function elementPreview(el: Element): { tagName: string; textPreview: string; outerHtmlSnippet: string } {
  const tagName = el.tagName.toLowerCase();
  const textPreview = truncateText((el as HTMLElement).innerText || el.textContent || '');
  const outerHtmlSnippet = truncateHtml(el.outerHTML || '');
  return { tagName, textPreview, outerHtmlSnippet };
}
