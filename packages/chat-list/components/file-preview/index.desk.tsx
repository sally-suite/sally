import { DocumentViewer, type ToolbarAction, type ToolbarIcon } from "@filumo/react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "chat-list/lib/utils";
import { useTheme } from "../theme-provider";
import useChatState from 'chat-list/hook/useChatState';
import api from '@api/index';
import { getOfvLucideActionIcon } from './lucide-to-ofv';
import { filumoPreviewPlugins, setMarkdownPreviewPath } from "./filumo-markdown-plugin";
import WikiGraphPreview from "./wiki-graph-preview";
import HtmlWorkspacePreviewPanel from "./html-workspace-preview-panel";
import { setWorkspacePreviewContext } from "./preview-workspace-context";
import {
    isDocumentShareablePath,
    isOnlyOfficeEditablePath,
    isOnlyOfficeSpreadsheetPath,
} from "chat-list/utils/onlyoffice-editable";
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { useColResizeDrag } from 'chat-list/hook/useColResizeDrag';
import type { PreviewFile } from "./types";
import { isImageFile } from 'chat-list/components/file-list-viewer/image-preview';
import ImagePreviewActionBar from './image-preview-action-bar';
import ImagePreviewAnnotator from './image-preview-annotator';
import { IMAGE_ASPECT_RATIO_DEFAULT_ID } from 'chat-list/config/image-aspect-ratios';
import { replaceImageAspectRatioItems } from 'chat-list/utils/image-context';
import type { ImageAnnotationData, ImageAspectRatioData } from 'chat-list/types/context-image';
import { v4 as uuidv4 } from 'uuid';

function isHtmlPath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'html' || ext === 'htm';
}

const PANEL_MIN_WIDTH = 350;
const PANEL_MAX_WIDTH = 850;
const STORAGE_KEY = 'sally-attachment-preview-width';

function filumoToolbarIcon(id: 'share' | 'edit' | 'close' | 'openwith' | 'analyze'): ToolbarIcon {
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

const blobToBase64 = async (blob: Blob): Promise<string> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)) as unknown as number[]);
    }
    return btoa(binary);
};

