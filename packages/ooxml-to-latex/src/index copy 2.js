import { DOMParser } from '@xmldom/xmldom'
import omml2mathml from 'omml2mathml'
import { MathMLToLaTeX } from 'mathml-to-latex'

export function parse(ommlString) {
  // 1. 解析 OMML XML
  const parser = new DOMParser()
  const doc = parser.parseFromString(ommlString, 'text/xml')
  const oMath = doc.documentElement

  // 2. OMML → MathML DOM
  const mathmlNode = omml2mathml(oMath)

  // 3. MathML DOM → MathML string
  const mathmlString = mathmlNode.toString()

  // 4. MathML string → LaTeX
  return MathMLToLaTeX.convert(mathmlString)
}
export default parse;