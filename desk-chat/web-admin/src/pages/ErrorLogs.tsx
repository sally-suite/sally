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
import DatePicker from '@/components/DatePicker';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import { fetchErrorLogs, fetchErrorLogOptions } from '@/api/admin';
import type { ErrorLogRow, ErrorLogOptions } from '@/types';

const PAGE_SIZE = 20;

function formatTime(v?: string): string {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString();
}

function formatJson(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export default function ErrorLogs() {
  const { t } = useTranslation('errorLogs');
  const [emailInput, setEmailInput] = useState('');
  const [email, setEmail] = useState('');
  const [requestIdInput, setRequestIdInput] = useState('');
  const [requestId, setRequestId] = useState('');
  const [path, setPath] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [offset, setOffset] = useState(0);
  // 查询版本号：点「查询」/「重置」时无条件 +1，保证即使筛选值没变也会重新加载
  const [searchNonce, setSearchNonce] = useState(0);

  const [options, setOptions] = useState<ErrorLogOptions>({ emails: [], paths: [] });
  const [rows, setRows] = useState<ErrorLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchErrorLogs({
        email,
        requestId,
        path,
        keyword,
        startDate: startDate ? new Date(`${startDate}T00:00:00.000`).toISOString() : undefined,
        endDate: endDate ? new Date(`${endDate}T23:59:59.999`).toISOString() : undefined,
        offset,
        limit: PAGE_SIZE,
      });
      setRows(res.list || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      console.error('Failed to load error logs:', err);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [email, requestId, path, keyword, startDate, endDate, offset, searchNonce]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    fetchErrorLogOptions()
      .then((res) => setOptions({ emails: res.emails || [], paths: res.paths || [] }))
      .catch(() => setOptions({ emails: [], paths: [] }));
  }, []);

  function applyFilters() {
    setOffset(0);
    setEmail(emailInput.trim());
    setRequestId(requestIdInput.trim());
    setKeyword(keywordInput.trim());
    // 无条件 bump：即使筛选值与已提交值相同，也强制重新查询
    setSearchNonce((n) => n + 1);
  }

  function resetFilters() {
    setEmailInput('');
    setRequestIdInput('');
    setKeywordInput('');
    setPath('');
    setStartDate('');
    setEndDate('');
    setOffset(0);
    setEmail('');
    setRequestId('');
    setKeyword('');
    setSearchNonce((n) => n + 1);
  }

  const toggleRow = (id: number) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const columns: ColumnDef[] = [
    {
      key: 'createdAt',
      title: t('colTime'),
      render: (row: ErrorLogRow) => <span className="whitespace-nowrap text-xs">{formatTime(row.createdAt)}</span>,
    },
    { key: 'email', title: t('colUser'), render: (row: ErrorLogRow) => <span className="text-xs">{row.email || '-'}</span> },
    {
      key: 'path',
      title: t('colRequest'),
      render: (row: ErrorLogRow) => (
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">{row.method}</span>
          <code className="text-xs">{row.path}</code>
        </div>
      ),
    },
    {
      key: 'statusCode',
      title: t('colStatus'),
      render: (row: ErrorLogRow) => <Badge variant="destructive">{row.statusCode}</Badge>,
    },
    {
      key: 'errorMessage',
      title: t('colError'),
      render: (row: ErrorLogRow) => (
        <span className="max-w-md truncate text-xs text-red-600 dark:text-red-400" title={row.errorMessage || ''}>
          {row.errorMessage || '-'}
        </span>
      ),
    },
    {
      key: 'requestId',
      title: t('colRequestId'),
      render: (row: ErrorLogRow) => <code className="text-xs text-muted-foreground">{row.requestId || '-'}</code>,
    },
    { key: 'ip', title: 'IP', render: (row: ErrorLogRow) => <span className="text-xs text-muted-foreground">{row.ip || '-'}</span> },
    {
      key: '_expand',
      title: '',
      render: (row: ErrorLogRow) =>
        (row.errorStack || row.requestBody)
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
            placeholder={t('userPh')}
            className="w-56"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
          <Select
            value={path || '__all__'}
            onValueChange={(v) => { setPath(v === '__all__' ? '' : v); setOffset(0); }}
          >
            <SelectTrigger className="w-48"><SelectValue placeholder={t('pathPh')} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('allPaths')}</SelectItem>
              {options.paths.map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            placeholder={t('requestIdPh')}
            className="w-64"
            value={requestIdInput}
            onChange={(e) => setRequestIdInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
          <Input
            placeholder={t('keywordPh')}
            className="w-56"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
          <DatePicker
            value={startDate}
            onChange={(v) => { setStartDate(v); setOffset(0); }}
            placeholder={t('startDatePh')}
          />
          <span className="text-sm text-muted-foreground">{t('to')}</span>
          <DatePicker
            value={endDate}
            onChange={(v) => { setEndDate(v); setOffset(0); }}
            placeholder={t('endDatePh')}
          />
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
            onRowClick={(row: ErrorLogRow) => (row.errorStack || row.requestBody) && toggleRow(row.id)}
            isRowExpanded={(row: ErrorLogRow) => !!expanded[row.id] && !!(row.errorStack || row.requestBody)}
            renderExpanded={(row: ErrorLogRow) => (
              <div className="space-y-2">
                <div>
                  <div className="mb-1 text-xs font-medium text-muted-foreground">
                    {t('errorDetail')} — {row.method} {row.path}
                  </div>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all text-xs text-red-600 dark:text-red-400">
                    {row.errorMessage || '-'}
                  </pre>
                </div>
                {row.errorStack && (
                  <div>
                    <div className="mb-1 text-xs font-medium text-muted-foreground">{t('errorStack')}</div>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">
                      {row.errorStack}
                    </pre>
                  </div>
                )}
                {row.requestBody && (
                  <div>
                    <div className="mb-1 text-xs font-medium text-muted-foreground">
                      {t('reqParams', { path: row.path })}
                    </div>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">
                      {formatJson(row.requestBody, t('noRequestBody'))}
                    </pre>
                  </div>
                )}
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
