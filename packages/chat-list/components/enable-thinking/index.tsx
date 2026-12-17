import React, {  } from 'react';
import { useSettingsStore } from 'chat-list/store/chat-core/settings-store';

import { cn } from 'chat-list/lib/utils';


export default function EnalbeThinking() {
    const enableThinking = useSettingsStore((s) => s.enableThinking);
    const setEnableThinking = useSettingsStore((s) => s.setEnableThinking);
    return (
        <div className={cn('flex flex-row items-center rounded-full bg-white dark:bg-card gap-1 shadow-sm')}
            onClick={() => setEnableThinking?.(!enableThinking)}
        >
            <div
                className={cn('flex flex-row items-center justify-center h-4 w-4 shrink-0 rounded-full border border-primary cursor-pointer')}
            >
                <div className={cn(
                    'rounded-full bg-primary transition-all duration-300 ease-in-out',
                    enableThinking ? 'h-3 w-3' : 'h-0 w-0'
                )}></div>
            </div>
            <span className='text-xs text-gray-500 dark:text-muted-foreground font-medium cursor-pointer' >
                Thinking
            </span>
        </div>
    );
}
