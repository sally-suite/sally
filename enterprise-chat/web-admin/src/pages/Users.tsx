import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Plus, RefreshCw, X } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import UserFormModal from '@/components/UserFormModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { fetchUsers, removeUser, updateUser } from '@/api/admin';
import { getSessionUser } from '@/api/client';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { UserRow } from '@/types';

const PAGE_SIZE = 20;

type RoleTab = 'user' | 'admin';

export default function Users() {
  const { t } = useTranslation(['users', 'common']);
  const [list, setList] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  // 搜索输入框的即时值，防抖 300ms 后同步到 keyword 触发查询
  const [searchText, setSearchText] = useState('');

  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [role, setRole] = useState<RoleTab>('user');
  const me = getSessionUser();

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // 输入防抖：停止输入 300ms 后才触发查询
  useEffect(() => {
    const timer = setTimeout(() => {
      setKeyword(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const clearSearch = () => {
    setSearchText('');
    setKeyword('');
    setPage(1);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchUsers(keyword, (page - 1) * PAGE_SIZE, PAGE_SIZE, role);
      setList(res.list);
      setTotal(res.total);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [keyword, page, role]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleEnabled = async (row: UserRow, enabled: boolean) => {
    try {
      await updateUser({ id: row.id, enabled });
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const onRemove = async (row: UserRow) => {
    try {
      await removeUser(row.id);
      toast.success(t('deleted'));
      if (list.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        load();
      }
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const columns: ColumnDef[] = [
    { key: 'email', title: t('colEmail') },
    { key: 'name', title: t('colName') },
    {
      key: 'enabled',
      title: t('colEnabled'),
      render: (row) => <Switch checked={row.enabled} onCheckedChange={(c) => toggleEnabled(row, !!c)} />,
    },
    {
      key: 'createdAt',
      title: t('colCreatedAt'),
      render: (row) => (row.createdAt ? new Date(row.createdAt).toLocaleString() : ''),
    },
    {
      key: 'action',
      title: t('common:actions'),
      render: (row) => (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(row);
              setOpen(true);
            }}
          >
            {t('common:edit')}
          </Button>
          {row.email !== me?.email && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="destructive">{t('common:delete')}</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('deleteTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>{t('deleteDesc')}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('common:cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onRemove(row)}>{t('common:delete')}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className='p-6'>
      <PageHeader
        title={t('title')}
        description={t('description')}
        extra={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Input
                value={searchText}
                placeholder={t('searchPlaceholder')}
                className="w-56 pr-8"
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e: any) => {
                  // Enter 立即查询（跳过防抖等待）
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setKeyword(e.currentTarget.value.trim());
                    setPage(1);
                  }
                }}
              />
              {searchText && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={t('common:clear')}
                  onClick={clearSearch}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button variant="outline" onClick={() => load()}>
              <RefreshCw className="h-4 w-4" />
              {t('refresh')}
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              {t('addUser')}
            </Button>
          </div>
        }
      />
      <Tabs
        value={role}
        onValueChange={(v) => {
          setRole(v as RoleTab);
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList>
          <TabsTrigger value="user">{t('tabUser')}</TabsTrigger>
          <TabsTrigger value="admin">{t('tabAdmin')}</TabsTrigger>
        </TabsList>
      </Tabs>
      <DataTable columns={columns} data={list} loading={loading} />
      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{t('totalRecords', { count: total })}</span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {t('prevPage')}
          </Button>
          <span className="text-sm text-muted-foreground">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            {t('nextPage')}
          </Button>
        </div>
      </div>
      <UserFormModal
        open={open}
        editing={editing}
        onOpenChange={setOpen}
        onSaved={() => {
          setOpen(false);
          load();
        }}
      />
    </div>
  );
}
