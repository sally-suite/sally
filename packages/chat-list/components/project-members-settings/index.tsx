import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Check, Copy, Loader2, UserCheck, UserMinus, UserX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { emitNotificationInboxChanged } from 'chat-list/utils/notification-inbox';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import DocumentShareInvitePickerEnter from 'chat-list/components/document-share-invite-picker/index';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'chat-list/components/ui/select';
import { UserContext } from 'chat-list/store/userContext';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { buildProjectShareUrl } from 'chat-list/utils/project-share';
import { copyByClipboard } from 'chat-list/utils';

export interface ProjectMemberRow {
  email: string;
  role: string;
  invitedBy?: string;
}

export interface ProjectMembersSettingsProps {
  projectId: number;
  /** From get_projects: owner | editor | viewer */
  accessRole?: string;
  ownerEmail?: string;
  shared?: boolean;
  open: boolean;
}

const ProjectMembersSettingsEnter: React.FC<ProjectMembersSettingsProps> = ({
  projectId,
  accessRole,
  ownerEmail,
  shared,
  open,
}) => {
  const { t } = useTranslation(['base']);
  const { user } = useContext(UserContext);
  const { showAlert } = useAlert();
  const [members, setMembers] = useState<ProjectMemberRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [inviting, setInviting] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<
    { requesterEmail: string; requestedRole: string; message: string | null }[]
  >([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [actingOn, setActingOn] = useState<string | null>(null);

  // accessRole from get_projects; fallback: non-shared project ⇒ current user is owner
  const isOwner =
    accessRole === 'owner' ||
    (shared !== true && accessRole !== 'editor' && accessRole !== 'viewer') ||
    (!!user?.email &&
      !!ownerEmail &&
      user.email.toLowerCase() === ownerEmail.toLowerCase());

  const roleLabel = (role: string) => {
    switch (role) {
      case 'owner':
        return t('common.role_owner', 'Owner');
      case 'editor':
        return t('common.role_editor', 'Editor');
      case 'viewer':
        return t('common.role_viewer', 'Viewer');
      default:
        return role;
    }
  };

  const loadMembers = useCallback(async () => {
    if (!projectId || projectId <= 0) return;
    setLoading(true);
    try {
      const list = await userApi.getProjectMembers(projectId);
      setMembers(Array.isArray(list) ? list : []);
    } catch (e: unknown) {
      console.warn('[project-members] load failed', e);
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const loadPendingRequests = useCallback(async () => {
    if (!projectId || projectId <= 0 || !isOwner) return;
    setLoadingRequests(true);
    try {
      const list = await userApi.getProjectAccessRequests?.(projectId);
      setPendingRequests(Array.isArray(list) ? list : []);
    } catch {
      setPendingRequests([]);
    } finally {
      setLoadingRequests(false);
    }
  }, [projectId, isOwner]);

  useEffect(() => {
    if (open && projectId > 0) {
      void loadMembers();
      if (isOwner) void loadPendingRequests();
    }
  }, [open, projectId, isOwner, loadMembers, loadPendingRequests]);

  const copyShareLink = async () => {
    // Same helper as the message copy button: falls back to execCommand when
    // navigator.clipboard is unavailable (editor iframe / non-secure context).
    const ok = await copyByClipboard(buildProjectShareUrl(projectId));
    if (ok) {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
      return;
    }
    showAlert({
      title: t('common.copy_failed', 'Copy failed'),
      description: buildProjectShareUrl(projectId),
      confirmText: t('common.got_it', 'Got it'),
    });
  };

  const onApproveRequest = async (requesterEmail: string, role: string) => {
    setActingOn(requesterEmail);
    try {
      await userApi.approveProjectAccess?.({
        projectId,
        requesterEmail,
        role: role === 'viewer' ? 'viewer' : 'editor',
      });
      emitNotificationInboxChanged();
      await loadPendingRequests();
      await loadMembers();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      showAlert({
        title: t('common.approve_failed', 'Approve failed'),
        description: message,
        confirmText: t('common.got_it', 'Got it'),
      });
    } finally {
      setActingOn(null);
    }
  };

  const onRejectRequest = async (requesterEmail: string) => {
    setActingOn(requesterEmail);
    try {
      await userApi.rejectProjectAccess?.({ projectId, requesterEmail });
      emitNotificationInboxChanged();
      await loadPendingRequests();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      showAlert({
        title: t('common.reject_failed', 'Reject failed'),
        description: message,
        confirmText: t('common.got_it', 'Got it'),
      });
    } finally {
      setActingOn(null);
    }
  };

  const mapProjectInviteError = (e: unknown): string => {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes('register') || msg.includes('User not found')) {
      return t('common.invite_must_register', 'The user must already have an account on this server.');
    }
    if (msg.includes('project owner')) {
      return msg;
    }
    return msg || t('common.invite_failed', 'Invite failed');
  };

  const onInviteMany = useCallback(
    async (emails: string[]) => {
      const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
      if (!list.length || !isOwner || inviting) return;
      setInviting(true);
      setInviteNotice(null);
      let ok = 0;
      let fail = 0;
      let lastError: unknown;
      for (const memberEmail of list) {
        try {
          await userApi.addProjectMember({
            projectId,
            memberEmail,
            role: inviteRole,
          });
          ok += 1;
        } catch (e) {
          fail += 1;
          lastError = e;
        }
      }
      emitNotificationInboxChanged();
      await loadMembers();
      if (fail === 0) {
        setInviteNotice(
          ok === 1
            ? t('enterprise.invite_success', { email: list[0], defaultValue: 'Invited {{email}}' })
            : t('enterprise.invite_success_multiple', {
                count: ok,
                defaultValue: 'Invited {{count}} people',
              }),
        );
      } else if (ok === 0) {
        showAlert({
          title: t('common.invite_failed', 'Invite failed'),
          description: mapProjectInviteError(lastError),
          confirmText: t('common.got_it', 'Got it'),
        });
      } else {
        setInviteNotice(
          t('enterprise.invite_partial_failed', {
            ok,
            fail,
            defaultValue: 'Invited {{ok}}, failed {{fail}}',
          }),
        );
      }
      if (fail === 0 || ok > 0) {
        window.setTimeout(() => setInviteNotice(null), 5000);
      }
      setInviting(false);
    },
    [inviteRole, inviting, isOwner, projectId, loadMembers, showAlert, t],
  );

  const onRemove = async (memberEmail: string) => {
    if (!isOwner || memberEmail === ownerEmail) return;
    setRemovingEmail(memberEmail);
    try {
      await userApi.removeProjectMember({ projectId, memberEmail });
      await loadMembers();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      showAlert({
        title: t('common.remove_member_failed', 'Remove failed'),
        description: message,
        confirmText: t('common.got_it', 'Got it'),
      });
    } finally {
      setRemovingEmail(null);
    }
  };

  if (!projectId || projectId <= 0) {
    return (
      <div className="space-y-2 border-t pt-4 mt-2">
        <Label className="text-sm font-medium">
          {t('common.project_members', 'Project members')}
        </Label>
        <p className="text-xs text-muted-foreground">
          {t(
            'common.members_default_project_hint',
            'The default project cannot be shared. Create a named project (Project menu → New Project), then open Project Settings here to invite collaborators.',
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 border-t pt-4 mt-2">
      <div>
        <Label className="text-sm font-medium">
          {t('common.project_members', 'Project members')}
        </Label>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t('common.project_members_desc', 'Invited users can open files and co-edit documents in this project.')}
        </p>
      </div>

      {isOwner && (
        <div className="space-y-1.5">
          <Label className="text-xs">{t('common.share_link', 'Share link')}</Label>
          <div className="flex gap-2">
            <Input readOnly value={buildProjectShareUrl(projectId)} className="h-9 text-xs" />
            <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" onClick={() => void copyShareLink()}>
              {shareCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {t('common.share_link_hint', 'Anyone with the link can sign in and request access. You approve requests below.')}
          </p>
        </div>
      )}

      {isOwner && (loadingRequests || pendingRequests.length > 0) && (
        <div className="space-y-2">
          <Label className="text-xs">{t('common.pending_access_requests', 'Pending access requests')}</Label>
          {loadingRequests ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : (
            <ul className="rounded-md border dark:border-border divide-y dark:divide-border max-h-32 overflow-y-auto">
              {pendingRequests.map((req) => (
                <li key={req.requesterEmail} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{req.requesterEmail}</div>
                    <div className="text-[10px] text-muted-foreground uppercase">{roleLabel(req.requestedRole)}</div>
                    {req.message && (
                      <div className="text-[10px] text-muted-foreground truncate">{req.message}</div>
                    )}
                  </div>
                  <div className="flex gap-0.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-green-600"
                      disabled={actingOn === req.requesterEmail}
                      title={t('common.approve', 'Approve')}
                      onClick={() => void onApproveRequest(req.requesterEmail, req.requestedRole)}
                    >
                      {actingOn === req.requesterEmail ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserCheck className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-red-500"
                      disabled={actingOn === req.requesterEmail}
                      title={t('common.reject', 'Reject')}
                      onClick={() => void onRejectRequest(req.requesterEmail)}
                    >
                      <UserX className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t('common.loading', 'Loading…')}
        </div>
      ) : (
        <ul className="max-h-40 overflow-y-auto rounded-md border dark:border-border divide-y dark:divide-border">
          {members.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              {t('common.no_members', 'No members yet')}
            </li>
          ) : (
            members.map((m) => (
              <li
                key={m.email}
                className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{m.email}</div>
                  <div className="text-[10px] text-muted-foreground uppercase">{roleLabel(m.role)}</div>
                </div>
                {isOwner && m.role !== 'owner' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-red-500 shrink-0"
                    disabled={removingEmail === m.email}
                    onClick={() => onRemove(m.email)}
                    title={t('common.remove_member', 'Remove member')}
                  >
                    {removingEmail === m.email ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserMinus className="h-4 w-4" />
                    )}
                  </Button>
                )}
              </li>
            ))
          )}
        </ul>
      )}

      {isOwner ? (
        <div
          className="space-y-2"
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') ev.stopPropagation();
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs">{t('common.invite_by_email', 'Invite by email')}</Label>
            <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as 'editor' | 'viewer')}>
              <SelectTrigger className="w-[100px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="editor">{t('common.role_editor', 'Editor')}</SelectItem>
                <SelectItem value="viewer">{t('common.role_viewer', 'Viewer')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DocumentShareInvitePickerEnter
            busy={inviting || loading}
            excludeEmails={[
              ...members.map((m) => m.email),
              ...(ownerEmail ? [ownerEmail] : []),
              ...pendingRequests.map((r) => r.requesterEmail),
            ]}
            onInvite={onInviteMany}
          />
          {inviteNotice && (
            <p className="text-[11px] text-green-700 dark:text-green-400">{inviteNotice}</p>
          )}
          <p className="text-[10px] text-muted-foreground">
            {t('common.invite_must_register', 'The user must already have an account on this server.')}
          </p>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('common.members_view_only', 'Only the project owner can invite or remove members.')}
        </p>
      )}
    </div>
  );
};

export default ProjectMembersSettingsEnter;
