import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import {
  chatHomePathForProject,
  isChatWorkspacePreviewRoute,
  parseSourceInstanceIdFromPathname,
} from 'chat-list/utils/chat-project-path';
import { hasDeskBrowserIpc } from 'chat-list/utils/desk-embedded-browser';
import { buildBrowserEmbedPreviewHandle } from './browser-preview-handles';
import { useWorkspacePreviewOptional } from 'chat-list/workspace-preview/context';
import {
  dispatchBrowserEmbedOpen,
  type BrowserEmbedLocationState,
} from './browser-embed-events';

/**
 * When the Agent calls browser_* tools from chat, open the embedded browser in the
 * workspace preview column (chat home) or library middle column — without the
 * Browser source sidebar. Manual navigation to `/source/:browserId` still shows the bar.
 */
export function BrowserNavigateHost() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentProject = useProjectStore((s) => s.currentProject);
  const { plugins } = useProjectSourcePlugins();
  const preview = useWorkspacePreviewOptional();

  useEffect(() => {
    if (!hasDeskBrowserIpc()) return undefined;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ url?: string }>).detail;
      if (!currentProject) return;
      const browserInstance = plugins.find((p) => p.typeId === 'browser' && p.enabled);
      if (!browserInstance) return;
      const projectHome = chatHomePathForProject(currentProject);
      const onBrowserSourceRoute =
        parseSourceInstanceIdFromPathname(location.pathname) === browserInstance.id;

      if (isChatWorkspacePreviewRoute(location.pathname)) {
        dispatchBrowserEmbedOpen(browserInstance.id, detail?.url);
      } else if (onBrowserSourceRoute) {
        navigate(projectHome, {
          state: {
            browserEmbedInstanceId: browserInstance.id,
            browserEmbedUrl: detail?.url,
          } satisfies BrowserEmbedLocationState,
        });
      } else {
        preview?.openWorkspacePreview(buildBrowserEmbedPreviewHandle(browserInstance.id));
      }
      if (detail?.url) {
        window.dispatchEvent(
          new CustomEvent('sally:browser-history-changed', { detail: { url: detail.url } }),
        );
      }
    };
    const closeHandler = () => {
      preview?.closePreview();
      window.dispatchEvent(new CustomEvent('sally:browser-embed-close'));
    };
    window.addEventListener('sally:browser-agent-navigate', handler);
    window.addEventListener('sally:browser-agent-close', closeHandler);
    return () => {
      window.removeEventListener('sally:browser-agent-navigate', handler);
      window.removeEventListener('sally:browser-agent-close', closeHandler);
    };
  }, [currentProject, plugins, navigate, location.pathname, preview]);

  return null;
}

/** Side-effect module for non-React entrypoints */
export function dispatchBrowserAgentNavigate(url?: string) {
  window.dispatchEvent(
    new CustomEvent('sally:browser-agent-navigate', { detail: { url } }),
  );
}

export function dispatchBrowserAgentClose() {
  window.dispatchEvent(new CustomEvent('sally:browser-agent-close'));
}