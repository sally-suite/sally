import React, { MouseEventHandler, useEffect, useState } from 'react';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useNavigate } from "react-router-dom";

import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import useLocalStore from 'chat-list/hook/useLocalStore';

interface IToolListProps {
    className?: string;
}

export default function ToolList(props: IToolListProps) {
    const { className } = props;
    const { t } = useTranslation(['base']);
    const agentTools = useAgentStore((s) => s.agentTools);
    const setAgentTools = useAgentStore((s) => s.setAgentTools);
    const setAgentTool = useAgentStore((s) => s.setAgentTool);
    const colAgents = useAgentStore((s) => s.colAgents);
    const setColAgent = useAgentStore((s) => s.setColAgent);
    const setColAgents = useAgentStore((s) => s.setColAgents);
    const plugin = useAgentStore((s) => s.plugin);
    const docType = chatActions.docType;
    const { value: mode, setValue: setMode } = useLocalStore<'chat' | 'agent'>(`sally-${docType}-mode`, 'agent');
    const [open, setOpen] = useState(false);
    const navigate = useNavigate();

    const onToggle = () => {
        setOpen(!open);
    };
    const onToolCheckChange = (checked: boolean) => {
        if (checked) {
            // setMode('agent');
            setAgentTools(plugin?.tools?.map((id: string) => {
                return {
                    id,
                    name: id,
                    enable: true
                };
            }) || []);
        } else {
            // setMode('chat');
            setAgentTools([]);
        }

    };
    const onToolItemCheckChange = (id: string, checked: boolean) => {
        // setAgentTool(id, checked);
        if (checked) {
            // setAgentTools([{ id, name: id, enable: true }])
            setAgentTools(agentTools.concat({ id, name: id, enable: true }));
        } else {
            setAgentTools(agentTools.filter(item => item.id !== id));
        }
        // setOpen(false)
    };
    const onAgentCheckChange = (checked: boolean) => {
        setColAgents(colAgents.map(item => {
            return {
                ...item,
                enable: checked
            };
        }));

    };
    const onAgentItemCheckChange = (id: string, checked: boolean) => {
        setColAgent(id, checked);
    };
    const onCreateAgent = () => {
        navigate("/create-agent");
    };
    const showTools = () => {
        window.open(`${SHEET_CHAT_SITE}/guide/tools`, '_blank');
    };
    const showAgents = () => {
        window.open(`${SHEET_CHAT_SITE}/guide/agents`, '_blank');
    };
    const onClear: MouseEventHandler<HTMLSpanElement> = (e) => {
        e.stopPropagation();
        setAgentTools([]);
    };
    const gotoSetting = () => {
        navigate(`/setting/${plugin.id}`);
    };
    // if (!plugin.tools || plugin.tools.length == 0) {
    //     return null;
    // }
    // useEffect(() => {
    //     setTimeout(() => {
    //         if (!canUseTool) {
    //             setAgentTools([]);
    //         }
    //     }, 0)
    // }, [canUseTool, plugin]);



    useEffect(() => {
        onToolCheckChange(mode == 'agent')
    }, [mode])

    if (plugin?.tools?.length == 0) {
        return null;
    }

    const isAgentMode = mode == 'agent';// (agentTools || []).length > 0;

    return (
        <div className={cn('flex flex-row items-center rounded-full  bg-white gap-1 shadow-sm', className)}
            onClick={() => setMode(isAgentMode ? 'chat' : 'agent')}
        >
            <div
                className={cn('flex flex-row items-center justify-center h-4 w-4 shrink-0 rounded-full border border-primary cursor-pointer')}
            >
                <div className={cn(
                    'rounded-full bg-primary transition-all duration-300 ease-in-out',
                    isAgentMode ? 'h-3 w-3' : 'h-0 w-0'
                )}></div>
            </div>
            <span className='text-xs text-gray-500 font-medium cursor-pointer pr-1' >
                {isAgentMode ? "Agent" : "Chat"}
            </span>
        </div>
    );
}
