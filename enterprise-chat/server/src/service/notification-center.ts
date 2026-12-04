import path from 'path';
import { Op } from 'sequelize';
import Project from '../models/projects';
import ProjectAccessRequest from '../models/project_access_requests';
import DocumentShareLink from '../models/document_share_links';
import DocumentShareGuest from '../models/document_share_guests';
import UserNotification, {
  UserNotificationActionStatus,
  UserNotificationType,
} from '../models/user_notifications';
import { listProjectsForUser } from './project-access';
import { scheduleDelivery } from './notification-dispatcher';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function fileBaseName(filePath: string): string {
  const base = path.basename(filePath.trim());
  return base || filePath;
}

export interface InboxItemDto {
  id: number;
  type: UserNotificationType;
  createdAt: string;
  projectId: number | null;
  projectName: string | null;
  title: string;
  summary: string;
  actorEmail: string | null;
  message: string | null;
  actionRequired: boolean;
  actionStatus: UserNotificationActionStatus;
  read: boolean;
  payload: Record<string, unknown>;
}

function rowToDto(row: UserNotification): InboxItemDto {
  const payload = (row.payload || {}) as Record<string, unknown>;
  return {
    id: row.id,
    type: row.type,
    createdAt: row.createdAt?.toISOString() || new Date().toISOString(),
    projectId: row.projectId,
    projectName: row.projectName,
    title: row.title,
    summary: row.summary,
    actorEmail: row.actorEmail,
    message: typeof payload.message === 'string' ? payload.message : null,
    actionRequired: row.actionRequired,
    actionStatus: row.actionStatus,
    read: row.readAt != null,
    payload,
  };
}

async function getProjectName(projectId: number): Promise<string> {
  const project = await Project.findByPk(projectId);
  return project?.name || `Project ${projectId}`;
}

