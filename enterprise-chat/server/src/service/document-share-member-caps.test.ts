import assert from 'node:assert/strict';
import { projectMemberOfficeCapabilities } from './document-share-member-caps';

assert.deepEqual(projectMemberOfficeCapabilities('owner', true), {
  canEdit: true,
  canAgent: true,
});
assert.deepEqual(projectMemberOfficeCapabilities('editor', true), {
  canEdit: true,
  canAgent: true,
});
assert.deepEqual(projectMemberOfficeCapabilities('viewer', true), {
  canEdit: false,
  canAgent: true,
});
assert.deepEqual(projectMemberOfficeCapabilities('viewer', false), {
  canEdit: false,
  canAgent: false,
});

console.log('document-share-member-caps.test.ts: ok');
