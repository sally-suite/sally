import React from 'react';
import { DocumentWorkspaceHeaderBar } from 'chat-list/components/document-workspace-chrome/header-bar';

/** Minimal top bar when chat is not mounted (gate / loading / read-only). */
export function DocumentWorkspaceGateHeader({ className }: { className?: string }) {
  return <DocumentWorkspaceHeaderBar className={className} />;
}
