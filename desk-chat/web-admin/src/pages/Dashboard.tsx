import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Coins, Zap, Timer, Activity } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { fetchUsage, fetchUsageLogs } from '@/api/admin';
import type { UsageStats, UsageLogRow } from '@/types';
import { formatNumber, formatLatency } from '@/lib/format';

export default function Dashboard() {
  const { t } = useTranslation(['dashboard', 'common']);
  const [days, setDays] = useState(30);
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [logs, setLogs] = useState<UsageLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const RANGE_OPTIONS = [
    { label: t('common:last7Days'), value: 7 },
    { label: t('common:last30Days'), value: 30 },
    { label: t('common:last90Days'), value: 90 },
  ];
  const usageChartConfig = {
    tokens: { label: 'Tokens', color: 'var(--chart-1)' },
    calls: { label: t('dashboard:callsLabel'), color: 'var(--chart-2)' },
  } satisfies ChartConfig;
  const modelChartConfig = {
    tokens: { label: 'Tokens', color: 'var(--chart-1)' },
  } satisfies ChartConfig;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchUsage(days), fetchUsageLogs(0, 10)])
      .then(([stats, logPage]) => {
        if (cancelled) return;
        setUsage(stats);
        setLogs(logPage.list ?? []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  const totals = usage?.totals;
  const trend = (usage?.trend ?? []).map((item) => ({
    ...item,
    day: item.day ? String(item.day).slice(5) : '',
  }));

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-auto p-6">
        <PageHeader
          title={t('dashboard:title')}
          description={t('dashboard:desc')}
          extra={
            <div className="flex gap-2">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDays(opt.value)}
                  className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                    days === opt.value
                      ? 'bg-primary text-primary-foreground'
                      : 'border text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        />

        {loading ? (
          <p className="py-20 text-center text-sm text-muted-foreground">{t('common:loading')}</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: t('dashboard:totalTokens'), value: formatNumber(totals?.tokens ?? 0), icon: <Coins className="h-4 w-4" /> },
                { label: t('dashboard:totalCalls'), value: formatNumber(totals?.calls ?? 0), icon: <Zap className="h-4 w-4" /> },
                { label: t('dashboard:promptTokens'), value: formatNumber(totals?.prompt_tokens ?? 0), icon: <Activity className="h-4 w-4" /> },
                { label: t('dashboard:avgLatency'), value: formatLatency(totals?.avg_latency ?? 0), icon: <Timer className="h-4 w-4" /> },
              ].map((c) => (
                <Card key={c.label}>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
                    <span className="text-muted-foreground">{c.icon}</span>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold tabular-nums">{c.value}</div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="mt-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{t('dashboard:usageTrend', { days })}</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={usageChartConfig} className="h-64 w-full">
                  <AreaChart data={trend} margin={{ left: 12, right: 12 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis tickLine={false} axisLine={false} width={40} />
                    <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                    <Area
                      dataKey="tokens"
                      type="natural"
                      stroke="var(--color-tokens)"
                      strokeWidth={2}
                      fill="var(--color-tokens)"
                      fillOpacity={0.15}
                    />
                    <Area
                      dataKey="calls"
                      type="natural"
                      stroke="var(--color-calls)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fill="transparent"
                    />
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{t('dashboard:byModel')}</CardTitle>
                </CardHeader>
                <CardContent className='pt-2'>
                  {(usage?.byModel ?? []).length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">{t('common:noData')}</p>
                  ) : (
                    <ChartContainer config={modelChartConfig} className="mx-auto h-56 w-full">
                      <AreaChart data={(usage?.byModel ?? []).slice(0, 10)} margin={{ left: 12, right: 12 }}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="model" tickLine={false} axisLine={false} tickMargin={8} />
                        <YAxis tickLine={false} axisLine={false} width={40} />
                        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                        <Area
                          dataKey="tokens"
                          type="natural"
                          stroke="var(--color-tokens)"
                          strokeWidth={2}
                          fill="var(--color-tokens)"
                          fillOpacity={0.15}
                        />
                      </AreaChart>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{t('dashboard:recentCalls')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {logs.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">{t('dashboard:noCalls')}</p>
                  ) : (
                    <div className="divide-y">
                      {logs.map((log) => (
                        <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {log.createdAt ? new Date(log.createdAt).toLocaleString() : '-'}
                            </span>
                            <span className="max-w-40 truncate" title={`${log.provider}/${log.model}`}>
                              {log.provider ? `${log.provider} / ` : ''}
                              {log.model}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="tabular-nums">{formatNumber(log.totalTokens ?? 0)} tokens</span>
                            <span className="tabular-nums">{log.latencyMs ? formatLatency(log.latencyMs) : '-'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 text-right">
                    <Link to="/usage" className="text-xs text-primary hover:underline">
                      {t('dashboard:usageLink')}
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
