/**
 * Excel 图表解析（.xlsx 预览用）。
 *
 * 思路参考 genoffice：SheetJS 社区版不解析 xl/charts/* 与 drawing 部分，
 * 这里直接用 jszip 解包 xlsx，用浏览器原生 DOMParser 解析：
 * - xl/workbook.xml + rels：sheet 名称/顺序 → worksheets 文件映射；
 * - xl/worksheets/_rels/sheetN.xml.rels：sheet → drawing 映射；
 * - xl/drawings/drawingN.xml：twoCellAnchor/oneCellAnchor（图表锚定行列 + EMU 偏移）；
 * - xl/charts/chartN.xml：图表类型、标题、图例、以及每个 series 的
 *   c:tx/c:cat/c:val 缓存值（strCache/numCache，即 Excel 保存时写入的
 *   计算结果缓存，无需重算公式）。
 *
 * 解析失败一律静默返回空数组（fail-open）：图表解析出错不影响表格预览。
 */

/** 1 像素 = 9525 EMU（1 英寸 914400 EMU / 96dpi） */
const EMU_PER_PX = 9525;

export type ChartType =
    | 'column'
    | 'bar'
    | 'line'
    | 'area'
    | 'pie'
    | 'doughnut'
    | 'scatter';

export interface ChartSeries {
    /** series 名（c:tx 缓存，缺省用 “系列N”） */
    name: string;
    /** 类目轴标签（c:cat 缓存） */
    categories: string[];
    /** 数值（c:val numCache） */
    values: number[];
    /** 散点图 X 值（c:xVal numCache） */
    xValues?: number[];
    /** 手动指定的 series 颜色（c:spPr solidFill srgbClr） */
    color?: string;
    /**
     * 数据引用（c:f，如 `Data!$B$1:$B$5`）。
     * 很多工具生成的图表不写 numCache/strCache 缓存，只有引用；
     * 此时 name/categories/values 为空，由渲染器用工作簿数据回填。
     */
    nameRef?: string;
    categoriesRef?: string;
    valuesRef?: string;
    xValuesRef?: string;
}

export interface Anchor {
    fromCol: number;
    fromRow: number;
    fromColOffPx: number;
    fromRowOffPx: number;
    /** twoCellAnchor 才有 to 锚点；oneCellAnchor 用 ext 尺寸 */
    toCol?: number;
    toRow?: number;
    toColOffPx?: number;
    toRowOffPx?: number;
    /** oneCellAnchor 的 ext 尺寸（px） */
    widthPx?: number;
    heightPx?: number;
}

export interface ChartInfo {
    /** 所属 sheet 在 workbook 中的索引（0 基） */
    sheetIndex: number;
    anchor: Anchor;
    type: ChartType;
    /** 无法识别的原始类型名（仅 placeholder 展示用） */
    rawType?: string;
    title: string;
    series: ChartSeries[];
    legend: 'none' | 'top' | 'bottom' | 'left' | 'right';
    /** 堆叠（bar/line/area 的 grouping=stacked/percentStacked） */
    stacked: boolean;
}

const SUPPORTED_TYPES: Record<string, ChartType> = {
    barChart: 'column', // barDir 区分 column/bar，见 parseChartXml
    lineChart: 'line',
    areaChart: 'area',
    pieChart: 'pie',
    doughnutChart: 'doughnut',
    scatterChart: 'scatter',
};

/** 元素的 localName（兼容个别 DOM 实现把前缀留在 localName 里的行为） */
function localOf(el: Element): string {
    const name = el.localName || el.tagName || '';
    return name.split(':').pop() || '';
}

/** 无命名空间感知的 localName 深度查找（chart XML 前缀不固定，用 localName 最稳） */
function findByLocal(root: Element, localName: string): Element[] {
    const out: Element[] = [];
    const walk = (el: Element) => {
        if (localOf(el) === localName) out.push(el);
        for (let i = 0; i < el.children.length; i++) walk(el.children[i]);
    };
    walk(root);
    return out;
}

function firstByLocal(root: Element, localName: string): Element | null {
    return findByLocal(root, localName)[0] || null;
}

function textOf(el: Element | null): string {
    return el?.textContent?.trim() || '';
}

/** 读取 OOXML val 属性（如 <c:legendPos val="r"/>） */
function valOf(el: Element | null): string {
    return el?.getAttribute('val')?.trim() || '';
}

