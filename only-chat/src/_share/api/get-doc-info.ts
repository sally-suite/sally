import { getLocalStore } from 'chat-list/local/local';
import { getDocumentSession } from 'chat-list/utils/document-session';

/** OnlyOffice 插件：doc-id 来自 plugin.init options */
export async function getOnlyPluginDocInfo(): Promise<{ id: string; name: string } | null> {
  try {
    const session = getDocumentSession();
    if (session) {
      const id = `${session.projectId}:${session.filePath}`;
      return { id, name: session.fileName };
    }
    const id = getLocalStore('doc-id') || '';
    const ascInfo = (window as any).Asc?.plugin?.info;
    const name = ascInfo?.documentTitle || ascInfo?.documentName || '';
    if (!id && !name) return null;
    return { id, name };
  } catch {
    return null;
  }
}
