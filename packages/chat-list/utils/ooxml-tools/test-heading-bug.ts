/**
 * Test script to verify the heading detection bug fix
 * 
 * Bug: XPath query `//w:p[w:pPr/w:pStyle[@w:val='1']]` was matching all paragraphs
 * instead of only those with the actual pStyle element.
 * 
 * Run with: npx tsx packages/chat-list/utils/ooxml-tools/test-heading-bug.ts
 */

import { parseOoxml } from './parse';
import { OoxmlDocumentReader } from './reader';

// Test OOXML with 3 paragraphs:
// 1. Has w:pStyle[@w:val="1"] - should be detected as heading
// 2. Has w:pPr but NO w:pStyle - should NOT be detected as heading
// 3. Empty paragraph - should NOT be detected as heading
const testXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    <w:p w14:paraId="398E8BC9" w14:textId="0718E48E" w:rsidR="0065743B" w:rsidRPr="007002BB" w:rsidRDefault="0065743B" w:rsidP="00CD0CF2">
      <w:pPr>
        <w:pStyle w:val="1"/>
        <w:rPr>
          <w:rFonts w:hint="eastAsia"/>
        </w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:hint="eastAsia"/>
        </w:rPr>
        <w:t>标题1</w:t>
      </w:r>
    </w:p>
    <w:p w14:paraId="116F6047" w14:textId="3200F6C0" w:rsidR="0065743B" w:rsidRDefault="0065743B">
      <w:pPr>
        <w:spacing w:before="120" w:after="120"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="DengXian" w:eastAsia="DengXian" w:hAnsi="DengXian"/>
          <w:color w:val="000000"/>
          <w:szCs w:val="22"/>
        </w:rPr>
        <w:t>我来先查看一下当前文档的结构，找到合适的位插入公式。</w:t>
      </w:r>
    </w:p>
    <w:p w14:paraId="42D4B02A" w14:textId="77777777" w:rsidR="00975717" w:rsidRDefault="00975717"/>
    <w:sectPr w:rsidR="00975717" w:rsidSect="0065743B">
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="851" w:footer="992" w:gutter="0"/>
      <w:cols w:space="425"/>
      <w:docGrid w:type="lines" w:linePitch="312"/>
    </w:sectPr>
  </w:body>
</w:document>`;

console.log('Testing heading detection bug fix...\n');

try {
  // Parse the OOXML
  const handle = parseOoxml(testXml);
  
  // Create reader and get document map
  const reader = new OoxmlDocumentReader();
  const map = reader.getMap(handle);
  
  console.log('Total paragraphs:', map.stats.totalParagraphs);
  console.log('Total headings found:', map.headings.length);
  console.log('\nHeadings:');
  map.headings.forEach(h => {
    console.log(`  - Index ${h.index}, Level ${h.level}: "${h.text}"`);
  });
  
  console.log('\nAll paragraphs:');
  map.paragraphs.forEach(p => {
    const isHeading = p.headingLevel ? '✓ HEADING' : '✗ not heading';
    console.log(`  ${p.index}. [${isHeading}] ${p.headingLevel ? `(${p.headingLevel}) ` : ''}"${p.text.substring(0, 50)}"`);
  });
  
  // Verify the fix
  console.log('\n--- Verification ---');
  const expectedHeadingCount = 1;
  const actualHeadingCount = map.headings.length;
  
  if (actualHeadingCount === expectedHeadingCount) {
    console.log('✅ PASS: Correct number of headings detected');
  } else {
    console.log(`❌ FAIL: Expected ${expectedHeadingCount} heading(s), got ${actualHeadingCount}`);
    process.exit(1);
  }
  
  // Verify only the first paragraph is a heading
  const headingIndices = map.headings.map(h => h.index);
  if (headingIndices.length === 1 && headingIndices[0] === 1) {
    console.log('✅ PASS: Only paragraph 1 is detected as heading');
  } else {
    console.log('❌ FAIL: Wrong paragraphs detected as headings:', headingIndices);
    process.exit(1);
  }
  
  // Verify the heading text
  if (map.headings[0].text === '标题1') {
    console.log('✅ PASS: Heading text is correct');
  } else {
    console.log('❌ FAIL: Heading text mismatch:', map.headings[0].text);
    process.exit(1);
  }
  
  console.log('\n🎉 All tests passed! The bug is fixed.');
  
} catch (error) {
  console.error('❌ Test failed with error:', error);
  console.error((error as Error).stack);
  process.exit(1);
}
