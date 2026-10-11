import type { PreviewPlugin, PreviewSource } from "@open-file-viewer/core";
// Univer 表格预设样式（js 部分在 render 中动态 import，按需加载）
import "@univerjs/preset-sheets-core/lib/index.css";
// SheetJS 社区版不解析字体/填充/边框，这里自建解析补齐（参考 genoffice）
import { parseExcelCellStyles, applyCellStylesToWorkbook, mergeTableBanding } from "./renderers/excel-styles";

const EXCEL_EXTENSIONS = ['xlsx', 'xlsm', 'xlsb', 'xls', 'csv'];
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 超过该大小的文件不做网格预览，回退到 officePlugin 的静态渲染 */
const MAX_PREVIEW_BYTES = 50 * 1024 * 1024;

// Univer CellValueType：STRING=1 NUMBER=2 BOOLEAN=3 FORCE_STRING=4
const CELL_TYPE = { STRING: 1, NUMBER: 2, BOOLEAN: 3, FORCE_STRING: 4 } as const;

/**
 * 读取文件源为二进制
 * （File/Blob → arrayBuffer()；URL 字符串 → fetch；ArrayBuffer → 直接使用）
 */
export async function readSourceBytes(source: PreviewSource): Promise<ArrayBuffer> {
    if (typeof source === "string") {
        const response = await fetch(source);
        if (!response.ok) {
            throw new Error(`Failed to fetch excel file: ${response.status}`);
        }
        return await response.arrayBuffer();
    }
    if (source instanceof Blob) {
        return await source.arrayBuffer();
    }
    if (source instanceof ArrayBuffer) {
        return source;
    }
    throw new Error("Unsupported preview source for excel file");
}

/** 空 sheet 兜底结构 */
function emptySheet(id: string, name: string) {
    return {
        id,
        name,
        rowCount: 100,
        columnCount: 26,
        defaultRowHeight: 24,
        defaultColumnWidth: 88,
        cellData: {},
        columnData: {},
        rowData: {},
        mergeData: [],
        showGridlines: 1
    };
}

/**
 * 将 SheetJS 工作簿转换为 Univer 的 IWorkbookData。
 *
 * 说明：
 * - SheetJS 社区版不解析单元格字体/填充/边框等样式（Pro 功能），这里保留可用的部分：
 *   数值/文本/布尔/错误值、数字格式（cellNF → cell.z）、列宽、行高、合并单元格；
 * - 公式只渲染其计算缓存值（cell.v / cell.w），不写入 f 字段，
 *   避免触发 Univer 公式引擎对整个工作簿的重算（预览为只读场景）。
 */
