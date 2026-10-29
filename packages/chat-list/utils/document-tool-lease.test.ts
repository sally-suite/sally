/**
 * Run: npx tsx packages/chat-list/utils/document-tool-lease.test.ts
 */
import assert from 'node:assert/strict';
import { inferDocumentToolLeaseScopes } from './document-tool-lease';

function testSheetRange(): void {
  const scopes = inferDocumentToolLeaseScopes('set_values_by_range', {
    sheet_name: 'Data',
    range: 'A1:C10',
    values: [['x']],
  });
  assert.equal(scopes.length, 1);
  assert.equal(scopes[0].kind, 'range');
  assert.equal(scopes[0].key, 'Data!A1:C10');
}

function testSlideId(): void {
  const scopes = inferDocumentToolLeaseScopes('get_slide_detail', { slideId: '2' });
  assert.equal(scopes.length, 0);
  const mut = inferDocumentToolLeaseScopes('delete_slide', { slideId: '2' });
  assert.equal(mut[0].kind, 'range');
  assert.equal(mut[0].key, 'slide:2');
}

function testParagraph(): void {
  const scopes = inferDocumentToolLeaseScopes('replace_text', { anchor: '§3' });
  assert.deepEqual(scopes, [{ kind: 'paragraph', key: '§3' }]);
  const idScopes = inferDocumentToolLeaseScopes('replace_text', { anchor: '@920' });
  assert.deepEqual(idScopes, [{ kind: 'paragraph', key: '@920' }]);
}

async function main(): Promise<void> {
  testSheetRange();
  testSlideId();
  testParagraph();
  console.log('document-tool-lease.test.ts: ok');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
