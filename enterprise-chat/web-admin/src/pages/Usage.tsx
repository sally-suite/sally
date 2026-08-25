import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/PageHeader';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import { fetchUsage, fetchUsageLogs } from '@/api/admin';
import type { UsageStats, UsageLogRow } from '@/types';

const RANGE_OPTIONS = [
  { label: '近 7 天', value: 7 },
  { label: '近 30 天', value: 30 },
  { label: '近 90 天', value: 90 },
];

function formatNumber(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return String(n);
}

export default function Usage() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [logs, setLogs] = useState<UsageLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([fetchUsage(d), fetchUsageLogs(0, 50)]);
      setStats(s);
      setLogs(l.list);
    } catch (e: any) {
      toast.error(e.message || '加载用量统计失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  const totals = stats?.totals;
  const maxTrendTokens = stats?.trend.length
    ? Math.max(...stats.trend.map((t) => t.tokens), 1)
    : 1;

  const logColumns: ColumnDef[] = [
    {
      key: 'createdAt',
      title: '时间',
      render: (row) => (row.createdAt ? new Date(row.createdAt).toLocaleString() : '-'),
    },
    { key: 'email', title: '用户' },
    { key: 'provider', title: 'Provider' },
    { key: 'model', title: '模型' },
    { key: 'promptTokens', title: '输入 Tokens' },
    { key: 'completionTokens', title: '输出 Tokens' },
    { key: 'totalTokens', title: '总 Tokens' },
    {
      key: 'latencyMs',
      title: '耗时',
      render: (row) => (row.latencyMs ? `${(row.latencyMs / 1000).toFixed(2)}s` : '-'),
    },
    {
      key: 'stream',
      title: '方式',
      render: (row) => (row.stream ? '流式' : '普通'),
    },
  ];

  return (
    <div className="p-6">
      <PageHeader
        title="用量统计"
        description="Token 用量、调用次数与模型分布统计"
        extra={
          <div className="flex gap-1 rounded-md border p-0.5">
            {RANGE_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={days === opt.value ? 'default' : 'ghost'}
                onClick={() => setDays(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        }
      />

      {loading && !stats ? (
        <p className="text-sm text-muted-foreground">加载中...</p>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard title="总 Tokens" value={totals?.tokens ?? 0} />
            <StatCard title="输入 Tokens" value={totals?.prompt_tokens ?? 0} />
            <StatCard title="输出 Tokens" value={totals?.completion_tokens ?? 0} />
            <StatCard title="调用次数" value={totals?.calls ?? 0} />
            <StatCard title="活跃用户" value={totals?.users ?? 0} />
            <StatCard title="平均耗时 (ms)" value={totals?.avg_latency ?? 0} />
          </div>

          {/* Trend chart */}
          <Card className="mt-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                每日 Token 用量（近 {stats?.days} 天）
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!stats?.trend || stats.trend.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">暂无数据</p>
              ) : (
                <div className="flex h-40 items-end gap-1">
                  {stats.trend.map((t) => (
                    <div
                      key={t.day}
                      className="flex flex-1 flex-col items-center justify-end gap-1"
                      title={`${t.day}: ${t.tokens} tokens, ${t.calls} calls`}
                    >
                      <div
                        className="w-full rounded-t bg-primary/70 hover:bg-primary"
                        style={{ height: `${Math.max((t.tokens / maxTrendTokens) * 100, 1)}%` }}
                      />
                      <span className="hidden text-[10px] text-muted-foreground sm:block">
                        {new Date(t.day).getDate()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* By model */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">按模型</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <DataTable
                  columns={[
                    { key: 'provider', title: 'Provider' },
                    { key: 'model', title: '模型' },
                    { key: 'tokens', title: 'Tokens', render: (r) => formatNumber(r.tokens) },
                    { key: 'calls', title: '调用' },
                  ]}
                  data={stats?.byModel ?? []}
                  emptyText="暂无数据"
                />
              </CardContent>
            </Card>

            {/* By user */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">按用户</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <DataTable
                  columns={[
                    { key: 'email', title: '用户' },
                    { key: 'tokens', title: 'Tokens', render: (r) => formatNumber(r.tokens) },
                    { key: 'calls', title: '调用' },
                  ]}
                  data={stats?.byUser ?? []}
                  emptyText="暂无数据"
                />
              </CardContent>
            </Card>
          </div>

          {/* Recent logs */}
          <Card className="mt-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">最近调用记录</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <DataTable columns={logColumns} data={logs} emptyText="暂无调用记录" />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{formatNumber(value)}</div>
      </CardContent>
    </Card>
  );
}

