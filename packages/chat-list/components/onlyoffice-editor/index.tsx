import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import api from '@api/index';
import { cn } from 'chat-list/lib/utils';
import { getToken } from 'chat-list/local/local';
import {
  setOnlyOfficeEnterpriseConnector,
  type OnlyOfficeAutomationConnector,
} from 'chat-list/utils/onlyoffice-enterprise-connector';
import {
  createPluginBridgeConnector,
  waitForOnlyOfficePluginBridge,
  sendOnlyOfficePluginDocContext,
} from 'chat-list/utils/onlyoffice-plugin-bridge';

declare global {
  interface Window {
    DocsAPI?: {
      DocEditor: (
        placeholderId: string,
        config: Record<string, unknown>
      ) => {
        destroyEditor?: () => void;
        createConnector?: () => OnlyOfficeAutomationConnector;
      };
    };
  }
}

const OO_ERROR_HINTS: Record<number, string> = {
  [-4]: 'Document Server 无法下载文档（请检查 ONLYOFFICE_INTERNAL_URL，Docker 内应使用 host.docker.internal:3000）',
  [-3]: '文档转换失败',
  [-2]: '转换超时',
  [-6]: '无法连接 Document Server',
};

let cachedDocumentServerUrl: string | null = null;

async function resolveDocumentServerUrl(): Promise<string> {
  if (cachedDocumentServerUrl) return cachedDocumentServerUrl;
  try {
    const cfg = await api.getServerConfig();
    const url = (cfg as { onlyOfficeUrl?: string })?.onlyOfficeUrl;
    if (url) {
      cachedDocumentServerUrl = url.replace(/\/+$/, '');
      return cachedDocumentServerUrl;
    }
  } catch {
    // fall through
  }
  cachedDocumentServerUrl = 'http://localhost:8000';
  return cachedDocumentServerUrl;
}

/** OnlyOffice connector.disconnect() may throw if the editor iframe is already gone (e.g. route unmount). */
function safeDisconnectConnector(connector: OnlyOfficeAutomationConnector | null | undefined): void {
  if (!connector?.disconnect) return;
  try {
    connector.disconnect();
  } catch (e) {
    console.warn('[OnlyOffice] connector.disconnect skipped:', e);
  }
}

function safeDestroyEditor(
  editor: { destroyEditor?: () => void } | null | undefined
): void {
  if (!editor?.destroyEditor) return;
  try {
    editor.destroyEditor();
  } catch (e) {
    console.warn('[OnlyOffice] destroyEditor skipped:', e);
  }
}

function releaseOnlyOfficeEditor(
  connector: OnlyOfficeAutomationConnector | null,
  editor: { destroyEditor?: () => void } | null
): void {
  setOnlyOfficeEnterpriseConnector(null);
  safeDestroyEditor(editor);
  safeDisconnectConnector(connector);
}

