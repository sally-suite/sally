import { DocumentViewer, type ToolbarAction, type ToolbarIcon } from "@filumo/react";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { v4 as uuidv4 } from 'uuid';
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';
import { isImageFile } from 'chat-list/components/file-list-viewer/image-preview';
import ImagePreviewActionBar from './image-preview-action-bar';
import ImagePreviewAnnotator from './image-preview-annotator';
import { IMAGE_ASPECT_RATIO_DEFAULT_ID } from 'chat-list/config/image-aspect-ratios';
import { replaceImageAspectRatioItems } from 'chat-list/utils/image-context';
import type { ImageAnnotationData, ImageAspectRatioData } from 'chat-list/types/context-image';
import {
    isDocumentShareablePath,
    isOnlyOfficeEditablePath,
} from 'chat-list/utils/onlyoffice-editable';
import { getOfvLucideActionIcon } from './lucide-to-ofv';
import { useTheme } from "../theme-provider";
import { filumoPreviewPlugins, setMarkdownPreviewPath } from "./filumo-markdown-plugin";
import MarkdownEditor from './markdown-editor';
import TextEditor from './text-editor';
import { isMarkdownFilePath, isPlainTextFilePath } from './file-kind';
import useChatState from "chat-list/hook/useChatState";
import { setWorkspacePreviewContext } from "./preview-workspace-context";
import HtmlWorkspacePreviewPanel from "./html-workspace-preview-panel";
import WikiGraphPreview from "./wiki-graph-preview";
import type { PreviewFile } from "./types";

function isHtmlPath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'html' || ext === 'htm';
}

function filumoToolbarIcon(id: 'share' | 'edit' | 'close' | 'analyze'): ToolbarIcon {
    return {
        mount(container) {
            const node = getOfvLucideActionIcon(id);
            container.append(node);
            return { dispose() { node.remove(); } };
        },
    };
}

/** ZIP (docx/xlsx/pptx) local file header: "PK\x03\x04" */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
/** OLE Compound File signature (legacy .doc/.xls/.ppt): D0 CF 11 E0 A1 B1 1A E1 */
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

const hasSignature = (bytes: Uint8Array, signature: number[]) => {
    return signature.every((byte, index) => bytes[index] === byte);
};

const looksLikeBase64 = (text: string) => {
    const sample = text.slice(0, 512).replace(/\s+/g, "");
    return sample.length > 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(sample) && sample.length % 4 === 0;
};

const base64ToBytes = (base64: string) => {
    const binary = atob(base64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

/**
 * 预览器直接读取 File 的二进制内容（arrayBuffer），
 * 如果上游用 base64 字符串/文本构造了 File（new File([base64String], name)），
 * 库读到的就是 base64 的 ASCII 文本而不是 docx 的 ZIP 二进制，
 * 会导致 docx-preview / Mammoth / JSZip 全部解析失败，
 * 并提示 "DOCX 内容解析失败，文件可能已损坏或不是有效的 DOCX。"。
 * 这里做一次规范化：校验文件头签名，必要时将 base64 文本解码成真正的二进制。
 */
export async function normalizeBinaryFile(file: File): Promise<File> {
    const candidate: any = file;

    // 情况 1：不是真正的 File/Blob（没有 slice/arrayBuffer），是普通对象伪装的
    if (typeof Blob === "undefined" || !(candidate instanceof Blob)) {
        return normalizePlainObject(candidate);
    }

    if (candidate.size === 0) {
        console.warn("[AttachmentPreview] file is empty (size=0):", candidate.name);
        return file;
    }

    // 用 FileReader 读取文件头（兼容没有 Blob.arrayBuffer 的旧内核）
    const head = await readBlobBytes(candidate.slice(0, 8));

    // 已经是合法二进制（docx 的 ZIP 或旧版 doc 的 OLE），直接返回原 File
    if (hasSignature(head, ZIP_SIGNATURE) || hasSignature(head, OLE_SIGNATURE)) {
        return file;
    }

    // 内容看起来是 base64 文本/数据 URL，说明 File 被字符串化构造过，解码成真二进制
    const text = bytesToUtf8(await readBlobBytes(candidate.slice(0, 512)));
    if (looksLikeBase64(text)) {
        console.warn("[AttachmentPreview] file content is base64 text, decoding to binary:", candidate.name);
        const bytes = base64ToBytes(bytesToUtf8(await readBlobBytes(candidate)));
        return new File([bytes], candidate.name, { type: candidate.type || "application/octet-stream", lastModified: candidate.lastModified });
    }

    console.warn("[AttachmentPreview] file does not look like a valid binary document:", candidate.name, head);
    return file;
}

/**
 * 兼容上游传入的"伪 File"普通对象（没有 slice/arrayBuffer）：
 * 支持 { name, content: base64String }、{ name, blobUrl }、{ name, path } 等形态。
 */
async function normalizePlainObject(candidate: any): Promise<File> {
    if (typeof candidate?.blobUrl === "string" && candidate.blobUrl) {
        const response = await fetch(candidate.blobUrl);
        const blob = await response.blob();
        const recovered = new File([blob], candidate.name || "file", { type: candidate.mimeType || blob.type });
        console.info("[AttachmentPreview] recovered real File from blobUrl:", recovered.name, "size:", recovered.size, "type:", recovered.type);
        return recovered;
    }

    if (typeof candidate?.content === "string" && candidate.content) {
        const content = candidate.content;
        // data URL 形式
        if (/^data:[^;]+;base64,/.test(content)) {
            const mime = content.slice(5, content.indexOf(";"));
            return new File([base64ToBytes(content)], candidate.name || "file", { type: mime });
        }
        // 纯 base64 文本
        if (looksLikeBase64(content)) {
            return new File([base64ToBytes(content)], candidate.name || "file", { type: candidate.mimeType || "application/octet-stream" });
        }
        // 普通文本内容（markdown 等）
        return new File([content], candidate.name || "file", { type: "text/plain" });
    }

    throw new Error(
        "[AttachmentPreview] unsupported file input: expected a real File/Blob or an object with blobUrl/content, " +
        "got keys: " + (candidate ? Object.keys(candidate).join(", ") : String(candidate))
    );
}

const readBlobBytes = (blob: Blob): Promise<Uint8Array> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(blob);
    });
};

