import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Plus, RefreshCw, Loader2, Play, Square, Trash2, Pencil, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import {
  fetchMCPServers,
  addMCPServer,
  updateMCPServer,
  startMCPServer,
  stopMCPServer,
  removeMCPServer,
  fetchMCPServerTools,
} from '@/api/admin';
import type { MCPAdminServer, MCPTool } from '@/types';

const TYPE_KEYS: Record<string, string> = {
  builtin: 'typeBuiltin',
};

const SOURCE_KEYS: Record<string, string> = {
  builtin: 'sourceBuiltin',
  user: 'sourceUser',
  config: 'sourceConfig',
};

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'running') return 'default';
  if (status === 'error') return 'destructive';
  return 'secondary';
}

const HEADER_PRESETS = ['Authorization', 'X-API-Key', 'X-Auth-Token', 'Cookie'];

type HeaderRow = { key: string; value: string };

function headersToRows(obj: Record<string, string> | undefined): HeaderRow[] {
  const rows = Object.entries(obj || {}).map(([k, v]) => ({ key: k, value: String(v) }));
  return rows.length > 0 ? rows : [{ key: '', value: '' }];
}

/** Collapse duplicated "Bearer " prefixes for Authorization values (e.g. "Bearer Bearer x" -> "Bearer x"). */
function normalizeAuthValue(key: string, value: string): string {
  if (key.trim().toLowerCase() !== 'authorization') return value;
  return value.replace(/^(bearer\s+)+/i, 'Bearer ');
}

function rowsToHeaders(rows: HeaderRow[]): Record<string, string> | undefined {
  if (!rows) return undefined;
  const out: Record<string, string> = {};
  for (const row of rows) {
    const key = (row.key || '').trim();
    const value = (row.value || '').trim();
    if (key && value) out[key] = normalizeAuthValue(key, value);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function argsToArray(text: string | undefined): string[] | undefined {
  if (!text || !text.trim()) return undefined;
  return text.split(/\s+/).filter(Boolean);
}

function arrayToArgs(arr: string[] | undefined): string {
  return (arr || []).join(' ');
}
type ImportItem = {
  name: string;
  type: 'streamable-http' | 'stdio';
  url?: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  authHeaders?: Record<string, string>;
  existingId?: string;
};

/**
 * Parse a pasted MCP config JSON. Expected shape:
 *   { "mcpServers": { "<name>": { "command": "..." } | { "url": "...", "headers": {...} } } }
 * A bare { "<name>": {...} } map is also accepted.
 */
function parseImportText(text: string, t: (k: string) => string): ImportItem[] {
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(t('parseFailed'));
  }
  const map = parsed && typeof parsed === 'object' ? parsed.mcpServers ?? parsed : null;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    throw new Error(t('noMcpServers'));
  }
  const items: ImportItem[] = [];
  for (const [name, raw] of Object.entries<any>(map)) {
    if (!raw || typeof raw !== 'object') continue;
    const cfg = raw as Record<string, any>;
    const headers =
      cfg.headers && typeof cfg.headers === 'object'
        ? Object.fromEntries(
            Object.entries(cfg.headers as Record<string, string>).map(([k, v]) => [
              k,
              normalizeAuthValue(k, String(v)),
            ]),
          )
        : undefined;
    if (typeof cfg.command === 'string' && cfg.command.trim()) {
      const tokens = cfg.command.trim().split(/\s+/).filter(Boolean);
      items.push({
        name,
        type: 'stdio',
        command: tokens[0],
        args: tokens.slice(1).length > 0 ? tokens.slice(1) : undefined,
        env: cfg.env && typeof cfg.env === 'object' ? cfg.env : undefined,
      });
    } else if (typeof cfg.url === 'string' && cfg.url.trim()) {
      items.push({ name, type: 'streamable-http', url: cfg.url.trim(), authHeaders: headers });
    }
    // 其它无法识别的条目直接忽略
  }
  if (items.length === 0) {
    throw new Error(t('noImportItems'));
  }
  return items;
}

