import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { Button } from 'chat-list/components/ui/button';
import { Label } from 'chat-list/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'chat-list/components/ui/select';
import { Textarea } from 'chat-list/components/ui/textarea';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { chatHomePath } from 'chat-list/utils/chat-project-path';

type SharePreview = {
  projectId: number;
  name: string;
  ownerEmail: string;
  access: 'owner' | 'member' | 'pending' | 'none';
  pendingRole?: 'editor' | 'viewer';
};

export default function ProjectJoinPage() {
  const { projectId: rawId } = useParams<{ projectId: string }>();
  const projectId = rawId ? Number(rawId) : NaN;
  const navigate = useNavigate();
  const { t } = useTranslation(['base']);
  const { showAlert } = useAlert();
  // 加入共享项目须走 chatActions 包装版（写 localStorage.current_project）
  const setCurrentProject = chatActions.setCurrentProject;
  const setProjects = useProjectStore((s) => s.setProjects);

  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<SharePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activateProject = useCallback(async () => {
    const list = await userApi.getProjects();
    if (setProjects) setProjects(list || []);
    const match = (list || []).find((p) => p.id === projectId);
    if (match && setCurrentProject) {
      setCurrentProject(match);
      window.dispatchEvent(new CustomEvent('project_changed', { detail: match }));
    }
    navigate(chatHomePath(projectId), { replace: true });
  }, [navigate, projectId, setCurrentProject, setProjects]);

  const loadPreview = useCallback(async () => {
    if (!Number.isFinite(projectId) || projectId <= 0) {
      setError(t('common.invalid_project', 'Invalid project'));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await userApi.getProjectSharePreview!(projectId);
      setPreview(data);
      if (data.access === 'owner' || data.access === 'member') {
        await activateProject();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setPreview(null);
    } finally {
      setLoading(false);
    }
  }, [activateProject, projectId, t]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const onRequest = async () => {
    if (!preview) return;
    setSubmitting(true);
    try {
      await userApi.requestProjectAccess!({
        projectId: preview.projectId,
        role,
        message: message.trim() || undefined,
      });
      await loadPreview();
      showAlert({
        title: t('common.request_sent', 'Request sent'),
        description: t(
          'common.request_sent_desc',
          'The project owner will review your request. You can open this link again to check status.',
        ),
        confirmText: t('common.got_it', 'Got it'),
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      showAlert({
        title: t('common.request_failed', 'Request failed'),
        description: msg,
        confirmText: t('common.got_it', 'Got it'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="text-sm">{t('common.loading', 'Loading…')}</span>
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="max-w-md mx-auto mt-16 px-4 text-center space-y-4">
        <p className="text-sm text-red-500">{error || t('common.project_not_found', 'Project not found')}</p>
        <Button type="button" variant="outline" onClick={() => navigate('/')}>
          {t('common.back_home', 'Back to home')}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto mt-12 px-4 space-y-6">
      <div className="flex items-center gap-3">
        <FolderOpen className="h-10 w-10 text-primary shrink-0" />
        <div>
          <h1 className="text-lg font-semibold">{preview.name}</h1>
          <p className="text-xs text-muted-foreground">
            {t('common.project_owner', 'Owner')}: {preview.ownerEmail}
          </p>
        </div>
      </div>

      {preview.access === 'pending' && (
        <div className="rounded-md border p-4 text-sm space-y-2 dark:border-border">
          <p className="font-medium">{t('common.access_pending', 'Access request pending')}</p>
          <p className="text-muted-foreground text-xs">
            {t('common.access_pending_desc', 'Waiting for the owner to approve your request.')}
            {preview.pendingRole ? ` (${preview.pendingRole})` : ''}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => navigate('/')}>
            {t('common.back_home', 'Back to home')}
          </Button>
        </div>
      )}

      {preview.access === 'none' && (
        <div className="rounded-md border p-4 space-y-3 dark:border-border">
          <p className="text-sm">{t('common.request_access_intro', 'Request access to view and collaborate on this project.')}</p>
          <div className="space-y-1">
            <Label className="text-xs">{t('common.requested_role', 'Role')}</Label>
            <Select value={role} onValueChange={(v) => setRole(v as 'editor' | 'viewer')}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="editor">{t('common.role_editor', 'Editor')}</SelectItem>
                <SelectItem value="viewer">{t('common.role_viewer', 'Viewer')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t('common.optional_message', 'Message (optional)')}</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              className="text-sm"
              placeholder={t('common.access_message_placeholder', 'Why do you need access?')}
            />
          </div>
          <Button type="button" className="w-full" disabled={submitting} onClick={() => void onRequest()}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('common.request_access', 'Request access')}
          </Button>
        </div>
      )}
    </div>
  );
}
