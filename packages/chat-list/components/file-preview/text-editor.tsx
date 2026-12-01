import CodeMirror, { EditorView, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Redo2, Save, Undo2, X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { runCodeMirrorHistory } from './codemirror-history';
import { EditorPaperLayout } from './editor-paper-layout';
import {
    PreviewToolbarBar,
    PreviewToolbarIconButton,
    PreviewToolbarIconSlot,
    PreviewToolbarSeparator,
} from './preview-toolbar-controls';

interface TextEditorProps {
    /** 已经 normalize 过的文件（含文本内容）；与 value 二选一 */
    file?: File;
    /** 受控模式：直接传入文本内容（不再从 file 读取），配合 onChange 使用 */
    value?: string;
    /** 受控模式：内容变化回调 */
    onChange?: (value: string) => void;
    /** 隐藏顶部工具栏（由外层组件统一提供保存等操作时使用） */
    hideToolbar?: boolean;
    /** 保存回调：由调用方决定写到哪个存储；不传则不可保存 */
    onSave?: (content: string) => Promise<void> | void;
    /** 关闭编辑器（工具栏最右侧的 X 按钮） */
    onClose?: () => void;
    /** CodeMirror view 创建回调（受控模式下外层可借此实现撤销/重做等操作） */
    onCreateEditor?: (view: EditorView) => void;
    /** 灰底 + A4 白纸布局；嵌套在外层 EditorPaperLayout 时设为 false */
    paperLayout?: boolean;
}

/**
 * 纯文本编辑器：
 * 复用项目已有的 CodeMirror 6（@uiw/react-codemirror）。
 * - 非受控：传 file，自带顶部保存工具栏；
 * - 受控：传 value + onChange（hideToolbar 可隐藏工具栏），保存逻辑交给外层。
 */
export function TextEditor({
    file,
    value,
    onChange,
    hideToolbar,
    onSave,
    onClose,
    onCreateEditor,
    paperLayout = true,
}: TextEditorProps) {
    const controlled = value !== undefined;
    const [internalContent, setInternalContent] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [dark, setDark] = useState(false);

    const content = controlled ? (value ?? '') : internalContent;
    const canSave = Boolean(onSave);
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
            await onSave?.(content);
            setDirty(false);
            setSaved(true);
            window.setTimeout(() => setSaved(false), 2000);
        } catch (err: any) {
            console.error('[TextEditor] failed to save file:', err);
            setSaveError(err?.message || String(err));
        } finally {
            setSaving(false);
        }
    }, [content, dirty, saving, canSave, onSave]);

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
            <div className="flex items-center justify-center h-full text-sm text-gray-400 bg-white dark:bg-card">
                Loading...
            </div>
        );
    }

    const cmTheme = dark ? 'dark' : 'light';

    const editorPane = (
        <div className="flex-1 min-h-0 overflow-hidden text-[0.8125rem]">
            <CodeMirror
                ref={editorRef}
                value={content}
                height="100%"
                theme={cmTheme}
                extensions={extensions}
                basicSetup={basicSetup}
                onChange={handleChange}
                onCreateEditor={onCreateEditor}
                style={{ height: '100%' }}
            />
        </div>
    );

    return (
        <div
            className={cn(
                'flex flex-col h-full min-h-0',
                paperLayout ? 'bg-white dark:bg-card' : 'bg-transparent',
            )}
        >
            {/* 顶部工具栏（受控模式下由外层组件提供） */}
            {!controlled && !hideToolbar && (
            <PreviewToolbarBar>
                <div className="relative flex shrink-0">
                    <PreviewToolbarIconSlot
                        label={canSave ? (dirty ? 'Save (⌘S)' : 'Saved (⌘S)') : 'Read-only preview'}
                        disabled={!dirty || saving || !canSave}
                        onClick={() => void handleSave()}
                    >
                        {saving ? (
                            <Loader2 size={14} className="animate-spin" />
                        ) : saved ? (
                            <Check size={14} className="text-emerald-500" />
                        ) : (
                            <Save size={14} strokeWidth={1.8} />
                        )}
                    </PreviewToolbarIconSlot>
                    {dirty && !saving && (
                        <span className="pointer-events-none absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden />
                    )}
                </div>
                <PreviewToolbarSeparator />
                <PreviewToolbarIconButton icon={Undo2} label="Undo" onClick={() => runHistory('undo')} />
                <PreviewToolbarIconButton icon={Redo2} label="Redo" onClick={() => runHistory('redo')} />
                <div className="ml-auto flex items-center gap-1 pl-2 shrink-0">
                    {saveError && (
                        <span className="text-[11px] text-red-500 truncate max-w-[180px]" title={saveError}>
                            {saveError}
                        </span>
                    )}
                    {onClose && (
                        <PreviewToolbarIconButton icon={X} label="Close" onClick={onClose} preserveFocus={false} />
                    )}
                </div>
            </PreviewToolbarBar>
            )}

            {paperLayout ? (
                <EditorPaperLayout fillHeight innerClassName="!p-0 overflow-hidden flex flex-col min-h-[320px]">
                    {editorPane}
                </EditorPaperLayout>
            ) : (
                editorPane
            )}
        </div>
    );
}

export default TextEditor;