/** 是否 ZIP（xlsx）：本地文件头 "PK\x03\x04"；.xls/.csv 直接跳过 */
export function isZipBinary(bytes: ArrayBuffer): boolean {
    if (bytes.byteLength < 4) return false;
    const b = new Uint8Array(bytes, 0, 4);
    return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}

/** 相对路径 → zip 内完整路径（基目录 + target，处理 ../） */
function normalizePath(baseDir: string, target: string): string {
    if (target.startsWith('/')) return target.slice(1);
    const dir = baseDir.endsWith('/') ? baseDir : `${baseDir}/`;
    const parts = (dir + target).split('/');
    const out: string[] = [];
    for (const part of parts) {
        if (part === '..') out.pop();
        else if (part && part !== '.') out.push(part);
    }
    return out.join('/');
}

async function readXml(zip: any, path: string): Promise<Document | null> {
    const file = zip.file(path);
    if (!file) return null;
    const xml = await file.async('string');
    try {
        return new DOMParser().parseFromString(xml, 'application/xml');
    } catch (e) {
        return null;
    }
}

function emuToPx(v: string | null): number {
    const n = Number(v);
    return Number.isFinite(n) ? n / EMU_PER_PX : 0;
}

function parseAnchor(anchorEl: Element): Anchor | null {
    const fromEl = firstByLocal(anchorEl, 'from');
    if (!fromEl) return null;
    const readMarker = (marker: Element) => ({
        col: Number(textOf(firstByLocal(marker, 'col'))) || 0,
        row: Number(textOf(firstByLocal(marker, 'row'))) || 0,
        colOff: emuToPx(textOf(firstByLocal(marker, 'colOff'))),
        rowOff: emuToPx(textOf(firstByLocal(marker, 'rowOff')))
    });
    const from = readMarker(fromEl);
    const toEl = firstByLocal(anchorEl, 'to');
    if (toEl) {
        const to = readMarker(toEl);
        return {
            fromCol: from.col, fromRow: from.row,
            fromColOffPx: from.colOff, fromRowOffPx: from.rowOff,
            toCol: to.col, toRow: to.row,
            toColOffPx: to.colOff, toRowOffPx: to.rowOff
        };
    }
    // oneCellAnchor：ext 尺寸
    const ext = firstByLocal(anchorEl, 'ext');
    return {
        fromCol: from.col, fromRow: from.row,
        fromColOffPx: from.colOff, fromRowOffPx: from.rowOff,
        widthPx: emuToPx(ext?.getAttribute('cx') || null),
        heightPx: emuToPx(ext?.getAttribute('cy') || null)
    };
}

