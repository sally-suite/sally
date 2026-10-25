import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, UserCheck, UserX } from 'lucide-react';
import api from '@api/index';
import { Button } from 'chat-list/components/ui/button';
import { Label } from 'chat-list/components/ui/label';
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
import { buildDocumentShareUrl } from 'chat-list/utils/document-share.enter';
import { isHtmlWorkspacePath } from 'chat-list/utils/onlyoffice-editable';
import { emitNotificationInboxChanged } from 'chat-list/utils/notification-inbox.enter';
import { useAlert } from 'chat-list/components/ui/use-alert';

export interface DocumentShareSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  filePath: string;
  fileName: string;
  isOwner: boolean;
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
  const [linkMode, setLinkMode] = useState<'request_edit' | 'view_only'>('request_edit');
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState<
    { requesterEmail: string; message: string | null }[]
  >([]);
  const [guests, setGuests] = useState<{ guestEmail: string }[]>([]);
  const [acting, setActing] = useState<string | null>(null);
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
      setPending(Array.isArray(reqs) ? reqs : []);
      const approved = (await api.documentShareGuests({ projectId, filePath })) as {
        guestEmail: string;
      }[];
      setGuests(Array.isArray(approved) ? approved : []);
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
        title: '创建分享失败',
        description: e instanceof Error ? e.message : String(e),
        confirmText: '知道了',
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
    try {
      await navigator.clipboard.writeText(buildDocumentShareUrl(activeToken));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showAlert({
        title: '复制失败',
        description: buildDocumentShareUrl(activeToken),
        confirmText: '知道了',
      });
    }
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
          <DialogTitle>{isHtmlShare ? 'HTML 页面分享' : '文档分享'}</DialogTitle>
          <p className="text-xs text-muted-foreground truncate" title={fileName}>
            {fileName}
          </p>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          {isHtmlShare ? (
            <p className="text-xs text-muted-foreground rounded-md border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-900/50 px-3 py-2">
              仅支持<strong className="font-medium">只读</strong>外链：访客登录后可预览页面，不包含在线编辑或文档 AI 讨论。
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label>链接类型</Label>
              <Select value={linkMode} onValueChange={(v) => setLinkMode(v as typeof linkMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="request_edit">可申请编辑 + 文档讨论</SelectItem>
                  <SelectItem value="view_only">仅只读预览</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={createOrRefreshLink} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              <span className="ml-1">{activeToken ? '更新链接' : '创建链接'}</span>
            </Button>
            {activeToken && (
              <>
                <Button type="button" size="sm" variant="secondary" onClick={copyLink}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span className="ml-1">复制</span>
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={disableLink}>
                  关闭链接
                </Button>
              </>
            )}
          </div>

          {!isHtmlShare && pending.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="font-medium text-xs">待审批</p>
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
                      同意
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={acting === r.requesterEmail}
                      onClick={() => onReject(r.requesterEmail)}
                    >
                      <UserX className="h-3 w-3 mr-1" />
                      拒绝
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isHtmlShare && guests.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="font-medium text-xs">已批准访客</p>
              {guests.map((g) => (
                <div key={g.guestEmail} className="flex items-center justify-between text-xs">
                  <span>{g.guestEmail}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={acting === g.guestEmail}
                    onClick={() => onRevoke(g.guestEmail)}
                  >
                    撤销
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
