import React from 'react';
import IconButton from 'chat-list/components/icon';
import { cn } from 'chat-list/lib/utils';
import { PauseCircle } from 'lucide-react';

interface SendButtonProps {
  disabled?: boolean;
  isStopping?: boolean;
  onClick: (e: React.MouseEvent) => void;
  className?: string;
  title?: string;
}

export const SendButton = ({ disabled, isStopping, onClick, className, title }: SendButtonProps) => {
  const handleClick = (e: React.MouseEvent) => {
    if (isStopping || !disabled) {
      onClick(e);
    }
  };
  return (
    <div
      title={title}
      className={cn([
        "h-7 w-7 flex flex-col justify-center items-center",
        (disabled && !isStopping) ? 'cursor-not-allowed' : 'cursor-pointer',
        className
      ])}
      onClick={handleClick}
    >
      {
        isStopping ? (
          <PauseCircle
            className='text-primary pulse'
            style={{
              height: 18,
              width: 18,
            }}
          />
        ) : (
          <IconButton
            name="plane"
            className='text-primary'
            style={{
              // color: '#127934',
              height: 18,
              width: 18,
              opacity: disabled ? 0.5 : 1,
            }}
          ></IconButton>
        )
      }
    </div>
  );
};
