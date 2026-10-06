import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'chat-list/components/theme-provider';
import { readSourceBytes, buildWorkbookData } from '../excel-plugin';

/** 超过该大小的文件不做网格预览 */
const MAX_PREVIEW_BYTES = 50 * 1024 * 1024;
/** 选区值写入上下文的最大单元格数量，防止大选区撑爆 token */
const MAX_CONTEXT_CELLS = 2000;

/** 0 基列号 → A1 列字母（0 -> A） */
function columnToLetter(col: number): string {
    let s = '';
    let c = col;
    while (c >= 0) {
        s = String.fromCharCode((c % 26) + 65) + s;
        c = Math.floor(c / 26) - 1;
    }
    return s;
}

/** 0 基 IRange → A1 记法（含 sheet 前缀），如 Sheet1!A1:C10 */
function rangeToA1(sheetName: string, range: {
    startRow: number; startColumn: number; endRow: number; endColumn: number;
}): string {
    const c1 = columnToLetter(range.startColumn);
    const c2 = columnToLetter(range.endColumn);
    return `${sheetName}!${c1}${range.startRow + 1}:${c2}${range.endRow + 1}`;
}

interface ExcelRendererProps {
    /** 已做二进制规范化的 File（由宿主 normalizeBinaryFile 处理过） */
    file: File;
    className?: string;
}

/**
 * 将宿主传入的 file 解析为二进制。
 * 宿主可能传真正的 File/Blob，也可能传 PreviewFile 普通对象
 * （{ name, path, content, blobUrl? }，content 为 data URL/base64 文本）。
 */
async function resolveExcelBytes(file: any): Promise<ArrayBuffer> {
    // 真正的 File/Blob
    if (typeof Blob !== 'undefined' && file instanceof Blob) {
        return await file.arrayBuffer();
    }
    if (file instanceof ArrayBuffer) {
        return file;
    }
    // PreviewFile 对象：优先 blobUrl（浏览器可直接 fetch），其次 content
    const url: string | undefined = file?.blobUrl || file?.source;
    if (typeof url === 'string' && url) {
        return await readSourceBytes(url);
    }
    const content: string | undefined = file?.content;
    if (typeof content === 'string' && content) {
        // data URL / blob URL / http URL：直接 fetch
        if (/^(data:|blob:|https?:)/i.test(content)) {
            return await readSourceBytes(content);
        }
        // 纯 base64 文本：解码为二进制（File 被字符串化构造的情况）
        try {
            const binary = atob(content.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, ''));
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }
            return bytes.buffer;
        } catch (e) {
            // 不是合法 base64：当作纯文本（如 CSV 文本内容）按 UTF-8 编码
            return new TextEncoder().encode(content).buffer as ArrayBuffer;
        }
    }
    throw new Error('Unsupported preview source for excel file');
}

/**
 * Excel 预览 React 组件（Univer 渲染，只读）。
 *
 * 相比之前的 open-file-viewer 插件方式：
 * - 组件挂在 ChatProvider 内，可直接通过 useChatState() 访问应用状态；
 * - 用户在预览表格中选择区域后，自动把选区地址 + 单元格值写入
 *   dataContextItems（type: 'sheet_range'），聊天输入框的
 *   <InputContext/> 会显示对应上下文 chip；
 * - 主题来自 useTheme()，不再依赖 DOM class 探测。
 */
