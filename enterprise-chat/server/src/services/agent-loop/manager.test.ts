/**
 * Unit tests for agent-loop run registry ownership checks.
 * Run: npx tsx src/services/agent-loop/manager.test.ts
 */
import assert from 'node:assert/strict';
import {
  cancelRun,
  startRun,
  verifyRunAccess,
  verifySessionAccess,
} from './manager';

function mockBody(sessionId: string, userEmail?: string) {
  return {
    sessionId,
    messages: [{ role: 'user' as const, content: 'hi' }],
    userEmail,
    // loop.run will fail fast without full env — we only test registry side effects
    maxSteps: 0,
  };
}

async function testSessionOwnership(): Promise<void> {
  const sessionId = `test-session-${Date.now()}`;
  startRun(mockBody(sessionId, 'alice@corp.com'));
  assert.equal(verifySessionAccess(sessionId, 'alice@corp.com'), true);
  assert.equal(verifySessionAccess(sessionId, 'bob@corp.com'), false);
  assert.equal(verifySessionAccess(sessionId), false);
}

async function testRunAccess(): Promise<void> {
  const sessionId = `test-run-${Date.now()}`;
  const handle = startRun(mockBody(sessionId, 'owner@corp.com'));
  assert.equal(verifyRunAccess(sessionId, handle.runId, 'owner@corp.com'), true);
  assert.equal(verifyRunAccess(sessionId, handle.runId, 'other@corp.com'), false);
  assert.equal(verifyRunAccess(sessionId, 'wrong-run-id', 'owner@corp.com'), false);
}

async function testCancelRejectsWrongUser(): Promise<void> {
  const sessionId = `test-cancel-${Date.now()}`;
  startRun(mockBody(sessionId, 'alice@corp.com'));
  assert.equal(cancelRun(sessionId, 'bob@corp.com'), false);
  assert.equal(cancelRun(sessionId, 'alice@corp.com'), true);
}

async function main(): Promise<void> {
  await testSessionOwnership();
  await testRunAccess();
  await testCancelRejectsWrongUser();
  console.log('[agent-loop/manager] ownership tests OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
