import React from 'react';
import { LucideIcon } from 'lucide-react';
import { Icon } from '@chatui/core/lib/components/Icon';
// import Icon from 'chat-list/components/icon'

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  label?: string;
  color?: 'primary';
  variant?: 'text' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  icon?: string | LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  onClick?: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
}

export const Action = (props: IconButtonProps) => {
  const { icon, className, children, ...rest } = props;
  const ItemIcon = icon as unknown as LucideIcon;
  return (
    <div className=" flex flex-row items-center justify-center " data-action-icon={props.icon} {...rest}>
      {
        icon && (
          <span className='px-1 cursor-pointer text-lg' >
            {icon && typeof icon == 'string' && (
              <Icon type={icon} />
            )}
            {icon && typeof icon == 'object' && (
              <ItemIcon className={className || ' text-gray-600'} height={18} width={18} />
            )}
          </span>
        )
      }
      {children}
    </div>
  );
}
