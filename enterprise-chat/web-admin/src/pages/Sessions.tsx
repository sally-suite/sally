import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Loader2, RefreshCw, Search, X, MessageSquare, GitBranch, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import SessionTreeView from '@/components/SessionTreeView';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import {
  fetchSessionLogs,
  fetchSessionDetail,
  fetchSessionStats,
  fetchSessionOptions,
  fetchSessionLlmCalls,
} from '@/api/admin';
import type {
  SessionLogRow,
  SessionLogOptions,
  SessionStats,
  SessionDetail,
  SessionLlmCallRow,
} from '@/types';

const RANGE_OPTIONS = [
  { label: '近 7 天', value: 7 },
  { label: '近 30 天', value: 30 },
  { label: '近 90 天', value: 90 },
];

const PAGE_SIZE = 20;

const chartConfig = {
  sessions: { label: '会话数', color: 'var(--chart-1)' },
  messages: { label: '消息数', color: 'var(--chart-2)' },
} satisfies ChartConfig;

type DetailTab = 'memory' | 'tree' | 'llm';

/** Human label for a session source value. */
function sourceLabel(source?: string): string {
  if (!source || source === 'chat') return '聊天';
  return source;
}

function sourceBadgeCls(source?: string): string {
  if (!source || source === 'chat') return 'bg-blue-500/10 text-blue-600';
  return 'bg-violet-500/10 text-violet-600';
}

/** Extract a displayable text from a message / memory content that may be a string or object. */
function extractText(content: any): string {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => (typeof p === 'string' ? p : p?.text || p?.type || ''))
      .filter(Boolean)
      .join('\n');
  }
  if (typeof content === 'object') {
    if (typeof content.content === 'string') return content.content;
    if (typeof content.text === 'string') return content.text;
    if (typeof content.text === 'object' && content.text !== null) {
      const inner = extractText(content.text);
      if (inner) return inner;
    }
    try {
      return JSON.stringify(content, null, 2);
    } catch {
      return String(content);
    }
  }
  return String(content);
}

function roleLabel(m: any): string {
  if (!m) return '消息';
  if (m.role === 'user') return '用户';
  if (m.role === 'assistant' || m.type === 'assistant' || m.type === 'ai') return '模型';
  if (m.type === 'tool' || m.tool) return '工具';
  if (m.type === 'card') return '卡片';
  return m.role || m.type || '消息';
}

function formatTime(v?: string): string {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString();
}


