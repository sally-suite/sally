/// <reference types="office-js" />

// 改进的完整内容获取函数
async function getCompleteContent() {
    return await Word.run(async (context) => {
        const selection = context.document.getSelection();

        // 获取OOXML内容
        const ooxml = selection.getOoxml();
        selection.load("text");

        await context.sync();
        console.log(selection.text)
        console.log(ooxml.value)
        const plainText = selection.text;
        const xmlContent = ooxml.value;

        // 解析OOXML，提取文本和公式的位置信息
        const parsedContent = parseOOXMLContent(xmlContent);

        return {
            plainText: plainText,
            parsedContent: parsedContent,
            hasFormulas: parsedContent.some(item => item.type === 'formula'),
            ooxml: xmlContent
        };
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

// 解析单个段落 - 处理混合的文本和公式结构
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
            // 处理公式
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

// 按顺序提取段落中的文本和公式元素
function extractElementsInOrder(paragraphContent) {
    const elements = [];
    let remainingContent = paragraphContent;
    let position = 0;

    while (position < remainingContent.length) {
        // 查找下一个公式的位置
        const mathMatch = remainingContent.match(/<m:oMath[^>]*>.*?<\/m:oMath>/s);

        if (mathMatch) {
            const mathStart = remainingContent.indexOf(mathMatch[0]);

            // 如果公式前面有内容，先处理文本
            if (mathStart > 0) {
                const beforeMath = remainingContent.substring(0, mathStart);
                if (beforeMath.trim()) {
                    elements.push({
                        type: 'text',
                        content: beforeMath
                    });
                }
            }

            // 处理公式
            const mathContent = mathMatch[0].match(/<m:oMath[^>]*>(.*?)<\/m:oMath>/s);
            if (mathContent) {
                elements.push({
                    type: 'formula',
                    content: mathContent[1],
                    originalXML: mathMatch[0]
                });
            }

            // 更新剩余内容
            remainingContent = remainingContent.substring(mathStart + mathMatch[0].length);
            position = 0;
        } else {
            // 没有更多公式，处理剩余的文本内容
            if (remainingContent.trim()) {
                elements.push({
                    type: 'text',
                    content: remainingContent
                });
            }
            break;
        }
    }

    return elements;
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

// 改进的OOXML数学解析函数
function parseOOXMLMathToLaTeX(ooxmlMath) {
    let content = ooxmlMath;

    // 按照依赖关系顺序解析
    content = parseText(content);             // 首先解析文本
    content = parseDelimiter(content);        // 解析分隔符
    content = parseMatrix(content);           // 解析矩阵
    content = parseIntegral(content);         // 解析积分
    content = parseSum(content);              // 解析求和
    content = parseRadical(content);          // 解析根号
    content = parseFraction(content);         // 解析分数
    content = parseFunction(content);         // 解析函数
    content = parseLimitFunction(content);    // 解析极限函数
    content = parseAccent(content);           // 解析重音符号
    content = parseSubSuperscript(content);   // 解析上下标组合
    content = parseSuperscript(content);      // 解析上标
    content = parseSubscript(content);        // 解析下标

    // 清理剩余的XML标签和多余空格
    content = content.replace(/<[^>]*>/g, '');
    content = content.replace(/\s+/g, ' ').trim();

    return content;
}

// 解析上标
function parseSuperscript(content) {
    const supRegex = /<m:sSup[^>]*>(.*?)<\/m:sSup>/gs;
    return content.replace(supRegex, (match, inner) => {
        const baseRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;

        const baseMatch = inner.match(baseRegex);
        const supMatch = inner.match(supRegex);

        if (baseMatch && supMatch) {
            const base = baseMatch[1].replace(/<[^>]*>/g, '').trim();
            const sup = supMatch[1].replace(/<[^>]*>/g, '').trim();
            return `${base}^{${sup}}`;
        }
        return match;
    });
}

// 解析下标
function parseSubscript(content) {
    const subRegex = /<m:sSub[^>]*>(.*?)<\/m:sSub>/gs;
    return content.replace(subRegex, (match, inner) => {
        const baseRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;

        const baseMatch = inner.match(baseRegex);
        const subMatch = inner.match(subRegex);

        if (baseMatch && subMatch) {
            const base = baseMatch[1].replace(/<[^>]*>/g, '').trim();
            const sub = subMatch[1].replace(/<[^>]*>/g, '').trim();
            return `${base}_{${sub}}`;
        }
        return match;
    });
}

// 解析上下标组合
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
            const base = baseMatch[1].replace(/<[^>]*>/g, '').trim();
            const sub = subMatch[1].replace(/<[^>]*>/g, '').trim();
            const sup = supMatch[1].replace(/<[^>]*>/g, '').trim();
            return `${base}_{${sub}}^{${sup}}`;
        }
        return match;
    });
}

