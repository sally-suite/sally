/**
 * Smoke test: two concurrent agent run contexts must not cross project roots.
 * Run: npm run test:concurrency (from packages/agent-loop-sandbox)
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  createDeskPathSandbox,
  runInAgentContext,
  getAgentPathSandbox,
  getAgentRunModel,
} from '../src/index';

const workspace = path.join('/tmp', 'sally-workspace');
const projectA = path.join('/tmp', 'project-a');
const projectB = path.join('/tmp', 'project-b');

async function delay(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

async function runA(): Promise<string> {
  const paths = createDeskPathSandbox({
    workspaceRoot: workspace,
    projectRoot: projectA,
    existsSync: (p) => p.startsWith(projectA),
  });
  return runInAgentContext({ paths, model: { model: 'model-a', provider: 'p-a' } }, async () => {
    await delay(30);
    const sandbox = getAgentPathSandbox();
    const model = getAgentRunModel('fallback');
    assert.equal(sandbox.getProjectRoot(), projectA);
    assert.equal(model.model, 'model-a');
    return sandbox.resolvePath('readme.md');
  });
}

async function runB(): Promise<string> {
  const paths = createDeskPathSandbox({
    workspaceRoot: workspace,
    projectRoot: projectB,
    existsSync: (p) => p.startsWith(projectB),
  });
  return runInAgentContext({ paths, model: { model: 'model-b', provider: 'p-b' } }, async () => {
    await delay(10);
    const sandbox = getAgentPathSandbox();
    const model = getAgentRunModel('fallback');
    assert.equal(sandbox.getProjectRoot(), projectB);
    assert.equal(model.model, 'model-b');
    return sandbox.resolvePath('readme.md');
  });
}

async function main(): Promise<void> {
  const [pathA, pathB] = await Promise.all([runA(), runB()]);
  assert.equal(pathA, path.join(projectA, 'readme.md'));
  assert.equal(pathB, path.join(projectB, 'readme.md'));
  console.log('[agent-loop-sandbox] concurrency smoke OK', { pathA, pathB });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
