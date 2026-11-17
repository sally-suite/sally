import React, { useState, useCallback, useMemo, useRef } from 'react';
import { X, Wand2, Store, Upload, Loader2 } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import FileTreeView from 'chat-list/components/file-tree-view';
import { FileEntry } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import { useTranslation } from 'react-i18next';
import APIFunction from '@api/index';
import SkillHub from './skillhub';
import useChatState from 'chat-list/hook/useChatState';

interface ISkillsPanelSidebarProps {
    open: boolean;
    onClose: () => void;
    onPreviewFile?: (path: string) => void;
}

const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 500;
const STORAGE_KEY = 'sally-skills-panel-width';
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

type TabKey = 'skills' | 'skillhub';

export default function SkillsPanelSidebar(props: ISkillsPanelSidebarProps) {
    const { open, onClose, onPreviewFile } = props;
    const { t } = useTranslation(['base','skill']);
    const { currentProject } = useChatState();

    const [activeTab, setActiveTab] = useState<TabKey>('skills');
    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 280;
        }
        return 280;
    });
    const [isDragging, setIsDragging] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadMessage, setUploadMessage] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const skillService = useMemo(() => new SallyFileService('skills'), []);

    // Desk: sally-file/list follows BackendScope (tied to currentProject). Remount tree when project/backend changes.
    const skillsTreeKey = `${currentProject?.backend ?? 'local'}:${currentProject?.id ?? 0}`;

    // 上传压缩包：选择 .zip 文件 → base64 → /sally-file/upload（服务端解压到 ~/.Sally/skills/<名称>/）
    const handleUploadFile = useCallback(async (file: File | undefined) => {
        if (!file) return;
        // 清理文件名中的路径部分，只保留文件名
        const fileName = file.name.split(/[\\/]/).pop() || 'archive.zip';
        if (!fileName.toLowerCase().endsWith('.zip')) {
            setUploadMessage(t('skill:upload.only_zip', 'Only .zip archives are supported'));
            return;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
            setUploadMessage(t('skill:upload.too_large', 'File too large (max 50MB)'));
            return;
        }
        setIsUploading(true);
        setUploadMessage(t('skill:upload.uploading', 'Uploading...'));
        try {
            const buffer = await file.arrayBuffer();
            const bytes = new Uint8Array(buffer);
            // 分块转 base64，避免 String.fromCharCode 参数过多报错
            let binary = '';
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
            }
            const content = btoa(binary);
            await APIFunction.sallyFileUpload({
                filePath: `skills/${fileName}`,
                content,
                extract: true,
            });
            setRefreshKey((k) => k + 1);
            setUploadMessage(t('skill:upload.success', 'Uploaded successfully'));
        } catch (err: unknown) {
            console.error('SkillsPanelSidebar: upload failed', err);
            const message = (err as Error)?.message || 'Upload failed';
            setUploadMessage(message);
        } finally {
            setIsUploading(false);
            window.setTimeout(() => setUploadMessage(''), 4000);
        }
    }, [t]);

    const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // 允许重复选择同一文件
        handleUploadFile(file);
    }, [handleUploadFile]);

    const handleUploadClick = useCallback(() => {
        fileInputRef.current?.click();
    }, []);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
        const startX = e.clientX;
        const startWidth = panelWidth;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const newWidth = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, startWidth + (moveEvent.clientX - startX)));
            setPanelWidth(newWidth);
            localStorage.setItem(STORAGE_KEY, String(newWidth));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }, [panelWidth]);

    const handleSkillFileClick = useCallback((entry: FileEntry) => {
        if (entry.isDirectory) return;
        onPreviewFile?.(entry.path);
    }, [onPreviewFile]);

    return (
        <div
            className={cn(
                'h-full border-r border-gray-200 dark:border-slate-800 bg-white dark:bg-black overflow-visible flex-shrink-0 relative',
                open ? '' : 'w-0',
                !isDragging && 'transition-[width] duration-200'
            )}
            style={{ width: open ? `${panelWidth}px` : '0px' }}
        >
            <div className={cn(
                'h-full flex flex-col overflow-hidden',
                open ? 'opacity-100' : 'opacity-0 pointer-events-none'
            )}>
                {/* Tab bar — matches file-list-viewer/index.desk.tsx pattern */}
                <div className="flex items-center border-b dark:border-slate-800 shrink-0 h-8">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveTab('skills')}
                        className={cn(
                            'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                            activeTab === 'skills'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                        )}
                    >
                        <Wand2 className="h-3.5 w-3.5" />
                        {t('common.skill', 'Skills')}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveTab('skillhub')}
                        className={cn(
                            'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                            activeTab === 'skillhub'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                        )}
                    >
                        <Store className="h-3.5 w-3.5" />
                        {t('skill:skillhub.title', 'SkillHub')}
                    </Button>
                    <div className="ml-auto flex items-center gap-0.5 mr-2">
                        <button
                            onClick={handleUploadClick}
                            disabled={isUploading}
                            className={cn(
                                'p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0 hover:bg-gray-200 dark:hover:bg-slate-700',
                                isUploading && 'opacity-50 cursor-not-allowed'
                            )}
                            title={t('skill:upload.title', 'Upload skill archive (.zip)')}
                        >
                            {isUploading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Upload className="h-4 w-4" />
                            )}
                        </button>
                        <button
                            onClick={onClose}
                            className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                            title={t('common.close', 'Close')}
                        >
                            <X className="h-4 w-4" />
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".zip"
                            className="hidden"
                            onChange={handleFileInputChange}
                        />
                    </div>
                </div>

                {/* Upload status */}
                {uploadMessage && (
                    <div
                        className={cn(
                            'px-3 py-1 text-[11px] shrink-0',
                            isUploading
                                ? 'text-blue-500'
                                : /failed|too large|only/i.test(uploadMessage)
                                    ? 'text-red-500'
                                    : 'text-green-600 dark:text-green-400'
                        )}
                    >
                        {uploadMessage}
                    </div>
                )}

                {/* Tab Content */}
                <div className="flex-1 overflow-hidden">
                    {activeTab === 'skills' ? (
                        <div className="h-full overflow-y-auto">
                            <FileTreeView
                                key={skillsTreeKey}
                                rootPath=""
                                fileService={skillService}
                                onFileClick={handleSkillFileClick}
                                refreshKey={refreshKey}
                            />
                        </div>
                    ) : (
                        <SkillHub />
                    )}
                </div>
            </div>

            {/* Right resize handle */}
            <div
                onMouseDown={handleMouseDown}
                className={cn(
                    'absolute top-0 -right-[5px] w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30',
                    open ? '' : 'hidden'
                )}
            />
        </div>
    );
}