export function AttachmentPreview({ file, onClose, onPreviewFile, onOpenInEditor }: { file: File | PreviewFile; onClose?: () => void; onPreviewFile?: (path: string) => void; onOpenInEditor?: (file: PreviewFile) => void }) {
    const { setTheme, theme } = useTheme()
    const { i18n, t } = useTranslation(['base']);
    const {
        currentProject,
        mergeDataContextItems,
        dataContextItems,
        setDataContextItems,
        sendMsg,
    } = useChatState() as any;
    const [normalizedFile, setNormalizedFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [documentShareOpen, setDocumentShareOpen] = useState(false);
    const [imageAnnotateEnabled, setImageAnnotateEnabled] = useState(false);
    const [imagePresetSubmit, setImagePresetSubmit] = useState<{ presetKey: string; promptHint: string } | null>(null);
    const [imageAspectRatio, setImageAspectRatio] = useState(IMAGE_ASPECT_RATIO_DEFAULT_ID);

    type OpenableApp = { id: string; name: string; path: string; isDefault?: boolean };
    const tempPathRef = React.useRef<string | null>(null);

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

    // HTML 项目内预览：注册 workspace 上下文，html 插件以静态站点方式渲染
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

    const htmlWorkspacePath = useMemo(() => {
        const path = previewMeta?.path?.split('?')[0] || '';
        if (!path || !isHtmlPath(path)) return null;
        if (currentProject == null || typeof currentProject.id !== 'number') return null;
        return { projectId: currentProject.id, filePath: path, sourceId: currentProject.sourceId };
    }, [previewMeta?.path, currentProject?.id, currentProject?.sourceId]);

    // ─── 云端项目（backend === 'remote'）预览工具栏 ─────────────
    // 本机应用列表（fileApps/fileOpenWith）是本地 desk server 端点，
    // 企业服务端没有对应实现，云端项目改用企业版分享工具栏。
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

    // OnlyOffice 可编辑文档：显示 Edit 按钮（云端项目在系统浏览器中打开编辑器）
    const showEditButton = Boolean(
        onOpenInEditor &&
        previewMeta &&
        isOnlyOfficeEditablePath(previewMeta.path || previewMeta.name)
    );

    const previewPathClean = previewMeta?.path?.split('?')[0] || '';
    const isSpreadsheet = isOnlyOfficeSpreadsheetPath(previewPathClean || previewMeta?.name || '');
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

    const handleDocumentShare = useCallback(() => {
        if (!documentShareTarget || !isProjectOwner) return;
        setDocumentShareOpen(true);
    }, [documentShareTarget, isProjectOwner]);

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

    useEffect(() => {
        let cancelled = false;
        setNormalizedFile(null);
        setError(null);
        // Wiki 知识图谱虚拟预览：不需要真实文件内容，跳过 normalize
        if ((file as PreviewFile)?.name?.endsWith('.wikigraph')) {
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
    }, [file]);

    const isWikiGraph = (file as PreviewFile)?.name?.endsWith('.wikigraph');

    const fetchOpenableApps = useCallback(async (): Promise<{ apps: OpenableApp[]; error: string | null }> => {
        const projectId = currentProject?.id;
        if (projectId === undefined || projectId === null) {
            return { apps: [], error: '当前项目不可用，无法获取应用列表' };
        }
        try {
            let res: any;
            if (hasPath) {
                res = await api.fileApps({ projectId, filePath: previewFilePath });
            } else {
                const source = (normalizedFile || (file as File)) as File;
                if (!source || typeof source.arrayBuffer !== 'function') return;
                const contentBase64 = await blobToBase64(source);
                res = await api.fileApps({ projectId, fileName: source.name, contentBase64 });
                if (res?.tempPath) tempPathRef.current = res.tempPath;
            }
            // interceptFetch 在 code==0 时直接返回 data 字段，这里 res 即 { apps, tempPath }
            if (res && Array.isArray(res.apps)) {
                // 按名称去重（系统可能同时返回 bundle id 与路径重复项）
                const seen = new Set<string>();
                const apps: OpenableApp[] = res.apps.filter((app: any) => {
                    const key = String(app?.name || '').toLowerCase();
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
                return { apps, error: null };
            }
            return { apps: [], error: null };
        } catch (err) {
            console.error('[AttachmentPreview] failed to list openable apps:', err);
            return { apps: [], error: String(err?.message || err || '获取应用列表失败') };
        }
    }, [currentProject?.id, hasPath, previewFilePath, normalizedFile, file]);

    const handleOpenWith = useCallback(async (app: { id: string }) => {
        const projectId = currentProject?.id;
        if (projectId === undefined || projectId === null) return;
        try {
            await api.fileOpenWith({
                projectId,
                filePath: hasPath ? previewFilePath : undefined,
                tempPath: hasPath ? undefined : (tempPathRef.current || undefined),
                appId: app.id || undefined,
            });
        } catch (err) {
            console.error('[AttachmentPreview] failed to open file with app:', err);
        }
    }, [currentProject?.id, hasPath, previewFilePath]);

    // 「分析」：把表格文件写入聊天上下文并关闭预览，让 AI 分析（云端项目）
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

    // 「用其他应用打开」浮层菜单：锚定在 ofv 工具栏下方右侧（替代旧的绝对定位按钮组）
    const showOpenWithMenu = useCallback(async () => {
        const { apps, error } = await fetchOpenableApps();
        document.querySelectorAll('.sally-openwith-menu').forEach((el) => el.remove());

        const menu = document.createElement('div');
        menu.className = 'sally-openwith-menu';
        const dark = theme === 'dark';
        menu.style.cssText =
            'position:fixed;z-index:100000;min-width:180px;max-height:280px;overflow-y:auto;' +
            `background:${dark ? '#1e293b' : '#ffffff'};` +
            `border:1px solid ${dark ? '#334155' : '#e5e7eb'};border-radius:8px;` +
            'box-shadow:0 8px 24px rgba(0,0,0,.18);padding:4px 0;' +
            `color:${dark ? '#cbd5e1' : '#374151'};font-size:13px;`;

        const closeMenu = () => {
            menu.remove();
            document.removeEventListener('mousedown', onOutside, true);
        };
        const onOutside = (e: MouseEvent) => {
            if (!menu.contains(e.target as Node)) closeMenu();
        };

        const addItem = (label: string, onClick?: () => void, isError = false) => {
            const item = document.createElement('div');
            item.textContent = label;
            item.style.cssText =
                'padding:6px 12px;cursor:' + (onClick ? 'pointer' : 'default') +
                ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px;' +
                (isError ? 'color:#f87171;' : '');
            if (onClick) {
                item.addEventListener('mouseenter', () => { item.style.background = dark ? '#334155' : '#f3f4f6'; });
                item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
                item.addEventListener('click', () => { closeMenu(); onClick(); });
            }
            menu.append(item);
        };

        if (error) {
            addItem(error, undefined, true);
        } else if (apps.length === 0) {
            addItem('No other apps available to open this file.');
        } else {
            apps.forEach((app) => addItem(app.name, () => { void handleOpenWith(app); }));
        }

        document.body.append(menu);
        const toolbar = document.querySelector('.filumo-toolbar') as HTMLElement | null;
        if (toolbar) {
            const rect = toolbar.getBoundingClientRect();
            menu.style.top = `${rect.bottom + 4}px`;
            menu.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
        } else {
            menu.style.top = '48px';
            menu.style.right = '8px';
        }
        document.addEventListener('mousedown', onOutside, true);
    }, [fetchOpenableApps, handleOpenWith, theme]);

    const filumoLocale = i18n.language?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US';
    const filumoOptions = useMemo(() => {
        const actions: ToolbarAction[] = [];
        const push = (
            id: 'sally-edit' | 'sally-share' | 'sally-openwith' | 'sally-analyze' | 'sally-close',
            label: string,
            icon: 'edit' | 'share' | 'openwith' | 'analyze' | 'close',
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
            push('sally-edit', 'Edit', 'edit', 70, () => onOpenInEditor(previewMeta));
        }
        if (isRemoteProject && isSpreadsheet && previewMeta?.path) {
            push('sally-analyze', 'Analyze', 'analyze', 60, () => handleAnalyzeSheet());
        }
        if (isRemoteProject) {
            if (documentShareTarget && isProjectOwner) {
                push('sally-share', 'Share', 'share', 80, () => handleDocumentShare());
            }
        } else if (onClose) {
            push('sally-openwith', 'Open with another app', 'openwith', 80, () => { void showOpenWithMenu(); });
        }
        if (onClose) {
            push('sally-close', 'Close', 'close', 200, () => onClose());
        }
        return {
            height: '100%',
            theme: theme === 'dark' ? 'dark' as const : 'light' as const,
            locale: filumoLocale as 'zh-CN' | 'en-US',
            toolbar: true,
            toolbarVisibility: { open: false },
            toolbarActions: actions,
        };
    }, [onClose, showOpenWithMenu, isRemoteProject, isSpreadsheet, documentShareTarget, isProjectOwner, handleDocumentShare, handleAnalyzeSheet, showEditButton, previewMeta, onOpenInEditor, theme, filumoLocale]);

    const inner = useMemo(() => {
        // 项目内 HTML：静态站点式预览（workspace iframe，相对资源可加载）
        if (htmlWorkspacePath) {
            return (
                <HtmlWorkspacePreviewPanel
                    projectId={htmlWorkspacePath.projectId}
                    filePath={htmlWorkspacePath.filePath}
                    sourceId={htmlWorkspacePath.sourceId}
                    fileName={previewMeta?.name}
                    toolbarActions={filumoOptions.toolbarActions}
                    theme={theme === 'dark' ? 'dark' : 'light'}
                    enableAnnotate
                />
            );
        }

        // Wiki 知识图谱虚拟预览（.wikigraph）：不走文件管线，直接渲染图谱组件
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

        if (!normalizedFile) {
            return (
                <div className="flex items-center justify-center h-full text-sm text-gray-400">
                    Loading...
                </div>
            );
        }

        const viewer = (
            <DocumentViewer
                className={cn(
                    'filumo-preview-host h-full min-h-0 flex-1',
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
        onPreviewFile,
        onClose,
        htmlWorkspacePath,
        filumoOptions,
        previewMeta,
        isWikiGraph,
        isImagePreview,
        imageAnnotateEnabled,
        imagePresetSubmit,
        imageAspectRatio,
        currentProject?.id,
        dataContextItems,
        handleImagePreset,
        handleImageAspectRatioChange,
        handleImageSend,
        imageSendReady,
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