// 解析分数
function parseFraction(content) {
    const fracRegex = /<m:f[^>]*>(.*?)<\/m:f>/gs;
    return content.replace(fracRegex, (match, inner) => {
        const numRegex = /<m:num[^>]*>(.*?)<\/m:num>/s;
        const denRegex = /<m:den[^>]*>(.*?)<\/m:den>/s;

        const numMatch = inner.match(numRegex);
        const denMatch = inner.match(denRegex);

        if (numMatch && denMatch) {
            const num = numMatch[1].replace(/<[^>]*>/g, '').trim();
            const den = denMatch[1].replace(/<[^>]*>/g, '').trim();
            return `\\frac{${num}}{${den}}`;
        }
        return match;
    });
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
            const base = eMatch[1].replace(/<[^>]*>/g, '').trim();
            if (degMatch) {
                const degree = degMatch[1].replace(/<[^>]*>/g, '').trim();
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
            const arg = eMatch[1].replace(/<[^>]*>/g, '').trim();

            // 常见函数名映射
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
    // 处理 lim 函数
    const limRegex = /<m:func[^>]*>.*?<m:fName[^>]*>.*?lim.*?<\/m:fName>.*?<m:e[^>]*>(.*?)<\/m:e>.*?<\/m:func>/gs;
    content = content.replace(limRegex, (match, limExpr) => {
        const expr = limExpr.replace(/<[^>]*>/g, '').trim();
        return `\\lim ${expr}`;
    });

    return content;
}

// 解析积分
function parseIntegral(content) {
    const intRegex = /<m:nary[^>]*>.*?∫.*?<\/m:nary>/gs;
    return content.replace(intRegex, (match) => {
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;

        const subMatch = match.match(subRegex);
        const supMatch = match.match(supRegex);
        const eMatch = match.match(eRegex);

        let result = '\\int';

        if (subMatch) {
            const lower = subMatch[1].replace(/<[^>]*>/g, '').trim();
            result += `_{${lower}}`;
        }

        if (supMatch) {
            const upper = supMatch[1].replace(/<[^>]*>/g, '').trim();
            result += `^{${upper}}`;
        }

        if (eMatch) {
            const integrand = eMatch[1].replace(/<[^>]*>/g, '').trim();
            result += ` ${integrand}`;
        }

        return result;
    });
}

// 解析求和
function parseSum(content) {
    const sumRegex = /<m:nary[^>]*>.*?∑.*?<\/m:nary>/gs;
    return content.replace(sumRegex, (match) => {
        const subRegex = /<m:sub[^>]*>(.*?)<\/m:sub>/s;
        const supRegex = /<m:sup[^>]*>(.*?)<\/m:sup>/s;
        const eRegex = /<m:e[^>]*>(.*?)<\/m:e>/s;

        const subMatch = match.match(subRegex);
        const supMatch = match.match(supRegex);
        const eMatch = match.match(eRegex);

        let result = '\\sum';

        if (subMatch) {
            const lower = subMatch[1].replace(/<[^>]*>/g, '').trim();
            result += `_{${lower}}`;
        }

        if (supMatch) {
            const upper = supMatch[1].replace(/<[^>]*>/g, '').trim();
            result += `^{${upper}}`;
        }

        if (eMatch) {
            const expr = eMatch[1].replace(/<[^>]*>/g, '').trim();
            result += ` ${expr}`;
        }

        return result;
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
                        return cell.replace(/<[^>]*>/g, '').trim();
                    }).join(' & ');
                }
                return '';
            }).join(' \\\\ ');

            return `\\begin{matrix} ${latexRows} \\end{matrix}`;
        }
        return match;
    });
}

// 解析分隔符
function parseDelimiter(content) {
    const delimRegex = /<m:d[^>]*>(.*?)<\/m:d>/gs;
    return content.replace(delimRegex, (match, inner) => {
        const begChrMatch = inner.match(/<m:begChr[^>]*>(.*?)<\/m:begChr>/s);
        const endChrMatch = inner.match(/<m:endChr[^>]*>(.*?)<\/m:endChr>/s);
        const eMatch = inner.match(/<m:e[^>]*>(.*?)<\/m:e>/s);

        if (eMatch) {
            const content = eMatch[1].replace(/<[^>]*>/g, '').trim();
            const leftDelim = begChrMatch ? begChrMatch[1] : '(';
            const rightDelim = endChrMatch ? endChrMatch[1] : ')';

            return `\\left${leftDelim} ${content} \\right${rightDelim}`;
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
            const base = eMatch[1].replace(/<[^>]*>/g, '').trim();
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
            //console.log("检测到公式内容");

            // 生成LaTeX格式的完整文本
            const latexText = reconstructCompleteText(content.parsedContent);
            //console.log("LaTeX格式文本:", latexText);

            // 生成纯文本格式（用于不支持LaTeX的场景）
            const plainTextVersion = getPlainTextVersion(content.parsedContent);
            //console.log("纯文本版本:", plainTextVersion);

            return {
                latexVersion: latexText,
                plainVersion: plainTextVersion,
                hasFormulas: true,
                parsedContent: content.parsedContent
            };
        } else {
            //console.log("纯文本内容:", content.plainText);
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