export default function MCPManagement() {
  const { t } = useTranslation('mcp');
  const mcpFormSchema = z
    .object({
      type: z.enum(['streamable-http', 'stdio']),
      name: z.string().min(1, t('nameRequired')),
      tag: z.string().optional(),
      description: z.string().optional(),
      url: z.string().optional(),
      command: z.string().optional(),
      args: z.string().optional(),
      authRequired: z.boolean().optional(),
      authWebsite: z.string().optional(),
      authHeaders: z.array(z.object({ key: z.string(), value: z.string() })),
    })
    .superRefine((val, ctx) => {
      if (val.type === 'streamable-http' && !val.url) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['url'], message: t('urlRequired') });
      }
      if (val.type === 'stdio' && !val.command) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['command'], message: t('commandRequired') });
      }
    });

  type MCPFormValues = z.infer<typeof mcpFormSchema>;

  const [servers, setServers] = useState<MCPAdminServer[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MCPAdminServer | null>(null);
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsServer, setToolsServer] = useState<MCPAdminServer | null>(null);
  const [tools, setTools] = useState<MCPTool[]>([]);
  const [toolsLoading, setToolsLoading] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [importItems, setImportItems] = useState<ImportItem[] | null>(null);
  const [importChecked, setImportChecked] = useState<Record<string, boolean>>({});
  const [importing, setImporting] = useState(false);

  const form = useForm<MCPFormValues>({
    resolver: zodResolver(mcpFormSchema),
    defaultValues: {
      type: 'streamable-http',
      name: '',
      tag: '',
      description: '',
      url: '',
      command: '',
      args: '',
      authRequired: false,
      authWebsite: '',
      authHeaders: [{ key: '', value: '' }],
    },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMCPServers();
      setServers(res.list || []);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = useCallback((server: MCPAdminServer | null) => {
    const cfg = (server?.config || {}) as Record<string, any>;
    const userCfg = (server?.userConfig || {}) as Record<string, any>;
    const authHeaders = cfg.authHeaders || userCfg.authHeaders || cfg.auth?.headers;
    form.reset({
      type: server?.type === 'stdio' ? 'stdio' : 'streamable-http',
      name: server?.name || '',
      tag: server?.tag && server.tag !== 'default' ? server.tag : '',
      description: server?.description || '',
      url: (server?.url || cfg.url || userCfg.url || '').toString(),
      command: (server?.command || cfg.command || '').toString(),
      args: arrayToArgs(server?.args || cfg.args),
      authRequired: server?.authRequired ?? cfg.authRequired ?? userCfg.authRequired ?? false,
      authWebsite: server?.authWebsite || cfg.authWebsite || userCfg.authWebsite || '',
      authHeaders: headersToRows(authHeaders),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditing(null);
    resetForm(null);
    setFormOpen(true);
  };

  const openEdit = (server: MCPAdminServer) => {
    setEditing(server);
    resetForm(server);
    setFormOpen(true);
  };

  const onFormSubmit = async (values: MCPFormValues) => {
    setSaving(true);
    try {
      if (editing) {
        await updateMCPServer({
          id: editing.id,
          name: values.name,
          tag: values.tag,
          description: values.description,
          url: values.type === 'streamable-http' ? values.url : undefined,
          command: values.type === 'stdio' ? values.command : undefined,
          args: values.type === 'stdio' ? argsToArray(values.args) : undefined,
          authRequired: values.authRequired,
          authWebsite: values.authWebsite,
          authHeaders: rowsToHeaders((values.authHeaders || []) as HeaderRow[]),
        });
        toast.success(t('updated'));
      } else {
        await addMCPServer({
          type: values.type,
          name: values.name,
          tag: values.tag,
          description: values.description,
          url: values.type === 'streamable-http' ? values.url : undefined,
          command: values.type === 'stdio' ? values.command : undefined,
          args: values.type === 'stdio' ? argsToArray(values.args) : undefined,
          authRequired: values.authRequired,
          authWebsite: values.authWebsite,
          authHeaders: rowsToHeaders((values.authHeaders || []) as HeaderRow[]),
          autoStart: true,
        });
        toast.success(t('added'));
      }
      setFormOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };


  const onStart = async (server: MCPAdminServer) => {
    setActing(server.id);
    try {
      await startMCPServer(server.id);
      toast.success(t('started', { name: server.name }));
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setActing(null);
    }
  };

  const onStop = async (server: MCPAdminServer) => {
    setActing(server.id);
    try {
      await stopMCPServer(server.id);
      toast.success(t('stopped', { name: server.name }));
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setActing(null);
    }
  };

  const onDelete = async (server: MCPAdminServer) => {
    setDeleting(server.id);
    try {
      await removeMCPServer(server.id);
      toast.success(t('deleted', { name: server.name }));
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setDeleting(null);
    }
  };

  const onViewTools = async (server: MCPAdminServer) => {
    setToolsServer(server);
    setTools([]);
    setToolsOpen(true);
    setToolsLoading(true);
    try {
      const res = await fetchMCPServerTools(server.id);
      setTools(res.tools || []);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setToolsLoading(false);
    }
  };

  const openImport = () => {
    setImportText('');
    setImportError('');
    setImportItems(null);
    setImportChecked({});
    setImportOpen(true);
  };

  const onImportParse = () => {
    setImportError('');
    setImportItems(null);
    setImportChecked({});
    try {
      const items = parseImportText(importText, t);
      const byName = new Map(servers.map((sv) => [sv.name, sv]));
      for (const item of items) {
        const existing = byName.get(item.name);
        if (existing && existing.source !== 'builtin') item.existingId = existing.id;
        setImportChecked((prev) => ({ ...prev, [item.name]: true }));
      }
      setImportItems(items);
    } catch (e: any) {
      setImportError(e.message);
    }
  };

  const onImportSubmit = async () => {
    if (!importItems) return;
    const selected = importItems.filter((it) => importChecked[it.name]);
    if (selected.length === 0) {
      toast.error(t('selectAtLeastOne'));
      return;
    }
    setImporting(true);
    let ok = 0;
    let fail = 0;
    try {
      for (const item of selected) {
        try {
          if (item.existingId) {
            await updateMCPServer({
              id: item.existingId,
              name: item.name,
              url: item.type === 'streamable-http' ? item.url : undefined,
              command: item.type === 'stdio' ? item.command : undefined,
              args: item.type === 'stdio' ? item.args : undefined,
              authHeaders: item.authHeaders,
            });
          } else {
            await addMCPServer({
              type: item.type,
              name: item.name,
              url: item.type === 'streamable-http' ? item.url : undefined,
              command: item.type === 'stdio' ? item.command : undefined,
              args: item.type === 'stdio' ? item.args : undefined,
              authHeaders: item.authHeaders,
              autoStart: true,
            });
          }
          ok += 1;
        } catch (e: any) {
          fail += 1;
          toast.error(t('importOneFailed', { name: item.name, message: e.message }));
        }
      }
      toast.success(t('importDone', { ok, fail }));
      setImportOpen(false);
      load();
    } finally {
      setImporting(false);
    }
  };

  const canManage = (server: MCPAdminServer) => server.source !== 'builtin';

  const typeBadge = (type: string) => {
    const label = TYPE_KEYS[type] ? t(TYPE_KEYS[type]) : type;
    const variant = type === 'builtin' ? 'outline' : type === 'stdio' ? 'secondary' : 'default';
    return <Badge variant={variant}>{label}</Badge>;
  };
  return (
    <div className="p-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{t('title')}</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" onClick={load} disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              {t('refresh')}
            </Button>
            <Button variant="outline" onClick={openImport}>
              {t('importConfig')}
            </Button>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              {t('add')}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('colName')}</TableHead>
                <TableHead>{t('colType')}</TableHead>
                <TableHead>{t('colTag')}</TableHead>
                <TableHead>{t('colSource')}</TableHead>
                <TableHead>{t('colStatus')}</TableHead>
                <TableHead className="text-right">{t('colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && servers.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableCell></TableRow>
              ) : servers.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {t('empty')}</TableCell></TableRow>
              ) : (
                servers.map((server) => {
                  const busy = acting === server.id;
                  return (
                    <TableRow key={server.id}>
                      <TableCell>
                        <div className="font-medium">{server.name}</div>
                        <div className="text-xs text-muted-foreground">{server.id}</div>
                      </TableCell>
                      <TableCell>{typeBadge(server.type)}</TableCell>
                      <TableCell>{server.tag || '—'}</TableCell>
                      <TableCell><Badge variant="outline">{SOURCE_KEYS[server.source || ''] ? t(SOURCE_KEYS[server.source || '']) : server.source || '—'}</Badge></TableCell>
                      <TableCell><Badge variant={statusVariant(server.status)}>{server.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => onViewTools(server)}>
                            <Wrench className="h-4 w-4" />
                          </Button>
                          {server.status === 'running' ? (
                            <Button variant="ghost" size="sm" disabled={busy} onClick={() => onStop(server)} title={t('stop')}>
                              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />}
                            </Button>
                          ) : (
                            <Button variant="ghost" size="sm" disabled={busy} onClick={() => onStart(server)} title={t('start')}>
                              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                            </Button>
                          )}
                          {canManage(server) && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(server)} title={t('edit')}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          {canManage(server) && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm" title={t('delete')}>
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>{t('deleteTitle', { name: server.name })}</AlertDialogTitle>
                                  <AlertDialogDescription>{t('deleteDesc')}</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                                  <AlertDialogAction disabled={deleting === server.id} onClick={() => onDelete(server)}>
                                    {deleting === server.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    {t('delete')}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t('editTitle') : t('addTitle')}</DialogTitle>
            <DialogDescription>
              {t('formDesc')}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onFormSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('formType')}</FormLabel>
                    <FormControl>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={!!editing}
                      >
                        <SelectTrigger><SelectValue placeholder={t('typePh')} /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="streamable-http">Streamable HTTP (URL)</SelectItem>
                          <SelectItem value="stdio">{t('typeStdio')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('formName')}</FormLabel>
                    <FormControl><Input placeholder={t('namePh')} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tag"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('formTag')}</FormLabel>
                    <FormControl><Input placeholder={t('tagPh')} {...field} /></FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('formDescLabel')}</FormLabel>
                    <FormControl><Input placeholder={t('descPh')} {...field} /></FormControl>
                  </FormItem>
                )}
              />
              {form.watch('type') === 'streamable-http' ? (
                <FormField
                  control={form.control}
                  name="url"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('formUrl')}</FormLabel>
                      <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <>
                  <FormField
                    control={form.control}
                    name="command"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('formCommand')}</FormLabel>
                        <FormControl><Input placeholder={t('commandPh')} {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="args"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('formArgs')}</FormLabel>
                        <FormControl><Input placeholder="@modelcontextprotocol/server-git" {...field} /></FormControl>
                      </FormItem>
                    )}
                  />
                </>
              )}
              <FormField
                control={form.control}
                name="authRequired"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-md border p-3">
                    <div className="space-y-0.5">
                      <FormLabel>{t('formAuthRequired')}</FormLabel>
                    </div>
                    <FormControl>
                      <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="authWebsite"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('formAuthWebsite')}</FormLabel>
                    <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="authHeaders"
                render={() => {
                  const rows = (form.watch('authHeaders') || []) as HeaderRow[];
                  const setRows = (next: HeaderRow[]) =>
                    form.setValue('authHeaders', next as MCPFormValues['authHeaders']);
                  return (
                    <FormItem>
                      <FormLabel>{t('formAuthHeaders')}</FormLabel>
                      <div className="space-y-2">
                        {rows.map((row, idx) => {
                          const isPreset = HEADER_PRESETS.includes(row.key);
                          const updateRow = (patch: Partial<HeaderRow>) => {
                            const next = [...rows];
                            next[idx] = { ...next[idx], ...patch };
                            setRows(next);
                          };
                          return (
                            <div key={idx} className="flex items-center gap-2">
                              <Select
                                value={isPreset ? row.key : 'custom'}
                                onValueChange={(v) => {
                                  const key = v === 'custom' ? '' : v;
                                  updateRow({
                                    key,
                                    value:
                                      key === 'Authorization' && !rows[idx].value
                                        ? 'Bearer '
                                        : rows[idx].value,
                                  });
                                }}
                              >
                                <SelectTrigger className="w-[150px] shrink-0">
                                  <SelectValue placeholder={t('headerPh')} />
                                </SelectTrigger>
                                <SelectContent>
                                  {HEADER_PRESETS.map((h) => (
                                    <SelectItem key={h} value={h}>
                                      {h}
                                    </SelectItem>
                                  ))}
                                  <SelectItem value="custom">{t('headerCustom')}</SelectItem>
                                </SelectContent>
                              </Select>
                              {!isPreset && (
                                <Input
                                  className="w-[160px] shrink-0"
                                  placeholder={t('headerCustomPh')}
                                  value={row.key}
                                  onChange={(e) => updateRow({ key: e.target.value })}
                                />
                              )}
                              <Input
                                className="flex-1"
                                placeholder={t('headerValuePh')}
                                value={row.value}
                                onChange={(e) =>
                                      updateRow({
                                        value: normalizeAuthValue(rows[idx].key, e.target.value),
                                      })
                                    }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={rows.length <= 1}
                                onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          );
                        })}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRows([...rows, { key: '', value: '' }])}
                        >
                          <Plus className="mr-1 h-4 w-4" />
                          {t('addHeader')}
                        </Button>
                      </div>
                    </FormItem>
                  );
                }}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>{t('cancel')}</Button>
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {saving ? t('saving') : t('save')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={toolsOpen} onOpenChange={setToolsOpen}>
        <DialogContent className="flex max-h-[70vh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>{t('toolsTitle', { name: toolsServer?.name || '' })}</DialogTitle>
            <DialogDescription>{t('toolsDesc')}</DialogDescription>
          </DialogHeader>
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {toolsLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : tools.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('noTools')}</p>
            ) : (
              tools.map((tool) => (
                <div key={tool.name} className="rounded-md border p-3">
                  <div className="font-mono text-sm font-medium">{tool.name}</div>
                  {tool.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('importTitle')}</DialogTitle>
            <DialogDescription>
              {t('importDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              className="min-h-[160px] font-mono text-xs"
              placeholder={'{\n  "mcpServers": {\n    "mcp-law": {\n      "url": "https://...",\n      "headers": { "Authorization": "Bearer xxx" }\n    }\n  }\n}'}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            {importError && <p className="text-sm text-destructive">{importError}</p>}
            {importItems && importItems.length > 0 && (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">{t('importCol')}</TableHead>
                      <TableHead>{t('colName')}</TableHead>
                      <TableHead>{t('colType')}</TableHead>
                      <TableHead>{t('colAddr')}</TableHead>
                      <TableHead>{t('colActions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {importItems.map((item) => (
                      <TableRow key={item.name}>
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={importChecked[item.name] ?? false}
                            onChange={(e) =>
                              setImportChecked((prev) => ({ ...prev, [item.name]: e.target.checked }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{item.name}</div>
                          {item.existingId && (
                            <div className="text-xs text-amber-600">{t('exists')}</div>
                          )}
                        </TableCell>
                        <TableCell>{typeBadge(item.type)}</TableCell>
                        <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">
                          {item.url || [item.command, ...(item.args || [])].filter(Boolean).join(' ')}
                        </TableCell>
                        <TableCell>
                          {item.authHeaders && Object.keys(item.authHeaders).length > 0 && (
                            <Badge variant="outline">{t('hasAuthHeaders')}</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="button" variant="secondary" onClick={onImportParse} disabled={!importText.trim()}>
              {t('parse')}
            </Button>
            <Button type="button" onClick={onImportSubmit} disabled={importing || !importItems || importItems.length === 0}>
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {importing ? t('importing') : t('import')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

