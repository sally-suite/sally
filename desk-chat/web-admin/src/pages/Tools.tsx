import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Search, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import PageHeader from '@/components/PageHeader';
import { fetchTools, toggleTool, syncToolCatalog } from '@/api/admin';
import type { ToolRow } from '@/types';

// 类型 Tab → i18n key 映射（label 通过 t() 解析）
const TYPE_TAB_KEYS: { key: string; labelKey: string }[] = [
  { key: 'doc', labelKey: 'tabDoc' },
  { key: 'sheet', labelKey: 'tabSheet' },
  { key: 'slide', labelKey: 'tabSlide' },
  { key: 'email', labelKey: 'tabEmail' },
  // { key: 'common', labelKey: 'tabCommon' },
];

export default function Tools() {
  const { t } = useTranslation('tools');
  const [tools, setTools] = useState<ToolRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [type, setType] = useState('doc');
  const [keyword, setKeyword] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchTools({ type, keyword, offset: 0, limit: 500 });
      setTools(res.list);
      setTotal(res.total);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [type, keyword]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (tool: ToolRow, enabled: boolean) => {
    setTogglingId(tool.id);
    try {
      await toggleTool(tool.id, enabled);
      setTools((prev) => prev.map((t) => (t.id === tool.id ? { ...t, enabled } : t)));
      const localized = t(`toolNames.${tool.name}`, { defaultValue: tool.displayName || tool.name });
      toast.success(enabled ? t('enabledToast', { name: localized }) : t('disabledToast', { name: localized }));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await syncToolCatalog();
      toast.success(t('synced', { count: res.total }));
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-auto p-6">
        <PageHeader
          title={t('title')}
          description={t('desc')}
          extra={
            <Button variant="outline" onClick={handleSync} disabled={syncing}>
              {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              {t('sync')}
            </Button>
          }
        />

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {TYPE_TAB_KEYS.map((tab) => (
            <Button
              key={tab.key}
              variant={type === tab.key ? 'default' : 'outline'}
              size="sm"
              onClick={() => setType(tab.key)}
            >
              {t(tab.labelKey)}
            </Button>
          ))}
          <div className="relative ml-auto w-64">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('searchPlaceholder')}
              className="pl-8"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
        </div>

        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">{t('colIndex')}</TableHead>
                  <TableHead>{t('colName')}</TableHead>
                  <TableHead>{t('colDisplayName')}</TableHead>
                  <TableHead>{t('colDesc')}</TableHead>
                  <TableHead>{t('colType')}</TableHead>
                  <TableHead className="w-24">{t('colEnabled')}</TableHead>
                  <TableHead className="w-44">{t('colUpdatedAt')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : tools.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      {t('empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  tools.map((tool, idx) => (
                    <TableRow key={tool.id}>
                      <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="font-mono text-sm">{tool.name}</TableCell>
                      <TableCell>
                        {t(`toolNames.${tool.name}`, { defaultValue: tool.displayName || tool.name })}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground">
                        {tool.description || '-'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{tool.type}</Badge>
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={tool.enabled}
                          disabled={togglingId === tool.id}
                          onCheckedChange={(v) => handleToggle(tool, v)}
                        />
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {tool.updatedAt ? new Date(tool.updatedAt).toLocaleString() : '-'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {!loading && tools.length > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">{t('totalCount', { count: total })}</p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
