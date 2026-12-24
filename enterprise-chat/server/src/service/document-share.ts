import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { Op } from 'sequelize';
import DocumentShareLink, {
  DocumentShareLinkModel,
  DocumentShareLinkMode,
} from '../models/document_share_links';
import DocumentShareGuest, {
  DocumentShareGuestModel,
  DocumentShareGuestStatus,
} from '../models/document_share_guests';
import {
  assertProjectAccess,
  getProjectAccess,
  resolveProjectRootForUser,
} from './project-access';
import { resolveSandboxPath, httpError } from '../utils/sandbox';
import { validateRealPathWithinProject } from '../utils/file-utils';
import {
  isDocumentShareable,
  isHtmlWorkspaceFile,
  isOnlyOfficeEditable,
} from '../utils/onlyoffice-doc';
import {
  bumpDocumentPermissionEpoch,
  getDocumentPermissionEpoch,
} from './document-permission';
import { publishDocumentPermissionChange } from './document-thread-hub';
import { projectMemberOfficeCapabilities } from './document-share-member-caps';
import {
  notifyDocumentShareInvited,
  notifyDocumentShareRequested,
  notifyDocumentShareReviewed,
  notifyDocumentShareRevoked,
  resolveActionableNotification,
} from './notification-center';
import User from '../models/users';
import { parseDocumentShareInviteEmail } from './document-share-invite-parse';

/** After rejection, guest must wait before re-applying. */
export const DOCUMENT_SHARE_REJECT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** One row per guest email (multiple share links can each have a guest row). */
function dedupeGuestEmails<T extends { guestEmail: string }>(rows: T[]): T[] {
  const byEmail = new Map<string, T>();
  for (const row of rows) {
    const key = normalizeEmail(row.guestEmail);
    if (!key || byEmail.has(key)) continue;
    byEmail.set(key, row);
  }
  return [...byEmail.values()];
}

function dedupeRequesterEmails<T extends { requesterEmail: string }>(rows: T[]): T[] {
  const byEmail = new Map<string, T>();
  for (const row of rows) {
    const key = normalizeEmail(row.requesterEmail);
    if (!key || byEmail.has(key)) continue;
    byEmail.set(key, row);
  }
  return [...byEmail.values()];
}

export { parseDocumentShareInviteEmail } from './document-share-invite-parse';

export function newDocumentShareToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export type DocumentGuestAccess =
  | 'owner'
  | 'member'
  | 'guest_view'
  | 'guest_pending'
  | 'guest_edit'
  | 'none';

export interface DocumentCapabilities {
  projectId: number;
  filePath: string;
  fileName: string;
  canView: boolean;
  canEdit: boolean;
  canChat: boolean;
  canAgent: boolean;
  countsAsEditor: boolean;
  access: DocumentGuestAccess;
  linkMode?: DocumentShareLinkMode;
  shareToken?: string;
  projectAccessRole?: string;
  storageOwnerEmail: string;
  permissionEpoch: number;
}

/**
 * Assert the caller can manage file share links for a project.
 *
 * Default project (id=0) is a per-user private workspace mapped to the
 * requester's own sandbox (`resolveProjectRootForUser`), so the requester is
 * its owner by definition — file-level sharing is allowed, while project
 * membership sharing stays blocked (see routes/project.ts members/add).
 */
async function assertShareLinkOwner(projectId: number, ownerEmail: string): Promise<void> {
  if (Number(projectId) === 0) return;
  await assertProjectAccess(projectId, ownerEmail, 'owner');
}

async function assertFileExists(projectId: number, ownerEmail: string, filePath: string): Promise<string> {
  const root = await resolveProjectRootForUser(projectId, ownerEmail);
  const resolvedPath = resolveSandboxPath(root, filePath);
  const safePath = validateRealPathWithinProject(root, resolvedPath);
  const stat = await fs.stat(safePath);
  if (!stat.isFile()) {
    throw httpError(400, 'Not a file');
  }
  return path.basename(filePath);
}

