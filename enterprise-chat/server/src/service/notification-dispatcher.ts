/**
 * Notification dispatcher: pluggable multi-channel delivery.
 *
 * - 'inbox' channel: the user_notifications row itself is the delivery; we
 *   only record a delivery row (status=sent) for auditing.
 * - 'email' channel: deliveries are persisted with a delayed scheduled_at
 *   (anti-disturb window). A background scanner picks up due rows, re-checks
 *   presence (recipient came online → skip), aggregates multiple mentions of
 *   the same (recipient, document) into one email, and sends via SMTP.
 *
 * Adding a future channel (webhook / dingtalk / slack) = implement the
 * channel send function and register it below. No schema change.
 */
import { Op } from 'sequelize';
import sequelize from '../models/db';
import NotificationDelivery, {
  NotificationChannelName,
} from '../models/notification_deliveries';
import { isEmailChannelAvailable, sendEmail, getEmailBaseUrl, getEmailSubjectPrefix } from './email-sender';
import { buildDocumentShareInviteEmailPath } from './document-share-invite-parse';
import { listDocumentEditors } from './document-presence';

const EMAIL_DELAY_MS = 45_000;
const SCAN_INTERVAL_MS = 15_000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 60_000;
/**
 * Multi-instance safety: rows are atomically claimed (`pending` → `sending`)
 * so only one instance delivers each row. If an instance crashes mid-send,
 * claimed rows older than this are handed back to `pending`.
 * Note: this requires all instances to share the same DB clock drift budget
 * and the same SMTP config (configs table) — which they do by design.
 */
const CLAIM_TIMEOUT_MS = 5 * 60_000;
/** `sending` state value persisted in the status column. */
const STATUS_SENDING = 'sending';

export interface ScheduleDeliveryInput {
  channel: NotificationChannelName;
  recipientEmail: string;
  notificationId?: number | null;
  detail?: Record<string, unknown>;
  /** Delay before delivery (email anti-disturb window). Default 0. */
  delayMs?: number;
  /** Already delivered (e.g. inbox row created together with the notification). */
  status?: 'pending' | 'sent';
}

export async function scheduleDelivery(input: ScheduleDeliveryInput): Promise<void> {
  await NotificationDelivery.create({
    channel: input.channel,
    recipientEmail: input.recipientEmail.trim().toLowerCase(),
    notificationId: input.notificationId ?? null,
    detail: input.detail || {},
    status: input.status || 'pending',
    attempts: 0,
    scheduledAt: new Date(Date.now() + (input.delayMs || 0)),
    sentAt: input.status === 'sent' ? new Date() : null,
  } as any);
}

type EmailDeliveryRow = {
  id: number;
  recipientEmail: string;
  notificationId: number | null;
  detail: Record<string, unknown>;
};

export function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function docUrl(detail: Record<string, unknown>): Promise<string | null> {
  const projectId = Number(detail.projectId);
  const filePath = typeof detail.filePath === 'string' ? detail.filePath : '';
  if (!Number.isFinite(projectId) || !filePath) return null;
  const base = await getEmailBaseUrl();
  const ref = encodeURIComponent(filePath.replace(/^\/+/, ''));
  return `${base}/chat#/p/${projectId}/edit/${ref}`;
}

/** Share invite deep link (#/share/d/{token}) for email (exported for tests). */
export async function buildDocumentShareInviteEmailUrl(
  detail: Record<string, unknown>,
): Promise<string | null> {
  const token = typeof detail.shareToken === 'string' ? detail.shareToken.trim() : '';
  if (!token) return null;
  const base = await getEmailBaseUrl();
  const linkMode =
    detail.linkMode === 'view_only' ? 'view_only' : 'request_edit';
  const invitedAs = detail.invitedAs === 'view' ? 'view' : 'edit';
  const path = buildDocumentShareInviteEmailPath(token, linkMode, invitedAs);
  return `${base}${path}`;
}