const bytesToUtf8 = (bytes: Uint8Array) => {
    return new TextDecoder().decode(bytes);
};

function isWikiGraphPreviewFile(file: File | PreviewFile): boolean {
    const path = (file as PreviewFile)?.path?.split('?')[0] || '';
    const name = (file as PreviewFile)?.name || (file as File)?.name || '';
    return name.endsWith('.wikigraph') || path.endsWith('.wikigraph');
}

export function AttachmentPreview({
    file,
    onClose,
    onPreviewFile,
    onOpenInEditor,
    onSaveFile,
}: {
    file: File | PreviewFile;
    onClose?: () => void;
    onPreviewFile?: (path: string) => void;
    onOpenInEditor?: (file: PreviewFile) => void;
    /** 保存实现由调用方注入（决定写到哪个存储）；不传则文件不可保存 */
    onSaveFile?: (payload: { path: string; content: string }) => Promise<void>;
}) {
    const { setTheme, theme } = useTheme();
    const { t, i18n } = useTranslation(['base']);
    const { currentProject, dataContextItems, setDataContextItems, sendMsg } = useChatState() as any;
    const [normalizedFile, setNormalizedFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [documentShareOpen, setDocumentShareOpen] = useState(false);
    const [imageAnnotateEnabled, setImageAnnotateEnabled] = useState(false);
    const [imagePresetSubmit, setImagePresetSubmit] = useState<{ presetKey: string; promptHint: string } | null>(null);
    const [imageAspectRatio, setImageAspectRatio] = useState(IMAGE_ASPECT_RATIO_DEFAULT_ID);

    const previewFilePath = (file as PreviewFile)?.path || '';
    const hasPath = previewFilePath.length > 0;

    const previewMeta = useMemo((): PreviewFile | null => {
        if (!file || typeof file !== 'object') return null;
        const candidate = file as PreviewFile;
        if (typeof candidate.path === 'string' && typeof candidate.name === 'string') {
            return candidate;
        }
        const name = (file as File).name || 'file';
        return { name, path: name, content: '' };
    }, [file]);

    useEffect(() => {
        setMarkdownPreviewPath(previewMeta?.path);
        return () => setMarkdownPreviewPath(undefined);
    }, [previewMeta?.path]);

    const isWikiGraph = isWikiGraphPreviewFile(file);

    useEffect(() => {
        let cancelled = false;
        setNormalizedFile(null);
        setError(null);
        // Wiki 知识图谱虚拟预览：不需要真实文件内容，跳过 normalize
        if (isWikiGraph) {
            return;
        }
        normalizeBinaryFile(file as File)
            .then((result) => {
                if (!cancelled) {
                    setNormalizedFile(result);
                }
            })
            .catch((error) => {
                console.error("[AttachmentPreview] failed to normalize file:", error);
                if (!cancelled) {
                    setError(String(error?.message || error));
                }
            });
        return () => {
            cancelled = true;
        };
    }, [file, isWikiGraph]);

    useEffect(() => {
        const path = previewMeta?.path?.split('?')[0] || '';
        const ext = path.split('.').pop()?.toLowerCase() || '';
        const isHtml = ext === 'html' || ext === 'htm';
        if (isHtml && currentProject != null && typeof currentProject.id === 'number' && path) {
            setWorkspacePreviewContext({ projectId: currentProject.id, filePath: path });
        } else {
            setWorkspacePreviewContext(null);
        }
        return () => setWorkspacePreviewContext(null);
    }, [previewMeta?.path, currentProject?.id]);

    const showEditButton = Boolean(
        onOpenInEditor &&
        previewMeta &&
        isOnlyOfficeEditablePath(previewMeta.path || previewMeta.name)
    );

    // 企业端：Markdown / 纯文本直接用内置编辑器（与 Office 预览无关）
    const editablePath = previewMeta?.path?.split('?')[0] || '';
    const canEditText = Boolean(onSaveFile && hasPath);
    const isMarkdownFile = Boolean(editablePath && isMarkdownFilePath(editablePath));
    const isPlainTextFile = Boolean(editablePath && isPlainTextFilePath(editablePath));
    const editorOnSave = canEditText
        ? async (content: string) => {
            await onSaveFile?.({ path: editablePath, content });
        }
        : undefined;

    const htmlWorkspacePath = useMemo(() => {
        const path = previewMeta?.path?.split('?')[0] || '';
        if (!path || !isHtmlPath(path)) return null;
        if (currentProject == null || typeof currentProject.id !== 'number') return null;
        return { projectId: currentProject.id, filePath: path };
    }, [previewMeta?.path, currentProject?.id]);

    const isProjectOwner = useMemo(() => {
        const accessRole = currentProject?.accessRole as string | undefined;
        const shared = currentProject?.shared as boolean | undefined;
        return (
            accessRole === 'owner' ||
            (shared !== true && accessRole !== 'editor' && accessRole !== 'viewer')
        );
    }, [currentProject?.accessRole, currentProject?.shared]);

    const documentShareTarget = useMemo(() => {
        const path = previewMeta?.path?.split('?')[0] || '';
        if (!path || !isDocumentShareablePath(path)) return null;
        if (currentProject == null || typeof currentProject.id !== 'number') return null;
        return { projectId: currentProject.id, filePath: path };
    }, [previewMeta?.path, currentProject?.id]);

    const handleDocumentShare = useCallback(() => {
        if (!documentShareTarget || !isProjectOwner) return;
        setDocumentShareOpen(true);
    }, [documentShareTarget, isProjectOwner]);

    const previewPathClean = previewMeta?.path?.split('?')[0] || '';
    const isImagePreview = Boolean(previewPathClean && isImageFile(previewPathClean));

    const handleImagePreset = useCallback((presetKey: string, promptHint: string) => {
        setImagePresetSubmit({ presetKey, promptHint });
    }, []);

    useEffect(() => {
        if (!isImagePreview || !previewPathClean) return;
        const item = dataContextItems?.find(
            (it: { type: string; data: ImageAspectRatioData }) =>
                it.type === 'image_aspect_ratio' && it.data?.filePath === previewPathClean,
        );
        const ratio = (item?.data as ImageAspectRatioData | undefined)?.aspectRatio;
        setImageAspectRatio(ratio || IMAGE_ASPECT_RATIO_DEFAULT_ID);
    }, [previewPathClean, isImagePreview, dataContextItems]);

    const handleImageAspectRatioChange = useCallback(
        (ratioId: string) => {
            const path = previewPathClean;
            if (!path) return;
            setImageAspectRatio(ratioId);
            const next = replaceImageAspectRatioItems(
                dataContextItems,
                path,
                ratioId,
                currentProject?.id,
            );
            setDataContextItems?.(next);
        },
        [previewPathClean, dataContextItems, currentProject?.id, setDataContextItems],
    );

    const imageSendReady = useMemo(() => {
        const path = previewPathClean;
        if (!path || !isImagePreview) return false;
        return (dataContextItems || []).some((it: { type: string; data?: { filePath?: string } }) => {
            if (!['image_annotation', 'image_aspect_ratio', 'image_reference'].includes(it.type)) return false;
            const fp = it.data?.filePath?.split('?')[0];
            if (fp !== path) return false;
            if (it.type === 'image_annotation') {
                const marks = (it.data as ImageAnnotationData)?.marks?.length ?? 0;
                return marks > 0;
            }
            if (it.type === 'image_aspect_ratio') {
                return (it.data as ImageAspectRatioData)?.aspectRatio !== IMAGE_ASPECT_RATIO_DEFAULT_ID;
            }
            return true;
        });
    }, [previewPathClean, isImagePreview, dataContextItems]);

    const handleImageSend = useCallback(async () => {
        if (!imageSendReady || !sendMsg) return;
        const prompt = t(
            'base:common.image_annot_send_prompt',
            '请根据预览里的标注说明编辑这张图。生图时用自然语言描述要改什么，不要把坐标、方框或百分比写进提示词。',
        );
        await sendMsg({
            _id: uuidv4(),
            type: 'text',
            content: prompt,
            position: 'right',
            role: 'user',
        });
        setImageAnnotateEnabled(false);
        setImagePresetSubmit(null);
        setImageAspectRatio(IMAGE_ASPECT_RATIO_DEFAULT_ID);
    }, [imageSendReady, sendMsg, t]);

    const filumoLocale = i18n.language?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US';
    const filumoOptions = useMemo(() => {
        const actions: ToolbarAction[] = [];
        const push = (
            id: 'sally-edit' | 'sally-share' | 'sally-close',
            label: string,
            icon: 'edit' | 'share' | 'close',
            order: number,
            run: () => void,
        ) => {
            actions.push({
                id,
                label,
                kind: 'action',
                icon: filumoToolbarIcon(icon),
                toolbar: {
                    placement: 'main',
                    order,
                    showLabel: false,
                    priority: id === 'sally-close' ? Number.POSITIVE_INFINITY : 80,
                },
                run,
            });
        };
        if (showEditButton && previewMeta && onOpenInEditor) {
            push('sally-edit', t('base:common.edit', 'Edit'), 'edit', 70, () => onOpenInEditor(previewMeta));
        }
        if (isProjectOwner && documentShareTarget) {
            push('sally-share', t('base:common.share', 'Share'), 'share', 80, () => handleDocumentShare());
        }
        if (onClose) {
            push('sally-close', t('base:common.close', 'Close'), 'close', 200, () => onClose());
        }
        return {
            height: '100%',
            theme: theme === 'dark' ? 'dark' as const : 'light' as const,
            locale: filumoLocale as 'zh-CN' | 'en-US',
            toolbar: true,
            toolbarVisibility: { open: false },
            toolbarActions: actions,
        };
    }, [onClose, documentShareTarget, isProjectOwner, handleDocumentShare, showEditButton, previewMeta, onOpenInEditor, theme, filumoLocale, t]);

    const inner = useMemo(() => {
        if (htmlWorkspacePath) {
            return (
                <HtmlWorkspacePreviewPanel
                    projectId={htmlWorkspacePath.projectId}
                    filePath={htmlWorkspacePath.filePath}
                    fileName={previewMeta?.name}
                    toolbarActions={filumoOptions.toolbarActions}
                    theme={theme === 'dark' ? 'dark' : 'light'}
                    enableAnnotate={isProjectOwner}
                />
            );
        }

        if (isWikiGraph) {
            return (
                <WikiGraphPreview
                    file={file as PreviewFile}
                    onSelectPage={onPreviewFile}
                    onClose={onClose}
                />
            );
        }

        if (error) {
            return (
                <div className="flex items-center justify-center h-full text-sm text-red-400 px-4 text-center">
                    {t('enterprise.preview_failed')}：{error}
                </div>
            );
        }

        if (!normalizedFile) {
            return (
                <div className="flex items-center justify-center h-full text-sm text-gray-400">
                    {t('enterprise.loading')}
                </div>
            );
        }

        // Markdown 文件：内置所见即所得编辑器（工具栏在顶部）
        if (isMarkdownFile) {
            return (
                <MarkdownEditor
                    file={normalizedFile}
                    filePath={editablePath || undefined}
                    onSave={editorOnSave}
                    onClose={onClose}
                />
            );
        }
        // 纯文本文件：内置文本编辑器
        if (isPlainTextFile) {
            return (
                <TextEditor
                    file={normalizedFile}
                    onSave={editorOnSave}
                    onClose={onClose}
                />
            );
        }

        const viewer = (
            <DocumentViewer
                className={cn(
                    'filumo-preview-host h-full',
                    isImagePreview && 'sally-image-preview-host',
                )}
                source={normalizedFile}
                plugins={filumoPreviewPlugins}
                options={filumoOptions}
            />
        );

        if (!isImagePreview || !previewMeta?.path) {
            return viewer;
        }

        const imagePath = previewMeta.path.split('?')[0];

        return (
            <div className="relative flex flex-col h-full min-h-0">
                {viewer}
                <ImagePreviewAnnotator
                    enabled={imageAnnotateEnabled}
                    filePath={imagePath}
                    projectId={currentProject?.id}
                    presetSubmit={imagePresetSubmit}
                    onPresetConsumed={() => setImagePresetSubmit(null)}
                    aspectRatioId={imageAspectRatio}
                    onClearAspectRatio={() => handleImageAspectRatioChange(IMAGE_ASPECT_RATIO_DEFAULT_ID)}
                />
                <ImagePreviewActionBar
                    annotateEnabled={imageAnnotateEnabled}
                    onToggleAnnotate={() => setImageAnnotateEnabled((v) => !v)}
                    onPreset={handleImagePreset}
                    aspectRatioValue={imageAspectRatio}
                    onAspectRatioChange={handleImageAspectRatioChange}
                    onSend={handleImageSend}
                    sendDisabled={!imageSendReady}
                />
            </div>
        );
    }, [
        error,
        normalizedFile,
        theme,
        file,
        htmlWorkspacePath,
        filumoOptions,
        previewMeta,
        isProjectOwner,
        isWikiGraph,
        theme,
        t,
        isMarkdownFile,
        isPlainTextFile,
        editablePath,
        editorOnSave,
        onClose,
        previewPathClean,
        isImagePreview,
        imageAnnotateEnabled,
        imagePresetSubmit,
        imageAspectRatio,
        currentProject?.id,
        handleImagePreset,
        handleImageAspectRatioChange,
        handleImageSend,
        imageSendReady,
    ]);

    return (
        <div className="h-full w-full min-w-0 relative">
            <div className="flex flex-col h-full overflow-hidden">
                <style jsx>{`
                    :global(.filumo-preview-host) {
                        height: 100%;
                    }
                    :global(.sally-image-preview-host) :global(.filumo-toolbar) {
                        position: relative;
                        z-index: 80;
                    }
                    :global(.filumo-preview-host) :global(.filumo-viewer) {
                        height: 100%;
                        border: 0;
                        border-radius: 0;
                    }
                    :global(.filumo-preview-host) :global(.filumo-toolbar) {
                        height: 32px;
                        min-height: 32px;
                        max-height: 32px;
                        padding: 0 8px;
                        gap: 4px;
                        font-size: 12px;
                        line-height: 1.2;
                    }
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(button),
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(select),
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(.filumo-page-input),
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(.filumo-zoom-field) {
                        height: 24px;
                        min-height: 24px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(.filumo-icon-button),
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(.filumo-toolbar-more-trigger) {
                        width: 24px;
                        min-width: 24px;
                        padding: 4px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(button) :global(svg),
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(.filumo-custom-icon),
                    :global(.filumo-preview-host) :global(.filumo-toolbar) :global(.filumo-icon) {
                        width: 14px;
                        height: 14px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-file-title) {
                        gap: 6px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-title) {
                        font-size: 12px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-file-icon) {
                        flex-basis: 16px;
                        width: 16px;
                        height: 18px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-file-icon) > :global(svg) {
                        width: 16px;
                        height: 18px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-file-icon) > :global(span) {
                        top: 5px;
                        font-size: 6px;
                        line-height: 9px;
                    }
                    :global(.filumo-preview-host) :global(.filumo-controls:not([hidden])),
                    :global(.filumo-preview-host) :global(.filumo-controls-main:not(.sally-html-zoom-group)) {
                        display: contents;
                    }
                    :global(.filumo-preview-host) :global(.filumo-file-title) {
                        order: 0;
                    }
                    :global(.filumo-preview-host) :global(.filumo-capability-group:not([data-filumo-action^='sally-'])) {
                        order: 1;
                    }
                    :global(.filumo-preview-host) :global(.filumo-toolbar) > :global(button) {
                        order: 2;
                    }
                    :global(.filumo-preview-host) :global(.filumo-toolbar-more) {
                        order: 3;
                    }
                    :global(.filumo-preview-host) :global([data-filumo-action^='sally-']) {
                        order: 4;
                    }
                `}</style>
                {inner}
            </div>

            {documentShareTarget && previewMeta && isProjectOwner && (
                <DocumentShareSettingsEnter
                    open={documentShareOpen}
                    onOpenChange={setDocumentShareOpen}
                    projectId={documentShareTarget.projectId}
                    filePath={documentShareTarget.filePath}
                    fileName={previewMeta.name || previewMeta.path}
                    isOwner={isProjectOwner}
                />
            )}
        </div>
    );
}

export default AttachmentPreview;
