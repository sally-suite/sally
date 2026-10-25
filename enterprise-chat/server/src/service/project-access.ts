import { Op } from 'sequelize';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import Project, { ProjectModel } from '../models/projects';
import ProjectMember, { ProjectMemberRole } from '../models/project_members';
import ProjectAccessRequest, {
  ProjectAccessRequestModel,
} from '../models/project_access_requests';
import {
  notifyProjectAccessRequested,
  notifyProjectAccessReviewed,
} from './notification-center';
import User from '../models/users';
import {
  getUserSandboxRoot,
  httpError,
  isSubPath,
} from '../utils/sandbox';
import sequelize from '../models/db';

export type ProjectAccessRole = 'owner' | ProjectMemberRole;

export interface ProjectAccess {
  project: ProjectModel;
  role: ProjectAccessRole;
  ownerEmail: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Load project by id and verify the user is owner or invited member.
 */
export async function getProjectAccess(
  projectId: number,
  userEmail: string,
): Promise<ProjectAccess | null> {
  if (!Number.isFinite(projectId) || projectId <= 0) {
    return null;
  }
  const email = normalizeEmail(userEmail);
  const project = await Project.findByPk(projectId);
  if (!project) {
    return null;
  }
  const ownerEmail = normalizeEmail(project.email);
  if (ownerEmail === email) {
    return { project, role: 'owner', ownerEmail: project.email };
  }
  const member = await ProjectMember.findOne({
    where: { projectId, memberEmail: email },
  });
  if (!member) {
    return null;
  }
  return {
    project,
    role: (member.role as ProjectMemberRole) || 'editor',
    ownerEmail: project.email,
  };
}

export async function assertProjectAccess(
  projectId: number,
  userEmail: string,
  minRole: 'viewer' | 'editor' | 'owner' = 'viewer',
): Promise<ProjectAccess> {
  const access = await getProjectAccess(projectId, userEmail);
  if (!access) {
    throw httpError(404, 'Project not found');
  }
  const rank: Record<ProjectAccessRole, number> = {
    viewer: 1,
    editor: 2,
    owner: 3,
  };
  const need = minRole === 'owner' ? 3 : minRole === 'editor' ? 2 : 1;
  if (rank[access.role] < need) {
    throw httpError(403, 'Insufficient project permission');
  }
  return access;
}

/**
 * Resolve filesystem root for a project the user may access (owner path, shared).
 */
export async function resolveProjectRootForUser(
  projectId: number,
  email: string,
): Promise<string> {
  const sandboxRoot = await getUserSandboxRoot(email);

  if (Number(projectId) === 0) {
    const root = path.join(sandboxRoot, 'default');
    await fsp.mkdir(root, { recursive: true });
    return root;
  }

  const access = await assertProjectAccess(projectId, email, 'viewer');
  const project = access.project;
  if (!project.path) {
    throw httpError(400, 'Project has no local storage path configured');
  }

  const resolved = path.resolve(project.path);
  const ownerSandbox = await getUserSandboxRoot(access.ownerEmail);
  if (!isSubPath(ownerSandbox, resolved)) {
    throw httpError(403, 'Project path is outside the owner sandbox');
  }

  try {
    const real = fs.realpathSync(resolved);
    if (!isSubPath(ownerSandbox, real)) {
      throw httpError(403, 'Project path escapes the owner sandbox via symlink');
    }
  } catch (err: any) {
    if (err?.statusCode) throw err;
  }

  await fsp.mkdir(resolved, { recursive: true });
  return resolved;
}

export function canEditProjectFiles(role: ProjectAccessRole): boolean {
  return role === 'owner' || role === 'editor';
}

export async function listProjectsForUser(userEmail: string): Promise<any[]> {
  const email = normalizeEmail(userEmail);
  const owned = await Project.findAll({
    where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), email),
    order: [['createdAt', 'DESC']],
  });
  let memberships: Awaited<ReturnType<typeof ProjectMember.findAll>> = [];
  try {
    memberships = await ProjectMember.findAll({
      where: { memberEmail: email },
    });
  } catch (err: any) {
    // Hot-deploy without migrate-bundle update: table may be missing; still list owned projects.
    const msg = String(err?.parent?.message || err?.message || '');
    if (!msg.includes('project_members')) {
      throw err;
    }
    console.warn('[project-access] project_members unavailable, returning owned projects only');
  }
  const memberProjectIds = memberships.map((m) => m.projectId);
  const shared =
    memberProjectIds.length > 0
      ? await Project.findAll({ where: { id: { [Op.in]: memberProjectIds } } })
      : [];
  const roleByProjectId = new Map(
    memberships.map((m) => [m.projectId, m.role as ProjectMemberRole]),
  );

  const ownedRows = owned.map((p) => {
    const json = p.toJSON();
    return { ...json, accessRole: 'owner', ownerEmail: p.email, shared: false };
  });
  const ownedIds = new Set(owned.map((p) => p.id));
  const sharedRows = shared
    .filter((p) => !ownedIds.has(p.id))
    .map((p) => {
      const json = p.toJSON();
      return {
        ...json,
        accessRole: roleByProjectId.get(p.id) || 'editor',
        ownerEmail: p.email,
        shared: true,
      };
    });

  return [...ownedRows, ...sharedRows].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
  );
}

