/**
 * OMML(OOXML OMath) DOM 树 -> LaTeX 字符串 的核心转换逻辑
 *
 * 本模块只做一件事:接收一个已经解析好的 <m:oMath> DOM 元素节点,
 * 递归转换为 LaTeX 字符串。不关心这个 DOM 节点是用什么解析器产生的
 * (浏览器原生 DOMParser、xmldom、jsdom 等,只要实现了基本的
 * DOM Level 2 接口 nodeType/namespaceURI/localName/childNodes/textContent
 * /getAttribute 即可),因此可以在浏览器、Node、任意 Office/WPS/
 * 富文本编辑器插件环境中复用。
 */

import { symbolToLatex, funcNameToLatex, accentToLatex, KNOWN_FUNCS } from './symbols.js';

export const OMML_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

function isOmmlEl(node, localName) {
  return node.nodeType === 1 && node.namespaceURI === OMML_NS && node.localName === localName;
}
function findChild(node, localName) {
  return Array.from(node.childNodes).find((c) => isOmmlEl(c, localName));
}
function findChildren(node, localName) {
  return Array.from(node.childNodes).filter((c) => isOmmlEl(c, localName));
}
function getPropVal(propNode, childName, fallback) {
  if (!propNode) return fallback;
  const child = findChild(propNode, childName);
  if (!child) return fallback;
  const val = child.getAttribute('m:val');
  return val === null || val === undefined ? fallback : val;
}

/**
 * 判断字符串结尾是否是一个"尚未终止"的 LaTeX 控制字(反斜杠 + 连续字母结尾,
 * 比如 "...\cdot")。控制字的名字会贪婪吞掉后面所有连续字母,所以如果紧接着
 * 拼上一个以字母开头的片段,会被 LaTeX 误解析成另一个命令(如 \cdotb)。
 */
function endsWithUnterminatedControlWord(str) {
  return /\\[a-zA-Z]+$/.test(str);
}

/**
 * 把 piece 拼接到 current 后面;如果 current 结尾是尚未终止的控制字、
 * piece 又以字母开头,就先插入一个空格把控制字截断,避免被吞并成一个词。
 * (LaTeX 数学模式里控制字后的空格本身不产生可见间距,只起截断作用,
 * 不会改变渲染效果)
 */
function smartAppend(current, piece) {
  if (current && piece && endsWithUnterminatedControlWord(current) && /^[a-zA-Z]/.test(piece)) {
    return current + ' ' + piece;
  }
  return current + piece;
}

function smartJoin(pieces) {
  return pieces.reduce((acc, piece) => smartAppend(acc, piece), '');
}

/**
 * 转换的执行上下文,携带符号映射表,避免每层递归都重新传参
 */
class ConvertContext {
  constructor(mathSymbols) {
    this.mathSymbols = mathSymbols;
  }

  /** 转换某容器节点(oMath/e/num/den/sub/sup/deg 等)下所有子节点并拼接 */
  convertChildren(node) {
    const pieces = Array.from(node.childNodes)
      .map((c) => this.convertNode(c))
      .filter((s) => s !== null && s !== '');
    return smartJoin(pieces);
  }

  /** 转换某容器节点为 LaTeX,并在需要分组时加 {} */
  convertGroup(node) {
    if (!node) return '{}';
    return '{' + this.convertChildren(node) + '}';
  }

  /**
   * 智能分组:仅当内容不是"单一原子"(单个字母/数字/LaTeX 命令)时才包裹 {}。
   * 用于上标/下标等场景,避免产生不必要的 {a}^{2} 这种冗余括号。
   * 判断依据:转换后的字符串若为 ①单个字母或数字 ②单个 LaTeX 控制序列(如 \alpha),
   * 则不加 {};其他情况(空、多 token、含运算符等)正常加 {}。
   */
  smartGroup(node) {
    if (!node) return '{}';
    const content = this.convertChildren(node);
    if (content === '') return '{}';
    // 单一原子:单个字母/数字,或单个 LaTeX 控制序列(如 \alpha,\sum)
    if (/^[a-zA-Z0-9]$/.test(content) || /^\\[a-zA-Z]+$/.test(content)) {
      return content;
    }
    return '{' + content + '}';
  }

  convertNode(node) {
    if (node.nodeType === 3) return null; // 一般不会有裸文本
    if (node.nodeType !== 1) return null;

    switch (node.localName) {
      case 'r':
        return this.convertRun(node);
      case 'f':
        return this.convertFraction(node);
      case 'sSup':
        return this.convertSup(node);
      case 'sSub':
        return this.convertSub(node);
      case 'sSubSup':
        return this.convertSubSup(node);
      case 'rad':
        return this.convertRadical(node);
      case 'nary':
        return this.convertNary(node);
      case 'd':
        return this.convertDelimiter(node);
      case 'func':
        return this.convertFunc(node);
      case 'limLow':
        return this.convertLim(node, false);
      case 'limUpp':
        return this.convertLim(node, true);
      case 'bar':
        return this.convertBar(node);
      case 'acc':
        return this.convertAcc(node);
      case 'groupChr':
        return this.convertGroupChr(node);
      case 'm':
        return this.convertMatrix(node);
      case 'e':
      case 'num':
      case 'den':
      case 'sub':
      case 'sup':
      case 'deg':
      case 'lim':
      case 'fName':
        return this.convertChildren(node);
      default:
        // 未识别标签,尽量不丢内容:继续转换其子节点
        return this.convertChildren(node);
    }
  }

