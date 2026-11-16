/**
 * Run: npx tsx packages/chat-list/utils/inline-math-detect.test.ts
 */
import assert from 'node:assert/strict';
import { escapeNonMathDollars, looksLikeInlineMath, normalizeMathDelimiters } from './inline-math-detect';

/** escapeNonMathDollars 抽出 mapMathAwareLines 后的行为回归 */
function testEscapeNonMathDollars(): void {
    // 货币：成对 "$" 之间是自然语言/纯数字 => 转义
    assert.equal(escapeNonMathDollars('cost $5 and $10 total'), 'cost \\$5 and \\$10 total');
    assert.equal(escapeNonMathDollars('$1.5,$1.5'), '\\$1.5,\\$1.5');
    assert.equal(escapeNonMathDollars('价格$100和$200'), '价格\\$100和\\$200');

    // 真公式：保持原样
    assert.equal(escapeNonMathDollars('inline $x^2$ here'), 'inline $x^2$ here');
    assert.equal(escapeNonMathDollars('$\\frac{a}{b}$'), '$\\frac{a}{b}$');

    // 围栏代码块内不动
    const fence = '```tex\n$$x^2$$\ncost $5 and $10\n```';
    assert.equal(escapeNonMathDollars(fence), fence);
    const tilde = '~~~\n$5 and $10\n~~~';
    assert.equal(escapeNonMathDollars(tilde), tilde);

    // 行内代码内不动，代码外照常处理
    assert.equal(escapeNonMathDollars('`$5 and $10` vs $5 and $10'), '`$5 and $10` vs \\$5 and \\$10');

    // 无 "$" / 空串直接返回
    assert.equal(escapeNonMathDollars('plain text'), 'plain text');
    assert.equal(escapeNonMathDollars(''), '');

    assert.equal(looksLikeInlineMath('x^2'), true);
    assert.equal(looksLikeInlineMath('5 and '), false);
}

/** ① 整行 \[...\] => 多行 fence（修 micromark 把同行内容当 meta 吃掉的问题） */
function testNormalizeSingleLineBracket(): void {
    assert.equal(normalizeMathDelimiters('\\[E=mc^2\\]'), '\\[\nE=mc^2\n\\]');
    assert.equal(normalizeMathDelimiters('  \\[a+b\\]'), '  \\[\na+b\n  \\]');
    // 已是多行形式：不动
    const multi = '\\[\nE=mc^2\n\\]';
    assert.equal(normalizeMathDelimiters(multi), multi);
    const indentedMulti = '  \\[\n  a+b\n  \\]';
    assert.equal(normalizeMathDelimiters(indentedMulti), indentedMulti);
}

/** ② 独占一行的 $$...$$ => 三行，保住块级语义 */
function testNormalizeStandaloneDollar(): void {
    assert.equal(normalizeMathDelimiters('$$x^2$$'), '$$\nx^2\n$$');
    assert.equal(normalizeMathDelimiters('  $$a+b$$'), '  $$\na+b\n  $$');
    // 句中的 $$...$$ 不动（按行内公式处理）
    assert.equal(normalizeMathDelimiters('text $$z$$ tail'), 'text $$z$$ tail');
    // 已是多行形式：不动
    const multi = '$$\nx^2\n$$';
    assert.equal(normalizeMathDelimiters(multi), multi);
}

/** ③ 行中 \[...\] => 行内 \(...\)，避免退化成字面 "[...]" */
function testNormalizeInlineBracket(): void {
    assert.equal(normalizeMathDelimiters('text \\[x\\] tail'), 'text \\(x\\) tail');
    assert.equal(normalizeMathDelimiters('- \\[y\\]'), '- \\(y\\)');
    assert.equal(normalizeMathDelimiters('a \\[x\\] b \\[y\\] c'), 'a \\(x\\) b \\(y\\) c');
}

/** 代码块 / 行内代码 / 缩进代码块内的定界符一律不改写 */
function testNormalizeSkipsCode(): void {
    const fence = '```tex\n\\[x\\]\n$$y$$\n```';
    assert.equal(normalizeMathDelimiters(fence), fence);

    const tilde = '~~~\n\\[x\\]\n~~~';
    assert.equal(normalizeMathDelimiters(tilde), tilde);

    // 行内代码内的 \[x\] 不改写，代码外的改写
    assert.equal(normalizeMathDelimiters('`\\[x\\]` and \\[y\\]'), '`\\[x\\]` and \\(y\\)');

    // 4 空格缩进 => 缩进代码块，不能当公式
    assert.equal(normalizeMathDelimiters('    \\[x\\]'), '    \\[x\\]');
    assert.equal(normalizeMathDelimiters('    $$x$$'), '    $$x$$');
    assert.equal(normalizeMathDelimiters('\t\\[x\\]'), '\t\\[x\\]');
}

/** 无公式文本 / 空串保持原样；混合文档逐行正确处理 */
function testNormalizeMisc(): void {
    assert.equal(normalizeMathDelimiters('plain text'), 'plain text');
    assert.equal(normalizeMathDelimiters(''), '');
    assert.equal(normalizeMathDelimiters('# title\n\n\\[a\\]\n\ntail'), '# title\n\n\\[\na\n\\]\n\ntail');
}

async function main(): Promise<void> {
    testEscapeNonMathDollars();
    testNormalizeSingleLineBracket();
    testNormalizeStandaloneDollar();
    testNormalizeInlineBracket();
    testNormalizeSkipsCode();
    testNormalizeMisc();
    console.log('inline-math-detect.test.ts: all assertions passed ✓');
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});