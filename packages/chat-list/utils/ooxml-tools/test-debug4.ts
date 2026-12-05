/**
 * Test if there's an issue with the fallback returning a path with 0 steps
 */

import { parseOoxml } from './parse';
import { queryOoxml } from './query';

// Patch the evaluatePredicate to add logging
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

console.log('Testing simple child-exists predicate first:');
console.log('Query: //w:p[w:pPr]');
const withPPr = queryOoxml(handle, '//w:p[w:pPr]');
console.log(`Matched: ${withPPr.length} paragraphs`);
withPPr.forEach((p, i) => {
  console.log(`  ${i + 1}. ${p.textContent.trim()}`);
});
console.log('Expected: 2 paragraphs (标题1, 段落2)\n');

console.log('Now testing path predicate:');
console.log('Query: //w:p[w:pPr/w:pStyle]');
const withPStyle = queryOoxml(handle, '//w:p[w:pPr/w:pStyle]');
console.log(`Matched: ${withPStyle.length} paragraphs`);
withPStyle.forEach((p, i) => {
  console.log(`  ${i + 1}. ${p.textContent.trim()}`);
});
console.log('Expected: 1 paragraph (标题1)');
