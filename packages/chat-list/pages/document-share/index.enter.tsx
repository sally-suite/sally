import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import api from '@api/index';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import HtmlWorkspacePreview from 'chat-list/components/file-preview/html-workspace-preview.enter';
import { isHtmlWorkspacePath } from 'chat-list/utils/onlyoffice-editable';
import { Button } from 'chat-list/components/ui/button';
import { Textarea } from 'chat-list/components/ui/textarea';
import { encodeFileRef } from 'chat-list/utils/document-url';
import { useTranslation } from 'react-i18next';

interface SharePreview {
  token: string;
  fileName: string;
  linkMode: 'view_only' | 'request_edit';
  access: string;
  canEdit: boolean;
  canView: boolean;
  projectId: number;
  filePath: string;
  showProject?: boolean;
  canRequestEdit?: boolean;
  requestBlockedReason?: string;
}

/** Full-screen HTML share — iframe only (no chrome). */
function HtmlShareStandalonePage({
  preview,
}: {
  preview: SharePreview;
}) {
  useEffect(() => {
    const prev = document.title;
    if (preview.fileName) {
      document.title = preview.fileName;
    }
    return () => {
      document.title = prev;
    };
  }, [preview.fileName]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-white dark:bg-black">
      <HtmlWorkspacePreview
        projectId={preview.projectId}
        filePath={preview.filePath}
        shareToken={preview.token}
        showToolbar={false}
      />
    </div>
  );
}

const DocumentSharePageEnter: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<SharePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { t } = useTranslation('base');

  const load = useCallback(async () => {
    if (!token) {
      setError(t('enterprise.invalid_share_link'));
      return;
    }
    setError(null);
    try {
      const data = (await api.documentSharePreview({ token })) as SharePreview;
      const isHtml = isHtmlWorkspacePath(data.filePath || data.fileName);

      if (isHtml) {
        setPreview(data);
        return;
      }

      setPreview(data);
      if (data.showProject && (data.access === 'owner' || data.access === 'member')) {
        const ref = encodeFileRef(data.filePath);
        navigate(`/p/${data.projectId}/edit/${ref}`, { replace: true });
        return;
      }
      if (data.canEdit && data.access === 'guest_edit') {
        navigate(`/share/d/${encodeURIComponent(token)}/edit`, { replace: true });
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('enterprise.link_invalid_or_closed'));
    }
  }, [token, navigate, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRequest = async () => {
    if (!token) return;
    setSubmitting(true);
    try {
      await api.documentShareRequest({ token, message: message.trim() || undefined });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('enterprise.submit_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (error) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-red-500 text-sm">{error}</p>
        <Link to="/" className="text-primary underline text-sm">{t('enterprise.back_home')}</Link>
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="h-screen flex items-center justify-center text-muted-foreground text-sm">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        {t('enterprise.opening_document')}
      </div>
    );
  }

  if (isHtmlWorkspacePath(preview.filePath || preview.fileName)) {
    return <HtmlShareStandalonePage preview={preview} />;
  }

  const pending = preview.access === 'guest_pending';
  const canRequest =
    (preview.canRequestEdit ??
      (preview.linkMode === 'request_edit' &&
        !preview.canEdit &&
        preview.access !== 'guest_pending')) &&
    !preview.canEdit &&
    preview.access !== 'guest_pending';

  return (
    <div className="h-screen flex flex-col bg-white dark:bg-black">
      <header className="flex-shrink-0 border-b px-4 py-2 flex flex-col gap-1">
        <h1 className="text-sm font-medium truncate">{preview.fileName}</h1>
        <p className="text-xs text-muted-foreground">
          {preview.linkMode === 'view_only'
            ? t('enterprise.readonly_share_hint')
            : t('enterprise.readonly_preview_hint')}
        </p>
      </header>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div className="flex-1 min-h-[50vh] lg:min-h-0 border-b lg:border-b-0 lg:border-r">
          <OnlyOfficeEditor
            className="h-full w-full"
            projectId={preview.projectId}
            filePath={preview.filePath}
            mode="view"
            shareToken={preview.token}
          />
        </div>

        <aside className="w-full lg:w-80 flex-shrink-0 p-4 space-y-3">
          {pending && (
            <p className="text-sm text-amber-700 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 rounded p-3">
              {t('enterprise.application_submitted')}
            </p>
          )}
          {preview.requestBlockedReason && !canRequest && !pending && (
            <p className="text-sm text-muted-foreground bg-slate-50 dark:bg-slate-900/50 rounded p-3">
              {preview.requestBlockedReason}
            </p>
          )}
          {canRequest && (
            <>
              <p className="text-sm font-medium">{t('enterprise.request_edit_title')}</p>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('enterprise.request_reason_placeholder')}
                rows={3}
                className="text-sm"
              />
              <Button onClick={onRequest} disabled={submitting} className="w-full">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : t('enterprise.submit_request')}
              </Button>
            </>
          )}
          {preview.canEdit && (
            <Button
              className="w-full"
              onClick={() => navigate(`/share/d/${encodeURIComponent(token)}/edit`)}
            >
              {t('enterprise.enter_edit')}
            </Button>
          )}
          <p className="text-[11px] text-muted-foreground">
            {t('enterprise.link_current_doc_note')}
          </p>
        </aside>
      </div>
    </div>
  );
};

export default DocumentSharePageEnter;
