/** Document workspace: shared room chat vs private AI-only chat (OO co-edit unchanged). */
export type DocumentChatMode = 'room' | 'solo';

/** Room multi-user: mdflow / error-retry answers AI without typing @agent in composer. */
export type DocumentAgentImplicitIntent = 'mdflow' | 'retry';

export function hasDocumentAgentImplicitIntent(message: {
  documentAgentImplicitIntent?: DocumentAgentImplicitIntent;
}): boolean {
  const v = message.documentAgentImplicitIntent;
  return v === 'mdflow' || v === 'retry';
}

export function shouldSyncDocumentThread(mode: DocumentChatMode): boolean {
  return mode === 'room';
}

/** Room + multiple editors → require @docagent; solo always behaves like single-user chat. */
export function shouldRequireDocAgentMention(
  mode: DocumentChatMode,
  uniqueEditors: number,
): boolean {
  if (mode === 'solo') return false;
  return uniqueEditors > 1;
}

/** Lease follows real co-editors on the file, not chat mode. */
export function shouldUseDocumentToolLeases(uniqueEditors: number): boolean {
  return uniqueEditors > 1;
}

export function shouldBroadcastDocumentAgentStart(
  mode: DocumentChatMode,
  uniqueEditors: number,
): boolean {
  return shouldSyncDocumentThread(mode) && uniqueEditors > 1;
}

export function needsDocumentChatModeChoice(uniqueEditors: number): boolean {
  return uniqueEditors > 1;
}
