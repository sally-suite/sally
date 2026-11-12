import { FileViewer } from "@open-file-viewer/react";
import {
    imagePlugin,
    pdfPlugin,
    officePlugin,
    textPlugin,
    type PreviewToolbarCustomAction,
    type PreviewToolbarOptions,
} from "@open-file-viewer/core";
import "@open-file-viewer/core/style.css";
// import pdfWorkerSrc from "pdfjs-dist/build/pdf.worker.mjs?url";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';
import {
    canEmbedOnlyOfficePreview,
    isDocumentShareablePath,
    isOnlyOfficeEditablePath,
} from 'chat-list/utils/onlyoffice-editable';
import OnlyOfficeWorkspacePreview from './onlyoffice-workspace-preview';
import { getOfvLucideActionIcon, getOfvLucideToolbarIcons } from './lucide-to-ofv';
import { cn } from "chat-list/lib/utils";
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { useColResizeDrag } from 'chat-list/hook/useColResizeDrag';
import { useTheme } from "../theme-provider";
import { markdownPlugin } from "./markdown-plugin";
import { htmlPlugin } from "./html-plugin";
import useChatState from "chat-list/hook/useChatState";
import { setWorkspacePreviewContext } from "./preview-workspace-context";
import HtmlWorkspacePreview from "./html-workspace-preview";
import type { PreviewFile } from "./types";

function isHtmlPath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'html' || ext === 'htm';
}

const PANEL_MIN_WIDTH = 350;
const PANEL_MAX_WIDTH = 850;
const STORAGE_KEY = 'sally-attachment-preview-width';

const plugins = [
    // 自定义 Markdown 插件必须放在 textPlugin 之前，接管 .md/.markdown 的预览
    markdownPlugin(),
    // 自定义 HTML 插件必须放在 textPlugin 之前，接管 .html/.htm 的预览（sandbox iframe 渲染）
    htmlPlugin(),
    // Excel (.xlsx/.xls/.csv 等) 不走 ofv 插件，由 ExcelRenderer React 组件渲染，
    // 以便访问 ChatContext（选区写入聊天上下文）
    imagePlugin(),
    textPlugin(),
      pdfPlugin({ workerSrc: '/lib/pdfjs/pdf.worker.mjs' }),
    officePlugin()
];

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
 * open-file-viewer 直接读取 File 的二进制内容（arrayBuffer），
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