export default function ExcelRenderer({ file, className }: ExcelRendererProps) {
    const { setDataContextItems, removeDataContextItemByType } = useChatState();
    const { theme } = useTheme();
    const { i18n } = useTranslation();
    const isDark = theme === 'dark';
    // 与系统多语言联动：中文显示中文，其他语言一律英文
    const univerLocale: 'zh-CN' | 'en-US' = i18n.resolvedLanguage?.startsWith('zh') ? 'zh-CN' : 'en-US';

    const hostRef = useRef<HTMLDivElement>(null);
    const univerAPIRef = useRef<any>(null);
    const univerDisposeRef = useRef<() => void>(() => { });
    const univerReadOnlyRef = useRef<Array<{ dispose?: () => void } | undefined>>([]);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    // 引用最新的回调，避免 Univer 事件持有过期闭包
    const setDataRef = useRef(setDataContextItems);
    setDataRef.current = setDataContextItems;

    useEffect(() => {
        const host = hostRef.current;
        if (!host) return;

        let disposed = false;
        const container = document.createElement('div');
        container.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;background:transparent;';
        host.append(container);

        /**
         * Univer 弹层（公式下拉提示、右键菜单）是 position: fixed + 视口坐标定位，
         * 而外层容器的 container-type 会使 fixed 后代以其为包含块，导致弹层错位。
         * 这里关闭该容器的 container-type，让弹层回到真正的视口坐标系（卸载时移除）。
         */
        const FIX_STYLE_ID = 'ofv-excel-fixed-popup-fix';
        const injectContainerFix = () => {
            if (!document.getElementById(FIX_STYLE_ID)) {
                const style = document.createElement('style');
                style.id = FIX_STYLE_ID;
                style.textContent = '.ofv-viewport { container-type: normal !important; }';
                document.head.appendChild(style);
            }
        };
        const removeContainerFix = () => {
            document.getElementById(FIX_STYLE_ID)?.remove();
        };

        (async () => {
            try {
                const bytes = await resolveExcelBytes(file);
                if (disposed) return;

                if (bytes.byteLength > MAX_PREVIEW_BYTES) {
                    throw new Error('文件过大，无法进行表格预览，请下载后查看');
                }

                const workbookData = await buildWorkbookData(bytes, file.name);
                if (disposed) return;

                // 动态加载 Univer，避免其体积进入主包（语言包按当前系统语言加载）
                const [univerMod, presetMod, localeModule] = await Promise.all([
                    import('@univerjs/presets'),
                    import('@univerjs/preset-sheets-core'),
                    univerLocale === 'zh-CN'
                        ? import('@univerjs/preset-sheets-core/locales/zh-CN')
                        : import('@univerjs/preset-sheets-core/locales/en-US')
                ]);
                const { createUniver, LocaleType, mergeLocales, defaultTheme, darkBlueTheme } = univerMod as any;
                const { UniverSheetsCorePreset } = presetMod as any;
                if (disposed) return;

                // 动态 import 拿到的是模块命名空间 { default: {...} }，需取 .default 得到平铺的语言表，
                // 否则 mergeLocales 收到 { default: ... } 结构，所有菜单会回退显示 i18n key
                const locale = (localeModule as any)?.default ?? localeModule;

                const { univerAPI } = createUniver({
                    locale: univerLocale === 'zh-CN' ? LocaleType.ZH_CN : LocaleType.EN_US,
                    locales: {
                        ...(univerLocale === 'zh-CN'
                            ? { [LocaleType.ZH_CN]: mergeLocales(locale) }
                            : { [LocaleType.EN_US]: mergeLocales(locale) })
                    },
                    theme: isDark ? darkBlueTheme : defaultTheme,
                    // 不传 workerURL：公式引擎运行在主线程（只渲染缓存值，无重算开销）
                    presets: [
                        UniverSheetsCorePreset({
                            container,
                            // 纯预览：隐藏 Univer 顶部菜单/工具栏/编辑栏，由组件自带文件名头部；
                            // footer 保留底部 sheet 标签与缩放条
                            header: false,
                            toolbar: false,
                            formulaBar: false,
                            footer: true,
                            contextMenu: true
                        })
                    ]
                });
                if (disposed) {
                    univerAPI.dispose();
                    return;
                }
                univerAPIRef.current = univerAPI;

                const workbook: any = univerAPI.createWorkbook(workbookData);
                // 只读预览，不修改原文件
                try {
                    workbook?.setEditable?.(false);
                } catch (e) {
                    // 部分版本无此 API，忽略
                }

                // 强制只读：BeforeSheetEditStart 可取消（内部对 cancel 抛 CanceledError），
                // 阻止单元格编辑器打开；同时屏蔽粘贴写入。比仅靠 setEditable 权限点更可靠。
                const readOnlyDisposables: Array<{ dispose?: () => void } | undefined> = [];
                try {
                    readOnlyDisposables.push(univerAPI.addEvent(univerAPI.Event.BeforeSheetEditStart, (params: any) => {
                        params.cancel = true;
                    }));
                    readOnlyDisposables.push(univerAPI.addEvent(univerAPI.Event.BeforeClipboardPaste, (params: any) => {
                        params.cancel = true;
                    }));
                } catch (e) {
                    console.warn('[ExcelRenderer] failed to register read-only events:', e);
                }

                // 选区变化 → 写入聊天上下文（参考 check-context/index.excel.tsx 的模式）
                let lastAddress = '';
                const unregistSelection = workbook.onSelectionChange?.(() => {
                    if (disposed) return;
                    try {
                        const sheet = workbook.getActiveSheet();
                        if (!sheet) return;
                        const range = sheet.getSelection?.()?.getActiveRange?.();
                        if (!range) return;

                        const address = rangeToA1(sheet.getSheetName(), range.getRange()); // IRange（0 基）
                        if (address === lastAddress) return; // 地址未变化时短路
                        lastAddress = address;

                        const raw = range.getRange();
                        const cells = (raw.endRow - raw.startRow + 1) * (raw.endColumn - raw.startColumn + 1);
                        // 大选区只写地址，不写单元格值，避免撑爆上下文
                        const values = cells <= MAX_CONTEXT_CELLS
                            ? range.getDisplayValues()
                            : undefined;

                        setDataRef.current?.([{
                            type: 'sheet_range',
                            data: {
                                activeRange: address,
                                filePath: file.name,
                                ...(values ? { values } : {})
                            },
                            hint: "The user selected this range in the spreadsheet preview. Use this data to understand the context of the user's request."
                        }]);
                    } catch (e) {
                        // 选区事件处理失败不影响预览
                        console.warn('[ExcelRenderer] selection change handler error:', e);
                    }
                });

                injectContainerFix();
                setLoading(false);

                if (unregistSelection) {
                    univerDisposeRef.current = unregistSelection;
                }
                // 保存只读事件的可清理句柄，供卸载时统一 dispose
                univerReadOnlyRef.current = readOnlyDisposables;
            } catch (e: any) {
                console.error('[ExcelRenderer] failed to render excel file:', e);
                if (!disposed) {
                    setError(String(e?.message || e));
                    setLoading(false);
                }
            }
        })();

        return () => {
            disposed = true;
            removeContainerFix();
            // 清掉本文件的选区上下文，避免残留到下一个文件
            removeDataContextItemByType?.('sheet_range');
            try {
                univerDisposeRef.current?.();
            } catch (e) {
                // ignore
            }
            univerDisposeRef.current = () => { };
            // 清理只读事件监听
            univerReadOnlyRef.current.forEach((d) => {
                try { d?.dispose?.(); } catch (e) { /* ignore */ }
            });
            univerReadOnlyRef.current = [];
            const api = univerAPIRef.current;
            univerAPIRef.current = null;
            try {
                api?.dispose();
            } catch (e) {
                // ignore
            }
            container.remove();
        };
    }, [file, isDark, univerLocale]);

    return (
        <div className={cn('relative flex flex-col h-full w-full bg-white dark:bg-slate-950', className)}>
            {/* 头部 — 47px 含 1px 底边框，与 WikiGraphView 头部高度对齐 */}
            <div className='flex items-center gap-2 px-3 h-[46px] border-b dark:border-slate-800 shrink-0'>
                <span className='text-xs font-semibold text-gray-600 dark:text-slate-400 flex-1 truncate'>
                    {file.name}
                </span>
            </div>

            {/* Univer 表格 */}
            <div ref={hostRef} className='flex-1 min-h-0' />

            {loading && (
                <div className='absolute inset-0 flex items-center justify-center bg-white/70 dark:bg-slate-950/70 z-10'>
                    <Loader2 className='h-6 w-6 animate-spin text-gray-400' />
                </div>
            )}
            {error && (
                <div className='absolute inset-0 flex items-center justify-center px-4 text-sm text-red-500 text-center z-10'>
                    Excel 预览失败：{error}
                </div>
            )}
        </div>
    );
}
