/// <reference types="office-js" />
// @ts-ignore
// 改进的完整内容获取函数
async function getCompleteContent() {
    return await Word.run(async (context) => {
        const selection = context.document.getSelection();


        selection.load(['isEmpty', 'text'])

        await context.sync();

        if (selection.isEmpty) {
            return {
                plainText: '',
                parsedContent: [],
                hasFormulas: false,
                ooxml: ''
            };
        }

        // 获取OOXML内容
        const ooxml = selection.getOoxml();
        await context.sync();
        // const plainText = selection.text;
        const xmlContent = ooxml.value;

        // 解析OOXML，提取文本和公式的位置信息
        const parsedContent = parseOOXMLContent(xmlContent);

        return {
            plainText: selection.text,
            parsedContent: parsedContent,
            hasFormulas: parsedContent.some(item => item.type === 'formula'),
            ooxml: xmlContent
        };
    });
}

// 修复后的OOXML数学解析函数 - 重新调整解析顺序和逻辑
function parseOOXMLMathToLaTeX(ooxmlMath) {
    let content = ooxmlMath;

    // 调整解析顺序 - 关键是要先处理复杂的嵌套结构
    content = parseSubSuperscript(content);   // 优先处理上下标组合
    content = parseSuperscript(content);      // 处理上标
    content = parseSubscript(content);        // 处理下标
    content = parseRadical(content);          // 处理根号
    content = parseFraction(content);         // 处理分数
    content = parseMatrix(content);           // 处理矩阵
    content = parseIntegral(content);         // 处理积分
    content = parseSum(content);              // 处理求和
    content = parseFunction(content);         // 处理函数
    content = parseLimitFunction(content);    // 处理极限函数
    content = parseAccent(content);           // 处理重音符号
    content = parseDelimiter(content);        // 处理分隔符
    content = parseText(content);             // 最后处理文本
    content = parseMathOperators(content);    // 处理数学符号

    // 清理剩余的XML标签和多余空格
    content = content.replace(/<[^>]*>/g, '');
    content = content.replace(/\s+/g, ' ').trim();

    return content;
}

// 保持原有的其他解析函数（分数、积分、求和等）
function parseFraction(content) {
    const fracRegex = /<m:f[^>]*>(.*?)<\/m:f>/gs;
    return content.replace(fracRegex, (match, inner) => {
        const numRegex = /<m:num[^>]*>(.*?)<\/m:num>/s;
        const denRegex = /<m:den[^>]*>(.*?)<\/m:den>/s;

        const numMatch = inner.match(numRegex);
        const denMatch = inner.match(denRegex);

        if (numMatch && denMatch) {
            const num = extractTextContent(numMatch[1]);
            const den = extractTextContent(denMatch[1]);
            return `\\frac{${num}}{${den}}`;
        }
        return match;
    });
}
// 专门为分数内容设计的嵌套解析函数
function parseNestedMathForFraction(content) {
    let result = content;

    // 只处理基本的嵌套结构，避免重复处理分数
    result = parseText(result);
    result = parseSubSuperscript(result);
    result = parseSuperscript(result);
    result = parseSubscript(result);
    result = parseRadical(result);
    result = parseFunction(result);
    result = parseMathOperators(result);

    // 清理XML标签
    result = result.replace(/<[^>]*>/g, '');
    result = result.trim();

    return result;
}

// 改进的上标解析函数
function parseSuperscript(content) {
    const supRegex = /<m:sSup[^>]*>(.*?)<\/m:sSup>/gs;
    return content.replace(supRegex, (match, inner) => {
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;

        const baseMatch = inner.match(eRegex);
        const supMatch = inner.match(supRegex);

        if (baseMatch && supMatch) {
            const base = extractTextContent(baseMatch[1]);
            const sup = extractTextContent(supMatch[1]);

            return `${base}^{${sup}}`;
        }
        return match;
    });
}


