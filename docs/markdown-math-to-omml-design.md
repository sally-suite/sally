# Markdown → Word 公式链路重构设计方案（LaTeX → MathML → OMML 节点化）

> 状态：**已实现（step 1–5 全部落地；node 单测 + 离线端到端验证通过；Word/WPS 真机渲染待人工确认，2026-11）**
> 范围：`packages/chat-list/utils/mark.ts`（Markdown → HTML）、`packages/chat-list/utils/mark-to-ooxml.ts`（HTML → Word OOXML）
> 关联：`packages/onlyoffice-add-on/src/html-to-plan.ts`（ONLYOFFICE 同款节点契约）、`packages/chat-list/utils/rehype-latex-to-mathml.ts`、`packages/chat-list/utils/mathml2omml/`

---

## 1. 背景与目标

`mark.ts` 里现有 **5 个 Markdown → HTML 的 builder**，各自用不同方式处理 LaTeX 公式；而 Word 导出链路（`mark-to-ooxml.ts`）却**没有走 HTML 节点**，而是在 markdown 原文上用正则「先提取、后替换」，把公式换成 `EQUATION_n` 占位符，再在 HTML → OOXML 阶段按占位符反查回填 OMML。

目标：

1. **让 Word 链路对齐已有的节点化方案**：公式在 Markdown → HTML 阶段就转成 HTML 节点（与 ONLYOFFICE 的 `<math-inline data-latex>` 同一套词汇），HTML → OOXML 阶段只负责「读到节点 → 转 OMML」；
2. **删除正则提取 / 占位符反查**这套脆弱机制（`processEquations` + 4 处 `[math]` 特判）；
3. **分层收敛**：`mark.ts` 只懂 Markdown/HTML（不引入 XSLT），OOXML 知识全部留在 `mark-to-ooxml.ts`；
4. 顺带修掉实测发现的 markdown 公式解析缺陷（单行 `\[…\]` 内容全丢）。

非目标：不改聊天 UI 渲染、不改 ONLYOFFICE 链路、不改预览链路、不重构 Word 侧表格/列表/图片逻辑。

---

## 2. 现状梳理（代码地图）

### 2.1 `mark.ts` 的 5 个 builder

| 函数 | 位置 | 公式处理 | 使用方 |
|---|---|---|---|
| `buildHtml` → `buildHtmlWithKatex` | `mark.ts:625` / `:651` | `rehypeKatex` → KaTeX HTML | 聊天 UI（trans-box / message / bookmarks / code.tsx…）**＋ Word 导出 `mark-to-ooxml.ts:2430`** |
| `buildHtmlWithMathjax` | `mark.ts:830` | `rehypeMathjax` → MathJax SVG | `buildHtml(text, true)`：复制、插入宿主 |
| `buildHtmlForPreview` | `mark.ts:698` | `rehypeKatex` + `proxyImagePlugin` | `file-preview/filumo-markdown-plugin.ts:114` |
| `markToHtml` | `mark.ts:739` | `rehypeLatexToMathml` → **内嵌 raw MathML 节点** | **全仓零调用方**（仅定义 + 注释提及） |
| `markToHtmlWithLatex` | `mark.ts:788` | `rehypeLatexPreserve` → **`<math-inline\|math-display data-latex>`** | ONLYOFFICE：`onlyoffice-add-on/src/ooxml-executor.ts:136`、`plan-insert.ts:32` |

两个公式 rehype 插件（都只有 ~48 行，是本次要对齐的既有范式）：

- `rehype-latex-to-mathml.ts:41-44` — `parent.children.splice(index, 1, { type:'raw', value: mathml })`，temml 参数 `{displayMode, throwOnError:false, xml:true, annotate:false}`；
- `rehype-latex-preserve.ts:32-42` — `splice` 成 `{type:'element', tagName:'math-display'|'math-inline', properties:{dataLatex: latex}, children: []}`。

### 2.2 Word 导出链路（现状）

```
markdownToWordOOXML(markdown, style)                 mark-to-ooxml.ts:2410
 ├─ processEquations(markdown)                       :81-159   ← 正则 4 轮扫 markdown 原文
 │    \[…\] / \(…\) / $$…$$ / $…$
 │      └─ latexToOoxml(latex, isDisplay)             latex-to-ooxml.ts:12
 │           temml → MathML → mml2omml(XSLT 185KB) → OMML
 │      └─ 原文替换为 <p math="true">EQUATION_n</p> / <span math="true">EQUATION_n</span>
 ├─ buildHtml(text)                                  :2430     ← 走 KaTeX 管线（此时已无公式）
 └─ htmlToOOXML(html, equations, ctx)                :205      ← 按 [math] + textContent 反查 index
      ├─ processTableCellWithStyle   :437   span[math] → <w:r>{omml}</w:r>
      ├─ processParagraph            :886   p[math]    → <w:p>{oMathPara}</w:p>
      ├─ processNode case 'span'     :1294  span[math] → <w:r>{omml}</w:r>
      └─ 其余任何未特判路径           → 泄漏字面量 "EQUATION_3"
```

### 2.3 ONLYOFFICE 链路（本次要对齐的范式）

```
markdown ──markToHtmlWithLatex──► <math-inline data-latex> / <math-display data-latex>
        ──htmlToPlan────────────► { type:'math', latex, display }        html-to-plan.ts:236/330/481
        ──callCommand 内─────────► doc.AddMathEquation(latex, 'latex')    plan-insert.ts:327
```

承载方式实测结论：**属性，不是内嵌节点**，且历史上从内嵌 MathML 迁移而来：

| 文件 | 首次提交 | 承载方式 |
|---|---|---|
| `rehype-latex-to-mathml.ts` | `c6c06d18a` 2026-08-11 | 内嵌 raw MathML |
| `rehype-latex-preserve.ts` | `de3ad0fa3` 2026-08-14（3 天后） | **属性 `data-latex`** |

`html-to-plan.ts` 全文 grep `mathml|MathML|case 'math'` **0 命中**——内嵌 MathML 在 ONLYOFFICE 侧无人解析，会落到 `default:` 递归被当文本拆碎；`markToHtml`（内嵌 MathML 的 builder）现已零调用方。原因：宿主 API `AddMathEquation(latex,'latex')` 直接吃 LaTeX，属性是唯一无损通道。

