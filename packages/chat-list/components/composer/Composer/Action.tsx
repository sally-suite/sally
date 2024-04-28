import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from 'chat-list/lib/utils'
import Icon from 'chat-list/components/icon'
import Tooltip from 'chat-list/components/tooltip'
import Avatar from 'chat-list/components/avatars';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  iconClassName?: string;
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
  const { icon, title, className, iconClassName = '', children, ...rest } = props;
  const ItemIcon = icon as unknown as LucideIcon;
  return (
    <Tooltip tip={title}>
      <div className={cn(["flex flex-row items-center justify-center h-7 w-6 text-gray-500", className])} data-action-icon={props.icon} {...rest}>
        {
          icon && (
            <span className='cursor-pointer ' >
              {/* {icon && typeof icon == 'string' && (
                <Icon name={icon} className={iconClassName} />
              )}
              {icon && (typeof icon == 'object' || typeof icon == 'function') && (
                <ItemIcon className={`${iconClassName}`} height={18} width={18} />
              )} */}
              <Avatar icon={icon} className={`${iconClassName}`} height={18} width={18} />
            </span>
          )
        }
        {children}
      </div>
    </Tooltip>
  );
}
