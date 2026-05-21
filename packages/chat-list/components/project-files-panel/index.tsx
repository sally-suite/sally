import React, { useState, useEffect, useRef } from 'react';
import {
    FolderOpen,
    Upload,
    Trash2,
    Loader2,
    FileText,
    Check,
    Inbox,
    FileUp,
    ChevronLeft,
} from "lucide-react";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "chat-list/components/ui/sheet";
import { Button } from "chat-list/components/ui/button";
import Tooltip from 'chat-list/components/tooltip';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { IndexedDBFileService } from 'chat-list/service/file/indexeddb';
import { ScopedFileService } from 'chat-list/service/file/scoped';
import { FileServiceFactory, IFileService, FileEntry } from 'chat-list/service/file';
import { IProject } from 'chat-list/types/api/user';

interface IProjectFilesPanelProps {
    className?: string;
}

export default function ProjectFilesPanel(props: IProjectFilesPanelProps) {
    const { className } = props;
    const { t } = useTranslation(['base']);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [activeProject, setActiveProject] = useState<IProject | null>(null);
    const [files, setFiles] = useState<FileEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());

    // Helper to format file size
    const formatBytes = (bytes?: number, decimals = 2) => {
        if (!bytes) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    };

    // Instantiate scoped file service for the current project
    const getFileService = (): IFileService | null => {
        if (!activeProject) return null;
        let baseService: IFileService;
        try {
            baseService = FileServiceFactory.get();
        } catch (e) {
            baseService = new IndexedDBFileService();
        }
        // Scope all files to: projects/{projectId}
        return new ScopedFileService(baseService, `projects/${activeProject.id}`);
    };

    const loadActiveProject = () => {
        const saved = localStorage.getItem('current_project');
        if (saved) {
            setActiveProject(JSON.parse(saved));
        } else {
            setActiveProject(null);
        }
    };

    const loadFiles = async () => {
        const service = getFileService();
        if (!service) {
            setFiles([]);
            return;
        }
        setLoading(true);
        try {
            // Read dir recursively or non-recursively. Using recursive: true to show all project files.
            const list = await service.readDir('/', { recursive: true });
            // Filter out directory entries, show files only
            setFiles(list.filter(f => !f.isDirectory) || []);
        } catch (error) {
            console.error('Failed to read files:', error);
            setFiles([]);
        } finally {
            setLoading(false);
        }
    };

    // Load active project & listen to changes
    useEffect(() => {
        loadActiveProject();

        const handleProjectChange = (e: any) => {
            const project = e.detail;
            setActiveProject(project);
            setSelectedFiles(new Set());
        };

        window.addEventListener('project_changed', handleProjectChange);
        return () => {
            window.removeEventListener('project_changed', handleProjectChange);
        };
    }, []);

    // Load files when active project changes or sheet opens
    useEffect(() => {
        if (activeProject) {
            loadFiles();
        } else {
            setFiles([]);
        }
    }, [activeProject, sheetOpen]);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const service = getFileService();
        if (!service || !e.target.files) return;

        setUploading(true);
        try {
            const fileList = Array.from(e.target.files);
            for (const file of fileList) {
                // Read file as Blob
                const blob = new Blob([file], { type: file.type });
                // Write binary content directly to the project scoped workspace
                await service.writeBinary(`/${file.name}`, blob);
            }
            await loadFiles();
        } catch (error) {
            console.error('File upload failed:', error);
        } finally {
            setUploading(false);
            e.target.value = ''; // Reset input
        }
    };

    const handleDeleteFile = async (path: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const service = getFileService();
        if (!service) return;

        if (!window.confirm(t('common.confirm_delete_file', 'Are you sure you want to delete this file?'))) {
            return;
        }

        try {
            await service.deleteFile(path);
            // Remove from selected set
            if (selectedFiles.has(path)) {
                const updated = new Set(selectedFiles);
                updated.delete(path);
                setSelectedFiles(updated);
            }
            await loadFiles();
        } catch (error) {
            console.error('Failed to delete file:', error);
        }
    };

    const toggleFileSelection = (path: string) => {
        const updated = new Set(selectedFiles);
        if (updated.has(path)) {
            updated.delete(path);
        } else {
            updated.add(path);
        }
        setSelectedFiles(updated);
    };

    const onConfirmSelection = () => {
        const selectedList = Array.from(selectedFiles);
        // Custom window event to notify other modules about the selected files
        window.dispatchEvent(new CustomEvent('project_files_selected', {
            detail: {
                project: activeProject,
                files: selectedList
            }
        }));
        setSheetOpen(false);
    };

    return (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
                <div className={cn(className)}>
                    <Tooltip tip={t('common.project_files', 'Project Files')}>
                        <div className='w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors'>
                            <FolderOpen height={18} width={18} />
                        </div>
                    </Tooltip>
                </div>
            </SheetTrigger>

            <SheetContent side="right" className="p-2 w-80 sm:w-96 flex flex-col h-full pointer-events-auto">
                <SheetHeader className="pb-2 border-b">
                    <SheetTitle className="flex items-center gap-1.5 text-base">
                        <button
                            onClick={() => setSheetOpen(false)}
                            className="p-1 rounded-md text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors"
                            title={t('common.close', 'Close')}
                        >
                            <ChevronLeft className="h-4.5 w-4.5" />
                        </button>
                        {t('common.project_files', 'Project Files')}
                    </SheetTitle>
                    <SheetDescription className="text-xs">
                        {activeProject ? (
                            <span className="font-semibold text-gray-700 truncate block max-w-full">
                                {t('common.project_workspace', 'Workspace')}: {activeProject.name}
                            </span>
                        ) : (
                            <span className="text-red-500 font-medium">
                                {t('common.no_project_selected', 'Please select a project first')}
                            </span>
                        )}
                    </SheetDescription>
                </SheetHeader>

                {activeProject ? (
                    <div className="flex flex-col flex-1 overflow-hidden mt-3 space-y-3">
                        {/* File Upload Section */}
                        <div className="flex-shrink-0">
                            <label className={cn(
                                "flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg py-3 px-2 cursor-pointer hover:bg-gray-50 hover:border-primary transition-all",
                                uploading ? "pointer-events-none opacity-60" : ""
                            )}>
                                {uploading ? (
                                    <>
                                        <Loader2 className="h-6 w-6 text-primary animate-spin mb-1" />
                                        <span className="text-xs font-medium text-gray-600">{t('common.uploading', 'Uploading files...')}</span>
                                    </>
                                ) : (
                                    <>
                                        <FileUp className="h-6 w-6 text-gray-400 mb-1 group-hover:text-primary" />
                                        <span className="text-xs font-semibold text-gray-600">{t('common.upload_files', 'Click to upload files')}</span>
                                        <span className="text-[10px] text-gray-400">{t('common.multi_file_support', 'Supports multi-file upload')}</span>
                                    </>
                                )}
                                <input
                                    type="file"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileUpload}
                                    disabled={uploading}
                                />
                            </label>
                        </div>

                        {/* File List Section */}
                        <div className="flex-1 overflow-y-auto min-h-0 pr-1">
                            <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
                                {t('common.files', 'Files')} ({files.length})
                            </div>

                            {loading ? (
                                <div className="flex justify-center items-center py-12">
                                    <Loader2 className="animate-spin h-6 w-6 text-primary" />
                                </div>
                            ) : files.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 text-center">
                                    <Inbox className="h-10 w-10 text-gray-300 mb-2" />
                                    <span className="text-sm text-gray-500 font-medium">{t('common.no_files', 'No files in this project')}</span>
                                    <span className="text-xs text-gray-400 mt-1">{t('common.no_files_desc', 'Upload documents, excel tables, or slides.')}</span>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {files.map((item) => {
                                        const isSelected = selectedFiles.has(item.path);
                                        return (
                                            <div
                                                key={item.path}
                                                onClick={() => toggleFileSelection(item.path)}
                                                className={cn(
                                                    "flex items-center justify-between p-2 rounded-lg border transition-all cursor-pointer hover:border-primary",
                                                    isSelected ? "bg-primary/5 border-primary" : "border-gray-200"
                                                )}
                                            >
                                                <div className="flex items-center gap-2.5 truncate mr-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => { }} // Controlled by outer div click
                                                        className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer flex-shrink-0"
                                                    />
                                                    <FileText className={cn("h-4.5 w-4.5 flex-shrink-0", isSelected ? "text-primary" : "text-gray-400")} />
                                                    <div className="flex flex-col truncate">
                                                        <span className="text-sm font-medium text-gray-700 truncate">{item.name}</span>
                                                        <span className="text-xs text-gray-400">{formatBytes(item.size)}</span>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={(e) => handleDeleteFile(item.path, e)}
                                                    className="p-1.5 text-gray-400 hover:text-red-500 rounded-md hover:bg-gray-100 transition-colors flex-shrink-0"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Footer Selected Action */}
                        {selectedFiles.size > 0 && (
                            <div className="flex-shrink-0 pt-2 border-t space-y-1.5">
                                <div className="text-xs text-gray-500 font-medium">
                                    {t('common.selected_count', 'Selected {{count}} files', { count: selectedFiles.size })}
                                </div>
                                <div className="flex gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="flex-1"
                                        onClick={() => setSelectedFiles(new Set())}
                                    >
                                        {t('common.clear', 'Clear')}
                                    </Button>
                                    <Button
                                        className="flex-1"
                                        size="sm"
                                        onClick={onConfirmSelection}
                                    >
                                        <Check className="mr-2 h-4 w-4" />
                                        {t('common.confirm', 'Confirm')}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center flex-1 text-center py-20">
                        <FolderOpen className="h-12 w-12 text-gray-300 mb-2" />
                        <span className="text-sm text-gray-500 font-semibold">{t('common.no_active_project', 'No Active Project')}</span>
                        <span className="text-xs text-gray-400 mt-1 max-w-[200px]">
                            {t('common.select_project_first_desc', 'Please choose or create a project from the project selector first.')}
                        </span>
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
}
