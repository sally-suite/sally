import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Users,
  MessagesSquare,
  Coins,
  Zap,
  Timer,
  Bot,
  Blocks,
  Cpu,
  Server,
  Activity,
} from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import {
  fetchStats,
  fetchUsage,
  fetchSessionStats,
  fetchAgents,
  fetchMCPServers,
  fetchUsageLogs,
} from '@/api/admin';
import type {
  Stats,
  UsageStats,
  SessionStats,
  UsageLogRow,
  AgentPage,
  MCPAdminServerPage,
} from '@/types';
import { formatNumber, formatLatency, formatPercent, formatDayLabel } from '@/lib/format';

interface Overview {
  stats: Stats | null;
  usage: UsageStats | null;
  sessions: SessionStats | null;
  agents: number;
  mcp: { total: number; running: number };
}

export default function Dashboard() {
  const { t } = useTranslation(['dashboard', 'common']);
  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [logs, setLogs] = useState<UsageLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [rangeLoading, setRangeLoading] = useState(false);
  const loadedOnceRef = useRef(false);

  // 图表配置与时间范围选项随语言变化，在组件内构建
  const RANGE_OPTIONS = [
    { label: t('common:last7Days'), value: 7 },
    { label: t('common:last30Days'), value: 30 },
    { label: t('common:last90Days'), value: 90 },
  ];
  const usageChartConfig = {
    tokens: { label: 'Tokens', color: 'var(--chart-1)' },
    calls: { label: t('callsLabel'), color: 'var(--chart-2)' },
  } satisfies ChartConfig;
  const sessionChartConfig = {
    sessions: { label: t('sessionsLabel'), color: 'var(--chart-3)' },
    messages: { label: t('messagesLabel'), color: 'var(--chart-4)' },
  } satisfies ChartConfig;
  const modelChartConfig = {
    tokens: { label: 'Tokens', color: 'var(--chart-1)' },
  } satisfies ChartConfig;

  // 静态资源类数据（智能体 / MCP）只在首次加载
  useEffect(() => {
    Promise.all([fetchAgents().catch(() => null), fetchMCPServers().catch(() => null)])
      .then(([agents, mcpPage]) => {
        setOverview((prev) => ({
          ...(prev ?? { stats: null, usage: null, sessions: null }),
          agents: (agents as AgentPage | null)?.total ?? 0,
          mcp: {
            total: (mcpPage as MCPAdminServerPage | null)?.list?.length ?? 0,
            running:
              (mcpPage as MCPAdminServerPage | null)?.list?.filter((s) => s.status === 'running')
                .length ?? 0,
          },
        }));
      })
      .catch(() => undefined);
  }, []);

  // 核心统计与趋势数据随时间范围变化
  useEffect(() => {
    let cancelled = false;
    if (loadedOnceRef.current) setRangeLoading(true);
    Promise.all([
      fetchStats().catch(() => null),
      fetchUsage(days).catch(() => null),
      fetchSessionStats(days).catch(() => null),
    ])
      .then(([stats, usage, sessions]) => {
        if (cancelled) return;
        setOverview((prev) => ({
          ...(prev ?? { agents: 0, mcp: { total: 0, running: 0 } }),
          stats,
          usage,
          sessions,
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRangeLoading(false);
        }
      });
    loadedOnceRef.current = true;
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  // 最近调用记录
  useEffect(() => {
    fetchUsageLogs(0, 8)
      .then((r) => setLogs(r.list))
      .catch(() => undefined);
  }, []);

  const stats = overview?.stats;
  const usage = overview?.usage;
  const sessions = overview?.sessions;
  const totals = usage?.totals;

  const usageTrend = (usage?.trend ?? []).map((t) => ({ ...t, dayLabel: formatDayLabel(t.day) }));
  const sessionTrend = (sessions?.trend ?? []).map((t: any) => ({
    ...t,
    dayLabel: formatDayLabel(t.day),
  }));
  const maxUserTokens = usage?.byUser?.[0]?.tokens ?? 0;
  const topModels = (usage?.byModel ?? []).slice(0, 10);

  return (
    <div className='p-6'>
      <PageHeader
        title={t('title')}
        description={t('description')}
        extra={
          <div className='flex gap-1 rounded-md border p-0.5'>
            {RANGE_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                size='sm'
                variant={days === opt.value ? 'default' : 'ghost'}
                onClick={() => setDays(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        }
      />

      {loading && !overview ? (
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}>
              <CardContent className='pt-6'>
                <div className='h-8 animate-pulse rounded bg-muted' />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* ① 核心指标 */}
          <div className='relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
            {rangeLoading && (
              <div className='absolute inset-x-0 top-0 z-10 flex justify-end p-1'>
                <span className='text-xs text-muted-foreground'>{t('refreshing')}</span>
              </div>
            )}
            <StatCard
              title={t('statUsers')}
              value={formatNumber(stats?.users ?? 0)}
              icon={<Users />}
              iconClassName='text-blue-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={t('adminsCount', { count: formatNumber(stats?.admins ?? 0) })}
            />
            <StatCard
              title={t('statActiveUsers', { days })}
              value={formatNumber(totals?.users ?? 0)}
              icon={<Activity />}
              iconClassName='text-emerald-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={
                stats?.users ? t('pctOfUsers', { pct: formatPercent((totals?.users ?? 0) / stats.users) }) : '-'
              }
            />
            <StatCard
              title={t('statCalls', { days })}
              value={formatNumber(totals?.calls ?? 0)}
              icon={<Zap />}
              iconClassName='text-amber-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={t('dailyAvg', { count: formatNumber(Math.round((totals?.calls ?? 0) / days)) })}
            />
            <StatCard
              title={t('statTokens', { days })}
              value={formatNumber(totals?.tokens ?? 0)}
              icon={<Coins />}
              iconClassName='text-violet-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={
                totals?.tokens
                  ? t('inputOutput', {
                      input: formatPercent((totals.prompt_tokens ?? 0) / totals.tokens),
                      output: formatPercent((totals.completion_tokens ?? 0) / totals.tokens),
                    })
                  : '-'
              }
            />
            <StatCard
              title={t('statLatency')}
              value={formatLatency(totals?.avg_latency ?? 0)}
              icon={<Timer />}
              iconClassName='text-rose-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={t('latencySub', { days })}
            />
            <StatCard
              title={t('statSessions')}
              value={formatNumber(stats?.sessions ?? 0)}
              icon={<MessagesSquare />}
              iconClassName='text-cyan-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={t('newInDays', { days, count: formatNumber(sessions?.totalSessions ?? 0) })}
            />
            <StatCard
              title={t('statMessages')}
              value={formatNumber(stats?.messages ?? 0)}
              icon={<Bot />}
              iconClassName='text-indigo-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={t('newInDays', { days, count: formatNumber(sessions?.totalMessages ?? 0) })}
            />
            <StatCard
              title={t('statModels')}
              value={`${formatNumber(stats?.models ?? 0)} / ${formatNumber(stats?.providers ?? 0)}`}
              icon={<Blocks />}
              iconClassName='text-orange-500 [&>svg]:h-4 [&>svg]:w-4'
              subtitle={t('agentsMcpSub', {
                agents: overview?.agents ?? 0,
                total: overview?.mcp.total ?? 0,
                running: overview?.mcp.running ?? 0,
              })}
            />
          </div>

          {/* ② 趋势图 */}
          <div className='mt-4 grid gap-4 lg:grid-cols-3'>
            <Card className='lg:col-span-2'>
              <CardHeader className='pb-2'>
                <CardTitle className='text-sm font-medium text-muted-foreground'>
                  {t('tokensTrend', { days })}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={usageChartConfig} className='h-64 w-full'>
                  <ComposedChart data={usageTrend}>
                    <defs>
                      <linearGradient id='fillCalls' x1='0' y1='0' x2='0' y2='1'>
                        <stop offset='5%' stopColor='var(--color-calls)' stopOpacity={0.7} />
                        <stop offset='95%' stopColor='var(--color-calls)' stopOpacity={0.15} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray='3 3' />
                    <XAxis dataKey='dayLabel' tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis
                      yAxisId='left'
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tickFormatter={(v) => formatNumber(Number(v))}
                    />
                    <YAxis
                      yAxisId='right'
                      orientation='right'
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tickFormatter={(v) => formatNumber(Number(v))}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          labelFormatter={(value) => {
                            const d = new Date(String(value));
                            return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
                          }}
                        />
                      }
                    />
                    <Bar yAxisId='left' dataKey='calls' fill='url(#fillCalls)' radius={[3, 3, 0, 0]} />
                    <Line
                      yAxisId='right'
                      dataKey='tokens'
                      type='natural'
                      stroke='var(--color-tokens)'
                      strokeWidth={2}
                      dot={false}
                    />
                  </ComposedChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='text-sm font-medium text-muted-foreground'>
                  {t('sessionsTrend', { days })}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={sessionChartConfig} className='h-64 w-full'>
                  <AreaChart data={sessionTrend}>
                    <defs>
                      <linearGradient id='fillSessions' x1='0' y1='0' x2='0' y2='1'>
                        <stop offset='5%' stopColor='var(--color-sessions)' stopOpacity={0.6} />
                        <stop offset='95%' stopColor='var(--color-sessions)' stopOpacity={0.1} />
                      </linearGradient>
                      <linearGradient id='fillMessages' x1='0' y1='0' x2='0' y2='1'>
                        <stop offset='5%' stopColor='var(--color-messages)' stopOpacity={0.6} />
                        <stop offset='95%' stopColor='var(--color-messages)' stopOpacity={0.1} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray='3 3' />
                    <XAxis dataKey='dayLabel' tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={40}
                      tickFormatter={(v) => formatNumber(Number(v))}
                    />
                    <ChartTooltip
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
                      dataKey='sessions'
                      type='natural'
                      stroke='var(--color-sessions)'
                      strokeWidth={2}
                      fill='url(#fillSessions)'
                    />
                    <Area
                      dataKey='messages'
                      type='natural'
                      stroke='var(--color-messages)'
                      strokeWidth={2}
                      fill='url(#fillMessages)'
                    />
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          {/* ③ 分布区 */}
          <div className='mt-4 grid gap-4 lg:grid-cols-2'>
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='text-sm font-medium text-muted-foreground'>
                  {t('topModels')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {topModels.length === 0 ? (
                  <p className='py-10 text-center text-sm text-muted-foreground'>{t('common:noData')}</p>
                ) : (
                  <ChartContainer config={modelChartConfig} className='h-72 w-full'>
                    <BarChart data={topModels} layout='vertical' margin={{ left: 8, right: 16 }}>
                      <CartesianGrid horizontal={false} strokeDasharray='3 3' />
                      <XAxis
                        type='number'
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => formatNumber(Number(v))}
                      />
                      <YAxis
                        type='category'
                        dataKey='model'
                        width={160}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11 }}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey='tokens' fill='var(--color-tokens)' radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ChartContainer>
                )}
              </CardContent>
            </Card>

            <Card className='flex flex-col'>
              <CardHeader className='pb-2'>
                <CardTitle className='text-sm font-medium text-muted-foreground'>
                  {t('topUsers')}
                </CardTitle>
              </CardHeader>
              <CardContent className='flex-1'>
                {(usage?.byUser ?? []).length === 0 ? (
                  <p className='py-10 text-center text-sm text-muted-foreground'>{t('common:noData')}</p>
                ) : (
                  <ul className='space-y-3'>
                    {(usage?.byUser ?? []).slice(0, 10).map((u, i) => (
                      <li key={u.email ?? i} className='space-y-1'>
                        <div className='flex items-center justify-between gap-2 text-sm'>
                          <span className='flex min-w-0 items-center gap-2'>
                            <span className='inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground'>
                              {i + 1}
                            </span>
                            <span className='truncate' title={u.email}>
                              {u.email || '-'}
                            </span>
                          </span>
                          <span className='shrink-0 tabular-nums text-muted-foreground'>
                            {t('tokensAndCalls', { tokens: formatNumber(u.tokens), calls: formatNumber(u.calls) })}
                          </span>
                        </div>
                        <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                          <div
                            className='h-full rounded-full bg-primary/70'
                            style={{
                              width: maxUserTokens
                                ? `${Math.max(2, (u.tokens / maxUserTokens) * 100)}%`
                                : '0%',
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {(usage?.byUser ?? []).length > 0 && (
                  <div className='mt-4 text-right'>
                    <Link to='/usage' className='text-xs text-primary hover:underline'>
                      {t('viewUsage')}
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ④ 最近调用记录 */}
          <Card className='mt-4'>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground'>{t('recentCalls')}</CardTitle>
              <Link to='/usage' className='text-xs text-primary hover:underline'>
                {t('usageLink')}
              </Link>
            </CardHeader>
            <CardContent>
              {logs.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>{t('noCalls')}</p>
              ) : (
                <div className='divide-y'>
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className='flex flex-wrap items-center justify-between gap-2 py-2 text-sm'
                    >
                      <div className='flex min-w-0 items-center gap-3'>
                        <span className='shrink-0 text-xs text-muted-foreground'>
                          {log.createdAt ? new Date(log.createdAt).toLocaleString() : '-'}
                        </span>
                        <span className='truncate' title={log.email}>
                          {log.email || '-'}
                        </span>
                      </div>
                      <div className='flex items-center gap-3 text-xs text-muted-foreground'>
                        <span className='max-w-48 truncate' title={`${log.provider}/${log.model}`}>
                          {log.provider ? `${log.provider} / ` : ''}
                          {log.model}
                        </span>
                        <span className='tabular-nums'>{formatNumber(log.totalTokens)} tokens</span>
                        <span className='tabular-nums'>
                          {log.latencyMs ? formatLatency(log.latencyMs) : '-'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className='mt-2 text-right'>
                <Link to='/sessions' className='text-xs text-primary hover:underline'>
                  {t('sessionsLink')}
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* ⑤ 系统资源 */}
          <div className='mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
            {[
              { label: t('sysModels'), value: formatNumber(stats?.models ?? 0), to: '/models', icon: <Cpu className='h-4 w-4' /> },
              { label: 'Provider', value: formatNumber(stats?.providers ?? 0), to: '/models', icon: <Server className='h-4 w-4' /> },
              { label: t('sysAgents'), value: formatNumber(overview?.agents ?? 0), to: '/agents', icon: <Bot className='h-4 w-4' /> },
              {
                label: t('sysMcpRunning'),
                value: `${overview?.mcp.total ?? 0}（${overview?.mcp.running ?? 0}）`,
                to: '/mcp',
                icon: <Blocks className='h-4 w-4' />,
              },
            ].map((r) => (
              <Link
                key={r.label}
                to={r.to}
                className='flex items-center gap-3 rounded-lg border p-4 transition-colors hover:bg-muted/50'
              >
                <div className='text-muted-foreground'>{r.icon}</div>
                <div>
                  <p className='text-lg font-semibold tabular-nums'>{r.value}</p>
                  <p className='text-xs text-muted-foreground'>{r.label}</p>
                </div>
              </Link>
            ))}
          </div>



        </>
      )}
    </div>
  );
}

