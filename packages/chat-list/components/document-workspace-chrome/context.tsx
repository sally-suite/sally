import React, { createContext, useContext } from 'react';

export interface DocumentWorkspaceChromeValue {
  onBack: () => void;
  /** 协作 / 仅 AI segmented control */
  modeSwitch?: React.ReactNode;
  /** Owner share entry (badge on button when pending approvals) */
  shareControl?: React.ReactNode;
  /** Extra actions before sidebar collapse (e.g. mock slide-api toggle) */
  trailing?: React.ReactNode;
}

const DocumentWorkspaceChromeContext = createContext<DocumentWorkspaceChromeValue | null>(
  null,
);

export function DocumentWorkspaceChromeProvider({
  value,
  children,
}: {
  value: DocumentWorkspaceChromeValue;
  children: React.ReactNode;
}) {
  return (
    <DocumentWorkspaceChromeContext.Provider value={value}>
      {children}
    </DocumentWorkspaceChromeContext.Provider>
  );
}

export function useDocumentWorkspaceChrome(): DocumentWorkspaceChromeValue | null {
  return useContext(DocumentWorkspaceChromeContext);
}

const DocumentWorkspaceSidebarToggleContext = createContext<React.ReactNode>(null);

export function DocumentWorkspaceSidebarToggleProvider({
  toggle,
  children,
}: {
  toggle: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <DocumentWorkspaceSidebarToggleContext.Provider value={toggle}>
      {children}
    </DocumentWorkspaceSidebarToggleContext.Provider>
  );
}

export function useDocumentWorkspaceSidebarToggle(): React.ReactNode {
  return useContext(DocumentWorkspaceSidebarToggleContext);
}
