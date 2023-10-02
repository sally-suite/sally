import React from 'react';
import { IconButton } from '@chatui/core/lib/components/IconButton';

interface SendButtonProps {
  disabled: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export const SendButton = ({ disabled, onClick }: SendButtonProps) => {
  return (
    <div className="Composer-actions">
      <IconButton
        icon="plane"
        style={{
          color: '#127934',
        }}
        disabled={disabled}
        onMouseDown={onClick}
      ></IconButton>
    </div>
  );
};
