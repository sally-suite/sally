/**
 * Enterprise: bind agent-loop sessionIds to the authenticated user's rows in
 * `sessions`. New chats may not be persisted yet — those are allowed.
 * @module services/agent-loop/session-access
 */

import Session from '../../models/sessions';

export async function assertAgentLoopSessionAccess(
  sessionId: string,
  email: string,
): Promise<{ ok: true } | { ok: false; statusCode: number; message: string }> {
  const row = await Session.findByPk(sessionId);
  if (!row) return { ok: true };
  if (row.get('email') !== email) {
    return { ok: false, statusCode: 403, message: 'Session does not belong to this user' };
  }
  return { ok: true };
}