export async function buildWorkbookData(bytes: ArrayBuffer, fileName: string): Promise<any> {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(bytes, { type: "array", cellNF: true, cellDates: false });

    // 字体/填充/边框/对齐：SheetJS 社区版不解析，自建解析补齐（fail-open）；
    // 同时解析内置表格样式（TableStyleMedium 等，表头色带 + 隔行条纹）
    const parsed = await parseExcelCellStyles(bytes).catch(() => ({ cellStyles: {}, tables: [] }));
    const styleMap = parsed.cellStyles as Record<string, Record<string, any>>;
    mergeTableBanding(styleMap, parsed.tables || []);

    const sheets: Record<string, any> = {};
    const sheetOrder: string[] = [];
    // workbook 级样式表（数字格式），所有 sheet 共用
    const styles: Record<string, any> = {};
    let styleSeq = 0;

    wb.SheetNames.forEach((name, index) => {
        const ws = wb.Sheets[name];
        const id = `sheet-${index}`;

        if (!ws || !ws["!ref"]) {
            sheets[id] = emptySheet(id, name);
            sheetOrder.push(id);
            return;
        }

        const range = XLSX.utils.decode_range(ws["!ref"]);
        const cellData: Record<number, Record<number, any>> = {};
        const styleIdByPattern: Record<string, string> = {};
        const styleOverlay = styleMap[name] || {};

        for (let r = range.s.r; r <= range.e.r; r++) {
            const rowData: Record<number, any> = {};
            for (let c = range.s.c; c <= range.e.c; c++) {
                const addr = XLSX.utils.encode_cell({ r, c });
                const cell = ws[addr];
                if (!cell || (cell.v === undefined && cell.w === undefined)) {
                    continue;
                }

                const uc: any = {};
                switch (cell.t) {
                    case "n":
                        uc.v = typeof cell.v === "number" ? cell.v : Number(cell.v) || 0;
                        uc.t = CELL_TYPE.NUMBER;
                        break;
                    case "b":
                        uc.v = !!cell.v;
                        uc.t = CELL_TYPE.BOOLEAN;
                        break;
                    case "e":
                        // 错误值（#N/A 等）：以字符串形式展示
                        uc.v = String(cell.w || cell.v || "#VALUE!");
                        uc.t = CELL_TYPE.STRING;
                        break;
                    default: {
                        // s / d / str / z 等：一律按字符串展示（优先使用已格式化的 w）
                        const text = cell.w ?? (cell.v instanceof Date ? cell.v.toISOString() : cell.v);
                        uc.v = text === undefined || text === null ? "" : String(text);
                        uc.t = CELL_TYPE.STRING;
                        break;
                    }
                }

                // 数字格式（日期/货币/百分比等）：注册到 workbook styles 并挂到单元格
                if (cell.t === "n" && typeof cell.z === "string" && cell.z && cell.z !== "General") {
                    let styleId = styleIdByPattern[cell.z];
                    if (!styleId) {
                        styleId = `style-${styleSeq++}`;
                        styleIdByPattern[cell.z] = styleId;
                        styles[styleId] = { n: { pattern: cell.z } };
                    }
                    uc.s = styleId;
                }

                // 字体/填充/边框/对齐（自建解析结果）：与数字格式样式合并。
                // Univer 的 cell.s 支持内联样式对象；同一单元格两者都有时合并成对象。
                const so = styleOverlay[addr];
                if (so) {
                    const pattern = typeof uc.s === "string" ? styles[uc.s]?.n?.pattern : undefined;
                    uc.s = pattern ? { ...so, n: { pattern } } : so;
                }

                rowData[c] = uc;
            }
            if (Object.keys(rowData).length > 0) {
                cellData[r] = rowData;
            }
        }

        // 只有样式没有值的单元格（如仅带边框/底色的空白格）也要创建 cellData 条目；
        // 同时保证 rowCount/columnCount 覆盖这些格子，否则样式会被截掉
        let styledMaxR = range.e.r;
        let styledMaxC = range.e.c;
        for (const [addr, so] of Object.entries(styleOverlay)) {
            const dec = XLSX.utils.decode_cell(addr);
            if (!cellData[dec.r]?.[dec.c]) {
                if (!cellData[dec.r]) cellData[dec.r] = {};
                cellData[dec.r][dec.c] = { s: so };
            }
            if (dec.r > styledMaxR) styledMaxR = dec.r;
            if (dec.c > styledMaxC) styledMaxC = dec.c;
        }

        // 列宽（px）
        const columnData: Record<number, any> = {};
        (ws["!cols"] || []).forEach((col: any, ci: number) => {
            const width = col?.wpx;
            if (typeof width === "number" && width > 0) {
                columnData[ci] = { w: width };
            }
        });

        // 行高（px）
        const rowHeights: Record<number, any> = {};
        (ws["!rows"] || []).forEach((row: any, ri: number) => {
            const height = row?.hpx;
            if (typeof height === "number" && height > 0) {
                rowHeights[ri] = { h: height };
            }
        });

        // 合并单元格
        const mergeData = (ws["!merges"] || []).map((m: any) => ({
            startRow: m.s.r,
            endRow: m.e.r,
            startColumn: m.s.c,
            endColumn: m.e.c
        }));

        sheets[id] = {
            id,
            name,
            // 数据范围外预留少量行列，保证滚动体验
            rowCount: Math.min(Math.max(styledMaxR + 100, 200), 500000),
            columnCount: Math.min(Math.max(styledMaxC + 30, 60), 20000),
            defaultRowHeight: 24,
            defaultColumnWidth: 88,
            cellData,
            columnData,
            rowData: rowHeights,
            mergeData,
            showGridlines: 1
        };
        sheetOrder.push(id);
    });

    return {
        id: `workbook-${Date.now()}`,
        name: fileName,
        sheets,
        sheetOrder,
        styles,
        // 供创建 workbook 后用 Facade API 回放样式（见 excel-styles.ts）
        __cellStyles: styleMap,
        appVersion: "1.0.3"
    };
}

/**
 * 自定义 Excel 预览插件（注册在 officePlugin 之前，接管 .xlsx/.xls/.csv 等）。
 *
 * 使用 Univer（@univerjs/preset-sheets-core）渲染专业电子表格，交互体验接近 Excel：
 * - 单元格/区域/多区域（Ctrl+拖拽）选区、行列标题点击选择；
 * - 底部 sheet 标签切换、缩放条（Ctrl+滚轮）；
 * - 冻结行列、行高列宽调整（右键菜单）、复制单元格内容到剪贴板；
 * - 数字格式（日期/货币/百分比）、合并单元格、公式缓存值渲染；
 * - Canvas 虚拟滚动，大文件流畅；暗色主题跟随系统；
 * - 预览为只读（setEditable(false)），不会修改原文件。
 */