---

## 3. 现状问题（均有实测证据）

### 3.1 正则不识别代码块 / 行内代码，占位符会被原样写进 Word

`processEquations` 在 markdown **原文**上跑正则，早于任何 markdown 解析。实测：

````
原始 markdown                       processEquations 之后（喂给 buildHtml 的文本）
─────────────────────               ──────────────────────────────────────────────
```tex                              ```tex
$$ x^2 $$                           <p math="true">EQUATION_0</p>
```                                 ```
行内代码 `\(a+b\)`                   行内代码 `<span math="true">EQUATION_1</span>`
````

这些占位符随后被 `processCode`（`:1018`）当普通代码文本转义输出，**Word 文档里直接显示 `<p math="true">EQUATION_0</p>`**。
对照：markdown 管线实测天然免疫——` ```js\nconst s = "$$100$$$";\n``` ` → `<pre><code class="language-js">const s = "$$100$$$";</code></pre>`，行内代码 `` `$a$` `` → `<code>$a$</code>`。

### 3.2 公式判定逻辑有两套，且执行顺序颠倒

| 实现 | 位置 | 时机 |
|---|---|---|
| `INLINE_DOLLAR_RE` + `looksLikeInlineMath` | `inline-math-detect.ts:18/27`，被 `mark-to-ooxml.ts:142-157` 使用 | 正则阶段（**先**） |
| `escapeNonMathDollars` | `inline-math-detect.ts:72`，被 `mark.ts:653` 使用 | markdown 阶段（**后**） |

同一套「$ 是公式还是货币」的启发式判两遍，正则跑在前、转义跑在后，改一处另一处不同步。实测该启发式**必须保留**（markdown 侧同样会误判）：

```
输入: cost $5 and $10 total
不加 escapeNonMathDollars → <p>cost <span class="math math-inline">5 and </span>10 total</p>   ❌
```

### 3.3 正则把块公式替换成裸 `<p>`，破坏 markdown 结构

`$$…$$` / `\[…\]` 一律替换为 `<p math="true">…</p>` 原始 HTML，塞回表格单元格、列表项、段落中间时会破坏 GFM 表格行与列表连续性；`\[([\s\S]*?)\]` 跨行非贪婪仍可能把两个不相干公式之间的整段内容吞进公式。

### 3.4 占位符靠 `parseInt(textContent.replace('EQUATION_',''))` 反查，脆弱且会泄漏

- 任何未特判的路径都会漏字面量：footnote/comment 的 `innerHTML`（`:1359/1857/1895`）、`processNode` 的 `default:` 分支、`insertBlockSafe` 的 `insertHtml` 回退（`office-chat/src/_share/add-on/mark-katex.ts:55-64` 剥标签取纯文本）、复制纯文本；
- `mergeAdjacentTextNodes`（`:1545-1596`）会把相邻 `span` 用 `outerHTML` 重新拼进新 `<p>`，`p[math]` 的属性判定链条依赖「占位符恰好是 `<p>`/`<span>` 的唯一内容」这一隐式前提。

### 3.5 转换失败会把错误串当 OMML 写进 `document.xml`

`latexToOoxml:31` 失败返回 `[Error converting equation: …]`；`normalizeOmmlRoot:36-40` 遇到 `parsererror` **原样返回该字符串**；调用方（`:440/891/900/1301`）不校验直接拼进 OOXML → 产出非法 XML。

### 3.6 重复解析

公式先被正则摘走（temml + XSLT 一次），剩余 markdown 再走一遍 remark/rehype；且聊天 UI（remark-math）与 Word（正则）对同一份 markdown 的公式判定可能不一致，导致「UI 里是公式、Word 里是文本」或反之。

### 3.7 markdown 管线自身的缺陷（迁移前必须先修，否则回归）

实测 `packages/micromark-extension-math-slash`：

| 输入 | 输出 | 结论 |
|---|---|---|
| `\[\nE=mc^2\n\]` | `<div class="math math-display">E=mc^2</div>` | ✅ |
| `  \[\n  a+b\n  \]`（缩进多行） | `<div class="math math-display">a+b</div>` | ✅ |
| **`\[E=mc^2\]`（单行）** | **`<div class="math math-display"></div>`** | ❌ **公式内容全丢** |
| `$$E=mc^2$$`（独占一行） | `<span class="math math-inline">E=mc^2</span>` | ⚠️ 变行内（旧正则方案是块级） |
| `\[a\]` / `$$x^2$$` 在代码块内 | 原样保留 | ✅ |
| `> $$\ny=x\n$$` | `<blockquote><div class="math math-display">y=x</div></blockquote>` | ✅ |

根因：`micromark-extension-math-slash/lib/math-flow.js:105-139`——`\[` 之后同一行的内容被当成 **fence meta** 吃掉（`$$` 靠 `meta()` 里的 `code === 36 → nok` 躲过，`\]` 没有对应规则），于是 `mathFlowValue` 为空。改 tokenizer 成本高（token 类型在 consume 时就固定，meta 无法回改成 value），**用 fence 感知的 markdown 预处理绕过**（见 §5.5）。

> 注：3.7 是**现在就存在**的 bug——聊天 UI 里单行 `\[x\]` 同样渲染为空，修好后 UI 与 Word 同时受益。

---

## 4. 方案选型

「公式在 HTML 阶段转成什么、怎么承载」有三种可选：

