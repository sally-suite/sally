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
    file?: File;
    value?: string;
    onChange?: (value: string) => void;
    hideToolbar?: boolean;
    onSave?: (content: string) => Promise<void> | void;
    onClose?: () => void;
    onCreateEditor?: (view: EditorView) => void;
    paperLayout?: boolean;
}

/** Plain-text editor (CodeMirror 6). */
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
    const editorRef = React.useRef<ReactCodeMirrorRef>(null);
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

    useEffect(() => {
        const root = window.document.documentElement;
        const detect = () => setDark(root.classList.contains('dark'));
        detect();
        const observer = new MutationObserver(detect);
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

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