function parseChartXml(doc: Document): Omit<ChartInfo, 'sheetIndex' | 'anchor'> | null {
    const chartSpace = doc.documentElement;
    if (!chartSpace || localOf(chartSpace) !== 'chartSpace') return null;

    // 类型：plotArea 下的第一个已知 plot 元素
    const plotArea = firstByLocal(chartSpace, 'plotArea');
    let type: ChartType | null = null;
    let rawType: string | undefined;
    let stacked = false;
    if (plotArea) {
        for (const el of Array.from(plotArea.children)) {
            const known = SUPPORTED_TYPES[localOf(el)];
            if (known) {
                type = known;
                rawType = localOf(el);
                if (rawType === 'barChart') {
                    const barDir = firstByLocal(el, 'barDir')?.getAttribute('val') || 'col';
                    if (barDir === 'bar') type = 'bar';
                }
                const grouping = valOf(firstByLocal(el, 'grouping'));
                if (grouping === 'stacked' || grouping === 'percentStacked') stacked = true;
                break;
            }
        }
    }
    if (!type) {
        // 未支持类型：取第一个 plot 元素名做占位展示
        rawType = Array.from(plotArea?.children || []).map(localOf).find((n) => n.endsWith('Chart'));
        if (!rawType) return null;
        type = 'column'; // 不会真正渲染，走 placeholder 分支
    }

    // 标题：c:title 下所有 a:t 拼接
    const titleEl = firstByLocal(chartSpace, 'title');
    const title = titleEl ? findByLocal(titleEl, 't').map((t) => t.textContent || '').join('') : '';

    // 图例位置（legendPos val: r/b/t/l/tr）
    const legendPos = valOf(firstByLocal(firstByLocal(chartSpace, 'legend'), 'legendPos'));
    const legendMap: Record<string, ChartInfo['legend']> = {
        r: 'right', tr: 'right', b: 'bottom', t: 'top', l: 'left'
    };
    const legend = legendMap[legendPos] || 'none';

    // series（plotArea 下的所有 c:ser）
    const series: ChartSeries[] = [];
    if (plotArea) {
        findByLocal(plotArea, 'ser').forEach((ser, index) => {
            // 名称：c:tx → strCache 或 c:f 引用
            const txEl = firstByLocal(ser, 'tx');
            const txCache = firstByLocal(txEl, 'strCache');
            const name = txCache ? textOf(firstByLocal(txCache, 'v')) : '';
            const nameRef = textOf(firstByLocal(txEl, 'f'));

            // 类目：c:cat → strCache / numCache 的 c:v，或 c:f 引用
            const categories: string[] = [];
            const catEl = firstByLocal(ser, 'cat');
            if (catEl) {
                findByLocal(catEl, 'pt').forEach((pt) => {
                    const v = textOf(firstByLocal(pt, 'v'));
                    if (v) categories.push(v);
                });
            }
            const categoriesRef = catEl ? textOf(firstByLocal(catEl, 'f')) : '';

            // 数值：c:val → numCache 或 c:f 引用
            const values: number[] = [];
            const valEl = firstByLocal(ser, 'val');
            const valCache = firstByLocal(valEl, 'numCache');
            if (valCache) {
                findByLocal(valCache, 'pt').forEach((pt) => {
                    const n = Number(textOf(firstByLocal(pt, 'v')));
                    values.push(Number.isFinite(n) ? n : 0);
                });
            }
            const valuesRef = valEl ? textOf(firstByLocal(valEl, 'f')) : '';

            // 散点图 X 值：c:xVal → numCache 或 c:f 引用
            let xValues: number[] | undefined;
            let xValuesRef: string | undefined;
            if (type === 'scatter') {
                const xValEl = firstByLocal(ser, 'xVal');
                const xCache = firstByLocal(xValEl, 'numCache');
                if (xCache) {
                    xValues = [];
                    findByLocal(xCache, 'pt').forEach((pt) => {
                        const n = Number(textOf(firstByLocal(pt, 'v')));
                        xValues.push(Number.isFinite(n) ? n : 0);
                    });
                }
                xValuesRef = xValEl ? textOf(firstByLocal(xValEl, 'f')) : undefined;
            }

            // 手动颜色：c:spPr → a:solidFill → srgbClr val
            const srgb = firstByLocal(firstByLocal(ser, 'spPr'), 'srgbClr');
            const color = srgb?.getAttribute('val');

            if (values.length > 0 || (xValues && xValues.length > 0) || valuesRef || xValuesRef) {
                series.push({
                    name: name || `系列${index + 1}`,
                    categories,
                    values,
                    ...(xValues ? { xValues } : {}),
                    ...(color ? { color: `#${color}` } : {}),
                    ...(nameRef ? { nameRef } : {}),
                    ...(categoriesRef ? { categoriesRef } : {}),
                    ...(valuesRef ? { valuesRef } : {}),
                    ...(xValuesRef ? { xValuesRef } : {})
                });
            }
        });
    }

    return { type, rawType, title, series, legend, stacked };
}

/**
 * 将图表 series 中的 c:f 引用（如 `Data!$B$1:$B$5`）解析为实际数据，
 * 用 buildWorkbookData 产出的 cellData 回填 values / categories / name。
 * 仅当缓存缺失（值为空）时才回填，避免覆盖 Excel 写入的缓存。
 * 失败静默跳过（fail-open）。
 */
