import React, { useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, X, Loader2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import FileTreeView from 'chat-list/components/file-tree-view';
import { FileEntry, IFileService } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';

type PageStatus = 'ready' | 'saving' | 'saved' | 'error';
type SallyTab = 'skills' | 'memories';

const TABS: { id: SallyTab; label: string }[] = [
    { id: 'skills', label: 'Skills' },
    { id: 'memories', label: 'Memories' },
];

const SALLY_ROOT = '/';

export default function SkillEditorPage() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<SallyTab>('skills');

    const service = useMemo(() => new SallyFileService(activeTab), [activeTab]);

    const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);
    const [content, setContent] = useState('');
    const [originalContent, setOriginalContent] = useState('');
    const [loadingContent, setLoadingContent] = useState(false);
    const [status, setStatus] = useState<PageStatus>('ready');
    const [errorMsg, setErrorMsg] = useState('');

    const modified = content !== originalContent;

    const handleFileClick = useCallback(async (entry: FileEntry) => {
        if (entry.isDirectory) return;
        if (!service) return;

        setLoadingContent(true);
        setErrorMsg('');
        try {
            const text = await service.readText(entry.path, { encoding: 'utf-8' });
            setSelectedFile(entry);
            setContent(text);
            setOriginalContent(text);
            setStatus('ready');
        } catch (err: any) {
            console.error('SkillEditor: failed to read file', entry.path, err);
            setErrorMsg(err?.message || 'Failed to read file');
            setContent('');
            setOriginalContent('');
        } finally {
            setLoadingContent(false);
        }
    }, [service]);

    const handleSave = useCallback(async () => {
        if (!selectedFile || !service) return;
        setStatus('saving');
        setErrorMsg('');
        try {
            await service.writeText(selectedFile.path, content, { encoding: 'utf-8' });
            setOriginalContent(content);
            setStatus('saved');
            setTimeout(() => {
                if (status === 'saved') setStatus('ready');
            }, 2000);
        } catch (err: any) {
            console.error('SkillEditor: failed to save', selectedFile.path, err);
            setErrorMsg(err?.message || 'Failed to save file');
            setStatus('error');
        }
    }, [selectedFile, content, service, status]);

    const handleCancel = useCallback(() => {
        setContent(originalContent);
        setStatus('ready');
        setErrorMsg('');
    }, [originalContent]);

    const handleBack = () => {
        navigate('/admin');
    };

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {/* Top Bar */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-border shrink-0">
                <div className="flex items-center gap-3">
                    <button
                        onClick={handleBack}
                        className="p-1 rounded-md hover:bg-accent hover:text-accent-foreground transition-colors"
                        title="Back"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <h2 className="text-lg font-semibold dark:text-foreground">技能管理</h2>
                    {selectedFile && (
                        <span className="text-sm text-gray-500 dark:text-muted-foreground font-mono">
                            {selectedFile.path}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {status === 'saved' && (
                        <span className="text-xs text-green-600 dark:text-green-400">已保存</span>
                    )}
                    {status === 'error' && (
                        <span className="text-xs text-red-600 dark:text-red-400 max-w-[200px] truncate">
                            {errorMsg}
                        </span>
                    )}
                    {modified && (
                        <>
                            <button
                                onClick={handleCancel}
                                className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-md border border-gray-200 dark:border-border text-gray-600 dark:text-foreground hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                            >
                                <X className="h-3.5 w-3.5" />
                                取消
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={status === 'saving'}
                                className={cn(
                                    "flex items-center gap-1 px-3 py-1.5 text-xs rounded-md transition-colors",
                                    status === 'saving'
                                        ? "bg-gray-200 dark:bg-muted text-gray-400 cursor-not-allowed"
                                        : "bg-primary text-white hover:bg-primary/90"
                                )}
                            >
                                {status === 'saving' ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Save className="h-3.5 w-3.5" />
                                )}
                                保存
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Main Content: File Tree + Editor */}
            <div className="flex flex-1 overflow-hidden">
                {/* Left: File Tree */}
                <div className="w-64 border-r border-gray-200 dark:border-border flex flex-col overflow-hidden shrink-0">
                    {/* Tab switcher */}
                    <div className="flex border-b border-gray-200 dark:border-border">
                        {TABS.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    setSelectedFile(null);
                                    setContent('');
                                    setOriginalContent('');
                                }}
                                className={cn(
                                    "flex-1 px-3 py-2 text-xs font-medium transition-colors",
                                    activeTab === tab.id
                                        ? "text-primary border-b-2 border-primary bg-primary/5"
                                        : "text-gray-500 dark:text-muted-foreground hover:text-gray-700 dark:hover:text-foreground hover:bg-gray-50 dark:hover:bg-accent"
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <div className="flex-1 overflow-y-auto">
                        <FileTreeView
                            rootPath="/"
                            fileService={service}
                            onFileClick={handleFileClick}
                        />
                    </div>
                </div>

                {/* Right: Editor */}
                <div className="flex-1 flex flex-col overflow-hidden">
                    {loadingContent ? (
                        <div className="flex items-center justify-center flex-1">
                            <Loader2 className="animate-spin h-6 w-6 text-gray-400" />
                        </div>
                    ) : selectedFile ? (
                        <div className="flex flex-col flex-1 overflow-hidden">
                            {/* File name bar */}
                            <div className="px-4 py-1.5 border-b border-gray-100 dark:border-border bg-gray-50 dark:bg-card shrink-0">
                                <span className="text-xs font-medium text-gray-600 dark:text-foreground font-mono">
                                    {selectedFile.name}
                                </span>
                            </div>
                            {/* Textarea */}
                            <textarea
                                className="flex-1 w-full resize-none border-none outline-none p-4 text-sm font-mono leading-relaxed bg-white dark:bg-card text-gray-800 dark:text-foreground placeholder:text-gray-300 dark:placeholder:text-muted-foreground"
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="文件内容将在此显示..."
                                spellCheck={false}
                            />
                        </div>
                    ) : (
                        <div className="flex items-center justify-center flex-1">
                            <div className="text-center">
                                <p className="text-sm text-gray-400 dark:text-muted-foreground">
                                    请从左侧文件树中选择一个文件进行编辑
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}