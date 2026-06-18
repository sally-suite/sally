import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from 'chat-list/components/ui/dialog';
import { Cable, Wrench, Loader2, Settings2, Plus, Trash2, Globe, AlertTriangle } from "lucide-react";
import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from 'react-i18next';
import { Input } from "../ui/input";
import { Button as UIButton } from 'chat-list/components/ui/button';
import { openUrl } from 'chat-list/utils/common';

interface MCPServerAuthForm {
  headerName: string;
  secret: string;
}

interface MCPServerStatus {
  type: 'success' | 'error';
  message: string;
}

function MCPManagerAction({ context }: { context: Partial<any> }) {
  const [open, setOpen] = useState(false);
  const [loadingServers, setLoadingServers] = useState(false);
  const [loadingTools, setLoadingTools] = useState(false);
  const [servers, setServers] = useState<any[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [activeServerId, setActiveServerId] = useState('');
  const [activeTag, setActiveTag] = useState('all');
  const [testingServerId, setTestingServerId] = useState('');
  const [serverStatus, setServerStatus] = useState<Record<string, MCPServerStatus>>({});
  const [expandedSettings, setExpandedSettings] = useState<Set<string>>(new Set());
  const [explicitSettings, setExplicitSettings] = useState<Set<string>>(new Set());
  const [isNarrowScreen, setIsNarrowScreen] = useState(false);

  // Auth form state per server (not persisted to localStorage, only used for UI input)
  const [authForms, setAuthForms] = useState<Record<string, MCPServerAuthForm>>({});
  const authFormsRef = useRef(authForms);
  authFormsRef.current = authForms;

  useEffect(() => {
    const mql = window.matchMedia('(max-width: 768px)');
    const update = () => setIsNarrowScreen(mql.matches);
    update();
    mql.addEventListener?.('change', update);
    return () => mql.removeEventListener?.('change', update);
  }, []);

  // Add-server form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [newServerUrl, setNewServerUrl] = useState('');
  const [newServerDesc, setNewServerDesc] = useState('');
  const [newServerTag, setNewServerTag] = useState('');
  const [addingServer, setAddingServer] = useState(false);

  const { t, i18n } = useTranslation('base');

  const mcpRegistry = context?.mcpRegistry;
  const addUserMCPServer = context?.addUserMCPServer;
  const removeUserMCPServer = context?.removeUserMCPServer;

  const currentLocale = useMemo(() => i18n?.language || 'en', [i18n?.language]);

  const getAuthForm = useCallback((serverId: string): MCPServerAuthForm => {
    return authForms[serverId] || { headerName: 'authorization', secret: '' };
  }, [authForms]);

  const setAuthFormField = useCallback((serverId: string, field: keyof MCPServerAuthForm, value: string) => {
    setAuthForms((prev) => ({
      ...prev,
      [serverId]: {
        ...(prev[serverId] || { headerName: 'authorization', secret: '' }),
        [field]: value
      }
    }));
  }, []);

  const applyServerAuth = useCallback(async (serverId: string): Promise<boolean> => {
    const form = getAuthForm(serverId);
    if (!mcpRegistry) return false;
    if (!form.secret) {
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
  }, [getAuthForm, mcpRegistry]);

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
      // Use refreshServers() to fetch fresh data from the gateway,
      // avoiding race condition where getServers() returns empty []
      // because connect() hasn't finished yet.
      const list = await mcpRegistry.refreshServers();
      setServers(list || []);

      // Restore auth forms from persisted auth headers (from mcp-auth-headers.json)
      // This works for ALL servers (builtin + user) via the unified auth headers store
      const restoredForms: Record<string, MCPServerAuthForm> = {};

      // First, load from user servers (which now includes merged auth headers)
      const userServers = mcpRegistry.getUserServers();
      for (const us of userServers) {
        if (us.authHeaders && Object.keys(us.authHeaders).length > 0) {
          const headerName = Object.keys(us.authHeaders)[0];
          const secret = us.authHeaders[headerName];
          const displaySecret = secret.replace(/^Bearer\s+/i, '');
          restoredForms[us.id] = { headerName, secret: displaySecret };
        }
      }

      // Then, for builtin servers not in userServers, fetch auth headers individually
      for (const server of list || []) {
        if (restoredForms[server.id]) continue; // already restored from userServers
        try {
          const headers = await mcpRegistry.fetchServerAuthHeaders(server.id);
          if (headers && Object.keys(headers).length > 0) {
            const headerName = Object.keys(headers)[0];
            const secret = headers[headerName];
            const displaySecret = secret.replace(/^Bearer\s+/i, '');
            restoredForms[server.id] = { headerName, secret: displaySecret };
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

  const loadToolsByServer = useCallback(async (serverId: string) => {
    if (!mcpRegistry || !serverId) {
      setTools([]);
      return false;
    }
    setLoadingTools(true);
    setError('');
    try {
      // Apply auth from ref (not state) to avoid re-triggering on form input changes
      const form = authFormsRef.current[serverId];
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
    if (open) {
      loadServers();
    }
  }, [open, loadServers]);

  const activeServer = useMemo(() => {
    return servers.find((s) => s.id === activeServerId) || null;
  }, [servers, activeServerId]);

  const serverTags = useMemo(() => {
    const tags = new Set<string>();
    servers.forEach((s) => tags.add(s.tag || 'default'));
    return ['all', ...Array.from(tags)];
  }, [servers]);

  const visibleServers = useMemo(() => {
    let list = servers;
    // Filter by locale: show matching locale + Global (null/undefined)
    list = list.filter((s) => {
      const serverLocale = s.locale || null;
      if (!serverLocale) return true; // Global
      return serverLocale === currentLocale;
    });
    if (activeTag !== 'all') {
      list = list.filter((s) => (s.tag || 'default') === activeTag);
    }
    // Sort so user-added servers (source === 'user') are placed at the top
    list = [...list].sort((a, b) => {
      const aUser = a.source === 'user' ? 1 : 0;
      const bUser = b.source === 'user' ? 1 : 0;
      return bUser - aUser;
    });
    return list;
  }, [servers, activeTag, currentLocale]);

  useEffect(() => {
    if (activeTag === 'all') return;
    if (!serverTags.includes(activeTag)) {
      setActiveTag('all');
    }
  }, [activeTag, serverTags]);

  useEffect(() => {
    if (!open) return;
    if (visibleServers.length === 0) {
      setActiveServerId('');
      setTools([]);
    }
  }, [open, visibleServers]);

  // When activeServerId changes, only expand settings if the server has no secret configured
  useEffect(() => {
    if (!activeServerId) {
      setExpandedSettings(new Set());
      setExplicitSettings(new Set());
      return;
    }
    const hasSecret = authFormsRef.current[activeServerId]?.secret;
    if (!hasSecret) {
      setExpandedSettings(new Set([activeServerId]));
    } else {
      setExpandedSettings(new Set());
    }
    setExplicitSettings(new Set());
  }, [activeServerId]);

  const toggleSettings = useCallback((serverId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedSettings((prev) => {
      const next = new Set(prev);
      if (next.has(serverId)) {
        next.delete(serverId);
      } else {
        next.add(serverId);
      }
      return next;
    });
    setExplicitSettings((prev) => {
      const next = new Set(prev);
      if (next.has(serverId)) {
        next.delete(serverId);
      } else {
        next.add(serverId);
      }
      return next;
    });
  }, []);

  const onTestSecret = useCallback(async (serverId: string) => {
    if (!mcpRegistry || !serverId) return;
    setTestingServerId(serverId);
    setServerStatus((old) => ({
      ...old,
      [serverId]: { type: 'success', message: 'Testing...' }
    }));
    try {
      applyServerAuth(serverId);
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

  const handleAddServer = useCallback(async () => {
    if (!newServerName.trim() || !newServerUrl.trim()) return;
    if (!addUserMCPServer) return;
    setAddingServer(true);
    try {
      const server = await addUserMCPServer({
        name: newServerName.trim(),
        url: newServerUrl.trim(),
        description: newServerDesc.trim() || undefined,
        tag: newServerTag.trim() || undefined,
      });
      setNewServerName('');
      setNewServerUrl('');
      setNewServerDesc('');
      setNewServerTag('');
      setShowAddForm(false);
      // Refresh server list
      await loadServers();
      setActiveServerId(server.id);
    } catch (e: any) {
      setError(e?.message || 'Failed to add server');
    } finally {
      setAddingServer(false);
    }
  }, [newServerName, newServerUrl, newServerDesc, newServerTag, addUserMCPServer, loadServers]);

  const handleRemoveServer = useCallback(async (serverId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!removeUserMCPServer) return;
    await removeUserMCPServer(serverId);
    // Clean up auth form state
    setAuthForms((prev) => {
      const next = { ...prev };
      delete next[serverId];
      return next;
    });
    await loadServers();
  }, [removeUserMCPServer, loadServers]);

  const renderServerConfig = useCallback((server: any) => {
    const serverId = server.id;
    const form = getAuthForm(serverId);
    const headerName = form.headerName;
    const isCustom = (() => {
      const n = headerName.toLowerCase();
      return n !== 'authorization' && n !== 'x-api-key' && n !== 'apikey' && n !== 'x-apikey';
    })();

    return (
      <div className="p-2 border-t space-y-2" onClick={(e) => e.stopPropagation()}>
        {server.authRequired && !form.secret && (
          <div className="flex items-start gap-1.5 p-2 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs">
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
            <div>
              {t('mcp.auth_required_warning', 'This server requires authentication. Please set your API key below.')}
              {server.authWebsite && (
                <span
                  className="block mt-0.5 text-blue-600 underline hover:text-blue-800 cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    openUrl(server.authWebsite);
                  }}
                >
                  {t('mcp.get_api_key', 'Get API key')} →
                </span>
              )}
            </div>
          </div>
        )}
        <div>
          <div className="text-xs mb-1 text-gray-500">Auth Type</div>
          <select
            className="w-full h-8 px-2 rounded-md border border-input bg-background text-xs"
            value={isCustom ? 'custom' : (headerName.toLowerCase() === 'authorization' ? 'authorization' : 'x-api-key')}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'authorization') {
                setAuthFormField(serverId, 'headerName', 'authorization');
                return;
              }
              if (value === 'x-api-key') {
                setAuthFormField(serverId, 'headerName', 'x-api-key');
                return;
              }
              if (value === 'custom' && !isCustom) {
                setAuthFormField(serverId, 'headerName', 'x-custom-auth');
              }
            }}
          >
            <option value='authorization'>Authorization (Bearer)</option>
            <option value='x-api-key'>x-api-key</option>
            <option value='custom'>Custom Header</option>
          </select>
        </div>

        {isCustom && (
          <div>
            <div className="text-xs mb-1 text-gray-500">Custom Header Name</div>
            <Input
              className="h-8 text-xs"
              value={headerName}
              onChange={(e) => setAuthFormField(serverId, 'headerName', e.target.value)}
              placeholder="authorization / x-api-key / apikey"
            />
          </div>
        )}

        <div>
          <div className="text-xs mb-1 text-gray-500">Secret / API Key</div>
          <Input
            className="h-8 text-xs"
            type="password"
            value={form.secret}
            onChange={(e) => setAuthFormField(serverId, 'secret', e.target.value)}
            placeholder="Enter key"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <UIButton
            className="h-7 text-xs"
            onClick={async () => {
              await applyServerAuth(serverId);
              setServerStatus((old) => ({
                ...old,
                [serverId]: { type: 'success', message: t('mcp.credential_saved_loading_tools', 'Credential saved. Loading tools...') }
              }));
              const success = await loadToolsByServer(serverId);
              if (success) {
                setExpandedSettings((prev) => {
                  const next = new Set(prev);
                  next.delete(serverId);
                  return next;
                });
              }
            }}
          >
            {t('common.save', 'Save')}
          </UIButton>
          <UIButton
            className="h-7 text-xs"
            variant="outline"
            onClick={() => onTestSecret(serverId)}
            disabled={testingServerId === serverId}
          >
            {testingServerId === serverId ? t('common.loading', 'Testing...') : t('mcp.test_key_load_tools', 'Test Key & Load Tools')}
          </UIButton>
        </div>

        {serverStatus[serverId] && (
          <div className={`text-xs ${serverStatus[serverId]?.type === 'error' ? 'text-red-500' : 'text-green-600'}`}>
            {serverStatus[serverId]?.message}
          </div>
        )}
      </div>
    );
  }, [getAuthForm, setAuthFormField, applyServerAuth, loadToolsByServer, onTestSecret, testingServerId, loadingTools, serverStatus, t]);

  const renderInlineTools = useCallback((server: any) => {
    if (!isNarrowScreen || server.id !== activeServerId) {
      return null;
    }

    return (
      <div className="p-3 border-y bg-gray-50 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className='text-sm font-medium'>
          {t('common.tools', 'Tools')} ({tools.length})
        </div>
        {loadingTools ? (
          <div className='text-sm text-gray-500 flex items-center gap-2'>
            <Loader2 className='h-4 w-4 animate-spin' />
            {t('mcp.loading_tools', 'Loading tools...')}
          </div>
        ) : tools.length === 0 ? (
          <div className='text-sm text-gray-500'>{t('mcp.no_tools_loaded', 'No tools loaded for this server.')}</div>
        ) : (
          <div className='space-y-2'>
            {tools.map((tool) => (
              <div key={`${tool.serverId}:${tool.name}`} className='border rounded p-2'>
                <div className='text-sm font-medium'>{tool.name}</div>
                <div className='text-xs text-gray-500 mt-1'>{tool.description || '-'}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }, [activeServerId, isNarrowScreen, loadingTools, tools, t]);

  return (
    <>
      <div
        className='flex flex-row items-center rounded-full bg-white gap-1 shadow-sm py-1 cursor-pointer'
        onClick={() => setOpen(true)}
        title={t('mcp.title', 'MCP Tools')}
      >
        <Cable className='h-4 w-4 text-gray-600' />
        <span className='text-xs text-gray-500 font-medium'>{t('mcp.label', 'MCP')}</span>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='max-w-5xl w-[96vw] max-h-[88vh] overflow-hidden p-4'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Wrench className='h-4 w-4' />
              {t('mcp.manager_title', 'MCP Server Manager')}
            </DialogTitle>
          </DialogHeader>

          <div className='flex flex-col sm:flex-row gap-3 h-[72vh] min-h-0'>
            <div className='w-full sm:w-[32%] rounded-md overflow-hidden flex flex-col min-h-[220px] sm:min-h-0'>
              <div className='flex-1 overflow-auto p-1'>
                {/* Tag filter */}
                {!loadingServers && !error && serverTags.length > 1 && (
                  <div className='py-2 flex gap-2 flex-wrap'>
                    {serverTags.map((tag) => (
                      <button
                        key={tag}
                        className={`px-2 py-1 rounded text-xs border ${activeTag === tag ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                        onClick={() => setActiveTag(tag)}
                        autoFocus={false}
                      >
                        {tag === 'all' ? t('common.all', 'All') : tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* Add server button */}
                <div className='py-2'>
                  {!showAddForm ? (
                    <UIButton
                      variant='outline'
                      size='sm'
                      className='w-full flex items-center justify-center gap-1.5 rounded text-xs border-dashed border-gray-300 text-gray-500 hover:border-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors'
                      onClick={() => setShowAddForm(true)}
                      autoFocus={false}
                    >
                      <Plus className='h-3.5 w-3.5' />
                      {t('mcp.add_server', 'Add Server')}
                    </UIButton>
                  ) : (
                    <div className='space-y-2' onClick={(e) => e.stopPropagation()}>
                      <div className='text-xs font-medium text-gray-700'>{t('mcp.add_mcp_server', 'Add MCP Server')}</div>
                      <Input
                        className='h-8 text-xs'
                        placeholder={t('mcp.server_name', 'Server name *')}
                        value={newServerName}
                        onChange={(e) => setNewServerName(e.target.value)}
                      />
                      <Input
                        className='h-8 text-xs'
                        placeholder={t('mcp.server_url', 'Server URL * (e.g. https://example.com/mcp)')}
                        value={newServerUrl}
                        onChange={(e) => setNewServerUrl(e.target.value)}
                      />
                      <Input
                        className='h-8 text-xs'
                        placeholder={t('mcp.server_description_optional', 'Description (optional)')}
                        value={newServerDesc}
                        onChange={(e) => setNewServerDesc(e.target.value)}
                      />
                      <Input
                        className='h-8 text-xs'
                        placeholder={t('mcp.server_tag_optional', 'Tag (optional)')}
                        value={newServerTag}
                        onChange={(e) => setNewServerTag(e.target.value)}
                      />
                      <div className='flex gap-1.5'>
                        <UIButton
                          className='h-7 text-xs flex-1'
                          onClick={handleAddServer}
                          disabled={addingServer || !newServerName.trim() || !newServerUrl.trim()}
                        >
                          {addingServer ? t('mcp.adding', 'Adding...') : t('common.confirm', 'Confirm')}
                        </UIButton>
                        <UIButton
                          className='h-7 text-xs flex-1'
                          variant='outline'
                          onClick={() => {
                            setShowAddForm(false);
                            setNewServerName('');
                            setNewServerUrl('');
                            setNewServerDesc('');
                            setNewServerTag('');
                          }}
                        >
                          {t('common.cancel', 'Cancel')}
                        </UIButton>
                      </div>
                    </div>
                  )}
                </div>

                {loadingServers && (
                  <div className='p-3 text-sm text-gray-500 flex items-center gap-2'>
                    <Loader2 className='h-4 w-4 animate-spin' />
                    {t('mcp.loading_servers', 'Loading servers...')}
                  </div>
                )}
                {!loadingServers && error && <div className='p-3 text-sm text-red-500'>{error}</div>}
                {!loadingServers && !error && visibleServers.length === 0 && (
                  <div className='p-3 text-sm text-gray-500'>{t('mcp.no_servers_found', 'No MCP servers found.')}</div>
                )}
                {visibleServers.map((server) => {
                  const selected = server.id === activeServerId;
                  const form = getAuthForm(server.id);
                  return (
                    <div
                      key={server.id}
                      className={`mb-3 overflow-hidden rounded-2xl border bg-white transition ${selected ? 'border-primary/60 bg-primary/10 shadow-sm ring-1 ring-primary/20' : 'border-gray-200 hover:border-gray-300'}`}
                    >
                      <div
                        className={`w-full text-left p-4 cursor-pointer ${selected ? 'bg-primary/10' : 'hover:bg-gray-50'} transition-colors`}
                        onClick={(e) => {
                          if (activeServerId === server.id) {
                            const form = getAuthForm(server.id);
                            if (!form.secret) {
                              setExpandedSettings((prev) => {
                                const next = new Set(prev);
                                if (next.has(server.id)) {
                                  next.delete(server.id);
                                } else {
                                  next.add(server.id);
                                }
                                return next;
                              });
                            }
                          } else {
                            setActiveServerId(server.id);
                            // Load tools immediately when clicking a server
                            loadToolsByServer(server.id);
                          }
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className='text-sm font-semibold truncate'>{server.name}</span>
                              {server.source === 'user' && (
                                <span className='text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 flex-shrink-0'>User</span>
                              )}
                              {!server.locale ? (
                                <span className='text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 flex-shrink-0 flex items-center gap-1'>
                                  <Globe className='h-2.5 w-2.5' />Global
                                </span>
                              ) : (
                                <span className='text-[10px] px-2 py-0.5 rounded-full bg-green-50 text-green-700 flex-shrink-0'>{server.locale}</span>
                              )}
                            </div>
                            <div className='text-xs text-gray-600 mt-2 line-clamp-2'>{server.description || '-'}</div>
                            {server.source === 'user' && (
                              <div className='text-[10px] text-gray-500 mt-2 truncate'>{server.url || server.id}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {server.source === 'user' && (
                              <UIButton
                                variant='ghost'
                                size='icon'
                                className='text-red-500 hover:bg-red-100'
                                onClick={(e) => handleRemoveServer(server.id, e)}
                                title={t('mcp.remove_server', 'Remove server')}
                              >
                                <Trash2 className="h-4 w-4" />
                              </UIButton>
                            )}
                            {(server.authRequired || server.source === 'user') && !form.secret && (
                              <span
                                className="text-amber-500 flex-shrink-0"
                                title={t('mcp.auth_required_tooltip', 'Authentication required. Click settings to configure.')}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedSettings((prev) => new Set(prev).add(server.id));
                                }}
                              >
                                <AlertTriangle className="h-4 w-4" />
                              </span>
                            )}
                            {(server.authRequired || server.source === 'user') && (
                              <UIButton
                                variant='ghost'
                                size='icon'
                                className='text-gray-500 hover:bg-gray-200'
                                onClick={(e) => toggleSettings(server.id, e)}
                                title={t('mcp.server_settings', 'Server Settings')}
                              >
                                <Settings2 className="h-4 w-4" />
                              </UIButton>
                            )}
                          </div>
                        </div>
                      </div>
                       {/* Settings form visible before tools */}
                       {expandedSettings.has(server.id) && (server.authRequired || server.source === 'user') && renderServerConfig(server)}
                       {/* Tools always visible when server is active (selected) */}
                       {activeServerId === server.id && renderInlineTools(server)}
                    </div>
                  );
                })}
              </div>
            </div>

            {!isNarrowScreen && (
              <div className='flex-1 rounded-md overflow-hidden flex flex-col min-h-[280px]'>
                {!activeServer && <div className='text-sm text-gray-500 p-3'>{t('mcp.select_server_view_tools', 'Select a server to view tools.')}</div>}
                {activeServer && (
                  <div className='p-3 min-h-0 flex-1 overflow-auto'>
                    <div className='text-sm font-medium mb-2'>
                      {t('common.tools', 'Tools')} ({tools.length})
                    </div>
                    {loadingTools && (
                      <div className='text-sm text-gray-500 flex items-center gap-2'>
                        <Loader2 className='h-4 w-4 animate-spin' />
                        {t('mcp.loading_tools', 'Loading tools...')}
                      </div>
                    )}
                    {!loadingTools && tools.length === 0 && (
                      <div className='text-sm text-gray-500'>{t('mcp.no_tools_loaded', 'No tools loaded for this server.')}</div>
                    )}
                    {!loadingTools && tools.length > 0 && (
                      <div className='space-y-2'>
                        {tools.map((tool) => (
                          <div key={`${tool.serverId}:${tool.name}`} className='border rounded p-2'>
                            <div className='text-sm font-medium'>{tool.name}</div>
                            <div className='text-xs text-gray-500 mt-1'>{tool.description || '-'}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default MCPManagerAction;
