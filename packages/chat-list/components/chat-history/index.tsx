import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import ChatHeader from 'chat-list/components/header';
import Loading from '../loading';
import { getSessionsPaginated, getSession, deleteSession, clearAllSessions, searchSessions } from '../../service/session';
import { Session } from '../../service/db';
import imageStore from 'chat-list/utils/image';
import { AlertCircle, Eraser, Search, Trash2, XCircle, History } from 'lucide-react';
import { Button } from '../ui/button';
import { Alert, AlertDescription } from '../ui/alert';
import useLocalStore from 'chat-list/hook/useLocalStore';
import Tooltip from '../tooltip';
import { useAlert } from '../ui/use-alert';
import { Input } from '../ui/input';
import { debounce } from 'chat-list/utils'
import { IChatPlugin } from 'chat-list/types/plugin';
import Avatar from '../avatars';

interface IChatHistoryProps {
    isSheet?: boolean;
    onClose?: () => void;
}

export default function ChatHistory(props: IChatHistoryProps) {
    const { isSheet = false, onClose } = props;
    const { t } = useTranslation('base');
    const navigate = useNavigate();
    const [sessions, setSessions] = useState<Session[]>([]);
    const [current] = useState('all');
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const plugins = useAgentStore((s) => s.plugins);
    const currentProject = useProjectStore((s) => s.currentProject);
    const setTasks = useProjectStore((s) => s.setTasks);
    const resetList = useSessionStore((s) => s.resetList);
    const [agentMap, setAgentMap] = useState<{ [key: string]: IChatPlugin }>({})
    const { value: tipVisible, setValue: setTipVisible } = useLocalStore('sally-chat-history-tip', "1");
    const { showAlert } = useAlert();

    const observer = useRef<IntersectionObserver>();
    const lastSessionElementRef = useCallback((node: HTMLDivElement) => {
        if (loading || loadingMore) return;
        if (observer.current) observer.current.disconnect();
        observer.current = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting && hasMore) {
                loadMore(current);
            }
        });
        if (node) observer.current.observe(node);
    }, [loading, hasMore, current, loadingMore]);

    const ITEMS_PER_PAGE = 20;

    const loadMore = async (agent: string) => {
        if (loadingMore) return;
        setLoadingMore(true);
        try {
            const newSessions = await getSessionsPaginated(page * ITEMS_PER_PAGE, ITEMS_PER_PAGE, currentProject?.id);
            const filteredSessions = agent === 'all' ? newSessions : newSessions.filter(session => session.agent === agent);

            if (filteredSessions.length < ITEMS_PER_PAGE) {
                setHasMore(false);
            }

            setSessions(prev => [...prev, ...filteredSessions]);
            setPage(prev => prev + 1);
        } catch (error) {
            console.error('Failed to fetch more sessions:', error);
        }
        setLoadingMore(false);
    };

    const loadSessions = async (agent: string) => {
        setLoading(true);
        setPage(0);
        setHasMore(true);
        try {
            const initialSessions = await getSessionsPaginated(0, ITEMS_PER_PAGE, currentProject?.id);
            if (agent === 'all') {
                setSessions(initialSessions);
            } else {
                setSessions(initialSessions.filter(session => session.agent === agent));
            }
            if (initialSessions.length < ITEMS_PER_PAGE) {
                setHasMore(false);
            }
            setPage(prev => prev + 1);
        } catch (error) {
            console.error('Failed to fetch sessions:', error);
        }
        setLoading(false);
    };

    const restore = async (session: Session) => {
        // The list may be lightweight (enterprise). Fetch the full session when
        // the entry lacks its payload (no memory / tree) so messages, images
        // and tree restore completely.
        let full = session;
        if (!session.tree && !session.memory) {
            try {
                const detail = await getSession(session.id);
                if (detail) full = detail;
            } catch (e) {
                console.error('chat-history: failed to load session detail', e);
            }
        }
        navigate(`/${full.agent}`);
        resetList(full.messages || []);
        imageStore.load(full.images || {});
        const plg = plugins.find(p => p.action === full.agent);
        if (plg) {
            plg.conversationId = full.id;
            plg.memory = full.memory || [];
        }
        if (full.tasks) {
            setTasks(full.tasks);
        } else {
            setTasks([]);
        }
        if (isSheet && onClose) {
            onClose();
        }
    }

    const removeSession = async (sessionId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        deleteSession(sessionId);
        await loadSessions(current);
    }

    const onBack = () => {
        navigate(-1);
    };

    const closeTip = () => {
        setTipVisible("2");
    };

    const clearHistory = () => {
        showAlert({
            title: t('common.clear_history'),
            description: t('common.clear_history_tip'),
            confirmText: t('common.confirm'),
            cancelText: t('common.cancel'),
            onConfirm: () => {
                clearAllSessions();
                loadSessions(current);
            }
        })
    }

    const onInputChange = useCallback(debounce(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        const list = await searchSessions(value, 'input', currentProject?.id);
        setSessions(list);
    }, 1000), [currentProject]);

    const initAgentMap = () => {
        const map: { [key: string]: IChatPlugin } = {};
        plugins.forEach(p => {
            map[p.action] = p;
        })
        setAgentMap(map);
    }
    useEffect(() => {
        initAgentMap();
        loadSessions(current);
    }, [current, currentProject])

    const renderSession = (session: Session) => {
        const firstMessage = session.messages[0]?.content || 'No message content';

        if (isSheet) {
            return (
                <div
                    key={session.id}
                    className="bubble text group p-2 rounded-lg border border-gray-100 hover:border-primary/30 shadow-sm hover:shadow transition-all cursor-pointer flex flex-col gap-0.5 bg-white"
                    onClick={restore.bind(null, session)}
                >
                    <div className="flex justify-between items-center">
                        <span className="text-xs font-semibold flex items-center">
                            <Avatar icon={agentMap[session.agent]?.icon} name={agentMap[session.agent]?.name} height={16} width={16} />
                        </span>
                        <span className="text-[10px] text-gray-400 font-medium">
                            {session.model}
                        </span>
                    </div>
                    <p className="text-xs text-gray-600 line-clamp-1 leading-snug">
                        {firstMessage}
                    </p>
                    <div className="flex flex-row items-center justify-between text-[10px] text-gray-400">
                        <span>
                            {new Date(session.createdAt).toLocaleDateString()}
                        </span>
                        <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                removeSession(session.id, e);
                            }}
                            className="p-1 text-gray-400 hover:text-red-500 rounded hover:bg-gray-100 transition-colors"
                        >
                            <Trash2 className="h-3 w-3" />
                        </button>
                    </div>
                </div>
            );
        }

        return (
            <div
                key={session.id}
                className="bubble text group p-2 rounded-lg shadow-sm hover:shadow-md transition-shadow cursor-pointer"
                onClick={restore.bind(null, session)}
            >
                <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-medium">
                        <Avatar icon={agentMap[session.agent]?.icon} name={agentMap[session.agent]?.name} height={16} width={16} />
                    </span>
                    <span className="text-[10px] text-gray-500">
                        {session.model}
                    </span>
                </div>
                <p className="text-xs text-gray-700 line-clamp-1 leading-snug">
                    {firstMessage}
                </p>
                <div className="flex flex-row items-center justify-between text-[10px] text-gray-400">
                    <span>
                        {new Date(session.createdAt).toLocaleString()}
                    </span>
                    <Button className='ml-2 h-5 w-5 p-0' onClick={removeSession.bind(null, session.id)} variant='ghost' size='sm' >
                        <Trash2 height={14} width={14} className=' shrink-0' />
                    </Button>
                </div>
            </div>
        );
    };

    if (loading) {
        if (isSheet) {
            return (
                <div className='flex flex-col flex-1 overflow-hidden h-full'>
                    <div className="flex items-center justify-between pb-2 border-b">
                        <div className="flex items-center gap-1.5 text-base font-semibold">
                            <History className="h-4.5 w-4.5 text-primary" />
                            {t('common.chat_history')}
                        </div>
                    </div>
                    <div className='p-2 relative'>
                        <Search height={16} width={16} className='absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400' />
                        <Input className='h-8 pl-8' placeholder={t('common.search', "Search")} onChange={onInputChange} />
                    </div>
                    <Loading className='h-40' />
                </div>
            );
        }
        return (
            <div className='flex flex-col flex-1 overflow-y-auto bg-white'>
                <ChatHeader onBack={onBack} title={t('common.chat_history')} />
                <div className='p-2 relative'>
                    <Search height={18} width={18} className=' absolute left-0 top-1/2 transform -translate-y-1/2' />
                    <Input className='h-8 pl-8' placeholder={t('common.search', "Search")} onChange={onInputChange}></Input>
                </div>
                <Loading className='h-40' />
            </div>
        );
    }

    if (isSheet) {
        return (
            <div className='flex flex-col flex-1 overflow-hidden h-full bg-white'>
                <div className="flex items-center justify-between pb-2 border-b">
                    <div className="flex items-center gap-1.5 text-base font-semibold">
                        <History className="h-4.5 w-4.5 text-primary" />
                        {t('common.chat_history')}
                    </div>
                    <div className="flex items-center gap-1">
                        <Tooltip tip={t('common.clear_all_history', "Clear all chat history")}>
                            <button onClick={clearHistory} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-500 transition-colors">
                                <Eraser width={16} height={16} />
                            </button>
                        </Tooltip>
                    </div>
                </div>
                <div className='p-2 relative'>
                    <Search height={16} width={16} className='absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400' />
                    <Input className='w-full h-8 pl-8' placeholder={t('common.search', "Search")} onChange={onInputChange}></Input>
                </div>
                {
                    tipVisible === "1" && (
                        <div className='p-1'>
                            <Alert className='relative items-start p-2 text-xs'>
                                <AlertCircle className="h-4 w-4 shrink-0 mr-1" />
                                <AlertDescription className='pr-4 text-[10px] leading-tight'>
                                    {t('common.history_alert')}
                                </AlertDescription>
                                <button onClick={closeTip} className="absolute top-1 right-1 opacity-50 hover:opacity-100 text-gray-500">
                                    <XCircle className="h-4 w-4" />
                                </button>
                            </Alert>
                        </div>
                    )
                }

                <div className='message-list flex-1 overflow-y-auto pb-14 flex flex-col space-y-2 p-2'>
                    {sessions.map((session) => renderSession(session))}

                    <div ref={lastSessionElementRef}  >
                        {loadingMore && (
                            <div className="flex justify-center py-4">
                                <Loading className='h-6 w-6' />
                            </div>
                        )}
                    </div>
                    {sessions.length === 0 && (
                        <div className='flex flex-col items-center justify-center py-16 text-center text-gray-400'>
                            <History className="h-8 w-8 text-gray-300 mb-2" />
                            <span className="text-xs">{t('common.no_history')}</span>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className='flex flex-col flex-1 overflow-y-auto bg-white h-screen'>
            <ChatHeader onBack={onBack} title={t('common.chat_history')} >
                <Tooltip tip={t('common.clear_all_history', "Clear all chat history")} className='mr-2'>
                    <Eraser onClick={clearHistory} width={18} height={18} className=' text-gray-500 hover:text-gray-700 cursor-pointer' />
                </Tooltip>
            </ChatHeader>
            <div className='p-2 relative'>
                <Search height={18} width={18} className=' absolute left-4 top-1/2 transform -translate-y-1/2' />
                <Input className='w-full h-8 pl-8' placeholder={t('common.search', "Search")} onChange={onInputChange}></Input>
            </div>
            {
                tipVisible === "1" && (
                    <div className='p-2'>
                        <Alert className=' relative items-start'>
                            <AlertCircle className="h-5 w-5 shrink-0 " />
                            <AlertDescription className='pr-5'>
                                {t('common.history_alert')}
                            </AlertDescription>
                            <div className='absolute top-1 w-5 h-5 right-1 '>
                                <XCircle onClick={closeTip} className=" absolute top-1 w-5 h-5 right-1 opacity-50 text-gray-500 cursor-pointer" />
                            </div>
                        </Alert>
                    </div>
                )
            }

            <div className='message-list pb-14 flex flex-col space-y-2 p-2 overflow-auto sm:grid sm:grid-cols-2 sm:gap-4 sm:space-y-0'>
                {sessions.map((session) => renderSession(session))}

                <div ref={lastSessionElementRef}  >
                    {loadingMore && (
                        <div className="col-span-2 flex justify-center py-4">
                            <Loading className='h-8 w-8' />
                        </div>
                    )}
                </div>
            </div>
            {sessions.length === 0 && (
                <div className='flex justify-center items-center text-sm'>
                    {t('common.no_history')}
                </div>
            )}
        </div>
    );
}
