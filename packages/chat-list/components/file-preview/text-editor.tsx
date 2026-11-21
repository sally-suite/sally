import CodeMirror, { EditorView, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Redo2, Save, Undo2, X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { saveTextFileToProject } from './project-file-save';
import { runCodeMirrorHistory } from './codemirror-history';

interface TextEditorProps {
    /** 已经 normalize 过的文件（含文本内容）；与 value 二选一 */
    file?: File;
    /** 受控模式：直接传入文本内容（不再从 file 读取），配合 onChange 使用 */
    value?: string;
    /** 受控模式：内容变化回调 */
    onChange?: (value: string) => void;
    /** 隐藏顶部工具栏（由外层组件统一提供保存等操作时使用） */
    hideToolbar?: boolean;
    /** 项目内路径（用于保存），聊天附件时为空 */
    filePath?: string;
    projectId?: number;
    /** 关闭编辑器（工具栏最右侧的 X 按钮） */
    onClose?: () => void;
    /** CodeMirror view 创建回调（受控模式下外层可借此实现撤销/重做等操作） */
    onCreateEditor?: (view: EditorView) => void;
}

/**
 * 纯文本编辑器：
 * 复用项目已有的 CodeMirror 6（@uiw/react-codemirror）。
 * - 非受控：传 file，自带顶部保存工具栏；
 * - 受控：传 value + onChange（hideToolbar 可隐藏工具栏），保存逻辑交给外层。
 */
export function TextEditor({ file, value, onChange, hideToolbar, filePath, projectId, onClose, onCreateEditor }: TextEditorProps) {
    const controlled = value !== undefined;
    const [internalContent, setInternalContent] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [dark, setDark] = useState(false);

    const content = controlled ? (value ?? '') : internalContent;
    const canSave = typeof projectId === 'number' && Boolean(filePath);
    // CodeMirror 实例引用，用于撤销/重做
    const editorRef = React.useRef<ReactCodeMirrorRef>(null);
    // extensions / basicSetup 必须保持引用稳定：
    // @uiw/react-codemirror 在这些 props 变化时会整体重配扩展，导致 history() 实例被替换、撤销历史被清空
    const extensions = useMemo(() => [EditorView.lineWrapping], []);
    const basicSetup = useMemo(() => ({
        lineNumbers: true,
        foldGutter: false,
        highlightActiveLine: true,
        autocompletion: false,
    }), []);

    const runHistory = useCallback((side: 'undo' | 'redo') => {
        runCodeMirrorHistory(editorRef.current?.view, side);
    }, []);

    // 主题跟随 html 根节点的 dark class（与预览面板一致）
    useEffect(() => {
        const root = window.document.documentElement;
        const detect = () => setDark(root.classList.contains('dark'));
        detect();
        const observer = new MutationObserver(detect);
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

    // 非受控模式：读取文件文本内容
    useEffect(() => {
        if (controlled || !file) return;
        let cancelled = false;
        setInternalContent(null);
        setDirty(false);
        setSaveError(null);
        setSaved(false);
        file.text()
            .then((text) => {
                if (!cancelled) setInternalContent(text);
            })
            .catch((err) => {
                console.error('[TextEditor] failed to read file:', err);
                if (!cancelled) setInternalContent('');
            });
        return () => { cancelled = true; };
    }, [controlled, file]);

    const handleChange = useCallback((next: string) => {
        if (controlled) {
            onChange?.(next);
        } else {
            setInternalContent(next);
            setDirty(true);
            setSaved(false);
        }
    }, [controlled, onChange]);

    const handleSave = useCallback(async () => {
        if (content === null || !dirty || saving || !canSave) return;
        setSaving(true);
        setSaveError(null);
        try {
            await saveTextFileToProject({ projectId, filePath, content });
            setDirty(false);
            setSaved(true);
            window.setTimeout(() => setSaved(false), 2000);
        } catch (err: any) {
            console.error('[TextEditor] failed to save file:', err);
            setSaveError(err?.message || String(err));
        } finally {
            setSaving(false);
        }
    }, [content, dirty, saving, canSave, projectId, filePath]);

    // Cmd/Ctrl + S 保存
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                void handleSave();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [handleSave]);

    if (content === null) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-gray-400 bg-white dark:bg-slate-900">
                Loading...
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full min-h-0 bg-white dark:bg-slate-900">
            {/* 顶部工具栏（受控模式下由外层组件提供） */}
            {!controlled && !hideToolbar && (
            <div className="flex items-center gap-0.5 h-8 min-h-8 px-2 border-b border-gray-200 dark:border-slate-800">
                {/* 保存（最左侧，仅图标）：黄点表示有未保存修改，与 Markdown 编辑器一致 */}
                <button
                    type="button"
                    title={canSave ? (dirty ? 'Save (⌘S)' : 'Saved (⌘S)') : 'Not a project file'}
                    aria-label="Save"
                    disabled={!dirty || saving || !canSave}
                    onClick={() => void handleSave()}
                    className={cn(
                        'relative inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                        'dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                        'disabled:opacity-40 disabled:pointer-events-none',
                    )}
                >
                    {saving ? (
                        <Loader2 size={14} className="animate-spin" />
                    ) : saved ? (
                        <Check size={14} className="text-emerald-500" />
                    ) : (
                        <Save size={14} strokeWidth={2} />
                    )}
                    {dirty && !saving && (
                        <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                    )}
                </button>
                <span className="w-px h-4 mx-1 shrink-0 bg-gray-200 dark:bg-slate-700" />
                {/* 撤销 / 重做 */}
                <button
                    type="button"
                    title="Undo"
                    aria-label="Undo"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => runHistory('undo')}
                    className={cn(
                        'inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                        'dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                    )}
                >
                    <Undo2 size={14} strokeWidth={2} />
                </button>
                <button
                    type="button"
                    title="Redo"
                    aria-label="Redo"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => runHistory('redo')}
                    className={cn(
                        'inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                        'dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                    )}
                >
                    <Redo2 size={14} strokeWidth={2} />
                </button>
                <div className="ml-auto flex items-center gap-2 pl-2 shrink-0">
                    {saveError && (
                        <span className="text-[11px] text-red-500 truncate max-w-[180px]" title={saveError}>
                            {saveError}
                        </span>
                    )}
                    {onClose && (
                        <button
                            type="button"
                            title="Close"
                            aria-label="Close"
                            onClick={onClose}
                            className={cn(
                                'inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                                'dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                            )}
                        >
                            <X size={14} strokeWidth={2} />
                        </button>
                    )}
                </div>
            </div>
            )}

            {/* 编辑区 */}
            <div className="flex-1 min-h-0 overflow-hidden text-[13px]">
                <CodeMirror
                    ref={editorRef}
                    value={content}
                    height="100%"
                    theme={dark ? 'dark' : 'light'}
                    extensions={extensions}
                    basicSetup={basicSetup}
                    onChange={handleChange}
                    onCreateEditor={onCreateEditor}
                    style={{ height: '100%' }}
                />
            </div>
        </div>
    );
}

export default TextEditor;
