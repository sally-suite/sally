import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Search, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import PageHeader from '@/components/PageHeader';
import { fetchErrorLogs } from '@/api/admin';
import type { ErrorLogRow } from '@/types';

const PAGE_SIZE = 20;

export default function ErrorLogs() {
  const { t } = useTranslation('errorLogs');
  const [rows, setRows] = useState<ErrorLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<ErrorLogRow | null>(null);

  const load = useCallback(async (kw: string, off: number) => {
    setLoading(true);
    try {
      const res = await fetchErrorLogs({ keyword: kw, offset: off, limit: PAGE_SIZE });
      setRows(res.list ?? []);
      setTotal(res.total ?? 0);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load('', 0);
  }, [load]);

  const onPage = (next: number) => {
    setOffset(next);
    load(keyword, next);
  };

  const onSearch = () => {
    setOffset(0);
    load(keyword, 0);
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-auto p-6">
        <PageHeader title={t('title')} description={t('desc')} />

        <div className="mb-4 flex items-center gap-2">
          <div className="relative w-72">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('searchPlaceholder')}
              className="pl-8"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            />
          </div>
          <Button size="sm" onClick={onSearch}>{t('search')}</Button>
        </div>

        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-44">{t('colTime')}</TableHead>
                  <TableHead className="w-16">{t('colMethod')}</TableHead>
                  <TableHead>{t('colPath')}</TableHead>
                  <TableHead className="w-20">{t('colStatus')}</TableHead>
                  <TableHead>{t('colMessage')}</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      {t('empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-sm text-muted-foreground">
                        {row.createdAt ? new Date(row.createdAt).toLocaleString() : '-'}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{row.method}</TableCell>
                      <TableCell className="max-w-xs truncate font-mono text-sm">{row.path}</TableCell>
                      <TableCell>
                        <Badge variant="destructive">{row.statusCode}</Badge>
                      </TableCell>
                      <TableCell className="max-w-sm truncate text-sm">{row.errorMessage || '-'}</TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm" onClick={() => setSelected(row)}>
                          {t('viewDetail')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {!loading && rows.length > 0 && (
              <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
                <span>{t('totalCount', { count: total })}</span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={offset === 0}
                    onClick={() => onPage(Math.max(0, offset - PAGE_SIZE))}
                  >
                    {'<'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={offset + PAGE_SIZE >= total}
                    onClick={() => onPage(offset + PAGE_SIZE)}
                  >
                    {'>'}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('detailTitle')}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-muted-foreground">{t('colTime')}：</span>
                {selected.createdAt ? new Date(selected.createdAt).toLocaleString() : '-'}
              </p>
              <p>
                <span className="text-muted-foreground">{t('colPath')}：</span>
                <span className="font-mono">{selected.method} {selected.path}</span>
              </p>
              {selected.requestId ? (
                <p>
                  <span className="text-muted-foreground">{t('requestId')}：</span>
                  <span className="font-mono">{selected.requestId}</span>
                </p>
              ) : null}
              <div>
                <p className="mb-1 text-muted-foreground">{t('colMessage')}</p>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">
                  {selected.errorMessage || '-'}
                </pre>
              </div>
              {selected.errorStack ? (
                <div>
                  <p className="mb-1 text-muted-foreground">{t('stack')}</p>
                  <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">
                    {selected.errorStack}
                  </pre>
                </div>
              ) : null}
              {selected.requestBody ? (
                <div>
                  <p className="mb-1 text-muted-foreground">{t('requestBody')}</p>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">
                    {selected.requestBody}
                  </pre>
                </div>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
