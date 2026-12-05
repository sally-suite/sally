import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, CartesianGrid, Line, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Combobox from '@/components/ui/combobox';
import PageHeader from '@/components/PageHeader';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { fetchUsage, fetchUsageLogs, fetchUsageUsers } from '@/api/admin';
import type { UsageStats, UsageLogRow } from '@/types';

function formatNumber(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return String(n);
}

export default function Usage() {
  const { t } = useTranslation(['usage', 'common']);
  const [days, setDays] = useState(30);
  const [email, setEmail] = useState<string | undefined>(undefined);
  const [users, setUsers] = useState<string[]>([]);
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [logs, setLogs] = useState<UsageLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  // 时间范围选项与图表配置随语言变化，在组件内构建
  const RANGE_OPTIONS = [
    { label: t('common:last7Days'), value: 7 },
    { label: t('common:last30Days'), value: 30 },
    { label: t('common:last90Days'), value: 90 },
  ];
  const chartConfig = {
    tokens: { label: 'Tokens', color: 'var(--chart-1)' },
    calls: { label: t('statCalls'), color: 'var(--chart-2)' },
  } satisfies ChartConfig;

  const load = useCallback(async (d: number, e?: string) => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([fetchUsage(d, e), fetchUsageLogs(0, 50, e)]);
      setStats(s);
      setLogs(l.list);
    } catch (err: any) {
      toast.error(err.message || t('loadFailed'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  useEffect(() => {
    load(days, email);
  }, [days, email, load]);

  // 用户筛选下拉的候选列表（全量 distinct 用户）
  useEffect(() => {
    fetchUsageUsers()
      .then((r) => setUsers(r.list ?? []))
      .catch(() => undefined);
  }, []);

  const userOptions = users.map((u) => ({ value: u }));

  const handleSelectUser = (value: string | undefined) => {
    setEmail(value || undefined);
  };

  const totals = stats?.totals;

  const logColumns: ColumnDef[] = [
    {
      key: 'createdAt',
      title: t('colTime'),
      render: (row) => (row.createdAt ? new Date(row.createdAt).toLocaleString() : '-'),
    },
    { key: 'email', title: t('colUser') },
    { key: 'provider', title: t('colProvider') },
    { key: 'model', title: t('colModel') },
    { key: 'promptTokens', title: t('colPromptTokens') },
    { key: 'completionTokens', title: t('colCompletionTokens') },
    { key: 'totalTokens', title: t('colTotalTokens') },
    {
      key: 'latencyMs',
      title: t('colLatency'),
      render: (row) => (row.latencyMs ? `${(row.latencyMs / 1000).toFixed(2)}s` : '-'),
    },
    {
      key: 'stream',
      title: t('colMode'),
      render: (row) => (row.stream ? t('stream') : t('normal')),
    },
  ];

  return (
    <div className="p-6">
      <PageHeader
        title={email ? t('titleUser', { email }) : t('title')}
        description={email ? t('descriptionUser') : t('description')}
        extra={
          <div className="flex items-center gap-2">
            <Combobox
              value={email ?? ''}
              options={userOptions}
              onSelect={handleSelectUser}
              placeholder={t('common:filterByUser')}
              emptyText={t('common:noMatch')}
            />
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
          </div>
        }
      />

      {loading && !stats ? (
        <p className="text-sm text-muted-foreground">{t('common:loading')}</p>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard title={t('statTotalTokens')} value={totals?.tokens ?? 0} />
            <StatCard title={t('statPromptTokens')} value={totals?.prompt_tokens ?? 0} />
            <StatCard title={t('statCompletionTokens')} value={totals?.completion_tokens ?? 0} />
            <StatCard title={t('statCalls')} value={totals?.calls ?? 0} />
            {!email && <StatCard title={t('statActiveUsers')} value={totals?.users ?? 0} />}
            <StatCard title={t('statAvgLatency')} value={totals?.avg_latency ?? 0} />
          </div>

          {/* Trend chart */}
          <Card className="mt-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t('dailyTokens', { days: stats?.days })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!stats?.trend || stats.trend.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">{t('common:noData')}</p>
              ) : (
                <ChartContainer config={chartConfig} className="h-80 w-full">
                  <AreaChart data={stats.trend} margin={{ left: 4, right: 12, top: 8 }}>
                    <defs>
                      <linearGradient id="fillTokens" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-tokens)" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="var(--color-tokens)" stopOpacity={0.05} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="day"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={32}
                      tickFormatter={(value) => {
                        const d = new Date(value);
                        return Number.isNaN(d.getTime()) ? String(value) : `${d.getMonth() + 1}/${d.getDate()}`;
                      }}
                    />
                    <YAxis hide />
                    <ChartTooltip
                      cursor={false}
                      content={
                        <ChartTooltipContent
                          labelFormatter={(value) => {
                            const d = new Date(String(value));
                            return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
                          }}
                        />
                      }
                    />
                    <Area
                      dataKey="tokens"
                      type="natural"
                      stroke="var(--color-tokens)"
                      strokeWidth={2}
                      fill="url(#fillTokens)"
                    />
                    <Line
                      dataKey="calls"
                      type="natural"
                      stroke="var(--color-calls)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </AreaChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* By model */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{t('byModel')}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <DataTable
                  columns={[
                    { key: 'provider', title: t('colProvider') },
                    { key: 'model', title: t('colModel') },
                    { key: 'tokens', title: 'Tokens', render: (r) => formatNumber(r.tokens) },
                    { key: 'calls', title: t('callsCol') },
                  ]}
                  data={stats?.byModel ?? []}
                  emptyText={t('common:noData')}
                />
              </CardContent>
            </Card>

            {/* By user（单用户筛选模式下无意义，隐藏） */}
            {!email && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{t('byUser')}</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <DataTable
                    columns={[
                      { key: 'email', title: t('colUser') },
                      { key: 'tokens', title: 'Tokens', render: (r) => formatNumber(r.tokens) },
                      { key: 'calls', title: t('callsCol') },
                    ]}
                    data={stats?.byUser ?? []}
                    emptyText={t('common:noData')}
                  />
                </CardContent>
              </Card>
            )}
          </div>

          {/* Recent logs */}
          <Card className="mt-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{t('recentCalls')}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <DataTable columns={logColumns} data={logs} emptyText={t('noCalls')} />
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