export async function addProjectMember(
  ownerEmail: string,
  projectId: number,
  memberEmail: string,
  role: ProjectMemberRole = 'editor',
): Promise<ProjectMemberModel> {
  await assertProjectAccess(projectId, ownerEmail, 'owner');
  const normalizedMember = normalizeEmail(memberEmail);
  if (normalizedMember === normalizeEmail(ownerEmail)) {
    throw httpError(400, 'Cannot invite the project owner');
  }
  const user = await User.findOne({ where: { email: { [Op.iLike]: normalizedMember } } });
  if (!user) {
    throw httpError(404, 'User not found — they must register first');
  }
  const existing = await ProjectMember.findOne({
    where: { projectId, memberEmail: normalizedMember },
  });
  if (existing) {
    await existing.update({ role, invitedBy: ownerEmail });
    return existing;
  }
  return ProjectMember.create({
    projectId,
    memberEmail: normalizedMember,
    role,
    invitedBy: ownerEmail,
  });
}

export async function removeProjectMember(
  ownerEmail: string,
  projectId: number,
  memberEmail: string,
): Promise<boolean> {
  await assertProjectAccess(projectId, ownerEmail, 'owner');
  const deleted = await ProjectMember.destroy({
    where: { projectId, memberEmail: normalizeEmail(memberEmail) },
  });
  return deleted > 0;
}

export async function listProjectMembers(
  requesterEmail: string,
  projectId: number,
): Promise<{ email: string; role: string; invitedBy: string }[]> {
  const access = await assertProjectAccess(projectId, requesterEmail, 'viewer');
  const members = await ProjectMember.findAll({ where: { projectId } });
  const rows = members.map((m) => ({
    email: m.memberEmail,
    role: m.role,
    invitedBy: m.invitedBy,
  }));
  rows.unshift({
    email: access.ownerEmail,
    role: 'owner',
    invitedBy: access.ownerEmail,
  });
  return rows;
}

export type ProjectShareAccessState =
  | 'owner'
  | 'member'
  | 'pending'
  | 'none';

export interface ProjectSharePreview {
  projectId: number;
  name: string;
  ownerEmail: string;
  access: ProjectShareAccessState;
  pendingRole?: ProjectMemberRole;
}

/**
 * Share-link preview for a logged-in user (project must exist).
 */
export async function getProjectSharePreview(
  projectId: number,
  userEmail: string,
): Promise<ProjectSharePreview> {
  if (!Number.isFinite(projectId) || projectId <= 0) {
    throw httpError(400, 'Invalid project');
  }
  const project = await Project.findByPk(projectId);
  if (!project) {
    throw httpError(404, 'Project not found');
  }
  const access = await getProjectAccess(projectId, userEmail);
  if (access?.role === 'owner') {
    return {
      projectId,
      name: project.name,
      ownerEmail: project.email,
      access: 'owner',
    };
  }
  if (access) {
    return {
      projectId,
      name: project.name,
      ownerEmail: project.email,
      access: 'member',
    };
  }
  let pending: Awaited<ReturnType<typeof ProjectAccessRequest.findOne>> = null;
  try {
    pending = await ProjectAccessRequest.findOne({
      where: {
        projectId,
        requesterEmail: normalizeEmail(userEmail),
        status: 'pending',
      },
    });
  } catch (err: any) {
    const msg = String(err?.parent?.message || err?.message || '');
    if (!msg.includes('project_access_requests')) {
      throw err;
    }
  }
  if (pending) {
    return {
      projectId,
      name: project.name,
      ownerEmail: project.email,
      access: 'pending',
      pendingRole: pending.requestedRole as ProjectMemberRole,
    };
  }
  return {
    projectId,
    name: project.name,
    ownerEmail: project.email,
    access: 'none',
  };
}

