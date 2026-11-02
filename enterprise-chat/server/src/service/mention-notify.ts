/**
 * Document @ mention notifications.
 * Hooked after upsertDocumentThreadMessage: creates in-app notifications for
 * mentioned users (author & currently-online users excluded) and schedules
 * delayed email deliveries via the notification dispatcher.
 */
import path from 'path';
import UserNotification from '../models/user_notifications';
import { listDocumentEditors } from './document-presence';
import { scheduleDelivery } from './notification-dispatcher';

const EMAIL_DELAY_MS = 45_000;

export interface DocumentMentionNotifyInput {
  projectId: number;
  filePath: string;
  authorEmail: string;
  messageSeq: number;
  /** Parsed mention emails sent by the client (documentMentionEmails). */
  mentionEmails: string[];
  /** First N chars of the message body. */
  excerpt: string;
  shareToken?: string;
}

function normalize(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function documentMentionDedupeKey(
  projectId: number,
  filePath: string,
  messageSeq: number,
  recipient: string,
): string {
  return `document_mention:${projectId}:${filePath}:${messageSeq}:${recipient}`;
}

/** Best-effort file name (no extra DB read). */
function fileBaseName(filePath: string): string {
  return path.basename(filePath.trim()) || filePath;
}

export async function notifyDocumentMentions(input: DocumentMentionNotifyInput): Promise<void> {
  const author = normalize(input.authorEmail);
  const mentions = [...new Set(input.mentionEmails.map(normalize).filter(Boolean))];
  if (mentions.length === 0) return;

  const online = new Set(listDocumentEditors(input.projectId, input.filePath).map((e) => e.email));
  const recipients = mentions.filter((m) => m !== author && !online.has(m));
  if (recipients.length === 0) return;

  const fileName = fileBaseName(input.filePath);
  for (const recipient of recipients) {
    const dedupeKey = documentMentionDedupeKey(
      input.projectId,
      input.filePath,
      input.messageSeq,
      recipient,
    );
    const payload = {
      projectId: input.projectId,
      filePath: input.filePath,
      fileName,
      shareToken: input.shareToken || null,
      messageSeq: input.messageSeq,
      authorEmail: author,
      excerpt: input.excerpt,
    };

    let notificationId: number | null = null;
    try {
      const row = await UserNotification.create({
        recipientEmail: recipient,
        type: 'document_mention',
        dedupeKey,
        projectId: input.projectId,
        title: '文档提及',
        summary: `${author} 在「${fileName}」中提到了你`,
        actorEmail: author,
        payload,
        actionRequired: false,
        actionStatus: 'none',
        readAt: null,
      } as any);
      notificationId = row.id;
    } catch (err: any) {
      // Unique (recipient, dedupeKey) → already notified for this message.
      if (err?.name === 'SequelizeUniqueConstraintError') continue;
      throw err;
    }

    // inbox channel: notification row itself is the delivery (audit record).
    await scheduleDelivery({
      channel: 'inbox',
      recipientEmail: recipient,
      notificationId,
      status: 'sent',
      detail: { filePath: input.filePath, projectId: input.projectId },
    });

    // email channel: delayed delivery (presence re-checked before sending).
    await scheduleDelivery({
      channel: 'email',
      recipientEmail: recipient,
      notificationId,
      delayMs: EMAIL_DELAY_MS,
      detail: {
        ...payload,
        authorEmail: author,
        excerpt: input.excerpt,
      },
    });
  }
}

/** Fire-and-forget wrapper for the send-message route (never blocks/throws). */
export function notifyDocumentMentionsAsync(input: DocumentMentionNotifyInput): void {
  notifyDocumentMentions(input).catch((e) =>
    console.error('[mention-notify] failed', e?.message),
  );
}
