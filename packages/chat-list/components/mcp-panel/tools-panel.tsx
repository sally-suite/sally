import React, { useEffect, useState } from 'react';
import { Cable, Loader2, Settings2, AlertTriangle, Wrench, Trash2, RefreshCw } from 'lucide-react';
import { Button as UIButton } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { openUrl } from 'chat-list/utils/common';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import type { McpPanelController } from './use-mcp-panel';

interface McpToolsPanelProps {
    panel: McpPanelController;
}

/**
 * Right column of the `/mcp` workspace: selected server credentials + tool list.
 */
export default function McpToolsPanel(props: McpToolsPanelProps) {
    const { panel } = props;
    const { t } = useTranslation('base');
    const server = panel.activeServer;

    // Credential form is folded by default once a secret is stored.
    const [authOpen, setAuthOpen] = useState(false);
    useEffect(() => {
        if (!server) {
            setAuthOpen(false);
            return;
        }
        const form = panel.authForms[server.id];
        setAuthOpen(!!(server.authRequired || server.source === 'user') && !form?.secret);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [server?.id]);

    if (!server) {
        return (
            <div className="h-full w-full bg-gray-50/60 dark:bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-2 text-gray-400 dark:text-muted-foreground">
                    <Cable className="h-8 w-8" />
                    <span className="text-sm">{t('mcp.select_server_view_tools', 'Select a server to view tools.')}</span>
                </div>
            </div>
        );
    }

    const serverId = server.id;
    const form = panel.authForms[serverId] || { headerName: 'authorization', secret: '' };
    const headerName = form.headerName;
    const isCustomHeader = (() => {
        const n = headerName.toLowerCase();
        return n !== 'authorization' && n !== 'x-api-key' && n !== 'apikey' && n !== 'x-apikey';
    })();
    const status = panel.serverStatus[serverId];

    return (
        <div className="h-full w-full bg-gray-50/60 dark:bg-background overflow-y-auto">
            <div className="max-w-3xl mx-auto px-4 py-4 space-y-3">
                {/* Server header */}
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-card border border-gray-200 dark:border-border rounded-xl px-4 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                        <Cable className="h-4 w-4 text-gray-500 dark:text-muted-foreground flex-shrink-0" />
                        <span className="text-sm font-semibold truncate dark:text-foreground">{server.name}</span>
                        {server.source === 'user' && (
                            <span className='text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex-shrink-0'>User</span>
                        )}
                        {server.source === 'user' && (
                            <button
                                className='p-1 rounded text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 flex-shrink-0'
                                onClick={() => panel.removeServer(serverId)}
                                title={t('mcp.remove_server', 'Remove server')}
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                    {(server.authRequired || server.source === 'user') && (
                        <UIButton
                            variant='ghost'
                            size='sm'
                            className='gap-1.5 text-gray-500 dark:text-muted-foreground flex-shrink-0'
                            onClick={() => setAuthOpen((v) => !v)}
                        >
                            <Settings2 className="h-3.5 w-3.5" />
                            {t('mcp.server_settings', 'Server Settings')}
                        </UIButton>
                    )}
                </div>

                {/* Auth required warning */}
                {server.authRequired && !form.secret && !authOpen && (
                    <div className="flex items-start gap-1.5 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs">
                        <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
                        <div>
                            {t('mcp.auth_required_warning', 'This server requires authentication. Please set your API key below.')}
                            {server.authWebsite && (
                                <span
                                    className="block mt-0.5 text-blue-600 underline hover:text-blue-800 cursor-pointer"
                                    onClick={() => openUrl(server.authWebsite)}
                                >
                                    {t('mcp.get_api_key', 'Get API key')} →
                                </span>
                            )}
                            <span
                                className="block mt-0.5 font-medium cursor-pointer hover:underline"
                                onClick={() => setAuthOpen(true)}
                            >
                                {t('mcp.server_settings', 'Server Settings')} →
                            </span>
                        </div>
                    </div>
                )}

                {/* Credential form */}
                {authOpen && (server.authRequired || server.source === 'user') && (
                    <div className="bg-white dark:bg-card border border-gray-200 dark:border-border rounded-xl p-4 space-y-3">
                        <div>
                            <div className="text-xs mb-1 text-gray-500 dark:text-muted-foreground">Auth Type</div>
                            <select
                                className="w-full h-8 px-2 rounded-md border border-input dark:border-border bg-background dark:bg-card text-xs dark:text-foreground"
                                value={isCustomHeader ? 'custom' : (headerName.toLowerCase() === 'authorization' ? 'authorization' : 'x-api-key')}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    if (value === 'authorization') {
                                        panel.setAuthFormField(serverId, 'headerName', 'authorization');
                                        return;
                                    }
                                    if (value === 'x-api-key') {
                                        panel.setAuthFormField(serverId, 'headerName', 'x-api-key');
                                        return;
                                    }
                                    if (value === 'custom' && !isCustomHeader) {
                                        panel.setAuthFormField(serverId, 'headerName', 'x-custom-auth');
                                    }
                                }}
                            >
                                <option value='authorization'>Authorization (Bearer)</option>
                                <option value='x-api-key'>x-api-key</option>
                                <option value='custom'>Custom Header</option>
                            </select>
                        </div>

                        {isCustomHeader && (
                            <div>
                                <div className="text-xs mb-1 text-gray-500 dark:text-muted-foreground">Custom Header Name</div>
                                <Input
                                    className="h-8 text-xs"
                                    value={headerName}
                                    onChange={(e) => panel.setAuthFormField(serverId, 'headerName', e.target.value)}
                                    placeholder="authorization / x-api-key / apikey"
                                />
                            </div>
                        )}

                        <div>
                            <div className="text-xs mb-1 text-gray-500 dark:text-muted-foreground">Secret / API Key</div>
                            <Input
                                className="h-8 text-xs"
                                type="password"
                                value={form.secret}
                                onChange={(e) => panel.setAuthFormField(serverId, 'secret', e.target.value)}
                                placeholder="Enter key"
                            />
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                            <UIButton
                                className="h-7 text-xs"
                                onClick={() => panel.saveAuth(serverId)}
                            >
                                {t('common.save', 'Save')}
                            </UIButton>
                            <UIButton
                                className="h-7 text-xs"
                                variant="outline"
                                onClick={() => panel.testAuth(serverId)}
                                disabled={panel.testingServerId === serverId}
                            >
                                {panel.testingServerId === serverId
                                    ? t('common.loading', 'Testing...')
                                    : t('mcp.test_key_load_tools', 'Test Key & Load Tools')}
                            </UIButton>
                        </div>

                        {status && (
                            <div className={cn('text-xs', status?.type === 'error' ? 'text-red-500' : 'text-green-600')}>
                                {status?.message}
                            </div>
                        )}
                    </div>
                )}

                {/* Tools */}
                <div className="bg-white dark:bg-card border border-gray-200 dark:border-border rounded-xl overflow-hidden">
                    <div className="flex items-center gap-2 px-4 py-2.5 border-b border-gray-100 dark:border-border">
                        <Wrench className="h-3.5 w-3.5 text-gray-500 dark:text-muted-foreground" />
                        <span className="text-sm font-medium dark:text-foreground">
                            {t('common.tools', 'Tools')} ({panel.tools.length})
                        </span>
                        <button
                            className="ml-auto p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-foreground hover:bg-gray-100 dark:hover:bg-accent"
                            onClick={() => panel.selectServer(serverId)}
                            title={t('mcp.reload_tools', 'Reload Tools')}
                        >
                            <RefreshCw className={cn('h-3.5 w-3.5', panel.loadingTools && 'animate-spin')} />
                        </button>
                    </div>
                    <div className="p-3">
                        {panel.loadingTools && (
                            <div className='text-sm text-gray-500 dark:text-muted-foreground flex items-center gap-2 py-1'>
                                <Loader2 className='h-4 w-4 animate-spin' />
                                {t('mcp.loading_tools', 'Loading tools...')}
                            </div>
                        )}
                        {!panel.loadingTools && panel.tools.length === 0 && (
                            <div className='text-sm text-gray-500 dark:text-muted-foreground py-1'>
                                {t('mcp.no_tools_loaded', 'No tools loaded for this server.')}
                            </div>
                        )}
                        {!panel.loadingTools && panel.tools.length > 0 && (
                            <div className='space-y-2'>
                                {panel.tools.map((tool) => (
                                    <div key={`${tool.serverId}:${tool.name}`} className='border border-gray-100 dark:border-border rounded-lg p-2.5 hover:bg-gray-50 dark:hover:bg-accent/50 transition-colors'>
                                        <div className='text-sm font-medium dark:text-foreground font-mono'>{tool.name}</div>
                                        <div className='text-xs text-gray-500 dark:text-muted-foreground mt-1'>{tool.description || '-'}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
