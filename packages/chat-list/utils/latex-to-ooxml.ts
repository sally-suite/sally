import { platform } from "./common";
import { mml2omml } from "./mathml2omml";
// import { mml2omml as mml2omml_bak } from "./mathml2omml_bak";
import temml from 'temml';

/**
 * 将LaTeX公式转换为Word OOXML公式（LaTeX → MathML → OOXML）
 *
 * 注：Word 导出链路（mark-to-ooxml.ts）已改为「MathML 节点」方案——
 * 公式在 markdown → html 阶段由 rehype-latex-to-mathml(carrier:'attribute') 转成
 * <math-inline|math-display data-latex data-mathml>，再由 mark-to-ooxml 做 MathML → OMML。
 * 本函数仅供需要「单点 LaTeX → OMML」的场景使用。
 *
 * @param {string} latex LaTeX公式
 * @param {boolean} isDisplayMode 是否为块级公式
 * @returns {string} Word OOXML字符串
 */
export async function latexToOoxml(latex: string, isDisplayMode = false): Promise<string> {
    try {
        const mathml = temml.renderToString(latex, { displayMode: isDisplayMode, xml: true });
        // if (platform() == 'wps') {
        //     const ooxml = await mml2omml_bak(mathml);
        //     return ooxml as unknown as string;
        // }
        // console.log("mathml:");
        // console.log(mathml);
        // const ooxml2 = await mml2omml_bak(mathml);
        // console.log('wps 可用');
        // console.log(ooxml2)
        // return ooxml2 as unknown as string;
        const ooxml = await mml2omml(mathml);
        // console.log('word 可用:');
        // console.log(ooxml)
        return ooxml as unknown as string;
    } catch (error) {
        console.error('LaTeX to OOXML conversion error:', error);
        return `[Error converting equation: ${latex}]`;
    }
}
