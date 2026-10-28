import React, { createContext, useContext } from 'react';

export interface DocumentWorkspaceChromeValue {
  onBack: () => void;
  /** Share, mode switch, etc. (sidebar collapse is from toggle context) */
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
