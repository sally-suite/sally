import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, FolderOpen, Loader2 } from 'lucide-react';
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
import { useFolderPicker } from './use-folder-picker';
import { IProject } from 'chat-list/types/api/user';

/** Form shape only: folder = local machine folder (desk build); sandbox = server sandbox (desk cloud / enterprise). */
export type CreateProjectVariant = 'folder' | 'sandbox';

interface CreateProjectDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    variant: CreateProjectVariant;
    /** Submit logic injected by the caller — decides which backend receives the request and any backend tagging. */
    createProject: (values: { name: string; path?: string }) => Promise<IProject>;
    /** Called after a successful creation; reload/selection/navigation semantics stay with the caller. */
    onCreated?: (project: IProject) => void | Promise<void>;
    /** Optional external control of the submit button (e.g. enterprise server not signed in on desk). */
    createDisabled?: boolean;
    /** Optional hint explaining why creation is disabled. */
    disabledHint?: string;
    /** Show the Browse button (desk file panel hides it for non-chat doc types). */
    showBrowse?: boolean;
}

/**
 * Platform-neutral "Create Project" dialog shared by all call sites.
 * The form shape depends on `variant`; where the request goes is decided by
 * the injected `createProject` callback, never by this component.
 */
export default function CreateProjectDialog({
    open,
    onOpenChange,
    variant,
    createProject,
    onCreated,
    createDisabled = false,
    disabledHint,
    showBrowse = true,
}: CreateProjectDialogProps) {
    const { t } = useTranslation(['base']);
    const [projectName, setProjectName] = useState('');
    const [creating, setCreating] = useState(false);
    const { path, setPath, inputRef, browse, onWebkitSelected } = useFolderPicker();
    const isFolder = variant === 'folder';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const name = projectName.trim();
        if (!name || creating || createDisabled) return;

        setCreating(true);
        try {
            const newProject = await createProject({ name, path: path || undefined });
            await onCreated?.(newProject);
            setProjectName('');
            setPath('');
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to create project:', error);
        } finally {
            setCreating(false);
        }
    };

    const canSubmit = !creating && !createDisabled;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>
                        {isFolder
                            ? t('common.create_project', 'Create Project')
                            : t('common.create_project_server', 'Create Server Project')}
                    </DialogTitle>
                    <DialogDescription>
                        {isFolder
                            ? t('common.create_project_desc', 'Add a new project to organize your conversations and file workspace.')
                            : t('common.create_project_desc_server', 'The project sandbox will be created on the server.')}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 py-2">
                    <div className="space-y-1">
                        <Label htmlFor="create-project-name" className="text-left block text-sm font-medium text-gray-700">
                            {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                        </Label>
                        <Input
                            id="create-project-name"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            placeholder={t('common.project_name_placeholder', 'My Great Project')}
                            required
                            className="w-full mt-1"
                        />
                    </div>

                    {isFolder && (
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
                                <Label htmlFor="create-project-path" className="text-left block text-sm font-medium text-gray-700">
                                    {t('common.storage_path', 'Folder Path')}
                                </Label>
                                <div className="flex gap-2 mt-1">
                                    <Input
                                        id="create-project-path"
                                        value={path}
                                        onChange={(e) => setPath(e.target.value)}
                                        placeholder={t('common.storage_path_placeholder', 'Select or type folder path...')}
                                        className="flex-1"
                                    />
                                    <input
                                        ref={inputRef}
                                        type="file"
                                        {...({ webkitdirectory: '', directory: '' } as any)}
                                        className="hidden"
                                        onChange={onWebkitSelected}
                                    />
                                    {showBrowse && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={browse}
                                            className="flex-shrink-0"
                                            title={t('common.browse_folder', 'Browse Folder')}
                                        >
                                            <FolderOpen className="h-4 w-4 mr-1" />
                                            {t('common.browse', 'Browse')}
                                        </Button>
                                    )}
                                </div>
                                {path && (
                                    <p className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-1 mt-1">
                                        <FileText className="h-3 w-3" />
                                        {t('common.folder_selected_hint', 'Files in this folder will be accessible as project files.')}
                                    </p>
                                )}
                            </div>
                        </>
                    )}

                    {createDisabled && disabledHint && (
                        <p className="text-xs text-amber-600 dark:text-amber-500">{disabledHint}</p>
                    )}

                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={!canSubmit}>
                            {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {t('common.create', 'Create')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

