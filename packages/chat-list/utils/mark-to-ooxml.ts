import { buildHtml } from './mark';
// import { JSDOM } from "jsdom";
import { imageSize } from "image-size";
import { ConversionContext } from './conversion-context';
import { NumberingConfig, NumberingStyle, PageConfig, ParagraphStyle, WordStyleConfig } from 'chat-list/types/word-style';
import { BorderStyle, CellStyle, TABLE_PRESETS, TableStyle } from 'chat-list/types/table-styles';
import { proxyImage } from './img';
import { base64ToBuffer } from './common';
import { defaultConfig, getStyleConfig } from 'chat-list/config/word-style';
import i18n from 'chat-list/locales/i18n';
import { latexToOoxml } from './latex-to-ooxml';
import { INLINE_DOLLAR_RE, looksLikeInlineMath } from './inline-math-detect';

export type MathDisplayMode = "inline" | "display";

/**
 * 将 OMML 规范化为指定的根节点。
 *
 * @param omml 传入 <m:oMath> 或 <m:oMathPara>（允许带 xml 声明）
 * @param displayMode
 *   - inline  => 返回 <m:oMath>
 *   - display => 返回 <m:oMathPara><m:oMath/></m:oMathPara>
 */
export function normalizeOmmlRoot(
    omml: string,
    displayMode: MathDisplayMode
): string {
    omml = omml.trim();

    // 去掉 XML Declaration
    omml = omml.replace(/^<\?xml[^>]*\?>\s*/i, "");

    const parser = new DOMParser();
    const doc = parser.parseFromString(omml, "application/xml");

    const parserError = doc.querySelector("parsererror");
    if (parserError) {
        // throw new Error("Invalid OMML");
        return omml;
    }

    const ns = "http://schemas.openxmlformats.org/officeDocument/2006/math";

    let oMath: Element | null = null;

    const root = doc.documentElement;

    if (root.localName === "oMath") {
        oMath = root;
    } else if (root.localName === "oMathPara") {
        oMath = root.getElementsByTagNameNS(ns, "oMath")[0] ?? null;
    }

    if (!oMath) {
        throw new Error("Root must be <m:oMath> or <m:oMathPara>");
    }

    if (displayMode === "inline") {
        // 返回纯 oMath
        return new XMLSerializer().serializeToString(oMath);
    }

    // display
    const out = document.implementation.createDocument(ns, "m:oMathPara", null);

    const imported = out.importNode(oMath, true);
    out.documentElement.appendChild(imported);

    return new XMLSerializer().serializeToString(out);
}

/**
 * 处理文本中的数学公式，同时正确处理货币符号
 * @param {string} text Markdown文本
 * @returns {string} 处理后的文本
 */
/**
 * Process LaTeX equations in text, replacing them with placeholder markers.
 * Each equation is converted to OOXML asynchronously via latexToOoxml.
 */
async function processEquations(text: string): Promise<{ text: string; equations: any[] }> {
    const equations: any[] = [];

    /**
     * Replace all occurrences of `regex` in `input` using an async replacer.
     */
    async function replaceAsync(
        input: string,
        regex: RegExp,
        replacer: (match: string, ...args: string[]) => Promise<string>,
    ): Promise<string> {
        const matches: Array<{ index: number; match: string; args: string[] }> = [];
        let m: RegExpExecArray | null;
        while ((m = regex.exec(input)) !== null) {
            matches.push({ index: m.index, match: m[0], args: Array.from(m).slice(1) });
        }
        let result = '';
        let lastIndex = 0;
        for (const { index, match, args } of matches) {
            result += input.slice(lastIndex, index);
            result += await replacer(match, ...args);
            lastIndex = index + match.length;
        }
        result += input.slice(lastIndex);
        return result;
    }

    // 处理块级公式 (\[...\])
    text = await replaceAsync(text, /\\\[([\s\S]*?)\\\]/g, async (_match: string, latex: string) => {
        const ooxml = await latexToOoxml(latex.trim(), true);
        equations.push({
            type: 'block',
            ooxml,
            placeholder: `<p math="true">EQUATION_${equations.length}</p>`,
        });
        return `<p math="true">EQUATION_${equations.length - 1}</p>`;
    });

    // 处理行内公式 (\(...\))
    text = await replaceAsync(text, /\\\(([\s\S]*?)\\\)/g, async (_match: string, content: string) => {
        const ooxml = await latexToOoxml(content.trim(), false);
        equations.push({
            type: 'inline',
            ooxml,
            placeholder: `<span math="true">EQUATION_${equations.length}</span>`,
        });
        return `<span math="true">EQUATION_${equations.length - 1}</span>`;
    });

    // 处理块级公式 ($$...$$)
    text = await replaceAsync(text, /\$\$([\s\S]*?)\$\$/g, async (_match: string, latex: string) => {
        const ooxml = await latexToOoxml(latex.trim(), true);
        equations.push({
            type: 'block',
            ooxml,
            placeholder: `<p math="true">EQUATION_${equations.length}</p>`,
        });
        return `<p math="true">EQUATION_${equations.length - 1}</p>`;
    });

    // 处理行内公式 ($...$)，使用 pandoc 边界规则 + 启发式判定，
    // 排除货币/普通文本（如 "$1.5,$1.5"、"$5 apples and $3"、"价格$100和$200"）
    text = await replaceAsync(text, INLINE_DOLLAR_RE, async (_match: string, content: string) => {
        // 内容不像 LaTeX 公式（含自然语言、纯数字货币等）时保持原样
        if (!looksLikeInlineMath(content)) {
            return _match;
        }

        const ooxml = await latexToOoxml(content.trim(), false);
        equations.push({
            type: 'inline',
            ooxml,
            placeholder: `<span math="true">EQUATION_${equations.length}</span>`,
        });
        return `<span math="true">EQUATION_${equations.length - 1}</span>`;
    });

    return { text, equations };
}



async function mapJoinAsync<T>(
    arr: T[],
    fn: (item: T, index: number, array: T[]) => Promise<string> | string
): Promise<string> {
    const results = await Promise.all(arr.map(fn));
    return results.join('');
}

/**
 * 检查容器最后一个"有意义"的顶层节点是否为列表(ul/ol)，
 * 如果是，给该列表追加一个空条目，避免它成为 body 中最后一个带编号的段落
 * （紧邻 sectPr 时 Word 有几率丢失最后一项的编号/项目符号）。
 */
function ensureListNotLastTopLevelElement(container: HTMLElement) {
    let lastEl: Element | null = null;

    for (let i = container.childNodes.length - 1; i >= 0; i--) {
        const n = container.childNodes[i];
        if (n.nodeType === Node.ELEMENT_NODE) {
            lastEl = n as Element;
            break;
        }
        // 遇到非空白文本节点，说明最后内容不是列表，直接跳过
        if (n.nodeType === Node.TEXT_NODE && (n.textContent || '').trim() !== '') {
            break;
        }
        // 空白文本节点继续往前找
    }

    if (lastEl && ['ul', 'ol'].includes(lastEl.tagName.toLowerCase())) {
        const emptyLi = document.createElement('li');
        emptyLi.setAttribute('data-pad', '1'); // 打标记，便于后续识别/清理
        emptyLi.innerHTML = ''; // 零宽字符，避免被当成空节点丢弃
        lastEl.appendChild(emptyLi);
    }
}

/**
 * 转换HTML为OOXML
 * @param {string} html HTML字符串
 * @returns {string} OOXML字符串
 */
