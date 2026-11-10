import React from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, ExternalLink, Pencil, Share2, X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

export interface PreviewFileToolbarProps {
  fileLabel: string;
  onClose?: () => void;
  onShare?: () => void;
  showShare?: boolean;
  onOpenInEditor?: () => void;
  showEdit?: boolean;
  /** 用本地默认应用打开（客户端 + 本地项目） */
  onOpenWithApp?: () => void;
  showOpenWithApp?: boolean;
  /** 把表格加入聊天上下文供 AI 分析（云端项目） */
  onAnalyze?: () => void;
  showAnalyze?: boolean;
  className?: string;
}

/** Icon toolbar for Excel / HTML project preview (matches attachment panel chrome). */
export default function PreviewFileToolbar({
  fileLabel,
  onClose,
  onShare,
  showShare,
  onOpenInEditor,
  showEdit,
  onOpenWithApp,
  showOpenWithApp,
  onAnalyze,
  showAnalyze,
  className,
}: PreviewFileToolbarProps) {
  const { t } = useTranslation(['base']);
  const visible = showShare || showEdit || showOpenWithApp || showAnalyze || onClose;
  if (!visible) return null;

  const iconBtn =
    'p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-primary dark:hover:text-primary';

  return (
    <div
      className={cn(
        'flex items-center gap-2 px-2 py-1.5 border-b border-gray-200 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/80 flex-shrink-0',
        className,
      )}
    >
      <span
        className="flex-1 min-w-0 text-[10px] text-gray-500 dark:text-slate-400 truncate"
        title={fileLabel}
      >
        {fileLabel}
      </span>
      <div className="flex items-center gap-0.5 flex-shrink-0">
        {showOpenWithApp && onOpenWithApp && (
          <button
            type="button"
            onClick={() => void onOpenWithApp()}
            className={iconBtn}
            title={t('base:common.open_with_app', 'Open with local app')}
          >
            <ExternalLink className="h-4 w-4" />
          </button>
        )}
        {showAnalyze && onAnalyze && (
          <button
            type="button"
            onClick={onAnalyze}
            className={iconBtn}
            title={t('base:common.analyze_in_chat', 'Analyze in chat')}
          >
            <BarChart3 className="h-4 w-4" />
          </button>
        )}
        {showShare && onShare && (
          <button
            type="button"
            onClick={() => void onShare()}
            className={iconBtn}
            title={t('base:common.share', 'Share')}
          >
            <Share2 className="h-4 w-4" />
          </button>
        )}
        {showEdit && onOpenInEditor && (
          <button
            type="button"
            onClick={onOpenInEditor}
            className={iconBtn}
            title={t('base:common.open_in_onlyoffice', 'Edit in OnlyOffice')}
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
            title={t('base:common.close_preview', 'Close preview')}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
