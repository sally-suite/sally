import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import { fetchStats } from '@/api/admin';
import type { Stats } from '@/types';

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats()
      .then(setStats)
      .catch((e: any) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, []);

  const items = stats
    ? [
        { title: '用户总数', value: stats.users },
        { title: '管理员', value: stats.admins },
        { title: '会话数', value: stats.sessions },
        { title: '消息数', value: stats.messages },
        { title: '模型数', value: stats.models },
        { title: 'Provider 数', value: stats.providers },
      ]
    : [];

  return (
    <div className='p-6'>
      <PageHeader title="概览" description="系统运行概况" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <StatCard key={it.title} title={it.title} value={it.value} />
        ))}
      </div>
      {loading && <p className="mt-4 text-sm text-muted-foreground">加载中...</p>}
    </div>
  );
}
