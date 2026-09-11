import { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, RefreshCw, Search, ChevronDown, ChevronRight } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import { fetchAuditLogs, fetchAuditLogOptions } from '@/api/admin';
import type { AuditLogRow, AuditLogOptions } from '@/types';

/** Module value → i18n key (auditLogs namespace). */
const MODULE_KEYS: Record<string, string> = {
  users: 'modUsers',
  models: 'modModels',
  skills: 'modSkills',
  agents: 'modAgents',
  mcp: 'modMcp',
  config: 'modConfig',
  'format-presets': 'modFormatPresets',
  'user-prompts': 'modUserPrompts',
  tools: 'modTools',
  sessions: 'modSessions',
  auth: 'modAuth',
  admin: 'modOther',
};

const PAGE_SIZE = 20;

function formatTime(v?: string): string {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString();
}

function moduleLabel(m: string | undefined, t: (k: string) => string): string {
  if (!m) return t('modOther');
  return MODULE_KEYS[m] ? t(MODULE_KEYS[m]) : m;
}

/** 展开行中格式化请求参数 JSON。 */
function formatRequestBody(row: AuditLogRow, noBodyText: string): string {
  if (!row.requestBody) return noBodyText;
  try {
    return JSON.stringify(JSON.parse(row.requestBody), null, 2);
  } catch {
    return row.requestBody;
  }
}

export default function AuditLogs() {
  const { t } = useTranslation('auditLogs');
  const [emailInput, setEmailInput] = useState('');
  const [email, setEmail] = useState('');
  const [module, setModule] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [failedOnly, setFailedOnly] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [offset, setOffset] = useState(0);
  // 查询版本号：点「查询」/「重置」时无条件 +1，保证即使筛选值没变也会重新加载
  const [searchNonce, setSearchNonce] = useState(0);

  const [options, setOptions] = useState<AuditLogOptions>({ emails: [], modules: [] });
  const [rows, setRows] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAuditLogs({
        email,
        module,
        keyword,
        failedOnly,
        // 日期选择器只给到"YYYY-MM-DD"（无时区）。为避免服务器时区与浏览器时区
        // 不一致导致过滤边界偏移，这里在浏览器端按本地时区转成带时区的 ISO 时间戳：
        // 起始取当天本地 00:00:00.000，结束取当天本地 23:59:59.999。
        startDate: startDate ? new Date(`${startDate}T00:00:00.000`).toISOString() : undefined,
        endDate: endDate ? new Date(`${endDate}T23:59:59.999`).toISOString() : undefined,
        offset,
        limit: PAGE_SIZE,
      });
      setRows(res.list || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      console.error('Failed to load audit logs:', err);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [email, module, keyword, failedOnly, startDate, endDate, offset, searchNonce]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    fetchAuditLogOptions()
      .then((res) => setOptions({ emails: res.emails || [], modules: res.modules || [] }))
      .catch(() => setOptions({ emails: [], modules: [] }));
  }, []);

  function applyFilters() {
    setOffset(0);
    setEmail(emailInput.trim());
    setKeyword(keywordInput.trim());
    // 无条件 bump：即使 email/keyword 与已提交值相同，也强制重新查询
    setSearchNonce((n) => n + 1);
  }

  function resetFilters() {
    setEmailInput('');
    setKeywordInput('');
    setModule('');
    setFailedOnly(false);
    setStartDate('');
    setEndDate('');
    setOffset(0);
    setEmail('');
    setKeyword('');
    // 无条件 bump：即使重置后的值与当前已提交值相同，也强制重新查询
    setSearchNonce((n) => n + 1);
  }

  const toggleRow = (id: number) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const columns: ColumnDef[] = [
    {
      key: 'createdAt',
      title: t('colTime'),
      render: (row: AuditLogRow) => <span className="whitespace-nowrap text-xs">{formatTime(row.createdAt)}</span>,
    },
    { key: 'email', title: t('colOperator'), render: (row: AuditLogRow) => <span className="text-xs">{row.email || '-'}</span> },
    { key: 'module', title: t('colModule'), render: (row: AuditLogRow) => moduleLabel(row.module, t) },
    { key: 'action', title: t('colAction'), render: (row: AuditLogRow) => <span className="font-medium">{row.action || '-'}</span> },
    {
      key: 'path',
      title: t('colRequest'),
      render: (row: AuditLogRow) => (
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">{row.method}</span>
          <code className="text-xs">{row.path}</code>
        </div>
      ),
    },
    {
      key: 'success',
      title: t('colResult'),
      render: (row: AuditLogRow) => (
        row.success
          ? <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600">{t('success')}</Badge>
          : <Badge variant="destructive">{t('fail', { status: row.status ?? '' })}</Badge>
      ),
    },
    {
      key: 'durationMs',
      title: t('colDuration'),
      render: (row: AuditLogRow) => <span className="text-xs text-muted-foreground">{row.durationMs != null ? `${row.durationMs} ms` : '-'}</span>,
    },
    { key: 'ip', title: 'IP', render: (row: AuditLogRow) => <span className="text-xs text-muted-foreground">{row.ip || '-'}</span> },
    {
      key: '_expand',
      title: '',
      render: (row: AuditLogRow) =>
        row.requestBody
          ? (expanded[row.id]
              ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
              : <ChevronRight className="h-4 w-4 text-muted-foreground" />)
          : null,
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t('title')}</h1>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {t('refresh')}
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-muted-foreground">{t('filter')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Input
            placeholder={t('operatorPh')}
            className="w-56"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
          <Select
            value={module || '__all__'}
            onValueChange={(v) => { setModule(v === '__all__' ? '' : v); setOffset(0); }}
          >
            <SelectTrigger className="w-40"><SelectValue placeholder={t('modulePh')} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('allModules')}</SelectItem>
              {(options.modules.length ? options.modules : Object.keys(MODULE_KEYS)).map((m) => (
                <SelectItem key={m} value={m}>{moduleLabel(m, t)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            placeholder={t('keywordPh')}
            className="w-64"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
          <Input
            type="date"
            className="w-36"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setOffset(0); }}
          />
          <span className="text-sm text-muted-foreground">{t('to')}</span>
          <Input
            type="date"
            className="w-36"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setOffset(0); }}
          />
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={failedOnly}
              onChange={(e) => { setFailedOnly(e.target.checked); setOffset(0); }}
            />
            {t('failedOnly')}
          </label>
          <Button size="sm" onClick={applyFilters}>
            <Search className="h-4 w-4" />
            {t('search')}
          </Button>
          <Button size="sm" variant="ghost" onClick={resetFilters}>{t('reset')}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            data={rows}
            loading={loading}
            emptyText={t('empty')}
            onRowClick={(row: AuditLogRow) => row.requestBody && toggleRow(row.id)}
            isRowExpanded={(row: AuditLogRow) => !!expanded[row.id] && !!row.requestBody}
            renderExpanded={(row: AuditLogRow) => (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">
                  {t('reqParams', { path: row.path })}
                </div>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">
                  {formatRequestBody(row, t('noRequestBody'))}
                </pre>
              </div>
            )}
          />
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span>{t('totalCount', { count: total })}</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                {t('prevPage')}
              </Button>
              <span>{currentPage} / {totalPages}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                {t('nextPage')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
