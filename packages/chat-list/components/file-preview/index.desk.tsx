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
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { X } from 'lucide-react';
import { cn } from "chat-list/lib/utils";
import { useTheme } from "../theme-provider";
import useChatState from 'chat-list/hook/useChatState';
import api from '@api/index';
import { getOfvLucideActionIcon, getOfvLucideToolbarIcons } from './lucide-to-ofv';
import { markdownPlugin } from "./markdown-plugin";
import { htmlPlugin } from "./html-plugin";
import ExcelRenderer from "./renderers/excel-renderer";
import WikiGraphPreview from "./wiki-graph-preview";
import HtmlWorkspacePreview from "./html-workspace-preview";
import { setWorkspacePreviewContext } from "./preview-workspace-context";
import { canAccessIframeDom } from "chat-list/utils/workspace-file-url";
import {
    canEmbedOnlyOfficePreview,
    isDocumentShareablePath,
    isOnlyOfficeEditablePath,
    isOnlyOfficeSpreadsheetPath,
} from "chat-list/utils/onlyoffice-editable";
import OnlyOfficeWorkspacePreview from "./onlyoffice-workspace-preview";
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { useColResizeDrag } from 'chat-list/hook/useColResizeDrag';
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
    // Excel (.xlsx/.xls/.csv 等) 不走 ofv 插件，由下面的 ExcelRenderer React 组件渲染，
    // 以便访问 ChatContext（选区写入聊天上下文）
    imagePlugin(),
    textPlugin(),
      pdfPlugin({ workerSrc: '/lib/pdfjs/pdf.worker.mjs' }),
    officePlugin()
];

