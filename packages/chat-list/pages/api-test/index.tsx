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
    const list = [['Bar', 'Orders', 'City', '', ['Orders']], ['Pie', 'Orders', 'City', '', ['Orders']]]
    for (let i = 0; i < list.length; i++) {
      const arg = list[i];
      await sheetApi.AddChart(...arg)
    }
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
    </div>

  );
};

export default App;