| | **A. 直转 OMML**<br>`data-omml` 属性 | **B1. 内嵌 MathML 节点**<br>（复用现有 `rehypeLatexToMathml`） | **B2. MathML 装属性**（选定）<br>`<math-inline data-mathml>` |
|---|---|---|---|
| `mark.ts` 新增依赖 | ❌ 拖进 `latex-to-ooxml` → `mathml2omml` → **185KB XSLT chunk** | ✅ 只需 temml（已在包里） | ✅ 只需 temml（已在包里） |
| 新增插件代码 | ~90 行（需 async + 动态 import + 缓存） | **0 行** | ~25 行（给现有插件加一个选项，同步、无动态 import） |
| HTML → OOXML 侧 | 读属性即可，无异步转换 | `XMLSerializer` → `mml2omml` | `getAttribute` → `mml2omml` |
| 承载无损性 | ✅ 实测逐字节无损 | ✅ 实测无损，但注入 `data-latex` 需自行转义，且喂 XSLT 前必须 `removeAttribute`（否则混入 XSLT 输入） | ✅ 实测逐字节无损，MathML 字符串保持 temml 原样、不掺注入属性 |
| LaTeX 兜底 | ✅ | ❌（`annotate:true` 不可用，见 §4.3） | ✅ `data-latex` |
| 块级公式 HTML 结构 | 插件包 `<p>` | 裸 `<math display=block>`，顶层不在 `<p>` 内 | 插件包 `<p class="math-para">` |
| 与 ONLYOFFICE 词汇统一 | ❌ 新造 `omml-math` | ❌ 标准 MathML，ONLYOFFICE 不解析 | ✅ 复用 `<math-inline>`/`<math-display>`，只多一个 `data-mathml` |

**选定 B2**，理由：

1. **分层干净**：`mark.ts` 不碰 XSLT/OOXML，185KB 样式表仍只在 Word 路径按需加载；
2. **对齐既有实践**：ONLYOFFICE 已用「自定义元素 + 属性」，且历史上放弃过内嵌 MathML（§2.3）；
3. **零转换回归**：B2 里喂给 `mml2omml` 的 MathML 与今天 `latexToOoxml` 产出的**逐字节同源**（见 §4.2）；
4. **有兜底**：`data-latex` + 元素文本，转换失败/回退路径都不会漏 `EQUATION_n`。

### 4.1 为什么属性承载是安全的（实测）

`hast-util-to-html@8.0.4` 对属性值转义 `"`/`&`，`<`/`>` 保留在引号内（合法 HTML）；DOM 解析后 `getAttribute` 与原始字符串**逐字节相同**（下面用方案 A 的 `data-omml` 做探针，结论对 `data-mathml` 同样成立）：

```
HTML: <p><omml-math data-display="true" data-latex="a &amp; b < c"
       data-omml="<m:oMath xmlns:m=&#x22;ns&#x22;>…</m:oMath>">a &amp; b < c</omml-math></p>
tag: OMML-MATH   display: true   omml roundtrip ok: true   latex: a & b < c
```

MathML 走内嵌节点（B1）时同样能通过 HTML round-trip（命名空间、`display="block"`、`&lt;` 全部保留）：

```
[math 0] ns=http://www.w3.org/1998/Math/MathML   非 MathML 命名空间的后代: 无 ✅
  XMLSerializer: <math xmlns="http://www.w3.org/1998/Math/MathML"><mrow><msup><mi>x</mi><mn>2</mn></msup><mo>&lt;</mo><mi>c</mi></mrow></math>
  能否作为 XML 重新解析: ✅ 成功 | root=math            ← 正是 mml2omml 需要的输入
[math 1] display=block  style="display:block math;"      ← 行内/块级可从 display 属性还原 ✅
```

但 B1 有一个实测到的副作用：若把 `data-latex` 注入到 `<math>` 标签上，`XMLSerializer` 会把它一起吐进 XSLT 输入：

```
序列化: <math xmlns="…" data-latex="a &amp; b &lt; c " q""="" display="block">…
data-latex 会不会混进给 XSLT 的字符串: true   ⚠️
```
XSLT 对未知属性的容忍度离线无法验证（node/jsdom 无 `XSLTProcessor`），故必须 `removeAttribute` 后再序列化。B2 把两者分装在不同属性里，从根上避免这个问题。

### 4.2 为什么 B2 的 OMML 与今天逐字节同源

| 调用点 | temml 参数 |
|---|---|
| `latex-to-ooxml.ts:14`（今天 Word 路径） | `{ displayMode, xml: true }` |
| `rehype-latex-to-mathml.ts:29`（本次复用） | `{ displayMode, throwOnError: false, xml: true, annotate: false }` |
| temml 默认值 | `annotate` 默认 `false`（`temml.mjs:199`） |

两者输出同形（实测）：

```
inline : <math xmlns="…"><mrow><msup><mi>x</mi><mn class="tml-sml-pad">2</mn></msup><mo>+</mo><mfrac><mi>a</mi><mi>b</mi></mfrac><mo>&lt;</mo><mi>c</mi></mrow></math>
display: <math xmlns="…" display="block" class="tml-display" style="display:block math;">…</math>
```
→ `mml2omml` 收到的输入不变，产出的 OMML 不变。

### 4.3 硬约束：必须 `annotate: false`

`packages/chat-list/utils/mathml2omml/mathml2omml.xsl`（4728 行）中 `grep semantics|annotation` → **0 命中**。开启 annotate 后 MathML 会被 `<semantics>` 包一层、真实内容下沉一级，XSLT 很可能整段不认。因此 LaTeX 原文只能通过 `data-latex` 属性携带，不能指望从 `<annotation encoding="application/x-tex">` 读回。

---

## 5. 详细设计

### 5.1 节点契约（HTML 中间格式）

```html
<!-- 行内公式 -->
<math-inline  data-latex="x^2"    data-mathml="<math xmlns=…><mrow>…</mrow></math>">x^2</math-inline>

<!-- 块级公式：插件层包一层 p，保证 HTML 侧也是段落结构 -->
<p class="math-para">
  <math-display data-latex="E=mc^2" data-mathml="<math xmlns=… display=&#x22;block&#x22; …>…</math>">E=mc^2</math-display>
</p>
```

