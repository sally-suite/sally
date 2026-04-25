import katex from 'katex'
import { mml2omml } from 'mathml2omml'

/**
 * Convert LaTeX formula to MathML
 * @param {string} latex LaTeX formula
 * @param {boolean} isDisplayMode Whether to render in display mode (centered, block)
 * @returns {string} MathML string
 */
function latexToMathML(latex: string, isDisplayMode = false): string {
	try {
		const result = katex.renderToString(latex, {
			throwOnError: true,
			output: 'mathml',
			displayMode: isDisplayMode,
			strict: false,
		})
		// Remove wrapping spans added by KaTeX
		return result.replace(/^<span class="katex">/, '').replace(/<\/span>$/, '')
	} catch (error) {
		console.error('LaTeX conversion error:', error)
		return `[Error converting equation: ${latex}]`
	}
}

/**
 * Convert MathML to OOXML OMath
 * @param {string} mathML MathML string
 * @returns {string} OOXML OMath string
 */
/**
 * Convert MathML to OOXML OMath
 * @param {string} mathML MathML string
 * @returns {string} OOXML OMath string
 */
function mathMLToOMml(mathML: string): string {
	// Remove XML declaration and DOCTYPE if present
	let cleanMathML = mathML
		.replace(/<\?xml[^>]*\?>/, '')
		.replace(/<!DOCTYPE[^>]*>/, '')

	// KaTeX wraps content in <semantics> with <annotation> elements
	// mml2omml doesn't support <annotation>, so we need to unwrap <semantics>
	// and remove annotation elements before converting
	cleanMathML = cleanMathML
		// Remove annotation elements entirely (including content)
		.replace(/<annotation[^>]*>[\s\S]*?<\/annotation>/g, '')
		// Remove annotationxml elements entirely
		.replace(/<annotation-xml[^>]*>[\s\S]*?<\/annotation-xml>/g, '')
		// Unwrap <semantics> tags (keep their children)
		.replace(/<semantics>/g, '')
		.replace(/<\/semantics>/g, '')

	return mml2omml(cleanMathML)
}

/**
 * Convert LaTeX to OOXML OMath
 * @param {string} latex LaTeX formula
 * @param {boolean} isDisplayMode Whether to render in display mode
 * @returns {string} OOXML OMath string
 */
export function latexToOMml(latex: string, isDisplayMode = false): string {
	const mathML = latexToMathML(latex, isDisplayMode)
	if (mathML.startsWith('[Error')) return mathML
	let omml = mathMLToOMml(mathML)
	omml = patchOmmlForPptx(omml) // 修补 OMML 以兼容 PowerPoint

	// Wrap in a14:m and m:oMath with namespaces as per reference
	const mNS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
	const a14NS = 'xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main"'

	if (isDisplayMode) {
		// Block level formula
		omml = `<a14:m ${a14NS}><m:oMathPara ${mNS}><m:oMathParaPr><m:jc m:val="centerGroup"/></m:oMathParaPr>${omml}</m:oMathPara></a14:m>`
	} else {
		// Inline level formula
		omml = `<a14:m ${a14NS}>${omml.replace('<m:oMath>', `<m:oMath ${mNS}>`)}</a14:m>`
	}

	console.log('OMML:', omml)
	return omml
}

/**
 * Split text into chunks of normal text and math formulas
 * @param {string} text Input text
 * @returns {Array<{text:string, isMath:boolean, isDisplayMode?:boolean}>} Chunks
 */
export function splitTextByMath(text: string): { text: string; isMath: boolean; isDisplayMode?: boolean }[] {
	const regex = /(\$\$[\s\S]*?\$\$|\$[^$\n]*?\$|\\\[[\s\S]*?\\\]|\\\(.*?\\\))/g
	const parts = text.split(regex)
	const result: { text: string; isMath: boolean; isDisplayMode?: boolean }[] = []

	parts.forEach(part => {
		if (!part) return
		// We need to re-test because split() with capturing group includes the matches in the array
		if (part.match(/^(\$\$[\s\S]*?\$\$|\$[^$\n]*?\$|\\\[[\s\S]*?\\\]|\\\(.*?\\\))$/)) {
			let latex = part
			let isDisplayMode = false
			if (latex.startsWith('$$') && latex.endsWith('$$')) {
				latex = latex.substring(2, latex.length - 2)
				isDisplayMode = true
			} else if (latex.startsWith('$') && latex.endsWith('$')) {
				// Check for currency exclusion if needed, but for now simple
				latex = latex.substring(1, latex.length - 1)
			} else if (latex.startsWith('\\[') && latex.endsWith('\\]')) {
				latex = latex.substring(2, latex.length - 2)
				isDisplayMode = true
			} else if (latex.startsWith('\\(') && latex.endsWith('\\)')) {
				latex = latex.substring(2, latex.length - 2)
			}
			result.push({ text: latex.trim(), isMath: true, isDisplayMode })
		} else {
			result.push({ text: part, isMath: false })
		}
	})

	return result
}

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

/**
 * 将 mathml2omml 输出的 OMML XML 字符串转换为 PowerPoint 兼容格式。
 * @param {string} ommlXml - mml2omml() 返回的原始字符串
 * @returns {string} 可安全嵌入 .sld 的 OMML 字符串
 */
export function patchOmmlForPptx(ommlXml: string): string {
	const parser = new DOMParser()
	const doc = parser.parseFromString(ommlXml, 'text/xml')

	// 修复 1：移除 m:oMath 上的 xmlns:w 声明
	removeWordNamespace(doc)

	// 修复 2：删除所有 m:r 内的 w:rPr 块
	// （m:rPr + m:sty 已由库自行生成，样式信息不会丢失）
	removeAllWrPr(doc)

	return new XMLSerializer().serializeToString(doc)
}

/** 从 m:oMath 移除 xmlns:w 属性 */
function removeWordNamespace(doc: Document) {
	const oMath = doc.getElementsByTagNameNS(M_NS, 'oMath')[0]
	if (oMath) {
		oMath.removeAttribute('xmlns:w')
	}
}

/** 删除文档中所有 w:rPr 节点 */
function removeAllWrPr(doc: Document) {
	// getElementsByTagNameNS 返回 live NodeList，转为数组再操作
	const wrPrList = Array.from(doc.getElementsByTagNameNS(W_NS, 'rPr'))
	for (const wrPr of wrPrList) {
		wrPr?.parentNode?.removeChild(wrPr)
	}
}
