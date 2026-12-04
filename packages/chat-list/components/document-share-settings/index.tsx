import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, Share2, UserCheck, UserX } from 'lucide-react';
import api from '@api/index';
import { Button } from 'chat-list/components/ui/button';
import { Label } from 'chat-list/components/ui/label';
import { share } from 'chat-list/native-bridge';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'chat-list/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'chat-list/components/ui/dialog';
import { buildDocumentShareUrl } from 'chat-list/utils/document-share';
import { copyByClipboard } from 'chat-list/utils';
import DocumentShareInvitePickerEnter from 'chat-list/components/document-share-invite-picker/index';
import { isHtmlWorkspacePath } from 'chat-list/utils/onlyoffice-editable';
import { emitNotificationInboxChanged } from 'chat-list/utils/notification-inbox';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { useTranslation } from 'react-i18next';

export interface DocumentShareSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  filePath: string;
  fileName: string;
  isOwner: boolean;
}

function dedupeByEmail<T extends string>(
  items: T[],
  key: (item: T) => string,
): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item).trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const DocumentShareSettingsEnter: React.FC<DocumentShareSettingsProps> = ({
  open,
  onOpenChange,
  projectId,
  filePath,
  fileName,
  isOwner,
}) => {
  const { showAlert } = useAlert();
  const { t } = useTranslation('base');
  const [linkMode, setLinkMode] = useState<'request_edit' | 'view_only'>('request_edit');
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState<
    { requesterEmail: string; message: string | null }[]
  >([]);
  const [guests, setGuests] = useState<{ guestEmail: string }[]>([]);
  const [acting, setActing] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const isHtmlShare = isHtmlWorkspacePath(filePath || fileName);

  const load = useCallback(async () => {
    if (!isOwner || !open) return;
    setLoading(true);
    try {
      const list = (await api.documentShareList({ projectId, filePath })) as {
        token: string;
        linkMode: string;
        enabled: boolean;
      }[];
      const enabled = (Array.isArray(list) ? list : []).find((l) => l.enabled);
      setActiveToken(enabled?.token || null);
      if (enabled?.linkMode === 'view_only' || enabled?.linkMode === 'request_edit') {
        setLinkMode(enabled.linkMode);
      }
      const reqs = (await api.documentShareRequests({ projectId, filePath })) as {
        requesterEmail: string;
        message: string | null;
      }[];
      setPending(
        dedupeByEmail(Array.isArray(reqs) ? reqs : [], (r) => r.requesterEmail),
      );
      const approved = (await api.documentShareGuests({ projectId, filePath })) as {
        guestEmail: string;
      }[];
      setGuests(
        dedupeByEmail(Array.isArray(approved) ? approved : [], (g) => g.guestEmail),
      );
    } catch (e) {
      console.warn('[document-share] load failed', e);
    } finally {
      setLoading(false);
    }
  }, [isOwner, open, projectId, filePath]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!open || !isOwner) return;
    const id = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(id);
  }, [open, isOwner, load]);

  const createOrRefreshLink = async () => {
    setLoading(true);
    try {
      const data = (await api.documentShareCreate({
        projectId,
        filePath,
        linkMode: isHtmlShare ? 'view_only' : linkMode,
      })) as { token: string };
      setActiveToken(data?.token || null);
      await load();
    } catch (e: unknown) {
      showAlert({
        title: t('enterprise.share_create_failed'),
        description: e instanceof Error ? e.message : String(e),
        confirmText: t('enterprise.got_it'),
      });
    } finally {
      setLoading(false);
    }
  };

  const disableLink = async () => {
    if (!activeToken) return;
    setLoading(true);
    try {
      await api.documentShareDisable({ token: activeToken });
      setActiveToken(null);
      await load();
    } finally {
      setLoading(false);
    }
  };

  const copyLink = async () => {
    if (!activeToken) return;
    // navigator.clipboard is unavailable in the editor iframe / non-secure context,
    // so go through the shared helper that falls back to execCommand.
    const ok = await copyByClipboard(buildDocumentShareUrl(activeToken));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      return;
    }
    showAlert({
      title: t('enterprise.copy_failed'),
      description: buildDocumentShareUrl(activeToken),
      confirmText: t('enterprise.got_it'),
    });
  };

  const shareLinkToApp = async () => {
    if (!activeToken) return;
    // Mobile: system share sheet for the link
    const url = buildDocumentShareUrl(activeToken);
    await share({ title: fileName, text: url, url });
  };

  const onApprove = async (email: string) => {
    setActing(email);
    try {
      await api.documentShareApprove({ projectId, filePath, requesterEmail: email });
      emitNotificationInboxChanged();
      await load();
    } finally {
      setActing(null);
    }
  };

  const onReject = async (email: string) => {
    setActing(email);
    try {
      await api.documentShareReject({ projectId, filePath, requesterEmail: email });
      emitNotificationInboxChanged();
      await load();
    } finally {
      setActing(null);
    }
  };

  const mapInviteError = (e: unknown): string => {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes('not registered')) return t('enterprise.invite_not_registered');
    if (msg.includes('Cannot invite yourself')) return t('enterprise.invite_self');
    if (msg.includes('already has project access')) return t('enterprise.invite_project_member');
    if (msg.includes('Create a share link first')) return t('enterprise.invite_create_link_first');
    return msg || t('enterprise.invite_failed');
  };

  const onInviteMany = async (emails: string[]) => {
    const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (!list.length || !activeToken) return;
    setInviting(true);
    setInviteNotice(null);
    let ok = 0;
    let fail = 0;
    let lastError: unknown;
    for (const guestEmail of list) {
      try {
        await api.documentShareInvite({ projectId, filePath, guestEmail });
        ok += 1;
      } catch (e) {
        fail += 1;
        lastError = e;
      }
    }
    emitNotificationInboxChanged();
    await load();
    if (fail === 0) {
      setInviteNotice(
        ok === 1
          ? t('enterprise.invite_success', { email: list[0] })
          : t('enterprise.invite_success_multiple', { count: ok }),
      );
    } else if (ok === 0) {
      showAlert({
        title: t('enterprise.invite_failed'),
        description: mapInviteError(lastError),
        confirmText: t('enterprise.got_it'),
      });
    } else {
      setInviteNotice(t('enterprise.invite_partial_failed', { ok, fail }));
    }
    window.setTimeout(() => setInviteNotice(null), 5000);
    setInviting(false);
  };

  const onRevoke = async (email: string) => {
    setActing(email);
    try {
      await api.documentShareRevoke({ projectId, filePath, guestEmail: email });
      emitNotificationInboxChanged();
      await load();
    } finally {
      setActing(null);
    }
  };

  if (!isOwner) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isHtmlShare ? t('enterprise.share_title_html') : t('enterprise.share_title')}</DialogTitle>
          <p className="text-xs text-muted-foreground truncate" title={fileName}>
            {fileName}
          </p>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          {isHtmlShare ? (
            <p className="text-xs text-muted-foreground rounded-md border border-gray-200 dark:border-border bg-gray-50 dark:bg-card/50 px-3 py-2">
              {t('enterprise.share_readonly_prefix')}
              <strong className="font-medium">{t('enterprise.readonly')}</strong>
              {t('enterprise.share_readonly_suffix')}
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label>{t('enterprise.link_type')}</Label>
              <Select value={linkMode} onValueChange={(v) => setLinkMode(v as typeof linkMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="request_edit">{t('enterprise.link_request_edit')}</SelectItem>
                  <SelectItem value="view_only">{t('enterprise.link_view_only')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={createOrRefreshLink} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              <span className="ml-1">{activeToken ? t('enterprise.update_link') : t('enterprise.create_link')}</span>
            </Button>
            {activeToken && (
              <>
                <Button type="button" size="sm" variant="secondary" onClick={copyLink}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span className="ml-1">{t('enterprise.copy')}</span>
                </Button>
                {/* Mobile build only: native share sheet */}
                {IS_MOBILE_BUILD && (
                  <Button type="button" size="sm" variant="secondary" onClick={shareLinkToApp}>
                    <Share2 className="h-4 w-4" />
                    <span className="ml-1">{t('enterprise.send_to_app', '发送到应用')}</span>
                  </Button>
                )}
                <Button type="button" size="sm" variant="outline" onClick={disableLink}>
                  {t('enterprise.close_link')}
                </Button>
              </>
            )}
          </div>

          {!isHtmlShare && (
            <div className="space-y-2 border-t pt-3">
              <p className="font-medium text-xs">{t('enterprise.invite_section_title')}</p>
              <p className="text-[11px] text-muted-foreground leading-snug">
                {t('enterprise.invite_section_hint')}
              </p>
              {!activeToken && (
                <p className="text-[11px] text-amber-700 dark:text-amber-200">
                  {t('enterprise.invite_create_link_first')}
                </p>
              )}
              <DocumentShareInvitePickerEnter
                disabled={!activeToken}
                busy={inviting || loading}
                excludeEmails={[
                  ...guests.map((g) => g.guestEmail),
                  ...pending.map((p) => p.requesterEmail),
                ]}
                onInvite={onInviteMany}
              />
              {inviteNotice && (
                <p className="text-[11px] text-green-700 dark:text-green-400">{inviteNotice}</p>
              )}
            </div>
          )}

          {!isHtmlShare && pending.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="font-medium text-xs">{t('enterprise.pending_approval')}</p>
              {pending.map((r) => (
                <div
                  key={r.requesterEmail}
                  className="flex flex-col gap-1 rounded border p-2 text-xs"
                >
                  <span className="font-medium">{r.requesterEmail}</span>
                  {r.message && <span className="text-muted-foreground">{r.message}</span>}
                  <div className="flex gap-2 mt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={acting === r.requesterEmail}
                      onClick={() => onApprove(r.requesterEmail)}
                    >
                      <UserCheck className="h-3 w-3 mr-1" />
                      {t('enterprise.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={acting === r.requesterEmail}
                      onClick={() => onReject(r.requesterEmail)}
                    >
                      <UserX className="h-3 w-3 mr-1" />
                      {t('enterprise.reject')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isHtmlShare && guests.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="font-medium text-xs">{t('enterprise.approved_visitors')}</p>
              {guests.map((g) => (
                <div key={g.guestEmail} className="flex items-center justify-between text-xs">
                  <span>{g.guestEmail}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={acting === g.guestEmail}
                    onClick={() => onRevoke(g.guestEmail)}
                  >
                    {t('enterprise.revoke')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DocumentShareSettingsEnter;