| 约定 | 是否与 ONLYOFFICE 一致 | 说明 |
|---|---|---|
| 自定义元素承载 | ✅ 一致 | `<math-inline>` / `<math-display>`，两个宿主共用一套词汇 |
| 行内/块级用**标签名**区分 | ✅ 一致 | 对齐 `html-to-plan.ts:238` 的 `getTag(el)==='math-display'`；不引入 `data-display` |
| LaTeX 放 `data-latex` | ✅ 一致 | 转换失败 / 纯文本回退时降级用它 |
| 转换后格式放 `data-mathml` | ➕ Word 专属新增 | 下游 `mml2omml(getAttribute('data-mathml'))` |
| `children` 放 LaTeX 文本 | ⚠️ **有意偏离**（`rehype-latex-preserve.ts:41` 是 `children: []`） | Word 有 `insertHtml` → 剥标签取纯文本的回退路径，空 children 会什么都不剩；且 `html-to-plan.ts:237` 的 `attr(...) \|\| textOf(el)` 兜底顺序天然兼容带文本的写法 |

### 5.2 扩展 `rehype-latex-to-mathml.ts`：新增 `carrier` 选项

默认 `'raw'`（现状），`markToHtml` / ONLYOFFICE **零影响**。插件保持**同步**——temml 是纯字符串渲染，无需 async / 动态 import / 缓存。

```ts
type Options = { carrier?: 'raw' | 'attribute' };

const rehypeLatexToMathml: Plugin<[Options?], any> = function (opts = {}) {
    const asAttribute = opts.carrier === 'attribute';
    return function transformer(tree: any) {
        visit(tree, 'element', (node: any, index: number | null, parent: any) => {
            if (!parent || index === null || index === undefined) return;

            const className = node.properties?.className;
            const classes = Array.isArray(className) ? className : [];
            const isDisplay = classes.includes('math-display');
            const isInline = classes.includes('math-inline');
            if (!isDisplay && !isInline) return;

            const rawLatex = toText(node, { whitespace: 'pre' });
            // attribute 承载去首尾空白（对齐旧 latexToOoxml(latex.trim())）；raw 承载保持原行为
            const latex = asAttribute ? rawLatex.trim() : rawLatex;
            if (asAttribute && !latex) return;

            let mathml = '';
            try {
                mathml = temml.renderToString(latex, {
                    displayMode: isDisplay,
                    throwOnError: false,
                    xml: true,
                    annotate: false,          // 硬约束，见 §4.3
                });
            } catch (error) {
                console.error('[rehype-latex-to-mathml] render error:', error);
                return;                       // 渲染失败：保留原节点（.math-display/.math-inline 文本）
            }

            if (!asAttribute) {
                parent.children.splice(index, 1, { type: 'raw', value: mathml });
                return;
            }

            // ★ 实测：throwOnError:false 时 temml 对非法 LaTeX 返回 <span class="temml-error">，
            //   并非 MathML —— 此时只带 data-latex，下游直接降级为文本，不触发 XSLT
            const isMathml = mathml.startsWith('<math');
            const mathNode = {
                type: 'element',
                tagName: isDisplay ? 'math-display' : 'math-inline',
                properties: isMathml
                    ? { dataLatex: latex, dataMathml: mathml }
                    : { dataLatex: latex },
                children: [{ type: 'text', value: latex }],   // 兜底文本
            };
            parent.children.splice(index, 1, isDisplay
                ? { type: 'element', tagName: 'p', properties: { className: ['math-para'] }, children: [mathNode] }
                : mathNode);
        });
    };
};
```

> **实现补充（实测发现）**：`temml.renderToString(latex, { throwOnError: false })` 对非法 LaTeX（如 `\frac{`、`\alpha &`）**不抛异常**，而是返回 `<span class="temml-error" style="color:#b22222">…ParseError…</span>` —— 这是 HTML 片段而非 MathML。若原样塞进 `data-mathml`，下游会拿它去跑 XSLT。因此插件用 `mathml.startsWith('<math')` 判定，非 MathML 时**只写 `data-latex`**，`buildMathOoxml` 见无 `data-mathml` 即降级为 LaTeX 文本 run，既不浪费 XSLT 也不会把错误 span 泄漏进文档。
>
> **块级公式为什么必须包 `<p>`**：`mdast-util-math-slash` 给 `math`（flow）节点标了 `hName: 'div'`，remark-rehype 后它是**顶层裸块元素、不在 `<p>` 内**（实测输出 `<div class="math math-display">a+b</div>`）。而 `mark-to-ooxml.ts:2370` 只对以 `<w:r>` 开头的结果补 `<w:p>`，裸 `<m:oMathPara>` 会直接落进 `<w:body>` → 非法 OOXML。包 `<p class="math-para">` 后，块级公式在 HTML 与 OOXML 两侧都是段落结构（§5.4 仍保留 `inline===false` 的防御性补包）。
>
> 列表内块公式实测结构为 `<li><p>item</p><div class="math math-display">y=2x</div></li>`，包 `<p>` 后变成 `<li><p>item</p><p class="math-para"><math-display …></p></li>`，正好落到 `processListItem:571-583`「后续 `<p>` 单独成段、缩进对齐」的既有分支。

### 5.3 `mark.ts` 新增 builder：`buildHtmlWithMathml`

与 `buildHtmlWithKatex`（`:651-693`）只差一行（`rehypeKatex` → `rehypeLatexToMathml{carrier:'attribute'}`）+ 前置 `normalizeMathDelimiters`：

```ts
/**
 * Word/OOXML 导出专用：Markdown → HTML。
 * 公式以 <math-inline|math-display data-latex data-mathml> 自定义元素承载，
 * MathML → OMML 的转换留给 mark-to-ooxml（XSLT 不进本模块）。
 * 其余管线与 buildHtmlWithKatex 完全一致。
 */
export const buildHtmlWithMathml = async (text: string): Promise<string> => {
    text = normalizeMathDelimiters(text);   // §5.5
    text = escapeNonMathDollars(text);      // 必须保留，见 §3.2
    const file = await unified()
        /* …与 buildHtmlWithKatex:655-673 完全相同的 remark 段… */
        .use(rehypeLatexToMathml, { carrier: 'attribute' })   // ★ 替换 rehypeKatex
        .use(svgToImagePlugin)
        .use(rehypeStringify, { allowDangerousHtml: true, allowDangerousCharacters: true })
        .process(text);
    return String(file);
};
```

