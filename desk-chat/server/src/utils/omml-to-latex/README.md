# omml-to-latex

把 OOXML 公式(OMML,即 `<m:oMath>...</m:oMath>`)转换为 LaTeX 字符串的通用库。

**不含任何宿主环境相关代码**(没有 Office.js / Office JavaScript API 依赖),
只负责"给一段 OMML XML 字符串,还你一段 LaTeX 字符串"这一件事。从 Word 文档、
docx 文件、剪贴板还是别的什么地方拿到这段 XML,是调用方自己的事。

本包是纯 **ES Module**(`package.json` 里 `"type": "module"`),不提供 CommonJS 版本。
如果你的项目是 CommonJS(`require(...)`),需要用动态 `import()`,或者自己配置好
打包工具的 ESM 互操作。

## 安装

直接拷贝 `src/` 目录到你的项目里,或作为本地包引用即可(未发布到 npm)。

## 用法

### 浏览器 / Office 加载项等有全局 `DOMParser` 的环境

```js
import { parse } from 'omml-to-latex';

const latex = parse('<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">...</m:oMath>');
console.log(latex); // => "\\frac{a}{b}" 之类
```

浏览器环境全局有 `DOMParser`,不用额外传参。

### Node.js(没有全局 DOMParser)

需要自己传入一个 DOM Level 2 兼容的解析器,例如 `@xmldom/xmldom`:

```js
import { DOMParser } from '@xmldom/xmldom';
import { parse } from 'omml-to-latex';

const latex = parse(ommlXmlString, { DOMParser });
```

### 自定义/扩展符号映射表

```js
const latex = parse(ommlXmlString, {
  DOMParser, // Node 环境需要
  mathSymbols: {
    '\u2295': '\\myOplus', // 覆盖内置映射
  },
});
```

## 支持的 OMML 结构

`m:r`(文本/符号)、`m:f`(分数,含 `noBar` 二项式系数 -> `\binom`)、
`m:sSup`/`m:sSub`/`m:sSubSup`(上下标)、`m:rad`(根号)、`m:nary`(求和/积分等大算符)、
`m:d`(定界符/括号,支持多项 + 分隔符)、`m:func`(函数,内置常见函数名识别)、
`m:limLow`/`m:limUpp`(极限/上下限)、`m:bar`(上下划线)、`m:groupChr`(花括号等分组符号)、
`m:m`(矩阵)。

未识别的标签会递归处理其子节点,尽量不丢内容,而不是报错中断。

## 设计说明

- 核心转换器(`src/converter.js`)是纯递归下降实现,每一层调用独立返回自己的
  LaTeX 片段字符串,不依赖任何跨层级共享的可变状态,因此嵌套结构(括号套括号、
  分数套分数等)天然正确,不存在"内层状态覆盖外层"的问题。
- 拼接片段时会做"控制字边界检测"(`smartAppend`/`smartJoin`):如果前一段以
  尚未终止的控制字结尾(如 `\cdot`)、后一段又以字母开头,会自动插入一个空格,
  避免被 LaTeX 误解析成一个新命令(比如 `\cdotb`)。