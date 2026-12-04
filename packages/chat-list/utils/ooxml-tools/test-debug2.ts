/**
 * More detailed debug to understand predicate parsing
 */

import { parseOoxml } from './parse';

const testXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr>
        <w:pStyle w:val="1"/>
      </w:pPr>
      <w:r><w:t>标题1</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:spacing w:before="120"/>
      </w:pPr>
      <w:r><w:t>段落2</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>段落3</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

const handle = parseOoxml(testXml);
const doc = handle.document;

// Manually check each paragraph
const body = doc.getElementsByTagName('w:body')[0] || doc.getElementsByTagNameNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'body')[0];
console.log('Body element:', body ? 'found' : 'NOT FOUND');

// Get all p elements
const paragraphs: Element[] = [];
function collectElements(el: Element, name: string) {
  const result: Element[] = [];
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === 1) {
      const childEl = child as Element;
      const localName = childEl.localName || childEl.nodeName.replace(/^.*:/, '');
      if (localName === name) {
        result.push(childEl);
      }
      result.push(...collectElements(childEl, name));
    }
  }
  return result;
}

const allP = collectElements(body, 'p');
console.log(`\nFound ${allP.length} paragraphs`);

allP.forEach((p, i) => {
  console.log(`\nParagraph ${i + 1}:`);
  console.log(`  Text: ${p.textContent?.trim()}`);
  
  // Check for pPr child
  const pPrChildren: Element[] = [];
  for (let j = 0; j < p.childNodes.length; j++) {
    const child = p.childNodes[j];
    if (child.nodeType === 1) {
      const childEl = child as Element;
      const localName = childEl.localName || childEl.nodeName.replace(/^.*:/, '');
      if (localName === 'pPr') {
        pPrChildren.push(childEl);
      }
    }
  }
  console.log(`  Has w:pPr child: ${pPrChildren.length > 0 ? 'YES' : 'NO'}`);
  
  if (pPrChildren.length > 0) {
    const pPr = pPrChildren[0];
    // Check for pStyle child of pPr
    const pStyleChildren: Element[] = [];
    for (let j = 0; j < pPr.childNodes.length; j++) {
      const child = pPr.childNodes[j];
      if (child.nodeType === 1) {
        const childEl = child as Element;
        const localName = childEl.localName || childEl.nodeName.replace(/^.*:/, '');
        if (localName === 'pStyle') {
          pStyleChildren.push(childEl);
        }
      }
    }
    console.log(`  Has w:pPr/w:pStyle path: ${pStyleChildren.length > 0 ? 'YES' : 'NO'}`);
    
    if (pStyleChildren.length > 0) {
      const pStyle = pStyleChildren[0];
      const valAttr = pStyle.getAttribute('w:val') || pStyle.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'val');
      console.log(`  w:pStyle[@w:val]: "${valAttr}"`);
    }
  }
});

console.log('\n--- Expected Results ---');
console.log('Only Paragraph 1 should have w:pPr/w:pStyle path');
console.log('Only Paragraph 1 should have w:pStyle[@w:val="1"]');