**不要直接复用 `markToHtml`**：它比 Word 路径多了 `tableStylePlugin` + `wrapCodeBlockInTable`（`:769-770`），会改变表格样式来源，并让代码块被「HTML 侧包一次表格 + `processCode`（`:1018`）再包一次表格」双重包裹。

### 5.4 `mark-to-ooxml.ts`：一个 case 取代 4 处特判

```ts
import { mml2omml } from './mathml2omml';

// ★ 缓存 Promise 而非字符串：节点是并发处理的（mapJoinAsync -> Promise.all），
//   缓存字符串会被并发击穿（实测 3 个相同公式仍转了 3 次 XSLT）
const ommlCache = new Map<string, Promise<string>>();
const OMML_CACHE_LIMIT = 500;

/** MathML → OMML（并发去重 + 产物校验，失败不留缓存） */
function convertMathmlToOmml(mathml: string): Promise<string> {
    const cached = ommlCache.get(mathml);
    if (cached) return cached;

    const task = mml2omml(mathml).then((omml) => {
        // XSLT 失败时可能返回 parsererror 文档，绝不能把它当 OMML 写进 XML
        if (!omml || !omml.includes('<m:oMath')) throw new Error('mml2omml produced no <m:oMath>');
        return omml;
    }).catch((error) => {
        ommlCache.delete(mathml);       // 失败可重试
        throw error;
    });

    if (ommlCache.size >= OMML_CACHE_LIMIT) ommlCache.clear();
    ommlCache.set(mathml, task);
    return task;
}

/** 把 <math-inline|math-display> 转成 OOXML 片段；inline=false 时自带 <w:p> 包裹 */
async function buildMathOoxml(node: HTMLElement, inline: boolean): Promise<string> {
    const mathml = node.getAttribute('data-mathml');
    const latex = node.getAttribute('data-latex') || node.textContent || '';
    const isDisplay = node.tagName.toLowerCase() === 'math-display';
    node.removeAttribute('data-mathml');              // 回退 html 不需要它，避免 outerHTML 膨胀

    const fallback = `<w:r><w:t xml:space="preserve">${escapeXmlSpecialChars(latex)}</w:t></w:r>`;
    if (!mathml) return fallback;                     // 含 temml 渲染失败（只带 data-latex）的情况

    try {
        const omml = await convertMathmlToOmml(mathml);
        if (isDisplay) {
            const o = normalizeOmmlRoot(omml, 'display');
            const paragraphProps = buildParagraphProperties(ctx.getStyle().paragraph);
            return inline ? o : `<w:p>${paragraphProps}${o}</w:p>`;      // 顶层裸节点时补 <w:p>
        }
        return `<w:r>${normalizeOmmlRoot(omml, 'inline')}</w:r>`;         // 与现状一致（w:r > m:oMath）
    } catch (error) {
        console.error('[mark-to-ooxml] mml2omml error:', error);
        return fallback;
    }
}

// processNode 的 element switch 里新增（放在 case 'span' 之前）：
case 'math-inline':
case 'math-display':
    return await buildMathOoxml(node, inline);
```

> `buildMathOoxml` 定义在 `htmlToOOXML` 闭包内（与其余 `process*` 函数一致），因此可直接用闭包里的 `ctx` / `buildParagraphProperties`，无需额外传参。

一个 case 即覆盖段落 / 标题 / 列表项 / 表格单元格 / 引用全部上下文——它们最终都汇聚到 `processNode`（`processParagraph:893`、`processHeading:1115`、`processListItem:543/573`、`processTableCellWithStyle:444` 都调用它），这正是节点化方案的红利。块级公式落在 `<w:p>` 内的 `<m:oMathPara>` 是合法 OOXML（`w:p` 的 `EG_PContent` 同时允许 `m:oMath` 与 `m:oMathPara`）。

**删除清单**（净删 ~110 行）：

| 位置 | 内容 |
|---|---|
| `:81-159` | `processEquations` 整个函数 |
| `:886-906` | `processParagraph` 的 `isMath` / `<p math>` 分支 |
| `:1294-1304` | `processNode` `case 'span'` 的 `[math]` 分支 |
| `:437-443` | `processTableCellWithStyle` 的 `span[math]` 分支 |
| `:881 / :1072 / :1149` | `processParagraph` / `processHeading` / `processNode` 的 `equations` 形参及全部传参 |
| `:205` | `htmlToOOXML(html, equations, ctx)` → `htmlToOOXML(html, ctx)` |
| `:11-12` | `latexToOoxml`、`INLINE_DOLLAR_RE` / `looksLikeInlineMath` import |
| `:2427-2433` | `markdownToWordOOXML`：`buildHtml(text)` → `buildHtmlWithMathml(markdown)`，`htmlToOOXML(html, ctx)` |

`latex-to-ooxml.ts` 改完后全仓无引用（现状仅被 `processEquations` 4 处调用）。建议**保留**并在文件头注明「Word 导出链路已改为 MathML 节点方案，本函数仅供单点 LaTeX→OMML 场景使用」。

**保持不变**：行内公式仍输出 `<w:r><m:oMath…></w:r>`。严格 schema 应是 `<w:p>` 下直接放 `<m:oMath>`（仓库 `skills/doc/academic-writing.md:291` 即此写法），但现网可用，本次不动；若要「正确性收尾」，需单独验证 Word / WPS 两侧 `insertOoxml` 的容忍度。

### 5.5 新增 `normalizeMathDelimiters`（修 §3.7 的解析缺陷）

放在 `inline-math-detect.ts`：把 `escapeNonMathDollars`（`:72-107`）里那套「跳过围栏代码块 + 按行内代码分段」的行走器抽成 `mapMathAwareLines(md, fn)`，两个函数共用，避免第三份 fence 扫描逻辑。

