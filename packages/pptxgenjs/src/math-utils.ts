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
