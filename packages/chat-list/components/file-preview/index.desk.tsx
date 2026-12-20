import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import PreviewLoading from './preview-loading';
import { useTheme } from "../theme-provider";
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { createPreviewToolbarIcon } from './preview-toolbar-icon';
import type { PreviewToolbarAction, PreviewToolbarIcon } from './preview-toolbar-types';
const FileViewerPreviewPanel = lazy(() => import('./file-viewer-preview-panel'));
import WikiGraphPreview from "./wiki-graph-preview";
import HtmlSandboxPreviewPanel from './html-sandbox-preview-panel';
import HtmlWorkspacePreviewPanel from './html-workspace-preview-panel';
import { isHtmlPath, resolveHtmlWorkspacePreview, resolveProjectId } from './resolve-html-workspace';
import { setWorkspacePreviewContext } from "./preview-workspace-context";
const MarkdownEditor = lazy(() => import('./markdown-editor'));
import TextEditor from './text-editor';
import { isMarkdownFilePath, isPlainTextFilePath } from './file-kind';
import {
    isDocumentShareablePath,
    isOnlyOfficeEditablePath,
    isOnlyOfficeSpreadsheetPath,
} from "chat-list/utils/onlyoffice-editable";
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';
import type { PreviewDocAnchor, PreviewFile } from "./types";
import {
    clearPendingPreviewAnchor,
    getPendingPreviewAnchor,
    normalizeAnchorPath,
    subscribePreviewAnchor,
    type PendingPreviewAnchor,
} from 'chat-list/workspace-preview/preview-anchor';
import { isImageFile } from 'chat-list/components/file-list-viewer/image-preview';
import ImagePreviewActionBar from './image-preview-action-bar';
import ImagePreviewAnnotator from './image-preview-annotator';
import { IMAGE_ASPECT_RATIO_DEFAULT_ID } from 'chat-list/config/image-aspect-ratios';
import { replaceImageAspectRatioItems } from 'chat-list/utils/image-context';
import type { ImageAnnotationData, ImageAspectRatioData } from 'chat-list/types/context-image';
import { v4 as uuidv4 } from 'uuid';
import { useOpenWithApps } from './use-open-with';
import './preview-toolbar-chrome.css';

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
 * Preview reads binary via arrayBuffer. Upstream may wrap base64 text as File — decode when headers don't match ZIP/OLE.
 */
export async function normalizeBinaryFile(file: File): Promise<File> {
    const candidate: any = file;

    if (typeof Blob === "undefined" || !(candidate instanceof Blob)) {
        return normalizePlainObject(candidate);
    }

    if (candidate.size === 0) {
        console.warn("[AttachmentPreview] file is empty (size=0):", candidate.name);
        return file;
    }

    const head = await readBlobBytes(candidate.slice(0, 8));

    if (hasSignature(head, ZIP_SIGNATURE) || hasSignature(head, OLE_SIGNATURE)) {
        return file;
    }
    const text = bytesToUtf8(await readBlobBytes(candidate.slice(0, 512)));
    if (looksLikeBase64(text)) {
        console.warn("[AttachmentPreview] file content is base64 text, decoding to binary:", candidate.name);
        const bytes = base64ToBytes(bytesToUtf8(await readBlobBytes(candidate)));
        return new File([bytes], candidate.name, { type: candidate.type || "application/octet-stream", lastModified: candidate.lastModified });
    }

    console.warn("[AttachmentPreview] file does not look like a valid binary document:", candidate.name, head);
    return file;
}

/** Plain objects with blobUrl / content / path instead of a real Blob. */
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
        if (/^data:[^;]+;base64,/.test(content)) {
            const mime = content.slice(5, content.indexOf(";"));
            return new File([base64ToBytes(content)], candidate.name || "file", { type: mime });
        }
        if (looksLikeBase64(content)) {
            return new File([base64ToBytes(content)], candidate.name || "file", { type: candidate.mimeType || "application/octet-stream" });
        }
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

