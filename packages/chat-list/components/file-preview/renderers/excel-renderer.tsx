import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'chat-list/components/theme-provider';
import { readSourceBytes, buildWorkbookData } from '../excel-plugin';
import { applyCellStylesToWorkbook } from './excel-styles';
import { parseExcelCharts, resolveSeriesRefs, type ChartInfo } from './excel-charts';
import ExcelChartOverlay, { type PlacedChart } from './excel-chart-overlay';
import PreviewFileToolbar from '../preview-file-toolbar.enter';

/** Univer 默认行列表头尺寸（随缩放） */
const ROW_HEADER_WIDTH = 46;
const COLUMN_HEADER_HEIGHT = 24;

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
    onClose?: () => void;
    onShare?: () => void;
    showShare?: boolean;
    onOpenInEditor?: () => void;
    showEdit?: boolean;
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
export default function ExcelRenderer({
    file,
    className,
    onClose,
    onShare,
    showShare,
    onOpenInEditor,
    showEdit,
}: ExcelRendererProps) {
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
    // 文件内解析出的图表（fail-open：解析失败为空数组，不影响表格预览）
    const [charts, setCharts] = useState<ChartInfo[]>([]);
    // 图表浮层的视图状态：当前 sheet、滚动偏移、缩放（由 Univer 事件驱动）
    const [chartView, setChartView] = useState<{ sheetIndex: number; scrollX: number; scrollY: number; zoom: number }>({
        sheetIndex: 0, scrollX: 0, scrollY: 0, zoom: 1
    });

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
        // 重置图表浮层状态（切换文件时不残留上一个文件的图表）
        setCharts([]);
        setChartView({ sheetIndex: 0, scrollX: 0, scrollY: 0, zoom: 1 });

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

                // 图表解析与表格数据并行（fail-open，失败不影响网格预览）
                const chartsPromise = parseExcelCharts(bytes).catch(() => [] as ChartInfo[]);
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
                // 样式回放：cellData 内联样式不保证渲染（参考 genoffice univer-sync.ts），
                // 创建后用 Facade Range API 统一再应用一次
                applyCellStylesToWorkbook(workbook, (workbookData as any).__cellStyles || {});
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

                const sheetIndexOf = (worksheet: any): number => {
                    try {
                        const sheets: any[] = workbook.getSheets?.() || [];
                        const id = worksheet?.getSheetId?.();
                        const idx = sheets.findIndex((s) => s.getSheetId?.() === id);
                        return idx >= 0 ? idx : 0;
                    } catch (e) {
                        return 0;
                    }
                };
                // rAF 节流滚动事件
                let rafId = 0;
                let pendingScroll: { scrollX: number; scrollY: number } | null = null;
                const flushScroll = () => {
                    rafId = 0;
                    if (pendingScroll && !disposed) {
                        const s = pendingScroll;
                        pendingScroll = null;
                        setChartView((prev) => ({ ...prev, scrollX: s.scrollX, scrollY: s.scrollY }));
                    }
                };
                const registerChartEvent = (name: string, handler: (params: any) => void) => {
                    try {
                        if (!univerAPI.Event || !(univerAPI.Event as any)[name]) {
                            console.warn('[ExcelRenderer] chart event missing:', name);
                            return;
                        }
                        const d = univerAPI.addEvent((univerAPI.Event as any)[name], handler);
                        if (d) readOnlyDisposables.push(d);
                    } catch (e) {
                        // 事件不存在（版本差异）时忽略
                        console.warn('[ExcelRenderer] failed to register chart event:', name, e);
                    }
                };
                registerChartEvent('Scroll', (params: any) => {
                    // viewportScrollX/Y 是内容坐标系（未乘缩放）的滚动偏移，
                    // Univer 内部用它直接换算行列；优先使用，缺省回退 scrollX/Y
                    pendingScroll = {
                        scrollX: Number(params?.viewportScrollX ?? params?.scrollX) || 0,
                        scrollY: Number(params?.viewportScrollY ?? params?.scrollY) || 0
                    };
                    if (!rafId) rafId = requestAnimationFrame(flushScroll);
                    // 切 sheet 后的滚动同时更新 sheetIndex
                    if (params?.worksheet) {
                        const idx = sheetIndexOf(params.worksheet);
                        setChartView((prev) => (prev.sheetIndex === idx ? prev : { ...prev, sheetIndex: idx }));
                    }
                });
                registerChartEvent('SelectionChanged', (params: any) => {
                    if (params?.worksheet) {
                        const idx = sheetIndexOf(params.worksheet);
                        setChartView((prev) => (prev.sheetIndex === idx ? prev : { ...prev, sheetIndex: idx }));
                    }
                });
                registerChartEvent('SheetZoomChanged', (params: any) => {
                    const zoom = Number(params?.zoom) || 1;
                    setChartView((prev) => ({ ...prev, zoom, ...(params?.worksheet ? { sheetIndex: sheetIndexOf(params.worksheet) } : {}) }));
                });

                // 图表浮层：解析结果（缺缓存时用工作簿数据回填 c:f 引用）
                try {
                    const parsedCharts = await chartsPromise;
                    if (disposed) return;
                    const resolved = resolveSeriesRefs(parsedCharts, workbookData);
                    console.log('[ExcelRenderer] charts resolved:', resolved.length,
                        resolved.map((c) => `sheet#${c.sheetIndex} ${c.type} "${c.title}" series=${c.series.length}`).join(' | '));

                    // 图表加载完成时同步一次当前滚动状态：加载期间用户可能已经滚动过，
                    // 而那时的 Scroll 事件发生在订阅建立之前，不补同步浮层会停留在 scroll=0
                    try {
                        const activeSheet: any = workbook.getActiveSheet?.();
                        const st = activeSheet?.getScrollState?.();
                        if (st) {
                            const cw = (c: number) => {
                                try { const w = activeSheet.getColumnWidth(c); return typeof w === 'number' && w > 0 ? w : 88; } catch (e) { return 88; }
                            };
                            const rh = (r: number) => {
                                try { const h = activeSheet.getRowHeight(r); return typeof h === 'number' && h > 0 ? h : 24; } catch (e) { return 24; }
                            };
                            let sx = 0;
                            for (let i = 0; i < (Number(st.sheetViewStartColumn) || 0); i++) sx += cw(i);
                            sx += Number(st.offsetX) || 0;
                            let sy = 0;
                            for (let i = 0; i < (Number(st.sheetViewStartRow) || 0); i++) sy += rh(i);
                            sy += Number(st.offsetY) || 0;
                            setChartView((prev) => ({ ...prev, scrollX: sx, scrollY: sy, sheetIndex: sheetIndexOf(activeSheet) }));
                            console.log('[ExcelRenderer] initial scroll sync:', sx.toFixed(0), sy.toFixed(0),
                                'startCol:', st.sheetViewStartColumn, 'offsetX:', st.offsetX);
                        }
                    } catch (e) {
                        console.warn('[ExcelRenderer] initial scroll sync failed:', e);
                    }

                    setCharts(resolved);
                } catch (e) {
                    // 图表解析失败不影响表格预览
                    console.warn('[ExcelRenderer] chart parse/resolve error:', e);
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

    /**
     * 计算 chartView 视图状态下每个图表的屏幕位置：
     * anchor 行列累计尺寸（读 Univer sheet 模型，反映自定义行高列宽）× 缩放
     * - 滚动偏移 - canvas 相对 host 的偏移（扣除 Univer 自绘行列表头）。
     */
    const placedCharts = useMemo<{ placed: PlacedChart[]; clip: { left: number; top: number } }>(() => {
        const host = hostRef.current;
        if (!charts.length || !host) {
            if (charts.length) console.warn('[ExcelRenderer] overlay: no host el');
            return [];
        }
        try {
            const workbook: any = univerAPIRef.current?.getActiveWorkbook?.();
            const sheet: any = workbook?.getSheets?.()[chartView.sheetIndex];
            if (!sheet) {
                console.warn('[ExcelRenderer] overlay: no sheet for index', chartView.sheetIndex,
                    'workbook:', !!workbook);
                return [];
            }

            // Univer 会渲染多个 canvas（含离屏的渲染缓冲层），
            // 必须选中可见的主网格画布作为定位参照，否则 offset 会算出离屏坐标
            const canvases = Array.from(host.querySelectorAll('canvas'));
            let canvas: HTMLCanvasElement | undefined;
            if (canvases.length > 0) {
                const hr = host.getBoundingClientRect();
                const visible = canvases.filter((cv) => {
                    const r = cv.getBoundingClientRect();
                    return r.width > 0 && r.height > 0
                        && r.left < hr.right && r.right > hr.left
                        && r.top < hr.bottom && r.bottom > hr.top;
                });
                const pool = visible.length > 0 ? visible : canvases;
                canvas = pool.reduce((best, cv) => {
                    const area = (s: HTMLCanvasElement) => s.getBoundingClientRect().width * s.getBoundingClientRect().height;
                    return !best || area(cv) > area(best) ? cv : best;
                }, undefined as HTMLCanvasElement | undefined);
            }
            let ox = 0;
            let oy = 0;
            if (canvas) {
                const cr = canvas.getBoundingClientRect();
                const hr = host.getBoundingClientRect();
                ox = cr.left - hr.left;
                oy = cr.top - hr.top;
                if (ox < -50 || oy < -50) {
                    // 参照物仍疑似离屏 canvas：降级为原点，避免图表被画到可视区外
                    console.warn('[ExcelRenderer] overlay: canvas offset abnormal, fallback to (0,0):',
                        ox.toFixed(0), oy.toFixed(0),
                        'canvas size:', cr.width.toFixed(0), 'x', cr.height.toFixed(0),
                        'candidates:', canvases.map((c) => {
                            const r = c.getBoundingClientRect();
                            return `${r.width.toFixed(0)}x${r.height.toFixed(0)}@(${r.left.toFixed(0)},${r.top.toFixed(0)})`;
                        }).join(' | '));
                    ox = 0;
                    oy = 0;
                }
            } else {
                console.warn('[ExcelRenderer] overlay: no canvas el in host');
            }
            const z = chartView.zoom || 1;
            // 网格可视区（扣除行号列/列头），浮层容器按此裁剪，防止图表盖住表头
            const clip = { left: ox + ROW_HEADER_WIDTH * z, top: oy + COLUMN_HEADER_HEIGHT * z };

            const colWidth = (c: number): number => {
                try {
                    const w = sheet.getColumnWidth(c);
                    return typeof w === 'number' && w > 0 ? w : 88;
                } catch (e) {
                    return 88;
                }
            };
            const rowHeight = (r: number): number => {
                try {
                    const h = sheet.getRowHeight(r);
                    return typeof h === 'number' && h > 0 ? h : 24;
                } catch (e) {
                    return 24;
                }
            };
            const cumX = (c: number) => {
                let s = 0;
                for (let i = 0; i < c; i++) s += colWidth(i);
                return s;
            };
            const cumY = (r: number) => {
                let s = 0;
                for (let i = 0; i < r; i++) s += rowHeight(i);
                return s;
            };

            const out: PlacedChart[] = [];
            for (const chart of charts) {
                if (chart.sheetIndex !== chartView.sheetIndex) continue;
                const a = chart.anchor;
                const x = ox
                    + ROW_HEADER_WIDTH * z
                    + (cumX(a.fromCol) + a.fromColOffPx - chartView.scrollX) * z;
                const y = oy
                    + COLUMN_HEADER_HEIGHT * z
                    + (cumY(a.fromRow) + a.fromRowOffPx - chartView.scrollY) * z;
                const width = a.widthPx !== undefined
                    ? a.widthPx * z
                    : ((cumX(a.toCol || 0) + (a.toColOffPx || 0)) - (cumX(a.fromCol) + a.fromColOffPx)) * z;
                const height = a.heightPx !== undefined
                    ? a.heightPx * z
                    : ((cumY(a.toRow || 0) + (a.toRowOffPx || 0)) - (cumY(a.fromRow) + a.fromRowOffPx)) * z;
                if (!(width > 30 && height > 24)) {
                    console.warn('[ExcelRenderer] overlay: skip tiny chart',
                        `w=${width.toFixed(0)} h=${height.toFixed(0)} anchor=`, a);
                    continue;
                }
                console.log('[ExcelRenderer] overlay place:',
                    `"${chart.title || chart.type}"`,
                    `x=${x.toFixed(0)} y=${y.toFixed(0)} w=${width.toFixed(0)} h=${height.toFixed(0)}`,
                    `canvasOffset=(${ox.toFixed(0)},${oy.toFixed(0)}) canvas=${canvas ? `${canvas.getBoundingClientRect().width.toFixed(0)}x${canvas.getBoundingClientRect().height.toFixed(0)}` : 'none'} zoom=${z} scroll=(${chartView.scrollX.toFixed(0)},${chartView.scrollY.toFixed(0)})`);
                out.push({ chart, x, y, width: Math.max(width, 40), height: Math.max(height, 30) });
            }
            if (charts.length && out.length === 0) {
                console.warn('[ExcelRenderer] overlay: charts exist but none placed,',
                    'charts on other sheets:', charts.filter((c) => c.sheetIndex !== chartView.sheetIndex).length);
            }
            return { placed: out, clip };
        } catch (e) {
            console.warn('[ExcelRenderer] overlay placement error:', e);
            return { placed: [], clip: { left: 0, top: 0 } };
        }
    }, [charts, chartView]);

    return (
        <div className={cn('relative flex flex-col h-full w-full bg-white dark:bg-slate-950', className)}>
            <PreviewFileToolbar
                fileLabel={file.name}
                onClose={onClose}
                onShare={onShare}
                showShare={showShare}
                onOpenInEditor={onOpenInEditor}
                showEdit={showEdit}
            />

            {/* Univer 表格（图表浮层叠加在同一 host 内，随滚动/缩放/切 sheet 更新） */}
            <div ref={hostRef} className='flex-1 min-h-0 relative'>
                <ExcelChartOverlay placed={placedCharts.placed} dark={isDark} clip={placedCharts.clip} />
            </div>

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
