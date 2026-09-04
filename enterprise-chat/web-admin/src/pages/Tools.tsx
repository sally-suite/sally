import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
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

const TYPE_TABS: { key: string; label: string }[] = [
  { key: 'doc', label: '文档 (doc)' },
  { key: 'sheet', label: '表格 (sheet)' },
  { key: 'slide', label: '演示 (slide)' },
  { key: 'email', label: '邮件 (email)' },
  // { key: 'common', label: '通用 (common)' },
];

export default function Tools() {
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
      toast.success(enabled ? `已启用 ${tool.name}` : `已停用 ${tool.name}`);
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
      toast.success(`目录已同步，共 ${res.total} 个工具`);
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
          title="工具管理"
          description="按文档类型管理 Agent 可用工具的启用状态；目录来自服务端配置文件，可手动同步新增工具。"
          extra={
            <Button variant="outline" onClick={handleSync} disabled={syncing}>
              {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              同步目录
            </Button>
          }
        />

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {TYPE_TABS.map((tab) => (
            <Button
              key={tab.key}
              variant={type === tab.key ? 'default' : 'outline'}
              size="sm"
              onClick={() => setType(tab.key)}
            >
              {tab.label}
            </Button>
          ))}
          <div className="relative ml-auto w-64">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="搜索工具名称 / 描述"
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
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>工具名称</TableHead>
                  <TableHead>显示名称</TableHead>
                  <TableHead>描述</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead className="w-24">启用</TableHead>
                  <TableHead className="w-44">更新时间</TableHead>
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
                      暂无工具，点击“同步目录”从配置文件导入。
                    </TableCell>
                  </TableRow>
                ) : (
                  tools.map((tool, idx) => (
                    <TableRow key={tool.id}>
                      <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="font-mono text-sm">{tool.name}</TableCell>
                      <TableCell>{tool.displayName || '-'}</TableCell>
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
              <p className="mt-3 text-sm text-muted-foreground">共 {total} 个工具</p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
