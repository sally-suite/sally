import React, { useEffect } from 'react';

import { cn } from 'chat-list/lib/utils';
import Button from 'chat-list/components/button';
import sheetApi from '@api/sheet'
interface IChatListProps {
  className?: string;
}

const App = (props: IChatListProps) => {
  const { className } = props;
  const create = async () => {
    const list = [
      ['Bar', 'Orders', 'City', '', ['Orders']],
      ['Pie', 'Orders', 'City', '', ['Sales']],
      ['Column', 'Revenue', 'City', '', ['Orders', 'Revenue']]
    ]
    for (let i = 0; i < list.length; i++) {
      const arg = list[i];
      await sheetApi.AddChart({
        address: '',
        title: arg[1] as any,
        type: arg[0] as any,
        xAxisTitle: arg[2] as any,
        yAxisTitles: arg[4] as any,
        yAxisTitle: '',
        isStack: false
      })
    }
  }
  const format = async () => {
    await sheetApi.formatTable()
  }

  useEffect(() => {

    const loading = document.getElementById('loading');
    if (loading) {
      loading.remove();
    }

  }, []);

  return (
    <div className={cn('flex flex-col h-screen relative bg-white', className)}>
      <Button onClick={create}>
        Create
      </Button>
      <Button onClick={format}>
        Format
      </Button>
    </div>

  );
};

export default App;
