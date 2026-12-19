import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chatActions } from 'chat-list/store/chat-adapter';
import {
  authHeadersFromDeskForm,
  type McpImportItem,
} from 'chat-list/components/mcp-manager/mcp-config-import';

export interface MCPServerAuthForm {
  headerName: string;
  secret: string;
}

export interface MCPServerStatus {
  type: 'success' | 'error';
  message: string;
}

export interface McpNewServerForm {
  name: string;
  url: string;
  description?: string;
  tag?: string;
  authHeaderName: string;
  authSecret: string;
}

/**
 * Controller for the left-nav MCP workspace (`/mcp` page). Owns server list,
 * selection, tool loading and per-server credential forms; the sidebar and
 * tools panel render from this single source of state.
 *
 * `autoSelect: false` (mobile page) skips the auto-select-first-server effect
 * so no tools are fetched on open; the mobile page never shows a tool list.
 */
export function useMcpPanel(options?: { autoSelect?: boolean }) {
  const autoSelect = options?.autoSelect !== false;
  const { t, i18n } = useTranslation('base');

  const mcpRegistry = chatActions.mcpRegistry;
  const addUserMCPServer = chatActions.addUserMCPServer;
  const removeUserMCPServer = chatActions.removeUserMCPServer;

  const [loadingServers, setLoadingServers] = useState(false);
  const [loadingTools, setLoadingTools] = useState(false);
  const [servers, setServers] = useState<any[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [activeServerId, setActiveServerId] = useState('');
  const [activeTag, setActiveTag] = useState('all');
  const [testingServerId, setTestingServerId] = useState('');
  const [serverStatus, setServerStatus] = useState<Record<string, MCPServerStatus>>({});

  // Auth form per server (UI input only, not persisted here).
  const [authForms, setAuthForms] = useState<Record<string, MCPServerAuthForm>>({});
  // Read by async helpers so they never see a stale closure; refreshed each render.
  const authFormsRef = useRef(authForms);
  authFormsRef.current = authForms;

  const currentLocale = useMemo(() => i18n?.language || 'en', [i18n?.language]);

  const setAuthFormField = useCallback((serverId: string, field: keyof MCPServerAuthForm, value: string) => {
    setAuthForms((prev) => ({
      ...prev,
      [serverId]: {
        ...(prev[serverId] || { headerName: 'authorization', secret: '' }),
        [field]: value
      }
    }));
  }, []);

  // Push the current auth form (if any) into the registry before tool calls.
  const applyServerAuth = useCallback(async (serverId: string): Promise<boolean> => {
    const form = authFormsRef.current[serverId];
    if (!mcpRegistry) return false;
    if (!form?.secret) {
      await mcpRegistry.setServerAuthHeaders?.(serverId, {});
      return true;
    }
    let headerName = (form.headerName || 'authorization').trim();
    if (/^apikey$/i.test(headerName) || /^x-apikey$/i.test(headerName)) {
      headerName = 'x-api-key';
    }
    let headerValue = form.secret.trim();
    if (headerName.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(headerValue)) {
      headerValue = `Bearer ${headerValue}`;
    }
    await mcpRegistry.setServerAuthHeaders?.(serverId, {
      [headerName]: headerValue
    });
    return true;
  }, [mcpRegistry]);

  const loadServers = useCallback(async () => {
    if (!mcpRegistry) {
      setError('MCP registry is not ready.');
      setServers([]);
      setTools([]);
      return;
    }
    setLoadingServers(true);
    setError('');
    try {
      const list = await mcpRegistry.refreshServers();
      setServers(list || []);

      const restoredForms: Record<string, MCPServerAuthForm> = {};

      const userServers = mcpRegistry.getUserServers();
      for (const us of userServers) {
        if (us.authHeaders && Object.keys(us.authHeaders).length > 0) {
          const headerName = Object.keys(us.authHeaders)[0];
          const secret = us.authHeaders[headerName];
          restoredForms[us.id] = { headerName, secret: secret.replace(/^Bearer\s+/i, '') };
        }
      }

      for (const server of list || []) {
        if (restoredForms[server.id]) continue;
        try {
          const headers = await mcpRegistry.fetchServerAuthHeaders(server.id);
          if (headers && Object.keys(headers).length > 0) {
            const headerName = Object.keys(headers)[0];
            const secret = headers[headerName];
            restoredForms[server.id] = { headerName, secret: secret.replace(/^Bearer\s+/i, '') };
          }
        } catch {
          // ignore fetch errors for individual servers
        }
      }

      if (Object.keys(restoredForms).length > 0) {
        setAuthForms((prev) => ({ ...prev, ...restoredForms }));
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load MCP servers');
      setServers([]);
      setTools([]);
    } finally {
      setLoadingServers(false);
    }
  }, [mcpRegistry]);

  const loadToolsByServer = useCallback(async (serverId: string, formOverride?: MCPServerAuthForm) => {
    if (!mcpRegistry || !serverId) {
      setTools([]);
      return false;
    }
    setLoadingTools(true);
    setError('');
    try {
      const form = formOverride || authFormsRef.current[serverId];
      if (form?.secret) {
        let headerName = (form.headerName || 'authorization').trim();
        if (/^apikey$/i.test(headerName) || /^x-apikey$/i.test(headerName)) {
          headerName = 'x-api-key';
        }
        let headerValue = form.secret.trim();
        if (headerName.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(headerValue)) {
          headerValue = `Bearer ${headerValue}`;
        }
        await mcpRegistry.setServerAuthHeaders?.(serverId, { [headerName]: headerValue });
      } else {
        await mcpRegistry.setServerAuthHeaders?.(serverId, {});
      }
      const list = await mcpRegistry.listTools(serverId);
      setTools(list || []);
      setServerStatus((old) => ({
        ...old,
        [serverId]: { type: 'success', message: `Loaded ${list?.length || 0} tool(s).` }
      }));
      return true;
    } catch (e: any) {
      setError(e?.message || 'Failed to load MCP tools');
      setTools([]);
      setServerStatus((old) => ({
        ...old,
        [serverId]: { type: 'error', message: e?.message || 'Failed to load MCP tools.' }
      }));
      return false;
    } finally {
      setLoadingTools(false);
    }
  }, [mcpRegistry]);

  useEffect(() => {
    loadServers();
  }, [loadServers]);

  const serverTags = useMemo(() => {
    const tags = new Set<string>();
    servers.forEach((s) => tags.add(s.tag || 'default'));
    return ['all', ...Array.from(tags)];
  }, [servers]);

  const visibleServers = useMemo(() => {
    let list = servers;
    list = list.filter((s) => {
      const serverLocale = s.locale || null;
      if (!serverLocale) return true;
      return serverLocale === currentLocale;
    });
    if (activeTag !== 'all') {
      list = list.filter((s) => (s.tag || 'default') === activeTag);
    }
    list = [...list].sort((a, b) => {
      const aUser = a.source === 'user' ? 1 : 0;
      const bUser = b.source === 'user' ? 1 : 0;
      return bUser - aUser;
    });
    return list;
  }, [servers, activeTag, currentLocale]);

  // Drop the tag filter if the selected tag no longer exists.
  useEffect(() => {
    if (activeTag === 'all') return;
    if (!serverTags.includes(activeTag)) {
      setActiveTag('all');
    }
  }, [activeTag, serverTags]);

  const selectServer = useCallback(async (serverId: string) => {
    setActiveServerId(serverId);
    await loadToolsByServer(serverId);
  }, [loadToolsByServer]);

  // Auto-select the first visible server so the tools panel is not empty on open.
  // Skipped when autoSelect is false (mobile page: list + credentials only).
  const autoSelectedRef = useRef(false);
  useEffect(() => {
    if (!autoSelect) return;
    if (autoSelectedRef.current) return;
    if (loadingServers || error) return;
    if (visibleServers.length === 0) return;
    autoSelectedRef.current = true;
    if (!activeServerId) {
      selectServer(visibleServers[0].id);
    }
  }, [autoSelect, loadingServers, error, visibleServers, activeServerId, selectServer]);

  useEffect(() => {
    if (visibleServers.length === 0) {
      setActiveServerId('');
      setTools([]);
    }
  }, [visibleServers]);

  const saveAuth = useCallback(async (serverId: string) => {
    await applyServerAuth(serverId);
    setServerStatus((old) => ({
      ...old,
      [serverId]: { type: 'success', message: t('mcp.credential_saved_loading_tools', 'Credential saved. Loading tools...') }
    }));
    await loadToolsByServer(serverId);
  }, [applyServerAuth, loadToolsByServer, t]);

  const testAuth = useCallback(async (serverId: string) => {
    if (!mcpRegistry || !serverId) return;
    setTestingServerId(serverId);
    setServerStatus((old) => ({
      ...old,
      [serverId]: { type: 'success', message: 'Testing...' }
    }));
    try {
      await applyServerAuth(serverId);
      mcpRegistry.invalidateCache?.(serverId);
      const list = await mcpRegistry.listTools(serverId);
      if (activeServerId === serverId) {
        setTools(list || []);
      }
      setServerStatus((old) => ({
        ...old,
        [serverId]: { type: 'success', message: `Credential test passed. Loaded ${list?.length || 0} tool(s).` }
      }));
    } catch (e: any) {
      setServerStatus((old) => ({
        ...old,
        [serverId]: { type: 'error', message: e?.message || 'Credential test failed.' }
      }));
    } finally {
      setTestingServerId('');
    }
  }, [mcpRegistry, activeServerId, applyServerAuth]);

  const submitAddServer = useCallback(async (form: McpNewServerForm): Promise<boolean> => {
    if (!form.name.trim() || !form.url.trim() || !addUserMCPServer) return false;
    try {
      const authHeaders = authHeadersFromDeskForm(form.authHeaderName, form.authSecret);
      const server = await addUserMCPServer({
        name: form.name.trim(),
        url: form.url.trim(),
        description: form.description?.trim() || undefined,
        tag: form.tag?.trim() || undefined,
        authHeaders,
        authRequired: !!authHeaders,
      });
      if (server?.id && authHeaders) {
        setAuthForms((prev) => ({
          ...prev,
          [server.id]: {
            headerName: form.authHeaderName,
            secret: form.authSecret.trim(),
          },
        }));
        await mcpRegistry?.setServerAuthHeaders?.(server.id, authHeaders);
      }
      await loadServers();
      if (!server?.id) return true;
      setActiveServerId(server.id);
      if (authHeaders) {
        await loadToolsByServer(server.id, {
          headerName: form.authHeaderName,
          secret: form.authSecret.trim(),
        });
      }
      return true;
    } catch (e: any) {
      setError(e?.message || 'Failed to add server');
      return false;
    }
  }, [addUserMCPServer, mcpRegistry, loadServers, loadToolsByServer]);

  const submitImport = useCallback(async (items: McpImportItem[], checked: Record<string, boolean>): Promise<boolean> => {
    if (!addUserMCPServer) return false;
    const selected = items.filter((it) => checked[it.name]);
    if (selected.length === 0) return false;
    try {
      let lastId = '';
      for (const item of selected) {
        if (item.existingUserServerId && removeUserMCPServer) {
          await removeUserMCPServer(item.existingUserServerId);
        }
        const authHeaders = item.authHeaders;
        const server = await addUserMCPServer({
          name: item.name,
          url: item.url,
          authHeaders,
          authRequired: !!authHeaders && Object.keys(authHeaders).length > 0,
        });
        if (authHeaders && server?.id && mcpRegistry) {
          const headerName = Object.keys(authHeaders)[0];
          const raw = authHeaders[headerName];
          setAuthForms((prev) => ({
            ...prev,
            [server.id]: { headerName, secret: raw.replace(/^Bearer\s+/i, '') },
          }));
          await mcpRegistry.setServerAuthHeaders?.(server.id, authHeaders);
        }
        lastId = server?.id || lastId;
      }
      await loadServers();
      if (lastId) {
        setActiveServerId(lastId);
        const lastItem = selected[selected.length - 1];
        await loadToolsByServer(lastId, lastItem?.authHeaders
          ? {
              headerName: Object.keys(lastItem.authHeaders)[0],
              secret: lastItem.authHeaders[Object.keys(lastItem.authHeaders)[0]].replace(/^Bearer\s+/i, ''),
            }
          : undefined);
      }
      return true;
    } catch (e: any) {
      setError(e?.message || 'Import failed');
      return false;
    }
  }, [addUserMCPServer, removeUserMCPServer, mcpRegistry, loadServers, loadToolsByServer]);

  const removeServer = useCallback(async (serverId: string) => {
    if (!removeUserMCPServer) return;
    await removeUserMCPServer(serverId);
    setAuthForms((prev) => {
      const next = { ...prev };
      delete next[serverId];
      return next;
    });
    if (activeServerId === serverId) {
      setActiveServerId('');
      setTools([]);
    }
    await loadServers();
  }, [removeUserMCPServer, activeServerId, loadServers]);

  return {
    // data
    servers,
    visibleServers,
    serverTags,
    activeTag,
    setActiveTag,
    activeServerId,
    activeServer: useMemo(
      () => servers.find((s) => s.id === activeServerId) || null,
      [servers, activeServerId]
    ),
    tools,
    loadingServers,
    loadingTools,
    error,
    authForms,
    serverStatus,
    testingServerId,
    // actions
    reloadServers: loadServers,
    selectServer,
    setAuthFormField,
    saveAuth,
    testAuth,
    submitAddServer,
    submitImport,
    removeServer,
  };
}

export type McpPanelController = ReturnType<typeof useMcpPanel>;
