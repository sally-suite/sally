import { getDocumentSession } from 'chat-list/utils/document-session';

export async function getEnterpriseOnlyOfficeDocInfo(): Promise<{ id: string; name: string } | null> {
  const session = getDocumentSession();
  if (session) {
    const id = `${session.projectId}:${session.filePath}`;
    return { id, name: session.fileName };
  }
  try {
    const ascInfo = (window as any).Asc?.plugin?.info;
    const name = ascInfo?.documentTitle || ascInfo?.documentName || '';
    const id = ascInfo?.documentId || '';
    if (!id && !name) return null;
    return { id: String(id), name };
  } catch {
    return null;
  }
}
