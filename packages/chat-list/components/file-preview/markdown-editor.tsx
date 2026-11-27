import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import type { EditorView } from '@uiw/react-codemirror';
import { EditorView as CodeMirrorEditorView } from '@codemirror/view';
import { runCodeMirrorHistory } from './codemirror-history';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { MarkdownImage } from './markdown-image-extension';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from 'tiptap-markdown';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Bold,
    Braces,
    Check,
    Code,
    FileCode,
    Heading1,
    ImagePlus,
    Italic,
    ChevronDown,
    Link2,
    List,
    ListOrdered,
    ListTodo,
    Loader2,
    Minus,
    PenLine,
    Plus,
    Quote,
    Redo2,
    Save,
    Strikethrough,
    Table as TableIcon,
    Underline as UnderlineIcon,
    Undo2,
    X,
} from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { BlockHandle } from './block-handle';
import { TableGridPicker } from './table-grid-picker';
import { TableToolbarFloating } from './table-toolbar';
import { TableHandles } from './table-handles';
import { TextEditor } from './text-editor';
import { EditorPaperLayout } from './editor-paper-layout';
import {
    normalizeMarkdownForEditor,
    rewriteRelativeImageSrcs,
    restoreImageSrcs,
    resolveImageSrc,
    toRelativeMarkdownSrc,
} from './markdown-images';
import ProjectFilePickerDialog from '../file-list-viewer/project-file-picker-dialog';
import { MathInline, MathDisplay, encodeMathToPlaceholders } from './math-extension';
import { MermaidDiagram } from './mermaid-extension';
import { SvgDiagram } from './svg-extension';
import { EchartDiagram } from './echart-extension';
import { encodeRichFencesToPlaceholders } from './rich-fence-encode';
import { MarkdownEditorOutline } from './markdown-editor-outline';
import {
    collectOutlineFromEditor,
    collectOutlineFromMarkdown,
    outlineItemAtCursor,
    scrollEditorToOutlineItem,
    type MarkdownOutlineItem,
} from './markdown-outline';

interface MarkdownEditorProps {
    /** 已经 normalize 过的文件（含文本内容） */
    file: File;
    /** 文件路径（用于相对图片解析），聊天附件时为空 */
    filePath?: string;
    /** 保存回调：由调用方决定写到哪个存储；不传则不可保存 */
    onSave?: (content: string) => Promise<void> | void;
    /** 关闭编辑器（工具栏最右侧的 X 按钮） */
    onClose?: () => void;
}

interface ToolbarButtonProps {
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    label: string;
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
}

function ToolbarButton({ icon: Icon, label, active, disabled, onClick }: ToolbarButtonProps) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClick}
            className={cn(
                'inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                'dark:text-muted-foreground dark:hover:bg-accent/70 dark:hover:text-foreground',
                'disabled:opacity-40 disabled:pointer-events-none',
                active && 'bg-gray-200 text-gray-900 dark:bg-muted dark:text-white',
            )}
        >
            <Icon size={14} strokeWidth={2} />
        </button>
    );
}

function ToolbarSeparator() {
    return <span className="w-px h-4 mx-1 shrink-0 bg-gray-200 dark:bg-muted" />;
}

const ToolbarMenuButton = React.forwardRef<HTMLButtonElement, React.ComponentPropsWithoutRef<'button'> & {
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    label: string;
    active?: boolean;
}>(function ToolbarMenuButton({ icon: Icon, label, active, children, ...rest }, ref) {
    return (
        <button
            type="button"
            ref={ref}
            {...rest}
            title={label}
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()}
            className={cn(
                'inline-flex items-center justify-center gap-0.5 w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                'dark:text-muted-foreground dark:hover:bg-accent/70 dark:hover:text-foreground',
                'disabled:opacity-40 disabled:pointer-events-none',
                active && 'bg-gray-200 text-gray-900 dark:bg-muted dark:text-white',
            )}
        >
            <Icon size={14} strokeWidth={2} />
            {children}
        </button>
    );
});

const dropdownItemClass = 'text-[13px] gap-2 py-1';