```ts
/** 围栏代码块感知的逐行改写器（escapeNonMathDollars 复用同一实现） */
function mapMathAwareLines(markdown: string, fn: (line: string) => string): string;
/** 按行内代码切段，只对代码片段之外的部分应用 fn */
function mapNonCodeSegments(line: string, fn: (segment: string) => string): string;
/** 缩进 >= 4 空格或含 tab => 缩进代码块 */
function isIndentedCode(indent: string): boolean;

export function normalizeMathDelimiters(markdown: string): string {
    if (!markdown || (!markdown.includes('$$') && !markdown.includes('\\['))) return markdown;

    return mapMathAwareLines(markdown, (line) => {
        // ★ 缩进代码块整行跳过（实测：只跳 ①② 会让 ③ 把 "    \[x\]" 改成 "    \(x\)"）
        const indent = line.match(/^[ \t]*/)?.[0] || '';
        if (isIndentedCode(indent)) return line;

        // ① 单行块公式：  \[E=mc^2\]      → \[\nE=mc^2\n\]
        const bracket = line.match(/^(\s*)\\\[(.+?)\\\]\s*$/);
        if (bracket) return `${bracket[1]}\\[\n${bracket[2]}\n${bracket[1]}\\]`;
        // ② 独占一行的 $$…$$：→ 三行形式，保住旧 Word 路径的「块级」语义
        const dollar = line.match(/^(\s*)\$\$(.+?)\$\$\s*$/);
        if (dollar) return `${dollar[1]}$$\n${dollar[2]}\n${dollar[1]}$$`;
        // ③ 行中 \[x\]：mathFlow 不触发会退化成 "[x]"，降级为行内 \(x\)（跳过行内代码）
        return mapNonCodeSegments(line, (segment) => segment.replace(/\\\[(.+?)\\\]/g, '\\($1\\)'));
    });
}
```

> 实现说明：fence 行走器（`mapMathAwareLines`）与行内代码切段（`mapNonCodeSegments`）拆成两个可组合的小函数，`escapeNonMathDollars` = `mapMathAwareLines(md, line => mapNonCodeSegments(line, escapeDollarsInSegment))`，行为与改造前逐字节一致（单测覆盖）。

调用点：`buildHtmlWithMathml`（Word 路径，必须）。是否同时加到 `buildHtmlWithKatex` / `buildHtmlForPreview`（聊天 UI / 预览）由实施时决定——加了可以顺带修好 UI 里单行 `\[x\]` 渲染为空的问题，但会扩大回归面，建议**先在 Word 路径生效，UI 路径作为独立提交**。

### 5.6 迁移前后的行为差异

| 场景 | 现状（正则） | 迁移后（节点） | 评价 |
|---|---|---|---|
| 代码块内 `$$x^2$$` | Word 里出现 `<p math="true">EQUATION_0</p>` | 原样保留为代码 | 🟢 修 bug |
| 行内代码 `` `\(a+b\)` `` | Word 里出现 `<span math="true">EQUATION_1</span>` | 原样保留为代码 | 🟢 修 bug |
| 表格单元格 / 列表项内块公式 | 塞裸 `<p>` 破坏结构 | 标准 mdast 结构 | 🟢 修 bug |
| `cost $5 and $10` | `looksLikeInlineMath` 判否 | `escapeNonMathDollars` 判否（同一份启发式） | 🟢 判定收敛为一处 |
| 句中 `$$x$$` | 块级公式（独占 `<w:p>`） | 行内公式 | 🟡 与聊天 UI 一致，更合理 |
| 独占一行 `$$…$$` | 块级 | 块级（§5.5 ② 保证） | ⚪ 不变 |
| 单行 `\[E=mc^2\]` | 块级公式（正则可处理） | 块级公式（§5.5 ① 保证） | ⚪ 不变（但 UI 侧从「空」变正确） |
| 非法 LaTeX | `[Error converting equation: …]` 写进 XML | 降级为 LaTeX 文本 run | 🟢 修 bug |
| 转换失败 / html 回退 | 显示 `EQUATION_3` | 显示 LaTeX 原文 | 🟢 改善 |
| 表格单元格内公式的字体色/加粗 | 旧特判把单元格 `rPr` 塞进 `<w:r>` | 走通用路径，不带单元格 `rPr`（与单元格内 `span`/文本的现有处理一致） | 🟡 极轻微样式差异 |

---

## 6. 影响面与兼容性

### 6.1 零影响（一行不改）

`buildHtml` / `buildHtmlWithKatex` / `buildHtmlWithMathjax` / `buildHtmlForPreview` / `markToHtml` / `markToHtmlWithLatex`；`rehypeLatexToMathml` 默认 `carrier:'raw'`，故 ONLYOFFICE（`plan-insert.ts:32`、`ooxml-executor.ts:136`）、聊天 UI、复制、预览、`rehype-latex-preserve.ts` 全部不变。

### 6.2 Word 导出调用方（签名不变，无需改动）

| 调用方 | 用法 |
|---|---|
| `office-chat/src/_share/add-on/ooxml-executor.ts:742/896/1030/1376` | `ooxmls[i].ooxml` → `insertOoxml` |
| `office-chat/src/_share/add-on/mark-katex.ts:77` | `insertBlockSafe(ooxml, html, …)`，html 仅失败时剥标签取纯文本 |
| `office-chat/src/_share/add-on/doc.vsto.ts:55` | `item.ooxml` → `word.insertOoxml` |

返回结构仍是 `{ html: div.outerHTML, ooxml: … }`（`:2384-2385`）。

### 6.3 包体积 / 性能

- `mark.ts` **不新增依赖**：`rehype-latex-to-mathml.ts` 已被 `markToHtml` 引用，temml 已在依赖树；
- 185KB `mathml2omml.xsl` 仍走 `mathml2omml/index.ts` 的动态 import，只在真正需要转 OMML 时拉取（Word 路径），聊天 UI 不受影响；
- 每公式一次 XSLT，与现状相同；新增 `ommlCache` 让同一公式重复出现时只转一次（流式重渲染 / 多次导出场景收益明显）；
- `node.removeAttribute('data-mathml')` 保证返回的 `html` 字段不因 MathML 而膨胀。

### 6.4 死代码（本次不动，建议后续单独清理）