export async function requestProjectAccess(
  userEmail: string,
  projectId: number,
  requestedRole: ProjectMemberRole = 'editor',
  message?: string,
): Promise<ProjectAccessRequestModel> {
  const project = await Project.findByPk(projectId);
  if (!project) {
    throw httpError(404, 'Project not found');
  }
  const email = normalizeEmail(userEmail);
  if (normalizeEmail(project.email) === email) {
    throw httpError(400, 'You already own this project');
  }
  const existingAccess = await getProjectAccess(projectId, userEmail);
  if (existingAccess) {
    throw httpError(400, 'You already have access to this project');
  }
  const role = requestedRole === 'viewer' ? 'viewer' : 'editor';
  const trimmedMessage = message?.trim() || null;

  let row: Awaited<ReturnType<typeof ProjectAccessRequest.findOne>>;
  try {
    row = await ProjectAccessRequest.findOne({
      where: { projectId, requesterEmail: email },
    });
  } catch (err: any) {
    const msg = String(err?.parent?.message || err?.message || '');
    if (msg.includes('project_access_requests')) {
      throw httpError(503, 'Access requests are not available yet — run database migration');
    }
    throw err;
  }

  const ownerEmail = normalizeEmail(project.email);

  if (row) {
    if (row.status === 'pending') {
      await row.update({ requestedRole: role, message: trimmedMessage });
      void notifyProjectAccessRequested(ownerEmail, projectId, email, role, trimmedMessage);
      return row;
    }
    if (row.status === 'approved') {
      throw httpError(400, 'You already have access to this project');
    }
    await row.update({
      status: 'pending',
      requestedRole: role,
      message: trimmedMessage,
      reviewedBy: null,
    });
    void notifyProjectAccessRequested(ownerEmail, projectId, email, role, trimmedMessage);
    return row;
  }

  const created = await ProjectAccessRequest.create({
    projectId,
    requesterEmail: email,
    requestedRole: role,
    status: 'pending',
    message: trimmedMessage,
    reviewedBy: null,
  });
  void notifyProjectAccessRequested(ownerEmail, projectId, email, role, trimmedMessage);
  return created;
}

export async function listPendingAccessRequests(
  ownerEmail: string,
  projectId: number,
): Promise<
  {
    requesterEmail: string;
    requestedRole: string;
    message: string | null;
    createdAt: Date | undefined;
  }[]
> {
  await assertProjectAccess(projectId, ownerEmail, 'owner');
  try {
    const rows = await ProjectAccessRequest.findAll({
      where: { projectId, status: 'pending' },
      order: [['createdAt', 'ASC']],
    });
    return rows.map((r) => ({
      requesterEmail: r.requesterEmail,
      requestedRole: r.requestedRole,
      message: r.message,
      createdAt: r.createdAt,
    }));
  } catch (err: any) {
    const msg = String(err?.parent?.message || err?.message || '');
    if (msg.includes('project_access_requests')) {
      return [];
    }
    throw err;
  }
}

export async function approveProjectAccessRequest(
  ownerEmail: string,
  projectId: number,
  requesterEmail: string,
  role?: ProjectMemberRole,
): Promise<void> {
  await assertProjectAccess(projectId, ownerEmail, 'owner');
  const normalized = normalizeEmail(requesterEmail);
  const row = await ProjectAccessRequest.findOne({
    where: { projectId, requesterEmail: normalized, status: 'pending' },
  });
  if (!row) {
    throw httpError(404, 'Pending request not found');
  }
  const grantRole = role || (row.requestedRole as ProjectMemberRole) || 'editor';
  await addProjectMember(ownerEmail, projectId, normalized, grantRole);
  await row.update({ status: 'approved', reviewedBy: ownerEmail });
  void notifyProjectAccessReviewed(ownerEmail, projectId, normalized, true, grantRole);
}

export async function rejectProjectAccessRequest(
  ownerEmail: string,
  projectId: number,
  requesterEmail: string,
): Promise<void> {
  await assertProjectAccess(projectId, ownerEmail, 'owner');
  const normalized = normalizeEmail(requesterEmail);
  const row = await ProjectAccessRequest.findOne({
    where: { projectId, requesterEmail: normalized, status: 'pending' },
  });
  if (!row) {
    throw httpError(404, 'Pending request not found');
  }
  await row.update({ status: 'rejected', reviewedBy: ownerEmail });
  void notifyProjectAccessReviewed(ownerEmail, projectId, normalized, false);
}