export function resolveSeriesRefs(charts: ChartInfo[], workbookData: any): ChartInfo[] {
    if (!charts.length || !workbookData?.sheets) return charts;
    try {
        // sheet 名称 → sheet 数据
        const sheetsByName = new Map<string, any>();
        for (const sheet of Object.values<any>(workbookData.sheets)) {
            if (sheet?.name) sheetsByName.set(String(sheet.name).toLowerCase(), sheet);
        }

        /** 解析 `Sheet!$B$2:$B$5` / `'My Sheet'!$A$1` / `Sheet1!A1:D1` */
        const parseRef = (ref: string) => {
            const m = /^\s*(?:'([^']+)'|([A-Za-z0-9_.\-\u4e00-\u9fff ]+))!\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?\s*$/.exec(ref.trim());
            if (!m) return null;
            const sheet = sheetsByName.get((m[1] || m[2] || '').toLowerCase());
            if (!sheet?.cellData) return null;
            const colToIdx = (letters: string) => {
                let n = 0;
                for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
                return n - 1;
            };
            const c1 = colToIdx(m[3]);
            const r1 = Number(m[4]) - 1;
            const c2 = m[5] ? colToIdx(m[5]) : c1;
            const r2 = m[6] ? Number(m[6]) - 1 : r1;
            return { sheet, c1, r1, c2: Math.max(c1, c2), r2: Math.max(r1, r2) };
        };

        /** 读取区间：valueMode=true 返回数字，否则返回字符串 */
        const readRange = (parsed: ReturnType<typeof parseRef>, valueMode: boolean) => {
            if (!parsed) return [];
            const { sheet, c1, r1, c2, r2 } = parsed;
            const out: (number | string)[] = [];
            const top = Math.min(r1, r2);
            const bottom = Math.max(r1, r2);
            const left = Math.min(c1, c2);
            const right = Math.max(c1, c2);
            for (let row = top; row <= bottom; row++) {
                for (let col = left; col <= right; col++) {
                    const cell = sheet.cellData[row]?.[col];
                    if (!cell) {
                        out.push(valueMode ? 0 : '');
                        continue;
                    }
                    if (valueMode) {
                        const n = Number(cell.v);
                        out.push(Number.isFinite(n) ? n : 0);
                    } else {
                        const s = cell.w ?? cell.v;
                        out.push(s === undefined || s === null ? '' : String(s));
                    }
                }
            }
            return out;
        };

        for (const chart of charts) {
            for (const s of chart.series) {
                if (s.values.length === 0 && s.valuesRef) {
                    const parsed = parseRef(s.valuesRef);
                    if (parsed) {
                        s.values = readRange(parsed, true) as number[];
                        dbg(`ref fill values "${s.valuesRef}" ->`, s.values);
                    } else {
                        dbg('warn: cannot parse valuesRef:', s.valuesRef);
                    }
                }
                if (s.categories.length === 0 && s.categoriesRef) {
                    const parsed = parseRef(s.categoriesRef);
                    if (parsed) {
                        s.categories = readRange(parsed, false) as string[];
                        dbg(`ref fill categories "${s.categoriesRef}" ->`, s.categories);
                    } else {
                        dbg('warn: cannot parse categoriesRef:', s.categoriesRef);
                    }
                }
                if (s.xValues && s.xValues.length === 0 && s.xValuesRef) {
                    const parsed = parseRef(s.xValuesRef);
                    if (parsed) s.xValues = readRange(parsed, true) as number[];
                }
                if (!s.name || s.name.startsWith('系列') && s.nameRef) {
                    const parsed = parseRef(s.nameRef);
                    if (parsed) {
                        const names = readRange(parsed, false) as string[];
                        if (names.length > 0 && names[0]) s.name = names[0];
                    }
                }
                // 类目兜底：仍为空时用序号
                if (s.categories.length === 0 && s.values.length > 0) {
                    s.categories = s.values.map((_, i) => String(i + 1));
                }
            }
            const drawable = chart.series.some((s) => s.values.length > 0 || (s.xValues && s.xValues.length > 0));
            dbg(`resolve done: "${chart.title || chart.rawType}" drawable=${drawable} values=[${chart.series.map((s) => s.values.length).join(',')}]`);
        }
        return charts;
    } catch (e) {
        console.warn('[excel-charts] resolve series refs failed:', e);
        return charts;
    }
}

/** 调试日志开关：默认开启；在控制台执行 localStorage.setItem('EXCEL_CHARTS_DEBUG','0') 可关闭 */
function dbg(...args: any[]): void {
    try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('EXCEL_CHARTS_DEBUG') === '0') return;
    } catch (e) { /* ignore */ }
    console.log('[excel-charts]', ...args);
}

/**
 * 解析 xlsx 中的全部图表。任何一步失败都返回已有结果或空数组。
 */