// 专门为上标设计的嵌套解析函数
function parseNestedMathForSuperscript(content) {
    let result = content;

    // 避免重复解析上标，但处理其他结构
    result = parseText(result);
    result = parseSubscript(result);  // 可能有下标
    result = parseRadical(result);
    result = parseFunction(result);
    result = parseMathOperators(result);

    // 清理XML标签
    result = result.replace(/<[^>]*>/g, '');
    result = result.trim();

    return result;
}

// 改进的分隔符解析函数 - 更简洁的括号处理
function parseDelimiter(content) {
    const delimRegex = /<m:d[^>]*>(.*?)<\/m:d>/gs;
    return content.replace(delimRegex, (match, inner) => {
        const begChrMatch = inner.match(/<m:begChr[^>]*m:val="([^"]*)"[^>]*>/s);
        const endChrMatch = inner.match(/<m:endChr[^>]*m:val="([^"]*)"[^>]*>/s);
        const eMatch = inner.match(/<m:e[^>]*>(.*?)<\/m:e>/s);

        if (eMatch) {
            const innerContent = extractTextContent(eMatch[1]);
            const leftDelim = begChrMatch ? begChrMatch[1] : '(';
            const rightDelim = endChrMatch ? endChrMatch[1] : ')';

            const delimMap = {
                '(': '(',
                ')': ')',
                '[': '[',
                ']': ']',
                '{': '\\{',
                '}': '\\}',
                '|': '|'
            };

            const leftLatex = delimMap[leftDelim] || leftDelim;
            const rightLatex = delimMap[rightDelim] || rightDelim;

            return `\\left${leftLatex} ${innerContent} \\right${rightLatex}`;
        }
        return match;
    });
}

// 专门为分隔符内容设计的嵌套解析函数
function parseNestedMathForDelimiter(content) {
    let result = content;

    // 处理分隔符内的所有结构，但避免重复处理分隔符
    result = parseText(result);
    result = parseFraction(result);  // 分隔符内可能有分数
    result = parseSubSuperscript(result);
    result = parseSuperscript(result);
    result = parseSubscript(result);
    result = parseRadical(result);
    result = parseFunction(result);
    result = parseMathOperators(result);

    // 清理XML标签
    result = result.replace(/<[^>]*>/g, '');
    result = result.trim();

    return result;
}

// 改进的段落解析函数 - 更好地处理复杂结构的顺序
function parseParagraph(paragraphXML, result) {
    // 移除段落标签，只保留内容
    const content = paragraphXML.replace(/<w:p[^>]*>(.*?)<\/w:p>/s, '$1');

    // 使用更智能的方法来分割内容，保持顺序
    const elements = extractElementsInOrder(content);

    elements.forEach(element => {
        if (element.type === 'text') {
            // 提取文本内容
            const textMatches = element.content.match(/<w:t[^>]*>(.*?)<\/w:t>/gs) || [];
            textMatches.forEach(textMatch => {
                const text = textMatch.replace(/<w:t[^>]*>(.*?)<\/w:t>/s, '$1');
                if (text.trim()) {
                    result.push({
                        type: 'text',
                        content: text
                    });
                }
            });
        } else if (element.type === 'formula') {
            // 处理公式 - 使用修复后的解析函数
            const latexFormula = parseOOXMLMathToLaTeX(element.content);
            result.push({
                type: 'formula',
                content: latexFormula,
                originalXML: element.originalXML
            });
        }
    });

    // 添加段落结束标记
    result.push({
        type: 'paragraph_end',
        content: '\n'
    });
}


// 解析OOXML内容，按顺序提取文本和公式
function parseOOXMLContent(ooxmlString) {
    const result = [];

    // 首先找到文档内容部分
    const bodyMatch = ooxmlString.match(/<w:body[^>]*>(.*?)<\/w:body>/s);
    if (!bodyMatch) return result;

    const bodyContent = bodyMatch[1];

    // 分割段落
    const paragraphs = bodyContent.match(/<w:p[^>]*>.*?<\/w:p>/gs) || [];

    paragraphs.forEach(paragraph => {
        parseParagraph(paragraph, result);
    });

    return result;
}