export function AttachmentPreview({
    file,
    onClose,
    onOpenInEditor,
}: {
    file: File | PreviewFile;
    onClose?: () => void;
    onOpenInEditor?: (file: PreviewFile) => void;
}) {
    const { setTheme, theme } = useTheme();
    const { t } = useTranslation(['base']);
    const { currentProject } = useChatState();
    const [normalizedFile, setNormalizedFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [documentShareOpen, setDocumentShareOpen] = useState(false);

    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 650;
        }
        return 650;
    });
    const { isDragging, handlePointerDown: handleResizePointerDown } = useColResizeDrag(
        () => panelWidth,
        (newWidth) => {
            setPanelWidth(newWidth);
            localStorage.setItem(STORAGE_KEY, String(newWidth));
        },
        {
            min: PANEL_MIN_WIDTH,
            max: PANEL_MAX_WIDTH,
            resolveWidth: (startWidth, deltaX) => startWidth + deltaX,
        },
    );

    const previewMeta = useMemo((): PreviewFile | null => {
        if (!file || typeof file !== 'object') return null;
        const candidate = file as PreviewFile;
        if (typeof candidate.path === 'string' && typeof candidate.name === 'string') {
            return candidate;
        }
        const name = (file as File).name || 'file';
        return { name, path: name, content: '' };
    }, [file]);

    const previewPathClean = previewMeta?.path?.split('?')[0] || '';
    const onlyOfficeEmbedPreview = canEmbedOnlyOfficePreview(
        previewPathClean,
        currentProject?.id,
        true,
    );

    const ooWorkspacePreview = useMemo(() => {
        if (!onlyOfficeEmbedPreview || !previewMeta || currentProject == null) return null;
        if (typeof currentProject.id !== 'number') return null;
        return { projectId: currentProject.id, filePath: previewPathClean };
    }, [onlyOfficeEmbedPreview, previewMeta, currentProject, previewPathClean]);

    useEffect(() => {
        if (onlyOfficeEmbedPreview) {
            setNormalizedFile(null);
            setError(null);
            return;
        }
        let cancelled = false;
        setNormalizedFile(null);
        setError(null);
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
    }, [file, onlyOfficeEmbedPreview]);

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

    const fileViewerToolbar = useMemo((): boolean | PreviewToolbarOptions => {
        const actions: PreviewToolbarCustomAction[] = [];
        if (isProjectOwner && documentShareTarget) {
            actions.push({
                id: 'sally-share',
                label: t('base:common.share', 'Share'),
                title: t('base:common.share', 'Share'),
                icon: getOfvLucideActionIcon('share'),
                className: 'ofv-toolbar-icon-button',
                order: 8,
                onClick: () => handleDocumentShare(),
            });
        }
        if (showEditButton && previewMeta && onOpenInEditor) {
            actions.push({
                id: 'sally-edit',
                label: t('base:common.edit', 'Edit'),
                title: t('base:common.open_in_onlyoffice', 'Edit in OnlyOffice'),
                icon: getOfvLucideActionIcon('edit'),
                className: 'ofv-toolbar-icon-button',
                order: 10,
                onClick: () => onOpenInEditor(previewMeta),
            });
        }
        if (onClose) {
            actions.push({
                id: 'sally-close',
                label: t('base:common.close', 'Close'),
                title: t('base:common.close_preview', 'Close preview'),
                icon: getOfvLucideActionIcon('close'),
                className: 'ofv-toolbar-icon-button',
                order: 20,
                onClick: () => onClose(),
            });
        }
        const baseOrder: PreviewToolbarOptions['order'] = [
            'zoom-out',
            'zoom-in',
            'zoom-reset',
            'rotate-left',
            'rotate-right',
            'download',
            'fullscreen',
            'print',
            'search',
            'sally-share',
            'sally-edit',
            'sally-close',
        ] as PreviewToolbarOptions['order'];

        const icons = getOfvLucideToolbarIcons();
        if (actions.length === 0) {
            return {
                zoom: true,
                rotate: true,
                download: true,
                fullscreen: true,
                print: true,
                search: true,
                icons,
            };
        }
        return {
            zoom: true,
            rotate: true,
            download: true,
            fullscreen: true,
            print: true,
            search: true,
            icons,
            order: baseOrder,
            actions,
        };
    }, [
        showEditButton,
        previewMeta,
        onOpenInEditor,
        onClose,
        t,
        isProjectOwner,
        documentShareTarget,
        handleDocumentShare,
    ]);

    const inner = useMemo(() => {
        if (htmlWorkspacePath) {
            return (
                <HtmlWorkspacePreview
                    projectId={htmlWorkspacePath.projectId}
                    filePath={htmlWorkspacePath.filePath}
                    enableAnnotate={isProjectOwner}
                    showShare={isProjectOwner}
                    onShare={handleDocumentShare}
                    showEdit={showEditButton}
                    onOpenInEditor={
                        showEditButton && previewMeta && onOpenInEditor
                            ? () => onOpenInEditor(previewMeta)
                            : undefined
                    }
                    onClose={onClose}
                />
            );
        }

        if (ooWorkspacePreview && previewMeta) {
            return (
                <OnlyOfficeWorkspacePreview
                    projectId={ooWorkspacePreview.projectId}
                    filePath={ooWorkspacePreview.filePath}
                    fileLabel={previewMeta.name || previewMeta.path}
                    showShare={Boolean(isProjectOwner && documentShareTarget)}
                    onShare={handleDocumentShare}
                    showEdit={showEditButton}
                    onOpenInEditor={
                        showEditButton && onOpenInEditor
                            ? () => onOpenInEditor(previewMeta)
                            : undefined
                    }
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

        return (
            <FileViewer
                file={normalizedFile}
                fileName={normalizedFile.name}
                // width="100%"
                height="100%"
                fit="contain"
                toolbar={fileViewerToolbar}
                theme={theme==='dark'?'dark':'light'}
                plugins={plugins}
            />
        );
    }, [
        error,
        normalizedFile,
        theme,
        file,
        htmlWorkspacePath,
        ooWorkspacePreview,
        fileViewerToolbar,
        handleDocumentShare,
        documentShareTarget,
        isProjectOwner,
        showEditButton,
        previewMeta,
        onOpenInEditor,
        onClose,
    ]);

    return (
        <div
            className={cn(
                'h-full flex-shrink-0 relative border-r border-gray-200 dark:border-slate-800',
                !isDragging && 'transition-[width] duration-200'
            )}
            style={{ width: `${panelWidth}px` }}
        >
            <ColResizeDragShield active={isDragging} />
            {/* Right resize handle */}
            <div
                role="separator"
                aria-orientation="vertical"
                onPointerDown={handleResizePointerDown}
                className="absolute top-0 -right-[4px] w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30 touch-none"
            />

            <div className="flex flex-col h-full overflow-hidden">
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
