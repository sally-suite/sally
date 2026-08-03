import { platform } from "./common";
import { mml2omml } from "./mathml2omml";
import { mml2omml as mml2omml_bak } from "./mathml2omml_bak";
import temml from 'temml';

/**
 * 将LaTeX公式转换为Word OOXML公式（LaTeX → MathML → OOXML）
 * @param {string} latex LaTeX公式
 * @param {boolean} isDisplayMode 是否为块级公式
 * @returns {string} Word OOXML字符串
 */
export async function latexToOoxml(latex: string, isDisplayMode = false): Promise<string> {
    try {
        const mathml = temml.renderToString(latex, { displayMode: isDisplayMode, xml: true });
        if (platform() == 'wps') {
            const ooxml = await mml2omml_bak(mathml);
            return ooxml as unknown as string;
        }
        const ooxml = await mml2omml(mathml);
        return ooxml as unknown as string;
    } catch (error) {
        console.error('LaTeX to OOXML conversion error:', error);
        return `[Error converting equation: ${latex}]`;
    }
}
