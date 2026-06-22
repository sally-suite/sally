import React, { useState, useCallback, useMemo } from 'react';
import { Save, X, Loader2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import FileTreeView from 'chat-list/components/file-tree-view';
import { FileEntry } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';

type PageStatus = 'ready' | 'saving' | 'saved' | 'error';

interface ISallyFileEditorProps {
    scope: string;
    title: string;
}

export default function SallyFileEditor({ scope, title }: ISallyFileEditorProps) {
    const service = useMemo(() => new SallyFileService(scope), [scope]);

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
            console.error(`SallyFileEditor(${scope}): failed to read file`, entry.path, err);
            setErrorMsg(err?.message || 'Failed to read file');
            setContent('');
            setOriginalContent('');
        } finally {
            setLoadingContent(false);
        }
    }, [service, scope]);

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
            console.error(`SallyFileEditor(${scope}): failed to save`, selectedFile.path, err);
            setErrorMsg(err?.message || 'Failed to save file');
            setStatus('error');
        }
    }, [selectedFile, content, service, status, scope]);

    const handleCancel = useCallback(() => {
        setContent(originalContent);
        setStatus('ready');
        setErrorMsg('');
    }, [originalContent]);

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {/* Main Content: File Tree + Editor */}
            <div className="flex flex-1 overflow-hidden">
                {/* Left: File Tree */}
                <div className="w-64 border-r border-gray-200 dark:border-slate-800 flex flex-col overflow-hidden shrink-0">
                    <div className="px-3 py-2 border-b border-gray-100 dark:border-slate-800 h-9 flex items-center">
                        <span className="text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                            {title}
                        </span>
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
                    {/* File name bar — always visible, fixed height */}
                    <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-900 shrink-0 h-9">
                        <span className="text-xs font-medium text-gray-600 dark:text-slate-300 font-mono truncate">
                            {selectedFile?.name || ''}
                        </span>
                        <div className="flex items-center gap-2">
                            {status === 'saved' && (
                                <span className="text-xs text-green-600 dark:text-green-400">已保存</span>
                            )}
                            {status === 'error' && (
                                <span className="text-xs text-red-600 dark:text-red-400 max-w-[150px] truncate">
                                    {errorMsg}
                                </span>
                            )}
                            {modified && (
                                <>
                                    <button
                                        onClick={handleCancel}
                                        className="flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-gray-300 dark:border-slate-600 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                        取消
                                    </button>
                                    <button
                                        onClick={handleSave}
                                        disabled={status === 'saving'}
                                        className={cn(
                                            "flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-colors",
                                            status === 'saving'
                                                ? "bg-gray-200 dark:bg-slate-700 text-gray-400 cursor-not-allowed"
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

                    {/* Content area */}
                    {loadingContent ? (
                        <div className="flex items-center justify-center flex-1">
                            <Loader2 className="animate-spin h-6 w-6 text-gray-400" />
                        </div>
                    ) : selectedFile ? (
                        <textarea
                            className="flex-1 w-full resize-none border-none outline-none p-4 text-sm font-mono leading-relaxed bg-white dark:bg-black text-gray-800 dark:text-slate-200 placeholder:text-gray-300 dark:placeholder:text-slate-600"
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder="文件内容将在此显示..."
                            spellCheck={false}
                        />
                    ) : (
                        <div className="flex items-center justify-center flex-1">
                            <div className="text-center">
                                <p className="text-sm text-gray-400 dark:text-slate-500">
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