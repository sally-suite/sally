import React, { useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from "chat-list/components/ui/tabs"
import useChatState from 'chat-list/hook/useChatState'
import { ChevronDown } from 'lucide-react';
import AgentPanel from 'chat-list/components/agent-panel'
import { useTranslation } from 'react-i18next'
import { cn } from 'chat-list/lib/utils';

export default function index() {
    const { plugins, setPlugin, mode, setMode, resetList } = useChatState();
    const [open, setOpen] = useState(false)
    const { t } = useTranslation(['base'])
    const onTabChange = (value: any) => {
        // console.log('onTabChange', value)
        resetList([]);
        // if (value == 'chat') {
        //     setPlugin(plugins[0])
        // }
        setMode(value)
    }
    return (
        <div className={cn('w-full relative z-20 shadow',
            // (open) ? "h-10" : " h-0"
        )}
            onMouseLeave={() => {
                setOpen(false)
            }}
            onMouseEnter={() => { setOpen(true) }}
        >
            <div className={cn(
                'flex flex-row justify-between items-center w-full px-1 overflow-hidden transition-all ',
                (open || mode == 'custom') ? "h-10" : " h-0"
            )}>
                <Tabs defaultValue="chat" value={mode} className="flex flex-row justify-center w-[150px] py-1" onChange={onTabChange} >
                    <TabsList className='h-8 grid w-full grid-cols-2 rounded-sm' >
                        <TabsTrigger className='h-6 rounded-sm' value="chat" onClick={onTabChange.bind(null, 'chat')}>
                            {t('common.chat')}
                        </TabsTrigger>
                        <TabsTrigger className='h-6 rounded-sm' value="custom" onClick={onTabChange.bind(null, 'custom')}>
                            {t('common.tool')}
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
                <AgentPanel />
            </div>
            <div className={cn('absolute left-1/2 -bottom-3 -translate-x-1/2  bg-black h-3 py-1 w-24 flex flex-row items-center justify-center rounded-b-sm ',
                (open || mode == 'custom') ? "opacity-0" : " opacity-30"
            )}
            >
                <ChevronDown className=' text-gray-500' height={10} width={10} />
            </div>
        </div>
    )
}
