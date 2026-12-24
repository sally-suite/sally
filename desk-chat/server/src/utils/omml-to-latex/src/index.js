/**
 * omml-to-latex
 * 将 OOXML OMath(OMML)XML 字符串转换为 LaTeX 字符串的通用库。
 *
 * 不依赖任何宿主环境 API(不含 Office JavaScript / Office.js 代码),
 * 可以在浏览器、Node.js、任意需要"喂给它一段 <m:oMath>...</m:oMath>
 * 字符串"的场景下使用 —— 比如 Office 加载项、WPS 插件、后端批处理
 * 脚本、CLI 工具等,自己负责从各自的宿主 API 里把 OMML 字符串取出来
 * 传进 parse() 即可。
 */

import { convertOMathElement } from './converter.js';
import { SYMBOL_MAP } from './symbols.js';

/**
 * 解析一段 OMML XML 字符串(<m:oMath>...</m:oMath> 或
 * <m:oMathPara>...</m:oMathPara>)为 LaTeX 字符串
 *
 * @param {string} xmlString - OMML XML 字符串
 * @param {Object} [options]
 * @param {Object} [options.mathSymbols] - 自定义/扩展的 Unicode->LaTeX 符号映射表,
 *   会与内置默认表合并(自定义优先)
 * @param {Function} [options.DOMParser] - 自定义 DOMParser 构造函数。
 *   浏览器环境下可省略(默认使用全局 DOMParser);
 *   Node.js 环境下没有全局 DOMParser,需要传入,例如:
 *     import { DOMParser } from '@xmldom/xmldom';
 *     parse(xml, { DOMParser })
 * @returns {string} 转换后的 LaTeX 字符串
 */
export function parse(xmlString, options = {}) {
  if (typeof xmlString !== 'string') {
    throw new TypeError('xmlString 参数必须是字符串');
  }

  const ParserCtor = options.DOMParser || (typeof DOMParser !== 'undefined' ? DOMParser : null);
  if (!ParserCtor) {
    throw new Error(
      '当前环境没有全局 DOMParser(例如 Node.js),请通过 options.DOMParser 传入一个 ' +
      '兼容实现,例如: import { DOMParser } from "@xmldom/xmldom"'
    );
  }

  const mathSymbols = options.mathSymbols
    ? { ...SYMBOL_MAP, ...options.mathSymbols }
    : SYMBOL_MAP;

  const domParser = new ParserCtor();
  const doc = domParser.parseFromString(xmlString, 'application/xml' /* 或 'text/xml' */);

  const parserError = doc.getElementsByTagName && doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error('OMML 解析失败: ' + parserError.textContent);
  }

  const root = doc.documentElement;
  if (!root) {
    throw new Error('OMML 解析失败: 没有找到根节点');
  }

  const result = convertOMathElement(root, mathSymbols);
  return result;
}

export default { parse };