/**
 * JSON-serializable payloads for `IChatMessage.type` values that are not plain text.
 * Add a new interface here, extend `ChatMessageType`, field on `IChatMessage`, builder in
 * `utils/structured-message.ts`, branch in `structured-message-render`, and thread sync in
 * `document-thread-message.ts`.
 */

export type ThinkingMessagePayload = {
  status: 'running' | 'success' | 'failed';
  content: string;
  /** Display duration when finished, e.g. "12s" */
  time?: string;
  /** Epoch ms when thinking started (for live elapsed on sender tab). */
  startTime?: number;
};