export async function upsertActionableNotification(input: {
  recipientEmail: string;
  type: UserNotificationType;
  dedupeKey: string;
  projectId: number;
  projectName?: string;
  title: string;
  summary: string;
  actorEmail?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  const recipient = normalizeEmail(input.recipientEmail);
  const projectName = input.projectName || (await getProjectName(input.projectId));
  const existing = await UserNotification.findOne({
    where: { recipientEmail: recipient, dedupeKey: input.dedupeKey },
  });
  const payload = input.payload || {};
  if (existing) {
    await existing.update({
      type: input.type,
      projectId: input.projectId,
      projectName,
      title: input.title,
      summary: input.summary,
      actorEmail: input.actorEmail ? normalizeEmail(input.actorEmail) : null,
      payload,
      actionRequired: true,
      actionStatus: 'open',
      readAt: null,
    });
    return;
  }
  await UserNotification.create({
    recipientEmail: recipient,
    type: input.type,
    dedupeKey: input.dedupeKey,
    projectId: input.projectId,
    projectName,
    title: input.title,
    summary: input.summary,
    actorEmail: input.actorEmail ? normalizeEmail(input.actorEmail) : null,
    payload,
    actionRequired: true,
    actionStatus: 'open',
    readAt: null,
  });
}

export async function resolveActionableNotification(
  recipientEmail: string,
  dedupeKey: string,
): Promise<void> {
  const recipient = normalizeEmail(recipientEmail);
  const row = await UserNotification.findOne({
    where: { recipientEmail: recipient, dedupeKey, actionStatus: 'open' },
  });
  if (row) {
    await row.update({ actionStatus: 'resolved', readAt: row.readAt || new Date() });
  }
}

export async function pushInfoNotification(input: {
  recipientEmail: string;
  type: UserNotificationType;
  projectId?: number | null;
  projectName?: string;
  title: string;
  summary: string;
  actorEmail?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  const recipient = normalizeEmail(input.recipientEmail);
  let projectName = input.projectName || null;
  if (input.projectId != null && !projectName) {
    projectName = await getProjectName(input.projectId);
  }
  await UserNotification.create({
    recipientEmail: recipient,
    type: input.type,
    dedupeKey: null,
    projectId: input.projectId ?? null,
    projectName,
    title: input.title,
    summary: input.summary,
    actorEmail: input.actorEmail ? normalizeEmail(input.actorEmail) : null,
    payload: input.payload || {},
    actionRequired: false,
    actionStatus: 'none',
    readAt: null,
  });
}

/** Backfill / reconcile open actionable rows from source tables (idempotent). */
export async function syncPendingNotificationsForUser(userEmail: string): Promise<void> {
  const email = normalizeEmail(userEmail);
  const projects = await listProjectsForUser(email);
  const owned = projects.filter((p) => p.accessRole === 'owner');

  for (const proj of owned) {
    const projectId = Number(proj.id);
    const projectName = String(proj.name || '');
    let accessRows: InstanceType<typeof ProjectAccessRequest>[] = [];
    try {
      accessRows = await ProjectAccessRequest.findAll({
        where: { projectId, status: 'pending' },
      });
    } catch {
      accessRows = [];
    }
    for (const row of accessRows) {
      const requester = normalizeEmail(row.requesterEmail);
      const dedupeKey = `project_access:${projectId}:${requester}`;
      await upsertActionableNotification({
        recipientEmail: email,
        type: 'project_access_request',
        dedupeKey,
        projectId,
        projectName,
        title: '项目加入申请',
        summary: `${requester} 申请加入项目「${projectName}」（${row.requestedRole}）`,
        actorEmail: requester,
        payload: {
          requesterEmail: requester,
          requestedRole: row.requestedRole,
          message: row.message,
        },
      });
    }
  }

  for (const proj of owned) {
    const projectId = Number(proj.id);
    const projectName = String(proj.name || '');
    const links = await DocumentShareLink.findAll({
      where: { projectId, ownerEmail: email, enabled: true },
    });
    if (!links.length) continue;
    const linkIds = links.map((l) => l.id);
    const linkById = new Map(links.map((l) => [l.id, l]));
    const guests = await DocumentShareGuest.findAll({
      where: { shareId: { [Op.in]: linkIds }, status: 'pending' },
    });
    for (const guest of guests) {
      const link = linkById.get(guest.shareId);
      if (!link) continue;
      const requester = normalizeEmail(guest.guestEmail);
      const filePath = link.filePath;
      const fileName = fileBaseName(filePath);
      const dedupeKey = `document_share:${projectId}:${filePath}:${requester}`;
      await upsertActionableNotification({
        recipientEmail: email,
        type: 'document_share_request',
        dedupeKey,
        projectId,
        projectName,
        title: '文档权限申请',
        summary: `${requester} 申请编辑「${fileName}」`,
        actorEmail: requester,
        payload: {
          requesterEmail: requester,
          filePath,
          fileName,
          message: guest.message,
          shareToken: link.token,
        },
      });
    }
  }

  const openRows = await UserNotification.findAll({
    where: {
      recipientEmail: email,
      actionRequired: true,
      actionStatus: 'open',
    },
  });
  for (const row of openRows) {
    if (!row.dedupeKey) continue;
    if (row.type === 'project_access_request') {
      const payload = row.payload as { requesterEmail?: string };
      const requester = payload.requesterEmail ? normalizeEmail(payload.requesterEmail) : '';
      if (!row.projectId || !requester) continue;
      const still = await ProjectAccessRequest.findOne({
        where: { projectId: row.projectId, requesterEmail: requester, status: 'pending' },
      });
      if (!still) {
        await row.update({ actionStatus: 'resolved' });
      }
    } else if (row.type === 'document_share_request') {
      const payload = row.payload as { requesterEmail?: string; filePath?: string };
      const requester = payload.requesterEmail ? normalizeEmail(payload.requesterEmail) : '';
      const filePath = payload.filePath?.trim() || '';
      if (!row.projectId || !requester || !filePath) continue;
      const links = await DocumentShareLink.findAll({
        where: { projectId: row.projectId, filePath },
      });
      const ids = links.map((l) => l.id);
      if (!ids.length) {
        await row.update({ actionStatus: 'resolved' });
        continue;
      }
      const still = await DocumentShareGuest.findOne({
        where: { shareId: { [Op.in]: ids }, guestEmail: requester, status: 'pending' },
      });
      if (!still) {
        await row.update({ actionStatus: 'resolved' });
      }
    }
  }
}

export async function listNotificationInbox(
  userEmail: string,
  options: {
    filter?: 'pending' | 'all';
    limit?: number;
    offset?: number;
    projectId?: number;
    type?: UserNotificationType;
  } = {},
): Promise<{ items: InboxItemDto[]; total: number; actionableCount: number; unreadCount: number }> {
  const email = normalizeEmail(userEmail);
  await syncPendingNotificationsForUser(email);

  const filter = options.filter || 'all';
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
  const offset = Math.max(options.offset ?? 0, 0);

  const where: Record<string, unknown> = { recipientEmail: email };
  if (filter === 'pending') {
    where.actionRequired = true;
    where.actionStatus = 'open';
  }
  if (options.projectId != null && Number.isFinite(options.projectId)) {
    where.projectId = options.projectId;
  }
  if (options.type) {
    where.type = options.type;
  }

  const { rows, count } = await UserNotification.findAndCountAll({
    where,
    order: [['createdAt', 'DESC']],
    limit,
    offset,
  });

  const actionableCount = await UserNotification.count({
    where: { recipientEmail: email, actionRequired: true, actionStatus: 'open' },
  });
  const unreadCount = await UserNotification.count({
    where: { recipientEmail: email, readAt: null },
  });

  return {
    items: rows.map(rowToDto),
    total: count,
    actionableCount,
    unreadCount,
  };
}

export async function getNotificationActionableCount(
  userEmail: string,
  options?: { projectId?: number; type?: UserNotificationType },
): Promise<number> {
  const email = normalizeEmail(userEmail);
  await syncPendingNotificationsForUser(email);
  const where: Record<string, unknown> = {
    recipientEmail: email,
    actionRequired: true,
    actionStatus: 'open',
  };
  if (options?.projectId != null && Number.isFinite(options.projectId)) {
    where.projectId = options.projectId;
  }
  if (options?.type) {
    where.type = options.type;
  }
  return UserNotification.count({ where });
}

export async function markNotificationRead(userEmail: string, id: number): Promise<void> {
  const email = normalizeEmail(userEmail);
  const row = await UserNotification.findOne({ where: { id, recipientEmail: email } });
  if (row && !row.readAt) {
    await row.update({ readAt: new Date() });
  }
}

export async function markAllNotificationsRead(userEmail: string): Promise<void> {
  const email = normalizeEmail(userEmail);
  await UserNotification.update(
    { readAt: new Date() },
    { where: { recipientEmail: email, readAt: null } },
  );
}

// ─── Event hooks (called from project / document-share services) ───

export async function notifyProjectAccessRequested(
  ownerEmail: string,
  projectId: number,
  requesterEmail: string,
  requestedRole: string,
  message: string | null,
): Promise<void> {
  const owner = normalizeEmail(ownerEmail);
  const requester = normalizeEmail(requesterEmail);
  const projectName = await getProjectName(projectId);
  await upsertActionableNotification({
    recipientEmail: owner,
    type: 'project_access_request',
    dedupeKey: `project_access:${projectId}:${requester}`,
    projectId,
    projectName,
    title: '项目加入申请',
    summary: `${requester} 申请加入项目「${projectName}」（${requestedRole}）`,
    actorEmail: requester,
    payload: { requesterEmail: requester, requestedRole, message },
  });
}

export async function notifyProjectAccessReviewed(
  ownerEmail: string,
  projectId: number,
  requesterEmail: string,
  approved: boolean,
  role?: string,
): Promise<void> {
  const requester = normalizeEmail(requesterEmail);
  const owner = normalizeEmail(ownerEmail);
  const projectName = await getProjectName(projectId);
  await resolveActionableNotification(owner, `project_access:${projectId}:${requester}`);
  await pushInfoNotification({
    recipientEmail: requester,
    type: approved ? 'project_access_approved' : 'project_access_rejected',
    projectId,
    projectName,
    title: approved ? '项目加入已通过' : '项目加入未通过',
    summary: approved
      ? `您已获得项目「${projectName}」的${role || '成员'}权限`
      : `项目「${projectName}」的所有者拒绝了您的加入申请`,
    actorEmail: owner,
    payload: { projectId, requestedRole: role, approved },
  });
}

export async function notifyDocumentShareRequested(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  requesterEmail: string,
  message: string | null,
  shareToken: string,
): Promise<void> {
  const owner = normalizeEmail(ownerEmail);
  const requester = normalizeEmail(requesterEmail);
  const projectName = await getProjectName(projectId);
  const fileName = fileBaseName(filePath);
  await upsertActionableNotification({
    recipientEmail: owner,
    type: 'document_share_request',
    dedupeKey: `document_share:${projectId}:${filePath.trim()}:${requester}`,
    projectId,
    projectName,
    title: '文档权限申请',
    summary: `${requester} 申请编辑「${fileName}」`,
    actorEmail: requester,
    payload: {
      requesterEmail: requester,
      filePath: filePath.trim(),
      fileName,
      message,
      shareToken,
    },
  });
}

export async function notifyDocumentShareReviewed(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  requesterEmail: string,
  approved: boolean,
  shareToken?: string,
): Promise<void> {
  const owner = normalizeEmail(ownerEmail);
  const requester = normalizeEmail(requesterEmail);
  const projectName = await getProjectName(projectId);
  const fileName = fileBaseName(filePath);
  const fp = filePath.trim();
  await resolveActionableNotification(owner, `document_share:${projectId}:${fp}:${requester}`);
  await pushInfoNotification({
    recipientEmail: requester,
    type: approved ? 'document_share_approved' : 'document_share_rejected',
    projectId,
    projectName,
    title: approved ? '文档权限已通过' : '文档权限未通过',
    summary: approved
      ? `您已获得「${fileName}」的编辑与文档讨论权限`
      : `「${fileName}」的编辑权限申请未通过`,
    actorEmail: owner,
    payload: { projectId, filePath: fp, fileName, shareToken: shareToken || null, approved },
  });
}

export async function notifyDocumentShareRevoked(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  guestEmail: string,
): Promise<void> {
  const guest = normalizeEmail(guestEmail);
  const owner = normalizeEmail(ownerEmail);
  const projectName = await getProjectName(projectId);
  const fileName = fileBaseName(filePath);
  await pushInfoNotification({
    recipientEmail: guest,
    type: 'document_share_revoked',
    projectId,
    projectName,
    title: '文档权限已撤销',
    summary: `所有者已撤销您对「${fileName}」的编辑权限`,
    actorEmail: owner,
    payload: { projectId, filePath: filePath.trim(), fileName },
  });
}

export async function notifyDocumentShareInvited(
  ownerEmail: string,
  projectId: number,
  filePath: string,
  guestEmail: string,
  shareToken: string,
  linkMode: 'view_only' | 'request_edit',
  invitedAs: 'edit' | 'view',
): Promise<void> {
  const owner = normalizeEmail(ownerEmail);
  const guest = normalizeEmail(guestEmail);
  const projectName = await getProjectName(projectId);
  const fileName = fileBaseName(filePath);
  const fp = filePath.trim();
  const permissionLabel = invitedAs === 'edit' ? '编辑' : '查看';

  const row = await UserNotification.create({
    recipientEmail: guest,
    type: 'document_share_invited',
    dedupeKey: null,
    projectId,
    projectName,
    title: '文档协作邀请',
    summary: `${owner} 邀请您${permissionLabel}「${fileName}」`,
    actorEmail: owner,
    payload: {
      projectId,
      filePath: fp,
      fileName,
      shareToken,
      linkMode,
      invitedAs,
    },
    actionRequired: false,
    actionStatus: 'none',
    readAt: null,
  });

  await scheduleDelivery({
    channel: 'email',
    recipientEmail: guest,
    notificationId: row.id,
    delayMs: 0,
    detail: {
      kind: 'share_invite',
      projectId,
      filePath: fp,
      fileName,
      shareToken,
      linkMode,
      invitedAs,
      ownerEmail: owner,
    },
  });
}
