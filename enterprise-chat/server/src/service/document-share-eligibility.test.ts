import assert from 'node:assert/strict';
import {
  DOCUMENT_SHARE_REJECT_COOLDOWN_MS,
  shareEditRequestEligibility,
} from './document-share';

function guest(status: string, updatedAt: Date) {
  return { status, updatedAt } as import('../models/document_share_guests').DocumentShareGuestModel;
}

assert.equal(shareEditRequestEligibility('view_only', null).canRequestEdit, false);
assert.equal(shareEditRequestEligibility('request_edit', null).canRequestEdit, true);

const rejectedRecent = guest(
  'rejected',
  new Date(Date.now() - DOCUMENT_SHARE_REJECT_COOLDOWN_MS + 60_000),
);
assert.equal(shareEditRequestEligibility('request_edit', rejectedRecent).canRequestEdit, false);
assert.match(
  shareEditRequestEligibility('request_edit', rejectedRecent).requestBlockedReason || '',
  /小时后再试/,
);

const rejectedOld = guest(
  'rejected',
  new Date(Date.now() - DOCUMENT_SHARE_REJECT_COOLDOWN_MS - 1),
);
assert.equal(shareEditRequestEligibility('request_edit', rejectedOld).canRequestEdit, true);

assert.equal(shareEditRequestEligibility('request_edit', guest('revoked', new Date())).canRequestEdit, false);

console.log('document-share-eligibility.test.ts: ok');
