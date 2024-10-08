import React, { useContext, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from "chat-list/components/ui/tabs"
import useChatState from 'chat-list/hook/useChatState'
import { Bookmark, ChevronDown, Headphones, HelpCircle, Twitter, Youtube } from 'lucide-react';
import AgentPanel from 'chat-list/components/agent-panel'
import { useTranslation } from 'react-i18next'
import { cn } from 'chat-list/lib/utils';
import useLocalStore from 'chat-list/hook/useLocalStore';
import Button from '../button';
import Tooltip from 'chat-list/components/tooltip'
import IconButton from '../icon-button';
import { useNavigate } from "react-router-dom";
import LanguageSwitch from '../language-switch';
import { UserContext } from 'chat-list/store/userContext';
import Loading from '../loading';
import PriceCard from '../price-card';
import LicenseSetting from '../license-setting';

export default function index() {
    const { setPlugin, mode, plugins, plugin, setMode, newChat, messages, docType, platform } = useChatState();
    const { value: open, setValue: setOpen } = useLocalStore('sheet-chat-header-state', true);
    const { t, i18n, } = useTranslation('base');
    const { user, loading: userInfoLoading, points } = useContext(UserContext);

    const navigate = useNavigate();
    const onTabChange = (value: any) => {
        // console.log('onTabChange', value)
        // resetList([]);
        // if (value == 'chat') {
        //     setPlugin(plugins[0]);
        // }
        setMode(value);
    }
    const onClickBookmark = () => {
        navigate(`/bookmarks/${plugin.action}`)
    }
    return (
        <div className={cn('w-full relative z-20 border-b shadow',
            // (open) ? "h-10" : " h-0"
        )}
        // onMouseLeave={() => {
        //     setOpen(false)
        // }}
        // onMouseEnter={() => { setOpen(true) }}
        >
            <div className={cn(
                'flex flex-row justify-between items-center w-full px-1 overflow-hidden transition-all h-8'
            )}>
                {
                    (docType !== 'side' && docType !== 'chat') && (
                        <AgentPanel />
                    )
                }

                {/* {
                    plugin.render && (
                        <Tabs defaultValue="chat" value={mode} className="flex flex-row justify-center w-[150px] py-1 " onChange={onTabChange} >
                            <TabsList className='h-8 grid w-full grid-cols-2 rounded-sm' >
                                <TabsTrigger className='h-6 rounded-sm' value="chat" onClick={onTabChange.bind(null, 'chat')}>
                                    {t('common.chat')}
                                </TabsTrigger>
                                <TabsTrigger className='h-6 rounded-sm ' value="custom" onClick={onTabChange.bind(null, 'custom')}>
                                    {t('common.tool')}
                                </TabsTrigger>
                            </TabsList>
                        </Tabs>
                    )
                }
                {
                    !plugin.render && (
                        <div></div>
                    )
                } */}
                <Tooltip tip={t('common.bookmarks', 'Bookmarks')}>
                    <div
                        className=' w-auto border-none px-1 py-3 cursor-pointer '
                        onClick={onClickBookmark}
                    >

                        <Bookmark height={18} width={18} />

                    </div>
                </Tooltip>
                <div className='flex-1'></div>
                {
                    messages.length > 0 && (
                        <Button className='w-20 h-6' variant='secondary' onClick={newChat} >
                            {t('base:common.new_chat')}
                        </Button>
                    )
                }

                {
                    messages.length === 0 && i18n.resolvedLanguage !== 'zh-CN' && (
                        <>
                            {/* <Tooltip tip={t('common.technical_support', 'Technical Support')}>
                                <a target='_blank' rel="noreferrer" href="https://forms.gle/nFkrc4wQ7wWPWCup9">
                                    <HelpCircle width={16} height={16} className="ml-2" />
                                </a>
                            </Tooltip> */}
                            {/* {
                                userInfoLoading && (
                                    <Loading className='h-6 w-6' />
                                )
                            }
                            {
                                (!userInfoLoading && user.isAuthenticated) ? (
                                    <PriceCard />
                                ) : null
                            }
                            {
                                !userInfoLoading && !user.isAuthenticated && (platform === 'office' || platform == 'chrome' || process.env.NODE_ENV === "development") && (
                                    <LicenseSetting />
                                )
                            } */}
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
                            {/* <Tooltip tip={t('common.technical_support', 'Technical Support')}>
                                <div >
                                    <Headphones width={16} height={16} className="ml-2" />
                                </div>
                            </Tooltip> */}
                            {/* <Tooltip tip={t('common.change_language', 'Change Language')}>
                                <LanguageSwitch />
                            </Tooltip> */}
                        </>
                    )
                }
            </div>
            {/* <div className={cn('absolute left-1/2 -bottom-3 -translate-x-1/2  bg-black h-3 py-1 w-24 flex flex-row items-center justify-center rounded-b-sm ',
                (open || mode == 'custom') ? "opacity-0" : " opacity-30"
            )}
            >
                <ChevronDown className=' text-white' height={10} width={10} />
            </div> */}
        </div>
    )
}