| 文件 | 状态 |
|---|---|
| `packages/chat-list/utils/mark-to-katex.ts` | 全仓无引用；内含另一份 `processEquations`（katex → MathML → mml2omml） |
| `office-chat/src/_share/add-on/mark-html.ts` | 全仓无引用；同款正则方案 |
| `excel-formula/src/_share/add-on/mark-html.ts`、`mark-katex.ts` | 全仓无引用；同款正则方案 |
| `packages/chat-list/utils/mark.ts:739 markToHtml` | 全仓无引用（内嵌 MathML builder） |
| `office-chat/src/_share/add-on/ooxml-executor.bak.ts` / `.bak2.ts` | 备份文件 |

> 顺带发现（不在本次范围）：`packages/onlyoffice-add-on/src/html-to-plan.ts:474` `display: runs[0].math.display || true` —— `|| true` 恒为 true，导致「`<p>` 内只有一个行内公式」被误判为块级。应为 `?? true` 或直接取 `runs[0].math.display`。

---

## 7. 实施步骤

| # | 步骤 | 文件 | 规模 | 可独立验证 |
|---|---|---|---|---|
| 1 | `rehype-latex-to-mathml.ts` 加 `carrier: 'raw' \| 'attribute'` 选项（默认 raw） | `utils/rehype-latex-to-mathml.ts` | +25 行 | ✅ node（桩 temml 亦可） |
| 2 | `inline-math-detect.ts` 抽出 `mapMathAwareLines` + 新增 `normalizeMathDelimiters` | `utils/inline-math-detect.ts` | +40 行 | ✅ node 纯函数单测 |
| 3 | `mark.ts` 新增 `buildHtmlWithMathml` | `utils/mark.ts` | +30 行 | ✅ node（不含 XSLT） |
| 4 | `mark-to-ooxml.ts` 新增 `buildMathOoxml` + `case 'math-inline'/'math-display'` | `utils/mark-to-ooxml.ts` | +30 行 | ⚠️ 需浏览器（XSLTProcessor） |
| 5 | `mark-to-ooxml.ts` 切换 builder、删除 `processEquations` 与 4 处 `[math]` 特判及 `equations` 形参 | `utils/mark-to-ooxml.ts` | −110 行 | ⚠️ 需 Word 真机 |
| 6 | （可选，独立提交）把 `normalizeMathDelimiters` 也接到 `buildHtmlWithKatex` / `buildHtmlForPreview` | `utils/mark.ts` | +2 行 | ✅ UI 目测 |

建议提交切分：`step 1+2+3` 一次提交（纯新增，零行为变化，可先合入）；`step 4+5` 一次提交（切换 Word 链路）；`step 6` 单独提交。

**实施结果**：step 1–5 已全部落地（step 6 未做，UI 路径保持原样）。改动统计：

```
packages/chat-list/utils/inline-math-detect.ts     |  +67 −11   （mapMathAwareLines / mapNonCodeSegments / normalizeMathDelimiters）
packages/chat-list/utils/rehype-latex-to-mathml.ts |  +57 −9    （carrier 选项 + 非 MathML 产物判定）
packages/chat-list/utils/mark.ts                   |  +50 −1    （buildHtmlWithMathml）
packages/chat-list/utils/mark-to-ooxml.ts          |  +79 −139  （节点化处理，删正则与占位符，净删 60 行）
packages/chat-list/utils/latex-to-ooxml.ts         |   +6 −0    （仅补文件头说明，保留函数）
合计 +259 −160
新增：inline-math-detect.test.ts / rehype-latex-to-mathml.test.ts / docs/scripts/verify-math-ooxml.mjs
```

---

## 8. 验证计划

### 8.1 自动化验证（已实现并通过）

**a) node 单测**（沿用仓库既有约定：`utils/*.test.ts` + `npx tsx`）

```bash
npx tsx packages/chat-list/utils/inline-math-detect.test.ts      # → all assertions passed ✓
npx tsx packages/chat-list/utils/rehype-latex-to-mathml.test.ts  # → ok
```

| 测试文件 | 覆盖 |
|---|---|
| `inline-math-detect.test.ts` | `escapeNonMathDollars` 回归（货币/CJK/围栏/行内代码/真公式/空串）；`normalizeMathDelimiters` 三条规则 + 多行不改写 + 围栏/行内代码/缩进代码块跳过 |
| `rehype-latex-to-mathml.test.ts` | 行内/块级节点契约（含 4 种块级写法）；`data-latex`/`data-mathml` 经 DOM 往返与 temml 原始输出**全等**；MathML 可作为 XML 解析；无 `semantics`/`annotation`；**`carrier:'raw'` 输出与改造前一致**；代码块/行内代码免疫；货币不误判；标题/列表/引用/表格/加粗/列表内块级/引用内块级 7 类上下文；非法 LaTeX 只带 `data-latex` 且错误 span 不泄漏 |

**b) 离线端到端**（真实 `markdownToWordOOXML`，非桩逻辑）

```bash
node docs/scripts/verify-math-ooxml.mjs
```

浏览器 `XSLTProcessor` 在 node 不可用，脚本用系统 **`xsltproc`（libxslt，同为 XSLT 1.0）** 等价替代，DOM 用 jsdom；只把依赖浏览器的模块（`mark.ts` 的 mermaid/echart/canvas、`img`、`i18n`）换成桩，**公式相关代码全部走真实实现**。实测输出：

```
① 行内公式（段落/标题/列表/引用/表格/加粗/\(\)）✓
② 块级公式（$$ 单/多行、\[\] 单/多行/缩进、列表内、引用内）✓
③ 代码块 / 行内代码免疫 ✓
④ 货币 / 自然语言不误判 ✓
⑤ 非法 LaTeX 降级为文本且 XML 合法 ✓
⑥ ommlCache 并发去重 + 跨次导出复用 ✓
⑦ 混排长文档 ✓（oMath=8, oMathPara=1, 矩阵=1, 表格=2）
⑧ html 回退字段已剥离 data-mathml、保留 data-latex ✓
全部端到端断言通过 ✓
```

关键结构核验（真实产物）：

