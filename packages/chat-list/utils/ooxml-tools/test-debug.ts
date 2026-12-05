/**
 * Debug script to understand the XPath matching issue
 */

import { parseOoxml } from './parse';
import { queryOoxml } from './query';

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

console.log('Debug: Testing XPath queries\n');

const handle = parseOoxml(testXml);

// Test 1: Get all paragraphs
const allP = queryOoxml(handle, '//w:p');
console.log(`All paragraphs: ${allP.length}`);
allP.forEach((p, i) => {
  console.log(`  ${i + 1}. ${p.textContent.trim()}`);
});

// Test 2: Query for paragraphs with pStyle val="1"
console.log('\nQuery: //w:p[w:pPr/w:pStyle[@w:val="1"]]');
const heading1 = queryOoxml(handle, '//w:p[w:pPr/w:pStyle[@w:val="1"]]');
console.log(`Matched: ${heading1.length} paragraph(s)`);
heading1.forEach((p, i) => {
  console.log(`  ${i + 1}. ${p.textContent.trim()}`);
});

// Test 3: Query for paragraphs with pStyle val="Title"
console.log('\nQuery: //w:p[w:pPr/w:pStyle[@w:val="Title"]]');
const titleHeading = queryOoxml(handle, '//w:p[w:pPr/w:pStyle[@w:val="Title"]]');
console.log(`Matched: ${titleHeading.length} paragraph(s)`);
titleHeading.forEach((p, i) => {
  console.log(`  ${i + 1}. ${p.textContent.trim()}`);
});

// Test 4: Query for paragraphs with any pStyle
console.log('\nQuery: //w:p[w:pPr/w:pStyle]');
const anyStyle = queryOoxml(handle, '//w:p[w:pPr/w:pStyle]');
console.log(`Matched: ${anyStyle.length} paragraph(s)`);
anyStyle.forEach((p, i) => {
  console.log(`  ${i + 1}. ${p.textContent.trim()}`);
});

// Test 5: Query for all pStyle elements
console.log('\nQuery: //w:pStyle');
const allStyles = queryOoxml(handle, '//w:pStyle');
console.log(`All pStyle elements: ${allStyles.length}`);
allStyles.forEach((s, i) => {
  const el = handle.document.documentElement;
  // We need to find the element in the document
  console.log(`  ${i + 1}. val="${s.textContent}"`);
});

console.log('\nExpected results:');
console.log('  - Query [@w:val="1"] should match 1 paragraph (标题1)');
console.log('  - Query [@w:val="Title"] should match 0 paragraphs');
console.log('  - Query [w:pPr/w:pStyle] should match 1 paragraph');
