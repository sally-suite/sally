/**
 * Unicode 数学符号 -> LaTeX 命令映射表
 * 可通过 parse(xml, { mathSymbols }) 传入自定义映射覆盖/扩展默认表
 */
export const SYMBOL_MAP = {
  // 希腊字母(小写)
  '\u03B1': '\\alpha', '\u03B2': '\\beta', '\u03B3': '\\gamma', '\u03B4': '\\delta',
  '\u03B5': '\\epsilon', '\u03B6': '\\zeta', '\u03B7': '\\eta', '\u03B8': '\\theta',
  '\u03B9': '\\iota', '\u03BA': '\\kappa', '\u03BB': '\\lambda', '\u03BC': '\\mu',
  '\u03BD': '\\nu', '\u03BE': '\\xi', '\u03C0': '\\pi', '\u03C1': '\\rho',
  '\u03C2': '\\varsigma', '\u03C3': '\\sigma', '\u03C4': '\\tau', '\u03C5': '\\upsilon',
  '\u03C6': '\\varphi', '\u03C7': '\\chi', '\u03C8': '\\psi', '\u03C9': '\\omega',
  '\u03D1': '\\vartheta', '\u03D5': '\\phi', '\u03D6': '\\varpi', '\u03F1': '\\varrho',
  // 希腊字母(大写)
  '\u0393': '\\Gamma', '\u0394': '\\Delta', '\u0398': '\\Theta', '\u039B': '\\Lambda',
  '\u039E': '\\Xi', '\u03A0': '\\Pi', '\u03A3': '\\Sigma', '\u03A6': '\\Phi',
  '\u03A8': '\\Psi', '\u03A9': '\\Omega',
  // 运算符/关系符
  '\u00D7': '\\times', '\u00F7': '\\div', '\u2212': '-', '\u00B1': '\\pm', '\u2213': '\\mp',
  '\u2264': '\\leq', '\u2265': '\\geq', '\u2260': '\\neq', '\u2248': '\\approx',
  '\u2261': '\\equiv', '\u221D': '\\propto', '\u2208': '\\in', '\u2209': '\\notin',
  '\u2282': '\\subset', '\u2283': '\\supset', '\u2286': '\\subseteq', '\u2287': '\\supseteq',
  '\u222A': '\\cup', '\u2229': '\\cap', '\u2200': '\\forall', '\u2203': '\\exists',
  '\u2205': '\\emptyset', '\u2207': '\\nabla', '\u221E': '\\infty', '\u2220': '\\angle',
  '\u2227': '\\wedge', '\u2228': '\\vee', '\u2234': '\\therefore', '\u223C': '\\sim',
  '\u2192': '\\rightarrow', '\u2190': '\\leftarrow', '\u2191': '\\uparrow', '\u2193': '\\downarrow',
  '\u21D2': '\\Rightarrow', '\u21D0': '\\Leftarrow', '\u21D4': '\\Leftrightarrow',
  '\u00B7': '\\cdot', '\u22C5': '\\cdot', '\u2026': '\\ldots', '\u22EF': '\\cdots',
  '\u2295': '\\oplus', '\u2297': '\\otimes', '\u22A5': '\\perp',
  '\u2308': '\\lceil', '\u2309': '\\rceil', '\u230A': '\\lfloor', '\u230B': '\\rfloor',
  '\u2329': '\\langle', '\u232A': '\\rangle', '\u27E8': '\\langle', '\u27E9': '\\rangle',
  '\u2202': '\\partial',
  // 数系
  '\u2115': '\\mathbb{N}', '\u2124': '\\mathbb{Z}', '\u2102': '\\mathbb{C}',
  '\u211D': '\\mathbb{R}', '\u211A': '\\mathbb{Q}',
  // 大算符
  '\u2211': '\\sum', '\u220F': '\\prod', '\u222B': '\\int', '\u222C': '\\iint',
  '\u222D': '\\iiint', '\u222E': '\\oint', '\u22C3': '\\bigcup', '\u22C2': '\\bigcap',
};

export function symbolToLatex(ch, mathSymbols) {
  return mathSymbols[ch] || ch;
}

// 常见函数名识别(有专门 LaTeX 命令的,如 \sin,否则用 \operatorname{})
export const KNOWN_FUNCS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'sinh', 'cosh', 'tanh', 'coth',
  'arcsin', 'arccos', 'arctan',
  'log', 'ln', 'lg', 'exp', 'det', 'gcd', 'min', 'max', 'lim', 'sup', 'inf',
]);

export function funcNameToLatex(name) {
  const trimmed = name.trim();
  if (KNOWN_FUNCS.has(trimmed)) return '\\' + trimmed;
  return '\\operatorname{' + trimmed + '}';
}

/**
 * m:acc(重音符号,比如字母上面的箭头/帽子/波浪线/点)里 accPr/chr 的取值
 * -> 对应的 LaTeX 重音命令。Word 公式编辑器里"向量箭头"这类符号,
 * 底层就是靠这个 Accent 结构 + 一个组合用重音字符实现的。
 */
export const ACCENT_MAP = {
  '\u20D7': '\\vec',            // COMBINING RIGHT ARROW ABOVE(向量箭头,最常见)
  '\u20D6': '\\overleftarrow',   // COMBINING LEFT ARROW ABOVE
  '\u20E1': '\\overleftrightarrow', // COMBINING LEFT RIGHT ARROW ABOVE
  '\u0302': '\\hat',             // COMBINING CIRCUMFLEX ACCENT
  '\u0303': '\\tilde',           // COMBINING TILDE
  '\u0304': '\\bar',             // COMBINING MACRON
  '\u0305': '\\overline',        // COMBINING OVERLINE
  '\u0306': '\\breve',           // COMBINING BREVE
  '\u0307': '\\dot',             // COMBINING DOT ABOVE
  '\u0308': '\\ddot',            // COMBINING DIAERESIS
  '\u030A': '\\mathring',        // COMBINING RING ABOVE
  '\u030C': '\\check',           // COMBINING CARON
  '\u0301': '\\acute',           // COMBINING ACUTE ACCENT
  '\u0300': '\\grave',           // COMBINING GRAVE ACCENT
};

export function accentToLatex(chr) {
  return ACCENT_MAP[chr] || '\\hat'; // 未识别的重音符号,用 \hat 兜底而不是丢弃
}