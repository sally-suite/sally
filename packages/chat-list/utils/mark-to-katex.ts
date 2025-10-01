
import katex from 'katex';
import { mml2omml } from "./mathml2omml";
import { Footnote } from 'chat-list/types/api/doc';
import { buildHtml } from 'chat-list/utils/mark';
import i18n from 'chat-list/locales/i18n'
/**
 * 将LaTeX公式转换为MathML
 * @param {string} latex LaTeX公式
 * @returns {string} MathML字符串
 */
function latexToMathML(latex: string, isDisplayMode = false) {
    try {
        const result = katex.renderToString(latex, {
            throwOnError: true,
            output: 'mathml',
            displayMode: isDisplayMode, // 添加 displayMode 配置
            strict: false              // 可选：使解析更宽松
        });
        return result.replace(/^<span class="katex">/, '').replace(/<\/span>$/, '');
    } catch (error) {
        console.error('LaTeX conversion error:', error);
        return `[Error converting equation: ${latex}]`;
    }
}

/**
 * 将MathML转换为Word OOXML公式
 * @param {string} mathML MathML字符串
 * @returns {string} Word OOXML字符串
 */
function mathMLToWordOOXML(mathML: string): string {
    // 移除XML声明和DOCTYPE
    mathML = mathML.replace(/<\?xml[^>]*\?>/, "")
        .replace(/<!DOCTYPE[^>]*>/, "");
    const ooxml = mml2omml(mathML);
    return ooxml as unknown as string;
    // return '';
}



// 全局变量用于管理列表状态
let globalListId = Math.floor(Date.now() + Math.random() * 1000);
const listStateMap = new Map<number, { currentNumber: number, isOrdered: boolean }>();
const globalIdList: number[] = [];
/**
 * 重置全局列表状态（在每次转换开始时调用）
 */
function resetListState() {
    globalListId = Math.floor(Date.now() + Math.random() * 1000);
    globalIdList.push(globalListId);
    listStateMap.clear();
}

/**
 * 获取或创建列表状态
 */
function getOrCreateListState(level: number, isOrdered: boolean, startValue?: number): { listId: number, currentNumber: number } {
    if (!listStateMap.has(level)) {
        listStateMap.set(level, {
            currentNumber: startValue || 1,
            isOrdered
        });
    }

    const state = listStateMap.get(level)!;

    // 如果指定了start值，更新当前编号
    if (startValue !== undefined) {
        state.currentNumber = startValue;
    }

    return {
        listId: globalListId,
        currentNumber: state.currentNumber
    };
}

/**
 * 更新列表项编号
 */
function incrementListNumber(level: number) {
    const state = listStateMap.get(level);
    if (state && state.isOrdered) {
        state.currentNumber++;
    }
}

/**
 * 生成编号定义XML
 */
