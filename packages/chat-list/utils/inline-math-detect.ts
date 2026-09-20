/**
 * 行内 "$...$" 公式 vs 美元符号（货币/普通文本）判定工具。
 *
 * 背景："$" 既是 LaTeX 行内公式定界符，也是日常文本中的美元符号。
 * 类似 "$1.5,$1.5"、"$5 apples and $3"、"价格$100和$200" 这类文本中
 * 两个 "$" 之间的内容会被误认为公式。这里提供基于启发式的判定：
 * - 含 CJK 等自然语言字符、或内容是自然语句 => 不是公式
 * - 含 LaTeX 指令（\frac、\alpha...）、上下标、关系/运算符 => 是公式
 * - 单个变量（x、x_i、x^2）=> 是公式
 */

/**
 * 行内 "$...$" 匹配正则（pandoc 边界规则）：
 * - 开 "$" 后不能紧跟空白
 * - 闭 "$" 后不能紧跟数字（货币特征，如 "$100"）
 * - 内容不跨行、不含未转义的 "$"
 */
export const INLINE_DOLLAR_RE = /\$(?!\s)((?:\\.|[^$\n])+?)\$/g;

/** CJK / 日文 / 韩文字符及全角标点：出现即视为自然语言文本 */
const CJK_RE = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff01-\uff5e]/;

/**
 * 判断一对 "$...$" 之间的内容是否"长得像"行内 LaTeX 公式。
 * 返回 false 时应把这对 "$" 当作普通美元符号处理。
 */
export function looksLikeInlineMath(content: string): boolean {
    // 闭 "$" 前是空白（如 "$a $"）不是公式（pandoc 规则）
    if (!content || /\s$/.test(content)) return false;

    const s = content.trim();
    if (!s) return false;

    // 含 CJK/全角字符 => 自然语言文本
    if (CJK_RE.test(s)) return false;

    // LaTeX 指令：\frac、\alpha、\times ...
    if (/\\[a-zA-Z]+/.test(s)) return true;

    // 单变量及其简单形式：x、x_i、x_1、x^2、x^{n+1}
    if (/^[a-zA-Z](?:_[a-zA-Z0-9]+|\^[-+]?[a-zA-Z0-9]+|\^\{[^}]+\}|_\{[^}]+\})?$/.test(s)) return true;

    // 上下标：x^2、a_i、n^k ...
    if (/[a-zA-Z0-9)\]]\s*[\^_]/.test(s)) return true;

    // 关系符/集合/积分等数学符号：= < > ≠ ≤ ≥ ≈ ± ∑ ∏ ∫ √ ∞
    if (/[=<>≠≤≥≈±∑∏∫√∞]/.test(s)) return true;

    // 数字/变量之间的四则运算：2x+1、a*b、n-1 ...
    if (/[a-zA-Z0-9)]\s*[+\-*/×÷]\s*[a-zA-Z0-9(]/.test(s)) return true;

    return false;
}

/** 对单个不含行内代码的文本片段，把非公式的成对 "$...$" 转义为 "\$...\$" */
function escapeDollarsInSegment(segment: string): string {
    return segment.replace(INLINE_DOLLAR_RE, (match: string, content: string) => {
        if (looksLikeInlineMath(content)) {
            return match;
        }
        // markdown 中 "\$" 会渲染为字面 "$"，remark-math 也支持该转义
        return `\\$${content}\\$`;
    });
}

/**
 * Markdown 预处理：把"不像公式"的成对 "$...$" 转义为 "\$...\$"，
 * 防止 remark-math 在 markdown -> html 阶段把它们误解析为公式。
 *
 * 会跳过：围栏代码块（``` / ~~~）和行内代码（`...`）。
 */
export function escapeNonMathDollars(markdown: string): string {
    if (!markdown || !markdown.includes('$')) return markdown;

    const lines = markdown.split('\n');
    let inFence = false;
    let fenceMarker = '';

    const result = lines.map((line) => {
        const trimmed = line.trimStart();
        const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);

        if (fenceMatch) {
            const marker = fenceMatch[1].charAt(0).repeat(3);
            if (!inFence) {
                inFence = true;
                fenceMarker = marker;
                return line;
            }
            // 闭合围栏后不能再带 info string（CommonMark 规则）
            if (trimmed.startsWith(fenceMarker) && trimmed.replace(/^(`{3,}|~{3,})\s*/, '') === '') {
                inFence = false;
            }
            return line;
        }

        if (inFence) return line;

        // 按行内代码分段，只处理代码片段之外的部分
        const parts = line.split(/(`[^`]*`)/);
        return parts
            .map((part) => (part.length > 1 && part.startsWith('`') && part.endsWith('`') ? part : escapeDollarsInSegment(part)))
            .join('');
    });

    return result.join('\n');
}
