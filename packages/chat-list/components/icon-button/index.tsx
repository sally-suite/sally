import { Loader2, LucideIcon } from 'lucide-react';
import React, { useEffect, useState } from 'react'
import Tooltip from 'chat-list/components/tooltip';
import { cn } from 'chat-list/lib/utils';

interface IIconButtonProps {
    loading?: boolean;
    title: string;
    icon: LucideIcon;
    onClick?: (e?: any) => void;
    className?: string;
    children?: React.ReactNode;
    style?: React.StyleHTMLAttributes<HTMLSpanElement>
}

export default function IconButton(props: IIconButtonProps) {
    const { icon, loading, title, onClick, className = '', children, ...rest } = props;
    const [waiting, setWaiting] = useState(loading);
    const onBtnClick = async (e: any) => {
        try {
            e.preventDefault();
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
    console.log(icon)
    console.log(typeof Icon)
    return (
        <Tooltip tip={title}>
            <span
                className={cn([`flex justify-center items-center w-5 h-5 flex-shrink-0 border cursor-pointer bg-white rounded`, className])}
                onClick={onBtnClick}
                {...rest}
            >
                {waiting && <Loader2 height={14} width={14} className='rotate' />}
                {!waiting && typeof icon.displayName === 'string' && <Icon height={14} width={14} />}
                {!waiting && typeof icon.displayName === 'undefined' && icon}
                {
                    children &&
                    <span className='ml-1'>{children}</span>
                }
            </span>
        </Tooltip>

    )
}
