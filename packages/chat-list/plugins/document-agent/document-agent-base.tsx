import React from 'react';
import { Bot } from 'lucide-react';
import { ChatPluginBase, DataContextItem, DocType, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import ContextChat from 'chat-list/components/context-chat';
import { extractMentions } from 'chat-list/utils/common';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { DOCUMENT_AGENT_ACTION, DOCUMENT_AGENT_DISPLAY_NAME } from './constants';
import api from '@api/index';
import { acquireDocumentLeaseScope, releaseDocumentLeaseScope } from 'chat-list/utils/document-lease.enter';

/**
 * Document workspace agent: frontend loop (ChatPluginBase).
 * Server coordinates presence, leases, and shared chat in later phases.
 */
export abstract class DocumentAgentBase extends ChatPluginBase implements IChatPlugin {
  abstract readonly documentDocType: DocType;
  /** Tool ids enabled for this agent — must be a class field (not a getter); ChatPluginBase sets `tools = []` on the instance and shadows getters. */
  abstract tools: string[];
  abstract instruction: string;

  name = DOCUMENT_AGENT_DISPLAY_NAME;
  icon = Bot;
  action = DOCUMENT_AGENT_ACTION;
  mode = 'chat' as const;
  placeholder = '描述需要如何修改文档…';
  description = 'Document co-editing assistant';

  introduce = () => (
    <p className="text-sm text-gray-500 dark:text-slate-400 px-2">
      {`可根据文档结构（锚点 § / 表格 T）修改当前文件。多人同时在线时请 @${DOCUMENT_AGENT_ACTION} 并说明修改范围。`}
    </p>
  );

  renderMessageContext = (context: string, items?: DataContextItem[]) => (
    <ContextChat content={context} items={items} />
  );

  injectContext = async () => {
    const session = getDocumentSession();
    if (!session) {
      return 'CONTEXT:\n\nNo active document session.';
    }
    return [
      'CONTEXT:',
      '',
      'You are assisting on a single office file in an OnlyOffice co-editing session.',
      `Project id: ${session.projectId}`,
      `File (project-relative): ${session.filePath}`,
      `File name: ${session.fileName}`,
      `Online editors (approx): ${session.onlineCount}`,
      '',
      'Use document tools (anchors §N, tables Tn) to read and modify. Do not modify paths outside this file unless the user explicitly asks.',
      'When multiple users are online, only change regions the user asked for; avoid overlapping edits.',
    ].join('\n');
  };

  /** Solo: any message; multi-user: require @docagent (plugin action). */
  protected shouldRunDocumentAgent(message: IChatMessage): boolean {
    if (message.role !== 'user') return false;
    const text = String(message.content || message.text || '');
    if (!text.trim()) return false;

    const session = getDocumentSession();
    if (!session) return false;

    // Only the tab that sent the message runs the agent loop (thread-sync stamps origin).
    const origin = (message as IChatMessage & { documentBrowserSessionId?: string })
      .documentBrowserSessionId;
    if (origin && origin !== session.browserSessionId) {
      return false;
    }

    const online = session.onlineCount ?? 1;
    if (online <= 1) return true;

    const action = this.action.toLowerCase();
    const fromBus = (message.mentions || []).map((m) => m.toLowerCase());
    const fromText = extractMentions(text).map((m) => m.toLowerCase());
    return fromBus.includes(action) || fromText.includes(action);
  }

  onReceive = async (message: IChatMessage) => {
    if (!this.shouldRunDocumentAgent(message)) {
      return;
    }
    const session = getDocumentSession();
    if (session && session.onlineCount > 1 && session.browserSessionId) {
      void api
        .documentAgentStart({
          projectId: session.projectId,
          filePath: session.filePath,
          executorSessionId: session.browserSessionId,
          messageId: message._id,
        })
        .catch((e) => console.warn('[document-agent] agent/start failed', e));
    }
    const { setTyping, appendMsg } = this.context;
    setTyping(true);
    const body = String(message.content ?? message.text ?? '').trim();
    if (!body) {
      message.content = '请根据当前文档继续处理。';
      message.text = message.content;
    }

    const sessionNow = getDocumentSession();
    if (sessionNow && sessionNow.onlineCount > 1) {
      const lease = await acquireDocumentLeaseScope({ kind: 'document', key: '*' });
      if (!lease.ok) {
        setTyping(false);
        appendMsg(
          this.buildChatMessage(
            `Another user (${lease.holderEmail || 'unknown'}) is running @${this.action} on this document. Wait or coordinate in chat.`,
            'text',
            'assistant',
          ),
        );
        return;
      }
    }

    try {
      return await super.onReceive(message);
    } finally {
      if (sessionNow && sessionNow.onlineCount > 1) {
        void releaseDocumentLeaseScope({ kind: 'document', key: '*' });
      }
    }
  };
}
