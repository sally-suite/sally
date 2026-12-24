import { getDocumentSession } from 'chat-list/utils/document-session';
import { shortNameFromEmail } from 'chat-list/utils/document-message-author';
import { documentAgentMentionLabel, normalizeLegacyDocumentAgentMentions } from 'chat-list/utils/agent-mention';
import type { IChatMessage } from 'chat-list/types/message';
import i18n from 'chat-list/locales/i18n';

const AGENT_START_ID_PREFIX = 'doc-agent-start-';

export function isDocumentRoomSystemMessage(msg: IChatMessage): boolean {
  if (!getDocumentSession() || getDocumentSession()?.chatMode !== 'room') return false;
  const id = msg._id || '';
  if (id.startsWith(AGENT_START_ID_PREFIX)) return true;
  return false;
}

/** Human-readable one-line copy for Room system notices (persisted + legacy English). */
export function documentRoomSystemMessageText(msg: IChatMessage): string {
  const raw = String(msg.content || msg.text || '').trim();
  const session = getDocumentSession();
  const agentLabel = documentAgentMentionLabel();

  if (msg._id?.startsWith(AGENT_START_ID_PREFIX)) {
    const legacy = /^(.+?)\s+started\s+/i.exec(raw);
    if (legacy?.[1]) {
      const who = legacy[1].includes('@')
        ? shortNameFromEmail(legacy[1]) || legacy[1]
        : legacy[1];
      return i18n.t('enterprise.agent_editing', { who, agent: agentLabel });
    }
    if (raw.includes('正在使用') || raw.includes('修改文档')) {
      return normalizeLegacyDocumentAgentMentions(raw);
    }
    return i18n.t('enterprise.agent_editing', { who: i18n.t('enterprise.other_collaborator'), agent: agentLabel });
  }

  return raw;
}

export function buildDocumentAgentStartNoticeText(executorEmail: string): string {
  const trimmed = executorEmail.trim();
  const who = trimmed ? shortNameFromEmail(trimmed) || trimmed : i18n.t('enterprise.other_collaborator');
  return i18n.t('enterprise.agent_editing', { who, agent: documentAgentMentionLabel() });
}