/** Excel 类扩展名：由 ExcelRenderer（React 组件）接管，不走 ofv 插件管线 */
const EXCEL_EXTENSIONS = ['.xlsx', '.xlsm', '.xlsb', '.xls', '.csv'];
const isExcelFile = (f: File | null | undefined): boolean => {
    const name = f?.name?.toLowerCase() || '';
    return EXCEL_EXTENSIONS.some(ext => name.endsWith(ext));
};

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
    const { currentProject, mergeDataContextItems } = useChatState() as any;
    const [normalizedFile, setNormalizedFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [documentShareOpen, setDocumentShareOpen] = useState(false);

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
        return { projectId: currentProject.id, filePath: path };
    }, [previewMeta?.path, currentProject?.id]);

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
    const onlyOfficeEmbedPreview = canEmbedOnlyOfficePreview(
        previewPathClean,
        currentProject?.id,
        isRemoteProject,
    );

    const ooWorkspacePreview = useMemo(() => {
        if (!onlyOfficeEmbedPreview || !previewMeta || currentProject == null) return null;
        if (typeof currentProject.id !== 'number') return null;
        return { projectId: currentProject.id, filePath: previewPathClean };
    }, [onlyOfficeEmbedPreview, previewMeta, currentProject, previewPathClean]);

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
        if (onlyOfficeEmbedPreview) {
            setNormalizedFile(null);
            setError(null);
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
    }, [file, onlyOfficeEmbedPreview]);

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

    // 「打开」：用系统默认本地应用打开（Excel 预览头部按钮，本地项目）
    const handleOpenDefaultApp = useCallback(async () => {
        if (!hasPath && !tempPathRef.current) {
            // 无 path 的临时预览文件：先走一次应用列表接口获取 tempPath（与 open-with 菜单一致）
            const { error } = await fetchOpenableApps();
            if (error) return;
        }
        await handleOpenWith({ id: '' });
    }, [fetchOpenableApps, handleOpenWith, hasPath]);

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
        const toolbar = document.querySelector('.ofv-toolbar') as HTMLElement | null;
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

    const fileViewerToolbar = useMemo((): boolean | PreviewToolbarOptions => {
        const icons = getOfvLucideToolbarIcons();
        const actions: PreviewToolbarCustomAction[] = [];
        // OnlyOffice 可编辑文档：Edit 按钮（云端项目 → 系统浏览器编辑；本地项目 → 走 editorTabs）
        if (showEditButton && previewMeta && onOpenInEditor) {
            actions.push({
                id: 'sally-edit',
                label: 'Edit',
                title: 'Edit in OnlyOffice',
                icon: getOfvLucideActionIcon('edit'),
                className: 'ofv-toolbar-icon-button',
                order: 7,
                onClick: () => onOpenInEditor(previewMeta),
            });
        }
        // 云端项目：分享按钮（OnlyOffice 可编辑/HTML 文档）；本机应用打开不可用
        if (isRemoteProject) {
            if (documentShareTarget && isProjectOwner) {
                actions.push({
                    id: 'sally-share',
                    label: 'Share',
                    title: 'Share',
                    icon: getOfvLucideActionIcon('share'),
                    className: 'ofv-toolbar-icon-button',
                    order: 8,
                    onClick: () => handleDocumentShare(),
                });
            }
        } else if (onClose) {
            actions.push({
                id: 'sally-openwith',
                label: 'Open with another app',
                title: 'Open with another app',
                icon: getOfvLucideActionIcon('openwith'),
                className: 'ofv-toolbar-icon-button',
                order: 8,
                onClick: () => { void showOpenWithMenu(); },
            });
        }
        if (onClose) {
            actions.push({
                id: 'sally-close',
                label: 'Close',
                title: 'Close Preview',
                icon: getOfvLucideActionIcon('close'),
                className: 'ofv-toolbar-icon-button',
                order: 20,
                onClick: () => onClose(),
            });
        }
        const order: PreviewToolbarOptions['order'] = [
            'zoom-out',
            'zoom-in',
            'zoom-reset',
            'rotate-left',
            'rotate-right',
            'download',
            'fullscreen',
            'print',
            'search',
        ];
        if (showEditButton) order.push('sally-edit');
        if (!isRemoteProject) order.push('sally-openwith');
        if (isRemoteProject && documentShareTarget && isProjectOwner) order.push('sally-share');
        order.push('sally-close');
        return {
            zoom: true,
            rotate: true,
            download: true,
            fullscreen: true,
            print: true,
            search: true,
            icons,
            order,
            actions,
        };
    }, [onClose, showOpenWithMenu, isRemoteProject, documentShareTarget, isProjectOwner, handleDocumentShare, showEditButton, previewMeta, onOpenInEditor]);

    const inner = useMemo(() => {
        // 项目内 HTML：静态站点式预览（workspace iframe，相对资源可加载）
        if (htmlWorkspacePath) {
            return (
                <HtmlWorkspacePreview
                    projectId={htmlWorkspacePath.projectId}
                    filePath={htmlWorkspacePath.filePath}
                    // 元素标注需要同源 iframe DOM 访问；远程项目跨源，禁用
                    enableAnnotate={canAccessIframeDom()}
                    // 云端项目：分享 + OnlyOffice 编辑 + 关闭按钮。
                    // 不传任何 action 时 HtmlWorkspacePreview 的 toolbarVisible 为 false，
                    // remote 项目跨源 enableAnnotate=false，导致整个工具栏消失。
                    showShare={isRemoteProject && Boolean(documentShareTarget) && isProjectOwner}
                    onShare={handleDocumentShare}
                    showEdit={showEditButton && isRemoteProject}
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
                    showShare={isRemoteProject && Boolean(documentShareTarget) && isProjectOwner}
                    onShare={handleDocumentShare}
                    showEdit={showEditButton && isRemoteProject}
                    onOpenInEditor={
                        showEditButton && previewMeta && onOpenInEditor
                            ? () => onOpenInEditor(previewMeta)
                            : undefined
                    }
                    showAnalyze={
                        isRemoteProject
                        && Boolean(previewMeta?.path)
                        && isOnlyOfficeSpreadsheetPath(previewMeta.path || previewMeta.name)
                    }
                    onAnalyze={handleAnalyzeSheet}
                    onClose={onClose}
                />
            );
        }

        // Wiki 知识图谱虚拟预览（.wikigraph）：不走文件管线，直接渲染图谱组件
        if (isWikiGraph) {
            return <WikiGraphPreview file={file as PreviewFile} onSelectPage={onPreviewFile} />;
        }

        // Excel 类文件：React 组件渲染（可访问 ChatContext，选区写入聊天上下文）
        if (isExcelFile(file) && !onlyOfficeEmbedPreview) {
            return (
                <ExcelRenderer
                    file={file as File}
                    onClose={onClose}
                    // 本地项目：「打开」用系统默认本地应用
                    showOpenWithApp={!isRemoteProject}
                    onOpenWithApp={() => { void handleOpenDefaultApp(); }}
                    // 云端项目：「分析」写入聊天上下文 + 「分享」+ 「编辑」OnlyOffice
                    showAnalyze={isRemoteProject && Boolean(previewMeta?.path)}
                    onAnalyze={handleAnalyzeSheet}
                    showShare={isRemoteProject && Boolean(documentShareTarget) && isProjectOwner}
                    onShare={handleDocumentShare}
                    showEdit={showEditButton && isRemoteProject}
                    onOpenInEditor={
                        showEditButton && previewMeta && onOpenInEditor
                            ? () => onOpenInEditor(previewMeta)
                            : undefined
                    }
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
    }, [error, normalizedFile, theme, file, onPreviewFile, htmlWorkspacePath, ooWorkspacePreview, onlyOfficeEmbedPreview, fileViewerToolbar, isRemoteProject, previewMeta, showEditButton, onOpenInEditor, handleOpenDefaultApp, handleAnalyzeSheet, documentShareTarget, isProjectOwner, handleDocumentShare]);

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

            {/* .wikigraph 虚拟预览不走 FileViewer，保留一个关闭按钮 */}
            {onClose && isWikiGraph && (
                <button
                    onClick={onClose}
                    className="absolute top-2 right-2 z-40 p-1 rounded bg-white/80 dark:bg-slate-900/80 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
                    title="Close Preview"
                >
                    <X className="h-4 w-4" />
                </button>
            )}

            <div className="flex flex-col h-full overflow-hidden">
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
