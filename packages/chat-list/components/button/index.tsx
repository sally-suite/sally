// import { Button, ButtonProps } from '@chatui/core';

import React, { useState } from 'react';
import { Button } from 'chat-list/components/ui/button'
import { Loader2, LucideIcon } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
interface ILogButton {
  onClick: (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
  icon?: LucideIcon;
  action?: string;
  children: React.ReactNode;
  color?: "secondary" | "default" | "destructive" | "outline" | "ghost" | "link";
  className?: string;
}

export default function index(props: ILogButton) {
  const { action = '', icon, color, onClick, children, className = '', ...rest } = props;
  const [loading, setLoading] = useState(false);
  const onBtnClick: React.MouseEventHandler<HTMLButtonElement> = async (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    try {
      setLoading(true);
      //   logEvent(action);
      await onClick?.(e);
    } finally {
      setLoading(false);
    }
  };
  const Icon = icon;
  return (
    <Button
      disabled={loading}
      onClick={onBtnClick}
      className={cn(['w-full h-8 md:w-28', className])}
      {...rest}
    >
      {
        loading && <Loader2 height={20} width={20} className='rotate' />
      }
      {
        !loading && Icon && <Icon />
      }

      {children}
    </Button>
  );
}
