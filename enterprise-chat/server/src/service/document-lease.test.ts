/**
 * Document lease scope conflicts (in-memory).
 * Run: npx tsx src/service/document-lease.test.ts
 */
import assert from 'node:assert/strict';
import {
  acquireDocumentLease,
  releaseDocumentLease,
  releaseAllLeasesForSession,
} from './document-lease';
import { rangeLeaseKeysConflict } from './document-range';

const projectId = 1;
const filePath = '/doc/test.docx';

function testParallelParagraphLeases(): void {
  const sidA = `sess-a-${Date.now()}`;
  const sidB = `sess-b-${Date.now()}`;
  const r1 = acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidA,
    email: 'a@test.com',
    scope: { kind: 'paragraph', key: '§3' },
  });
  assert.equal(r1.ok, true);
  const r2 = acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidB,
    email: 'b@test.com',
    scope: { kind: 'paragraph', key: '§5' },
  });
  assert.equal(r2.ok, true);
  const r3 = acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidB,
    email: 'b@test.com',
    scope: { kind: 'paragraph', key: '§3' },
  });
  assert.equal(r3.ok, false);
  releaseDocumentLease({ projectId, filePath, sessionId: sidA, scope: { kind: 'paragraph', key: '§3' } });
  releaseDocumentLease({ projectId, filePath, sessionId: sidB, scope: { kind: 'paragraph', key: '§5' } });
}

function testDocumentLeaseBlocksOthers(): void {
  const sidA = `sess-doc-a-${Date.now()}`;
  const sidB = `sess-doc-b-${Date.now()}`;
  acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidA,
    email: 'a@test.com',
    scope: { kind: 'document', key: '*' },
  });
  const blocked = acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidB,
    email: 'b@test.com',
    scope: { kind: 'paragraph', key: '§1' },
  });
  assert.equal(blocked.ok, false);
  releaseAllLeasesForSession(sidA);
}

function testRangeOverlap(): void {
  assert.equal(rangeLeaseKeysConflict('A1:B2', 'C3:D4'), false);
  assert.equal(rangeLeaseKeysConflict('A1:B2', 'B2:C3'), true);
  assert.equal(rangeLeaseKeysConflict('Sheet1!A1:B2', 'Sheet1!C3'), false);
  assert.equal(rangeLeaseKeysConflict('Sheet1!A1:B2', 'Sheet2!A1:B2'), false);
  assert.equal(rangeLeaseKeysConflict('slide:1', 'slide:2'), false);
  assert.equal(rangeLeaseKeysConflict('slide:1', 'slide:1'), true);
}

function testParallelSheetRangeLeases(): void {
  const sidA = `sess-range-a-${Date.now()}`;
  const sidB = `sess-range-b-${Date.now()}`;
  acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidA,
    email: 'a@test.com',
    scope: { kind: 'range', key: 'Data!A1:C10' },
  });
  const ok = acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidB,
    email: 'b@test.com',
    scope: { kind: 'range', key: 'Data!D1:F10' },
  });
  assert.equal(ok.ok, true);
  const clash = acquireDocumentLease({
    projectId,
    filePath,
    sessionId: sidB,
    email: 'b@test.com',
    scope: { kind: 'range', key: 'Data!B5:E5' },
  });
  assert.equal(clash.ok, false);
  releaseAllLeasesForSession(sidA);
  releaseAllLeasesForSession(sidB);
}

async function main(): Promise<void> {
  testParallelParagraphLeases();
  testDocumentLeaseBlocksOthers();
  testRangeOverlap();
  testParallelSheetRangeLeases();
  console.log('document-lease.test.ts: ok');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
