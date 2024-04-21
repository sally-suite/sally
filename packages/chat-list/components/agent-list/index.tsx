import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';
import { IChatPlugin } from 'chat-list/types/plugin';
import { LucideIcon } from 'lucide-react';
export default function AgentList() {
    const { plugins, plugin, setPlugin, resetList, messages } = useChatState();
    const onSelect = (plg: IChatPlugin) => {
        // console.log(plugin)
        if (plugin) {
            (plugin as any)['messages'] = messages;
        }
        const msgs = (plg as any)['messages'];
        if (msgs) {
            resetList(msgs);
        } else {
            resetList([]);
        }
        setPlugin(plg)
    }
    return (
        <div className='flex flex-col p-2 pt-0 space-y-1'>
            {plugins.map((item) => {
                const ItemIcon = item.icon as LucideIcon;

                return (
                    <div key={item.conversationId} className={cn(
                        'flex flex-row items-center p-2 hover:bg-gray-100 cursor-pointer rounded-md ',
                        plugin.action == item.action ? 'bg-gray-100 ' : ''
                    )}
                        onClick={onSelect.bind(null, item)}
                    >
                        {ItemIcon && (typeof ItemIcon == 'object' || typeof ItemIcon == 'function') && (
                            <ItemIcon height={16} width={16} className="flex-shrink-0" />
                        )}
                        {ItemIcon && typeof ItemIcon == 'string' && (
                            <span>{ItemIcon}</span>
                        )}
                        <span className='ml-1 text-sm'>
                            {item.name}
                        </span>
                    </div>
                )
            })}
        </div>
    )
}
