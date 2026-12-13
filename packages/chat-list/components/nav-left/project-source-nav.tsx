import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, FolderOpen, Plus, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import { getProjectSourcePlugin } from 'chat-list/project-sources/registry';
import {
    joinProjectHomePath,
    joinProjectSourcePath,
    parseSourceInstanceIdFromPathname,
} from 'chat-list/utils/chat-project-path';
import { sidebarProjectHomePath } from 'chat-list/utils/sidebar-project-path';
import type { IProject } from 'chat-list/types/api/user';
import AddProjectSourceDialog from './add-project-source-dialog';
import { useAlert } from 'chat-list/components/ui/use-alert';

interface ProjectSourceNavProps {
    project: IProject;
    expanded: boolean;
    onOpen?: (open: boolean) => void;
}

export default function ProjectSourceNav(props: ProjectSourceNavProps) {
    const { project, expanded, onOpen } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation(['base']);
    const { plugins, removePlugin } = useProjectSourcePlugins();
    const { showAlert } = useAlert();
    const [addOpen, setAddOpen] = useState(false);

    const confirmRemove = (inst: { id: string; typeId: string; title?: string }, onDone: () => void) => {
        const plugin = getProjectSourcePlugin(inst.typeId);
        const name = inst.title || t(plugin?.meta.labelKey ?? 'common.files', inst.typeId);
        showAlert({
            title: t('desk.remove_source_title', 'Remove source'),
            description: t('desk.remove_source_desc', 'Remove "{{name}}" from this project? You can add it again later.', { name }),
            confirmText: t('common.remove', 'Remove'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: onDone,
        });
    };

    if (!expanded) return null;

    const home = sidebarProjectHomePath(project);
    const filesPath = joinProjectHomePath(home, 'files');
    const pathname = location.pathname;
    const chatActive = pathname === home || pathname === `${home}/`;
    const filesActive = pathname.endsWith('/files');
    const activeSourceId = parseSourceInstanceIdFromPathname(pathname);

    const go = (path: string) => {
        navigate(path);
        onOpen?.(false);
    };

    const rowClass = (active: boolean) => cn(
        'flex items-center gap-2 w-full pl-6 pr-2 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-colors',
        active
            ? 'bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground'
            : 'text-gray-600 hover:bg-gray-150 dark:text-muted-foreground dark:hover:bg-accent',
    );

    return (
        <>
            <div className="flex flex-col gap-0.5 pb-0.5">
                <button type="button" className={rowClass(chatActive)} onClick={() => go(home)}>
                    <MessageSquare size={13} className="shrink-0 opacity-70" />
                    <span className="truncate flex-1">{t('common.chat', 'Chat')}</span>
                    {chatActive && <Check size={12} className="text-primary shrink-0" />}
                </button>
                <button type="button" className={rowClass(filesActive)} onClick={() => go(filesPath)}>
                    <FolderOpen size={13} className="shrink-0 opacity-70" />
                    <span className="truncate flex-1">{t('common.files', 'Files')}</span>
                    {filesActive && <Check size={12} className="text-primary shrink-0" />}
                </button>
                {plugins.map((inst) => {
                    const plugin = getProjectSourcePlugin(inst.typeId);
                    const Icon = plugin?.meta.icon ?? FolderOpen;
                    const path = joinProjectSourcePath(home, inst.id);
                    const active = activeSourceId === inst.id;
                    return (
                        <PluginSourceRow
                            key={inst.id}
                            className={rowClass(active)}
                            label={inst.title || t(plugin?.meta.labelKey ?? 'common.files', inst.typeId)}
                            icon={<Icon size={13} className="shrink-0 opacity-70" />}
                            active={active}
                            onNavigate={() => go(path)}
                            onRemove={() => {
                                const wasActive = active;
                                confirmRemove(inst, () => {
                                    void removePlugin(inst.id).then(() => {
                                        if (wasActive) go(filesPath);
                                    });
                                });
                            }}
                        />
                    );
                })}
                <button
                    type="button"
                    className={cn(rowClass(false), 'text-muted-foreground')}
                    onClick={() => setAddOpen(true)}
                >
                    <Plus size={13} className="shrink-0" />
                    <span className="truncate flex-1">{t('desk.add_project_source', 'Add source')}</span>
                </button>
            </div>
            <AddProjectSourceDialog
                open={addOpen}
                onOpenChange={setAddOpen}
                onAdded={(instanceId) => {
                    go(joinProjectSourcePath(home, instanceId));
                }}
            />
        </>
    );
}

function PluginSourceRow(props: {
    className: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    onNavigate: () => void;
    onRemove: () => void;
}) {
    const { className, label, icon, active, onNavigate, onRemove } = props;
    const { t } = useTranslation(['base']);
    return (
        <div className={cn(className, 'group/source')}>
            <button type="button" className="flex items-center gap-2 flex-1 min-w-0 text-left" onClick={onNavigate}>
                {icon}
                <span className="truncate flex-1">{label}</span>
                {active && <Check size={12} className="text-primary shrink-0" />}
            </button>
            <button
                type="button"
                className="opacity-0 group-hover/source:opacity-100 text-[10px] text-muted-foreground hover:text-red-500 px-1 shrink-0"
                title={t('desk.remove_source', 'Remove source')}
                onClick={(e) => {
                    e.stopPropagation();
                    onRemove();
                }}
            >
                ×
            </button>
        </div>
    );
}