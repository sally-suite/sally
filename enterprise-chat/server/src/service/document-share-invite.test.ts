import assert from 'node:assert/strict';
import {
  buildDocumentShareInviteEmailPath,
  parseDocumentShareInviteEmail,
} from './document-share-invite-parse';

assert.throws(
  () => parseDocumentShareInviteEmail('bad', 'owner@test.com'),
  (e: Error & { statusCode?: number }) => e.statusCode === 400,
);
assert.throws(
  () => parseDocumentShareInviteEmail('owner@test.com', 'owner@test.com'),
  (e: Error & { statusCode?: number }) => e.statusCode === 400,
);
assert.equal(parseDocumentShareInviteEmail('  Guest@Corp.COM ', 'owner@test.com'), 'guest@corp.com');

const editPath = buildDocumentShareInviteEmailPath('abc/123', 'request_edit', 'edit');
assert.match(editPath, /\/share\/d\/abc%2F123\/edit$/);

const viewPath = buildDocumentShareInviteEmailPath('tok', 'view_only', 'view');
assert.match(viewPath, /\/share\/d\/tok$/);
assert.doesNotMatch(viewPath, /\/edit$/);

const viewOnlyInvite = buildDocumentShareInviteEmailPath('tok', 'view_only', 'edit');
assert.doesNotMatch(viewOnlyInvite, /\/edit$/);

console.log('document-share-invite.test.ts: ok');
