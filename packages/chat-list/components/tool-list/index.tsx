import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState'
import {
    Bot,
    LogOut,
    PlusCircle,
    Wrench,
    Code2
} from "lucide-react"
import { useNavigate } from "react-router-dom";

import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "chat-list/components/ui/dropdown-menu";
import { Switch } from 'chat-list/components/ui/switch'
import { cn } from 'chat-list/lib/utils';
import { snakeToWords } from 'chat-list/utils';
import { useTranslation } from 'react-i18next'
import Tooltip from 'chat-list/components/tooltip'
interface IToolListProps {
    className?: string;
}

export default function ToolList(props: IToolListProps) {
    const { className } = props;
    const { t } = useTranslation(['base', 'tool']);
    const { agentTools, docType, colAgents, setAgentTools, setAgentTool, setColAgent, setColAgents } = useChatState();

    const [open, setOpen] = useState(false);
    const navigate = useNavigate();

    const onToggle = () => {
        setOpen(!open);
    }
    const onToolCheckChange = (checked: boolean) => {
        setAgentTools(agentTools.map(item => {
            return {
                ...item,
                enable: checked
            }
        }));
    }
    const onToolItemCheckChange = (id: string, checked: boolean) => {
        setAgentTool(id, checked);
    }
    const onAgentCheckChange = (checked: boolean) => {
        setColAgents(colAgents.map(item => {
            return {
                ...item,
                enable: checked
            }
        }));

    }
    const onAgentItemCheckChange = (id: string, checked: boolean) => {
        setColAgent(id, checked)
    }
    const onCreateAgent = () => {
        navigate("/create-agent");
    }
    return (
        <>

            {
                open && (
                    <div className=' bg-transparent fixed top-0 right-0 bottom-0 left-0 z-10 pointer-events-auto' onClick={onToggle} ></div>
                )
            }
            <DropdownMenu open={open} mask={true} onOpenChange={() => onToggle} >
                <DropdownMenuTrigger asChild onClick={onToggle}>
                    <PlusCircle height={20} width={20} className={cn(
                        'text-gray-500 cursor-pointer transition-all pointer-events-auto',
                        open ? 'rotate-45' : ''
                    )}
                        onClick={onToggle}
                    />
                </DropdownMenuTrigger>

                <DropdownMenuContent className="ml-1 mr-1">
                    <div className='flex flex-col sm:flow-row'>
                        {
                            agentTools && agentTools.length > 0 && (
                                <div>
                                    <DropdownMenuLabel className="flex flex-row justify-between">
                                        {t('common.tools', 'Tools')}
                                        <Switch checked={agentTools && agentTools.some(p => p.enable)} onCheckedChange={onToolCheckChange} />
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuGroup className='grid grid-cols-2 sm:grid-cols-3 gap-1'>

                                        {
                                            agentTools?.map((item, index) => {
                                                return (
                                                    <DropdownMenuCheckboxItem
                                                        key={item.name}
                                                        checked={item.enable}
                                                        onCheckedChange={onToolItemCheckChange.bind(null, item.id)}
                                                    >
                                                        {t(`tool:${item.id}`, item.name)}
                                                    </DropdownMenuCheckboxItem>
                                                )
                                            })
                                        }
                                    </DropdownMenuGroup>
                                </div>
                            )
                        }

                        {/* <DropdownMenuSeparator /> */}
                        {/* <DropdownMenuItem >
                        <Wrench className="mr-2 h-4 w-4" />
                        <a href='https://forms.gle/RZjHvJrqE2SsANHz9' target='_blank' className='cursor-pointer' rel="noreferrer">New Tool Request</a>
                    </DropdownMenuItem> */}

                        {
                            colAgents && colAgents.length > 0 && (
                                <div>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="flex flex-row justify-between">
                                        {t('common.agents', 'Agents')}
                                        <Switch checked={colAgents && colAgents.some(p => p.enable)} onCheckedChange={onAgentCheckChange} />
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuGroup className='grid grid-cols-2 sm:grid-cols-3 gap-1'>
                                        {
                                            colAgents.map((item, index) => {
                                                // const PluginIcon = item.icon;
                                                return (
                                                    <DropdownMenuCheckboxItem
                                                        checked={item.enable}
                                                        key={item.id}
                                                        onCheckedChange={onAgentItemCheckChange.bind(null, item.id)}
                                                    >
                                                        {/* {
                                            typeof PluginIcon === 'string' ? <span className='mr-2 h-4 w-4'>{PluginIcon}</span> : <PluginIcon className="mr-2 h-4 w-4" />
                                        } */}
                                                        {/* <span>{item.name}</span> */}
                                                        <span>
                                                            {
                                                                t(`base:${docType}.agent.${item.id}` as any)
                                                            }
                                                        </span>
                                                    </DropdownMenuCheckboxItem>
                                                )
                                            })
                                        }
                                    </DropdownMenuGroup>
                                </div>
                            )
                        }
                    </div>

                    <DropdownMenuItem >
                        <Bot className="mr-2 h-4 w-4" />
                        <span className='cursor-pointer' onClick={onCreateAgent}>
                            {t('common.create_agent', 'Create Agent')}
                        </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem >
                        <Code2 className="mr-2 h-4 w-4" />
                        <a className='cursor-pointer' target="_blank" href='https://forms.gle/jF9HRz2roWkX7EH56' onClick={onCreateAgent} rel="noreferrer">
                            {t('common.new_agent_request', 'Custome Agent Request')}
                        </a>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </>

    )
}