async function deliverShareInviteEmail(
  recipient: string,
  rows: EmailDeliveryRow[],
): Promise<'sent' | 'skipped' | 'failed'> {
  const first = rows[0]?.detail || {};
  const fileName = String(first.fileName || first.filePath || '文档');
  const owner = escapeHtml(String(first.ownerEmail || '有人'));
  const invitedAs = first.invitedAs === 'view' ? '查看' : '编辑';
  const url = await buildDocumentShareInviteEmailUrl(first);
  const prefix = await getEmailSubjectPrefix();
  const link = url
    ? `<p><a href="${url}">打开文档</a></p>`
    : `<p>请登录 ${escapeHtml(prefix)} 查看邀请。</p>`;
  const subject = `【${prefix}】${owner} 邀请您${invitedAs}「${fileName}」`;
  const html = `<div style="font-family:sans-serif;font-size:14px"><p>${owner} 邀请您${invitedAs}文档「${escapeHtml(
    fileName,
  )}」。</p>${link}</div>`;
  try {
    await sendEmail({ to: recipient, subject, html, text: subject });
    return 'sent';
  } catch (err: any) {
    console.error('[notification-dispatcher] share invite email failed', recipient, err?.message);
    return 'failed';
  }
}

async function deliverEmailGroup(
  recipient: string,
  rows: EmailDeliveryRow[],
): Promise<'sent' | 'skipped' | 'failed'> {
  // Anti-disturb: if the recipient is online on any mentioned document, skip.
  const onlineSomewhere = rows.some((r) => {
    const projectId = Number(r.detail?.projectId);
    const filePath = typeof r.detail?.filePath === 'string' ? r.detail.filePath : '';
    if (!Number.isFinite(projectId) || !filePath) return false;
    return listDocumentEditors(projectId, filePath).some(
      (e) => e.email === recipient,
    );
  });
  if (onlineSomewhere) return 'skipped';

  const first = rows[0].detail || {};
  const fileName = String(first.fileName || first.filePath || '文档');
  const items = rows
    .map((r) => {
      const d = r.detail || {};
      const author = escapeHtml(String(d.authorEmail || '有人'));
      const excerpt = escapeHtml(String(d.excerpt || '').slice(0, 120));
      return `<li><b>${author}</b> 提到：${excerpt}</li>`;
    })
    .join('');
  const url = await docUrl(first);
  const prefix = await getEmailSubjectPrefix();
  const link = url
    ? `<p><a href="${url}">打开文档查看</a></p>`
    : `<p>请登录 ${escapeHtml(prefix)} 查看文档。</p>`;
  const subject =
    rows.length > 1
      ? `【${prefix}】${rows.length} 条新提及 · ${fileName}`
      : `【${prefix}】有人在「${fileName}」中提到了你`;
  const html = `<div style="font-family:sans-serif;font-size:14px"><p>你在文档「${escapeHtml(
    fileName,
  )}」中被提及：</p><ul>${items}</ul>${link}</div>`;

  try {
    await sendEmail({ to: recipient, subject, html, text: subject });
    return 'sent';
  } catch (err: any) {
    console.error('[notification-dispatcher] email send failed', recipient, err?.message);
    return 'failed';
  }
}

/** Recover rows claimed by a crashed instance (`sending` for too long). */
async function recoverStaleClaims(): Promise<void> {
  const cutoff = new Date(Date.now() - CLAIM_TIMEOUT_MS);
  await NotificationDelivery.update(
    {
      status: 'pending',
      lastError: 'recovered: claim expired (instance restart?)',
      scheduledAt: new Date(),
    },
    {
      where: {
        channel: 'email',
        status: STATUS_SENDING,
        updatedAt: { [Op.lte]: cutoff },
      },
    } as any,
  );
}

/**
 * Atomically claim rows for this instance: SELECT ... FOR UPDATE inside a
 * transaction, then flip them to `sending`. Competing instances block on the
 * row locks and see `status != 'pending'` afterwards, so each row is claimed
 * by exactly one instance — no external lock service (Redis/etcd) needed.
 * On SQLite this degrades gracefully (single writer serializes anyway).
 */
async function claimRows(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const owned = new Set<number>();
  const t = await sequelize.transaction();
  try {
    const locked = (await NotificationDelivery.findAll({
      where: {
        id: { [Op.in]: ids },
        status: 'pending',
        scheduledAt: { [Op.lte]: new Date() },
      },
      attributes: ['id'],
      transaction: t,
      lock: t.LOCK.UPDATE,
    })) as any[];
    for (const row of locked) {
      await NotificationDelivery.update(
        { status: STATUS_SENDING },
        {
          where: { id: Number(row.id), status: 'pending' },
          transaction: t,
        } as any,
      );
      owned.add(Number(row.id));
    }
    await t.commit();
  } catch (err) {
    await t.rollback();
    throw err;
  }
  return owned;
}

