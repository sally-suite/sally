// src/components/AgentStore.js
import React, { useCallback, useEffect, useState } from 'react';
import Button from 'chat-list/components/button';
import Loading from 'chat-list/components/loading';
import { Input } from 'chat-list/components/ui/input';
import { debounce } from 'chat-list/utils/common';
import { cn } from 'chat-list/lib/utils';
import api from '@api/index';
import PageHeader from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { chatActions } from 'chat-list/store/chat-adapter';
import Avatar from 'chat-list/components/avatars';
import { Card } from 'chat-list/components/ui/card';

type StoreAgent = {
    id: number;
    name: string;
    avatar: string;
    description: string;
    introduce: string;
    type: string;
    isOfficial: boolean;
    installedByMe: boolean;
    isMine: boolean;
    installCount: number;
};

const AgentStore = () => {
    const [waiting, setWaiting] = useState(true);
    const [keyword, setKeyword] = useState('');
    const [agents, setAgents] = useState<StoreAgent[]>([]);
    const [busyId, setBusyId] = useState<number | null>(null);
    const contextLoadAgents = chatActions.loadAgents;
    const navigate = useNavigate();

    const search = useCallback(debounce((kw: string) => {
        loadAgents(kw);
    }, 500), []);

    const loadAgents = async (kw: string = keyword) => {
        setWaiting(true);
        try {
            const result: any = await api.getStoreAgents({
                keyword: (kw || '').trim(),
                limit: 60,
            });
            setAgents(result?.list || []);
        } catch (e) {
            // Non-enterprise backends have no store API; show an empty store.
            setAgents([]);
        } finally {
            setWaiting(false);
        }
    };

    const onKeywordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setKeyword(e.target.value);
        search(e.target.value);
    };

    const onInstall = async (agent: StoreAgent) => {
        if (agent.installedByMe || busyId !== null) return;
        setBusyId(agent.id);
        try {
            await api.installAgent({ id: agent.id });
            setAgents(agents.map((a) => (
                a.id === agent.id ? { ...a, installedByMe: true } : a
            )));
        } catch (e: any) {
            console.error(e);
        } finally {
            setBusyId(null);
        }
        contextLoadAgents?.();
    };

    const onUninstall = async (agent: StoreAgent) => {
        if (agent.isMine || !agent.installedByMe || busyId !== null) return;
        setBusyId(agent.id);
        try {
            await api.uninstallAgent({ id: agent.id });
            setAgents(agents.map((a) => (
                a.id === agent.id ? { ...a, installedByMe: false } : a
            )));
        } catch (e: any) {
            console.error(e);
        } finally {
            setBusyId(null);
        }
        contextLoadAgents?.();
    };
    const onBack = async () => {
        await loadAgents();
        // const plgs = pluginList.current;
        // resetList([]);
        // setPlugins(plgs);
        // setPlugin(plgs.find(p => p.action === plugins[0].action));
        navigate('/');
    };
    const onAdd = async () => {
        navigate('/create-agent');
    }
    useEffect(() => {
        loadAgents('');
    }, []);
    return (
        <div className="container mx-auto p-0 h-screen overflow-auto dark:bg-card ">
            <div className="flex flex-col space-y-1 sticky top-0 z-10">
                <PageHeader className='w-full' onBack={onBack}
                    title='Agent Store'
                    rightActions={(
                        <Button variant='ghost' onClick={onAdd}>
                            <Plus className='w-6 h-6' />
                        </Button>
                    )}
                >
                </PageHeader>
                <div className='px-2'>
                    <Input
                        value={keyword}
                        type="text"
                        className="border border-gray-300 p-2 w-full"
                        placeholder="Search..."
                        onChange={onKeywordChange}
                    />
                </div>
            </div>
            <div className="p-2">
                {
                    waiting && (
                        <Loading />
                    )
                }

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {
                        agents.map((item) => {
                            return (
                                <Card key={item.id} className="p-2">
                                    <h2 className="text-lg font-bold mb-2">
                                        <Avatar icon={item.avatar} />
                                        {item.name}
                                        {
                                            item.isOfficial && (
                                                <span className="ml-2 text-xs text-primary align-middle">官方</span>
                                            )
                                        }
                                    </h2>
                                    <p className={cn("text-gray-600 mb-2 text-ellipsis")}>
                                        {item.description || item.introduce}
                                    </p>
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs text-gray-400">
                                            {item.installCount ?? 0} 人安装
                                        </span>
                                        {
                                            item.isMine ? (
                                                <span className="text-xs text-gray-400">我创建的</span>
                                            ) : item.installedByMe ? (
                                                <Button
                                                    className="w-auto sm:w-auto px-2 py-1 rounded border"
                                                    onClick={onUninstall.bind(null, item)}
                                                >
                                                    卸载
                                                </Button>
                                            ) : (
                                                <Button
                                                    className="w-auto sm:w-auto text-white px-2 py-1 rounded"
                                                    disabled={busyId === item.id}
                                                    onClick={onInstall.bind(null, item)}
                                                >
                                                    Install
                                                </Button>
                                            )
                                        }
                                    </div>
                                </Card>
                            );
                        })
                    }
                    {
                        !waiting && agents.length === 0 && (
                            <div className="col-span-full text-center text-gray-400 py-10">
                                No agents found
                            </div>
                        )
                    }
                </div>
            </div>
        </div>
    );
};

export default AgentStore;
