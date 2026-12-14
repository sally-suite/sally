import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import {
  chatHomePathForProject,
  joinProjectSourcePath,
} from 'chat-list/utils/chat-project-path';
import { hasDeskBrowserIpc } from 'chat-list/utils/desk-embedded-browser';
import { buildBrowserEmbedPreviewHandle } from './browser-preview-handles';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';

/**
 * When the Agent calls browser_* tools from chat, jump to the Browser source route
 * so the WebContentsView panel can report layout bounds.
 */
export function BrowserNavigateHost() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentProject } = useChatState();
  const { plugins } = useProjectSourcePlugins();
  const preview = useWorkspacePreview();

  useEffect(() => {
    if (!hasDeskBrowserIpc()) return undefined;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ url?: string }>).detail;
      if (!currentProject) return;
      const browserInstance = plugins.find((p) => p.typeId === 'browser' && p.enabled);
      if (!browserInstance) return;
      const projectHome = chatHomePathForProject(currentProject);
      const target = joinProjectSourcePath(projectHome, browserInstance.id);
      if (!location.pathname.includes(`/source/${encodeURIComponent(browserInstance.id)}`)) {
        navigate(target);
      }
      preview.openWorkspacePreview(buildBrowserEmbedPreviewHandle(browserInstance.id));
      if (detail?.url) {
        window.dispatchEvent(
          new CustomEvent('sally:browser-history-changed', { detail: { url: detail.url } }),
        );
      }
    };
    window.addEventListener('sally:browser-agent-navigate', handler);
    return () => window.removeEventListener('sally:browser-agent-navigate', handler);
  }, [currentProject, plugins, navigate, location.pathname, preview.openWorkspacePreview]);

  return null;
}

/** Side-effect module for non-React entrypoints */
export function dispatchBrowserAgentNavigate(url?: string) {
  window.dispatchEvent(
    new CustomEvent('sally:browser-agent-navigate', { detail: { url } }),
  );
}