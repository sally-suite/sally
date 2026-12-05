/**
 * Run: npx tsx packages/chat-list/utils/rehype-latex-to-mathml.test.ts
 *
 * 覆盖 Word/OOXML 公式链路的 Markdown → HTML 段：
 * - carrier:'attribute' 的节点契约（<math-inline|math-display data-latex data-mathml>）
 * - carrier:'raw'（默认）行为不变
 * - data-mathml 经 DOM 往返后与 temml 原始输出逐字节相同（零转换回归护栏）
 * - 代码块 / 行内代码 / 货币不被误判为公式
 *
 * 注：MathML → OMML 依赖浏览器 XSLTProcessor，node 侧不覆盖（见设计文档 §8.2）。
 */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkMathSlash from 'remark-math-slash';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import temml from 'temml';
import { unified } from 'unified';
import { escapeNonMathDollars, normalizeMathDelimiters } from './inline-math-detect';
import rehypeLatexToMathml, { type MathmlCarrier } from './rehype-latex-to-mathml';

const domWindow = new JSDOM('').window;

/** 复刻 buildHtmlWithMathml 的公式相关管线（去掉依赖浏览器的富内容插件） */
async function toHtml(markdown: string, carrier?: MathmlCarrier, preprocess = true): Promise<string> {
    const text = preprocess ? escapeNonMathDollars(normalizeMathDelimiters(markdown)) : markdown;
    const file = await unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkMathSlash)
        .use(remarkRehype, { allowDangerousHtml: true, allowDangerousCharacters: true } as any)
        .use(rehypeLatexToMathml, carrier ? { carrier } : {})
        .use(rehypeStringify, { allowDangerousHtml: true, allowDangerousCharacters: true })
        .process(text);
    return String(file);
}

function parseHtml(html: string): Document {
    return new JSDOM(`<body>${html}</body>`).window.document;
}

function expectedMathml(latex: string, displayMode: boolean): string {
    return temml.renderToString(latex, { displayMode, throwOnError: false, xml: true, annotate: false });
}

/** 行内公式 => <math-inline data-latex data-mathml>latex</math-inline> */
async function testInlineContract(): Promise<void> {
    const html = await toHtml('before $x^2$ after', 'attribute');
    const doc = parseHtml(html);
    const el = doc.querySelector('math-inline');
    assert.ok(el, `应产出 math-inline 节点，实际: ${html}`);
    assert.equal(el!.getAttribute('data-latex'), 'x^2');
    assert.equal(el!.textContent, 'x^2');           // 兜底文本
    assert.equal(el!.getAttribute('data-mathml'), expectedMathml('x^2', false));
    assert.equal(doc.querySelectorAll('math-display').length, 0);
    // 仍在段落内，前后文本保留
    assert.equal(el!.parentElement!.tagName, 'P');
    assert.equal(el!.parentElement!.textContent, 'before x^2 after');
}

/** 块级公式 => <p class="math-para"><math-display …></p> */
async function testDisplayContract(): Promise<void> {
    for (const md of ['$$\nE=mc^2\n$$', '$$E=mc^2$$', '\\[E=mc^2\\]', '\\[\nE=mc^2\n\\]']) {
        const html = await toHtml(md, 'attribute');
        const doc = parseHtml(html);
        const el = doc.querySelector('math-display');
        assert.ok(el, `应产出 math-display 节点（输入 ${JSON.stringify(md)}），实际: ${html}`);
        assert.equal(el!.getAttribute('data-latex'), 'E=mc^2');
        assert.equal(el!.parentElement!.tagName, 'P');
        assert.equal(el!.parentElement!.className, 'math-para');
        assert.equal(el!.getAttribute('data-mathml'), expectedMathml('E=mc^2', true));
        assert.match(el!.getAttribute('data-mathml')!, /display="block"/);
        assert.equal(doc.querySelectorAll('math-inline').length, 0);
    }
}

/** data-mathml / data-latex 经 DOM 往返逐字节无损（含特殊字符） */
async function testAttributeRoundTrip(): Promise<void> {
    const latex = 'x < y > z "q" \\frac{1}{2}';
    const html = await toHtml(`$${latex}$`, 'attribute');
    const el = parseHtml(html).querySelector('math-inline');
    assert.ok(el, html);
    assert.equal(el!.getAttribute('data-latex'), latex);
    assert.equal(el!.getAttribute('data-mathml'), expectedMathml(latex, false));

    // MathML 字符串本身可作为 XML 解析（mml2omml 的输入前提）
    const mathml = el!.getAttribute('data-mathml')!;
    const xml = new domWindow.DOMParser().parseFromString(mathml, 'application/xml');
    assert.equal(xml.getElementsByTagName('parsererror').length, 0);
    assert.equal(xml.documentElement.localName, 'math');
}