export async function createDocumentShareLink(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  linkMode: DocumentShareLinkMode,
): Promise<DocumentShareLinkModel> {
  await assertShareLinkOwner(projectId, ownerEmail);
  const normalizedPath = filePath.trim();
  await assertFileExists(projectId, ownerEmail, normalizedPath);
  if (!isDocumentShareable(normalizedPath)) {
    throw httpError(400, 'File type is not shareable for online editing');
  }

  const effectiveLinkMode: DocumentShareLinkMode = isHtmlWorkspaceFile(normalizedPath)
    ? 'view_only'
    : linkMode;

  const existing = await DocumentShareLink.findOne({
    where: {
      projectId,
      filePath: normalizedPath,
      ownerEmail: normalizeEmail(ownerEmail),
      enabled: true,
      linkMode: effectiveLinkMode,
    },
  });
  if (existing) {
    return existing;
  }

  return DocumentShareLink.create({
    token: newDocumentShareToken(),
    projectId,
    filePath: normalizedPath,
    ownerEmail: normalizeEmail(ownerEmail),
    linkMode: effectiveLinkMode,
    enabled: true,
  });
}

export async function listDocumentShareLinks(
  ownerEmail: string,
  projectId: number,
  filePath: string,
): Promise<DocumentShareLinkModel[]> {
  await assertShareLinkOwner(projectId, ownerEmail);
  return DocumentShareLink.findAll({
    where: {
      projectId,
      filePath: filePath.trim(),
      ownerEmail: normalizeEmail(ownerEmail),
    },
    order: [['createdAt', 'DESC']],
  });
}

export async function disableDocumentShareLink(
  ownerEmail: string,
  token: string,
): Promise<boolean> {
  const link = await DocumentShareLink.findOne({ where: { token } });
  if (!link) return false;
  await assertShareLinkOwner(link.projectId, ownerEmail);
  link.enabled = false;
  await link.save();
  await DocumentShareGuest.update(
    { status: 'revoked' },
    { where: { shareId: link.id, status: 'approved' } },
  );
  const epoch = bumpDocumentPermissionEpoch(link.projectId, link.filePath);
  publishDocumentPermissionChange(link.projectId, link.filePath, {
    permissionEpoch: epoch,
    reason: 'link_disabled',
  });
  return true;
}

export async function getShareLinkByToken(token: string): Promise<DocumentShareLinkModel | null> {
  const link = await DocumentShareLink.findOne({ where: { token: token.trim() } });
  if (!link || !link.enabled) return null;
  return link;
}

async function getGuestRow(
  shareId: number,
  guestEmail: string,
): Promise<DocumentShareGuestModel | null> {
  return DocumentShareGuest.findOne({
    where: { shareId, guestEmail: normalizeEmail(guestEmail) },
  });
}

