import { getStyle } from './text_style.js'
import { getTextContent } from '../helpers.js'

const STYLES = {
  bold: 'b',
  italic: 'i',
  'bold-italic': 'bi'
}

function isScopeBoundary (element) {
  if (element.name === 'mo') {
    const text = getTextContent(element)
    return /^[+\-=<>≤≥≠≈±∓×÷]$/.test(text)
  }
  return false
}

function textContainer (element, targetParent, previousSibling, nextSibling, ancestors, textType) {
  if (previousSibling?.isNary) {
    const previousSiblingTarget = targetParent.children[targetParent.children.length - 1]
    targetParent = previousSiblingTarget.children[previousSiblingTarget.children.length - 1]
  } else if (!isScopeBoundary(element)) {
    // 检查是否处于活跃的 nary 作用域内（后续兄弟元素需进入 <m:e>）
    const lastChild = targetParent.children[targetParent.children.length - 1]
    if (lastChild?.name === 'm:nary') {
      targetParent = lastChild.children[lastChild.children.length - 1]
    }
  }

  const hasMglyphChild = element.children && element.children.find(element => element.name === 'mglyph')
  const style = getStyle(element, ancestors, previousSibling?.style)
  element.style = style // Add it to element to make it comparable
  element.hasMglyphChild = hasMglyphChild
  const styleSame = Object.keys(style).every(key => {
    const previousStyle = previousSibling?.style
    return (previousStyle && style[key] === previousStyle[key])
  }) && previousSibling?.hasMglyphChild === hasMglyphChild
  const sameGroup = ( // Only group mtexts or mi, mn, mo with oneanother.
    textType === previousSibling?.name
  ) || (
    ['mi', 'mn', 'mo'].includes(textType) && ['mi', 'mn', 'mo'].includes(previousSibling?.name)
  )
  let targetElement
  if (sameGroup && styleSame && !hasMglyphChild) {
    const rElement = targetParent.children[targetParent.children.length - 1]
    targetElement = rElement.children[rElement.children.length - 1]
  } else {
    const rElement = {
      name: 'm:r',
      type: 'tag',
      attribs: {},
      children: []
    }

    if (style.variant) {
      const wrPr = {
        name: 'w:rPr',
        type: 'tag',
        attribs: {},
        children: []
      }
      if (style.variant.includes('bold')) {
        wrPr.children.push({ name: 'w:b', type: 'tag', attribs: {}, children: [] })
      }
      if (style.variant.includes('italic')) {
        wrPr.children.push({ name: 'w:i', type: 'tag', attribs: {}, children: [] })
      }
      rElement.children.push(wrPr)
      const mrPr = {
        name: 'm:rPr',
        type: 'tag',
        attribs: {},
        children: [{
          name: 'm:nor',
          type: 'tag',
          attribs: {},
          children: []
        }]
      }
      if (style.variant !== 'italic') {
        mrPr.children.push({
          name: 'm:sty',
          type: 'tag',
          attribs: {
            'm:val': STYLES[style.variant]
          },
          children: []
        })
      }
      rElement.children.push(mrPr)
    } else if (hasMglyphChild || textType === 'mtext') {
      rElement.children.push({
        name: 'm:rPr',
        type: 'tag',
        attribs: {},
        children: [{
          name: 'm:nor',
          type: 'tag',
          attribs: {},
          children: []
        }]
      })
    } else if (
      style.fontstyle === 'normal' ||
      (
        textType === 'ms' &&
        style.fontstyle === ''
      )
    ) {
      rElement.children.push({
        name: 'm:rPr',
        type: 'tag',
        attribs: {},
        children: [{
          name: 'm:sty',
          type: 'tag',
          attribs: { 'm:val': 'p' },
          children: []
        }]
      })
    }

    targetElement = {
      name: 'm:t',
      type: 'tag',
      attribs: {
        'xml:space': 'preserve'
      },
      children: []
    }
    rElement.children.push(targetElement)
    targetParent.children.push(rElement)
  }
  return targetElement
}

export function mtext (element, targetParent, previousSibling, nextSibling, ancestors) {
  return textContainer(element, targetParent, previousSibling, nextSibling, ancestors, 'mtext')
}

export function mi (element, targetParent, previousSibling, nextSibling, ancestors) {
  return textContainer(element, targetParent, previousSibling, nextSibling, ancestors, 'mi')
}

export function mn (element, targetParent, previousSibling, nextSibling, ancestors) {
  return textContainer(element, targetParent, previousSibling, nextSibling, ancestors, 'mn')
}

export function mo (element, targetParent, previousSibling, nextSibling, ancestors) {
  return textContainer(element, targetParent, previousSibling, nextSibling, ancestors, 'mo')
}

export function ms (element, targetParent, previousSibling, nextSibling, ancestors) {
  return textContainer(element, targetParent, previousSibling, nextSibling, ancestors, 'ms')
}