export function excelPlugin(): PreviewPlugin {
    return {
        name: "excel",
        match(file) {
            const ext = (file?.extension || "").toLowerCase();
            if (EXCEL_EXTENSIONS.includes(ext)) {
                return true;
            }
            return file?.mimeType === XLSX_MIME;
        },
        async render(ctx) {
            const bytes = await readSourceBytes(ctx.file.source);
            if (bytes.byteLength > MAX_PREVIEW_BYTES) {
                throw new Error("文件过大，无法进行表格预览，请下载后查看");
            }

            const container = document.createElement("div");
            container.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;background:#ffffff;";
            ctx.viewport.append(container);

            let disposed = false;
            let univerAPIRef: any = null;

            /**
             * Univer 的公式下拉提示、右键菜单等弹层是 position: fixed + 视口坐标定位。
             * 但 open-file-viewer 的 `.ofv-viewport` 设了 container-type: inline-size
             * （隐含 contain: layout），会成为 fixed 后代的包含块，导致视口坐标
             * 被当成面板内坐标，下拉提示整体偏移到表格右侧。
             * 这里在 Excel 预览期间注入样式关闭该容器的 container-type，
             * 让 fixed 弹层回到真正的视口坐标系（销毁时移除，恢复其他预览的容器查询）。
             * 注意：不能用搬移 Univer portal DOM 节点的方式修复，
             * 会与 React portal 的 insertBefore 提交冲突。
             */
            const FIX_STYLE_ID = "ofv-excel-fixed-popup-fix";
            const injectContainerFix = () => {
                let style = document.getElementById(FIX_STYLE_ID) as HTMLStyleElement | null;
                if (!style) {
                    style = document.createElement("style");
                    style.id = FIX_STYLE_ID;
                    style.textContent = ".ofv-viewport { container-type: normal !important; }";
                    document.head.appendChild(style);
                }
            };
            const removeContainerFix = () => {
                document.getElementById(FIX_STYLE_ID)?.remove();
            };

            const showError = (message: string) => {
                container.style.display = "flex";
                container.style.alignItems = "center";
                container.style.justifyContent = "center";
                container.style.color = "#ef4444";
                container.style.fontSize = "13px";
                container.style.padding = "16px";
                container.style.textAlign = "center";
                container.textContent = `Excel 预览失败：${message}`;
            };

            (async () => {
                try {
                    // 动态加载 Univer，避免其体积进入主包
                    const [univerMod, presetMod, localeZhCN] = await Promise.all([
                        import("@univerjs/presets"),
                        import("@univerjs/preset-sheets-core"),
                        import("@univerjs/preset-sheets-core/locales/zh-CN")
                    ]);
                    const { createUniver, LocaleType, mergeLocales, defaultTheme, darkBlueTheme } = univerMod as any;
                    const { UniverSheetsCorePreset } = presetMod as any;

                    if (disposed) {
                        return;
                    }

                    const workbookData = await buildWorkbookData(bytes, ctx.file.name);
                    if (disposed) {
                        return;
                    }

                    const isDark = document.documentElement.classList.contains("dark");

                    const { univerAPI } = createUniver({
                        locale: LocaleType.ZH_CN,
                        locales: {
                            [LocaleType.ZH_CN]: mergeLocales(localeZhCN)
                        },
                        theme: isDark ? darkBlueTheme : defaultTheme,
                        // 不传 workerURL：公式引擎运行在主线程（这里只渲染缓存值，无重算开销）
                        presets: [
                            UniverSheetsCorePreset({
                                container,
                                // 预览面板隐藏顶部菜单/工具栏/编辑栏，保留底部 sheet 标签与缩放条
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

                    const workbook = univerAPI.createWorkbook(workbookData);
                    // 样式回放：cellData 内联样式不保证渲染，用 Facade API 再应用一次
                    applyCellStylesToWorkbook(workbook, (workbookData as any).__cellStyles || {});
                    // 只读预览，不修改原文件
                    try {
                        (workbook as any)?.setEditable?.(false);
                    } catch (e) {
                        // 部分版本无此 API，忽略
                    }

                    // 修复公式下拉提示等弹层错位（见上方注释）
                    injectContainerFix();

                    univerAPIRef = univerAPI;
                } catch (error: any) {
                    console.error("[excel-plugin] failed to render excel file:", error);
                    if (!disposed) {
                        showError(String(error?.message || error));
                    }
                }
            })();

            return {
                destroy() {
                    disposed = true;
                    removeContainerFix();
                    try {
                        univerAPIRef?.dispose();
                    } catch (e) {
                        // ignore
                    }
                    container.remove();
                }
            };
        }
    };
}

export default excelPlugin;
