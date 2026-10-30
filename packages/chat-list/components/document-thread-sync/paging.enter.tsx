import React, { createContext, useContext } from 'react';

export type DocumentThreadPagingValue = {
  hasMoreHistory: boolean;
  loadingOlder: boolean;
  loadOlderHistory: () => void;
};

const DocumentThreadPagingContext = createContext<DocumentThreadPagingValue | null>(null);

export function DocumentThreadPagingProvider({
  value,
  children,
}: {
  value: DocumentThreadPagingValue | null;
  children: React.ReactNode;
}) {
  return (
    <DocumentThreadPagingContext.Provider value={value}>
      {children}
    </DocumentThreadPagingContext.Provider>
  );
}

export function useDocumentThreadPaging(): DocumentThreadPagingValue | null {
  return useContext(DocumentThreadPagingContext);
}
