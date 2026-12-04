import React from 'react';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import PreviewFileToolbar from './preview-file-toolbar';

export interface OnlyOfficeWorkspacePreviewProps {
  projectId: number;
  filePath: string;
  fileLabel: string;
  shareToken?: string;
  onShare?: () => void;
  onClose?: () => void;
  onOpenInEditor?: () => void;
  showShare?: boolean;
  showEdit?: boolean;
  showAnalyze?: boolean;
  onAnalyze?: () => void;
}

export default function OnlyOfficeWorkspacePreview({
  projectId,
  filePath,
  fileLabel,
  shareToken,
  onShare,
  onClose,
  onOpenInEditor,
  showShare,
  showEdit,
  showAnalyze,
  onAnalyze,
}: OnlyOfficeWorkspacePreviewProps) {
  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-white dark:bg-background">
      <PreviewFileToolbar
        fileLabel={fileLabel}
        onClose={onClose}
        onShare={onShare}
        showShare={showShare}
        onOpenInEditor={onOpenInEditor}
        showEdit={showEdit}
        onAnalyze={onAnalyze}
        showAnalyze={showAnalyze}
      />
      <div className="flex-1 min-h-0 relative overflow-hidden">
        <OnlyOfficeEditor
          key={`${projectId}:${filePath}`}
          projectId={projectId}
          filePath={filePath}
          mode="view"
          embed="preview"
          enableConnector={false}
          shareToken={shareToken}
          className="h-full w-full min-h-0"
        />
      </div>
    </div>
  );
}