export async function resolveDocumentCapabilities(input: {
  projectId: number;
  filePath: string;
  email: string;
  shareToken?: string;
}): Promise<DocumentCapabilities> {
  const projectId = Number(input.projectId);
  const filePath = input.filePath.trim();
  const email = normalizeEmail(input.email);
  const fileName = path.basename(filePath);
  const permissionEpoch = getDocumentPermissionEpoch(projectId, filePath);

  // Default project (id=0) is a per-user private workspace: the requester is its owner.
  // With a share token, only the storage owner gets owner caps — guests fall through
  // to the token path below.
  if (projectId === 0) {
    const token = (input.shareToken || '').trim();
    let isStorageOwner = true;
    if (token) {
      const link = await getShareLinkByToken(token);
      isStorageOwner = !!link && link.projectId === projectId && link.ownerEmail === email;
    }
    if (isStorageOwner) {
      const editable = isOnlyOfficeEditable(filePath);
      const { canEdit, canAgent } = projectMemberOfficeCapabilities('owner', editable);
      return {
        projectId,
        filePath,
        fileName,
        canView: true,
        canEdit,
        canChat: true,
        canAgent,
        countsAsEditor: canEdit,
        access: 'owner',
        projectAccessRole: 'owner',
        storageOwnerEmail: email,
        permissionEpoch,
      };
    }
  }

  const projectAccess = await getProjectAccess(projectId, email);
  if (projectAccess) {
    const storageOwnerEmail = normalizeEmail(projectAccess.ownerEmail);
    const editable = isOnlyOfficeEditable(filePath);
    const role = projectAccess.role;
    const { canEdit, canAgent } = projectMemberOfficeCapabilities(role, editable);
    const access: DocumentGuestAccess =
      projectAccess.role === 'owner' ? 'owner' : 'member';
    return {
      projectId,
      filePath,
      fileName,
      canView: true,
      canEdit,
      canChat: true,
      canAgent,
      countsAsEditor: canEdit,
      access,
      projectAccessRole: projectAccess.role,
      storageOwnerEmail,
      permissionEpoch,
    };
  }

  const token = (input.shareToken || '').trim();
  if (!token) {
    throw httpError(404, 'Document not found');
  }
  const link = await getShareLinkByToken(token);
  if (!link || link.projectId !== projectId || link.filePath !== filePath) {
    throw httpError(404, 'Document not found');
  }

  await assertFileExists(projectId, link.ownerEmail, filePath);

  const guest = await getGuestRow(link.id, email);
  const guestStatus = guest?.status;
  const storageOwnerEmail = normalizeEmail(link.ownerEmail);

  const guestBase = {
    projectId,
    filePath,
    fileName,
    linkMode: link.linkMode,
    shareToken: token,
    storageOwnerEmail,
    permissionEpoch,
  };

  if (link.linkMode === 'view_only') {
    return {
      ...guestBase,
      canView: true,
      canEdit: false,
      canChat: false,
      canAgent: false,
      countsAsEditor: false,
      access: 'guest_view',
    };
  }

  if (guestStatus === 'approved') {
    return {
      ...guestBase,
      canView: true,
      canEdit: true,
      canChat: true,
      canAgent: true,
      countsAsEditor: true,
      access: 'guest_edit',
    };
  }

  if (guestStatus === 'pending') {
    return {
      ...guestBase,
      canView: true,
      canEdit: false,
      canChat: false,
      canAgent: false,
      countsAsEditor: false,
      access: 'guest_pending',
    };
  }

  if (guestStatus === 'revoked' || guestStatus === 'rejected') {
    return {
      ...guestBase,
      canView: link.enabled,
      canEdit: false,
      canChat: false,
      canAgent: false,
      countsAsEditor: false,
      access: 'guest_view',
    };
  }

  return {
    ...guestBase,
    canView: true,
    canEdit: false,
    canChat: false,
    canAgent: false,
    countsAsEditor: false,
    access: 'guest_view',
  };
}

export function shareEditRequestEligibility(
  linkMode: DocumentShareLinkMode,
  guest: DocumentShareGuestModel | null,
): { canRequestEdit: boolean; requestBlockedReason?: string } {
  if (linkMode !== 'request_edit') {
    return { canRequestEdit: false };
  }
  if (!guest) {
    return { canRequestEdit: true };
  }
  if (guest.status === 'pending' || guest.status === 'approved') {
    return { canRequestEdit: false };
  }
  if (guest.status === 'revoked') {
    return {
      canRequestEdit: false,
      requestBlockedReason: '编辑权限已被撤销，请联系文档所有者',
    };
  }
  if (guest.status === 'rejected') {
    const updatedAt = guest.updatedAt ? new Date(guest.updatedAt).getTime() : 0;
    const remaining = DOCUMENT_SHARE_REJECT_COOLDOWN_MS - (Date.now() - updatedAt);
    if (remaining > 0) {
      const hours = Math.max(1, Math.ceil(remaining / (60 * 60 * 1000)));
      return {
        canRequestEdit: false,
        requestBlockedReason: `申请已被拒绝，请 ${hours} 小时后再试`,
      };
    }
    return { canRequestEdit: true };
  }
  return { canRequestEdit: true };
}

