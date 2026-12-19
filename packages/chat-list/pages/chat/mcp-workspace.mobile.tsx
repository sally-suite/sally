import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Cable, ChevronLeft, ChevronRight, Globe, Loader2, Trash2 } from 'lucide-react';
import { openUrl } from 'chat-list/utils/common';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { cn } from 'chat-list/lib/utils';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import { useMcpPanel } from 'chat-list/components/mcp-panel/use-mcp-panel';

/**
 * Mobile `/mcp` page: full-screen connector list with a drill-down credential
 * view. No tool list on mobile — selecting a server only opens its settings
 * (see mcp-workspace.tsx + mcp-panel/tools-panel.tsx on desktop).
 */
export default function McpWorkspace() {
    const { t } = useTranslation(['base']);
    const navigate = useNavigate();
    const currentProject = useProjectStore((s) => s.currentProject);
    const projectHome = chatHomePathForProject(currentProject || { id: 0, backend: 'local' });
    // autoSelect: false — skip fetching tools for the first server on open.
    const panel = useMcpPanel({ autoSelect: false });

    // Drill-down: tapped server id (null = list view).
    const [detailId, setDetailId] = useState<string | null>(null);

    const backHome = useCallback(() => navigate(projectHome), [navigate, projectHome]);

    const detailServer = useMemo(
        () => panel.servers.find((s) => s.id === detailId) || null,
        [panel.servers, detailId],
    );

    return (
        <div className="flex h-full w-full flex-col overflow-hidden bg-white dark:bg-card">
            {detailServer ? (
                <ServerDetail
                    key={detailServer.id}
                    server={detailServer}
                    panel={panel}
                    onBack={() => setDetailId(null)}
                />
            ) : (
                <>
                    {/* Header: back + title */}
                    <div className="flex shrink-0 items-center gap-1 border-b border-gray-200 px-2 py-2 dark:border-border">
                        <button
                            type="button"
                            onClick={backHome}
                            aria-label={t('base:common.close', 'Close')}
                            className="-ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 active:bg-gray-200 dark:text-foreground dark:active:bg-accent"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-foreground">
                            <Cable size={16} className="text-primary" />
                            <span className="truncate">{t('base:mcp.label', 'Connectors')}</span>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto">
                        {/* Tag filter */}
                        {!panel.loadingServers && !panel.error && panel.serverTags.length > 1 && (
                            <div className="flex flex-wrap gap-1.5 border-b border-gray-100 px-3 py-2 dark:border-border/60">
                                {panel.serverTags.map((tag) => (
                                    <button
                                        key={tag}
                                        type="button"
                                        className={cn(
                                            'rounded-full border px-2.5 py-1 text-xs transition-colors',
                                            panel.activeTag === tag
                                                ? 'border-gray-900 bg-gray-900 text-white dark:bg-accent dark:text-foreground dark:border-border'
                                                : 'border-gray-200 bg-white text-gray-600 active:bg-gray-100 dark:border-border dark:bg-card dark:text-muted-foreground dark:active:bg-accent',
                                        )}
                                        onClick={() => panel.setActiveTag(tag)}
                                    >
                                        {tag === 'all' ? t('base:common.all', 'All') : tag}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Server list */}
                        {panel.loadingServers && (
                            <div className="flex items-center gap-2 px-4 py-6 text-sm text-gray-500 dark:text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                {t('base:mcp.loading_servers', 'Loading servers...')}
                            </div>
                        )}
                        {!panel.loadingServers && panel.error && (
                            <div className="px-4 py-6 text-sm text-red-500">{panel.error}</div>
                        )}
                        {!panel.loadingServers && !panel.error && panel.visibleServers.length === 0 && (
                            <div className="px-4 py-6 text-sm text-gray-500 dark:text-muted-foreground">
                                {t('base:mcp.no_servers_found', 'No MCP servers found.')}
                            </div>
                        )}
                        {panel.visibleServers.map((server) => {
                            const form = panel.authForms[server.id];
                            const needsAuth = (server.authRequired || server.source === 'user') && !form?.secret;
                            return (
                                <button
                                    key={server.id}
                                    type="button"
                                    onClick={() => setDetailId(server.id)}
                                    className="flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3 text-left transition-colors active:bg-gray-100 dark:border-border/60 dark:active:bg-accent"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="truncate text-sm font-medium text-gray-900 dark:text-foreground">{server.name}</span>
                                            {server.source === 'user' && (
                                                <span className='rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'>User</span>
                                            )}
                                            {!server.locale ? (
                                                <span className='flex items-center gap-0.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500 dark:bg-background dark:text-muted-foreground'>
                                                    <Globe className="h-2.5 w-2.5" />Global
                                                </span>
                                            ) : (
                                                <span className='rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] text-green-700 dark:bg-green-900/30 dark:text-green-300'>{server.locale}</span>
                                            )}
                                        </div>
                                        <div className="mt-1 line-clamp-2 text-xs text-gray-600 dark:text-muted-foreground">{server.description || '-'}</div>
                                    </div>
                                    {needsAuth && (
                                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                                    )}
                                    <ChevronRight size={16} className="shrink-0 text-gray-400" />
                                </button>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}

interface ServerDetailProps {
    server: any;
    panel: ReturnType<typeof useMcpPanel>;
    onBack: () => void;
}

/** Drill-down view: server info + credential form (no tool list on mobile). */
function ServerDetail({ server, panel, onBack }: ServerDetailProps) {
    const { t } = useTranslation(['base']);
    const serverId: string = server.id;
    const form = panel.authForms[serverId] || { headerName: 'authorization', secret: '' };
    const headerName: string = form.headerName;
    const isCustomHeader = (() => {
        const n = headerName.toLowerCase();
        return n !== 'authorization' && n !== 'x-api-key' && n !== 'apikey' && n !== 'x-apikey';
    })();
    const status = panel.serverStatus[serverId];
    const needsCredential = !!(server.authRequired || server.source === 'user');
    const testing = panel.testingServerId === serverId;

    return (
        <>
            {/* Header: back to list + server name */}
            <div className="flex shrink-0 items-center gap-1 border-b border-gray-200 px-2 py-2 dark:border-border">
                <button
                    type="button"
                    onClick={onBack}
                    aria-label={t('base:common.back', 'Back')}
                    className="-ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 active:bg-gray-200 dark:text-foreground dark:active:bg-accent"
                >
                    <ChevronLeft size={20} />
                </button>
                <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-foreground">
                    <Cable size={16} className="shrink-0 text-primary" />
                    <span className="truncate">{server.name}</span>
                </div>
                {server.source === 'user' && (
                    <button
                        type="button"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-500 active:bg-red-50 dark:active:bg-red-900/30"
                        onClick={() => {
                            panel.removeServer(serverId);
                            onBack();
                        }}
                        aria-label={t('base:mcp.remove_server', 'Remove server')}
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
                {/* Server meta */}
                <div className="mb-3 space-y-1">
                    {server.description && (
                        <div className="text-xs text-gray-600 dark:text-muted-foreground">{server.description}</div>
                    )}
                    {server.source === 'user' && server.url && (
                        <div className="break-all font-mono text-[11px] text-gray-500 dark:text-muted-foreground">{server.url}</div>
                    )}
                </div>

                {needsCredential ? (
                    <>
                        {/* Auth required warning */}
                        {server.authRequired && !form.secret && (
                            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                                <div className="flex items-start gap-1.5">
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                    <span>{t('base:mcp.auth_required_warning', 'This server requires authentication. Please set your API key below.')}</span>
                                </div>
                                {server.authWebsite && (
                                    <span
                                        className="mt-1 block pl-5 text-blue-600 underline dark:text-blue-400"
                                        onClick={() => openUrl(server.authWebsite)}
                                    >
                                        {t('base:mcp.get_api_key', 'Get API key')} →
                                    </span>
                                )}
                            </div>
                        )}

                        {/* Credential form */}
                        <div className="space-y-3 rounded-xl border border-gray-200 p-3 dark:border-border">
                            <div>
                                <div className="mb-1 text-xs text-gray-500 dark:text-muted-foreground">Auth Type</div>
                                <select
                                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs dark:border-border dark:bg-card dark:text-foreground"
                                    value={isCustomHeader ? 'custom' : (headerName.toLowerCase() === 'authorization' ? 'authorization' : 'x-api-key')}
                                    onChange={(e) => {
                                        const value = e.target.value;
                                        if (value === 'authorization') {
                                            panel.setAuthFormField(serverId, 'headerName', 'authorization');
                                        } else if (value === 'x-api-key') {
                                            panel.setAuthFormField(serverId, 'headerName', 'x-api-key');
                                        } else if (!isCustomHeader) {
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
                                    <div className="mb-1 text-xs text-gray-500 dark:text-muted-foreground">
                                        {t('base:mcp.custom_header_name', 'Custom Header Name')}
                                    </div>
                                    <Input
                                        className="h-9 text-xs"
                                        value={headerName}
                                        onChange={(e) => panel.setAuthFormField(serverId, 'headerName', e.target.value)}
                                        placeholder={t('base:mcp.auth_placeholder', 'authorization / x-api-key / apikey')}
                                    />
                                </div>
                            )}

                            <div>
                                <div className="mb-1 text-xs text-gray-500 dark:text-muted-foreground">
                                    {t('base:mcp.secret_or_api_key', 'Secret / API Key')}
                                </div>
                                <Input
                                    className="h-9 text-xs"
                                    type="password"
                                    value={form.secret}
                                    onChange={(e) => panel.setAuthFormField(serverId, 'secret', e.target.value)}
                                    placeholder={t('base:mcp.enter_key', 'Enter key')}
                                />
                            </div>

                            <div className="flex gap-2">
                                <Button
                                    className="h-9 flex-1 text-xs"
                                    onClick={() => panel.saveAuth(serverId)}
                                >
                                    {t('base:common.save', 'Save')}
                                </Button>
                                <Button
                                    className="h-9 flex-1 text-xs"
                                    variant="outline"
                                    onClick={() => panel.testAuth(serverId)}
                                    disabled={testing}
                                >
                                    {testing
                                        ? t('base:common.loading', 'Testing...')
                                        : t('base:mcp.test_key_load_tools', 'Test Key & Load Tools')}
                                </Button>
                            </div>

                            {status && (
                                <div className={cn('text-xs', status?.type === 'error' ? 'text-red-500' : 'text-green-600')}>
                                    {status?.message}
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="rounded-xl border border-gray-200 p-3 text-xs text-gray-500 dark:border-border dark:text-muted-foreground">
                        {t('base:mcp.no_auth_required', 'No credentials required for this server.')}
                    </div>
                )}
            </div>
        </>
    );
}
