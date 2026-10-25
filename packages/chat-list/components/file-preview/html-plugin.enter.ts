import type { PreviewPlugin, PreviewSource } from '@open-file-viewer/core';
import { buildWorkspaceFileUrl } from 'chat-list/utils/workspace-file-url.enter';
import { getWorkspacePreviewContext } from './preview-workspace-context.enter';

const HTML_EXTENSIONS = ['html', 'htm'];

async function readSourceText(source: PreviewSource): Promise<string> {
  if (typeof source === 'string') {
    const response = await fetch(source);
    if (!response.ok) {
      throw new Error(`Failed to fetch html file: ${response.status}`);
    }
    return new TextDecoder().decode(await response.arrayBuffer());
  }
  if (source instanceof Blob) {
    return await source.text();
  }
  if (source instanceof ArrayBuffer) {
    return new TextDecoder().decode(source);
  }
  return String(source);
}

function renderHtmlSrcdoc(ctx: { viewport: HTMLElement }, html: string) {
  const container = document.createElement('div');
  container.style.height = '100%';
  container.style.overflow = 'hidden';

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('title', 'HTML preview');
  iframe.style.cssText =
    'border:0;width:100%;height:100%;background:#ffffff;display:block;';
  if ('srcdoc' in iframe) {
    iframe.srcdoc = html;
  } else {
    iframe.src = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  }

  container.append(iframe);
  ctx.viewport.append(container);

  return {
    destroy() {
      container.remove();
    },
  };
}

/**
 * Enterprise HTML preview: `/workspace/:projectId/...` when project context exists;
 * otherwise srcdoc fallback (no import from ./html-plugin — enter resolver would self-resolve).
 */
export function htmlPluginEnter(): PreviewPlugin {
  return {
    name: 'html',
    match(file) {
      const ext = (file?.extension || '').toLowerCase();
      if (HTML_EXTENSIONS.includes(ext)) {
        return true;
      }
      return file?.mimeType === 'text/html';
    },
    async render(ctx) {
      const ws = getWorkspacePreviewContext();

      if (ws && Number.isFinite(ws.projectId) && ws.filePath) {
        const container = document.createElement('div');
        container.style.height = '100%';
        container.style.overflow = 'hidden';

        const iframe = document.createElement('iframe');
        iframe.setAttribute(
          'sandbox',
          'allow-scripts allow-same-origin allow-forms allow-popups',
        );
        iframe.setAttribute('title', 'HTML preview');
        iframe.style.cssText =
          'border:0;width:100%;height:100%;background:#ffffff;display:block;';
        iframe.src = buildWorkspaceFileUrl(ws.projectId, ws.filePath);

        container.append(iframe);
        ctx.viewport.append(container);

        return {
          destroy() {
            container.remove();
          },
        };
      }

      const html = await readSourceText(ctx.file.source);
      return renderHtmlSrcdoc(ctx, html);
    },
  };
}

export default htmlPluginEnter;