```xml
<!-- 行内：w:r > m:oMath -->
<w:r><m:oMath xmlns:m="…/math"><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup>…</m:sup></m:sSup></m:oMath></w:r>
<!-- 块级：w:p > w:pPr + m:oMathPara > m:oMath（矩阵 m:m/m:mr 正常） -->
<w:p><w:pPr>…</w:pPr><m:oMathPara xmlns:m="…/math"><m:oMath><m:d>…<m:m>…</m:m>…</m:d></m:oMath></m:oMathPara></w:p>
<!-- 代码块内 $ 原样保留 -->
<w:t xml:space="preserve">const s = &quot;$$100$$$&quot;;</w:t>
```

**c) 类型检查**：`npx tsc --noEmit --skipLibCheck -p packages/chat-list/tsconfig.json` → 本次改动的 5 个文件 **0 错误**（仓库仅存量 9 个 `node_modules/@types/d3-dispatch` 报错，与本次无关）。

**d) 既有测试无回归**：`paragraph-anchor-id.test.ts`、`document-tool-lease.test.ts` 均通过。

> 端到端脚本额外抓到两个真实缺陷（已修，见 §5.2 / §5.4）：temml 非法 LaTeX 返回 `<span class="temml-error">`；字符串缓存被 `Promise.all` 并发击穿。

### 8.2 浏览器 + Word 真机（人工清单）

office-chat dev → Word 里插入以下内容，逐条核对公式是否为**可编辑的 Word 公式**（双击能进公式编辑器）而非文本/图片：

- [ ] 行内：`$x^2$`、`\(y+1\)`、句中 `$$z$$`
- [ ] 块级：`$$…$$`（独占行 / 多行）、`\[…\]`（单行 / 多行 / 缩进）
- [ ] 列表项内的块级公式、嵌套列表
- [ ] 表格单元格内的行内公式
- [ ] 标题内的行内公式
- [ ] blockquote 内的块级公式
- [ ] 代码块内 `$$x^2$$` → 必须是**字面量代码**，不能变公式、不能出现 `EQUATION_n`
- [ ] 行内代码 `` `\(a+b\)` `` → 同上
- [ ] 货币 `$1.5,$1.5`、`cost $5 and $10` → 必须是普通文本
- [ ] 非法 LaTeX（如 `$$\frac{$$`）→ 降级为文本，且 `document.xml` 不损坏（Word 能正常打开）
- [ ] 同一公式出现多次 → 只转一次（`ommlCache`），显示一致
- [ ] 中英混排 + 上下标 + 分式 + 根号 + 积分 + 矩阵（`pmatrix`）→ 与迁移前视觉一致
- [ ] WPS（`wps-doc`）侧同样跑一遍块级 / 行内两类

---

## 9. 风险与回滚

| 风险 | 概率 | 缓解 |
|---|---|---|
| XSLT 对某些 MathML 结构产出异常（与今天同源，理论无变化） | 低 | `omml.includes('<m:oMath')` 校验 + `try/catch` → 降级 LaTeX 文本，绝不写坏 XML |
| 句中 `$$x$$` 由块级变行内，用户感知差异 | 中 | §5.6 已记录；如需保持旧行为，可在 `normalizeMathDelimiters` 里把句中 `$$…$$` 也拆成三行（不建议） |
| 块级公式包 `<p class="math-para">` 影响段落样式（缩进 / 行距） | 低 | 走 `processParagraph` 既有段落样式；真机清单含「列表内块公式」「blockquote 内块公式」 |
| 自定义元素被某个 sanitizer 清掉 | 低 | Word 路径不经 sanitize；ONLYOFFICE 已用同款自定义元素（`math-inline/math-display`）在生产运行 |
| `normalizeMathDelimiters` 误改非公式文本 | 低 | fence/行内代码感知 + 三条规则都是**整行锚定**；单测覆盖 |
| temml 对非法 LaTeX 返回 `<span class="temml-error">` 而非 MathML | **已实测命中** | 插件 `mathml.startsWith('<math')` 判定，非 MathML 只写 `data-latex` → 下游降级文本（§5.2） |
| 字符串缓存被 `Promise.all` 并发击穿，同一公式重复转换 | **已实测命中** | 改缓存 in-flight Promise（`convertMathmlToOmml`），失败删缓存可重试（§5.4） |
| 回滚 | — | step 4+5 是独立提交，`git revert` 即恢复正则路径；step 1-3 纯新增无需回滚 |

---

## 10. 附录：相关文件索引

| 文件 | 作用 | 本次改动 |
|---|---|---|
| `packages/chat-list/utils/mark.ts` | 5 个 Markdown→HTML builder | ➕ `buildHtmlWithMathml` |
| `packages/chat-list/utils/rehype-latex-to-mathml.ts` | LaTeX→MathML（raw 节点） | ✏️ 加 `carrier` 选项 |
| `packages/chat-list/utils/rehype-latex-preserve.ts` | LaTeX→`<math-* data-latex>`（ONLYOFFICE） | ⚪ 不改（作为节点契约参照） |
| `packages/chat-list/utils/inline-math-detect.ts` | `$` 公式/货币启发式 | ➕ `mapMathAwareLines` / `normalizeMathDelimiters` |
| `packages/chat-list/utils/mark-to-ooxml.ts` | HTML→Word OOXML | ✏️ 节点化处理，➖ 正则与占位符 |
| `packages/chat-list/utils/latex-to-ooxml.ts` | LaTeX→OMML 一把梭 | ⚪ 保留（改后无引用） |
| `packages/chat-list/utils/mathml2omml/` | MathML→OMML（XSLT 185KB，动态 import） | ⚪ 不改，直接被 `mark-to-ooxml` 调用 |
| `packages/micromark-extension-math-slash/` | `\(…\)` / `\[…\]` 语法扩展 | ⚪ 不改（用预处理绕过，见 §5.5） |
| `packages/onlyoffice-add-on/src/html-to-plan.ts` | HTML→ONLYOFFICE plan | ⚪ 不改（节点契约对齐对象） |
| `packages/chat-list/utils/inline-math-detect.test.ts` | 预处理函数单测 | ➕ 新增 |
| `packages/chat-list/utils/rehype-latex-to-mathml.test.ts` | 插件节点契约 / 往返 / 免疫单测 | ➕ 新增 |
| `docs/scripts/verify-math-ooxml.mjs` | 离线端到端验证（jsdom + xsltproc） | ➕ 新增 |






