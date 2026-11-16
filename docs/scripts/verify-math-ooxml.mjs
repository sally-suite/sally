#!/usr/bin/env node
/**
 * 离线验证 Word 公式链路：Markdown → HTML（公式节点）→ OOXML（OMML）
 *
 * 用法：node docs/scripts/verify-math-ooxml.mjs
 * 依赖：仓库 node_modules（esbuild / jsdom / remark-* / temml）+ 系统 xsltproc（libxslt）
 *
 * 原理：
 * - 浏览器的 XSLTProcessor 在 node 不可用，用 xsltproc 等价替代（同为 XSLT 1.0 引擎）；
 * - 依赖浏览器的模块（mark.ts 的 mermaid/echart/canvas、img、i18n）用桩替换，
 *   公式相关代码（rehype-latex-to-mathml / inline-math-detect / mark-to-ooxml）全部走真实实现；
 * - 因此本脚本能真实跑通 markdownToWordOOXML，校验 OMML 结构、代码块免疫、货币判定、
 *   非法 LaTeX 降级、并发缓存去重等。Word/WPS 真机渲染仍需人工确认（见设计文档 §8.2）。
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CL = path.join(ROOT, 'packages/chat-list');
const XSL = path.join(CL, 'utils/mathml2omml/mathml2omml.xsl');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'math-ooxml-'));

function resolveFile(base) {
    for (const p of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}/index.ts`, `${base}/index.js`]) {
        if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    }
    throw new Error(`cannot resolve ${base}`);
}

// ---- 桩：只替换依赖浏览器的模块 ----
const stubMark = `
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkMathSlash from 'remark-math-slash';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { unified } from 'unified';
import { escapeNonMathDollars, normalizeMathDelimiters } from '${CL}/utils/inline-math-detect';
import rehypeLatexToMathml from '${CL}/utils/rehype-latex-to-mathml';

// 与 mark.ts buildHtmlWithMathml 的公式管线一致（去掉 mermaid/echart/svg 等浏览器插件）
export const buildHtmlWithMathml = async (text) => {
    text = normalizeMathDelimiters(text);
    text = escapeNonMathDollars(text);
    const file = await unified()
        .use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkMathSlash)
        .use(remarkRehype, { allowDangerousHtml: true, allowDangerousCharacters: true })
        .use(rehypeLatexToMathml, { carrier: 'attribute' })
        .use(rehypeStringify, { allowDangerousHtml: true, allowDangerousCharacters: true })
        .process(text);
    return String(file);
};
`;
fs.writeFileSync(path.join(tmp, 'stub-mark.js'), stubMark);
fs.writeFileSync(path.join(tmp, 'stub-img.js'), "export const proxyImage = async () => '';\nexport const svgAsPng = async () => '';\nexport const getImgSize = async () => ({ width: 0, height: 0 });\n");
fs.writeFileSync(path.join(tmp, 'stub-common.js'), "export const base64ToBuffer = (b64) => Buffer.from(String(b64).split(',').pop(), 'base64');\nexport const platform = () => 'word';\nexport const blobToBase64Image = async () => '';\n");
fs.writeFileSync(path.join(tmp, 'stub-i18n.js'), "export default { resolvedLanguage: 'zh-CN', language: 'zh-CN', t: (k) => k };\n");
fs.writeFileSync(path.join(tmp, 'entry.ts'), `export { markdownToWordOOXML } from '${CL}/utils/mark-to-ooxml';\n`);

const stubs = {
    './mark': path.join(tmp, 'stub-mark.js'),
    './img': path.join(tmp, 'stub-img.js'),
    './common': path.join(tmp, 'stub-common.js'),
    'chat-list/locales/i18n': path.join(tmp, 'stub-i18n.js'),
};

const { build } = require(path.join(ROOT, 'node_modules/esbuild/lib/main.js'));
await build({
    entryPoints: [path.join(tmp, 'entry.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    outfile: path.join(tmp, 'bundle.cjs'),
    loader: { '.xsl': 'text' },
    nodePaths: [path.join(ROOT, 'node_modules'), path.join(CL, 'node_modules')],
    logLevel: 'warning',
    plugins: [{
        name: 'stub-browser-deps',
        setup(b) {
            b.onResolve({ filter: /.*/ }, (args) => {
                if (stubs[args.path]) return { path: stubs[args.path] };
                if (args.path.startsWith('chat-list/')) {
                    return { path: resolveFile(path.join(CL, args.path.slice('chat-list/'.length))) };
                }
                return undefined;
            });
        },
    }],
});

