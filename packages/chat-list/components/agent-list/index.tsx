import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';
import { IChatPlugin } from 'chat-list/types/plugin';
export default function AgentList() {
    const { plugins, plugin, setPlugin, resetList, messages } = useChatState();
    const onSelect = (plg: IChatPlugin) => {
        // console.log(plugin)
        if (plugin) {
            (plugin as any)['messages'] = messages;
        }
        const msgs = (plg as any)['messages'];
        debugger;
        if (msgs) {
            resetList(msgs);
        } else {
            resetList([]);
        }
        setTimeout(() => {
            setPlugin(plg)
        }, 500)
    }
    return (
        <div className='flex flex-col'>
            {plugins.map((item) => {
                return (
                    <div key={item.conversationId} className={cn(
                        'p-2 hover:bg-gray-100 cursor-pointer',
                        plugin.action == item.action ? 'bg-gray-100 ' : ''
                    )}
                        onClick={onSelect.bind(null, item)}
                    >
                        {item.name}
                    </div>
                )
            })}
        </div>
    )
}
