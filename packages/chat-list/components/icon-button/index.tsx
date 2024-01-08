import { Loader2 } from 'lucide-react';
import React, { useState } from 'react'
import Tooltip from 'chat-list/components/tooltip';
import { cn } from 'chat-list/lib/utils';

interface IIconButtonProps {
    title: string;
    icon: React.ReactNode;
    onClick?: (e?: any) => void;
    className?: string;
}

export default function IconButton(props: IIconButtonProps) {
    const { icon, title, onClick, className = '', ...rest } = props;
    const [loading, setLoading] = useState(false);
    const onBtnClick = async (e: any) => {
        try {
            e.preventDefault();
            setLoading(true);
            //   logEvent(action);
            await onClick?.(e);
        } finally {
            setLoading(false);
        }
    };
    return (
        <Tooltip tip={title}>
            <span className={cn([`flex justify-center items-center w-5 h-5 flex-shrink-0 border cursor-pointer bg-white rounded`, className])}
                onClick={onBtnClick} {...rest}>
                {loading && <Loader2 height={14} width={14} className='rotate' />}
                {!loading && icon}
            </span>
        </Tooltip>

    )
}
