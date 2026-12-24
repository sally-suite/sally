import React, { useEffect, useState, useCallback } from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { Settings, X, Folder, FolderOpen, Plus, MessageSquare, Trash2, Check, Loader2, Pin, PanelLeftClose, PanelRightOpen } from 'lucide-react';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { IChatPlugin } from 'chat-list/types/plugin';
import { useLocation, useNavigate } from 'react-router-dom';
import Tooltip from '../tooltip';
import Avatar from '../avatars';
import { cn } from 'chat-list/lib/utils';
import { getSessionsPaginated, deleteSession, saveSession } from 'chat-list/service/session';
import { useSessionRunningIndicator } from 'chat-list/hook/useSessionRunningIndicator';
import { Session } from 'chat-list/service/db';
import imageStore from 'chat-list/utils/image';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "chat-list/components/ui/dialog";
import { Input } from "chat-list/components/ui/input";
import { Label } from "chat-list/components/ui/label";
import { Button } from "chat-list/components/ui/button";

interface ILeftNavigationProps {
    onOpen: (open: boolean) => void;
    onToggleCollapse?: () => void;
}

const LeftNavigation = (props: ILeftNavigationProps) => {
    const { onOpen, onToggleCollapse } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const filesActive = location.pathname === '/files';
    const { user } = useUserState();
    const { t } = useTranslation(['base']);
    const plugin = useAgentStore((s) => s.plugin);
    const plugins = useAgentStore((s) => s.plugins);
    const messages = useSessionStore((s) => s.messages);
    const resetList = useSessionStore((s) => s.resetList);
    const setViewMode = useSessionStore((s) => s.setViewMode);
    const currentProject = useProjectStore((s) => s.currentProject);
    // 切换项目须走 chatActions 包装版（写 localStorage.current_project + backend scope）
    const setCurrentProject = chatActions.setCurrentProject;
    const projects = useProjectStore((s) => s.projects);
    const setProjects = useProjectStore((s) => s.setProjects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    const setTasks = useProjectStore((s) => s.setTasks);
    const setMode = chatActions.setMode;
    const newChat = chatActions.newChat;
    const restoreTree = chatActions.restoreTree;
    
    const [sessions, setSessions] = useState<Session[]>([]);
    const [loadingSessions, setLoadingSessions] = useState(false);
    // 会话「运行中」标记：本地 per-session 实时状态优先，服务端 /statuses
    // 快照兜底（页面刷新后本地 Map 为空），详见 hook 内说明。
    const isSessionRunning = useSessionRunningIndicator(plugin?.conversationId);

    // Create Project States
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [projectName, setProjectName] = useState('');
    const [creatingProject, setCreatingProject] = useState(false);

    // ── Load Sessions ──────────────────────────────────────────────────
    const loadSessions = useCallback(async () => {
        if (!user?.email) return;
        setLoadingSessions(true);
        try {
            const result = await getSessionsPaginated(0, 15, currentProject?.id);
            setSessions(result ?? []);
        } catch (e) {
            console.error('nav-left: failed to load sessions', e);
        } finally {
            setLoadingSessions(false);
        }
    }, [currentProject?.id, user?.email]);

    useEffect(() => {
        loadSessions();
    }, [loadSessions, plugin?.conversationId, messages.length]);

    useEffect(() => {
        const handleHistoryChange = () => {
            loadSessions();
        };
        window.addEventListener('chat_history_changed', handleHistoryChange);
        return () => {
            window.removeEventListener('chat_history_changed', handleHistoryChange);
        };
    }, [loadSessions]);

    const handleNewSession = () => {
        newChat?.();
        navigate('/');
        onOpen?.(false);
    };

    const onAgentSelect = (plg: IChatPlugin) => {
        if (plugin) {
            (plugin as any)['messages'] = messages;
        }
        const msgs = (plg as any)['messages'];
        if (msgs) {
            resetList(msgs);
        } else {
            resetList([]);
        }
        setMode(plg.action, 'chat');
        navigate(`/${plg.action}`);
        onOpen?.(false);
    };

    const selectProject = (proj: any) => {
        setCurrentProject?.(proj);
        window.dispatchEvent(new CustomEvent('project_changed', { detail: proj }));
    };

    const onCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!projectName.trim()) return;

        setCreatingProject(true);
        try {
            const newProject = await userApi.addProject({
                name: projectName,
                description: '',
                storage: 'indexeddb',
                path: '/'
            });

            // Reload projects
            const list = await userApi.getProjects(null);
            setProjects?.(list || []);

            // Set active
            selectProject(newProject);

            // Reset form
            setProjectName('');
            setCreateDialogOpen(false);
        } catch (error) {
            console.error('Failed to create project:', error);
        } finally {
            setCreatingProject(false);
        }
    };

    const restoreSession = (session: Session) => {
        navigate(`/${session.agent}`);
        imageStore.load(session.images);
        const plg = plugins?.find((p) => p.action === session.agent);
        if (plg) {
            plg.conversationId = session.id;
        }
        setTasks?.(session.tasks ?? []);
        if (session.tree && restoreTree) {
            // restoreTree syncs linear messages and plugin.memory
            restoreTree(session.tree, session.messages, session.memory);
            setViewMode?.('tree');
        } else {
            // No tree: legacy linear restore
            if (plg) {
                plg.memory = session.memory;
            }
            resetList(session.messages);
        }
        onOpen?.(false);
    };

    const removeSession = async (sessionId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        await deleteSession(sessionId);
        loadSessions();
    };

    const togglePinSession = async (sess: Session, e: React.MouseEvent) => {
        e.stopPropagation();
        const updated = {
            ...sess,
            pinned: !sess.pinned
        };
        await saveSession(updated);
    };

    const toggleFilePanel = () => {
        navigate('/files');
    };

    const gotoSetting = () => {
        if (plugin?.id) {
            navigate(`/setting/${plugin.id}`);
        } else {
            navigate(`/create-agent`);
        }
        onOpen?.(false);
    };

    return (
        <div className="flex flex-col h-full w-full bg-gray-100/90 dark:bg-background">
            {/* Top Header & New Session Button */}
            <div className="p-4 flex-shrink-0 flex flex-col gap-3">
                <div className="flex flex-row justify-between items-center">
                    <div className="flex items-center gap-1">
                        <button
                            onClick={onToggleCollapse}
                            className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 hover:text-primary transition-colors hidden sm:block"
                            title="Collapse sidebar"
                        >
                            <PanelLeftClose size={15} />
                        </button>
                        <span className="text-sm font-semibold text-gray-800 tracking-wide">Sally Chat</span>
                    </div>
                    <div className="flex items-center gap-0.5">
                        <button
                            onClick={toggleFilePanel}
                            className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 hover:text-primary transition-colors"
                            title={t('common.project_files', 'Project Files')}
                        >
                            <PanelRightOpen size={15} />
                        </button>
                        <button
                            className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 sm:hidden transition-colors"
                            onClick={() => onOpen?.(false)}
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>
                <button
                    onClick={handleNewSession}
                    className="flex flex-row items-center justify-center gap-2 w-full h-10 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-lg text-sm transition-all duration-150 shadow-sm"
                >
                    <Plus size={16} className="text-gray-500" />
                    <span>{t('base:common.new_chat', 'New Chat')}</span>
                </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-6">
                
                {/* Agent Menu */}
                <div className="flex flex-col gap-1">
                    <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Agents</span>
                    <div className="flex flex-col gap-0.5 mt-1">
                        {plugins.map((item) => {
                            const isActive = plugin?.action === item.action;
                            return (
                                <button
                                    key={item.action}
                                    onClick={() => onAgentSelect(item)}
                                    className={cn(
                                        "flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-left transition-all duration-150 group",
                                        isActive ? "bg-gray-200/70 text-gray-900 font-medium" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900"
                                    )}
                                >
                                    <Avatar icon={item.icon} height={20} width={20} className="transition-transform group-hover:scale-105" />
                                    <span className="truncate flex-1">{item.name}</span>
                                    {isActive && <Check size={14} className="text-primary flex-shrink-0" />}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Project List */}
                <div className="flex flex-col gap-1">
                    <div className="flex flex-row justify-between items-center px-2">
                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Projects</span>
                        <button
                            onClick={() => setCreateDialogOpen(true)}
                            className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors"
                            title={t('common.create_project', 'Create Project')}
                        >
                            <Plus size={13} />
                        </button>
                    </div>
                    <div className="flex flex-col gap-0.5 mt-1 max-h-36 overflow-y-auto">
                        {projectsLoading ? (
                            <div className="flex items-center justify-center py-4">
                                <Loader2 className="animate-spin h-4 w-4 text-gray-400" />
                            </div>
                        ) : projects.length === 0 ? (
                            <span className="px-2 py-2 text-xs text-gray-400 italic">No projects</span>
                        ) : (
                            projects.map((proj) => {
                                const isActive = currentProject?.id === proj.id;
                                return (
                                    <button
                                        key={proj.id}
                                        onClick={() => selectProject(proj)}
                                        className={cn(
                                            "flex flex-row items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-xs text-left transition-all duration-150",
                                            isActive ? "bg-gray-200/70 text-gray-900 font-medium" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900"
                                        )}
                                    >
                                        {isActive && filesActive ? (
                                            <FolderOpen size={14} className="text-primary" />
                                        ) : (
                                            <Folder size={14} className={cn(isActive ? "text-primary" : "text-gray-400")} />
                                        )}
                                        <span className="truncate flex-1">{proj.id === 0 ? t('common.default_project', 'Default Project') : proj.name}</span>
                                        {isActive && <Check size={12} className="text-primary flex-shrink-0" />}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Session List */}
                <div className="flex flex-col gap-1">
                    <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Recent History</span>
                    <div className="flex flex-col gap-0.5 mt-1">
                        {loadingSessions && sessions.length === 0 ? (
                            <div className="flex items-center justify-center py-4">
                                <Loader2 className="animate-spin h-4 w-4 text-gray-400" />
                            </div>
                        ) : sessions.length === 0 ? (
                            <span className="px-2 py-2 text-xs text-gray-400 italic">No history</span>
                        ) : (
                            sessions.map((sess) => {
                                const firstMessage = typeof sess.messages[0]?.content === 'string'
                                    ? sess.messages[0].content
                                    : 'New conversation';
                                const isActive = plugin?.conversationId === sess.id;
                                return (
                                    <div
                                        key={sess.id}
                                        onClick={() => restoreSession(sess)}
                                        className={cn(
                                            "group flex flex-row items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-all duration-150",
                                            isActive ? "bg-gray-200/70 text-gray-900 font-medium" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900"
                                        )}
                                    >
                                        <MessageSquare size={13} className="text-gray-400 flex-shrink-0 mt-0.5" />
                                        {/* Agent 运行中标记：本地实时状态优先，服务端兜底（刷新后） */}
                                        {isSessionRunning(sess.id) && (
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0 mt-0.5" />
                                        )}
                                        <span className="truncate flex-1 leading-tight">{firstMessage}</span>
                                        <div className="flex flex-row items-center gap-0.5 flex-shrink-0">
                                            <button
                                                onClick={(e) => togglePinSession(sess, e)}
                                                className={cn(
                                                    "p-0.5 rounded hover:bg-gray-200 transition-all",
                                                    sess.pinned ? "opacity-100 text-primary" : "opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-600"
                                                )}
                                                title={sess.pinned ? "Unpin" : "Pin"}
                                            >
                                                <Pin size={11} className={cn(sess.pinned ? "fill-primary rotate-45" : "")} />
                                            </button>
                                            <button
                                                onClick={(e) => removeSession(sess.id, e)}
                                                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-50 hover:text-red-500 transition-all"
                                                title="Delete"
                                            >
                                                <Trash2 size={11} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Bottom Settings Link & User Profile */}
            <div className="p-0 border-t border-gray-200 flex-shrink-0 flex flex-col dark:border-border">
                {/* <button
                    onClick={gotoSetting}
                    className="flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-150 hover:text-gray-900 text-left transition-all duration-150"
                >
                    <Settings size={18} className="text-gray-500" />
                    <span>{t('base:common.settings', 'Settings')}</span>
                </button> */}
                
                {user?.email && (
                    <div className="flex items-center gap-3 px-2.5 py-2 border-t border-gray-200/60 pt-3">
                        {user.image ? (
                            <img className="h-8 w-8 rounded-full flex-shrink-0 object-cover border border-gray-200" src={user.image} alt="User Avatar" />
                        ) : (
                            <div className="h-8 w-8 rounded-full flex shrink-0 justify-center items-center border bg-primary/10 border-primary/20 text-primary font-semibold text-xs">
                                {user.email.charAt(0).toUpperCase()}
                            </div>
                        )}
                        <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-xs font-medium text-gray-700 truncate">{user.name || 'User'}</span>
                            <span className="text-[10px] text-gray-400 truncate">{user.email}</span>
                        </div>
                    </div>
                )}
            </div>

            {/* Create Project Dialog */}
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{t('common.create_project', 'Create Project')}</DialogTitle>
                        <DialogDescription>
                            {t('common.create_project_desc', 'Add a new project to organize your conversations and file workspace.')}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={onCreateProject} className="space-y-4 py-2">
                        <div className="space-y-1">
                            <Label htmlFor="name" className="text-left block text-sm font-medium text-gray-700">
                                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="name"
                                value={projectName}
                                onChange={(e) => setProjectName(e.target.value)}
                                placeholder={t('common.project_name_placeholder', "My Great Project")}
                                required
                                className="w-full mt-1"
                            />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCreateDialogOpen(false)}
                            >
                                {t('common.cancel', 'Cancel')}
                            </Button>
                            <Button type="submit" disabled={creatingProject}>
                                {creatingProject && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {t('common.create', 'Create')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default LeftNavigation;