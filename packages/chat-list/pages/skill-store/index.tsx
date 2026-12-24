import React, { useCallback, useEffect, useState } from 'react';
import Button from 'chat-list/components/button';
import Loading from 'chat-list/components/loading';
import { Input } from 'chat-list/components/ui/input';
import { debounce } from 'chat-list/utils/common';
import { cn } from 'chat-list/lib/utils';
import api from '@api/index';
import PageHeader from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import { chatActions } from 'chat-list/store/chat-adapter';
import { notifySkillsChanged } from 'chat-list/store/sidebar-subpage';
import { Badge } from 'chat-list/components/ui/badge';
import { Card } from 'chat-list/components/ui/card';
import Modal from 'chat-list/components/modal';
import Markdown from 'chat-list/components/markdown';

type StoreSkill = {
    id: number;
    name: string;
    displayName?: string;
    type?: string;
    description?: string;
    instruction?: string;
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
    const [previewSkill, setPreviewSkill] = useState<StoreSkill | null>(null);
    const docType = chatActions.docType;
    const navigate = useNavigate();

    const search = useCallback(debounce((kw: string) => {
        loadSkills(kw);
    }, 500), []);

    const loadSkills = async (kw: string = keyword) => {
        setWaiting(true);
        try {
            const result: any = await api.getStoreSkills({
                keyword: (kw || '').trim(),
                type: docType,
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
            notifySkillsChanged();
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
            notifySkillsChanged();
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
        <div className={`flex flex-col ${embedded ? 'h-full text-sm' : 'h-screen'} dark:bg-card bg-white`}>
            <PageHeader title="Skill Hub" onBack={hideBack ? undefined : onBack} />
            <div className="px-2 pt-1.5 pb-1 flex flex-row items-center">
                <Input
                    className="w-full h-8 text-sm"
                    value={keyword}
                    placeholder="Search skills..."
                    onChange={onKeywordChange}
                />
            </div>
            <div className="px-2 pb-2 flex-1 overflow-auto">
                {waiting && <Loading />}
                <div className={cn('grid gap-2', embedded ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')}>
                    {
                        skills.map((item) => {
                            return (
                                <Card key={item.id} className="p-2.5 flex flex-col gap-1.5 rounded-lg">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-sm font-semibold truncate dark:text-foreground">
                                            {item.displayName || item.name}
                                        </span>
                                        {item.isOfficial && (
                                            <span className="shrink-0 text-[10px] leading-4 px-1.5 rounded-full bg-primary/10 text-primary font-medium">
                                                官方
                                            </span>
                                        )}
                                        {item.type && item.type !== 'general' && (
                                            <Badge variant="secondary" className="shrink-0 text-[10px] px-1.5 py-0 h-4">
                                                {item.type}
                                            </Badge>
                                        )}
                                        <span className="ml-auto shrink-0 text-[11px] text-gray-400 dark:text-gray-500">
                                            {item.installCount ?? 0} 安装
                                        </span>
                                    </div>
                                    <p className={cn(
                                        'text-xs text-gray-500 dark:text-muted-foreground leading-relaxed',
                                        'text-ellipsis line-clamp-2 min-h-[2rem]',
                                    )}>
                                        {item.description || ' '}
                                    </p>
                                    <div className="flex items-center justify-end gap-1.5 mt-0.5">
                                        <Button
                                            variant="secondary"
                                            className="w-auto sm:w-auto h-6 px-2.5 text-xs rounded-md"
                                            onClick={() => setPreviewSkill(item)}
                                        >
                                            预览
                                        </Button>
                                        {
                                            item.isMine ? (
                                                <span className="text-[11px] text-gray-400">我创建的</span>
                                            ) : item.installedByMe ? (
                                                <Button
                                                    variant="outline"
                                                    className="w-auto sm:w-auto h-6 px-2.5 text-xs rounded-md"
                                                    onClick={onUninstall.bind(null, item)}
                                                >
                                                    卸载
                                                </Button>
                                            ) : (
                                                <Button
                                                    className="w-auto sm:w-auto h-6 px-2.5 text-xs rounded-md"
                                                    disabled={busyId === item.id}
                                                    onClick={onInstall.bind(null, item)}
                                                >
                                                    {busyId === item.id ? '安装中...' : '安装'}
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
                            <div className="col-span-full text-center text-gray-400 dark:text-gray-500 text-sm py-10">
                                No skills found
                            </div>
                        )
                    }
                </div>
            </div>
            <Modal
                open={!!previewSkill}
                title={previewSkill?.displayName || previewSkill?.name || 'Skill'}
                description={previewSkill?.description}
                showConfirm={false}
                showClose={false}
                onClose={() => setPreviewSkill(null)}
                className="md:w-2/3 max-h-[90vh] flex flex-col"
            >
                <div className="max-h-[min(60vh,520px)] overflow-auto rounded border border-gray-200 dark:border-gray-700 p-3 text-sm">
                    {previewSkill?.instruction ? (
                        <Markdown copyContentBtn={false} showTableMenu={false}>
                            {previewSkill.instruction}
                        </Markdown>
                    ) : (
                        <p className="text-gray-400">暂无技能内容</p>
                    )}
                </div>
            </Modal>
        </div>
    );
};

export default SkillStore;
