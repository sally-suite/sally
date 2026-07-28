/**
 * 解析一段 OMML XML 字符串(<m:oMath>...</m:oMath> 或
 * <m:oMathPara>...</m:oMathPara>)为 LaTeX 字符串
 *
 * @param xmlString - OMML XML 字符串
 * @param options - 可选配置
 * @param options.mathSymbols - 自定义/扩展的 Unicode->LaTeX 符号映射表
 * @param options.DOMParser - 自定义 DOMParser 构造函数（Node.js 环境需要）
 * @returns 转换后的 LaTeX 字符串
 */
export function parse(
  xmlString: string,
  options?: {
    DOMParser?: typeof DOMParser;
    mathSymbols?: Record<string, string>;
  }
): string;