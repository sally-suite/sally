import { FileViewer } from "@open-file-viewer/react";
import { imagePlugin, pdfPlugin, officePlugin, textPlugin } from "@open-file-viewer/core";
import "@open-file-viewer/core/style.css";
// import pdfWorkerSrc from "pdfjs-dist/build/pdf.worker.mjs?url";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { X, ExternalLink, Loader2 } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { cn } from "chat-list/lib/utils";
import { useTheme } from "../theme-provider";
import useChatState from 'chat-list/hook/useChatState';
import api from '@api/index';
import { markdownPlugin } from "./markdown-plugin";
import { htmlPlugin } from "./html-plugin";
import ExcelRenderer from "./renderers/excel-renderer";
import WikiGraphPreview from "./wiki-graph-preview";
import type { PreviewFile } from "./types";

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

export function AttachmentPreview({ file, onClose, onPreviewFile }: { file: File | PreviewFile; onClose?: () => void; onPreviewFile?: (path: string) => void }) {
    const { setTheme, theme } = useTheme()
    const { currentProject } = useChatState() as any;
    const [normalizedFile, setNormalizedFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);

    // "用其他应用打开" 下拉菜单状态
    const [menuOpen, setMenuOpen] = useState(false);
    const [appsLoading, setAppsLoading] = useState(false);
    const [appsError, setAppsError] = useState<string | null>(null);
    const [openableApps, setOpenableApps] = useState<{ id: string; name: string; path: string; isDefault?: boolean }[]>([]);
    const tempPathRef = React.useRef<string | null>(null);

    const previewFilePath = (file as PreviewFile)?.path || '';
    const hasPath = previewFilePath.length > 0;

    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 650;
        }
        return 650;
    });
    const [isDragging, setIsDragging] = useState(false);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
        const startX = e.clientX;
        const startWidth = panelWidth;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            // Right-edge drag: moving right expands, moving left shrinks
            const newWidth = Math.max(PANEL_MIN_WIDTH, Math.min(PANEL_MAX_WIDTH, startWidth + (moveEvent.clientX - startX)));
            setPanelWidth(newWidth);
            localStorage.setItem(STORAGE_KEY, String(newWidth));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }, [panelWidth]);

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

    const loadOpenableApps = useCallback(async () => {
        const projectId = currentProject?.id;
        if (projectId === undefined || projectId === null) {
            setAppsError('当前项目不可用，无法获取应用列表');
            return;
        }
        setAppsLoading(true);
        setOpenableApps([]);
        setAppsError(null);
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
                const apps = res.apps.filter((app: any) => {
                    const key = String(app?.name || '').toLowerCase();
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
                setOpenableApps(apps);
            }
        } catch (err) {
            console.error('[AttachmentPreview] failed to list openable apps:', err);
            setOpenableApps([]);
            setAppsError(String(err?.message || err || '获取应用列表失败'));
        } finally {
            setAppsLoading(false);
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

    const inner = useMemo(() => {
        // Wiki 知识图谱虚拟预览（.wikigraph）：不走文件管线，直接渲染图谱组件
        if (isWikiGraph) {
            return <WikiGraphPreview file={file as PreviewFile} onSelectPage={onPreviewFile} />;
        }

        // Excel 类文件：React 组件渲染（可访问 ChatContext，选区写入聊天上下文）
        if (isExcelFile(file)) {
            return <ExcelRenderer file={file as File} />;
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
                toolbar
                theme={theme==='dark'?'dark':'light'}
                plugins={plugins}
            />
        );
    }, [error, normalizedFile, theme, file, onPreviewFile]);

    return (
        <div
            className={cn(
                'h-full flex-shrink-0 relative border-r border-gray-200 dark:border-slate-800',
                !isDragging && 'transition-[width] duration-200'
            )}
            style={{ width: `${panelWidth}px` }}
        >
            {/* Right resize handle */}
            <div
                onMouseDown={handleMouseDown}
                className="absolute top-0 -right-[4px] w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30"
            />

            {/* Top-right actions (above FileViewer toolbar): open-with menu + close */}
            {onClose && (
                <div className="absolute top-[10px] right-2 z-40 flex items-center gap-1">
                    <DropdownMenu
                        open={menuOpen}
                        onOpenChange={(open) => {
                            setMenuOpen(open);
                            if (open) loadOpenableApps();
                        }}
                    >
                        <DropdownMenuTrigger asChild>
                            <button
                                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
                                title="Open with another app"
                            >
                                {appsLoading
                                    ? <Loader2 className="h-4 w-4 animate-spin" />
                                    : <ExternalLink className="h-4 w-4" />}
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto min-w-48">
                            {appsError && (
                                <div className="px-2 py-1.5 text-xs text-red-400 max-w-56 break-words">
                                    {appsError}
                                </div>
                            )}
                            {!appsError && openableApps.length === 0 && !appsLoading && (
                                <div className="px-2 py-1.5 text-xs text-gray-400 dark:text-slate-500">
                                    No other apps available to open this file.
                                </div>
                            )}
                            {openableApps.map((app) => (
                                <DropdownMenuItem
                                    key={app.id || '__default__'}
                                    onSelect={() => handleOpenWith(app)}
                                    className="cursor-pointer"
                                >
                                    {app.name}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <button
                        onClick={onClose}
                        className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
                        title="Close Preview"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            )}

            <div className="flex flex-col h-full overflow-hidden">
                {inner}
            </div>
        </div>
    );
}

export default AttachmentPreview;