export async function getDocumentSharePreview(token: string, email: string) {
  const link = await getShareLinkByToken(token);
  if (!link) {
    throw httpError(404, 'Share link not found or disabled');
  }
  const fileName = await assertFileExists(link.projectId, link.ownerEmail, link.filePath);
  const caps = await resolveDocumentCapabilities({
    projectId: link.projectId,
    filePath: link.filePath,
    email,
    shareToken: token,
  });
  const guest = await getGuestRow(link.id, email);
  const requestState = shareEditRequestEligibility(link.linkMode, guest);
  return {
    token: link.token,
    linkMode: link.linkMode,
    fileName,
    ...caps,
    showProject: caps.access === 'owner' || caps.access === 'member',
    canRequestEdit: requestState.canRequestEdit,
    requestBlockedReason: requestState.requestBlockedReason,
  };
}

/** Token-first resolve (same capabilities as GET /document/resolve?shareToken=). */
export async function getDocumentShareResolve(token: string, email: string) {
  const preview = await getDocumentSharePreview(token, email);
  return {
    projectId: preview.projectId,
    filePath: preview.filePath,
    name: preview.fileName,
    canView: preview.canView,
    canEdit: preview.canEdit,
    canChat: preview.canChat,
    canAgent: preview.canAgent,
    accessRole: preview.projectAccessRole || preview.access,
    shareToken: preview.shareToken || preview.token,
    linkMode: preview.linkMode,
    guestAccess: preview.access,
    permissionEpoch: preview.permissionEpoch,
    storageOwnerEmail: preview.storageOwnerEmail,
    token: preview.token,
    canRequestEdit: preview.canRequestEdit,
    requestBlockedReason: preview.requestBlockedReason,
    showProject: preview.showProject,
  };
}

export async function requestDocumentShareEdit(
  email: string,
  token: string,
  message?: string,
): Promise<DocumentShareGuestModel> {
  const link = await getShareLinkByToken(token);
  if (!link) {
    throw httpError(404, 'Share link not found');
  }
  if (isHtmlWorkspaceFile(link.filePath)) {
    throw httpError(400, 'HTML share links are read-only');
  }
  if (link.linkMode !== 'request_edit') {
    throw httpError(400, 'This link does not allow edit requests');
  }
  const projectAccess = await getProjectAccess(link.projectId, email);
  if (projectAccess) {
    throw httpError(400, 'You already have project access');
  }

  const existing = await getGuestRow(link.id, email);
  const eligibility = shareEditRequestEligibility(link.linkMode, existing);
  if (!eligibility.canRequestEdit) {
    throw httpError(
      400,
      eligibility.requestBlockedReason || 'Cannot request edit for this link',
    );
  }
  if (existing) {
    if (existing.status === 'approved') {
      throw httpError(400, 'Already approved');
    }
    if (existing.status === 'pending') {
      void notifyDocumentShareRequested(
        link.ownerEmail,
        link.projectId,
        link.filePath,
        email,
        existing.message,
        link.token,
      );
      return existing;
    }
    existing.status = 'pending';
    existing.message = message?.trim() || existing.message;
    await existing.save();
    void notifyDocumentShareRequested(
      link.ownerEmail,
      link.projectId,
      link.filePath,
      email,
      existing.message,
      link.token,
    );
    return existing;
  }

  const created = await DocumentShareGuest.create({
    shareId: link.id,
    guestEmail: normalizeEmail(email),
    status: 'pending',
    message: message?.trim() || null,
  });
  void notifyDocumentShareRequested(
    link.ownerEmail,
    link.projectId,
    link.filePath,
    email,
    created.message,
    link.token,
  );
  return created;
}

