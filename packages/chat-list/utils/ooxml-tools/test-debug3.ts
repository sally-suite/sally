/**
 * Debug predicate parsing
 */

// Simulate the parsePredicate function logic
function parsePredicate(predStr: string) {
  console.log(`\nParsing predicate: "${predStr}"`);
  
  // numeric index
  if (/^\d+$/.test(predStr)) {
    console.log('  -> Type: index');
    return { type: 'index', value: parseInt(predStr, 10) };
  }

  // @attr='val' or @attr="val"
  const attrEq = predStr.match(/^@(\S+)\s*=\s*(['"])(.+?)\2$/);
  if (attrEq) {
    console.log('  -> Type: attr-eq');
    return { type: 'attr-eq', name: attrEq[1], value: attrEq[3] };
  }

  // @attr (just existence)
  const attrExists = predStr.match(/^@(\S+)$/);
  if (attrExists) {
    console.log('  -> Type: attr-exists');
    return { type: 'attr-exists', name: attrExists[1] };
  }

  // ns:tag (child existence check) - may be relative ./ns:tag or absolute /a/b
  const isRelative = predStr.startsWith('./') || predStr.startsWith('.//');
  const clean = predStr.replace(/^(\.\/\/|\.\/|\/)/, '');
  const tagMatch = clean.match(/^([a-zA-Z0-9_]*:)?([a-zA-Z0-9_]+)$/);
  if (tagMatch) {
    console.log('  -> Type: child-exists (MATCHED!)');
    console.log(`     prefix: ${tagMatch[1] ? tagMatch[1].slice(0, -1) : null}`);
    console.log(`     localName: ${tagMatch[2]}`);
    return {
      type: 'child-exists',
      prefix: tagMatch[1] ? tagMatch[1].slice(0, -1) : null,
      localName: tagMatch[2],
      relative: isRelative,
    };
  }

  // multi-step path like "w:pPr/w:pStyle[@w:val='Heading1']"
  console.log('  -> Type: path (SHOULD BE THIS!)');
  return { type: 'path', steps: [] };
}

// Test predicates
const testCases = [
  'w:pPr/w:pStyle',
  'w:pPr/w:pStyle[@w:val="1"]',
  'w:pStyle',
  '@w:val="1"',
];

testCases.forEach(test => {
  parsePredicate(test);
});

console.log('\n--- Analysis ---');
console.log('The predicate "w:pPr/w:pStyle" contains a "/" so it should NOT match');
console.log('the simple tag regex pattern ^([a-zA-Z0-9_]*:)?([a-zA-Z0-9_]+)$');
console.log('');
console.log('Testing regex:');
const regex = /^([a-zA-Z0-9_]*:)?([a-zA-Z0-9_]+)$/;
console.log(`  "w:pStyle" matches: ${regex.test('w:pStyle')}`);
console.log(`  "w:pPr/w:pStyle" matches: ${regex.test('w:pPr/w:pStyle')}`);