// 重建包含公式的完整文本
function reconstructCompleteText(parsedContent) {
    return parsedContent.map(item => {
        switch (item.type) {
            case 'text':
                return item.content;
            case 'formula':
                return `$${item.content}$`; // 用LaTeX数学模式包围公式
            case 'paragraph_end':
                return item.content;
            default:
                return '';
        }
    }).join('');
}

// 获取纯文本版本（用于不支持LaTeX的场景）
function getPlainTextVersion(parsedContent) {
    return parsedContent.map(item => {
        switch (item.type) {
            case 'text':
                return item.content;
            case 'formula':
                return `[公式: ${item.content}]`; // 用中文标记包围公式
            case 'paragraph_end':
                return item.content;
            default:
                return '';
        }
    }).join('');
}

// 修复的积分解析函数 - 正确区分积分和求和
function parseIntegral(content) {
    const intRegex = /<m:nary[^>]*>([\s\S]*?)<\/m:nary>/gs;
    return content.replace(intRegex, (match, inner) => {
        if (inner.includes('<m:chr m:val="∑"/>') || inner.includes('∑')) {
            return match;
        }

        const hasSubSup = inner.includes('<m:sub>') || inner.includes('<m:sup>');
        if (!hasSubSup) {
            return match;
        }

        const subRegex = /<m:sub[^>]*>([\s\S]*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>([\s\S]*?)<\/m:sup>/s;

        const subMatch = inner.match(subRegex);
        const supMatch = inner.match(supRegex);

        let result = '\\int';

        if (subMatch) {
            const lower = extractTextContent(subMatch[1]);
            if (lower) {
                result += `_{${lower}}`;
            }
        }

        if (supMatch) {
            const upper = extractTextContent(supMatch[1]);
            if (upper) {
                result += `^{${upper}}`;
            }
        }

        return result;
    });
}

// 改进的求和解析函数 - 明确识别求和符号
function parseSum(content) {
    const sumRegex = /<m:nary[^>]*>([\s\S]*?)<\/m:nary>/gs;
    return content.replace(sumRegex, (match, inner) => {
        if (!inner.includes('<m:chr m:val="∑"/>') && !inner.includes('∑')) {
            return match;
        }

        const subRegex = /<m:sub[^>]*>([\s\S]*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>([\s\S]*?)<\/m:sup>/s;

        const subMatch = inner.match(subRegex);
        const supMatch = inner.match(supRegex);

        let result = '\\sum';

        if (subMatch) {
            const lower = extractTextContent(subMatch[1]);
            if (lower) {
                result += `_{${lower}}`;
            }
        }

        if (supMatch) {
            const upper = extractTextContent(supMatch[1]);
            if (upper) {
                result += `^{${upper}}`;
            }
        }

        return result;
    });
}


// 改进的按顺序提取段落中的文本和公式元素
function extractElementsInOrder(paragraphContent) {
    const elements = [];
    let remainingContent = paragraphContent;

    // 使用更精确的方法来分割内容
    // 首先找到所有数学公式的位置
    const mathMatches = [];
    let mathRegex = /<m:oMath[^>]*>.*?<\/m:oMath>/gs;
    let match;

    while ((match = mathRegex.exec(paragraphContent)) !== null) {
        mathMatches.push({
            start: match.index,
            end: match.index + match[0].length,
            content: match[0]
        });
    }

    let currentPos = 0;

    for (const mathMatch of mathMatches) {
        // 处理数学公式前的文本
        if (mathMatch.start > currentPos) {
            const beforeText = paragraphContent.substring(currentPos, mathMatch.start);
            if (beforeText.trim()) {
                elements.push({
                    type: 'text',
                    content: beforeText
                });
            }
        }

        // 处理数学公式
        const mathContent = mathMatch.content.match(/<m:oMath[^>]*>(.*?)<\/m:oMath>/s);
        if (mathContent) {
            elements.push({
                type: 'formula',
                content: mathContent[1],
                originalXML: mathMatch.content
            });
        }

        currentPos = mathMatch.end;
    }

    // 处理最后剩余的文本
    if (currentPos < paragraphContent.length) {
        const remainingText = paragraphContent.substring(currentPos);
        if (remainingText.trim()) {
            elements.push({
                type: 'text',
                content: remainingText
            });
        }
    }

    return elements;
}

// 新增：处理积分后续内容的函数
function parseRemainingIntegralContent(content) {
    let result = '';

    // 寻找紧跟在积分后面的上标、下标等结构
    const ssupMatch = content.match(/<m:sSup[^>]*>(.*?)<\/m:sSup>/s);
    if (ssupMatch) {
        const baseRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;

        const baseMatch = ssupMatch[1].match(baseRegex);
        const supMatch = ssupMatch[1].match(supRegex);

        if (baseMatch && supMatch) {
            const base = baseMatch[1].replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1').replace(/<[^>]*>/g, '').trim();
            const sup = supMatch[1].replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1').replace(/<[^>]*>/g, '').trim();
            result += `${base}^{${sup}}`;
        }

        // 处理上标后面的内容
        const afterSup = content.substring(content.indexOf(ssupMatch[0]) + ssupMatch[0].length);
        const remainingText = afterSup.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1').replace(/<[^>]*>/g, '').trim();
        if (remainingText) {
            result += remainingText;
        }
    } else {
        // 如果没有特殊结构，直接提取文本
        result = content.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1').replace(/<[^>]*>/g, '').trim();
    }

    return result;
}


// 新增：复杂嵌套数学内容解析函数
function parseNestedMathComplex(content) {
    let result = content;

    // 处理复杂的嵌套结构，支持多层嵌套
    result = parseText(result);
    result = parseFunction(result);
    result = parseSubSuperscript(result);
    result = parseSuperscript(result);
    result = parseSubscript(result);
    result = parseFraction(result);
    result = parseRadical(result);

    // 处理特殊的数学符号和运算符
    result = parseMathOperators(result);

    // 清理XML标签
    result = result.replace(/<[^>]*>/g, '');
    result = result.trim();

    return result;
}

// 新增：解析数学运算符
// 改进的数学运算符解析函数
function parseMathOperators(content) {
    const operatorMap = {
        '∥': '\\|',           // 双竖线（范数符号）
        '‖': '\\|',           // 另一种双竖线
        '×': '\\times',
        '⋅': '\\cdot',
        '÷': '\\div',
        '±': '\\pm',
        '∓': '\\mp',
        '≤': '\\leq',
        '≥': '\\geq',
        '≠': '\\neq',
        '≈': '\\approx',
        '∞': '\\infty',
        '∑': '\\sum',
        '∫': '\\int',
        '∂': '\\partial',
        '∇': '\\nabla',
        '…': '\\ldots',       // 水平省略号
        '⋯': '\\cdots',       // 居中省略号
        'α': '\\alpha',
        'β': '\\beta',
        'γ': '\\gamma',
        'δ': '\\delta',
        'ε': '\\varepsilon',
        'θ': '\\theta',
        'λ': '\\lambda',
        'μ': '\\mu',
        'π': '\\pi',
        'σ': '\\sigma',
        'τ': '\\tau',
        'φ': '\\varphi',
        'ω': '\\omega'
    };

    let result = content;
    for (const [symbol, latex] of Object.entries(operatorMap)) {
        // 使用全局替换，确保所有符号都被替换
        result = result.replace(new RegExp(symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), latex);
    }

    return result;
}


// 改进的下标解析函数
function parseSubscript(content) {
    const subRegex = /<m:sSub[^>]*>(.*?)<\/m:sSub>/gs;
    return content.replace(subRegex, (match, inner) => {
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;

        const baseMatch = inner.match(eRegex);
        const subMatch = inner.match(subRegex);

        if (baseMatch && subMatch) {
            const base = extractTextContent(baseMatch[1]);
            const sub = extractTextContent(subMatch[1]);

            return `${base}_{${sub}}`;
        }
        return match;
    });
}

// 改进的上下标组合解析函数 - 正确处理 a₁²、a₂²、aₙ² 这样的结构
function parseSubSuperscript(content) {
    const subSupRegex = /<m:sSubSup[^>]*>(.*?)<\/m:sSubSup>/gs;
    return content.replace(subSupRegex, (match, inner) => {
        // 更精确地提取base、sub、sup
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;

        const baseMatch = inner.match(eRegex);
        const subMatch = inner.match(subRegex);
        const supMatch = inner.match(supRegex);

        if (baseMatch && subMatch && supMatch) {
            // 提取并清理内容
            const base = extractTextContent(baseMatch[1]);
            const sub = extractTextContent(subMatch[1]);
            const sup = extractTextContent(supMatch[1]);

            return `${base}_{${sub}}^{${sup}}`;
        }
        return match;
    });
}

// 提取文本内容的辅助函数
function extractTextContent(xmlContent) {
    let result = xmlContent;

    // 提取所有 m:t 标签中的文本
    const textMatches = result.match(/<m:t[^>]*>(.*?)<\/m:t>/gs) || [];
    let extractedText = '';

    textMatches.forEach(match => {
        const text = match.replace(/<m:t[^>]*>(.*?)<\/m:t>/s, '$1');
        extractedText += text;
    });

    // 如果提取到文本，返回提取的文本；否则清理标签后返回
    if (extractedText.trim()) {
        return extractedText.trim();
    }

    // 清理所有XML标签
    result = result.replace(/<[^>]*>/g, '');
    return result.trim();
}





// 递归解析嵌套的数学内容
function parseNestedMath(content) {
    let result = content;

    // 只处理基本的嵌套结构，避免无限递归
    result = parseText(result);
    result = parseSubSuperscript(result);
    result = parseSuperscript(result);
    result = parseSubscript(result);
    result = parseMathOperators(result);

    // 清理XML标签
    result = result.replace(/<[^>]*>/g, '');
    result = result.trim();

    return result;
}

// 改进的根号解析函数 - 正确处理根号内的完整表达式
function parseRadical(content) {
    const radRegex = /<m:rad[^>]*>(.*?)<\/m:rad>/gs;
    return content.replace(radRegex, (match, inner) => {
        const degRegex = /<m:deg[^>]*>(.*?)<\/m:deg>/s;
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;

        const degMatch = inner.match(degRegex);
        const eMatch = inner.match(eRegex);

        if (eMatch) {
            // 递归解析根号内的内容，保持完整的表达式结构
            const base = parseRadicalContent(eMatch[1]);

            if (degMatch && degMatch[1].trim()) {
                const degree = extractTextContent(degMatch[1]);
                return `\\sqrt[${degree}]{${base}}`;
            } else {
                return `\\sqrt{${base}}`;
            }
        }
        return match;
    });
}


// 专门处理根号内容的函数
function parseRadicalContent(content) {
    let result = content;

    // 先处理上下标组合
    result = parseSubSuperscript(result);
    result = parseSuperscript(result);
    result = parseSubscript(result);

    // 然后提取所有文本内容
    result = parseText(result);

    // 处理数学符号
    result = parseMathOperators(result);

    // 清理XML标签
    result = result.replace(/<[^>]*>/g, '');
    result = result.replace(/\s+/g, ' ').trim();

    return result;
}

// 解析函数
function parseFunction(content) {
    const funcRegex = /<m:func[^>]*>(.*?)<\/m:func>/gs;
    return content.replace(funcRegex, (match, inner) => {
        const fnameRegex = /<m:fName[^>]*>(.*?)<\/m:fName>/s;
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;

        const fnameMatch = inner.match(fnameRegex);
        const eMatch = inner.match(eRegex);

        if (fnameMatch && eMatch) {
            const fname = extractTextContent(fnameMatch[1]);
            const arg = extractTextContent(eMatch[1]);

            const funcMap = {
                'sin': '\\sin',
                'cos': '\\cos',
                'tan': '\\tan',
                'log': '\\log',
                'ln': '\\ln',
                'exp': '\\exp'
            };

            const latexFunc = funcMap[fname] || fname;
            return `${latexFunc}(${arg})`;
        }
        return match;
    });
}


// 解析极限函数
function parseLimitFunction(content) {
    const limRegex = /<m:func[^>]*>.*?<m:fName[^>]*>.*?lim.*?<\/m:fName>.*?<m:e[^>]*>(.*?)<\/m:e>.*?<\/m:func>/gs;
    return content.replace(limRegex, (match, limExpr) => {
        const expr = extractTextContent(limExpr);
        return `\\lim ${expr}`;
    });
}


// 解析矩阵
function parseMatrix(content) {
    const matrixRegex = /<m:m[^>]*>(.*?)<\/m:m>/gs;
    return content.replace(matrixRegex, (match, inner) => {
        const rows = inner.match(/<m:mr[^>]*>(.*?)<\/m:mr>/gs);
        if (rows) {
            const latexRows = rows.map(row => {
                const cells = row.match(/<m:e[^>]*>(.*?)<\/m:e>/gs);
                if (cells) {
                    return cells.map(cell => {
                        return extractTextContent(cell.replace(/<m:e[^>]*>(.*?)<\/m:e>/s, '$1'));
                    }).join(' & ');
                }
                return '';
            }).join(' \\\\ ');

            return `\\begin{matrix} ${latexRows} \\end{matrix}`;
        }
        return match;
    });
}



// 解析重音符号
function parseAccent(content) {
    const accentRegex = /<m:acc[^>]*>(.*?)<\/m:acc>/gs;
    return content.replace(accentRegex, (match, inner) => {
        const chrMatch = inner.match(/<m:chr[^>]*>(.*?)<\/m:chr>/s);
        const eMatch = inner.match(/<m:e[^>]*>(.*?)<\/m:e>/s);

        if (eMatch) {
            const base = extractTextContent(eMatch[1]);
            if (chrMatch) {
                const accent = chrMatch[1];
                const accentMap = {
                    '̂': '\\hat',
                    '̃': '\\tilde',
                    '̄': '\\bar',
                    '̇': '\\dot',
                    '̈': '\\ddot'
                };
                const latexAccent = accentMap[accent] || '\\hat';
                return `${latexAccent}{${base}}`;
            }
            return base;
        }
        return match;
    });
}


// 改进的文本解析函数
function parseText(content) {
    // 按顺序处理所有 m:r 和 m:t 标签
    let result = content;

    // 处理 m:r 标签包含的内容
    const rRegex = /<m:r[^>]*>(.*?)<\/m:r>/gs;
    result = result.replace(rRegex, (match, inner) => {
        // 提取 m:t 标签中的文本
        const textMatch = inner.match(/<m:t[^>]*>(.*?)<\/m:t>/s);
        if (textMatch) {
            return textMatch[1];
        }
        return '';
    });

    // 直接处理 m:t 标签
    const textRegex = /<m:t[^>]*>(.*?)<\/m:t>/gs;
    result = result.replace(textRegex, (match, text) => {
        return text;
    });

    return result;
}

// 主处理函数
export async function getDocumentSelectedText() {
    try {
        const content = await getCompleteContent();

        if (content.hasFormulas) {
            //console.log(("检测到公式内容");

            // 生成LaTeX格式的完整文本
            const latexText = reconstructCompleteText(content.parsedContent);
            //console.log(("LaTeX格式文本:", latexText);

            // 生成纯文本格式（用于不支持LaTeX的场景）
            const plainTextVersion = getPlainTextVersion(content.parsedContent);
            //console.log(("纯文本版本:", plainTextVersion);

            return {
                latexVersion: latexText,
                plainVersion: plainTextVersion,
                hasFormulas: true,
                parsedContent: content.parsedContent
            };
        } else {
            //console.log(("纯文本内容:", content.plainText);
            return {
                latexVersion: content.plainText,
                plainVersion: content.plainText,
                hasFormulas: false,
                parsedContent: content.parsedContent
            };
        }

    } catch (error) {
        console.error("处理内容时出错:", error);
        return null;
    }
}