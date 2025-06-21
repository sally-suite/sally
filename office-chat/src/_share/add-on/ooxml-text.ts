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

    // 重新调整解析顺序 - 优化括号处理
    content = parseText(content);             // 首先解析文本
    content = parseFraction(content);         // 早期解析分数，避免被其他结构干扰
    content = parseRadical(content);          // 解析根号
    content = parseMatrix(content);           // 解析矩阵
    content = parseIntegral(content);         // 解析积分
    content = parseSum(content);              // 解析求和
    content = parseFunction(content);         // 解析函数
    content = parseLimitFunction(content);    // 解析极限函数
    content = parseAccent(content);           // 解析重音符号
    content = parseSubSuperscript(content);   // 解析上下标组合
    content = parseSuperscript(content);      // 解析上标
    content = parseSubscript(content);        // 解析下标
    content = parseDelimiter(content);        // 最后解析分隔符，避免干扰其他结构

    // 清理剩余的XML标签和多余空格
    content = content.replace(/<[^>]*>/g, '');
    content = content.replace(/\s+/g, ' ').trim();

    return content;
}

// 改进的分数解析函数 - 优先处理，避免被其他结构干扰
function parseFraction(content) {
    const fracRegex = /<m:f[^>]*>(.*?)<\/m:f>/gs;
    return content.replace(fracRegex, (match, inner) => {
        const numRegex = /<m:num[^>]*>(.*?)<\/m:num>/s;
        const denRegex = /<m:den[^>]*>(.*?)<\/m:den>/s;

        const numMatch = inner.match(numRegex);
        const denMatch = inner.match(denRegex);

        if (numMatch && denMatch) {
            // 递归解析分子分母，但避免再次解析分数
            const num = parseNestedMathForFraction(numMatch[1]);
            const den = parseNestedMathForFraction(denMatch[1]);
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

// 改进的上标解析函数 - 更好地处理分数作为底数的情况，避免重复括号
function parseSuperscript(content) {
    const supRegex = /<m:sSup[^>]*>(.*?)<\/m:sSup>/gs;
    return content.replace(supRegex, (match, inner) => {
        const baseRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;

        const baseMatch = inner.match(baseRegex);
        const supMatch = inner.match(supRegex);

        if (baseMatch && supMatch) {
            let base = baseMatch[1];
            let sup = supMatch[1];

            const parsedBase = parseNestedMathForSuperscript(base);
            const parsedSup = parseNestedMathForSuperscript(sup);

            // 检查底数是否已经有 \left( \right) 括号
            const hasExistingParens = parsedBase.includes('\\left(') && parsedBase.includes('\\right)');

            // 检查是否需要添加括号（分数、加减法等复合表达式）
            const needsParens = (parsedBase.includes('\\frac') ||
                parsedBase.includes('+') ||
                parsedBase.includes('-')) && !hasExistingParens;

            if (needsParens) {
                return `\\left(${parsedBase}\\right)^{${parsedSup}}`;
            } else {
                return `${parsedBase}^{${parsedSup}}`;
            }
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
        // 提取分隔符属性
        const begChrMatch = inner.match(/<m:begChr[^>]*m:val="([^"]*)"[^>]*>/s);
        const endChrMatch = inner.match(/<m:endChr[^>]*m:val="([^"]*)"[^>]*>/s);
        const eMatch = inner.match(/<m:e[^>]*>(.*?)<\/m:e>/s);

        if (eMatch) {
            const innerContent = parseNestedMathForDelimiter(eMatch[1]);

            // 获取分隔符字符
            const leftDelim = begChrMatch ? begChrMatch[1] : '(';
            const rightDelim = endChrMatch ? endChrMatch[1] : ')';

            // 映射特殊分隔符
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

            // 对于简单的分数，使用普通括号而不是 \left \right
            if (innerContent.match(/^\\frac\{[^}]+\}\{[^}]+\}$/)) {
                return `\\left(${innerContent}\\right)`;
            }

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
    // 匹配积分的完整结构，包括上下限和被积函数
    const intRegex = /<m:nary[^>]*>([\s\S]*?)<\/m:nary>/gs;

    return content.replace(intRegex, (match, inner) => {
        // 检查是否包含求和符号 - 如果有求和符号，跳过此处理
        if (inner.includes('<m:chr m:val="∑"/>') || inner.includes('∑')) {
            return match; // 这是求和，不是积分，保持原样让parseSum处理
        }

        // 检查是否有上下限结构来判断是否为积分
        const hasSubSup = inner.includes('<m:sub>') || inner.includes('<m:sup>');

        if (!hasSubSup) {
            return match; // 不是积分，保持原样
        }

        // 更精确的正则表达式，确保正确提取上下限
        const subRegex = /<m:sub[^>]*>([\s\S]*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>([\s\S]*?)<\/m:sup>/s;
        const eRegex = /<m:e[^>]*>([\s\S]*?)<\/m:e>/s;

        const subMatch = inner.match(subRegex);
        const supMatch = inner.match(supRegex);
        const eMatch = inner.match(eRegex);

        let result = '\\int';

        // 处理下限
        if (subMatch) {
            let lower = subMatch[1];
            lower = lower.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1');
            lower = lower.replace(/<[^>]*>/g, '').trim();
            if (lower) {
                result += `_{${lower}}`;
            }
        }

        // 处理上限
        if (supMatch) {
            let upper = supMatch[1];
            upper = upper.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1');
            upper = upper.replace(/<[^>]*>/g, '').trim();
            if (upper) {
                result += `^{${upper}}`;
            }
        }

        // 对于积分，e元素通常为空，积分内容在后续元素中
        return result;
    });
}

// 改进的求和解析函数 - 明确识别求和符号
function parseSum(content) {
    const sumRegex = /<m:nary[^>]*>([\s\S]*?)<\/m:nary>/gs;

    return content.replace(sumRegex, (match, inner) => {
        // 明确检查是否包含求和符号
        if (!inner.includes('<m:chr m:val="∑"/>') && !inner.includes('∑')) {
            return match; // 不是求和，保持原样
        }

        // 更精确的正则表达式，确保正确提取上下限
        const subRegex = /<m:sub[^>]*>([\s\S]*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>([\s\S]*?)<\/m:sup>/s;
        const eRegex = /<m:e[^>]*>([\s\S]*?)<\/m:e>/s;

        const subMatch = inner.match(subRegex);
        const supMatch = inner.match(supRegex);
        const eMatch = inner.match(eRegex);

        let result = '\\sum';

        // 处理下限，确保不与其他内容混淆
        if (subMatch) {
            let lower = subMatch[1];
            // 清理可能的嵌套标签
            lower = lower.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1');
            lower = lower.replace(/<[^>]*>/g, '').trim();
            if (lower) {
                result += `_{${lower}}`;
            }
        }

        // 处理上限，确保不与其他内容混淆
        if (supMatch) {
            let upper = supMatch[1];
            // 清理可能的嵌套标签
            upper = upper.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1');
            upper = upper.replace(/<[^>]*>/g, '').trim();
            if (upper) {
                result += `^{${upper}}`;
            }
        }

        // 对于求和，e元素通常为空，求和内容在后续元素中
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
function parseMathOperators(content) {
    // 处理常见的数学运算符
    const operatorMap = {
        '×': '\\times',
        '÷': '\\div',
        '±': '\\pm',
        '∓': '\\mp',
        '≤': '\\leq',
        '≥': '\\geq',
        '≠': '\\neq',
        '≈': '\\approx',
        '∞': '\\infty',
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
        result = result.replace(new RegExp(symbol, 'g'), latex);
    }

    return result;
}



// 解析下标 - 改进版本，支持递归解析
function parseSubscript(content) {
    const subRegex = /<m:sSub[^>]*>(.*?)<\/m:sSub>/gs;
    return content.replace(subRegex, (match, inner) => {
        const baseRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;

        const baseMatch = inner.match(baseRegex);
        const subMatch = inner.match(subRegex);

        if (baseMatch && subMatch) {
            // 递归解析base和sub内容，处理嵌套情况
            const base = parseNestedMath(baseMatch[1]);
            const sub = parseNestedMath(subMatch[1]);
            return `${base}_{${sub}}`;
        }
        return match;
    });
}

// 解析上下标组合 - 改进版本，支持递归解析
function parseSubSuperscript(content) {
    const subSupRegex = /<m:sSubSup[^>]*>(.*?)<\/m:sSubSup>/gs;
    return content.replace(subSupRegex, (match, inner) => {
        const baseRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;

        const baseMatch = inner.match(baseRegex);
        const subMatch = inner.match(subRegex);
        const supMatch = inner.match(supRegex);

        if (baseMatch && subMatch && supMatch) {
            // 递归解析所有内容
            const base = parseNestedMath(baseMatch[1]);
            const sub = parseNestedMath(subMatch[1]);
            const sup = parseNestedMath(supMatch[1]);
            return `${base}_{${sub}}^{${sup}}`;
        }
        return match;
    });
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

// 解析根号
function parseRadical(content) {
    const radRegex = /<m:rad[^>]*>(.*?)<\/m:rad>/gs;
    return content.replace(radRegex, (match, inner) => {
        const degRegex = /<m:deg[^>]*>(.*?)<\/m:deg>/s;
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;

        const degMatch = inner.match(degRegex);
        const eMatch = inner.match(eRegex);

        if (eMatch) {
            const base = parseNestedMath(eMatch[1]);
            if (degMatch) {
                const degree = parseNestedMath(degMatch[1]);
                return `\\sqrt[${degree}]{${base}}`;
            } else {
                return `\\sqrt{${base}}`;
            }
        }
        return match;
    });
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
            const fname = fnameMatch[1].replace(/<[^>]*>/g, '').trim();
            const arg = parseNestedMath(eMatch[1]);

            // 常见函数名映射
            const funcMap = {
                'sin': '\\sin',
                'cos': '\\cos',
                'tan': '\\tan',
                'log': '\\log',
                'ln': '\\ln',
                'exp': '\\exp',
                'e': 'e' // 处理自然常数e
            };

            const latexFunc = funcMap[fname] || fname;

            // 对于 e^x 这样的情况，不需要括号
            if (fname === 'e' || fname === 'exp') {
                return `${latexFunc}^{${arg}}`;
            } else {
                return `${latexFunc}(${arg})`;
            }
        }
        return match;
    });
}

// 解析极限函数
function parseLimitFunction(content) {
    // 处理 lim 函数
    const limRegex = /<m:func[^>]*>.*?<m:fName[^>]*>.*?lim.*?<\/m:fName>.*?<m:e[^>]*>(.*?)<\/m:e>.*?<\/m:func>/gs;
    content = content.replace(limRegex, (match, limExpr) => {
        const expr = parseNestedMath(limExpr);
        return `\\lim ${expr}`;
    });

    return content;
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
                        return parseNestedMath(cell.replace(/<m:e[^>]*>(.*?)<\/m:e>/s, '$1'));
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
            const base = parseNestedMath(eMatch[1]);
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

// 解析普通文本
function parseText(content) {
    const textRegex = /<m:t[^>]*>(.*?)<\/m:t>/gs;
    return content.replace(textRegex, (match, text) => {
        return text;
    });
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