/** annotate 必须关闭：XSLT 不支持 semantics / annotation */
async function testNoAnnotation(): Promise<void> {
    const html = await toHtml('$x^2$\n\n$$y=2x$$', 'attribute');
    const doc = parseHtml(html);
    const nodes = Array.from(doc.querySelectorAll('[data-mathml]'));
    assert.equal(nodes.length, 2);
    for (const el of nodes) {
        const mathml = el.getAttribute('data-mathml')!;
        assert.ok(!mathml.includes('<semantics'), 'MathML 不应含 semantics');
        assert.ok(!mathml.includes('<annotation'), 'MathML 不应含 annotation');
        assert.match(mathml, /^<math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML"/);
    }
}

/** 默认 carrier:'raw' 行为不变（markToHtml / 既有调用方回归护栏） */
async function testRawCarrierUnchanged(): Promise<void> {
    const md = 'inline $x^2$\n\n$$\nE=mc^2\n$$';
    const html = await toHtml(md);
    assert.match(html, /<math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML"/);
    assert.ok(!html.includes('math-inline'), 'raw 模式不应产出自定义元素');
    assert.ok(!html.includes('math-display'), 'raw 模式不应产出自定义元素');
    assert.ok(!html.includes('data-mathml'));
    assert.ok(!html.includes('math-para'));
    // 与插件改造前的输出一致：直接内嵌 temml 的 MathML
    assert.ok(html.includes(expectedMathml('x^2', false)));
    assert.ok(html.includes(expectedMathml('E=mc^2', true)));
}

/** 代码块 / 行内代码内的定界符不被当成公式 */
async function testCodeImmunity(): Promise<void> {
    const fence = '```tex\n$$x^2$$\n\\[y\\]\n```';
    const html = await toHtml(fence, 'attribute');
    assert.ok(!html.includes('math-inline') && !html.includes('math-display'), html);
    assert.ok(html.includes('$$x^2$$'), html);
    assert.ok(html.includes('\\[y\\]'), html);
    assert.ok(!html.includes('EQUATION_'));

    const inlineCode = await toHtml('use `\\(a+b\\)` and `$a$` here', 'attribute');
    assert.ok(!inlineCode.includes('math-inline'), inlineCode);
    assert.match(inlineCode, /<code>/);
}

/** 货币 / 自然语言中的 "$" 不被当成公式 */
async function testCurrency(): Promise<void> {
    for (const md of ['cost $5 and $10 total', '$1.5,$1.5', '价格$100和$200']) {
        const html = await toHtml(md, 'attribute');
        assert.ok(!html.includes('math-inline'), `不应识别为公式: ${md} => ${html}`);
    }
}

/** 各类上下文都能产出公式节点（下游 processNode 单点处理） */
async function testContexts(): Promise<void> {
    const cases: Array<[string, string]> = [
        ['# heading $x^2$', 'math-inline'],
        ['- item $x^2$', 'math-inline'],
        ['> quote $x^2$', 'math-inline'],
        ['| a | b |\n| --- | --- |\n| $x^2$ | y |', 'math-inline'],
        ['**bold $x^2$**', 'math-inline'],
        ['- item\n\n  $$\n  y=2x\n  $$', 'math-display'],
        ['> $$\n> y=2x\n> $$', 'math-display'],
    ];
    for (const [md, tag] of cases) {
        const html = await toHtml(md, 'attribute');
        assert.ok(parseHtml(html).querySelector(tag), `上下文缺公式节点: ${JSON.stringify(md)} => ${html}`);
    }
}

/**
 * 非法 LaTeX：temml(throwOnError:false) 返回 <span class="temml-error"> 而非 MathML，
 * 此时只保留 data-latex（不带 data-mathml），下游降级为文本且不触发 XSLT。
 */
async function testInvalidLatex(): Promise<void> {
    for (const latex of ['\\frac{', '\\alpha &']) {
        const html = await toHtml(`$${latex}$`, 'attribute');
        const el = parseHtml(html).querySelector('math-inline');
        assert.ok(el, html);
        assert.equal(el!.getAttribute('data-latex'), latex);
        assert.equal(el!.getAttribute('data-mathml'), null, '非 MathML 产物不应写入 data-mathml');
        assert.equal(el!.textContent, latex);
        assert.ok(!html.includes('temml-error'), 'temml 的错误 span 不应泄漏到 HTML');
    }
}

async function main(): Promise<void> {
    await testInlineContract();
    await testDisplayContract();
    await testAttributeRoundTrip();
    await testNoAnnotation();
    await testRawCarrierUnchanged();
    await testCodeImmunity();
    await testCurrency();
    await testContexts();
    await testInvalidLatex();
    console.log('rehype-latex-to-mathml.test.ts: ok');
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});