  /** m:r -> 文本/符号。数字和字母整体输出,符号查表转命令 */
  convertRun(node) {
    const tNode = findChild(node, 't');
    const text = tNode ? tNode.textContent : '';
    if (text === '') return '';

    let out = '';
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      // 跳过不可见字符(U+2061 FUNCTION APPLICATION 等),这些在 LaTeX 中没有渲染意义
      if (/[\u200B\u2060-\u2064\uFEFF]/.test(ch)) {
        i++;
        continue;
      }
      if (/[0-9.]/.test(ch)) {
        let j = i;
        while (j < text.length && /[0-9.]/.test(text[j])) j++;
        out = smartAppend(out, text.slice(i, j));
        i = j;
      } else if (/[a-zA-Z]/.test(ch)) {
        let j = i;
        while (j < text.length && /[a-zA-Z]/.test(text[j])) j++;
        const word = text.slice(i, j);
        // 如果该字母序列是已知函数名(如 sin/cos/det),
        // 补全反斜杠使其成为 LaTeX 命令,让 smartAppend 正确插入分隔空格
        if (KNOWN_FUNCS.has(word)) {
          out = smartAppend(out, '\\' + word);
        } else {
          out = smartAppend(out, word);
        }
        i = j;
      } else if (ch === ' ') {
        out = smartAppend(out, '\\ ');
        i++;
      } else {
        out = smartAppend(out, symbolToLatex(ch, this.mathSymbols));
        i++;
      }
    }
    return out;
  }

  /** m:f -> \frac{}{} ,若 fPr/type 为 noBar(无分数线样式,即二项式系数)则转 \binom{}{} */
  convertFraction(node) {
    const num = findChild(node, 'num');
    const den = findChild(node, 'den');
    const fPr = findChild(node, 'fPr');
    const fracType = getPropVal(fPr, 'type', 'bar');
    const cmd = fracType === 'noBar' ? '\\binom' : '\\frac';
    return cmd + this.convertGroup(num) + this.convertGroup(den);
  }

  convertSup(node) {
    const base = findChild(node, 'e');
    const sup = findChild(node, 'sup');
    return this.smartGroup(base) + '^' + this.smartGroup(sup);
  }

  convertSub(node) {
    const base = findChild(node, 'e');
    const sub = findChild(node, 'sub');
    return this.smartGroup(base) + '_' + this.smartGroup(sub);
  }

  convertSubSup(node) {
    const base = findChild(node, 'e');
    const sub = findChild(node, 'sub');
    const sup = findChild(node, 'sup');
    return this.smartGroup(base) + '_' + this.smartGroup(sub) + '^' + this.smartGroup(sup);
  }

  /** m:rad -> \sqrt{} / \sqrt[n]{} */
  convertRadical(node) {
    const deg = findChild(node, 'deg');
    const base = findChild(node, 'e');
    const radPr = findChild(node, 'radPr');
    const degHide = getPropVal(radPr, 'degHide', '0') !== '0';

    const baseLatex = this.convertGroup(base);
    if (!deg || degHide) {
      return '\\sqrt' + baseLatex;
    }
    return '\\sqrt[' + this.convertChildren(deg) + ']' + baseLatex;
  }

  /** m:nary -> 大算符(求和/积分/连乘等)+ 上下限 + 被作用表达式 */
  convertNary(node) {
    const naryPr = findChild(node, 'naryPr');
    // 按 ECMA-376 规范: naryPr/chr 被省略时,默认符号是积分号 U+222B(∫),
    // 不是求和号 U+2211(Σ)——这两个符号视觉/语义都完全不同,不能搞反
    const chr = getPropVal(naryPr, 'chr', '\u222B');
    const sub = findChild(node, 'sub');
    const sup = findChild(node, 'sup');
    const base = findChild(node, 'e');

    let out = symbolToLatex(chr, this.mathSymbols);
    if (sub) out = smartAppend(out, '_' + this.smartGroup(sub));
    if (sup) out = smartAppend(out, '^' + this.smartGroup(sup));
    if (base) {
      const baseContent = this.convertChildren(base);
      // base 是接在符号后面的自由内容,内容为空时用一个空格代替 ""
      out = smartAppend(out, baseContent || ' ');
    }
    return out;
  }

  /** m:d -> 带括号的表达式,支持多个 e(用 sepChr 分隔,如集合 {a, b, c}) */
  convertDelimiter(node) {
    const dPr = findChild(node, 'dPr');
    const begChr = getPropVal(dPr, 'begChr', '(');
    const endChr = getPropVal(dPr, 'endChr', ')');
    const sepChr = getPropVal(dPr, 'sepChr', '|');

    const eNodes = findChildren(node, 'e');

    // 当 m:d 内唯一的子元素是 m:f type="noBar"(二项式系数 \binom) 时,
    // \binom{n}{k} 本身已包含括号语义,外层不应再套 \left( \right),
    // 否则会变成 {\left(\binom{n}{k}\right)} 产生双重括号。
    // 其他自带括号的结构(如普通分数 \frac, 矩阵 \begin{matrix} 等)
    // 都不自带括号,因此只需处理 noBar 这一种情况。
    if (eNodes.length === 1) {
      // look for m:f directly inside the single m:e
      const e = eNodes[0];
      const fChild = findChild(e, 'f');
      if (fChild) {
        const fPr = findChild(fChild, 'fPr');
        if (getPropVal(fPr, 'type', 'bar') === 'noBar') {
          return this.convertFraction(fChild);
        }
      }
    }

    const items = eNodes.map((e) => this.convertChildren(e));
    const left = begChr === '' ? '.' : begChr;
    const right = endChr === '' ? '.' : endChr;

    return '\\left' + left + items.join(sepChr + ' ') + '\\right' + right;
  }

  /** m:func -> 函数名(识别常见函数用 \sin 等,否则 \operatorname{}) + 参数 */
  convertFunc(node) {
    const fName = findChild(node, 'fName');
    const e = findChild(node, 'e');
    const rawName = fName ? this.convertChildren(fName) : '';
    const plainName = rawName.replace(/\\/g, '');
    const funcLatex = funcNameToLatex(plainName);

    if (e) {
      const eContent = this.convertChildren(e);
      // 当参数为空或仅含不可见字符(U+2061 等)时,不加括号
      // 例如 \sin\theta 不应写成 \sin\left(\right)\theta
      if (!eContent || /^[\u200B\u2060-\u2064\uFEFF]*$/.test(eContent)) {
        return funcLatex;
      }
      return funcLatex + '\\left(' + eContent + '\\right)';
    }
    // 无 m:e 子节点,不加空括号
    return funcLatex;
  }

  /** m:limLow / m:limUpp -> \lim_{} (当 base 恰好是 "lim" 时) 或 \underset{}{}/\overset{}{} */
  convertLim(node, isUpper) {
    const base = findChild(node, 'e');
    const lim = findChild(node, 'lim');
    const baseLatex = base ? this.convertChildren(base) : '';
    const limLatex = lim ? this.convertChildren(lim) : '';

    if (/^\\?lim$/.test(baseLatex.trim())) {
      return '\\lim_{' + limLatex + '}';
    }
    return isUpper
      ? '\\overset{' + limLatex + '}{' + baseLatex + '}'
      : '\\underset{' + limLatex + '}{' + baseLatex + '}';
  }

  /** m:bar -> \overline{} / \underline{} */
  convertBar(node) {
    const barPr = findChild(node, 'barPr');
    const pos = getPropVal(barPr, 'pos', 'bot');
    const base = findChild(node, 'e');
    const cmd = pos === 'top' ? '\\overline' : '\\underline';
    return cmd + this.convertGroup(base);
  }

  /** m:acc -> 字母上的重音符号,最常见的就是向量箭头 \vec{} */
  convertAcc(node) {
    const accPr = findChild(node, 'accPr');
    const chr = getPropVal(accPr, 'chr', '\u0302');
    const base = findChild(node, 'e');
    return accentToLatex(chr) + this.convertGroup(base);
  }

  /** m:groupChr -> \overbrace{}^{} / \underbrace{}_{} 之类的分组符号 */
  convertGroupChr(node) {
    const groupChrPr = findChild(node, 'groupChrPr');
    const pos = getPropVal(groupChrPr, 'pos', 'top');
    const base = findChild(node, 'e');
    const baseLatex = this.convertGroup(base);
    return pos === 'top' ? '\\overbrace' + baseLatex : '\\underbrace' + baseLatex;
  }

  /** m:m -> \begin{matrix}...\end{matrix} */
  convertMatrix(node) {
    const rows = findChildren(node, 'mr');
    const rowsLatex = rows.map((mr) => {
      const cells = findChildren(mr, 'e').map((e) => this.convertChildren(e));
      return cells.join(' & ');
    });
    return '\\begin{matrix}' + rowsLatex.join(' \\\\ ') + '\\end{matrix}';
  }
}

/**
 * @param {Element} oMathElement 已解析好的 <m:oMath> DOM 元素
 * @param {Object} mathSymbols 符号映射表
 * @returns {string} LaTeX 字符串
 */
export function convertOMathElement(oMathElement, mathSymbols) {
  const ctx = new ConvertContext(mathSymbols);
  return ctx.convertChildren(oMathElement).trim();
}