export async function listDocumentShareRequests(
  ownerEmail: string,
  projectId: number,
  filePath: string,
) {
  await assertShareLinkOwner(projectId, ownerEmail);
  const links = await DocumentShareLink.findAll({
    where: { projectId, filePath: filePath.trim() },
  });
  const ids = links.map((l) => l.id);
  if (!ids.length) return [];
  const rows = await DocumentShareGuest.findAll({
    where: { shareId: { [Op.in]: ids }, status: 'pending' },
    order: [['createdAt', 'ASC']],
  });
  const linkById = new Map(links.map((l) => [l.id, l]));
  return dedupeRequesterEmails(
    rows.map((r) => ({
      id: r.id,
      requesterEmail: r.guestEmail,
      message: r.message,
      shareToken: linkById.get(r.shareId)?.token,
      linkMode: linkById.get(r.shareId)?.linkMode,
      createdAt: r.createdAt,
    })),
  );
}

export async function approveDocumentShareGuest(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  requesterEmail: string,
): Promise<void> {
  await assertShareLinkOwner(projectId, ownerEmail);
  const links = await DocumentShareLink.findAll({
    where: { projectId, filePath: filePath.trim(), enabled: true },
  });
  const guestEmail = normalizeEmail(requesterEmail);
  let shareToken: string | undefined;
  for (const link of links) {
    const row = await getGuestRow(link.id, guestEmail);
    if (row && row.status === 'pending') {
      row.status = 'approved';
      row.reviewedBy = normalizeEmail(ownerEmail);
      await row.save();
      shareToken = shareToken || link.token;
    }
  }
  if (!shareToken) {
    throw httpError(404, 'Pending request not found');
  }
  void notifyDocumentShareReviewed(
    ownerEmail,
    projectId,
    filePath,
    guestEmail,
    true,
    shareToken,
  );
}

export async function rejectDocumentShareGuest(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  requesterEmail: string,
): Promise<void> {
  await assertShareLinkOwner(projectId, ownerEmail);
  const links = await DocumentShareLink.findAll({
    where: { projectId, filePath: filePath.trim() },
  });
  const guestEmail = normalizeEmail(requesterEmail);
  let rejected = false;
  for (const link of links) {
    const row = await getGuestRow(link.id, guestEmail);
    if (row && row.status === 'pending') {
      row.status = 'rejected';
      row.reviewedBy = normalizeEmail(ownerEmail);
      await row.save();
      rejected = true;
    }
  }
  if (!rejected) {
    throw httpError(404, 'Pending request not found');
  }
  void notifyDocumentShareReviewed(
    ownerEmail,
    projectId,
    filePath,
    guestEmail,
    false,
  );
}

export async function inviteDocumentShareGuest(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  guestEmailRaw: string,
): Promise<{ guestEmail: string; alreadyApproved: boolean }> {
  await assertShareLinkOwner(projectId, ownerEmail);
  const normalizedPath = filePath.trim();
  const owner = normalizeEmail(ownerEmail);
  const guestEmail = parseDocumentShareInviteEmail(guestEmailRaw, ownerEmail);

  const registered = await User.findOne({
    where: { email: { [Op.iLike]: guestEmail } },
    attributes: ['email'],
  });
  if (!registered) {
    throw httpError(
      404,
      'This email is not registered. Ask an administrator to create an account before inviting.',
    );
  }

  const projectAccess = await getProjectAccess(projectId, guestEmail);
  if (projectAccess) {
    throw httpError(400, 'User already has project access');
  }

  const links = await DocumentShareLink.findAll({
    where: {
      projectId,
      filePath: normalizedPath,
      ownerEmail: owner,
      enabled: true,
    },
  });
  if (!links.length) {
    throw httpError(400, 'Create a share link first');
  }

  let alreadyApproved = true;
  let changed = false;
  for (const link of links) {
    const row = await getGuestRow(link.id, guestEmail);
    if (row?.status === 'approved') {
      continue;
    }
    alreadyApproved = false;
    changed = true;
    if (row) {
      row.status = 'approved';
      row.reviewedBy = owner;
      await row.save();
    } else {
      await DocumentShareGuest.create({
        shareId: link.id,
        guestEmail,
        status: 'approved',
        reviewedBy: owner,
      });
    }
  }

  if (!changed) {
    return { guestEmail, alreadyApproved: true };
  }

  await resolveActionableNotification(
    owner,
    `document_share:${projectId}:${normalizedPath}:${guestEmail}`,
  );

  const epoch = bumpDocumentPermissionEpoch(projectId, normalizedPath);
  publishDocumentPermissionChange(projectId, normalizedPath, {
    permissionEpoch: epoch,
    reason: 'guest_invited',
    guestEmail,
  });

  const primaryLink =
    links.find((l) => l.linkMode === 'request_edit') || links[0];
  const invitedAs = primaryLink.linkMode === 'view_only' ? 'view' : 'edit';
  void notifyDocumentShareInvited(
    ownerEmail,
    projectId,
    normalizedPath,
    guestEmail,
    primaryLink.token,
    primaryLink.linkMode,
    invitedAs,
  );

  return { guestEmail, alreadyApproved: false };
}