function loadOnlyOfficeApi(documentServerUrl: string): Promise<void> {
  const src = `${documentServerUrl}/web-apps/apps/api/documents/api.js`;
  const existing = document.querySelector(`script[data-onlyoffice-api="1"]`) as HTMLScriptElement | null;
  if (existing && existing.src === src && window.DocsAPI) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.onlyofficeApi = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load OnlyOffice API from ${src}`));
    document.head.appendChild(script);
  });
}

export type OnlyOfficeEmbedProfile = 'workspace' | 'preview';

export type OnlyOfficeEdition = 'developer' | 'enterprise';

export interface OnlyOfficeEditorProps {
  projectId: number;
  filePath: string;
  className?: string;
  mode?: 'edit' | 'view';
  shareToken?: string;
  embed?: OnlyOfficeEmbedProfile;
  /** When false, skips Automation connector (side-panel preview). */
  enableConnector?: boolean;
  /** Reports the Document Server edition resolved from the session (developer | enterprise). */
  onEditionChange?: (edition: OnlyOfficeEdition) => void;
}

const OnlyOfficeEditor: React.FC<OnlyOfficeEditorProps> = ({
  projectId,
  filePath,
  className,
  mode = 'edit',
  shareToken,
  embed = 'workspace',
  enableConnector,
  onEditionChange,
}) => {
  const shouldEnableConnector = enableConnector ?? embed === 'workspace';
  const onEditionChangeRef = useRef(onEditionChange);
  onEditionChangeRef.current = onEditionChange;
  const loadGenerationRef = useRef(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountKey = useMemo(
    () => `${projectId}::${filePath}::${embed}`,
    [projectId, filePath, embed],
  );
  const containerId = useMemo(() => {
    const slug = mountKey.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 120);
    return `onlyoffice-editor-${slug}`;
  }, [mountKey]);
  const editorRef = useRef<{
    destroyEditor?: () => void;
    createConnector?: () => OnlyOfficeAutomationConnector;
  } | null>(null);
  const connectorRef = useRef<OnlyOfficeAutomationConnector | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const formatOoError = useCallback((event: { data?: number | string }) => {
    const code = typeof event?.data === 'number' ? event.data : Number(event?.data);
    const hint = OO_ERROR_HINTS[code];
    return hint || `OnlyOffice 错误码 ${event?.data ?? 'unknown'}`;
  }, []);

  useEffect(() => {
    const loadId = ++loadGenerationRef.current;
    let cancelled = false;
    const isStale = () => cancelled || loadId !== loadGenerationRef.current;

    const boot = async () => {
      setLoading(true);
      setError(null);
      try {
        const documentServerUrl = await resolveDocumentServerUrl();
        await loadOnlyOfficeApi(documentServerUrl);
        if (isStale()) return;
        const sessionMode = embed === 'preview' ? 'view' : mode;
        const session = await api.onlyofficeSession({
          projectId,
          filePath,
          mode: sessionMode,
          embed,
          ...(shareToken ? { shareToken } : {}),
        });
        if (isStale()) return;

        const config = session?.config;
        if (!config) {
          throw new Error('Empty OnlyOffice session config');
        }

        // Report the DS edition so hosts can adapt UI (e.g. hide the external
        // AI sidebar for enterprise DS, which only supports the internal plugin).
        onEditionChangeRef.current?.(session?.edition === 'enterprise' ? 'enterprise' : 'developer');

        // Events must be set in the browser (cannot live inside server-signed JWT).
        const editorInit: Record<string, unknown> = {
          ...(config as Record<string, unknown>),
          width: session?.width ?? '100%',
          height: session?.height ?? '100%',
          events: {
            onAppReady: () => {
              if (!isStale()) setLoading(false);
            },
            onDocumentReady: () => {
              if (isStale()) return;
              if (shouldEnableConnector) {
                if (session?.edition === 'enterprise') {
                  // Enterprise DS has no Automation API: the autostart plugin
                  // bridge relays callCommand/executeMethod via postMessage.
                  waitForOnlyOfficePluginBridge().then((ok) => {
                    if (isStale()) return;
                    if (ok) {
                      setOnlyOfficeEnterpriseConnector(createPluginBridgeConnector());
                      // Push the document context so the plugin's collaboration
                      // panel knows which room (projectId/filePath) to join.
                      // Token is passed through: the panel iframe may not share
                      // localStorage with the app in cross-origin deployments.
                      void getToken().then((token) => {
                        if (isStale()) return;
                        sendOnlyOfficePluginDocContext({
                          projectId,
                          filePath,
                          ...(shareToken ? { shareToken } : {}),
                          ...(token ? { token } : {}),
                        });
                      });
                    } else {
                      console.warn(
                        '[OnlyOffice] plugin bridge not ready (enterprise edition, autostart plugin missing?)'
                      );
                      setOnlyOfficeEnterpriseConnector(null);
                    }
                    window.dispatchEvent(new CustomEvent('onlyoffice-connector-ready'));
                  });
                } else {
                  try {
                    safeDisconnectConnector(connectorRef.current);
                    const connector = editorRef.current?.createConnector?.() ?? null;
                    connectorRef.current = connector;
                    setOnlyOfficeEnterpriseConnector(connector);
                    if (connector) {
                      window.dispatchEvent(new CustomEvent('onlyoffice-connector-ready'));
                    }
                  } catch (e) {
                    console.warn('[OnlyOffice] createConnector failed (Automation API may require Docs Developer):', e);
                    setOnlyOfficeEnterpriseConnector(null);
                  }
                }
              } else {
                setOnlyOfficeEnterpriseConnector(null);
              }
              if (!isStale()) setLoading(false);
            },
            onError: (event: { data?: number | string }) => {
              if (!isStale()) {
                setError(formatOoError(event));
                setLoading(false);
              }
            },
          },
        };

        releaseOnlyOfficeEditor(connectorRef.current, editorRef.current);
        connectorRef.current = null;
        editorRef.current = null;

        // Let React commit the keyed wrapper, then use a clean mount node.
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (isStale()) return;

        const el = containerRef.current;
        if (!el) return;
        if (el.offsetHeight < 80) {
          el.style.minHeight = '480px';
        }
        el.innerHTML = '';

        // DocsAPI.DocEditor REPLACES the placeholder element in the DOM. That
        // placeholder must NOT be a React-managed child: if React later unmounts
        // this subtree it would call removeChild on a node OnlyOffice already
        // swapped out and crash with "Failed to execute 'removeChild' on 'Node'".
        // Create the placeholder imperatively so React's vdom stays empty here.
        const placeholder = document.createElement('div');
        placeholder.id = containerId;
        placeholder.style.width = '100%';
        placeholder.style.height = '100%';
        el.appendChild(placeholder);

        editorRef.current = window.DocsAPI?.DocEditor(containerId, editorInit) ?? null;
        if (!editorRef.current) {
          placeholder.remove();
          throw new Error('DocsAPI.DocEditor unavailable');
        }
      } catch (e: any) {
        if (!isStale()) {
          setError(e?.message || String(e));
          setLoading(false);
        }
      }
    };

    boot();

    return () => {
      cancelled = true;
      const connector = connectorRef.current;
      const editor = editorRef.current;
      connectorRef.current = null;
      editorRef.current = null;
      releaseOnlyOfficeEditor(connector, editor);
    };
  }, [projectId, filePath, mode, shareToken, embed, shouldEnableConnector, formatOoError]);

  if (error) {
    return (
      <div className={cn('flex items-center justify-center h-full p-6 text-sm text-red-500', className)}>
        OnlyOffice 加载失败：{error}
      </div>
    );
  }

  return (
    <div className={cn('relative flex-1 h-full w-full min-h-[480px] bg-white dark:bg-background', className)}>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500 z-10">
          正在打开编辑器…
        </div>
      )}
      {/* No React children here: OnlyOffice swaps its own placeholder in this
          node (see boot below), so React must never reconcile or remove them. */}
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full"
      />
    </div>
  );
};

export default OnlyOfficeEditor;
