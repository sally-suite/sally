/**
 * patch-for-pptx.js
 *
 * 对 mathml2omml 输出做后处理，使 OMML 兼容 PowerPoint (.pptx) 的 .sld 文件。
 *
 * 问题根源：
 *   mathml2omml 按 WordprocessingML 规范生成 OMML，会输出两处非法内容：
 *     1. m:oMath 携带 xmlns:w 命名空间声明
 *     2. m:r 内含 <w:rPr><w:b/><w:i/></w:rPr>
 *   PowerPoint 的 .sld 文件不声明 w: 命名空间，遇到 w:* 元素报错拒绝打开。
 *
 * 好消息：
 *   mathml2omml 同时也输出了合法的 <m:rPr><m:sty m:val="b"/></m:rPr>，
 *   所以样式信息不会丢失，只需删掉非法的 w:* 部分即可。
 *
 * 修复内容：
 *   1. 删除 xmlns:w 声明
 *   2. 删除所有 <w:rPr>...</w:rPr> 块
 *
 * 使用方式：
 *   const { mml2omml } = require('mathml2omml')
 *   const { patchOmmlForPptx } = require('./patch-for-pptx')
 *
 *   const omml = mml2omml(mathmlString)
 *   const safe = patchOmmlForPptx(omml)   // 可直接嵌入 .sld
 */

'use strict'

const { DOMParser, XMLSerializer } = require('@xmldom/xmldom')

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

/**
 * 将 mathml2omml 输出的 OMML XML 字符串转换为 PowerPoint 兼容格式。
 * @param {string} ommlXml - mml2omml() 返回的原始字符串
 * @returns {string} 可安全嵌入 .sld 的 OMML 字符串
 */
function patchOmmlForPptx(ommlXml) {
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
function removeWordNamespace(doc) {
  const oMath = doc.getElementsByTagNameNS(M_NS, 'oMath')[0]
  if (oMath) {
    oMath.removeAttribute('xmlns:w')
  }
}

/** 删除文档中所有 w:rPr 节点 */
function removeAllWrPr(doc) {
  // getElementsByTagNameNS 返回 live NodeList，转为数组再操作
  const wrPrList = Array.from(doc.getElementsByTagNameNS(W_NS, 'rPr'))
  for (const wrPr of wrPrList) {
    wrPr.parentNode.removeChild(wrPr)
  }
}

module.exports = { patchOmmlForPptx }
