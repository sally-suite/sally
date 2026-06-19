
import React, { } from 'react';
import { Folder } from 'lucide-react';


export default function ContextChat({ content = '' }: { content?: string }) {

    return (
        <div className='flex flex-row items-center h-6 min-w-20 w-full px-2 text-sm bg-[#f0f1f5] dark:bg-slate-800 border-b dark:border-slate-800 justify-start rounded-tl-sm '>
            <Folder height={16} width={16} className='mr-1 text-gray-500 dark:text-slate-400' />
            <span className='text-gray-500 dark:text-slate-400 truncate w-full' title={content}>
                {content}
            </span>
        </div >
    );
}
