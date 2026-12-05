import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface StatCardProps {
  title: string;
  value: ReactNode;
  /** 可选 lucide 图标 */
  icon?: ReactNode;
  /** 值下方的说明文字 */
  subtitle?: ReactNode;
  /** 图标配色 class，如 text-blue-500 */
  iconClassName?: string;
}

export default function StatCard({ title, value, icon, subtitle, iconClassName }: StatCardProps) {
  return (
    <Card>
      <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
        <CardTitle className='text-sm font-medium text-muted-foreground'>{title}</CardTitle>
        {icon && (
          <div className={iconClassName || 'text-muted-foreground [&>svg]:h-4 [&>svg]:w-4'}>
            {icon}
          </div>
        )}
      </CardHeader>
      <CardContent>
        <div className='text-2xl font-bold tabular-nums'>{value}</div>
        {subtitle && <p className='mt-1 text-xs text-muted-foreground'>{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