export function AttachmentPreview({ file, onClose, onPreviewFile, onOpenInEditor, onSaveFile }: {
    file: File | PreviewFile;
    onClose?: () => void;
    onPreviewFile?: (path: string) => void;
    onOpenInEditor?: (file: PreviewFile) => void;
    onSaveFile?: (payload: { path: string; content: string }) => Promise<void>;
}) {
    const { setTheme, theme } = useTheme()
    const { i18n, t } = useTranslation(['base']);
    const currentProject = useProjectStore((s) => s.currentProject);
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const setDataContextItems = useComposerStore((s) => s.setDataContextItems);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const sendMsg = chatActions.sendMsg;
    const [normalizedFile, setNormalizedFile] = useState<File | null>(null);
    const normalizedSourcePathRef = React.useRef<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [documentShareOpen, setDocumentShareOpen] = useState(false);
    const [imageAnnotateEnabled, setImageAnnotateEnabled] = useState(false);
    const [imagePresetSubmit, setImagePresetSubmit] = useState<{ presetKey: string; promptHint: string } | null>(null);
    const [imageAspectRatio, setImageAspectRatio] = useState(IMAGE_ASPECT_RATIO_DEFAULT_ID);

    const previewFilePath = (file as PreviewFile)?.path || '';
    const hasPath = previewFilePath.length > 0;
    const directUrl = (file as PreviewFile)?.url || '';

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
        const path = previewMeta?.path?.split('?')[0] || '';
        const ext = path.split('.').pop()?.toLowerCase() || '';
        const isHtml = ext === 'html' || ext === 'htm';
        const projectId = resolveProjectId(currentProject);
        if (isHtml && projectId !== null && path) {
            setWorkspacePreviewContext({ projectId, filePath: path });
        } else {
            setWorkspacePreviewContext(null);
        }
        return () => setWorkspacePreviewContext(null);
    }, [previewMeta?.path, currentProject?.id]);

    const isRemoteProject = currentProject?.backend === 'remote';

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
        if (!isRemoteProject) return null;
        if (!path || !isDocumentShareablePath(path)) return null;
        if (currentProject == null || typeof currentProject.id !== 'number') return null;
        return { projectId: currentProject.id, filePath: path };
    }, [previewMeta?.path, currentProject?.id, isRemoteProject]);

    const showEditButton = Boolean(
        isRemoteProject &&
        onOpenInEditor &&
        previewMeta &&
        isOnlyOfficeEditablePath(previewMeta.path || previewMeta.name)
    );

    const previewPathClean = previewMeta?.path?.split('?')[0] || '';
    const isSpreadsheet = isOnlyOfficeSpreadsheetPath(previewPathClean || previewMeta?.name || '');
    const isImagePreview = Boolean(previewPathClean && isImageFile(previewPathClean));
    // PDF annotations: only project PDFs (with a relative path) can write `comments/<path>.json`.
    const isPdfPreview = Boolean(
        previewPathClean
        && previewPathClean.toLowerCase().endsWith('.pdf')
        && !previewPathClean.startsWith('skills/'),
    );

    // Doc anchors: jump requests dispatched by file links in messages (`paper.pdf#p=12`),
    // claimed by the current preview path and passed to the viewer; already-open files
    // also receive new anchors.
    const [docAnchor, setDocAnchor] = useState<{ anchor: PreviewDocAnchor; seq: number } | null>(null);
    useEffect(() => {
        const path = normalizeAnchorPath(previewPathClean);
        if (!path) {
            setDocAnchor(null);
            return;
        }
        const pending = getPendingPreviewAnchor(path);
        setDocAnchor(pending ? { anchor: pending.anchor, seq: pending.seq } : null);
        const apply = (value: PendingPreviewAnchor | null) => {
            if (!value || value.path !== path) return;
            setDocAnchor({ anchor: value.anchor, seq: value.seq });
        };
        return subscribePreviewAnchor(apply);
    }, [previewPathClean]);
    // Clear pending anchors on close so reopening the same file from the sidebar doesn't jump again.
    useEffect(() => () => clearPendingPreviewAnchor(), []);

    const editorOnSave = useMemo(() => {
        if (!onSaveFile || !hasPath || !previewPathClean) return undefined;
        return (content: string) => onSaveFile({ path: previewPathClean, content });
    }, [onSaveFile, hasPath, previewPathClean]);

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

    const handleDocumentShare = useCallback(() => {
        if (!documentShareTarget || !isProjectOwner) return;
        setDocumentShareOpen(true);
    }, [documentShareTarget, isProjectOwner]);

    useEffect(() => {
        let cancelled = false;
        setError(null);
        const sourcePath = previewMeta?.path?.split('?')[0] || (file as File)?.name || '';
        const pathChanged = sourcePath !== normalizedSourcePathRef.current;
        if (pathChanged) {
            normalizedSourcePathRef.current = sourcePath;
            setNormalizedFile(null);
        }
        if ((file as PreviewFile)?.name?.endsWith('.wikigraph') || directUrl) {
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
    }, [file, previewMeta?.path, directUrl]);

    const isWikiGraph = (file as PreviewFile)?.name?.endsWith('.wikigraph');

    const handleAnalyzeSheet = useCallback(() => {
        const path = previewMeta?.path || '';
        if (!path) return;
        mergeDataContextItems([{
            type: 'file',
            data: { path, name: previewMeta?.name || path.split('/').pop() || path },
            hint: `The following project spreadsheet is being referenced: ${path}. You can read it using file tools and analyze its data.`
        }]);
        onClose?.();
    }, [previewMeta, mergeDataContextItems, onClose]);

    const filumoLocale = i18n.language?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US';

    const { openWithIcon, handleOpenDefault, showOpenWithMenu } = useOpenWithApps({
        projectId: currentProject?.id,
        isRemoteProject,
        hasPath,
        previewFilePath,
        file,
        normalizedFile,
        theme: theme === 'dark' ? 'dark' : 'light',
    });

    const previewToolbarActions = useMemo(() => {
        const actions: PreviewToolbarAction[] = [];
        const push = (
            id: 'sally-edit' | 'sally-share' | 'sally-openwith' | 'sally-analyze' | 'sally-close',
            label: string,
            icon: PreviewToolbarIcon,
            order: number,
            run: () => void,
        ) => {
            actions.push({
                id,
                label,
                kind: 'action',
                icon,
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
            push('sally-edit', 'Edit', createPreviewToolbarIcon('edit'), 70, () => onOpenInEditor(previewMeta));
        }
        if (isRemoteProject && isSpreadsheet && previewMeta?.path) {
            push('sally-analyze', 'Analyze', createPreviewToolbarIcon('analyze'), 60, () => handleAnalyzeSheet());
        }
        if (isRemoteProject) {
            if (documentShareTarget && isProjectOwner) {
                push('sally-share', 'Share', createPreviewToolbarIcon('share'), 80, () => handleDocumentShare());
            }
        } else if (onClose) {
            push('sally-openwith', 'Open with app', openWithIcon, 80, () => { void handleOpenDefault(); });
        }
        if (onClose) {
            push('sally-close', 'Close', createPreviewToolbarIcon('close'), 200, () => onClose());
        }
        return actions;
    }, [onClose, openWithIcon, handleOpenDefault, isRemoteProject, isSpreadsheet, documentShareTarget, isProjectOwner, handleDocumentShare, handleAnalyzeSheet, showEditButton, previewMeta, onOpenInEditor]);

    const inner = useMemo(() => {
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
                    Preview failed: {error}
                </div>
            );
        }

        if (!normalizedFile && !directUrl) {
            return (
                <div className="flex items-center justify-center h-full text-sm text-gray-400">
                    Loading...
                </div>
            );
        }

        const editablePath = previewPathClean || previewMeta?.name || '';
        if (isMarkdownFilePath(editablePath)) {
            return (
                <Suspense
                    fallback={(
                        <div className="flex items-center justify-center h-full text-sm text-gray-400">
                            Loading...
                        </div>
                    )}
                >
                    <MarkdownEditor
                        file={normalizedFile}
                        filePath={previewPathClean || undefined}
                        onSave={editorOnSave}
                        onClose={onClose}
                    />
                </Suspense>
            );
        }
        if (isPlainTextFilePath(editablePath)) {
            return (
                <TextEditor
                    file={normalizedFile}
                    onSave={editorOnSave}
                    onClose={onClose}
                />
            );
        }

        if (editablePath && isHtmlPath(editablePath)) {
            const htmlWorkspace = resolveHtmlWorkspacePreview(currentProject, previewPathClean || editablePath);
            if (htmlWorkspace) {
                return (
                    <HtmlWorkspacePreviewPanel
                        projectId={htmlWorkspace.projectId}
                        filePath={htmlWorkspace.filePath}
                        sourceId={htmlWorkspace.sourceId}
                        fileName={previewMeta?.name}
                        toolbarActions={previewToolbarActions}
                        theme={theme === 'dark' ? 'dark' : 'light'}
                        enableAnnotate
                    />
                );
            }
            return (
                <HtmlSandboxPreviewPanel
                    file={normalizedFile}
                    fileName={previewMeta?.name}
                    toolbarActions={previewToolbarActions}
                />
            );
        }

        const viewer = (
            <Suspense
                fallback={(
                    <div className="flex items-center justify-center h-full text-sm text-gray-400">
                        Loading...
                    </div>
                )}
            >
                <FileViewerPreviewPanel
                    file={normalizedFile ?? undefined}
                    url={directUrl || undefined}
                    fileName={previewMeta?.name}
                    theme={theme === 'dark' ? 'dark' : 'light'}
                    locale={filumoLocale as 'zh-CN' | 'en-US'}
                    toolbarActions={previewToolbarActions}
                    imagePreviewHost={isImagePreview}
                    anchor={docAnchor?.anchor}
                    anchorSeq={docAnchor?.seq}
                    docCommentPath={isPdfPreview ? previewPathClean : undefined}
                />
            </Suspense>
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
        directUrl,
        theme,
        file,
        onPreviewFile,
        onClose,
        previewToolbarActions,
        filumoLocale,
        previewMeta,
        previewPathClean,
        isWikiGraph,
        isImagePreview,
        imageAnnotateEnabled,
        imagePresetSubmit,
        imageAspectRatio,
        currentProject,
        currentProject?.id,
        dataContextItems,
        editorOnSave,
        handleImagePreset,
        handleImageAspectRatioChange,
        handleImageSend,
        imageSendReady,
        docAnchor,
    ]);

    // Content still loading (placeholder set by openPreview): show the panel
    // shell instantly so slow reads still give immediate visual feedback.
    if ((file as PreviewFile)?.loading && previewMeta) {
        return (
            <div className="h-full w-full relative border-r border-gray-200 dark:border-border">
                <PreviewLoading name={previewMeta.name} onClose={onClose} />
            </div>
        );
    }

    return (
        <div className="h-full w-full relative border-r border-gray-200 dark:border-border" data-selection-toolbar="">
            <div className="flex flex-col h-full overflow-hidden">
                <style jsx>{`
                    :global(.filumo-preview-host) {
                        height: 100%;
                    }
                `}</style>
                {inner}
            </div>

            {isRemoteProject && documentShareTarget && previewMeta && isProjectOwner && (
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