export default function Sessions() {
  const [days, setDays] = useState(30);
  const [emailInput, setEmailInput] = useState('');
  const [email, setEmail] = useState('');
  const [model, setModel] = useState('');
  const [source, setSource] = useState('');
  const [offset, setOffset] = useState(0);

  const [options, setOptions] = useState<SessionLogOptions>({ emails: [], models: [] });
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [rows, setRows] = useState<SessionLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [tab, setTab] = useState<DetailTab>('memory');

  const loadOptions = useCallback(async () => {
    try {
      setOptions(await fetchSessionOptions());
    } catch (e: any) {
      toast.error(e.message || '加载筛选选项失败');
    }
  }, []);

  const loadList = useCallback(async (off: number) => {
    setLoading(true);
    try {
      const page = await fetchSessionLogs({ email, model, source, offset: off, limit: PAGE_SIZE });
      setRows(page.list);
      setTotal(page.total);
    } catch (e: any) {
      toast.error(e.message || '加载会话列表失败');
    } finally {
      setLoading(false);
    }
  }, [email, model, source]);

  const loadStats = useCallback(async (d: number) => {
    setStatsLoading(true);
    try {
      setStats(await fetchSessionStats(d, { email, model }));
    } catch (e: any) {
      toast.error(e.message || '加载会话统计失败');
    } finally {
      setStatsLoading(false);
    }
  }, [email, model]);

  useEffect(() => { loadOptions(); }, [loadOptions]);
  useEffect(() => { loadList(offset); }, [loadList, offset]);
  useEffect(() => { loadStats(days); }, [loadStats, days]);

  const applyEmail = () => {
    setEmail(emailInput.trim());
    setOffset(0);
  };
  const applyModel = (v: string) => {
    setModel(v === '__all__' ? '' : v);
    setOffset(0);
  };
  const applySource = (v: string) => {
    setSource(v === '__all__' ? '' : v);
    setOffset(0);
  };

  const refresh = () => {
    loadOptions();
    loadList(offset);
    loadStats(days);
  };

  const openDetail = useCallback(async (id: string) => {
    setDetail(null);
    setTab('memory');
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const d = await fetchSessionDetail(id);
      // Non-chat operations carry no messages/memory — default to the
      // LLM-calls tab so the records are immediately visible.
      setTab(d?.source && d.source !== 'chat' ? 'llm' : 'memory');
      setDetail(d);
      // Fallback: if detail has no llmCalls, fetch via the dedicated API.
      if (d && !d.llmCalls) {
        try { setDetail({ ...d, llmCalls: await fetchSessionLlmCalls(id) }); } catch { /* ignore */ }
      }
    } catch (e: any) {
      toast.error(e.message || '加载会话详情失败');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const closeDrawer = () => setDrawerOpen(false);

  const columns = useMemo<ColumnDef[]>(() => [
    {
      key: 'id',
      title: '会话 ID',
      render: (r: SessionLogRow) => (
        <span className="block max-w-[220px] truncate font-mono text-xs text-muted-foreground" title={r.id}>
          {r.id}
        </span>
      ),
    },
    { key: 'email', title: '用户' },
    {
      key: 'source',
      title: '来源',
      render: (r: SessionLogRow) => (
        <span className={`inline-block shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${sourceBadgeCls(r.source)}`}>
          {sourceLabel(r.source)}
        </span>
      ),
    },
    { key: 'model', title: '模型', render: (r: SessionLogRow) => r.model || '-' },
    {
      key: 'input',
      title: '输入摘要',
      render: (r: SessionLogRow) => (
        <span className="block max-w-[260px] truncate">{r.input || '-'}</span>
      ),
    },
    // { key: 'messageCount', title: '消息数' },
    { key: 'memoryCount', title: '消息数' },
    {
      key: 'llmCallCount',
      title: 'LLM 调用',
      render: (r: SessionLogRow) => r.llmCallCount || 0,
    },
    {
      key: 'createdAt',
      title: '创建时间',
      render: (r: SessionLogRow) => formatTime(r.createdAt),
    },
    {
      key: 'updatedAt',
      title: '更新时间',
      render: (r: SessionLogRow) => formatTime(r.updatedAt),
    },
  ], []);

  const chartData = useMemo(() => stats?.trend ?? [], [stats]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="p-6">
      {/* ── Filters ─────────────────────────────── */}
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="按用户 ID / 邮箱过滤"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applyEmail()}
            />
          </div>
          <Button variant="outline" size="sm" onClick={applyEmail}>
            搜索
          </Button>

          <Select value={model || '__all__'} onValueChange={applyModel}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="全部模型" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部模型</SelectItem>
              {options.models.map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={source || '__all__'} onValueChange={applySource}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="全部来源" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部来源</SelectItem>
              <SelectItem value="chat">聊天</SelectItem>
              <SelectItem value="__non_chat__">非聊天操作</SelectItem>
              {(options.sources || []).map((s) => (
                <SelectItem key={s} value={s}>{sourceLabel(s)}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={refresh}>
            <RefreshCw className="h-4 w-4" /> 刷新
          </Button>

          <div className="ml-auto flex gap-1 rounded-md border p-0.5">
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
        </CardContent>
      </Card>

      {/* ── Chart (Langfuse-style time series) ───── */}
      <Card className="mb-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            会话时间分布（近 {days} 天）
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-muted-foreground">会话总数：</span>
              <span className="font-semibold">{stats?.totalSessions ?? 0}</span>
            </div>
            <div>
              <span className="text-muted-foreground">消息总数：</span>
              <span className="font-semibold">{stats?.totalMessages ?? 0}</span>
            </div>
          </div>
          {statsLoading && !stats ? (
            <p className="text-sm text-muted-foreground">加载中...</p>
          ) : (
            <ChartContainer config={chartConfig} className="h-[220px] w-full">
              <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={24}
                  tickFormatter={(v: string) => v.slice(5)}
                />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={40} />
                <ChartTooltip
                  cursor={{ fill: 'var(--muted)' }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(v) => v}
                      formatter={(value, name) => (
                        <div className="flex w-full items-center justify-between gap-6">
                          <span className="text-muted-foreground">{name}</span>
                          <span className="font-mono font-medium">{value}</span>
                        </div>
                      )}
                    />
                  }
                />
                <Bar dataKey="sessions" fill="var(--color-sessions)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="messages" fill="var(--color-messages)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      {/* ── Table ────────────────────────────────── */}
      <Card>
        <CardHeader className="flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            会话列表
          </CardTitle>
          <span className="text-sm text-muted-foreground">共 {total} 条</span>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={rows}
            loading={loading}
            emptyText="暂无会话记录"
            onRowClick={(row) => openDetail((row as SessionLogRow).id)}
          />
          <div className="flex items-center justify-between border-t px-4 py-3">
            <span className="text-sm text-muted-foreground">
              第 {currentPage} / {totalPages} 页
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                上一页
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                下一页
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <DetailDrawer
        open={drawerOpen}
        loading={detailLoading}
        detail={detail}
        tab={tab}
        setTab={setTab}
        onClose={closeDrawer}
      />
    </div>
  );
}

// ── Detail Drawer ─────────────────────────────────────
interface DetailDrawerProps {
  open: boolean;
  loading: boolean;
  detail: SessionDetail | null;
  tab: DetailTab;
  setTab: (t: DetailTab) => void;
  onClose: () => void;
}

function DetailDrawer({ open, loading, detail, tab, setTab, onClose }: DetailDrawerProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-y-0 right-0 flex w-full max-w-[640px] flex-col bg-background shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate font-mono text-sm font-semibold">{detail?.id || '加载中...'}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              {detail ? `${detail.email || '-'} · ${detail.model || '-'}` : ''}
              {detail?.source && (
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${sourceBadgeCls(detail.source)}`}>
                  {sourceLabel(detail.source)}
                </span>
              )}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b px-3">
          {[
            // { key: 'messages' as DetailTab, label: '消息', icon: <MessageSquare className="h-4 w-4" /> },
            { key: 'memory' as DetailTab, label: '消息', icon: <MessageSquare className="h-4 w-4" /> },
            { key: 'llm' as DetailTab, label: 'LLM 调用', icon: <Sparkles className="h-4 w-4" /> },
            { key: 'tree' as DetailTab, label: '会话分支', icon: <GitBranch className="h-4 w-4" /> },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors ${
                tab === t.key
                  ? 'border-primary font-medium text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex h-40 items-center justify-center text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> 加载中...
            </div>
          ) : !detail ? (
            <p className="text-sm text-muted-foreground">无数据</p>
          ) : (
            <>
              {/* Session meta */}
              <div className="mb-4 grid grid-cols-2 gap-3 rounded-md border bg-muted/30 p-3 text-xs">
                <Meta label="创建时间" value={formatTime(detail.createdAt)} />
                <Meta label="更新时间" value={formatTime(detail.updatedAt)} />
                <Meta label="Agent" value={detail.agent || '-'} />
                <Meta label="模型" value={detail.model || '-'} />
                <Meta label="来源" value={sourceLabel(detail.source)} />
                <Meta label="LLM 调用数" value={String(detail.llmCalls?.length ?? 0)} />
              </div>

              {tab === 'memory' && <MemoryList memory={detail.memory} />}
              {tab === 'llm' && <LlmCallsList calls={detail.llmCalls ?? []} />}
              {tab === 'tree' && (
                <div className="space-y-3">
                  {detail.tree ? (
                    <SessionTreeView tree={detail.tree} />
                  ) : (
                    <p className="text-sm text-muted-foreground">该会话暂无分支树数据</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate font-medium">{value}</div>
    </div>
  );
}


// ── Memory list ───────────────────────────────────────
function MemoryList({ memory }: { memory: any[] }) {
  if (!memory || memory.length === 0) {
    return <p className="text-sm text-muted-foreground">暂无消息</p>;
  }
  return (
    <div className="space-y-3">
      {memory.map((mem, i) => (
        <MemoryItem key={mem?.key ?? i} m={mem} />
      ))}
    </div>
  );
}

/** Deep-copy a tool call, parsing the function.arguments JSON string into an object for readable display. */
function parseToolCall(tc: any): any {
  if (!tc || typeof tc !== 'object') return tc;
  const fn = tc.function ?? {};
  let parsed: any = fn.arguments;
  if (typeof fn.arguments === 'string' && fn.arguments.trim()) {
    try {
      parsed = JSON.parse(fn.arguments);
    } catch {
      parsed = fn.arguments;
    }
  }
  return {
    id: tc.id,
    type: tc.type,
    function: { name: fn.name, arguments: parsed },
  };
}

/** Reusable collapsible JSON block, collapsed by default (可点击展开/收起). */
function JsonBlock({ label, data, defaultCollapsed = true }: { label?: string; data: any; defaultCollapsed?: boolean }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  let json: string;
  try {
    json = JSON.stringify(typeof data === 'string' ? JSON.parse(data) : data, null, 2);
  } catch {
    json = typeof data === 'string' ? data : String(data);
  }
  const lineCount = json.split('\n').length;
  return (
    <div className="overflow-hidden rounded-md border">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="flex w-full items-center justify-between gap-2 bg-muted/20 px-2.5 py-1.5 text-left text-xs hover:bg-muted/40"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium text-muted-foreground">{label ?? 'JSON'}</span>
          <span className="shrink-0 rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
            {lineCount} 行
          </span>
        </span>
        <span className="shrink-0 font-medium text-muted-foreground">{collapsed ? '展开' : '收起'}</span>
      </button>
      {!collapsed && (
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words bg-card p-3 font-mono text-xs leading-relaxed">
          {json}
        </pre>
      )}
    </div>
  );
}

function MemoryItem({ m }: { m: any }) {
  const role = roleLabel(m);
  const roleCls =
    role === '用户'
      ? 'bg-blue-500/10 text-blue-600'
      : role === '工具'
        ? 'bg-amber-500/10 text-amber-600'
        : role === '模型'
          ? 'bg-emerald-500/10 text-emerald-600'
          : 'bg-muted text-muted-foreground';
  const toolCalls = Array.isArray(m?.tool_calls) && m.tool_calls.length > 0 ? m.tool_calls : null;

  return (
    <div className="rounded-md border bg-muted/20 p-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${roleCls}`}>{role}</span>
          {m?.name != null && m.name !== '' && (
            <span className="truncate font-mono text-[11px] text-muted-foreground" title={String(m.name)}>
              {String(m.name)}
            </span>
          )}
        </div>
        {m?.key != null && (
          <span className="truncate font-mono text-[11px] text-muted-foreground" title={String(m.key)}>
            {String(m.key)}
          </span>
        )}
      </div>

      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">
        {extractText(m?.content)}
      </pre>

      {m?.tool_call_id != null && m.tool_call_id !== '' && (
        <div className="mt-2 text-xs text-muted-foreground">
          <span className="font-medium">tool_call_id:</span>{' '}
          <span className="font-mono">{String(m.tool_call_id)}</span>
        </div>
      )}
      {m?.reasoning_content != null && m.reasoning_content !== '' && (
        <div className="mt-2 rounded-md border bg-muted/30 p-2 text-xs">
          <div className="mb-1 font-medium text-muted-foreground">思考过程 (reasoning_content)</div>
          <pre className="whitespace-pre-wrap break-words font-sans leading-relaxed">{String(m.reasoning_content)}</pre>
        </div>
      )}
      {toolCalls && (
        <div className="mt-2 space-y-2">
          {toolCalls.map((tc, ti) => (
            <JsonBlock
              key={ti}
              label={`工具调用: ${tc?.function?.name ?? `#${ti + 1}`}`}
              data={parseToolCall(tc)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
// ── LLM calls list (session_llm_calls rows) ───────────
function LlmCallsList({ calls }: { calls: SessionLlmCallRow[] }) {
  if (!calls || calls.length === 0) {
    return <p className="text-sm text-muted-foreground">该会话暂无 LLM 调用记录</p>;
  }
  return (
    <div className="space-y-3">
      {calls.map((call, i) => (
        <LlmCallItem key={call.id ?? i} call={call} index={i} />
      ))}
    </div>
  );
}

function LlmCallItem({ call, index }: { call: SessionLlmCallRow; index: number }) {
  const requestRaw = safeJsonParse(call.request) ?? call.request;
  const messages = Array.isArray(requestRaw) ? requestRaw : requestRaw?.messages ?? [];
  // response is a full assistant message object: { role, content, tool_calls?, reasoning_content? }
  const responseMsg = safeJsonParse(call.response) ?? call.response;
  const responseText = extractText(
    typeof responseMsg === 'object' && responseMsg !== null && !Array.isArray(responseMsg)
      ? responseMsg.content
      : responseMsg
  );
  const responseToolCalls =
    Array.isArray((responseMsg as any)?.tool_calls) && (responseMsg as any).tool_calls.length > 0
      ? (responseMsg as any).tool_calls.map(parseToolCall)
      : null;

  return (
    <div className="rounded-md border bg-muted/20 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded bg-violet-500/10 px-1.5 py-0.5 font-medium text-violet-600">
          #{index + 1}
        </span>
        <span className="font-medium">{call.model || '-'}</span>
        {call.provider && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">{call.provider}</span>
        )}
        {call.source && call.source !== 'chat' && (
          <span className="rounded bg-violet-500/10 px-1.5 py-0.5 font-medium text-violet-600">
            {sourceLabel(call.source)}
          </span>
        )}
        {call.stream && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">流式</span>
        )}
        <span className="ml-auto text-muted-foreground">{formatTime(call.createdAt)}</span>
      </div>

      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>输入 tokens：<span className="font-mono font-medium">{call.promptTokens ?? 0}</span></span>
        <span>输出 tokens：<span className="font-mono font-medium">{call.completionTokens ?? 0}</span></span>
        <span>总 tokens：<span className="font-mono font-medium">{call.totalTokens ?? 0}</span></span>
        <span>耗时：<span className="font-mono font-medium">{call.latencyMs != null ? `${call.latencyMs} ms` : '-'}</span></span>
        {call.status && call.status !== 'success' && (
          <span className="rounded bg-red-500/10 px-1.5 py-0.5 font-medium text-red-600">{call.status}</span>
        )}
      </div>

      {responseText && (
        <div className="mb-2 rounded-md border bg-card p-2">
          <div className="mb-1 text-xs font-medium text-muted-foreground">响应</div>
          <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">
            {responseText}
          </pre>
        </div>
      )}

      {responseToolCalls && (
        <div className="mb-2 space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">工具调用（{responseToolCalls.length}）</div>
          {responseToolCalls.map((tc: any, ti: number) => (
            <JsonBlock key={ti} label={`工具调用: ${tc?.function?.name ?? `#${ti + 1}`}`} data={tc} />
          ))}
        </div>
      )}

      {Array.isArray(messages) && messages.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">请求消息（{messages.length} 条）</div>
          {messages.map((m: any, mi: number) => (
            <MessageBubble key={mi} m={m} />
          ))}
        </div>
      )}

      <details className="mt-2">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          查看原始 JSON
        </summary>
        <JsonBlock label="request" data={call.request} />
        <JsonBlock label="response" data={call.response} />
      </details>
    </div>
  );
}

/** Compact request-message bubble used inside an LLM call item. */
function MessageBubble({ m }: { m: any }) {
  const role = roleLabel(m);
  const roleCls =
    role === '用户'
      ? 'bg-blue-500/10 text-blue-600'
      : role === '模型'
        ? 'bg-emerald-500/10 text-emerald-600'
        : 'bg-muted text-muted-foreground';
  const text = extractText(m?.content);

  return (
    <div className="rounded-md border bg-card p-2">
      <span className={`mr-2 rounded px-1.5 py-0.5 text-[11px] font-medium ${roleCls}`}>{role}</span>
      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
        {text || '(空)'}
      </pre>
    </div>
  );
}

/** Safe JSON.parse for string payloads. */
function safeJsonParse(v: any): any {
  if (typeof v !== 'string' || !v.trim()) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}