async function processDueEmails(): Promise<void> {
  await recoverStaleClaims();

  const due = (await NotificationDelivery.findAll({
    where: {
      channel: 'email',
      status: 'pending',
      scheduledAt: { [Op.lte]: new Date() },
      attempts: { [Op.lt]: MAX_ATTEMPTS },
    },
    limit: 200,
    order: [['scheduled_at', 'ASC']],
  })) as any[];

  if (due.length === 0) return;

  const owned = await claimRows(due.map((r) => Number(r.id)));
  if (owned.size === 0) return; // another instance took them all

  const mine = due.filter((r) => owned.has(Number(r.id)));

  if (!(await isEmailChannelAvailable())) {
    // SMTP not configured or channel disabled → mark skipped, in-app remains.
    for (const row of mine) {
      await row.update({ status: 'skipped', lastError: 'email channel unavailable' });
    }
    return;
  }

  // Aggregate by (recipient, document) within this batch.
  const mentionGroups = new Map<string, EmailDeliveryRow[]>();
  const shareInviteRows: EmailDeliveryRow[] = [];
  const rowById = new Map<number, any>();
  for (const row of mine) {
    rowById.set(Number(row.id), row);
    const dv: any = row.dataValues || row;
    const detail = (dv.detail || {}) as Record<string, unknown>;
    const deliveryRow: EmailDeliveryRow = {
      id: Number(row.id),
      recipientEmail: dv.recipientEmail,
      notificationId: dv.notificationId,
      detail,
    };
    if (detail.kind === 'share_invite') {
      shareInviteRows.push(deliveryRow);
      continue;
    }
    const docKey = `${detail.projectId}:${detail.filePath || ''}`;
    const gk = `${dv.recipientEmail}::${docKey}`;
    const list = mentionGroups.get(gk) || [];
    list.push(deliveryRow);
    mentionGroups.set(gk, list);
  }

  const finalizeRows = async (
    rows: EmailDeliveryRow[],
    result: 'sent' | 'skipped' | 'failed',
  ) => {
    for (const r of rows) {
      const row = rowById.get(r.id);
      if (!row) continue;
      if (result === 'failed') {
        await row.update({
          status: 'pending',
          attempts: (row.dataValues?.attempts ?? 0) + 1,
          lastError: 'send failed',
          scheduledAt: new Date(Date.now() + RETRY_DELAY_MS),
        });
      } else {
        await row.update({ status: result, sentAt: result === 'sent' ? new Date() : null });
      }
    }
  };

  for (const row of shareInviteRows) {
    const result = await deliverShareInviteEmail(row.recipientEmail, [row]);
    await finalizeRows([row], result);
  }

  for (const [gk, rows] of mentionGroups) {
    const recipient = gk.split('::')[0];
    const result = await deliverEmailGroup(recipient, rows);
    await finalizeRows(rows, result);
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let active = false;
let running = false;

function scheduleNextScan(baseIntervalMs: number): void {
  // ±20% jitter so many instances' fallback ticks don't align.
  const jitter = baseIntervalMs * (0.8 + Math.random() * 0.4);
  timer = setTimeout(() => {
    if (!active) return;
    if (running) {
      scheduleNextScan(baseIntervalMs);
      return;
    }
    running = true;
    processDueEmails()
      .catch((e) => console.error('[notification-dispatcher] scan error', e?.message))
      .finally(() => {
        running = false;
        if (active) scheduleNextScan(baseIntervalMs);
      });
  }, jitter);
}

/**
 * Start this process's delivery scanner loop. Normal callers should use
 * `dispatcher-role.ts` (host-scoped single-scanner election) instead of
 * calling this directly.
 */
export function startNotificationScanner(intervalMs = SCAN_INTERVAL_MS): void {
  if (active) return;
  active = true;
  scheduleNextScan(intervalMs);
  console.log('[notification-dispatcher] scanner started');
}

export function stopNotificationScanner(): void {
  if (!active) return;
  active = false;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  console.log('[notification-dispatcher] scanner stopped');
}