export async function revokeDocumentShareGuest(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  guestEmail: string,
): Promise<void> {
  await assertShareLinkOwner(projectId, ownerEmail);
  const links = await DocumentShareLink.findAll({
    where: { projectId, filePath: filePath.trim() },
  });
  const email = normalizeEmail(guestEmail);
  let revoked = false;
  for (const link of links) {
    const row = await getGuestRow(link.id, email);
    if (row && row.status === 'approved') {
      row.status = 'revoked';
      row.reviewedBy = normalizeEmail(ownerEmail);
      await row.save();
      revoked = true;
    }
  }
  if (!revoked) {
    throw httpError(404, 'Approved guest not found');
  }
  const epoch = bumpDocumentPermissionEpoch(projectId, filePath);
  publishDocumentPermissionChange(projectId, filePath, {
    permissionEpoch: epoch,
    reason: 'guest_revoked',
    guestEmail,
  });
  void notifyDocumentShareRevoked(ownerEmail, projectId, filePath, guestEmail);
}

/** Email whose sandbox stores the file bytes (project owner for shared projects). */
export async function resolveDocumentStorageOwnerEmail(
  projectId: number,
  email: string,
  shareToken?: string,
): Promise<string> {
  // Default project (id=0): each user owns their own copy. Share guests read
  // from the link owner's sandbox.
  if (Number(projectId) === 0) {
    const token = (shareToken || '').trim();
    if (token) {
      const link = await getShareLinkByToken(token);
      if (!link || link.projectId !== projectId) {
        throw httpError(404, 'Document not found');
      }
      return normalizeEmail(link.ownerEmail);
    }
    return normalizeEmail(email);
  }
  const access = await getProjectAccess(projectId, email);
  if (access) {
    return normalizeEmail(access.ownerEmail);
  }
  const token = (shareToken || '').trim();
  const link = token ? await getShareLinkByToken(token) : null;
  if (!link || link.projectId !== projectId) {
    throw httpError(404, 'Document not found');
  }
  return normalizeEmail(link.ownerEmail);
}

export async function listApprovedDocumentShareGuests(
  ownerEmail: string,
  projectId: number,
  filePath: string,
) {
  await assertShareLinkOwner(projectId, ownerEmail);
  const links = await DocumentShareLink.findAll({
    where: { projectId, filePath: filePath.trim() },
  });
  const ids = links.map((l) => l.id);
  if (!ids.length) return [];
  const rows = await DocumentShareGuest.findAll({
    where: { shareId: { [Op.in]: ids }, status: 'approved' },
    order: [['updatedAt', 'DESC']],
  });
  return dedupeGuestEmails(
    rows.map((r) => ({
      guestEmail: r.guestEmail,
      reviewedBy: r.reviewedBy,
      updatedAt: r.updatedAt,
    })),
  );
}