export async function parseExcelCharts(bytes: ArrayBuffer): Promise<ChartInfo[]> {
    if (!isZipBinary(bytes)) {
        dbg('skip: not a zip binary (xls/csv 不含 OOXML 图表)');
        return [];
    }
    try {
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(bytes);
        dbg('zip loaded, entries:', Object.keys(zip.files).length);

        const wbDoc = await readXml(zip, 'xl/workbook.xml');
        const wbRels = await readXml(zip, 'xl/_rels/workbook.xml.rels');
        if (!wbDoc || !wbRels) {
            dbg('abort: missing', !wbDoc ? 'xl/workbook.xml' : 'xl/_rels/workbook.xml.rels');
            return [];
        }

        const relTargets = new Map<string, string>();
        findByLocal(wbRels.documentElement, 'Relationship').forEach((rel) => {
            relTargets.set(rel.getAttribute('Id') || '', normalizePath('xl', rel.getAttribute('Target') || ''));
        });

        const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

        // sheet 顺序（r:id → worksheets 文件）
        const sheetFiles: string[] = [];
        findByLocal(wbDoc.documentElement, 'sheet').forEach((sheet) => {
            const rid = sheet.getAttributeNS(R_NS, 'id') || sheet.getAttribute('r:id') || '';
            const target = relTargets.get(rid);
            if (target) sheetFiles.push(target);
            else dbg('warn: sheet rel not found for r:id', rid, sheet.getAttribute('name'));
        });
        dbg('sheets:', sheetFiles.length, sheetFiles);

        const charts: ChartInfo[] = [];

        for (let sheetIndex = 0; sheetIndex < sheetFiles.length; sheetIndex++) {
            const sheetPath = sheetFiles[sheetIndex];
            const sheetDir = sheetPath.replace(/[^/]+$/, '');
            const sheetRels = await readXml(zip, `${sheetDir}_rels/${sheetPath.split('/').pop()}.rels`);
            if (!sheetRels) continue;

            const drawingPaths = findByLocal(sheetRels.documentElement, 'Relationship')
                .filter((rel) => (rel.getAttribute('Type') || '').endsWith('/drawing'))
                .map((rel) => normalizePath(sheetDir, rel.getAttribute('Target') || ''))
                .filter(Boolean);
            if (drawingPaths.length === 0) continue;
            dbg(`sheet#${sheetIndex} (${sheetPath}) drawings:`, drawingPaths);

            for (const drawingPath of drawingPaths) {
                const drawingDoc = await readXml(zip, drawingPath);
                if (!drawingDoc) {
                    dbg('warn: drawing xml missing:', drawingPath);
                    continue;
                }
                const drawDir = drawingPath.replace(/[^/]+$/, '');
                const drawRels = await readXml(zip, `${drawDir}_rels/${drawingPath.split('/').pop()}.rels`);

                // drawing rels：r:id → chart xml 路径
                const chartTargets = new Map<string, string>();
                if (drawRels) {
                    findByLocal(drawRels.documentElement, 'Relationship').forEach((rel) => {
                        if ((rel.getAttribute('Type') || '').endsWith('/chart')) {
                            chartTargets.set(rel.getAttribute('Id') || '', normalizePath(drawDir, rel.getAttribute('Target') || ''));
                        }
                    });
                }
                if (chartTargets.size === 0) {
                    dbg('warn: no chart rels in', `${drawDir}_rels/`);
                    continue;
                }
                dbg('chart targets:', [...chartTargets.values()]);

                const anchorEls = [
                    ...findByLocal(drawingDoc.documentElement, 'twoCellAnchor'),
                    ...findByLocal(drawingDoc.documentElement, 'oneCellAnchor')
                ];
                dbg(`anchors in ${drawingPath}:`, anchorEls.length);
                for (const anchorEl of anchorEls) {
                    const chartRefEl = findByLocal(anchorEl, 'chart')[0];
                    if (!chartRefEl) continue; // 图片/形状等，跳过
                    const rid = chartRefEl.getAttributeNS(R_NS, 'id') || chartRefEl.getAttribute('r:id') || '';
                    const chartPath = chartTargets.get(rid);
                    if (!chartPath) {
                        dbg('warn: chart r:id not in drawing rels:', rid);
                        continue;
                    }
                    const chartDoc = await readXml(zip, chartPath);
                    if (!chartDoc) {
                        dbg('warn: chart xml missing:', chartPath);
                        continue;
                    }

                    const chart = parseChartXml(chartDoc);
                    const anchor = parseAnchor(anchorEl);
                    if (!chart || !anchor) {
                        dbg('warn: chart/anchor parse failed:', chartPath, 'chart:', !!chart, 'anchor:', !!anchor);
                        continue;
                    }
                    dbg(`chart ok: sheet#${sheetIndex} type=${chart.type}(${chart.rawType}) title="${chart.title}" series=${chart.series.length} seriesValues=[${chart.series.map((s) => s.values.length).join(',')}] refs=[${chart.series.map((s) => s.valuesRef || '-').join(',')}] anchor=`, anchor);
                    charts.push({ sheetIndex, anchor, ...chart });
                }
            }
        }
        dbg('parse done, total charts:', charts.length);
        return charts;
    } catch (e) {
        console.warn('[excel-charts] parse excel charts failed:', e);
        return [];
    }
}

