import React, { useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { MessageSquarePlus, Settings2, Trash2, Loader2 } from 'lucide-react';
import ProjectPanel from 'chat-list/components/project-panel';
import ProjectFilesPanel from 'chat-list/components/project-files-panel';
import SessionList from 'chat-list/components/session-list';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import Button from '../button';
import { useNavigate } from "react-router-dom";
import userApi from '@api/user'

import { ModeToggle } from 'chat-list/components/mode-toggle';
import { ViewModeIcon } from 'chat-list/components/view-toggle/view-mode-icon';
import { ProcessViewIcon } from 'chat-list/components/view-toggle/process-view-icon';

/**
 * 聊天页头部：项目面板、会话列表、Agent 设置/删除、新对话等操作
 */
type ChatHeaderProps = {
  agentProcessView?: boolean;
  onToggleAgentProcessView?: () => void;
};

export default function Header({ agentProcessView, onToggleAgentProcessView }: ChatHeaderProps = {}) {
    const { plugin, newChat, messages, loadAgents, setPlugin, plugins } = useChatState();
    const { t } = useTranslation('base');
    const [removing, setRemoving] = useState(false);

    const navigate = useNavigate();

    const gotoSetting = () => {
        navigate(`/setting/${plugin.id}`);
    };
    const removeAgent = async () => {
        setRemoving(true);
        await userApi.removeAgent(Number(plugin.id) as unknown as number);
        await loadAgents();
        setRemoving(false);
        setPlugin(plugins[0])
        navigate(`/`);
    }
    return (
        <div className={cn('w-full relative z-20 border-b shadow',
            // (open) ? "h-10" : " h-0"
        )}
        >
            <div className={cn(
                'flex flex-row justify-between items-center w-full px-1 overflow-hidden transition-all h-8'
            )}>
                <ProjectPanel />
                <ProjectFilesPanel />

                <SessionList />

                <div className='flex-1'></div>

                {
                    plugin.id && (
                        <>
                            <div
                                className=' w-auto border-none px-1 py-3 cursor-pointer '
                                onClick={gotoSetting}
                            >
                                <Settings2 height={18} width={18} />
                            </div>
                            <div
                                className=' w-auto border-none px-1 py-3 cursor-pointer '
                                onClick={removeAgent}
                            >
                                {
                                    removing && (
                                        <Loader2 height={18} width={18} className='rotate' />
                                    )
                                }
                                {
                                    !removing && (
                                        <Trash2 height={18} width={18} />
                                    )
                                }
                            </div>
                        </>

                    )
                }

                {
                    messages.length > 0 && (
                        <>
                            <ViewModeIcon />
                            {onToggleAgentProcessView ? (
                                <ProcessViewIcon
                                    enabled={Boolean(agentProcessView)}
                                    onToggle={onToggleAgentProcessView}
                                />
                            ) : null}
                            <Button icon={MessageSquarePlus} className='w-auto sm:w-auto h-6 ml-1 px-2' variant='secondary' onClick={newChat} >
                                {t('base:common.new_chat')}
                            </Button>
                        </>
                    )
                }
                {
                    messages?.length == 0 && (
                        <ModeToggle />
                    )
                }
            </div>
        </div>
    );
}
