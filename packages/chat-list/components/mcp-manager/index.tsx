import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from 'chat-list/components/ui/dialog';
import { Cable, Wrench, Loader2, Settings2 } from "lucide-react";
import React, { useState, useCallback, useEffect, useMemo } from "react";
import { Input } from "../ui/input";
import { Button as UIButton } from 'chat-list/components/ui/button';

interface MCPServerConfig {
  headerName: string;
  secret: string;
}

interface MCPServerStatus {
  type: 'success' | 'error';
  message: string;
}

const MCP_SERVER_CONFIG_KEY = 'mcp-server-config';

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
  const [configs, setConfigs] = useState<Record<string, MCPServerConfig>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(MCP_SERVER_CONFIG_KEY) || '{}');
      const normalized: Record<string, MCPServerConfig> = {};
      Object.entries(raw || {}).forEach(([serverId, conf]: [string, any]) => {
        const serverConf = conf?.server || conf;
        normalized[serverId] = {
          headerName: serverConf?.headerName || 'authorization',
          secret: serverConf?.secret || ''
        };
      });
      return normalized;
    } catch {
      return {};
    }
  });

  const mcpRegistry = context?.mcpRegistry;

  const persistConfigs = useCallback((next: Record<string, MCPServerConfig>) => {
    setConfigs(next);
    localStorage.setItem(MCP_SERVER_CONFIG_KEY, JSON.stringify(next));
  }, []);

  const setConfigField = useCallback((serverId: string, field: keyof MCPServerConfig, value: string) => {
    const old = configs[serverId] || { headerName: 'authorization', secret: '' };
    persistConfigs({
      ...configs,
      [serverId]: {
        ...old,
        [field]: value
      }
    });
  }, [configs, persistConfigs]);

  const applyServerAuth = useCallback((serverId: string) => {
    const conf = configs[serverId];
    if (!mcpRegistry) return;
    if (!conf?.secret) {
      mcpRegistry.setServerAuthHeaders?.(serverId, {});
      return;
    }
    let headerName = (conf.headerName || 'authorization').trim();
    if (/^apikey$/i.test(headerName) || /^x-apikey$/i.test(headerName)) {
      headerName = 'x-api-key';
    }
    let headerValue = conf.secret.trim();
    if (headerName.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(headerValue)) {
      headerValue = `Bearer ${headerValue}`;
    }
    mcpRegistry.setServerAuthHeaders?.(serverId, {
      [headerName]: headerValue
    });
  }, [configs, mcpRegistry]);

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
      const list = await mcpRegistry.client.listServers();
      setServers(list || []);
      if ((list || []).length > 0) {
        setActiveServerId((old: string) => old || list[0].id);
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
      return;
    }
    setLoadingTools(true);
    setError('');
    try {
      applyServerAuth(serverId);
      const list = await mcpRegistry.listTools(serverId);
      setTools(list || []);
      setServerStatus((old) => ({
        ...old,
        [serverId]: { type: 'success', message: `Loaded ${list?.length || 0} tool(s).` }
      }));
    } catch (e: any) {
      setError(e?.message || 'Failed to load MCP tools');
      setTools([]);
      setServerStatus((old) => ({
        ...old,
        [serverId]: { type: 'error', message: e?.message || 'Failed to load MCP tools.' }
      }));
    } finally {
      setLoadingTools(false);
    }
  }, [mcpRegistry, applyServerAuth]);

  useEffect(() => {
    if (open) {
      loadServers();
    }
  }, [open, loadServers]);

  useEffect(() => {
    if (!open || !activeServerId) return;
    loadToolsByServer(activeServerId);
  }, [open, activeServerId, loadToolsByServer]);

  const activeServer = useMemo(() => {
    return servers.find((s) => s.id === activeServerId) || null;
  }, [servers, activeServerId]);

  const serverTags = useMemo(() => {
    const tags = new Set<string>();
    servers.forEach((s) => tags.add(s.tag || 'default'));
    return ['all', ...Array.from(tags)];
  }, [servers]);

  const visibleServers = useMemo(() => {
    if (activeTag === 'all') return servers;
    return servers.filter((s) => (s.tag || 'default') === activeTag);
  }, [servers, activeTag]);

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
      return;
    }
    const exists = visibleServers.some((s) => s.id === activeServerId);
    if (!exists) {
      setActiveServerId(visibleServers[0].id);
    }
  }, [open, visibleServers, activeServerId]);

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
      const list = await mcpRegistry.client.listTools(serverId, mcpRegistry.getServerAuthHeaders(serverId));
      if (activeServerId === serverId) {
        setTools(list || []);
      }
      await mcpRegistry.listTools(serverId);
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

  const renderServerConfig = useCallback((server: any) => {
    const serverId = server.id;
    const headerName = (configs[serverId]?.headerName || 'authorization').trim();
    const isCustom = (() => {
      const n = headerName.toLowerCase();
      return n !== 'authorization' && n !== 'x-api-key' && n !== 'apikey' && n !== 'x-apikey';
    })();

    return (
      <div className="p-2 border-t space-y-2" onClick={(e) => e.stopPropagation()}>
        <div>
          <div className="text-xs mb-1 text-gray-500">Auth Type</div>
          <select
            className="w-full h-8 px-2 rounded-md border border-input bg-background text-xs"
            value={isCustom ? 'custom' : (headerName.toLowerCase() === 'authorization' ? 'authorization' : 'x-api-key')}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'authorization') {
                setConfigField(serverId, 'headerName', 'authorization');
                return;
              }
              if (value === 'x-api-key') {
                setConfigField(serverId, 'headerName', 'x-api-key');
                return;
              }
              if (value === 'custom' && !isCustom) {
                setConfigField(serverId, 'headerName', 'x-custom-auth');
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
              onChange={(e) => setConfigField(serverId, 'headerName', e.target.value)}
              placeholder="authorization / x-api-key / apikey"
            />
          </div>
        )}

        <div>
          <div className="text-xs mb-1 text-gray-500">Secret / API Key</div>
          <Input
            className="h-8 text-xs"
            type="password"
            value={configs[serverId]?.secret || ''}
            onChange={(e) => setConfigField(serverId, 'secret', e.target.value)}
            placeholder="Enter key"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <UIButton
            className="h-7 text-xs"
            onClick={async () => {
              applyServerAuth(serverId);
              setServerStatus((old) => ({
                ...old,
                [serverId]: { type: 'success', message: 'Credential saved. Loading tools...' }
              }));
              await loadToolsByServer(serverId);
            }}
          >
            Save
          </UIButton>
          <UIButton
            className="h-7 text-xs"
            variant="outline"
            onClick={() => onTestSecret(serverId)}
            disabled={testingServerId === serverId}
          >
            {testingServerId === serverId ? 'Testing...' : 'Test Key & Load Tools'}
          </UIButton>
          <UIButton
            className="h-7 text-xs"
            variant="outline"
            onClick={() => loadToolsByServer(serverId)}
            disabled={loadingTools}
          >
            {loadingTools ? 'Loading...' : 'Reload Tools'}
          </UIButton>
        </div>

        {serverStatus[serverId] && (
          <div className={`text-xs ${serverStatus[serverId]?.type === 'error' ? 'text-red-500' : 'text-green-600'}`}>
            {serverStatus[serverId]?.message}
          </div>
        )}
      </div>
    );
  }, [configs, setConfigField, applyServerAuth, loadToolsByServer, onTestSecret, testingServerId, loadingTools, serverStatus]);

  return (
    <>
      <div
        className='flex flex-row items-center rounded-full bg-white gap-1 shadow-sm px-2 py-1 cursor-pointer'
        onClick={() => setOpen(true)}
        title='MCP Tools'
      >
        <Cable className='h-4 w-4 text-gray-600' />
        <span className='text-xs text-gray-500 font-medium'>MCP</span>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='max-w-5xl w-[96vw] max-h-[88vh] overflow-hidden p-4'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Wrench className='h-4 w-4' />
              MCP Server Manager
            </DialogTitle>
          </DialogHeader>

          <div className='flex flex-col lg:flex-row gap-3 h-[72vh] min-h-0'>
            <div className='w-full lg:w-[32%] border rounded-md overflow-hidden flex flex-col min-h-[220px] lg:min-h-0'>
              <div className='flex-1 overflow-auto'>
                {!loadingServers && !error && serverTags.length > 1 && (
                  <div className='p-2 border-b flex gap-2 flex-wrap'>
                    {serverTags.map((tag) => (
                      <button
                        key={tag}
                        className={`px-2 py-1 rounded text-xs border ${activeTag === tag ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                        onClick={() => setActiveTag(tag)}
                      >
                        {tag === 'all' ? '全部' : tag}
                      </button>
                    ))}
                  </div>
                )}
                {loadingServers && (
                  <div className='p-3 text-sm text-gray-500 flex items-center gap-2'>
                    <Loader2 className='h-4 w-4 animate-spin' />
                    Loading servers...
                  </div>
                )}
                {!loadingServers && error && <div className='p-3 text-sm text-red-500'>{error}</div>}
                {!loadingServers && !error && visibleServers.length === 0 && (
                  <div className='p-3 text-sm text-gray-500'>No MCP servers found.</div>
                )}
                {visibleServers.map((server) => (
                  <div key={server.id}>
                    <div
                      className={`w-full text-left p-3 border-b hover:bg-gray-50 cursor-pointer ${server.id === activeServerId ? 'bg-gray-50' : ''}`}
                      onClick={() => setActiveServerId(server.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <div className='text-sm font-medium truncate'>{server.name}</div>
                          <div className='text-xs text-gray-500 mt-1 line-clamp-2'>{server.description || '-'}</div>
                        </div>
                        <button
                          className="ml-2 p-1 rounded hover:bg-gray-200 flex-shrink-0"
                          onClick={(e) => toggleSettings(server.id, e)}
                          title="Server Settings"
                        >
                          <Settings2 className="h-4 w-4 text-gray-500" />
                        </button>
                      </div>
                    </div>
                    {expandedSettings.has(server.id) && renderServerConfig(server)}
                  </div>
                ))}
              </div>
            </div>

            <div className='flex-1 border rounded-md overflow-hidden flex flex-col min-h-[280px]'>
              {!activeServer && <div className='text-sm text-gray-500 p-3'>Select a server to view tools.</div>}
              {activeServer && (
                <div className='p-3 min-h-0 flex-1 overflow-auto'>
                  <div className='text-sm font-medium mb-2'>Tools ({tools.length})</div>
                  {loadingTools && (
                    <div className='text-sm text-gray-500 flex items-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      Loading tools...
                    </div>
                  )}
                  {!loadingTools && tools.length === 0 && (
                    <div className='text-sm text-gray-500'>No tools loaded for this server.</div>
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
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default MCPManagerAction;
