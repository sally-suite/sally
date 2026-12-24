import assert from 'node:assert/strict';
import { isWorkspacePathAllowedForShare } from './workspace-share-path';

assert.equal(isWorkspacePathAllowedForShare('docs/index.html', 'docs/index.html'), true);
assert.equal(isWorkspacePathAllowedForShare('docs/index.html', 'docs/css/site.css'), true);
assert.equal(isWorkspacePathAllowedForShare('docs/index.html', 'other/secret.html'), false);
assert.equal(isWorkspacePathAllowedForShare('index.html', 'style.css'), true);
assert.equal(isWorkspacePathAllowedForShare('index.html', 'assets/logo.png'), true);

console.log('workspace-share-path.test.ts: ok');