export function MarkdownEditor({ file, filePath, onSave, onClose }: MarkdownEditorProps) {
    const [initialContent, setInitialContent] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [mode, setMode] = useState<'edit' | 'code'>('edit');
    // 代码视图中的 Markdown 源码
    const [codeText, setCodeText] = useState('');
    const [codeApplying, setCodeApplying] = useState(false);
    const [outlineOpen, setOutlineOpen] = useState(false);
    const [outlineRev, setOutlineRev] = useState(0);
    const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null);
    // 代码视图的 CodeMirror view，用于撤销/重做
    const codeViewRef = React.useRef<EditorView | null>(null);

    const runCodeHistory = useCallback((side: 'undo' | 'redo') => {
        runCodeMirrorHistory(codeViewRef.current, side);
    }, []);

    const canSave = Boolean(onSave);
    // display src（base64）→ 文件内原始相对路径 的映射，保存/预览前还原
    const urlMapRef = React.useRef<Map<string, string>>(new Map());
    // 最近一次加载/写入的原始文本：保存后 file watcher 会回推同内容的新 File 对象，
    // 内容一致时跳过重置，避免编辑器 / 代码视图被清空
    const lastLoadedTextRef = React.useRef<string | null>(null);
    // 最近一次自己保存的时间戳：时间窗内的 watcher 回推一律视为自身保存的回声
    const lastSavedAtRef = React.useRef(0);
    // 自动保存：停止输入 3 秒后自动保存（仅项目文件）
    const autoSaveTimerRef = React.useRef<number | null>(null);
    const handleSaveRef = React.useRef<() => void>(() => undefined);

    const clearAutoSaveTimer = () => {
        if (autoSaveTimerRef.current !== null) {
            window.clearTimeout(autoSaveTimerRef.current);
            autoSaveTimerRef.current = null;
        }
    };

    // 读取文件文本内容，并把相对路径图片解析成可显示的 base64。
    // 注意：先读内容再判断是否重置——保存后 file watcher 会回推新 File 对象，
    // 若是自己保存的回声（内容一致或刚保存过）则完全跳过，避免闪 Loading / 清空视图。
    useEffect(() => {
        let cancelled = false;
        const resetState = () => {
            setInitialContent(null);
            setDirty(false);
            setSaveError(null);
            setSaved(false);
            clearAutoSaveTimer();
            setCodeText('');
            urlMapRef.current = new Map();
        };
        file.text()
            .then(async (text) => {
                if (cancelled) return;
                // 自己保存触发的 file watcher 回推：跳过重置，保留当前编辑状态
                const isOwnSaveEcho = Date.now() - lastSavedAtRef.current < 12_000;
                if (isOwnSaveEcho
                    || (lastLoadedTextRef.current !== null && text === lastLoadedTextRef.current)) return;
                lastLoadedTextRef.current = text;
                resetState();
                try {
                    const { text: resolved, urlMap } = await rewriteRelativeImageSrcs(text, filePath || '');
                    if (cancelled) return;
                    urlMapRef.current = urlMap;
                    try {
                        setInitialContent(encodeMathToPlaceholders(encodeRichFencesToPlaceholders(resolved)));
                    } catch (encodeErr) {
                        console.error('[MarkdownEditor] rich fence encode failed, loading raw markdown:', encodeErr);
                        setInitialContent(encodeMathToPlaceholders(resolved));
                    }
                } catch (err) {
                    console.error('[MarkdownEditor] failed to resolve images:', err);
                    if (!cancelled) {
                        try {
                            setInitialContent(encodeMathToPlaceholders(encodeRichFencesToPlaceholders(text)));
                        } catch {
                            setInitialContent(encodeMathToPlaceholders(text));
                        }
                    }
                }
            })
            .catch((err) => {
                console.error('[MarkdownEditor] failed to read file:', err);
                if (!cancelled) {
                    resetState();
                    setInitialContent('');
                }
            });
        return () => { cancelled = true; };
    }, [file, filePath]);

    const extensions = useMemo(() => [
        StarterKit.configure({
            heading: { levels: [1, 2, 3] },
        }),
        Underline,
        Link.configure({ openOnClick: false }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Table.configure({ resizable: true }),
        TableRow,
        TableHeader,
        TableCell,
        MarkdownImage.configure({ inline: false, allowBase64: true }),
        MathInline,
        MathDisplay,
        MermaidDiagram,
        SvgDiagram,
        EchartDiagram,
        Placeholder.configure({ placeholder: '开始编辑 Markdown…' }),
        Markdown.configure({
            // html: true 让加载期生成的公式/结构占位 HTML 能进入编辑器
            html: true,
            breaks: false,
            linkify: false,
            bulletListMarker: '-',
        }),
    ], []);

    const editor = useEditor({
        extensions,
        content: initialContent ?? '',
        editable: true,
        autofocus: false,
        onUpdate: ({ editor: ed }) => {
            setDirty(true);
            setSaved(false);
            setOutlineRev((n) => n + 1);
            const items = collectOutlineFromEditor(ed);
            setActiveOutlineId(outlineItemAtCursor(items, ed.state.selection.from));
            // 停止输入 3 秒后自动保存
            if (autoSaveTimerRef.current !== null) window.clearTimeout(autoSaveTimerRef.current);
            autoSaveTimerRef.current = window.setTimeout(() => handleSaveRef.current(), 3000);
        },
        onSelectionUpdate: ({ editor: ed }) => {
            const items = collectOutlineFromEditor(ed);
            setActiveOutlineId(outlineItemAtCursor(items, ed.state.selection.from));
        },
    }, [initialContent]);

    const handleSave = useCallback(async () => {
        if (!editor || !dirty || saving || !canSave) return;
        clearAutoSaveTimer();
        // 代码视图直接保存源码；富文本视图序列化后再把 base64 图片 src 还原为原始相对路径
        const markdown = mode === 'code'
            ? codeText
            : normalizeMarkdownForEditor(
                restoreImageSrcs((editor.storage as any).markdown?.getMarkdown?.() ?? '', urlMapRef.current),
            );
        setSaving(true);
        setSaveError(null);
        try {
            await onSave?.(markdown);
            // 记录写入内容与时间：file watcher 的回推在时间窗内一律跳过重置
            lastLoadedTextRef.current = markdown;
            lastSavedAtRef.current = Date.now();
            setDirty(false);
            setSaved(true);
            window.setTimeout(() => setSaved(false), 2000);
        } catch (err: any) {
            console.error('[MarkdownEditor] failed to save file:', err);
            setSaveError(err?.message || String(err));
        } finally {
            setSaving(false);
        }
    }, [editor, dirty, saving, canSave, onSave, mode, codeText]);
    handleSaveRef.current = handleSave;

    // 卸载时清理自动保存定时器
    useEffect(() => () => clearAutoSaveTimer(), []);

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

    const run = useCallback((fn: (editor: Editor) => void) => {
        if (!editor || mode !== 'edit') return;
        fn(editor);
    }, [editor, mode]);

    // 插入链接：Electron/WebView 不支持 window.prompt，改用弹窗
    const [linkDialogOpen, setLinkDialogOpen] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');
    const [linkText, setLinkText] = useState('');
    // 打开弹窗时选区是否为空：为空则按"文本 + 链接"插入新链接，否则修改选中文本的链接
    const linkSelectionEmptyRef = React.useRef(false);
    const linkUrlInputRef = React.useRef<HTMLInputElement>(null);

    const toggleLink = useCallback((insertPos?: number) => {
        if (!editor || mode !== 'edit') return;
        if (typeof insertPos === 'number') {
            // 从块把手菜单触发：把光标定位到当前块之后，按"文本 + 链接"插入
            editor.chain().setTextSelection(insertPos).run();
            linkSelectionEmptyRef.current = true;
        } else {
            linkSelectionEmptyRef.current = editor.state.selection.empty;
        }
        if (linkSelectionEmptyRef.current === false && editor.isActive('link')) {
            editor.chain().focus().unsetLink().run();
            return;
        }
        setLinkUrl('');
        setLinkText('');
        setLinkDialogOpen(true);
        window.setTimeout(() => linkUrlInputRef.current?.focus(), 50);
    }, [editor, mode]);

    const applyLink = useCallback(() => {
        const url = linkUrl.trim();
        if (!editor || !url) return;
        // 缺少协议时补 https://（已带协议/锚点/相对路径的保持原样）
        const href = /^([a-z][a-z0-9+.-]*:|\/\/|#|\.\/|\.\.\/)/i.test(url) ? url : `https://${url}`;
        if (linkSelectionEmptyRef.current) {
            const text = linkText.trim() || href;
            editor.chain().focus()
                .insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
                .run();
        } else {
            editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
        }
        setLinkDialogOpen(false);
    }, [editor, linkUrl, linkText]);

    // 插入图片：弹出项目图片选择窗，选中后以相对路径写入 Markdown
    const [imagePickerOpen, setImagePickerOpen] = useState(false);
    // 表格尺寸选择网格（受控 DropdownMenu，选中后手动关闭）
    const [tablePickerOpen, setTablePickerOpen] = useState(false);
    // 从块把手菜单触发时，记录插入位置（当前块之后）；工具栏触发时为 null（光标处）
    const pendingInsertPosRef = React.useRef<number | null>(null);

    const openImagePicker = useCallback((insertPos?: number) => {
        if (!editor || mode !== 'edit') return;
        pendingInsertPosRef.current = typeof insertPos === 'number' ? insertPos : null;
        setImagePickerOpen(true);
    }, [editor, mode]);

    const handlePickImages = useCallback(async (paths: string[]) => {
        if (!editor || paths.length === 0) return;
        setImagePickerOpen(false);
        const insertPos = pendingInsertPosRef.current;
        pendingInsertPosRef.current = null;
        if (typeof insertPos === 'number') {
            editor.chain().setTextSelection(insertPos).run();
        }
        editor.commands.focus();
        for (const path of paths) {
            const src = toRelativeMarkdownSrc(path, filePath || '');
            try {
                const { display, original } = await resolveImageSrc(src, filePath || '');
                if (display !== original) urlMapRef.current.set(display, original);
                editor.chain().focus().setImage({ src: display }).run();
            } catch (err) {
                console.error('[MarkdownEditor] failed to resolve picked image:', path, err);
                editor.chain().focus().setImage({ src }).run();
            }
        }
    }, [editor, filePath]);

    // 进入代码视图：把编辑器序列化为 Markdown 源码（图片还原为原始相对路径）
    const enterCode = useCallback(() => {
        if (!editor || mode === 'code') return;
        const markdown = normalizeMarkdownForEditor(
            restoreImageSrcs((editor.storage as any).markdown?.getMarkdown?.() ?? '', urlMapRef.current),
        );
        setCodeText(markdown);
        setMode('code');
    }, [editor, mode]);

    // 退出代码视图：把源码写回编辑器（相对路径图片重新解析成 base64）
    const exitCode = useCallback(async () => {
        if (!editor || mode !== 'code' || codeApplying) return;
        setCodeApplying(true);
        try {
            const { text, urlMap } = await rewriteRelativeImageSrcs(codeText, filePath || '');
            urlMapRef.current = urlMap;
            editor.commands.setContent(
                encodeMathToPlaceholders(encodeRichFencesToPlaceholders(text)),
            );
        } catch (err) {
            console.error('[MarkdownEditor] failed to apply code content:', err);
            editor.commands.setContent(
                encodeMathToPlaceholders(encodeRichFencesToPlaceholders(codeText)),
            );
        } finally {
            setCodeApplying(false);
        }
        setMode('edit');
    }, [editor, mode, codeApplying, codeText, filePath]);

    // 代码视图中编辑源码
    const handleCodeChange = useCallback((value: string) => {
        setCodeText(value);
        setDirty(true);
        setSaved(false);
        setOutlineRev((n) => n + 1);
        // 停止输入 3 秒后自动保存
        if (autoSaveTimerRef.current !== null) window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = window.setTimeout(() => handleSaveRef.current(), 3000);
    }, []);

    const outlineItems = useMemo((): MarkdownOutlineItem[] => {
        if (mode === 'code') return collectOutlineFromMarkdown(codeText);
        if (!editor) return [];
        return collectOutlineFromEditor(editor);
    }, [mode, codeText, editor, outlineRev]);

    const handleOutlineSelect = useCallback((item: MarkdownOutlineItem) => {
        if (mode === 'code') {
            const view = codeViewRef.current;
            if (!view || item.line === undefined) return;
            const line = view.state.doc.line(item.line + 1);
            view.dispatch({
                selection: { anchor: line.from },
                effects: CodeMirrorEditorView.scrollIntoView(line.from, { y: 'start', yMargin: 12 }),
            });
            view.focus();
            return;
        }
        if (editor) scrollEditorToOutlineItem(editor, item);
    }, [editor, mode]);

    if (initialContent === null || !editor) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-gray-400 bg-white dark:bg-card">
                Loading...
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full min-h-0 bg-white dark:bg-card sally-md-editor">
            {/* 编辑器内容样式 */}
            {/* eslint-disable-next-line react/no-unknown-property */}
            <style jsx global>{`
                .sally-md-editor .ProseMirror {
                    outline: none;
                    min-height: 100%;
                    padding: 16px 20px 48px;
                    font-size: 14px;
                    line-height: 1.7;
                    color: #1f2937;
                    caret-color: #3b82f6;
                }
                .dark .sally-md-editor .ProseMirror {
                    color: #cbd5e1;
                }
                .sally-md-editor .ProseMirror h1,
                .sally-md-editor .ProseMirror h2,
                .sally-md-editor .ProseMirror h3 {
                    font-weight: 600;
                    line-height: 1.3;
                    margin: 1.2em 0 0.5em;
                }
                .sally-md-editor .ProseMirror h1 { font-size: 1.6em; }
                .sally-md-editor .ProseMirror h2 { font-size: 1.35em; }
                .sally-md-editor .ProseMirror h3 { font-size: 1.15em; }
                .sally-md-editor .ProseMirror h1:first-child,
                .sally-md-editor .ProseMirror h2:first-child,
                .sally-md-editor .ProseMirror h3:first-child {
                    margin-top: 0.2em;
                }
                .sally-md-editor .ProseMirror p { margin: 0.5em 0; }
                .sally-md-editor .ProseMirror ul,
                .sally-md-editor .ProseMirror ol {
                    padding-left: 1.4em;
                    margin: 0.5em 0;
                }
                .sally-md-editor .ProseMirror ul { list-style: disc; }
                .sally-md-editor .ProseMirror ol { list-style: decimal; }
                .sally-md-editor .ProseMirror li { margin: 0.2em 0; }
                .sally-md-editor .ProseMirror li p { margin: 0; }
                .sally-md-editor .ProseMirror ul[data-type="taskList"] {
                    list-style: none;
                    padding-left: 2px;
                }
                .sally-md-editor .ProseMirror ul[data-type="taskList"] li {
                    display: flex;
                    gap: 8px;
                    align-items: flex-start;
                }
                .sally-md-editor .ProseMirror ul[data-type="taskList"] li > label {
                    flex: 0 0 auto;
                    margin-top: 4px;
                }
                .sally-md-editor .ProseMirror ul[data-type="taskList"] li > div {
                    flex: 1 1 auto;
                }
                .sally-md-editor .ProseMirror blockquote {
                    border-left: 3px solid #cbd5e1;
                    padding: 2px 0 2px 12px;
                    margin: 0.6em 0;
                    color: #6b7280;
                }
                .dark .sally-md-editor .ProseMirror blockquote {
                    border-left-color: #475569;
                    color: #94a3b8;
                }
                .sally-md-editor .ProseMirror code {
                    background: #f3f4f6;
                    border-radius: 4px;
                    padding: 1px 5px;
                    font-size: 0.9em;
                    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                }
                .dark .sally-md-editor .ProseMirror code {
                    background: #1e293b;
                }
                .sally-md-editor .ProseMirror pre {
                    background: #f3f4f6;
                    border-radius: 6px;
                    padding: 10px 12px;
                    margin: 0.6em 0;
                    overflow-x: auto;
                    font-size: 13px;
                    line-height: 1.5;
                }
                .dark .sally-md-editor .ProseMirror pre {
                    background: #0f172a;
                }
                .sally-md-editor .ProseMirror pre code {
                    background: none;
                    padding: 0;
                }
                .sally-md-editor .ProseMirror hr {
                    border: none;
                    border-top: 1px solid #d1d5db;
                    margin: 1em 0;
                }
                .dark .sally-md-editor .ProseMirror hr {
                    border-top-color: #475569;
                }
                .sally-md-editor .ProseMirror a {
                    color: #2563eb;
                    text-decoration: underline;
                }
                .dark .sally-md-editor .ProseMirror a {
                    color: #60a5fa;
                }
                .sally-md-editor .ProseMirror img {
                    max-width: 100%;
                    border-radius: 4px;
                }
                .sally-md-editor .ProseMirror img.ProseMirror-selectednode {
                    outline: 2px solid #3b82f6;
                }
                .sally-md-editor .ProseMirror table {
                    border-collapse: collapse;
                    table-layout: fixed;
                    width: 100%;
                    margin: 0.6em 0;
                    overflow: hidden;
                }
                .sally-md-editor .ProseMirror th,
                .sally-md-editor .ProseMirror td {
                    border: 1px solid #d1d5db;
                    padding: 5px 8px;
                    position: relative;
                    vertical-align: top;
                    min-width: 2em;
                }
                .dark .sally-md-editor .ProseMirror th,
                .dark .sally-md-editor .ProseMirror td {
                    border-color: #475569;
                }
                .sally-md-editor .ProseMirror th {
                    background: #f9fafb;
                    font-weight: 600;
                }
                .dark .sally-md-editor .ProseMirror th {
                    background: #1e293b;
                }
                .sally-md-editor .sally-md-paper .ProseMirror {
                    min-height: 60vh;
                    padding: 0;
                }
                .sally-md-editor .ProseMirror .selectedCell::after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: rgba(59, 130, 246, 0.15);
                    pointer-events: none;
                }
                .sally-md-editor .ProseMirror .column-resize-handle {
                    position: absolute;
                    right: -2px;
                    top: 0;
                    bottom: 0;
                    width: 4px;
                    background: #3b82f6;
                    pointer-events: none;
                }
                .sally-md-editor .ProseMirror.resize-cursor {
                    cursor: col-resize;
                }
                .sally-md-editor .ProseMirror p.is-editor-empty:first-child::before {
                    content: attr(data-placeholder);
                    color: #9ca3af;
                    float: left;
                    height: 0;
                    pointer-events: none;
                }
                .dark .sally-md-editor .ProseMirror p.is-editor-empty:first-child::before {
                    color: #64748b;
                }
                .sally-md-editor .ProseMirror-gapcursor:after {
                    border-top-color: #94a3b8;
                }
                .sally-md-editor .sally-math {
                    cursor: pointer;
                    transition: background-color .15s;
                    border-radius: 3px;
                }
                .sally-md-editor .sally-math:hover {
                    background: rgba(59, 130, 246, 0.08);
                }
                .sally-md-editor .sally-math-selected,
                .sally-md-editor .sally-math-selected:hover {
                    background: rgba(59, 130, 246, 0.15);
                    outline: 1px solid rgba(59, 130, 246, 0.4);
                }
                .sally-md-editor .sally-math-inline {
                    display: inline-block;
                    padding: 0 2px;
                }
                .sally-md-editor .sally-math-display {
                    text-align: center;
                    padding: 8px 0;
                    margin: 4px 0;
                    overflow-x: auto;
                }
                .sally-md-editor .sally-math-display .katex-display {
                    margin: 0;
                }
                .sally-md-editor .sally-math-fallback {
                    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: 13px;
                    color: #ef4444;
                    white-space: pre-wrap;
                }
                .sally-md-editor .sally-mermaid {
                    cursor: pointer;
                    margin: 8px 0;
                    padding: 8px;
                    border-radius: 6px;
                    border: 1px solid transparent;
                    transition: background-color .15s, border-color .15s;
                }
                .sally-md-editor .sally-mermaid:hover {
                    background: rgba(59, 130, 246, 0.06);
                    border-color: rgba(59, 130, 246, 0.2);
                }
                .sally-md-editor .sally-mermaid-selected,
                .sally-md-editor .sally-mermaid-selected:hover {
                    background: rgba(59, 130, 246, 0.1);
                    border-color: rgba(59, 130, 246, 0.35);
                }
                .sally-md-editor .sally-mermaid-svg {
                    overflow-x: auto;
                }
                .sally-md-editor .sally-mermaid-placeholder {
                    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: 12px;
                    color: #6b7280;
                    padding: 12px;
                    text-align: center;
                    border: 1px dashed #d1d5db;
                    border-radius: 4px;
                }
                .dark .sally-md-editor .sally-mermaid-placeholder {
                    color: #94a3b8;
                    border-color: #475569;
                }
                .sally-md-editor .sally-rich-fence {
                    cursor: pointer;
                    margin: 8px 0;
                    padding: 8px;
                    border-radius: 6px;
                    border: 1px solid transparent;
                    transition: background-color .15s, border-color .15s;
                }
                .sally-md-editor .sally-rich-fence:hover {
                    background: rgba(59, 130, 246, 0.06);
                    border-color: rgba(59, 130, 246, 0.2);
                }
                .sally-md-editor .sally-rich-fence-selected,
                .sally-md-editor .sally-rich-fence-selected:hover {
                    background: rgba(59, 130, 246, 0.1);
                    border-color: rgba(59, 130, 246, 0.35);
                }
                .sally-md-editor .sally-rich-fence-placeholder {
                    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: 12px;
                    color: #6b7280;
                    padding: 12px;
                    text-align: center;
                    border: 1px dashed #d1d5db;
                    border-radius: 4px;
                }
                .dark .sally-md-editor .sally-rich-fence-placeholder {
                    color: #94a3b8;
                    border-color: #475569;
                }
                .sally-md-editor .sally-svg-canvas svg {
                    max-width: 100%;
                    height: auto;
                    display: block;
                    margin: 0 auto;
                }
            `}</style>

            {/* 顶部工具栏 */}
            <div className="flex items-center gap-0.5 h-8 min-h-8 px-2 border-b border-gray-200 dark:border-border overflow-x-auto bg-white dark:bg-card shrink-0">
                <button
                    type="button"
                    title={canSave ? (dirty ? 'Save (⌘S) · auto-save in 3s' : 'Saved (⌘S)') : 'Read-only preview'}
                    aria-label="Save"
                    disabled={!dirty || saving || !canSave}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => void handleSave()}
                    className={cn(
                        'relative inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                        'dark:text-muted-foreground dark:hover:bg-accent/70 dark:hover:text-foreground',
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
                {mode === 'code' && (<>
                    <ToolbarSeparator />
                    <ToolbarButton icon={Undo2} label="Undo" onClick={() => runCodeHistory('undo')} />
                    <ToolbarButton icon={Redo2} label="Redo" onClick={() => runCodeHistory('redo')} />
                </>)}
                {mode === 'edit' && (<>
                <ToolbarSeparator />
                <ToolbarButton icon={Undo2} label="Undo" disabled={!editor.can().undo()} onClick={() => run((ed) => ed.chain().focus().undo().run())} />
                <ToolbarButton icon={Redo2} label="Redo" disabled={!editor.can().redo()} onClick={() => run((ed) => ed.chain().focus().redo().run())} />
                <ToolbarSeparator />
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <ToolbarMenuButton icon={Heading1} label="Heading" active={editor.isActive('heading')}>
                            <ChevronDown size={10} />
                        </ToolbarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                        <DropdownMenuItem
                            className={dropdownItemClass}
                            onClick={() => run((ed) => ed.chain().focus().setParagraph().run())}
                        >
                            <span className="w-3">{!editor.isActive('heading') && <Check size={12} />}</span>
                            Body
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={dropdownItemClass}
                            onClick={() => run((ed) => ed.chain().focus().setHeading({ level: 1 }).run())}
                        >
                            <span className="w-3">{editor.isActive('heading', { level: 1 }) && <Check size={12} />}</span>
                            Heading 1
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={dropdownItemClass}
                            onClick={() => run((ed) => ed.chain().focus().setHeading({ level: 2 }).run())}
                        >
                            <span className="w-3">{editor.isActive('heading', { level: 2 }) && <Check size={12} />}</span>
                            Heading 2
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={dropdownItemClass}
                            onClick={() => run((ed) => ed.chain().focus().setHeading({ level: 3 }).run())}
                        >
                            <span className="w-3">{editor.isActive('heading', { level: 3 }) && <Check size={12} />}</span>
                            Heading 3
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                <ToolbarButton icon={Bold} label="Bold" active={editor.isActive('bold')} onClick={() => run((ed) => ed.chain().focus().toggleBold().run())} />
                <ToolbarButton icon={Italic} label="Italic" active={editor.isActive('italic')} onClick={() => run((ed) => ed.chain().focus().toggleItalic().run())} />
                <ToolbarButton icon={UnderlineIcon} label="Underline" active={editor.isActive('underline')} onClick={() => run((ed) => ed.chain().focus().toggleUnderline().run())} />
                <ToolbarButton icon={Strikethrough} label="Strikethrough" active={editor.isActive('strike')} onClick={() => run((ed) => ed.chain().focus().toggleStrike().run())} />
                <ToolbarButton icon={Code} label="Inline code" active={editor.isActive('code')} onClick={() => run((ed) => ed.chain().focus().toggleCode().run())} />
                <ToolbarSeparator />
                <ToolbarButton icon={List} label="Bullet list" active={editor.isActive('bulletList')} onClick={() => run((ed) => ed.chain().focus().toggleBulletList().run())} />
                <ToolbarButton icon={ListOrdered} label="Ordered list" active={editor.isActive('orderedList')} onClick={() => run((ed) => ed.chain().focus().toggleOrderedList().run())} />
                <ToolbarButton icon={ListTodo} label="Task list" active={editor.isActive('taskList')} onClick={() => run((ed) => ed.chain().focus().toggleTaskList().run())} />
                <ToolbarSeparator />
                <ToolbarButton icon={Quote} label="Blockquote" active={editor.isActive('blockquote')} onClick={() => run((ed) => ed.chain().focus().toggleBlockquote().run())} />
                <ToolbarButton icon={Braces} label="Code block" active={editor.isActive('codeBlock')} onClick={() => run((ed) => ed.chain().focus().toggleCodeBlock().run())} />
                <DropdownMenu open={tablePickerOpen} onOpenChange={setTablePickerOpen}>
                    <DropdownMenuTrigger asChild>
                        <ToolbarMenuButton icon={TableIcon} label="Table" active={editor.isActive('table')} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="p-0 min-w-0 w-auto" onCloseAutoFocus={(e) => e.preventDefault()}>
                        <TableGridPicker
                            onPick={(rows, cols) => {
                                setTablePickerOpen(false);
                                run((ed) => ed.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run());
                            }}
                        />
                    </DropdownMenuContent>
                </DropdownMenu>
                {/* 插入下拉：链接 / 图片 / 分割线 */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <ToolbarMenuButton icon={Plus} label="Insert" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                        <DropdownMenuItem className={dropdownItemClass} onClick={toggleLink}>
                            <Link2 size={13} />
                            Link
                        </DropdownMenuItem>
                        <DropdownMenuItem className={dropdownItemClass} onClick={openImagePicker}>
                            <ImagePlus size={13} />
                            Image
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={dropdownItemClass}
                            onClick={() => run((ed) => ed.chain().focus().setHorizontalRule().run())}
                        >
                            <Minus size={13} />
                            Horizontal rule
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                </>)}

                <div className="ml-auto flex items-center gap-2 pl-2 shrink-0">
                    <div className="flex items-center rounded-md overflow-hidden border border-gray-200 dark:border-border">
                        <button
                            type="button"
                            title="Edit mode"
                            aria-label="Edit mode"
                            disabled={codeApplying}
                            onClick={() => { if (mode !== 'edit') void exitCode(); }}
                            className={cn(
                                'inline-flex items-center gap-1 h-6 px-2 text-[12px]',
                                mode === 'edit'
                                    ? 'bg-gray-200 text-gray-900 dark:bg-muted dark:text-white'
                                    : 'bg-transparent text-gray-500 hover:bg-gray-100 dark:text-muted-foreground dark:hover:bg-accent/70',
                                'disabled:opacity-50',
                            )}
                        >
                            {codeApplying ? (
                                <Loader2 size={13} className="animate-spin" />
                            ) : (
                                <PenLine size={13} strokeWidth={2} />
                            )}
                        </button>
                        <button
                            type="button"
                            title="Markdown source"
                            aria-label="Markdown source"
                            onClick={enterCode}
                            className={cn(
                                'inline-flex items-center gap-1 h-6 px-2 text-[12px]',
                                mode === 'code'
                                    ? 'bg-gray-200 text-gray-900 dark:bg-muted dark:text-white'
                                    : 'bg-transparent text-gray-500 hover:bg-gray-100 dark:text-muted-foreground dark:hover:bg-accent/70',
                            )}
                        >
                            <FileCode size={13} strokeWidth={2} />
                        </button>
                    </div>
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
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={onClose}
                            className={cn(
                                'inline-flex items-center justify-center w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700',
                                'dark:text-muted-foreground dark:hover:bg-accent/70 dark:hover:text-foreground',
                            )}
                        >
                            <X size={14} strokeWidth={2} />
                        </button>
                    )}
                </div>
            </div>

            {/* 编辑区 / 源码区（左侧浮动目录不随正文滚动） */}
            <div className="flex-1 min-h-0 flex min-w-0 relative">
                <MarkdownEditorOutline
                    items={outlineItems}
                    activeId={mode === 'edit' ? activeOutlineId : null}
                    open={outlineOpen}
                    onOpenChange={setOutlineOpen}
                    onSelect={handleOutlineSelect}
                />
                <div className="flex-1 min-h-0 flex flex-col min-w-0">
                    <div className={cn('flex-1 min-h-0 flex flex-col', mode !== 'edit' && 'hidden')}>
                        <EditorPaperLayout innerClassName="sally-md-paper relative">
                            <BlockHandle editor={editor} onInsertImage={openImagePicker} onInsertLink={toggleLink}>
                                <TableHandles editor={editor}>
                                    <EditorContent editor={editor} />
                                </TableHandles>
                                {mode === 'edit' && <TableToolbarFloating editor={editor} />}
                            </BlockHandle>
                        </EditorPaperLayout>
                    </div>
                    {mode === 'code' && (
                        <div className="flex-1 min-h-0 flex flex-col">
                            <EditorPaperLayout fillHeight innerClassName="!p-0 overflow-hidden flex flex-col">
                                <div className="flex flex-col flex-1 min-h-0 h-full">
                                    <TextEditor
                                        value={codeText}
                                        onChange={handleCodeChange}
                                        hideToolbar
                                        paperLayout={false}
                                        onCreateEditor={(view) => { codeViewRef.current = view; }}
                                    />
                                </div>
                            </EditorPaperLayout>
                        </div>
                    )}
                </div>
            </div>

            {/* 项目图片选择弹窗：确认后把所选图片以相对路径插入 Markdown */}
            <ProjectFilePickerDialog
                open={imagePickerOpen}
                onOpenChange={setImagePickerOpen}
                imageOnly
                confirmLabel="Insert image"
                onPick={(paths) => void handlePickImages(paths)}
            />

            {/* 链接弹窗：选中文本时仅设置 URL，未选中时可填链接文本 */}
            <Dialog open={linkDialogOpen} onOpenChange={(open) => { if (!open) setLinkDialogOpen(false); }}>
                <DialogContent className="w-[min(92vw,26rem)] gap-3" aria-describedby={undefined}>
                    <DialogTitle className="text-base">Insert link</DialogTitle>
                    <div className="flex flex-col gap-3">
                        {linkSelectionEmptyRef.current && (
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[12px] text-gray-500 dark:text-muted-foreground">Text</label>
                                <Input
                                    value={linkText}
                                    onChange={(e) => setLinkText(e.target.value)}
                                    placeholder="Link text"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            linkUrlInputRef.current?.focus();
                                        }
                                    }}
                                />
                            </div>
                        )}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[12px] text-gray-500 dark:text-muted-foreground">URL</label>
                            <Input
                                ref={linkUrlInputRef}
                                value={linkUrl}
                                onChange={(e) => setLinkUrl(e.target.value)}
                                placeholder="https://example.com"
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        applyLink();
                                    }
                                }}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setLinkDialogOpen(false)}>
                            Cancel
                        </Button>
                        <Button size="sm" disabled={!linkUrl.trim()} onClick={applyLink}>
                            Apply
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default MarkdownEditor;