function generateNumberingXml(listId: number): string {
    // const id = Math.round(Math.random() * 1000);
    // return `
    //     <w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    //         <w:abstractNum w:abstractNumId="${id}">
    //             <!-- 第一级：1. 2. 3. -->
    //             <w:lvl w:ilvl="0">
    //                 <w:start w:val="1"/>
    //                 <w:numFmt w:val="decimal"/>
    //                 <w:lvlText w:val="%1."/>
    //                 <w:lvlJc w:val="left"/>
    //                 <w:pPr>
    //                     <w:ind w:left="360" w:hanging="360"/>
    //                 </w:pPr>
    //             </w:lvl>
    //             <!-- 第二级：1) 2) 3) -->
    //             <w:lvl w:ilvl="1">
    //                 <w:start w:val="1"/>
    //                 <w:numFmt w:val="decimal"/>
    //                 <w:lvlText w:val="%2)"/>
    //                 <w:lvlJc w:val="left"/>
    //                 <w:pPr>
    //                     <w:ind w:left="720" w:hanging="360"/>
    //                 </w:pPr>
    //             </w:lvl>
    //             <!-- 第三级：a) b) c) -->
    //             <w:lvl w:ilvl="2">
    //                 <w:start w:val="1"/>
    //                 <w:numFmt w:val="lowerLetter"/>
    //                 <w:lvlText w:val="%3)"/>
    //                 <w:lvlJc w:val="left"/>
    //                 <w:pPr>
    //                     <w:ind w:left="1080" w:hanging="360"/>
    //                 </w:pPr>
    //             </w:lvl>
    //         </w:abstractNum>
    //         <w:num w:numId="${listId}">
    //             <w:abstractNumId w:val="${id}"/>
    //         </w:num>
    //     </w:numbering>
    // `;
    const idList = globalIdList.map((listId) => {
        const id = Math.round(Math.random() * 1000);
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
    // const numStr = globalIdList.map((listId) => {
    //     const id = Math.round(Math.random() * 1000);
    //     return `
    //         <w:abstractNum w:abstractNumId="${id}" w15:restartNumberingAfterBreak="1">
    //             <!-- 第一级：1. 2. 3. -->
    //             <w:lvl w:ilvl="0">
    //                 <w:start w:val="1"/>
    //                 <w:numFmt w:val="decimal"/>
    //                 <w:lvlText w:val="%1."/>
    //                 <w:lvlJc w:val="left"/>
    //                 <w:pPr>
    //                     <w:ind w:left="360" w:hanging="360"/>
    //                 </w:pPr>
    //             </w:lvl>
    //             <!-- 第二级：1) 2) 3) -->
    //             <w:lvl w:ilvl="1">
    //                 <w:start w:val="1"/>
    //                 <w:numFmt w:val="decimal"/>
    //                 <w:lvlText w:val="%2)"/>
    //                 <w:lvlJc w:val="left"/>
    //                 <w:pPr>
    //                     <w:ind w:left="720" w:hanging="360"/>
    //                 </w:pPr>
    //             </w:lvl>
    //             <!-- 第三级：a) b) c) -->
    //             <w:lvl w:ilvl="2">
    //                 <w:start w:val="1"/>
    //                 <w:numFmt w:val="lowerLetter"/>
    //                 <w:lvlText w:val="%3)"/>
    //                 <w:lvlJc w:val="left"/>
    //                 <w:pPr>
    //                     <w:ind w:left="1080" w:hanging="360"/>
    //                 </w:pPr>
    //             </w:lvl>
    //         </w:abstractNum>
    //         <w:num w:numId="${listId}">
    //             <w:abstractNumId w:val="${id}"/>
    //         </w:num>
    //     `
    // }).join('')

    return `
     <w:numbering 
        xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
        xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"
     >
    ${abstractNumStr}
    ${numStr}
     </w:numbering>
    `
}

/**
 * 生成样式定义XML
 */
function generateStylesXml(listId: number): string {
    // return `
    //     <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    //         <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    //             <w:name w:val="Normal"/>
    //             <w:pPr>
    //                 <w:spacing w:after="160" w:line="259" w:lineRule="auto"/>
    //             </w:pPr>
    //         </w:style>

    //         <w:style w:type="paragraph" w:styleId="ListNumber${listId}">
    //             <w:name w:val="List Number"/>
    //             <w:basedOn w:val="Normal"/>
    //             <w:pPr>
    //                 <w:numPr>
    //                     <w:ilvl w:val="0"/>
    //                     <w:numId w:val="${listId}"/>
    //                 </w:numPr>
    //             </w:pPr>
    //         </w:style>

    //         <w:style w:type="paragraph" w:styleId="ListNumber2${listId}">
    //             <w:name w:val="List Number 2"/>
    //             <w:basedOn w:val="Normal"/>
    //             <w:pPr>
    //                 <w:numPr>
    //                     <w:ilvl w:val="1"/>
    //                     <w:numId w:val="${listId}"/>
    //                 </w:numPr>
    //             </w:pPr>
    //         </w:style>

    //         <w:style w:type="paragraph" w:styleId="ListNumber3${listId}">
    //             <w:name w:val="List Number 3"/>
    //             <w:basedOn w:val="Normal"/>
    //             <w:pPr>
    //                 <w:numPr>
    //                     <w:ilvl w:val="2"/>
    //                     <w:numId w:val="${listId}"/>
    //                 </w:numPr>
    //             </w:pPr>
    //         </w:style>

    //         <w:style w:type="paragraph" w:styleId="ListBullet">
    //             <w:name w:val="List Bullet"/>
    //             <w:basedOn w:val="Normal"/>
    //         </w:style>
    //     </w:styles>
    // `;
    const styleStr = globalIdList.map((listId) => {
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

    return `
        <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
            <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
                <w:name w:val="Normal"/>
                <w:pPr>
                    <w:spacing w:after="160" w:line="259" w:lineRule="auto"/>
                </w:pPr>
            </w:style>
            
            ${styleStr}
            
            <w:style w:type="paragraph" w:styleId="ListBullet">
                <w:name w:val="List Bullet"/>
                <w:basedOn w:val="Normal"/>
            </w:style>
        </w:styles>
    `;
}

/**
 * 处理文本中的数学公式，同时正确处理货币符号
 * @param {string} text Markdown文本
 * @returns {string} 处理后的文本
 */
function processEquations(text: string) {
    const equations: any[] = [];

    // 处理块级公式 (\[...\])
    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (match: any, latex: string) => {
        const mathML = latexToMathML(latex.trim(), true);
        const ooxml = mathMLToWordOOXML(mathML);

        equations.push({
            type: 'block',
            ooxml,
            placeholder: `  <p math="true">EQUATION_${equations.length}</p>\n\n`
        });
        return `  <p math="true">EQUATION_${equations.length - 1}</p> \n\n`;
    });

    // 处理行内公式 (\(...\))
    text = text.replace(/\\\(([\s\S]*?)\\\)/g, (match: string, content: string) => {
        const mathML = latexToMathML(content.trim(), false);
        const ooxml = mathMLToWordOOXML(mathML);

        equations.push({
            type: 'inline',
            ooxml,
            placeholder: `<span math="true">EQUATION_${equations.length}</span>`
        });
        return `<span math="true">EQUATION_${equations.length - 1}</span>`;
    });

    // 为了兼容性，继续处理使用美元符号的公式，但在必要时添加更详细的检查

    // 处理块级公式 ($$...$$)
    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match: any, latex: string) => {
        const mathML = latexToMathML(latex.trim(), true);
        const ooxml = mathMLToWordOOXML(mathML);

        equations.push({
            type: 'block',
            ooxml,
            placeholder: `  <p math="true">EQUATION_${equations.length}</p>\n\n `
        });
        return `  <p math="true">EQUATION_${equations.length - 1}</p>\n\n `;
    });

    // 处理行内公式 ($...$)，但排除货币格式
    // text = text.replace(/\$([^$\n]*?)\$/g, (match: string, content: string) => {
    //     // 检查是否是表格中的货币格式 ($number|$number)
    //     if (/\$\d+(?:\.\d+)?(?:\|\$\d+(?:\.\d+)?)+/.test(match)) {
    //         return match;
    //     }

    //     // 检查是否是普通货币格式
    //     if (/^\$\s*\d+(,\d{3})*(\.\d+)?\s*$/.test(match)) {
    //         return match;
    //     }

    //     // 检查是否确实包含数学表达式的特征
    //     const hasMathFeatures = /[a-zA-Z\\×÷±∑∏∫√α-ωΑ-Ω\+\-\*\/\^_=<>≠≤≥≈\{\}]/.test(content) ||
    //         /\d+[a-zA-Z]/.test(content) ||  // 数字后跟字母
    //         /[a-zA-Z]\d+/.test(content);     // 字母后跟数字

    //     if (!hasMathFeatures) {
    //         return match;  // 不是数学表达式，保持原样
    //     }

    //     const mathML = latexToMathML(content.trim(), false);
    //     const ooxml = mathMLToWordOOXML(mathML);
    //     equations.push({
    //         type: 'inline',
    //         ooxml,
    //         placeholder: `<span math="true">EQUATION_${equations.length}</span>`
    //     });
    //     return `<span math="true">EQUATION_${equations.length - 1}</span>`;
    // });

    return { text, equations };
}

/**
 * 辅助函数：判断是否是表格单元格中的货币格式
 * @param {string} text 要检查的文本
 * @returns {boolean} 是否是表格中的货币格式
 */
function isTableCellCurrency(text: string): boolean {
    // 匹配表格单元格中的货币格式：$13 或 $13.45 或 $13,456.78
    return /^\$\s*\d+(,\d{3})*(\.\d+)?\s*(?:\||\s*$)/.test(text);
}


function processHeading(
    node: HTMLElement,
    equations: { [key: number]: { ooxml: string } }
) {
    const level = parseInt(node.tagName[1]);
    const isChinese = i18n.resolvedLanguage === "zh-CN";

    // 论文标题 = level 1；一级标题从 level 2 开始
    const styleLevel = level;
    const isTitle = level === 1;

    const styles: any = {
        1: isChinese
            ? { font: "黑体", size: 22, align: "center", spacingBefore: 960, spacingAfter: 720, line: 240 }
            : { font: "Times New Roman", size: 22, align: "center", spacingBefore: 960, spacingAfter: 720, line: 240 },
        2: isChinese
            ? { font: "黑体", size: 16, align: "left", spacingBefore: 480, spacingAfter: 240, line: 360 }
            : { font: "Times New Roman", size: 16, align: "left", spacingBefore: 480, spacingAfter: 240, line: 360 },
        3: isChinese
            ? { font: "黑体", size: 15, align: "left", line: 360 }
            : { font: "Times New Roman", size: 15, align: "left", line: 360 },
        4: isChinese
            ? { font: "黑体", size: 14, align: "left", line: 360 }
            : { font: "Times New Roman", size: 14, align: "left", line: 360 },
        default: isChinese
            ? { font: "宋体", size: 12, align: "left", line: 360 }
            : { font: "Times New Roman", size: 12, align: "left", line: 360 },
    };

    const style = styles[styleLevel] || styles.default;
    const fontSize = style.size * 2;
    const boldTag = "<w:b/>";
    const alignment = style.align === "center" ? "<w:jc w:val=\"center\"/>" : "<w:jc w:val=\"left\"/>";
    const spacingTag = `
        <w:spacing 
            ${style.spacingBefore !== undefined ? `w:before="${style.spacingBefore}"` : ""} 
            ${style.spacingAfter !== undefined ? `w:after="${style.spacingAfter}"` : ""} 
            w:line="${style.line}" 
            w:lineRule="auto"
        />
    `;
    // 直接处理整个节点的文本内容
    const rawText = node.textContent || "";
    const parts = rawText.split(/(EQUATION_\d+)/);

    const runs: string[] = parts.map((part) => {
        const match = part.match(/^EQUATION_(\d+)$/);
        if (match) {
            const index = parseInt(match[1]);
            if (equations[index]) {
                return `
                <w:r>
                    <w:rPr>
                        <w:rFonts w:ascii="${style.font}" w:hAnsi="${style.font}" w:eastAsia="${style.font}"/>
                        <w:sz w:val="${fontSize}"/>
                        <w:szCs w:val="${fontSize}"/>
                        ${boldTag}
                    </w:rPr>
                    ${equations[index].ooxml}
                </w:r>
            `;
            } else {
                return ""; // 没找到对应公式就跳过
            }
        } else {
            if (part.trim()) {
                return `
                <w:r>
                    <w:rPr>
                        <w:rFonts w:ascii="${style.font}" w:hAnsi="${style.font}" w:eastAsia="${style.font}"/>
                        <w:sz w:val="${fontSize}"/>
                        <w:szCs w:val="${fontSize}"/>
                        ${boldTag}
                    </w:rPr>
                    <w:t>${escapeXmlSpecialChars(part)}</w:t>
                </w:r>
            `;
            } else {
                return "";
            }
        }
    });


    return `
        <w:p>
            <w:pPr>
                <w:pStyle w:val="Heading${styleLevel}"/>
                ${alignment}
                ${spacingTag}
                <w:rPr>
                    <w:rFonts w:ascii="${style.font}" w:hAnsi="${style.font}" w:eastAsia="${style.font}"/>
                    <w:sz w:val="${fontSize}"/>
                    <w:szCs w:val="${fontSize}"/>
                    ${boldTag}
                </w:rPr>
            </w:pPr>
            ${runs.join("\n")}
        </w:p>
    `;
}


/**
 * 转换HTML为OOXML
 * @param {string} html HTML字符串
 * @returns {string} OOXML字符串
 */
async function htmlToOOXML(html: string = '', equations: any[]): Promise<{ html: string, ooxml: string }[]> {

    // 创建临时DOM元素来解析HTML
    const div = document.createElement('div');
    div.innerHTML = html;
    const hyperlinks: Array<{ id: string, url: string }> = [];
    const images: Array<{ id: string, base64: string, imageType: string }> = [];
    // 检查是否包含列表
    const hasLists = div.querySelector('ul, ol') !== null;

    function processTable(node: HTMLElement): string {
        const rows = Array.from(node.getElementsByTagName('tr'));
        const columnCount = Math.max(...rows.map(row =>
            Array.from(row.children).length
        ));

        // 计算表格宽度（均匀分布）
        const cellWidth = Math.floor(9000 / columnCount); // 9000 twips = ~15.75cm

        // 分析每列的内容类型，用于确定对齐方式
        const columnTypes = analyzeColumnTypes(rows);

        return `
    <w:p/>
    <w:tbl>
        <w:tblPr>
            <w:tblStyle w:val="TableGrid"/>
            <w:tblW w:w="5000" w:type="pct"/>
            <w:tblBorders>
                <!-- 取消所有表格默认边框 -->
                <w:top w:val="nil"/>
                <w:left w:val="nil"/>
                <w:bottom w:val="nil"/>
                <w:right w:val="nil"/>
                <w:insideH w:val="nil"/>
                <w:insideV w:val="nil"/>
            </w:tblBorders>
            <w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>
        </w:tblPr>
        <w:tblGrid>
            ${Array(columnCount).fill(`<w:gridCol w:w="${cellWidth}"/>`).join('')}
        </w:tblGrid>
        ${rows.map((row, rowIndex, rowArray) => {
            const isFirstRow = rowIndex === 0;
            const isLastRow = rowIndex === rowArray.length - 1;

            return `
            <w:tr>
                ${Array.from(row.children).map((cell, cellIndex) => {
                // 根据列类型和是否为表头确定对齐方式
                const alignType = determineAlignment(columnTypes[cellIndex], isFirstRow);

                // 处理不同位置的单元格
                return processTableCell(
                    cell as HTMLElement,
                    isFirstRow,         // 是否是表头
                    isFirstRow,         // 第一行（表头）需要顶部边框
                    isFirstRow,         // 第一行（表头）需要底部边框 
                    isLastRow,          // 最后一行需要底部边框
                    alignType           // 添加对齐类型参数
                );
            }).join('')}
            </w:tr>`;
        }).join('')}
    </w:tbl>
    `;
    }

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
     * 根据列类型和是否为表头确定对齐方式
     * @param columnType 列类型
     * @param isHeader 是否为表头
     * @returns 对齐类型（left, right, center, decimal）
     */
    function determineAlignment(columnType: string, isHeader: boolean): string {
        // 表头的对齐方式与内容保持一致
        switch (columnType) {
            case 'numeric':
            case 'unit':
                return 'right'; // 数值和带单位的数值右对齐
            default:
                return 'left'; // 文本左对齐
        }
    }

    function processTableCell(
        cell: HTMLElement,
        isHeader: boolean,
        hasTopBorder: boolean,
        hasBottomBorder: boolean,
        isLastRowCell: boolean,
        alignType: string
    ): string {
        // 构建单元格边框设置
        let tcBorders = '';
        if (hasTopBorder || hasBottomBorder || isLastRowCell) {
            tcBorders = `<w:tcBorders>`;

            if (hasTopBorder) {
                // 表格顶部边框
                tcBorders += `<w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>`;
            }

            if (hasBottomBorder) {
                // 表头底部边框
                tcBorders += `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>`;
            } else if (isLastRowCell) {
                // 表格底部边框
                tcBorders += `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>`;
            }

            tcBorders += `</w:tcBorders>`;
        }

        // 单元格的样式
        const cellStyle = `<w:tcPr>
        ${tcBorders}
        ${isHeader ? `<w:shd w:val="clear" w:fill="FFFFFF"/>
         <w:vAlign w:val="center"/>` :
                `<w:shd w:val="clear" w:fill="FFFFFF"/>`}
        <w:tcMar>
            <w:top w:w="100" w:type="dxa"/>
            <w:left w:w="100" w:type="dxa"/>
            <w:bottom w:w="100" w:type="dxa"/>
            <w:right w:w="100" w:type="dxa"/>
        </w:tcMar>
        <w:tcW w:w="1000" w:type="dxa"/>
    </w:tcPr>`;

        // 处理单元格内容，处理公式和其他格式
        const cellContent = Array.from(cell.childNodes)
            .map((node: Node) => {
                if (node.nodeType === Node.TEXT_NODE) {
                    const text = node.textContent || '';
                    return text.trim() ? `<w:r><w:t>${escapeXmlSpecialChars(text)}</w:t></w:r>` : '';
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    const element = node as HTMLElement;
                    if (element.tagName.toLowerCase() === 'span' && element.getAttribute('math')) {
                        // 处理公式
                        const index = parseInt(element.textContent?.replace('EQUATION_', '') || '0');
                        if (equations[index]) {
                            return `<w:r> ${equations[index].ooxml} </w:r>`;
                        }
                    }
                    // 处理其他元素类型（如果需要）
                    return processNode(element as HTMLElement, true);
                }
                return '';
            })
            .join('');

        // 根据对齐类型设置对齐方式
        const alignValue = getAlignmentValue(alignType);

        return `
    <w:tc>
        ${cellStyle}
        <w:p>
            <w:pPr>
                <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
                <w:jc w:val="${alignValue}"/>
            </w:pPr>
            ${cellContent}
        </w:p>
    </w:tc>
    `;
    }

    /**
     * 将对齐类型转换为OOXML的对齐值
     * @param alignType 对齐类型
     * @returns OOXML对齐值
     */
    function getAlignmentValue(alignType: string): string {
        switch (alignType) {
            case 'left': return 'left';
            case 'right': return 'right';
            case 'center': return 'center';
            case 'decimal': return 'right'; // Word中没有直接的小数点对齐，使用右对齐替代
            default: return 'left';
        }
    }

    /**
     * 修改后的processListItem函数
     */
    function processListItem(li: HTMLElement, isOrdered: boolean, level: number, startValue?: number): string {
        let result = '';

        // 获取或创建列表状态
        const { listId } = getOrCreateListState(level, isOrdered, startValue);

        // 处理当前列表项的直接内容
        const currentItemContent = Array.from(li.childNodes)
            .filter(child => child.nodeType === Node.TEXT_NODE || (child.nodeType === Node.ELEMENT_NODE && !['ul', 'ol'].includes(child.nodeName.toLowerCase())))
            .map((child) => {
                if (child.nodeType === Node.TEXT_NODE) {
                    const escapedText = escapeXmlSpecialChars(child.textContent);
                    return (child.textContent || '').trim() ? `<w:r><w:t>${(escapedText || '').trim()}</w:t></w:r>` : '';
                } else {
                    return processNode(child as HTMLElement, true);
                }
            })
            .join('');

        // 确定样式名称
        const getStyleName = (level: number, isOrdered: boolean) => {
            if (!isOrdered) return 'ListNumber2';
            switch (level) {
                case 0: return 'ListNumber';
                case 1: return 'ListNumber2';
                case 2: return 'ListNumber3';
                default: return `ListNumber${level + 1}`;
            }
        };

        const styleName = getStyleName(level, isOrdered);

        // 为当前列表项创建段落
        result += `
        <w:p>
            <w:pPr>
                <w:pStyle w:val="${styleName}${listId}"/>
                <w:numPr>
                    <w:ilvl w:val="${level}"/>
                    <w:numId w:val="${listId}"/>
                </w:numPr>
                <w:ind w:left="${(level + 1) * 360}" w:hanging="360"/>
            </w:pPr>
            ${currentItemContent}
        </w:p>
    `;

        // 更新编号
        incrementListNumber(level);

        // 处理嵌套列表
        const nestedLists = Array.from(li.children).filter(child => ['ul', 'ol'].includes(child.tagName.toLowerCase()));
        for (const nestedList of nestedLists) {
            const isNestedOrdered = nestedList.tagName.toLowerCase() === 'ol';
            const nestedStartValue = nestedList.getAttribute('start') ? parseInt(nestedList.getAttribute('start')!) : undefined;
            const nestedItems = Array.from(nestedList.children);
            for (const nestedItem of nestedItems) {
                result += processListItem(nestedItem as HTMLElement, isNestedOrdered, level + 1, nestedStartValue);
            }
        }

        return result;
    }

    function processImage(node: HTMLImageElement, inline: boolean): string {
        const dataUrl = node.getAttribute('src') || '';

        // 判断是否是 base64 图片链接
        const isBase64Image = /^data:image\/[a-zA-Z]+;base64,/.test(dataUrl);
        if (!isBase64Image) {
            return '';  // 不是 base64 图像，返回空
        }
        const id = Math.floor(Date.now() * Math.random());
        const imageId = `rId${id}`;
        const imageType = dataUrl.split(',')[0].match(/:(.*?);/)?.[1] || '';
        const base64 = dataUrl.split(',')[1];

        images.push({
            id: imageId,
            imageType,
            base64
        });

        // 获取图片原始尺寸
        const pxWidth = node.naturalWidth || node.width || 400;
        const pxHeight = node.naturalHeight || node.height || 400;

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
        return `<w:p>${xml}</w:p>`;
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

    function processCode(codeText) {
        // 按换行符拆分成数组
        const lines = codeText.split(/\r?\n/);

        // 每行一个 <w:p>，加 spacing 控制行距
        const lineParagraphs = lines.map(line => `
        <w:p>
            <w:pPr>
                <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/> 
            </w:pPr>
            <w:r>
                <w:rPr>
                    <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>
                    <w:sz w:val="20"/> <!-- 10pt -->
                </w:rPr>
                <w:t xml:space="preserve">${line || ''}</w:t>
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
    // 递归处理DOM节点
    function processNode(node: HTMLElement, inline: boolean, level = 0, listId = 0): string {
        // console.log(node.tagName)
        switch (node.nodeType) {
            case Node.ELEMENT_NODE:
                switch (node.tagName.toLowerCase()) {
                    case 'p':
                        // 获取属性
                        const isMath = node.getAttribute('math');
                        if (isMath) {
                            const index = parseInt((node.textContent || '').replace('EQUATION_', ''));
                            if (equations[index]) {
                                if (inline) {
                                    return `<w:br/><w:r> ${equations[index].ooxml} </w:r><w:br/>`;
                                }
                                return `
                                <w:p>
                                    <w:r>${equations[index].ooxml}</w:r>
                                </w:p>
                                `;
                            }
                        }
                        if (inline) {
                            return Array.from(node.childNodes).map((child: HTMLElement) => processNode(child, inline, level + 1)).join('');
                        }
                        return `
                            <w:p>
                                ${Array.from(node.childNodes).map((child: HTMLElement) => processNode(child, true, level + 1)).join('')}
                            </w:p>
                            `;
                    case 'h1':
                    case 'h2':
                    case 'h3':
                    case 'h4':
                    case 'h5':
                    case 'h6':
                        return processHeading(node, equations);
                    // console.log(node.tagName)
                    // const level = node.tagName[1];
                    // return `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr><w:r><w:t>${node.textContent}</w:t></w:r></w:p>`;
                    case 'strong':
                    case 'b':
                        // 修改这里，使用map处理子节点而不是直接使用textContent
                        return `<w:r><w:rPr><w:b/></w:rPr>${Array.from(node.childNodes).map((child: HTMLElement) => processNode(child, false, level + 1)).join('')}</w:r>`;
                    case 'em':
                    case 'i':
                        // return `<w:r><w:rPr><w:i/></w:rPr><w:t>${node.textContent}</w:t></w:r>`;
                        return `<w:r><w:rPr><w:i/></w:rPr>${Array.from(node.childNodes).map((child: HTMLElement) => processNode(child, false, level + 1)).join('')}</w:r>`;
                    case 'ul':
                    case 'ol':
                        const isOrdered = node.tagName.toLowerCase() === 'ol';
                        const startValue = node.getAttribute('start') ? parseInt(node.getAttribute('start')!) : undefined;
                        // console.log(node.tagName.toLowerCase(), startValue, level)
                        if (isOrdered && !startValue && level == 0) {
                            resetListState();
                        }
                        if (!isOrdered) {
                            resetListState();
                        }
                        // resetListState();
                        return Array.from(node.children)
                            .map(li => processListItem(li as HTMLElement, isOrdered, level, startValue))
                            .join('') //+ " <w:p> </w:p>";

                    case 'span':
                        const isInlineMath = node.getAttribute('math');
                        if (isInlineMath) {
                            const index = parseInt(node.textContent.replace('EQUATION_', ''));
                            if (equations[index]) {
                                return `<w:r><w:t xml:space="preserve"> </w:t></w:r><w:r>${equations[index].ooxml} </w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>`;
                            }
                        }
                        const escapedSpanText = escapeXmlSpecialChars(node.textContent);
                        return `<w:r><w:t>${escapedSpanText}</w:t></w:r>`;
                    case 'br':
                        return `<w:br/>`;
                    case 'code':
                        console.log(node.textContent)
                        const escapedCodeText = escapeXmlSpecialChars(node.textContent);
                        if (inline) {
                            return `<w:r>
                                <w:rPr>
                                    <w:shd w:val="clear" w:color="auto" w:fill="F5F5F5"/>
                                </w:rPr>
                                <w:t xml:space="preserve"> ${escapedCodeText} </w:t>
                            </w:r>`;
                            // return `<w:r><w:rPr><w:rStyle w:val="Code"/></w:rPr><w:t> ${node.textContent} </w:t></w:r>`
                        }
                        return processCode(node.textContent);
                    case 'table':
                        return processTable(node);
                    case 'th':
                    case 'td':
                        return node.textContent || '';
                    case 'a':
                        const href = node.getAttribute('href');
                        const escapedLinkText = escapeXmlSpecialChars(node.textContent);
                        if (href) {
                            // 生成唯一的关系ID
                            const rId = `rId${Math.floor(Date.now() * Math.random())}`;
                            hyperlinks.push({
                                id: rId,
                                url: href
                            });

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
                    default:
                        return Array.from(node.childNodes).map((child: HTMLElement) => processNode(child, false, level + 1)).join('');
                }
            case Node.TEXT_NODE:
                if (node.textContent) {
                    const text = node.textContent.trim();
                    if (!text) {
                        return '';
                    }
                    const escapedText = escapeXmlSpecialChars(text);

                    const breakIndex = text.indexOf('\n');
                    const hasLineBreak = breakIndex > 0 && breakIndex < text.length - 1;
                    if (hasLineBreak) {
                        const textParts = text.trim().split('\n').map(part => escapeXmlSpecialChars(part.trim()));
                        return textParts.map(part => `<w:r><w:t xml:space="preserve">${part}</w:t></w:r>`).join('<w:br/>');
                    }
                    return `<w:r><w:t xml:space="preserve">${escapedText}</w:t></w:r>`;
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
                        // 过滤掉只包含空白字符的文本节点
                        const text = node.textContent?.trim();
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
    await waitForAllImagesInNode(div)
    const ooxml = nodes.map((node: HTMLElement) => {
        const xml = processNode(node, false, 0);
        if (!xml) {
            return '';
        }
        let tarOoxml = xml.trim();
        if (tarOoxml.startsWith('<w:r>')) {
            tarOoxml = `<w:p>${tarOoxml}</w:p>`;
        }
        return tarOoxml;
    }).join('');

    return [
        {
            ooxml: buildOOXML(ooxml, hyperlinks, hasLists, images),
            html: div.outerHTML
        }
    ]

    // const list = nodes.reduce((acc, node) => {
    //     const tag = node.tagName.toLowerCase();
    //     const last = acc[acc.length - 1];

    //     if (tag !== 'img') {
    //         // 是非 img 的标签
    //         if (last && last._isTextGroup) {
    //             // 上一个是文本组，继续合并
    //             last.ooxml += processNode(node, false, 0);
    //             last.html += node.outerHTML;
    //         } else {
    //             // 否则新建文本组
    //             acc.push({
    //                 ooxml: processNode(node, false, 0),
    //                 html: node.outerHTML,
    //                 _isTextGroup: true,
    //             });
    //         }
    //     } else {
    //         // 是 img，直接单独 push
    //         acc.push({
    //             ooxml: '',
    //             html: node.outerHTML,
    //         });
    //     }

    //     return acc;
    // }, []);

    // return list.map(item => {
    //     if (item._isTextGroup) {
    //         return {
    //             ooxml: buildOOXML(item.ooxml, hyperlinks, hasLists),
    //             html: item.html
    //         }
    //     } else {
    //         return {
    //             ooxml: '',
    //             html: item.html
    //         }
    //     }
    // })

}

/**
 * 修改后的buildOOXML函数
 */
function buildOOXML(ooxml: string, hyperlinks: Array<{ id: string, url: string }> = [], hasLists: boolean = false, images: Array<{ id: string, base64: string, imageType: string }> = []) {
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
    const relationshipsPart = hasLists ? `
        <pkg:part pkg:name="/word/_rels/document.xml.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
            <pkg:xmlData>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
                    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
                    ${imgRelationships}
                    ${hyperlinks.map(link => `
                        <Relationship 
                        Id="${link.id}"
                        Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink"
                        Target="${link.url}"
                        TargetMode="External"
                        />`).join('')}
                </Relationships>
            </pkg:xmlData>
        </pkg:part>` : `
        <pkg:part pkg:name="/word/_rels/document.xml.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
            <pkg:xmlData>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                ${imgRelationships}
                ${hyperlinks.map(link => `
                    <Relationship 
                    Id="${link.id}"
                    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink"
                    Target="${link.url}"
                    TargetMode="External"
                    />`).join('')}
                </Relationships>
            </pkg:xmlData>
        </pkg:part>`;

    // 构建编号和样式部分
    const numberingPart = hasLists ? `
        <pkg:part pkg:name="/word/numbering.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml">
            <pkg:xmlData>
                ${generateNumberingXml(globalListId)}
            </pkg:xmlData>
        </pkg:part>` : '';

    const stylesPart = hasLists ? `
        <pkg:part pkg:name="/word/styles.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml">
            <pkg:xmlData>
                ${generateStylesXml(globalListId)}
            </pkg:xmlData>
        </pkg:part>` : '';

    return `
        <pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
          <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml" pkg:padding="512">
            <pkg:xmlData>
              <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
              </Relationships>
            </pkg:xmlData>
          </pkg:part>
          ${relationshipsPart}
          ${numberingPart}
          ${stylesPart}
          <pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
            <pkg:xmlData>
            <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
                xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
            >
                <w:body>
                    ${tarOoxml}
                    <w:p> </w:p>
                </w:body>
            </w:document>
            </pkg:xmlData>
          </pkg:part>
          ${mediaPart}
        </pkg:package>`;
}

function escapeXmlSpecialChars(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function checkImageSrc(html: string) {
    // console.log('checkImageSrc')
    // console.log(html)
    const src = /<img[^>]+src="([^">]+)"/.exec(html);
    const url = src && src[1]; // 提取图片URL
    // console.log(src, url)
    if (url.startsWith('data:')) {
        return true;
    }
    return false;
}

/**
 * 将Markdown转换为Word OOXML
 * @param {string} markdown Markdown文本
 * @returns {string} Word OOXML字符串
 */
export async function markdownToWordOOXML(markdown: string) {
    // 首先转义特殊字符
    // const escapedMarkdown = escapeXmlSpecialChars(markdown);
    // 处理数学公式
    // console.log('markdown', markdown)
    const { text, equations } = processEquations(markdown);
    // console.log('text', text)
    // 转换Markdown为HTML
    const html = await buildHtml(text) as string;
    // console.log(html)
    // 转换HTML为OOXML
    const ooxmls = await htmlToOOXML(html, equations)
    // console.log(ooxmls)
    return ooxmls;
}

export const insertOoxmlBlock = async (ooxml: string, range: Word.Range) => {
    try {
        // 插入到Word
        return await Word.run(async (context) => {
            let selectRange = range || context.document.getSelection();
            selectRange = selectRange.insertOoxml(ooxml, Word.InsertLocation.after);
            await context.sync();
            return selectRange;
        });
    } catch (error) {
        console.error('Error inserting markdown:', error);
        throw error;
    }
}

/**
 * 将Markdown插入到Word文档中
 * @param {string} markdown Markdown文本
 */
export async function insertMarkdown2(markdown: string) {
    try {
        const sanitizedMarkdown = markdown
            .replace(/\\\$[\n\r\s]*/g, "$$")
            .replace(/<latex>[\n\r\s]*|[\n\r\s]*<\/latex>/g, "$$")
            .replace(/\\\[[\n\r\s]*|[\n\r\s]*\\\]/g, "$$")
            .replace(/\\\([\n\r\s]*|[\n\r\s]*\\\)/g, "$$");

        await Word.run(async (context) => {
            let selectRange = context.document.getSelection();

            // 转换Markdown为OOXML
            const ooxmls = await markdownToWordOOXML(sanitizedMarkdown);
            for (let i = 0; i < ooxmls.length; i++) {
                const { ooxml, html } = ooxmls[i];
                // console.log(html)
                if (html && html.indexOf('<img') > 0) {
                    selectRange = await insertOoxmlBlock(ooxml, selectRange)
                }
                selectRange = await insertOoxmlBlock(ooxml, selectRange)
            }
        });


    } catch (error) {
        console.error('Error inserting markdown:', error);
        throw error;
    }
}

async function insertImageHtml(text: string, range: Word.Range): Promise<Word.Range> {
    // 提取图片的src属性值
    const src = /<img[^>]+src="([^">]+)"/.exec(text);
    const url = src && src[1]; // 提取图片URL
    const img = url.split(',')[1];
    const picture = range.insertInlinePictureFromBase64(img, Word.InsertLocation.after);
    picture.load(['altTextTitle', 'altTextDescription', 'width', 'height']);

    return picture.getRange(Word.RangeLocation.end)
}

/**
 * 将Markdown插入到Word文档中
 * @param {string} markdown Markdown文本
 */
export async function insertMarkdown(markdown: string) {
    try {
        const sanitizedMarkdown = markdown
        // console.log(sanitizedMarkdown);
        // 插入到Word
        await Word.run(async (context) => {
            let range = context.document.getSelection();
            // 转换Markdown为OOXML
            const ooxmls = await markdownToWordOOXML(sanitizedMarkdown);
            for (let i = 0; i < ooxmls.length; i++) {
                const { ooxml, html } = ooxmls[i];
                // console.log(html)
                // console.log(ooxml)
                if (!ooxml && !html)
                    continue;

                // if (html && html.indexOf('<img') >= 0) {
                //     // range = range.insertHtml(html, Word.InsertLocation.after);
                //     range = await insertImageHtml(html, range)
                //     //插入一个换行
                //     range = range.insertText("\n", Word.InsertLocation.after);
                // } else 
                if (ooxml) {
                    range = range.insertOoxml(ooxml, Word.InsertLocation.after);
                    // range = range.insertText("\n", Word.InsertLocation.after);
                } else if (html) {
                    range = range.insertHtml(html, Word.InsertLocation.after);
                    range = range.insertText("", Word.InsertLocation.after);
                }
                await context.sync();
            }
            // 把鼠标焦点移动到range后，不选择文本
            // 插入一个空文本范围并选中它
            const emptyRange = range.insertText("", Word.InsertLocation.after);
            emptyRange.select();
            await context.sync();

        });
    } catch (error) {
        console.error('Error inserting markdown:', error);
        throw error;
    }
}


export async function insertFootnoteToDoc(footnote: Footnote, range: Word.Range) {
    const context = range.context;
    const footnoteElement = range.insertFootnote("");
    context.trackedObjects.add(footnoteElement);
    const footnoteBody = footnoteElement.body.paragraphs.getFirst();

    await context.sync();

    const authors = footnote.authors.map((author) => `${author.lastName}, ${author.initials}`).join(", ");
    footnoteBody.insertText(`${authors} (${footnote.year})`, "End").font.italic = false;
    const title = footnoteBody.insertText(` ${footnote.title}`, "End");
    title.font.italic = false;
    title.hyperlink = footnote.url;

    if (footnote.journal) {
        const journalInfo = [footnote.journal.name, footnote.journal.volume].filter(Boolean).join(" ");
        footnoteBody.insertText(` ${journalInfo}`, "End").font.italic = true;

        if (footnote.journal.pages) {
            footnoteBody.insertText(`, ${footnote.journal.pages}`, "End").font.italic = false;
        }
    }

    await context.sync();
}