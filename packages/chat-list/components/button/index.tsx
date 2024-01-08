// import { Button, ButtonProps } from '@chatui/core';

import React, { useEffect, useState } from 'react';
import { Button } from 'chat-list/components/ui/button'
import { Loader2, LucideIcon } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
interface ILogButton {
  loading: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
  icon?: LucideIcon;
  action?: string;
  children: React.ReactNode;
  color?: "secondary" | "default" | "destructive" | "outline" | "ghost" | "link";
  className?: string;
}

export default function index(props: ILogButton) {
  const { action = '', loading, icon, color, onClick, children, className = '', ...rest } = props;
  const [waiting, setWaiting] = useState(loading);
  const onBtnClick: React.MouseEventHandler<HTMLButtonElement> = async (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    try {
      setWaiting(true);
      //   logEvent(action);
      await onClick?.(e);
    } finally {
      setWaiting(false);
    }
  };
  useEffect(() => {
    setWaiting(loading)
  }, [loading])
  const Icon = icon;
  return (
    <Button
      disabled={waiting}
      onClick={onBtnClick}
      className={cn(['w-full h-8 md:w-28', className])}
      {...rest}
    >
      {
        waiting && <Loader2 height={20} width={20} className='rotate' />
      }
      {
        !waiting && Icon && <Icon />
      }

      {children}
    </Button>
  );
}
