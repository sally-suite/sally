import React, { useCallback, useEffect, useState } from 'react';
import Button from 'chat-list/components/button';
import Loading from 'chat-list/components/loading';
import { Input } from 'chat-list/components/ui/input';
import { debounce } from 'chat-list/utils/common';
import { cn } from 'chat-list/lib/utils';
import api from '@api/index';
import PageHeader from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { Badge } from 'chat-list/components/ui/badge';
import { Card } from 'chat-list/components/ui/card';

type StoreSkill = {
    id: number;
    name: string;
    displayName?: string;
    type?: string;
    description?: string;
    isOfficial: boolean;
    installedByMe: boolean;
    isMine: boolean;
    installCount: number;
};

const SkillStore = (props: { hideBack?: boolean; embedded?: boolean; onBack?: () => void }) => {
    const { hideBack, embedded, onBack: customBack } = props;
    const [waiting, setWaiting] = useState(true);
    const [keyword, setKeyword] = useState('');
    const [skills, setSkills] = useState<StoreSkill[]>([]);
    const [busyId, setBusyId] = useState<number | null>(null);
    const state = useChatState();
    const navigate = useNavigate();

    const search = useCallback(debounce((kw: string) => {
        loadSkills(kw);
    }, 500), []);

    const loadSkills = async (kw: string = keyword) => {
        setWaiting(true);
        try {
            const result: any = await api.getStoreSkills({
                keyword: (kw || '').trim(),
                type: state.docType,
                limit: 60,
            });
            setSkills(result?.list || []);
        } catch (e) {
            // Non-enterprise backends have no store API; show an empty store.
            setSkills([]);
        } finally {
            setWaiting(false);
        }
    };

    const onKeywordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setKeyword(e.target.value);
        search(e.target.value);
    };

    const onInstall = async (skill: StoreSkill) => {
        if (skill.installedByMe || busyId !== null) return;
        setBusyId(skill.id);
        try {
            await api.installSkill({ id: skill.id });
            setSkills(skills.map((s) => (
                s.id === skill.id ? { ...s, installedByMe: true } : s
            )));
        } catch (e: any) {
            console.error(e);
        } finally {
            setBusyId(null);
        }
    };

    const onUninstall = async (skill: StoreSkill) => {
        if (skill.isMine || !skill.installedByMe || busyId !== null) return;
        setBusyId(skill.id);
        try {
            await api.uninstallSkill({ id: skill.id });
            setSkills(skills.map((s) => (
                s.id === skill.id ? { ...s, installedByMe: false } : s
            )));
        } catch (e: any) {
            console.error(e);
        } finally {
            setBusyId(null);
        }
    };

    const onBack = async () => {
        await loadSkills();
        if (customBack) {
            customBack();
            return;
        }
        navigate(-1);
    };

    useEffect(() => {
        loadSkills('');
    }, []);

    return (
        <div className={`flex flex-col ${embedded ? 'h-full' : 'h-screen'} dark:bg-black `}>
            <PageHeader title="Skill Hub" onBack={hideBack ? undefined : onBack} />
            <div className="p-2 flex flex-row items-center">
                <Input
                    className="w-full"
                    value={keyword}
                    placeholder="Search skills..."
                    onChange={onKeywordChange}
                />
            </div>
            <div className="p-2 flex-1 overflow-auto">
                {waiting && <Loading />}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {
                        skills.map((item) => {
                            return (
                                <Card key={item.id} className="p-2">
                                    <h2 className="text-base font-bold mb-2 flex items-center gap-2">
                                        <span className="truncate">{item.displayName || item.name}</span>
                                        {item.type && item.type !== 'general' && (
                                            <Badge variant="secondary" className="shrink-0">{item.type}</Badge>
                                        )}
                                        {item.isOfficial && (
                                            <span className="text-xs text-primary shrink-0">官方</span>
                                        )}
                                    </h2>
                                    <p className={cn("text-gray-600 dark:text-gray-400 mb-2 text-ellipsis line-clamp-2 min-h-10")}>
                                        {item.description || ' '}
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
                                                    安装
                                                </Button>
                                            )
                                        }
                                    </div>
                                </Card>
                            );
                        })
                    }
                    {
                        !waiting && skills.length === 0 && (
                            <div className="col-span-full text-center text-gray-400 py-10">
                                No skills found
                            </div>
                        )
                    }
                </div>
            </div>
        </div>
    );
};

export default SkillStore;