// ---- DOM / XSLT 运行时 ----
const { JSDOM } = require(path.join(CL, 'node_modules/jsdom'));
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
const w = dom.window;
for (const k of ['window', 'document', 'DOMParser', 'XMLSerializer', 'Node', 'HTMLElement', 'Element', 'Image', 'navigator']) {
    // node 22 的 globalThis.navigator 是只读 getter，统一用 defineProperty 覆盖
    Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true });
}

let xsltCalls = 0;
globalThis.XSLTProcessor = class {
    importStylesheet() { /* 直接用仓库里的 xsl 文件 */ }
    transformToDocument(mmlDoc) {
        xsltCalls++;
        const inFile = path.join(tmp, 'in.xml');
        fs.writeFileSync(inFile, new w.XMLSerializer().serializeToString(mmlDoc));
        const out = execFileSync('xsltproc', [XSL, inFile], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
        return new w.DOMParser().parseFromString(out, 'application/xml');
    }
};

const { markdownToWordOOXML } = require(path.join(tmp, 'bundle.cjs'));

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage"';
const count = (doc, tag) => doc.getElementsByTagName(tag).length;

async function run(md, label) {
    const res = await markdownToWordOOXML(md, {});
    assert.ok(Array.isArray(res) && res.length === 1, `${label}: 返回结构异常`);
    const ooxml = res[0].ooxml;
    assert.ok(!ooxml.includes('EQUATION_'), `${label}: 泄漏占位符`);
    assert.ok(!ooxml.includes('temml-error'), `${label}: 泄漏 temml 错误 span`);
    assert.ok(!ooxml.includes('[Error converting equation'), `${label}: 泄漏错误串`);
    const doc = new w.DOMParser().parseFromString(`<root ${NS}>${ooxml}</root>`, 'application/xml');
    assert.equal(doc.getElementsByTagName('parsererror').length, 0, `${label}: OOXML 不是合法 XML`);
    return { ooxml, doc, html: res[0].html };
}

// ---- 断言矩阵 ----
for (const [md, label] of [
    ['inline $x^2$ here', '段落'],
    ['# heading $x^2$', '标题'],
    ['- item $x^2$', '列表'],
    ['> quote $x^2$', '引用'],
    ['| a | b |\n| --- | --- |\n| $x^2$ | y |', '表格'],
    ['**bold $x^2$**', '加粗'],
    ['inline \\(y+1\\) here', '\\( \\) 行内'],
]) {
    const { ooxml, doc } = await run(md, label);
    assert.ok(count(doc, 'm:oMath') >= 1, `${label}: 缺 m:oMath`);
    assert.equal(count(doc, 'm:oMathPara'), 0, `${label}: 行内不应出现 oMathPara`);
    assert.ok(/<w:r><m:oMath/.test(ooxml), `${label}: 行内公式应包在 w:r 内`);
}
console.log('① 行内公式（段落/标题/列表/引用/表格/加粗/\\(\\)）✓');

for (const [md, label] of [
    ['$$\nE=mc^2\n$$', '$$ 多行'],
    ['$$E=mc^2$$', '$$ 单行'],
    ['\\[E=mc^2\\]', '\\[ \\] 单行'],
    ['\\[\nE=mc^2\n\\]', '\\[ \\] 多行'],
    ['  \\[\n  a+b\n  \\]', '\\[ \\] 缩进'],
    ['- item\n\n  $$\n  y=2x\n  $$', '列表内块级'],
    ['> $$\n> y=2x\n> $$', '引用内块级'],
]) {
    const { ooxml, doc } = await run(md, label);
    assert.ok(count(doc, 'm:oMathPara') >= 1, `${label}: 缺 m:oMathPara`);
    assert.ok(count(doc, 'm:oMath') >= 1, `${label}: 缺 m:oMath`);
    for (const p of Array.from(doc.getElementsByTagName('m:oMathPara'))) {
        assert.equal(p.parentNode.localName, 'p', `${label}: oMathPara 的父节点应是 w:p`);
    }
    assert.ok(!/<w:r><m:oMathPara/.test(ooxml), `${label}: oMathPara 不应包在 w:r 内`);
}
console.log('② 块级公式（$$ 单/多行、\\[\\] 单/多行/缩进、列表内、引用内）✓');

const fence = await run('```tex\n$$x^2$$\n\\[y\\]\n```', '围栏代码块');
assert.equal(count(fence.doc, 'm:oMath'), 0, '代码块不应产生公式');
assert.ok(fence.ooxml.includes('$$x^2$$'), '代码块内容应原样保留');
const code = await run('use `\\(a+b\\)` and `$a$` here', '行内代码');
assert.equal(count(code.doc, 'm:oMath'), 0, '行内代码不应产生公式');
console.log('③ 代码块 / 行内代码免疫 ✓');

for (const md of ['cost $5 and $10 total', '$1.5,$1.5', '价格$100和$200']) {
    const r = await run(md, `货币 ${md}`);
    assert.equal(count(r.doc, 'm:oMath'), 0, `货币被误判为公式: ${md}`);
}
console.log('④ 货币 / 自然语言不误判 ✓');

const bad = await run('bad $\\frac{$ end', '非法 LaTeX');
assert.equal(count(bad.doc, 'm:oMath'), 0, '非法 LaTeX 不应产生公式');
assert.ok(bad.ooxml.includes('\\frac{'), '应降级为 LaTeX 文本');
console.log('⑤ 非法 LaTeX 降级为文本且 XML 合法 ✓');

xsltCalls = 0;
const dup = await run('$z^3$ and $z^3$ and $z^3$', '重复公式');
assert.equal(count(dup.doc, 'm:oMath'), 3, '三个公式都应渲染');
assert.equal(xsltCalls, 1, `并发去重失效：应只转一次 XSLT，实际 ${xsltCalls}`);
xsltCalls = 0;
await run('$z^3$ and $z^3$ and $z^3$', '重复公式（二次导出）');
assert.equal(xsltCalls, 0, `二次导出应全部命中缓存，实际 ${xsltCalls}`);
console.log('⑥ ommlCache 并发去重 + 跨次导出复用 ✓');

const complex = await run([
    '# 标题 $\\alpha$', '',
    '行内 $\\frac{a}{b}$、$\\sqrt{x}$、$\\int_0^1 f(x)dx$、$x_i^2$。', '',
    '$$', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '$$', '',
    '| 名称 | 公式 |', '| --- | --- |', '| 二次 | $x^2+1$ |', '',
    '- 列表 $\\beta$', '',
    '```js', 'const s = "$$100$$$";', '```', '',
    '成本 $5 与 $10。',
].join('\n'), '混排长文档');
assert.ok(count(complex.doc, 'm:oMath') >= 8, `公式数量不足: ${count(complex.doc, 'm:oMath')}`);
assert.ok(count(complex.doc, 'm:oMathPara') >= 1, '缺块级公式');
assert.ok(count(complex.doc, 'm:m') >= 1, '矩阵应产出 m:m');
assert.ok(count(complex.doc, 'w:tbl') >= 1, '表格应保留');
assert.ok(complex.ooxml.includes('$$100$$$'), '代码块内 $ 应原样保留');
assert.ok(!complex.html.includes('data-mathml'), 'html 回退字段不应含 data-mathml');
assert.ok(complex.html.includes('data-latex'), 'html 回退字段应保留 data-latex');
console.log(`⑦ 混排长文档 ✓（oMath=${count(complex.doc, 'm:oMath')}, oMathPara=${count(complex.doc, 'm:oMathPara')}, 矩阵=${count(complex.doc, 'm:m')}, 表格=${count(complex.doc, 'w:tbl')}）`);
console.log('⑧ html 回退字段已剥离 data-mathml、保留 data-latex ✓');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('\n全部端到端断言通过 ✓');