/** Disable all share links for a file path (delete / move). */
export async function invalidateDocumentShareForFilePath(
  projectId: number,
  filePath: string,
): Promise<void> {
  const normalized = filePath.trim();
  const links = await DocumentShareLink.findAll({
    where: { projectId, filePath: normalized, enabled: true },
  });
  if (!links.length) return;

  const linkIds = links.map((l) => l.id);
  for (const link of links) {
    link.enabled = false;
    await link.save();
  }
  await DocumentShareGuest.update(
    { status: 'revoked' },
    { where: { shareId: { [Op.in]: linkIds }, status: 'approved' } },
  );
  const epoch = bumpDocumentPermissionEpoch(projectId, normalized);
  publishDocumentPermissionChange(projectId, normalized, {
    permissionEpoch: epoch,
    reason: 'link_disabled',
  });
}

export async function countPendingDocumentShareRequestsForProject(
  ownerEmail: string,
  projectId: number,
): Promise<number> {
  await assertShareLinkOwner(projectId, ownerEmail);
  const links = await DocumentShareLink.findAll({
    where: { projectId, ownerEmail: normalizeEmail(ownerEmail), enabled: true },
  });
  const ids = links.map((l) => l.id);
  if (!ids.length) return 0;
  return DocumentShareGuest.count({
    where: { shareId: { [Op.in]: ids }, status: 'pending' },
  });
}

/** Filesystem root for OO file fetch (owner sandbox for share guests). */
export async function resolveDocumentSandboxRoot(
  projectId: number,
  email: string,
  shareToken?: string,
): Promise<string> {
  // Default project (id=0): resolve to the requester's own sandbox default dir.
  // Share guests read from the link owner's sandbox.
  if (Number(projectId) === 0) {
    const token = (shareToken || '').trim();
    if (token) {
      const link = await getShareLinkByToken(token);
      if (!link || link.projectId !== projectId) {
        throw httpError(404, 'Document not found');
      }
      return resolveProjectRootForUser(0, link.ownerEmail);
    }
    return resolveProjectRootForUser(0, email);
  }
  const access = await getProjectAccess(projectId, email);
  if (access) {
    return resolveProjectRootForUser(projectId, email);
  }
  const token = (shareToken || '').trim();
  if (!token) {
    throw httpError(404, 'Document not found');
  }
  const link = await getShareLinkByToken(token);
  if (!link || link.projectId !== projectId) {
    throw httpError(404, 'Document not found');
  }
  return resolveProjectRootForUser(projectId, link.ownerEmail);
}

/**
 * Canonical projectId/filePath for document thread routes.
 * Clients (OnlyOffice plugin panel) sometimes send basename-only paths while
 * share links store a project-relative path — keep everyone on the same key.
 */
export async function normalizeDocumentThreadScope(
  projectId: number,
  filePath: string,
  shareToken?: string,
): Promise<{ projectId: number; filePath: string }> {
  const fp = filePath.trim();
  const token = (shareToken || '').trim();
  if (!token) {
    return { projectId, filePath: fp };
  }
  const link = await getShareLinkByToken(token);
  if (!link) {
    return { projectId, filePath: fp };
  }
  if (
    !fp
    || link.filePath === fp
    || path.basename(link.filePath) === fp
    || path.basename(link.filePath) === path.basename(fp)
  ) {
    return { projectId: link.projectId, filePath: link.filePath };
  }
  return { projectId, filePath: fp };
}

/** Project member or valid share guest with view permission. */
export async function assertDocumentFileCapabilities(
  projectId: number,
  filePath: string,
  email: string,
  need: 'view' | 'edit' | 'chat' | 'agent',
  shareToken?: string,
): Promise<DocumentCapabilities> {
  const caps = await resolveDocumentCapabilities({
    projectId,
    filePath,
    email,
    shareToken,
  });
  const ok =
    (need === 'view' && caps.canView) ||
    (need === 'edit' && caps.canEdit) ||
    (need === 'chat' && caps.canChat) ||
    (need === 'agent' && caps.canAgent);
  if (!ok) {
    throw httpError(need === 'view' ? 404 : 403, 'Forbidden');
  }
  return caps;
}
