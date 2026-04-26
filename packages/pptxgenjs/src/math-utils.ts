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
export interface MathOptions {
	isDisplayMode?: boolean
	fontSize?: number
	color?: string
	fontFace?: string
	/**
	 * 公式对齐方式
	 * @default 'left'
	 */
	align?: 'left' | 'center' | 'right'
	/**
	 * 是否使用粗体
	 * @default false
	 */
	bold?: boolean
	/**
	 * 是否使用斜体
	 * @default true
	 */
	italic?: boolean
	/**
	 * 文本透明度 (0-100)
	 * @default 0
	 */
	transparency?: number
	/**
	 * 文本描边
	 */
	outline?: {
		color?: string
		size?: number
	}
	/**
	 * 文本阴影
	 */
	shadow?: boolean
}

export function latexToOMml(latex: string, options: MathOptions | boolean = {}): string {
	const isDisplayMode = typeof options === 'boolean' ? options : (options.isDisplayMode || false)
	const fontSize = typeof options === 'object' ? options.fontSize : undefined
	const color = typeof options === 'object' ? options.color : undefined
	const fontFace = typeof options === 'object' ? options.fontFace : undefined
	const align = typeof options === 'object' ? options.align : undefined
	const bold = typeof options === 'object' ? options.bold : undefined
	const italic = typeof options === 'object' ? options.italic : undefined
	const transparency = typeof options === 'object' ? options.transparency : undefined
	const outline = typeof options === 'object' ? options.outline : undefined
	const shadow = typeof options === 'object' ? options.shadow : undefined

	const mathML = latexToMathML(latex, isDisplayMode)
	if (mathML.startsWith('[Error')) return mathML
	let omml = mathMLToOMml(mathML)
	omml = styleFormula(omml, {
		baseFontSize: (fontSize||14) * 50,
		color: color
	});
	const mNS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
	const aNS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
	const a14NS = 'xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main"'


	if (isDisplayMode) {
		omml = `<a14:m ${a14NS}><m:oMathPara ${mNS}><m:oMathParaPr><m:jc m:val="centerGroup"/></m:oMathParaPr>${omml}</m:oMathPara></a14:m>`
	} else {
		omml = `<a14:m ${a14NS}>${omml.replace('<m:oMath>', `<m:oMath ${mNS}>`)}</a14:m>`
	}

	console.log(omml)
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


function addStylesToFormula(formulaXml: string, options = {}) {
	const {
		fontSize,
		color,
		fontFace,
		align,
		bold,
		italic,
		transparency,
		outline,
		shadow
	} = options;

	// 如果没有样式选项，直接返回原公式
	if (!fontSize && !color && !fontFace && !bold && !italic &&
		!transparency && !outline && !shadow && !align) {
		return formulaXml;
	}

	// 解析 XML
	const parser = new DOMParser();
	const xmlDoc = parser.parseFromString(formulaXml, 'application/xml');

	// 检查解析错误
	const parserError = xmlDoc.querySelector('parsererror');
	if (parserError) {
		console.error('XML 解析错误:', parserError.textContent);
		return formulaXml;
	}

	// 获取所有的 m:r 元素
	// 注意：需要使用命名空间的方式获取
	const mNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
	const rElements = xmlDoc.getElementsByTagNameNS(mNamespace, 'r');

	// 如果没有找到 m:r 元素，尝试不带命名空间的获取方式
	const allRElements = rElements.length === 0
		? xmlDoc.querySelectorAll('r')
		: rElements;

	for (const rElement of allRElements) {
		// 检查是否已经有 m:rPr 或 a:rPr
		let existingMRpr = null;
		let existingARpr = null;

		for (const child of rElement.childNodes) {
			if (child.nodeName === 'm:rPr' || (child.localName === 'rPr' && child.namespaceURI === mNamespace)) {
				existingMRpr = child;
			} else if (child.nodeName === 'a:rPr' || child.localName === 'rPr') {
				existingARpr = child;
			}
		}

		// 如果已经有样式节点，跳过（或可以选择更新它们）
		if (existingMRpr || existingARpr) {
			continue;
		}

		// 创建 m:rPr 元素
		const mRpr = xmlDoc.createElementNS(mNamespace, 'm:rPr');

		// 设置 m:rPr 属性
		if (bold) {
			const bElement = xmlDoc.createElementNS(mNamespace, 'm:b');
			mRpr.appendChild(bElement);
		}
		if (italic) {
			const iElement = xmlDoc.createElementNS(mNamespace, 'm:i');
			mRpr.appendChild(iElement);
		}
		// 如果既没有 bold 也没有 italic，添加 normal
		if (!bold && !italic) {
			const norElement = xmlDoc.createElementNS(mNamespace, 'm:nor');
			mRpr.appendChild(norElement);
		}

		// 只有在 mRpr 有内容时才添加
		if (mRpr.hasChildNodes()) {
			rElement.insertBefore(mRpr, rElement.firstChild);
		}

		// 创建 a:rPr 元素（如果需要）
		const aNamespace = 'http://schemas.openxmlformats.org/drawingml/2006/main';
		const aRpr = xmlDoc.createElementNS(aNamespace, 'a:rPr');

		let hasARprContent = false;

		// 设置 a:rPr 属性
		if (fontSize) {
			// 字体大小以半磅为单位（1pt = 2 半磅）
			aRpr.setAttribute('sz', Math.round(fontSize * 100).toString());
			hasARprContent = true;
		}

		aRpr.setAttribute('lang', 'en-US');

		if (align) {
			aRpr.setAttribute('align', align);
			hasARprContent = true;
		}

		// 颜色处理
		if (color) {
			const solidFill = xmlDoc.createElementNS(aNamespace, 'a:solidFill');
			const srgbClr = xmlDoc.createElementNS(aNamespace, 'a:srgbClr');
			srgbClr.setAttribute('val', color.replace('#', ''));
			solidFill.appendChild(srgbClr);
			aRpr.appendChild(solidFill);
			hasARprContent = true;
		}

		// 透明度处理
		if (transparency !== undefined && transparency !== null) {
			const alpha = xmlDoc.createElementNS(aNamespace, 'a:alpha');
			// alpha 值范围：0-100000，其中 100000 表示完全不透明
			const alphaValue = Math.round((1 - transparency) * 100000);
			alpha.setAttribute('val', alphaValue.toString());
			aRpr.appendChild(alpha);
			hasARprContent = true;
		}

		// 字体处理
		if (fontFace) {
			const latin = xmlDoc.createElementNS(aNamespace, 'a:latin');
			latin.setAttribute('typeface', fontFace);
			aRpr.appendChild(latin);

			const cs = xmlDoc.createElementNS(aNamespace, 'a:cs');
			cs.setAttribute('typeface', fontFace);
			aRpr.appendChild(cs);
			hasARprContent = true;
		} else {
			// 添加默认的复杂脚本字体
			const cs = xmlDoc.createElementNS(aNamespace, 'a:cs');
			cs.setAttribute('typeface', '+mj-cs');
			aRpr.appendChild(cs);
			hasARprContent = true;
		}

		// 轮廓效果
		if (outline) {
			const ln = xmlDoc.createElementNS(aNamespace, 'a:ln');
			const outlineWidth = outline.width || 10000; // 默认 1pt
			ln.setAttribute('w', outlineWidth.toString());

			const solidFill = xmlDoc.createElementNS(aNamespace, 'a:solidFill');
			const outlineColor = outline.color ? outline.color.replace('#', '') : '000000';
			const srgbClr = xmlDoc.createElementNS(aNamespace, 'a:srgbClr');
			srgbClr.setAttribute('val', outlineColor);
			solidFill.appendChild(srgbClr);
			ln.appendChild(solidFill);

			aRpr.appendChild(ln);
			hasARprContent = true;
		}

		// 阴影效果
		if (shadow) {
			const effectLst = xmlDoc.createElementNS(aNamespace, 'a:effectLst');
			const outerShdw = xmlDoc.createElementNS(aNamespace, 'a:outerShdw');
			outerShdw.setAttribute('blurRad', '50000');
			outerShdw.setAttribute('dist', '20000');
			outerShdw.setAttribute('dir', '5400000');

			const srgbClr = xmlDoc.createElementNS(aNamespace, 'a:srgbClr');
			srgbClr.setAttribute('val', '000000');
			const alpha = xmlDoc.createElementNS(aNamespace, 'a:alpha');
			alpha.setAttribute('val', '40000');
			srgbClr.appendChild(alpha);
			outerShdw.appendChild(srgbClr);
			effectLst.appendChild(outerShdw);
			aRpr.appendChild(effectLst);
			hasARprContent = true;
		}

		// 只有在 aRpr 有内容时才添加
		if (hasARprContent) {
			// 找到插入位置（如果有 m:rPr，就插在它后面，否则插在最前面）
			if (mRpr.hasChildNodes()) {
				// 如果 m:rPr 存在，插在它后面
				if (mRpr.nextSibling) {
					rElement.insertBefore(aRpr, mRpr.nextSibling);
				} else {
					rElement.appendChild(aRpr);
				}
			} else {
				// 如果没有 m:rPr，插在最前面
				if (rElement.firstChild) {
					rElement.insertBefore(aRpr, rElement.firstChild);
				} else {
					rElement.appendChild(aRpr);
				}
			}
		}
	}

	// 序列化回 XML 字符串
	const serializer = new XMLSerializer();
	let result = serializer.serializeToString(xmlDoc);

	// 清理 XML 声明（如果需要）
	result = result.replace(/<\?xml[^?]*\?>/, '');

	return result.trim();
}

function addScaledFontSizeToFormula(formulaXml, baseFontSize, options = {}) {
	const {
		supScale = 0.65,    // 上标缩放比例，默认 65%
		subScale = 0.65,    // 下标缩放比例
		limScale = 0.70,    // 极限上下标缩放比例
		radScale = 0.70,    // 根式内部缩放比例
		fractionNumScale = 0.65,  // 分式分子缩放比例
		fractionDenScale = 0.65   // 分式分母缩放比例
	} = options;

	const parser = new DOMParser();
	const xmlDoc = parser.parseFromString(formulaXml, 'application/xml');
	const mNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
	const aNamespace = 'http://schemas.openxmlformats.org/drawingml/2006/main';

	if (!baseFontSize) return formulaXml;

	// 递归处理，根据父级上下文决定字号缩放
	const processNode = (node, parentScale = 1.0) => {
		// 处理 m:r 节点
		if (node.nodeName === 'm:r' || node.localName === 'r') {
			const currentSize = Math.round(baseFontSize * parentScale * 2);
			applyFontSizeToRun(node, currentSize, aNamespace, xmlDoc);
			return;
		}

		// 根据不同的公式结构类型，应用不同的缩放比例
		const nodeName = node.localName || node.nodeName;

		let childScale = parentScale;

		switch (nodeName) {
			case 'sSup':      // 上标 sup
				// 处理上和下标的不同部分
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sup' || childName === 'm:sup') {
						processNode(child, parentScale * supScale);  // 上标用较小字号
					} else if (childName === 'e' || childName === 'm:e') {
						processNode(child, parentScale);  // 底保持原大小
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'sSub':      // 下标 sub
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sub' || childName === 'm:sub') {
						processNode(child, parentScale * subScale);
					} else if (childName === 'e' || childName === 'm:e') {
						processNode(child, parentScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'sSubSup':   // 同时有上下标
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sub' || childName === 'm:sub' ||
						childName === 'sup' || childName === 'm:sup') {
						processNode(child, parentScale * supScale);
					} else if (childName === 'e' || childName === 'm:e') {
						processNode(child, parentScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'nary':      // 积分、求和等
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sub' || childName === 'm:sub' ||
						childName === 'sup' || childName === 'm:sup') {
						processNode(child, parentScale * limScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'f':         // 分式
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'num' || childName === 'm:num') {
						processNode(child, parentScale * fractionNumScale);
					} else if (childName === 'den' || childName === 'm:den') {
						processNode(child, parentScale * fractionDenScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'rad':       // 根式
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'deg' || childName === 'm:deg') {
						processNode(child, parentScale * radScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'e':         // 表达式参数
			case 'num':
			case 'den':
			case 'deg':
			case 'sub':
			case 'sup':
				for (const child of node.childNodes) {
					processNode(child, parentScale);
				}
				return;
		}

		// 默认：继续递归处理子节点
		for (const child of node.childNodes) {
			processNode(child, parentScale);
		}
	};

	// 查找 oMath 元素并开始处理
	const oMathElements = xmlDoc.getElementsByTagNameNS(mNamespace, 'oMath');
	for (const oMath of oMathElements) {
		processNode(oMath, 1.0);
	}

	const serializer = new XMLSerializer();
	let result = serializer.serializeToString(xmlDoc);
	result = result.replace(/<\?xml[^?]*\?>/, '');
	return result.trim();
}

function applyFontSizeToRun(rElement, sizeInHalfPoints, aNamespace, xmlDoc) {
	// 查找或创建 a:rPr
	let aRpr = null;
	for (const child of rElement.childNodes) {
		if (child.nodeName === 'a:rPr' ||
			(child.localName === 'rPr' && child.namespaceURI === aNamespace)) {
			aRpr = child;
			break;
		}
	}

	if (!aRpr) {
		aRpr = xmlDoc.createElementNS(aNamespace, 'a:rPr');
		if (rElement.firstChild) {
			rElement.insertBefore(aRpr, rElement.firstChild);
		} else {
			rElement.appendChild(aRpr);
		}
	}

	aRpr.setAttribute('sz', sizeInHalfPoints.toString());
}

function styleFormula(formulaXml, options = {}) {
	const {
		// 字号相关
		baseFontSize,           // 基础字号（磅值），如 16
		supScale = 0.65,        // 上标缩放比例
		subScale = 0.65,        // 下标缩放比例
		subSupScale = 0.65,     // 同时上下标缩放比例
		limScale = 0.70,        // 极限（积分、求和）上下标缩放比例
		radScale = 0.70,        // 根式内部缩放比例
		fractionNumScale = 0.65, // 分式分子缩放比例
		fractionDenScale = 0.65, // 分式分母缩放比例

		// 颜色相关
		color,                  // 全局颜色，如 '#FF0000'
		variableColor,          // 变量颜色
		numberColor,            // 数字颜色
		operatorColor,          // 运算符颜色

		// 其他视觉样式
		fontFace,               // 字体族，如 'Arial'
		bold,                   // 全局加粗
		italic,                 // 全局斜体
		transparency           // 透明度 0-1
	} = options;

	// 如果没有配置任何样式，直接返回
	if (!baseFontSize && !color && !variableColor && !numberColor &&
		!operatorColor && !fontFace && !bold && !italic && !transparency) {
		return formulaXml;
	}

	const parser = new DOMParser();
	const xmlDoc = parser.parseFromString(formulaXml, 'application/xml');

	const parserError = xmlDoc.querySelector('parsererror');
	if (parserError) {
		console.error('XML 解析错误:', parserError.textContent);
		return formulaXml;
	}

	const mNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
	const aNamespace = 'http://schemas.openxmlformats.org/drawingml/2006/main';

	// 获取文本内容的类型
	const getTextType = (text) => {
		if (/^[a-zA-Z]$/.test(text) && !/^\d$/.test(text)) {
			return 'variable';
		}
		if (/^\d+(\.\d+)?$/.test(text)) {
			return 'number';
		}
		if (/^[±−+×÷=<>≤≥≠≈]$/.test(text)) {
			return 'operator';
		}
		return 'default';
	};

	// 获取元素应该使用的颜色
	const getColorForText = (text) => {
		if (color) return color;
		const type = getTextType(text);
		if (type === 'variable' && variableColor) return variableColor;
		if (type === 'number' && numberColor) return numberColor;
		if (type === 'operator' && operatorColor) return operatorColor;
		return null;
	};

	// 应用样式到 m:r 元素
	const applyStyleToRun = (rElement, fontSizeInHalfPoints, currentColor) => {
		// 查找或创建 a:rPr
		let aRpr = null;
		for (const child of rElement.childNodes) {
			if (child.nodeName === 'a:rPr' ||
				(child.localName === 'rPr' && child.namespaceURI === aNamespace)) {
				aRpr = child;
				break;
			}
		}

		if (!aRpr) {
			aRpr = xmlDoc.createElementNS(aNamespace, 'a:rPr');
			if (rElement.firstChild) {
				rElement.insertBefore(aRpr, rElement.firstChild);
			} else {
				rElement.appendChild(aRpr);
			}
		}

		// 设置字号（如果提供）
		if (fontSizeInHalfPoints) {
			aRpr.setAttribute('sz', fontSizeInHalfPoints.toString());
		}

		// 设置字体（如果提供）
		if (fontFace) {
			// 移除现有的字体设置
			const existingLatin = aRpr.querySelector(':scope > a\\:latin');
			const existingCs = aRpr.querySelector(':scope > a\\:cs');
			if (existingLatin) existingLatin.remove();
			if (existingCs) existingCs.remove();

			const latin = xmlDoc.createElementNS(aNamespace, 'a:latin');
			latin.setAttribute('typeface', fontFace);
			aRpr.appendChild(latin);

			const cs = xmlDoc.createElementNS(aNamespace, 'a:cs');
			cs.setAttribute('typeface', fontFace);
			aRpr.appendChild(cs);
		}

		// 设置颜色（如果提供）
		if (currentColor) {
			const existingFill = aRpr.querySelector(':scope > a\\:solidFill');
			if (existingFill) existingFill.remove();

			const solidFill = xmlDoc.createElementNS(aNamespace, 'a:solidFill');
			const srgbClr = xmlDoc.createElementNS(aNamespace, 'a:srgbClr');
			srgbClr.setAttribute('val', currentColor.replace('#', ''));
			solidFill.appendChild(srgbClr);
			aRpr.appendChild(solidFill);
		}

		// 设置透明度（如果提供）
		if (transparency !== undefined && transparency !== null) {
			const existingAlpha = aRpr.querySelector(':scope > a\\:alpha');
			if (existingAlpha) existingAlpha.remove();

			const alpha = xmlDoc.createElementNS(aNamespace, 'a:alpha');
			const alphaValue = Math.round((1 - transparency) * 100000);
			alpha.setAttribute('val', alphaValue.toString());
			aRpr.appendChild(alpha);
		}

		// 设置加粗/斜体（通过 m:rPr，不干预数学语义）
		if (bold || italic) {
			let mRpr = null;
			for (const child of rElement.childNodes) {
				if (child.nodeName === 'm:rPr' ||
					(child.localName === 'rPr' && child.namespaceURI === mNamespace)) {
					mRpr = child;
					break;
				}
			}

			if (!mRpr) {
				mRpr = xmlDoc.createElementNS(mNamespace, 'm:rPr');
				if (aRpr) {
					// 插在 a:rPr 后面
					if (aRpr.nextSibling) {
						rElement.insertBefore(mRpr, aRpr.nextSibling);
					} else {
						rElement.appendChild(mRpr);
					}
				} else if (rElement.firstChild) {
					rElement.insertBefore(mRpr, rElement.firstChild);
				} else {
					rElement.appendChild(mRpr);
				}
			}

			if (bold) {
				const bElement = xmlDoc.createElementNS(mNamespace, 'm:b');
				mRpr.appendChild(bElement);
			}
			if (italic) {
				const iElement = xmlDoc.createElementNS(mNamespace, 'm:i');
				mRpr.appendChild(iElement);
			}
		}
	};

	// 递归处理节点，根据上下文计算字号
	const processNode = (node, parentScale = 1.0) => {
		const nodeName = node.localName || node.nodeName;

		// 处理 m:r 节点 - 应用样式
		if (nodeName === 'r' || nodeName === 'm:r') {
			const tElement = node.querySelector(':scope > m\\:t, :scope > t');
			const text = tElement ? tElement.textContent : '';
			const currentColor = getColorForText(text);
			const currentSize = baseFontSize ? Math.round(baseFontSize * parentScale * 2) : null;
			applyStyleToRun(node, currentSize, currentColor);
			return;
		}

		// 根据公式结构类型确定子节点缩放比例
		let childScale = parentScale;

		switch (nodeName) {
			case 'sSup':      // 上标: base + sup
			case 'm:sSup':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sup' || childName === 'm:sup') {
						processNode(child, parentScale * supScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'sSub':      // 下标: base + sub
			case 'm:sSub':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sub' || childName === 'm:sub') {
						processNode(child, parentScale * subScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'sSubSup':   // 同时上下标: base + sub + sup
			case 'm:sSubSup':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sub' || childName === 'm:sub' ||
						childName === 'sup' || childName === 'm:sup') {
						processNode(child, parentScale * subSupScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'nary':      // 积分、求和等
			case 'm:nary':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'sub' || childName === 'm:sub' ||
						childName === 'sup' || childName === 'm:sup') {
						processNode(child, parentScale * limScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'f':         // 分式
			case 'm:f':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'num' || childName === 'm:num') {
						processNode(child, parentScale * fractionNumScale);
					} else if (childName === 'den' || childName === 'm:den') {
						processNode(child, parentScale * fractionDenScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'rad':       // 根式
			case 'm:rad':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'deg' || childName === 'm:deg') {
						processNode(child, parentScale * radScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;

			case 'limLow':    // 极限下标
			case 'limUpp':
			case 'm:limLow':
			case 'm:limUpp':
				for (const child of node.childNodes) {
					const childName = child.localName || child.nodeName;
					if (childName === 'lim' || childName === 'm:lim') {
						processNode(child, parentScale * limScale);
					} else {
						processNode(child, parentScale);
					}
				}
				return;
		}

		// 默认：继续递归处理子节点
		for (const child of node.childNodes) {
			processNode(child, parentScale);
		}
	};

	// 查找所有 oMath 元素并开始处理
	const oMathElements = xmlDoc.getElementsByTagNameNS(mNamespace, 'oMath');
	for (const oMath of oMathElements) {
		processNode(oMath, 1.0);
	}

	const serializer = new XMLSerializer();
	let result = serializer.serializeToString(xmlDoc);
	result = result.replace(/<\?xml[^?]*\?>/, '');
	return result.trim();
}