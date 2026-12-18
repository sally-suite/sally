import React, { useState, useCallback } from 'react';
import { X, Cable, Plus, FileJson, Loader2, Trash2, Globe, AlertTriangle } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Input } from 'chat-list/components/ui/input';
import { Textarea } from 'chat-list/components/ui/textarea';
import { parseMcpImportText, type McpImportItem } from 'chat-list/components/mcp-manager/mcp-config-import';
import type { McpPanelController, McpNewServerForm } from './use-mcp-panel';

interface McpPanelSidebarProps {
    panel: McpPanelController;
    onClose: () => void;
}

const EMPTY_ADD_FORM: McpNewServerForm = {
    name: '',
    url: '',
    description: '',
    tag: '',
    authHeaderName: 'authorization',
    authSecret: '',
};

export default function McpPanelSidebar(props: McpPanelSidebarProps) {
    const { panel, onClose } = props;
    const { t } = useTranslation('base');

    const [addOpen, setAddOpen] = useState(false);
    const [addForm, setAddForm] = useState<McpNewServerForm>(EMPTY_ADD_FORM);
    const [adding, setAdding] = useState(false);
    const [addError, setAddError] = useState('');

    const [importOpen, setImportOpen] = useState(false);
    const [importText, setImportText] = useState('');
    const [importError, setImportError] = useState('');
    const [importItems, setImportItems] = useState<McpImportItem[] | null>(null);
    const [importSkippedStdio, setImportSkippedStdio] = useState<string[]>([]);
    const [importChecked, setImportChecked] = useState<Record<string, boolean>>({});
    const [importing, setImporting] = useState(false);

    const openAddDialog = useCallback(() => {
        setAddForm(EMPTY_ADD_FORM);
        setAddError('');
        setAddOpen(true);
    }, []);

    const openImportDialog = useCallback(() => {
        setImportText('');
        setImportError('');
        setImportItems(null);
        setImportSkippedStdio([]);
        setImportChecked({});
        setImportOpen(true);
    }, []);

    const onImportParse = useCallback(() => {
        setImportError('');
        setImportItems(null);
        setImportSkippedStdio([]);
        setImportChecked({});
        try {
            const { items, skippedStdio } = parseMcpImportText(importText);
            const userByName = new Map(
                panel.servers.filter((s) => s.source === 'user').map((s) => [s.name, s.id])
            );
            const prepared = items.map((item) => {
                const existingUserServerId = userByName.get(item.name);
                return existingUserServerId ? { ...item, existingUserServerId } : item;
            });
            const checked: Record<string, boolean> = {};
            for (const item of prepared) {
                checked[item.name] = true;
            }
            setImportChecked(checked);
            setImportItems(prepared);
            setImportSkippedStdio(skippedStdio);
        } catch (e: any) {
            const code = e?.message;
            const map: Record<string, string> = {
                parse_failed: t('mcp.import_parse_failed', 'Invalid JSON'),
                no_mcp_servers: t('mcp.import_no_servers', 'No mcpServers object found'),
                no_import_items: t('mcp.import_no_items', 'No URL-based servers to import'),
            };
            setImportError(map[code] || code || 'Import failed');
        }
    }, [importText, panel.servers, t]);

    const onImportSubmit = useCallback(async () => {
        if (!importItems) return;
        setImporting(true);
        setImportError('');
        try {
            const ok = await panel.submitImport(importItems, importChecked);
            if (ok) {
                setImportOpen(false);
            } else {
                setImportError(t('mcp.import_select_one', 'Select at least one server'));
            }
        } finally {
            setImporting(false);
        }
    }, [importItems, importChecked, panel, t]);

    const handleAddSubmit = useCallback(async () => {
        if (!addForm.name.trim() || !addForm.url.trim()) return;
        setAdding(true);
        setAddError('');
        try {
            const ok = await panel.submitAddServer(addForm);
            if (ok) {
                setAddOpen(false);
            } else {
                setAddError(panel.error || t('common.error', 'Error'));
            }
        } finally {
            setAdding(false);
        }
    }, [addForm, panel, t]);

    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-border bg-white dark:bg-card overflow-hidden">
            <div className="h-full flex flex-col overflow-hidden">
                {/* Header bar — matches skills-panel/sidebar pattern */}
                <div className="flex items-center border-b dark:border-border shrink-0 h-8 px-1">
                    <div className="flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-primary">
                        <Cable className="h-3.5 w-3.5" />
                        {t('mcp.label', 'Connectors')}
                    </div>
                    <div className="ml-auto flex items-center gap-0.5 mr-1">
                        <button
                            onClick={openImportDialog}
                            className="p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0 hover:bg-gray-200 dark:hover:bg-accent"
                            title={t('mcp.import_config', 'Import config')}
                        >
                            <FileJson className="h-4 w-4" />
                        </button>
                        <button
                            onClick={openAddDialog}
                            className="p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0 hover:bg-gray-200 dark:hover:bg-accent"
                            title={t('mcp.add_server', 'Add Server')}
                        >
                            <Plus className="h-4 w-4" />
                        </button>
                        <button
                            onClick={onClose}
                            className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                            title={t('common.close', 'Close')}
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Tag filter */}
                {!panel.loadingServers && !panel.error && panel.serverTags.length > 1 && (
                    <div className="px-2 py-2 flex gap-1.5 flex-wrap border-b dark:border-border shrink-0">
                        {panel.serverTags.map((tag) => (
                            <button
                                key={tag}
                                className={cn(
                                    'px-2 py-0.5 rounded text-xs border transition-colors',
                                    panel.activeTag === tag
                                        ? 'bg-gray-900 text-white border-gray-900 dark:bg-accent dark:text-foreground dark:border-border'
                                        : 'bg-white dark:bg-card text-gray-600 dark:text-muted-foreground border-gray-200 dark:border-border hover:bg-gray-50 dark:hover:bg-accent'
                                )}
                                onClick={() => panel.setActiveTag(tag)}
                            >
                                {tag === 'all' ? t('common.all', 'All') : tag}
                            </button>
                        ))}
                    </div>
                )}

                {/* Server list */}
                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                    {panel.loadingServers && (
                        <div className='p-3 text-sm text-gray-500 dark:text-muted-foreground flex items-center gap-2'>
                            <Loader2 className='h-4 w-4 animate-spin' />
                            {t('mcp.loading_servers', 'Loading servers...')}
                        </div>
                    )}
                    {!panel.loadingServers && panel.error && (
                        <div className='p-3 text-sm text-red-500'>{panel.error}</div>
                    )}
                    {!panel.loadingServers && !panel.error && panel.visibleServers.length === 0 && (
                        <div className='p-3 text-sm text-gray-500 dark:text-muted-foreground'>
                            {t('mcp.no_servers_found', 'No MCP servers found.')}
                        </div>
                    )}
                    {panel.visibleServers.map((server) => {
                        const selected = server.id === panel.activeServerId;
                        const form = panel.authForms[server.id];
                        return (
                            <div
                                key={server.id}
                                className={cn(
                                    'overflow-hidden rounded-xl border bg-white dark:bg-card transition cursor-pointer',
                                    selected
                                        ? 'border-primary/60 bg-primary/10 ring-1 ring-primary/20'
                                        : 'border-gray-200 dark:border-border hover:border-gray-300 dark:hover:border-border'
                                )}
                                onClick={() => panel.selectServer(server.id)}
                            >
                                <div className="p-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className='text-sm font-semibold truncate dark:text-foreground'>{server.name}</span>
                                                {server.source === 'user' && (
                                                    <span className='text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex-shrink-0'>User</span>
                                                )}
                                                {!server.locale ? (
                                                    <span className='text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-background text-gray-500 dark:text-muted-foreground flex-shrink-0 flex items-center gap-0.5'>
                                                        <Globe className='h-2.5 w-2.5' />Global
                                                    </span>
                                                ) : (
                                                    <span className='text-[10px] px-1.5 py-0.5 rounded-full bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 flex-shrink-0'>{server.locale}</span>
                                                )}
                                            </div>
                                            <div className='text-xs text-gray-600 dark:text-muted-foreground mt-1.5 line-clamp-2'>{server.description || '-'}</div>
                                            {server.source === 'user' && (
                                                <div className='text-[10px] text-gray-500 dark:text-muted-foreground mt-1.5 truncate'>{server.url || server.id}</div>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-0.5 flex-shrink-0">
                                            {server.source === 'user' && (
                                                <button
                                                    className='p-1 rounded text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30'
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        panel.removeServer(server.id);
                                                    }}
                                                    title={t('mcp.remove_server', 'Remove server')}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                            {(server.authRequired || server.source === 'user') && !form?.secret && (
                                                <span
                                                    className="text-amber-500 flex-shrink-0 p-1"
                                                    title={t('mcp.auth_required_tooltip', 'Authentication required. Click settings to configure.')}
                                                >
                                                    <AlertTriangle className="h-3.5 w-3.5" />
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Add server dialog */}
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogContent className='max-w-md dark:bg-card dark:border-border' onClick={(e) => e.stopPropagation()}>
                    <DialogHeader>
                        <DialogTitle>{t('mcp.add_mcp_server', 'Add MCP Server')}</DialogTitle>
                        <DialogDescription>{t('mcp.add_dialog_desc', 'Configure connection and optional API key in one step.')}</DialogDescription>
                    </DialogHeader>
                    <div className='space-y-3'>
                        <Input
                            className='h-9 text-sm'
                            placeholder={t('mcp.server_name', 'Server name *')}
                            value={addForm.name}
                            onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))}
                        />
                        <Input
                            className='h-9 text-sm'
                            placeholder={t('mcp.server_url', 'Server URL * (e.g. https://example.com/mcp)')}
                            value={addForm.url}
                            onChange={(e) => setAddForm((f) => ({ ...f, url: e.target.value }))}
                        />
                        <Input
                            className='h-9 text-sm'
                            placeholder={t('mcp.server_description_optional', 'Description (optional)')}
                            value={addForm.description || ''}
                            onChange={(e) => setAddForm((f) => ({ ...f, description: e.target.value }))}
                        />
                        <Input
                            className='h-9 text-sm'
                            placeholder={t('mcp.server_tag_optional', 'Tag (optional)')}
                            value={addForm.tag || ''}
                            onChange={(e) => setAddForm((f) => ({ ...f, tag: e.target.value }))}
                        />
                        <div className='rounded-md border dark:border-border p-3 space-y-2'>
                            <div className='text-xs font-medium text-gray-700 dark:text-foreground'>
                                {t('mcp.auth_optional_section', 'Authentication (optional)')}
                            </div>
                            <select
                                className='w-full h-8 px-2 rounded-md border border-input dark:border-border bg-background dark:bg-card text-xs'
                                value={
                                    (() => {
                                        const n = (addForm.authHeaderName || '').toLowerCase();
                                        if (n === 'authorization') return 'authorization';
                                        if (n === 'x-api-key' || n === 'apikey' || n === 'x-apikey') return 'x-api-key';
                                        return 'custom';
                                    })()
                                }
                                onChange={(e) => {
                                    const value = e.target.value;
                                    if (value === 'authorization') setAddForm((f) => ({ ...f, authHeaderName: 'authorization' }));
                                    else if (value === 'x-api-key') setAddForm((f) => ({ ...f, authHeaderName: 'x-api-key' }));
                                    else setAddForm((f) => ({ ...f, authHeaderName: 'x-custom-auth' }));
                                }}
                            >
                                <option value='authorization'>Authorization (Bearer)</option>
                                <option value='x-api-key'>x-api-key</option>
                                <option value='custom'>Custom Header</option>
                            </select>
                            {(() => {
                                const n = (addForm.authHeaderName || '').toLowerCase();
                                const isCustom = n !== 'authorization' && n !== 'x-api-key' && n !== 'apikey' && n !== 'x-apikey';
                                if (!isCustom) return null;
                                return (
                                    <Input
                                        className='h-8 text-xs'
                                        value={addForm.authHeaderName}
                                        onChange={(e) => setAddForm((f) => ({ ...f, authHeaderName: e.target.value }))}
                                        placeholder={t('mcp.auth_placeholder', 'authorization / x-api-key / apikey')}
                                    />
                                );
                            })()}
                            <Input
                                className='h-8 text-xs'
                                type='password'
                                value={addForm.authSecret}
                                onChange={(e) => setAddForm((f) => ({ ...f, authSecret: e.target.value }))}
                                placeholder={t('mcp.enter_key', 'Enter key')}
                            />
                        </div>
                        {addError && <p className='text-sm text-red-500'>{addError}</p>}
                    </div>
                    <DialogFooter className='gap-2 sm:gap-0'>
                        <Button variant='outline' onClick={() => setAddOpen(false)}>
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button
                            onClick={handleAddSubmit}
                            disabled={adding || !addForm.name.trim() || !addForm.url.trim()}
                        >
                            {adding ? t('mcp.adding', 'Adding...') : t('common.confirm', 'Confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Import config dialog */}
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
                <DialogContent className='max-w-lg max-h-[85vh] overflow-y-auto dark:bg-card dark:border-border' onClick={(e) => e.stopPropagation()}>
                    <DialogHeader>
                        <DialogTitle>{t('mcp.import_title', 'Import MCP config')}</DialogTitle>
                        <DialogDescription>{t('mcp.import_desc', 'Paste JSON from Cursor or Claude Desktop (mcpServers).')}</DialogDescription>
                    </DialogHeader>
                    <Textarea
                        className='min-h-[140px] font-mono text-xs'
                        placeholder={t('mcp.import_placeholder', '{\n  "mcpServers": { ... }\n}')}
                        value={importText}
                        onChange={(e) => setImportText(e.target.value)}
                    />
                    {importSkippedStdio.length > 0 && (
                        <p className='text-xs text-amber-700 dark:text-amber-400'>
                            {t('mcp.import_stdio_skipped', 'stdio servers are not supported on desktop and were skipped: {{names}}', {
                                names: importSkippedStdio.join(', '),
                            })}
                        </p>
                    )}
                    {importError && <p className='text-sm text-red-500'>{importError}</p>}
                    {importItems && importItems.length > 0 && (
                        <div className='rounded-md border dark:border-border divide-y dark:divide-border max-h-[200px] overflow-y-auto'>
                            {importItems.map((item) => (
                                <label key={item.name} className='flex items-start gap-2 p-2 text-xs cursor-pointer hover:bg-gray-50 dark:hover:bg-card'>
                                    <input
                                        type='checkbox'
                                        className='mt-0.5'
                                        checked={importChecked[item.name] ?? false}
                                        onChange={(e) => setImportChecked((prev) => ({ ...prev, [item.name]: e.target.checked }))}
                                    />
                                    <div className='flex-1 min-w-0'>
                                        <div className='font-medium dark:text-foreground'>{item.name}</div>
                                        <div className='truncate text-gray-500 dark:text-muted-foreground'>{item.url}</div>
                                        <div className='flex gap-2 mt-1 flex-wrap'>
                                            {item.authHeaders && Object.keys(item.authHeaders).length > 0 && (
                                                <span className='text-green-700 dark:text-green-400'>{t('mcp.import_has_auth', 'Auth')}</span>
                                            )}
                                            {item.existingUserServerId && (
                                                <span className='text-amber-600 dark:text-amber-400'>{t('mcp.import_exists', 'Will replace existing')}</span>
                                            )}
                                        </div>
                                    </div>
                                </label>
                            ))}
                        </div>
                    )}
                    <DialogFooter className='gap-2 sm:gap-0 flex-wrap'>
                        <Button variant='outline' onClick={() => setImportOpen(false)}>
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button type='button' variant='secondary' onClick={onImportParse} disabled={!importText.trim()}>
                            {t('mcp.import_parse', 'Parse')}
                        </Button>
                        <Button
                            type='button'
                            onClick={onImportSubmit}
                            disabled={importing || !importItems || importItems.length === 0}
                        >
                            {importing ? t('mcp.importing', 'Importing...') : t('mcp.import_submit', 'Import selected')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
