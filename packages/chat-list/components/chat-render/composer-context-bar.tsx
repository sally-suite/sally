import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Cloud, Folder, HardDrive, Loader2, File, FolderOpen, FileText, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';
import { IProject } from 'chat-list/types/api/user';
import { applyProjectBackendScope, withLocalScope, withRemoteScope } from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, isRemoteConfigured } from 'chat-list/local/remote';
import api from '@api/index';
import userApi from '@api/user';
import FileListViewer from 'chat-list/components/file-list-viewer';
import { cn } from 'chat-list/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from 'chat-list/components/ui/dropdown-menu';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import { Button } from 'chat-list/components/ui/button';

type BackendKind = 'local' | 'remote';

/**
 * Codex-style row above the composer: local/cloud scope, project list,
 * and a dialog that reuses the project file list to attach files to chat.
 */
export default function ComposerContextBar() {
    const { t } = useTranslation(['base']);
    const {
        currentProject,
        setCurrentProject,
        projects,
        projectsLoading,
        loadProjects,
    } = useChatState();
    const [viewKind, setViewKind] = useState<BackendKind>(
        (currentProject?.backend || 'local') as BackendKind
    );
    const [fileOpen, setFileOpen] = useState(false);
    const lastByKind = useRef<Partial<Record<BackendKind, IProject>>>({});

    // Create project states (mirrors the nav-left project list dialog)
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [projectName, setProjectName] = useState('');
    const [projectPath, setProjectPath] = useState('');
    const [creatingProject, setCreatingProject] = useState(false);
    const folderInputRef = useRef<HTMLInputElement>(null);

    const openCreateDialog = () => {
        setProjectName('');
        setProjectPath('');
        setCreateDialogOpen(true);
    };

    const handleFolderSelect = async () => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.selectFolder) {
            const folderPath = await electronAPI.selectFolder();
            if (folderPath) {
                setProjectPath(folderPath);
            }
        } else {
            folderInputRef.current?.click();
        }
    };

    const handleWebkitFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            const firstFile = files[0] as File & { webkitRelativePath?: string };
            if (firstFile.webkitRelativePath) {
                const folderName = firstFile.webkitRelativePath.split('/')[0];
                setProjectPath(folderName);
            }
            if (folderInputRef.current) {
                folderInputRef.current.value = '';
            }
        }
    };

    const onCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!projectName.trim()) return;

        setCreatingProject(true);
        try {
            let tagged: IProject;
            if (viewKind === 'remote') {
                if (!isRemoteAuthenticated()) {
                    throw new Error(t('desk.cloud_login_required', 'Sign in to the enterprise server first'));
                }
                const newProject = await withRemoteScope(() => userApi.addProject({
                    name: projectName.trim(),
                    description: '',
                }));
                tagged = { ...newProject, backend: 'remote', storage: 'local' };
            } else {
                const newProject = await withLocalScope(() => userApi.addProject({
                    name: projectName,
                    description: '',
                    storage: 'local',
                    path: projectPath || `/${projectName.replace(/\s+/g, '-').toLowerCase()}`
                }));
                tagged = { ...newProject, backend: 'local' };
            }
            await loadProjects?.();
            setCreateDialogOpen(false);
            setProjectName('');
            setProjectPath('');
            await selectProject(tagged);
        } catch (error) {
            console.error('Failed to create project:', error);
        } finally {
            setCreatingProject(false);
        }
    };

    const canCreateProject = viewKind === 'local' || isRemoteAuthenticated();

    useEffect(() => {
        if (!currentProject) return;
        const kind = (currentProject.backend || 'local') as BackendKind;
        lastByKind.current[kind] = currentProject;
        setViewKind(kind);
    }, [currentProject?.id, currentProject?.backend]);

    const projectList = (projects || []) as IProject[];
    const visibleProjects = useMemo(
        () => projectList.filter((p) => (p.backend || 'local') === viewKind),
        [projectList, viewKind]
    );

    const kindMatches = !!currentProject && (currentProject.backend || 'local') === viewKind;
    const canPickFiles = kindMatches && currentProject != null;

    const selectProject = async (proj: IProject) => {
        let resolved = proj;
        if (proj.id === 0 && !proj.path) {
            try {
                const loadPath = async () => {
                    applyProjectBackendScope(proj);
                    const res = await api.fileProjectPath({ projectId: 0 });
                    return res?.path ?? '';
                };
                const path = proj.backend === 'remote'
                    ? await loadPath()
                    : await withLocalScope(loadPath);
                resolved = { ...proj, path };
            } catch {
                /* keep the project even if the folder path is unavailable */
            }
        }
        setCurrentProject?.(resolved);
        window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
    };

    const switchKind = (kind: BackendKind) => {
        setViewKind(kind);
        if (kind === 'remote' && isRemoteAuthenticated()) {
            void loadProjects?.();
        }
        if ((currentProject?.backend || 'local') === kind) return;
        const list = projectList.filter((p) => (p.backend || 'local') === kind);
        const remembered = lastByKind.current[kind];
        const next = (remembered && list.find((p) => p.id === remembered.id)) || list[0];
        if (next) void selectProject(next);
    };

    const projectLabel = kindMatches && currentProject
        ? currentProject.name
        : t('common.select_project', 'Select project');

    const emptyHint = viewKind === 'remote'
        ? (isRemoteAuthenticated()
            ? t('common.no_projects', 'No projects')
            : t('desk.cloud_login_required', 'Sign in to the enterprise server first'))
        : t('common.no_projects', 'No projects');

    return (
        <>
            <div className="flex items-center gap-1.5 px-1 pb-1 pt-1">
                <div className="flex items-center rounded-md bg-gray-100 p-0.5 dark:bg-slate-900">
                    <button
                        type="button"
                        onClick={() => switchKind('local')}
                        className={cn(
                            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                            viewKind === 'local'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                        )}
                    >
                        <HardDrive className="h-3 w-3" />
                        {t('desk.project_section_local', 'Local')}
                    </button>
                    <button
                        type="button"
                        onClick={() => switchKind('remote')}
                        title={isRemoteConfigured() ? undefined : t('desk.cloud_login_required', 'Sign in to the enterprise server first')}
                        className={cn(
                            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                            viewKind === 'remote'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                        )}
                    >
                        <Cloud className="h-3 w-3" />
                        {t('desk.project_section_cloud', 'Cloud')}
                    </button>
                </div>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="flex min-w-0 max-w-[220px] items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-gray-700 hover:bg-gray-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            {projectsLoading ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gray-400" />
                            ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
                            )}
                            <span className="truncate">{projectLabel}</span>
                            <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" className="max-h-64 w-56 overflow-y-auto">
                        {visibleProjects.length === 0 ? (
                            <div className="px-2 py-2 text-xs text-muted-foreground">{emptyHint}</div>
                        ) : (
                            visibleProjects.map((proj) => {
                                const active = kindMatches
                                    && currentProject?.id === proj.id
                                    && (currentProject?.backend || 'local') === (proj.backend || 'local');
                                return (
                                    <DropdownMenuItem
                                        key={`${proj.backend || 'local'}:${proj.id}`}
                                        onSelect={() => { void selectProject(proj); }}
                                        className="gap-2 text-xs"
                                    >
                                        <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                        <span className="min-w-0 flex-1 truncate">{proj.name}</span>
                                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                                    </DropdownMenuItem>
                                );
                            })
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onSelect={() => { openCreateDialog(); }}
                            disabled={!canCreateProject}
                            className="gap-2 text-xs"
                        >
                            <Plus className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                            <span className="min-w-0 flex-1 truncate">
                                {viewKind === 'remote'
                                    ? t('desk.create_cloud_project', 'Create cloud project')
                                    : t('desk.create_local_project', 'Create local project')}
                            </span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>

                <button
                    type="button"
                    disabled={!canPickFiles}
                    onClick={() => setFileOpen(true)}
                    title={t('common.select_files', 'Select files')}
                    className={cn(
                        'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium',
                        canPickFiles
                            ? 'text-gray-600 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800'
                            : 'cursor-not-allowed text-gray-300 dark:text-slate-600'
                    )}
                >
                    <File className="h-3.5 w-3.5" />
                    {t('common.files', 'Files')}
                </button>
            </div>

            <Dialog open={fileOpen} onOpenChange={setFileOpen}>
                <DialogContent hideHeaderClose={true} className="flex h-[min(72vh,640px)] w-[min(92vw,42rem)] max-w-none flex-col gap-0 overflow-hidden p-0">
                    {/* <DialogHeader className="shrink-0 space-y-1 border-b px-4 py-3 pr-10 text-left">
                        <DialogTitle className="text-sm">
                            {t('common.select_files', 'Select files')}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {currentProject?.name || t('common.no_active_project', 'No Active Project')}
                        </DialogDescription>
                    </DialogHeader> */}
                    <div className="flex min-h-0 flex-1 flex-col">
                        {fileOpen && (
                            <FileListViewer
                                hideHeader
                                hideUpload
                                closeOnAdd
                                className="min-h-0 flex-1"
                                onClose={() => setFileOpen(false)}
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Create Project Dialog */}
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>
                            {viewKind === 'remote'
                                ? t('desk.create_cloud_project', 'Create cloud project')
                                : t('common.create_project', 'Create Project')}
                        </DialogTitle>
                        <DialogDescription>
                            {viewKind === 'remote'
                                ? t('desk.create_cloud_project_desc', 'The project sandbox is created on the enterprise server.')
                                : t('common.create_project_desc', 'Add a new project to organize your conversations and file workspace.')}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={onCreateProject} className="space-y-4 py-2">
                        <div className="space-y-1">
                            <Label htmlFor="composerProjectName" className="text-left block text-sm font-medium text-gray-700">
                                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="composerProjectName"
                                value={projectName}
                                onChange={(e) => setProjectName(e.target.value)}
                                placeholder={t('common.project_name_placeholder', "My Great Project")}
                                required
                                className="w-full mt-1"
                            />
                        </div>

                        {viewKind === 'local' && (
                            <>
                                <div className="space-y-1">
                                    <Label className="text-left block text-sm font-medium text-gray-700">
                                        {t('common.storage_type', 'Storage Type')}
                                    </Label>
                                    <div className="flex items-center gap-2 p-2.5 rounded-md border bg-gray-50/50 mt-1">
                                        <FolderOpen className="h-4 w-4 text-primary" />
                                        <span className="text-sm font-medium text-gray-700">
                                            {t('common.storage_local', 'Local Folder')}
                                        </span>
                                        <span className="text-[10px] text-gray-400 dark:text-gray-500 ml-auto">Desktop</span>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="composerProjectPath" className="text-left block text-sm font-medium text-gray-700">
                                        {t('common.storage_path', 'Folder Path')}
                                    </Label>
                                    <div className="flex gap-2 mt-1">
                                        <Input
                                            id="composerProjectPath"
                                            value={projectPath}
                                            onChange={(e) => setProjectPath(e.target.value)}
                                            placeholder={t('common.storage_path_placeholder', 'Select or type folder path...')}
                                            className="flex-1"
                                        />
                                        <input
                                            ref={folderInputRef}
                                            type="file"
                                            {...({ webkitdirectory: '', directory: '' } as any)}
                                            className="hidden"
                                            onChange={handleWebkitFolderSelected}
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleFolderSelect}
                                            className="flex-shrink-0"
                                            title={t('common.browse_folder', 'Browse Folder')}
                                        >
                                            <FolderOpen className="h-4 w-4 mr-1" />
                                            {t('common.browse', 'Browse')}
                                        </Button>
                                    </div>
                                    {projectPath && (
                                        <p className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-1 mt-1">
                                            <FileText className="h-3 w-3" />
                                            {t('common.folder_selected_hint', 'Files in this folder will be accessible as project files.')}
                                        </p>
                                    )}
                                </div>
                            </>
                        )}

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
        </>
    );
}

