import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Plus, RefreshCw } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import DataTable, { type ColumnDef } from '@/components/DataTable';
import UserFormModal from '@/components/UserFormModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
import type { UserRow } from '@/types';

const PAGE_SIZE = 20;

export default function Users() {
  const [list, setList] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const me = getSessionUser();

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchUsers(keyword, (page - 1) * PAGE_SIZE, PAGE_SIZE);
      setList(res.list);
      setTotal(res.total);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [keyword, page]);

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
      toast.success('已删除');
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
    { key: 'email', title: '邮箱' },
    { key: 'name', title: '姓名' },
    {
      key: 'isAdmin',
      title: '角色',
      render: (row) => (row.isAdmin ? <Badge>管理员</Badge> : <Badge variant="secondary">用户</Badge>),
    },
    {
      key: 'enabled',
      title: '启用',
      render: (row) => <Switch checked={row.enabled} onCheckedChange={(c) => toggleEnabled(row, !!c)} />,
    },
    {
      key: 'createdAt',
      title: '注册时间',
      render: (row) => (row.createdAt ? new Date(row.createdAt).toLocaleString() : ''),
    },
    {
      key: 'action',
      title: '操作',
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
            编辑
          </Button>
          {row.email !== me?.email && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="destructive">删除</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>确认删除该用户？</AlertDialogTitle>
                  <AlertDialogDescription>该操作不可撤销。</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onRemove(row)}>删除</AlertDialogAction>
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
        title="用户管理"
        description="管理登录用户、角色与账号状态"
        extra={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="搜索邮箱/姓名"
              className="w-56"
              onKeyDown={(e: any) => {
                if (e.key === 'Enter') {
                  setKeyword(e.currentTarget.value);
                  setPage(1);
                }
              }}
            />
            <Button variant="outline" onClick={() => load()}>
              <RefreshCw className="h-4 w-4" />
              刷新
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              新增用户
            </Button>
          </div>
        }
      />
      <DataTable columns={columns} data={list} loading={loading} />
      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">共 {total} 条记录</span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            上一页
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
            下一页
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
