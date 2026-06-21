import React, { useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { Bookmark, MessageSquarePlus, Twitter, Youtube, Settings2, Trash2, Loader2 } from 'lucide-react';
import ViewToggle from 'chat-list/components/view-toggle';
import ProjectPanel from 'chat-list/components/project-panel';
import ProjectFilesPanel from 'chat-list/components/project-files-panel';
import SessionList from 'chat-list/components/session-list';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import Button from '../button';
import Tooltip from 'chat-list/components/tooltip';
import { useNavigate } from "react-router-dom";
import userApi from '@api/user'

import { ModeToggle } from 'chat-list/components/mode-toggle';
import { ViewModeIcon } from 'chat-list/components/view-toggle/view-mode-icon';

export default function index() {
    const { plugin, newChat, messages, docType, loadAgents, setPlugin, plugins } = useChatState();
    const { t, i18n, } = useTranslation('base');
    const [removing, setRemoving] = useState(false);

    const navigate = useNavigate();

    const onClickBookmark = () => {
        navigate(`/bookmarks/${plugin.action}`);
    };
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

                {/* <Tooltip tip={t('common.bookmarks', 'Bookmarks')}>
                    <div
                        className=' w-auto border-none px-1 py-3 cursor-pointer '
                        onClick={onClickBookmark}
                    >
                        <Bookmark height={18} width={18} />
                    </div>
                </Tooltip> */}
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

                {
                    messages.length === 0 && i18n.resolvedLanguage !== 'zh-CN' && (
                        <>

                            <Tooltip tip={t('common.video_tutorials', 'Video Tutorials')}>
                                <a target='_blank' rel="noreferrer" href="https://www.youtube.com/watch?v=TQgIkTNJxpo&list=PLmp7C8iNFkNBQpmjUyVONTUmgg1EaBHTD">
                                    <Youtube width={16} height={16} className="ml-2" />
                                </a>
                            </Tooltip>
                            <Tooltip tip={"Follow Sally Suite"}>
                                <a target='_blank' rel="noreferrer" href="https://x.com/sally_suite">
                                    <Twitter width={16} height={16} className="ml-2" />
                                </a>
                            </Tooltip>
                        </>
                    )
                }
            </div>
        </div>
    );
}
