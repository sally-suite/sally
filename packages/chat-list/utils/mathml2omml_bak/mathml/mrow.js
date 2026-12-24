import { getTextContent } from '../helpers.js'

function isScopeBoundary (element) {
  if (element.name === 'mo') {
    const text = getTextContent(element)
    return /^[+\-=<>≤≥≠≈±∓×÷]$/.test(text)
  }
  return false
}

export function mrow (element, targetParent, previousSibling, nextSibling, ancestors) {
  if (previousSibling?.isNary) {
    const targetSibling = targetParent.children[targetParent.children.length - 1]
    return targetSibling.children[targetSibling.children.length - 1]
  }
  // 检查是否处于活跃的 nary 作用域内（后续兄弟元素需进入 <m:e>）
  if (!isScopeBoundary(element)) {
    const lastChild = targetParent.children[targetParent.children.length - 1]
    if (lastChild?.name === 'm:nary') {
      return lastChild.children[lastChild.children.length - 1]
    }
  }
  // Ignore as default behavior
  return targetParent
}