async function htmlToOOXML(html = '', equations: any[], ctx: ConversionContext): Promise<{ html: string, ooxml: string }[]> {

    // 创建临时DOM元素来解析HTML
    const div = document.createElement('div');
    div.innerHTML = html;

    // ★ 新增：如果最后一个顶层元素是列表，给它追加一个空条目
    ensureListNotLastTopLevelElement(div);

    // 检查是否包含列表
    const hasLists = div.querySelector('ul, ol') !== null;

    /**
     * 分析表格每列的内容类型
     * @param rows 表格行数组
     * @returns 每列的内容类型数组
     */
    function analyzeColumnTypes(rows: HTMLTableRowElement[]): string[] {
        // 跳过表头，从第二行开始分析
        const dataRows = rows.slice(1);
        if (dataRows.length === 0) return Array(rows[0]?.children.length || 0).fill('text');

        const columnCount = Math.max(...rows.map(row => Array.from(row.children).length));
        const columnTypes: string[] = Array(columnCount).fill('text');

        // 遍历每一列
        for (let colIndex = 0; colIndex < columnCount; colIndex++) {
            let numericCount = 0;
            let unitCount = 0;
            let totalCount = 0;

            // 检查该列的所有单元格
            for (const row of dataRows) {
                if (colIndex >= row.children.length) continue;

                const cell = row.children[colIndex] as HTMLElement;
                const text = cell.textContent?.trim() || '';
                totalCount++;

                // 检查是否为数值（包括百分比、带单位的数值等）
                if (/^-?\d+(\.\d+)?(%|kg|m|cm|g|s|min|h)?$/.test(text)) {
                    numericCount++;

                    // 检查是否带单位
                    if (/^-?\d+(\.\d+)?(%|kg|m|cm|g|s|min|h)$/.test(text)) {
                        unitCount++;
                    }
                }
            }

            // 如果大部分是数值，则将该列标记为数值类型
            if (numericCount > totalCount * 0.7) {
                columnTypes[colIndex] = unitCount > numericCount * 0.5 ? 'unit' : 'numeric';
            }
        }

        return columnTypes;
    }


    /**
     * 根据样式配置生成边框 XML
     */
    function buildBorderXml(border?: BorderStyle): string {
        if (!border || border.type === 'nil') {
            return 'w:val="nil"';
        }

        const size = border.size || 6;
        const color = border.color || '000000';
        const space = border.space || 0;

        return `w:val="${border.type}" w:sz="${size}" w:space="${space}" w:color="${color}"`;
    }

    /**
     * 修改后的 processTable 函数
     */
    async function processTable(
        node: HTMLElement,
        styleConfig: TableStyle = TABLE_PRESETS.THREE_LINE
    ): Promise<string> {
        const rows = Array.from(node.getElementsByTagName('tr'));
        const columnCount = Math.max(...rows.map(row => Array.from(row.children).length));
        const cellWidth = Math.floor(9000 / columnCount);

        // 分析列类型（如果启用自动对齐）
        const columnTypes = styleConfig.alignment?.autoAlign
            ? analyzeColumnTypes(rows)
            : Array(columnCount).fill('text');

        const tableStr = await mapJoinAsync(rows, async (row, rowIndex, rowArray) => {
            const isFirstRow = rowIndex === 0;
            const isLastRow = rowIndex === rowArray.length - 1;

            const cellStr = await mapJoinAsync(
                Array.from(row.children),
                async (cell, cellIndex) => {
                    const alignType = determineAlignment(
                        columnTypes[cellIndex],
                        isFirstRow,
                        styleConfig
                    );

                    return await processTableCellWithStyle(
                        cell as HTMLElement,
                        isFirstRow,
                        isLastRow,
                        rowIndex,
                        alignType,
                        styleConfig
                    );
                }
            );

            return `<w:tr>${cellStr}</w:tr>`;
        });

        // 构建表格边框配置
        const borders = styleConfig.borders;
        const tableBordersXml = `
    <w:tblBorders>
      <w:top ${buildBorderXml(borders.headerTop || borders.outer)}/>
      <w:left ${buildBorderXml(borders.outer)}/>
      <w:bottom ${buildBorderXml(borders.tableBottom || borders.outer)}/>
      <w:right ${buildBorderXml(borders.outer)}/>
      <w:insideH ${buildBorderXml(borders.innerHorizontal)}/>
      <w:insideV ${buildBorderXml(borders.innerVertical)}/>
    </w:tblBorders>
  `;

        return `
    <w:tbl>
      <w:tblPr>
        <w:tblStyle w:val="TableGrid"/>
        <w:tblW w:w="5000" w:type="pct"/>
        ${tableBordersXml}
        <w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" 
                   w:firstColumn="1" w:lastColumn="0" 
                   w:noHBand="0" w:noVBand="1"/>
      </w:tblPr>
      <w:tblGrid>
        ${Array(columnCount).fill(`<w:gridCol w:w="${cellWidth}"/>`).join('')}
      </w:tblGrid>
      ${tableStr}
    </w:tbl>
  `;
    }

    /**
     * 修改后的单元格处理函数
     */
    async function processTableCellWithStyle(
        cell: HTMLElement,
        isHeader: boolean,
        isLastRow: boolean,
        rowIndex: number,
        alignType: string,
        styleConfig: TableStyle
    ): Promise<string> {
        const borders = styleConfig.borders;
        const margin = styleConfig.cellMargin || { top: 100, left: 100, bottom: 100, right: 100 };

        // 确定单元格样式
        let cellStyle: CellStyle | undefined;
        if (isHeader) {
            cellStyle = styleConfig.cells.header;
        } else {
            const dataRows = styleConfig.cells.dataRows;
            if (dataRows?.odd && dataRows?.even) {
                // 隔行变色
                cellStyle = rowIndex % 2 === 1 ? dataRows.odd : dataRows.even;
            } else {
                cellStyle = dataRows?.default;
            }
        }

        // 构建单元格边框
        let tcBorders = '<w:tcBorders>';

        if (isHeader && borders.headerTop) {
            tcBorders += `<w:top ${buildBorderXml(borders.headerTop)}/>`;
        }

        if (isHeader && borders.headerBottom) {
            tcBorders += `<w:bottom ${buildBorderXml(borders.headerBottom)}/>`;
        } else if (isLastRow && borders.tableBottom) {
            tcBorders += `<w:bottom ${buildBorderXml(borders.tableBottom)}/>`;
        } else if (borders.innerHorizontal && !isLastRow) {
            tcBorders += `<w:bottom ${buildBorderXml(borders.innerHorizontal)}/>`;
        }

        if (borders.innerVertical) {
            tcBorders += `<w:left ${buildBorderXml(borders.innerVertical)}/>`;
            tcBorders += `<w:right ${buildBorderXml(borders.innerVertical)}/>`;
        }

        tcBorders += '</w:tcBorders>';

        // 构建单元格属性
        const tcPr = `
    <w:tcPr>
      ${tcBorders}
      ${cellStyle?.backgroundColor ? `<w:shd w:val="clear" w:fill="${cellStyle?.backgroundColor}"/>` : ''}
      <w:vAlign w:val="${cellStyle?.verticalAlign || 'center'}"/>
      <w:tcMar>
        <w:top w:w="${margin.top}" w:type="dxa"/>
        <w:left w:w="${margin.left}" w:type="dxa"/>
        <w:bottom w:w="${margin.bottom}" w:type="dxa"/>
        <w:right w:w="${margin.right}" w:type="dxa"/>
      </w:tcMar>
    </w:tcPr>
  `;

        // 构建文本属性
        const textColor = cellStyle?.fontColor || '000000';
        const isBold = cellStyle?.bold || false;

        const rPr = `
    <w:rPr>
      <w:color w:val="${textColor}"/>
      ${isBold ? '<w:b/>' : ''}
    </w:rPr>
  `;

        // 处理单元格内容（保持原有逻辑）
        const cellContent = await mapJoinAsync(Array.from(cell.childNodes), (node: Node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                const text = node.textContent || '';
                return text.trim() ? `<w:r>${rPr}<w:t>${escapeXmlSpecialChars(text)}</w:t></w:r>` : '';
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                const element = node as HTMLElement;
                if (element.tagName.toLowerCase() === 'span' && element.getAttribute('math')) {
                    const index = parseInt(element.textContent?.replace('EQUATION_', '') || '0');
                    if (equations[index]) {
                        const ooxml = normalizeOmmlRoot(equations[index].ooxml, 'inline');
                        return `<w:r>${rPr}${ooxml}</w:r>`;
                    }
                }
                return processNode(element as HTMLElement, true);
            }
            return Promise.resolve('');
        });

        const alignValue = getAlignmentValue(alignType);

        return `
    <w:tc>
      ${tcPr}
      <w:p>
        <w:pPr>
          <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
          <w:jc w:val="${alignValue}"/>
          <w:ind w:left="0" w:right="0" w:firstLine="0"/>
        </w:pPr>
        ${cellContent}
      </w:p>
    </w:tc>
  `;
    }

    /**
     * 修改后的对齐方式确定函数
     */
    function determineAlignment(
        columnType: string,
        isHeader: boolean,
        styleConfig: TableStyle
    ): string {
        if (!styleConfig.alignment?.autoAlign) {
            return isHeader
                ? (styleConfig.alignment?.header || 'left')
                : (styleConfig.alignment?.data || 'left');
        }

        if (isHeader && styleConfig.alignment?.header) {
            return styleConfig.alignment.header;
        }

        switch (columnType) {
            case 'numeric':
            case 'unit':
                return 'right';
            default:
                return styleConfig.alignment?.data || 'left';
        }
    }

    // 辅助函数：获取 Word 对齐值
    function getAlignmentValue(alignType: string): string {
        const alignMap: Record<string, string> = {
            'left': 'left',
            'center': 'center',
            'right': 'right',
            'decimal': 'right',
        };
        return alignMap[alignType] || 'left';
    }

    // 确定样式名称
    function getStyleName(level: number, isOrdered: boolean) {
        if (!isOrdered) return 'ListNumber2';
        switch (level) {
            case 0: return 'ListNumber';
            case 1: return 'ListNumber2';
            case 2: return 'ListNumber3';
            default: return `ListNumber${level + 1}`;
        }
    };

    /**
     * 修改后的processListItem函数
     */
    async function processListItem(li: HTMLElement, isOrdered: boolean, level: number, listId: number, startValue?: number): Promise<string> {

        let result = '';
        const state = ctx.getOrCreateListState(listId, level, isOrdered, startValue);

        // 分离直接子节点：过滤掉嵌套列表
        const directChildren = Array.from(li.childNodes).filter(child =>
            child.nodeType === Node.TEXT_NODE ||
            (child.nodeType === Node.ELEMENT_NODE &&
                !['ul', 'ol'].includes((child as HTMLElement).nodeName.toLowerCase()))
        );

        // 把子节点按 <p> 分组
        const pNodes = directChildren.filter(child =>
            child.nodeType === Node.ELEMENT_NODE &&
            (child as HTMLElement).tagName.toLowerCase() === 'p'
        );
        const nonPNodes = directChildren.filter(child =>
            !(child.nodeType === Node.ELEMENT_NODE &&
                (child as HTMLElement).tagName.toLowerCase() === 'p')
        );

        // 第一段（或非p节点）：作为列表项内容，带编号
        const firstContent = await mapJoinAsync(
            pNodes.length > 0 ? [pNodes[0], ...nonPNodes] : nonPNodes,
            (child) => processNode(child as HTMLElement, true, level + 1, listId)
        );

        const paragraphStyle = ctx.getStyle().paragraph;
        const numberingRPr = buildParagraphTextProperties(paragraphStyle);
        const baseIndent = level * 360;
        const firstLineIndentTwips = paragraphStyle.firstLineIndent
            ? Math.round(paragraphStyle.firstLineIndent * 20) : 0;
        const hangingIndent = 360;
        const leftIndent = baseIndent + firstLineIndentTwips + hangingIndent;
        const styleName = getStyleName(level, isOrdered); // 抽出来复用

        result += `
        <w:p>
            <w:pPr>
                <w:pStyle w:val="${styleName}${listId}"/>
                <w:numPr>
                    <w:ilvl w:val="${level}"/>
                    <w:numId w:val="${listId}"/>
                </w:numPr>
                <w:ind w:left="${leftIndent}" w:hanging="${hangingIndent}"/>
                ${numberingRPr}
            </w:pPr>
            ${firstContent}
        </w:p>
    `;

        // 后续 <p>（从第二个开始）：单独段落，不带编号，缩进对齐
        for (let i = 1; i < pNodes.length; i++) {
            const extraContent = await processNode(
                pNodes[i] as HTMLElement, true, level + 1, listId
            );
            result += `
        <w:p>
            <w:pPr>
                <w:ind w:left="${leftIndent}" w:firstLine="0"/>
                ${numberingRPr}
            </w:pPr>
            ${extraContent}
        </w:p>
        `;
        }

        ctx.incrementListNumber(listId, level);

        // 处理嵌套列表
        const nestedLists = Array.from(li.children).filter(child => ['ul', 'ol'].includes(child.tagName.toLowerCase()));
        for (const nestedList of nestedLists) {
            const isNestedOrdered = nestedList.tagName.toLowerCase() === 'ol';
            const nestedStartValue = nestedList.getAttribute('start') ? parseInt(nestedList.getAttribute('start')!) : undefined;
            const nestedListId = ctx.generateNewListId();
            const nestedItems = Array.from(nestedList.children);
            for (const nestedItem of nestedItems) {
                result += await processListItem(nestedItem as HTMLElement, isNestedOrdered, level + 1, nestedListId, nestedStartValue);
            }
        }

        return result;
    }

    async function processImage(node: HTMLImageElement, inline: boolean): Promise<string> {
        if (!node) return '';
        const dataUrl = node.getAttribute('src') || '';
        const title = node.getAttribute('alt') || '';
        const imageHeight = node.getAttribute('height') || "";
        const imageWidth = node.getAttribute('width') || "";
        let base64 = '';
        let imageType = '';
        let buffer: any = null;
        // 判断是否是 base64 图片链接
        const isBase64Image = /^data:image\/[a-zA-Z]+;base64,/.test(dataUrl);

        if (isBase64Image) {
            imageType = dataUrl.split(',')[0].match(/:(.*?);/)?.[1] || '';
            base64 = dataUrl.split(',')[1];
            buffer = base64ToBuffer(base64);
        } else {
            // 不是 base64，尝试下载图片并转成 base64
            try {
                const base64Url = await proxyImage(dataUrl);
                if (base64Url) {
                    imageType = base64Url.split(',')[0].match(/:(.*?);/)?.[1] || '';
                    base64 = base64Url.split(',')[1];
                    buffer = base64ToBuffer(base64);
                } else {
                    return '';
                }
            } catch (err) {
                console.error("获取图片失败:", err);
                return '';
            }
        }
        const id = Math.floor(Date.now() * Math.random());
        const imageId = `rId${id}`;

        ctx.addImage(imageId, base64, imageType)

        // 获取图片原始尺寸
        let pxWidth = 600;
        let pxHeight = 400;
        try {
            if (buffer) {
                const { width, height } = imageSize(buffer);
                pxWidth = Number(imageWidth || width || pxWidth);
                pxHeight = Number(imageHeight || height || pxHeight);
            }
        } catch (e) {
            console.warn("无法获取图片尺寸，使用默认值 400x400");
        }

        // 设定参数
        const dpi = 96;
        const emuPerInch = 914400;
        const maxWidthCm = 14.8;
        const maxCx = maxWidthCm * 360000; // 最大宽度的 EMU 值

        // 原始尺寸（EMU）
        let cx = Math.round((pxWidth / dpi) * emuPerInch);
        let cy = Math.round((pxHeight / dpi) * emuPerInch);

        // 如果超出最大宽度，等比缩小
        if (cx > maxCx) {
            const ratio = maxCx / cx;
            cx = Math.round(cx * ratio);
            cy = Math.round(cy * ratio);
        }
        const images = ctx.getImages();
        const xml = `<w:r>
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:docPr id="${images.length}" name="Image ${images.length}"/>
          <wp:cNvGraphicFramePr>
            <a:graphicFrameLocks noChangeAspect="1"/>
          </wp:cNvGraphicFramePr>
          <a:graphic>
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic>
                <pic:nvPicPr>
                  <pic:cNvPr id="${images.length}" name=""/>
                  <pic:cNvPicPr/>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="${imageId}"/>
                  <a:stretch>
                    <a:fillRect/>
                  </a:stretch>
                </pic:blipFill>
                <pic:spPr>
                  <a:xfrm>
                    <a:off x="0" y="0"/>
                    <a:ext cx="${cx}" cy="${cy}"/>
                  </a:xfrm>
                  <a:prstGeom prst="rect">
                    <a:avLst/>
                  </a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>`;

        if (inline) {
            return xml;
        }
        let titleXml = '';
        if (title && title !== 'none') {
            const fontFamily = ctx.getStyle().paragraph?.fontFamily || 'Times New Roman';
            titleXml = `
            <w:p>
                <w:pPr>
                    <w:pStyle w:val="Caption"/>
                    <w:keepLines/>
                    <w:spacing w:before="60" w:after="120" w:line="240" w:lineRule="auto"/>
                    <w:jc w:val="center"/>
                    <w:ind w:left="0" w:right="0" w:firstLine="0"/>
                    <w:rPr>
                        <w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:eastAsia="宋体"/>
                        <w:sz w:val="21"/>
                        <w:szCs w:val="21"/>
                        <w:b w:val="false"/>
                        <w:bCs w:val="false"/>
                    </w:rPr>
                </w:pPr>
                <w:r>
                    <w:rPr>
                        <w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:eastAsia="宋体"/>
                        <w:sz w:val="21"/>
                        <w:szCs w:val="21"/>
                        <w:b w:val="false"/>
                        <w:bCs w:val="false"/>
                    </w:rPr>
                    <w:t xml:space="preserve">${escapeXmlSpecialChars(title)}</w:t>
                </w:r>
            </w:p>`
        }
        return `
        <w:p>
            <w:pPr>
                <w:jc w:val="center"/>
                <w:ind w:left="0" w:right="0" w:firstLine="0"/>
            </w:pPr>
            ${xml}
        </w:p>
        ${titleXml}
        `;
    }

    /**
     * 构建段落属性的 OOXML
     */
    function buildParagraphProperties(paragraphStyle: ParagraphStyle): string {
        if (!paragraphStyle) {
            return '';
        }

        const props: string[] = [];

        // 对齐方式

        if (paragraphStyle.alignment) {
            props.push(`<w:jc w:val="${paragraphStyle.alignment}"/>`);
        }

        // 段前间距 (pt 转换为 twips: 1pt = 20 twips)
        if (paragraphStyle.spaceBefore !== undefined && paragraphStyle.spaceBefore > 0) {
            const twips = Math.round(paragraphStyle.spaceBefore * 20);
            props.push(`<w:spacing w:before="${twips}"/>`);
        }

        // 段后间距 (pt 转换为 twips)
        if (paragraphStyle.spaceAfter !== undefined && paragraphStyle.spaceAfter > 0) {
            const twips = Math.round(paragraphStyle.spaceAfter * 20);
            props.push(`<w:spacing w:after="${twips}"/>`);
        }

        // 行距 (倍数转换为 OOXML line 值: 倍数 * 240)
        if (paragraphStyle.lineSpacing !== undefined && paragraphStyle.lineSpacing > 0) {
            const lineValue = Math.round(paragraphStyle.lineSpacing * 240);
            props.push(`<w:spacing w:line="${lineValue}" w:lineRule="auto"/>`);
        }

        // 首行缩进 (pt 转换为 twips)
        if (paragraphStyle.firstLineIndent !== undefined && paragraphStyle.firstLineIndent !== 0) {
            const twips = Math.round(paragraphStyle.firstLineIndent * 20);
            props.push(`<w:ind w:firstLine="${twips}"/>`);
        }

        const textProps = buildParagraphTextProperties(paragraphStyle);
        if (textProps) {
            props.push(textProps);
        }

        // 如果没有任何属性，返回空字符串
        if (props.length === 0) {
            return '';
        }

        // 返回完整的段落属性标签
        return `<w:pPr><w:pStyle w:val="Normal"/>${props.join('')}</w:pPr>`;
    }

    /**
     * 构建段落级别的文本属性
     */
    function buildParagraphTextProperties(paragraphStyle?: ParagraphStyle): string {

        if (!paragraphStyle) {
            return '';
        }

        const props: string[] = [];

        // 字体大小 (pt 转换为半点: 1pt = 2 half-points)
        if (paragraphStyle.fontSize !== undefined && paragraphStyle.fontSize > 0) {
            const halfPoints = Math.round(paragraphStyle.fontSize * 2);
            props.push(`<w:sz w:val="${halfPoints}"/>`);
            props.push(`<w:szCs w:val="${halfPoints}"/>`); // 复杂字体（如中文）的字号
        }

        // 字体
        if (paragraphStyle.fontFamily) {
            props.push(`<w:rFonts w:ascii="${paragraphStyle.fontFamily}" w:hAnsi="${paragraphStyle.fontFamily}" w:eastAsia="${paragraphStyle.fontFamily}"/>`);
        }

        // 颜色 (移除 # 号)
        if (paragraphStyle.color) {
            const color = paragraphStyle.color.replace('#', '');
            props.push(`<w:color w:val="${color}"/>`);
        }

        // 加粗
        //<w:b w:val="false"/>
        //<w:bCs w:val="false"/>
        if (paragraphStyle.bold) {
            props.push('<w:b/>');
            props.push('<w:bCs/>');
        } else {
            props.push('<w:b w:val="false"/>');
            props.push('<w:bCs w:val="false"/>');
        }

        // 斜体
        if (paragraphStyle.italic) {
            props.push('<w:i/>');
        } else {
            props.push('<w:i w:val="false"/>');
        }

        // 下划线
        if (paragraphStyle.underline) {
            props.push(`<w:u w:val="${paragraphStyle.underlineType || 'single'}"/>`);
        }

        // 删除线
        if ((paragraphStyle as any).strike) {
            props.push('<w:strike/>');
        }

        // 上标
        if (paragraphStyle.superscript) {
            props.push('<w:vertAlign w:val="superscript"/>');
        }

        // 下标
        if (paragraphStyle.subscript) {
            props.push('<w:vertAlign w:val="subscript"/>');
        }

        if (props.length === 0) {
            return '';
        }

        return `<w:rPr>${props.join('')}</w:rPr>`;
    }

    async function processParagraph(node: HTMLElement, equations: any[], inline: boolean, level: number, style: WordStyleConfig): Promise<string> {

        // 构建段落属性
        const paragraphProps = buildParagraphProperties(style.paragraph);
        // 获取属性
        const isMath = node.getAttribute('math');
        if (isMath) {
            const index = parseInt((node.textContent || '').replace('EQUATION_', ''));
            if (equations[index]) {
                if (inline) {
                    const ooxml = normalizeOmmlRoot(equations[index].ooxml, 'inline');
                    return `<w:br/><w:r>${ooxml}</w:r><w:br/>`;
                }
                // return `<w:p>
                //            <w:pPr>
                //             <w:pStyle w:val="Normal"/>
                //            </w:pPr>
                //           <w:r>${equations[index].ooxml}</w:r>
                //       </w:p>`;
                const ooxml = normalizeOmmlRoot(equations[index].ooxml, 'display');
                return `<w:p>
                           ${paragraphProps}
                          ${ooxml}
                      </w:p>`;
            }
        }

        const content = await mapJoinAsync<ChildNode>(Array.from(node.childNodes), ((child: ChildNode) => processNode(child as any, true, level + 1)));

        if (inline) {
            return content;
        }

        //          <w:pPr>
        //     <w:pStyle w:val="Normal"/>
        // </w:pPr>

        return `
        <w:p>
            ${paragraphProps}
            ${content}
        </w:p>
        `;
    }

    function ensureImageLoaded(img: HTMLImageElement): Promise<HTMLImageElement> {
        return new Promise((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
                resolve(img); // 已经加载好了
            } else {
                img.onload = () => resolve(img);
                img.onerror = () => resolve(img); // 防止卡住
            }
        });
    }

    async function waitForAllImagesInNode(rootNode: HTMLElement): Promise<void> {
        const images = rootNode.querySelectorAll('img') as unknown as HTMLImageElement[];

        const loadPromises: Promise<HTMLImageElement>[] = [];

        for (const img of images) {
            const src = img.getAttribute('src') || '';
            const isBase64 = /^data:image\/[a-zA-Z]+;base64,/.test(src);

            if (isBase64) {
                loadPromises.push(ensureImageLoaded(img));
            }
        }

        await Promise.all(loadPromises); // 只等待 base64 图片加载完成
    }

    /**
     * 把一个 {REF:bookmark:"display"} / {PAGEREF:..} 占位符
     * 还原成 Word 三段式字段 OOXML
     */
    function buildFieldOoxml(type: string, bookmark: string, display: string, rPr: string = ''): string {
        const instrText = type === 'PAGEREF'
            ? ` PAGEREF ${bookmark} \\h `
            : ` REF ${bookmark} \\h `;

        return `
            <w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>
            <w:r>${rPr}<w:instrText xml:space="preserve">${escapeXmlSpecialChars(instrText)}</w:instrText></w:r>
            <w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>
            <w:r>${rPr}<w:t xml:space="preserve">${escapeXmlSpecialChars(display)}</w:t></w:r>
            <w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>
        `.trim();
    }
    type PlaceholderSegment =
        | { kind: 'text'; value: string }
        | { kind: 'ref'; refType: string; bookmark: string; display: string }
        | { kind: 'mark'; name: string; id: string };

    /**
     * 把含有占位符的文本拆成 [ {type:'text'|'ref'|'mark', ...} ] 片段
     */
    function splitPlaceholders(text: string): PlaceholderSegment[] {
        const pattern = /\{(?:(REF|PAGEREF):([^:]+):"([^"]*)"|(MARK):([^:]+):(\d+))\}/g;
        const segments: PlaceholderSegment[] = [];

        let lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = pattern.exec(text)) !== null) {
            if (match.index > lastIndex) {
                segments.push({ kind: 'text', value: text.slice(lastIndex, match.index) });
            }

            if (match[1]) {
                // REF | PAGEREF
                segments.push({
                    kind: 'ref',
                    refType: match[1],
                    bookmark: match[2],
                    display: match[3],
                });
            } else if (match[4]) {
                // MARK
                segments.push({
                    kind: 'mark',
                    name: match[5],
                    id: match[6],
                });
            }

            lastIndex = pattern.lastIndex;
        }

        if (lastIndex < text.length) {
            segments.push({ kind: 'text', value: text.slice(lastIndex) });
        }

        return segments;
    }

    function processCode(codeText: string): string {
        // 按换行符拆分成数组
        const lines = codeText.split(/\r?\n/);

        // 每行一个 <w:p>，加 spacing 控制行距
        const lineParagraphs = lines.map((line: string) => `
        <w:p>
            <w:pPr>
                <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/> 
                <w:ind w:left="0" w:right="0" w:firstLine="0"/>
            </w:pPr>
            <w:r>
                <w:rPr>
                    <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>
                    <w:sz w:val="20"/> 
                </w:rPr>
                <w:t xml:space="preserve">${escapeXmlSpecialChars(line) || ''}</w:t>
            </w:r>
        </w:p>
    `).join('');

        return `
    <w:tbl>
        <w:tblPr>
            <w:tblW w:w="5000" w:type="pct"/>
            <w:tblBorders>
                <w:top w:val="single" w:sz="4" w:space="0" w:color="D3D3D3"/>
                <w:left w:val="single" w:sz="4" w:space="0" w:color="D3D3D3"/>
                <w:bottom w:val="single" w:sz="4" w:space="0" w:color="D3D3D3"/>
                <w:right w:val="single" w:sz="4" w:space="0" w:color="D3D3D3"/>
            </w:tblBorders>
            <w:tblCellMar>
                <w:top w:w="100" w:type="dxa"/>   
                <w:bottom w:w="100" w:type="dxa"/>
                <w:left w:w="200" w:type="dxa"/>  
                <w:right w:w="200" w:type="dxa"/>
            </w:tblCellMar>
        </w:tblPr>
        <w:tr>
            <w:tc>
                <w:tcPr>
                    <w:shd w:val="clear" w:color="auto" w:fill="F5F5F5"/>
                </w:tcPr>
                ${lineParagraphs}
            </w:tc>
        </w:tr>
    </w:tbl>`;
    }

    /**
     * 处理标题
     */
    async function processHeading(
        node: HTMLElement,
        equations: any[],
        styleConfig: WordStyleConfig
    ) {
        const level = parseInt(node.tagName[1]) as 1 | 2 | 3 | 4 | 5 | 6;

        let headingKey: keyof typeof styleConfig.headings;
        let wordStyleName: string;

        if (level === 1) {
            headingKey = 'h1';
            wordStyleName = 'Title';
        } else {
            headingKey = `h${level - 1}` as keyof typeof styleConfig.headings;
            wordStyleName = `Heading${level - 1}`;
        }

        const style = styleConfig.headings[headingKey];

        const parseFontSize = (fontSize: string): number => {
            const ptValue = fontSize.endsWith('pt')
                ? parseFloat(fontSize)
                : parseFloat(fontSize);
            return ptValue * 2;
        };

        const fontSize = parseFontSize(style.fontSize);
        const boldTag = style.bold ? "<w:b/>" : "";
        const italicTag = style.italic ? "<w:i/>" : "";
        const underlineTag = style.underline ? `<w:u w:val="${style.underlineType || 'single'}"/>` : "";
        const strikeTag = (style as any).strike ? '<w:strike/>' : "";

        const alignment = `<w:jc w:val="${style.alignment}"/>`;

        const spacingTag = `
            <w:spacing 
                w:before="${style.spaceBefore * 20}" 
                w:after="${style.spaceAfter * 20}" 
                w:line="${Math.round(style.lineSpacing * 240)}" 
                w:lineRule="auto"
            />
        `;
        const indentTag = `<w:ind w:left="0" w:firstLine="0"/>`;

        const content = await mapJoinAsync(Array.from(node.childNodes), (child) =>
            processNode(child as HTMLElement, true, 0, 0, {
                fontSize: style.fontSize ? parseFloat(style.fontSize) : undefined,
                fontFamily: style.fontFamily,
                bold: style.bold,
                italic: style.italic,
                underline: style.underline,
                strike: (style as any).strike
            })
        );

        return `
            <w:p>
                <w:pPr>
                    <w:pStyle w:val="${wordStyleName}"/>
                    ${alignment}
                    ${spacingTag}
                    ${indentTag}
                    <w:rPr>
                        <w:rFonts w:ascii="${style.fontFamily}" w:hAnsi="${style.fontFamily}" w:eastAsia="${style.fontFamily}"/>
                        <w:sz w:val="${fontSize}"/>
                        <w:szCs w:val="${fontSize}"/>
                        ${boldTag}
                        ${italicTag}
                        ${underlineTag}
                        ${strikeTag}
                    </w:rPr>
                </w:pPr>
                ${content}
            </w:p>
        `;
    }

    // 递归处理DOM节点
    async function processNode(node: HTMLElement, inline: boolean, level = 0, listId = 0, styleProps = {}, rootCommentId?: string): Promise<string> {
        // console.log(node.tagName)
        switch (node.nodeType) {
            case Node.ELEMENT_NODE:
                switch (node.tagName.toLowerCase()) {
                    case 'p':
                        // 判断子节点是否只有img
                        const isOnlyImg = Array.from(node.childNodes).every((child) => child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toLowerCase() === 'img');
                        if (isOnlyImg) {
                            return await processImage(node.childNodes[0] as HTMLImageElement, false);
                        }
                        return processParagraph(node, equations, inline, level, ctx.getStyle());
                    case 'h1':
                    case 'h2':
                    case 'h3':
                    case 'h4':
                    case 'h5':
                    case 'h6':
                        return await processHeading(node, equations, ctx.getStyle());
                    // console.log(node.tagName)
                    // const level = node.tagName[1];
                    // return `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr><w:r><w:t>${node.textContent}</w:t></w:r></w:p>`;
                    case 'strong':
                    case 'b':
                        // 修改这里，使用map处理子节点而不是直接使用textContent
                        const bStr = await mapJoinAsync(Array.from(node.childNodes), (
                            (child: HTMLElement) => processNode(
                                child,
                                inline,
                                level + 1,
                                listId,
                                {
                                    ...styleProps,
                                    bold: true
                                }
                            ))
                        );

                        return inline ? bStr : `<w:p>${bStr}</w:p>`;
                    case 'em':
                    case 'i':
                        // return `<w:r><w:rPr><w:i/></w:rPr><w:t>${node.textContent}</w:t></w:r>`;
                        const iStr = await mapJoinAsync(Array.from(node.childNodes), (
                            (child: HTMLElement) => processNode(
                                child,
                                inline,
                                level + 1,
                                listId,
                                {
                                    ...styleProps,
                                    italic: true
                                }
                            ))
                        );
                        return inline ? iStr : `<w:p>${iStr}</w:p>`;
                    case 'u':
                        const uType = node.getAttribute('type') || 'single';
                        const uStr = await mapJoinAsync(Array.from(node.childNodes), (
                            (child: HTMLElement) => processNode(
                                child,
                                inline,
                                level + 1,
                                listId,
                                {
                                    ...styleProps,
                                    underline: true,
                                    underlineType: uType
                                }
                            ))
                        );
                        return inline ? uStr : `<w:p>${uStr}</w:p>`;
                    case 's':
                    case 'strike':
                        const sStr = await mapJoinAsync(Array.from(node.childNodes), (
                            (child: HTMLElement) => processNode(
                                child,
                                inline,
                                level + 1,
                                listId,
                                {
                                    ...styleProps,
                                    strike: true
                                }
                            ))
                        );
                        return inline ? sStr : `<w:p>${sStr}</w:p>`;
                    case 'ins':
                        const insId = ctx.generateNextRevisionId();
                        const insAuthor = node.getAttribute('author') || 'Sally';
                        const insDate = node.getAttribute('date') || new Date().toLocaleString();
                        const insContent = await mapJoinAsync(Array.from(node.childNodes), (child: HTMLElement) =>
                            processNode(child as any, true, level + 1, listId, styleProps)
                        );
                        return `<w:ins w:id="${insId}" w:author="${escapeXmlSpecialChars(insAuthor)}" w:date="${escapeXmlSpecialChars(insDate)}">${insContent}</w:ins>`;
                    case 'del':
                        const delId = ctx.generateNextRevisionId();
                        const delAuthor = node.getAttribute('author') || 'Sally';
                        const delDate = node.getAttribute('date') || new Date().toLocaleString();
                        const delContent = await mapJoinAsync(Array.from(node.childNodes), (child: HTMLElement) =>
                            processNode(child as any, true, level + 1, listId, { ...styleProps, isDeletion: true })
                        );
                        return `<w:del w:id="${delId}" w:author="${escapeXmlSpecialChars(delAuthor)}" w:date="${escapeXmlSpecialChars(delDate)}">${delContent}</w:del>`;
                    case 'sup':
                        // 处理上标
                        const supStr = await mapJoinAsync(Array.from(node.childNodes), (
                            (child: HTMLElement) => processNode(
                                child,
                                inline,
                                level + 1,
                                listId,
                                {
                                    ...styleProps,
                                    superscript: true
                                }
                            ))
                        );
                        return supStr;
                    case 'sub':
                        // 处理下标
                        const subStr = await mapJoinAsync(Array.from(node.childNodes), (
                            (child: HTMLElement) => processNode(
                                child,
                                inline,
                                level + 1,
                                listId,
                                {
                                    ...styleProps,
                                    subscript: true
                                }
                            ))
                        );
                        return subStr;
                    case 'ul':
                    case 'ol':
                        const isOrdered = node.tagName.toLowerCase() === 'ol';
                        const startValue = node.getAttribute('start') ? parseInt(node.getAttribute('start')!) : undefined;

                        const topListId = ctx.generateNewListId();

                        return mapJoinAsync(Array.from(node.children), (li: HTMLElement) => processListItem(li as HTMLElement, isOrdered, level, topListId, startValue));
                    // return Array.from(node.children)
                    //     .map(li => processListItem(li as HTMLElement, isOrdered, level, startValue))
                    //     .join('') //+ " <w:p> </w:p>";

                    case 'span':
                        const isInlineMath = node.getAttribute('math');
                        if (isInlineMath) {
                            const index = parseInt(node.textContent.replace('EQUATION_', ''));
                            // if (equations[index]) {
                            //     return `<w:r><w:t xml:space="preserve"> </w:t></w:r><w:r>${equations[index].ooxml}</w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>`;
                            // }
                            if (equations[index]) {
                                const ooxml = normalizeOmmlRoot(equations[index].ooxml, 'inline');
                                return `<w:r>${ooxml}</w:r>`;
                            }
                        }
                        const escapedSpanText = escapeXmlSpecialChars(node.textContent);
                        return `<w:r><w:t>${escapedSpanText}</w:t></w:r>`;
                    case 'br':
                        return `<w:br/>`;
                    case 'code':
                        const escapedCodeText = escapeXmlSpecialChars(node.textContent);
                        // if (inline) {
                        return `
                            <w:r>
                                <w:rPr>
                                    <w:shd w:val="clear" w:color="auto" w:fill="F5F5F5"/>
                                </w:rPr>
                                <w:t xml:space="preserve"> ${escapedCodeText} </w:t>
                            </w:r>`;
                    // return `<w:r><w:rPr><w:rStyle w:val="Code"/></w:rPr><w:t> ${node.textContent} </w:t></w:r>`
                    // }
                    // return processCode(node.textContent);
                    case 'pre':

                        return processCode(node.textContent);
                    case 'table':
                        return processTable(node, ctx.getStyle()?.table?.config);
                    case 'th':
                    case 'td':
                        return node.textContent || '';
                    case 'a':
                        const href = node.getAttribute('href');
                        const escapedLinkText = escapeXmlSpecialChars(node.textContent);
                        if (href) {
                            // 生成唯一的关系ID
                            const rId = `rId${Math.floor(Date.now() * Math.random())}`;
                            ctx.addHyperlink(rId, href)

                            return `
                                    <w:hyperlink r:id="${rId}" w:history="1">
                                        <w:r>
                                            <w:rPr>
                                                <w:rStyle w:val="Hyperlink"/>
                                                <w:color w:val="0000FF"/>
                                                <w:u w:val="single"/>
                                            </w:rPr>
                                            <w:t xml:space="preserve"> ${escapedLinkText} </w:t>
                                        </w:r>
                                    </w:hyperlink>
                                `;
                        }
                        return `<w:r><w:t xml:space="preserve"> ${escapedLinkText} </w:t></w:r>`;
                    case 'img':
                        return processImage(node as HTMLImageElement, inline);
                    case 'footnote':
                    case 'endnote': {
                        const noteKind = node.tagName.toLowerCase() as 'footnote' | 'endnote';
                        const existingId = node.getAttribute('id');
                        // 保留 innerHTML 以支持富文本格式（斜体、加粗等）
                        const noteText = node.innerHTML || '';
                        const noteId = ctx.addNote(noteKind, existingId, noteText);
                        if (noteKind === 'footnote') {
                            return `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${noteId}"/></w:r>`;
                        } else {
                            return `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:endnoteReference w:id="${noteId}"/></w:r>`;
                        }
                    }
                    case 'comment':
                        let commentId = node.getAttribute('id');
                        if (!commentId) {
                            commentId = Date.now().toString() + Math.random().toString(36).substring(2, 9);
                            node.setAttribute('id', commentId);
                        }
                        const author = node.getAttribute('author');
                        const date = node.getAttribute('date');
                        const commentText = node.getAttribute('text');

                        if (commentId) {
                            ctx.addComment({
                                id: commentId,
                                author: author || undefined,
                                date: date || undefined,
                                text: commentText || '',
                                parentId: rootCommentId,
                                durableId: generateDurableId()
                            });

                            // 收集当前节点及所有后代comment节点的id（深度优先）
                            function collectCommentIds(n: HTMLElement): string[] {
                                const ids: string[] = [];
                                const id = n.getAttribute('id');
                                if (id) ids.push(id);
                                for (const child of Array.from(n.children)) {
                                    if (child.tagName.toLowerCase() === 'comment') {
                                        ids.push(...collectCommentIds(child as HTMLElement));
                                    }
                                }
                                return ids;
                            }

                            // 只在根评论层（rootCommentId为空）生成扁平的range标记
                            // 子评论只注册comment数据，不生成range标记
                            if (!rootCommentId) {
                                // 这是根评论，收集所有嵌套的评论id
                                const allIds = collectCommentIds(node);

                                // 所有commentRangeStart
                                const rangeStarts = allIds.map(id =>
                                    `<w:commentRangeStart w:id="${id}"/>`
                                ).join('\n');

                                // 处理实际文本内容（需要先注册所有子评论）
                                // 递归注册所有子评论
                                function registerNestedComments(n: HTMLElement, parentRootId: string) {
                                    for (const child of Array.from(n.children)) {
                                        if (child.tagName.toLowerCase() === 'comment') {
                                            const cId = child.getAttribute('id');
                                            const cAuthor = child.getAttribute('author');
                                            const cDate = child.getAttribute('date');
                                            const cText = child.getAttribute('text');
                                            if (cId) {
                                                ctx.addComment({
                                                    id: cId,
                                                    author: cAuthor || undefined,
                                                    date: cDate || undefined,
                                                    text: cText || '',
                                                    parentId: parentRootId,
                                                    durableId: generateDurableId()
                                                });
                                                registerNestedComments(child as HTMLElement, parentRootId);
                                            }
                                        }
                                    }
                                }
                                registerNestedComments(node, commentId);

                                // 获取最深层的文本内容节点（非comment子节点）
                                async function getDeepTextContent(n: HTMLElement): Promise<string> {
                                    const parts: string[] = [];
                                    for (const child of Array.from(n.childNodes)) {
                                        if (child.nodeType === Node.ELEMENT_NODE &&
                                            (child as HTMLElement).tagName.toLowerCase() === 'comment') {
                                            parts.push(await getDeepTextContent(child as HTMLElement));
                                        } else {
                                            parts.push(await processNode(child as HTMLElement, true, level + 1, listId, styleProps, commentId));
                                        }
                                    }
                                    return parts.join('');
                                }

                                const innerContent = await getDeepTextContent(node);

                                // 所有commentRangeEnd和commentReference
                                const rangeEnds = allIds.map(id =>
                                    `<w:commentRangeEnd w:id="${id}"/>\n<w:r><w:commentReference w:id="${id}"/></w:r>`
                                ).join('\n');

                                return `${rangeStarts}\n${innerContent}\n${rangeEnds}`;
                            } else {
                                // 子评论：只处理其文本内容，不生成range标记（已在根评论处理）
                                const innerContent = await mapJoinAsync(
                                    Array.from(node.childNodes),
                                    ((child: HTMLElement) => processNode(
                                        child, true, level + 1, listId, styleProps, rootCommentId
                                    ))
                                );
                                return innerContent;
                            }
                        }
                    default:
                        return mapJoinAsync(Array.from(node.childNodes), ((child: HTMLElement) => processNode(child, false, level + 1, listId, styleProps)));
                    // return Array.from(node.childNodes).map((child: HTMLElement) => processNode(child, false, level + 1)).join('');
                }
            case Node.TEXT_NODE:
                if (node.textContent) {
                    let text = node.textContent || '';

                    // Remove leading whitespace if it contains a newline (usually HTML structural indentation)
                    text = text.replace(/^\s*\n\s*/, '');
                    // Remove trailing whitespace if it contains a newline
                    text = text.replace(/\s*\n\s*$/, '');

                    if (!text) {
                        return '';
                    }

                    // ── 检测是否含交叉引用或书签占位符 ──────────────────────
                    const PLACEHOLDER_RE = /\{(?:(?:REF|PAGEREF):[^:]+:"[^"]*"|MARK:[^:]+:\d+)\}/;
                    if (PLACEHOLDER_RE.test(text)) {
                        const segments = splitPlaceholders(text);
                        const rPr = buildParagraphTextProperties({
                            ...ctx.getStyle().paragraph,
                            ...styleProps,
                        });

                        let result = '';
                        let openBookmarkId: string | null = null;

                        for (const seg of segments) {
                            if (seg.kind === 'mark') {
                                if (openBookmarkId !== null) {
                                    result += `<w:bookmarkEnd w:id="${openBookmarkId}"/>`;
                                }
                                result += `<w:bookmarkStart w:id="${seg.id}" w:name="${escapeXmlSpecialChars(seg.name)}"/>`;
                                openBookmarkId = seg.id;
                            } else if (seg.kind === 'ref') {
                                result += buildFieldOoxml(seg.refType, seg.bookmark, seg.display, rPr);
                            } else if (seg.kind === 'text') {
                                const escaped = escapeXmlSpecialChars(seg.value);
                                if (escaped) {
                                    result += `<w:r>${rPr}<w:t xml:space="preserve">${escaped}</w:t></w:r>`;
                                }
                            }
                        }

                        if (openBookmarkId !== null) {
                            result += `<w:bookmarkEnd w:id="${openBookmarkId}"/>`;
                        }

                        return result;
                    }

                    const rPr = buildParagraphTextProperties({
                        ...ctx.getStyle().paragraph,
                        ...styleProps
                    });
                    const escapedText = escapeXmlSpecialChars(text);

                    const breakIndex = text.indexOf('\n');
                    const hasLineBreak = breakIndex >= 0;
                    if (hasLineBreak) {
                        const textParts = text.split('\n').map(part => escapeXmlSpecialChars(part));
                        const tTag = (styleProps as any).isDeletion ? 'w:delText' : 'w:t';
                        return textParts.map(part => `<w:r>${rPr}<${tTag} xml:space="preserve">${part}</${tTag}></w:r>`).join('<w:br/>');
                    }
                    const tTag = (styleProps as any).isDeletion ? 'w:delText' : 'w:t';
                    return `<w:r>${rPr}<${tTag} xml:space="preserve">${escapedText}</${tTag}></w:r>`;
                    // return `<w:r><w:t>${node.textContent}</w:t></w:r>`;
                }
                return '';
            default:
                return '';
        }
    }

    function mergeAdjacentTextNodes(div: HTMLElement) {
        const childNodes = Array.from(div.childNodes);
        const result = [];
        let i = 0;

        while (i < childNodes.length) {
            const current = childNodes[i] as HTMLElement;

            // 检查当前节点是否需要包装成段落（文本节点或span元素）
            const isTextLike = (node: HTMLElement) => {
                return node.nodeType === Node.TEXT_NODE ||
                    (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span');
            };

            if (isTextLike(current)) {
                // 收集所有相邻的文本类节点
                const textContents = [];
                let j = i;

                while (j < childNodes.length && isTextLike(childNodes[j] as HTMLElement)) {
                    const node = childNodes[j] as HTMLElement;
                    if (node.nodeType === Node.TEXT_NODE) {
                        // 过滤掉只包含空白字符且有换行的文本节点（通常是结构性换行）
                        let text = node.textContent || '';
                        text = text.replace(/^\s*\n\s*/, '').replace(/\s*\n\s*$/, '');
                        if (text) {
                            textContents.push(text);
                        }
                    } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span') {
                        textContents.push(node.outerHTML);
                    }
                    j++;
                }

                // 如果有有效内容，创建合并的段落
                if (textContents.length > 0) {
                    const pNode = document.createElement('p');
                    pNode.innerHTML = textContents.join('');
                    result.push(pNode);
                }

                // 跳过已处理的节点
                i = j;
            } else {
                // 非文本类节点直接添加
                result.push(current);
                i++;
            }
        }

        return result;
    }
    function processDiv(div: HTMLElement) {
        const mergedNodes = mergeAdjacentTextNodes(div);

        // 清空原div并添加处理后的节点
        div.innerHTML = '';
        mergedNodes.forEach(node => {
            div.appendChild(node);
        });

        return mergedNodes;
    }

    /** 映射格式到 Word 的 w:numFmt 值 */
    function mapFormat(format: NumberingStyle["format"]) {
        switch (format) {
            case "decimal":
                return "decimal"
            case "lowerLetter":
                return "lowerLetter"
            case "upperLetter":
                return "upperLetter"
            case "lowerRoman":
                return "lowerRoman"
            case "upperRoman":
                return "upperRoman"
            case "chinese":
                return "chineseCounting"
            default:
                return "decimal"
        }
    }

    function generateHeadingNumbering(config: NumberingConfig) {
        const levels: string[] = []
        const styles: string[] = []
        let levelIndex = 0

        for (const key of Object.keys(config)) {
            const style = config[key as keyof NumberingConfig]
            if (!style.enabled) {
                levelIndex++
                continue
            }

            // 生成 %1.%2.%3 的层级模板
            const inherit = style.inheritLevels ?? levelIndex
            const inheritedText = style.standalone
                ? `%${levelIndex + 1}`
                : Array.from({ length: inherit + 1 })
                    .map((_, i) => `%${i + 1}`)
                    .join(".")

            const lvlText = `${style.prefix}${inheritedText}${style.suffix}`
            const isLgl = style.format == 'decimal' ? '<w:isLgl/>' : ''
            levels.push(`
      <w:lvl w:ilvl="${levelIndex}">
        <w:start w:val="1"/>
        <w:numFmt w:val="${mapFormat(style.format)}"/>
        <w:lvlText w:val="${lvlText}"/>
        <w:lvlJc w:val="left"/>
       ${isLgl}
        <w:pPr>
          <w:ind w:left="0" w:firstLine="0"/>
        </w:pPr>
      </w:lvl>
    `)

            styles.push(`
      <w:style w:type="paragraph" w:styleId="Heading${levelIndex + 1}">
        <w:name w:val="heading ${levelIndex + 1}"/>
        <w:basedOn w:val="Normal"/>
        <w:uiPriority w:val="9"/>
        <w:qFormat/>
        <w:pPr>
          <w:keepNext/>
          <w:keepLines/>
          <w:outlineLvl w:val="${levelIndex}"/>
          <w:numPr>
            <w:ilvl w:val="${levelIndex}"/>
            <w:numId w:val="123456"/>
          </w:numPr>
        </w:pPr>
        <w:rPr>
          <w:b/>
          <w:color w:val="2E74B5"/>
          <w:sz w:val="${Math.max(32 - levelIndex * 2, 18)}"/>
        </w:rPr>
      </w:style>
    `)

            levelIndex++
        }

        const abstractNumXml = `
              <w:abstractNum w:abstractNumId="123456" w15:restartNumberingAfterBreak="0">
                ${levels.join("\n")}
              </w:abstractNum>
          `;
        const numberingXml = `
      <w:num w:numId="123456">
        <w:abstractNumId w:val="123456"/>
      </w:num>

  `
        return { abstractNumXml, numberingXml }
    }
    function generateHeadingStyle(config: NumberingConfig) {
        const styles: string[] = []
        let levelIndex = 0

        for (const key of Object.keys(config)) {
            const style = config[key as keyof NumberingConfig]
            if (!style.enabled) {
                levelIndex++
                continue
            }

            styles.push(`
      <w:style w:type="paragraph" w:styleId="Heading${levelIndex + 1}">
        <w:name w:val="heading ${levelIndex + 1}"/>
        <w:basedOn w:val="Normal"/>
        <w:uiPriority w:val="9"/>
        <w:qFormat/>
        <w:pPr>
          <w:keepNext/>
          <w:keepLines/>
          <w:outlineLvl w:val="${levelIndex}"/>
          <w:numPr>
            <w:ilvl w:val="${levelIndex}"/>
            <w:numId w:val="1"/>
          </w:numPr>
        </w:pPr>
        <w:rPr>
          <w:b/>
          <w:color w:val="2E74B5"/>
          <w:sz w:val="${Math.max(32 - levelIndex * 2, 18)}"/>
        </w:rPr>
      </w:style>
    `)

            levelIndex++
        }


        const stylesXml = styles.join("\n")


        return stylesXml;
    }
    function getParaId(id: string): string {
        let hash = 5381;
        for (let i = 0; i < id.length; i++) {
            hash = (hash * 33) ^ id.charCodeAt(i);
        }
        let hex = (hash >>> 0).toString(16).padStart(8, '0');
        if (hex === '00000000') hex = '00000001';
        return hex;
    }

    function generateDurableId(): string {
        return Math.floor(Math.random() * 0xFFFFFFFF)
            .toString(16)
            .toUpperCase()
            .padStart(8, '0');
    }

    /**
     * 生成编号定义XML
     */
    function generateCommentsXml(): string {
        const comments = ctx.getComments();
        if (comments.length === 0) return '';
        const commentsStr = comments.map(c => `
            <w:comment w:id="${c.id}" ${c.author ? `w:author="${escapeXmlSpecialChars(c.author)}"` : ''} ${c.date ? `w:date="${escapeXmlSpecialChars(c.date)}"` : ''}>
                <w:p w14:paraId="${getParaId(c.id)}" w14:textId="${getParaId(c.id)}">
                    <w:pPr>
                        <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
                    </w:pPr>
                    <w:r>
                        <w:t xml:space="preserve">${escapeXmlSpecialChars(c.text)}</w:t>
                    </w:r>
                </w:p>
            </w:comment>
        `).join('');
        return `
            <w:comments 
                xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
            >
                ${commentsStr}
            </w:comments>
        `;
    }

    function generateCommentsExtendedXml(): string {
        const comments = ctx.getComments();
        if (comments.length === 0) return '';
        const commentsExStr = comments.map(c => {
            const parentAttr = c.parentId ? ` w15:paraIdParent="${getParaId(c.parentId)}"` : '';
            return `<w15:commentEx w15:paraId="${getParaId(c.id)}"${parentAttr} w15:done="0"/>`;
        }).join('\n');
        return `
            <w15:commentsEx 
                xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"
                xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
                mc:Ignorable="w15">
                ${commentsExStr}
            </w15:commentsEx>
        `;
    }

    function generateCommentsIdsXml(): string {
        const comments = ctx.getComments();
        if (comments.length === 0) return '';

        const items = comments.map(c =>
            `<w16cid:commentId w16cid:paraId="${getParaId(c.id)}" w16cid:durableId="${c.durableId}"/>`
        ).join('\n');

        return `
            <w16cid:commentsIds 
                xmlns:w16cid="http://schemas.microsoft.com/office/word/2016/wordml/cid"
                xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
                mc:Ignorable="w16cid">
                ${items}
            </w16cid:commentsIds>
        `;
    }

    function generateCommentsExtensibleXml(): string {
        const comments = ctx.getComments();
        if (comments.length === 0) return '';

        const items = comments.map(c => {
            const dateUtc = c.date || new Date().toLocaleString();
            return `<w16cex:commentExtensible w16cex:durableId="${c.durableId}" w16cex:dateUtc="${dateUtc}"/>`;
        }).join('\n');

        return `
            <w16cex:commentsExtensible 
                xmlns:w16cex="http://schemas.microsoft.com/office/word/2018/wordml/cex"
                xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
                mc:Ignorable="w16cex">
                ${items}
            </w16cex:commentsExtensible>
        `;
    }

    async function generateFootnotesXml(): Promise<string> {
        const notes = ctx.getFootnotes();
        if (notes.length === 0) return '';
        const builtins = `
            <w:footnote w:type="separator" w:id="-1">
                <w:p><w:r><w:separator/></w:r></w:p>
            </w:footnote>
            <w:footnote w:type="continuationSeparator" w:id="0">
                <w:p><w:r><w:continuationSeparator/></w:r></w:p>
            </w:footnote>`;
        const notesStr = (await Promise.all(notes.map(async n => {
            // 将 innerHTML 解析为 DOM 节点，复用 processNode 生成带格式的 runs
            const tmpDiv = document.createElement('div');
            tmpDiv.innerHTML = n.text;
            const runs = await mapJoinAsync(Array.from(tmpDiv.childNodes), (child) =>
                processNode(child as HTMLElement, true, 0)
            );
            return `
            <w:footnote w:id="${n.id}">
                <w:p>
                    <w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
                    <w:r>
                        <w:rPr><w:vertAlign w:val="superscript"/></w:rPr>
                        <w:footnoteRef/>
                    </w:r>
                    ${runs}
                </w:p>
            </w:footnote>`;
        }))).join('');
        return `
            <w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                ${builtins}
                ${notesStr}
            </w:footnotes>`;
    }

    async function generateEndnotesXml(): Promise<string> {
        const notes = ctx.getEndnotes();
        if (notes.length === 0) return '';
        const builtins = `
            <w:endnote w:type="separator" w:id="-1">
                <w:p><w:r><w:separator/></w:r></w:p>
            </w:endnote>
            <w:endnote w:type="continuationSeparator" w:id="0">
                <w:p><w:r><w:continuationSeparator/></w:r></w:p>
            </w:endnote>`;
        const notesStr = (await Promise.all(notes.map(async n => {
            // 将 innerHTML 解析为 DOM 节点，复用 processNode 生成带格式的 runs
            const tmpDiv = document.createElement('div');
            tmpDiv.innerHTML = n.text;
            const runs = await mapJoinAsync(Array.from(tmpDiv.childNodes), (child) =>
                processNode(child as HTMLElement, true, 0)
            );
            return `
            <w:endnote w:id="${n.id}">
                <w:p>
                    <w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
                    <w:r>
                        <w:rPr><w:vertAlign w:val="superscript"/></w:rPr>
                        <w:endnoteRef/>
                    </w:r>
                    ${runs}
                </w:p>
            </w:endnote>`;
        }))).join('');
        return `
            <w:endnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                ${builtins}
                ${notesStr}
            </w:endnotes>`;
    }

    function generateNumberingXml(hasLists: boolean): string {
        let allAbstractNumStr = '';
        let allNumStr = '';
        if (hasLists) {
            const idList = ctx.getGlobalIdList().map((listId, i) => {
                const id = i + 2;
                return {
                    listId,
                    id
                }
            });

            const abstractNumStr = idList.map(({ listId, id }) => {
                return `
            <w:abstractNum w:abstractNumId="${id}" w15:restartNumberingAfterBreak="0">
                <!-- 第一级：1. 2. 3. -->
                <w:lvl w:ilvl="0">
                    <w:start w:val="1"/>
                    <w:numFmt w:val="decimal"/>
                    <w:lvlText w:val="%1."/>
                    <w:lvlJc w:val="left"/>
                    <w:pPr>
                        <w:ind w:left="360" w:hanging="360"/>
                    </w:pPr>
                </w:lvl>
                <!-- 第二级：1) 2) 3) -->
                <w:lvl w:ilvl="1">
                    <w:start w:val="1"/>
                    <w:numFmt w:val="decimal"/>
                    <w:lvlText w:val="%2)"/>
                    <w:lvlJc w:val="left"/>
                    <w:pPr>
                        <w:ind w:left="720" w:hanging="360"/>
                    </w:pPr>
                </w:lvl>
                <!-- 第三级：a) b) c) -->
                <w:lvl w:ilvl="2">
                    <w:start w:val="1"/>
                    <w:numFmt w:val="lowerLetter"/>
                    <w:lvlText w:val="%3)"/>
                    <w:lvlJc w:val="left"/>
                    <w:pPr>
                        <w:ind w:left="1080" w:hanging="360"/>
                    </w:pPr>
                </w:lvl>
            </w:abstractNum>
        `
            }).join('');
            const numStr = idList.map(({ listId, id }) => {
                return `
           <w:num w:numId="${listId}">
                <w:abstractNumId w:val="${id}"/>
            </w:num>
        `
            }).join('');
            allNumStr += numStr;
            allAbstractNumStr += abstractNumStr;
        }
        const headingStyle = ctx.getStyle().numbering.config;
        const { abstractNumXml, numberingXml } = generateHeadingNumbering(headingStyle);
        allAbstractNumStr += abstractNumXml;
        allNumStr += numberingXml;
        return `
     <w:numbering 
        xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
        xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"
     >
    ${allAbstractNumStr}
    ${allNumStr}
     </w:numbering>
    `
    }

    function generateWordStyles(config: WordStyleConfig) {
        const styles: string[] = []

        const headingKeys: (keyof WordStyleConfig["headings"])[] = [
            "h1", "h2", "h3", "h4", "h5", "h6"
        ]

        // 生成 headings 样式
        headingKeys.forEach((key, index) => {
            const style = config.headings[key]
            styles.push(`
                <w:style w:type="paragraph" w:styleId="Heading${index + 1}">
                    <w:name w:val="heading ${index + 1}"/>
                    <w:basedOn w:val="Normal"/>
                    <w:uiPriority w:val="9"/>
                    <w:qFormat/>
                    <w:pPr>
                        <w:keepNext/>
                        <w:keepLines/>
                        <w:outlineLvl w:val="${index}"/>
                        <w:jc w:val="${style.alignment}"/>
                        <w:spacing w:before="${pt2Twip(style.spaceBefore)}" w:after="${pt2Twip(style.spaceAfter)}" w:line="${lineSpacingToTwip(style.lineSpacing)}" w:lineRule="auto"/>
                        <w:numPr>
                            <w:ilvl w:val="${index}"/>
                            <w:numId w:val="123456"/>
                        </w:numPr>
                    </w:pPr>
                </w:style>
            `)
            if (key == 'h1') {
                styles.push(`
                <w:style w:type="paragraph" w:styleId="Title">
                    <w:name w:val="title"/>
                    <w:basedOn w:val="Normal"/>
                    <w:uiPriority w:val="9"/>
                    <w:qFormat/>
                    <w:pPr>
                        <w:keepNext/>
                        <w:keepLines/>
                        <w:outlineLvl w:val="${index}"/>
                        <w:jc w:val="${style.alignment}"/>
                        <w:spacing w:before="${pt2Twip(style.spaceBefore)}" w:after="${pt2Twip(style.spaceAfter)}" w:line="${lineSpacingToTwip(style.lineSpacing)}" w:lineRule="auto"/>
                        <w:numPr>
                            <w:ilvl w:val="${index}"/>
                            <w:numId w:val="123456"/>
                        </w:numPr>
                    </w:pPr>
                </w:style>
            `)
            }
        })

        // Normal 段落样式
        // const pPr = buildParagraphProperties(config.paragraph);
        // styles.push(`
        //     <w:style w:type="paragraph" w:styleId="Normal">
        //         <w:name w:val="Normal"/>
        //         <w:qFormat/>
        //         ${pPr}
        //     </w:style>
        // `)

        const stylesXml = styles.join('');

        return stylesXml;
    }

    /** 辅助函数：pt → twip */
    function pt2Twip(pt: number | string) {
        const num = typeof pt === "string" ? parseFloat(pt) : pt
        return Math.round(num * 20)
    }

    /** fontSize pt → half point */
    function pt2HalfPoint(pt: string | number) {
        const num = typeof pt === "string" ? parseFloat(pt) : pt
        return Math.round(num * 2)
    }

    /** 行间距倍数 → twip */
    function lineSpacingToTwip(line: number) {
        return Math.round(line * 240)
    }

    /**
     * 生成样式定义XML
     */
    function generateStylesXml(hasLists: boolean): string {
        let allStyleStr = '';
        if (hasLists) {
            const styleStr = ctx.getGlobalIdList().map((listId) => {
                return `
        <w:style w:type="paragraph" w:styleId="ListNumber${listId}">
                <w:name w:val="List Number"/>
                <w:basedOn w:val="Normal"/>
                <w:pPr>
                    <w:numPr>
                        <w:ilvl w:val="0"/>
                        <w:numId w:val="${listId}"/>
                    </w:numPr>
                </w:pPr>
            </w:style>
            
            <w:style w:type="paragraph" w:styleId="ListNumber2${listId}">
                <w:name w:val="List Number 2"/>
                <w:basedOn w:val="Normal"/>
                <w:pPr>
                    <w:numPr>
                        <w:ilvl w:val="1"/>
                        <w:numId w:val="${listId}"/>
                    </w:numPr>
                </w:pPr>
            </w:style>
            
            <w:style w:type="paragraph" w:styleId="ListNumber3${listId}">
                <w:name w:val="List Number 3"/>
                <w:basedOn w:val="Normal"/>
                <w:pPr>
                    <w:numPr>
                        <w:ilvl w:val="2"/>
                        <w:numId w:val="${listId}"/>
                    </w:numPr>
                </w:pPr>
            </w:style>
        
        `
            }).join('');
            allStyleStr += styleStr;
        }


        const headingStyle = ctx.getStyle()
        const headingStyleStr = generateWordStyles(headingStyle);
        allStyleStr += headingStyleStr;

        return `
        <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">

            ${allStyleStr}
            
            <w:style w:type="paragraph" w:styleId="ListBullet">
                <w:name w:val="List Bullet"/>
                <w:basedOn w:val="Normal"/>
            </w:style>

            <w:style w:type="paragraph" w:styleId="Caption">
                <w:name w:val="caption"/>
                <w:basedOn w:val="Normal"/>
                <w:uiPriority w:val="35"/>
                <w:qFormat/>
                <w:pPr>
                    <w:keepLines/>
                    <w:spacing w:before="60" w:after="120" w:line="240" w:lineRule="auto"/>
                    <w:jc w:val="center"/>
                    <w:ind w:left="0" w:right="0" w:firstLine="0"/>
                </w:pPr>
                <w:rPr>
                    <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体"/>
                    <w:sz w:val="21"/>
                    <w:szCs w:val="21"/>
                    <w:b w:val="false"/>
                    <w:bCs w:val="false"/>
                    <w:i w:val="false"/>
                </w:rPr>
            </w:style>
        </w:styles>
    `;
    }
    /**
     * 毫米转换为 twips
     * @param mm 毫米值
     * @returns twips 值
     */
    function mmToTwips(mm: number): number {
        return Math.round(mm * 1440 / 25.4);
    }

    /**
     * 根据页面样式生成 OOXML sectPr XML
     * @param pageStyle 页面样式配置
     * @returns OOXML XML 字符串
     */
    function generateOOXMLSectionProperties(pageStyle: PageConfig): string {
        const width = mmToTwips(pageStyle.width);
        const height = mmToTwips(pageStyle.height);
        const top = mmToTwips(pageStyle.marginTop);
        const bottom = mmToTwips(pageStyle.marginBottom);
        const left = mmToTwips(pageStyle.marginLeft);
        const right = mmToTwips(pageStyle.marginRight);
        const header = mmToTwips(pageStyle.marginHeader ?? 12.7);
        const footer = mmToTwips(pageStyle.marginFooter ?? 12.7);

        return `
        <w:sectPr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
            <w:pgSz w:w="${width}" w:h="${height}"/>
            <w:pgMar w:top="${top}" w:right="${right}" w:bottom="${bottom}" w:left="${left}" w:header="${header}" w:footer="${footer}" w:gutter="0"/>
        </w:sectPr>`;
    }


    /**
     * 修改后的buildOOXML函数
     */
    async function buildOOXML(ooxml: string, hyperlinks: Array<{ id: string, url: string }> = [], hasLists: boolean = false, images: Array<{ id: string, base64: string, imageType: string }> = []) {
        let tarOoxml = ooxml.trim();
        if (tarOoxml.startsWith('<w:r>')) {
            tarOoxml = `<w:p>${ooxml}</w:p>`;
        }
        const imgRelationships = images.map(({ id, base64, imageType }, index) => {
            const extension = imageType.split('/')[1];
            return `
         <Relationship Id="${id}"
                      Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
                      Target="media/image${index}.${extension}"/>
        `
        }).join('');
        const mediaPart = images.map(({ id, base64, imageType }, index) => {
            const extension = imageType.split('/')[1];
            return `
        <pkg:part pkg:name="/word/media/image${index}.${extension}" pkg:contentType="${imageType}" pkg:compression="store">
            <pkg:binaryData>${base64}</pkg:binaryData>
        </pkg:part>
        `
        }).join('');
        // 构建关系部分
        const relationshipsPart = `
        <pkg:part pkg:name="/word/_rels/document.xml.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
            <pkg:xmlData>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
                    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
                    ${ctx.getComments().length > 0 ? '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>' : ''}
                    ${ctx.getComments().length > 0 ? `
                        <Relationship Id="rId4Ext" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/>
                        <Relationship Id="rId5Ids" Type="http://schemas.microsoft.com/office/2016/09/relationships/commentsIds" Target="commentsIds.xml"/>
                        <Relationship Id="rId6Cex" Type="http://schemas.microsoft.com/office/2018/relationships/commentsExtensible" Target="commentsExtensible.xml"/>
                    ` : ''}
                    ${ctx.getFootnotes().length > 0 ? '<Relationship Id="rIdFn" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>' : ''}
                    ${ctx.getEndnotes().length > 0 ? '<Relationship Id="rIdEn" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes" Target="endnotes.xml"/>' : ''}
                    ${imgRelationships}
                    ${hyperlinks.map(link => `
                        <Relationship 
                        Id="${link.id}"
                        Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink"
                        Target="${escapeXmlSpecialChars(link.url)}"
                        TargetMode="External"
                        />`).join('')}
                </Relationships>
            </pkg:xmlData>
        </pkg:part>` ;

        // 构建编号和样式部分
        const numberingPart = `
        <pkg:part pkg:name="/word/numbering.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml">
            <pkg:xmlData>
                ${generateNumberingXml(hasLists)}
            </pkg:xmlData>
        </pkg:part>` ;

        const stylesPart = `
        <pkg:part pkg:name="/word/styles.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml">
            <pkg:xmlData>
                ${generateStylesXml(hasLists)}
            </pkg:xmlData>
        </pkg:part>` ;

        const commentsPart = ctx.getComments().length > 0 ? `
        <pkg:part pkg:name="/word/comments.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml">
            <pkg:xmlData>
                ${generateCommentsXml()}
            </pkg:xmlData>
        </pkg:part>` : '';

        const commentsExtendedPart = ctx.getComments().length > 0 ? `
        <pkg:part pkg:name="/word/commentsExtended.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml">
            <pkg:xmlData>
                ${generateCommentsExtendedXml()}
            </pkg:xmlData>
        </pkg:part>` : '';

        const commentsIdsPart = ctx.getComments().length > 0 ? `
        <pkg:part pkg:name="/word/commentsIds.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsIds+xml">
            <pkg:xmlData>
                ${generateCommentsIdsXml()}
            </pkg:xmlData>
        </pkg:part>` : '';

        const commentsExtensiblePart = ctx.getComments().length > 0 ? `
        <pkg:part pkg:name="/word/commentsExtensible.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtensible+xml">
            <pkg:xmlData>
                ${generateCommentsExtensibleXml()}
            </pkg:xmlData>
        </pkg:part>` : '';

        const footnotesPart = ctx.getFootnotes().length > 0 ? `
        <pkg:part pkg:name="/word/footnotes.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml">
            <pkg:xmlData>
                ${await generateFootnotesXml()}
            </pkg:xmlData>
        </pkg:part>` : '';

        const endnotesPart = ctx.getEndnotes().length > 0 ? `
        <pkg:part pkg:name="/word/endnotes.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml">
            <pkg:xmlData>
                ${await generateEndnotesXml()}
            </pkg:xmlData>
        </pkg:part>` : '';

        const pageStyle = generateOOXMLSectionProperties(ctx.getStyle().page)

        return `
        <pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
          <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
            <pkg:xmlData>
              <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
              </Relationships>
            </pkg:xmlData>
          </pkg:part>
          ${relationshipsPart}
          ${numberingPart}
          ${stylesPart}
          ${commentsPart}
          ${commentsExtendedPart}
          ${commentsIdsPart}
          ${commentsExtensiblePart}
          ${footnotesPart}
          ${endnotesPart}
          <pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
            <pkg:xmlData>
            <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
                xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
                xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
                xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"
            >
                <w:body>
                    ${tarOoxml}
                    ${pageStyle}
                </w:body>
            </w:document>
            </pkg:xmlData>
          </pkg:part>
          ${mediaPart}
        </pkg:package>`;
    }


    // return Array.from(div.childNodes).map((child: HTMLElement) => {
    //     // resetListState();
    //     const ooxml = processNode(child, false);
    //     if (!ooxml) {
    //         return {
    //             ooxml: '',
    //             html: child.outerHTML
    //         }
    //     }
    //     return {
    //         html: child.outerHTML,
    //         ooxml: buildOOXML(ooxml, hyperlinks, hasLists),
    //     };
    // }).filter(p => !!p.ooxml || !!p.html);


    const nodes = processDiv(div);
    // await waitForAllImagesInNode(div)
    // const ooxml = nodes.map((node: HTMLElement) => {
    //     const xml = processNode(node, false, 0);
    //     if (!xml) {
    //         return '';
    //     }
    //     let tarOoxml = xml.trim();
    //     if (tarOoxml.startsWith('<w:r>')) {
    //         tarOoxml = `<w:p>${tarOoxml}</w:p>`;
    //     }
    //     return tarOoxml;
    // }).join('');
    const ooxml = await mapJoinAsync(nodes, async (node) => {
        const xml = await processNode(node, false, 0);
        if (!xml) {
            return '';
        }
        let tarOoxml = xml.trim();
        if (tarOoxml.startsWith('<w:r>')) {
            tarOoxml = `<w:p>${tarOoxml}</w:p>`;
        }
        return tarOoxml;
    })

    return [
        {
            ooxml: await buildOOXML(ooxml, ctx.getHyperlinks(), hasLists, ctx.getImages()),
            html: div.outerHTML
        }
    ]

}



function escapeXmlSpecialChars(text?: string | null): string {
    if (!text) {
        return '';
    }
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * 将Markdown转换为Word OOXML
 * @param {string} markdown Markdown文本
 * @returns {string} Word OOXML字符串
 */
export async function markdownToWordOOXML(markdown: string, style: WordStyleConfig) {
    if (!markdown) {
        return [];
    }
    const ctx = new ConversionContext();

    const config = getStyleConfig(i18n.resolvedLanguage || 'en-US');

    ctx.setStyle({
        ...config,
        ...(style || {}),
    });

    // 首先转义特殊字符
    // const escapedMarkdown = escapeXmlSpecialChars(markdown);
    // 处理数学公式

    const { text, equations } = await processEquations(markdown);
    // console.log('text', text)
    // 转换Markdown为HTML
    const html = await buildHtml(text) as string;

    // 转换HTML为OOXML
    const ooxmls = await htmlToOOXML(html, equations, ctx)
    console.log('ooxmls', ooxmls[0].ooxml)
    return ooxmls;
}